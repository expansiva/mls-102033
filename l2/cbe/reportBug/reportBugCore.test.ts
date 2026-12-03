/// <mls fileReference="_102033_/l2/cbe/reportBug/reportBugCore.test.ts" enhancement="_blank" />
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBugMessage,
  CONSOLE_SEND,
  dataUrlToFile,
  findScreenshotAttachment,
  screenshotFileName,
  networkStatus,
  parseBugView,
  type IBugView,
} from '/_102033_/l2/cbe/reportBug/reportBugCore.js';

function bug(overrides: Partial<IBugView> = {}): IBugView {
  return {
    capturedAt: '2026-11-09T12:00:00.000Z',
    user: 'ana',
    href: 'https://app/x',
    userAgent: 'ua',
    viewport: '800x600',
    mls: { actual: [] },
    boot: {},
    console: [],
    network: [],
    description: 'clicked save',
    ...overrides,
  };
}

/** The JSON inside the ```BUG block, as the chat parser would cut it (first ``` after the opening). */
function blockBody(message: string): string {
  const start = message.indexOf('```BUG\n') + '```BUG\n'.length;
  return message.slice(start, message.indexOf('```', start));
}

test('a console text with ``` does not close the BUG block early, and reads back intact', () => {
  const text = 'model said ```js\nx()\n``` done';
  const message = buildBugMessage(bug({ console: [{ ts: '2026-11-09T12:00:00.000Z', level: 'warn', text }] }));
  const view = parseBugView(blockBody(message));
  assert.ok(view);
  assert.equal(view.console[0].text, text);
});

test('the message carries only the last console entries and no screenshot bytes', () => {
  const console = Array.from({ length: CONSOLE_SEND + 20 }, (_, i) => ({ ts: '', level: 'error', text: `e${i}` }));
  const message = buildBugMessage(bug({ console, screenshot: 'data:image/jpeg;base64,AAAA' }), 'bug-x.jpg');
  const view = parseBugView(blockBody(message));
  assert.ok(view);
  assert.equal(view.console.length, CONSOLE_SEND);
  assert.equal(view.console.at(-1)?.text, `e${CONSOLE_SEND + 19}`);
  assert.equal(message.includes('AAAA'), false);
  assert.equal(view.screenshot, undefined);
  assert.equal(view.screenshotAttachment, 'bug-x.jpg');
});

test('the screenshot data URL becomes a File with its bytes and type', async () => {
  const file = dataUrlToFile('data:image/jpeg;base64,/9j/AA==', 'bug.jpg');
  assert.ok(file);
  assert.equal(file.name, 'bug.jpg');
  assert.equal(file.type, 'image/jpeg');
  assert.deepEqual([...new Uint8Array(await file.arrayBuffer())], [0xff, 0xd8, 0xff, 0x00]);
  assert.equal(dataUrlToFile('not a data url', 'x.jpg'), undefined);
});

test('the attachment name comes from the capture time, without characters a file name rejects', () => {
  assert.equal(screenshotFileName('2026-11-09T12:00:00.000Z'), 'bug-2026-11-09T12-00-00.jpg');
});

test('a hand-edited bug renders with dashes instead of throwing', () => {
  const view = parseBugView(JSON.stringify({ mls: { actual: 'x' }, console: [{ ts: {} }, null], network: [{}] }));
  assert.ok(view);
  assert.deepEqual(view.mls.actual, []);
  assert.deepEqual(view.console, [{ ts: '', level: '-', text: '' }]);
  assert.equal(view.network[0].url, '-');
  assert.equal(view.capturedAt, '-');
});

test('invalid JSON or a non-object is rejected', () => {
  assert.equal(parseBugView('{'), undefined);
  assert.equal(parseBugView('[1]'), undefined);
  assert.equal(parseBugView('null'), undefined);
});

test('a failed request (status 0) is flagged as failed', () => {
  assert.equal(networkStatus(0), 'failed');
  assert.equal(networkStatus(404), 404);
  assert.equal(networkStatus(undefined), '-');
});

test('the screenshot is the message attachment with the name in the JSON, unless it was deleted', () => {
  const source = {
    threadId: 't', messageId: 'm',
    attachments: [
      { attachmentId: 'a1', fileName: 'other.png', status: 'active' },
      { attachmentId: 'a2', fileName: 'bug-x.jpg', status: 'active' },
    ],
  };
  assert.equal(findScreenshotAttachment(source, 'bug-x.jpg')?.attachmentId, 'a2');
  assert.equal(findScreenshotAttachment(source, 'missing.jpg'), undefined);
  assert.equal(findScreenshotAttachment(source, undefined), undefined);
  assert.equal(findScreenshotAttachment(undefined, 'bug-x.jpg'), undefined);
  const deleted = { ...source, attachments: [{ attachmentId: 'a2', fileName: 'bug-x.jpg', status: 'deleted' }] };
  assert.equal(findScreenshotAttachment(deleted, 'bug-x.jpg'), undefined);
});
