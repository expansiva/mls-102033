/// <mls fileReference="_102033_/l2/shared/onboardingHelp.test.ts" enhancement="_blank" />
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  helpLabel,
  helpParagraphs,
  pickHelpText,
  readHelpOpen,
  writeHelpOpen,
} from '/_102033_/l2/shared/onboardingHelp.js';

test('pickHelpText: exact language, then prefix (pt -> pt-BR)', () => {
  const record = { en: 'Hello', 'pt-BR': 'Ola' };
  assert.equal(pickHelpText(record, ['en', 'pt-BR'], 'en'), 'Hello');
  assert.equal(pickHelpText(record, ['en', 'pt-BR'], 'pt-BR'), 'Ola');
  assert.equal(pickHelpText(record, ['en', 'pt-BR'], 'pt'), 'Ola');
});

test('pickHelpText: missing language falls to the user language, then to the first key', () => {
  const record = { en: 'Hello', fr: 'Salut' };
  assert.equal(pickHelpText(record, ['en', 'pt-BR'], 'pt-BR', 'fr'), 'Salut');
  assert.equal(pickHelpText({ fr: 'Salut', de: 'Hallo' }, ['en', 'pt-BR'], 'pt-BR', 'es'), 'Salut');
  assert.equal(pickHelpText({}, ['en'], 'en'), undefined);
  assert.equal(pickHelpText(undefined, ['en'], 'en'), undefined);
});

test('helpParagraphs splits on blank lines and keeps text as is', () => {
  assert.deepEqual(helpParagraphs('One\nstill one\n\nTwo <b>x</b>\n \n\nThree'), ['One\nstill one', 'Two <b>x</b>', 'Three']);
  assert.deepEqual(helpParagraphs('  \n\n '), []);
});

test('helpLabel: English by default, Portuguese for pt*', () => {
  assert.equal(helpLabel('continue', 'en'), 'Continue');
  assert.equal(helpLabel('continue', ''), 'Continue');
  assert.equal(helpLabel('help', 'pt-BR'), 'Ajuda');
  assert.equal(helpLabel('close', 'pt'), 'Fechar');
});

test('readHelpOpen: no value or no record for the module is open; closed record is closed', () => {
  assert.equal(readHelpOpen(null, 'slack'), true);
  assert.equal(readHelpOpen('{}', 'slack'), true);
  assert.equal(readHelpOpen('{"telegram":true}', 'slack'), true);
  assert.equal(readHelpOpen('{"slack":true}', 'slack'), false);
});

test('readHelpOpen: unreadable value is open and warns', () => {
  const warnings: unknown[][] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    assert.equal(readHelpOpen('{nope', 'slack'), true);
    assert.equal(readHelpOpen('[1]', 'slack'), true);
  } finally {
    console.warn = original;
  }
  assert.equal(warnings.length, 2);
});

test('writeHelpOpen keeps other modules and round-trips with readHelpOpen', () => {
  const closed = writeHelpOpen(null, 'slack', false);
  assert.equal(readHelpOpen(closed, 'slack'), false);
  const both = writeHelpOpen(closed, 'telegram', false);
  assert.equal(readHelpOpen(both, 'telegram'), false);
  const reopened = writeHelpOpen(both, 'slack', true);
  assert.equal(readHelpOpen(reopened, 'slack'), true);
  assert.equal(readHelpOpen(reopened, 'telegram'), false);
  assert.equal(readHelpOpen(writeHelpOpen('{nope', 'slack', false), 'slack'), false);
});
