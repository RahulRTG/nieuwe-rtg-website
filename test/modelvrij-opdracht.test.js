'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { opdracht, aiVrijeOmgeving, MODEL_OMGEVING } = require('../scripts/ai-vrij-werkt');
test('modelvrije taak- en bedieningsproeven gebruiken dezelfde strikte uitvoerder', () => {
  assert.equal(opdracht()[0], '--test');
  assert.match(opdracht(['--taken'])[0], /scripts\/voltooiproef\.js$/);
  assert.equal(opdracht(['--taken', '--alleen=bestellen'])[1], '--alleen=bestellen');
  assert.equal(opdracht(['--bediening']).length, 4);
  assert.equal(opdracht(['--bediening']).some(arg=>arg.startsWith('--test-name-pattern')),false,
    'de volledige Office-regressie blijft onderdeel van de strikte ronde');
  assert.ok(opdracht(['--bediening']).includes('--test-timeout=180000'));
  for (const arg of [['--taken', '--vastleggen'], ['--taken', '--alleen='], ['--bediening', 'extra'], ['ander']])
    assert.throws(() => opdracht(arg));
  const bron = Object.fromEntries(MODEL_OMGEVING.map(k => [k, 'niet-gebruiken']));
  bron.RTG_AI_UIT = '0';
  const env = aiVrijeOmgeving(bron);
  for (const k of MODEL_OMGEVING) assert.equal(env[k], undefined);
  assert.equal(env.RTG_AI_UIT, '1');assert.equal(env.RTG_EXTERNE_AI_UIT, '1');
  assert.match(env.NODE_OPTIONS, /ai-vrij-netwerk-slot\.js/);
  assert.equal(bron.RTG_AI_UIT, '0', 'de bronconfiguratie blijft intact');
});
