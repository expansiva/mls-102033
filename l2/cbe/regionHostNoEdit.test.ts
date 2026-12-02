/// <mls fileReference="_102033_/l2/cbe/regionHostNoEdit.test.ts" enhancement="_blank" />

// The edit host follows the active nav3 tab, except a tab marked `data-studio-no-edit` (the Detail tab of a task
// card or a long message), which holds no page: taken as the host, the Studio's in-place editor captured its clicks
// and dropped the selection on the real page. serviceClientApp is a Lit component that needs a DOM, so this guards
// the rule in its source; runtimeMessagesEnvironment.test.ts checks that the Detail host carries the mark.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const here = dirname(fileURLToPath(import.meta.url));
// Normalized: the working copy may be CRLF, and a source check must not depend on it.
const read = (file: string) => readFileSync(join(here, file), 'utf8').replace(/\r\n/g, '\n');

test('regionHost() skips an active tab marked data-studio-no-edit and keeps the app region', () => {
    const source = read('serviceClientApp.ts');
    const start = source.indexOf('private regionHost(): HTMLElement | null {');
    assert.ok(start > 0, 'regionHost() not found');
    const body = source.slice(start, source.indexOf('\n  }\n', start));
    assert.match(body, /active instanceof HTMLElement && !active\.hasAttribute\('data-studio-no-edit'\)/);
    assert.match(body, /return this\.querySelector\('\[data-region-host="content"\]'\);/);
});

test('every Detail host the runtime environment opens carries data-studio-no-edit', () => {
    const source = read('runtimeMessagesEnvironment.ts');
    const hosts = source.match(/document\.createElement\('service-detail-100554'\)|create\('service-detail-100554'\)/g) ?? [];
    const marks = source.match(/host\.setAttribute\('data-studio-no-edit', ''\)/g) ?? [];
    assert.ok(hosts.length >= 2, `expected the task card and the "see more" hosts, got ${hosts.length}`);
    assert.equal(marks.length, hosts.length);
});
