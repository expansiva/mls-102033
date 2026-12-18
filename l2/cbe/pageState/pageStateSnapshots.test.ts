/// <mls fileReference="_102033_/l2/cbe/pageState/pageStateSnapshots.test.ts" enhancement="_blank" />
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addSnapshot,
  buildSnapshot,
  byteSize,
  checkedByDefault,
  defaultSnapshotName,
  formatBytes,
  jsonProblem,
  parseSnapshotList,
  parseSnapshotText,
  projectSnapshotBytes,
  readSnapshots,
  removeProjectSnapshots,
  removeSnapshot,
  renameSnapshot,
  samePage,
  snapshotStorageKey,
  splitSnapshotKeys,
  writeSnapshots,
  type ISnapshotPage,
  type ISnapshotStorage,
} from '/_102033_/l2/cbe/pageState/pageStateSnapshots.js';

const INICIO: ISnapshotPage = { project: 102047, module: 'tarefas', page: 'inicio' };

function memoryStorage(): ISnapshotStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
    key: (index) => [...data.keys()][index] ?? null,
    get length() { return data.size; },
  };
}

function throwingStorage(): ISnapshotStorage {
  const fail = () => { throw new Error('QuotaExceededError'); };
  return { getItem: fail, setItem: fail, removeItem: fail, key: fail, get length() { return fail(); } };
}

function snap(name = 'tarefa devolvida', id = 'snap_1') {
  return buildSnapshot({
    page: INICIO,
    name,
    id,
    href: '/tarefas/inicio?lista=3',
    now: new Date('2026-12-10T14:02:31.000Z'),
    entries: [
      ['ui.tarefas.inicio.pendencias', [{ id: 1 }]],
      ['ui.tarefas.inicio.carregarInicioStatus', 'success'],
      ['ui.tarefas.inicio.iniciarTarefaError', null],
    ],
  }).snapshot;
}

test('a snapshot carries project, module, page, href and the values', () => {
  const s = snap();
  assert.equal(s.project, 102047);
  assert.equal(s.module, 'tarefas');
  assert.equal(s.page, 'inicio');
  assert.equal(s.href, '/tarefas/inicio?lista=3');
  assert.equal(s.name, 'tarefa devolvida');
  assert.deepEqual(s.keys['ui.tarefas.inicio.pendencias'], [{ id: 1 }]);
  assert.equal(s.keys['ui.tarefas.inicio.iniciarTarefaError'], null);
});

test('the snapshot is a copy: changing the state later does not change it', () => {
  const list = [{ id: 1 }];
  const s = buildSnapshot({ page: INICIO, name: 'x', href: '', now: new Date(), entries: [['ui.tarefas.inicio.l', list]] }).snapshot;
  list.push({ id: 2 });
  assert.equal((s.keys['ui.tarefas.inicio.l'] as unknown[]).length, 1);
});

test('values JSON cannot hold are left out and reported; dates become text', () => {
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  const { snapshot, skipped } = buildSnapshot({
    page: INICIO,
    name: '',
    href: '',
    now: new Date(2026, 11, 10, 9, 5),
    entries: [
      ['ui.tarefas.inicio.mapa', new Map([['a', 1]])],
      ['ui.tarefas.inicio.conjunto', { inner: new Set([1]) }],
      ['ui.tarefas.inicio.ciclo', cyclic],
      ['ui.tarefas.inicio.quando', new Date('2026-12-10T00:00:00.000Z')],
      ['ui.tarefas.inicio.nada', undefined],
    ],
  });
  assert.deepEqual(skipped.map((s) => s.reason), ['Map', 'Set', 'cycle']);
  assert.deepEqual(Object.keys(snapshot.keys), ['ui.tarefas.inicio.quando']);
  assert.equal(snapshot.keys['ui.tarefas.inicio.quando'], '2026-12-10T00:00:00.000Z');
  assert.equal(snapshot.name, 'inicio · 09:05');
  assert.equal(jsonProblem({ a: [1, 'x', null, { b: true }] }), null);
  const shared = { v: 1 };
  assert.equal(jsonProblem({ a: shared, b: shared }), null, 'the same object twice is not a cycle');
});

test('storage: one list per page, route params do not matter, newest first', () => {
  const storage = memoryStorage();
  assert.equal(snapshotStorageKey(INICIO), 'collab:pageState:102047:tarefas:inicio');
  let list = addSnapshot([], snap('a', 'snap_a'));
  list = addSnapshot(list, snap('b', 'snap_b'));
  assert.equal(writeSnapshots(storage, INICIO, list).ok, true);
  const read = readSnapshots(storage, INICIO);
  assert.equal(read.ok, true);
  assert.deepEqual(read.list.map((s) => s.name), ['b', 'a']);
  assert.deepEqual(readSnapshots(storage, { ...INICIO, page: 'detalhe' }).list, []);
  assert.deepEqual(renameSnapshot(read.list, 'snap_a', '  lista vazia ').map((s) => s.name), ['b', 'lista vazia']);
  assert.deepEqual(renameSnapshot(read.list, 'snap_a', '   ').map((s) => s.name), ['b', 'a']);
  assert.deepEqual(removeSnapshot(read.list, 'snap_b').map((s) => s.id), ['snap_a']);
  writeSnapshots(storage, INICIO, []);
  assert.equal(storage.data.size, 0, 'an empty list removes the entry');
});

test('storage full or blocked: no throw, the failure and the size are reported', () => {
  const write = writeSnapshots(throwingStorage(), INICIO, [snap()]);
  assert.equal(write.ok, false);
  assert.ok(write.bytes > 0);
  assert.deepEqual(readSnapshots(throwingStorage(), INICIO), { list: [], ok: false });
  assert.deepEqual(readSnapshots(null, INICIO), { list: [], ok: false });
  assert.equal(removeProjectSnapshots(throwingStorage(), 102047), -1);
  assert.equal(projectSnapshotBytes(throwingStorage(), 102047), 0);
});

test('project: total size and removing every page of one project only', () => {
  const storage = memoryStorage();
  writeSnapshots(storage, INICIO, [snap()]);
  writeSnapshots(storage, { ...INICIO, page: 'detalhe' }, [snap()]);
  writeSnapshots(storage, { ...INICIO, project: 102048 }, [snap()]);
  storage.setItem('collab:pins:102047', '[]');
  assert.ok(projectSnapshotBytes(storage, 102047) > projectSnapshotBytes(storage, 102048));
  assert.equal(removeProjectSnapshots(storage, 102047), 2);
  assert.deepEqual([...storage.data.keys()].sort(), ['collab:pageState:102048:tarefas:inicio', 'collab:pins:102047']);
});

test('a snapshot from the clipboard is checked against the page', () => {
  const text = JSON.stringify(snap());
  const parsed = parseSnapshotText(text);
  assert.ok(parsed);
  assert.equal(samePage(parsed, INICIO), true);
  assert.equal(samePage(parsed, { ...INICIO, page: 'detalhe' }), false);
  assert.equal(samePage(parsed, { ...INICIO, project: 102048 }), false);
  assert.equal(parseSnapshotText('not json'), undefined);
  assert.equal(parseSnapshotText('{"project":1}'), undefined);
  assert.deepEqual(parseSnapshotList('[{"bad":1}, 3]'), []);
});

test('keys that no longer exist on the page are separated', () => {
  const split = splitSnapshotKeys(snap(), ['ui.tarefas.inicio.pendencias', 'ui.tarefas.inicio.carregarInicioStatus', 'ui.tarefas.inicio.nova']);
  assert.deepEqual(split.present, ['ui.tarefas.inicio.pendencias', 'ui.tarefas.inicio.carregarInicioStatus']);
  assert.deepEqual(split.missing, ['ui.tarefas.inicio.iniciarTarefaError']);
});

test('status and error keys start unchecked', () => {
  assert.equal(checkedByDefault('ui.tarefas.inicio.pendencias'), true);
  assert.equal(checkedByDefault('ui.tarefas.inicio.carregarInicioStatus'), false);
  assert.equal(checkedByDefault('ui.tarefas.inicio.iniciarTarefaError'), false);
});

test('size and default name', () => {
  assert.equal(byteSize('abc'), 3);
  assert.equal(byteSize('ação'), 6);
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(42 * 1024), '42 KB');
  assert.equal(formatBytes(3.2 * 1024 * 1024, 'pt-BR'), '3,2 MB');
  assert.equal(defaultSnapshotName('inicio', new Date(2026, 11, 10, 14, 2)), 'inicio · 14:02');
});
