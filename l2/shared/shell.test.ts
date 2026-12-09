/// <mls fileReference="_102033_/l2/shared/shell.test.ts" enhancement="_blank" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

function loadTabMark() {
  const shell = readFileSync(new URL('./shell.ts', import.meta.url), 'utf8');
  const start = shell.indexOf('export function contentTabPinNumber');
  const end = shell.indexOf('function traceLazy');
  const chunk = shell.slice(start, end)
    .replace(/^export /gmu, '')
    .replace(/: Record<string, \{ unpin: string; close: string \}>/gu, '')
    .replace(/: 'unpin' \| 'close'/gu, '')
    .replace(/: number \| undefined/gu, '')
    .replace(/: string/gu, '');
  const load = new Function(`${chunk}\nreturn { contentTabPinNumber, contentTabLabel, contentTabMarkAction, contentTabMarkTitle };`);
  return { shell, ...(load() as {
    contentTabPinNumber: (tabId: string) => number | undefined;
    contentTabLabel: (title: string, tabId: string) => string;
    contentTabMarkAction: (tabId: string) => 'unpin' | 'close';
    contentTabMarkTitle: (tabId: string, language: string) => string;
  }) };
}

describe('rt161 s2: pinned tab shows its number and a pin mark', () => {
  test('a pinned tab renders the pin and the number; the first click unpins and the next closes', () => {
    const { contentTabLabel, contentTabMarkAction, contentTabMarkTitle, contentTabPinNumber } = loadTabMark();
    assert.equal(contentTabPinNumber('mod-/tarefas#1'), 1);
    assert.equal(contentTabLabel('Tarefas', 'mod-/tarefas#1'), 'Tarefas #1');
    assert.equal(contentTabLabel('Tarefas', 'mod-/tarefas#2'), 'Tarefas #2');
    assert.equal(contentTabLabel('Tarefas', 'mod-/tarefas'), 'Tarefas');
    assert.equal(contentTabMarkTitle('mod-/tarefas#1', 'pt'), 'Desafixar');
    assert.equal(contentTabMarkTitle('mod-/tarefas#1', 'en'), 'Unpin');
    assert.equal(contentTabMarkTitle('mod-/tarefas', 'pt-BR'), 'Fechar');

    let id = 'mod-/tarefas#1';
    let open = true;
    const click = () => {
      if (contentTabMarkAction(id) === 'unpin') {
        id = 'mod-/tarefas';
        return;
      }
      open = false;
    };
    click();
    assert.equal(open, true);
    assert.equal(contentTabLabel('Tarefas', id), 'Tarefas');
    click();
    assert.equal(open, false);
  });

  test('the bar wires the mark, activation mounts, and the nav3 menu still toggles the pin', () => {
    const { shell } = loadTabMark();
    assert.match(shell, /contentTabLabel\(tab\.title, tab\.id\)/u);
    assert.match(shell, /data-pinned=\$\{String\(pinned\)\}/u);
    assert.match(shell, /fa-solid fa-thumbtack/u);
    assert.match(shell, /aria-label=\$\{contentTabMarkTitle\(id, language\)\}/u);
    assert.equal(shell.includes('📌'), false);
    assert.match(shell, /if \(pinned\) this\.toggleContentTabPin\(id\)/u);
    assert.match(shell, /else this\.closeContentTab\(id\)/u);
    assert.match(shell, /closeContentTab\('app'\)/u);
    assert.match(shell, /togglePin: this\.toggleContentTabPin/u);
    assert.match(shell, /isPinned:/u);
    const activate = shell.slice(shell.indexOf('private readonly activateContentTab'), shell.indexOf('private scheduleRegionMsizeSync'));
    assert.match(activate, /mountModuleTabOnActivate\(id\)/u);
  });
});

describe('content tab names', () => {
  test('a long name is cut with an ellipsis and keeps the whole name as its tooltip, in every tab', () => {
    const shell = readFileSync(new URL('./shell.ts', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
    assert.ok(shell.includes('return html`<span class="nav3-tab-label" title=${label}>${label}</span>`;'));
    // The app tab and the content tabs share one list; every place that shows a tab name goes through renderTabLabel.
    assert.ok(shell.includes("label: contentTabLabel(this.bootConfig?.pageTitle ?? 'App', 'app')"));
    assert.ok(shell.includes('label: contentTabLabel(tab.title, tab.id)'));
    const barRender = shell.slice(shell.indexOf('  private renderContentTabBar() {'), shell.indexOf('  private readonly toggleTabsMenu'));
    assert.equal(barRender.split('this.renderTabLabel(').length - 1, 3, 'bar tab, single picker and menu item');
    const css = shell.slice(shell.indexOf('collab-aura-shell .nav3-tab-label {'), shell.indexOf('collab-aura-shell .nav3-tab[data-active="true"] {'));
    for (const rule of ['max-width: 220px;', 'overflow: hidden;', 'text-overflow: ellipsis;', 'white-space: nowrap;']) assert.ok(css.includes(rule), rule);
    const active = shell.slice(shell.indexOf('collab-aura-shell .nav3-tab[data-active="true"] {'));
    assert.ok(active.slice(0, active.indexOf('}')).includes('flex: 0 0 auto;'), 'the tab on screen never shrinks');
    // The other tabs share the space equally and never get thinner than a clickable minimum.
    const base = shell.slice(shell.indexOf('collab-aura-shell .nav3-tab {\n        flex: 1 1 0;'));
    const baseRule = base.slice(0, base.indexOf('}'));
    for (const rule of ['flex: 1 1 0;', 'max-width: max-content;', 'min-width: 84px;']) assert.ok(baseRule.includes(rule), rule);
    const bar = shell.slice(shell.indexOf('collab-aura-shell .nav3-tabs {'));
    assert.ok(!bar.slice(0, bar.indexOf('}')).includes('overflow-x: auto;'), 'the bar never scrolls sideways');
    // What does not fit goes to the "+N" menu, and a phone gets the single picker: both from the pure rules.
    assert.ok(shell.includes("import { matchesTabQuery, splitTabs, tabBarLayout, tabOverflowLabels, type TabBarLayout } from '/_102033_/l2/shared/nav3TabsOverflow.js';"));
    assert.ok(shell.includes("mobile: this.resolvedDevice === 'mobile',"));
    assert.ok(shell.includes('    this.syncTabBarFit();\n    this.announceActiveTab();'), 'measured after every render');
  });
});
