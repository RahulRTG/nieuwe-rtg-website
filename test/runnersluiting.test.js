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
  /* Elk bestand van de lijst, niet alleen het eerste (herstelronde 7, mutant R12). */
  assert.deepEqual(RS.vanGat(gat('node scripts/test-runner.js --bestanden=b,a'), new Set(), { wortel: w }).open,
    [{ bestand: 'test/lib/hulp.js', naam: 'CI' }], 'met twee bestanden leest het tweede de runner');
  assert.deepEqual(RS.vanGat(gat('node scripts/test-runner.js --bestanden=${{ matrix.x }}'), new Set(), { wortel: w }).open.length, 1,
    'een ketenwaarde in --bestanden= telt alle benen samen');
  assert.deepEqual(RS.vanGat(gat('node --test test/a.test.js'), new Set(), { wortel: w }).open,
    [{ bestand: 'test/lib/hulp.js', naam: 'CI' }]);
});

/* --bestanden= ZOALS DE SHELL HET LEEST (tegenkeuring ronde 9). De lezer hield
   de aanhalingstekens in de waarde: bij --bestanden="x" of --bestanden='x' vond
   hij geen enkel toetsbestand, en dan miste de sluiting wat dat bestand laadt,
   terwijl de shell de aanhalingstekens weghaalt en de loper precies dat bestand
   draait. Wat de meting niet kan weten (een variabele, een subshell), telt
   alles: onbekend is niet leeg. Een lege lijst ook, want dan kiest de loper
   alles. Een naam die hier niet staat laadt niets: dan stopt de loper. */
test('--bestanden= met aanhalingstekens is dat bestand, en een waarde die de meting niet kent telt alles', (t) => {
  const w = boom(t, {
    'scripts/test-runner.js': "'use strict';\n",
    'scripts/e2e.js': "'use strict';\n",
    'test/a.test.js': "require('./lib/hulp');\n",
    'test/b.test.js': "'use strict';\n",
    'test/a.e2e.js': "require('./lib/hulp');\n",
    'test/b.e2e.js': "'use strict';\n",
    'test/lib/hulp.js': "if (!heeft && process.env.CI) throw new Error('x');\n"
  });
  const open = (opdracht) => RS.vanGat({ opdracht, opgelost: opdracht, basis: '' }, new Set(), { wortel: w }).open;
  const hulp = [{ bestand: 'test/lib/hulp.js', naam: 'CI' }];
  for (const [loper, eind] of [['scripts/test-runner.js', '.test.js'], ['scripts/e2e.js', '.e2e.js']]) {
    const rij = waarde => 'node ' + loper + ' ' + waarde;
    for (const q of ['', '"', "'"]) {
      assert.deepEqual(open(rij('--bestanden=' + q + 'a' + eind + q)), hulp, rij('--bestanden=' + q + 'a' + eind + q));
      assert.deepEqual(open(rij('--bestanden=' + q + 'b' + eind + q)), [], rij('--bestanden=' + q + 'b' + eind + q));
      assert.deepEqual(open(rij('--bestanden=' + q + 'b' + eind + ',a' + eind + q)), hulp, 'twee bestanden tussen ' + (q || 'niets'));
    }
    assert.deepEqual(open(rij('"--bestanden=b' + eind + '"')), [], 'het hele woord tussen aanhalingstekens');
    assert.deepEqual(open(rij('--bestanden=\\b' + eind)), [], 'een backslash haalt de shell ook weg');
    for (const waarde of ['--bestanden=$LIJST', '--bestanden="$LIJST"', '--bestanden=`cat lijst`', '--bestanden=$(cat lijst)',
      '--bestanden=', '--bestanden=""', '--bestanden=,'])
      assert.deepEqual(open(rij(waarde)), hulp, waarde + ': de meting weet niet welke bestanden, of de loper kiest alle');
    assert.deepEqual(RS.beginVan({ opdracht: rij('--bestanden="c' + eind + '"'), basis: '' }, w), [loper],
      'een naam die hier niet staat: de loper stopt en laadt niets');
  }
});

/* `node ./scripts/x.js` IS `node scripts/x.js` (herstelronde 7). Het doel, de
   eigen scripts (runnerwaardeVan) en het begin van de sluiting zochten een pad
   dat direct na een spatie begint; met `./` ervoor vond geen van drie iets, en
   dan telde een rij die scripts/plan.js draait (GITHUB_ACTIONS, GITHUB_RUN_ID)
   als lokaal, onder het doel `node ./scripts/plan.js`. */
test('een pad met ./ ervoor is hetzelfde doel, dezelfde runnerwaarde en dezelfde sluiting', () => {
  const yaml = op => ['on:', '  pull_request:', 'jobs:', '  j:', '    runs-on: ubuntu-latest', '    steps:', '      - run: ' + op].join('\n') + '\n';
  const [kaal] = W.poortenVan('w.yml', yaml('node scripts/plan.js --x'));
  const [punt] = W.poortenVan('w.yml', yaml('node ./scripts/plan.js --x'));
  const [twee] = W.poortenVan('w.yml', yaml('node ././scripts/plan.js --x'));
  assert.ok(kaal.runnerwaarde.length, 'de opzet: scripts/plan.js leest een waarde van de runner');
  for (const g of [punt, twee]) {
    assert.equal(g.doel, 'scripts/plan.js', g.opdracht);
    assert.deepEqual(g.runnerwaarde, kaal.runnerwaarde, g.opdracht);
    assert.deepEqual(RS.beginVan(g, WORTEL), RS.beginVan(kaal, WORTEL), g.opdracht);
    assert.deepEqual(W.oordeel(g), W.oordeel(kaal), g.opdracht);
  }
});

/* WAT EEN SCRIPT ALS KIND START (herstelronde 7). scripts/sabotage.js start
   zijn wachters met `node --test` en geeft de omgeving door; dat is geen
   require, en de sluiting volgde het niet. De sluiting van die wachters leest
   scripts/plan.js (GITHUB_ACTIONS, GITHUB_RUN_ID), en toch stond de rij van
   sabotage (ronde.yml:714) alleen met zijn checkout in lokaalNiet. KINDEREN
   zegt per starter waar hij zijn kinderen vandaan haalt, uit dezelfde bron als
   de starter zelf (het wetboek, vind(), STAPPEN), en de sluiting volgt ze. */
test('de sluiting volgt de kinderen van een starter, uit dezelfde bron als de starter', () => {
  const wetboek = require('../scripts/lib/wetboek');
  const wachters = wetboek.lees().boek.wetten.flatMap(w => (w.sabotage && w.sabotage.wachters) || []).map(wetboek.ontleedWachter);
  const kinderen = RS.KINDEREN['scripts/sabotage.js'](WORTEL);
  for (const w of wachters.filter(x => x.soort === 'test' || x.soort === 'e2e')) assert.ok(kinderen.includes(w.doel), w.doel);
  if (wachters.some(x => x.soort === 'check')) assert.ok(kinderen.includes('scripts/check.js'));
  assert.deepEqual(RS.KINDEREN['scripts/registerklopt.js'](WORTEL), require('../scripts/registerklopt').vind().map(n => 'test/' + n));
  assert.deepEqual(RS.KINDEREN['scripts/pr-ready.js'](WORTEL), require('../scripts/lib/pr-voorbereiding').STAPPEN.map(s => s.script));
  assert.deepEqual(RS.KINDEREN['scripts/pgtoetsen.js'](WORTEL), require('../scripts/lib/pg-toetslijst').TOETSEN);
  /* dekking.js start de hele suite alleen zonder --lees (draaiSuite). */
  const dekking = W.poorten().filter(g => g.doel === 'scripts/dekking.js');
  assert.ok(dekking.length > 0);
  for (const g of dekking) assert.match(g.opdracht, /--lees\s/, g.werkstroom + ':' + g.regel + ' start de suite van dekking.js; zet hem in KINDEREN');
  /* Wie een starter alleen met require laadt, start niets. */
  // De bronpoort roept ci-keten inmiddels via pr-ready aan. Deze fixture
  // is uitsluitend de require-zonder-startproef, geen bewering over CI.
  const [keten] = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  j:', '    runs-on: ubuntu-latest',
    '    steps:', '      - run: npm run ci-keten'
  ].join('\n'));
  assert.ok(keten, 'de expliciete require-fixture levert één poort');
  assert.ok(RS.sluiting(WORTEL, RS.beginVan(keten, WORTEL)).has('scripts/lib/pr-voorbereiding.js'), 'de opzet: ci-keten laadt de lijst');
  assert.deepEqual([...RS.metKinderen(WORTEL, RS.beginVan(keten, WORTEL))].sort(), [...RS.sluiting(WORTEL, RS.beginVan(keten, WORTEL))].sort());

  const sab = W.poorten().find(g => g.werkstroom === 'ronde.yml' && g.opdracht === 'node scripts/sabotage.js');
  assert.ok(sab.runnerSluiting.some(l => l.bestand === 'scripts/plan.js' && l.naam === 'GITHUB_ACTIONS'), JSON.stringify(sab.runnerSluiting));
  /* De rij van sabotage staat in de ronde van ronde.yml, en die draait alleen
     onder --alle: in de volledige lokale ronde, de maat van lokaal
     (eigenaarsbesluit van 21 december 2026), en niet in de Slotsuite. */
  const m = require('../scripts/bewijsladder').meet().sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/sabotage.js');
  assert.ok((m.lokaalNiet || []).some(r => r.rij === 'ronde.yml:' + sab.regel && r.soortReden === 'runnersluiting'), JSON.stringify(m.lokaalNiet));
});

/* EEN LETTERLIJK KIND (tegenkeuring D3 ronde 1). check.js, norm.js,
   nieuweroutes.js en scripts/lib/routes.js starten een script met een
   letterlijk pad in spawn, exec, execFile of fork, en dat stond niet in
   KINDEREN: een lezing van de runner in zo'n kind telde stil als lokaal. Nu
   volgt de sluiting elk pad dat zo'n argument noemt, in elke vorm die het huis
   gebruikt; elk kind hier leest een andere naam, zodat een vorm die wegvalt
   zichtbaar is. */
test('de sluiting volgt een kind dat een bestand letterlijk start, in elke vorm', (t) => {
  const w = boom(t, {
    'scripts/lib/starter.js': [
      "const cp = require('child_process');",
      "cp.spawnSync(process.execPath, ['scripts/a.js', '--json'], { stdio: 'pipe' });",
      "cp.execSync('node scripts/b.js --x');",
      "cp.execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'c.js')]);",
      "cp.fork(path.join(__dirname, 'd.js'));",
      "cp.spawn(process.execPath, [path.join(boom, 'scripts/e.js'), '--json']);",
      "cp.execSync(`node ${ROOT}/scripts/f.js`);",
      "cp.spawnSync(process.execPath, ['-e', \"require('./scripts/g.js')\"]);",
      "cp.spawnSync(process.execPath, ['scripts/bestaat-niet.js']);",
      /* Een .cjs-kind, en een starter met een aanroep voor het pad: de haakjes
         daarvan sluiten de argumenten niet (tegenkeuring D3 ronde 2, RS3 en RS5). */
      "cp.spawnSync(process.execPath, ['scripts/h.cjs']);",
      "cp.spawnSync(knoop(), ['scripts/i.js']);",
      /* exec en execFile zonder Sync, een kind onder server/, een pad na meer
         dan tweehonderd tekens aan argumenten, en een pad na een escape in
         dezelfde tekst (tegenkeuring D3 ronde 2, mutanten S10, S5, S8 en S11).
         Die met de escape staat laatst: op de mutant blijft zijn tekst open. */
      "cp.exec('node scripts/j.js');",
      "cp.execFile(process.execPath, ['scripts/k.js']);",
      "cp.spawnSync(process.execPath, ['server/l.js']);",
      "cp.spawnSync(process.execPath, ['--naam=" + 'y'.repeat(240) + "', 'scripts/m.js']);",
      /* Een kind na een =, direct na de } van een sjabloon, en een kale
         ./naam naast de starter (tegenkeuring D3 ronde 3, mutanten S16, S17
         en S19). */
      "cp.execSync('node --require=scripts/o.js scripts/leeg.js');",
      "cp.execSync(`node ${ROOT}scripts/p.js`);",
      "cp.fork('./q.js');",
      "cp.execSync('echo it\\'s && node scripts/n.js');"].join('\n') + '\n',
    'scripts/a.js': 'const x = process.env.GITHUB_SHA;\n',
    'scripts/b.js': 'const x = process.env.GITHUB_REF;\n',
    'scripts/c.js': 'const x = process.env.RUNNER_OS;\n',
    'scripts/lib/d.js': 'const x = process.env.RUNNER_TEMP;\n',
    'scripts/e.js': 'const x = process.env.GITHUB_RUN_ID;\n',
    'scripts/f.js': 'const x = process.env.GITHUB_ACTIONS;\n',
    'scripts/g.js': 'const x = process.env.CI;\n',
    'scripts/h.cjs': 'const x = process.env.GITHUB_WORKFLOW;\n',
    'scripts/i.js': 'const x = process.env.RUNNER_ARCH;\n',
    'scripts/j.js': 'const x = process.env.GITHUB_HEAD_REF;\n',
    'scripts/k.js': 'const x = process.env.GITHUB_BASE_REF;\n',
    'server/l.js': 'const x = process.env.RUNNER_NAME;\n',
    'scripts/m.js': 'const x = process.env.GITHUB_ACTOR;\n',
    'scripts/n.js': 'const x = process.env.GITHUB_EVENT_NAME;\n',
    'scripts/o.js': 'const x = process.env.GITHUB_JOB;\n',
    'scripts/p.js': 'const x = process.env.GITHUB_RUN_NUMBER;\n',
    'scripts/lib/q.js': 'const x = process.env.RUNNER_TOOL_CACHE;\n'
  });
  const gat = { opdracht: 'node scripts/lib/starter.js', opgelost: 'node scripts/lib/starter.js', basis: '' };
  assert.deepEqual(RS.vanGat(gat, new Set(), { wortel: w }).open.map(l => l.bestand + ' ' + l.naam).sort(), [
    'scripts/a.js GITHUB_SHA', 'scripts/b.js GITHUB_REF', 'scripts/c.js RUNNER_OS', 'scripts/e.js GITHUB_RUN_ID',
    'scripts/f.js GITHUB_ACTIONS', 'scripts/g.js CI', 'scripts/h.cjs GITHUB_WORKFLOW', 'scripts/i.js RUNNER_ARCH', 'scripts/j.js GITHUB_HEAD_REF',
    'scripts/k.js GITHUB_BASE_REF', 'scripts/lib/d.js RUNNER_TEMP', 'scripts/lib/q.js RUNNER_TOOL_CACHE', 'scripts/m.js GITHUB_ACTOR', 'scripts/n.js GITHUB_EVENT_NAME',
    'scripts/o.js GITHUB_JOB', 'scripts/p.js GITHUB_RUN_NUMBER', 'server/l.js RUNNER_NAME']);
});

test('de echte boom: de bekende letterlijke kinderen, en de stappen van de meetronde', () => {
  for (const [starter, kind] of [['scripts/check.js', 'scripts/mutatiecontract.js'], ['scripts/check.js', 'scripts/servicecaps.js'],
    ['scripts/check.js', 'scripts/language-proof.js'], ['scripts/check.js', 'scripts/trust-evidence-plane.js'], ['scripts/norm.js', 'scripts/keuring.js'],
    ['scripts/nieuweroutes.js', 'scripts/routekaart.js'], ['scripts/lib/routes.js', 'scripts/routekaart.js']])
    assert.ok(RS.sluiting(WORTEL, [starter]).has(kind), starter + ' start ' + kind);
  /* De meetronde start zijn proeven via een variabele (draai(s.cmd)): dan staan
     ze in KINDEREN, uit STAPPEN, en een stap zonder cmd start de ronde zelf. */
  const { STAPPEN } = require('../scripts/meetronde');
  const bron = fs.readFileSync(path.join(WORTEL, 'scripts/meetronde.js'), 'utf8');
  const kinderen = RS.KINDEREN['scripts/meetronde.js'](WORTEL);
  for (const s of STAPPEN) {
    const kind = s.cmd ? s.cmd[0] : 'scripts/' + s.id + '.js';
    assert.ok(kinderen.includes(kind), s.id);
    assert.ok(fs.existsSync(path.join(WORTEL, kind)), kind);
    if (!s.cmd) assert.ok(bron.includes("draai(['" + kind + "'"), s.id + ' start de ronde zelf, en anders dan KINDEREN denkt');
  }
  /* En elk script dat de ronde zelf met een letterlijk pad start (draai is een
     omhulsel, geen spawn): na de metingen kaart.js en bewijs.js. Die volgde de
     sluiting niet, terwijl de kop zei dat de meetronde in KINDEREN staat
     (tegenkeuring D3 ronde 2). */
  const zelf = [...bron.matchAll(/\bdraai\(\s*\[\s*(['"`])([^'"`\n]+)\1/g)].map(m => m[2]);
  assert.ok(['scripts/poortwacht.js', 'scripts/kaart.js', 'scripts/bewijs.js'].every(k => zelf.includes(k)), 'de opzet: ' + zelf.join(', '));
  for (const kind of zelf) assert.ok(kinderen.includes(kind), kind + ' start de ronde zelf, en KINDEREN weet het niet');
  // Op zijn doel: ronde.yml geeft hem het journaal van de suite mee (--journaal).
  const rij = W.poorten().find(g => g.doel === 'scripts/meetronde.js');
  assert.ok(rij, 'de meetronde staat in de keten');
  assert.ok(RS.metKinderen(WORTEL, RS.beginVan(rij, WORTEL)).has('scripts/poortwacht.js'));
});

/* TWEE REGELS VAN DE KINDEREN DIE GEEN TOETS BEWAAKTE (tegenkeuring ronde 8,
   mutanten KI5 en KI7). Een kind dat zelf een starter is, start ook zijn
   kinderen: pr-ready.js start registerklopt.js (STAPPEN), en die start de
   toetsbestanden van vind(). En een wachter van sabotage met soort `script`
   start de scripts in zijn opdracht. Zonder die twee bleef een lezing van de
   runner in een kleinkind, of in het script van zo'n wachter, onzichtbaar, en
   telde een rij die in CI een andere tak neemt hier als lokaal. */
test('de kinderen van een kind, en het script van een wachter van sabotage', (t) => {
  const w = boom(t, {
    'scripts/pr-ready.js': "'use strict';\n",
    'scripts/registerklopt.js': "'use strict';\n",
    'scripts/sabotage.js': "'use strict';\n",
    'test/klein.test.js': "// het register loopt achter\nrequire('./lib/kleinkind');\n",
    'test/lib/kleinkind.js': "if (process.env.GITHUB_ACTIONS) module.exports = 1;\n",
    'scripts/wachter.js': "const os = process.env.RUNNER_OS;\n",
    'scripts/ander.js': "module.exports = 2;\n"
  });
  const gat = (opdracht) => ({ opdracht, opgelost: opdracht, basis: '' });
  assert.ok(RS.KINDEREN['scripts/pr-ready.js'](w).includes('scripts/registerklopt.js'), 'de opzet: registerklopt is een stap van pr-ready');
  assert.ok(RS.metKinderen(w, ['scripts/pr-ready.js']).has('test/klein.test.js'), 'het kind van een kind');
  assert.deepEqual(RS.vanGat(gat('node scripts/pr-ready.js --voorbereiding'), new Set(), { wortel: w }).open,
    [{ bestand: 'test/lib/kleinkind.js', naam: 'GITHUB_ACTIONS' }]);

  const Wb = require('../scripts/lib/wetboek');
  const lees = Wb.lees;
  t.after(() => { Wb.lees = lees; });
  Wb.lees = () => ({ boek: { wetten: [{ id: 'proef', sabotage: { wachters: ['script:node ./scripts/wachter.js --x && node scripts/ander.js'] } }] }, vormfouten: [] });
  assert.deepEqual(RS.KINDEREN['scripts/sabotage.js'](w), ['scripts/ander.js', 'scripts/wachter.js']);
  assert.deepEqual(RS.vanGat(gat('node scripts/sabotage.js'), new Set(), { wortel: w }).open,
    [{ bestand: 'scripts/wachter.js', naam: 'RUNNER_OS' }]);
});

/* EEN WACHTER MET ./ ERVOOR (tegenkeuring ronde 9, mutant SB2).
   wetboek.ontleedWachter laat `test:./test/x.test.js` staan zoals het er
   staat, en KINDEREN haalt de ./ eraf. Zonder dat heette het kind
   `./test/x.test.js`: zijn lezing stond onder een andere naam dan het bestand,
   een UITZONDERING op die naam gold niet, en was het kind zelf een starter,
   dan volgde de sluiting zijn kinderen niet, want KINDEREN kent
   `./scripts/registerklopt.js` niet. Dat laatste verbergt een lezing. */
test('een wachter van sabotage met ./ ervoor is hetzelfde kind, en een starter start dan ook zijn kinderen', (t) => {
  const w = boom(t, {
    'scripts/sabotage.js': "'use strict';\n",
    'scripts/registerklopt.js': "'use strict';\n",
    'test/x.test.js': "const os = process.env.RUNNER_OS;\n",
    'test/register.test.js': "// het register loopt achter\nconst ci = process.env.GITHUB_ACTIONS;\n"
  });
  const Wb = require('../scripts/lib/wetboek');
  const lees = Wb.lees;
  t.after(() => { Wb.lees = lees; });
  Wb.lees = () => ({ boek: { wetten: [{ id: 'proef', sabotage: { wachters: ['test:./test/x.test.js', 'test:././scripts/registerklopt.js'] } }] }, vormfouten: [] });
  assert.deepEqual(RS.KINDEREN['scripts/sabotage.js'](w), ['scripts/registerklopt.js', 'test/x.test.js']);
  const gat = { opdracht: 'node scripts/sabotage.js', opgelost: 'node scripts/sabotage.js', basis: '' };
  assert.deepEqual(RS.vanGat(gat, new Set(), { wortel: w }).open,
    [{ bestand: 'test/register.test.js', naam: 'GITHUB_ACTIONS' }, { bestand: 'test/x.test.js', naam: 'RUNNER_OS' }]);
});

/* EEN e2e-RIJ MET EEN EXPLICIETE --bestanden= (tegenkeuring ronde 9, mutant
   L7). Op de echte boom: rtc-relay.e2e.js laadt test/lib/coturn.js, een ander
   schermbestand niet. Vult de loper de naam anders aan dan scripts/e2e.js, dan
   vindt de sluiting het bestand niet. */
test('de echte keten: een e2e-rij met --bestanden= laadt precies dat schermbestand', () => {
  const beslist = opdracht => RS.vanGat({ opdracht, opgelost: opdracht, basis: '' }, new Set()).beslist.map(b => b.bestand + ' ' + b.naam);
  assert.deepEqual(beslist('node scripts/e2e.js --bestanden=rtc-relay.e2e.js'), ['test/lib/coturn.js CI']);
  const ander = fs.readdirSync(path.join(WORTEL, 'test')).filter(n => n.endsWith('.e2e.js') && n !== 'rtc-relay.e2e.js')
    .find(n => !RS.sluiting(WORTEL, ['test/' + n]).has('test/lib/coturn.js'));
  assert.ok(ander, 'de opzet: een schermbestand dat coturn niet laadt');
  assert.deepEqual(beslist('node scripts/e2e.js --bestanden=' + ander), [], ander);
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

/* EEN KIND MET EEN EIGEN OMGEVING (tegenkeuring D3 ronde 2). De toets hierboven
   start test/lib/coturn.js met een env-object van letterlijke waarden: de CI van
   de runner bereikt dat kind niet. Toch volgde de sluiting het, en dan heette de
   rij van pr-ready in ci.yml (via registerklopt en deze toets) een andere
   handeling, in een job zonder coturn. Dat klopte niet. Nu staat zo'n start in
   EIGEN_OMGEVING, met het stuk code dat het laat zien; in elke andere vorm volgt
   de sluiting het kind weer. */
test('een kind met een eigen omgeving volgt de sluiting niet, alleen in de vorm van EIGEN_OMGEVING', (t) => {
  assert.ok(Object.isFrozen(RS.EIGEN_OMGEVING));
  const regels = Object.entries(RS.EIGEN_OMGEVING);
  assert.ok(regels.length <= 1, 'de lijst groeit: een nieuwe regel is een besluit, geen gemak');
  for (const [starter, r] of regels) {
    assert.ok(Object.isFrozen(r) && r.kind && r.waarom.length > 40, starter);
    assert.ok(/\benv\b/.test(r.tekst) && !r.tekst.includes('process.env') && r.tekst.includes(r.kind), starter + ': het stuk bouwt de omgeving zelf en start het kind');
    assert.equal(fs.readFileSync(path.join(WORTEL, starter), 'utf8').split(r.tekst).length, 2, starter + ' bevat het stuk precies een keer');
  }
  /* Op de echte boom: deze toets laadt coturn.js niet, en de rij van pr-ready beslist niets over coturn. */
  assert.equal(RS.sluiting(WORTEL, ['test/runnersluiting.test.js']).has('test/lib/coturn.js'), false);
  const pr = W.poorten().find(g => g.werkstroom === 'ci.yml' && g.doel === 'scripts/pr-ready.js');
  assert.deepEqual(pr.runnerBeslist, [], JSON.stringify(pr.runnerBeslist));
  /* Een kopie: zoals het stuk staat, volgt de sluiting het kind niet. Met een
     waarde van de runner erin, met een tweede start zonder eigen omgeving (voor
     of na het stuk), of met het stuk alleen in commentaar wel. */
  const [starter, r] = regels[0];
  const volgt = tekst => RS.sluiting(boom(t, { [starter]: tekst, [r.kind]: 'if (process.env.CI) module.exports = 1;\n' }), [starter]).has(r.kind);
  const binnen = tekst => 'function laad(ci, metTurn) {\n' + tekst + '\n}\n';
  assert.equal(volgt(binnen(r.tekst)), false, 'het stuk zoals het staat');
  assert.equal(volgt(binnen(r.tekst.replace("if (ci) env.CI = 'true';", 'env.CI = process.env.CI;'))), true, 'een waarde van de runner');
  assert.equal(volgt(binnen(r.tekst) + "spawnSync(process.execPath, ['" + r.kind + "']);\n"), true, 'een tweede start erna');
  assert.equal(volgt("spawnSync(process.execPath, ['" + r.kind + "']);\n" + binnen(r.tekst)), true, 'een tweede start ervoor');
  assert.equal(volgt('/*\n' + r.tekst + '\n*/\n'), true, 'alleen in commentaar');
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

/* De regel op een werkstroom: dezelfde toets in een job met en zonder coturn. */
test('een voorwaarde die de job niet inlost, maakt de rij een andere handeling; een job die haar inlost, vraagt het programma', () => {
  const yml = ['on:', '  pull_request:', 'jobs:',
    '  met:', '    runs-on: ubuntu-latest', '    steps:',
    '      - run: |', '          sudo apt-get update -qq && sudo apt-get install -y -qq coturn',
    '      - run: node --test test/rtc-relay.test.js',
    '  zonder:', '    runs-on: ubuntu-latest', '    steps:',
    '      - run: node --test test/rtc-relay.test.js',
    '  later:', '    runs-on: ubuntu-latest', '    steps:',
    '      - run: node --test test/rtc-relay.test.js',
    '      - run: sudo apt-get install -y coturn'].join('\n');
  const gaten = W.poortenVan('f.yml', yml).filter(g => g.soort === 'toets');
  const met = gaten.find(g => g.job === 'met'), zonder = gaten.find(g => g.job === 'zonder');
  /* Een pakket dat pas na de stap komt, heeft de stap niet. */
  assert.equal(W.oordeel(gaten.find(g => g.job === 'later')).soortReden, 'runnersluiting');
  assert.equal(W.oordeel(met).lokaal, true);
  assert.ok(met.voorzieningen.includes('programma:turnserver'), JSON.stringify(met.voorzieningen));
  assert.deepEqual(met.runnerBeslist, []);
  const o = W.oordeel(zonder);
  assert.equal(o.lokaal, false);
  assert.equal(o.soortReden, 'runnersluiting');
  assert.match(o.reden, /test\/lib\/coturn\.js \(CI\)/);
  assert.match(o.reden, /coturn niet neer/);
  assert.ok(!zonder.voorzieningen.includes('programma:turnserver'));
});

test('de echte keten: de afbouw in de job image is een andere handeling, en telt niet meer als lokaal', (t) => {
  const afbouw = W.poorten().find(g => g.werkstroom === 'release-image.yml' && g.opdracht === 'npm run afbouw:software');
  const o = W.oordeel(afbouw);
  assert.equal(o.soortReden, 'runnersluiting', o.reden);
  assert.match(o.reden, /test\/lib\/coturn\.js/);
  /* De route speelt hem, maar zegt dat het een andere vorm is. */
  const route = require('../scripts/kwalificatie').lokaalRoute(WORTEL, { GITHUB_SHA: 'x', RTG_CANDIDATE_IMAGE: 'x', RTG_CANDIDATE_BACKUP_IMAGE: 'x' }, { afbouw: true });
  const stap = route.stappen.find(s => s.opdracht === 'npm run afbouw:software');
  assert.match(stap.anders, /coturn/);
  assert.ok(route.stappen.filter(s => s !== stap).every(s => !s.anders), 'alleen de afbouw');
  const ms = require('../scripts/bewijsladder').meet().sporten.flatMap(s => s.mechanismen);
  assert.equal(ms.find(m => m.doel === 'npm run afbouw:software').lokaal, false);
  const kw = ms.find(m => m.doel === 'scripts/kwalificatie.js');
  assert.ok(kw.lokaalNiet.some(r => r.rij === 'release-image.yml:' + afbouw.regel && r.soortReden === 'runnersluiting'),
    'de na-controle volgt hier op een andere afbouw: ' + JSON.stringify(kw.lokaalNiet));
  /* En een replay van de job speelt hem evenmin: dan telde hij via een omweg
     toch. De browserjob van wacht.yml zet coturn sinds 27 december 2026 zelf
     neer; zonder die stap en als een geheel (zoals hij was) weigert de replay
     hem om deze reden. */
  const echt = W.poorten().filter(g => g.werkstroom === 'wacht.yml' && g.job === 'browser');
  assert.ok(echt.length && echt.every(g => !(g.runnerBeslist || []).length), 'de job zet coturn neer');
  const tekst = fs.readFileSync(path.join(WORTEL, '.github', 'workflows', 'wacht.yml'), 'utf8');
  const zonder = tekst.replace(/ {6}- name: coturn en eSpeak NG[^\n]*\n {8}run: \|\n(?: {10}[^\n]*\n)+/, '');
  const geheel = zonder.replace(/ {4}strategy:\n {6}fail-fast: false\n {6}matrix:\n {8}deel: \[1, 2, 3, 4, 5\]\n/, '').replaceAll('${{ matrix.deel }}/5', '1/1');
  assert.ok(zonder !== tekst && geheel !== zonder);
  const map = boom(t, { 'wacht.yml': geheel });
  const wacht = W.poorten({ map }).filter(g => g.job === 'browser');
  assert.ok(wacht.some(g => (g.runnerBeslist || []).length));
  const m = require('../scripts/lib/jobreplay').herspeelbaar(W.werkstromen(map).find(x => x.bestand === 'wacht.yml'), 'browser', wacht);
  assert.equal(m.ja, false);
  assert.equal(m.soortReden, 'runnersluiting', m.waarom);
});

test('de echte keten: een scherf van de toetsen vraagt turnserver, en de testlaag eist het', () => {
  const g = W.poorten().find(x => x.werkstroom === 'ci.yml' && x.job === 'toetsscherf' && x.doel === 'scripts/test-runner.js');
  assert.ok(g.voorzieningen.includes('programma:turnserver'));
  assert.deepEqual(g.runnerBeslist, []);
  const lagen = require('../scripts/slotsuite').LAGEN;
  const laag = lagen.find(l => (l.stappen || []).some(s => s[2] && s[2].keten && s[2].keten.doel === 'scripts/test-runner.js'));
  assert.ok(laag.eist.includes('programma:turnserver'), JSON.stringify(laag.eist));
  /* En een open lezing staat bij het mechanisme in lokaalNiet. */
  const tr = require('../scripts/bewijsladder').meet().sporten.flatMap(s => s.mechanismen).find(m => m.doel === 'scripts/test-runner.js');
  const rij = tr.lokaalNiet.find(r => r.rij === 'ci.yml:' + g.regel);
  assert.equal(rij.soortReden, 'runnersluiting');
  assert.match(rij.waarom, /test\/outputshards\.test\.js \(GITHUB_SHA\)/);
  assert.doesNotMatch(rij.waarom, /coturn|meetbron/, 'een ingeloste voorwaarde en een etiket staan er niet in');
});
