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

   Draai los: node --test test/ketenlokaal.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const WORTEL = path.join(__dirname, '..');
const kwal = require('../scripts/kwalificatie');
const WAARDEN = { GITHUB_SHA: 'c'.repeat(40), RTG_CANDIDATE_IMAGE: 'lokaal:app', RTG_CANDIDATE_BACKUP_IMAGE: 'lokaal:backup' };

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

test('--lokaal zonder docker-daemon zakt met exitcode 1, en raakt niets aan', () => {
  const r = spawnSync(process.execPath, [path.join(WORTEL, 'scripts/kwalificatie.js'), '--lokaal'],
    { cwd: WORTEL, encoding: 'utf8', env: { ...process.env, DOCKER_HOST: 'unix:///nergens/docker.sock' } });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /niet schoon|docker-daemon/);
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

test('de Slotsuite: de routekaart leest de duurmeting van precies haar eigen testronde', () => {
  const lagen = lagenVanEenProces();
  const tests = lagen.find(l => l.id === 'tests');
  const [, [, draaier, env]] = tests.stappen[0];
  const [naam, [, kaartArgs]] = tests.stappen[1];
  assert.equal(draaier[0], 'scripts/test-runner.js');
  assert.equal(naam, 'toets-routekaart');
  assert.equal(kaartArgs[0], 'scripts/toetsroutes.js');
  const arg = v => kaartArgs[kaartArgs.indexOf(v) + 1];
  assert.equal(arg('--ronde'), env.RTG_TOETSDUUR, 'dezelfde duurmeting die de testronde schreef');
  assert.equal(arg('--lees'), '.routejournaal', 'het journaal dat de draaier bij het begin leeggooit');
  assert.equal(arg('--vorige'), 'TOETSROUTES.json');
  assert.ok(!path.resolve(WORTEL, env.RTG_TOETSDUUR).startsWith(WORTEL + path.sep), 'de duurmeting staat buiten de repository');
  assert.ok(!path.resolve(WORTEL, arg('--naar')).startsWith(WORTEL + path.sep), 'en de kaart ook');
  assert.equal(fs.existsSync(env.RTG_TOETSDUUR), false, 'een nieuw pad: er staat nog niets van een eerdere ronde');
  assert.notEqual(lagenVanEenProces().find(l => l.id === 'tests').stappen[0][1][2].RTG_TOETSDUUR, env.RTG_TOETSDUUR,
    'elke ronde een eigen pad');
});

test('de Slotsuite: de kwalificatie is een harde laag die --lokaal draait', () => {
  const laag = lagenVanEenProces().find(l => l.id === 'kwalificatie');
  assert.ok(laag, 'de laag bestaat');
  assert.equal(laag.hard, true);
  assert.deepEqual(laag.stappen.map(s => s[1][1]), [['scripts/kwalificatie.js', '--lokaal']]);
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
  assert.deepEqual(eist, { keten: ['gitref:origin/main'], a11y: ['browser'], schermen: ['browser'],
    kwalificatie: ['docker', 'schone-checkout', 'schone-werkboom'] }, 'PostgreSQL en Redis eist nog geen laag');
  for (const l of lagen.filter(x => x.eist)) assert.equal(l.hard, true, l.id + ' eist iets en is niet hard: dan slaagt de ronde zonder');
  const gevraagd = new Set(require('../scripts/lib/werkstroom').poorten().flatMap(g => g.voorzieningen || []));
  for (const naam of Object.values(eist).flat()) assert.ok(gevraagd.has(naam), naam + ' vraagt geen enkele poort van de keten');
});

test('de Slotsuite kijkt zelf na wat een laag eist, vers en met de peiling van de lokale keten', t => {
  const slot = require('../scripts/slotsuite');
  assert.equal(typeof slot.laagMist, 'function', 'de Slotsuite kijkt niet na wat een laag eist');
  const peil = t.mock.method(require('../scripts/ci-lokaal'), 'voorzieningStaat', naam => ({ er: false, hoe: 'geen ' + naam }));
  for (const laag of slot.LAGEN) assert.deepEqual(slot.laagMist(laag), (laag.eist || []).map(n => 'geen ' + n), laag.id);
  assert.equal(peil.mock.calls.length, slot.LAGEN.flatMap(l => l.eist || []).length);
  assert.equal(peil.mock.calls.length, 6);
  assert.ok(peil.mock.calls.every(c => c.arguments[2] === true), 'zonder het geheugen van een eerdere peiling');
  peil.mock.mockImplementation(() => ({ er: true }));
  for (const laag of slot.LAGEN) assert.deepEqual(slot.laagMist(laag), [], laag.id);
});

test('de Slotsuite: een harde laag zonder wat hij eist, zakt en draait niets', () => {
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
    assert.equal(slot.suite({ lagen: [laag(['gitref:origin/rtg-bestaat-hier-nergens'])], rapport: false }), 1, 'de ronde zakt');
    assert.equal(fs.existsSync(merk), false, 'en van de laag draait niets');
    assert.equal(slot.suite({ lagen: [laag(['gitref:HEAD'])], rapport: false }), 0);
    assert.equal(fs.existsSync(merk), true, 'met de voorziening draait de laag gewoon');
    assert.equal(fs.readFileSync(rapport, 'utf8'), voor, 'het rapport bleef zoals het was');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* EEN VERSE MAP IS OOK EEN EIS. Een meting die een eerdere ronde in dezelfde
   map liet staan, telt anders mee in het oordeel: een scherm dat sindsdien
   verdween, kan zich daar verbergen. Een laag met `vers` draait dus alleen als
   die map er nog niet is, en zakt anders zonder iets te draaien. */
test('de Slotsuite: een laag die een verse map eist, zakt als die er al is, en draait niets', () => {
  const slot = require('../scripts/slotsuite');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slotsuite-vers-'));
  const rapport = path.join(WORTEL, 'RAPPORT-SLOTSUITE.md');
  const voor = fs.readFileSync(rapport, 'utf8');
  try {
    const merk = path.join(map, 'gedraaid');
    const laag = vers => ({ id: 'proef', naam: 'PROEF', hard: true, vers, stappen: [['merk',
      [process.execPath, ['-e', 'require("fs").writeFileSync(' + JSON.stringify(merk) + ', "x")']]]] });
    assert.equal(slot.suite({ lagen: [laag([map])], rapport: false }), 1, 'een map die er al is: de ronde zakt');
    assert.equal(fs.existsSync(merk), false, 'en van de laag draait niets');
    assert.match(slot.laagMist(laag([map])).join('\n'), /bestaat al/);
    assert.equal(slot.suite({ lagen: [laag([path.join(map, 'nieuw')])], rapport: false }), 0);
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

test('de lokale keten en de ladder: de a11y-benen blijven gedekt, en het oordeel telt als lokaal', () => {
  const ci = require('../scripts/ci-lokaal');
  const a11y = require('../scripts/slotsuite').LAGEN.find(l => l.id === 'a11y');
  const rijen = ci.plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  const benen = rijen.filter(r => r.gat.werkstroom === 'ci.yml' && r.doel === 'scripts/a11y.js');
  assert.equal(benen.length, a11y.stappen.length - 1);
  assert.ok(benen.every(r => r.stand === 'gedekt'), 'de Slotsuite draait deze benen al');
  const oordeel = rijen.filter(r => r.doel === 'scripts/a11y-oordeel.js');
  assert.deepEqual(oordeel.map(r => [r.stand, r.oordeel.soortReden]), [['niet-lokaal', 'artefact']],
    'de lokale keten kan het oordeel zelf niet draaien: zijn metingen komen uit de Slotsuite');
  for (const r of benen.concat(oordeel)) for (const v of r.gat.voorzieningen || [])
    assert.ok(a11y.eist.includes(v), v + ' vraagt de keten hier, en de laag eist het niet');
  const m = require('../scripts/bewijsladder').meet().sporten.flatMap(s => s.mechanismen)
    .find(x => x.doel === 'scripts/a11y-oordeel.js');
  assert.equal(m.lokaal, true, 'het oordeel draait in de Slotsuite');
  assert.equal(m.lokaalNiet, undefined, 'en het mist daar niets van de keten');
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
  assert.deepEqual(laag.eist, ['browser']);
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
test('de Slotsuite: de samenvoeging leest de journalen van de benen, zakt op een leeg been, en het oordeel leest de ronde', () => {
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
    let r = slot.draai(bash, bArgs, bEnv, ronde);
    assert.equal(r.ok, true, r.uit);
    assert.equal(fs.readFileSync(path.join(ronde, '.schermjournaal'), 'utf8'), benen.map((b, i) => regel(i)).join(''),
      'elk been, in zijn volgorde');
    fs.writeFileSync(benen[benen.length - 1][1][2].RTG_SCHERMJOURNAAL, '');
    r = slot.draai(bash, bArgs, bEnv, ronde);
    assert.equal(r.ok, false, 'een been dat leeg bleef, laat de samenvoeging zakken, net als in de keten');
    fs.rmSync(path.join(ronde, '.schermjournaal'));
    r = slot.draai(node, mArgs, mEnv);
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
  assert.ok(e2e.every(r => r.stand === 'gedekt'), 'de Slotsuite draait de schermtoetsen al, en de keten niet nog eens: ' +
    e2e.map(r => r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.stand).join(', '));
  const oordeel = rijen.filter(r => r.doel === 'scripts/schermen.js');
  assert.deepEqual(oordeel.map(r => [r.stand, r.oordeel.soortReden]), [['niet-lokaal', 'artefact']],
    'de lokale keten kan het oordeel zelf niet draaien: zijn journalen komen uit de Slotsuite');
  for (const r of e2e.concat(oordeel)) for (const v of r.gat.voorzieningen || [])
    assert.ok(laag.eist.includes(v), v + ' vraagt de keten hier, en de laag eist het niet');
  const uit = ladder.meet();
  const m = doel => uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === doel);
  assert.equal(m('scripts/schermen.js').lokaal, true, 'het oordeel draait in de Slotsuite');
  assert.equal(m('scripts/schermen.js').lokaalNiet, undefined, 'en het mist daar niets van de keten');
  /* Zonder de schermlaag draait de lokale keten de schermtoetsen weer zelf, en
     telt alleen het oordeel weer als keten: de daling komt van precies dat. */
  const zonder = ladder.meet({ lagen: LAGEN.filter(l => l !== laag) });
  assert.equal(zonder.telling.alleenKeten, uit.telling.alleenKeten + 1);
  const keten = u => u.sporten.flatMap(s => s.mechanismen).filter(x => !x.lokaal).map(x => x.doel);
  assert.deepEqual([...new Set(keten(zonder))].filter(d => !keten(uit).includes(d)), ['scripts/schermen.js']);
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

/* DE GRENS STAAT IN HET REGISTER, NIET ALLEEN IN DEZE TOETS. Dat kwalificatie
   lokaal draait, mag niet lezen als "lokaal gelijkwaardig": de bewijsladder
   zet bij het mechanisme wat lokaal ontbreekt, telt het apart, en geeft het
   nooit de graad `bewezen`. */
test('de lokale grens van de kwalificatie: precies de na-controle en de publicatie, met reden', () => {
  const grens = kwal.lokaalGrens(WORTEL);
  assert.deepEqual(grens.map(g => g.opdracht.split(' ').slice(2, 4).join(' ')), ['--controle --fase=na', '--gepubliceerd --image="$RTG_CANDIDATE_IMAGE"']);
  assert.ok(grens.every(g => g.waarom.length > 30), 'elke uitzondering draagt een reden');
});

test('de bewijsladder: kwalificatie telt als lokaal, staat als DEELS lokaal en haalt nooit `bewezen`', () => {
  const ladder = require('../scripts/bewijsladder');
  const uit = ladder.meet();
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/kwalificatie.js');
  assert.equal(m.lokaal, true);
  assert.equal(m.lokaalNiet.length, 2);
  assert.equal(uit.telling.deelsLokaal, 1, 'zichtbaar geteld naast alleenKeten');
  const t = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/toetsroutes.js');
  assert.equal(t.lokaal, true);
  assert.equal(t.lokaalNiet, undefined, 'de routekaart doet lokaal wat de keten doet');
  const vol = { lokaal: true, keten: ['x.yml'], register: 'X.json', stempel: true };
  assert.equal(ladder.graadVan(vol), 'bewezen');
  assert.equal(ladder.graadVan({ ...vol, lokaalNiet: [{ opdracht: 'x', waarom: 'y' }] }), 'gemeten');
  assert.equal(ladder.standVan([{ ...vol, lokaalNiet: [{}] }]).stand, 'stap', 'deels lokaal draagt geen `staat`');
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
