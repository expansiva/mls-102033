/// <mls fileReference="_102033_/l2/shared/menuText.test.ts" enhancement="_blank" />
import test from 'node:test';
import assert from 'node:assert/strict';
import { asTextMap, pickMenuText } from '/_102033_/l2/shared/menuText.js';

const langs = ['en', 'pt-BR'];
const map = { en: 'Bot', 'pt-BR': 'Robô' };

test('a map with the active language gives its text', () => {
  assert.equal(pickMenuText(map, 'Bot', langs, 'pt-BR'), 'Robô');
  assert.equal(pickMenuText(map, 'Robô', langs, 'en'), 'Bot');
});

test('a map without the active language follows the help rule: saved user language, then the first key', () => {
  assert.equal(pickMenuText({ en: 'Bot', 'pt-BR': 'Robô' }, 'x', ['en', 'pt-BR', 'es'], 'es', 'pt-BR'), 'Robô');
  assert.equal(pickMenuText({ en: 'Bot', 'pt-BR': 'Robô' }, 'x', ['en', 'pt-BR', 'es'], 'es'), 'Bot');
});

test('without a map the field of today stays', () => {
  assert.equal(pickMenuText(undefined, 'Bot', langs, 'pt-BR'), 'Bot');
  assert.equal(pickMenuText({}, 'Bot', langs, 'pt-BR'), 'Bot');
});

test('asTextMap keeps only an object of strings', () => {
  assert.deepEqual(asTextMap({ en: 'a', pt: 1 }), { en: 'a' });
  assert.equal(asTextMap('x'), undefined);
  assert.equal(asTextMap(['a']), undefined);
  assert.equal(asTextMap({}), undefined);
});
