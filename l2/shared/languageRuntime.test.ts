/// <mls fileReference="_102033_/l2/shared/languageRuntime.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  applyBootLanguage,
  getNextRuntimeLanguage,
  getRuntimeLanguage,
  listRuntimeLanguages,
  readSavedUserLanguage,
  resolveRuntimeLanguage,
  seedSavedUserLanguage,
  setRuntimeLanguage,
} from '/_102033_/l2/shared/languageRuntime.js';

test('normalizes and deduplicates configured languages', () => {
  assert.deepEqual(listRuntimeLanguages(['en', 'pt-BR', 'pt_br', 'EN']), ['en', 'pt-br']);
});

test('resolves a regional document language to its configured primary language', () => {
  const languages = ['en', 'pt'];
  assert.equal(resolveRuntimeLanguage(languages, 'pt-BR'), 'pt');
  assert.equal(getRuntimeLanguage(languages, 'fr'), 'en');
});

test('cycles configured languages in declaration order', () => {
  const languages = ['en', 'pt'];
  assert.equal(getNextRuntimeLanguage(languages, 'en'), 'pt');
  assert.equal(getNextRuntimeLanguage(languages, 'pt-BR'), 'en');
  assert.equal(getNextRuntimeLanguage(['en'], 'en'), undefined);
});

test('sets the html language and requests component updates', () => {
  let updates = 0;
  const runtimeDocument = {
    documentElement: { lang: 'en' },
    querySelectorAll: () => [
      { requestUpdate: () => { updates += 1; } },
      {},
      { requestUpdate: () => { updates += 1; } },
    ],
  };

  setRuntimeLanguage('pt-BR', ['en', 'pt'], runtimeDocument);

  assert.equal(runtimeDocument.documentElement.lang, 'pt');
  assert.equal(updates, 2);
});

test('rejects a language that is not configured', () => {
  const runtimeDocument = {
    documentElement: { lang: 'en' },
    querySelectorAll: () => [],
  };

  assert.throws(
    () => setRuntimeLanguage('fr', ['en', 'pt'], runtimeDocument),
    /language not available \(valid: en, pt\)/u,
  );
});

function bootDocument(lang: string) {
  return { documentElement: { lang }, querySelectorAll: () => [] };
}

test('boot: a product with only en leaves a pt-BR document in en', () => {
  const runtimeDocument = bootDocument('pt-BR');
  assert.equal(applyBootLanguage(['en'], runtimeDocument), 'en');
  assert.equal(runtimeDocument.documentElement.lang, 'en');
});

test('boot: a product with pt and en keeps a pt-BR document in pt', () => {
  const runtimeDocument = bootDocument('pt-BR');
  assert.equal(applyBootLanguage(['pt', 'en'], runtimeDocument), 'pt');
  assert.equal(runtimeDocument.documentElement.lang, 'pt');
});

test('boot: an empty document language starts on the first configured language', () => {
  const first = bootDocument('');
  assert.equal(applyBootLanguage(['pt', 'en'], first), 'pt');
  assert.equal(first.documentElement.lang, 'pt');
  const second = bootDocument('');
  assert.equal(applyBootLanguage(['en', 'pt'], second), 'en');
  assert.equal(second.documentElement.lang, 'en');
});

test('boot: no configured language leaves the document untouched and does not throw', () => {
  const runtimeDocument = bootDocument('pt-BR');
  assert.equal(applyBootLanguage([], runtimeDocument), undefined);
  assert.equal(runtimeDocument.documentElement.lang, 'pt-BR');
});

test('saved user language: reads userSettings and ignores blank and broken JSON', () => {
  assert.equal(readSavedUserLanguage('{"language":"pt-BR"}'), 'pt-BR');
  assert.equal(readSavedUserLanguage('{"language":"default"}'), 'default');
  assert.equal(readSavedUserLanguage('{"language":"  "}'), undefined);
  assert.equal(readSavedUserLanguage('{}'), undefined);
  assert.equal(readSavedUserLanguage('not json'), undefined);
  assert.equal(readSavedUserLanguage(null), undefined);
});

test('boot: the saved user language seeds an empty document and survives with no configured language', () => {
  const runtimeDocument = bootDocument('');
  assert.equal(seedSavedUserLanguage('{"language":"pt-BR"}', runtimeDocument), 'pt-BR');
  assert.equal(applyBootLanguage([], runtimeDocument), undefined);
  assert.equal(runtimeDocument.documentElement.lang, 'pt-BR');
});

test('boot: the saved user language is resolved against configured languages', () => {
  const both = bootDocument('');
  seedSavedUserLanguage('{"language":"pt-BR"}', both);
  assert.equal(applyBootLanguage(['en', 'pt'], both), 'pt');
  const onlyEn = bootDocument('');
  seedSavedUserLanguage('{"language":"pt-BR"}', onlyEn);
  assert.equal(applyBootLanguage(['en'], onlyEn), 'en');
});

test('boot: a saved "default" follows the browser language; no saved choice changes nothing', () => {
  const byBrowser = bootDocument('');
  assert.equal(seedSavedUserLanguage('{"language":"default"}', byBrowser, 'pt-BR'), 'pt-BR');
  assert.equal(byBrowser.documentElement.lang, 'pt-BR');
  const untouched = bootDocument('');
  assert.equal(seedSavedUserLanguage(null, untouched, 'pt-BR'), undefined);
  assert.equal(untouched.documentElement.lang, '');
});

test('boot: an explicit html lang wins over the saved user language', () => {
  const runtimeDocument = bootDocument('en');
  assert.equal(seedSavedUserLanguage('{"language":"pt-BR"}', runtimeDocument), undefined);
  assert.equal(runtimeDocument.documentElement.lang, 'en');
});

test('the spa and pwa templates carry no lang on the html tag', () => {
  for (const template of ['spa/index.html', 'pwa/index.html']) {
    const html = readFileSync(new URL(`./${template}`, import.meta.url), 'utf8');
    const tag = html.match(/<html\b[^>]*>/iu)?.[0] ?? '';
    assert.ok(tag, `${template} has an html tag`);
    assert.doesNotMatch(tag, /\blang\s*=/iu, template);
  }
});
