/// <mls fileReference="_102033_/l2/cbe/studioServices.ts" enhancement="_blank" />
// Service list the runtime nav1/nav2 consume. The runtime DECLARES the studio
// widgets it uses; it does not ask 100554's plugin index what exists.

export const STUDIO_BASE_PROJECT = 100554;

// Same shape CollabInit.anonymousServices uses: 8 levels, 'leftCsv;rightCsv'.
export const ANONYMOUS_SERVICES = ['', '', '', '', '', '', '', ';_100554_serviceDetail,'];

// The runtime pair hosted by the shared nav3s (studioStructure): messages left, app right.
export const SERVICE_MESSAGES = '_102033_/l2/cbe/serviceRuntimeMessages';
export const SERVICE_APP = '_102033_/l2/cbe/serviceClientApp';

/** Knob service that opens first on studio levels 3–6. Strings only — 102033 must not import 102020. */
export const DEFAULT_LEFT_BY_LEVEL: Record<3 | 4 | 5 | 6, string> = {
  3: '_102020_/l2/aura/services/serviceGenome',
  4: '_102020_/l2/aura/services/serviceBehavior',
  5: '_102020_/l2/aura/services/serviceProject',
  6: '_102020_/l2/aura/services/serviceExploreProjects',
};

// The runtime DECLARES the studio widgets it uses. It does not ask 100554's
// plugin index what exists: that is what brought 16 services (411 KB never
// mounted) into a client app.
// The bug report is not here: it moved to 102033 (cbe/reportBug), opened from serviceClientApp's menu
// or Ctrl+Shift+B in a nav3 tab. Keeping _100554_serviceReportBug too would install a second shortcut.
export const RUNTIME_STUDIO_SERVICES = [
  '_100554_serviceDetail',
] as const;

// serviceSource/serviceUnit (level 2, both sides) and serviceSourceL1 (level 1, both sides) sit on
// BOTH sides of their level — RUNTIME_STUDIO_SERVICES can't express "one level, both sides" (it is
// always right-side/every-level), so these are declared instead in
// mls-102020/l2/pluginCollabCoreIndex.ts (scope: l<N>ServicesLeft + l<N>ServicesRight) and reach the
// runtime through the normal scan of 102020 (a real dependency of every Aura client). dropScannedStudio
// must let exactly these through even though they carry the _100554_ prefix, or the blanket 100554
// filter below strips them right back out.
const SCANNED_STUDIO_ALLOWLIST = new Set(['_100554_serviceSource', '_100554_serviceUnit', '_100554_serviceSourceL1', '_100554_serviceSave', '_100554_serviceSave2', '_100554_serviceProject', '_100554_serviceHistories', '_100554_serviceUser']);

type Nav2State = Element & { state_?: Record<number, Record<string, string>> };

function seedLastService(nav2: Element | null | undefined, level: number, position: 'left' | 'right', widget: string): void {
  const state = (nav2 as Nav2State | null | undefined)?.state_?.[level];
  if (state) state[position] = widget;
}

function dropScannedStudio(csv: string): string {
  return csv.split(',').filter((widget) =>
    widget
    && !widget.endsWith('serviceCollabMessages')
    && (SCANNED_STUDIO_ALLOWLIST.has(widget) || !widget.startsWith('_100554_'))
  ).join(',');
}

function widgetsOf(csv: string): string[] {
  return csv.split(',').filter(Boolean);
}

function preferFirst(csv: string, widget: string): string {
  const items = widgetsOf(csv);
  const at = items.indexOf(widget);
  if (at <= 0) return csv;
  return [widget, ...items.filter((_, index) => index !== at)].join(',');
}

function defaultLeftOf(level: number): string | undefined {
  if (level === 3 || level === 4 || level === 5 || level === 6) return DEFAULT_LEFT_BY_LEVEL[level];
  return undefined;
}

/**
 * Adds the runtime services and the declared studio widgets to a scanned list, per level.
 * Declared studio widgets sit on the RIGHT of every level (after the app service).
 * SERVICE_MESSAGES sits on the LEFT of levels 0 and 7 only; levels 1–6 keep the scanned
 * left (after dropScannedStudio), with the knob service of DEFAULT_LEFT_BY_LEVEL first
 * when the scan brought it.
 *
 * BOTH toolbars need it — the content structure's nav2s and the studio header's — because they
 * drive the SAME nav3s.
 *
 * Also drops the studio's own serviceCollabMessages (on the VM it points at the
 * msg.collab.codes endpoints and blanks out — ours is the messages service here) and seeds each
 * nav2's last-service memory, so a level restore lands on the left default (messages on 0/7,
 * first remaining widget on 1–6). The client boot already seeded SERVICE_MESSAGES on every
 * level, so 1–6 must overwrite that.
 */
export function withRuntimeServices(services: string[], nav2Left?: Element | null, nav2Right?: Element | null): string[] {
  const rc = [...services];
  const declaredRight = RUNTIME_STUDIO_SERVICES.join(',');
  for (let level = 0; level <= 7; level += 1) {
    const [rawLeft = '', rawRight = ''] = (rc[level] ?? ';').split(';');
    const preferred = defaultLeftOf(level);
    const left = preferred ? preferFirst(dropScannedStudio(rawLeft), preferred) : dropScannedStudio(rawLeft);
    const right = dropScannedStudio(rawRight);
    const withMessages = level === 0 || level === 7;
    const leftCsv = withMessages ? `${SERVICE_MESSAGES}${left ? `,${left}` : ''}` : left;
    rc[level] = `${leftCsv};${SERVICE_APP},${declaredRight}${right ? `,${right}` : ''}`;
    seedLastService(nav2Left, level, 'left', withMessages ? SERVICE_MESSAGES : (widgetsOf(left)[0] ?? ''));
    seedLastService(nav2Right, level, 'right', SERVICE_APP);
  }
  return rc;
}

/**
 * The list a CLIENT session hands to nav1: SERVICE_APP and the declared studio widgets on every
 * level, SERVICE_MESSAGES on 0 and 7, and nothing scanned from the plugins.
 *
 * nav1 downloads the code of every widget on its list, on EVERY level, to read its `details`
 * (collab-nav-1 `_mergeData`) — so whatever is on the list at boot is paid by every app visitor. The
 * scanned studio services (serviceSource, servicePreview, serviceGenome...) only matter to someone who
 * enters studio mode, and arrive then (studioStructure.loadStudioServicesIntoStructure).
 */
export function clientServices(nav2Left?: Element | null, nav2Right?: Element | null): string[] {
  return withRuntimeServices(['', '', '', '', '', '', '', ''], nav2Left, nav2Right);
}

/** Every distinct widget of a nav1 list — what nav1 will fetch to read the details. */
export function distinctWidgets(services: string[]): string[] {
  const found: string[] = [];
  for (const entry of services) {
    for (const widget of (entry ?? '').split(/[;,]/u)) {
      if (widget && !found.includes(widget)) found.push(widget);
    }
  }
  return found;
}

/** Console trace of a list handed to nav1, so what each mode loads can be followed in devtools. */
export function logServices(label: string, services: string[]): void {
  const widgets = distinctWidgets(services);
  console.info(`[studio-services] ${label}: ${widgets.length} service(s) handed to nav1`, widgets);
}

export interface MlsPluginApi {
  plugin?: {
    loadAll?: (project: number, force?: boolean) => Promise<unknown>;
    getAllMenuActions?: (project: number, options: { scope: string }) => Array<{ widget?: string; priority?: number }>;
  };
  actualProject?: number;
  l5?: { getProjectDependencies?: (project: number, includeBase: boolean) => number[] };
  actual?: Array<{ setFullName: (widget: string) => { path?: string; getStorFileBase?: () => { shortName?: string } | undefined } }>;
  stor?: { server?: { loadProjectInfoIfNeeded?: (project: number) => Promise<unknown> } };
}

function collectScanProjects(siteProject: number, mlsApi: MlsPluginApi): number[] {
  const projectList: number[] = [];
  const add = (project: number) => {
    if (!project || project === STUDIO_BASE_PROJECT || projectList.includes(project)) return;
    projectList.push(project);
  };
  add(siteProject);
  try {
    for (const dep of mlsApi.l5?.getProjectDependencies?.(siteProject, false) ?? []) add(dep);
  } catch { /* dependencies are best-effort */ }
  return projectList;
}

/**
 * Menu actions per level/position from the site project and its dependencies.
 * Does not scan 100554 — studio widgets the runtime uses are declared in
 * RUNTIME_STUDIO_SERVICES and injected by withRuntimeServices.
 */
export async function buildStudioServices(
  siteProject: number,
  api: MlsPluginApi | undefined = (globalThis as unknown as { mls?: MlsPluginApi }).mls,
): Promise<string[]> {
  if (!api?.plugin?.loadAll || !api.plugin.getAllMenuActions) return ANONYMOUS_SERVICES;

  // Failure is contained per project: one dependency that does not load (e.g. a file the lib
  // rejects with "invalid path") costs only its own services, never the whole list.
  const projectList: number[] = [];
  const scanProjects = collectScanProjects(siteProject, api);
  console.info('[studio-services] scanning the plugins of', scanProjects);
  for (const project of scanProjects) {
    try {
      await api.stor?.server?.loadProjectInfoIfNeeded?.(project);
      await api.plugin.loadAll(project, false);
      projectList.push(project);
    } catch (err) {
      console.warn('[studioServices] service scan failed for', project, err);
    }
  }

  const services: string[] = [];
  for (let level = 0; level <= 7; level += 1) {
    const byPosition: Record<'Left' | 'Right', string[]> = { Left: [], Right: [] };
    for (const position of ['Left', 'Right'] as const) {
      const addedShortNames = new Set<string>();
      for (const project of projectList) {
        const actions = api.plugin.getAllMenuActions(project, { scope: `l${level}Services${position}` }) ?? [];
        for (const action of actions.sort((a, b) => (a.priority || 1) - (b.priority || 1))) {
          // Malformed menu actions produce requests like /_1_/l2/undefined.js —
          // only widgets with a real project reference pass.
          if (!action?.widget || !/^_\d{6,}_/u.test(action.widget)) continue;
          const info = api.actual?.[0]?.setFullName(action.widget);
          const shortName = info?.getStorFileBase?.()?.shortName || info?.path?.split('/').pop() || action.widget;
          if (addedShortNames.has(shortName)) continue;
          addedShortNames.add(shortName);
          byPosition[position].push(action.widget);
        }
      }
    }
    services.push(`${byPosition.Left.join(',')};${byPosition.Right.join(',')}`);
  }
  const hasAny = services.some((entry) => entry !== ';');
  return hasAny ? services : ANONYMOUS_SERVICES;
}

// --- Editing tools (TASK-102033-studio-to-102020) ---

/**
 * Scope a plugin uses to declare a module that plugs into the app's edit slot.
 *
 * Same channel the services use (`getAllMenuActions`), on a scope of its own: a tool is not a panel,
 * it has no icon and no level — it is a module that attaches itself to the running app.
 */
export const STUDIO_TOOLS_SCOPE = 'studioTools';

const loadedTools = new Set<string>();

/**
 * Loads whatever the site project (or one of its dependencies) declares as an editing tool.
 *
 * This is how the master frontend gets an editor without naming the project that provides one. The
 * widget string IS the module path (`_102020_/l2/aura/studio/studioEditTool` ->
 * `/_102020_/l2/aura/studio/studioEditTool.js`), the same shape the services use, and the module
 * registers itself on the slot when it evaluates (studioEditSlot).
 *
 * Best-effort by design: no plugin, no tool, no error — a client app with no Studio simply has no
 * editing tools, which is exactly the intended behaviour.
 */
export async function loadStudioTools(
  siteProject?: number,
  api: MlsPluginApi | undefined = (globalThis as unknown as { mls?: MlsPluginApi }).mls,
  // Injected so a test can watch WHICH modules are asked for without a network or a real module.
  load: (url: string) => Promise<unknown> = (url) => import(/* @vite-ignore */ url),
): Promise<string[]> {
  const project = siteProject || api?.actualProject || 0;
  if (!project || !api?.plugin?.loadAll || !api.plugin.getAllMenuActions) return [];

  const loaded: string[] = [];
  for (const candidate of collectScanProjects(project, api)) {
    try {
      await api.stor?.server?.loadProjectInfoIfNeeded?.(candidate);
      await api.plugin.loadAll(candidate, false);
      const actions = api.plugin.getAllMenuActions(candidate, { scope: STUDIO_TOOLS_SCOPE }) ?? [];
      for (const action of actions.sort((a, b) => (a.priority || 1) - (b.priority || 1))) {
        const widget = action?.widget;
        // Same guard as the services: a malformed entry produces requests like /_1_/l2/undefined.js.
        if (!widget || !/^_\d{6,}_/u.test(widget) || loadedTools.has(widget)) continue;
        loadedTools.add(widget);
        await load(`/${widget}.js`);
        loaded.push(widget);
      }
    } catch (err) {
      console.warn('[studioServices] edit tool scan failed for', candidate, err);
    }
  }
  return loaded;
}

/** Only for tests: forget which tools were already imported. */
export function resetStudioTools(): void {
  loadedTools.clear();
}
