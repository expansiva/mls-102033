/// <mls fileReference="_102033_/l2/cbe/studioStructure.test.ts" enhancement="_blank" />
// No DOM in the l2 harness. Importing studioStructure evaluates Lit (serviceClientApp), which the
// runner rejects, so the body of showRuntimeServices is loaded on its own against a fake host.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SERVICE_APP, SERVICE_MESSAGES } from '/_102033_/l2/cbe/studioServices.js';

function loadShowRuntimeServices(): (host: ParentNode) => void {
  const source = readFileSync(new URL('./studioStructure.ts', import.meta.url), 'utf8');
  const start = source.indexOf('export function showRuntimeServices');
  const end = source.indexOf('let tailwindWatchInstalled', start);
  const chunk = source.slice(start, end);
  const body = chunk.slice(chunk.indexOf('{') + 1, chunk.lastIndexOf('}'))
    .replace(/ as [\w.| ]+/g, '');
  return new Function(
    'SERVICE_MESSAGES',
    'SERVICE_APP',
    `return function showRuntimeServices(host) {${body}}`,
  )(SERVICE_MESSAGES, SERVICE_APP) as (host: ParentNode) => void;
}

const showRuntimeServices = loadShowRuntimeServices();

interface FakeNav2 {
  selectServiceByWidget: (widget: string) => boolean;
}

interface FakeNav1 {
  openService: (service: string, position: 'left' | 'right', level: number) => void;
}

function hostFor(parts: { left: FakeNav2 | null; right: FakeNav2 | null; nav1: FakeNav1 | null }): ParentNode {
  return {
    querySelector(selector: string) {
      if (selector === 'collab-nav-2[toolbarposition="left"]') return parts.left;
      if (selector === 'collab-nav-2[toolbarposition="right"]') return parts.right;
      if (selector === 'collab-nav-1') return parts.nav1;
      return null;
    },
  } as unknown as ParentNode;
}

test('level with the messages item selects it and does not call openService', () => {
  const opened: unknown[][] = [];
  const leftCalls: unknown[][] = [];
  const rightCalls: unknown[][] = [];
  showRuntimeServices(hostFor({
    left: { selectServiceByWidget: (widget) => { leftCalls.push([widget]); return true; } },
    right: { selectServiceByWidget: (widget) => { rightCalls.push([widget]); return true; } },
    nav1: { openService: (...args) => { opened.push(args); } },
  }));
  assert.deepEqual(leftCalls, [[SERVICE_MESSAGES]]);
  assert.deepEqual(rightCalls, [[SERVICE_APP]]);
  assert.deepEqual(opened, []);
});

test('level without the messages item opens it on level 7 once', () => {
  const opened: unknown[][] = [];
  const rightCalls: unknown[][] = [];
  showRuntimeServices(hostFor({
    left: { selectServiceByWidget: () => false },
    right: { selectServiceByWidget: (widget) => { rightCalls.push([widget]); return true; } },
    nav1: { openService: (...args) => { opened.push(args); } },
  }));
  assert.deepEqual(opened, [[SERVICE_MESSAGES, 'left', 7]]);
  assert.deepEqual(rightCalls, [[SERVICE_APP]]);
});

test('missing nav1 warns and does not throw', () => {
  const warnings: unknown[][] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    assert.doesNotThrow(() => {
      showRuntimeServices(hostFor({
        left: { selectServiceByWidget: () => false },
        right: { selectServiceByWidget: () => true },
        nav1: null,
      }));
    });
  } finally {
    console.warn = original;
  }
  assert.equal(warnings.length, 1);
  assert.match(String(warnings[0][0]), /collab-nav-1/);
});
