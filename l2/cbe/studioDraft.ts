/// <mls fileReference="_102033_/l2/cbe/studioDraft.ts" enhancement="_blank" />

import { askScreensRefresh } from '/_102033_/l2/cbe/studioEditSlot.js';

const DRAFT_SLUG = /^(team|user)-[a-z0-9_.-]{1,64}$/;
const USER_DRAFT_TOKEN = 'user';

/// **collab_i18n_start**
const message_en = {
  sessionRequired: 'Sign in to open your draft.',
  draftPreparing: 'Your draft is still being prepared.',
  draftFailed: 'Your draft could not be prepared. Leave Studio and enter again.',
};
type MessageType = typeof message_en;
const messages: Record<string, MessageType> = {
  en: message_en,
  pt: {
    sessionRequired: 'Entre na sua conta para abrir o seu rascunho.',
    draftPreparing: 'O seu rascunho ainda está sendo preparado.',
    draftFailed: 'Não foi possível preparar o seu rascunho. Saia e entre de novo no Studio.',
  },
  es: {
    sessionRequired: 'Inicie sesión para abrir su borrador.',
    draftPreparing: 'Su borrador todavía se está preparando.',
    draftFailed: 'No se pudo preparar su borrador. Salga y vuelva a entrar en el Studio.',
  },
};
/// **collab_i18n_end**

function draftText(key: keyof MessageType): string {
  const requested = typeof document !== 'undefined' ? document.documentElement.lang || 'en' : 'en';
  const primary = requested.trim().toLowerCase().split('-')[0];
  return (messages[primary] ?? messages.en)[key];
}

function isDraftRequest(slug: string): boolean {
  return slug === USER_DRAFT_TOKEN || DRAFT_SLUG.test(slug);
}

/** Local view of mls: `studio` lives in l5/config.json and is not on the lib type. */
interface DraftMls {
  l5: {
    getProjectConf: (project: number) => Promise<{ studio?: { defaultDraft?: string } } | null | undefined>;
  };
}

export function defaultDraftFor(project: number, defaultDraft?: string): string {
  if (defaultDraft !== undefined && DRAFT_SLUG.test(defaultDraft)) return defaultDraft;
  return USER_DRAFT_TOKEN;
}

export function isVmDriver(driver: { driverVersion?: string } | null | undefined): boolean {
  const version = driver?.driverVersion;
  return typeof version === 'string' && version.startsWith('1.0.0-vm');
}

export type CollabRunMode = 'studio' | 'production';

export type DraftRecreated = 'not_synced' | 'boot_failed';

export interface DraftEnterResponse {
  statusCode: number;
  ok: boolean;
  slug?: string;
  head?: string;
  error?: string;
  recreated?: DraftRecreated;
}

export interface EnterDraftDeps {
  postExec: (body: { action: 'draftEnter'; project: number; draft: string }) => Promise<unknown>;
}

export type ServiceWorkerSetModeMessage =
  | { action: 'setMode'; mode: 'production' }
  | { action: 'setMode'; mode: 'studio'; project: number; draft: string };

export type ServiceWorkerModeMessage = ServiceWorkerSetModeMessage | { action: 'getMode' };

export interface ServiceWorkerModeDeps {
  controller?: { postMessage: (message: unknown, transfer: Transferable[]) => void };
  MessageChannel: new () => MessageChannel;
  timeoutMs?: number;
}

export interface RequestModeChangeDeps {
  project: number;
  resolveDraft: (project: number) => Promise<string>;
  enterDraft: (project: number, slug: string) => Promise<DraftEnterResponse>;
  sendToServiceWorker: (message: ServiceWorkerSetModeMessage) => Promise<unknown>;
  reportError: (message: string) => void;
  /** After `enterDraft`, before `sendToServiceWorker`: false means this tab already left. */
  stillCurrent?: () => boolean;
}

export type DraftReadiness = 'idle' | 'preparing' | 'ready' | 'failed';

let readinessMirror: DraftReadiness = 'idle';
let readinessGen = 0;
const readinessListeners = new Set<(state: DraftReadiness) => void>();
let readyWaiters: Array<(ok: boolean) => void> = [];

export function draftReadiness(): DraftReadiness {
  return readinessMirror;
}

export function onDraftReadiness(cb: (state: DraftReadiness) => void): () => void {
  readinessListeners.add(cb);
  return () => {
    readinessListeners.delete(cb);
  };
}

/** true = ready; false = failed, left, or never started. */
export function whenDraftReady(): Promise<boolean> {
  if (readinessMirror === 'ready') return Promise.resolve(true);
  if (readinessMirror === 'preparing') {
    return new Promise((resolve) => {
      readyWaiters.push(resolve);
    });
  }
  return Promise.resolve(false);
}

function isCurrent(deps: RequestModeChangeDeps): boolean {
  return deps.stillCurrent ? deps.stillCurrent() : true;
}

function setDraftReadiness(next: DraftReadiness): number {
  if (next === 'preparing') {
    dropDraftEnterFailure();
    readinessGen += 1;
    const stale = readyWaiters;
    readyWaiters = [];
    for (const waiter of stale) waiter(false);
  }
  if (readinessMirror === next) return readinessGen;
  readinessMirror = next;
  publishDraftReadiness(next);
  for (const cb of [...readinessListeners]) {
    try {
      cb(next);
    } catch (err) {
      console.error('[studioDraft] onDraftReadiness listener failed:', errorText(err));
    }
  }
  if (next !== 'preparing') {
    const waiters = readyWaiters;
    readyWaiters = [];
    const ok = next === 'ready';
    for (const waiter of waiters) waiter(ok);
  }
  return readinessGen;
}

export interface StartStudioEntryDeps extends RequestModeChangeDeps {
  applyStudioInterface: () => void;
}

/**
 * Paints the Studio, then prepares the draft in the background.
 * Returns before `draftEnter` resolves.
 */
export function startStudioEntry(deps: StartStudioEntryDeps): void {
  if (!Number.isInteger(deps.project) || deps.project < 1) {
    deps.reportError(`[shell] setMode: project is not available (${deps.project})`);
    return;
  }
  deps.applyStudioInterface();
  void requestModeChange('production', 'studio', deps).then(undefined, (err: unknown) => {
    console.error('[studioDraft] requestModeChange failed:', errorText(err));
    if (isCurrent(deps)) setDraftReadiness('failed');
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object';
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Set by a successful `draftEnter` that recreated. Consumed when the Studio opens that slug. */
let pendingRecreate: { slug: string; reason: DraftRecreated } | null = null;

function readRecreated(parsed: Record<string, unknown>): DraftRecreated | undefined {
  if (parsed.recreated === undefined) return undefined;
  if (parsed.recreated === 'not_synced' || parsed.recreated === 'boot_failed') return parsed.recreated;
  console.error('[studioDraft] draftEnter: unexpected recreated:', parsed.recreated);
  return undefined;
}

/** The recreate this entry has not shown yet, for this slug. Other slugs stay pending. */
export function takeDraftRecreated(slug: string): DraftRecreated | undefined {
  if (!pendingRecreate || pendingRecreate.slug !== slug) return undefined;
  const reason = pendingRecreate.reason;
  pendingRecreate = null;
  return reason;
}

const DRAFT_LEVEL_BLOCKED_EVENT = 'collab-draft-level-blocked';
const PREPARING_NOTICE_MS = 4000;
let preparingNoticeTimer: ReturnType<typeof setTimeout> | undefined;
let draftLevelNoticeArmed = false;

/** Nav tabs 1–3 read this attribute. `102041` does not import this module. */
function publishDraftReadiness(state: DraftReadiness): void {
  const doc = typeof document !== 'undefined' ? document : undefined;
  if (!doc || typeof doc.querySelectorAll !== 'function') return;
  // A nav mounted later reads it on connect.
  doc.documentElement?.setAttribute('data-draft-readiness', state);
  doc.querySelectorAll('collab-nav-1').forEach((el) => {
    el.setAttribute('draft-readiness', state);
  });
}

/** Short notice (preparing, or failed: its own text, never "still preparing"). It leaves on its own. No document: the cause goes to the console. */
export function showDraftPreparingNotice(): void {
  const body = typeof document !== 'undefined' ? document.body : null;
  if (!body || typeof document.createElement !== 'function') {
    console.error('[studioDraft] draft preparing notice has no document body');
    return;
  }
  document.querySelector('[data-draft-preparing]')?.remove();
  const el = document.createElement('div');
  el.setAttribute('data-draft-preparing', '');
  el.setAttribute('role', 'status');
  el.textContent = draftText(draftReadiness() === 'failed' ? 'draftFailed' : 'draftPreparing');
  el.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:10000;padding:6px 10px;background:#333;color:#fff;font:13px/1.3 sans-serif;border-radius:4px;pointer-events:none;';
  body.append(el);
  const timer = setTimeout(() => {
    el.remove();
    if (preparingNoticeTimer === timer) preparingNoticeTimer = undefined;
  }, PREPARING_NOTICE_MS);
  preparingNoticeTimer = timer;
}

function armDraftLevelNotice(): void {
  if (draftLevelNoticeArmed) return;
  const doc = typeof document !== 'undefined' ? document : undefined;
  if (!doc || typeof doc.addEventListener !== 'function') return;
  draftLevelNoticeArmed = true;
  doc.addEventListener(DRAFT_LEVEL_BLOCKED_EVENT, () => {
    showDraftPreparingNotice();
  });
}

armDraftLevelNotice();

const ENTER_FAILURE_NOTICE_MS = 10000;

/**
 * Studio stays open on production, so the notice must not cover its bar or catch clicks (the nav tabs
 * sit under it): bottom, `pointer-events:none`, gone after 10 s or when a new entry starts preparing.
 * The text is the server `msg`, unchanged.
 */
function showDraftEnterFailure(message: string): void {
  const body = typeof document !== 'undefined' ? document.body : null;
  if (!body || typeof document.querySelector !== 'function') {
    console.error('[studioDraft] draftEnter refusal has no document body:', message);
    return;
  }
  document.querySelector('[data-draft-enter-error]')?.remove();
  const el = document.createElement('div');
  el.setAttribute('data-draft-enter-error', '');
  el.setAttribute('role', 'alert');
  el.textContent = message;
  el.style.cssText = 'position:fixed;left:50%;bottom:56px;transform:translateX(-50%);max-width:min(90vw,640px);z-index:10000;padding:10px 14px;background:#5c1a1a;color:#fff;font:14px/1.4 sans-serif;border-radius:4px;pointer-events:none;';
  body.append(el);
  setTimeout(() => el.remove(), ENTER_FAILURE_NOTICE_MS);
}

function dropDraftEnterFailure(): void {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
  document.querySelector('[data-draft-enter-error]')?.remove();
}

/** Token the shell sends with `draftEnter`: `studio.defaultDraft` when it is a slug, otherwise `user`. */
export async function resolveDefaultDraft(
  project: number,
  deps: { getProjectConf: (project: number) => Promise<{ studio?: { defaultDraft?: string } } | null | undefined> },
): Promise<string> {
  let configured: string | undefined;
  try {
    const conf = await deps.getProjectConf(project);
    configured = conf?.studio?.defaultDraft;
  } catch (err) {
    console.warn('[studioDraft] getProjectConf failed; using user draft:', err);
  }
  return defaultDraftFor(project, configured);
}

export function resolveDefaultDraftFromMls(project: number): Promise<string> {
  const api = mls as unknown as DraftMls;
  return resolveDefaultDraft(project, {
    getProjectConf: (prj) => api.l5.getProjectConf(prj),
  });
}

/**
 * `POST /exec` `{action:'draftEnter', project, draft}`.
 * Same request shape as `studioDraftFiles` `postExec`. The server may not be published yet:
 * callers inject `postExec` (tests pass a fake).
 */
export async function postDraftEnter(body: { action: 'draftEnter'; project: number; draft: string }): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch('/exec', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new Error(errorText(err));
  }
  try {
    return await response.json();
  } catch (err) {
    throw new Error(errorText(err));
  }
}

export async function enterDraft(project: number, slug: string, deps: EnterDraftDeps): Promise<DraftEnterResponse> {
  if (!Number.isInteger(project) || project < 1) {
    console.error('[studioDraft] draftEnter: invalid project:', project);
    return { statusCode: 400, ok: false };
  }
  if (!isDraftRequest(slug)) {
    console.error('[studioDraft] draftEnter: invalid slug:', slug);
    return { statusCode: 400, ok: false };
  }
  let parsed: unknown;
  try {
    parsed = await deps.postExec({ action: 'draftEnter', project, draft: slug });
  } catch (err) {
    console.error('[studioDraft] draftEnter failed:', errorText(err));
    return { statusCode: 0, ok: false };
  }
  if (!isRecord(parsed) || parsed.ok !== true) {
    const statusCode = isRecord(parsed) && typeof parsed.statusCode === 'number' ? parsed.statusCode : 0;
    const error = refusalError(parsed);
    console.error('[studioDraft] draftEnter rejected:', statusCode, error ?? '');
    const refused: DraftEnterResponse = { statusCode, ok: false };
    if (error) refused.error = error;
    return refused;
  }
  const statusCode = typeof parsed.statusCode === 'number' ? parsed.statusCode : 200;
  if (statusCode < 200 || statusCode >= 300) {
    const error = refusalError(parsed);
    console.error('[studioDraft] draftEnter rejected:', statusCode, error ?? '');
    const refused: DraftEnterResponse = { statusCode, ok: false };
    if (error) refused.error = error;
    return refused;
  }
  const returned = typeof parsed.slug === 'string' && DRAFT_SLUG.test(parsed.slug)
    ? parsed.slug
    : (DRAFT_SLUG.test(slug) ? slug : undefined);
  if (!returned) {
    console.error('[studioDraft] draftEnter: response slug missing');
    return { statusCode, ok: false };
  }
  const response: DraftEnterResponse = { statusCode, ok: true, slug: returned };
  if (typeof parsed.head === 'string') response.head = parsed.head;
  const recreated = readRecreated(parsed);
  if (recreated) {
    response.recreated = recreated;
    pendingRecreate = { slug: returned, reason: recreated };
  }
  return response;
}

function refusalError(parsed: unknown): string | undefined {
  if (!isRecord(parsed)) return undefined;
  if (typeof parsed.msg === 'string' && parsed.msg.length > 0) return parsed.msg;
  if (typeof parsed.error === 'string' && parsed.error.length > 0) return parsed.error;
  return undefined;
}

function browserServiceWorkerModeDeps(): ServiceWorkerModeDeps {
  return {
    controller: navigator.serviceWorker?.controller ?? undefined,
    MessageChannel: globalThis.MessageChannel,
  };
}

/** The page has no service worker in control yet (first visit, or none). An expected state, not a failure. */
export class ServiceWorkerUnavailableError extends Error {}

/** One round-trip on `ports[0]` (MessageChannel). Reply is the mode state, or `"Error: <cause>"`. */
export function sendServiceWorkerMode(
  message: ServiceWorkerModeMessage,
  deps: ServiceWorkerModeDeps = browserServiceWorkerModeDeps(),
): Promise<unknown> {
  const controller = deps.controller;
  if (!controller) {
    return Promise.reject(new ServiceWorkerUnavailableError('service worker controller is not available'));
  }
  const channel = new deps.MessageChannel();
  const timeoutMs = deps.timeoutMs ?? 3000;
  // Node keeps the process alive while a port is open. The browser has no `unref`.
  const nodePort = channel.port1 as MessagePort & { unref?: () => void };
  nodePort.unref?.();
  (channel.port2 as MessagePort & { unref?: () => void }).unref?.();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      channel.port1.close();
      reject(new Error(`service worker ${message.action} timed out`));
    }, timeoutMs);
    channel.port1.onmessage = (event: MessageEvent) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(event.data);
    };
    channel.port1.start();
    try {
      controller.postMessage(message, [channel.port2]);
    } catch (err) {
      clearTimeout(timer);
      channel.port1.close();
      reject(err instanceof Error ? err : new Error(errorText(err)));
    }
  });
}

/** What the service worker last told this tab. Memory only: not storage, not a cookie. */
export interface CollabModeState {
  mode: CollabRunMode;
  project?: number;
  draft?: string;
}

let modeMirror: CollabModeState = { mode: 'production' };

export function modeState(): CollabModeState {
  const state: CollabModeState = { mode: modeMirror.mode };
  if (modeMirror.project !== undefined) state.project = modeMirror.project;
  if (modeMirror.draft !== undefined) state.draft = modeMirror.draft;
  return state;
}

/** Draft slug while the tab is in studio. Production has none. */
export function activeDraft(): string | undefined {
  if (modeMirror.mode !== 'studio') return undefined;
  return modeMirror.draft;
}

/** Replaces the mirror. A production state keeps no draft slug. */
export function rememberCollabMode(state: CollabModeState): void {
  const next: CollabModeState = { mode: state.mode === 'studio' ? 'studio' : 'production' };
  if (typeof state.project === 'number') next.project = state.project;
  if (next.mode === 'studio' && typeof state.draft === 'string' && state.draft.length > 0) next.draft = state.draft;
  modeMirror = next;
  // A tab born in a studio the service worker already holds (reload, another tab) has a ready draft.
  if (next.mode === 'production') setDraftReadiness('idle');
  else if (next.draft !== undefined) setDraftReadiness('ready');
}

function collabModeStateFromReply(reply: unknown): CollabModeState | null {
  if (!isRecord(reply)) return null;
  if (reply.mode !== 'studio' && reply.mode !== 'production') return null;
  const state: CollabModeState = { mode: reply.mode };
  if (typeof reply.project === 'number') state.project = reply.project;
  if (typeof reply.draft === 'string') state.draft = reply.draft;
  return state;
}

/**
 * One service-worker reply applied to the mirror.
 * A failure (`Error`, `"Error: …"`, or an unreadable body) is logged and the tab stays in production.
 */
export function applyRecordedModeReply(reply: unknown, reportError: (message: string) => void): CollabModeState {
  if (reply instanceof Error) {
    reportError(`[studioDraft] getMode: ${reply.message}`);
    rememberCollabMode({ mode: 'production' });
    return modeState();
  }
  if (typeof reply === 'string') {
    reportError(reply);
    rememberCollabMode({ mode: 'production' });
    return modeState();
  }
  const parsed = collabModeStateFromReply(reply);
  if (!parsed) {
    reportError('[studioDraft] getMode: unexpected service worker reply');
    rememberCollabMode({ mode: 'production' });
    return modeState();
  }
  rememberCollabMode(parsed);
  return modeState();
}

export interface LoadRecordedModeDeps {
  send: (message: { action: 'getMode' }) => Promise<unknown>;
  reportError: (message: string) => void;
  /** No service worker in control at boot: logged as a warning and the tab stays in production. */
  reportWarning: (message: string) => void;
  /** When this is false after the reply, a newer mode already won and the mirror is put back. */
  stillCurrent?: () => boolean;
}

/** Boot query `{action:'getMode'}` so the tab is born in the mode the service worker stored. */
export async function loadRecordedMode(deps: LoadRecordedModeDeps): Promise<CollabModeState> {
  let reply: unknown;
  try {
    reply = await deps.send({ action: 'getMode' });
  } catch (err) {
    if (err instanceof ServiceWorkerUnavailableError) {
      deps.reportWarning(`[studioDraft] getMode: ${err.message}; this tab stays in production`);
      rememberCollabMode({ mode: 'production' });
      return modeState();
    }
    reply = err instanceof Error ? err : new Error(errorText(err));
  }
  const previous = modeState();
  const state = applyRecordedModeReply(reply, deps.reportError);
  if (deps.stillCurrent && !deps.stillCurrent()) {
    rememberCollabMode(previous);
    return modeState();
  }
  return state;
}

/**
 * Studio: `draftEnter`, then `{action:'setMode', mode:'studio', project, draft}`.
 * Production: only `{action:'setMode', mode:'production'}`.
 * A service-worker `"Error: …"` leaves the service-worker mode unchanged.
 * After `enterDraft`, `stillCurrent` false skips `setMode studio` and, if this
 * prepare is still the active one, sets readiness to `idle`.
 */
export async function requestModeChange(
  current: CollabRunMode,
  next: CollabRunMode,
  deps: RequestModeChangeDeps,
): Promise<{ mode: CollabRunMode }> {
  let message: ServiceWorkerSetModeMessage;
  let prepareGen = 0;
  if (next === 'production') {
    if (isCurrent(deps)) setDraftReadiness('idle');
    message = { action: 'setMode', mode: 'production' };
  } else {
    if (!Number.isInteger(deps.project) || deps.project < 1) {
      deps.reportError(`[shell] setMode: project is not available (${deps.project})`);
      if (isCurrent(deps)) setDraftReadiness('failed');
      return { mode: current };
    }
    prepareGen = setDraftReadiness('preparing');
    let slug: string;
    try {
      slug = await deps.resolveDraft(deps.project);
    } catch (err) {
      deps.reportError(`[shell] setMode: draft slug failed: ${errorText(err)}`);
      if (isCurrent(deps) && readinessGen === prepareGen) setDraftReadiness('failed');
      return { mode: current };
    }
    if (!isDraftRequest(slug)) {
      deps.reportError(`[shell] setMode: draft slug is invalid: ${slug}`);
      if (isCurrent(deps) && readinessGen === prepareGen) setDraftReadiness('failed');
      return { mode: current };
    }
    const entered = await deps.enterDraft(deps.project, slug);
    if (!isCurrent(deps)) {
      if (readinessGen === prepareGen) setDraftReadiness('idle');
      return { mode: current };
    }
    if (!entered.ok || !entered.slug) {
      if (entered.statusCode === 401 && entered.error === 'draft.session_required') {
        deps.reportError(draftText('sessionRequired'));
      } else if (entered.statusCode === 503 && entered.error) {
        deps.reportError(entered.error);
        showDraftEnterFailure(entered.error);
      } else {
        if (entered.statusCode === 503) console.error('[studioDraft] draftEnter 503 had no server msg');
        deps.reportError(`[shell] draftEnter failed: ${entered.statusCode}`);
      }
      if (readinessGen === prepareGen) setDraftReadiness('failed');
      return { mode: current };
    }
    message = { action: 'setMode', mode: 'studio', project: deps.project, draft: entered.slug };
  }
  if (!isCurrent(deps)) {
    if (next === 'studio' && readinessGen === prepareGen) setDraftReadiness('idle');
    return { mode: current };
  }
  let reply: unknown;
  try {
    reply = await deps.sendToServiceWorker(message);
  } catch (err) {
    deps.reportError(`[shell] setMode: ${errorText(err)}`);
    if (next === 'studio' && isCurrent(deps) && readinessGen === prepareGen) setDraftReadiness('failed');
    return { mode: current };
  }
  if (!isCurrent(deps)) {
    if (next === 'studio' && readinessGen === prepareGen) setDraftReadiness('idle');
    return { mode: current };
  }
  if (typeof reply === 'string') {
    deps.reportError(reply);
    if (next === 'studio' && readinessGen === prepareGen) setDraftReadiness('failed');
    return { mode: current };
  }
  const parsed = collabModeStateFromReply(reply);
  if (!parsed || parsed.mode !== next) {
    deps.reportError('[shell] setMode: unexpected service worker reply');
    if (next === 'studio' && readinessGen === prepareGen) setDraftReadiness('failed');
    return { mode: current };
  }
  rememberCollabMode(parsed);
  void askScreensRefresh().catch((err: unknown) => {
    console.error('[studioDraft] screens refresh failed:', errorText(err));
  });
  if (next === 'studio') setDraftReadiness('ready');
  return { mode: next };
}

export function readCollabModeNotice(data: unknown): { mode: CollabRunMode; project?: number; draft?: string } | null {
  if (!isRecord(data) || data.type !== 'collab-mode') return null;
  if (data.mode !== 'studio' && data.mode !== 'production') return null;
  const notice: { mode: CollabRunMode; project?: number; draft?: string } = { mode: data.mode };
  if (typeof data.project === 'number') notice.project = data.project;
  if (typeof data.draft === 'string') notice.draft = data.draft;
  return notice;
}

/**
 * Mode broadcast from the service worker: the mode to show here. The caller applies it locally and
 * must not call `setMode` (that would echo the change back to the service worker).
 */
export function applyCollabModeNotice(current: CollabRunMode, data: unknown): CollabRunMode {
  const notice = readCollabModeNotice(data);
  if (!notice) return current;
  rememberCollabMode(notice);
  return notice.mode;
}
