/// <mls fileReference="_102033_/l2/cbe/pageAbout/pageAboutSpec.ts" enhancement="_blank" />
// "Sobre esta página" (collabMyFiles/sobrePaginaIdeia.md): the PURE part. Gets the text of the files
// a generated page already has and returns the page's specification: goal, screen parts, actions with
// their rules and actors, the rules without repetition, the module rules the page does not cite, and
// the warnings where the files do not agree. Also the Markdown of "copy as text".
//
// Nothing here names a module, page, rule or actor: everything is read from the files, which are found
// by the generator's conventions (pageAboutPaths).
//
//   page defs   l2/<module>/web/<desktop|mobile>/<folder>/<page>.defs.ts   intent, sections, organisms
//   shared      l2/<module>/web/shared/<page>.defs.ts                      requests.<name>.kind / trigger
//   contract    l2/<module>/web/contracts/<page>.defs.ts                   '<module>.<page>.<request>': { kind, rules, access }
//   rules       l4/<module>/rules.defs.ts                                  rules.<name>: text
//   access      l4/<module>/access.defs.ts                                 actors[]: actorId, title, description

// ─── Page on screen → files ─────────────────────────────────────────────────

export type Device = 'desktop' | 'mobile';

export interface IConfigPage {
  pageId?: unknown;
  route?: unknown;
  source?: unknown;
  definition?: unknown;
  componentTag?: unknown;
  title?: unknown;
  actors?: unknown;
}

export interface IAboutTarget {
  project: number;
  module: string;
  page: string;
  title: string;
  /** Actors of the page in config.json. */
  actors: string[];
  /** The version on screen; null when it cannot be told (page found by route only). */
  device: Device | null;
  /** `l2/<module>/web/<device>/<folder>/<page>.ts`; empty when the page is not in config.json. */
  source: string;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function strList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.length > 0) : [];
}

export function deviceOfPath(path: string): Device | null {
  const match = /\/(desktop|mobile)\//u.exec(path);
  return match ? (match[1] as Device) : null;
}

function deviceOfTag(tag: string): Device | null {
  const match = /--(desktop|mobile)--/u.exec(tag);
  return match ? (match[1] as Device) : null;
}

/** The same path in the other device's folder (`/desktop/` ↔ `/mobile/`). */
export function swapDevice(path: string, to: Device): string {
  return path.replace(/\/(desktop|mobile)\//u, `/${to}/`);
}

/** `projects[project].modules[]` of a parsed l5/config.json, as { moduleId, pages }. */
export function configModules(config: unknown, project: number): Array<{ moduleId: string; pages: IConfigPage[] }> {
  if (!config || typeof config !== 'object') return [];
  const projects = (config as { projects?: Record<string, unknown> }).projects;
  const entry = projects?.[String(project)] as { modules?: unknown } | undefined;
  if (!entry || !Array.isArray(entry.modules)) return [];
  const out: Array<{ moduleId: string; pages: IConfigPage[] }> = [];
  for (const mod of entry.modules) {
    if (!mod || typeof mod !== 'object') continue;
    const record = mod as { moduleId?: unknown; frontend?: { pages?: unknown } };
    const pages = Array.isArray(record.frontend?.pages) ? (record.frontend.pages as unknown[]).filter((p): p is IConfigPage => !!p && typeof p === 'object') : [];
    out.push({ moduleId: str(record.moduleId), pages });
  }
  return out;
}

function targetFrom(project: number, moduleId: string, page: IConfigPage, device: Device | null): IAboutTarget {
  const configSource = str(page.source);
  const listed = deviceOfPath(configSource);
  return {
    project,
    module: moduleId,
    page: str(page.pageId) || configSource.split('/').pop()?.replace(/\.ts$/u, '') || '',
    title: str(page.title),
    actors: strList(page.actors),
    device: device ?? listed,
    source: device && listed && device !== listed ? swapDevice(configSource, device) : configSource,
  };
}

/**
 * The page on screen, from its element tag and the project's config.json. config.json lists one
 * version of each page (its componentTag); the other version has the same tag with the other device
 * segment. Plan B: `/<module>/<page>` from the route, without a source (no page defs then).
 */
export function findAboutTarget(config: unknown, project: number, tag: string, pathname: string): IAboutTarget | null {
  const modules = configModules(config, project);
  const lower = tag.toLowerCase();
  const device = deviceOfTag(lower);
  const candidates = [lower];
  if (device) candidates.push(lower.replace(`--${device}--`, `--${device === 'desktop' ? 'mobile' : 'desktop'}--`));
  for (const candidate of candidates) {
    for (const mod of modules) {
      const page = mod.pages.find((p) => str(p.componentTag).toLowerCase() === candidate);
      if (page) return targetFrom(project, mod.moduleId, page, device);
    }
  }
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  for (const mod of modules) {
    if (mod.moduleId !== parts[0]) continue;
    const page = mod.pages.find((p) => str(p.pageId) === parts[1] || str(p.route).replace(/\/+$/u, '').endsWith(`/${parts[0]}/${parts[1]}`));
    if (page) return targetFrom(project, mod.moduleId, page, device);
  }
  return { project, module: parts[0], page: parts[1], title: '', actors: [], device, source: '' };
}

export interface IAboutPaths {
  /** The defs of the version on screen; empty without a source. */
  pageDefs: string;
  /** The defs of the other version, read when the first is missing. */
  otherPageDefs: string;
  shared: string;
  contract: string;
  rules: string;
  access: string;
}

/** Where each file is, by the generator's conventions. */
export function pageAboutPaths(target: IAboutTarget): IAboutPaths {
  const pageDefs = target.source ? target.source.replace(/\.ts$/u, '.defs.ts') : '';
  const device = deviceOfPath(pageDefs);
  // `l2/<module>/web/<device>/<folder>/<page>.ts` → `l2/<module>/web`; by convention without a source.
  const webMatch = /^(.*)\/(desktop|mobile)\/[^/]+\/[^/]+$/u.exec(target.source);
  const web = webMatch ? webMatch[1] : `l2/${target.module}/web`;
  return {
    pageDefs,
    otherPageDefs: device ? swapDevice(pageDefs, device === 'desktop' ? 'mobile' : 'desktop') : '',
    shared: `${web}/shared/${target.page}.defs.ts`,
    contract: `${web}/contracts/${target.page}.defs.ts`,
    rules: `l4/${target.module}/rules.defs.ts`,
    access: `l4/${target.module}/access.defs.ts`,
  };
}

// ─── Reading a .defs.ts without running it ──────────────────────────────────

/** Index just past the brace/bracket that closes the one at `open`; -1 when unbalanced. Skips strings and comments. */
function matchClose(src: string, open: number): number {
  const stack: string[] = [];
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(src, i);
      if (i < 0) return -1;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      const nl = src.indexOf('\n', i);
      if (nl < 0) return -1;
      i = nl;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) return -1;
      i = end + 1;
      continue;
    }
    if (ch === '{' || ch === '[') stack.push(ch === '{' ? '}' : ']');
    else if (ch === '}' || ch === ']') {
      if (stack.pop() !== ch) return -1;
      if (stack.length === 0) return i + 1;
    }
  }
  return -1;
}

/** Index of the closing quote of the string starting at `start`; -1 when it never closes. */
function skipString(src: string, start: number): number {
  const quote = src[start];
  for (let i = start + 1; i < src.length; i++) {
    if (src[i] === '\\') { i++; continue; }
    if (src[i] === quote) return i;
  }
  return -1;
}

/**
 * Object-literal TypeScript → JSON text: drops comments and trailing commas, quotes bare keys and turns
 * single-quoted strings into double-quoted. The generated defs are already JSON; this covers a
 * hand-touched one.
 */
export function literalToJson(text: string): string {
  let out = '';
  const lastSignificant = () => out.replace(/\s+$/u, '').slice(-1);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      const end = skipString(text, i);
      if (end < 0) return out + text.slice(i);
      out += text.slice(i, end + 1);
      i = end;
      continue;
    }
    if (ch === "'") {
      const end = skipString(text, i);
      if (end < 0) return out + text.slice(i);
      const inner = text.slice(i + 1, end).replace(/\\'/gu, "'").replace(/"/gu, '\\"');
      out += `"${inner}"`;
      i = end;
      continue;
    }
    if (ch === '/' && text[i + 1] === '/') {
      const nl = text.indexOf('\n', i);
      i = nl < 0 ? text.length : nl - 1;
      continue;
    }
    if (ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end < 0 ? text.length : end + 1;
      continue;
    }
    if (ch === '}' || ch === ']') {
      // trailing comma
      out = out.replace(/,(\s*)$/u, '$1');
      out += ch;
      continue;
    }
    if (/[A-Za-z_$]/u.test(ch) && (lastSignificant() === '{' || lastSignificant() === ',')) {
      const key = /^[A-Za-z_$][\w$]*(?=\s*:)/u.exec(text.slice(i));
      if (key) {
        out += `"${key[0]}"`;
        i += key[0].length - 1;
        continue;
      }
    }
    out += ch;
  }
  return out;
}

/**
 * The object a defs file exports (`export const <name> = { ... }`), parsed. Null when there is no
 * such object or it cannot be read as JSON.
 */
export function readDefsObject(source: string): Record<string, unknown> | null {
  const match = /export\s+const\s+[A-Za-z_$][\w$]*\s*(?::[^=]+)?=\s*\{/u.exec(source);
  if (!match) return null;
  const open = match.index + match[0].length - 1;
  const close = matchClose(source, open);
  if (close < 0) return null;
  const text = source.slice(open, close);
  for (const candidate of [text, literalToJson(text)]) {
    try {
      const value: unknown = JSON.parse(candidate);
      if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
    } catch {
      // try the tolerant form next
    }
  }
  return null;
}

// ─── Reading the contract ───────────────────────────────────────────────────

export interface IContractEntry {
  request: string;
  kind: string;
  rules: string[];
  actors: string[];
  scope: string;
  /** The `Label: text` parts of the comment above the entry, in order (Finalidade, Entrada, ...). */
  parts: Array<{ label: string; text: string }>;
  /** Comment text with no `Label:` (older contracts): shown as the purpose. */
  plain: string;
}

function quotedList(text: string): string[] {
  return [...text.matchAll(/['"]([^'"]+)['"]/gu)].map((m) => m[1]);
}

/** The comment `/** ... *\/` that ends right before `index` (only blanks in between); '' when there is none. */
function commentBefore(src: string, index: number): string {
  const before = src.slice(0, index).replace(/\s+$/u, '');
  if (!before.endsWith('*/')) return '';
  const start = before.lastIndexOf('/**');
  if (start < 0) return '';
  return before
    .slice(start + 3, before.length - 2)
    .split('\n')
    .map((line) => line.replace(/^\s*\*\s?/u, '').trim())
    .join('\n')
    .trim();
}

function commentParts(comment: string): { parts: Array<{ label: string; text: string }>; plain: string } {
  const parts: Array<{ label: string; text: string }> = [];
  const plain: string[] = [];
  for (const line of comment.split('\n')) {
    const match = /^([A-ZÀ-Ý][\p{L} ]{1,30}):\s+(.*)$/u.exec(line);
    if (match) parts.push({ label: match[1], text: match[2].trim() });
    else if (parts.length) parts[parts.length - 1].text += line ? ` ${line}` : '';
    else if (line) plain.push(line);
  }
  return { parts, plain: plain.join(' ') };
}

/**
 * The entries `'<module>.<page>.<request>': { kind; rules; access }` of a generated contract, in file
 * order. The contract is a TypeScript interface, read by that fixed generated shape.
 */
export function readContract(source: string, module: string, page: string): IContractEntry[] {
  const out: IContractEntry[] = [];
  const prefix = `${module}.${page}.`;
  const pattern = /['"]([^'"\n]+)['"]\s*:\s*\{/gu;
  for (const match of source.matchAll(pattern)) {
    const key = match[1];
    if (!key.startsWith(prefix) || key.length === prefix.length) continue;
    const open = (match.index ?? 0) + match[0].length - 1;
    const close = matchClose(source, open);
    if (close < 0) continue;
    const body = source.slice(open, close);
    const kind = /\bkind\s*:\s*['"]([^'"]+)['"]/u.exec(body)?.[1] ?? '';
    const rulesMatch = /\brules\s*:\s*\[([^\]]*)\]/u.exec(body);
    const accessOpen = /\baccess\s*:\s*\{/u.exec(body);
    let actors: string[] = [];
    let scope = '';
    if (accessOpen) {
      const aOpen = accessOpen.index + accessOpen[0].length - 1;
      const aClose = matchClose(body, aOpen);
      const access = aClose > 0 ? body.slice(aOpen, aClose) : '';
      const actorsMatch = /\bactors\s*:\s*\[([^\]]*)\]/u.exec(access);
      actors = actorsMatch ? quotedList(actorsMatch[1]) : [];
      scope = /\bscope\s*:\s*['"]([^'"]+)['"]/u.exec(access)?.[1] ?? '';
    }
    const { parts, plain } = commentParts(commentBefore(source, match.index ?? 0));
    out.push({ request: key.slice(prefix.length), kind, rules: rulesMatch ? quotedList(rulesMatch[1]) : [], actors, scope, parts, plain });
  }
  return out;
}

// ─── Specification ──────────────────────────────────────────────────────────

export type FileRole = 'pageDefs' | 'shared' | 'contract' | 'rules' | 'access';

/** Text of each file, or null when it is missing. */
export interface IAboutSources {
  pageDefs: string | null;
  shared: string | null;
  contract: string | null;
  rules: string | null;
  access: string | null;
  /** The page defs came from the other device's folder (the one on screen has none). */
  pageDefsFromOtherDevice?: boolean;
}

export interface ISpecOrganism {
  name: string;
  kind: string;
  text: string;
  intents: string[];
}

export interface ISpecSection {
  id: string;
  priority: string;
  purpose: string;
  organisms: ISpecOrganism[];
}

export interface ISpecActor {
  id: string;
  title: string;
  description: string;
}

export interface ISpecAction {
  request: string;
  kind: string;
  trigger: string;
  onLoad: boolean;
  label: string;
  /** Section and organism of the button that fires it; empty when none was found. */
  section: string;
  organism: string;
  purpose: string;
  /** The comment parts after the purpose (Entrada, Processamento, Saída). */
  details: Array<{ label: string; text: string }>;
  actors: ISpecActor[];
  scope: string;
  rules: Array<{ name: string; text: string | null }>;
}

export interface ISpecRule {
  name: string;
  text: string | null;
  /** Requests of this page that apply it. */
  actions: string[];
}

export type WarningKind =
  | 'ruleNoText'
  | 'intentNoAction'
  | 'actionNoIntent'
  | 'actionNoRule'
  | 'unknownActor'
  | 'otherDevice'
  | 'fileMissing'
  | 'fileUnreadable';

export type SpecTab = 'goal' | 'actions' | 'rules';

export interface ISpecWarning {
  kind: WarningKind;
  tab: SpecTab;
  /** The rule, intent, request, actor or file the warning is about. */
  subject: string;
}

export interface IPageSpec {
  intent: string;
  users: ISpecActor[];
  sections: ISpecSection[];
  actions: ISpecAction[];
  rules: ISpecRule[];
  /** Rules of the module that no action of this page cites. Null when rules.defs.ts was not read. */
  otherRules: Array<{ name: string; text: string }> | null;
  warnings: ISpecWarning[];
}

/** `enviarParaRevisao` / `cmdEnviarParaRevisao` → `enviar para revisao`. */
export function readableName(id: string): string {
  const bare = /^(cmd|qry)[A-Z]/u.test(id) ? id.slice(3) : id;
  return bare
    .replace(/[_-]+/gu, ' ')
    .replace(/([a-zà-ÿ0-9])([A-Z])/gu, '$1 $2')
    .toLowerCase()
    .trim();
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

const FILE_TAB: Record<FileRole, SpecTab> = { pageDefs: 'goal', shared: 'actions', contract: 'actions', rules: 'rules', access: 'goal' };

export function buildPageSpec(target: IAboutTarget, sources: IAboutSources, paths: IAboutPaths): IPageSpec {
  const warnings: ISpecWarning[] = [];
  const warn = (kind: WarningKind, tab: SpecTab, subject: string) => {
    if (!warnings.some((w) => w.kind === kind && w.tab === tab && w.subject === subject)) warnings.push({ kind, tab, subject });
  };

  const read = (role: FileRole): Record<string, unknown> | null => {
    const text = sources[role];
    const path = role === 'pageDefs' && sources.pageDefsFromOtherDevice ? paths.otherPageDefs : paths[role];
    if (text === null) {
      if (path) warn('fileMissing', FILE_TAB[role], path);
      return null;
    }
    const parsed = readDefsObject(text);
    if (!parsed) warn('fileUnreadable', FILE_TAB[role], path);
    return parsed;
  };

  if (sources.pageDefsFromOtherDevice && paths.otherPageDefs) warn('otherDevice', 'goal', paths.otherPageDefs);

  // page defs
  const defs = read('pageDefs');
  const organismsDefs = record(defs?.organisms);
  const organism = (name: string): ISpecOrganism => {
    const o = record(organismsDefs[name]);
    const intents = Array.isArray(o.intents) ? o.intents.map((i) => str(record(i).id)).filter(Boolean) : [];
    return { name, kind: str(o.kind), text: str(o.text), intents };
  };
  const sections: ISpecSection[] = Array.isArray(defs?.sections)
    ? (defs.sections as unknown[]).map((raw) => {
      const s = record(raw);
      return { id: str(s.id), priority: str(s.priority), purpose: str(s.purpose), organisms: strList(s.organisms).map(organism) };
    })
    : [];
  /** intent id → where its button is. */
  const intentPlace = new Map<string, { section: string; organism: string }>();
  for (const section of sections) {
    for (const org of section.organisms) {
      for (const intent of org.intents) if (!intentPlace.has(intent)) intentPlace.set(intent, { section: section.id, organism: org.name });
    }
  }
  // Organisms not placed in a section still have buttons.
  for (const name of Object.keys(organismsDefs)) {
    for (const intent of organism(name).intents) if (!intentPlace.has(intent)) intentPlace.set(intent, { section: '', organism: name });
  }

  // shared
  const shared = read('shared');
  const requests = record(shared?.requests);
  const triggerOf = (request: string) => str(record(requests[request]).trigger);

  // rules and access
  const rulesDefs = read('rules');
  const ruleTexts = rulesDefs ? record(rulesDefs.rules) : null;
  const accessDefs = read('access');
  const actorDefs = new Map<string, ISpecActor>();
  if (accessDefs && Array.isArray(accessDefs.actors)) {
    for (const raw of accessDefs.actors) {
      const a = record(raw);
      const id = str(a.actorId);
      if (id) actorDefs.set(id, { id, title: str(a.title) || id, description: str(a.description) });
    }
  }
  const actor = (id: string, tab: SpecTab): ISpecActor => {
    const found = actorDefs.get(id);
    if (!found && accessDefs) warn('unknownActor', tab, id);
    return found ?? { id, title: id, description: '' };
  };
  const ruleText = (name: string): string | null => {
    if (!ruleTexts) return null;
    const text = str(ruleTexts[name]);
    if (!text) warn('ruleNoText', 'rules', name);
    return text || null;
  };

  // contract (plan B without one: the shared's requests, with no rules nor actors)
  let entries: IContractEntry[] = [];
  if (sources.contract === null) {
    if (paths.contract) warn('fileMissing', 'actions', paths.contract);
    entries = Object.keys(requests).map((request) => ({ request, kind: str(record(requests[request]).kind), rules: [], actors: [], scope: '', parts: [], plain: '' }));
  } else {
    entries = readContract(sources.contract, target.module, target.page);
    if (entries.length === 0) warn('fileUnreadable', 'actions', paths.contract);
  }

  const actions: ISpecAction[] = entries.map((entry) => {
    const trigger = triggerOf(entry.request);
    const onLoad = trigger === 'onLoad';
    const place = trigger ? intentPlace.get(trigger) : undefined;
    const [first, ...rest] = entry.parts;
    if (entry.kind === 'cmd') {
      if (defs && shared && !onLoad && !place) warn('actionNoIntent', 'actions', entry.request);
      if (sources.contract !== null && entry.rules.length === 0) warn('actionNoRule', 'actions', entry.request);
    }
    return {
      request: entry.request,
      kind: entry.kind,
      trigger,
      onLoad,
      label: readableName(place ? trigger : entry.request),
      section: place?.section ?? '',
      organism: place?.organism ?? '',
      purpose: first?.text ?? entry.plain,
      details: first ? rest : entry.parts,
      actors: entry.actors.map((id) => actor(id, 'actions')),
      scope: entry.scope,
      rules: entry.rules.map((name) => ({ name, text: ruleText(name) })),
    };
  });

  // intents with no request
  if (defs && shared) {
    const triggers = new Set(Object.keys(requests).map(triggerOf));
    for (const intent of intentPlace.keys()) if (!triggers.has(intent)) warn('intentNoAction', 'actions', intent);
  }

  // rules without repetition: commands first, then queries
  const rules: ISpecRule[] = [];
  const byName = new Map<string, ISpecRule>();
  const ordered = [...actions.filter((a) => a.kind === 'cmd'), ...actions.filter((a) => a.kind !== 'cmd')];
  for (const action of ordered) {
    for (const rule of action.rules) {
      let item = byName.get(rule.name);
      if (!item) {
        item = { name: rule.name, text: rule.text, actions: [] };
        byName.set(rule.name, item);
        rules.push(item);
      }
      if (!item.actions.includes(action.request)) item.actions.push(action.request);
    }
  }
  const otherRules = ruleTexts
    ? Object.keys(ruleTexts).filter((name) => !byName.has(name)).map((name) => ({ name, text: str(ruleTexts[name]) }))
    : null;

  return {
    intent: str(defs?.intent),
    users: target.actors.map((id) => actor(id, 'goal')),
    sections,
    actions,
    rules,
    otherRules,
    warnings,
  };
}

/** True when the normalized `needle` is in any of the texts (case and accents ignored). */
export function matchesSearch(needle: string, ...texts: Array<string | null | undefined>): boolean {
  const n = normalize(needle);
  if (!n) return true;
  return texts.some((text) => !!text && normalize(text).includes(n));
}

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/gu, '').toLowerCase().trim();
}

// ─── Copy as text ───────────────────────────────────────────────────────────

export interface IMarkdownLabels {
  title: string;
  goal: string;
  users: string;
  sections: string;
  actions: string;
  does: string;
  queries: string;
  onLoad: string;
  where: string;
  who: string;
  rules: string;
  ruleNoText: string;
  usedIn: string;
  priority: (value: string) => string;
}

export const MARKDOWN_LABELS: Record<'pt' | 'en', IMarkdownLabels> = {
  pt: {
    title: 'Sobre esta página',
    goal: 'Objetivo',
    users: 'Quem usa',
    sections: 'Partes da tela',
    actions: 'Ações',
    does: 'O que a página faz',
    queries: 'O que a página consulta',
    onLoad: 'ao abrir',
    where: 'Onde',
    who: 'Quem pode usar',
    rules: 'Regras',
    ruleNoText: '(regra sem descrição no L4)',
    usedIn: 'Aplicada em',
    priority: (value) => ({ primary: 'principal', main: 'principal', secondary: 'secundária' } as Record<string, string>)[value] ?? value,
  },
  en: {
    title: 'About this page',
    goal: 'Goal',
    users: 'Who uses it',
    sections: 'Screen parts',
    actions: 'Actions',
    does: 'What the page does',
    queries: 'What the page reads',
    onLoad: 'on open',
    where: 'Where',
    who: 'Who can use it',
    rules: 'Rules',
    ruleNoText: '(rule with no text in L4)',
    usedIn: 'Applied in',
    priority: (value) => ({ primary: 'primary', main: 'main', secondary: 'secondary' } as Record<string, string>)[value] ?? value,
  },
};

export function specMarkdown(target: IAboutTarget, spec: IPageSpec, labels: IMarkdownLabels): string {
  const lines: string[] = [];
  const head = `# ${labels.title} · ${target.module} › ${target.page}${target.title ? ` (${target.title})` : ''}`;
  lines.push(head, '');
  if (spec.intent) lines.push(`## ${labels.goal}`, '', spec.intent, '');
  if (spec.users.length) {
    lines.push(`**${labels.users}:**`, '');
    for (const u of spec.users) lines.push(`- ${u.title}${u.description ? ` — ${u.description}` : ''}`);
    lines.push('');
  }
  if (spec.sections.length) {
    lines.push(`## ${labels.sections}`, '');
    for (const s of spec.sections) {
      lines.push(`- **${s.id}**${s.priority ? ` (${labels.priority(s.priority)})` : ''}: ${s.purpose}`);
    }
    lines.push('');
  }
  const group = (title: string, list: ISpecAction[]) => {
    if (!list.length) return;
    lines.push(`### ${title}`, '');
    for (const a of list) {
      lines.push(`- **${a.label}**${a.onLoad ? ` (${labels.onLoad})` : ''}${a.purpose ? `: ${a.purpose}` : ''}`);
      if (a.section || a.organism) lines.push(`  - ${labels.where}: ${[a.section, a.organism].filter(Boolean).join(' › ')}`);
      if (a.actors.length) lines.push(`  - ${labels.who}: ${a.actors.map((x) => x.title).join(', ')}${a.scope ? ` (${a.scope})` : ''}`);
      for (const r of a.rules) lines.push(`  - ${r.text ?? `${r.name} ${labels.ruleNoText}`}`);
    }
    lines.push('');
  };
  if (spec.actions.length) {
    lines.push(`## ${labels.actions}`, '');
    group(labels.does, spec.actions.filter((a) => a.kind === 'cmd'));
    group(labels.queries, spec.actions.filter((a) => a.kind !== 'cmd'));
  }
  if (spec.rules.length) {
    lines.push(`## ${labels.rules}`, '');
    for (const r of spec.rules) {
      lines.push(`- ${r.text ?? labels.ruleNoText} \`${r.name}\``);
      lines.push(`  - ${labels.usedIn}: ${r.actions.map(readableName).join(', ')}`);
    }
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}
