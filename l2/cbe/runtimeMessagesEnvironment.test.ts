/// <mls fileReference="_102033_/l2/cbe/runtimeMessagesEnvironment.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { environment, setEnvironment } from '/_102036_/l2/environmentContract.js';
import { applyRuntimeMessagesEnvironment, buildProgramMenu } from '/_102033_/l2/cbe/runtimeMessagesEnvironment.js';

const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'runtimeMessagesEnvironment.ts'),
    'utf8',
);

type MlsHolder = {
    mls?: {
        events?: { getPushSubscriptionForBackend?: () => Promise<unknown> };
        stor?: unknown;
    };
};

test('after applyRuntimeMessagesEnvironment, notifications are not the inert default', async () => {
    const holder = globalThis as MlsHolder;
    const previousMls = holder.mls;
    const subscription = { endpoint: 'https://push.example/ep', keys: { p256dh: 'p', auth: 'a' } };
    holder.mls = {
        ...(previousMls ?? {}),
        events: { getPushSubscriptionForBackend: async () => subscription },
    };
    setEnvironment({});
    try {
        assert.equal(await environment.notifications.getPushSubscriptionForBackend(), null);

        applyRuntimeMessagesEnvironment();

        assert.deepEqual(
            await environment.notifications.getPushSubscriptionForBackend(),
            subscription,
        );
    } finally {
        setEnvironment({});
        if (previousMls === undefined) delete holder.mls;
        else holder.mls = previousMls;
    }
});

test('runtimeMessagesEnvironment registers notifications (the detector that found the defect)', () => {
    const count = (source.match(/notifications/g) ?? []).length;
    assert.ok(count > 0, `grep -c notifications must be > 0, got ${count}`);
});

test('runtime environment gains bots/getAgents from the base and keeps its own config', async () => {
    assert.match(source, /\.\.\.collabMessagesEnvironmentBase/);

    type MlsHolder = {
        mls?: {
            events?: { getPushSubscriptionForBackend?: () => Promise<unknown> };
            stor?: { files?: Record<string, unknown> };
            bots?: {
                getBotContextVarsBeforeMessageSend?: (thread: unknown, prompt: string) => Promise<string[]>;
                getBotContextVarsBeforeMessageSend2?: (vars: string[], myArgs: Record<string, unknown>) => Promise<unknown[]>;
            };
        };
    };
    const holder = globalThis as MlsHolder;
    const previousMls = holder.mls;
    const previousWindow = (globalThis as { window?: unknown }).window;
    holder.mls = {
        ...(previousMls ?? {}),
        stor: { files: (previousMls as { stor?: { files?: Record<string, unknown> } } | undefined)?.stor?.files ?? {} },
        bots: {
            getBotContextVarsBeforeMessageSend: async () => ['from-base'],
            getBotContextVarsBeforeMessageSend2: async () => [],
        },
    };
    (globalThis as { window?: unknown }).window = {
        location: { origin: 'https://app.example' },
        collabBoot: { pageTitle: 'RuntimeTitle' },
    };

    setEnvironment({});
    try {
        applyRuntimeMessagesEnvironment();

        assert.deepEqual(await environment.getAgents(), []);
        assert.deepEqual(
            await environment.bots.getBotContextVarsBeforeMessageSend({} as never, ''),
            ['from-base'],
        );
        assert.equal(environment.config.getMenuMode(), 'custom');
        assert.equal(environment.config.getApiUrl(), 'https://app.example/msg');
        assert.equal(environment.config.getApiCredentials(), 'same-origin');
        assert.equal(environment.config.getDefaultUserName(), 'RuntimeTitle');
        assert.equal(
            environment.config.generateSvgAvatarEnabled(),
            false,
            'runtime config must win: Studio generateSvgAvatarEnabled must not leak through the base',
        );
    } finally {
        setEnvironment({});
        if (previousMls === undefined) delete holder.mls;
        else holder.mls = previousMls;
        if (previousWindow === undefined) delete (globalThis as { window?: unknown }).window;
        else (globalThis as { window?: unknown }).window = previousWindow;
    }
});

test('runtime environment wires agents (the default silently swallowed every @@agent run)', async () => {
    assert.match(source, /agents: runtimeAgents/);

    type AgentsHolder = { mls?: { stor?: { files?: Record<string, unknown> } } };
    const holder = globalThis as AgentsHolder;
    const previousMls = holder.mls;
    const previousWindow = (globalThis as { window?: unknown }).window;
    // A booted-but-empty store: what an app looks like before (or without) the
    // cbeMiniCfe login + preload that fills mls.stor.files.
    holder.mls = { ...(previousMls ?? {}), stor: { files: {} } };
    (globalThis as { window?: unknown }).window = {
        mls: holder.mls,
        location: { origin: 'https://app.example' },
        collabBoot: { pageTitle: 'RuntimeTitle' },
    };

    setEnvironment({});
    try {
        // The defect: the contract default RESOLVES doing nothing, so the chat's
        // fire-and-forget call never fails and the message spins forever.
        assert.equal(
            await environment.agents.executeAgent('agentPlanner1', {} as never),
            undefined,
        );
        assert.equal(await environment.agents.loadAgent('agentPlanner1'), null);

        applyRuntimeMessagesEnvironment();

        // Now it says why it cannot run instead of pretending it did.
        await assert.rejects(
            () => environment.agents.executeAgent('agentPlanner1', {} as never),
            /mls\.stor\.files is empty/,
        );
        await assert.rejects(
            () => environment.agents.loadAgent('agentPlanner1'),
            /mls\.stor\.files is empty/,
        );
    } finally {
        setEnvironment({});
        if (previousMls === undefined) delete holder.mls;
        else holder.mls = previousMls;
        if (previousWindow === undefined) delete (globalThis as { window?: unknown }).window;
        else (globalThis as { window?: unknown }).window = previousWindow;
    }
});

test('opening a program shows the app pane on a phone — tabs and iframes never pass through popstate', () => {
    const body = source.slice(source.indexOf('export async function openProgramUnified'));
    const close = body.indexOf('closeAuraAside()');
    const firstBranch = body.indexOf('if (basePath && item.url.startsWith(basePath))');
    assert.ok(close > 0 && close < firstBranch, 'closeAuraAside must run before every branch');
});

const SITE = 102047;
const MASTER = 102034;

type AppEntry = {
    projectId: number;
    moduleId: string;
    basePath: string;
    navigation: Array<{ id: string; label: string; href: string; icon?: string }>;
};

const bffApps: AppEntry[] = [
    {
        projectId: MASTER,
        moduleId: 'monitor',
        basePath: '/monitor',
        navigation: [{ id: 'mon', label: 'Monitor', href: '/monitor' }],
    },
    {
        projectId: SITE,
        moduleId: 'orders',
        basePath: '/orders',
        navigation: [{ id: 'old-page', label: 'Old', href: '/orders/old' }],
    },
];

function draftConfig(pageId: string, icon?: string): string {
    return JSON.stringify({
        projects: {
            [String(SITE)]: {
                modules: [{
                    moduleId: 'orders',
                    basePath: '/orders',
                    navigation: [{ id: pageId, label: pageId, href: `/orders/${pageId}`, ...(icon === undefined ? {} : { icon }) }],
                }],
            },
        },
    });
}

function installDraftMenu(
    mode: 'studio' | 'production',
    configBody: string,
    apps: AppEntry[] = bffApps,
): { errors: unknown[][]; restore: () => void } {
    const host = globalThis as {
        mls?: { stor?: unknown; sites?: { getMode?: () => 'studio' | 'production' } };
        collabBoot?: { projectId?: string };
        fetch?: typeof fetch;
    };
    const previous = { mls: host.mls, boot: host.collabBoot, fetch: host.fetch };
    const errors: unknown[][] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => { errors.push(args); };
    host.collabBoot = { projectId: String(SITE) };
    host.mls = {
        ...(previous.mls ?? {}),
        sites: { getMode: () => mode },
        stor: {
            getKeyToFiles: (project: number, level: number, shortName: string, folder: string, extension: string) =>
                `${project}|${level}|${shortName}|${folder}|${extension}`,
            files: {
                [`${SITE}|5|config||.json`]: {
                    project: SITE,
                    status: 'nochange',
                    inLocalStorage: false,
                    getContent: async () => configBody,
                },
            },
        },
    };
    host.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as { routine?: string };
        if (body.routine !== 'monitor.appsMenu.load') {
            throw new Error(`unexpected routine ${String(body.routine)}`);
        }
        return new Response(JSON.stringify({ ok: true, data: { apps } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
        });
    }) as typeof fetch;
    return {
        errors,
        restore() {
            console.error = origError;
            host.mls = previous.mls;
            host.collabBoot = previous.boot;
            host.fetch = previous.fetch;
        },
    };
}

function menuUrls(menus: Array<{ project: number; menu: Array<{ url: string }> }>): string[] {
    return menus.flatMap((menu) => menu.menu.map((item) => `${menu.project}:${item.url}`));
}

test('st39: Studio ligado mostra o item novo do rascunho e mantém o módulo mestre', async () => {
    const env = installDraftMenu('studio', draftConfig('new-page'));
    try {
        const found = menuUrls(await buildProgramMenu());
        assert.deepEqual(found, [`${MASTER}:/monitor`, `${SITE}:/orders/new-page`]);
        assert.equal(env.errors.length, 0);
    } finally {
        env.restore();
    }
});

test('st39: Studio desligado fica só com o menu do BFF', async () => {
    const env = installDraftMenu('production', draftConfig('new-page'));
    try {
        const found = menuUrls(await buildProgramMenu());
        assert.deepEqual(found, [`${MASTER}:/monitor`, `${SITE}:/orders/old`]);
        assert.equal(env.errors.length, 0);
    } finally {
        env.restore();
    }
});

function menuIcons(menus: Array<{ project: number; icon: string; menu: Array<{ url: string; icon: string }> }>): string[] {
    return menus.flatMap((menu) => [
        `module:${menu.project}:${menu.icon}`,
        ...menu.menu.map((item) => `${menu.project}:${item.url}=${item.icon}`),
    ]);
}

test('rt165: BFF copies a nav icon and uses empty string when it is missing or blank', async () => {
    const apps: AppEntry[] = [
        {
            projectId: MASTER,
            moduleId: 'monitor',
            basePath: '/monitor',
            navigation: [
                { id: 'mon', label: 'Monitor', href: '/monitor', icon: 'list-todo' },
                { id: 'blank', label: 'Blank', href: '/monitor/blank', icon: '' },
                { id: 'none', label: 'None', href: '/monitor/none' },
            ],
        },
    ];
    const env = installDraftMenu('production', draftConfig('new-page'), apps);
    try {
        assert.deepEqual(menuIcons(await buildProgramMenu()), [
            `module:${MASTER}:`,
            `${MASTER}:/monitor=list-todo`,
            `${MASTER}:/monitor/blank=`,
            `${MASTER}:/monitor/none=`,
        ]);
    } finally {
        env.restore();
    }
});

test('rt165: Studio draft copies the nav icon from l5/config.json', async () => {
    const env = installDraftMenu('studio', draftConfig('new-page', 'list-todo'));
    try {
        const icons = menuIcons(await buildProgramMenu());
        assert.equal(icons.includes(`${SITE}:/orders/new-page=list-todo`), true);
        assert.equal(icons.includes(`module:${SITE}:`), true);
    } finally {
        env.restore();
    }
});

test('menu icon svg: a safe iconSvg reaches the menu item, an unsafe one is dropped with a warning', async () => {
    const safe = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 12h18"/></svg>';
    const unsafe = '<svg viewBox="0 0 24 24"><script>alert(1)</script></svg>';
    const apps: AppEntry[] = [{
        projectId: MASTER,
        moduleId: 'monitor',
        basePath: '/monitor',
        navigation: [
            { id: 'ok', label: 'Ok', href: '/monitor/ok', icon: 'house', iconSvg: safe } as AppEntry['navigation'][number],
            { id: 'bad', label: 'Bad', href: '/monitor/bad', iconSvg: unsafe } as AppEntry['navigation'][number],
        ],
    }];
    const warnings: unknown[][] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => { warnings.push(args); };
    const env = installDraftMenu('production', draftConfig('new-page'), apps);
    try {
        const items = (await buildProgramMenu())[0].menu;
        assert.equal(items[0].iconSvg, safe);
        assert.equal(items[0].icon, 'house');
        assert.equal('iconSvg' in items[1], false);
        assert.equal(JSON.stringify(warnings).includes('monitor/bad dropped'), true);
    } finally {
        env.restore();
        console.warn = origWarn;
    }
});

test('st39: config inválido mantém o BFF e avisa no console', async () => {
    const env = installDraftMenu('studio', '{');
    try {
        const found = menuUrls(await buildProgramMenu());
        assert.deepEqual(found, [`${MASTER}:/monitor`, `${SITE}:/orders/old`]);
        assert.equal(JSON.stringify(env.errors).includes('not valid JSON'), true);
    } finally {
        env.restore();
    }
});

// ---- openTaskDetailsTab: the task card in the app's Detail tab ----

import { openTaskDetailsTab } from '/_102033_/l2/cbe/runtimeMessagesEnvironment.js';

type FakeElement = {
    tag: string;
    attributes: Map<string, string>;
    style: Record<string, string>;
    children: FakeElement[];
    task?: unknown;
    message?: unknown;
    setAttribute(name: string, value: string): void;
    appendChild(child: FakeElement): void;
};

function fakeElement(tag: string): FakeElement {
    return {
        tag,
        attributes: new Map(),
        style: {},
        children: [],
        setAttribute(name, value) { this.attributes.set(name, value); },
        appendChild(child) { this.children.push(child); },
    };
}

function fakeShell() {
    const opened: Array<{ id: string; title: string; element: FakeElement }> = [];
    const tabs = new Map<string, FakeElement>();
    const nav3 = {
        openTab(tab: { id: string; title: string; element: unknown }) {
            opened.push(tab as { id: string; title: string; element: FakeElement });
            tabs.set(tab.id, tab.element as FakeElement);
        },
        closeTab(id: string) { tabs.delete(id); },
    };
    const deps = {
        nav3,
        createElement: (tag: string) => fakeElement(tag) as unknown as HTMLElement,
        loadTaskInfo: async () => undefined,
        before: () => undefined,
        after: () => undefined,
    };
    return { opened, tabs, nav3, deps };
}

test('openTaskDetailsTab opens the Detail tab with the card inside a host the in-place editor skips', async () => {
    const shell = fakeShell();
    const task = { PK: 't1' };
    const message = { createAt: 'm1' };
    assert.equal(await openTaskDetailsTab('thread/m1', task, message, shell.deps), true);
    assert.equal(shell.opened.length, 1);
    const tab = shell.opened[0];
    assert.equal(tab.id, 'detail');
    assert.equal(tab.element.tag, 'service-detail-100554');
    assert.ok(tab.element.attributes.has('data-studio-no-edit'), 'the host is marked so regionHost() skips it');
    const info = tab.element.children[0];
    assert.equal(info.tag, 'collab-messages-task-info-102025');
    assert.equal(info.attributes.get('messageId'), 'thread/m1');
    assert.equal(info.task, task);
    assert.equal(info.message, message);
});

test('openTaskDetailsTab: open, close the tab, open again — the tab every time', async () => {
    const shell = fakeShell();
    for (let i = 0; i < 3; i++) {
        assert.equal(await openTaskDetailsTab('thread/m1', { PK: 't1' }, {}, shell.deps), true);
        assert.ok(shell.tabs.has('detail'));
        shell.nav3.closeTab('detail');
        assert.ok(!shell.tabs.has('detail'));
    }
    assert.equal(shell.opened.length, 3);
});

test('openTaskDetailsTab does not depend on which environment registered last (the service-area regression)', async () => {
    const shell = fakeShell();
    let serviceAreaCalls = 0;
    // What 102020 serviceCollabMessages registers when the messages service bootstraps: it opens elsewhere.
    setEnvironment({
        tasks: {
            openTaskDetails: async () => { serviceAreaCalls++; return { openLocal: false, element: undefined }; },
        },
    } as never);
    try {
        assert.equal(await openTaskDetailsTab('thread/m1', { PK: 't1' }, {}, shell.deps), true);
        assert.equal(await openTaskDetailsTab('thread/m1', { PK: 't1' }, {}, shell.deps), true);
        assert.equal(shell.opened.length, 2);
        assert.equal(serviceAreaCalls, 0);
    } finally {
        setEnvironment({});
    }
});

test('openTaskDetailsTab without the unified shell (no nav3) answers false and builds nothing', async () => {
    let created = 0;
    const result = await openTaskDetailsTab('thread/m1', {}, {}, {
        nav3: null,
        createElement: (tag: string) => { created++; return fakeElement(tag) as unknown as HTMLElement; },
        loadTaskInfo: async () => undefined,
        before: () => undefined,
        after: () => undefined,
    });
    assert.equal(result, false);
    assert.equal(created, 0);
});

test('the runtime environment opens task details through openTaskDetailsTab (one implementation)', () => {
    assert.match(source, /openTaskDetails: async \(messageId, _taskId, task, message\) => \{\s*await openTaskDetailsTab\(messageId, task, message\);/);
});
