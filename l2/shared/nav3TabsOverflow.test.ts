/// <mls fileReference="_102033_/l2/shared/nav3TabsOverflow.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TAB_ACTIVE_FALLBACK,
  matchesTabQuery,
  splitTabs,
  tabBarLayout,
  tabOverflowLabels,
} from '/_102033_/l2/shared/nav3TabsOverflow.js';

test('every tab stays on the bar while they fit at the minimum width', () => {
  // 16 padding + 200 active + 5 × 86 = 646.
  assert.deepEqual(tabBarLayout({ barWidth: 646, activeWidth: 200, others: 5, mobile: false }), { mode: 'bar', capacity: 5 });
});

test('past that, the bar keeps what fits beside the "+N" button', () => {
  // 645 - 16 - 200 = 429; 429 - 56 - 2 = 371; 371 / 86 = 4.
  assert.deepEqual(tabBarLayout({ barWidth: 645, activeWidth: 200, others: 5, mobile: false }), { mode: 'bar', capacity: 4 });
  assert.deepEqual(tabBarLayout({ barWidth: 1100, activeWidth: 180, others: 30, mobile: false }), { mode: 'bar', capacity: 9 });
});

test('when not even one other tab fits beside the active one and the button, the bar becomes the single picker', () => {
  assert.deepEqual(tabBarLayout({ barWidth: 380, activeWidth: 240, others: 3, mobile: false }), { mode: 'single' });
});

test('a phone always gets the single picker, unless there is only the one tab', () => {
  assert.deepEqual(tabBarLayout({ barWidth: 2000, activeWidth: 100, others: 2, mobile: true }), { mode: 'single' });
  assert.deepEqual(tabBarLayout({ barWidth: 300, activeWidth: 100, others: 0, mobile: true }), { mode: 'bar', capacity: 0 });
});

test('before the bar is measured every tab is shown, and an unmeasured active tab counts at its widest', () => {
  assert.deepEqual(tabBarLayout({ barWidth: 0, activeWidth: 0, others: 12, mobile: false }), { mode: 'bar', capacity: 12 });
  const measured = tabBarLayout({ barWidth: 700, activeWidth: 120, others: 12, mobile: false });
  const unmeasured = tabBarLayout({ barWidth: 700, activeWidth: 0, others: 12, mobile: false });
  assert.ok(unmeasured.mode === 'bar' && measured.mode === 'bar' && unmeasured.capacity < measured.capacity);
  assert.equal(TAB_ACTIVE_FALLBACK, 276);
});

test('the active tab is always on the bar; the others keep their order and the first ones stay', () => {
  const ids = ['app', 'a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(splitTabs(ids, 'e', 2), { visible: ['app', 'a', 'e'], hidden: ['b', 'c', 'd'] });
  assert.deepEqual(splitTabs(ids, 'a', 2), { visible: ['app', 'a', 'b'], hidden: ['c', 'd', 'e'] });
  assert.deepEqual(splitTabs(ids, 'c', 10), { visible: ids, hidden: [] });
});

test('the menu search ignores case and accents', () => {
  assert.ok(matchesTabQuery('Inscrições', 'inscricoes'));
  assert.ok(matchesTabQuery('ManutencaoFrota', 'FROTA'));
  assert.ok(matchesTabQuery('Agenda', '  '));
  assert.ok(!matchesTabQuery('Agenda', 'frota'));
});

test('labels follow the page language, English otherwise', () => {
  assert.equal(tabOverflowLabels('pt-BR').more, 'Mais abas');
  assert.equal(tabOverflowLabels('es').more, 'More tabs');
});
