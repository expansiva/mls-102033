/// <mls fileReference="_102033_/l2/cbe/pageState/pageStateKeys.test.ts" enhancement="_blank" />
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  changeNote,
  childEntries,
  copyAllText,
  copyText,
  filterKeys,
  isStatusKey,
  keysUnderPrefix,
  pageHistory,
  pagePrefix,
  parseMemberComments,
  pasteLabel,
  projectOfTag,
  readComponentMap,
  routePrefix,
  shortKey,
  stateKeyPath,
  statusTone,
  subscribedKeys,
  summarizeValue,
} from '/_102033_/l2/cbe/pageState/pageStateKeys.js';

const page = { tag: 'page' };
const otherPage = { tag: 'other' };
const shellPart = { tag: 'shell' };

function subscriptions(): Map<string, Set<unknown>> {
  return new Map<string, Set<unknown>>([
    [';ui.tarefas.inicio.pendencias', new Set([page])],
    [';ui.tarefas.inicio.carregarInicioStatus', new Set([page, shellPart])],
    ['name/0;ui.tarefas.inicio.iniciarTarefaError', new Set([page])],
    [';ui.tarefas.detalhe.tarefa', new Set([otherPage])],
    [';ui.shell.theme', new Set([shellPart])],
    [';ui.tarefas.inicio.vazia', new Set()],
  ]);
}

test('stateKeyPath drops the subscription prefix', () => {
  assert.equal(stateKeyPath(';ui.a.b.c'), 'ui.a.b.c');
  assert.equal(stateKeyPath('name/0;ui.a.b.c'), 'ui.a.b.c');
  assert.equal(stateKeyPath('*id;ui.a.b.c'), 'ui.a.b.c');
  assert.equal(stateKeyPath('ui.a.b.c'), 'ui.a.b.c');
});

test('page keys are the ones the page element is subscribed to, nothing of another page or the shell', () => {
  assert.deepEqual(subscribedKeys(subscriptions(), page), [
    'ui.tarefas.inicio.carregarInicioStatus',
    'ui.tarefas.inicio.iniciarTarefaError',
    'ui.tarefas.inicio.pendencias',
  ]);
  assert.deepEqual(subscribedKeys(subscriptions(), { tag: 'none' }), []);
});

test('readComponentMap reads the manager map and refuses anything else', () => {
  const map = subscriptions();
  assert.equal(readComponentMap({ componentMap: map }), map);
  assert.equal(readComponentMap({ componentMap: {} }), null);
  assert.equal(readComponentMap(null), null);
});

test('pagePrefix finds the shared ui.<module>.<page>. and refuses mixed keys', () => {
  assert.deepEqual(pagePrefix(['ui.tarefas.inicio.a', 'ui.tarefas.inicio.b']), { prefix: 'ui.tarefas.inicio.', module: 'tarefas', page: 'inicio' });
  assert.equal(pagePrefix(['ui.tarefas.inicio.a', 'ui.tarefas.detalhe.b']), null);
  assert.equal(pagePrefix(['db.x.y.z']), null);
  assert.equal(pagePrefix([]), null);
  assert.equal(shortKey('ui.tarefas.inicio.pendencias', 'ui.tarefas.inicio.'), 'pendencias');
  assert.equal(shortKey('ui.shell.theme', 'ui.tarefas.inicio.'), 'ui.shell.theme');
});

test('plan B: prefix from the route and the keys stored under it', () => {
  assert.equal(routePrefix('/tarefas/inicio'), 'ui.tarefas.inicio.');
  assert.equal(routePrefix('/tarefas/detalhe/42'), 'ui.tarefas.detalhe.');
  assert.equal(routePrefix('/tarefas'), null);
  const root = { ui: { tarefas: { inicio: { pendencias: [], status: 'idle' }, detalhe: { tarefa: {} } } } };
  assert.deepEqual(keysUnderPrefix(root, 'ui.tarefas.inicio.'), ['ui.tarefas.inicio.pendencias', 'ui.tarefas.inicio.status']);
  assert.deepEqual(keysUnderPrefix(root, 'ui.outro.inicio.'), []);
  assert.deepEqual(keysUnderPrefix({ ui: undefined }, 'ui.tarefas.inicio.'), []);
});

test('filterKeys matches the short name, case ignored', () => {
  const keys = ['ui.t.i.pendencias', 'ui.t.i.carregarStatus'];
  assert.deepEqual(filterKeys(keys, 'ui.t.i.', 'STATUS'), ['ui.t.i.carregarStatus']);
  assert.deepEqual(filterKeys(keys, 'ui.t.i.', '  '), keys);
  assert.deepEqual(filterKeys(keys, 'ui.t.i.', 'ui.'), []);
});

test('summarizeValue gives kind, text and whether it opens', () => {
  assert.deepEqual(summarizeValue('ok'), { kind: 'string', text: '"ok"', expandable: false });
  assert.deepEqual(summarizeValue(7), { kind: 'number', text: '7', expandable: false });
  assert.deepEqual(summarizeValue(false), { kind: 'boolean', text: 'false', expandable: false });
  assert.deepEqual(summarizeValue(null), { kind: 'null', text: 'null', expandable: false });
  assert.deepEqual(summarizeValue(undefined), { kind: 'undefined', text: 'undefined', expandable: false });
  assert.deepEqual(summarizeValue([1, 2, 3]), { kind: 'array', text: 'Array(3)', expandable: true });
  assert.deepEqual(summarizeValue([]), { kind: 'array', text: 'Array(0)', expandable: false });
  assert.deepEqual(summarizeValue({ a: 1 }), { kind: 'object', text: 'Object', expandable: true });
  assert.deepEqual(summarizeValue({}), { kind: 'object', text: 'Object', expandable: false });
  assert.ok(summarizeValue('x'.repeat(500)).text.length <= 120);
});

test('childEntries pages large lists', () => {
  const list = Array.from({ length: 120 }, (_, i) => i);
  const first = childEntries(list, 50);
  assert.equal(first.entries.length, 50);
  assert.equal(first.rest, 70);
  assert.deepEqual(first.entries[0], { name: '0', value: 0 });
  assert.deepEqual(childEntries({ a: 1, b: 2 }, 50), { entries: [{ name: 'a', value: 1 }, { name: 'b', value: 2 }], rest: 0 });
  assert.deepEqual(childEntries('x', 50), { entries: [], rest: 0 });
});

test('status keys and tones', () => {
  assert.equal(isStatusKey('carregarInicioStatus'), true);
  assert.equal(isStatusKey('status'), false);
  assert.equal(statusTone('loading'), 'loading');
  assert.equal(statusTone('empty'), 'other');
});

test('copyText survives cycles and undefined; copyAllText keys by short name', () => {
  const cyclic: Record<string, unknown> = { a: 1 };
  cyclic.self = cyclic;
  assert.match(copyText(cyclic), /\[cycle\]/u);
  assert.equal(copyText(undefined), 'undefined');
  const values: Record<string, unknown> = { 'ui.t.i.a': 1, 'ui.t.i.b': 'x' };
  assert.deepEqual(JSON.parse(copyAllText(['ui.t.i.a', 'ui.t.i.b'], 'ui.t.i.', (k) => values[k])), { a: 1, b: 'x' });
});

test('history: only the page keys (and paths inside them), newest first, with the previous value', () => {
  const history = [
    { timestamp: 1, system: false, key: 'ui.t.i.status', value: 'idle' },
    { timestamp: 2, system: false, key: 'ui.shell.theme', value: 'dark' },
    { timestamp: 3, system: true, key: 'ui.t.i.status', value: 'loading' },
    { timestamp: 4, system: false, key: 'ui.t.i.indicadores.abertas', value: 7 },
    { timestamp: 5, system: false, key: 'ui.t.i.statusX', value: 'no' },
    { timestamp: 6, system: false, key: 'ui.t.i.lista[0]', value: { id: 1 } },
  ];
  const lines = pageHistory(history, ['ui.t.i.status', 'ui.t.i.indicadores', 'ui.t.i.lista']);
  assert.deepEqual(lines.map((l) => l.timestamp), [6, 4, 3, 1]);
  const loading = lines.find((l) => l.timestamp === 3);
  assert.equal(loading?.previous, 'idle');
  assert.equal(loading?.hasPrevious, true);
  assert.equal(loading?.system, true);
  assert.equal(lines.find((l) => l.timestamp === 1)?.hasPrevious, false);
});

test('history: "Limpar" hides older lines but keeps their value as the previous one', () => {
  const history = [
    { timestamp: 1, system: false, key: 'ui.t.i.status', value: 'idle' },
    { timestamp: 9, system: false, key: 'ui.t.i.status', value: 'success' },
  ];
  const lines = pageHistory(history, ['ui.t.i.status'], 5);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].previous, 'idle');
  assert.equal(pageHistory(history, ['ui.t.i.status'], 0, 1).length, 1);
});

test('changeNote counts changed items of a list of the same size', () => {
  assert.equal(changeNote([{ a: 1 }, { a: 2 }], [{ a: 1 }, { a: 3 }], 'pt'), '1 item mudou');
  assert.equal(changeNote([1, 2], [3, 4], 'en'), '2 items changed');
  assert.equal(changeNote([1], [1, 2]), '');
  assert.equal(changeNote('a', 'b'), '');
});

test('pasteLabel names the snapshot only for system writes of its keys inside its time', () => {
  const marks = [{ name: 'lista vazia', keys: ['ui.t.i.lista'], start: 100, end: 110 }];
  assert.equal(pasteLabel({ timestamp: 105, system: true, key: 'ui.t.i.lista' }, marks), 'lista vazia');
  assert.equal(pasteLabel({ timestamp: 105, system: false, key: 'ui.t.i.lista' }, marks), null);
  assert.equal(pasteLabel({ timestamp: 200, system: true, key: 'ui.t.i.lista' }, marks), null);
  assert.equal(pasteLabel({ timestamp: 105, system: true, key: 'ui.t.i.outra' }, marks), null);
});

test('member comments come from the shared source', () => {
  const source = [
    '  /** state pendencias — the list of tasks that depend on the person now; source qry.pendencias */',
    '  @property() pendencias = [];',
    '  /** state pageStatus — overall status',
    '   *  of the page */',
    '  /** scene — publishes the visible scene */',
  ].join('\n');
  const comments = parseMemberComments(source);
  assert.equal(comments.get('pendencias'), 'the list of tasks that depend on the person now; source qry.pendencias');
  assert.equal(comments.get('pageStatus'), 'overall status of the page');
  assert.equal(comments.size, 2);
});

test('projectOfTag reads the project suffix of a page tag', () => {
  assert.equal(projectOfTag('tarefas--web--desktop--page11--inicio-102047'), 102047);
  assert.equal(projectOfTag('div'), 0);
});
