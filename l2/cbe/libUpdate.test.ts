/// <mls fileReference="_102033_/l2/cbe/libUpdate.test.ts" enhancement="_blank" />
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import {
  bootModeAfterLogin,
  countUpdatedFiles,
  libUpdateAtBoot,
  libsUpdatedSince,
  settleLibUpdate,
  showLibUpdatedNotice,
  snapshotProjectVersions,
} from '/_102033_/l2/cbe/libUpdate.js';

test('countUpdatedFiles counts a changed versionRef and a file the stored list does not have', () => {
  const before = new Map<string, string>([['a.ts', '1'], ['b.ts', '1']]);
  assert.equal(countUpdatedFiles(before, [{ shortPath: 'a.ts', versionRef: '1' }, { shortPath: 'b.ts', versionRef: '1' }]), 0);
  assert.equal(countUpdatedFiles(before, [
    { shortPath: 'a.ts', versionRef: '2' },
    { shortPath: 'b.ts', versionRef: '3' },
    { versionRef: '9' },
    { shortPath: '', versionRef: '9' },
  ]), 2);
  // a lib that gained a file the old list does not have is a lib that changed
  assert.equal(countUpdatedFiles(before, [
    { shortPath: 'a.ts', versionRef: '1' },
    { shortPath: 'b.ts', versionRef: '1' },
    { shortPath: 'new.ts', versionRef: '9' },
  ]), 1);
  // changed + new add up
  assert.equal(countUpdatedFiles(before, [
    { shortPath: 'a.ts', versionRef: '2' },
    { shortPath: 'new.ts', versionRef: '9' },
    { shortPath: 'b.ts', versionRef: '1' },
  ]), 2);
  // a removed file does not count
  assert.equal(countUpdatedFiles(before, [{ shortPath: 'a.ts', versionRef: '1' }]), 0);
  // a whole new project has no old list
  assert.equal(countUpdatedFiles(undefined, [{ shortPath: 'a.ts', versionRef: '2' }]), 0);
});

test('snapshotProjectVersions and libsUpdatedSince keep only a changed project and warn once', async () => {
  const warnings: unknown[][] = [];
  const origWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(args);
  };
  const fail = new Set<number>();
  const infos: Record<number, { fileInfo: { shortPath?: string; versionRef?: string }[] }> = {
    1: { fileInfo: [{ shortPath: 'a.ts', versionRef: '1' }, { shortPath: 'b.ts', versionRef: '1' }] },
    2: { fileInfo: [{ shortPath: 'c.ts', versionRef: '1' }] },
    3: { fileInfo: [{ shortPath: 'd.ts', versionRef: '1' }] },
  };
  const localDB = {
    async getAllKeys() {
      return ['Prj_1', 'Prj_2', 'Prj_3', 'Prj_no', 'Prj_', 'other'];
    },
    async readPrjInfo(project: number) {
      if (fail.has(project)) throw new Error(`boom ${project}`);
      return infos[project];
    },
  };
  try {
    const before = await snapshotProjectVersions(localDB);
    assert.deepEqual([...before.keys()].sort((a, b) => a - b), [1, 2, 3]);
    assert.equal(before.get(1)?.get('a.ts'), '1');
    assert.equal(warnings.length, 0);
    infos[1] = {
      fileInfo: [
        { shortPath: 'a.ts', versionRef: '2' },
        { shortPath: 'b.ts', versionRef: '3' },
        { shortPath: 'added.ts', versionRef: '9' },
      ],
    };
    fail.add(3);
    const updates = await libsUpdatedSince(before, localDB, [1, 2, 3]);
    assert.deepEqual(updates, [{ project: 1, files: 3 }]);
    assert.equal(warnings.length, 1);
    assert.equal(warnings[0]?.[1], 3);
    assert.match(String(warnings[0]?.[2]), /boom 3/);
  } finally {
    console.warn = origWarn;
  }
});

test('settleLibUpdate keeps the first result', async () => {
  let resolved = false;
  const pending = libUpdateAtBoot().then((updates) => {
    resolved = true;
    return updates;
  });
  await Promise.resolve();
  assert.equal(resolved, false);
  settleLibUpdate([{ project: 7, files: 2 }]);
  settleLibUpdate([{ project: 8, files: 9 }]);
  assert.deepEqual(await pending, [{ project: 7, files: 2 }]);
  assert.deepEqual(await libUpdateAtBoot(), [{ project: 7, files: 2 }]);
});

test('bootModeAfterLogin opens production only when studio booted onto a lib change', () => {
  const changed = [{ project: 1, files: 1 }] as const;
  assert.equal(bootModeAfterLogin('studio', changed), 'production');
  assert.equal(bootModeAfterLogin('studio', []), 'studio');
  assert.equal(bootModeAfterLogin('production', changed), 'production');
});

test('showLibUpdatedNotice uses the page language and leaves from the footer', () => {
  type Fake = {
    attrs: Record<string, string>;
    textContent: string;
    removed: boolean;
    style: { cssText: string };
    setAttribute(name: string, value: string): void;
    remove(): void;
  };
  const made: Fake[] = [];
  const fake = (): Fake => ({
    attrs: {},
    textContent: '',
    removed: false,
    style: { cssText: '' },
    setAttribute(name, value) { this.attrs[name] = value; },
    remove() { this.removed = true; },
  });
  const logged: unknown[][] = [];
  const origError = console.error;
  console.error = (...args: unknown[]) => {
    logged.push(args);
  };
  const previous = globalThis.document;
  const lang = { lang: 'en' };
  (globalThis as { document?: unknown }).document = undefined;
  try {
    showLibUpdatedNotice();
    assert.equal(made.length, 0);
    assert.match(String(logged[0]?.[0]), /no document/);
    (globalThis as { document: unknown }).document = {
      documentElement: lang,
      body: { append(el: Fake) { made.push(el); } },
      createElement: fake,
      querySelector(sel: string) {
        const name = sel.match(/\[([^\]]+)\]/)?.[1] ?? '';
        return made.find((el) => name in el.attrs && !el.removed) ?? null;
      },
    };
    mock.timers.enable({ apis: ['setTimeout'] });
    const texts: Record<string, string> = {
      en: 'Studio was updated. Enter it again.',
      pt: 'O Studio foi atualizado. Entre de novo.',
      es: 'El Studio se actualizó. Vuelva a entrar.',
    };
    for (const [code, text] of Object.entries(texts)) {
      lang.lang = code;
      showLibUpdatedNotice();
      const el = made[made.length - 1];
      assert.ok(el);
      assert.equal(el.textContent, text);
      assert.equal(el.attrs.role, 'status');
      assert.equal(el.attrs['data-lib-updated'], '');
      assert.match(el.style.cssText, /pointer-events:none/);
      assert.match(el.style.cssText, /bottom:56px/);
      if (made.length > 1) assert.equal(made[made.length - 2]?.removed, true);
      mock.timers.tick(10000);
      assert.equal(el.removed, true);
    }
  } finally {
    console.error = origError;
    mock.timers.reset();
    (globalThis as { document: unknown }).document = previous;
  }
});
