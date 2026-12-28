'use strict';
/* DE BROWSERCANARY VAN wacht.yml DRAAIT DE BENEN VAN ci.yml, EN KAN DUS AF.

   Tot 27 december 2026 draaide een job van 45 minuten de hele schermsuite en
   daarna de hele a11y-scan. ci.yml doet datzelfde werk op negen machines, en de
   canary werd elke week halverwege afgekapt (issue 293). Een wacht die niet kan
   slagen, bewaakt niets. Deze toets houdt vast dat hij opgedeeld blijft, dat
   de delen samen alles zijn, en dat een deel zonder browser zakt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const W = require('../scripts/lib/werkstroom');
const slot = require('../scripts/slotsuite');

const lees = naam => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', naam), 'utf8');
const WACHT = lees('wacht.yml'), CI = lees('ci.yml');
const jobs = W.ontleed(WACHT).jobs;

test('de canary draait letterlijk de benen, de omgeving en het oordeel van ci.yml', () => {
  assert.deepEqual(slot.CANARY_WIJKT_AF, {}, 'een ander been dan ci.yml is een andere proef');
});

test('elk deel houdt zijn termijn, en een ander deel stopt niet als er een zakt', () => {
  for (const [id, delen, minuten] of [['browser', 5, 60], ['a11y', 4, 45]]) {
    const job = jobs[id];
    assert.equal(Number(job['timeout-minutes']), minuten, id);
    assert.deepEqual(job.strategy.matrix.deel.map(Number), Array.from({ length: delen }, (_, i) => i + 1), id);
    assert.equal(String(job.strategy['fail-fast']), 'false', id);
    assert.ok(!('continue-on-error' in job), id);
  }
});

test('een deel zonder browser of coturn zakt, in plaats van zich over te slaan', () => {
  const e2e = jobs.browser.steps.find(s => /npm run e2e/.test(s.run || ''));
  assert.deepEqual(e2e.env, { RTG_E2E_STRICT: '1', RTG_EIS_INFRA: 'browser' });
  assert.ok(jobs.browser.steps.some(s => /apt-get install .*\bcoturn\b/.test(s.run || '')));
  const a11y = jobs.a11y.steps.find(s => /scripts\/a11y\.js/.test(s.run || ''));
  assert.deepEqual(a11y.env, { A11Y_STRICT: '1' });
});

test('de afleiding ziet een afwijkend been, een andere omgeving en een andere inrichting', () => {
  const laag = () => ({ a11y: slot.a11yVanKeten(CI, '/ronde'), schermen: slot.schermenVanKeten(CI, '/ronde') });
  const merken = l => l.schermen.stappen.concat(l.a11y.stappen).flatMap(s => (s[2] && s[2].ook) || []).length;
  const goed = laag();
  assert.deepEqual(slot.tweelingen('wacht.yml', WACHT, '/ronde', goed), {});
  assert.equal(merken(goed), 5 + 4 + 1, 'vijf schermdelen, vier a11y-delen en het oordeel');
  const anders = (van, naar) => { const t = WACHT.replace(van, naar); assert.notEqual(t, WACHT, van); return t; };
  for (const [wat, tekst, soort] of [
    ['een deel minder', anders('deel: [1, 2, 3, 4, 5]', 'deel: [1, 2, 3, 4]'), 'schermen'],
    ['de hele suite in een job', anders('npm run e2e -- --deel=${{ matrix.deel }}/5', 'npm run e2e'), 'schermen'],
    ['zonder de strenge vlag', anders("          RTG_E2E_STRICT: '1'\n", ''), 'schermen'],
    ['zonder coturn', anders('-qq coturn espeak-ng', '-qq espeak-ng').replace('sudo systemctl disable --now coturn || true', 'true'), 'schermen'],
    ['een a11y-deel minder', anders('deel: [1, 2, 3, 4]\n', 'deel: [1, 2, 3]\n'), 'a11y'],
    ['een oordeel over drie delen', anders('--delen=4', '--delen=3'), 'a11y'],
    ['een a11y-scan die zich mag overslaan', anders("          A11Y_STRICT: '1'\n", "          A11Y_STRICT: '0'\n"), 'a11y']
  ]) {
    const l = laag(), uit = slot.tweelingen('wacht.yml', tekst, '/ronde', l);
    assert.deepEqual(Object.keys(uit), [soort], wat);
    const stappen = l[soort].stappen;
    assert.ok(stappen.every(s => !s[2] || !s[2].ook), wat + ': geen enkel been telt dan als dezelfde vorm');
  }
});
