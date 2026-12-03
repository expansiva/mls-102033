/// <mls fileReference="_102033_/l2/cbe/studioEditSlot.ts" enhancement="_blank" />
// Where the editing TOOLS plug into the running app (TASK-102033-studio-to-102020).
//
// The tools (the in-place editor, the class picker, the live-update bridge) used to live in this
// project and be imported straight from `serviceClientApp`. They are authoring, not runtime: they now
// live in the Studio plugin, and this file is the seam that lets them attach WITHOUT this project
// naming them.
//
//   serviceClientApp --publishEditHost({host, chromeHost, studioMode, editLevel})--> slot
//                                                                                     |
//   the tool module (declared by a plugin, loaded by loadStudioTools) --register------+
//
// The direction is the whole point. The master frontend announces "here is the app region and the
// user is on the edit level"; whoever knows what to do with that says so by registering. A tool that
// never loads costs exactly nothing, and a client app with no Studio plugin simply has no tools.

/** What a tool needs to attach itself to the running app. */
export interface IStudioEditHost {
  /**
   * The region the app renders into — what an editor binds to.
   *
   * NOT the page element and NOT a wrapper: the shell reuses the mounted element by comparing
   * `host.firstElementChild.tagName` with the route tag, so anything inserted in between makes it
   * remount the screen on the next render.
   */
  host: HTMLElement;
  /** The element the tool's own chrome measures itself against (the service element). */
  chromeHost: HTMLElement;
  /** Studio mode is on (Ctrl+Alt+S). Enough for the live-update bridge. */
  studioMode: boolean;
  /** The user is on the level that means "editing the page". What arms the in-place editor. */
  editLevel: boolean;
  /** Which level that is — the app side owns the nav semantics; a tool only shows the number. */
  level: number;
  /**
   * This service's panel is the one showing.
   *
   * A tool's overlay is a fixed layer on the body, so it does NOT disappear when the nav3 hands the
   * panel to another service — the selection box used to stay floating over whatever came next.
   */
  panelVisible: boolean;
}

/** A tool: called on every change, and with null when the app region goes away. */
export type StudioEditTool = (state: IStudioEditHost | null) => void;

const tools = new Set<StudioEditTool>();
let current: IStudioEditHost | null = null;

/**
 * A tool announces itself. Returns the unregister.
 *
 * It is called immediately with the current state: a tool loaded lazily (the plugin scan only runs
 * when studio mode turns on) would otherwise wait for the NEXT change to learn it should be armed —
 * and the change that armed it already happened.
 */
export function registerStudioEditTool(tool: StudioEditTool): () => void {
  tools.add(tool);
  if (current) safely(tool, current);
  return () => {
    tools.delete(tool);
  };
}

/** The app side publishes; it does not know who listens. */
export function publishEditHost(state: IStudioEditHost | null): void {
  current = state;
  for (const tool of tools) safely(tool, state);
}

/** The state a tool would get if it registered right now. */
export function currentEditHost(): IStudioEditHost | null {
  return current;
}

/**
 * Updates the open preview tabs for these changed paths.
 * Same direction as `registerStudioEditTool`: this project never names the Studio plugin.
 * A save or a discard does not wait: with no tool, the caller shows the failure.
 */
/** `production` makes open tabs load the published JavaScript. The editor model stays out of that read. */
export interface IPreviewTabsUpdateOptions {
  production?: boolean;
}

export type PreviewTabsUpdate = (
  project: number,
  files: readonly string[],
  options?: IPreviewTabsUpdateOptions,
) => Promise<void>;

let previewTabsUpdate: PreviewTabsUpdate | null = null;
let pendingPreviewTabs: { project: number; files: readonly string[] } | null = null;
let previewTabsFailure: ((cause: string) => void) | null = null;

export function registerPreviewTabsFailure(report: (cause: string) => void): () => void {
  previewTabsFailure = report;
  return () => {
    if (previewTabsFailure === report) previewTabsFailure = null;
  };
}

/** Paints the footer when a caller has one. Without it, the cause stays on the console. */
export function reportPreviewTabsFailure(cause: string): void {
  if (cause.length === 0) {
    console.error('[studioEditSlot] preview tabs failure had an empty cause');
    return;
  }
  if (!previewTabsFailure) {
    console.error(`[studioEditSlot] preview tabs were not updated: ${cause}`);
    return;
  }
  previewTabsFailure(cause);
}

export function registerPreviewTabsUpdate(update: PreviewTabsUpdate): () => void {
  previewTabsUpdate = update;
  const pending = pendingPreviewTabs;
  pendingPreviewTabs = null;
  if (pending) {
    void update(pending.project, pending.files).catch((err: unknown) => {
      const detail = err instanceof Error && err.message ? err.message : String(err);
      console.error(`[studioEditSlot] preview tabs were not updated: ${detail}`);
      reportPreviewTabsFailure(detail);
    });
  }
  return () => {
    if (previewTabsUpdate === update) previewTabsUpdate = null;
  };
}

export function previewTabsReady(): boolean {
  return previewTabsUpdate !== null;
}

/** The entry asked before the tool loaded. The next register runs this one list. */
export function holdPreviewTabsUpdate(project: number, files: readonly string[]): void {
  pendingPreviewTabs = { project, files: [...files] };
}

export function dropPendingPreviewTabs(): void {
  pendingPreviewTabs = null;
}

export async function askPreviewTabsUpdate(
  project: number,
  files: readonly string[],
  options?: IPreviewTabsUpdateOptions,
): Promise<void> {
  if (!previewTabsUpdate) {
    console.error('[studioEditSlot] preview tabs were not updated: no tool registered');
    throw new Error('preview tabs update is not registered');
  }
  if (options) await previewTabsUpdate(project, files, options);
  else await previewTabsUpdate(project, files);
}

/** Rebuilds the open screens. The number is how many elements were remounted. */
export type ScreensRefresh = () => Promise<number>;

let screensRefresh: ScreensRefresh | null = null;
let pendingScreensRefresh = false;

/**
 * The Studio tool announces that it can rebuild the open screens.
 * A refresh asked before the tool loaded runs once, here. Returns the unregister.
 */
export function registerScreensRefresh(fn: ScreensRefresh): () => void {
  screensRefresh = fn;
  const pending = pendingScreensRefresh;
  pendingScreensRefresh = false;
  if (pending) {
    void Promise.resolve().then(() => fn()).then(() => undefined, (err: unknown) => {
      const detail = err instanceof Error && err.message ? err.message : String(err);
      console.error(`[studioEditSlot] screens refresh failed: ${detail}`);
    });
  }
  return () => {
    if (screensRefresh === fn) screensRefresh = null;
  };
}

/**
 * Asks the tool to rebuild the open screens.
 * With no tool yet (Studio is still loading), the ask waits and does not throw.
 */
export async function askScreensRefresh(): Promise<void> {
  if (!screensRefresh) {
    pendingScreensRefresh = true;
    console.info('[studioEditSlot] screens refresh waits for the studio tool');
    return;
  }
  await screensRefresh();
}

/** Only for tests: forget every tool, the last state and the pending tab update. */
export function resetStudioEditSlot(): void {
  tools.clear();
  current = null;
  previewTabsUpdate = null;
  pendingPreviewTabs = null;
  previewTabsFailure = null;
  screensRefresh = null;
  pendingScreensRefresh = false;
}

/**
 * A tool that throws must not take the app's own chrome down with it.
 *
 * This runs inside the service's lifecycle (connect, level change, studio mode toggle) — an exception
 * from a plugin here would leave the app half-mounted, which is a far worse failure than a tool that
 * does not appear.
 */
function safely(tool: StudioEditTool, state: IStudioEditHost | null): void {
  try {
    tool(state);
  } catch (err) {
    console.warn('[studioEditSlot] edit tool failed:', err);
  }
}
