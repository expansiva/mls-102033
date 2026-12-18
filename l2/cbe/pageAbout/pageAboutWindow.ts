/// <mls fileReference="_102033_/l2/cbe/pageAbout/pageAboutWindow.ts" enhancement="_blank" />
// "Sobre esta página" window (collabMyFiles/sobrePaginaIdeia.md). Loaded on demand by pageAboutCore.
//
// Shows the specification of the page on screen: goal and screen parts, actions (what each one does,
// where its button is, who can use it, the rules it applies) and the rules without repetition, plus
// the warnings where the page's files do not agree. Read only: it edits nothing and generates nothing.
//
// Follows the tab on screen (`collab-nav3-tab-change`) and a page swap inside the same tab. The files of
// a page are read once per opening of the window. Studio mode only; leaving it (Ctrl+Alt+S) closes the
// window. One fixed layer on document.body (floatingWindow.ts), dragged by the header.

import { NAV3_TAB_CHANGE_EVENT } from '/_102033_/l2/shared/nav3ActiveTab.js';
import { siteProjectFromBoot } from '/_102033_/l2/shared/siteProject.js';
import { projectOfTag } from '/_102033_/l2/cbe/pageState/pageStateKeys.js';
import {
  activeHost,
  button,
  el,
  isPortuguese,
  isStudioMode,
  moveWindowTo,
  placeWindow,
  prefsFromRect,
  readWindowPrefs,
  startWindowDrag,
  studioShell,
  writeClipboard,
  writeWindowPrefs,
  type IWindowPrefs,
} from '/_102033_/l2/cbe/floatingWindow.js';
import { hasStudioFiles, loadPageSpec, resolveTarget, type IAboutResult } from '/_102033_/l2/cbe/pageAbout/pageAboutFiles.js';
import {
  MARKDOWN_LABELS,
  matchesSearch,
  readableName,
  specMarkdown,
  type IAboutTarget,
  type ISpecAction,
  type ISpecWarning,
  type SpecTab,
  type WarningKind,
} from '/_102033_/l2/cbe/pageAbout/pageAboutSpec.js';

// ─── Copy ───────────────────────────────────────────────────────────────────

interface IPageAboutCopy {
  title: string;
  search: string;
  goal: string;
  actions: string;
  rules: string;
  copyText: string;
  collapse: string;
  theme: string;
  close: string;
  copied: string;
  copyFailed: string;
  notStudio: string;
  noPage: string;
  searching: string;
  loading: string;
  noTarget: string;
  noMatch: string;
  users: string;
  sections: string;
  noIntent: string;
  noSections: string;
  does: string;
  queries: string;
  noActions: string;
  onLoad: string;
  where: string;
  who: string;
  scope: (value: string) => string;
  ruleNoText: string;
  more: string;
  noRules: string;
  usedIn: string;
  otherRules: (n: number) => string;
  otherRulesHint: string;
  priority: (value: string) => string;
  warning: Record<WarningKind, (subject: string) => string>;
}

const COPY: Record<'pt' | 'en', IPageAboutCopy> = {
  pt: {
    title: 'Sobre esta página',
    search: 'buscar nas seções, ações e regras',
    goal: 'Objetivo',
    actions: 'Ações',
    rules: 'Regras',
    copyText: 'Copiar como texto (Markdown)',
    collapse: 'Recolher / abrir',
    theme: 'Claro / escuro',
    close: 'Fechar',
    copied: 'Especificação copiada.',
    copyFailed: 'Não foi possível copiar.',
    notStudio: 'Disponível só no modo estúdio (Ctrl+Alt+S).',
    noPage: 'Esta aba não mostra uma página.',
    searching: 'Procurando a página…',
    loading: 'Lendo a especificação da página…',
    noTarget: 'Não encontrei esta página no config.json nem pela rota.',
    noMatch: 'Nada com esse texto.',
    users: 'Quem usa esta página',
    sections: 'Partes da tela',
    noIntent: 'Esta página não tem objetivo escrito.',
    noSections: 'Esta página não tem seções descritas.',
    does: 'O que a página faz',
    queries: 'O que a página consulta',
    noActions: 'Esta página não tem ações descritas.',
    onLoad: 'ao abrir',
    where: 'Onde',
    who: 'Quem pode usar',
    scope: (value) => ({ own: 'só as próprias', all: 'todas' } as Record<string, string>)[value] ?? value,
    ruleNoText: 'regra sem descrição no L4',
    more: 'Entrada, processamento e saída',
    noRules: 'Nenhuma regra citada pelas ações desta página.',
    usedIn: 'Aplicada em',
    otherRules: (n) => `Regras do módulo que não estão nesta página (${n})`,
    otherRulesHint: 'Nenhuma ação desta página cita estas regras: faltou aqui, ou valem em outra página?',
    priority: (value) => ({ primary: 'principal', main: 'principal', secondary: 'secundária' } as Record<string, string>)[value] ?? value,
    warning: {
      ruleNoText: (s) => `Regra sem descrição: ${s} é citada no contrato e não existe no rules.defs.ts.`,
      intentNoAction: (s) => `Botão sem ação: o intent ${s} da tela não tem request com esse trigger no shared.`,
      actionNoIntent: (s) => `Ação sem botão: ${s} não é disparada por nenhum intent da tela.`,
      actionNoRule: (s) => `Ação sem regra: ${s} tem rules: []. Pode estar certo, mas vale olhar.`,
      unknownActor: (s) => `Actor desconhecido: ${s} não está no access.defs.ts.`,
      otherDevice: (s) => `A versão na tela não tem defs; mostrando ${s}.`,
      fileMissing: (s) => `Não encontrei ${s}.`,
      fileUnreadable: (s) => `Não foi possível ler ${s}.`,
    },
  },
  en: {
    title: 'About this page',
    search: 'search sections, actions and rules',
    goal: 'Goal',
    actions: 'Actions',
    rules: 'Rules',
    copyText: 'Copy as text (Markdown)',
    collapse: 'Collapse / expand',
    theme: 'Light / dark',
    close: 'Close',
    copied: 'Specification copied.',
    copyFailed: 'Could not copy.',
    notStudio: 'Available only in studio mode (Ctrl+Alt+S).',
    noPage: 'This tab does not show a page.',
    searching: 'Looking for the page…',
    loading: 'Reading the page specification…',
    noTarget: 'This page is not in config.json nor found by its route.',
    noMatch: 'Nothing with this text.',
    users: 'Who uses this page',
    sections: 'Screen parts',
    noIntent: 'This page has no written goal.',
    noSections: 'This page has no described sections.',
    does: 'What the page does',
    queries: 'What the page reads',
    noActions: 'This page has no described actions.',
    onLoad: 'on open',
    where: 'Where',
    who: 'Who can use it',
    scope: (value) => ({ own: 'own only', all: 'all' } as Record<string, string>)[value] ?? value,
    ruleNoText: 'rule with no text in L4',
    more: 'Input, processing and output',
    noRules: 'No rule is cited by the actions of this page.',
    usedIn: 'Applied in',
    otherRules: (n) => `Module rules not on this page (${n})`,
    otherRulesHint: 'No action of this page cites these rules: missing here, or do they belong to another page?',
    priority: (value) => ({ primary: 'primary', main: 'main', secondary: 'secondary' } as Record<string, string>)[value] ?? value,
    warning: {
      ruleNoText: (s) => `Rule with no text: ${s} is cited by the contract and is not in rules.defs.ts.`,
      intentNoAction: (s) => `Button with no action: screen intent ${s} has no request with that trigger in the shared.`,
      actionNoIntent: (s) => `Action with no button: ${s} is not fired by any screen intent.`,
      actionNoRule: (s) => `Action with no rule: ${s} has rules: []. It may be right, but worth a look.`,
      unknownActor: (s) => `Unknown actor: ${s} is not in access.defs.ts.`,
      otherDevice: (s) => `The version on screen has no defs; showing ${s}.`,
      fileMissing: (s) => `${s} was not found.`,
      fileUnreadable: (s) => `${s} could not be read.`,
    },
  },
};

function copy(): IPageAboutCopy {
  return isPortuguese() ? COPY.pt : COPY.en;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const LAYER_ID = 'collab-page-about';
const STYLE_ID = 'collab-page-about-style';
const PREFS_KEY = 'collab:pageAboutWindow';
const RETRY_MS = 300;
const RETRY_MAX = 10;
const COMPACT = { width: 460, height: 520 };
const MIN = { width: 320, height: 220 };

const STYLE = `
#${LAYER_ID}{position:fixed;z-index:2147483000;display:flex;flex-direction:column;resize:both;
  min-width:${MIN.width}px;min-height:${MIN.height}px;max-width:100vw;max-height:100vh;
  font:13px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2937;background:#fff;border:1px solid #d1d5db;
  border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.18);overflow:hidden}
#${LAYER_ID}.pa-dark{color:#e5e7eb;background:#111827;border-color:#374151}
#${LAYER_ID}.pa-collapsed{resize:none;min-height:0;height:auto!important}
#${LAYER_ID}.pa-collapsed>:not(.pa-head){display:none}
#${LAYER_ID} button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:2px 6px;border-radius:4px}
#${LAYER_ID} button:hover:not(:disabled){background:rgba(127,127,127,.18)}
#${LAYER_ID} button:disabled{opacity:.35;cursor:default}
#${LAYER_ID} .pa-head{display:flex;align-items:center;gap:2px;padding:6px 8px;border-bottom:1px solid rgba(127,127,127,.25);font-weight:600;cursor:move;user-select:none}
#${LAYER_ID} .pa-title{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${LAYER_ID} .pa-sub{font-weight:400;opacity:.6;margin-left:6px}
#${LAYER_ID} .pa-bar{display:flex;gap:4px;padding:6px 8px;border-bottom:1px solid rgba(127,127,127,.25);align-items:center}
#${LAYER_ID} input[type=search]{flex:1;min-width:0;font:inherit;color:inherit;background:transparent;border:1px solid rgba(127,127,127,.4);border-radius:4px;padding:2px 6px}
#${LAYER_ID} .pa-tab[aria-pressed=true]{background:rgba(59,130,246,.18);font-weight:600}
#${LAYER_ID} .pa-body{flex:1;overflow:auto;padding:8px 10px;min-height:0}
#${LAYER_ID} .pa-msg{padding:6px 0;opacity:.75}
#${LAYER_ID} .pa-warn{margin:0 0 10px;padding:6px 8px;border-radius:6px;background:#fef3c7;color:#92400e;font-size:12px}
#${LAYER_ID}.pa-dark .pa-warn{background:#78350f;color:#fde68a}
#${LAYER_ID} .pa-warn ul{margin:0;padding-left:16px}
#${LAYER_ID} .pa-intent{margin:0 0 12px;font-size:14px;font-weight:500;padding:8px 10px;border-left:3px solid #3b82f6;background:rgba(59,130,246,.07);border-radius:0 6px 6px 0}
#${LAYER_ID} h4{margin:12px 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.04em;opacity:.7}
#${LAYER_ID} .pa-user{margin:0 0 6px}
#${LAYER_ID} .pa-user b{font-weight:600}
#${LAYER_ID} .pa-dim{opacity:.7}
#${LAYER_ID} details{margin:0 0 6px}
#${LAYER_ID} summary{cursor:pointer}
#${LAYER_ID} .pa-card{border:1px solid rgba(127,127,127,.25);border-radius:6px;padding:6px 8px;margin:0 0 8px}
#${LAYER_ID} .pa-card.pa-flash{animation:pa-flash 1.2s ease-out}
@keyframes pa-flash{from{background:rgba(245,158,11,.35)}to{background:transparent}}
#${LAYER_ID} .pa-card-head{display:flex;gap:6px;align-items:baseline;flex-wrap:wrap}
#${LAYER_ID} .pa-name{font-weight:600}
#${LAYER_ID} .pa-badge{font-size:11px;padding:0 6px;border-radius:8px;background:rgba(127,127,127,.18);white-space:nowrap}
#${LAYER_ID} .pa-badge-primary{background:rgba(59,130,246,.2)}
#${LAYER_ID} .pa-badge-load{background:rgba(16,185,129,.2)}
#${LAYER_ID} .pa-line{margin:3px 0 0}
#${LAYER_ID} .pa-label{opacity:.65;margin-right:4px}
#${LAYER_ID} .pa-org{margin:4px 0 0 12px}
#${LAYER_ID} .pa-chip{display:inline-block;font-size:11px;padding:0 6px;margin:2px 4px 0 0;border:1px solid rgba(127,127,127,.35);border-radius:8px}
#${LAYER_ID} .pa-rules{margin:4px 0 0;padding-left:16px}
#${LAYER_ID} .pa-rules li{margin:2px 0}
#${LAYER_ID} .pa-missing{color:#b45309;font-style:italic}
#${LAYER_ID}.pa-dark .pa-missing{color:#fbbf24}
#${LAYER_ID} code,#${LAYER_ID} .pa-tech{font:11px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;opacity:.6}
#${LAYER_ID} .pa-link{color:#2563eb;padding:0 2px;text-decoration:underline}
#${LAYER_ID}.pa-dark .pa-link{color:#93c5fd}
#${LAYER_ID} .pa-toast{position:absolute;left:8px;right:8px;bottom:8px;padding:4px 8px;border-radius:4px;background:#111827;color:#fff;opacity:.95}
#${LAYER_ID}.pa-dark .pa-toast{background:#e5e7eb;color:#111827}
`;

// ─── Window ─────────────────────────────────────────────────────────────────

type Message = 'notStudio' | 'noPage' | 'searching' | 'loading' | 'noTarget' | null;

class PageAboutWindow {
  private root?: HTMLDivElement;
  private titleText?: HTMLSpanElement;
  private titleSub?: HTMLSpanElement;
  private deviceBadge?: HTMLSpanElement;
  private copyBtn?: HTMLButtonElement;
  private searchInput?: HTMLInputElement;
  private tabs = new Map<SpecTab, HTMLButtonElement>();
  private body?: HTMLDivElement;

  private view: SpecTab = 'goal';
  private search = '';
  private message: Message = null;
  private result: IAboutResult | null = null;
  /** The files of a page are read once per opening: page key → its loading. */
  private cache = new Map<string, Promise<IAboutResult>>();
  private token = 0;

  private host: HTMLElement | null = null;
  private page: Element | null = null;
  private hostObserver?: MutationObserver;
  private shellObserver?: MutationObserver;
  private sizeObserver?: ResizeObserver;
  private retries = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private toastTimer?: ReturnType<typeof setTimeout>;
  private prefsTimer?: ReturnType<typeof setTimeout>;
  private prefs: IWindowPrefs = readWindowPrefs(PREFS_KEY);
  private flashRequest: string | null = null;

  private readonly onTabChange = (): void => {
    this.retries = 0;
    void this.resolve();
  };

  open(): void {
    this.build();
    window.addEventListener(NAV3_TAB_CHANGE_EVENT, this.onTabChange);
    const shellEl = studioShell();
    if (shellEl) {
      this.shellObserver = new MutationObserver(() => {
        if (!isStudioMode()) {
          closePageAboutWindow();
          return;
        }
        this.onTabChange();
      });
      this.shellObserver.observe(shellEl, { attributes: true, attributeFilter: ['data-studio-mode'] });
    }
    void this.resolve();
  }

  close(): void {
    window.removeEventListener(NAV3_TAB_CHANGE_EVENT, this.onTabChange);
    this.shellObserver?.disconnect();
    this.hostObserver?.disconnect();
    this.sizeObserver?.disconnect();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (this.prefsTimer) clearTimeout(this.prefsTimer);
    this.token++;
    this.root?.remove();
    this.root = undefined;
  }

  // ─── Page on screen ───

  private watchHost(host: HTMLElement | null): void {
    if (host === this.host) return;
    this.hostObserver?.disconnect();
    this.host = host;
    if (!host) return;
    // A route change inside the same tab swaps the host's child (the page) without a tab event.
    this.hostObserver = new MutationObserver(() => {
      if (this.host?.firstElementChild === this.page) return;
      this.retries = 0;
      void this.resolve();
    });
    this.hostObserver.observe(host, { childList: true });
  }

  private async resolve(): Promise<void> {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    const token = ++this.token;
    this.result = null;

    if (!isStudioMode() || !hasStudioFiles()) return this.show('notStudio');

    const host = activeHost();
    this.watchHost(host);
    if (!host || host.hasAttribute('data-studio-no-edit')) {
      this.page = null;
      return this.show('noPage');
    }
    this.page = host.firstElementChild;
    const tag = this.page?.tagName.toLowerCase() ?? '';
    if (!tag.includes('-')) {
      // The page may still be mounting after a tab change.
      if (this.retries++ < RETRY_MAX) {
        this.retryTimer = setTimeout(() => { void this.resolve(); }, RETRY_MS);
        return this.show('searching');
      }
      return this.show('noPage');
    }

    this.show('loading');
    const boot = siteProjectFromBoot((window as { collabBoot?: { projectId?: string | number; clientProjectId?: string | number } }).collabBoot);
    let target: IAboutTarget | null = null;
    try {
      target = await resolveTarget(projectOfTag(tag), boot, tag, window.location.pathname);
    } catch (error) {
      console.error('[pageAbout] page could not be resolved', error);
    }
    if (token !== this.token) return;
    if (!target) return this.show('noTarget');

    const key = `${target.project}|${target.module}|${target.page}|${target.device ?? ''}|${target.source}`;
    let loading = this.cache.get(key);
    if (!loading) {
      loading = loadPageSpec(target);
      this.cache.set(key, loading);
      loading.catch(() => this.cache.delete(key));
    }
    try {
      const result = await loading;
      if (token !== this.token) return;
      this.result = result;
      this.message = null;
      this.renderAll();
    } catch (error) {
      console.error('[pageAbout] page specification could not be read', error);
      if (token === this.token) this.show('noTarget');
    }
  }

  private show(message: Message): void {
    this.message = message;
    this.renderAll();
  }

  // ─── DOM ───

  private build(): void {
    if (!document.getElementById(STYLE_ID)) {
      const style = el('style');
      style.id = STYLE_ID;
      style.textContent = STYLE;
      document.head.append(style);
    }
    const c = copy();
    const root = el('div');
    root.id = LAYER_ID;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', c.title);
    const dark = this.prefs.theme ? this.prefs.theme === 'dark' : document.documentElement.classList.contains('dark');
    root.classList.toggle('pa-dark', dark);

    // header
    const head = el('div', 'pa-head');
    const title = el('span', 'pa-title');
    this.titleText = el('span');
    this.titleSub = el('span', 'pa-sub');
    title.append(this.titleText, this.titleSub);
    this.deviceBadge = el('span', 'pa-badge');
    this.deviceBadge.hidden = true;
    this.copyBtn = button('⧉', c.copyText);
    this.copyBtn.addEventListener('click', () => { void this.copySpec(); });
    const theme = button('◐', c.theme);
    theme.addEventListener('click', () => {
      const next = !root.classList.contains('pa-dark');
      root.classList.toggle('pa-dark', next);
      this.prefs.theme = next ? 'dark' : 'light';
      writeWindowPrefs(PREFS_KEY, this.prefs);
    });
    const collapse = button('▁', c.collapse);
    collapse.addEventListener('click', () => {
      const collapsed = root.classList.toggle('pa-collapsed');
      collapse.textContent = collapsed ? '▔' : '▁';
    });
    const close = button('✕', c.close);
    close.addEventListener('click', () => closePageAboutWindow());
    head.append(title, this.deviceBadge, this.copyBtn, theme, collapse, close);
    head.addEventListener('pointerdown', (ev) => startWindowDrag(root, ev, COMPACT, () => this.rememberLater()));

    // search + tabs
    const bar = el('div', 'pa-bar');
    const input = el('input');
    input.type = 'search';
    input.placeholder = `🔍 ${c.search}`;
    input.addEventListener('input', () => {
      this.search = input.value;
      this.renderBody();
    });
    bar.append(input);
    for (const [tab, label] of [['goal', c.goal], ['actions', c.actions], ['rules', c.rules]] as const) {
      const node = button(label, '', 'pa-tab');
      node.addEventListener('click', () => this.setView(tab));
      this.tabs.set(tab, node);
      bar.append(node);
    }

    const body = el('div', 'pa-body');
    body.addEventListener('click', (ev) => this.onBodyClick(ev));

    root.append(head, bar, body);
    document.body.append(root);
    this.root = root;
    this.searchInput = input;
    this.body = body;

    placeWindow(root, this.prefs, COMPACT, MIN, 'top');
    this.sizeObserver = new ResizeObserver(() => this.rememberLater());
    this.sizeObserver.observe(root);
  }

  focusSearch(): void {
    this.searchInput?.focus();
  }

  private setView(view: SpecTab): void {
    this.view = view;
    this.renderAll();
  }

  private renderAll(): void {
    this.renderHead();
    for (const [tab, node] of this.tabs) node.setAttribute('aria-pressed', String(tab === this.view));
    this.renderBody();
  }

  private renderHead(): void {
    const c = copy();
    const target = this.result?.target;
    if (this.titleText) this.titleText.textContent = target ? `${c.title} · ${target.module} › ${target.page}` : c.title;
    if (this.titleSub) this.titleSub.textContent = target?.title ?? '';
    if (this.deviceBadge) {
      this.deviceBadge.hidden = !target?.device;
      this.deviceBadge.textContent = target?.device ?? '';
    }
    if (this.copyBtn) this.copyBtn.disabled = !this.result;
  }

  private renderBody(): void {
    const body = this.body;
    if (!body) return;
    body.replaceChildren();
    const c = copy();
    if (this.message || !this.result) {
      body.append(el('div', 'pa-msg', c[this.message ?? 'loading']));
      return;
    }
    this.renderWarnings(body, this.result.spec.warnings.filter((w) => w.tab === this.view));
    if (this.view === 'goal') this.renderGoal(body);
    else if (this.view === 'actions') this.renderActions(body);
    else this.renderRules(body);
    if (this.flashRequest) this.flashAction(this.flashRequest);
  }

  private renderWarnings(body: HTMLElement, warnings: readonly ISpecWarning[]): void {
    if (!warnings.length) return;
    const c = copy();
    const box = el('div', 'pa-warn');
    const list = el('ul');
    for (const w of warnings) list.append(el('li', '', c.warning[w.kind](w.subject)));
    box.append(list);
    body.append(box);
  }

  // ─── Goal ───

  private renderGoal(body: HTMLElement): void {
    const c = copy();
    const spec = this.result!.spec;
    const q = this.search;
    let shown = 0;

    if (matchesSearch(q, spec.intent)) {
      body.append(spec.intent ? el('p', 'pa-intent', spec.intent) : el('div', 'pa-msg', c.noIntent));
      if (spec.intent) shown++;
    }

    const users = spec.users.filter((u) => matchesSearch(q, u.title, u.description, u.id));
    if (users.length) {
      body.append(el('h4', '', c.users));
      for (const u of users) {
        const line = el('div', 'pa-user');
        line.append(el('b', '', u.title));
        if (u.description) line.append(document.createTextNode(` — ${u.description}`));
        body.append(line);
        shown++;
      }
    }

    const sections = spec.sections.filter((s) => matchesSearch(q, s.purpose, s.id, ...s.organisms.flatMap((o) => [o.text, o.name, ...o.intents])));
    if (sections.length || !q) body.append(el('h4', '', c.sections));
    if (!spec.sections.length && !q) body.append(el('div', 'pa-msg', c.noSections));
    for (const s of sections) {
      shown++;
      const card = el('div', 'pa-card');
      const headLine = el('div', 'pa-card-head');
      if (s.priority) headLine.append(el('span', `pa-badge${s.priority === 'secondary' ? '' : ' pa-badge-primary'}`, c.priority(s.priority)));
      headLine.append(el('span', '', s.purpose || s.id));
      card.append(headLine);
      if (s.organisms.length) {
        const details = el('details');
        details.open = !!q.trim();
        const summary = el('summary', 'pa-dim', s.organisms.map((o) => o.name).join(', '));
        details.append(summary);
        for (const o of s.organisms) {
          const org = el('div', 'pa-org');
          const name = el('div');
          name.append(el('span', 'pa-name', o.name));
          if (o.kind) name.append(document.createTextNode(' '), el('span', 'pa-badge', o.kind));
          org.append(name);
          if (o.text) org.append(el('div', 'pa-line', o.text));
          if (o.intents.length) {
            const chips = el('div');
            for (const intent of o.intents) chips.append(el('span', 'pa-chip', readableName(intent)));
            org.append(chips);
          }
          details.append(org);
        }
        card.append(details);
      }
      card.append(el('div', 'pa-tech', s.id));
      body.append(card);
    }

    if (q.trim() && shown === 0) body.append(el('div', 'pa-msg', c.noMatch));
  }

  // ─── Actions ───

  private actionMatches(a: ISpecAction): boolean {
    return matchesSearch(
      this.search,
      a.label, a.request, a.purpose, a.section, a.organism,
      ...a.details.map((d) => d.text),
      ...a.rules.flatMap((r) => [r.text, r.name]),
      ...a.actors.map((x) => x.title),
    );
  }

  private renderActions(body: HTMLElement): void {
    const c = copy();
    const spec = this.result!.spec;
    if (!spec.actions.length) {
      body.append(el('div', 'pa-msg', c.noActions));
      return;
    }
    const list = spec.actions.filter((a) => this.actionMatches(a));
    if (!list.length) {
      body.append(el('div', 'pa-msg', c.noMatch));
      return;
    }
    const group = (title: string, items: ISpecAction[]) => {
      if (!items.length) return;
      body.append(el('h4', '', title));
      for (const a of items) body.append(this.actionCard(a));
    };
    group(c.does, list.filter((a) => a.kind === 'cmd'));
    group(c.queries, list.filter((a) => a.kind !== 'cmd'));
  }

  private actionCard(a: ISpecAction): HTMLElement {
    const c = copy();
    const card = el('div', 'pa-card');
    card.dataset.request = a.request;
    const head = el('div', 'pa-card-head');
    head.append(el('span', 'pa-name', a.label));
    if (a.onLoad) head.append(el('span', 'pa-badge pa-badge-load', c.onLoad));
    head.append(el('span', 'pa-tech', a.request));
    card.append(head);
    if (a.purpose) card.append(el('div', 'pa-line', a.purpose));
    if (a.section || a.organism) {
      const where = el('div', 'pa-line');
      where.append(el('span', 'pa-label', `${c.where}:`), document.createTextNode([a.section, a.organism].filter(Boolean).join(' › ')));
      card.append(where);
    }
    if (a.actors.length) {
      const who = el('div', 'pa-line');
      who.append(el('span', 'pa-label', `${c.who}:`));
      a.actors.forEach((x, i) => {
        const name = el('span', '', `${i ? ', ' : ''}${x.title}`);
        if (x.description) name.title = x.description;
        who.append(name);
      });
      if (a.scope) who.append(document.createTextNode(` (${c.scope(a.scope)})`));
      card.append(who);
    }
    if (a.rules.length) {
      const rules = el('ul', 'pa-rules');
      for (const r of a.rules) {
        const li = el('li');
        if (r.text) li.append(document.createTextNode(r.text));
        else li.append(el('span', 'pa-missing', c.ruleNoText));
        li.append(document.createTextNode(' '), el('code', '', r.name));
        rules.append(li);
      }
      card.append(rules);
    }
    if (a.details.length) {
      const details = el('details');
      details.append(el('summary', 'pa-dim', c.more));
      for (const d of a.details) {
        const line = el('div', 'pa-line');
        line.append(el('span', 'pa-label', `${d.label}:`), document.createTextNode(d.text));
        details.append(line);
      }
      card.append(details);
    }
    return card;
  }

  // ─── Rules ───

  private renderRules(body: HTMLElement): void {
    const c = copy();
    const spec = this.result!.spec;
    const labelOf = new Map(spec.actions.map((a) => [a.request, a.label]));
    const rules = spec.rules.filter((r) => matchesSearch(this.search, r.text, r.name, ...r.actions.map((x) => labelOf.get(x) ?? x)));
    if (!spec.rules.length) body.append(el('div', 'pa-msg', c.noRules));
    else if (!rules.length && this.search.trim()) body.append(el('div', 'pa-msg', c.noMatch));
    for (const r of rules) {
      const card = el('div', 'pa-card');
      card.append(r.text ? el('div', '', r.text) : el('div', 'pa-missing', c.ruleNoText));
      const used = el('div', 'pa-line');
      used.append(el('span', 'pa-label', `${c.usedIn}:`));
      r.actions.forEach((request, i) => {
        if (i) used.append(document.createTextNode(', '));
        const link = button(labelOf.get(request) ?? readableName(request), request, 'pa-link');
        link.dataset.goto = request;
        used.append(link);
      });
      card.append(used, el('div', 'pa-tech', r.name));
      body.append(card);
    }

    const others = (spec.otherRules ?? []).filter((r) => matchesSearch(this.search, r.text, r.name));
    if (others.length) {
      const details = el('details');
      details.open = !!this.search.trim();
      details.append(el('summary', '', c.otherRules(others.length)), el('div', 'pa-line pa-dim', c.otherRulesHint));
      for (const r of others) {
        const card = el('div', 'pa-card');
        card.append(el('div', '', r.text), el('div', 'pa-tech', r.name));
        details.append(card);
      }
      body.append(details);
    }
  }

  // ─── Clicks ───

  private onBodyClick(ev: MouseEvent): void {
    const target = ev.target instanceof Element ? ev.target : null;
    const link = target?.closest<HTMLElement>('[data-goto]');
    if (!link?.dataset.goto) return;
    this.flashRequest = link.dataset.goto;
    // The action may be filtered out by the search: clear it so the card is there.
    if (this.searchInput && this.search) {
      this.search = '';
      this.searchInput.value = '';
    }
    this.setView('actions');
  }

  private flashAction(request: string): void {
    this.flashRequest = null;
    const card = Array.from(this.body?.querySelectorAll<HTMLElement>('[data-request]') ?? []).find((node) => node.dataset.request === request);
    if (!card) return;
    card.scrollIntoView({ block: 'center' });
    card.classList.remove('pa-flash');
    void card.offsetWidth;
    card.classList.add('pa-flash');
  }

  private async copySpec(): Promise<void> {
    if (!this.result) return;
    const labels = isPortuguese() ? MARKDOWN_LABELS.pt : MARKDOWN_LABELS.en;
    const ok = await writeClipboard(specMarkdown(this.result.target, this.result.spec, labels));
    this.toast(ok ? copy().copied : copy().copyFailed);
  }

  private toast(text: string): void {
    if (!this.root) return;
    this.root.querySelector('.pa-toast')?.remove();
    const node = el('div', 'pa-toast', text);
    node.addEventListener('click', () => node.remove());
    this.root.append(node);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => node.remove(), 1500);
  }

  // ─── Position ───

  private rememberLater(): void {
    if (this.prefsTimer) clearTimeout(this.prefsTimer);
    this.prefsTimer = setTimeout(() => {
      const root = this.root;
      if (!root || root.classList.contains('pa-collapsed')) return;
      this.prefs = prefsFromRect(root, this.prefs);
      writeWindowPrefs(PREFS_KEY, this.prefs);
      // Keep the header reachable after a resize that pushed it off screen.
      moveWindowTo(root, this.prefs.left ?? 0, this.prefs.top ?? 0, COMPACT);
    }, 300);
  }
}

// ─── Toggle ─────────────────────────────────────────────────────────────────

let current: PageAboutWindow | null = null;

function closePageAboutWindow(): void {
  current?.close();
  current = null;
}

export function togglePageAboutWindow(): void {
  if (current) {
    closePageAboutWindow();
    return;
  }
  current = new PageAboutWindow();
  current.open();
  current.focusSearch();
}
