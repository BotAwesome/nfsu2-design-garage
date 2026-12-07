import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { browserLanguage, createI18n, LANGUAGES } from '../src/i18n/index.js';
import { sanitizePrefs } from '../src/state.js';

test('every language provides the same keys and placeholders as English', () => {
  const [english, ...others] = LANGUAGES;
  assert.equal(english.code, 'en');
  const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join();
  for (const language of others) {
    assert.deepEqual(Object.keys(language.messages).sort(), Object.keys(english.messages).sort(), language.code);
    for (const [key, text] of Object.entries(english.messages)) {
      assert.equal(placeholders(language.messages[key]), placeholders(text), `${language.code} ${key}`);
    }
  }
});

test('without a choice the language of the browser is used', () => {
  assert.equal(browserLanguage(['pt-PT', 'en']), 'pt-BR');
  assert.equal(browserLanguage(['ja', 'fr-CA', 'de']), 'fr');
  assert.equal(sanitizePrefs(null, ['de-AT']).lang, 'de');
  assert.equal(sanitizePrefs({ lang: 'en', chosen: true }, ['fr']).lang, 'en');
});

test('all keys used in the source exist', () => {
  const english = LANGUAGES[0].messages;
  // Every component, wherever it sits under src/.
  const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.jsx')).map((f) => f.replaceAll('\\', '/'));
  assert.ok(files.includes('ui/planner/Planner.jsx'));
  for (const file of files) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    for (const [, key] of source.matchAll(/\bt\('([\w.]+)'/g)) assert.ok(key in english, `${file}: ${key}`);
  }
});

test('the app carries its own name', () => {
  assert.equal(createI18n('de', 'metric').t('app.title'), 'Design Garage');
  for (const { messages } of LANGUAGES) assert.ok(!Object.values(messages).some((text) => text.includes('Dyno Garage')));
});

test('the version is unset until the player picks one, and only the two known ones are kept', () => {
  assert.equal(sanitizePrefs(null).version, null);
  assert.equal(sanitizePrefs({ version: 'revived' }).version, 'revived');
  assert.equal(sanitizePrefs({ version: 'original' }).version, 'original');
  assert.equal(sanitizePrefs({ version: 'x' }).version, null);
});
