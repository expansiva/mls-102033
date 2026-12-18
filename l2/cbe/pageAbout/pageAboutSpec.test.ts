/// <mls fileReference="_102033_/l2/cbe/pageAbout/pageAboutSpec.test.ts" enhancement="_blank" />
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  MARKDOWN_LABELS,
  buildPageSpec,
  findAboutTarget,
  literalToJson,
  matchesSearch,
  pageAboutPaths,
  readContract,
  readDefsObject,
  readableName,
  specMarkdown,
  type IAboutSources,
  type IAboutTarget,
} from '/_102033_/l2/cbe/pageAbout/pageAboutSpec.js';
import { storLocation } from '/_102033_/l2/cbe/pageAbout/pageAboutFiles.js';

// ─── Sample files (same shape the generator writes) ────────────────────────

const PAGE_DEFS = `/// <mls fileReference="_1_/l2/mod/web/desktop/page11/pg.defs.ts" enhancement="_blank"/>

export const definition = {
  "intent": "Trabalhar nas tarefas.",
  "sections": [
    { "id": "secLista", "priority": "primary", "purpose": "Escolher a tarefa.", "organisms": ["lista"] },
    { "id": "secAberta", "priority": "secondary", "purpose": "Agir na tarefa.", "organisms": ["acoes"] }
  ],
  "organisms": {
    "lista": { "kind": "list", "text": "As tarefas.", "intents": [] },
    "acoes": { "kind": "actions", "text": "Botões da tarefa.", "intents": [
      { "id": "iniciar", "kind": "submit" },
      { "id": "devolver", "kind": "submit" },
      { "id": "arquivar", "kind": "submit" }
    ] }
  }
};
`;

const SHARED_DEFS = `export const definition = {
  "requests": {
    "qryLista": { "kind": "qry", "trigger": "onLoad" },
    "cmdIniciar": { "kind": "cmd", "trigger": "iniciar" },
    "cmdDevolver": { "kind": "cmd", "trigger": "devolver" },
    "cmdLimpar": { "kind": "cmd", "trigger": "limpar" }
  }
};
`;

const CONTRACT = `export interface Item { id: string }

export interface PgContracts {
  /**
   * Finalidade: Carrega as tarefas.
   * Entrada: page e pageSize.
   * Saída: Página de tarefas.
   */
  'mod.pg.qryLista': {
    kind: 'qry';
    input: { page: number };
    output: { items: Item[] };
    rules: ['veApenasAsSuas'];
    access: { actors: ['membro']; grants: ['g1']; scope: 'own' };
  };
  /**
   * Finalidade: Inicia a tarefa.
   * Processamento: Recusa se não for o responsável
   *   (apenasResponsavel).
   */
  'mod.pg.cmdIniciar': {
    kind: 'cmd';
    writes: 'Tarefa.iniciar';
    input: { id: string; version: number };
    output: { tarefa: Item };
    rules: ['apenasResponsavel', 'veApenasAsSuas'];
    access: { actors: ['membro', 'visitante']; grants: ['g1']; scope: 'own' };
  };
  /**
   * Finalidade: Devolve com motivo.
   */
  'mod.pg.cmdDevolver': {
    kind: 'cmd';
    input: { id: string; motivo: string };
    output: { tarefa: Item };
    rules: ['devolucaoExigeMotivo', 'regraFantasma'];
    access: { actors: ['membro']; grants: ['g1']; scope: 'own' };
  };
  /**
   * Finalidade: Limpa tudo.
   */
  'mod.pg.cmdLimpar': {
    kind: 'cmd';
    input: {};
    output: {};
    rules: [];
    access: { actors: ['membro']; grants: []; scope: 'all' };
  };
  'mod.pg.cmdSemBotao': {
    kind: 'cmd';
    input: {};
    output: {};
    rules: ['apenasResponsavel'];
    access: { actors: ['membro']; grants: []; scope: 'own' };
  };
  'outro.pg.cmdDeOutroModulo': {
    kind: 'cmd';
    rules: [];
    access: { actors: []; grants: []; scope: 'own' };
  };
}
`;

const RULES = `import type { X } from '/_1_/types.js';

export const modRules = {
  "moduleName": "mod",
  "rules": {
    "apenasResponsavel": "Somente o responsável inicia.",
    "veApenasAsSuas": "O membro vê só as suas.",
    "devolucaoExigeMotivo": "Devolver exige motivo.",
    "naoCitada": "Regra que nenhuma ação desta página cita."
  }
} as const satisfies X;
`;

const ACCESS = `export const modAccess = {
  "actors": [
    { "actorId": "membro", "title": "Membro", "description": "Quem trabalha nas tarefas." }
  ]
} as const;
`;

const TARGET: IAboutTarget = {
  project: 1,
  module: 'mod',
  page: 'pg',
  title: 'Página',
  actors: ['membro'],
  device: 'desktop',
  source: 'l2/mod/web/desktop/page11/pg.ts',
};

function sources(overrides: Partial<IAboutSources> = {}): IAboutSources {
  return { pageDefs: PAGE_DEFS, shared: SHARED_DEFS, contract: CONTRACT, rules: RULES, access: ACCESS, ...overrides };
}

function spec(overrides: Partial<IAboutSources> = {}) {
  return buildPageSpec(TARGET, sources(overrides), pageAboutPaths(TARGET));
}

// ─── Finding the page and its files ─────────────────────────────────────────

const CONFIG = {
  projects: {
    '1': {
      modules: [
        {
          moduleId: 'mod',
          frontend: {
            pages: [
              {
                pageId: 'pg',
                route: '/mod/pg',
                source: 'l2/mod/web/desktop/page11/pg.ts',
                componentTag: 'mod--web--desktop--page11--pg-1',
                title: 'Página',
                actors: ['membro'],
              },
            ],
          },
        },
      ],
    },
  },
};

test('findAboutTarget: the desktop tag is the page listed in config.json', () => {
  assert.deepEqual(findAboutTarget(CONFIG, 1, 'MOD--WEB--DESKTOP--PAGE11--PG-1', '/x'), TARGET);
});

test('findAboutTarget: the mobile tag finds the desktop entry and points at the mobile source', () => {
  const target = findAboutTarget(CONFIG, 1, 'mod--web--mobile--page11--pg-1', '/x');
  assert.equal(target?.device, 'mobile');
  assert.equal(target?.source, 'l2/mod/web/mobile/page11/pg.ts');
  assert.equal(target?.title, 'Página');
});

test('findAboutTarget: by route when the tag is not in config.json; module and page only when not listed', () => {
  assert.equal(findAboutTarget(CONFIG, 1, 'x-page-1', '/mod/pg/abc')?.source, 'l2/mod/web/desktop/page11/pg.ts');
  assert.deepEqual(findAboutTarget(CONFIG, 1, 'x-page-1', '/outro/tela'), {
    project: 1, module: 'outro', page: 'tela', title: '', actors: [], device: null, source: '',
  });
  assert.equal(findAboutTarget(null, 1, 'x-page-1', '/'), null);
});

test('pageAboutPaths: page defs, the other device, shared, contract and L4 by convention', () => {
  assert.deepEqual(pageAboutPaths(TARGET), {
    pageDefs: 'l2/mod/web/desktop/page11/pg.defs.ts',
    otherPageDefs: 'l2/mod/web/mobile/page11/pg.defs.ts',
    shared: 'l2/mod/web/shared/pg.defs.ts',
    contract: 'l2/mod/web/contracts/pg.defs.ts',
    rules: 'l4/mod/rules.defs.ts',
    access: 'l4/mod/access.defs.ts',
  });
  const noSource = pageAboutPaths({ ...TARGET, source: '' });
  assert.equal(noSource.pageDefs, '');
  assert.equal(noSource.contract, 'l2/mod/web/contracts/pg.defs.ts');
});

test('storLocation: the mls.stor key parts, extension from the first dot', () => {
  assert.deepEqual(storLocation('l2/mod/web/desktop/page11/pg.defs.ts'), { level: 2, folder: 'mod/web/desktop/page11', shortName: 'pg', extension: '.defs.ts' });
  assert.deepEqual(storLocation('l5/config.json'), { level: 5, folder: '', shortName: 'config', extension: '.json' });
  assert.equal(storLocation('src/x.ts'), null);
});

// ─── Reading the files ──────────────────────────────────────────────────────

test('readDefsObject: the exported literal, with "as const satisfies" after it', () => {
  assert.deepEqual(Object.keys(readDefsObject(RULES)?.rules as object), ['apenasResponsavel', 'veApenasAsSuas', 'devolucaoExigeMotivo', 'naoCitada']);
  assert.equal(readDefsObject('export const x = 1;'), null);
  assert.equal(readDefsObject('export const x = { "a": '), null);
});

test('readDefsObject: a hand-touched literal (comments, bare keys, single quotes, trailing commas)', () => {
  const src = `export const d = {
    // comment
    intent: 'Texto com "aspas", e: dois pontos',
    sections: [ { id: 'a', }, ],
    /* bloco */ text: "a, b: c",
  };`;
  assert.deepEqual(readDefsObject(src), { intent: 'Texto com "aspas", e: dois pontos', sections: [{ id: 'a' }], text: 'a, b: c' });
  assert.equal(literalToJson("{ a: 'x', }"), '{ "a": "x" }');
});

test('readContract: entries of the page only, with kind, rules, actors, scope and comment parts', () => {
  const entries = readContract(CONTRACT, 'mod', 'pg');
  assert.deepEqual(entries.map((e) => e.request), ['qryLista', 'cmdIniciar', 'cmdDevolver', 'cmdLimpar', 'cmdSemBotao']);
  const iniciar = entries[1];
  assert.equal(iniciar.kind, 'cmd');
  assert.deepEqual(iniciar.rules, ['apenasResponsavel', 'veApenasAsSuas']);
  assert.deepEqual(iniciar.actors, ['membro', 'visitante']);
  assert.equal(iniciar.scope, 'own');
  assert.deepEqual(iniciar.parts, [
    { label: 'Finalidade', text: 'Inicia a tarefa.' },
    { label: 'Processamento', text: 'Recusa se não for o responsável (apenasResponsavel).' },
  ]);
  assert.deepEqual(entries[4].parts, []);
});

// ─── Specification ──────────────────────────────────────────────────────────

test('chain intent → request → contract → rule text', () => {
  const s = spec();
  const iniciar = s.actions.find((a) => a.request === 'cmdIniciar');
  assert.equal(iniciar?.label, 'iniciar');
  assert.equal(iniciar?.section, 'secAberta');
  assert.equal(iniciar?.organism, 'acoes');
  assert.equal(iniciar?.purpose, 'Inicia a tarefa.');
  assert.deepEqual(iniciar?.details.map((d) => d.label), ['Processamento']);
  assert.deepEqual(iniciar?.rules, [
    { name: 'apenasResponsavel', text: 'Somente o responsável inicia.' },
    { name: 'veApenasAsSuas', text: 'O membro vê só as suas.' },
  ]);
  assert.equal(iniciar?.actors[0].title, 'Membro');
  const lista = s.actions.find((a) => a.request === 'qryLista');
  assert.equal(lista?.onLoad, true);
  assert.equal(lista?.label, 'lista');
});

test('goal: intent, users with their L4 title, sections with organisms', () => {
  const s = spec();
  assert.equal(s.intent, 'Trabalhar nas tarefas.');
  assert.deepEqual(s.users, [{ id: 'membro', title: 'Membro', description: 'Quem trabalha nas tarefas.' }]);
  assert.deepEqual(s.sections.map((x) => [x.id, x.priority, x.organisms.map((o) => o.name)]), [
    ['secLista', 'primary', ['lista']],
    ['secAberta', 'secondary', ['acoes']],
  ]);
  assert.deepEqual(s.sections[1].organisms[0].intents, ['iniciar', 'devolver', 'arquivar']);
});

test('rules without repetition, command rules first, and the module rules the page does not cite', () => {
  const s = spec();
  assert.deepEqual(s.rules.map((r) => r.name), ['apenasResponsavel', 'veApenasAsSuas', 'devolucaoExigeMotivo', 'regraFantasma']);
  assert.deepEqual(s.rules[0].actions, ['cmdIniciar', 'cmdSemBotao']);
  assert.deepEqual(s.rules[1].actions, ['cmdIniciar', 'qryLista']);
  assert.deepEqual(s.otherRules, [{ name: 'naoCitada', text: 'Regra que nenhuma ação desta página cita.' }]);
});

test('warnings: rule with no text, button with no action, action with no button, no rule, unknown actor', () => {
  const kinds = spec().warnings.map((w) => `${w.kind}:${w.subject}`);
  assert.deepEqual(kinds.sort(), [
    'actionNoIntent:cmdLimpar',
    'actionNoIntent:cmdSemBotao',
    'actionNoRule:cmdLimpar',
    'intentNoAction:arquivar',
    'ruleNoText:regraFantasma',
    'unknownActor:visitante',
  ]);
  const ghost = spec().rules.find((r) => r.name === 'regraFantasma');
  assert.equal(ghost?.text, null);
});

test('missing files: what is there is shown and what is missing is said, without throwing', () => {
  const s = spec({ contract: null, rules: null, access: null });
  // Plan B without a contract: the shared's requests, with no rules.
  assert.deepEqual(s.actions.map((a) => a.request), ['qryLista', 'cmdIniciar', 'cmdDevolver', 'cmdLimpar']);
  assert.equal(s.otherRules, null);
  assert.deepEqual(s.warnings.filter((w) => w.kind === 'fileMissing').map((w) => w.subject), [
    'l4/mod/rules.defs.ts',
    'l4/mod/access.defs.ts',
    'l2/mod/web/contracts/pg.defs.ts',
  ]);
  assert.ok(!s.warnings.some((w) => w.kind === 'actionNoRule' || w.kind === 'unknownActor' || w.kind === 'ruleNoText'));

  const broken = spec({ pageDefs: 'export const definition = { "intent": ', shared: null });
  assert.equal(broken.intent, '');
  assert.ok(broken.warnings.some((w) => w.kind === 'fileUnreadable' && w.subject.endsWith('pg.defs.ts')));
  assert.ok(!broken.warnings.some((w) => w.kind === 'actionNoIntent' || w.kind === 'intentNoAction'));
});

test('other device: defs read from the other folder are flagged', () => {
  const s = spec({ pageDefsFromOtherDevice: true });
  assert.deepEqual(s.warnings.filter((w) => w.kind === 'otherDevice').map((w) => w.subject), ['l2/mod/web/mobile/page11/pg.defs.ts']);
});

test('readableName and search ignore case and accents', () => {
  assert.equal(readableName('enviarParaRevisao'), 'enviar para revisao');
  assert.equal(readableName('cmdAdicionarItensChecklist'), 'adicionar itens checklist');
  assert.equal(readableName('minhas_tarefas'), 'minhas tarefas');
  assert.ok(matchesSearch('REVISÃO', 'enviar para revisao'));
  assert.ok(matchesSearch('', null));
  assert.ok(!matchesSearch('motivo', 'iniciar', null));
});

test('specMarkdown: goal, sections, actions by group and rules', () => {
  const md = specMarkdown(TARGET, spec(), MARKDOWN_LABELS.pt);
  assert.ok(md.startsWith('# Sobre esta página · mod › pg (Página)\n'));
  assert.match(md, /## Objetivo\n\nTrabalhar nas tarefas\./u);
  assert.match(md, /- \*\*secLista\*\* \(principal\): Escolher a tarefa\./u);
  assert.match(md, /### O que a página faz\n\n- \*\*iniciar\*\*: Inicia a tarefa\.\n {2}- Onde: secAberta › acoes\n {2}- Quem pode usar: Membro, visitante \(own\)\n {2}- Somente o responsável inicia\./u);
  assert.match(md, /- \*\*lista\*\* \(ao abrir\): Carrega as tarefas\./u);
  assert.match(md, /- \(regra sem descrição no L4\) `regraFantasma`/u);
  assert.ok(md.endsWith('\n'));
});

// ─── A real generated module, when the workspace has it ────────────────────

const REAL = '../../mls-102047/l2/tarefas/web';
const realFiles = {
  pageDefs: `${REAL}/desktop/page11/minhas_tarefas.defs.ts`,
  shared: `${REAL}/shared/minhas_tarefas.defs.ts`,
  contract: `${REAL}/contracts/minhas_tarefas.defs.ts`,
  rules: '../../mls-102047/l4/tarefas/rules.defs.ts',
  access: '../../mls-102047/l4/tarefas/access.defs.ts',
};
const hasReal = Object.values(realFiles).every((path) => existsSync(path));

test('real generated contract still reads (guards against a generator change)', { skip: !hasReal && 'mls-102047 not in this workspace' }, () => {
  const text = (path: string) => readFileSync(path, 'utf8');
  const target: IAboutTarget = {
    project: 102047, module: 'tarefas', page: 'minhas_tarefas', title: '', actors: ['membroEquipe'], device: 'desktop',
    source: 'l2/tarefas/web/desktop/page11/minhas_tarefas.ts',
  };
  const s = buildPageSpec(target, {
    pageDefs: text(realFiles.pageDefs),
    shared: text(realFiles.shared),
    contract: text(realFiles.contract),
    rules: text(realFiles.rules),
    access: text(realFiles.access),
  }, pageAboutPaths(target));
  assert.ok(s.intent.length > 0);
  assert.ok(s.sections.length > 0);
  assert.ok(s.actions.length > 0);
  assert.ok(s.actions.every((a) => a.kind === 'cmd' || a.kind === 'qry'), 'every entry has a kind');
  assert.ok(s.actions.some((a) => a.rules.length > 0 && a.rules.every((r) => r.text)), 'rules resolve to L4 text');
  assert.ok(s.actions.every((a) => a.purpose.length > 0), 'every entry has a purpose');
  assert.ok(s.actions.filter((a) => a.kind === 'cmd').some((a) => a.section), 'commands are placed on the screen');
  assert.ok(s.users.every((u) => u.title !== u.id), 'actors resolve to L4 titles');
  assert.ok(!s.warnings.some((w) => w.kind === 'fileUnreadable'), JSON.stringify(s.warnings));
});
