/* KETENSTAPPEN DIE OOK LOKAAL DRAAIEN (BEWIJSLADDER.json, `alleenKeten`).

   scripts/toetsroutes.js en scripts/kwalificatie.js stonden alleen in de keten:
   de een leest artefacten van vier scherven, de ander een image dat de
   releaseketen net bouwde. De Slotsuite draait ze nu zelf -- de routekaart na
   de volle testronde, de kwalificatie via `--lokaal` in een tijdelijke
   werkboom. Deze toets bewaakt drie dingen: dat het lokale plan van de
   kwalificatie UIT de werkstroom komt (en dus niet kan afdrijven), dat de
   routekaart de duurmeting van precies deze ronde leest, en dat geen van
   beide iets overslaat of in de repository schrijft.

   scripts/a11y-oordeel.js kwam erbij: de Slotsuite draait de toegankelijkheid
   nu zoals ci.yml, in delen die elk meten en een oordeel over alle delen samen,
   en het oordeel leest de metingen van die delen uit een verse map van de ronde.

   scripts/dekking.js en scripts/attributie.js kwamen erbij: de testlaag draait
   nu de benen van ci.yml (scherven, ijkingen, de zware toets) en voegt hun
   journalen samen, en de meters lezen dat journaal en het schermjournaal van
   dezelfde ronde. Dat de benen samen de suite zijn, rekent een toets hier na.

   scripts/veranderbereik.js kwam erbij: na de meters leest hij die journalen
   en de duurmeting van elk been van de ronde, zoals de job `dekking` in ci.yml
   alles onder toetsduur-* ophaalt, en legt zijn registers vast in een nieuwe
   map van de ronde, nooit met --onvolledig.

   Draai los: node --test test/ketenlokaal.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const WORTEL = path.join(__dirname, '..');
const RUST_EIS = require('../scripts/lib/werkstroom').rustVan('');
/* De node die elke job van een been met setup-node zet (.nvmrc), en die de
   laag van die benen dus eist (scripts/slotsuite.js, inrichtingVan). */
const NODE_EIS = 'node:' + fs.readFileSync(path.join(WORTEL, '.nvmrc'), 'utf8').trim();
const kwal = require('../scripts/kwalificatie');
const WAARDEN = { GITHUB_SHA: 'c'.repeat(40), RTG_CANDIDATE_IMAGE: 'lokaal:app', RTG_CANDIDATE_BACKUP_IMAGE: 'lokaal:backup' };
async function metFixtureHost(werk) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-test-hostslot-'));
  const hostslot = path.join(map, 'host.lock');
  try { return await require('../scripts/lib/voorbereidingsslot').metHost(__dirname, werk, { hostslot }); }
  finally { if (!fs.existsSync(hostslot)) fs.rmSync(map, { recursive: true, force: true }); }
}
const draaiFixture = (...args) => metFixtureHost(() => require('../scripts/slotsuite').draai(...args));


// Kleine uitvoerfixtures gebruiken een eigen schone kandidaat en hostslot.
// De achttien echte broncontroles worden afzonderlijk door de voorbereiding getoetst.
function kleineBron() {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-keten-protocol-'));
  const root = path.join(map, 'bron'); fs.mkdirSync(root);
  const git = (...args) => require('child_process').execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git('init', '-q'); git('config', 'user.name', 'fixture'); git('config', 'user.email', 'fixture@rtg.invalid');
  fs.writeFileSync(path.join(root, 'bron.txt'), 'vast'); git('add', '.'); git('commit', '-qm', 'fixture');
  return { map, root, weg: () => fs.rmSync(map, { recursive: true, force: true }) };
}
async function suiteFixture(slot, opties) {
  const f = kleineBron();
  try { return await slot.suite({ boom: f.root, hostslot: path.join(f.map, 'host.lock'),
    bronpoort: async root => ({ kandidaat: require('../scripts/lib/pr-voorbereiding').kandidaat(root) }), ...opties }); }
  finally { f.weg(); }
}

test('het lokale kwalificatieplan is de bouw en de voor-controle van release-image.yml, in die volgorde', () => {
  const plan = kwal.lokaalPlan(WORTEL, WAARDEN).map(s => s.argv.join(' '));
  const ws = fs.readFileSync(path.join(WORTEL, '.github/workflows/release-image.yml'), 'utf8');
  // Geen van deze argumenten draagt een spatie, dus aanhalingstekens weghalen is hier exact.
  const vul = t => t.replace(/\$([A-Z_]+)/g, (m, n) => WAARDEN[n]).replace(/"/g, '');
  const uitWerkstroom = ws.split('\n').map(r => r.trim())
    .filter(r => /^docker build\b/.test(r) || /^node scripts\/kwalificatie\.js --(?:uit-image|controle --fase=voor)/.test(r))
    .map(vul);
  assert.deepEqual(plan, uitWerkstroom, 'elke opdracht letterlijk zoals de keten hem draait, alleen met lokale waarden');
  assert.equal(plan.length, 4);
  assert.ok(plan.every(o => !/--fase=na|--gepubliceerd|docker push/.test(o)),
    'geen na-controle zonder afbouw ertussen (die kan niet zakken) en niets dat een registry vraagt');
});

test('een opdracht die op een andere ketenwaarde leunt, maakt het plan ongeldig in plaats van stil anders', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ketenlokaal-'));
  try {
    const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/release-image.yml'), 'utf8');
    fs.mkdirSync(path.join(root, '.github/workflows'), { recursive: true });
    fs.writeFileSync(path.join(root, '.github/workflows/release-image.yml'),
      bron.replace('--tag "$RTG_CANDIDATE_IMAGE" .', '--tag "$RTG_CANDIDATE_IMAGE" --label "$GEHEIM" .'));
    assert.throws(() => kwal.lokaalPlan(root, WAARDEN), /\$GEHEIM/);
    fs.writeFileSync(path.join(root, '.github/workflows/release-image.yml'),
      bron.replace(/^.*kwalificatie\.js --controle --fase=na.*$/m, ''));
    assert.throws(() => kwal.lokaalPlan(root, WAARDEN), /niet af te leiden/, 'zonder na-controle is de grens van het plan weg');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

/* DE LANGE ROUTE (--lokaal --afbouw, de Slotsuite): de job verder tot en met
   de na-controle, op de imagebytes. Deze toets leest release-image.yml als
   tekst, en niet via scripts/lib/werkstroom.js. */
const KAAL = r => r.trim().replace(/^- /, '').replace(/^run: /, '');
const LANG = [/^npm ci$/, /^docker build\b/, /^node scripts\/kwalificatie\.js --(?:uit-image|controle --fase=(?:voor|na))/,
  /^node scripts\/backupcontainerproef\.js --image=/, /^npm run afbouw:software$/];
test('de lange route is de job tot en met de na-controle, letterlijk, met alleen de lokale waarden', () => {
  const plan = kwal.lokaalPlan(WORTEL, WAARDEN, { afbouw: true });
  const ws = fs.readFileSync(path.join(WORTEL, '.github/workflows/release-image.yml'), 'utf8');
  const vul = t => t.replace(/\$([A-Z_]+)/g, (m, n) => WAARDEN[n]).replace(/"/g, '');
  const regels = ws.split('\n').map(KAAL);
  const tot = regels.findIndex(r => /^node scripts\/kwalificatie\.js --controle --fase=na/.test(r));
  const uitWerkstroom = regels.slice(0, tot + 1).filter(r => LANG.some(re => re.test(r))).map(vul);
  assert.deepEqual(plan.map(s => s.argv.join(' ')), uitWerkstroom, 'elke opdracht letterlijk zoals de keten hem draait');
  assert.equal(plan.length, 8);
  assert.deepEqual(plan.map(s => s.doel), [null, null, null, 'scripts/kwalificatie.js', 'scripts/kwalificatie.js',
    'scripts/backupcontainerproef.js', 'npm run afbouw:software', 'scripts/kwalificatie.js']);
  for (const o of plan.map(s => s.opdracht))
    assert.ok(!/release-workflow-bewijs|--sleutelcontrole|apt-get|browserinstall|ci-pg-bewijs|imageherkomst|--gepubliceerd|docker (?:push|pull|login)/.test(o), o);
  assert.deepEqual(kwal.lokaalPlan(WORTEL, WAARDEN).map(s => s.argv.join(' ')), plan.slice(1, 5).map(s => s.argv.join(' ')),
    'de korte route is het begin van de lange, zonder npm ci');
});

test('de afbouw krijgt de omgeving van zijn stap en de diensten van de job, en geen route zet een geheim of een naam van de runner', () => {
  const route = kwal.lokaalRoute(WORTEL, WAARDEN, { afbouw: true });
  const ws = fs.readFileSync(path.join(WORTEL, '.github/workflows/release-image.yml'), 'utf8').split('\n');
  const begin = ws.findIndex(r => /run: npm run afbouw:software/.test(r));
  const envStap = {};
  for (let i = begin + 2; i < ws.length && /^ {10}\S/.test(ws[i]); i++) {
    const m = /^ {10}([A-Z_]+): (.*)$/.exec(ws[i]);
    if (m) envStap[m[1]] = m[2].replace(/^"|"$/g, '');
  }
  assert.equal(envStap.RTG_EIS_INFRA, 'alles', 'RTG_EIS_INFRA=alles blijft in de afbouw');
  const afbouw = route.stappen.find(s => s.doel === 'npm run afbouw:software');
  assert.deepEqual(afbouw.env, Object.assign({ RTG_CANDIDATE_IMAGE: WAARDEN.RTG_CANDIDATE_IMAGE,
    RTG_CANDIDATE_BACKUP_IMAGE: WAARDEN.RTG_CANDIDATE_BACKUP_IMAGE }, envStap), 'de omgeving van de stap, plus wat GITHUB_ENV zet');
  assert.equal(afbouw.diensten, true);
  const diensten = ws.slice(ws.findIndex(r => /^ {4}services:/.test(r)), ws.findIndex(r => /^ {4}steps:/.test(r)))
    .map(r => (/^ {8}image: (\S+)$/.exec(r) || [])[1]).filter(Boolean);
  assert.equal(diensten.length, 2);
  assert.deepEqual(route.diensten.map(d => d.image), diensten, 'de images van de diensten uit de job, niet overgetypt');
  assert.equal(route.duur, Number(/timeout-minutes: (\d+)/.exec(ws.join('\n'))[1]) * 60000, 'de grens van de job');
  assert.deepEqual(kwal.lokaalRoute(WORTEL, WAARDEN).diensten, [], 'de korte route start geen diensten');
  const kind = require('../scripts/lib/kindomgeving').kindOmgeving;
  const shell = { PATH: '/x', HOME: '/h', RTG_RELEASE_SIGN_KEY: 'geheim', RUNNER_NAME: 'r', GITHUB_RUN_ID: '1', CI: 'true', GITHUB_SHA: 'a'.repeat(40) };
  for (const s of route.stappen) {
    for (const n of Object.keys(s.env)) assert.ok(!/^(?:CI|GITHUB_.*|RUNNER_.*|RTG_RELEASE_SIGN_KEY)$/.test(n), s.opdracht + ' zet ' + n);
    const env = kind({ omgeving: s.env }, shell);
    for (const n of ['RTG_RELEASE_SIGN_KEY', 'RUNNER_NAME', 'GITHUB_RUN_ID', 'CI', 'GITHUB_SHA']) assert.ok(!(n in env), s.opdracht + ' krijgt ' + n);
  }
});

/* Wat de route niet als de keten kan spelen, maakt haar ongeldig: met de hand
   gekozen is hier alleen de vorm van wat ze speelt, en daarop kijkt dezelfde
   lezer als de lokale keten. De stuklijst speelt ze niet, en dat is afgeleid. */
test('de route weigert wat ze niet als de keten kan spelen, en laat de stuklijst om een afgeleide reden', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-route-'));
  const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/release-image.yml'), 'utf8');
  const met = (wijzig, opties) => {
    fs.mkdirSync(path.join(root, '.github/workflows'), { recursive: true });
    const tekst = wijzig(bron);
    assert.notEqual(tekst, bron, 'de wijziging raakt de werkstroom');
    fs.writeFileSync(path.join(root, '.github/workflows/release-image.yml'), tekst);
    return () => kwal.lokaalRoute(root, WAARDEN, opties || { afbouw: true });
  };
  try {
    for (const [naam, wijzig, reden] of [
      ['een geheim in de afbouw', t => t.replace('          RTG_EIS_INFRA: alles\n', '          RTG_EIS_INFRA: alles\n          RTG_RELEASE_SIGN_KEY: ${{ secrets.RTG_RELEASE_SIGN_KEY }}\n'), /andere handeling: de stap krijgt een geheim/],
      ['een database die de job niet start', t => t.replace('localhost:5432/rtgtest', 'localhost:5433/rtgtest'), /DATABASE_URL bereikt een postgres die de job niet start/],
      ['een andere variabele', t => t.replace('--image="$RTG_CANDIDATE_BACKUP_IMAGE"\n', '--image="$RTG_CANDIDATE_BACKUP_IMAGE" --extra="$ANDERS"\n'), /leunt op \$ANDERS/],
      ['een voorwaarde op een gespeelde stap', t => t.replace('      - name: Volledige software-afbouw\n', '      - name: Volledige software-afbouw\n        if: always()\n'), /voorwaarde/],
      ['inrichting die de route niet kent', t => t.replace('      - name: Volledige software-afbouw\n', '      - run: make iets\n      - name: Volledige software-afbouw\n'), /"make iets" kent de route niet/],
      ['een pakket zonder soort', t => t.replace('libxml2-utils redis-server', 'libxml2-utils redis-server coturn'), /installeert coturn/],
      ['een andere actie voor de na-controle', t => t.replace('      - name: Volledige software-afbouw\n', '      - uses: actions/cache@v4\n      - name: Volledige software-afbouw\n'), /actions\/cache@v4 kent de route niet/],
      ['een omgeving op de job', t => t.replace('    timeout-minutes: 240\n', '    timeout-minutes: 240\n    env:\n      X: y\n'), /niet af te leiden/],
      ['geen afbouw meer', t => t.replace(/^.*run: npm run afbouw:software\n/m, '        run: npm run afbouw:snel\n'), /speelt de afbouw/],
      ['een ondiepe checkout', t => t.replace('fetch-depth: 0', 'fetch-depth: 1'), /volledige checkout zonder credentials/],
      ['de credentials in de checkout', t => t.replace('persist-credentials: false', 'persist-credentials: true'), /volledige checkout zonder credentials/],
      ['een andere boom dan HEAD', t => t.replace('fetch-depth: 0\n', 'fetch-depth: 0\n          ref: main\n'), /volledige checkout zonder credentials/],
      ['een node zonder versiebestand', t => t.replace("node-version-file: '.nvmrc'", 'node-version: 22'), /een node uit een versiebestand/],
      ['geen setup-node', t => t.replace(/^ {6}- uses: actions\/setup-node@.*\n(?: {8}.*\n)+/m, ''), /zet geen node met setup-node/]
    ]) assert.throws(met(wijzig), reden, naam);
    assert.doesNotThrow(met(t => t.replace(/^.*run: npm run afbouw:software\n/m, '        run: npm run afbouw:snel\n'), {}),
      'de korte route speelt de afbouw niet en hoeft hem niet te vinden');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
  /* De stuklijst: dezelfde lezer als de lokale keten zegt waarom niet. */
  const W = require('../scripts/lib/werkstroom');
  const ws = fs.readFileSync(path.join(WORTEL, '.github/workflows/release-image.yml'), 'utf8');
  const sbom = W.poortenVan('release-image.yml', ws).filter(g => / --sbom /.test(g.opdracht));
  assert.equal(sbom.length, 2);
  for (const g of sbom) {
    const o = W.oordeel(Object.assign({}, g, { opdracht: g.opdracht.replace(/\$([A-Z_]+)/g, (m, n) => WAARDEN[n]) }));
    assert.equal(o.soortReden, 'runnerwaarde', g.opdracht);
    assert.match(o.reden, /GITHUB_RUN_ID, GITHUB_WORKFLOW, RUNNER_NAME/);
  }
});

/* HET SPELEN VAN DE ROUTE (kwalificatie.js speel), met een nagemaakte draaier
   en nagemaakte diensten: wat elke stap meekrijgt, en dat de diensten er
   alleen zijn tussen voor de eerste en na de laatste stap. */
async function speelLog(route, o) {
  const log = [];
  let klok = 0;
  const lopend = { ok: true, regels: ['postgres gezond', 'redis gezond'], stop: () => { log.push(['stop']); return (o && o.stop) || { ok: true }; } };
  const opties = { ronde: 'rtg-kwal-x', nu: () => klok,
    start: (diensten, oo) => { log.push(['start', diensten.map(d => d.naam), oo]); return Object.assign({}, lopend, (o && o.start) || {}); },
    draai: (cmd, args, oo) => {
      log.push(['draai', cmd, args, oo]);
      klok += (o && o.duurPerStap) || 1;
      return (o && o.draai && o.draai(cmd, args)) || { status: 0 };
    } };
  let fout = null;
  try { await kwal.speel(route, '/tmp/boom', opties); } catch (e) { fout = e; }
  return { log, fout, opties };
}

test('de lange route speelt elke stap in de werkboom met de omgeving van een poort, de node van dit proces voorop, en de diensten eromheen', async () => {
  const route = kwal.lokaalRoute(WORTEL, WAARDEN, { afbouw: true });
  const shell = { DATABASE_URL: 'postgresql://elders:5432/eigen', RTG_RELEASE_SIGN_KEY: 'geheim', CI: 'true', RUNNER_NAME: 'r', NODE_OPTIONS: '--max-old-space-size=1',
    PATH: '/elders/bin' + path.delimiter + process.env.PATH };
  const oud = {};
  for (const [k, v] of Object.entries(shell)) { oud[k] = process.env[k]; process.env[k] = v; }
  let uit;
  try { uit = await speelLog(route); } finally {
    for (const [k, v] of Object.entries(oud)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  assert.equal(uit.fout, null, uit.fout && uit.fout.message);
  assert.deepEqual(uit.log.map(r => r[0]), ['start'].concat(route.stappen.map(() => 'draai'), ['stop']), 'de diensten voor de eerste stap en na de laatste weg');
  assert.deepEqual(uit.log[0][1], ['postgres', 'redis']);
  assert.deepEqual(uit.log[0][2], { ronde: 'rtg-kwal-x', grens: route.duur });
  const draaien = uit.log.filter(r => r[0] === 'draai');
  draaien.forEach(([, cmd, args, oo], i) => {
    const s = route.stappen[i];
    assert.deepEqual([cmd].concat(args), s.argv[0] === 'node' ? [process.execPath].concat(s.argv.slice(1)) : s.argv, s.opdracht);
    assert.equal(oo.cwd, '/tmp/boom');
    assert.equal(oo.env.PATH.split(path.delimiter)[0], path.dirname(process.execPath), 'setup-node: de node van dit proces voorop');
    assert.deepEqual(oo.env.PATH.split(path.delimiter).slice(1), shell.PATH.split(path.delimiter), 'en daarna het pad van de machine');
    for (const n of Object.keys(shell)) if (n !== 'PATH' && !(n in s.env)) assert.ok(!(n in oo.env), s.opdracht + ' krijgt ' + n + ' uit de shell');
    for (const [k, v] of Object.entries(s.env)) assert.equal(oo.env[k], v, s.opdracht + ' ' + k);
    assert.ok(oo.timeout > 0 && oo.timeout <= route.duur, 'de grens van de job, niet meer');
  });
  const afbouw = draaien[route.stappen.findIndex(s => s.doel === 'npm run afbouw:software')][3].env;
  assert.equal(afbouw.DATABASE_URL, 'postgresql://postgres:postgres@localhost:5432/rtgtest', 'de database van de job, niet die van de shell');
  assert.equal(afbouw.RTG_EIS_INFRA, 'alles');
  const kort = await speelLog(kwal.lokaalRoute(WORTEL, WAARDEN));
  assert.equal(kort.fout, null);
  assert.ok(!kort.log.some(r => r[0] === 'start' || r[0] === 'stop'), 'de korte route start geen diensten');
});

/* Een stap die de route in een andere vorm speelt (`anders`, de afbouw om
   coturn), zegt dat ook op het scherm, voor hij draait: wie de route draait,
   leest anders een groene afbouw als die van de keten (herstelronde 7, mutant
   Q1). Een stap in dezelfde vorm zegt niets. */
test('de route zegt bij een stap in een andere vorm dat het een andere vorm is, en alleen daar', async (t) => {
  const route = kwal.lokaalRoute(WORTEL, WAARDEN, { afbouw: true });
  const anders = route.stappen.filter(s => s.anders);
  assert.deepEqual(anders.map(s => s.doel), ['npm run afbouw:software']);
  const regels = [];
  t.mock.method(console, 'log', (...a) => regels.push(a.join(' ')));
  const uit = await speelLog(route);
  t.mock.restoreAll();
  assert.equal(uit.fout, null, uit.fout && uit.fout.message);
  const letop = regels.filter(r => r.includes('let op, in een andere vorm dan de keten'));
  assert.equal(letop.length, 1);
  assert.ok(letop[0].includes(anders[0].argv.join(' ')) && letop[0].endsWith('let op, in een andere vorm dan de keten: ' + anders[0].anders), letop[0]);
});

test('een gezakte stap, een dienst die niet start, de grens van de job of een dienst die blijft, laat de route zakken; de diensten gaan altijd weg', async () => {
  const route = kwal.lokaalRoute(WORTEL, WAARDEN, { afbouw: true });
  const gezakt = await speelLog(route, { draai: (cmd, args) => args.includes('afbouw:software') ? { status: 1 } : null });
  assert.match(gezakt.fout.message, /npm run afbouw:software" stopte met 1/);
  assert.deepEqual(gezakt.log.slice(-2).map(r => r[0]), ['draai', 'stop'], 'na een gezakte stap niets meer, behalve opruimen');
  const ziek = await speelLog(route, { start: { ok: false, fout: 'poort 5432 (postgres) is hier al bezet' } });
  assert.match(ziek.fout.message, /De diensten van de job: poort 5432/);
  assert.deepEqual(ziek.log.map(r => r[0]), ['start', 'stop'], 'zonder diensten draait er niets');
  const traag = await speelLog(route, { duurPerStap: route.duur / 2 });
  assert.match(traag.fout.message, /grens van de job \(240 minuten\) is voorbij/);
  assert.equal(traag.log.filter(r => r[0] === 'draai').length, 2);
  assert.equal(traag.log[traag.log.length - 1][0], 'stop');
  const afgebroken = await speelLog(route, { draai: () => ({ status: null, signal: 'SIGTERM', error: Object.assign(new Error('x'), { code: 'ETIMEDOUT' }) }) });
  assert.match(afgebroken.fout.message, /haalde de grens van de job \(240 minuten\) niet/);
  const blijft = await speelLog(route, { stop: { ok: false, fout: 'de containers van deze ronde zijn niet weg' } });
  assert.match(blijft.fout.message, /niet weg/, 'een geslaagde route met een dienst die blijft staan, zakt');
  const beide = await speelLog(route, { draai: () => ({ status: 2 }), stop: { ok: false, fout: 'de containers van deze ronde zijn niet weg' } });
  assert.match(beide.fout.message, /stopte met 2\. En: de containers/, 'de eerste reden blijft staan');
});

test('de node: de route speelt met de node van dit proces, en alleen als dat de versie van setup-node is', () => {
  const route = kwal.lokaalRoute(WORTEL, WAARDEN);
  const ws = fs.readFileSync(path.join(WORTEL, '.github/workflows/release-image.yml'), 'utf8');
  assert.equal(route.nodeBestand, /node-version-file: '([^']+)'/.exec(ws)[1], 'het versiebestand van setup-node');
  assert.equal(kwal.nodeAnders(process.versions.node, fs.readFileSync(path.join(WORTEL, route.nodeBestand), 'utf8')) === null,
    process.versions.node === fs.readFileSync(path.join(WORTEL, '.nvmrc'), 'utf8').trim());
  assert.equal(kwal.nodeAnders('26.15.0', '26.15.0'), null);
  assert.equal(kwal.nodeAnders('26.15.0', 'v26.15.0\n'), null);
  assert.equal(kwal.nodeAnders('26.15.0', '26'), null, 'een major laat setup-node de nieuwste van die major kiezen');
  for (const [heeft, wil] of [['26.15.1', '26.15.0'], ['22.23.5', '26'], ['26.1.0', '26.15'], ['26.15.0', ''], ['26.15.0', null]])
    assert.match(kwal.nodeAnders(heeft, wil), /ander experiment/, heeft + ' tegen ' + wil);
});

test('--afbouw hoort bij --lokaal, en zonder zakt hij met exitcode 1', () => {
  const r = spawnSync(process.execPath, [path.join(WORTEL, 'scripts/kwalificatie.js'), '--afbouw'], { cwd: WORTEL, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /--afbouw hoort bij --lokaal/);
});

test('woorden: aanhalingen tellen, en een samengestelde opdracht wordt geweigerd', () => {
  assert.deepEqual(kwal.woorden('docker build --build-arg "A=b c" --tag x .'), ['docker', 'build', '--build-arg', 'A=b c', '--tag', 'x', '.']);
  assert.deepEqual(kwal.woorden('x ""'), ['x', '']);
  for (const slecht of ['a && b', 'a; b', 'a | b', 'a `b`', 'a "open'])
    assert.throws(() => kwal.woorden(slecht), /enkelvoudige opdracht|open aanhaling/, slecht);
});

test('de eisen: een vuile werkboom of geen docker-daemon zakt, en er is geen derde uitweg', () => {
  const daemon = { status: 0 };
  assert.equal(kwal.eisen('', daemon), null);
  assert.match(kwal.eisen(' M server/app.js\n', daemon), /niet schoon/);
  assert.match(kwal.eisen('?? nieuw.js\n', daemon), /niet schoon/, 'ook een nieuw bestand zit niet in het image');
  assert.match(kwal.eisen('', { status: 1 }), /docker-daemon/);
  assert.match(kwal.eisen('', { error: new Error('ENOENT') }), /docker-daemon/);
  assert.match(kwal.eisen('', null), /docker-daemon/);
});

test('--lokaal stopt bij de rode bronpoort voor iedere docker-aanroep', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kwal-bronpoort-'));
  try {
    const vooraf = path.join(map, 'vooraf.js');
    fs.writeFileSync(vooraf, `const slots=require(${JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot'))}),host=slots.metHost;
      slots.metHost=(root,werk,opties)=>host(root,werk,{...opties,hostslot:${JSON.stringify(path.join(map, 'host.lock'))}});
      require(${JSON.stringify(require.resolve('../scripts/lib/pr-voorbereiding'))}).bronpoort=async()=>{throw new Error('fixture: rode bronpoort');};
      const cp=require('child_process'),oud=cp.spawnSync;cp.spawnSync=(cmd,...args)=>{if(cmd==='docker')throw new Error('Docker mocht niet starten');return oud(cmd,...args);};`);
    const r = spawnSync(process.execPath, ['--require', vooraf, path.join(WORTEL, 'scripts/kwalificatie.js'), '--lokaal'],
      { cwd: WORTEL, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /fixture: rode bronpoort/);
    assert.doesNotMatch(r.stderr, /Docker mocht niet starten/);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

test('toetsroutes --naar schrijft de kaart naar dat pad en niet in de repository', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-toetsroutes-'));
  try {
    const journaal = path.join(map, 'journaal');
    const duur = path.join(map, 'duur');
    const naar = path.join(map, 'kaart.json');
    fs.writeFileSync(journaal, 'TOETS GET /api/x ketenlokaal.test.js\n');
    fs.writeFileSync(duur, 'ketenlokaal.test.js\t12\tnormaal\tlokaal\n');
    const voor = fs.existsSync(path.join(WORTEL, 'TOETSROUTES.json'));
    const r = spawnSync(process.execPath, [path.join(WORTEL, 'scripts/toetsroutes.js'),
      '--lees', journaal, '--ronde', duur, '--naar', naar], { cwd: WORTEL, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const kaart = JSON.parse(fs.readFileSync(naar, 'utf8'));
    assert.deepEqual(Object.keys(kaart.per['ketenlokaal.test.js'].kanten), ['GET /api/x']);
    assert.equal(fs.existsSync(path.join(WORTEL, 'TOETSROUTES.json')), voor, 'de repository bleef zoals hij was');
    const zonder = spawnSync(process.execPath, [path.join(WORTEL, 'scripts/toetsroutes.js'),
      '--lees', path.join(map, 'bestaat-niet'), '--naar', naar], { cwd: WORTEL, encoding: 'utf8' });
    assert.equal(zonder.status, 2, 'zonder journaal geen ronde, net als in de keten');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* Het pad van de duurmeting wordt bij het laden van de Slotsuite gekozen; een
   tweede proces moet een ander pad krijgen. */
function lagenVanEenProces() {
  const r = spawnSync(process.execPath, ['-e',
    'process.stdout.write(JSON.stringify(require(' + JSON.stringify(path.join(WORTEL, 'scripts/slotsuite.js')) + ').LAGEN))'],
    { cwd: WORTEL, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

/* De routekaart leest in ci.yml het samengevoegde journaal en de duurmeting
   van elk deel. Hier is dat het journaal dat de samenvoeging van deze ronde
   schrijft, en de duurmeting van elk been, elk een nieuw pad in een verse map:
   een duurregister groeit door (O_APPEND), en met de regels van een eerdere
   ronde erbij telt een toets die nu niet draaide als "draaide, raakte niets". */
test('de Slotsuite: de routekaart leest het samengevoegde journaal en de duurmeting van elk been van haar eigen ronde', () => {
  const lagen = lagenVanEenProces();
  const tests = lagen.find(l => l.id === 'tests');
  const benen = tests.stappen.filter(([, [, a]]) => a[0] === 'scripts/test-runner.js');
  const [naam, [, kaartArgs]] = tests.stappen[tests.stappen.length - 1];
  const [samen, [, , , ronde]] = tests.stappen[tests.stappen.length - 2];
  assert.equal(naam, 'toets-routekaart');
  assert.equal(samen, 'routejournaal samenvoegen', 'de kaart komt na de samenvoeging');
  assert.equal(kaartArgs[0], 'scripts/toetsroutes.js');
  const arg = v => kaartArgs[kaartArgs.indexOf(v) + 1];
  const rondes = kaartArgs.flatMap((a, i) => a === '--ronde' ? [kaartArgs[i + 1]] : []);
  assert.equal(arg('--lees'), path.join(ronde, 'routejournaal.log'), 'het journaal dat de samenvoeging van deze ronde schrijft');
  assert.deepEqual(rondes, benen.map(([, [, , env]]) => env.RTG_TOETSDUUR), 'de duurmeting die elk been schreef, en geen andere');
  assert.equal(new Set(rondes).size, benen.length, 'elk been een eigen duurmeting');
  assert.equal(arg('--vorige'), 'TOETSROUTES.json');
  for (const p of [...rondes, arg('--lees'), arg('--naar')]) {
    assert.ok(path.isAbsolute(p) && !p.startsWith(WORTEL + path.sep), p + ' staat buiten de repository');
    assert.equal(fs.existsSync(p), false, p + ': een nieuw pad, er staat nog niets van een eerdere ronde');
  }
  assert.ok(rondes.every(p => tests.vers.some(v => p.startsWith(v + path.sep))), 'de duurmetingen staan in een verse map');
  assert.notDeepEqual(lagenVanEenProces().find(l => l.id === 'tests').vers, tests.vers, 'elke ronde een eigen map');
});

/* WELKE STAP VAN DE KETEN EEN STAP HIER IS (eigenaarsbesluit D2, 20 december
   2026). scripts/bewijsladder.js telt een rij van de keten die de lokale keten
   zelf niet kan draaien (een artefact, een ketenwaarde), niet als lokaal
   ontbrekend als een laag hier precies die stap draait. Dat mag alleen voor een
   stap die een functie *VanKeten uit ci.yml afleidt (de beproeving: uit
   ronde.yml): die weigert waar de vorm niet te volgen is, en dan laadt de
   Slotsuite niet. Drie dingen. Elke gemerkte stap draait het doel van zijn
   gat, en dat gat staat in de keten. De gemerkte gaten zijn precies de stappen
   van ci.yml met een doel van een afgeleide laag, en de storm van de job
   beproeving in ronde.yml, elk in die laag. En een stap die hier met de hand
   staat, draagt geen merk. */
test('de Slotsuite: een stap die uit ci.yml is afgeleid, noemt het gat van de keten, en een stap met de hand geen', () => {
  const W = require('../scripts/lib/werkstroom');
  const lagen = lagenVanEenProces();
  const gaten = new Set(W.poorten().map(g => g.werkstroom + ':' + g.regel + ' ' + g.doel));
  const gemerkt = new Map();
  for (const l of lagen) for (const [naam, [, args], merk] of l.stappen || []) {
    const k = merk && merk.keten;
    if (!k) continue;
    const sleutel = k.werkstroom + ':' + k.regel + ' ' + k.doel;
    assert.ok(gaten.has(sleutel), naam + ': ' + sleutel + ' is geen stap van de keten');
    assert.ok(args.includes(k.doel), naam + ' draait ' + k.doel + ' niet');
    gemerkt.set(sleutel, (gemerkt.get(sleutel) || new Set()).add(l.id));
  }
  /* Per doel de laag die hem afleidt; de toets die zijn vorm bewaakt, heet
     "de <laag> weigert wat hij niet als de keten kan draaien" of zo. */
  const LAAG = { 'scripts/a11y.js': 'a11y', 'scripts/a11y-oordeel.js': 'a11y', 'scripts/e2e.js': 'schermen',
    'scripts/schermen.js': 'schermen', 'scripts/test-runner.js': 'tests', 'scripts/pgtoetsen.js': 'postgres',
    'scripts/dekking.js': 'dekking', 'scripts/attributie.js': 'dekking', 'scripts/veranderbereik.js': 'dekking',
    'scripts/dekkingsvloer.js': 'tests' };
  /* De beproeving leidt haar storm af uit ronde.yml, en alleen uit de job
     beproeving: de storm van performance-debt checkt een andere commit uit. */
  const verwacht = W.poortenVan('ci.yml', fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8'))
    .filter(g => LAAG[g.doel]).map(g => [g.werkstroom + ':' + g.regel + ' ' + g.doel, LAAG[g.doel]])
    .concat(W.poortenVan('ronde.yml', fs.readFileSync(path.join(WORTEL, '.github/workflows/ronde.yml'), 'utf8'))
      .filter(g => g.job === 'beproeving' && g.doel === 'scripts/beproeving.js').map(g => [g.werkstroom + ':' + g.regel + ' ' + g.doel, 'beproeving']));
  assert.deepEqual([...gemerkt].map(([s, l]) => [s, [...l].join()]).sort(), [...new Map(verwacht)].sort());
  assert.equal(new Set(verwacht.map(([, l]) => l)).size, 6, 'zes afgeleide lagen, sinds de beproeving uit ronde.yml');
  /* De routekaart staat hier met de hand, en is niet de stap van ci.yml: die
     leest de duurmeting van elk been onder toetsduur-* (ook PostgreSQL en de
     schermen) en stempelt de commit van de run (--commit). */
  const kaart = lagen.find(l => l.id === 'tests').stappen.find(s => s[0] === 'toets-routekaart');
  assert.equal(kaart[2], undefined);
  for (const id of ['poorten', 'keten', 'kwalificatie'])
    assert.ok(lagen.find(l => l.id === id).stappen.every(s => s[2] === undefined), id + ' staat met de hand');
});

test('de Slotsuite: de kwalificatie is een harde laag die --lokaal --afbouw draait, met de grens van haar job', () => {
  const laag = lagenVanEenProces().find(l => l.id === 'kwalificatie');
  assert.ok(laag, 'de laag bestaat');
  assert.equal(laag.hard, true);
  assert.deepEqual(laag.stappen.map(s => s[1][1]), [['scripts/kwalificatie.js', '--lokaal', '--afbouw']]);
  const ws = fs.readFileSync(path.join(WORTEL, '.github/workflows/release-image.yml'), 'utf8');
  assert.deepEqual(laag.stappen.map(s => s[1][4]), [Number(/timeout-minutes: (\d+)/.exec(ws)[1]) * 60000],
    'de grens van de job image, gelezen en niet overgetypt');
  /* null: een been met een haak (herstelronde 5) heeft een plek na de grens,
     en JSON maakt van het gat ervoor null. */
  /* De beproeving ook (naherstel 2 van de maat): de grens van haar job in
     ronde.yml, getoetst bij de beproevingslaag. */
  const ronde = fs.readFileSync(path.join(WORTEL, '.github/workflows/ronde.yml'), 'utf8');
  assert.deepEqual(lagenVanEenProces().find(l => l.id === 'beproeving').stappen.map(s => s[1][4]),
    [Number(/^  beproeving:\n(?: {4}.*\n)*? {4}timeout-minutes: (\d+)\n/m.exec(ronde)[1]) * 60000], 'de grens van de job beproeving');
  assert.deepEqual(lagenVanEenProces().filter(l => l.id !== 'kwalificatie' && l.id !== 'beproeving').flatMap(l => (l.stappen || []).map(s => s[1][4])).filter(x => x !== undefined && x !== null), [],
    'geen andere stap krijgt een eigen grens');
  /* Ook de keten-laag niet: hij draait zonder --alle en met de 90 minuten van
     elke andere stap, zoals op main (eigenaarsbesluit van 21 december 2026).
     Een eerdere stand van deze tak gaf hem met --alle de grens van wat de
     rijen van het hele plan samen mogen (86 uur, rondeGrens); de eigenaar
     wees "Slotsuite draait --alle mee" af, en rondeGrens is weg. In dit
     proces, want een functie overleeft JSON niet. */
  const keten = require('../scripts/slotsuite').LAGEN.find(l => l.id === 'keten');
  assert.deepEqual(keten.stappen.map(s => s[1][4]), [undefined], 'de keten-laag heeft de grens van elke andere stap');
  assert.deepEqual(keten.stappen.map(s => s[1].length), [2], 'en geen omgeving, werkmap, grens of haken: zoals op main');
  assert.equal(keten.grens, undefined, 'en geen grens voor de laag');
  assert.equal(require('../scripts/ci-lokaal').rondeGrens, undefined, 'geen grens voor een ronde met --alle in de Slotsuite');
});

/* DE KWALIFICATIE ZIET DE SCHONE WERKBOOM (herstelronde 5). Ze eist een schone
   checkout en een schone werkboom, en de Slotsuite peilt dat pas bij de start
   van de laag. Ze stond als laatste harde laag, na de keten (de :vast-rijen
   van ronde.yml schrijven VERSTRENGELING.json, ACTIVERING.json, WEKKERS.json,
   TREDEPROEF.json en ZAAKWIG.json) en na de Beproeving (LAATSTE_METING.json en
   BEPROEVING.json). Zo zakte ze in elke volle ronde, en draaide de lange route
   daar nooit. Deze toets speelt de echte volgorde van LAGEN, met elke stap
   vervangen door niets en de lagen die de keten of de Beproeving draaien door
   een stap die een getrackt bestand in een wegwerprepo schrijft; de stand van
   de boom wordt in die repo echt gepeild. */
test('de Slotsuite: in haar echte volgorde ziet de kwalificatie een schone werkboom, ook met lagen die registers schrijven', async () => {
  const slot = require('../scripts/slotsuite');
  const C = require('../scripts/ci-lokaal');
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-volgorde-'));
  const rapport = path.join(WORTEL, 'RAPPORT-SLOTSUITE.md');
  const voor = fs.readFileSync(rapport, 'utf8');
  try {
    const git = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8', env: Object.assign({}, process.env,
      { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }) });
    git('init', '-q');
    fs.writeFileSync(path.join(repo, 'REGISTER.json'), '{}\n');
    git('add', '.');
    git('commit', '-q', '-m', 'basis');
    const schrijftWerkboom = l => (l.stappen || []).some(st => ((st[1] && st[1][1]) || []).some(a => /(?:^|\/)(?:ci-lokaal|beproeving)\.js$/.test(a)));
    const schrijvers = slot.LAGEN.filter(schrijftWerkboom).map(l => l.id);
    assert.deepEqual(schrijvers, ['keten', 'beproeving'], 'de lagen die in de werkboom schrijven');
    const schrijf = [process.execPath, ['-e', 'require("fs").appendFileSync(' + JSON.stringify(path.join(repo, 'REGISTER.json')) + ', "x")']];
    const niets = [process.execPath, ['-e', '']];
    const lagen = slot.LAGEN.map(l => ({ id: l.id, naam: l.naam, hard: l.hard, eist: l.eist,
      stappen: [[l.id, schrijvers.includes(l.id) ? schrijf : niets]] }));
    const peil = (naam, gat, vers) => /^schone-/.test(naam) ? C.voorzieningStaat(naam, gat, vers, repo) : { er: true };
    assert.deepEqual(slot.laagMist(lagen.find(l => l.id === 'kwalificatie'), peil), [], 'voor de ronde is de boom schoon');
    assert.equal(await suiteFixture(slot, { lagen, peil, boom: repo, rapport: false }), 1, 'de eerste schrijvende laag stopt de kandidaat');
    assert.notEqual(git('status', '--porcelain').stdout, '', 'de schrijvers schreven wel');
    const plek = id => slot.LAGEN.findIndex(l => l.id === id);
    for (const id of schrijvers) assert.ok(plek('kwalificatie') < plek(id), 'de kwalificatie staat voor ' + id);
    assert.equal(fs.readFileSync(rapport, 'utf8'), voor, 'het rapport bleef zoals het was');
  } finally { fs.rmSync(repo, { recursive: true, force: true }); }
});

test('de Slotsuite: een stap met een eigen grens stopt op die grens, en niet later', async () => {
  const r = await draaiFixture(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], {}, undefined, 400);
  assert.equal(r.ok, false, 'over de grens is gezakt');
  assert.ok(r.ms < 4000, 'gestopt na ' + r.ms + ' ms');
});

/* EEN STAP DIE IETS OP DE ACHTERGROND ACHTERLAAT (herstelronde 5). Een stap
   die een server start en zelf klaar is, laat een proces achter dat de pijp
   van de uitvoer openhoudt. Zonder `groepNa` (scripts/lib/onderbreekbaar.js)
   kwam 'close' dan pas als dat proces stopte, en stond de ronde stil tot de
   grens van de stap. Nu doodt de stap na afloop zijn hele groep, zoals de
   runner aan het eind van een job. */
test('de Slotsuite: een stap die een proces op de achtergrond achterlaat, is meteen klaar, en dat proces leeft daarna niet', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-achtergrond-'));
  const pidBestand = path.join(map, 'pid');
  const leeft = pid => { try { return !/^\d+ \(.*\) Z/.test(fs.readFileSync('/proc/' + pid + '/stat', 'utf8')); } catch (e) { return false; } };
  let pid = null;
  try {
    const stap = draaiFixture('bash', ['-c', 'sleep 30 & echo $! > "$1"; echo klaar', 'stap', pidBestand], {}, map, 20000);
    const r = await Promise.race([stap, new Promise(k => setTimeout(() => k(null), 5000))]);
    pid = Number(fs.readFileSync(pidBestand, 'utf8'));
    assert.ok(r, 'de stap hangt op het proces op de achtergrond');
    assert.equal(r.ok, true);
    assert.match(r.uit, /klaar/);
    const tot = Date.now() + 2000;
    while (leeft(pid) && Date.now() < tot) await new Promise(k => setTimeout(k, 50));
    assert.equal(leeft(pid), false, 'het proces op de achtergrond is weg');
  } finally {
    if (pid) try { process.kill(pid, 'SIGKILL'); } catch (e) { /* al weg */ }
    fs.rmSync(map, { recursive: true, force: true });
  }
});

/* WAT DE SLOTSUITE EIST, TELT DE BEWIJSLADDER ALS AANWEZIG (eigenaarsbesluit
   D1, 20 december 2026). Dat mag alleen als een ronde zonder die voorziening
   niet kan slagen. Drie dingen: de eisen staan bij de laag die ze nodig heeft,
   en die laag is hard; elke eis is een voorziening die een poort van de keten
   ook vraagt (anders is het een tikfout of een belofte zonder gevolg); en de
   Slotsuite dwingt ze zelf af, met de peiling van de lokale keten, zonder iets
   van de laag te draaien. */
test('de Slotsuite: wat een harde laag eist, en elke eis is een voorziening die de keten vraagt', () => {
  const lagen = lagenVanEenProces();
  const eist = Object.fromEntries(lagen.filter(l => l.eist).map(l => [l.id, l.eist]));
  /* De programma's komen uit de apt-stap van de job van een been (de toets
     hierna); de rest is een voorziening die een poort van de keten vraagt. */
  const programmas = ['programma:espeak-ng', 'programma:turnserver'];
  /* cargo: de haak pretest:deel van de benen, en npm test in de afbouw van de
     kwalificatie (herstelronde 5). */
  assert.deepEqual(eist, { tests: [NODE_EIS, 'programma:espeak-ng', 'programma:redis-server', 'programma:turnserver', 'programma:xmllint', RUST_EIS],
    postgres: ['docker', NODE_EIS], keten: ['browser', 'docker', 'gitref:origin/main', NODE_EIS, 'schone-checkout', 'webkit'], a11y: ['browser', NODE_EIS], schermen: ['browser', NODE_EIS, ...programmas],
    dekking: [NODE_EIS], beproeving: [NODE_EIS], kwalificatie: ['docker', 'schone-checkout', 'schone-werkboom', 'browser', RUST_EIS] },
    'PostgreSQL en Redis eist geen laag: de PostgreSQL-laag en de kwalificatie starten ze zelf');
  for (const l of lagen.filter(x => x.eist)) assert.equal(l.hard, true, l.id + ' eist iets en is niet hard: dan slaagt de ronde zonder');
  const gevraagd = new Set(require('../scripts/lib/werkstroom').poorten().flatMap(g => g.voorzieningen || []));
  for (const naam of Object.values(eist).flat().filter(n => !n.startsWith('programma:') && !n.startsWith('node:')))
    assert.ok(gevraagd.has(naam), naam + ' vraagt geen enkele poort van de keten');
});

/* WAT DE KETEN-LAAG ZELF DRAAIT, EIST HIJ (herstelronde 6). De laag draait
   scripts/ci-lokaal.js zonder --alle en met de gewone grens, zoals op main (en
   verder strenger, met --eis-schoon en deze eisen; besluit D4: de jobreplay
   nooit in de gewone ronde; eigenaarsbesluit van 21 december 2026: wat alleen
   onder --alle draait, draait in de volledige lokale ronde en niet in de
   Slotsuite), en een rij zonder zijn voorziening blijft daar
   NIET GEDRAAID met exit 0
   (ONBEWEZEN). De bewijsladder telt zo'n rij als lokaal, want het
   referentieprofiel heeft de voorziening. Dus eist de laag precies de
   voorzieningen van de rijen die hij zelf draait, afgeleid uit het plan met
   de vlaggen van zijn stap op dat profiel: van een gewone rij zijn eisen, van
   een herspeelde job wat de replay vraagt. Niets minder (dan draait hij stil
   niet) en niets meer (dan groeit het profiel zonder rij die het vraagt). En
   --eis-schoon: een rij die schoon vraagt en door de ronde zelf vuil werd,
   laat hem ook zakken. */
test('de Slotsuite: de keten-laag eist de voorzieningen van de rijen die hij zelf draait, op het moment dat hij draait', () => {
  const lokaal = require('../scripts/ci-lokaal');
  /* De lagen van dit proces en geen JSON-kopie: gewoneRonde leest wat een stap
     van de Slotsuite gelijkAan is, en dat overleeft JSON niet. */
  const lagen = require('../scripts/slotsuite').LAGEN;
  const keten = lagen.find(l => l.id === 'keten');
  const profiel = new Set(lagen.filter(l => l.hard).flatMap(l => l.eist || []));
  assert.deepEqual(keten.stappen.map(s => s[1][1]), [['scripts/ci-lokaal.js', '--eis-schoon']]);
  const rijen = lokaal.plan(Object.assign(lokaal.planOpties(keten.stappen[0][1][1].slice(1)),
    { register: false, gedekt: lokaal.gewoneRonde(lagen), voorziening: n => ({ er: profiel.has(n), hoe: n + ' ontbreekt' }) }));
  const zelf = rijen.filter(r => r.stand === 'draait' && !r.reeks);
  const jobs = rijen.filter(r => r.stand === 'draait' && r.reeks);
  // De deltapoort is naar de bronfase verhuisd. voerBinnen start nog steeds
  // met bronpoort(), die een schone kandidaat eist vóór enige rij kan draaien.
  assert.ok(keten.eist.includes('schone-checkout'), 'de bronpoort blijft een schone kandidaat eisen');
  assert.deepEqual(jobs.map(r => r.reeks), [], 'geen herspeelde job van D4 in de gewone ronde');
  // Met de node die setup-node voor de rij zet (lokaal.eisenVan, herstelronde 6).
  const gevraagd = [...new Set(['schone-checkout'].concat(zelf.flatMap(r => lokaal.eisenVan(r.gat)), jobs.flatMap(r => r.replayModel.voorzieningen)))].sort();
  assert.deepEqual([...keten.eist].sort(), gevraagd);
});

/* EN WAT ZIJN RIJEN VRAGEN BUITEN HET PROFIEL. De toets hierboven rekent op
   het profiel, en daar zit keten.eist zelf in: een rij die iets vraagt wat geen
   harde laag eist, staat dan als `voorziening` en niet als `draait`, en telt
   niet mee. Zo is hij een vast punt: hij slaagt met en zonder die eis. Zo
   glipte webkit erdoor. desktop-standard.yml:58 (de mobiele inhoud in WebKit)
   en :107 (de kernroutes in WebKit) draaien op een pull request, dus in de
   ronde van deze laag, en zonder webkit meldde scripts/ci-lokaal.js ze NIET
   GEDRAAID, met exit 0. Hier staat elke voorziening er: dan draait elke rij
   van die ronde, en eist de laag precies wat die rijen vragen. Twee mutanten
   erbij, zodat ook deze toets geen vast punt is: de laag zonder webkit, en de
   laag met een eis die geen rij vraagt, zakken hier allebei. */
test('de Slotsuite: de keten-laag eist ook wat zijn rijen vragen buiten het profiel', () => {
  const lokaal = require('../scripts/ci-lokaal');
  const lagen = require('../scripts/slotsuite').LAGEN;
  const vergelijk = L => {
    const keten = L.find(l => l.id === 'keten');
    const draait = lokaal.plan(Object.assign(lokaal.planOpties(keten.stappen[0][1][1].slice(1)),
      { register: false, gedekt: lokaal.gewoneRonde(L), voorziening: () => ({ er: true }) })).filter(r => r.stand === 'draait');
    return { eist: [...keten.eist].sort(), gevraagd: [...new Set(['schone-checkout'].concat(draait.filter(r => !r.reeks).flatMap(r => lokaal.eisenVan(r.gat)),
      draait.filter(r => r.reeks).flatMap(r => r.replayModel.voorzieningen)))].sort() };
  };
  const echt = vergelijk(lagen);
  assert.ok(echt.gevraagd.includes('webkit'), 'desktop-standard.yml draait zijn WebKit-rijen op een pull request');
  assert.deepEqual(echt.eist, echt.gevraagd);
  const metEis = eist => lagen.map(l => l.id !== 'keten' ? l : Object.assign({}, l, { eist }));
  const vuil = vergelijk(metEis(echt.eist.filter(n => n !== 'schone-checkout')));
  assert.notDeepEqual(vuil.eist, vuil.gevraagd, 'de bronpoortvoorwaarde mag niet uit het profiel verdwijnen');
  const zonder = vergelijk(metEis(echt.eist.filter(n => n !== 'webkit')));
  assert.notDeepEqual(zonder.eist, zonder.gevraagd, 'de laag zonder webkit zakt hier');
  const verzonnen = vergelijk(metEis(echt.eist.concat('rtg-verzonnen')));
  assert.notDeepEqual(verzonnen.eist, verzonnen.gevraagd, 'een eis die geen rij vraagt, zakt hier ook');
});

/* WAT EEN JOB OP ZIJN MACHINE ZET, EIST DE LAAG DIE ZIJN BENEN DRAAIT
   (herstelronde 4). ci.yml installeert in toetsscherf en in schermen met apt
   coturn en espeak-ng, en test/lib/coturn.js zakt in CI zonder turnserver
   maar slaat zijn toetsen lokaal over. Een been zonder dat programma is hier
   dus een andere handeling, en de laag die het draait, eist elk programma dat
   zijn job installeert. Deze toets leest de apt-regels als tekst uit ci.yml. */
test('de Slotsuite: een programma dat een job met apt installeert, eist de laag die zijn benen draait', () => {
  const slot = require('../scripts/slotsuite');
  const lokaal = require('../scripts/ci-lokaal');
  const tekst = fs.readFileSync(path.join(WORTEL, '.github', 'workflows', 'ci.yml'), 'utf8');
  const PROGRAMMA = { 'libxml2-utils': 'xmllint', 'redis-server': 'redis-server', coturn: 'turnserver', 'espeak-ng': 'espeak-ng' };
  const apt = job => {
    const blok = tekst.split(/\n  (?=[a-z][\w-]*:\n)/).find(b => b.startsWith(job + ':\n')) || '';
    return [...blok.matchAll(/apt-get install -y -qq ([^\n]+)/g)].flatMap(m => m[1].trim().split(/\s+/))
      .map(p => { assert.ok(PROGRAMMA[p], p); return 'programma:' + PROGRAMMA[p]; }).sort();
  };
  assert.deepEqual(apt('toetsscherf'), ['programma:espeak-ng', 'programma:redis-server', 'programma:turnserver', 'programma:xmllint']);
  assert.deepEqual(apt('schermen'), ['programma:espeak-ng', 'programma:turnserver']);
  const lagen = lagenVanEenProces();
  const laag = id => lagen.find(l => l.id === id);
  assert.deepEqual(laag('tests').eist, [NODE_EIS].concat(apt('toetsscherf'), RUST_EIS), 'de testlaag draait de benen van toetsscherf, met hun haak');
  assert.deepEqual(laag('schermen').eist, ['browser', NODE_EIS].concat(apt('schermen')));
  assert.deepEqual(laag('a11y').eist, ['browser', NODE_EIS], 'de job a11y installeert niets met apt (alleen de Microsoft-bron gaat uit)');

  /* Fail-closed: een pakket zonder bekend programma, of een andere regel met
     sudo, laat de afleiding weigeren. */
  const R = os.tmpdir();
  const vierPakketten = 'sudo apt-get install -y -qq libxml2-utils redis-server coturn espeak-ng\n';
  assert.ok(tekst.includes(vierPakketten));
  assert.throws(() => slot.toetsenVanKeten(tekst.replace(vierPakketten, vierPakketten.replace('\n', ' figlet\n')), R), /het pakket figlet/);
  const tweePakketten = 'sudo apt-get install -y -qq coturn espeak-ng\n';
  assert.equal(tekst.split(tweePakketten).length, 2, 'een keer, in de job schermen');
  assert.throws(() => slot.schermenVanKeten(tekst.replace(tweePakketten, tweePakketten + '          sudo sysctl -w net.core.rmem_max=1\n'), R),
    /sudo sysctl -w net\.core\.rmem_max=1/);
  const dienstUit = 'sudo systemctl disable --now coturn || true\n      # RTG_E2E_STRICT';
  assert.equal(tekst.split(dienstUit).length, 2, 'een keer, in de job schermen');
  assert.throws(() => slot.schermenVanKeten(tekst.replace(dienstUit, dienstUit.replace('coturn', 'nginx')), R), /sudo systemctl disable --now nginx/);

  /* De peiling: een programma dat er niet is, of een naam die geen programma
     is, is er niet; node is er wel. */
  assert.equal(lokaal.voorzieningStaat('programma:node', { opdracht: '' }, true).er, true);
  const weg = lokaal.voorzieningStaat('programma:rtg-bestaat-hier-nergens', { opdracht: '' }, true);
  assert.equal(weg.er, false);
  assert.match(weg.hoe, /rtg-bestaat-hier-nergens/);
  assert.equal(lokaal.voorzieningStaat('programma:../node', { opdracht: '' }, true).er, false);
});

/* DE NODE VAN DE KETEN (herstelronde 4). Elke job van een been zet zijn node
   met setup-node uit .nvmrc. Een been op een andere node is een ander
   experiment; scripts/lib/jobreplay.js en scripts/kwalificatie.js zeggen dat
   al, de afgeleide lagen van de Slotsuite niet. Nu eist de laag de node van de
   jobs van haar benen (`node:<versie>`), en zonder zakt zij. Een job zonder
   setup-node, of met een versie die een expressie is, laat de afleiding
   weigeren: dan kiest de runner een node die hier niet na te gaan is. */
test('de Slotsuite: een laag met benen van de keten eist de node die hun job met setup-node zet', () => {
  const slot = require('../scripts/slotsuite');
  const lokaal = require('../scripts/ci-lokaal');
  const nvmrc = fs.readFileSync(path.join(WORTEL, '.nvmrc'), 'utf8').trim();
  const lagen = lagenVanEenProces();
  /* De keten-laag sinds herstelronde 6: hij draait zelf losse rijen uit jobs
     met setup-node (scripts/lib/werkstroom.js nodeVoor). De beproeving sinds
     ze de storm van ronde.yml#beproeving in zijn vorm draait. */
  const metNode = ['tests', 'postgres', 'keten', 'a11y', 'schermen', 'dekking', 'beproeving'];
  for (const id of metNode)
    assert.ok((lagen.find(l => l.id === id).eist || []).includes('node:' + nvmrc), id + ' eist de node van .nvmrc niet');
  for (const l of lagen.filter(x => !metNode.includes(x.id)))
    assert.ok(!(l.eist || []).some(n => n.startsWith('node:')), l.id + ' heeft geen benen van de keten en geen losse rij');

  const R = os.tmpdir();
  const tekst = fs.readFileSync(path.join(WORTEL, '.github', 'workflows', 'ci.yml'), 'utf8');
  const blok = job => tekst.split(/\n  (?=[a-z][\w-]*:\n)/).find(b => b.startsWith(job + ':\n'));
  const metBlok = (job, van, naar) => tekst.replace(blok(job), blok(job).replace(van, naar));
  const zet = "          node-version-file: '.nvmrc'";
  assert.ok(blok('a11y').includes(zet));
  assert.throws(() => slot.a11yVanKeten(metBlok('a11y', zet, '          node-version: ${{ matrix.node }}'), R), /node/);
  assert.throws(() => slot.a11yVanKeten(metBlok('a11y', zet, "          node-version: '22'"), R), /een andere node dan/);

  const goed = lokaal.voorzieningStaat('node:' + process.versions.node, { opdracht: '' }, true);
  assert.equal(goed.er, true, goed.hoe);
  const anders = lokaal.voorzieningStaat('node:1.2.3', { opdracht: '' }, true);
  assert.equal(anders.er, false);
  assert.match(anders.hoe, /1\.2\.3/);
  assert.equal(lokaal.voorzieningStaat('node:' + process.versions.node.split('.')[0], { opdracht: '' }, true).er, true,
    'met alleen een major is elke node van die major goed, zoals setup-node hem kiest');
});

test('de Slotsuite kijkt zelf na wat een laag eist, vers en met de peiling van de lokale keten', t => {
  const slot = require('../scripts/slotsuite');
  assert.equal(typeof slot.laagMist, 'function', 'de Slotsuite kijkt niet na wat een laag eist');
  const peil = t.mock.method(require('../scripts/ci-lokaal'), 'voorzieningStaat', naam => ({ er: false, hoe: 'geen ' + naam }));
  for (const laag of slot.LAGEN) assert.deepEqual(slot.laagMist(laag), (laag.eist || []).map(n => 'geen ' + n), laag.id);
  assert.equal(peil.mock.calls.length, slot.LAGEN.flatMap(l => l.eist || []).length);
  assert.equal(peil.mock.calls.length, 27, 'zeven eisen, de browser van de afbouw als achtste, sinds herstelronde 4 de zes programma\'s uit apt en de node van .nvmrc in de vijf lagen met benen van de keten, sinds herstelronde 5 cargo in de testlaag en de kwalificatie, sinds herstelronde 6 browser, docker, schone-checkout en de node van .nvmrc in de keten-laag, sinds de storm de vorm van ronde.yml heeft de node van .nvmrc in de beproeving, en sinds de WebKit-rijen van desktop-standard.yml webkit in de keten-laag');
  assert.ok(peil.mock.calls.every(c => c.arguments[2] === true), 'zonder het geheugen van een eerdere peiling');
  peil.mock.mockImplementation(() => ({ er: true }));
  for (const laag of slot.LAGEN) assert.deepEqual(slot.laagMist(laag), [], laag.id);
});

test('de Slotsuite: een harde laag zonder wat hij eist, draait niets, en de ronde is niet groen', async () => {
  const slot = require('../scripts/slotsuite');
  // Zonder deze grendel zou suite() hieronder op de vorige code de hele ronde draaien.
  assert.equal(typeof slot.laagMist, 'function', 'de Slotsuite kijkt niet na wat een laag eist');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-eist-'));
  const rapport = path.join(WORTEL, 'RAPPORT-SLOTSUITE.md');
  const voor = fs.readFileSync(rapport, 'utf8');
  try {
    const merk = path.join(map, 'gedraaid');
    const laag = eist => ({ id: 'proef', naam: 'PROEF', hard: true, eist, stappen: [['merk',
      [process.execPath, ['-e', 'require("fs").writeFileSync(' + JSON.stringify(merk) + ', "x")']]]] });
    assert.equal(await suiteFixture(slot, { lagen: [laag(['gitref:origin/rtg-bestaat-hier-nergens'])], rapport: false }), 1, 'de ronde is niet groen');
    assert.equal(fs.existsSync(merk), false, 'en van de laag draait niets');
    assert.equal(await suiteFixture(slot, { lagen: [laag(['gitref:HEAD'])], rapport: false }), 0);
    assert.equal(fs.existsSync(merk), true, 'met de voorziening draait de laag gewoon');
    assert.equal(fs.readFileSync(rapport, 'utf8'), voor, 'het rapport bleef zoals het was');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* DE MAP VAN DE RONDE (herstelronde 6). /tmp/rtg-slotsuite-<pid>-<ts> bleef na
   elke ronde staan, met wat de lagen erin schreven; deze toetsen lieten er per
   run een achter. Nu gaat hij weg, behalve na een gezakte laag, en dan zeggen
   het rapport en het slotoordeel waar hij staat. */
test('de Slotsuite: de map van de ronde gaat weg, en blijft alleen na een gezakte laag staan, met de plek in het rapport', async () => {
  const slot = require('../scripts/slotsuite');
  assert.equal(typeof slot.RONDE, 'string', 'de Slotsuite zegt niet welke map van deze ronde is');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-map-'));
  const rapport = path.join(map, 'RAPPORT.md');
  const journaal = path.join(slot.RONDE, 'journaal');
  const laag = code => ({ id: 'proef', naam: 'PROEF', hard: true, stappen: [['schrijf', [process.execPath, ['-e',
    'const fs = require("fs"); fs.mkdirSync(' + JSON.stringify(slot.RONDE) + ', { recursive: true }); fs.writeFileSync(' +
    JSON.stringify(journaal) + ', "x"); process.exit(' + code + ')']]]] });
  const log = console.log;
  try {
    assert.equal(await suiteFixture(slot, { lagen: [laag(0)], rapport }), 0);
    assert.equal(fs.existsSync(slot.RONDE), false, 'na een ronde die staat, is de map weg');
    assert.doesNotMatch(fs.readFileSync(rapport, 'utf8'), /blijft staan/);
    let uit = '';
    console.log = (...a) => { uit += a.join(' ') + '\n'; };
    const code = await suiteFixture(slot, { lagen: [laag(1)], rapport });
    console.log = log;
    assert.equal(code, 1);
    assert.equal(fs.readFileSync(journaal, 'utf8'), 'x', 'na een gezakte laag blijft de map staan, met wat de laag schreef');
    assert.ok(fs.readFileSync(rapport, 'utf8').includes('`' + slot.RONDE + '`'), 'het rapport zegt waar');
    assert.ok(uit.includes('rondemap      : ' + slot.RONDE), 'het slotoordeel ook: ' + uit);
    assert.equal(await suiteFixture(slot, { lagen: [laag(0)], rapport: false }), 0);
    assert.equal(fs.existsSync(slot.RONDE), false);
  } finally {
    console.log = log;
    fs.rmSync(map, { recursive: true, force: true });
    fs.rmSync(slot.RONDE, { recursive: true, force: true });
  }
});

/* HET RAPPORT EN DE NETHEID VAN DE SLOTSUITE (proefdraai van de Slotsuite,
   21 december 2026). Vier dingen die een volle ronde liet zien en die geen
   toets had. (a) Een laag waarvan een eis hier ontbrak, heette in het rapport
   GEZAKT: rood en ongemeten waren in de tabel niet uit elkaar te houden. (b)
   De dekking draaide zonder de lagen die haar invoer schrijven, en zakte dan
   op haar eigen invoer, met een veranderbereik over 74 bestanden. (c) De
   staart van een gezakt been was de lcov-tabel; de not ok-regels stonden
   nergens meer, en een diagnose vroeg een herhaling van twintig minuten. (d)
   De Beproeving herschreef BEPROEVING.json en LAATSTE_METING.json en het
   rapport belandde in de boom: een volgende laag of ronde die een schone
   checkout eist, zakte op de suite zelf. */
const lees = (slot, map) => {
  const t = fs.readFileSync(map, 'utf8');
  return { tekst: t, blok: JSON.parse(t.match(/```json\s*([\s\S]*?)```\s*$/)[1]) };
};
/* Alleen console.log en console.error: process.stdout.write is ook de weg van
   de testdraaier, en die slikte dan de uitslag van een eerdere toets in. */
async function stil(fn) {
  const log = console.log, fout = console.error;
  let uit = '';
  console.log = (...a) => { uit += a.join(' ') + '\n'; };
  console.error = (...a) => { uit += a.join(' ') + '\n'; };
  try { return { code: await fn(), uit: uit.replace(/\x1b\[[0-9;]*m/g, '') }; } finally {
    console.log = log; console.error = fout;
  }
}

test('de Slotsuite: een laag zonder wat hij eist, heet NIET GEDRAAID met de reden, en de ronde is toch niet groen', async () => {
  const slot = require('../scripts/slotsuite');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-ongedraaid-'));
  const rapport = path.join(map, 'RAPPORT.md');
  const laag = (id, extra, js) => Object.assign({ id, naam: id.toUpperCase(), hard: true, stappen: [['stap', [process.execPath, ['-e', js || '']]]] }, extra);
  const nergens = { eist: ['gitref:origin/rtg-bestaat-hier-nergens'] };
  try {
    let r = await stil(() => suiteFixture(slot, { lagen: [laag('goed'), laag('mist', nergens)], rapport }));
    assert.equal(r.code, 1, 'een harde laag die niet draaide, is geen geslaagde laag');
    let { tekst, blok } = lees(slot, rapport);
    assert.match(tekst, /^\| MIST \| NIET GEDRAAID \| - \| ontbreekt: origin\/rtg-bestaat-hier-nergens bestaat hier niet/m);
    assert.match(tekst, /^\| GOED \| staat \|/m);
    assert.doesNotMatch(tekst, /GEZAKT/, 'er zakte niets: ' + tekst);
    assert.match(tekst, /\*\*NIET GROEN\*\* -- 1 harde laag draaide niet: MIST\./);
    assert.deepEqual([blok.gezakt, blok.nietGedraaid], [0, 1]);
    assert.match(r.uit, /NIET GEDRAAID {2}de laag eist wat hier ontbreekt/);
    assert.doesNotMatch(r.uit, /GEZAKT/);
    assert.match(r.uit, /OORDEEL {7}: NIET GROEN -- 1 LAAG\/LAGEN NIET GEDRAAID/);
    /* Ook zonder gezakte laag blijft de map van de ronde staan, en het rapport zegt waar (naherstel 1, tegenkeuring P6f). */
    assert.ok(tekst.includes('De map van deze ronde blijft staan, met wat de lagen daar schreven: `' + slot.RONDE + '`.'), tekst);
    assert.ok(r.uit.includes('rondemap      : ' + slot.RONDE), r.uit);
    /* Naast een gezakte laag: het oordeel noemt ze allebei. */
    r = await stil(() => suiteFixture(slot, { lagen: [laag('zakt', {}, 'process.exit(3)'), laag('mist', nergens)], rapport }));
    assert.equal(r.code, 1);
    ({ tekst, blok } = lees(slot, rapport));
    assert.match(tekst, /\*\*GEZAKT\*\* -- 1 laag\(en\) staan niet\./);
    assert.deepEqual([blok.gezakt, blok.nietGedraaid], [1, 0]);
    assert.doesNotMatch(tekst, /^\| MIST \|/m, 'na een harde fout wordt geen volgende laag onderzocht');
    assert.match(r.uit, /OORDEEL {7}: 1 LAAG\/LAGEN GEZAKT/);
    /* Een zachte laag die niet draaide, maakt de ronde niet rood. */
    r = await stil(() => suiteFixture(slot, { lagen: [laag('goed'), laag('zacht', Object.assign({ hard: false }, nergens))], rapport }));
    assert.equal(r.code, 0);
    assert.match(lees(slot, rapport).tekst, /^\| ZACHT \| NIET GEDRAAID \|/m);
  } finally {
    fs.rmSync(map, { recursive: true, force: true });
    fs.rmSync(slot.RONDE, { recursive: true, force: true });
  }
});

/* EEN RONDE WAARIN GEEN LAAG DRAAIDE (slotherstel, tegenkeuring 3,
   eerlijkheid). Het rapport landt in de map van de ronde, en die map maakte
   alleen een laag die draaide. Met --alleen=keten op een machine zonder de
   voorzieningen drukte de Slotsuite NIET GEDRAAID af en viel ze daarna in
   schrijfRapport om op ENOENT: rood (exit 1), maar zonder rapport, en de reden
   stond alleen op het scherm. Hier de eigen plek van het rapport, en geen pad
   dat de toets zelf klaarzet. */
test('de Slotsuite: een ronde waarin geen laag draaide, schrijft toch haar rapport, met NIET GEDRAAID en exit 1', async () => {
  const slot = require('../scripts/slotsuite');
  const rapport = path.join(slot.RONDE, 'RAPPORT-SLOTSUITE.md');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-geenlaag-'));
  const laag = { id: 'mist', naam: 'MIST', hard: true, eist: ['gitref:origin/rtg-bestaat-hier-nergens'],
    stappen: [['stap', [process.execPath, ['-e', '']]]] };
  fs.rmSync(slot.RONDE, { recursive: true, force: true });
  try {
    const r = await stil(() => suiteFixture(slot, { lagen: [laag] }));
    assert.equal(r.code, 1, 'een harde laag die niet draaide, is geen geslaagde laag: ' + r.uit);
    assert.match(r.uit, /NIET GEDRAAID {2}de laag eist wat hier ontbreekt/);
    assert.equal(fs.existsSync(rapport), true, 'het rapport staat in de map van de ronde, ook als geen laag die map maakte');
    const { tekst, blok } = lees(slot, rapport);
    assert.match(tekst, /^\| MIST \| NIET GEDRAAID \| - \| ontbreekt: origin\/rtg-bestaat-hier-nergens bestaat hier niet/m);
    assert.match(tekst, /\*\*NIET GROEN\*\* -- 1 harde laag draaide niet: MIST\./);
    assert.deepEqual([blok.gezakt, blok.nietGedraaid], [0, 1]);
    assert.ok(r.uit.includes('rapport       : ' + rapport), r.uit);
    assert.match(r.uit, /OORDEEL {7}: NIET GROEN -- 1 LAAG\/LAGEN NIET GEDRAAID/);
    /* En een eigen pad in een map die er nog niet is: de map van HET RAPPORT, niet die van de ronde. */
    const elders = path.join(map, 'diep', 'dieper', 'RAPPORT.md');
    assert.equal((await stil(() => suiteFixture(slot, { lagen: [laag], rapport: elders }))).code, 1);
    assert.match(lees(slot, elders).tekst, /^\| MIST \| NIET GEDRAAID \|/m);
    assert.equal(fs.existsSync(slot.RONDE), false, 'en dan maakt het rapport de map van de ronde niet');
  } finally {
    fs.rmSync(map, { recursive: true, force: true });
    fs.rmSync(slot.RONDE, { recursive: true, force: true });
  }
});

test('de Slotsuite: de dekking volgt uit de lagen die haar invoer schrijven, en draait niet als een daarvan niet draaide', async () => {
  const slot = require('../scripts/slotsuite');
  /* Afgeleid, niet overgeschreven: een laag volgt uit een eerdere laag als een
     pad van de ronde dat hij leest (een argument of een waarde in zijn
     omgeving), in een stap van die laag voorkomt. */
  const R = slot.RONDE + '/';
  const tekst = st => [...(st[1][1] || []), ...Object.values(st[1][2] || {}), st[1][3] || ''].join('\n').split(R).join('');
  const leest = l => new Set((l.stappen || []).flatMap(st => [...(st[1][1] || []), ...Object.values(st[1][2] || {})])
    .filter(v => typeof v === 'string' && v.startsWith(R)).map(v => v.slice(R.length)));
  slot.LAGEN.forEach((l, i) => {
    const uit = slot.LAGEN.slice(0, i).filter(k => [...leest(l)].some(p => (k.stappen || []).some(st => tekst(st).includes(p)))).map(k => k.id);
    assert.deepEqual(l.volgtUit || [], uit, l.id);
  });
  assert.deepEqual(slot.LAGEN.find(l => l.id === 'dekking').volgtUit, ['tests', 'postgres', 'schermen']);
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-volgt-'));
  const rapport = path.join(map, 'RAPPORT.md');
  const merk = path.join(map, 'dekking-draaide');
  const laag = (id, extra, js) => Object.assign({ id, naam: id.toUpperCase(), hard: true, stappen: [['stap', [process.execPath, ['-e', js || '']]]] }, extra);
  const dekking = laag('dekking', { volgtUit: ['tests', 'schermen'] }, 'require("fs").writeFileSync(' + JSON.stringify(merk) + ', "x")');
  try {
    let r = await stil(() => suiteFixture(slot, { lagen: [laag('tests', { eist: ['gitref:origin/rtg-bestaat-hier-nergens'] }), laag('schermen'), dekking], rapport }));
    assert.equal(r.code, 1);
    assert.equal(fs.existsSync(merk), false, 'de dekking draaide zonder haar invoer');
    const t = lees(slot, rapport).tekst;
    assert.match(t, /^\| DEKKING \| NIET GEDRAAID \| - \| volgt uit tests en schermen, en tests draaide deze ronde niet \|$/m);
    assert.match(r.uit, /NIET GEDRAAID {2}de laag volgt uit tests en schermen, en tests draaide deze ronde niet/);
    assert.deepEqual(lees(slot, rapport).blok.nietGedraaid, 2);
    /* Ook een laag die niet gevraagd is, of een waarvan de diensten niet
       starten, heeft niet gedraaid. */
    const nep = nepDocker({});
    try {
      r = await stil(() => suiteFixture(slot, { lagen: [laag('schermen', { diensten: PROEFDIENSTEN() }), dekking], rapport,
        diensten: { docker: nep.docker, bezet: () => true } }));
    } finally { fs.rmSync(nep.map, { recursive: true, force: true }); }
    assert.equal(r.code, 1);
    assert.equal(fs.existsSync(merk), false);
    assert.doesNotMatch(lees(slot, rapport).tekst, /^\| DEKKING \|/m, 'harde dienstenfout stopt verdere uitvoering');
    /* Een laag die draaide en zakte, heeft wel gedraaid: dan meet de dekking
       wat er is, en zakt ze op haar eigen invoer als die er niet is. */
    r = await stil(() => suiteFixture(slot, { lagen: [laag('tests', {}, 'process.exit(1)'), laag('schermen'), dekking], rapport }));
    assert.equal(r.code, 1);
    assert.equal(fs.existsSync(merk), false, 'een harde fout stopt ook de afgeleide laag');
  } finally {
    fs.rmSync(map, { recursive: true, force: true });
    fs.rmSync(slot.RONDE, { recursive: true, force: true });
  }
});


test('de Slotsuite: de hele uitvoer van elke stap blijft in de map van de ronde, en het rapport toont de not ok-regels en de staart', async () => {
  const slot = require('../scripts/slotsuite');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-uitvoer-'));
  const rapport = path.join(map, 'RAPPORT.md');
  const regels = ['TAP version 13', 'ok 1 - goed', 'not ok 2 - de eerste zakker', '  ---', '  error: "fout een"', '  ...',
    '# Subtest: binnen', '    not ok 1 - de tweede zakker, ingesprongen'].concat(Array.from({ length: 60 }, (_, i) => '# lcov-regel ' + i));
  const zakker = 'process.stdout.write(' + JSON.stringify(regels.join('\n') + '\n') + '); process.exit(1)';
  const lagen = [{ id: 'proef', naam: 'PROEF', hard: true, stappen: [
    ['scherf 1/4', [process.execPath, ['-e', zakker]]],
    ['goed', [process.execPath, ['-e', 'console.log("alles goed"); console.error("op stderr")']]]] }];
  try {
    const r = await stil(() => suiteFixture(slot, { lagen, rapport }));
    assert.equal(r.code, 1);
    const log1 = path.join(slot.RONDE, 'uitvoer', 'proef', '01-scherf-1-4.log');
    const log2 = path.join(slot.RONDE, 'uitvoer', 'proef', '02-goed.log');
    assert.equal(fs.readFileSync(log1, 'utf8'), regels.join('\n') + '\n', 'de hele uitvoer van de gezakte stap');
    assert.equal(fs.existsSync(log2), false, 'de stap na een fout draait niet');
    const t = fs.readFileSync(rapport, 'utf8');
    const deel = t.slice(t.indexOf('## Wat zakte'));
    assert.ok(t.includes('## Wat zakte'), t);
    assert.ok(deel.includes('### PROEF -- scherf 1/4 (exit 1)'), deel);
    assert.ok(deel.includes('`' + log1 + '`'), 'het rapport zegt waar de hele uitvoer staat');
    assert.ok(deel.includes('not ok 2 - de eerste zakker'), deel);
    assert.ok(deel.includes('not ok 1 - de tweede zakker, ingesprongen'), deel);
    assert.ok(deel.includes('# lcov-regel 59'), 'en de staart');
    assert.ok(!deel.includes('# lcov-regel 40\n'), 'maar niet de hele uitvoer');
    assert.ok(!deel.includes('### PROEF -- goed'), 'een stap die staat, hoort er niet in');
    assert.match(r.uit, /not ok 2 - de eerste zakker/, 'de console toont de not ok-regels ook');
    assert.ok(r.uit.includes(log1), 'en waar de uitvoer staat');
  } finally {
    fs.rmSync(map, { recursive: true, force: true });
    fs.rmSync(slot.RONDE, { recursive: true, force: true });
  }
});


test('de Slotsuite bewaart gewijzigde bron en stopt zonder haar automatisch terug te zetten', async () => {
  const slot = require('../scripts/slotsuite');
  const C = require('../scripts/ci-lokaal');
  /* Elke laag met stappen bewaakt de boom; de bouw niet, want die schrijft het
     bouwsel met opzet ("commit het mee"), en de keuring draait in dit proces. */
  assert.deepEqual(slot.LAGEN.filter(l => l.boomwacht).map(l => l.id), slot.LAGEN.filter(l => l.stappen).map(l => l.id));
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-boom-'));
  const geheugen = path.join(WORTEL, 'RAPPORT-SLOTSUITE.md');
  const voor = fs.readFileSync(geheugen, 'utf8');
  const git = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8', env: Object.assign({}, process.env,
    { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }) });
  const merk = path.join(repo, '..', path.basename(repo) + '-schoon-gezien');
  try {
    git('init', '-q');
    fs.writeFileSync(path.join(repo, 'LAATSTE_METING.json'), '{"oud":1}\n');
    fs.writeFileSync(path.join(repo, 'WEG.json'), '{}\n');
    fs.writeFileSync(path.join(repo, '.gitignore'), 'genegeerd/\n');
    git('add', '.');
    git('commit', '-q', '-m', 'basis');
    const js = 'const fs = require("fs"), p = require("path"), r = ' + JSON.stringify(repo) + ';' +
      'fs.writeFileSync(p.join(r, "LAATSTE_METING.json"), "{\\"nieuw\\":1}\\n"); fs.rmSync(p.join(r, "WEG.json"));' +
      'fs.writeFileSync(p.join(r, "NIEUW.txt"), "n"); fs.mkdirSync(p.join(r, "genegeerd"), { recursive: true }); fs.writeFileSync(p.join(r, "genegeerd", "x"), "g")';
    const peil = (naam, gat, vers) => /^schone-/.test(naam) ? C.voorzieningStaat(naam, gat, vers, repo) : { er: true };
    const lagen = [
      { id: 'schrijver', naam: 'SCHRIJVER', hard: true, boomwacht: true, stappen: [['schrijf', [process.execPath, ['-e', js]]]] },
      { id: 'schoon', naam: 'SCHOON', hard: true, boomwacht: true, eist: ['schone-checkout'], stappen: [['merk',
        [process.execPath, ['-e', 'require("fs").writeFileSync(' + JSON.stringify(merk) + ', "x")']]]] }];
    const r = await stil(() => suiteFixture(slot, { lagen, peil, boom: repo }));
    assert.equal(r.code, 1, r.uit);
    assert.notEqual(git('status', '--porcelain').stdout, '');
    assert.equal(fs.existsSync(merk), false, 'de volgende laag draait niet');
    assert.equal(fs.readFileSync(path.join(repo, 'LAATSTE_METING.json'), 'utf8'), '{"nieuw":1}\n');
    assert.equal(fs.readFileSync(path.join(repo, 'NIEUW.txt'), 'utf8'), 'n');
    assert.equal(fs.existsSync(path.join(repo, 'WEG.json')), false);
    assert.equal(fs.readFileSync(path.join(repo, 'genegeerd', 'x'), 'utf8'), 'g');
    assert.equal(fs.readFileSync(geheugen, 'utf8'), voor);
    fs.writeFileSync(path.join(repo, 'LAATSTE_METING.json'), '{"eigen":1}\n');
    await assert.rejects(suiteFixture(slot, { lagen, boom: repo, rapport: false }), /Kandidaat is niet schoon/);
    assert.equal(fs.readFileSync(path.join(repo, 'LAATSTE_METING.json'), 'utf8'), '{"eigen":1}\n');
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
    fs.rmSync(merk, { force: true });
    fs.rmSync(slot.RONDE, { recursive: true, force: true });
  }
});


/* EEN BOUW DIE ZAKT, STAAT IN 'WAT ZAKTE' (naherstel 1, tegenkeuring P6e).
   De bouwlaag heeft een eigen pad in verloop(); dat hij in de lijst van wat
   zakte komt, met zijn uitvoer, droeg geen toets. */
test('de Slotsuite: een bouw die zakt, staat in Wat zakte met zijn uitvoer', async () => {
  const slot = require('../scripts/slotsuite');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-bouw-'));
  const rapport = path.join(map, 'RAPPORT.md');
  const lagen = [{ id: 'bouw', naam: 'DE BOUW', hard: true, bouw: [process.execPath, ['-e', 'console.log("de bouwfout"); process.exit(2)']] }];
  try {
    const r = await stil(() => suiteFixture(slot, { lagen, rapport }));
    assert.equal(r.code, 1, r.uit);
    const t = fs.readFileSync(rapport, 'utf8');
    const deel = t.slice(t.indexOf('## Wat zakte'));
    assert.ok(t.includes('## Wat zakte'), t);
    assert.ok(deel.includes('### DE BOUW -- bundels en hashes (exit 2)'), deel);
    assert.ok(deel.includes('de bouwfout'), deel);
    assert.match(t, /^\| DE BOUW \| GEZAKT \| [^|]+ \| de bouw zelf zakte \|$/m);
  } finally {
    fs.rmSync(map, { recursive: true, force: true });
    fs.rmSync(slot.RONDE, { recursive: true, force: true });
  }
});


/* EEN SMALLE RONDE IS GEEN VOLLE RONDE (naherstel 1, tegenkeuring). Met
   --snel of --alleen slaat de Slotsuite harde lagen over, en dan zei het
   oordeel toch "ALLES STAAT -- elke laag is doorlopen zonder breuk". De
   exitcode blijft 0 voor wie bewust versmalt, maar het oordeel noemt de
   harde lagen die niet doorlopen zijn. ALLEEN en SNEL komen bij het laden uit
   de opdrachtregel, dus een kindproces. */
test('de Slotsuite met --alleen: het oordeel noemt de harde lagen die niet doorlopen zijn', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-alleen-'));
  const rapport = path.join(map, 'RAPPORT.md');
  const f = kleineBron();
  const js = 'process.argv.splice(1, process.argv.length, "-", "--alleen=goed");' +
    ' const s = require(' + JSON.stringify(path.join(__dirname, '..', 'scripts', 'slotsuite.js')) + ');' +
    ' const laag = (id, hard) => ({ id, naam: id.toUpperCase(), hard, stappen: [["stap", [process.execPath, ["-e", ""]]]] });' +
    ' s.suite({ boom:' + JSON.stringify(f.root) + ',hostslot:' + JSON.stringify(path.join(map, 'host.lock')) + ',bronpoort: async root=>({kandidaat:require(' + JSON.stringify(require.resolve('../scripts/lib/pr-voorbereiding')) + ').kandidaat(root)}), lagen: [laag("goed", true), laag("ander", true), laag("zacht", false)], rapport: ' + JSON.stringify(rapport) + ' })' +
    '.then(c => { require("fs").rmSync(s.RONDE, { recursive: true, force: true }); process.exit(c); });';
  try {
    const r = spawnSync(process.execPath, ['-e', js], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 120000 });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const t = fs.readFileSync(rapport, 'utf8');
    assert.doesNotMatch(t, /elke laag is doorlopen/);
    assert.ok(t.includes('**STAAT VOOR DE GEVRAAGDE LAGEN** -- 1 harde laag niet doorlopen (--snel of --alleen): ANDER. Dat is geen volle ronde.'), t);
    assert.match(r.stdout.replace(/\x1b\[[0-9;]*m/g, ''), /OORDEEL {7}: STAAT VOOR DE GEVRAAGDE LAGEN -- 1 HARDE LAAG\/LAGEN OVERGESLAGEN/);
  } finally { f.weg(); fs.rmSync(map, { recursive: true, force: true }); }
  /* En de kop zegt het ook (naherstel 2, tegenkeuring): wie alleen de
     exitcode leest, las daar "0 = alles staat" voor een ronde zonder keten,
     kwalificatie of dekking. */
  const kop = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'slotsuite.js'), 'utf8').split("'use strict'")[0].replace(/\s+/g, ' ');
  assert.doesNotMatch(kop, /Exitcode 0 = alles staat/);
  assert.match(kop, /Exitcode 0 = elke gevraagde laag staat; met --snel of --alleen is dat geen volle ronde/);
});


/* EEN BOOM DIE NIET TE LEZEN IS, IS GEEN SCHONE BOOM (naherstel 1,
   tegenkeuring P6i). Is git status hier niet te lezen (een git zonder
   safe.directory, een werkboom zonder git), dan weet niemand wat de laag in
   de boom schreef: de laag zakt, met die reden. Daar zakte geen toets op. */
test('de Slotsuite: een laag met boomwacht in een boom die git niet kan lezen, zakt met de reden', async () => {
  const slot = require('../scripts/slotsuite');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-zondergit-'));
  const lagen = [{ id: 'schrijver', naam: 'SCHRIJVER', hard: true, boomwacht: true, stappen: [['schrijf',
    [process.execPath, ['-e', 'require("fs").writeFileSync(' + JSON.stringify(path.join(map, 'x.txt')) + ', "x")']]]] }];
  try {
    await assert.rejects(suiteFixture(slot, { lagen, boom: map, rapport: false }), /git status|not a git repository/);
    assert.equal(fs.existsSync(path.join(map, 'x.txt')), false);
  } finally {
    fs.rmSync(map, { recursive: true, force: true });
    fs.rmSync(slot.RONDE, { recursive: true, force: true });
  }
});


/* EEN TWEEDE RONDE IN HETZELFDE PROCES BEGINT LEEG (tegenkeuring D3 ronde 1).
   RONDE is er een per proces: de lagen dragen hun paden onder RONDE al bij het
   laden. Na een gezakte laag blijft de map staan, en een tweede suite() in
   hetzelfde proces (de toetsen doen dat) zag dan wat de eerste schreef. De
   testdraaier VOEGT toe aan zijn duurregister, en de toets-routekaart las een
   toets die in de tweede ronde niet draaide als gedraaid. Nu begint elke
   aanroep met een lege map. Staat er nog een bouwsel opzij (een eerdere ronde
   viel om voor het terug was), dan weigert hij, en blijft dat staan. */
test('de Slotsuite: een tweede ronde in hetzelfde proces ziet niets van de eerste, en laat een bouwsel of motor die opzij staat staan', async () => {
  const slot = require('../scripts/slotsuite');
  const spoor = path.join(slot.RONDE, 'spoor');
  const laag = js => ({ id: 'proef', naam: 'PROEF', hard: true, stappen: [['stap', [process.execPath, ['-e', js]]]] });
  const schrijf = 'const fs = require("fs"); fs.mkdirSync(' + JSON.stringify(slot.RONDE) + ', { recursive: true }); fs.appendFileSync(' +
    JSON.stringify(spoor) + ', "x"); process.exit(1)';
  const leeg = 'process.exit(require("fs").existsSync(' + JSON.stringify(spoor) + ') ? 1 : 0)';
  const log = console.log, fout = console.error;
  try {
    console.log = () => {};
    console.error = () => {};
    assert.equal(await suiteFixture(slot, { lagen: [laag(schrijf)], rapport: false }), 1);
    assert.equal(fs.readFileSync(spoor, 'utf8'), 'x', 'de opzet: na een gezakte laag blijft de map staan');
    assert.equal(await suiteFixture(slot, { lagen: [laag(leeg)], rapport: false }), 0, 'de tweede ronde zag wat de eerste schreef');
    /* Een bouwsel dat nog opzij staat, gaat niet weg met de map. */
    const opzij = path.join(slot.RONDE, 'bouwsel', 'van-de-bouw');
    fs.mkdirSync(opzij, { recursive: true });
    fs.writeFileSync(path.join(opzij, 'bundel.js'), 'x');
    assert.equal(await suiteFixture(slot, { lagen: [laag('process.exit(0)')], rapport: false }), 1, 'met een bouwsel opzij begint geen ronde');
    assert.equal(fs.readFileSync(path.join(opzij, 'bundel.js'), 'utf8'), 'x', 'en het bouwsel staat er nog');
    /* Net zo met de map motor/target die opzij staat (tegenkeuring D3 ronde 2,
       mutant SS1): c89f726a beloofde het voor bouwsel en motor, en alleen het
       bouwsel had een toets. */
    fs.rmSync(path.join(slot.RONDE, 'bouwsel'), { recursive: true, force: true });
    const motor = path.join(slot.RONDE, 'motor', 'van-de-bouw');
    fs.mkdirSync(motor, { recursive: true });
    fs.writeFileSync(path.join(motor, 'rtg-motor'), 'x');
    assert.equal(await suiteFixture(slot, { lagen: [laag('process.exit(0)')], rapport: false }), 1, 'met een motor opzij begint geen ronde');
    assert.equal(fs.readFileSync(path.join(motor, 'rtg-motor'), 'utf8'), 'x', 'en de motor staat er nog');
  } finally {
    console.log = log;
    console.error = fout;
    fs.rmSync(slot.RONDE, { recursive: true, force: true });
  }
});

/* EN WAT EEN LAAG BUITEN DE REPOSITORY SCHRIJFT, STAAT IN DIE MAP (tegenkeuring
   ronde 9). De toets-routekaart ging naar een zusterbestand van de ronde
   (RONDE + '-toetsroutes.json'): het rapport noemde na een gezakte laag alleen
   de map, en het bestand bleef ongenoemd staan. Elk pad van een stap dat met
   de naam van de ronde begint, is nu de map zelf of ligt erin. */
test('de Slotsuite: wat een laag onder de naam van de ronde schrijft, ligt in de map van de ronde', () => {
  const slot = require('../scripts/slotsuite');
  const naast = [];
  for (const laag of slot.LAGEN) for (const [naam, [, args, env, werkmap]] of laag.stappen || [])
    for (const v of [...(args || []), ...Object.values(env || {}), werkmap || ''])
      if (typeof v === 'string' && v.split(slot.RONDE).slice(1).some(rest => rest !== '' && !rest.startsWith(path.sep) && !rest.startsWith('"')))
        naast.push(laag.id + ' ' + naam + ': ' + v);
  assert.deepEqual(naast, []);
});

/* DE HAKEN VAN npm (herstelronde 5). In ci.yml draait elk been `npm run
   test:deel -- ...`, en npm draait daarvoor pretest:deel: `npm run
   motor:build`, dus cargo. Elk been van de keten bouwt zo de Rust-motor van
   HEAD en zakt als die niet bouwt. De Slotsuite las het been als `node
   scripts/test-runner.js ...` en noemde het toch gelijkAan de keten: hier
   bouwde niets de motor, en de benen lazen wat er toevallig in motor/target
   stond (een mutant met compile_error! bleef zo groen). Nu speelt het been
   zijn haak mee, en eist de laag cargo; de kwalificatie ook, want npm test in
   de afbouw heeft dezelfde haak. */
test('de Slotsuite: elk been van de testlaag speelt de haak van npm mee, en de laag eist cargo', () => {
  const lagen = lagenVanEenProces();
  const laag = lagen.find(l => l.id === 'tests');
  const scripts = JSON.parse(fs.readFileSync(path.join(WORTEL, 'package.json'), 'utf8')).scripts;
  const ci = require('../scripts/lib/werkstroom').poortenVan('ci.yml', fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8'));
  const benen = laag.stappen.filter(s => s[2] && s[2].keten && s[2].keten.doel === 'scripts/test-runner.js');
  assert.ok(benen.length >= 3, 'de benen van de testlaag');
  for (const b of benen) {
    const rij = ci.find(g => g.regel === b[2].keten.regel && g.doel === 'scripts/test-runner.js');
    const naam = /^npm run (\S+)/.exec(rij.opdracht)[1];
    assert.ok(scripts['pre' + naam], 'in de keten draait ' + naam + ' met een haak');
    assert.deepEqual(b[1][5], { voor: ['pre' + naam], na: [] }, b[0] + ' speelt de haak van npm niet mee');
  }
  assert.ok(laag.eist.includes(RUST_EIS), 'de testlaag eist de cargo van de haak');
  assert.ok(lagen.find(l => l.id === 'kwalificatie').eist.includes(RUST_EIS), 'de kwalificatie eist hem voor npm test in de afbouw');
});

test('de Slotsuite: een stap draait eerst zijn voorhaak en na een geslaagde stap zijn nahaak, en een gezakte voorhaak stopt de stap', async () => {
  const slot = require('../scripts/slotsuite');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-haken-'));
  try {
    const log = path.join(map, 'log');
    const schrijf = w => 'node -e "require(\'fs\').appendFileSync(\'log\', \'' + w + ' \')"';
    fs.writeFileSync(path.join(map, 'package.json'), JSON.stringify({ name: 'proef', private: true, scripts: {
      prehaak: schrijf('voor'), posthaak: schrijf('na'), prezakt: 'node -e "process.exit(3)"' } }));
    const been = (haken, code) => ['been', [process.execPath, ['-e', 'require("fs").appendFileSync("log", "been "); process.exit(' + (code || 0) + ')'],
      {}, map, undefined, haken]];
    const laag = (haken, code) => ({ id: 'proef', naam: 'PROEF', hard: true, stappen: [been(haken, code)] });
    assert.equal(await suiteFixture(slot, { lagen: [laag({ voor: ['prehaak'], na: ['posthaak'] })], rapport: false }), 0);
    assert.equal(fs.readFileSync(log, 'utf8'), 'voor been na ', 'npm draait de haken voor en na het script');
    fs.rmSync(log);
    assert.equal(await suiteFixture(slot, { lagen: [laag({ voor: ['prehaak'], na: ['posthaak'] }, 1)], rapport: false }), 1);
    assert.equal(fs.readFileSync(log, 'utf8'), 'voor been ', 'na een gezakt script draait npm de nahaak niet');
    fs.rmSync(log);
    assert.equal(await suiteFixture(slot, { lagen: [laag({ voor: ['prezakt'], na: [] })], rapport: false }), 1, 'een gezakte voorhaak laat het been zakken');
    assert.equal(fs.existsSync(log), false, 'en het been draait dan niet');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

test('de Slotsuite: een laag met benen van de keten ziet geen motor van een eerdere bouw, en daarna staat hij er weer', async () => {
  const slot = require('../scripts/slotsuite');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-motor-'));
  try {
    const motor = path.join(map, 'target');
    fs.mkdirSync(path.join(motor, 'release'), { recursive: true });
    fs.writeFileSync(path.join(motor, 'release', 'rtg-motor'), 'oud');
    const ziet = (naam, bouw) => [process.execPath, ['-e', 'const fs = require("fs"); const p = ' + JSON.stringify(path.join(motor, 'release', 'rtg-motor')) + ';' +
      'fs.writeFileSync(' + JSON.stringify(path.join(map, naam)) + ', JSON.stringify(fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null));' +
      (bouw ? 'fs.mkdirSync(require("path").dirname(p), { recursive: true }); fs.writeFileSync(p, "vers");' : '')]];
    const merk = { keten: { werkstroom: 'ci.yml', regel: 1, doel: 'scripts/check.js' } };
    const lagen = [{ id: 'keten', naam: 'KETEN', hard: true, stappen: [['een', ziet('een.json', true), merk], ['twee', ziet('twee.json'), merk]] },
      { id: 'eigen', naam: 'EIGEN', hard: true, stappen: [['drie', ziet('drie.json')]] }];
    assert.equal(await suiteFixture(slot, { lagen, rapport: false, motor, bouwsel: path.join(map, 'dist') }), 0);
    const lees = naam => JSON.parse(fs.readFileSync(path.join(map, naam), 'utf8'));
    assert.equal(lees('een.json'), null, 'het eerste been ziet geen motor van voor de ronde');
    assert.equal(lees('twee.json'), 'vers', 'het volgende been ziet wat de haak in deze laag bouwde');
    assert.equal(lees('drie.json'), 'oud', 'een laag zonder merk ziet de eigen bouw');
    assert.equal(fs.readFileSync(path.join(motor, 'release', 'rtg-motor'), 'utf8'), 'oud', 'na de laag staat de eigen bouw er weer');
    const ronden = fs.readdirSync(os.tmpdir()).filter(n => n.startsWith('rtg-slotsuite-' + process.pid + '-'));
    assert.deepEqual(ronden.filter(n => fs.existsSync(path.join(os.tmpdir(), n, 'motor'))), [], 'de motor van de laag blijft niet in de ronde staan');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* HET BOUWSEL IS ER NIET VOOR EEN BEEN VAN DE KETEN (herstelronde 4). De laag
   bouw schrijft public/dist (in .gitignore), en server/middleware/compressie.js
   levert daaruit het verkleinde bestand aan een browser. De jobs van de keten
   bouwen niet. Een laag met een stap die gelijkAan een rij van de keten is,
   draait dus zonder public/dist; wat een stap er zelf in schrijft, ziet de
   volgende stap ook niet (elk been heeft in de keten een eigen checkout); en
   na de laag staat het bouwsel van de bouw er weer, zoals een laag zonder
   merk het ziet. `bouwsel` is er voor de toets: een andere map dan
   public/dist. */
test('de Slotsuite: een been van de keten draait zonder het bouwsel, en daarna staat het er weer', async () => {
  const slot = require('../scripts/slotsuite');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-bouwsel-'));
  try {
    const bouwsel = path.join(map, 'dist');
    fs.mkdirSync(bouwsel);
    fs.writeFileSync(path.join(bouwsel, 'oud.js'), 'van de bouw');
    const ziet = (naam, maak) => [process.execPath, ['-e', 'const fs = require("fs"); fs.writeFileSync(' + JSON.stringify(path.join(map, naam)) +
      ', JSON.stringify(fs.existsSync(' + JSON.stringify(bouwsel) + ') ? fs.readdirSync(' + JSON.stringify(bouwsel) + ') : null));' +
      (maak ? 'fs.mkdirSync(' + JSON.stringify(bouwsel) + ', { recursive: true }); fs.writeFileSync(' + JSON.stringify(path.join(bouwsel, 'nieuw.js')) + ', "x");' : '')]];
    const merk = { keten: { werkstroom: 'ci.yml', regel: 1, doel: 'scripts/check.js' } };
    /* Ook de LAATSTE stap van de laag schrijft in het bouwsel (herstelronde 5):
       wat die schreef, gaat bij terug() weg voordat het bouwsel van de bouw
       terugkomt, en niet pas voor een volgende stap die er niet is. */
    const lagen = [{ id: 'keten', naam: 'KETEN', hard: true, stappen: [['een', ziet('een.json', true), merk], ['twee', ziet('twee.json', true), merk]] },
      { id: 'eigen', naam: 'EIGEN', hard: true, stappen: [['drie', ziet('drie.json')]] }];
    assert.equal(await suiteFixture(slot, { lagen, rapport: false, bouwsel }), 0);
    const lees = naam => JSON.parse(fs.readFileSync(path.join(map, naam), 'utf8'));
    assert.equal(lees('een.json'), null, 'het eerste been ziet geen bouwsel');
    assert.equal(lees('twee.json'), null, 'en het tweede ook niet wat het eerste schreef');
    assert.deepEqual(lees('drie.json'), ['oud.js'], 'een laag zonder merk ziet het bouwsel van de bouw');
    assert.deepEqual(fs.readdirSync(bouwsel), ['oud.js']);
    assert.equal(fs.readFileSync(path.join(bouwsel, 'oud.js'), 'utf8'), 'van de bouw');
    const ronden = fs.readdirSync(os.tmpdir()).filter(n => n.startsWith('rtg-slotsuite-' + process.pid + '-'));
    assert.deepEqual(ronden.filter(n => fs.existsSync(path.join(os.tmpdir(), n, 'bouwsel'))), [],
      'wat een been in het bouwsel schreef, blijft niet in de ronde staan');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* EEN VERSE MAP IS OOK EEN EIS. Een meting die een eerdere ronde in dezelfde
   map liet staan, telt anders mee in het oordeel: een scherm dat sindsdien
   verdween, kan zich daar verbergen. Een laag met `vers` draait dus alleen als
   die map er nog niet is, en zakt anders zonder iets te draaien. */
test('de Slotsuite: een laag die een verse map eist, zakt als die er al is, en draait niets', async () => {
  const slot = require('../scripts/slotsuite');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-vers-'));
  const rapport = path.join(WORTEL, 'RAPPORT-SLOTSUITE.md');
  const voor = fs.readFileSync(rapport, 'utf8');
  try {
    const merk = path.join(map, 'gedraaid');
    const laag = vers => ({ id: 'proef', naam: 'PROEF', hard: true, vers, stappen: [['merk',
      [process.execPath, ['-e', 'require("fs").writeFileSync(' + JSON.stringify(merk) + ', "x")']]]] });
    assert.equal(await suiteFixture(slot, { lagen: [laag([map])], rapport: false }), 1, 'een map die er al is: de ronde zakt');
    assert.equal(fs.existsSync(merk), false, 'en van de laag draait niets');
    assert.match(slot.laagMist(laag([map])).join('\n'), /bestaat al/);
    assert.equal(await suiteFixture(slot, { lagen: [laag([path.join(map, 'nieuw')])], rapport: false }), 0);
    assert.equal(fs.existsSync(merk), true, 'met een verse map draait de laag gewoon');
    assert.equal(fs.readFileSync(rapport, 'utf8'), voor, 'het rapport bleef zoals het was');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* DE TOEGANKELIJKHEID IN DE VORM VAN DE KETEN. In ci.yml meten vier benen van
   de job `a11y` elk hun kwart en velt de job `a11y-oordeel` daarna een keer het
   oordeel over alle delen samen. De Slotsuite draait nu precies dat, en niet
   meer de hele scan die zelf oordeelt. Deze toets leest ci.yml als tekst en
   niet via scripts/lib/werkstroom.js, waar de Slotsuite haar laag mee afleidt:
   een fout in die afleiding mag hier niet meeliften. */
function ciJob(naam) {
  const ci = fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8');
  const begin = ci.indexOf('\n  ' + naam + ':\n') + 1;
  assert.ok(begin > 0, 'de job ' + naam + ' staat in ci.yml');
  const eind = ci.slice(begin).search(/\n  [\w-]+:\n/);
  return ci.slice(begin, eind < 0 ? ci.length : begin + eind + 1);
}

test('de Slotsuite: de toegankelijkheid is de vorm van ci.yml, met de metingen in een verse map van deze ronde', () => {
  const meten = ciJob('a11y');
  const oordelen = ciJob('a11y-oordeel');
  const run = /\n\s+run: (node scripts\/a11y\.js [^\n]+)\n\s+env:\n\s+A11Y_STRICT: '1'\n/.exec(meten);
  const delen = /\n\s+deel: \[([\d, ]+)\]\n/.exec(meten);
  const upload = /\n\s+name: a11ymeting-deel-\$\{\{ matrix\.deel \}\}\n\s+path: a11ymeting\/\n/.test(meten);
  const download = /\n\s+pattern: a11ymeting-deel-\*\n\s+path: a11ymeting\n/.test(oordelen);
  const oordeel = /\n\s+run: (node scripts\/a11y-oordeel\.js [^\n]+)\n/.exec(oordelen);
  assert.ok(run && delen && upload && download && oordeel, 'ci.yml heeft nog de vorm die deze toets leest');
  const benen = delen[1].split(', ');

  const laag = lagenVanEenProces().find(l => l.id === 'a11y');
  assert.equal(laag.hard, true);
  assert.equal((laag.vers || []).length, 1, 'de laag eist een verse map voor de metingen');
  const [map] = laag.vers;
  assert.ok(path.isAbsolute(map) && !map.startsWith(WORTEL + path.sep), 'de metingen staan buiten de repository');
  assert.equal(fs.existsSync(map), false, 'een nieuwe map: er staat nog niets van een eerdere ronde');
  assert.notEqual(lagenVanEenProces().find(l => l.id === 'a11y').vers[0], map, 'elke ronde een eigen map');
  assert.equal(laag.stappen.length, benen.length + 1, 'elk been, en daarna een oordeel');

  /* Terug naar de keten. Een been schrijft in de keten naar a11ymeting/, en de
     download legt elk artefact in a11ymeting/<naam>/; hier schrijft het been
     meteen naar die plek. Het oordeel leest de map van de download. */
  benen.forEach((k, i) => {
    const [, [cmd, args, env]] = laag.stappen[i];
    assert.equal(cmd, process.execPath);
    const plek = path.join(map, 'a11ymeting-deel-' + k) + '/';
    const terug = args.map(a => a.replace(plek, 'a11ymeting/'));
    assert.notDeepEqual(terug, args, 'het been schrijft in de map van zijn eigen artefact');
    assert.equal(['node', ...terug].join(' '), run[1].replace(/\$\{\{ matrix\.deel \}\}/g, k), 'been ' + k);
    assert.deepEqual(env, { A11Y_STRICT: '1' }, 'strikt zoals in ci.yml');
  });
  const [naam, [cmd, args, env]] = laag.stappen[benen.length];
  assert.equal(naam, 'a11y-oordeel');
  assert.equal(cmd, process.execPath);
  assert.ok(args.includes(map), 'het oordeel leest de map waar de benen in schreven');
  assert.equal(['node', ...args.map(a => a === map ? 'a11ymeting' : a)].join(' '), oordeel[1]);
  assert.ok(args.includes('--delen=' + benen.length), '--delen is het aantal benen');
  assert.deepEqual(env, {});
  assert.ok(laag.stappen.every(([, [, a]]) => a[0] !== 'scripts/a11y.js' || a.some(x => x.startsWith('--deel='))),
    'geen scan meer die zelf het oordeel velt');
});

test('de a11y-laag weigert wat hij niet als de keten kan draaien', () => {
  const slot = require('../scripts/slotsuite');
  assert.equal(typeof slot.a11yVanKeten, 'function', 'de Slotsuite leidt haar a11y-laag niet af uit ci.yml');
  const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8');
  const ronde = path.join(os.tmpdir(), 'rtg-a11y-proef');
  assert.deepEqual(slot.a11yVanKeten(bron, ronde).vers, [path.join(ronde, 'a11ymeting')]);
  const vervang = (van, naar) => {
    assert.equal(bron.split(van).length, 2, 'precies een keer in ci.yml: ' + van);
    return bron.replace(van, () => naar);
  };
  const strikt = "        env:\n          A11Y_STRICT: '1'";
  for (const [van, naar, fout] of [
    ['a11y-oordeel.js a11ymeting --delen=4', 'a11y-oordeel.js a11ymeting --delen=3', /--delen/],
    ['a11y-oordeel.js a11ymeting --delen=4', 'a11y-oordeel.js elders --delen=4', /leest de map van de download niet/],
    ['a11y-oordeel.js a11ymeting --delen=4', 'a11y-oordeel.js a11ymeting --delen=4\n        env:\n          RTG_X: ${{ secrets.X }}', /meer dan de metingen/],
    [strikt, strikt + '\n          RTG_SHA: ${{ github.sha }}', /kan hier niet draaien/],
    ['pattern: a11ymeting-deel-*', 'pattern: a11ymeting-deel-1', /patroon/],
    ['pattern: a11ymeting-deel-*', 'pattern: a11ymeting-deel-*\n          merge-multiple: true', /download/],
    ['name: a11ymeting-deel-${{ matrix.deel }}\n          path: a11ymeting/', 'name: a11ymeting-deel-${{ matrix.deel }}\n          path: elders/', /niet in precies een artefact/],
    [strikt, strikt + '\n      - run: node scripts/a11y.js --deel=${{ matrix.deel }}/4 --meting=elders/deel-${{ matrix.deel }}.json', /niet in precies een artefact/],
    ['name: a11ymeting-deel-${{ matrix.deel }}', 'name: a11ymeting-deel-alle', /dezelfde naam/],
    ['name: browsermeting-${{ github.job }}-${{ matrix.deel }}\n          path: browsermeting/\n          if-no-files-found: error\n          retention-days: 5\n\n  a11y-oordeel:',
      'name: a11ymeting-deel-x${{ matrix.deel }}\n          path: browsermeting/\n          if-no-files-found: error\n          retention-days: 5\n\n  a11y-oordeel:', /andere upload/]
  ]) assert.throws(() => slot.a11yVanKeten(vervang(van, naar), ronde), fout, naar);
  // Een download na de oordeelstap levert die stap niets: dan oordeelt hij in de keten over niets.
  const download = /      - name: De metingen van de vier delen ophalen\n[\s\S]*?          path: a11ymeting\n/.exec(bron)[0];
  const laat = vervang('a11y-oordeel.js a11ymeting --delen=4\n', 'a11y-oordeel.js a11ymeting --delen=4\n' + download);
  assert.throws(() => slot.a11yVanKeten(laat.replace(download, ''), ronde), /niet op een artefact uit een andere job/);
});

/* EEN ANDERE PRODUCENT DAN WAT DE LAAG ZELF SPEELT (tegenkeuring ronde 9,
   mutant O1). oordeelUitKeten laat een producent alleen toe als het het
   bestand is dat de laag zelf samenstelt (`speelt`, het schermjournaal), en
   geen andere. Leest het oordeel een bestand dat een eerdere shellstap van
   zijn job maakt, dan draait die stap hier niet en is het merk `gelijk` niet
   waar. Geen toets hield die tweede helft vast: de mutant die de producent
   altijd wist, overleefde. De a11y-laag speelt geen eigen bestand, dus elke
   producent weigert daar. */
test('de a11y-laag weigert een oordeel dat een bestand van een eerdere shellstap leest', () => {
  const slot = require('../scripts/slotsuite');
  const W = require('../scripts/lib/werkstroom');
  const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8');
  const ronde = path.join(os.tmpdir(), 'rtg-a11y-producent');
  const oordeel = '      - name: Het oordeel over de hele ronde\n        run: node scripts/a11y-oordeel.js a11ymeting --delen=4\n';
  assert.equal(bron.split(oordeel).length, 2, 'precies een keer in ci.yml');
  const leest = bron.replace(oordeel, () => oordeel.replace('--delen=4', '--delen=4 budget.json'));
  const maakt = bron.replace(oordeel, () => "      - run: echo '{}' > budget.json\n" + oordeel.replace('--delen=4', '--delen=4 budget.json'));
  assert.deepEqual(slot.a11yVanKeten(leest, ronde).vers, [path.join(ronde, 'a11ymeting')], 'de opzet: zonder de stap die het maakt, laadt hij');
  const g = W.poortenVan('ci.yml', maakt).find(p => p.doel === 'scripts/a11y-oordeel.js');
  assert.equal((g.producent || {}).pad, 'budget.json', 'de opzet: de lezer ziet de producent');
  assert.throws(() => slot.a11yVanKeten(maakt, ronde), /vraagt meer dan de metingen: de opdracht leest budget\.json/);
});

/* EN ACHTER HET BESTAND DAT DE LAAG WEL SPEELT. De schermlaag speelt het
   schermjournaal, en de lezer bewaarde per rij alleen de laatste producent
   (findLast): dat is de samenvoeging. Een eerdere shellstap van de job die
   een ander bestand maakt dat scripts/schermen.js leest (NORM.json), verdween
   daarachter, en de laag laadde met het merk `gelijk`. Nu weigert ook die. */
test('de schermlaag weigert een tweede producent, ook achter het journaal dat zij zelf samenvoegt', () => {
  const slot = require('../scripts/slotsuite');
  const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8');
  const ronde = path.join(os.tmpdir(), 'rtg-schermen-producent');
  const ophalen = '      - name: De journalen van de vijf delen ophalen\n';
  assert.equal(bron.split(ophalen).length, 2, 'precies een keer in ci.yml');
  assert.match(fs.readFileSync(path.join(WORTEL, 'scripts/schermen.js'), 'utf8'), /'NORM\.json'/, 'de opzet: het oordeel leest NORM.json');
  const maakt = bron.replace(ophalen, () => '      - run: echo x > NORM.json\n' + ophalen);
  assert.throws(() => slot.schermenVanKeten(maakt, ronde), /vraagt meer dan de metingen: de opdracht leest NORM\.json/);
  assert.ok(slot.schermenVanKeten(bron, ronde).stappen.length, 'zonder die stap laadt hij');
});

test('de lokale keten en de ladder: de a11y-benen blijven gedekt, en het oordeel telt als lokaal', () => {
  const ci = require('../scripts/ci-lokaal');
  const a11y = require('../scripts/slotsuite').LAGEN.find(l => l.id === 'a11y');
  const rijen = ci.plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  const benen = rijen.filter(r => r.gat.werkstroom === 'ci.yml' && r.doel === 'scripts/a11y.js');
  assert.equal(benen.length, a11y.stappen.length - 1);
  assert.ok(benen.every(r => r.stand === 'gedekt'), 'de Slotsuite draait deze benen al');
  const oordeel = rijen.filter(r => r.doel === 'scripts/a11y-oordeel.js');
  assert.deepEqual(oordeel.map(r => [r.gat.werkstroom, r.stand, r.oordeel.soortReden]),
    [['ci.yml', 'niet-lokaal', 'artefact'], ['wacht.yml', 'niet-lokaal', 'artefact']],
    'de lokale keten kan het oordeel zelf niet draaien: zijn metingen komen uit de Slotsuite');
  for (const r of benen.concat(oordeel)) for (const v of r.gat.voorzieningen || [])
    assert.ok(a11y.eist.includes(v), v + ' vraagt de keten hier, en de laag eist het niet');
  const m = require('../scripts/bewijsladder').meet().sporten.flatMap(s => s.mechanismen)
    .find(x => x.doel === 'scripts/a11y-oordeel.js');
  assert.equal(m.lokaal, true, 'het oordeel draait in de Slotsuite');
  assert.deepEqual((m.lokaalNiet || []).map(x => x.soortReden), ['checkout'],
    'en het mist daar niets van de keten, behalve dat zijn job ondiep uitcheckt (herstelronde 4)');
});

/* DE SCHERMTOETSEN EN HUN OORDEEL IN DE VORM VAN DE KETEN (stap 6). In ci.yml
   draait elk been van de job `schermen` zijn deel en uploadt zijn journaal; de
   job `schermen-oordeel` haalt de journalen op, voegt ze samen en laat
   scripts/schermen.js er een keer over oordelen. De Slotsuite draait nu
   precies dat. Ook hier wordt ci.yml als tekst gelezen en niet via
   scripts/lib/werkstroom.js. Alleen waar de journalen liggen verschilt, en de
   standaardpaden van e2e.js en schermen.js bewijzen dat een ander pad daar
   niets anders doet dan een ander pad kiezen. */
function stapOmgevingUit(jobtekst, regel) {
  const stap = jobtekst.slice(jobtekst.indexOf(regel));
  const blok = /\n {8}env:\n((?: {10}[^\n]*\n)+)/.exec(stap.slice(0, stap.indexOf('\n      - ') + 1 || undefined));
  if (!blok) return {};
  return Object.fromEntries(blok[1].split('\n').map(r => r.trim()).filter(r => r && !r.startsWith('#'))
    .map(r => /^([A-Z0-9_]+): '?([^'\n]*?)'?$/.exec(r)).map(m => [m[1], m[2]]));
}

test('de Slotsuite: de schermtoetsen en hun oordeel zijn de vorm van ci.yml, met de journalen in een verse map', () => {
  const meten = ciJob('schermen');
  const oordelen = ciJob('schermen-oordeel');
  const run = /\n\s+(npm run e2e -- --deel=\$\{\{ matrix\.deel \}\}\/\d+) 2>&1 \| tee [^\n]+\n/.exec(meten);
  const delen = /\n\s+deel: \[([\d, ]+)\]\n/.exec(meten);
  const upload = /\n\s+name: schermjournaal-deel-\$\{\{ matrix\.deel \}\}\n\s+path: \.schermjournaal\n/.test(meten);
  const download = /\n\s+pattern: schermjournaal-deel-\*\n\s+path: journalen\/scherm\n/.test(oordelen);
  const samen = /\n {8}run: \|\n((?: {10}[^\n]*\n)+)/.exec(oordelen);
  const meter = /\n\s+run: (node scripts\/schermen\.js)\n/.exec(oordelen);
  assert.ok(run && delen && upload && download && samen && meter, 'ci.yml heeft nog de vorm die deze toets leest');
  const benen = delen[1].split(', ');
  const ciEnv = stapOmgevingUit(meten, run[1]);
  assert.deepEqual(ciEnv, { RTG_E2E_STRICT: '1', RTG_EIS_INFRA: 'browser' }, 'de omgeving van de stap in ci.yml');
  const blok = samen[1].split('\n').map(r => r.slice(10)).join('\n').replace(/\n+$/, '');
  assert.match(blok, /test -s/, 'de samenvoeging in ci.yml zakt op een leeg been');
  assert.equal(JSON.parse(fs.readFileSync(path.join(WORTEL, 'package.json'), 'utf8')).scripts.e2e, 'node scripts/e2e.js');

  /* Een ander pad is niets anders dan een ander pad: zonder RTG_SCHERMJOURNAAL
     en RTG_TOETSDUUR schrijft e2e.js in de werkmap, en dat uploadt de keten;
     zonder --lees leest schermen.js het journaal in de werkmap. */
  const e2eBron = fs.readFileSync(path.join(WORTEL, 'scripts/e2e.js'), 'utf8');
  assert.ok(e2eBron.includes("process.env.RTG_SCHERMJOURNAAL || path.join(WORTEL, '.schermjournaal')"));
  assert.ok(e2eBron.includes("process.env.RTG_TOETSDUUR || path.join(WORTEL, '.toetsduur')"));
  const meterBron = fs.readFileSync(path.join(WORTEL, 'scripts/schermen.js'), 'utf8');
  assert.ok(meterBron.includes("const JOURNAAL = path.join(WORTEL, '.schermjournaal');"));
  assert.ok(meterBron.includes('const pad = leesIdx !== -1 ? process.argv[leesIdx + 1] : JOURNAAL;'));

  const laag = lagenVanEenProces().find(l => l.id === 'schermen');
  assert.ok(laag, 'de Slotsuite heeft een schermlaag');
  assert.equal(laag.hard, true);
  assert.equal(laag.overslaanBijSnel, true, '--snel slaat hem over, net als de keten en de Beproeving');
  assert.deepEqual(laag.eist, ['browser', NODE_EIS, 'programma:espeak-ng', 'programma:turnserver'], 'de browser, de node van de job, en wat de job schermen met apt installeert');
  assert.equal(laag.stappen.length, benen.length + 2, 'elk been, de samenvoeging en het oordeel');
  for (const p of laag.vers) {
    assert.ok(path.isAbsolute(p) && !p.startsWith(WORTEL + path.sep), p + ' staat buiten de repository');
    assert.equal(fs.existsSync(p), false, p + ' is nieuw');
  }
  assert.notDeepEqual(lagenVanEenProces().find(l => l.id === 'schermen').vers, laag.vers, 'elke ronde een eigen map');

  const [naamSamen, [bash, bArgs, bEnv, ronde]] = laag.stappen[benen.length];
  assert.equal(naamSamen, 'schermjournaal samenvoegen');
  assert.deepEqual([bash, bArgs, bEnv], ['bash', ['-e', '-c', blok], {}], 'letterlijk de stap uit ci.yml, met bash -e zoals de runner hem draait');
  assert.ok(path.isAbsolute(ronde) && !ronde.startsWith(WORTEL + path.sep), 'de samenvoeging draait buiten de repository');
  const map = path.join(ronde, 'journalen', 'scherm');
  const samengevoegd = path.join(ronde, '.schermjournaal');
  assert.ok(laag.vers.includes(map) && laag.vers.includes(samengevoegd), 'de download en het samengevoegde journaal zijn vers');

  const duren = new Set();
  benen.forEach((k, i) => {
    const [, [cmd, args, env]] = laag.stappen[i];
    assert.equal(cmd, process.execPath);
    assert.equal(args[0], 'scripts/e2e.js');
    assert.equal(['npm', 'run', 'e2e', '--', ...args.slice(1)].join(' '), run[1].replace('${{ matrix.deel }}', k), 'been ' + k);
    const { RTG_SCHERMJOURNAAL: journaal, RTG_TOETSDUUR: duur, ...rest } = env;
    assert.deepEqual(rest, ciEnv, 'been ' + k + ': de omgeving van ci.yml');
    assert.equal(journaal, path.join(map, 'schermjournaal-deel-' + k, '.schermjournaal'), 'waar de download het journaal neerlegt');
    assert.ok(laag.vers.some(v => duur.startsWith(v + path.sep)) && !duren.has(duur), 'been ' + k + ': een eigen, nieuwe duurmeting');
    duren.add(duur);
  });
  const [naamMeter, [cmd, args, env]] = laag.stappen[benen.length + 1];
  assert.equal(naamMeter, 'schermdekking');
  assert.equal(cmd, process.execPath);
  assert.deepEqual(args, ['scripts/schermen.js', '--lees', samengevoegd], 'het samengevoegde journaal van deze ronde');
  assert.equal(['node', args[0]].join(' '), meter[1]);
  assert.deepEqual(env, {});
  assert.ok(laag.stappen.every(([, [, a]]) => a[0] !== 'scripts/e2e.js' || /^--deel=[1-9]\d*\/[1-9]\d*$/.test(a[1]) && a[1] !== '--deel=1/1'),
    'geen samengevoegde ronde en geen ronde zonder deel');
});

/* DE BEDRADING ZELF, zonder een enkele schermtoets: de samenvoeging leest wat de
   benen schreven, in hun volgorde, en zakt op een been dat leeg bleef; het
   oordeel leest het samengevoegde journaal van de ronde en niet dat in de
   repository. */
test('de Slotsuite: de samenvoeging leest de journalen van de benen, zakt op een leeg been, en het oordeel leest de ronde', async () => {
  const slot = require('../scripts/slotsuite');
  const laag = lagenVanEenProces().find(l => l.id === 'schermen');
  const benen = laag.stappen.filter(([, [, a]]) => a[0] === 'scripts/e2e.js');
  const [, [bash, bArgs, bEnv, ronde]] = laag.stappen[benen.length];
  const [, [node, mArgs, mEnv]] = laag.stappen[benen.length + 1];
  assert.ok(ronde.startsWith(os.tmpdir() + path.sep) && !fs.existsSync(ronde), 'een nieuwe map in de tijdelijke map');
  const regel = i => 'SCHERM /apps/been-' + (i + 1) + '.html been.e2e.js navigatie\n';
  try {
    benen.forEach(([, [, , env]], i) => {
      fs.mkdirSync(path.dirname(env.RTG_SCHERMJOURNAAL), { recursive: true });
      fs.writeFileSync(env.RTG_SCHERMJOURNAAL, regel(i));
    });
    let r = await draaiFixture(bash, bArgs, bEnv, ronde);
    assert.equal(r.ok, true, r.uit);
    assert.equal(fs.readFileSync(path.join(ronde, '.schermjournaal'), 'utf8'), benen.map((b, i) => regel(i)).join(''),
      'elk been, in zijn volgorde');
    fs.writeFileSync(benen[benen.length - 1][1][2].RTG_SCHERMJOURNAAL, '');
    r = await draaiFixture(bash, bArgs, bEnv, ronde);
    assert.equal(r.ok, false, 'een been dat leeg bleef, laat de samenvoeging zakken, net als in de keten');
    fs.rmSync(path.join(ronde, '.schermjournaal'));
    r = await draaiFixture(node, mArgs, mEnv);
    assert.equal(r.code, 2, r.uit);
    assert.ok(r.uit.includes(path.join(ronde, '.schermjournaal')), 'het oordeel leest het journaal van de ronde: ' + r.uit);
  } finally { fs.rmSync(ronde, { recursive: true, force: true }); }
});

test('de schermlaag weigert wat hij niet als de keten kan draaien', () => {
  const slot = require('../scripts/slotsuite');
  assert.equal(typeof slot.schermenVanKeten, 'function', 'de Slotsuite leidt haar schermlaag niet af uit ci.yml');
  const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8');
  const ronde = path.join(os.tmpdir(), 'rtg-schermen-proef');
  assert.deepEqual(slot.schermenVanKeten(bron, ronde).vers,
    [path.join(ronde, 'journalen', 'scherm'), path.join(ronde, '.schermjournaal'), path.join(ronde, 'schermduur')]);
  const vervang = (van, naar, tekst) => {
    const t = tekst || bron;
    assert.equal(t.split(van).length, 2, 'precies een keer in ci.yml: ' + van);
    return t.replace(van, () => naar);
  };
  const meter = '        run: node scripts/schermen.js\n';
  const omgeving = '          RTG_EIS_INFRA: browser\n';
  const ophalen = /      - name: De journalen van de vijf delen ophalen\n[\s\S]*?          path: journalen\/scherm\n/.exec(bron)[0];
  for (const [naam, tekst, fout] of [
    ['een oordeel met argumenten', vervang(meter, '        run: node scripts/schermen.js --json\n'), /kale meter/],
    ['twee oordelen', vervang(meter, meter + '      - run: node scripts/schermen.js\n'), /2 oordeelstappen/],
    ['een geheim bij het oordeel', vervang(meter, meter + '        env:\n          RTG_X: ${{ secrets.X }}\n'), /meer dan de metingen/],
    ['een ketenwaarde in een been', vervang(omgeving, omgeving + '          RTG_SHA: ${{ github.sha }}\n'), /kan hier niet draaien/],
    ['een been met een eigen journaal', vervang(omgeving, omgeving + '          RTG_SCHERMJOURNAAL: elders\n'), /kiest zelf/],
    ['een argument dat geen kaal woord is', vervang('npm run e2e -- --deel=${{ matrix.deel }}/5', 'npm run e2e -- --deel=${{ matrix.deel }}/5 --x=a,b'), /geen kale aanroep/],
    ['een ander npm-script', vervang('npm run e2e -- --deel=${{ matrix.deel }}/5', 'npm run e2e:nergens -- --deel=${{ matrix.deel }}/5'), /niet in precies een stap/],
    ['een npm-script met eigen argumenten', vervang('npm run e2e -- --deel=${{ matrix.deel }}/5', 'npm run schermsuite:bewijs -- --deel=${{ matrix.deel }}/5'), /geen kale aanroep/],
    ['een journaal dat alleen na een fout wordt geupload', vervang('      - name: Schermjournaal van dit deel bewaren\n', '      - name: Schermjournaal van dit deel bewaren\n        if: failure()\n'), /uploaden hun \.schermjournaal niet/],
    ['een download buiten de map', vervang('bestand="journalen/scherm/', 'bestand="../scherm/', vervang('pattern: schermjournaal-deel-*\n          path: journalen/scherm\n', 'pattern: schermjournaal-deel-*\n          path: ../scherm\n')), /download/],
    ['een samenvoeging die de download niet leest', vervang('bestand="journalen/scherm/', 'bestand="elders/'), /samenvoeging/],
    ['een eigen shell bij de samenvoeging', vervang('      - name: De vijf delen samenvoegen\n', '      - name: De vijf delen samenvoegen\n        shell: sh\n'), /samenvoeging/],
    ['een vast patroon', vervang('pattern: schermjournaal-deel-*\n', 'pattern: schermjournaal-deel-1\n'), /patroon/],
    ['samenvoegen bij de download', vervang('pattern: schermjournaal-deel-*\n', 'pattern: schermjournaal-deel-*\n          merge-multiple: true\n'), /download/],
    ['een vaste artefactnaam', vervang('name: schermjournaal-deel-${{ matrix.deel }}', 'name: schermjournaal-deel-alle'), /dezelfde naam/],
    ['het journaal elders geupload', vervang('name: schermjournaal-deel-${{ matrix.deel }}\n          path: .schermjournaal', 'name: schermjournaal-deel-${{ matrix.deel }}\n          path: elders/.schermjournaal'), /uploaden hun \.schermjournaal niet/],
    ['een andere upload onder het patroon', vervang('name: toetsduur-schermen-${{ matrix.deel }}', 'name: schermjournaal-deel-x${{ matrix.deel }}'), /andere upload/],
    ['een ketenwaarde in de samenvoeging', vervang('for deel in 1 2 3 4 5; do', 'for deel in ${{ needs.x.outputs.delen }}; do'), /samenvoeging/],
    ['een samenvoeging die het journaal niet schrijft', vervang('cat "$bestand" >> .schermjournaal', 'cat "$bestand" >> elders',
      vervang(': > .schermjournaal\n', ': > elders\n')), /samenvoeging/],
    ['een stap tussen samenvoegen en oordeel', vervang('      - name: Schermdekking (welke apps heeft een toets echt geopend)\n',
      '      - run: echo tussendoor\n      - name: Schermdekking (welke apps heeft een toets echt geopend)\n'), /samenvoeging/],
    ['een eigen shell in de job', vervang('    needs: schermen\n    steps:', '    needs: schermen\n    defaults:\n      run:\n        shell: sh\n    steps:'), /samenvoeging/],
    ['een eigen werkmap in de job', vervang('    needs: schermen\n    steps:', '    needs: schermen\n    defaults:\n      run:\n        working-directory: journalen\n    steps:'), /oordeelstappen|werkmap/],
    ['het ophalen na het oordeel', vervang(meter, meter + ophalen, vervang(ophalen, '')), /niet op een artefact uit een andere job/]
  ]) assert.throws(() => slot.schermenVanKeten(tekst, ronde), fout, naam);
});

test('de lokale keten en de ladder: de schermtoetsen gedekt, en hun oordeel telt als lokaal', () => {
  const ci = require('../scripts/ci-lokaal');
  const ladder = require('../scripts/bewijsladder');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const laag = LAGEN.find(l => l.id === 'schermen');
  const rijen = ci.plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  const e2e = rijen.filter(r => r.doel === 'scripts/e2e.js');
  assert.deepEqual([...new Set(e2e.map(r => r.gat.werkstroom))].sort(), ['ci.yml', 'wacht.yml']);
  /* De benen van ci.yml draait de Slotsuite in hun vorm, en die van de canary
     in wacht.yml zijn letterlijk dezelfde (tweelingen, scripts/slotsuite.js). */
  const inCi = e2e.filter(r => r.gat.werkstroom === 'ci.yml'), wacht = e2e.filter(r => r.gat.werkstroom === 'wacht.yml');
  assert.ok(inCi.length && inCi.every(r => r.stand === 'gedekt'), 'de Slotsuite draait de schermtoetsen al, en de keten niet nog eens: ' +
    e2e.map(r => r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.stand).join(', '));
  assert.ok(wacht.length && wacht.every(r => r.stand === 'gedekt'), wacht.map(r => r.stand + ' ' + r.waarom).join(', '));
  const oordeel = rijen.filter(r => r.doel === 'scripts/schermen.js');
  assert.deepEqual(oordeel.map(r => [r.stand, r.oordeel.soortReden]), [['niet-lokaal', 'artefact']],
    'de lokale keten kan het oordeel zelf niet draaien: zijn journalen komen uit de Slotsuite');
  for (const r of e2e.concat(oordeel)) for (const v of r.gat.voorzieningen || [])
    assert.ok(laag.eist.includes(v), v + ' vraagt de keten hier, en de laag eist het niet');
  const uit = ladder.meet();
  const m = doel => uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === doel);
  assert.equal(m('scripts/schermen.js').lokaal, true, 'het oordeel draait in de Slotsuite');
  assert.deepEqual(m('scripts/schermen.js').lokaalNiet.map(x => [x.rij, x.soortReden]), [['ci.yml:' + oordeel[0].gat.regel, 'checkout']],
    'en het mist daar niets van de keten, behalve dat zijn job ondiep uitcheckt');
  assert.deepEqual(m('scripts/e2e.js').lokaalNiet.map(x => [x.rij, x.soortReden]),
    [...new Set(inCi.map(r => 'ci.yml:' + r.gat.regel))].map(p => [p, 'checkout']),
    'de schermtoetsen missen lokaal alleen dat de job schermen ondiep uitcheckt; de canary haalt de hele geschiedenis op');
  /* Zonder de schermlaag draait de lokale keten de schermtoetsen weer zelf, en
     telt alleen het oordeel weer als keten: de daling komt van precies dat. */
  const zonder = ladder.meet({ lagen: LAGEN.filter(l => l !== laag) });
  assert.equal(zonder.telling.alleenKeten, uit.telling.alleenKeten + 1);
  const keten = u => u.sporten.flatMap(s => s.mechanismen).filter(x => !x.lokaal).map(x => x.doel);
  assert.deepEqual([...new Set(keten(zonder))].filter(d => !keten(uit).includes(d)), ['scripts/schermen.js']);
});

/* DE TESTSUITE IN DE VORM VAN DE KETEN. In ci.yml draait elk been van
   `toetsscherf` zijn kwart van de suite en elk been van `ijkingen` een ijking,
   elk met een eigen routejournaal; `zware` draait ast-grens zonder journaal.
   `test-volledig` voegt de journalen samen en de job `dekking` laat
   scripts/dekking.js en scripts/attributie.js het lezen, met het journaal van
   de schermtoetsen ernaast. Deze toets leest ci.yml als tekst, en niet via
   scripts/lib/werkstroom.js waarmee de Slotsuite haar laag afleidt. */
function testlaag() {
  const lagen = lagenVanEenProces();
  const laag = lagen.find(l => l.id === 'tests');
  const samen = laag.stappen.find(s => s[0] === 'routejournaal samenvoegen');
  assert.ok(samen, 'de testlaag voegt de journalen van haar benen samen');
  const ronde = samen[1][3];
  const benen = laag.stappen.filter(([, [, a]]) => a[0] === 'scripts/test-runner.js');
  const metJournaal = benen.filter(([, [, , env]]) => env.RTG_ROUTELOG.startsWith(path.join(ronde, 'routejournalen') + path.sep));
  return { lagen, laag, samen, ronde, benen, metJournaal };
}

test('de Slotsuite: de testsuite is de vorm van ci.yml, elk been met zijn argumenten, omgeving en journaal', () => {
  assert.equal(JSON.parse(fs.readFileSync(path.join(WORTEL, 'package.json'), 'utf8')).scripts['test:deel'], 'node scripts/test-runner.js');
  const { laag, ronde, benen, metJournaal } = testlaag();
  assert.equal(laag.hard, true);
  assert.deepEqual(laag.eist, [NODE_EIS, 'programma:espeak-ng', 'programma:redis-server', 'programma:turnserver', 'programma:xmllint', RUST_EIS],
    'de testlaag eist alleen de node, wat toetsscherf met apt installeert en de cargo van de haak pretest:deel: een been dat een andere voorziening vraagt, weigert');
  assert.ok(path.isAbsolute(ronde) && !ronde.startsWith(WORTEL + path.sep), 'de ronde staat buiten de repository');
  for (const p of laag.vers) {
    assert.ok(p.startsWith(ronde + path.sep), p + ' staat in de ronde');
    assert.equal(fs.existsSync(p), false, p + ' is nieuw');
  }
  for (const p of ['routejournalen', 'routejournaal.log', 'toetsduur', 'werkruimte']) assert.ok(laag.vers.includes(path.join(ronde, p)), p + ' is vers');

  const lcov = new Set();
  let gezien = 0;
  for (const [job, sleutel, upload] of [['toetsscherf', 'scherf', 'routejournaal-scherf-'], ['ijkingen', 'ijking', 'routejournaal-ijking-'], ['zware', 'zwaar', null]]) {
    const tekst = ciJob(job);
    const run = /\n\s+(npm run test:deel -- [^\n]*?) 2>&1 \| tee [^\n]+\n/.exec(tekst);
    const waarden = new RegExp('\\n\\s+' + sleutel + ': \\[([\\w, -]+)\\]\\n').exec(tekst);
    assert.ok(run && waarden, job + ': ci.yml heeft nog de vorm die deze toets leest');
    const { RTG_ROUTELOG: ciJournaal, ...ciEnv } = stapOmgevingUit(tekst, run[1]);
    const raakt = /\n {10}touch routejournaal\.log\n/.test(tekst);
    if (upload) {
      assert.equal(ciJournaal, '${{ github.workspace }}/routejournaal.log', job + ': de toetsen schrijven het journaal in de werkmap');
      assert.ok(tekst.includes('if: always()\n        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7\n        with:\n          name: ' +
        upload + '${{ matrix.' + sleutel + ' }}\n          path: routejournaal.log\n'), job + ': en uploadt precies dat bestand, altijd');
    } else assert.equal(ciJournaal, undefined, job + ': zonder journaal');
    for (const k of waarden[1].split(', ')) {
      const i = laag.stappen.findIndex(([naam]) => naam === 'toetsen ' + job + '-' + k);
      assert.ok(i >= 0, 'het been ' + job + '-' + k + ' staat in de laag');
      gezien++;
      const [, [cmd, args, env, werkmap, , haken]] = laag.stappen[i];
      assert.equal(cmd, process.execPath);
      // null: JSON maakt van het gat voor de haak null (herstelronde 5).
      assert.ok(werkmap === undefined || werkmap === null, 'het been draait in de repository, zoals in de keten in de checkout');
      assert.deepEqual(haken, { voor: ['pretest:deel'], na: [] }, job + '-' + k + ': npm draait in de keten eerst pretest:deel');
      /* De lcov schrijft het been in zijn eigen werkruimte, op het pad dat
         ci.yml hem geeft: daar hernoemt de keten hem, en daar haalt de upload
         hem op. */
      const werkruimte = path.join(ronde, 'werkruimte', job + '-' + k);
      const terug = args.map(a => a.startsWith('--dekking=') ? '--dekking=' + path.relative(werkruimte, a.slice(10)) : a);
      assert.equal(['npm', 'run', 'test:deel', '--', ...terug.slice(1)].join(' '), run[1].split('${{ matrix.' + sleutel + ' }}').join(k),
        job + '-' + k + ': de argumenten van ci.yml');
      for (const a of args.filter(x => x.startsWith('--dekking='))) {
        assert.ok(a.slice(10).startsWith(werkruimte + path.sep) && !lcov.has(a), job + '-' + k + ': een eigen lcov-map in de werkruimte van het been, in een verse map');
        lcov.add(a);
      }
      const { RTG_ROUTELOG: journaal, RTG_TOETSDUUR: duur, ...rest } = env;
      assert.deepEqual(rest, ciEnv, job + '-' + k + ': de omgeving van de stap in ci.yml');
      assert.ok(laag.vers.some(v => duur.startsWith(v + path.sep)), job + '-' + k + ': een nieuwe duurmeting');
      if (upload) assert.equal(journaal, path.join(ronde, 'routejournalen', upload + k, 'routejournaal.log'), 'waar de download het journaal neerlegt');
      else assert.ok(journaal.startsWith(ronde + path.sep) && !journaal.startsWith(path.join(ronde, 'routejournalen') + path.sep),
        job + '-' + k + ': een journaal in de ronde dat niemand samenvoegt');
      const volgende = laag.stappen[i + 1];
      assert.equal(volgende[0] === 'journaal aanraken ' + job + '-' + k, raakt, job + '-' + k + ': aanraken precies waar ci.yml het doet');
      if (raakt) assert.deepEqual(volgende[1], ['bash', ['-e', '-c', 'touch routejournaal.log'], {}, path.dirname(journaal)]);
    }
  }
  assert.equal(gezien, benen.length, 'geen been dat niet uit ci.yml komt');
  assert.ok(benen.every(([, [, a]]) => a.length > 1 && !a.includes('--deel=1/1')), 'geen samengevoegde ronde en geen ronde zonder argumenten');

  const volledig = ciJob('test-volledig');
  const ophalen = /\n {10}pattern: routejournaal-\*\n {10}path: routejournalen\n      - name: De routejournalen samenvoegen\n {8}run: \|\n((?: {10}[^\n]*\n)+)      - name: Routejournaal bewaren voor de dekkingsjob\n/.exec(volledig);
  assert.ok(ophalen, 'ci.yml haalt de journalen op, voegt ze samen en bewaart het resultaat');
  const blok = ophalen[1].split('\n').map(r => r.slice(10)).join('\n').replace(/\n+$/, '');
  assert.match(blok, new RegExp('-eq ' + metJournaal.length + '\\n'), 'de samenvoeging telt precies de benen met een journaal');
  const n = laag.stappen.length;
  assert.deepEqual(laag.stappen[n - 2], ['routejournaal samenvoegen', ['bash', ['-e', '-c', blok], {}, ronde]],
    'letterlijk de stap uit ci.yml, met bash -e, na alle benen');
});

/* DE BEWERING ONDER DEZE LAAG, NAGEREKEND EN NIET AANGENOMEN. De oude testlaag
   draaide de hele suite in een ronde. De benen moeten samen precies hetzelfde
   draaien, zonder de PostgreSQL-toetsen (die hebben in de keten een eigen job)
   en zonder een bestand twee keer. --toon zegt per been wat de draaier zou
   draaien, met de argumenten en de omgeving van dat been, en draait niets. */
test('de benen van de testlaag zijn samen de hele suite zonder de PostgreSQL-toetsen, en geen bestand draait twee keer', () => {
  const ci = require('../scripts/ci-lokaal');
  const { benen, metJournaal } = testlaag();
  const toon = (args, env) => {
    const r = spawnSync(process.execPath, [...args, '--toon'], { cwd: WORTEL, encoding: 'utf8', maxBuffer: 1 << 28,
      env: ci.kindOmgeving({ omgeving: Object.assign({}, env, { RTG_AFBOUW_SLOT_ACTIEF: '1' }) }) });
    assert.equal(r.status, 0, r.stderr);
    const p = JSON.parse(r.stdout);
    return { draait: [...p.parallel, ...p.geisoleerd], uitgesteld: p.postgresUitgesteld, pg: p.postgres };
  };
  const per = benen.map(([naam, [, args, env]]) => Object.assign({ naam, journaal: metJournaal.some(b => b[0] === naam) }, toon(args, env)));
  for (const b of per) {
    assert.ok(b.draait.length > 0, b.naam + ' draait iets');
    assert.deepEqual(b.pg, [], b.naam + ' draait geen PostgreSQL-toets');
  }
  const alle = per.flatMap(b => b.draait);
  assert.deepEqual(alle.filter((x, i) => alle.indexOf(x) !== i), [], 'geen bestand in twee benen');
  const pg = require('../scripts/lib/pg-toetslijst').TOETSEN.map(x => path.basename(x)).sort();
  assert.deepEqual([...new Set(per.flatMap(b => b.uitgesteld))].sort(), pg, 'wat de benen uitstellen, is precies de PostgreSQL-lijst');
  assert.deepEqual(alle.filter(x => pg.includes(x)), []);
  const oud = toon(['scripts/test-runner.js'], {});
  const heel = [...new Set([...oud.draait, ...oud.pg])].sort();
  assert.deepEqual([...alle, ...pg].sort(), heel, 'de benen en de PostgreSQL-lijst zijn samen de hele suite van een ronde zonder argumenten');
  /* De vereniging van de vier scherven en de ijkingen, de benen met een
     journaal, is de suite zonder de zware toetsen: wat de meters lezen. */
  const zonderZware = toon(['scripts/test-runner.js', '--zonder-zware'], {}).draait.sort();
  assert.deepEqual(per.filter(b => b.journaal).flatMap(b => b.draait).sort(), zonderZware, 'de benen met een journaal zijn de suite zonder de zware toetsen');
  assert.deepEqual(per.filter(b => !b.journaal).flatMap(b => b.draait).sort(), require('../scripts/lib/zwaar').ZWAAR.slice().sort(),
    'en het been zonder journaal is precies de zware toets');
});

/* DE BEDRADING ZELF, zonder een enkele toets te draaien: elk journaal staat waar
   de samenvoeging het zoekt, een ijking zonder server krijgt een leeg journaal,
   de samenvoeging zakt op een ontbrekend been, en de meters lezen de journalen
   van de ronde en schrijven niets in de repository. */
test('de Slotsuite: de testlaag voegt de journalen van de benen samen, en de meters lezen die van de ronde', async () => {
  const slot = require('../scripts/slotsuite');
  const { lagen, laag, samen, ronde, metJournaal } = testlaag();
  const meters = lagen.find(l => l.id === 'dekking');
  assert.ok(meters, 'de Slotsuite heeft een dekkingslaag');
  assert.equal(meters.hard, true);
  assert.equal(meters.overslaanBijSnel, true, 'zonder de schermlaag (--snel) is er geen schermjournaal');
  assert.ok(lagen.indexOf(meters) > lagen.findIndex(l => l.id === 'schermen'), 'na de schermlaag, die het schermjournaal schrijft');
  const samengevoegd = path.join(ronde, 'routejournaal.log');
  const scherm = path.join(ronde, '.schermjournaal');
  const attributie = path.join(ronde, 'ATTRIBUTIE.json');
  assert.deepEqual(meters.vers, [attributie, path.join(ronde, 'veranderbereik')], 'de attributie, en de map van het veranderbereik (zie hieronder)');
  assert.deepEqual(meters.stappen.slice(0, 2).map(([, [cmd, args, env]]) => [cmd, args, env]), [
    [process.execPath, ['scripts/dekking.js', '--lees', samengevoegd, '--lees', scherm], {}],
    [process.execPath, ['scripts/attributie.js', '--lees', samengevoegd, '--lees', scherm, '--schrijf', '--naar', attributie], {}]
  ], 'de stappen van de job dekking in ci.yml, op de journalen van deze ronde');
  const dekkingJob = ciJob('dekking');
  for (const regels of [['node scripts/dekking.js \\', '--lees journalen/test/routejournaal.log \\', '--lees journalen/scherm/.schermjournaal\n'],
    ['node scripts/attributie.js \\', '--lees journalen/test/routejournaal.log \\', '--lees journalen/scherm/.schermjournaal \\', '--schrijf\n']])
    assert.ok(dekkingJob.includes(regels.join('\n            ')), 'ci.yml: ' + regels[0]);
  assert.ok(/name: routejournaal\n {10}path: journalen\/test\n/.test(dekkingJob) && /name: schermjournaal\n {10}path: journalen\/scherm\n/.test(dekkingJob));
  assert.equal(lagen.find(l => l.id === 'schermen').stappen.find(s => s[0] === 'schermjournaal samenvoegen')[1][3], ronde,
    'het schermjournaal komt uit dezelfde ronde');

  const register = path.join(WORTEL, 'ATTRIBUTIE.json');
  const was = fs.existsSync(register) ? fs.readFileSync(register, 'utf8') : null;
  const EEN = require('../scripts/attributie').alleToetsen()[0];
  assert.ok(ronde.startsWith(os.tmpdir() + path.sep) && !fs.existsSync(ronde), 'een nieuwe map in de tijdelijke map');
  try {
    const regel = i => 'TOETS GET /api/been-' + i + ' ' + EEN + '\n';
    const geschreven = [];
    for (const [i, [naam, [, , env]]] of metJournaal.entries()) {
      fs.mkdirSync(path.dirname(env.RTG_ROUTELOG), { recursive: true });
      const aanraken = laag.stappen.find(s => s[0] === naam.replace(/^toetsen /, 'journaal aanraken '));
      if (aanraken) {
        // Een ijking die geen server start: geen journaal, tot de stap uit ci.yml het aanraakt.
        const r = await draaiFixture(...aanraken[1]);
        assert.equal(r.ok, true, r.uit);
        assert.equal(fs.readFileSync(env.RTG_ROUTELOG, 'utf8'), '', naam + ': een leeg journaal, op de plek van de samenvoeging');
      } else {
        fs.writeFileSync(env.RTG_ROUTELOG, regel(i));
        geschreven.push(regel(i));
      }
    }
    assert.ok(geschreven.length > 0 && geschreven.length < metJournaal.length, 'benen met en zonder eigen journaal');
    let r = await draaiFixture(...samen[1]);
    assert.equal(r.ok, true, r.uit);
    assert.deepEqual(fs.readFileSync(samengevoegd, 'utf8').split('\n').filter(Boolean).sort(), geschreven.map(x => x.trim()).sort(),
      'elk journaal van de ronde, en niets anders');
    fs.rmSync(metJournaal[0][1][2].RTG_ROUTELOG);
    r = await draaiFixture(...samen[1]);
    assert.equal(r.ok, false, 'een been zonder journaal laat de samenvoeging zakken, net als in de keten');

    const [dekking, attr] = meters.stappen.map(s => s[1]);
    r = await draaiFixture(...dekking);
    assert.equal(r.code, 2, r.uit);
    assert.ok(r.uit.includes(scherm), 'de dekking leest het schermjournaal van de ronde: ' + r.uit);
    fs.writeFileSync(scherm, 'SCHERM /apps/app.html ' + EEN + ' navigatie\n');
    r = await draaiFixture(...attr);
    assert.equal(r.ok, true, r.uit);
    const uit = JSON.parse(fs.readFileSync(attributie, 'utf8'));
    assert.deepEqual(uit.gelezen.journalen, [samengevoegd, scherm], 'de attributie las de journalen van de ronde');
    assert.equal(uit.per[EEN].kanten, geschreven.length + 1, 'elke route uit het samengevoegde journaal, en het scherm');
    assert.equal(fs.existsSync(register) ? fs.readFileSync(register, 'utf8') : null, was, 'en schreef niets in de repository');
  } finally {
    fs.rmSync(ronde, { recursive: true, force: true });
    if (was === null) fs.rmSync(register, { force: true }); else fs.writeFileSync(register, was);
  }
});

test('de testlaag weigert wat hij niet als de keten kan draaien', () => {
  const slot = require('../scripts/slotsuite');
  assert.equal(typeof slot.toetsenVanKeten, 'function', 'de Slotsuite leidt haar testlaag niet af uit ci.yml');
  const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8');
  const ronde = path.join(os.tmpdir(), 'rtg-toetsen-proef');
  assert.equal(slot.toetsenVanKeten(bron, ronde).journaal, path.join(ronde, 'routejournaal.log'));
  const vervang = (van, naar, tekst) => {
    const t = tekst || bron;
    assert.equal(t.split(van).length, 2, 'precies een keer in ci.yml: ' + van);
    return t.replace(van, () => naar);
  };
  const scherfEnv = 'proc,ps\n      - name: De dekking van deze scherf bewaren\n';
  const metScherfEnv = regel => vervang(scherfEnv, 'proc,ps\n          ' + regel + '\n      - name: De dekking van deze scherf bewaren\n');
  const ijking = 'npm run test:deel -- --bestanden=${{ matrix.ijking }}.test.js';
  const tussen = '      - name: Routejournaal bewaren voor de dekkingsjob\n';
  for (const [naam, tekst, fout] of [
    ['twee dekkingsmeters', vervang('      - name: De attributie (van welke toets weten we wat hij aanraakt)\n',
      '      - run: node scripts/dekking.js --lees journalen/test/routejournaal.log\n      - name: De attributie (van welke toets weten we wat hij aanraakt)\n'), /2 stappen scripts\/dekking\.js/],
    ['een meter die meer doet dan lezen', vervang('node scripts/dekking.js \\\n', 'node scripts/dekking.js --vastleggen \\\n'), /geen kale meter/],
    ['een geheim bij een meter', vervang('            --schrijf\n', '            --schrijf\n        env:\n          RTG_X: ${{ secrets.X }}\n'), /meer dan de journalen/],
    ['een journaal uit een patroon', vervang('          name: routejournaal\n          path: journalen/test\n', '          pattern: routejournaal\n          path: journalen/test\n'), /download van een artefact met een naam/],
    ['het samengevoegde journaal alleen na een fout', vervang(tussen, tussen + '        if: failure()\n'), /niet precies een upload/],
    ['meters die niet op de samenvoeging wachten', vervang('needs: [preflight, test-volledig, schermen-oordeel]', 'needs: [preflight, schermen-oordeel]'), /niet precies een upload/],
    ['een stap tussen samenvoegen en bewaren', vervang(tussen, '      - run: echo tussendoor\n' + tussen), /samenvoeging/],
    ['een ketenwaarde in de samenvoeging', vervang('-eq 10', '-eq ${{ needs.x.outputs.n }}'), /samenvoeging/],
    ['een samenvoeging die het journaal niet schrijft', vervang('cat routejournalen/routejournaal-*/routejournaal.log > routejournaal.log', 'cat routejournalen/routejournaal-*/routejournaal.log > elders.log'), /samenvoeging/],
    ['een eigen shell in de samenvoegjob', vervang('    needs: [preflight, toetsscherf, ijkingen, keuringen, zware]\n',
      '    needs: [preflight, toetsscherf, ijkingen, keuringen, zware]\n    defaults:\n      run:\n        shell: sh\n'), /samenvoeging/],
    ['samenvoegen bij de download', vervang('          pattern: routejournaal-*\n', '          pattern: routejournaal-*\n          merge-multiple: true\n'), /download/],
    ['een journaal onder het patroon zonder toetsen', vervang('name: toetsduur-zwaar-${{ matrix.zwaar }}', 'name: routejournaal-zwaar-${{ matrix.zwaar }}'), /schrijven hun journaal niet/],
    ['een journaal van een job waar de samenvoeging niet op wacht', vervang('name: toetsduur-schermen-${{ matrix.deel }}', 'name: routejournaal-schermen-${{ matrix.deel }}'), /eigen job waar test-volledig op wacht/],
    ['een journaal dat alleen na een fout wordt geupload', vervang('      - name: Het routejournaal van deze scherf bewaren\n        if: always()\n',
      '      - name: Het routejournaal van deze scherf bewaren\n        if: failure()\n'), /niet altijd/],
    ['toetsen die een ander journaal schrijven dan de job uploadt', vervang('          RTG_ROUTELOG: ${{ github.workspace }}/routejournaal.log\n          # EEN TIJDMETING',
      '          RTG_ROUTELOG: ${{ github.workspace }}/elders.log\n          # EEN TIJDMETING'), /schrijven hun journaal niet/],
    ['een ijking die het journaal weggooit', vervang('          touch routejournaal.log\n', '          rm -f routejournaal.log\n'), /iets anders dan het na de toetsen aanraken/],
    ['een ijking die het journaal voor de toetsen aanraakt', vervang(ijking, 'touch routejournaal.log\n          ' + ijking, vervang('          touch routejournaal.log\n', '')),
      /iets anders dan het na de toetsen aanraken/],
    ['een andere map in de stap', vervang(ijking, 'cd elders\n          ' + ijking), /niet te volgen/],
    ['een been dat zelf zijn duurmeting kiest', metScherfEnv('RTG_TOETSDUUR: elders'), /kiest zelf/],
    ['een been met een database', metScherfEnv('DATABASE_URL: postgres://x@localhost/x'), /voorziening/],
    ['een ketenwaarde in een been', metScherfEnv('RTG_SHA: ${{ github.sha }}'), /kan hier niet draaien/],
    ['een dekking buiten de werkmap', vervang('--dekking=dekking 2>&1 | tee -a /tmp/scherf.log', '--dekking=../dekking 2>&1 | tee -a /tmp/scherf.log'), /geen map voor de dekking/],
    ['een argument dat geen kaal woord is', vervang('--dekking=dekking 2>&1 | tee -a /tmp/scherf.log', '--dekking=dekking --x=a,b 2>&1 | tee -a /tmp/scherf.log'), /geen kale aanroep/],
    ['twee mappen voor de dekking', vervang('--dekking=dekking 2>&1 | tee -a /tmp/scherf.log', '--dekking=dekking --dekking=ander 2>&1 | tee -a /tmp/scherf.log'), /niet de enige/]
  ]) assert.throws(() => slot.toetsenVanKeten(tekst, ronde), fout, naam);
});

/* De ladder: de meters draaien nu in de Slotsuite. De vorm van ronde.yml
   (dekking.js op het journaal van een ronde zonder delen, zonder schermjournaal)
   draait hier niet, en blijft in de lokale keten een rij van de keten; dat
   scripts/dekking.js daardoor maar deels lokaal is, laat de afleiding van
   lokaalNiet zien (stap 10): de rij van ronde.yml, en niet die van ci.yml. */
test('de lokale keten en de ladder: dekking en attributie tellen als lokaal, en de vorm van ronde.yml blijft van de keten', () => {
  const ci = require('../scripts/ci-lokaal');
  const ladder = require('../scripts/bewijsladder');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const laag = LAGEN.find(l => l.id === 'dekking');
  assert.ok(laag, 'de Slotsuite heeft een dekkingslaag');
  const rijen = ci.plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  const van = doel => rijen.filter(r => r.doel === doel).map(r => [r.gat.werkstroom, r.stand, r.oordeel.soortReden]).sort();
  assert.deepEqual(van('scripts/attributie.js'), [['ci.yml', 'niet-lokaal', 'artefact']]);
  assert.deepEqual(van('scripts/dekking.js'), [['ci.yml', 'niet-lokaal', 'artefact'], ['ronde.yml', 'niet-lokaal', 'ketenwaarde']],
    'de lokale keten draait geen van beide zelf: de journalen komen uit de Slotsuite, en ronde.yml leest een ketenwaarde');
  const uit = ladder.meet();
  const m = doel => uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === doel);
  assert.equal(m('scripts/dekking.js').lokaal, true, 'de dekking draait in de Slotsuite');
  assert.equal(m('scripts/attributie.js').lokaal, true, 'de attributie ook');
  assert.deepEqual((m('scripts/attributie.js').lokaalNiet || []).map(x => x.soortReden), [],
    'de job dekking en de lokale meter lezen beide de volledige historie');
  /* ronde.yml leest het journaal twee keer met dezelfde opdracht; de tweede
     viel als dubbele sleutel uit het plan, en stond dan nergens. Sinds
     herstelronde 6 staan ze er allebei. */
  const tweeKeer = require('../scripts/lib/werkstroom').poorten().filter(g => g.werkstroom === 'ronde.yml' && g.doel === 'scripts/dekking.js').map(g => 'ronde.yml:' + g.regel);
  assert.equal(tweeKeer.length, 2);
  assert.deepEqual(m('scripts/dekking.js').lokaalNiet.map(x => [x.rij.split(':')[0], x.soortReden]), [['ronde.yml', 'ketenwaarde'], ['ronde.yml', 'ketenwaarde']],
    'de dekking mist lokaal alleen de vorm van ronde.yml');
  assert.deepEqual(m('scripts/dekking.js').lokaalNiet.filter(x => x.rij.startsWith('ronde.yml:')).map(x => x.rij), tweeKeer);
  const zonder = ladder.meet({ lagen: LAGEN.map(l => l !== laag ? l : Object.assign({}, l, { stappen: l.stappen.filter(s => s[0] === 'veranderbereik') })) });
  assert.equal(zonder.telling.alleenKeten, uit.telling.alleenKeten + 2);
  const keten = u => u.sporten.flatMap(s => s.mechanismen).filter(x => !x.lokaal).map(x => x.doel);
  assert.deepEqual([...new Set(keten(zonder))].filter(d => !keten(uit).includes(d)).sort(), ['scripts/attributie.js', 'scripts/dekking.js']);
});

/* HET VERANDERBEREIK IN DE VORM VAN DE KETEN (stap 9). In ci.yml legt de job
   `dekking` na de meters scripts/veranderbereik.js de twee journalen voor en
   elke .toetsduur die een download onder toetsduur-* ophaalde: de duurmeting
   van elk been van de scherven, de ijkingen, de zware toets, de
   PostgreSQL-toetsen en de schermtoetsen. De Slotsuite draait nu dezelfde
   meter met de duurmeting van elk been van haar eigen ronde, en de registers
   in een nieuwe map van die ronde. Deze toets leest ci.yml als tekst. */
function veranderbereikUitKeten() {
  const job = ciJob('dekking');
  const stap = /\n {6}- name: Het veranderbereik [^\n]*\n {8}if: always\(\)\n {8}run: \|\n((?: {10}[^\n]*\n)+)/.exec(job);
  assert.ok(stap, 'ci.yml heeft nog de vorm die deze toets leest');
  const blok = stap[1].split('\n').map(r => r.slice(10)).filter(Boolean);
  assert.deepEqual(blok.slice(0, 3), ['set -o pipefail', 'rondes=$(find duurmetingen -name .toetsduur -type f | sed \'s/^/--ronde /\' | tr \'\\n\' \' \')', 'test -n "$rondes"']);
  const meter = blok.slice(3).join(' ').replace(/\s*\\\s*/g, ' ').replace(/\s+/g, ' ').trim().split(' ');
  assert.ok(/\n {10}pattern: toetsduur-\*\n {10}path: duurmetingen\n/.test(job), 'de duurmetingen komen uit een download van toetsduur-*');
  /* Hoeveel duurmetingen de keten ophaalt: per upload onder toetsduur-* het
     aantal benen van zijn job. */
  const ci = fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8');
  let benen = 0;
  for (const m of ci.matchAll(/\n {10}name: toetsduur-([\w-]*)(\$\{\{ matrix\.(\w+) \}\})?\n {10}path: \.toetsduur\n/g)) {
    const voor = ci.slice(0, m.index);
    const jobnaam = [...voor.matchAll(/\n {2}([\w-]+):\n/g)].pop()[1];
    benen += m[3] ? new RegExp('\\n\\s+' + m[3] + ': \\[([\\w, -]+)\\]\\n').exec(ciJob(jobnaam))[1].split(', ').length : 1;
  }
  return { meter, benen };
}

test('de Slotsuite: het veranderbereik is de stap uit ci.yml, op de journalen en de duurmeting van elk been van deze ronde', () => {
  const { meter, benen } = veranderbereikUitKeten();
  assert.deepEqual(meter, ['node', 'scripts/veranderbereik.js', '--lees', 'journalen/test/routejournaal.log',
    '--lees', 'journalen/scherm/.schermjournaal', '$rondes', '--vastleggen']);
  assert.equal(benen, 17, 'vier scherven, zes ijkingen, de zware toets, de PostgreSQL-toetsen en vijf schermdelen');

  const lagen = lagenVanEenProces();
  const ids = lagen.map(l => l.id);
  const laag = lagen.find(l => l.id === 'dekking');
  const [naam, [cmd, args, env, werkmap]] = laag.stappen[laag.stappen.length - 1];
  assert.equal(naam, 'veranderbereik');
  assert.deepEqual(laag.stappen.map(s => s[0]), ['dekking', 'attributie', 'veranderbereik'], 'in de volgorde van de job dekking');
  assert.equal(cmd, process.execPath);
  assert.equal(werkmap, undefined, 'in de repository, zoals in de keten in de checkout');
  const dekking = laag.stappen[0][1][1];
  const rondes = args.flatMap((a, i) => a === '--ronde' ? [args[i + 1]] : []);
  assert.deepEqual(args, ['scripts/veranderbereik.js', ...dekking.slice(1), ...rondes.flatMap(p => ['--ronde', p]), '--vastleggen'],
    'de journalen van de meters, de duurmetingen op de plek van $rondes, en --vastleggen');
  assert.ok(!JSON.stringify(lagen).includes('--onvolledig'), 'nergens --onvolledig: een halve ronde legt zich niet vast');

  /* De map van de registers: een nieuwe map in de ronde, nooit de repository. */
  const ronde = lagen.find(l => l.id === 'tests').stappen.find(s => s[0] === 'routejournaal samenvoegen')[1][3];
  assert.deepEqual(env, { RTG_VERANDERBEREIK_MAP: path.join(ronde, 'veranderbereik') });
  assert.ok(laag.vers.includes(env.RTG_VERANDERBEREIK_MAP) && !fs.existsSync(env.RTG_VERANDERBEREIK_MAP), 'een verse map van deze ronde');

  /* Elke --ronde is de duurmeting die een been van deze ronde schrijft, en elk
     been staat erin: precies de benen die de keten ophaalt. */
  const producenten = lagen.flatMap(l => (l.stappen || []).map(([, [, , e]]) => (e || {}).RTG_TOETSDUUR).filter(Boolean));
  assert.equal(new Set(rondes).size, rondes.length, 'geen duurmeting twee keer');
  assert.deepEqual([...rondes].sort(), [...producenten].sort(), 'de duurmeting van elk been van de ronde, en geen andere');
  assert.equal(rondes.length, benen, 'zoveel als de keten ophaalt');
  for (const p of rondes) {
    const van = lagen.findIndex(l => (l.vers || []).some(v => p === v || p.startsWith(v + path.sep)));
    assert.ok(van >= 0 && van < ids.indexOf('dekking'), p + ': in een verse map van een laag voor de dekking');
    assert.ok(path.isAbsolute(p) && !p.startsWith(WORTEL + path.sep) && !fs.existsSync(p), p + ': een nieuw pad buiten de repository');
  }
});

/* DE BEDRADING ZELF, zonder een enkele toets: met een duurmeting van elk been
   legt de meter een volle ronde vast in de map van de ronde en niets in de
   repository; ontbreekt er een, dan weigert hij de RONDE en zakt de stap. */
test('de Slotsuite: het veranderbereik legt de ronde vast in de map van de ronde, en zakt als een been ontbreekt', async () => {
  const slot = require('../scripts/slotsuite');
  const vb = require('../scripts/veranderbereik');
  const lagen = lagenVanEenProces();
  const stap = lagen.find(l => l.id === 'dekking').stappen.find(s => s[0] === 'veranderbereik')[1];
  const args = stap[1];
  const map = stap[2].RTG_VERANDERBEREIK_MAP;
  const ronde = path.dirname(map);
  const rondes = args.flatMap((a, i) => a === '--ronde' ? [args[i + 1]] : []);
  const journalen = args.flatMap((a, i) => a === '--lees' ? [args[i + 1]] : []);
  const gevolgd = ['VERANDERBEREIK-KENNIS.json', 'VERANDERBEREIK-RONDE.json'].map(n => path.join(WORTEL, n));
  const was = gevolgd.map(p => fs.readFileSync(p, 'utf8'));
  const toetsen = vb.alleToetsen();
  const route = JSON.parse(fs.readFileSync(path.join(WORTEL, 'ROUTEBRON.json'), 'utf8')).perRoute.find(r => r.route && r.bestand).route;
  assert.ok(!fs.existsSync(ronde), 'een nieuwe ronde');
  try {
    rondes.forEach((p, i) => {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, toetsen.filter((t, k) => k % rondes.length === i).map(t => t + '\t10\tnormaal\tproef\n').join(''));
    });
    fs.writeFileSync(journalen[0], 'TOETS ' + route + ' ' + toetsen[0] + '\n');
    fs.writeFileSync(journalen[1], '');
    let r = await draaiFixture(...stap);
    assert.equal(r.ok, true, r.uit);
    const vast = JSON.parse(fs.readFileSync(path.join(map, 'VERANDERBEREIK-RONDE.json'), 'utf8'));
    assert.equal(vast.gemeten.rondeVolledig, true, 'elk toetsbestand staat in een duurmeting van een been');
    assert.equal(vast.gemeten.toetsenInDezeRonde, toetsen.length);
    assert.deepEqual(vast.bronnen.rondeRegisters.map(p => path.resolve(WORTEL, p)), rondes, 'de duurmeting van elk been');
    assert.deepEqual(vast.bronnen.journalen.map(p => path.resolve(WORTEL, p)), journalen, 'de journalen van de ronde');
    assert.ok(fs.existsSync(path.join(map, 'VERANDERBEREIK-KENNIS.json')));
    assert.deepEqual(gevolgd.map(p => fs.readFileSync(p, 'utf8')), was, 'de gevolgde registers in de repository bleven zoals ze waren');

    fs.rmSync(map, { recursive: true });
    fs.rmSync(rondes[rondes.length - 1]);
    r = await draaiFixture(...stap);
    assert.equal(r.code, 1, 'een been zonder duurmeting laat de stap zakken: ' + r.uit);
    assert.match(r.uit, /GEWEIGERD voor VERANDERBEREIK-RONDE\.json/);
    assert.equal(fs.existsSync(path.join(map, 'VERANDERBEREIK-RONDE.json')), false, 'en een halve ronde legt zich niet vast');
  } finally {
    fs.rmSync(ronde, { recursive: true, force: true });
    gevolgd.forEach((p, i) => { if (fs.readFileSync(p, 'utf8') !== was[i]) fs.writeFileSync(p, was[i]); });
  }
});

test('het veranderbereik volgt ci.yml en weigert wat het niet als de keten kan draaien', () => {
  const slot = require('../scripts/slotsuite');
  assert.equal(typeof slot.veranderbereikVanKeten, 'function', 'de Slotsuite leidt het veranderbereik niet af uit ci.yml');
  const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8');
  const ronde = path.join(os.tmpdir(), 'rtg-veranderbereik-proef');
  const vervang = (van, naar, tekst) => {
    const t = tekst || bron;
    assert.equal(t.split(van).length, 2, 'precies een keer in ci.yml: ' + van);
    return t.replace(van, () => naar);
  };
  const vb = slot.veranderbereikVanKeten(bron, ronde);
  assert.deepEqual(vb.vers, [path.join(ronde, 'veranderbereik')]);
  assert.equal(vb.stappen[0][1][1].filter(a => a === '--ronde').length, 17);
  const kop = '      - name: Het veranderbereik (van welke toets weten we welke BESTANDEN hij dekt)\n        if: always()\n';
  const zoek = 'rondes=$(find duurmetingen -name .toetsduur -type f | sed \'s/^/--ronde /\' | tr \'\\n\' \' \')\n          test -n "$rondes"\n          node scripts/veranderbereik.js';
  const staart = '            --lees journalen/scherm/.schermjournaal \\\n            $rondes --vastleggen\n';
  for (const [naam, tekst, fout] of [
    ['twee stappen', vervang('      - name: De veranderbereikmeting bewaren\n',
      '      - run: node scripts/veranderbereik.js --lees journalen/test/routejournaal.log\n      - name: De veranderbereikmeting bewaren\n'), /2 stappen/],
    ['--onvolledig', vervang(staart, staart.replace('--vastleggen', '--vastleggen --onvolledig')), /--onvolledig/],
    ['een andere voorwaarde', vervang(kop, kop.replace('always()', 'success()')), /voorwaarde/],
    ['een eigen shell', vervang(kop, kop + '        shell: sh\n'), /eigen shell/],
    ['een extra regel in het blok', vervang(zoek, zoek.replace('test -n "$rondes"\n', 'test -n "$rondes"\n          echo tussendoor\n')), /run-blok/],
    ['de duurmetingen als een woord', vervang(staart, staart.replace('$rondes', '"$rondes"')), /meer dan de journalen en de duurmetingen: .*variabele/],
    ['een geheim bij de stap', vervang(staart, staart + '        env:\n          RTG_X: ${{ secrets.X }}\n'), /meer dan de journalen en de duurmetingen: .*geheim/],
    ['een stap die zelf zijn map kiest', vervang(staart, staart + '        env:\n          RTG_VERANDERBEREIK_MAP: elders\n'), /kiest zelf/],
    ['een journaal dat de meters niet lezen', vervang(staart, staart.replace('journalen/scherm/.schermjournaal', 'journalen/elders.log')), /geen journaal van de meters/],
    ['zoeken in een andere map', vervang(zoek, zoek.replace('find duurmetingen', 'find elders')), /precies een download/],
    ['een ander bestand zoeken', vervang(zoek, zoek.replace('-name .toetsduur', '-name pg.toetsduur')), /niet altijd precies pg\.toetsduur/],
    ['samenvoegen bij de download', vervang('          pattern: toetsduur-*\n          path: duurmetingen\n',
      '          pattern: toetsduur-*\n          path: duurmetingen\n          merge-multiple: true\n'), /download is niet een patroon uit deze run, zonder samenvoegen/],
    ['een duurmeting alleen na een fout', vervang('      - name: De duurmeting van PostgreSQL bewaren\n        if: always()\n',
      '      - name: De duurmeting van PostgreSQL bewaren\n        if: failure()\n'), /niet altijd precies/],
    ['een job waar dekking niet op wacht', vervang('needs: [preflight, toetsscherf, ijkingen, keuringen, zware]', 'needs: [preflight, toetsscherf, ijkingen, zware]'), /wacht er niet op/],
    ['een job zonder been hier', vervang('          name: pr-voorbereiding\n          path: .release/pr-voorbereiding/\n',
      '          name: toetsduur-voorbereiding\n          path: .toetsduur\n'), /geen been/],
    ['een been dat elders schrijft dan de job uploadt', vervang('RTG_TOETSDUUR: ${{ github.workspace }}/.toetsduur', 'RTG_TOETSDUUR: ${{ github.workspace }}/pg.toetsduur'),
      /schrijven hun duurmeting niet in \.toetsduur/],
    ['een been dat de keten niet ophaalt', vervang('name: toetsduur-zwaar-${{ matrix.zwaar }}', 'name: duurzwaar-${{ matrix.zwaar }}'), /niet ophaalt: zware/]
  ]) assert.throws(() => slot.veranderbereikVanKeten(tekst, ronde), fout, naam);
});

/* De ladder: het veranderbereik draait nu in de Slotsuite en telt lokaal, met
   niets dat lokaal ontbreekt. De rij van ci.yml blijft in de lokale keten een
   rij van de keten (artefact): die draait hem niet zelf. */
test('de lokale keten en de ladder: het veranderbereik telt als lokaal', () => {
  const ci = require('../scripts/ci-lokaal');
  const ladder = require('../scripts/bewijsladder');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const rijen = ci.plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  assert.deepEqual(rijen.filter(r => r.doel === 'scripts/veranderbereik.js').map(r => [r.gat.werkstroom, r.stand, r.oordeel.soortReden]),
    [['ci.yml', 'niet-lokaal', 'artefact']], 'de lokale keten draait hem niet zelf');
  const uit = ladder.meet();
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/veranderbereik.js');
  assert.equal(m.lokaal, true, 'het veranderbereik draait in de Slotsuite');
  assert.deepEqual((m.lokaalNiet || []).map(x => x.soortReden), [],
    'de job dekking en de lokale meter lezen beide de volledige historie');
  const zonder = ladder.meet({ lagen: LAGEN.map(l => l.id !== 'dekking' ? l : Object.assign({}, l, { stappen: l.stappen.filter(s => s[0] !== 'veranderbereik') })) });
  assert.equal(zonder.telling.alleenKeten, uit.telling.alleenKeten + 1);
  const keten = u => u.sporten.flatMap(s => s.mechanismen).filter(x => !x.lokaal).map(x => x.doel);
  assert.deepEqual([...new Set(keten(zonder))].filter(d => !keten(uit).includes(d)), ['scripts/veranderbereik.js']);
});

/* DE BEPROEVING IN DE VORM VAN DE KETEN. In ronde.yml draait de job
   `beproeving` de storm als `npm run beproeving`, met de omgeving van de job
   (RTG_BEPROEVING_NODE_MAJOR) en zonder bouwsel of motor. De laag hier draaide
   `node scripts/beproeving.js` met de hand en zonder die omgeving: de lokale
   keten liet de rij dan liggen (andere-vorm), en de bewijsladder telde de
   storm als keten. Nu leidt de Slotsuite de stap af uit ronde.yml, met het
   merk van die rij. Drie dingen: de stap is de rij (opdracht, omgeving, node,
   merk), de lokale keten heet hem gedekt, en de ladder telt hem lokaal met
   alleen de rij van performance-debt in lokaalNiet. */
test('de Slotsuite: de beproeving draait de storm in de vorm van ronde.yml#beproeving', () => {
  const W = require('../scripts/lib/werkstroom');
  const ci = require('../scripts/ci-lokaal');
  const ladder = require('../scripts/bewijsladder');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const tekst = fs.readFileSync(path.join(WORTEL, '.github/workflows/ronde.yml'), 'utf8');
  const gaten = W.poortenVan('ronde.yml', tekst).filter(g => g.job === 'beproeving' && g.doel === 'scripts/beproeving.js');
  assert.equal(gaten.length, 1, 'een storm in de job beproeving');
  const g = gaten[0];
  const laag = LAGEN.find(l => l.id === 'beproeving');
  assert.equal(laag.hard, true);
  assert.equal(laag.stappen.length, 1);
  const [naam, [cmd, args, env, werkmap, grens, haken], merk] = laag.stappen[0];
  assert.equal(naam, 'de storm');
  assert.equal(cmd, process.execPath);
  assert.deepEqual(args, ['scripts/beproeving.js'], 'npm run beproeving is in package.json precies dit');
  assert.deepEqual(env, W.stapOmgeving(g), 'de omgeving van de job');
  assert.equal(env.RTG_BEPROEVING_NODE_MAJOR, '26');
  assert.deepEqual([werkmap, grens, haken], [undefined, Number(/^  beproeving:\n(?: {4}.*\n)*? {4}timeout-minutes: (\d+)\n/m.exec(tekst)[1]) * 60000, undefined],
    'geen werkmap en geen haken; de grens van de job, gelezen en niet overgetypt');
  assert.deepEqual(merk, { keten: { werkstroom: 'ronde.yml', regel: g.regel, doel: 'scripts/beproeving.js' } });
  assert.deepEqual(laag.eist, [NODE_EIS], 'de node die setup-node in de job zet');

  const rijen = ci.plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  assert.deepEqual(rijen.filter(r => r.doel === 'scripts/beproeving.js').map(r => [r.gat.job, r.stand]).sort(),
    [['beproeving', 'gedekt'], ['performance-debt', 'niet-lokaal']]);

  const uit = ladder.meet();
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/beproeving.js');
  assert.equal(m.lokaal, true, 'de storm draait in de Slotsuite in de vorm van de keten');
  assert.equal(m.andereVorm, undefined);
  assert.deepEqual(m.lokaalNiet.map(x => [x.rij, x.soortReden]), W.poortenVan('ronde.yml', tekst).filter(p => p.job === 'performance-debt' && p.doel === 'scripts/beproeving.js').map(p => ['ronde.yml:' + p.regel, 'checkout']),
    'alleen de storm van performance-debt, die een andere commit uitcheckt');
  const hand = ladder.meet({ lagen: LAGEN.map(l => l !== laag ? l : Object.assign({}, l, { stappen: [['de storm', [process.execPath, ['scripts/beproeving.js']]]] })) });
  assert.equal(hand.telling.alleenKeten, uit.telling.alleenKeten + 1);
  const keten = u => u.sporten.flatMap(s => s.mechanismen).filter(x => !x.lokaal).map(x => x.doel);
  assert.deepEqual([...new Set(keten(hand))].filter(d => !keten(uit).includes(d)), ['scripts/beproeving.js']);
});

test('de beproevingslaag volgt ronde.yml en weigert wat hij niet als de keten kan draaien', () => {
  const slot = require('../scripts/slotsuite');
  assert.equal(typeof slot.beproevingVanKeten, 'function', 'de Slotsuite leidt de beproeving niet af uit ronde.yml');
  const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/ronde.yml'), 'utf8');
  const scripts = require('../scripts/lib/werkstroom').pakketScripts();
  const vervang = (van, naar, tekst = bron) => {
    assert.equal(tekst.split(van).length, 2, 'precies een keer in ronde.yml: ' + van);
    return tekst.replace(van, () => naar);
  };
  assert.deepEqual(slot.beproevingVanKeten(bron, scripts).stappen.map(s => s[1][1]), [['scripts/beproeving.js']]);
  const storm = '      - name: De Beproeving (sqlite-schaal)\n        run: npm run beproeving 2>&1 | tee beproeving.log\n';
  const kop = '  beproeving:\n    needs: voorbereiding\n    if: github.event_name';
  const npmci = '      # actueel NIET_GEMETEN-register op in plaats van het ingecheckte oude.\n      - run: npm ci\n';
  const node = '"GEEN BASIS".\n          fetch-depth: 0\n      - uses: actions/setup-node@';
  const binding = '          RTG_BEPROEVING_EXPECTED_COMMIT: ${{ github.sha }}\n        run: node scripts/beproeving-ci-bewijs.js --voorbereiden\n';
  const SCHIL = '        shell: bash -e scripts/nep.sh {0}\n';
  const JOBKOP = '    timeout-minutes: 60\n    env:\n      # Alleen wat ELKE stap';
  const CHECKOUT = '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1\n';
  /* Wat `npm ci` in de wortel uit package.json draait (npm 11: de drie
     dependencies-haken in de reify van arborist, de zeven daarna in
     lib/commands/ci.js). Hier overgetypt en niet uit de Slotsuite gelezen:
     een haak die daar van de lijst valt, moet hier zakken. */
  const NPM_CI_HAKEN = ['predependencies', 'dependencies', 'postdependencies', 'preinstall', 'install', 'postinstall',
    'prepublish', 'preprepare', 'prepare', 'postprepare'];
  const REF = '          ref: ${{ github.sha }}\n          persist-credentials: false\n          # Het verval';
  const APT = '      - run: sudo apt-get update -qq && sudo apt-get install -y -qq libxml2-utils\n';
  const HAAK = Object.assign({}, scripts, { prepare: 'npm run build' });
  const BLOK = regels => '- run: |\n' + regels.map(r => '          ' + r + '\n').join('');
  for (const [naam, tekst, sc, fout] of [
    ['geen job beproeving', vervang(kop, kop.replace('beproeving:', 'storm:')), scripts, /geen job beproeving/],
    ['twee stormen', vervang(storm, storm + storm.replace('(sqlite-schaal)', '(nog eens)')), scripts, /2 stappen scripts\/beproeving\.js/],
    ['een ander npm-script', vervang(storm, storm.replace('run beproeving ', 'run beproeving:streng ')), scripts, /geen kale aanroep/],
    ['package.json draait iets anders', bron, Object.assign({}, scripts, { beproeving: 'node --max-old-space-size=8192 scripts/beproeving.js' }), /geen kale aanroep/],
    ['een haak', bron, Object.assign({}, scripts, { prebeproeving: 'node scripts/build.js' }), /prebeproeving/],
    ['een werkmap', vervang(storm, storm + '        working-directory: server\n'), scripts, /werkmap/],
    ['een andere schil', vervang(storm, storm + '        shell: sh\n'), scripts, /pipefail/],
    ['zonder pipefail', vervang('defaults:\n  run:\n    shell: bash\n', ''), scripts, /pipefail/],
    ['een voorwaarde', vervang(storm, storm.replace('        run:', '        if: always()\n        run:')), scripts, /voorwaarde/],
    ['meer in het blok', vervang(storm, storm.replace('tee beproeving.log', 'grep -v ruis')), scripts, /run-blok/],
    /* Naherstel 1 van de maat, tegenkeuring, code: elke weigering een eigen
       vorm. Zonder de telling van de regels (mutant B11), met elke lognaam
       (B12), zonder continue-on-error (B4) of zonder de standaard van de job
       (B20) aanvaardde de Slotsuite elk van deze, en zei ze dat ze de storm in
       de vorm van de keten draait terwijl de keten meer eist of minder telt. */
    ['een tweede regel na de storm', vervang(storm, storm.replace('        run: npm run beproeving 2>&1 | tee beproeving.log\n',
      '        run: |\n          npm run beproeving 2>&1\n          test -s BEPROEVING.json\n')), scripts, /run-blok/],
    ['iets achter tee', vervang(storm, storm.replace('tee beproeving.log', 'tee beproeving.log && grep -q PASS beproeving.log')), scripts, /run-blok/],
    /* Naherstel 2 van de maat, tegenkeuring, code: ook iets VOOR de storm op
       zijn regel. Met een log die elke ` | tee ` op de regel aanvaardt (mutant
       BN-tee-overal) hield de Slotsuite het merk van de rij, terwijl de keten
       de storm in server/ draait, helemaal niet, of na iets anders. */
    ['een andere map voor de storm', vervang(storm, storm.replace('run: npm run beproeving', 'run: cd server && npm run beproeving')), scripts, /run-blok/],
    ['de storm draait niet', vervang(storm, storm.replace('run: npm run beproeving', 'run: true || npm run beproeving')), scripts, /run-blok/],
    ['iets anders voor de storm', vervang(storm, storm.replace('run: npm run beproeving', 'run: echo x; npm run beproeving')), scripts, /run-blok/],
    ['de storm mag zakken', vervang(storm, storm + '        continue-on-error: true\n'), scripts, /voorwaarde/],
    ['een andere schil als standaard van de job', vervang('    timeout-minutes: 60\n    env:\n      # Alleen wat ELKE stap',
      '    timeout-minutes: 60\n    defaults:\n      run:\n        shell: sh\n    env:\n      # Alleen wat ELKE stap'), scripts, /pipefail/],
    ['een ketenwaarde', vervang(storm, storm + '        env:\n          RTG_X: ${{ github.sha }}\n'), scripts, /kan hier niet draaien/],
    ['een voorziening', vervang(storm, storm + '        env:\n          DATABASE_URL: postgres://localhost/rtg\n'), scripts, /vraagt postgres/],
    ['een matrix', vervang('    timeout-minutes: 60\n    env:\n      # Alleen wat ELKE stap', '    timeout-minutes: 60\n    strategy:\n      matrix:\n        x: [1, 2]\n    env:\n      # Alleen wat ELKE stap'), scripts, /matrix/],
    ['een pakket buiten PROGRAMMA', vervang(storm, '      - run: sudo apt-get update -qq && sudo apt-get install -y -qq figlet\n' + storm), scripts, /het pakket figlet/],
    /* Naherstel 2 van de maat, tegenkeuring, code: WAT VOOR DE STORM STAAT. De
       laag zei "de job bouwt niets", maar keek er niet naar: met een bouw, een
       naam of map naar GITHUB_ENV of GITHUB_PATH, of een klaargezette
       BEPROEVING.json voor de storm hield de Slotsuite het merk van de rij,
       terwijl de keten dan een ander experiment draait. Net zo een stap ervoor
       onder een voorwaarde of die mag zakken, en een job die mag zakken. */
    ['een bouw voor de storm', vervang(storm, '      - run: npm run build\n' + storm), scripts, /voor de storm/],
    ['een naam naar GITHUB_ENV voor de storm', vervang(storm, '      - run: echo "RTG_BEPROEVING_SCHAAL=klein" >> "$GITHUB_ENV"\n' + storm), scripts, /voor de storm/],
    ['NODE_OPTIONS naar GITHUB_ENV voor de storm', vervang(storm, '      - run: echo "NODE_OPTIONS=--max-old-space-size=512" >> "$GITHUB_ENV"\n' + storm), scripts, /voor de storm/],
    ['een map naar GITHUB_PATH voor de storm', vervang(storm, '      - run: echo "$PWD/nep" >> "$GITHUB_PATH"\n' + storm), scripts, /voor de storm/],
    ['een klaargezette BEPROEVING.json', vervang(storm, '      - run: cp .release/oud.json BEPROEVING.json\n' + storm), scripts, /voor de storm/],
    ['npm ci met meer', vervang(npmci, npmci.replace('npm ci\n', 'npm ci && npm run build\n')), scripts, /voor de storm/],
    ['npm ci mag zakken', vervang(npmci, npmci.replace('npm ci\n', 'npm ci\n        continue-on-error: true\n')), scripts, /voor de storm/],
    ['npm ci in een eigen werkmap', vervang(npmci, npmci.replace('npm ci\n', 'npm ci\n        working-directory: server\n')), scripts, /voor de storm/],
    ['npm ci met een omgeving', vervang(npmci, npmci + '        env:\n          npm_config_omit: dev\n'), scripts, /voor de storm.*npm_config_omit/],
    ['de binding met meer omgeving', vervang(binding, binding.replace('        run:', '          NODE_OPTIONS: --require=./nep.js\n        run:')), scripts, /voor de storm.*zet NODE_OPTIONS in/],
    ['setup-node onder een voorwaarde', vervang(node, node.replace('- uses:', '- if: false\n        uses:')), scripts, /voor de storm/],
    ['een andere actie voor de storm', vervang(storm, '      - uses: actions/cache@v4\n        with:\n          path: public/dist\n          key: bouwsel\n' + storm), scripts, /voor de storm/],
    ['de job mag zakken', vervang('    timeout-minutes: 60\n    env:\n      # Alleen wat ELKE stap', '    timeout-minutes: 60\n    continue-on-error: true\n    env:\n      # Alleen wat ELKE stap'), scripts, /job mag zakken/],
    ['een grens die een expressie is', vervang('    timeout-minutes: 60\n    env:\n      # Alleen wat ELKE stap', '    timeout-minutes: ${{ inputs.grens }}\n    env:\n      # Alleen wat ELKE stap'), scripts, /grens/],
    ['een grens van nul op de storm', vervang(storm, storm + '        timeout-minutes: 0\n'), scripts, /grens/],
    /* Slotherstel van de maat, tegenkeuring 3, code: DE SCHIL VOOR DE STORM.
       De kop belooft dat elke stap voor de storm zonder eigen schil is, en geen
       geval hier had er een. Zonder die regel (mutant SB5), of met de
       inrichting ervoor (N3), aanvaardde de Slotsuite `npm ci`, de binding of
       een apt-inrichting onder `shell: bash -e scripts/nep.sh {0}`, en hield ze
       het merk van de rij, terwijl in de keten dan eerst nep.sh draait. */
    ['npm ci in een eigen schil', vervang(npmci, npmci + SCHIL), scripts, /voor de storm/],
    ['de binding in een eigen schil', vervang(binding, binding + SCHIL), scripts, /voor de storm/],
    ['een inrichting in een eigen schil', vervang(storm, APT + SCHIL + storm), scripts, /voor de storm/],
    /* En de schil die een stap ERFT. De storm las de eerste gezette waarde van
       de stap, de standaard van de job en die van de werkstroom; de stappen
       ervoor alleen hun eigen `shell:`. Met de storm zelf op `shell: bash` en
       een eigen standaardschil van de job of de werkstroom draaiden de binding
       en npm ci in de keten onder die schil, en hield de Slotsuite het merk. */
    ['een eigen standaardschil van de job, de storm zelf in bash', vervang(JOBKOP, JOBKOP.replace('    env:\n', '    defaults:\n      run:\n' + SCHIL + '    env:\n'),
      vervang(storm, storm + '        shell: bash\n')), scripts, /voor de storm.*schil/],
    ['een eigen standaardschil van de werkstroom, de storm zelf in bash', vervang('defaults:\n  run:\n    shell: bash\n', 'defaults:\n  run:\n' + SCHIL.slice(4),
      vervang(storm, storm + '        shell: bash\n')), scripts, /voor de storm.*schil/],
    /* Naherstel van de slotkeuring, vondst 3: GitHub voegt de standaarden per
       sleutel samen. Een job met `defaults: run: {}` zet geen schil, dus de
       eigen standaardschil van de werkstroom geldt daar nog. Telde die niet
       meer zodra de job een defaults-blok heeft (mutant KS13), dan hield de
       Slotsuite het merk terwijl de binding en npm ci onder nep.sh draaien. */
    ['een eigen standaardschil van de werkstroom onder een job met defaults zonder schil', vervang('defaults:\n  run:\n    shell: bash\n', 'defaults:\n  run:\n' + SCHIL.slice(4),
      vervang(JOBKOP, JOBKOP.replace('    env:\n', '    defaults:\n      run: {}\n    env:\n'), vervang(storm, storm + '        shell: bash\n'))), scripts,
      /voor de storm staat "Bron, runtime en schone commit binden" \(de stap draait in de schil "bash -e scripts\/nep\.sh \{0\}"/],
    /* En `shell:` zonder waarde is in YAML null: gezet, en geen bash. Las de
       laag dat als ongezet (KS12), dan ging de stap door zonder dat hier te
       lezen is welke schil de keten hem dan geeft. */
    ['npm ci met een lege schil', vervang(npmci, npmci + '        shell:\n'), scripts, /voor de storm staat "npm ci" \(de stap draait in de schil null en niet in bash\)/],
    /* Slotherstel, tegenkeuring 3, code: PRECIES EEN REGEL. `npm ci && npm run
       build` op een regel weigert op de vergelijking van die regel met de
       lijst, niet op de telling. Zonder de telling (mutant SB7), of met alleen
       de laatste regel (SB7b), aanvaardde de Slotsuite een blok van twee
       regels: de bouw voor de storm in zijn gewoonste vorm. */
    ['npm ci en dan een bouw, op twee regels', vervang(npmci, npmci.replace('- run: npm ci\n', '- run: |\n          npm ci\n          npm run build\n')), scripts, /voor de storm/],
    ['een bouw en dan npm ci, op twee regels', vervang(npmci, npmci.replace('- run: npm ci\n', '- run: |\n          npm run build\n          npm ci\n')), scripts, /voor de storm/],
    /* Slotherstel, tegenkeuring 3, code: EEN TWEEDE CHECKOUT. Elke checkout
       stond op de lijst, en voor de commit telde de eerste. Met na de checkout
       van de run nog een van main draait de keten de storm van main, en hield
       de Slotsuite het merk. Alleen de eerste checkout van de job mag er
       staan: een tweede weigert in elke volgorde, ook in een eigen map. */
    ['de commit van de run en daarna main', vervang(storm, CHECKOUT + '        with:\n          ref: main\n' + storm), scripts, /voor de storm.*tweede checkout/],
    ['main en daarna de commit van de run', vervang(REF, REF.replace('${{ github.sha }}', 'main'),
      vervang(storm, CHECKOUT + '        with:\n          ref: ${{ github.sha }}\n' + storm)), scripts, /voor de storm.*tweede checkout/],
    ['een tweede checkout in een eigen map', vervang(storm, CHECKOUT + '        with:\n          path: tooling\n' + storm), scripts, /voor de storm.*tweede checkout/],
    /* Naherstel van de slotkeuring, vondst 3: de drie gevallen hierboven zetten
       de tweede checkout direct voor de storm, met een andere ref dan de
       eerste. Weigerde de laag alleen de stap direct voor de storm (mutant
       KC7), of alleen een andere ref (KC4), dan ging een checkout van main in
       tooling/ voor npm ci door, of dezelfde commit nog eens in tooling/. In
       de wortel hield de werkplaats (scripts/lib/werkstroom.js) die twee nog
       tegen; in een eigen map niets. */
    ['een tweede checkout van main in een eigen map, voor npm ci', vervang(npmci, CHECKOUT + '        with:\n          ref: main\n          path: tooling\n' + npmci), scripts,
      /voor de storm.*tweede checkout/],
    ['een tweede checkout van dezelfde commit in een eigen map', vervang(storm, CHECKOUT + '        with:\n          ref: ${{ github.sha }}\n          path: tooling\n' + storm), scripts,
      /voor de storm.*tweede checkout/],
    /* Slotherstel, tegenkeuring 3, code: DE LEVENSCYCLUS VAN npm ci. De laag
       weigerde een haak van de storm zelf (prebeproeving) en keek niet naar
       wat `npm ci` uit package.json draait. Met `"prepare": "npm run build"`
       of een postinstall die BEPROEVING.json klaarzet, bouwt de keten voor de
       storm en de Slotsuite niet. Een geval per haak, en elk noemt zijn haak. */
    ...NPM_CI_HAKEN.map(h => ['npm ci draait de haak ' + h, bron, Object.assign({}, scripts, { [h]: 'npm run build' }),
      new RegExp('voor de storm staat npm ci.*: de haak ' + h + ' uit package\\.json;')]),
    /* Naherstel van de slotkeuring, vondst 2: WAARAAN npm ci HERKEND WORDT. De
       haakcontrole hangt aan de stap `npm ci`, en die stond hier in een vorm:
       de kale stap, direct voor de storm. Las de laag de kale run-tekst
       (mutant KH22), alleen de stap direct voor de storm (KH24) of alleen een
       stap zonder eigen `shell:` (KH25), dan hield ze met een haak in
       package.json het merk van de rij. Drie vormen erbij, elk met de haak
       prepare; zonder de haak volgt de laag elk van de drie (hieronder). */
    ['een haak, en npm ci met shell: bash', vervang(npmci, npmci + '        shell: bash\n'), HAAK, /voor de storm staat npm ci.*: de haak prepare uit package\.json;/],
    ['een haak, en npm ci in een blok met een commentaarregel', vervang(npmci, npmci.replace('- run: npm ci\n', BLOK(['# installeren', 'npm ci']))), HAAK,
      /voor de storm staat npm ci.*: de haak prepare uit package\.json;/],
    ['een haak, en een inrichting tussen npm ci en de storm', vervang(storm, APT + storm), HAAK, /voor de storm staat npm ci.*: de haak prepare uit package\.json;/],
    /* En PRECIES EEN REGEL, ook als elke regel op de lijst staat (KR4): npm ci
       twee keer, of de binding en npm ci in een blok. Zo'n blok is niet
       precies `npm ci`, dus de haakcontrole slaat het over; het weigert op
       de telling, met of zonder haak. */
    ...[scripts, HAAK].flatMap(sc => [
      ['npm ci twee keer in een blok', vervang(npmci, npmci.replace('- run: npm ci\n', BLOK(['npm ci', 'npm ci']))), sc,
        /voor de storm staat "npm ci\\nnpm ci" \(het run-blok is niet precies `npm ci` of de binding\)/],
      ['de binding en npm ci in een blok', vervang(binding, binding.replace('run: node scripts/beproeving-ci-bewijs.js --voorbereiden\n',
        BLOK(['node scripts/beproeving-ci-bewijs.js --voorbereiden', 'npm ci']).slice(2)), vervang(npmci, npmci.replace('      - run: npm ci\n', ''))), sc,
        /voor de storm staat "Bron, runtime en schone commit binden" \(het run-blok is niet precies `npm ci` of de binding\)/]]),
    /* Slotherstel, tegenkeuring 3, code: EEN LEGE OMGEVING. `env:` zonder
       inhoud is in YAML null. Op npm ci of de binding viel de Slotsuite daar
       bij het laden op met een TypeError (Object.keys van null), en de
       bewijsladder zakte mee zonder te zeggen wat er mis is. Nu een weigering
       die de stap en de omgeving noemt. */
    ['npm ci met een lege omgeving', vervang(npmci, npmci + '        env:\n'), scripts, /voor de storm staat "npm ci" \(de omgeving \(env\) van de stap is leeg/],
    ['de binding met een lege omgeving', vervang(binding, binding.replace('          RTG_BEPROEVING_EXPECTED_COMMIT: ${{ github.sha }}\n', '')), scripts,
      /voor de storm staat "Bron, runtime en schone commit binden" \(de omgeving \(env\) van de stap is leeg/],
    ['npm ci met een lijst als omgeving', vervang(npmci, npmci + '        env: [a, b]\n'), scripts, /voor de storm staat "npm ci" \(de omgeving \(env\) van de stap is leeg of geen tabel/]
  ]) assert.throws(() => slot.beproevingVanKeten(tekst, sc), fout, naam);
  /* Wat de laag wel volgt: de inrichting die inrichtingVan leest (een pakket
     dat PROGRAMMA kent, als eis), en de grens van de stap of de job, de
     kleinste, met 360 minuten als de standaard van GitHub. De echte job heeft
     er een, en zonder die stond hier de 90 minuten van elke andere stap. */
  const grens = (tekst, sc = scripts) => slot.beproevingVanKeten(tekst, sc).stappen.map(s => s[1][4]);
  const job = Number(/^  beproeving:\n(?: {4}.*\n)*? {4}timeout-minutes: (\d+)\n/m.exec(bron)[1]);
  assert.deepEqual(grens(bron), [job * 60000], 'de grens van de job, gelezen en niet overgetypt');
  assert.deepEqual(grens(vervang(storm, storm + '        timeout-minutes: 5\n')), [5 * 60000], 'de grens van de stap, als die kleiner is');
  assert.deepEqual(grens(vervang(storm, storm + '        timeout-minutes: 500\n')), [job * 60000], 'de job houdt de stap in');
  assert.deepEqual(grens(vervang('    timeout-minutes: ' + job + '\n    env:\n      # Alleen wat ELKE stap', '    env:\n      # Alleen wat ELKE stap')), [360 * 60000],
    'zonder grens de standaard van GitHub');
  /* `shell: bash` is de schil die de werkstroom al als standaard zet: op een
     stap voor de storm of als standaard van de job is dat geen eigen schil. */
  assert.deepEqual(grens(vervang(npmci, npmci + '        shell: bash\n')), [job * 60000], 'npm ci met shell: bash is dezelfde stap');
  assert.deepEqual(grens(vervang(npmci, npmci.replace('- run: npm ci\n', BLOK(['# installeren', 'npm ci'])))), [job * 60000],
    'een commentaarregel in het blok van npm ci is dezelfde stap');
  assert.deepEqual(grens(vervang(JOBKOP, JOBKOP.replace('    env:\n', '    defaults:\n      run:\n        shell: bash\n    env:\n'))), [job * 60000],
    'bash als standaard van de job is geen eigen schil');
  /* Zonder `npm ci` voor de storm draait geen van die haken in de job, en een
     haak die npm ci niet draait (prepack) is er geen van. */
  assert.deepEqual(grens(bron, Object.assign({}, scripts, { prepack: 'npm run build', postbuild: 'npm run build' })), [job * 60000], 'prepack en postbuild draait npm ci niet');
  assert.deepEqual(grens(vervang(npmci, npmci.replace('      - run: npm ci\n', '')), Object.assign({}, scripts, { prepare: 'npm run build' })), [job * 60000],
    'zonder npm ci voor de storm draait prepare daar niet');
  /* En de haak die niet in package.json staat: met een binding.gyp in de
     wortel draait npm ci `node-gyp rebuild`. De wortel is het derde argument. */
  const gyp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gyp-'));
  try {
    assert.deepEqual(slot.beproevingVanKeten(bron, scripts, gyp).stappen.map(s => s[1][4]), [job * 60000], 'een wortel zonder binding.gyp');
    fs.writeFileSync(path.join(gyp, 'binding.gyp'), '{}\n');
    assert.throws(() => slot.beproevingVanKeten(bron, scripts, gyp), /voor de storm staat npm ci.*node-gyp rebuild/);
    assert.deepEqual(slot.beproevingVanKeten(vervang(npmci, npmci.replace('      - run: npm ci\n', '')), scripts, gyp).stappen.map(s => s[1][4]), [job * 60000],
      'zonder npm ci voor de storm bouwt niemand hem');
  } finally { fs.rmSync(gyp, { recursive: true, force: true }); }
  const apt = slot.beproevingVanKeten(vervang(storm, APT + storm), scripts);
  assert.deepEqual(apt.eist, [NODE_EIS, 'programma:xmllint'].sort(), 'een inrichting voor de storm wordt een eis');
});

/* HET PAD DAT DE SLOTSUITE ZELF LOOPT (naherstel van de slotkeuring, vondst 1).
   De toets hierboven geeft `scripts` en de wortel mee, en de Slotsuite doet dat
   niet: zij roept beproevingVanKeten(tekst) aan, en dan komen de haken uit
   W.pakketScripts() en staat binding.gyp in haar eigen wortel. Een mutant die
   alleen een meegegeven `scripts` las, of binding.gyp alleen in een meegegeven
   wortel zocht (KH16, KH15), overleefde daardoor elke toets, terwijl de
   Slotsuite dan met `"prepare": "npm run build"` in package.json gewoon laadt
   en het merk van de rij houdt. Hier dus zonder tweede en derde argument, met
   package.json en de wortel zoals de Slotsuite ze leest: W.pakketScripts en
   fs.existsSync, voor de duur van een aanroep vervangen. En een keer het laden
   zelf, in een eigen proces: daar staat de aanroep die de laag vult. */
test('de beproevingslaag weigert een haak van npm ci en een binding.gyp ook op het pad van de Slotsuite zelf', () => {
  const slot = require('../scripts/slotsuite');
  const W = require('../scripts/lib/werkstroom');
  const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/ronde.yml'), 'utf8');
  const GYP = path.join(WORTEL, 'binding.gyp');
  const echt = { scripts: W.pakketScripts, bestaat: fs.existsSync };
  assert.equal(echt.bestaat(GYP), false, 'de wortel heeft geen binding.gyp; anders zegt deze toets niets');
  const zelf = (haken, gyp) => {
    W.pakketScripts = () => Object.assign({}, echt.scripts(), haken);
    fs.existsSync = p => (p === GYP ? gyp : echt.bestaat(p));
    try { return slot.beproevingVanKeten(bron).stappen.map(s => s[1][1]); } finally { W.pakketScripts = echt.scripts; fs.existsSync = echt.bestaat; }
  };
  assert.deepEqual(zelf({}, false), [['scripts/beproeving.js']], 'zonder haak en zonder binding.gyp volgt de laag de job');
  assert.deepEqual(zelf({ prepack: 'npm run build' }, false), [['scripts/beproeving.js']], 'prepack draait npm ci niet');
  /* Dezelfde tien haken als in de toets hierboven, ook hier overgetypt. */
  for (const h of ['predependencies', 'dependencies', 'postdependencies', 'preinstall', 'install', 'postinstall', 'prepublish', 'preprepare', 'prepare', 'postprepare'])
    assert.throws(() => zelf({ [h]: 'npm run build' }, false), new RegExp('voor de storm staat npm ci.*: de haak ' + h + ' uit package\\.json;'), h);
  assert.throws(() => zelf({}, true), /voor de storm staat npm ci.*: node-gyp rebuild, om binding\.gyp in de wortel;/);
  assert.equal(W.pakketScripts, echt.scripts, 'package.json wordt weer echt gelezen');
  assert.equal(fs.existsSync, echt.bestaat);
  /* En de Slotsuite zelf, met een haak en een binding.gyp: zij laadt niet, en
     zegt beide. Zonder die twee laadt zij; dat deed dit bestand hierboven al. */
  const kind = ["const fs = require('fs');", "const W = require('./scripts/lib/werkstroom');",
    'const echt = W.pakketScripts, bestaat = fs.existsSync;',
    "W.pakketScripts = () => Object.assign({}, echt(), { prepare: 'npm run build' });",
    'fs.existsSync = p => p === ' + JSON.stringify(GYP) + ' || bestaat(p);',
    "require('./scripts/slotsuite');"].join('\n');
  const r = spawnSync(process.execPath, ['-e', kind], { cwd: WORTEL, encoding: 'utf8' });
  assert.notEqual(r.status, 0, 'de Slotsuite laadt met een haak aan npm ci en een binding.gyp in de wortel');
  assert.match(r.stderr, /de beproevingslaag van de Slotsuite volgt niet uit ronde\.yml: voor de storm staat npm ci, en dat draait meer dan de installatie: de haak prepare uit package\.json, node-gyp rebuild, om binding\.gyp in de wortel;/);
});

/* EEN JOURNAAL IN EEN MAP DIE ER NOG NIET IS. De server en de duurmeting slikken
   een schrijffout (een meting mag een toets nooit omgooien), dus een pad in een
   map die er niet was, gaf een stil leeg journaal. De Slotsuite laat elk been
   van de schermtoetsen in een verse map van haar ronde schrijven; e2e.js maakt
   die map zelf, voor hij iets draait. */
test('e2e.js maakt de map van zijn journaal en van zijn duurmeting, voor hij iets draait', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-e2e-map-'));
  try {
    const journaal = path.join(map, 'a', 'b', '.schermjournaal');
    const duur = path.join(map, 'c', '.toetsduur');
    const r = spawnSync(process.execPath, [path.join(WORTEL, 'scripts/e2e.js'), '--bestanden=bestaat-hier-niet.e2e.js'],
      { cwd: WORTEL, encoding: 'utf8', env: { ...process.env, RTG_SCHERMJOURNAAL: journaal, RTG_TOETSDUUR: duur } });
    assert.equal(r.status, 2, 'geen schermtoets gekozen: een lege ronde en geen groene; ' + r.stderr);
    assert.match(r.stderr, /geen schermtoetsen in dit deel/);
    assert.ok(fs.statSync(path.dirname(journaal)).isDirectory(), 'de map van het journaal');
    assert.ok(fs.statSync(path.dirname(duur)).isDirectory(), 'de map van de duurmeting');
    assert.equal(fs.existsSync(journaal), false, 'het journaal zelf schrijft pas de ronde');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* NET ZO DE TESTDRAAIER. De Slotsuite laat elk been van de toetssuite zijn
   routejournaal schrijven waar de download van de keten het neerlegt, en zijn
   duurmeting en lcov in een eigen map van haar ronde; die mappen zijn er nog
   niet. De server (server/routelog.js) en de duurmeting (test/toetsnaam.js)
   slikken een schrijffout, dus zonder de map gaf dat een stil leeg journaal en
   geen duurmeting. Een been met dekking schrijft ook niets in de repository. */
test('test-runner.js maakt de map van zijn journaal en van zijn duurmeting, en schrijft niets in de repository', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-runner-map-'));
  const stand = () => spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: WORTEL, encoding: 'utf8' }).stdout;
  const voor = stand();
  try {
    const journaal = path.join(map, 'a', 'b', 'routejournaal.log');
    const duur = path.join(map, 'c', '.toetsduur');
    const lcov = path.join(map, 'lcov');
    const env = require('../scripts/ci-lokaal').kindOmgeving({ omgeving: {
      RTG_ROUTELOG: journaal, RTG_TOETSDUUR: duur, RTG_AFBOUW_SLOT_ACTIEF: '1' } });
    const r = spawnSync(process.execPath, [path.join(WORTEL, 'scripts/test-runner.js'),
      '--bestanden=antwoordspoor.test.js', '--zonder-ijkingen', '--dekking=' + lcov], { cwd: WORTEL, encoding: 'utf8', env });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(fs.statSync(path.dirname(journaal)).isDirectory(), 'de map van het journaal');
    assert.match(fs.readFileSync(duur, 'utf8'), /^antwoordspoor\.test\.js\t\d+\tdekking\t/m, 'de duurmeting van deze ronde, met dekking');
    assert.ok(fs.readdirSync(lcov).some(n => n.endsWith('.info')), 'de lcov in zijn eigen map');
    assert.equal(stand(), voor, 'de repository bleef zoals hij was');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* EN DE POSTGRESQL-TOETSEN. De Slotsuite geeft scripts/pgtoetsen.js een
   duurmeting in een verse map van haar ronde, en die is er nog niet als de
   laag alleen draait (--alleen=postgres). De toetsen schrijven hun duur via
   test/toetsnaam.js, dat een schrijffout slikt: zonder de map geen duurmeting
   en geen melding. Hier zonder database en met --mag-overslaan, zodat hij
   daarna niets draait; het bewijsbestand dat hij bij het begin weghaalt, komt
   terug zoals het was. */
test('pgtoetsen.js maakt de map van zijn duurmeting, voor hij iets draait', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-pg-map-'));
  const bewijs = path.join(WORTEL, '.release', 'pg-bewijs.json');
  const was = fs.existsSync(bewijs) ? fs.readFileSync(bewijs) : null;
  const stand = () => spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: WORTEL, encoding: 'utf8' }).stdout;
  const voor = stand();
  try {
    const duur = path.join(map, 'a', 'b', 'pg.toetsduur');
    const env = require('../scripts/ci-lokaal').kindOmgeving({ omgeving: { RTG_TOETSDUUR: duur } });
    const r = spawnSync(process.execPath, [path.join(WORTEL, 'scripts/pgtoetsen.js'), '--mag-overslaan'], { cwd: WORTEL, encoding: 'utf8', env });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /NIET gedraaid/, 'zonder database draait er niets');
    assert.ok(fs.statSync(path.dirname(duur)).isDirectory(), 'de map van de duurmeting');
    assert.equal(fs.existsSync(duur), false, 'de duurmeting zelf schrijven pas de toetsen');
    assert.equal(stand(), voor, 'de repository bleef zoals hij was');
  } finally {
    fs.rmSync(map, { recursive: true, force: true });
    if (was !== null) { fs.mkdirSync(path.dirname(bewijs), { recursive: true }); fs.writeFileSync(bewijs, was); }
  }
});

/* DE GRENS STAAT IN HET REGISTER, NIET ALLEEN IN DEZE TOETS. Dat kwalificatie
   lokaal draait, mag niet lezen als "lokaal gelijkwaardig": de bewijsladder
   zet bij het mechanisme wat lokaal ontbreekt, telt het apart, en geeft het
   nooit de graad `bewezen`. */
test('de lokale grens van de kwalificatie: de korte route mist de na-controle en de publicatie, de lange alleen de publicatie, met reden', () => {
  const grens = kwal.lokaalGrens(WORTEL);
  assert.deepEqual(grens.map(g => g.opdracht.split(' ').slice(2, 4).join(' ')), ['--controle --fase=na', '--gepubliceerd --image="$RTG_CANDIDATE_IMAGE"']);
  assert.ok(grens.every(g => g.waarom.length > 30), 'elke uitzondering draagt een reden');
  const lang = kwal.lokaalGrens(WORTEL, { afbouw: true });
  assert.deepEqual(lang.map(g => g.opdracht.split(' ').slice(2, 4).join(' ')), ['--gepubliceerd --image="$RTG_CANDIDATE_IMAGE"']);
  assert.match(lang[0].waarom, /registry/);
});

/* De Slotsuite zonder de lange route: dezelfde lagen, maar de kwalificatie
   zonder --afbouw. */
const kortRoute = lagen => lagen.map(l => l.id !== 'kwalificatie' ? l : Object.assign({}, l, {
  stappen: l.stappen.map(s => [s[0], [s[1][0], s[1][1].filter(a => a !== '--afbouw')].concat(s[1].slice(2))].concat(s.slice(2))) }));

/* De kwalificatie zegt zelf wat haar lokale route van de job `image` niet doet
   (lokaalGrens). De Slotsuite draait de lange route (--afbouw), en dan is dat
   alleen de publicatie. De rest van die job doet de route wel, in dezelfde
   vorm (lokaalPlan, uit de werkstroom gelezen). */
test('de bewijsladder: kwalificatie telt als lokaal, staat als DEELS lokaal en haalt nooit `bewezen`', () => {
  const ladder = require('../scripts/bewijsladder');
  const uit = ladder.meet();
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/kwalificatie.js');
  assert.equal(m.lokaal, true);
  /* Wat de lange route niet speelt, en de korte route van kwalificatie-lokaal.yml:
     die vorm (--lokaal zonder --afbouw) draait de Slotsuite niet. */
  const kort = require('../scripts/lib/werkstroom').poorten().filter(p => p.werkstroom === 'kwalificatie-lokaal.yml' && p.doel === 'scripts/kwalificatie.js');
  assert.deepEqual(kort.map(p => p.opdracht), ['node scripts/kwalificatie.js --lokaal']);
  /* En wat de route speelt in een andere vorm dan de keten (herstelronde 6):
     de afbouw, die in de job `image` zonder coturn onder CI zakt. */
  const route = kwal.lokaalPlan(WORTEL, { GITHUB_SHA: 'x', RTG_CANDIDATE_IMAGE: 'x', RTG_CANDIDATE_BACKUP_IMAGE: 'x' }, { afbouw: true });
  const anders = route.filter(s => s.anders);
  assert.deepEqual(anders.map(s => s.opdracht), ['npm run afbouw:software']);
  /* En wat de route daarna in dezelfde vorm speelt (tegenkeuring ronde 9): de
     na-controle keurt hier een werkboom na een andere afbouw, en draait in de
     keten niet als die afbouw zakt. Dat staat als eigen rij in lokaalNiet. */
  const na = route.filter(s => !s.anders && s.doel === 'scripts/kwalificatie.js' && s.regel > anders[0].regel);
  const sluiting = route.filter(s => s.doel === 'scripts/kwalificatie.js' && !s.anders &&
    require('../scripts/lib/werkstroom').poorten().some(p => p.werkstroom === 'release-image.yml' && p.regel === s.regel && p.runnerSluiting?.length))
    .filter((s, i, alle) => alle.findIndex(a => a.regel === s.regel) === i); // per YAML-rij één sluitingsreden
  assert.deepEqual(na.map(s => s.opdracht), ['node scripts/kwalificatie.js --controle --fase=na']);
  assert.deepEqual(m.lokaalNiet.map(x => x.rij + ' ' + x.opdracht), kort.map(p => p.werkstroom + ':' + p.regel + ' ' + p.opdracht).concat(
    kwal.lokaalGrens(WORTEL, { afbouw: true }).map(g =>
      require('../scripts/lib/werkstroom').poorten().filter(p => p.werkstroom === 'release-image.yml' && p.job === 'image' && p.opdracht === g.opdracht)
        .map(p => p.werkstroom + ':' + p.regel + ' ' + g.opdracht).join()),
    anders.map(s => 'release-image.yml:' + s.regel + ' ' + s.opdracht),
    na.map(s => 'release-image.yml:' + s.regel + ' ' + s.opdracht),
    sluiting.map(s => 'release-image.yml:' + s.regel + ' ' + s.opdracht)));
  assert.equal(sluiting.length, 2, 'image-invoer en na-controle lezen hun runnergebonden bewijsketen');
  assert.equal(m.lokaalNiet[0].soortReden, 'andere-vorm');
  for (const x of m.lokaalNiet.filter(x => /coturn\.js \(CI\)/.test(x.waarom))) {
    assert.equal(x.soortReden, 'runnersluiting', x.rij);
    assert.match(x.waarom, /coturn\.js \(CI\)/, x.rij);
  }
  assert.ok(m.lokaalNiet.some(x => x.waarom.includes('release-image.yml:' + anders[0].regel)), 'de na-controle noemt de afbouw waar hij op volgt');
  const vorm = new Set(kwal.lokaalPlan(WORTEL, { GITHUB_SHA: 'x', RTG_CANDIDATE_IMAGE: 'x', RTG_CANDIDATE_BACKUP_IMAGE: 'x' }, { afbouw: true }).map(s => s.argv.slice(0, 3).join(' ')));
  const rijen = require('../scripts/ci-lokaal').plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  for (const r of rijen.filter(x => x.doel === 'scripts/kwalificatie.js' && x.gat.werkstroom === 'release-image.yml' && x.gat.job === 'image'))
    assert.ok(vorm.has(r.gat.opdracht.split(' ').slice(0, 3).join(' ')) || m.lokaalNiet.some(x => x.opdracht === r.gat.opdracht),
      r.gat.regel + ' ' + r.gat.opdracht + ': niet in het lokale plan en niet in lokaalNiet');
  assert.equal(m.meetwijze, 'bronplan');
  assert.equal(m.graad, 'vermoed');
  assert.equal(ladder.standVan([m]).stand, 'stap', 'bronplan is geen uitvoering');
  const vol = { lokaal: true, keten: ['x.yml'], register: 'X.json', stempel: true };
  assert.equal(ladder.graadVan(vol), 'bewezen');
  assert.equal(ladder.graadVan({ ...vol, lokaalNiet: [{ opdracht: 'x', waarom: 'y' }] }), 'gemeten');
  assert.equal(ladder.standVan([{ ...vol, lokaalNiet: [{}] }]).stand, 'stap', 'deels lokaal draagt geen `staat`');
  assert.match(ladder.standVan([{ ...vol, doel: 'x.js', lokaalNiet: [{}] }]).waarom, /beide kanten, maar lokaal maar deels: x\.js \(1 stap/,
    'en de reden zegt dat, en niet "maar aan een kant"');
});

/* DE LANGE ROUTE IN DE LADDER (stap 17). De Slotsuite draait
   kwalificatie.js --lokaal --afbouw, en die route speelt het herstel met het
   back-upimage en de afbouw zoals de job `image` ze draait, met de diensten
   van die job. Het herstel telt dus als lokaal in dezelfde vorm, en alleen in
   die vorm: zonder --afbouw in de laag mist het herstel zijn rij weer.

   De afbouw telde hier ook als lokaal, en dat was niet waar (herstelronde 6).
   Hij laadt test/lib/coturn.js, dat onder CI gooit als turnserver ontbreekt,
   en de job `image` zet geen coturn neer: in de keten zakt de afbouw daar, hier
   slaat dat bestand over. De route speelt hem wel (de na-controle hangt
   eraan), maar zegt dat het een andere vorm is, en de ladder telt hem dan als
   keten, met de rij in lokaalNiet van de kwalificatie. Elke stap van de route
   is een rij van het plan, op dezelfde plek, met dezelfde opdracht en
   hetzelfde doel. */
test('de bewijsladder: de lange kwalificatie laat het herstel lokaal tellen, en de afbouw alleen als andere vorm', () => {
  const ladder = require('../scripts/bewijsladder');
  const ci = require('../scripts/ci-lokaal');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const m = (u, doel) => u.sporten.flatMap(s => s.mechanismen).find(x => x.doel === doel);
  const niet = (u, doel) => (m(u, doel).lokaalNiet || []).map(x => x.rij);
  const route = kwal.lokaalPlan(WORTEL, { GITHUB_SHA: 'x', RTG_CANDIDATE_IMAGE: 'x', RTG_CANDIDATE_BACKUP_IMAGE: 'x' }, { afbouw: true }).filter(s => s.doel);
  const rijen = ci.plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  for (const s of route)
    assert.equal(rijen.filter(r => r.gat.werkstroom === 'release-image.yml' && r.gat.job === 'image' && r.gat.regel === s.regel &&
      r.gat.opdracht === s.opdracht && r.doel === s.doel).length, 1, s.regel + ' ' + s.opdracht + ' is geen rij van het plan');
  const herstel = route.find(s => s.doel === 'scripts/backupcontainerproef.js');
  const afbouw = route.find(s => s.doel === 'npm run afbouw:software');
  assert.ok(herstel && afbouw);
  assert.ok(!herstel.anders && /coturn\.js \(CI\)/.test(afbouw.anders), 'alleen de afbouw is een andere vorm, en om coturn');
  const uit = ladder.meet();
  assert.equal(m(uit, 'npm run afbouw:software').lokaal, false, 'de route speelt de afbouw in een andere vorm: keten');
  assert.ok(!ladder.kwalificatieRoute(LAGEN).doelen.has('npm run afbouw:software'));
  assert.ok(!niet(uit, 'scripts/backupcontainerproef.js').includes('release-image.yml:' + herstel.regel));
  /* De regel van de korte route, uit de workflow zelf: het padfilter erboven groeit. */
  const kortRegel = fs.readFileSync(path.join(WORTEL, '.github/workflows/kwalificatie-lokaal.yml'), 'utf8').split('\n')
    .findIndex(r => r.trim() === '- run: node scripts/kwalificatie.js --lokaal') + 1;
  assert.ok(kortRegel > 0, 'de korte route staat in kwalificatie-lokaal.yml');
  const naControle = route.find(s => s.opdracht === 'node scripts/kwalificatie.js --controle --fase=na');
  const publicatie = rijen.find(r => r.gat.werkstroom === 'release-image.yml' && r.opdracht.startsWith('node scripts/kwalificatie.js --gepubliceerd'));
  const sluiting = route.filter(s => s.doel === 'scripts/kwalificatie.js' && !s.anders &&
    rijen.some(r => r.gat.werkstroom === 'release-image.yml' && r.gat.regel === s.regel && r.gat.runnerSluiting?.length))
    .filter((s, i, alle) => alle.findIndex(a => a.regel === s.regel) === i); // per YAML-rij één sluitingsreden
  assert.ok(naControle && naControle.regel > afbouw.regel, 'de na-controle volgt in de route op de afbouw');
  assert.deepEqual(m(uit, 'scripts/kwalificatie.js').lokaalNiet.map(x => [x.rij, x.soortReden]),
    [['kwalificatie-lokaal.yml:' + kortRegel, 'andere-vorm'], ['release-image.yml:' + publicatie.gat.regel, 'grens'], ['release-image.yml:' + afbouw.regel, 'runnersluiting'],
      ['release-image.yml:' + naControle.regel, 'runnersluiting'],
      ...sluiting.map(s => ['release-image.yml:' + s.regel, 'runnersluiting'])],
    'de korte route van kwalificatie-lokaal.yml (een andere vorm), de publicatie, de afbouw die de route anders speelt, en de na-controle die daarop volgt');
  const kort = ladder.meet({ lagen: kortRoute(LAGEN) });
  assert.equal(m(kort, 'npm run afbouw:software').lokaal, false, 'zonder --afbouw is de afbouw van de keten');
  assert.ok(niet(kort, 'scripts/backupcontainerproef.js').includes('release-image.yml:' + herstel.regel), 'en mist het herstel zijn rij');
  /* De korte route is precies de vorm van kwalificatie-lokaal.yml: die rij is dan gedekt. Ze draait
     daar wel zonder npm ci, dus zonder node_modules, en hier met (herstelronde 5, `jobinrichting`). */
  assert.deepEqual(niet(kort, 'scripts/kwalificatie.js').length, 5, 'de korte route mist na-controle/publicatie en heeft inrichting plus runnerlezingen');
  assert.deepEqual(m(kort, 'scripts/kwalificatie.js').lokaalNiet.filter(x => x.rij.startsWith('kwalificatie-lokaal.yml:')).map(x => x.soortReden), ['jobinrichting', 'runnersluiting'],
    'geen andere vorm meer');
  assert.ok(!m(kort, 'scripts/kwalificatie.js').lokaalNiet.some(x => /coturn\.js \(CI\)/.test(x.waarom)), 'de korte route speelt de afbouw niet; haar eigen runnerlezingen blijven wel zichtbaar');
  /* De lange route laat geen mechanisme meer lokaal tellen dan de korte: de
     afbouw was het enige, en die is nu in beide keten. */
  assert.equal(kort.telling.alleenKeten, uit.telling.alleenKeten);
  const keten = u => new Set(u.sporten.flatMap(s => s.mechanismen).filter(x => !x.lokaal).map(x => x.doel));
  assert.deepEqual([...keten(kort)].sort(), [...keten(uit)].sort());
  assert.equal(kort.telling.deelsLokaalRijen, uit.telling.deelsLokaalRijen + 1 - 1 + 1 - 1,
    'het herstel erbij, de korte route als andere vorm eraf en om de inrichting erbij, en de afbouw als andere vorm eraf; ' +
    'de na-controle staat in beide (kort als grens, lang na de afbouw in andere vorm)');
  assert.deepEqual(kort.profiel, uit.profiel, 'het profiel verandert niet: PostgreSQL en Redis eist geen laag');
  assert.equal(ladder.kwalificatieRoute(LAGEN.filter(l => l.id !== 'kwalificatie')), null, 'zonder laag geen route');
});

/* DEELS LOKAAL IS AFGELEID, EN NIET OPGETELD (eigenaarsbesluit D2, 20 december
   2026). Hier stond `deelsLokaal === 1`: alleen de kwalificatie, met de hand
   in de ladder gezet, terwijl de routekaart, de dekking van ronde.yml en de
   hele suite van ronde.yml lokaal net zo goed een deel van de keten missen.
   Nu rekent deze toets lokaalNiet zelf na uit het plan op het
   referentieprofiel: bij elk lokaal doel elke rij die hier niet draait
   (`niet-lokaal` of `voorziening`), min een rij die een laag in dezelfde vorm
   draait (het merk van een afleiding in scripts/slotsuite.js), en bij de
   kwalificatie de job `image` volgens haar eigen grens. De tellingen volgen
   daaruit, en niet uit een getal in deze toets. */
test('de bewijsladder: lokaalNiet is elke rij die hier niet draait bij een lokaal doel, min wat een laag in dezelfde vorm draait', () => {
  const ci = require('../scripts/ci-lokaal');
  const ladder = require('../scripts/bewijsladder');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const profiel = new Set(ladder.referentieprofiel(LAGEN));
  /* Het plan van de volledige lokale ronde (bewijsladder.js VOLLEDIGE_RONDE,
     de maat van lokaal sinds het eigenaarsbesluit van 21 december 2026), met
     de rijen en de weggevallen tweelingen van het hele plan. */
  const rijen = ladder.ketenPlan(LAGEN, [...profiel]);
  assert.deepEqual(ci.plan({ alle: true, register: false, gedekt: ci.gewoneRonde(LAGEN),
    voorziening: n => profiel.has(n) ? { er: true } : { er: false, hoe: n + ' buiten het profiel' } }).map(r => r.sleutel + ' ' + r.gat.regel),
  rijen.map(r => r.sleutel + ' ' + r.gat.regel), 'de rijen van het hele plan');
  /* Een tweede werkstroom met letterlijk dezelfde benen staat in `ook` (#293,
     de canary van wacht.yml); test/wachtcanary.test.js bewaakt die gelijkheid. */
  const merkenVanStap = s => s[2] && s[2].keten ? [s[2].keten, ...(s[2].ook || [])] : [];
  const merk = new Set(LAGEN.flatMap(l => (l.stappen || []).filter(s => s[2]).flatMap(merkenVanStap)
    .map(k => k.werkstroom + ':' + k.regel + ' ' + k.doel)));
  /* En de rijen die de lange route van de kwalificatie in dezelfde vorm speelt
     (het herstel en de afbouw): die volgen uit de argumenten van haar laag,
     niet uit een merk. */
  const gelijk = new Set(merk);
  for (const st of kwal.lokaalPlan(WORTEL, { GITHUB_SHA: 'x', RTG_CANDIDATE_IMAGE: 'x', RTG_CANDIDATE_BACKUP_IMAGE: 'x' }, { afbouw: true }))
    if (st.doel) gelijk.add('release-image.yml:' + st.regel + ' ' + st.doel);
  const uit = ladder.meet();
  const mech = new Map(uit.sporten.flatMap(s => s.mechanismen).map(m => [m.doel, m]));
  const image = r => r.doel === 'scripts/kwalificatie.js' && r.gat.werkstroom === 'release-image.yml' && r.gat.job === 'image';
  const verwacht = new Map();
  const zet = (doel, x) => verwacht.set(doel, (verwacht.get(doel) || []).concat([x]));
  for (const r of rijen) {
    const plek = r.gat.werkstroom + ':' + r.gat.regel;
    if (!(mech.get(r.doel) || {}).lokaal || !['niet-lokaal', 'voorziening'].includes(r.stand) || gelijk.has(plek + ' ' + r.doel) || image(r)) continue;
    zet(r.doel, plek + ' ' + r.gat.opdracht);
  }
  for (const g of kwal.lokaalGrens(WORTEL, { afbouw: true }))
    zet('scripts/kwalificatie.js', rijen.filter(r => image(r) && r.gat.opdracht === g.opdracht).map(r => r.gat.werkstroom + ':' + r.gat.regel)[0] + ' ' + g.opdracht);
  /* En een stap die als dubbele sleutel uit het plan viel (herstelronde 6):
     valt zijn eigen oordeel anders uit, of draait zijn tweeling hier niet,
     dan staat hij erbij; draait de tweeling hier wel, dan gaat hij mee in de
     toetsen op de checkout, de inrichting en de sluiting hieronder. */
  const W6 = require('../scripts/lib/werkstroom');
  const draaitHier = r => ['draait', 'gedekt', 'dubbel'].includes(r.stand) || gelijk.has(r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.doel);
  const wegHier = [];
  for (const w of rijen.weggevallen) {
    const plek = w.gat.werkstroom + ':' + w.gat.regel;
    const k = rijen.find(r => r.sleutel === w.sleutel);
    if (!(mech.get(w.doel) || {}).lokaal || image(w) || (k && k.gat.werkstroom + ':' + k.gat.regel === plek)) continue;
    if (!W6.oordeel(w.gat).lokaal || !k || !draaitHier(k)) { zet(w.doel, plek + ' ' + w.gat.opdracht); continue; }
    if (gelijk.has(k.gat.werkstroom + ':' + k.gat.regel + ' ' + k.doel)) gelijk.add(plek + ' ' + w.doel);
    wegHier.push({ gat: w.gat, doel: w.doel, stand: k.stand, replay: k.replay });
  }
  assert.ok(rijen.weggevallen.some(w => w.gat.werkstroom === 'ronde.yml' && w.doel === 'scripts/dekking.js'), 'de tweede dekkingslezing van ronde.yml valt weg');
  const metWeg = rijen.concat(wegHier);
  /* En wat de lange route in een andere vorm speelt (herstelronde 6), en wat
     zij daarna in dezelfde vorm speelt, bij het doel van die stap
     (tegenkeuring ronde 9: de na-controle volgt op een andere afbouw). */
  const lang = kwal.lokaalPlan(WORTEL, { GITHUB_SHA: 'x', RTG_CANDIDATE_IMAGE: 'x', RTG_CANDIDATE_BACKUP_IMAGE: 'x' }, { afbouw: true });
  for (const st of lang) if (st.anders) zet('scripts/kwalificatie.js', 'release-image.yml:' + st.regel + ' ' + st.opdracht);
  const eersteAnders = lang.find(st => st.anders);
  for (const st of lang) if (st.doel && !st.anders && eersteAnders && st.regel > eersteAnders.regel) zet(st.doel, 'release-image.yml:' + st.regel + ' ' + st.opdracht);
  /* En een rij die hier draait (het plan buiten een replay, de Slotsuite, of
     een laag met het merk van de rij) terwijl zijn job in de keten ondiep
     uitcheckt: hier ziet hij de hele geschiedenis. Per regel een keer
     (herstelronde 4). */
  const docs = new Map(require('../scripts/lib/werkstroom').werkstromen().map(w => [w.bestand, w.doc]));
  const diepte = g => {
    const job = ((docs.get(g.werkstroom) || {}).jobs || {})[g.job];
    const co = job && (job.steps || []).find(st => /^actions\/checkout@/.test(String(st.uses || '')) && !(st.with || {}).repository && !(st.with || {}).path);
    return co ? String((co.with || {})['fetch-depth'] === undefined ? 1 : co.with['fetch-depth']) : null;
  };
  const ondiep = new Set();
  for (const r of metWeg) {
    const plek = r.gat.werkstroom + ':' + r.gat.regel;
    const hier = r.stand === 'gedekt' || (r.stand === 'draait' && !r.replay) || (['niet-lokaal', 'voorziening'].includes(r.stand) && gelijk.has(plek + ' ' + r.doel));
    if (!(mech.get(r.doel) || {}).lokaal || !hier || image(r) || ondiep.has(r.doel + ' ' + plek)) continue;
    const d = diepte(r.gat);
    if (d === null || d === '0') continue;
    ondiep.add(r.doel + ' ' + plek);
    zet(r.doel, plek + ' ' + r.gat.opdracht);
  }
  /* En een node- of npm-rij die hier draait in een job die er in de keten
     geen node met setup-node of geen npm ci voor zet (herstelronde 5): hier
     draait hij met node_modules en de node van het profiel. Per regel een
     keer. Vandaag staan zulke jobs in vier werkstromen. */
  const ingericht = new Set();
  for (const r of metWeg) {
    const plek = r.gat.werkstroom + ':' + r.gat.regel;
    const hier = r.stand === 'gedekt' || (r.stand === 'draait' && !r.replay) || (['niet-lokaal', 'voorziening'].includes(r.stand) && gelijk.has(plek + ' ' + r.doel));
    if (!(mech.get(r.doel) || {}).lokaal || !hier || image(r) || ingericht.has(r.doel + ' ' + plek) || !/^(node|npm|npx) /.test(r.gat.opdracht)) continue;
    const stappen = (((docs.get(r.gat.werkstroom) || {}).jobs || {})[r.gat.job] || {}).steps || [];
    const tot = stappen.findIndex(st => st.__regel === r.gat.regel);
    const voor = tot < 0 ? [] : stappen.slice(0, tot);
    const node = voor.some(st => /^actions\/setup-node@/.test(String(st.uses || '')));
    const pakketten = voor.some(st => typeof st.run === 'string' && /(^|\n|&& )\s*npm (ci|install)\b/.test(st.run) && !st['working-directory']);
    if (node && pakketten) continue;
    ingericht.add(r.doel + ' ' + plek);
    zet(r.doel, plek + ' ' + r.gat.opdracht);
  }
  /* live-monitor.yml viel weg in herstelronde 8: zijn enige rij (de triage)
     leest wat de sonde in zijn job eerst schrijft en draait hier niet meer.
     identity-key-service.yml richt nu zelf Node en npm ci in.
     pages.yml en wacht.yml draaien alleen onder --alle, in de volledige lokale
     ronde, de maat van lokaal (eigenaarsbesluit van 21 december 2026). */
  assert.deepEqual([...new Set([...ingericht].map(x => x.split(' ').pop().replace(/:\d+$/, '')))].sort(),
    ['ci.yml', 'pages.yml', 'wacht.yml']);
  /* En een rij die hier draait (ook in een replay of als tweeling, of in de
     vorm van een laag) terwijl wat hij laadt een waarde van de runner leest
     (herstelronde 6, scripts/lib/runnersluiting.js): per regel een keer. Een
     rij die alleen in de vorm van een laag draait, laadt wat de benen van die
     laag laden (het merk draagt hun lezingen). */
  const merkLezing = new Map();
  for (const l of LAGEN) for (const st of l.stappen || []) for (const k of merkenVanStap(st)) {
    const sleutel = k.werkstroom + ':' + k.regel + ' ' + k.doel;
    merkLezing.set(sleutel, (merkLezing.get(sleutel) || []).concat(k.sluiting || []));
  }
  const geladen = new Set();
  for (const r of metWeg) {
    const plek = r.gat.werkstroom + ':' + r.gat.regel;
    const hier = ['draait', 'gedekt', 'dubbel'].includes(r.stand) || gelijk.has(plek + ' ' + r.doel);
    const lezing = ['niet-lokaal', 'voorziening'].includes(r.stand) && merkLezing.has(plek + ' ' + r.doel)
      ? merkLezing.get(plek + ' ' + r.doel) : r.gat.runnerSluiting || [];
    if (!(mech.get(r.doel) || {}).lokaal || !hier || !lezing.length || geladen.has(r.doel + ' ' + plek)) continue;
    geladen.add(r.doel + ' ' + plek);
    zet(r.doel, plek + ' ' + r.gat.opdracht);
  }
  assert.ok([...geladen].some(k => k.startsWith('scripts/test-runner.js ci.yml:')), 'de toetsscherven laden de lezingen van outputshards en evidence');
  /* En een rij die hier in een herspeelde job draait (scripts/lib/jobreplay.js)
     op een kandidaat die hier HEAD is: per doel en per job een keer. */
  const reeksen = new Set();
  for (const r of rijen) {
    if (!(mech.get(r.doel) || {}).lokaal || r.stand !== 'draait' || !r.replay || !r.replay.kandidaat.length || reeksen.has(r.doel + ' ' + r.replay.reeks)) continue;
    reeksen.add(r.doel + ' ' + r.replay.reeks);
    zet(r.doel, r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.gat.opdracht);
  }
  /* En een rij in zo'n job die een invoer met zijn standaardwaarde speelt
     (stap 16): ook per doel en per job een keer. */
  const standaard = new Set();
  for (const r of rijen) {
    if (!(mech.get(r.doel) || {}).lokaal || r.stand !== 'draait' || !r.replay || !(r.replay.standaard || []).length ||
      standaard.has(r.doel + ' ' + r.replay.reeks)) continue;
    standaard.add(r.doel + ' ' + r.replay.reeks);
    zet(r.doel, r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.gat.opdracht);
  }
  const gemeten = new Map([...mech.values()].filter(m => m.lokaalNiet).map(m => [m.doel, m.lokaalNiet.map(x => x.rij + ' ' + x.opdracht)]));
  assert.deepEqual(new Map([...gemeten].sort()), new Map([...verwacht].sort()));
  assert.equal(uit.telling.deelsLokaal, verwacht.size, 'zichtbaar geteld naast alleenKeten');
  /* Een rij per doel een keer, ook met twee redenen; de redenen ernaast. */
  assert.equal(uit.telling.deelsLokaalRijen, [...verwacht.values()].reduce((n, l) => n + new Set(l).size, 0));
  assert.equal(uit.telling.deelsLokaalRedenen, [...verwacht.values()].flat().length);
  assert.ok([...gemeten.values()].flat().every(x => !/undefined/.test(x)), 'elke rij met zijn plek in de keten');
  /* Wat dat hier betekent, met naam. De routekaart van de Slotsuite staat er
     met de hand en is niet de stap van ci.yml (die leest ook de duurmeting van
     PostgreSQL en de schermen, en stempelt de commit van de run). Sinds
     herstelronde 5 telt hij daarom als keten, met die rij in `andereVorm`:
     geen rij van de keten draait hier in zijn vorm. ronde.yml draait de hele
     suite en de dekking in een andere vorm, en de Slotsuite niet. De meters
     en oordelen die een laag in de vorm van ci.yml draait, missen niets. */
  /* Een lokaal doel met rijen in de keten heeft er een die hier draait; een
     doel met `andereVorm` heeft er geen (herstelronde 5). */
  const hierRij = r => ['draait', 'gedekt', 'dubbel'].includes(r.stand) || gelijk.has(r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.doel) || image(r);
  for (const m of mech.values()) {
    const van = rijen.filter(r => r.doel === m.doel);
    if (m.lokaal && van.length) assert.ok(van.some(hierRij), m.doel + ': lokaal zonder een rij die hier draait');
    if (m.andereVorm) assert.ok(!m.lokaal && van.length && !van.some(hierRij), m.doel + ': andereVorm terwijl een rij hier draait');
  }
  const rij = doel => (mech.get(doel).lokaalNiet || []).map(x => x.rij.replace(/:\d+$/, '') + ' ' + x.soortReden);
  assert.equal(mech.get('scripts/toetsroutes.js').lokaal, false);
  assert.deepEqual(rij('scripts/toetsroutes.js'), []);
  assert.deepEqual(mech.get('scripts/toetsroutes.js').andereVorm.map(x => x.rij.replace(/:\d+$/, '') + ' ' + x.soortReden), ['ci.yml artefact']);
  /* Sinds herstelronde 4 ook de checkout: de jobs dekking, zware, a11y-oordeel,
     schermen-oordeel en de dekking van ci.yml checken ondiep uit, en de
     Slotsuite draait hun benen in de werkboom met de hele geschiedenis. De
     PostgreSQL-toetsen staan in een job met fetch-depth 0. */
  /* ronde.yml leest het journaal twee keer (herstelronde 6: de tweede viel weg). */
  assert.deepEqual(rij('scripts/dekking.js'), ['ronde.yml ketenwaarde', 'ronde.yml ketenwaarde']);
  /* Sinds herstelronde 6 ook wat de toetsscherven laden en dat de runner
     leest (outputshards, evidence): een keer, voor ci.yml:333. */
  assert.deepEqual(rij('scripts/test-runner.js'), ['ronde.yml ketenwaarde', 'ci.yml checkout', 'ci.yml runnersluiting']);
  for (const doel of ['scripts/a11y-oordeel.js', 'scripts/schermen.js'])
    assert.deepEqual(rij(doel), ['ci.yml checkout'], doel);
  for (const doel of ['scripts/attributie.js', 'scripts/veranderbereik.js'])
    assert.deepEqual(rij(doel), [], doel + ': de dekkingsjob haalt dezelfde volledige geschiedenis op');
  assert.deepEqual(rij('scripts/pgtoetsen.js'), []);
  /* En zonder de merken van de Slotsuite staan hun rijen er weer bij: een rij
     verlaat lokaalNiet alleen met een lokale rij of een stap in dezelfde vorm.
     Sinds herstelronde 5 kan een doel zonder merk ook keten worden: draait er
     dan geen rij van de keten hier, dan staan zijn rijen in `andereVorm`. Een
     merk maakt dus niets lokaal dat de Slotsuite niet zelf draait; zonder merk
     telt alleen wat hier in een rij van de keten draait. */
  const kaleLagen = LAGEN.map(l => Object.assign({}, l, l.stappen ? { stappen: l.stappen.map(s => s.slice(0, 2)) } : {}));
  const kaal = ladder.meet({ lagen: kaleLagen });
  const kaleRijen = ci.plan({ alle: true, register: false, gedekt: ci.gewoneRonde(kaleLagen),
    voorziening: n => profiel.has(n) ? { er: true } : { er: false, hoe: n + ' buiten het profiel' } });
  const kaalMech = new Map(kaal.sporten.flatMap(s => s.mechanismen).map(m => [m.doel, m]));
  const kaalNiet = doel => (kaalMech.get(doel).lokaalNiet || kaalMech.get(doel).andereVorm).map(x => x.rij);
  for (const k of merk) {
    const [plek, doel] = k.split(' ');
    if (rijen.some(r => r.doel === doel && r.gat.werkstroom + ':' + r.gat.regel === plek && r.stand === 'niet-lokaal'))
      assert.ok(kaalNiet(doel).includes(plek), doel + ': zonder merk ontbreekt ' + plek + ' lokaal');
  }
  for (const [doel, m] of kaalMech) {
    if (m.lokaal) assert.equal(mech.get(doel).lokaal, true, doel + ': het merk maakt niets lokaal dat de Slotsuite niet draait');
    else if (mech.get(doel).lokaal) {
      assert.ok((m.andereVorm || []).length, doel + ': zonder merk draait hier geen rij van de keten, en de rijen staan erbij');
      assert.ok(kaleRijen.filter(r => r.doel === doel).every(r => !['draait', 'gedekt', 'dubbel'].includes(r.stand)), doel + ': geen rij draait hier zonder merk');
    }
  }
  assert.ok(kaal.telling.alleenKeten >= uit.telling.alleenKeten);
});

/* HET PADFILTER VAN kwalificatie-lokaal.yml DEKT WAT DE ROUTE EN DE BOUW
   BEPAALT. Een filter dat met de hand wordt bijgehouden, loopt achter; deze
   toets rekent hem na uit de bronnen zelf. */
function vereisten(start) {
  const gezien = new Set();
  const stapel = [...start];
  while (stapel.length) {
    const rel = stapel.pop();
    if (gezien.has(rel)) continue;
    gezien.add(rel);
    const bron = fs.readFileSync(path.join(WORTEL, rel), 'utf8');
    for (const m of bron.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
      let doel = path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1]));
      if (!/\.(js|json)$/.test(doel)) doel = fs.existsSync(path.join(WORTEL, doel + '.js')) ? doel + '.js' : doel + '/index.js';
      if (fs.existsSync(path.join(WORTEL, doel))) stapel.push(doel);
    }
  }
  return gezien;
}
function filterpaden() {
  const tekst = fs.readFileSync(path.join(WORTEL, '.github/workflows/kwalificatie-lokaal.yml'), 'utf8');
  const blok = tekst.slice(tekst.indexOf('    paths:'), tekst.indexOf('  workflow_dispatch:'));
  return [...blok.matchAll(/^\s+- (\S+)$/gm)].map(m => m[1]);
}
const gedekt = (rel, paden) => paden.some(p => p === rel ||
  (p.endsWith('/**') && (rel === p.slice(0, -3) || rel.startsWith(p.slice(0, -2)))));

test('het padfilter van kwalificatie-lokaal.yml vangt elke afhankelijkheid van de route en van de bouw', () => {
  const paden = filterpaden();
  const docker = fs.readFileSync(path.join(WORTEL, 'Dockerfile'), 'utf8');
  /* De COPY-bronnen: losse bestanden en motor/src. Server, public, scripts,
     deploy en *.json gaan als geheel byte voor byte mee en worden door de
     voor-controle zelf vergeleken (zie de kop van de workflow). */
  const geheel = new Set(['server', 'public', 'scripts', 'deploy', '*.json']);
  const copy = [];
  for (const regel of docker.split('\n')) {
    const m = /^COPY\s+(?!--from)(.+)$/.exec(regel.trim());
    if (!m) continue;
    const delen = m[1].trim().split(/\s+/);
    for (const bron of delen.slice(0, -1)) if (!geheel.has(bron)) copy.push(bron);
  }
  assert.ok(copy.includes('scripts/docker/backup.sh') && copy.includes('motor/src'), 'de COPY-regels zijn gelezen');
  /* Wat de Dockerfile met `node scripts/...` of `npm run build` draait. */
  const scripts = JSON.parse(fs.readFileSync(path.join(WORTEL, 'package.json'), 'utf8')).scripts;
  const draait = [...docker.matchAll(/node (scripts\/[\w./-]+\.js)/g)].map(m => m[1]);
  for (const m of docker.matchAll(/npm run ([\w:-]+)/g)) draait.push(/node (scripts\/[\w./-]+\.js)/.exec(scripts[m[1]])[1]);
  const nodig = new Set([...copy, ...vereisten(['scripts/kwalificatie.js', ...draait]),
    'Dockerfile', '.dockerignore', '.nvmrc', '.github/workflows/release-image.yml', '.github/workflows/kwalificatie-lokaal.yml']);
  const mist = [...nodig].filter(rel => !gedekt(rel, paden)).sort();
  assert.deepEqual(mist, [], 'deze afhankelijkheden laten de lokale route veranderen zonder dat de job draait');
});

/* ============================================================================
   DE DIENSTEN VAN EEN JOB, HIER GESTART (scripts/lib/diensten.js)

   Zonder docker-daemon, met een nagemaakte docker die elke aanroep opschrijft
   en antwoordt zoals de staat zegt. Zo is te zien wat er in welke volgorde
   gevraagd wordt, en wat er gebeurt als een stap van docker misgaat: de
   daemon zelf beproeft de laag in de Slotsuite.
   ========================================================================== */
function nepDocker(gedrag) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-nepdocker-'));
  const log = path.join(map, 'aanroepen.jsonl');
  const staat = path.join(map, 'staat.json');
  fs.writeFileSync(staat, JSON.stringify(Object.assign({ pull: 0, start: 0, rm: 0, port: {}, inspect: {}, logboek: '', gemaakt: [], weg: [] }, gedrag)));
  const js = path.join(map, 'docker.js');
  fs.writeFileSync(js, `
    const fs = require('fs');
    const crypto = require('crypto');
    const [log, staat] = ${JSON.stringify([log, staat])};
    const a = process.argv.slice(2);
    fs.appendFileSync(log, JSON.stringify(a) + '\\n');
    const s = JSON.parse(fs.readFileSync(staat, 'utf8'));
    const klaar = (uit, code) => { fs.writeFileSync(staat, JSON.stringify(s)); process.stdout.write(uit || ''); process.exit(code || 0); };
    const van = id => s.gemaakt.find(c => c.id === id) || {};
    if (a[0] === 'pull') klaar('', s.pull);
    if (a[0] === 'create') {
      const naam = a[a.indexOf('--name') + 1];
      const id = crypto.createHash('sha256').update(naam).digest('hex');
      const poorten = a.flatMap((x, i) => x === '-p' ? [a[i + 1]] : []);
      s.gemaakt.push({ id, naam, dienst: naam.split('-').pop(), poorten, label: a[a.indexOf('--label') + 1] });
      klaar(id + '\\n');
    }
    if (a[0] === 'start') klaar('', s.start);
    if (a[0] === 'port') {
      const c = van(a[1]);
      const p = (c.poorten || []).find(x => x.split(':')[1] + '/tcp' === a[2]);
      klaar(s.port[c.dienst] !== undefined ? s.port[c.dienst] : p ? '0.0.0.0:' + p.split(':')[0] + '\\n[::]:' + p.split(':')[0] + '\\n' : '', p ? 0 : 1);
    }
    if (a[0] === 'inspect') {
      if (a[2].includes('Health.Log')) klaar(s.logboek);
      const reeks = s.inspect[van(a[3]).dienst] || ['running healthy'];
      klaar(reeks.length > 1 ? reeks.shift() : reeks[0]);
    }
    if (a[0] === 'rm') { if (!s.blijft) s.weg.push(...a.slice(3)); klaar('', s.rm); }
    if (a[0] === 'ps') {
      const label = a[a.indexOf('--filter') + 1].slice(6);
      klaar(s.gemaakt.filter(c => c.label === label && !s.weg.includes(c.id)).map(c => (a.includes('--no-trunc') ? c.id : c.id.slice(0, 12)) + '\\n').join(''));
    }
    klaar('onbekend: ' + a.join(' '), 125);
  `);
  const docker = path.join(map, 'docker');
  fs.writeFileSync(docker, '#!/bin/sh\nexec ' + JSON.stringify(process.execPath) + ' ' + JSON.stringify(js) + ' "$@"\n', { mode: 0o755 });
  const aanroepen = () => fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map(r => JSON.parse(r)) : [];
  return { docker, map, aanroepen, staatPad: staat, staat: () => JSON.parse(fs.readFileSync(staat, 'utf8')) };
}
/* Ruim: een nagemaakte aanroep kost een node-start, en de grens moet dan niet
   voor de derde peiling al verstreken zijn. Krap: de grens is weg voor docker
   iets zegt. */
const RUIM = Object.freeze({ cmd: 'klaar', interval: 20, timeout: 2000, retries: 2, start: 0 });
const KRAP = Object.freeze({ cmd: 'klaar', interval: 5, timeout: 5, retries: 1, start: 0 });
const PROEFDIENSTEN = gezondheid => [
  { naam: 'postgres', image: 'postgres:16-alpine', env: { POSTGRES_DB: 'rtgtest' }, poorten: [{ host: 5432, container: 5432 }],
    opties: ['--health-cmd', 'klaar', '--health-interval', '5ms'], gezondheid: gezondheid || RUIM },
  { naam: 'redis', image: 'redis:7-alpine', env: {}, poorten: [{ host: 6379, container: 6379 }],
    opties: ['--health-cmd', 'klaar'], gezondheid: gezondheid || RUIM }
];

test('de diensten: opgehaald, gemaakt zoals de YAML zegt, gezond afgewacht, en daarna weg', async () => {
  const D = require('../scripts/lib/diensten');
  const nep = nepDocker({ inspect: { postgres: ['running starting', 'running starting', 'running healthy'] } });
  try { await require('../scripts/lib/voorbereidingsslot').metHost(nep.map, async () => {
    const r = await D.start(PROEFDIENSTEN(), { docker: nep.docker, ronde: 'rtg-proef-1', bezet: () => false });
    assert.equal(r.ok, true, r.fout);
    const [pg, redis] = nep.staat().gemaakt;
    assert.deepEqual(r.ids, [pg.id, redis.id]);
    const label = 'rtg.slotsuite.ronde=rtg-proef-1';
    assert.deepEqual(nep.aanroepen().filter(a => a[0] !== 'inspect'), [
      ['pull', 'postgres:16-alpine'], ['pull', 'redis:7-alpine'],
      ['create', '--name', 'rtg-proef-1-postgres', '--label', label, '-p', '5432:5432', '-e', 'POSTGRES_DB=rtgtest',
        '--health-cmd', 'klaar', '--health-interval', '5ms', 'postgres:16-alpine'],
      ['start', pg.id], ['port', pg.id, '5432/tcp'],
      ['create', '--name', 'rtg-proef-1-redis', '--label', label, '-p', '6379:6379', '--health-cmd', 'klaar', 'redis:7-alpine'],
      ['start', redis.id], ['port', redis.id, '6379/tcp']
    ], 'eerst alles ophalen, dan per dienst maken, starten en de poort aan zijn id koppelen');
    assert.equal(nep.aanroepen().filter(a => a[0] === 'inspect' && a[3] === pg.id).length, 3, 'gewacht tot docker hem gezond noemde');
    assert.equal(r.regels.length, 2);
    const weg = await r.stop();
    assert.equal(weg.ok, true, weg.fout);
    assert.deepEqual(nep.aanroepen().slice(-2), [['rm', '-f', '-v', pg.id, redis.id], ['ps', '-aq', '--no-trunc', '--filter', 'label=' + label]],
      'weg met hun volumes, en nagegaan dat er niets van deze ronde staat');
  }, { hostslot: path.join(nep.map, 'host.lock') }); } finally { fs.rmSync(nep.map, { recursive: true, force: true }); }
});

test('de diensten: een bezette poort, een mislukte pull, een vreemde poort of een zieke dienst laat de laag zakken', async () => {
  const D = require('../scripts/lib/diensten');
  const ronde = { ronde: 'rtg-proef-2' };
  const geval = async (gedrag, opties, gezondheid) => {
    const nep = nepDocker(gedrag);
    let resultaat;
    try {
      await require('../scripts/lib/voorbereidingsslot').metHost(nep.map, async () => {
      const r = await D.start(PROEFDIENSTEN(gezondheid), Object.assign({ docker: nep.docker, bezet: () => false }, ronde, opties));
      const voorStop = nep.aanroepen();
      const weg = await r.stop();
      resultaat = { r, voorStop, weg, na: nep.aanroepen().slice(voorStop.length), gemaakt: nep.staat().gemaakt };
      }, { hostslot: path.join(nep.map, 'host.lock') }).catch(e => {
        assert.equal(resultaat?.weg.ok, false); assert.match(e.message, /Afloop is niet aantoonbaar/);
        assert.ok(fs.existsSync(path.join(nep.map, 'host.lock', 'onzeker.log')));
      });
      return resultaat;
    } finally { fs.rmSync(nep.map, { recursive: true, force: true }); }
  };
  let g = await geval({}, { bezet: p => p === 6379 });
  assert.equal(g.r.ok, false);
  assert.match(g.r.fout, /poort 6379 \(redis\) is hier al bezet/);
  assert.deepEqual(g.voorStop, [], 'niets opgehaald en niets gemaakt');
  assert.equal(g.weg.ok, true);

  g = await geval({ pull: 1 });
  assert.match(g.r.fout, /docker pull postgres:16-alpine mislukte/);
  assert.deepEqual(g.gemaakt, [], 'zonder het image van de keten wordt er niets gemaakt');

  g = await geval({ port: { postgres: '0.0.0.0:5433\n' } });
  assert.match(g.r.fout, /poort 5432 hoort niet bij de container van postgres/);
  assert.deepEqual(g.na[0], ['rm', '-f', '-v', g.gemaakt[0].id], 'wat wel gemaakt is, gaat weer weg');
  assert.equal(g.weg.ok, true, g.weg.fout);

  g = await geval({ inspect: { redis: ['running starting', 'running unhealthy'] }, logboek: 'Could not connect' });
  assert.match(g.r.fout, /redis is ongezond: Could not connect/);
  assert.equal(g.gemaakt.length, 2);
  assert.deepEqual(g.na[0], ['rm', '-f', '-v', ...g.gemaakt.map(c => c.id)]);

  g = await geval({ inspect: { postgres: ['exited '] } });
  assert.match(g.r.fout, /postgres is exited/);

  g = await geval({ inspect: { postgres: ['running starting'] } }, {}, KRAP);
  assert.match(g.r.fout, /postgres is na 0 s nog niet gezond, en dan had docker hem al ongezond moeten noemen/);

  g = await geval({ start: 1 });
  assert.match(g.r.fout, /de container van postgres start niet/);
  assert.deepEqual(g.na[0], ['rm', '-f', '-v', g.gemaakt[0].id], 'ook een container die niet startte, gaat weg');

  g = await geval({ rm: 1 });
  assert.equal(g.r.ok, true);
  assert.equal(g.weg.ok, false, 'opruimen dat niet lukt, zegt dat');
  assert.match(g.weg.fout, /niet weg \(rtg\.slotsuite\.ronde=rtg-proef-2\)/);
  g = await geval({ blijft: true });
  assert.equal(g.weg.ok, false, 'docker zegt ja, maar de container staat er nog: dat telt niet als opgeruimd');
  await metFixtureHost(async () => {
    assert.throws(() => D.start(PROEFDIENSTEN(), { ronde: '../x' }), /naam/);
  });
});

test('de diensten: een poort is bezet als er op 127.0.0.1 iets luistert, en daarna niet meer', async () => {
  const D = require('../scripts/lib/diensten');
  const net = require('node:net');
  const server = net.createServer();
  await new Promise(klaar => server.listen(0, '127.0.0.1', klaar));
  const poort = server.address().port;
  assert.equal(await D.bezet(poort), true, 'iets luistert');
  await new Promise(klaar => server.close(klaar));
  assert.equal(await D.bezet(poort), false, 'en daarna niet meer');
});

/* IPv6 ZONDER IPv6. Een container van de dienstenlaag publiceert ook op ::1,
   en een proces dat alleen daar luistert, houdt de poort net zo goed bezet.
   Niet elke machine heeft IPv6 (hier geeft listen op ::1 EAFNOSUPPORT); de
   klop krijgt daarom een eigen verbinder mee, en dan is na te gaan dat hij op
   beide adressen klopt en dat een antwoord op ::1 alleen genoeg is. */
test('de diensten: bezet klopt op 127.0.0.1 en op ::1, en een antwoord op ::1 alleen is bezet', async () => {
  const D = require('../scripts/lib/diensten');
  const { EventEmitter } = require('node:events');
  const nep = open => {
    const gevraagd = [];
    const verbind = (poort, host) => {
      gevraagd.push(host + ':' + poort);
      const s = new EventEmitter();
      s.setTimeout = () => {}; s.destroy = () => {};
      setImmediate(() => s.emit(open.includes(host) ? 'connect' : 'error', new Error('ECONNREFUSED')));
      return s;
    };
    return { gevraagd, verbind };
  };
  for (const [open, verwacht] of [[['::1'], true], [['127.0.0.1'], true], [[], false]]) {
    const n = nep(open);
    assert.equal(await D.bezet(4321, { verbind: n.verbind }), verwacht, 'open op ' + (open.join(', ') || 'niets'));
    assert.deepEqual(n.gevraagd.sort(), ['127.0.0.1:4321', '::1:4321']);
  }
});

/* Een stap die PostgreSQL of Redis vraagt, raakt precies de diensten van zijn
   job: de PostgreSQL-laag van de Slotsuite en de lokale route van de
   kwalificatie vragen het hier allebei na. */
test('de diensten: een stap bereikt alleen een dienst die de job start, op localhost', () => {
  const D = require('../scripts/lib/diensten');
  const diensten = [{ naam: 'postgres', poorten: [{ host: 5432, container: 5432 }] }, { naam: 'redis', poorten: [{ host: 6379, container: 6379 }] }];
  const goed = { DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/rtgtest', REDIS_URL: 'redis://127.0.0.1:6379' };
  assert.equal(D.bereikt(goed, ['postgres', 'redis', 'browser'], diensten), null);
  assert.equal(D.bereikt({ DATABASE_URL: 'postgresql://x@localhost/rtgtest' }, ['postgres'], diensten), null, 'zonder poort de standaardpoort');
  assert.equal(D.bereikt({}, ['browser'], []), null, 'wie geen database vraagt, hoeft er geen te bereiken');
  for (const [env, voorz, dl, reden] of [
    [{ ...goed, DATABASE_URL: 'postgresql://x@db.elders:5432/rtgtest' }, ['postgres'], diensten, /DATABASE_URL bereikt een postgres die de job niet start/],
    [{ ...goed, DATABASE_URL: 'postgresql://x@localhost:5433/rtgtest' }, ['postgres'], diensten, /DATABASE_URL/],
    [{ ...goed, REDIS_URL: 'redis://localhost:6380' }, ['redis'], diensten, /REDIS_URL bereikt een redis/],
    [{}, ['postgres'], diensten, /DATABASE_URL bereikt .* undefined/],
    [goed, ['postgres', 'redis'], [diensten[0]], /REDIS_URL/],
    [goed, ['postgres'], [], /DATABASE_URL/]
  ]) assert.match(String(D.bereikt(env, voorz, dl)), reden, JSON.stringify(env) + ' ' + voorz);
});

/* ============================================================================
   DE POSTGRESQL-TOETSEN IN DE VORM VAN DE KETEN (eigenaarsbesluit D6)

   In ci.yml draait de job `keuringen` scripts/pgtoetsen.js met een
   PostgreSQL- en een Redis-dienst. De Slotsuite draait nu dezelfde stap met
   dezelfde diensten: image, omgeving, poorten en gezondheid uit ci.yml, het
   run-blok letterlijk (de export van RTG_TOETSBRON, dan de toetsen), de
   omgeving van de stap met de werkruimte als de wortel van deze werkboom, en
   een duurmeting in een verse map van haar ronde. Deze toets leest ci.yml als
   tekst en niet via scripts/lib/werkstroom.js.
   ========================================================================== */
test('de Slotsuite: de PostgreSQL-toetsen zijn de stap uit ci.yml, met de diensten van zijn job', () => {
  const lagen = lagenVanEenProces();
  const laag = lagen.find(l => l.id === 'postgres');
  assert.ok(laag, 'de Slotsuite heeft een PostgreSQL-laag');
  assert.equal(laag.hard, true);
  assert.deepEqual(laag.eist, ['docker', NODE_EIS], 'docker en de node van de job, en niet PostgreSQL of Redis: die start de laag zelf');
  assert.equal(laag.overslaanBijSnel, true, 'met --snel geen docker, net als de kwalificatie');
  const ids = lagen.map(l => l.id);
  assert.ok(ids.indexOf('tests') < ids.indexOf('postgres') && ids.indexOf('postgres') < ids.indexOf('keten'), ids.join(', '));

  const job = ciJob('keuringen');
  const diensten = job.slice(job.indexOf('    services:\n'), job.indexOf('    steps:\n'));
  assert.deepEqual(laag.diensten.map(d => d.image), [...diensten.matchAll(/\n {8}image: (\S+)\n/g)].map(m => m[1]), 'de images van de job');
  assert.deepEqual(laag.diensten.map(d => d.poorten.map(p => p.host + ':' + p.container)),
    diensten.split(/\n {6}(?=[\w-]+:\n)/).slice(1).map(d => [...d.matchAll(/\n {10}- (\d+:\d+)\n/g)].map(m => m[1])), 'de poorten van elke dienst');
  assert.deepEqual(laag.diensten[0].env, Object.fromEntries([...diensten.matchAll(/\n {10}(POSTGRES_\w+): (\S+)/g)].map(m => [m[1], m[2]])));
  for (const d of laag.diensten) {
    const blok = diensten.slice(diensten.indexOf('\n      ' + d.naam + ':\n'));
    const opties = /\n {8}options: >-\n((?: {10}[^\n]*\n)+)/.exec(blok)[1].trim().replace(/\s+/g, ' ');
    assert.equal(d.opties.map(w => w.includes(' ') ? '"' + w + '"' : w).join(' '), opties, d.naam + ': de opties van de gezondheidscontrole');
  }

  const run = /\n {8}run: \|\n {10}(export RTG_TOETSBRON=[^\n]+)\n {10}(node scripts\/pgtoetsen\.js)\n {8}env:\n/.exec(job);
  assert.ok(run, 'ci.yml heeft nog de vorm die deze toets leest');
  assert.equal(laag.stappen.length, 1);
  const [, [cmd, args, env, werkmap]] = laag.stappen[0];
  assert.equal(cmd, 'bash');
  assert.deepEqual(args, ['-e', '-c', run[1] + '\nexec "$0" "$@"', process.execPath, 'scripts/pgtoetsen.js'],
    'het run-blok letterlijk met bash -e, en de toetsen met de node van de Slotsuite');
  assert.equal(werkmap, undefined, 'in de repository, zoals in de keten in de checkout');
  const { RTG_TOETSDUUR: ciDuur, ...ciEnv } = stapOmgevingUit(job, run[2]);
  assert.equal(ciDuur, '${{ github.workspace }}/.toetsduur');
  const { RTG_TOETSDUUR: duur, PATH: pad, ...rest } = env;
  assert.deepEqual(rest, Object.fromEntries(Object.entries(ciEnv).map(([k, v]) => [k, v.split('${{ github.workspace }}').join(WORTEL)])),
    'de omgeving van de stap, met alleen de werkruimte ingevuld');
  assert.equal(rest.RTG_EIS_INFRA, 'pg,redis', 'een ontbrekende database laat een toets zakken in plaats van overslaan');
  assert.equal(rest.NODE_OPTIONS, '--require "' + WORTEL + '/test/toetsnaam.js"');
  assert.ok(pad.startsWith(path.dirname(process.execPath) + path.delimiter), 'node in het blok is de node van de Slotsuite');
  assert.ok(path.isAbsolute(duur) && !duur.startsWith(WORTEL + path.sep) && !fs.existsSync(duur), 'een nieuwe duurmeting buiten de repository');
  assert.deepEqual(laag.vers, [duur], 'in een verse map: het register groeit door (O_APPEND)');
  assert.equal(path.basename(duur), 'pg.toetsduur');
  assert.ok(!JSON.stringify(laag).includes('--mag-overslaan'), 'nergens overslaan');
});

test('de PostgreSQL-laag volgt ci.yml en weigert wat hij niet als de keten kan draaien', () => {
  const slot = require('../scripts/slotsuite');
  assert.equal(typeof slot.postgresVanKeten, 'function', 'de Slotsuite leidt haar PostgreSQL-laag niet af uit ci.yml');
  const bron = fs.readFileSync(path.join(WORTEL, '.github/workflows/ci.yml'), 'utf8');
  const ronde = path.join(os.tmpdir(), 'rtg-pg-proef');
  const vervang = (van, naar, tekst) => {
    const t = tekst || bron;
    assert.equal(t.split(van).length, 2, 'precies een keer in ci.yml: ' + van);
    return t.replace(van, () => naar);
  };
  const pg = slot.postgresVanKeten(bron, ronde);
  assert.deepEqual(pg.vers, [path.join(ronde, 'pg.toetsduur')]);
  const keuringen = '    timeout-minutes: 20\n    services:\n      postgres:\n        image: postgres:16-alpine\n';
  assert.equal(slot.postgresVanKeten(vervang(keuringen, keuringen.replace('16-alpine', '19-alpine')), ronde).diensten[0].image, 'postgres:19-alpine',
    'een ander image in ci.yml is hier een ander image, zonder dat iemand iets overtypt');
  const stap = '          node scripts/pgtoetsen.js\n';
  const env = '          RTG_EIS_INFRA: pg,redis\n';
  for (const [naam, tekst, fout] of [
    ['twee stappen', vervang('      - name: De duurmeting van PostgreSQL bewaren\n',
      '      - run: node scripts/pgtoetsen.js\n      - name: De duurmeting van PostgreSQL bewaren\n'), /2 stappen/],
    ['een dienst met credentials', vervang(keuringen, keuringen + '        credentials:\n          username: x\n'), /diensten/],
    ['een database die de job niet start', vervang('@localhost:5432/rtgtest', '@localhost:5433/rtgtest'), /niet start/],
    ['een database op een andere machine', vervang('@localhost:5432/rtgtest', '@db.voorbeeld:5432/rtgtest'), /niet start/],
    ['een andere expressie in de omgeving', vervang('--require "${{ github.workspace }}/test/toetsnaam.js"', '--require "${{ runner.temp }}/x.js"'), /kan hier niet draaien/],
    ['een duurmeting buiten de werkruimte', vervang('RTG_TOETSDUUR: ${{ github.workspace }}/.toetsduur', 'RTG_TOETSDUUR: /tmp/pg.toetsduur'), /duurmeting/],
    ['een extra regel in het blok', vervang(stap, '          echo tussendoor\n' + stap), /run-blok/],
    ['een export uit iets anders', vervang('export RTG_TOETSBRON="$(node -p \'require("./scripts/lib/meetbron").bron()\')"', 'export RTG_TOETSBRON="$HOME"'), /run-blok/],
    ['overslaan zonder database', vervang(stap, '          node scripts/pgtoetsen.js --mag-overslaan\n'), /mag-overslaan/],
    ['een eigen werkmap', vervang(env, env + '        working-directory: server\n'), /0 stappen/],
    ['een eigen shell', vervang(env, env + '        shell: sh\n'), /run-blok/],
    ['een voorwaarde op de stap', vervang('      - name: PostgreSQL-integratietests (elk in een eigen database)\n',
      '      - name: PostgreSQL-integratietests (elk in een eigen database)\n        if: failure()\n'), /voorwaarde/],
    ['de naam van de export ook in de omgeving', vervang(env, env + '          RTG_TOETSBRON: vast\n'), /zelf/],
    ['een browser in de job', vervang('      - name: PostgreSQL-integratietests (elk in een eigen database)\n', '      - run: node scripts/browserinstall.js\n      - name: PostgreSQL-integratietests (elk in een eigen database)\n'), /voorziening/],
    ['een job zonder diensten', vervang(keuringen, keuringen.replace('services', 'servicez')), /dienst/]
  ]) assert.throws(() => slot.postgresVanKeten(tekst, ronde), fout, naam);
});

/* DE DIENSTEN STAAN ER VOOR DE STAP EN ZIJN ER NA DE STAP NIET MEER, ook als
   de stap zakt. Start er een niet, dan zakt de laag en draait de stap niet. */
test('de Slotsuite start de diensten van een laag voor zijn stappen, en ruimt ze op, ook als een stap zakt', async () => {
  const slot = require('../scripts/slotsuite');
  const rapport = path.join(WORTEL, 'RAPPORT-SLOTSUITE.md');
  const voor = fs.readFileSync(rapport, 'utf8');
  const proef = async (exit, opties) => {
    const nep = nepDocker({});
    const merk = path.join(nep.map, 'gedraaid.json');
    try {
      const laag = { id: 'proef', naam: 'PROEF', hard: true, diensten: PROEFDIENSTEN(), stappen: [['stap', [process.execPath, ['-e',
        'const fs = require("fs"); const s = JSON.parse(fs.readFileSync(' + JSON.stringify(nep.staatPad) + ', "utf8"));' +
        'fs.writeFileSync(' + JSON.stringify(merk) + ', JSON.stringify({ gemaakt: s.gemaakt.length, weg: s.weg.length })); process.exit(' + exit + ')']]]] };
      const code = await suiteFixture(slot, { lagen: [laag], rapport: false, diensten: Object.assign({ docker: nep.docker, bezet: () => false }, opties) });
      return { code, tijdens: fs.existsSync(merk) ? JSON.parse(fs.readFileSync(merk, 'utf8')) : null, na: nep.staat() };
    } finally { fs.rmSync(nep.map, { recursive: true, force: true }); }
  };
  let p = await proef(0);
  assert.equal(p.code, 0);
  assert.deepEqual(p.tijdens, { gemaakt: 2, weg: 0 }, 'tijdens de stap staan beide diensten er');
  assert.deepEqual(p.na.weg.sort(), p.na.gemaakt.map(c => c.id).sort(), 'en daarna zijn ze weg');
  p = await proef(1);
  assert.equal(p.code, 1, 'een gezakte stap laat de laag zakken');
  assert.deepEqual(p.na.weg.sort(), p.na.gemaakt.map(c => c.id).sort(), 'en de diensten gaan toch weg');
  p = await proef(0, { bezet: () => true });
  assert.equal(p.code, 1, 'een dienst die niet start, laat de laag zakken');
  assert.equal(p.tijdens, null, 'en de stap draait niet');
  assert.deepEqual(p.na.gemaakt, []);
  assert.equal(fs.readFileSync(rapport, 'utf8'), voor, 'het rapport bleef zoals het was');
});

/* De ladder: pgtoetsen draait nu in de Slotsuite en telt lokaal. PostgreSQL en
   Redis komen daarmee NIET in het referentieprofiel: de laag start ze zelf en
   alleen voor haar eigen stap. Een rij van de lokale keten die ze vraagt
   (`npm run afbouw:software` in release-image.yml) krijgt ze van deze laag
   niet, en telde anders als lokaal op een database die er dan niet is; de
   afbouw telt alleen via de lange kwalificatie, die ze zelf start (hieronder).
   De rij van ci.yml blijft in de lokale keten een rij van de keten
   (ketenwaarde): die draait hem niet zelf, net als de benen van de testlaag. */
/* EEN ONDERBREKING STOPT DE RONDE, EN RUIMT OP (herstelronde 4). De haken op
   SIGINT en SIGTERM liepen nooit: suite() was synchroon (spawnSync, en een
   Atomics.wait in de gezondheidswacht), dus een SIGTERM naar het proces werd
   ingeslikt (de ronde liep door tot ALLES STAAT, exit 0), een Ctrl-C op de
   groep doodde de stap maar de volgende laag draaide, en tijdens de start van
   de diensten bleef de container staan. Nu: exit 130 of 143, geen volgende
   laag, de procesgroep van de stap weg, en geen container met het label van
   de ronde. Een kindproces draait suite() met een nagemaakte docker. */
const ONDERBROKEN = String.raw`
  const [suitePad, docker, merk, gezond, bron, hostslot] = process.argv.slice(2);
  const slot = require(suitePad);
  const D = [{ naam: 'postgres', image: 'postgres:16-alpine', env: {}, poorten: [{ host: 5432, container: 5432 }], opties: [], gezondheid: JSON.parse(gezond) }];
  const sh = t => ['bash', ['-c', t]];
  const lagen = [
    { id: 'een', naam: 'EEN', hard: true, diensten: D, stappen: [['lange stap', sh((slot.RONDE ? 'mkdir -p ' + JSON.stringify(slot.RONDE) + ' && echo ' + JSON.stringify(slot.RONDE) + ' > ' + merk + '.ronde; ' : '') + 'echo $$ > ' + merk + '.pid; echo begin >> ' + merk + '; sleep 20; echo eind >> ' + merk)]] },
    { id: 'twee', naam: 'TWEE', hard: true, stappen: [['tweede laag', sh('echo tweede >> ' + merk)]] }];
  slot.suite({ lagen, rapport: false, boom: bron, hostslot,
    bronpoort: async root => ({ kandidaat: require(require('path').join(require('path').dirname(suitePad), 'lib/pr-voorbereiding')).kandidaat(root) }),
    diensten: { docker, bezet: () => false } }).then(c => {process.exitCode=c;},e=>{console.error(e.message);process.exitCode=e.exitcode||1;});
`;
async function onderbreek(o) {
  const nep = nepDocker(o.gedrag || {}), bron = kleineBron();
  const kind = path.join(nep.map, 'kind.js');
  const merk = path.join(nep.map, 'stap');
  fs.writeFileSync(kind, o.kind || ONDERBROKEN);
  const { spawn } = require('node:child_process');
  const k = spawn(process.execPath, [kind, path.join(WORTEL, o.script || 'scripts/slotsuite.js'), nep.docker, merk, JSON.stringify(o.gezondheid || RUIM), bron.root, path.join(nep.map, 'host.lock')],
    { cwd: WORTEL, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let uit = '';
  k.stdout.on('data', d => { uit += d; }); k.stderr.on('data', d => { uit += d; });
  const weg = new Promise(r => k.on('exit', (code, signal) => r({ code, signal })));
  const t0 = Date.now();
  while (!o.klaar(nep, merk) && Date.now() - t0 < 30000) await new Promise(r => setTimeout(r, 50));
  assert.ok(o.klaar(nep, merk), 'het moment van de onderbreking kwam niet: ' + uit);
  process.kill(o.groep ? -k.pid : k.pid, o.signaal);
  const na = Date.now();
  let grens;
  const einde = await Promise.race([weg, new Promise(r => { grens = setTimeout(() => r(null), 40000); })]);
  clearTimeout(grens);
  if (!einde) try { process.kill(-k.pid, 'SIGKILL'); } catch (e) { /* al weg */ }
  const lees = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  const uitslag = { einde, ms: Date.now() - na, stap: lees(merk).trim().split('\n').filter(Boolean), pid: Number(lees(merk + '.pid')) || null,
    staat: nep.staat(), aanroepen: nep.aanroepen(), uit, rondeVanStap: lees(merk + '.ronde').trim(),
    ronde: fs.readdirSync(os.tmpdir()).filter(n => n.startsWith('rtg-slotsuite-' + k.pid + '-')) };
  uitslag.onzeker = fs.existsSync(path.join(nep.map, 'host.lock', 'onzeker.log'));
  for (const naam of uitslag.ronde) fs.rmSync(path.join(os.tmpdir(), naam), { recursive: true, force: true });
  fs.rmSync(nep.map, { recursive: true, force: true }); bron.weg();
  return uitslag;
}
const leeft = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code !== 'ESRCH'; } };
const blijft = s => s.gemaakt.filter(c => !s.weg.includes(c.id));
test('de Slotsuite: een onderbreking tijdens een stap of de gezondheidswacht stopt de ronde met 130 of 143, en ruimt op', async () => {
  const opStap = (nep, merk) => fs.existsSync(merk) && fs.readFileSync(merk, 'utf8').includes('begin');
  for (const [naam, signaal, groep, code] of [['SIGTERM naar het proces', 'SIGTERM', false, 143], ['Ctrl-C op de groep', 'SIGINT', true, 130]]) {
    const u = await onderbreek({ signaal, groep, klaar: opStap });
    assert.deepEqual(u.einde, { code, signal: null }, naam + ': ' + u.uit);
    assert.ok(u.ms < 15000, naam + ': de ronde stopt meteen, niet na de stap (' + u.ms + ' ms)');
    assert.deepEqual(u.stap, ['begin'], naam + ': de stap stopt, en geen volgende laag');
    assert.ok(u.pid && !leeft(u.pid), naam + ': de stap leeft niet meer');
    assert.equal(u.staat.gemaakt.length, 1);
    assert.deepEqual(blijft(u.staat), [], naam + ': geen container van de ronde blijft staan');
    assert.ok(!/ALLES STAAT/.test(u.uit), naam + ': geen oordeel na een onderbreking');
    assert.ok(u.rondeVanStap.startsWith(path.join(os.tmpdir(), 'rtg-slotsuite-')), naam + ': de stap schreef in de map van de ronde');
    assert.ok(u.ronde.length > 0, naam + ': het rode uitvoerbewijs blijft staan');
  }
  /* Tijdens de gezondheidswacht: docker noemt de dienst nog `starting`. */
  const TRAAG = { cmd: 'klaar', interval: 1000, timeout: 30000, retries: 3, start: 0 };
  const u = await onderbreek({ signaal: 'SIGTERM', gezondheid: TRAAG, gedrag: { inspect: { postgres: ['running starting'] } },
    klaar: nep => nep.aanroepen().some(a => a[0] === 'inspect') });
  assert.deepEqual(u.einde, { code: 143, signal: null }, u.uit);
  assert.ok(u.ms < 15000, 'de wacht stopt meteen (' + u.ms + ' ms)');
  assert.deepEqual(u.stap, [], 'geen stap, geen volgende laag');
  assert.equal(u.staat.gemaakt.length, 1);
  assert.deepEqual(blijft(u.staat), [], 'de container is weg, ook al stond hij nog niet gezond in de lijst van de laag');
  assert.ok(u.aanroepen.some(a => a[0] === 'ps' && a.includes('--filter')), 'opgeruimd op het label van de ronde');
});

/* EN DE LOKALE KWALIFICATIE NET ZO. lokaal() hangt dezelfde haak op
   (scripts/lib/onderbreekbaar.js) met als opruiming de diensten (op hun label
   als hun start nog liep), de werkboom en de images; speel() draait daarvoor
   asynchroon. Dit kind doet wat lokaal() om speel() heen doet, met een
   nagemaakte docker en zonder werkboom of images. */
const KWAL_ONDERBROKEN = String.raw`
  const [kwalPad, docker, merk, gezond, bron, hostslot] = process.argv.slice(2);
  const kwal = require(kwalPad);
  const lib = require('path').join(require('path').dirname(kwalPad), 'lib');
  const OB = require(lib + '/onderbreekbaar'), D = require(lib + '/diensten');
  const ronde = { ronde: 'rtg-kwal-proef', lopend: null };
  const route = { duur: 60000, diensten: [{ naam: 'postgres', image: 'postgres:16-alpine', env: {}, poorten: [{ host: 5432, container: 5432 }], opties: [], gezondheid: JSON.parse(gezond) }],
    stappen: [{ stap: 'lang', opdracht: 'lang', env: {}, argv: ['bash', '-c', 'echo $$ > ' + merk + '.pid; echo begin >> ' + merk + '; sleep 20; echo eind >> ' + merk] },
      { stap: 'daarna', opdracht: 'daarna', env: {}, argv: ['bash', '-c', 'echo tweede >> ' + merk] }] };
  const slots = require(lib + '/voorbereidingsslot');
  slots.metHost(bron, async () => {
  OB.bewaak(async () => { await (ronde.lopend ? ronde.lopend.stop() : D.stop({ ronde: ronde.ronde, docker })); });
  ronde.start = (d, o) => D.start(d, Object.assign({}, o, { docker, bezet: () => false }));
  await kwal.speel(route, bron, ronde);
  }, {hostslot}).then(()=>{process.exitCode=0;},e=>{console.error(e.message);process.exitCode=e.exitcode||1;});
`;
test('de lokale kwalificatie: een onderbreking tijdens een stap stopt de route met 143, en ruimt de diensten op', async () => {
  const u = await onderbreek({ kind: KWAL_ONDERBROKEN, script: 'scripts/kwalificatie.js', signaal: 'SIGTERM',
    klaar: (nep, merk) => fs.existsSync(merk) && fs.readFileSync(merk, 'utf8').includes('begin') });
  assert.deepEqual(u.einde, { code: 143, signal: null }, u.uit);
  assert.ok(u.ms < 15000, 'meteen (' + u.ms + ' ms)');
  assert.deepEqual(u.stap, ['begin'], 'de stap stopt, en de volgende stap draait niet');
  assert.ok(u.pid && !leeft(u.pid));
  assert.equal(u.staat.gemaakt.length, 1);
  assert.deepEqual(blijft(u.staat), []);
  assert.equal(u.onzeker, true, 'onderbroken daemonroute blijft onzeker ondanks zichtbare cleanup');
});

/* WAT DE LOKALE KWALIFICATIE VOORAF EIST, zonder docker of git te toetsen
   (herstelronde 4: de controles op de node en op een ondiepe clone konden
   weg zonder dat een toets zakte). */
test('de lokale kwalificatie mag alleen op een schone, volle clone, met een docker-daemon en de node van .nvmrc', () => {
  assert.equal(typeof kwal.lokaalMag, 'function', 'de voorcontroles van lokaal() zijn niet apart te toetsen');
  const goed = { status: '', info: { status: 0 }, node: '26.15.0', nodeBestand: '26.15.0\n', ondiep: 'false' };
  assert.equal(kwal.lokaalMag(goed), null);
  assert.match(kwal.lokaalMag({ ...goed, status: ' M scripts/x.js\n' }), /niet schoon/);
  assert.match(kwal.lokaalMag({ ...goed, info: { status: 1 } }), /docker-daemon/);
  assert.match(kwal.lokaalMag({ ...goed, info: { status: null, error: new Error('ENOENT') } }), /docker-daemon/);
  assert.match(kwal.lokaalMag({ ...goed, node: '22.23.5' }), /ander experiment/);
  assert.match(kwal.lokaalMag({ ...goed, node: '26.15.1' }), /ander experiment/, 'een andere patch is ook een andere node');
  assert.equal(kwal.lokaalMag({ ...goed, node: '26.2.0', nodeBestand: '26\n' }), null, 'met alleen een major: elke van die major');
  assert.match(kwal.lokaalMag({ ...goed, ondiep: 'true' }), /ondiep/);
  assert.match(kwal.lokaalMag({ ...goed, ondiep: '' }), /ondiep/, 'wie het niet weet, telt niet als vol');
});

/* En in de keten zelf: lokaal() weigert een ondiepe clone (lokaalMag), dus een
   job die de lokale route draait, checkt de hele geschiedenis uit. Sinds
   141904f9 weigerde kwalificatie-lokaal.yml zo elke run: zijn checkout had geen
   fetch-depth, en dan is de clone ondiep. */
test('een job die de lokale kwalificatie draait, checkt de hele geschiedenis uit, anders weigert de route', () => {
  const W = require('../scripts/lib/werkstroom');
  const jobs = [];
  for (const w of W.werkstromen()) for (const [id, job] of Object.entries((w.doc && w.doc.jobs) || {})) {
    if (!(job.steps || []).some(s => /scripts\/kwalificatie\.js\b[^\n]*--lokaal/.test(String(s.run || '')))) continue;
    const co = (job.steps || []).find(s => /^actions\/checkout@/.test(String(s.uses || '')));
    jobs.push([w.bestand + '#' + id, co && String((co.with || {})['fetch-depth'])]);
  }
  assert.ok(jobs.some(([j]) => j === 'kwalificatie-lokaal.yml#lokaal'), JSON.stringify(jobs));
  for (const [j, diepte] of jobs) assert.equal(diepte, '0', j + ' checkt ondiep uit, en dan weigert kwalificatie.js --lokaal');
});

test('de lokale keten en de ladder: pgtoetsen telt lokaal, en PostgreSQL en Redis komen niet in het profiel', () => {
  const ci = require('../scripts/ci-lokaal');
  const ladder = require('../scripts/bewijsladder');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const laag = LAGEN.find(l => l.id === 'postgres');
  assert.ok(laag, 'de Slotsuite heeft een PostgreSQL-laag');
  const rijen = ci.plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  assert.deepEqual(rijen.filter(r => r.doel === 'scripts/pgtoetsen.js').map(r => [r.gat.werkstroom, r.stand, r.oordeel.soortReden]),
    [['ci.yml', 'draait', 'ketenwaarde']], 'de volledige lokale keten herspeelt nu ook de job met zijn eigen diensten');
  const uit = ladder.meet();
  const m = (u, doel) => u.sporten.flatMap(s => s.mechanismen).find(x => x.doel === doel);
  assert.equal(m(uit, 'scripts/pgtoetsen.js').lokaal, true, 'de PostgreSQL-toetsen draaien in de Slotsuite');
  assert.ok(!uit.profiel.aanwezig.includes('postgres') && !uit.profiel.aanwezig.includes('redis'), uit.profiel.aanwezig.join(', '));
  assert.equal(m(ladder.meet({ lagen: kortRoute(LAGEN) }), 'npm run afbouw:software').lokaal, false,
    'de afbouw krijgt geen database van de PostgreSQL-laag: zonder de lange kwalificatie is hij van de keten');
  const zonder = ladder.meet({ lagen: LAGEN.filter(l => l !== laag) });
  assert.equal(zonder.telling.alleenKeten, uit.telling.alleenKeten);
  const keten = u => u.sporten.flatMap(s => s.mechanismen).filter(x => !x.lokaal).map(x => x.doel);
  assert.deepEqual([...new Set(keten(zonder))].filter(d => !keten(uit).includes(d)), [], 'zonder de laag blijft de volledige jobreplay met eigen diensten bestaan');
  assert.deepEqual(zonder.profiel, uit.profiel, 'de laag eist docker, en dat stond er al');
});

// PR794/P0: bronpoort en kandidaatcontrole met eigen kleine repositories.
function p0Fixture(t) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-p0-suite-'));
  const repo = path.join(map, 'repo'); fs.mkdirSync(repo);
  const git = (...args) => require('child_process').execFileSync('git', args, { cwd: repo, stdio: 'pipe' });
  git('init', '-q'); git('config', 'user.name', 'proef'); git('config', 'user.email', 'proef@rtg.invalid');
  fs.writeFileSync(path.join(repo, '.gitignore'), 'public/dist/\n');
  fs.writeFileSync(path.join(repo, 'bron.txt'), 'vast');
  git('add', '.'); git('-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture');
  const slot = require('../scripts/slotsuite');
  t.after(() => { fs.rmSync(map, { recursive: true, force: true }); fs.rmSync(slot.RONDE, { recursive: true, force: true }); });
  const opties = { boom: repo, hostslot: path.join(map, 'host.lock'), rapport: false,
    bronpoort: async root => ({ kandidaat: require('../scripts/lib/pr-voorbereiding').kandidaat(root) }) };
  const laag = (id, code) => ({ id, naam: id, hard: true, stappen: [[id, [process.execPath, ['-e', code], {}, repo]]] });
  return { map, repo, slot, opties, laag };
}
test('PR794 Slotsuite begint geen uitvoerstap bij een rode bronpoort', async t => {
  const f = p0Fixture(t), marker = path.join(f.map, 'niet-starten');
  await assert.rejects(f.slot.suite({ ...f.opties,
    bronpoort: async () => { throw new Error('rode bronpoort'); },
    lagen: [f.laag('mag-niet', `require('fs').writeFileSync(${JSON.stringify(marker)},'fout')`)] }), /rode bronpoort/);
  assert.equal(fs.existsSync(marker), false);
});
test('PR794 bronwijziging blijft staan en stopt de volgende Slotsuite-laag', async t => {
  const f = p0Fixture(t), marker = path.join(f.map, 'niet-starten');
  const code = await f.slot.suite({ ...f.opties, lagen: [
    f.laag('wijzigt', "require('fs').writeFileSync('bron.txt','gewijzigd')"),
    f.laag('mag-niet', `require('fs').writeFileSync(${JSON.stringify(marker)},'fout')`)
  ] });
  assert.equal(code, 1);
  assert.equal(fs.readFileSync(path.join(f.repo, 'bron.txt'), 'utf8'), 'gewijzigd');
  assert.equal(fs.existsSync(marker), false);
});
test('PR794 veranderd genegeerd bouwsel stopt voor de volgende Slotsuite-laag', async t => {
  const f = p0Fixture(t), marker = path.join(f.map, 'niet-starten'), dist = path.join(f.repo, 'public/dist');
  fs.mkdirSync(dist, { recursive: true }); fs.writeFileSync(path.join(dist, 'app.js'), 'oud');
  const bouw = { id: 'bouw', naam: 'bouw', hard: true, bouw: [process.execPath,
    ['-e', `require('fs').writeFileSync(${JSON.stringify(path.join(dist, 'app.js'))},'nieuw')`]] };
  assert.equal(await f.slot.suite({ ...f.opties, lagen: [bouw,
    f.laag('mag-niet', `require('fs').writeFileSync(${JSON.stringify(marker)},'fout')`)] }), 1);
  assert.equal(fs.existsSync(marker), false);
  assert.equal(fs.readFileSync(path.join(dist, 'app.js'), 'utf8'), 'nieuw');
});
test('PR794 diensten gebruiken geregistreerde processen en bewijzen cleanup met een fake docker', async t => {
  const nep = nepDocker({});
  t.after(() => fs.rmSync(nep.map, { recursive: true, force: true }));
  const slots = require('../scripts/lib/voorbereidingsslot');
  await slots.metHost(nep.map, async () => {
    const r = await require('../scripts/lib/diensten').start(PROEFDIENSTEN(),
      { docker: nep.docker, ronde: 'rtg-p0-protocol', bezet: () => false });
    assert.equal(r.ok, true, r.fout);
    assert.equal((await r.stop()).ok, true);
    assert.equal(blijft(nep.staat()).length, 0);
  }, { hostslot: path.join(nep.map, 'host.lock') });
  assert.equal(fs.existsSync(path.join(nep.map, 'host.lock')), false);
});

test('de dekkingsjob krijgt dezelfde volledige bronhistorie als de lokale meters', () => {
  const W = require('../scripts/lib/werkstroom');
  const job = W.werkstromen().find(w => w.bestand === 'ci.yml').doc.jobs.dekking;
  const checkout = job.steps.find(s => String(s.uses || '').startsWith('actions/checkout@'));
  assert.equal(String(checkout.with['fetch-depth']), '0');
  assert.equal(String(checkout.with['persist-credentials']), 'false');
});
