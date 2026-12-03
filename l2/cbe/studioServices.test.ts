/// <mls fileReference="_102033_/l2/cbe/studioServices.test.ts" enhancement="_blank" />
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANONYMOUS_SERVICES,
  DEFAULT_LEFT_BY_LEVEL,
  RUNTIME_STUDIO_SERVICES,
  SERVICE_APP,
  SERVICE_MESSAGES,
  STUDIO_BASE_PROJECT,
  STUDIO_TOOLS_SCOPE,
  buildStudioServices,
  clientServices,
  distinctWidgets,
  loadStudioTools,
  resetStudioTools,
  withRuntimeServices,
  type MlsPluginApi,
} from '/_102033_/l2/cbe/studioServices.js';

const SITE = 102099;
const DEP = 102033;

function widgetsOn(entry: string, side: 'left' | 'right'): string[] {
  const [left = '', right = ''] = entry.split(';');
  return (side === 'left' ? left : right).split(',').filter(Boolean);
}

function studioWidgets(services: string[]): string[] {
  const found: string[] = [];
  for (const entry of services) {
    for (const widget of entry.split(/[;,]/u)) {
      if (widget.startsWith('_100554_') && !found.includes(widget)) found.push(widget);
    }
  }
  return found;
}

test('the constructed list declares only the studio widgets the runtime uses', async () => {
  const loaded: number[] = [];
  const stub: MlsPluginApi = {
    plugin: {
      loadAll: async (project) => {
        loaded.push(project);
      },
      getAllMenuActions: (project, { scope }) => {
        if (project === SITE && scope === 'l0ServicesLeft') {
          return [{ widget: '_102099_serviceOwn', priority: 1 }];
        }
        if (project === STUDIO_BASE_PROJECT) {
          return [
            { widget: '_100554_serviceDetail', priority: 1 },
            { widget: '_100554_serviceSource', priority: 2 },
            { widget: '_100554_serviceUser', priority: 3 },
          ];
        }
        return [];
      },
    },
    l5: {
      getProjectDependencies: () => [DEP, STUDIO_BASE_PROJECT],
    },
    stor: {
      server: {
        loadProjectInfoIfNeeded: async () => undefined,
      },
    },
    actual: [{
      setFullName: (widget: string) => ({
        path: widget,
        getStorFileBase: () => ({ shortName: widget.replace(/^_\d+_/u, '') }),
      }),
    }],
  };

  const services = withRuntimeServices(await buildStudioServices(SITE, stub));

  assert.equal(loaded.includes(STUDIO_BASE_PROJECT), false, '100554 is not scanned');
  assert.deepEqual(loaded, [SITE, DEP]);

  const studio = studioWidgets(services);
  assert.deepEqual(studio, [...RUNTIME_STUDIO_SERVICES]);
  for (const declared of RUNTIME_STUDIO_SERVICES) {
    assert.equal(studio.includes(declared), true, declared);
  }

  assert.equal(services.length, 8);
  for (const [level, entry] of services.entries()) {
    const left = widgetsOn(entry, 'left');
    const right = widgetsOn(entry, 'right');
    if (level === 0 || level === 7) {
      assert.equal(left[0], SERVICE_MESSAGES, `level ${level} left prefix`);
    } else {
      assert.equal(left.includes(SERVICE_MESSAGES), false, `level ${level} has no cm`);
    }
    assert.equal(right[0], SERVICE_APP, `level ${level} right prefix`);
    assert.deepEqual(right.slice(1, 1 + RUNTIME_STUDIO_SERVICES.length), [...RUNTIME_STUDIO_SERVICES]);
  }

  assert.equal(widgetsOn(services[0], 'left').includes('_102099_serviceOwn'), true);
});

test('a dependency that fails to load costs only its own services', async () => {
  const BROKEN = 102021;
  const stub: MlsPluginApi = {
    plugin: {
      loadAll: async () => undefined,
      getAllMenuActions: (project, { scope }) => {
        if (scope !== 'l2ServicesRight') return [];
        if (project === DEP) return [{ widget: '_102033_/l2/serviceFromDep', priority: 1 }];
        if (project === BROKEN) return [{ widget: '_102021_/l2/serviceFromBroken', priority: 1 }];
        return [];
      },
    },
    l5: { getProjectDependencies: () => [BROKEN, DEP] },
    stor: {
      server: {
        // What mls.js does for a file without extension (fixtures/.../SOURCE in 102021).
        loadProjectInfoIfNeeded: async (project) => {
          if (project === BROKEN) throw new Error('loadProjectInfoIfNeeded, invalid path: l2/x/SOURCE');
        },
      },
    },
    actual: [{
      setFullName: (widget: string) => ({ path: widget, getStorFileBase: () => ({ shortName: widget.split('/').pop() }) }),
    }],
  };

  const originalWarn = console.warn;
  console.warn = () => undefined;
  let services: string[];
  try {
    services = await buildStudioServices(SITE, stub);
  } finally {
    console.warn = originalWarn;
  }

  assert.notDeepEqual(services, ANONYMOUS_SERVICES);
  const right = widgetsOn(services[2], 'right');
  assert.equal(right.includes('_102033_/l2/serviceFromDep'), true);
  assert.equal(right.includes('_102021_/l2/serviceFromBroken'), false);
});

test('an undeclared _100554_ widget from the scan is dropped, not kept', () => {
  const services = withRuntimeServices([
    `_100554_serviceMindMap;_100554_servicePreview,${RUNTIME_STUDIO_SERVICES[0]}`,
    '', '', '', '', '', '', '',
  ]);
  assert.deepEqual(studioWidgets(services), [...RUNTIME_STUDIO_SERVICES]);
  assert.equal(widgetsOn(services[0], 'left').includes('_100554_serviceMindMap'), false);
  assert.equal(widgetsOn(services[0], 'right').includes('_100554_servicePreview'), false);
});

test('serviceSource/serviceUnit survive the scan filter, but only at the level they were placed', () => {
  const services = withRuntimeServices([
    '', '',
    `_100554_serviceSource,_102020_someOtherLeft;_100554_serviceUnit,${RUNTIME_STUDIO_SERVICES[0]}`, // level 2
    '', '', '', '', '',
  ]);
  assert.equal(widgetsOn(services[2], 'left').includes('_100554_serviceSource'), true);
  assert.equal(widgetsOn(services[2], 'right').includes('_100554_serviceUnit'), true);
  for (const [level, entry] of services.entries()) {
    if (level === 2) continue;
    assert.equal(widgetsOn(entry, 'left').includes('_100554_serviceSource'), false, `level ${level} left`);
    assert.equal(widgetsOn(entry, 'right').includes('_100554_serviceUnit'), false, `level ${level} right`);
  }
});

test('anonymous fallback still gets the declared pair on the right of every level', () => {
  const services = withRuntimeServices(ANONYMOUS_SERVICES);
  assert.deepEqual(studioWidgets(services), [...RUNTIME_STUDIO_SERVICES]);
  for (const entry of services) {
    assert.deepEqual(widgetsOn(entry, 'right').slice(0, 1 + RUNTIME_STUDIO_SERVICES.length), [
      SERVICE_APP,
      ...RUNTIME_STUDIO_SERVICES,
    ]);
  }
});

// --- Editing tools (TASK-102033-studio-to-102020) ---

/** A plugin that declares one tool, plus the noise a real scan runs into. */
function toolStub(loaded: string[], asked: string[]): MlsPluginApi {
  return {
    plugin: {
      loadAll: async () => undefined,
      getAllMenuActions: (project, { scope }) => {
        asked.push(`${project}:${scope}`);
        if (scope !== STUDIO_TOOLS_SCOPE) return [];
        if (project !== DEP) return [];
        return [
          { widget: 'brokenWithoutProject', priority: 1 },
          { widget: '_102020_/l2/aura/studio/studioEditTool', priority: 2 },
        ];
      },
    },
    l5: { getProjectDependencies: () => [DEP] },
    stor: { server: { loadProjectInfoIfNeeded: async () => undefined } },
  } satisfies MlsPluginApi & { plugin: { loadAll: unknown } } as MlsPluginApi;
}

test('the runtime asks the PLUGINS which editing tool to load — it never names one', async () => {
  // The whole point of moving the studio folder out: the master frontend must not know that the
  // editor lives in 102020. It asks for the `studioTools` scope and imports whatever comes back.
  resetStudioTools();
  const asked: string[] = [];
  const loaded: string[] = [];

  const result = await loadStudioTools(SITE, toolStub(loaded, asked), async (url) => {
    loaded.push(url);
  });

  assert.deepEqual(loaded, ['/_102020_/l2/aura/studio/studioEditTool.js'], 'the widget IS the path');
  assert.deepEqual(result, ['_102020_/l2/aura/studio/studioEditTool']);
  assert.ok(asked.includes(`${SITE}:${STUDIO_TOOLS_SCOPE}`), 'the site project is scanned');
  assert.ok(asked.includes(`${DEP}:${STUDIO_TOOLS_SCOPE}`), 'and so are its dependencies');
});

test('the same tool is imported once per session', async () => {
  resetStudioTools();
  const loaded: string[] = [];
  const load = async (url: string) => { loaded.push(url); };

  await loadStudioTools(SITE, toolStub(loaded, []), load);
  const second = await loadStudioTools(SITE, toolStub(loaded, []), load);

  assert.deepEqual(second, [], 'nothing new the second time');
  assert.equal(loaded.length, 1);
});

test('no plugin means no tool, and that is not an error', async () => {
  // A client app with no Studio simply has no editing tools — the intended behaviour, not a failure.
  resetStudioTools();
  assert.deepEqual(await loadStudioTools(SITE, {}, async () => undefined), []);
  assert.deepEqual(await loadStudioTools(0, undefined, async () => undefined), []);
});

test('a tool that fails to load does not take the scan down', async () => {
  resetStudioTools();
  const result = await loadStudioTools(SITE, toolStub([], []), async () => {
    throw new Error('404');
  });
  assert.deepEqual(result, [], 'reported as nothing loaded, not thrown');
});

// ── Client boot carries only the client services ────────────────────────────────────────────────

test('the client list is the runtime pair plus the declared widgets — nothing scanned', () => {
  const services = clientServices();
  assert.equal(services.length, 8);
  for (const [level, entry] of services.entries()) {
    if (level === 0 || level === 7) {
      assert.deepEqual(widgetsOn(entry, 'left'), [SERVICE_MESSAGES]);
    } else {
      assert.deepEqual(widgetsOn(entry, 'left'), []);
    }
    assert.deepEqual(widgetsOn(entry, 'right'), [SERVICE_APP, ...RUNTIME_STUDIO_SERVICES]);
  }
});

test('nav1 fetches each widget once — distinctWidgets is what the client boot downloads', () => {
  assert.deepEqual(distinctWidgets(clientServices()), [SERVICE_MESSAGES, SERVICE_APP, ...RUNTIME_STUDIO_SERVICES]);
});

test('the studio list keeps the client entries (messages on 0/7, app on every level)', () => {
  const scanned = ['', '', ';_102020_/l2/aura/services/servicePreview', '', '', '', '', '_102020_/l2/aura/services/serviceBehavior;'];
  const studio = distinctWidgets(withRuntimeServices(scanned));
  for (const widget of distinctWidgets(clientServices())) assert.ok(studio.includes(widget), widget);
  assert.ok(studio.includes('_102020_/l2/aura/services/servicePreview'));
});

function nav2Stub(leftSeed: string): { state_: Record<number, Record<string, string>> } {
  const state_: Record<number, Record<string, string>> = {};
  for (let level = 0; level <= 7; level += 1) {
    state_[level] = { left: leftSeed, right: 'stale-right' };
  }
  return { state_ };
}

test('cm sits on the left of levels 0 and 7 only', () => {
  const services = withRuntimeServices(['a;', 'b;', 'c;', 'd;', 'e;', 'f;', 'g;', 'h;']);
  for (const [level, entry] of services.entries()) {
    const left = widgetsOn(entry, 'left');
    if (level === 0 || level === 7) {
      assert.equal(left[0], SERVICE_MESSAGES);
      assert.equal(left.includes(SERVICE_MESSAGES), true);
    } else {
      assert.equal(left.includes(SERVICE_MESSAGES), false, `level ${level}`);
    }
  }
});

test('levels 3–6 put the knob service first even when the scan listed it later', () => {
  const scanned = [
    '',
    '',
    '',
    `_102020_/otherGenome,${DEFAULT_LEFT_BY_LEVEL[3]};`,
    `_102020_/otherBehavior,${DEFAULT_LEFT_BY_LEVEL[4]};`,
    `_102020_/draft,${DEFAULT_LEFT_BY_LEVEL[5]},_100554_serviceSave;`,
    `_102020_/otherExplore,${DEFAULT_LEFT_BY_LEVEL[6]};`,
    '',
  ];
  const services = withRuntimeServices(scanned);
  assert.deepEqual(widgetsOn(services[3], 'left'), [DEFAULT_LEFT_BY_LEVEL[3], '_102020_/otherGenome']);
  assert.deepEqual(widgetsOn(services[4], 'left'), [DEFAULT_LEFT_BY_LEVEL[4], '_102020_/otherBehavior']);
  assert.deepEqual(widgetsOn(services[5], 'left'), [DEFAULT_LEFT_BY_LEVEL[5], '_102020_/draft', '_100554_serviceSave']);
  assert.deepEqual(widgetsOn(services[6], 'left'), [DEFAULT_LEFT_BY_LEVEL[6], '_102020_/otherExplore']);
});

test('left seeds: messages on 0 and 7, first remaining widget on 1–6, empty when the left is empty', () => {
  const nav2Left = nav2Stub(SERVICE_MESSAGES);
  const nav2Right = nav2Stub('stale-right');
  const scanned = [
    '',
    '_102020_/l1First,_102020_/l1Second;',
    '_100554_serviceSource,_102020_/l2Second;',
    `_102020_/other,${DEFAULT_LEFT_BY_LEVEL[3]};`,
    `${DEFAULT_LEFT_BY_LEVEL[4]};`,
    '',
    `${DEFAULT_LEFT_BY_LEVEL[6]},_102020_/otherExplore;`,
    '',
  ];
  withRuntimeServices(scanned, nav2Left as unknown as Element, nav2Right as unknown as Element);
  assert.equal(nav2Left.state_[0].left, SERVICE_MESSAGES);
  assert.equal(nav2Left.state_[1].left, '_102020_/l1First');
  assert.equal(nav2Left.state_[2].left, '_100554_serviceSource');
  assert.equal(nav2Left.state_[3].left, DEFAULT_LEFT_BY_LEVEL[3]);
  assert.equal(nav2Left.state_[4].left, DEFAULT_LEFT_BY_LEVEL[4]);
  assert.equal(nav2Left.state_[5].left, '');
  assert.equal(nav2Left.state_[6].left, DEFAULT_LEFT_BY_LEVEL[6]);
  assert.equal(nav2Left.state_[7].left, SERVICE_MESSAGES);
  for (let level = 0; level <= 7; level += 1) {
    assert.equal(nav2Right.state_[level].right, SERVICE_APP);
  }
});

test('l1 and l2 without cm open the first remaining scanned service', () => {
  const nav2Left = nav2Stub(SERVICE_MESSAGES);
  const scanned = [
    '',
    '_102020_/l1Only;',
    '_100554_serviceSource,_102020_/l2Other;',
    '', '', '', '', '',
  ];
  const services = withRuntimeServices(scanned, nav2Left as unknown as Element);
  assert.deepEqual(widgetsOn(services[1], 'left'), ['_102020_/l1Only']);
  assert.deepEqual(widgetsOn(services[2], 'left'), ['_100554_serviceSource', '_102020_/l2Other']);
  assert.equal(nav2Left.state_[1].left, '_102020_/l1Only');
  assert.equal(nav2Left.state_[2].left, '_100554_serviceSource');
});
