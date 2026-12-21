'use strict';
/* ============================================================================
   WAT EEN RIJ LAADT, EN WELKE WAARDE VAN DE RUNNER DAARIN GELEZEN WORDT
   (scripts/lib/runnersluiting.js, herstelronde 6).

   De aanleiding: `npm run afbouw:software` (release-image.yml, job `image`)
   telde lokaal, met een lege lokaalNiet. test/lib/coturn.js gooit in CI als
   turnserver ontbreekt, en die job zet geen coturn neer; de lokale route speelt
   de afbouw zonder CI. runnerwaardeVan zag alleen de scripts in de opdracht, en
   niet wat `npm test` daarna laadt.
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const W = require('../scripts/lib/werkstroom');
const RS = require('../scripts/lib/runnersluiting');
const WORTEL = path.join(__dirname, '..');

function boom(t, bestanden) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-runnersluiting-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  for (const [naam, tekst] of Object.entries(bestanden)) {
    fs.mkdirSync(path.dirname(path.join(map, naam)), { recursive: true });
    fs.writeFileSync(path.join(map, naam), tekst);
  }
  return map;
}
const namen = (bron) => [...W.omgevingsNamen(RS.code(bron))].sort();

test('een lezing in commentaar of in een tekst is geen lezing; een sleutel en een sjabloon wel', () => {
  assert.deepEqual(namen("// process.env.CI\n/* process.env.GITHUB_SHA */\nconst a = 'process.env.RUNNER_TEMP';\n"), []);
  assert.deepEqual(namen("const voorbeeld = [{ stap: ['run: node -e \"process.env.GITHUB_SHA\"'] }];"), [],
    'een tekst in een lijst is een voorbeeld in een toets');
  assert.deepEqual(namen("if (process.env['CI']) x();"), ['CI']);
  assert.deepEqual(namen('const s = `${process.env.GITHUB_SHA}`;'), ['GITHUB_SHA']);
  assert.deepEqual(namen("const r = /'\"/; const b = process.env.RUNNER_TEMP;"), ['RUNNER_TEMP'],
    'een aanhalingsteken in een regex opent geen tekst');
  assert.deepEqual(namen("const s = [.../a'b/.exec(x)]; const c = process.env.CI;"), ['CI'], 'ook na een spread');
  assert.equal(RS.code("const s = 'open"), null, 'een tekst die niet sluit, geeft null en dan leest de meting de ruwe bron');
});

test('de sluiting volgt require, ook van een toetsbestand dat een loper laadt', (t) => {
  const w = boom(t, {
    'scripts/test-runner.js': "require('./lib/niets');\n",
    'scripts/lib/niets.js': 'module.exports = 1;\n',
    'test/a.test.js': "require('./lib/hulp');\n",
    'test/b.test.js': "require('../scripts/lib/schoon');\n",
    'test/lib/hulp.js': "if (!heeft && process.env.CI) throw new Error('x');\n",
    'scripts/lib/schoon.js': "const t = process.env.TZ;\n"
  });
  const gat = (opdracht) => ({ opdracht, opgelost: opdracht, basis: '' });
  assert.deepEqual(RS.vanGat(gat('node scripts/test-runner.js'), new Set(), { wortel: w }).open,
    [{ bestand: 'test/lib/hulp.js', naam: 'CI' }], 'test-runner.js laadt elk test/*.test.js');
  assert.deepEqual(RS.vanGat(gat('node scripts/test-runner.js --bestanden=b'), new Set(), { wortel: w }).open, [],
    'met --bestanden= alleen die bestanden');
  assert.deepEqual(RS.vanGat(gat('node scripts/test-runner.js --bestanden=${{ matrix.x }}'), new Set(), { wortel: w }).open.length, 1,
    'een ketenwaarde in --bestanden= telt alle benen samen');
  assert.deepEqual(RS.vanGat(gat('node --test test/a.test.js'), new Set(), { wortel: w }).open,
    [{ bestand: 'test/lib/hulp.js', naam: 'CI' }]);
});

test('de lopers kiezen hun bestanden zoals LOPERS zegt', () => {
  const lees = (p) => fs.readFileSync(path.join(WORTEL, p), 'utf8');
  for (const [loper, l] of Object.entries(RS.LOPERS)) {
    const bron = lees(loper);
    assert.ok(bron.includes("readdirSync(TESTMAP).filter(n => n.endsWith('" + l.eind + "'))"), loper + ' laadt test/*' + l.eind);
    assert.ok(bron.includes("a.startsWith('--bestanden=')"), loper + ' kiest met --bestanden=');
  }
  assert.ok(lees('scripts/test-runner.js').includes("n.endsWith('.test.js') ? n : n + '.test.js'"), 'test-runner.js vult .test.js aan');
});

/* De twee uitzonderingen zijn beweringen over een bestand, en dus na te spelen. */
test('coturn.js: CI beslist alleen als turnserver ontbreekt', (t) => {
  const nep = boom(t, { 'bin/turnserver': '#!/bin/sh\nexit 0\n' });
  fs.chmodSync(path.join(nep, 'bin/turnserver'), 0o755);
  const laad = (ci, metTurn) => {
    const env = { PATH: (metTurn ? path.join(nep, 'bin') + path.delimiter : '') + '/usr/bin:/bin', HOME: nep };
    if (ci) env.CI = 'true';
    const r = spawnSync(process.execPath, ['-e',
      "try { const c = require('./test/lib/coturn.js'); console.log(JSON.stringify({ h: c.HEEFT_COTURN, skip: !!c.opts.skip })); }" +
      " catch (e) { console.log(JSON.stringify({ gooit: e.message })); }"], { cwd: WORTEL, env, encoding: 'utf8' });
    return JSON.parse(String(r.stdout).trim().split('\n').pop());
  };
  const u = RS.UITZONDERING['test/lib/coturn.js'].CI;
  assert.equal(u.soort, 'voorwaarde');
  assert.equal(u.programma, 'turnserver');
  assert.deepEqual(laad(true, true), laad(false, true), 'met turnserver beslist CI niets');
  assert.deepEqual(laad(false, true), { h: true, skip: false });
  if (spawnSync('sh', ['-c', 'command -v turnserver'], { env: { PATH: '/usr/bin:/bin' } }).status === 0) return;
  assert.match(laad(true, false).gooit, /coturn/, 'zonder turnserver gooit het in CI');
  assert.deepEqual(laad(false, false), { h: false, skip: true }, 'en slaat het hier over');
});

test('meetbron.js: GITHUB_ACTIONS is alleen het etiket', () => {
  const bron = (gh) => {
    const env = { PATH: process.env.PATH };
    if (gh) env.GITHUB_ACTIONS = 'true';
    const r = spawnSync(process.execPath, ['-e', "console.log(require('./scripts/lib/meetbron').bron())"], { cwd: WORTEL, env, encoding: 'utf8' });
    return String(r.stdout).trim().split('|');
  };
  assert.equal(RS.UITZONDERING['scripts/lib/meetbron.js'].GITHUB_ACTIONS.soort, 'etiket');
  const [ci, lok] = [bron(true), bron(false)];
  assert.equal(ci[0], 'ci');
  assert.equal(lok[0], 'lokaal');
  assert.deepEqual(ci.slice(1), lok.slice(1), 'de rest van de bron is gelijk');
});
