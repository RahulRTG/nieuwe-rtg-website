const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { meet, alleToetsen } = require('../scripts/attributie');

function journaal(regels) {
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-attr-')), 'journaal.log');
  fs.writeFileSync(p, regels.join('\n') + '\n');
  return p;
}

/* De sleutel van dit register is de BESTANDSNAAM van een toets. Werkt die niet,
   dan meet alles hieronder iets anders dan het zegt. */
const EEN = alleToetsen()[0];

test('een toets met kanten in het journaal is waargenomen en draagt geen volle ring', () => {
  const p = journaal(['TOETS GET /api/health ' + EEN, 'SCHERM /apps/app.html ' + EEN + ' navigatie']);
  const uit = meet([p]);
  assert.equal(uit.per[EEN].stand, 'waargenomen');
  assert.equal(uit.per[EEN].kanten, 2);
  assert.equal(uit.per[EEN].volleRing, false);
});

/* DIT IS DE REGEL DIE ERTOE DOET. Een toets die niet in het journaal staat mag
   nooit als "raakt niets aan" gelden -- dat is de vorm waarin een planner een
   toets overslaat omdat de METING ontbrak. */
test('een toets zonder waarneming is ongemeten en draagt WEL een volle ring', () => {
  const uit = meet([journaal(['TOETS GET /api/health ' + EEN])]);
  const ander = alleToetsen().find(t => t !== EEN);
  assert.equal(uit.per[ander].stand, 'ongemeten');
  assert.equal(uit.per[ander].volleRing, true);
  /* en er staat er geen enkele op een stand die versmallen zou toestaan */
  const mag = Object.values(uit.per).filter(v => v.volleRing === false);
  assert.equal(mag.length, 1);
});

test('een kant zonder eigenaar telt apart en wordt aan niemand toegeschreven', () => {
  const uit = meet([journaal(['TOETS GET /api/health onbekend', 'SCHERM /apps/app.html onbekend navigatie'])]);
  assert.equal(uit.gemeten.kantenZonderEigenaar, 2);
  assert.equal(uit.gemeten.waargenomen, 0);
  assert.deepEqual(uit.gemeten.onbekendeNamen, []);
});

test('een naam die geen bestaand toetsbestand is, wordt gemeld en niet stil geteld', () => {
  const uit = meet([journaal(['TOETS GET /api/health verdwenen.test.js'])]);
  assert.deepEqual(uit.gemeten.onbekendeNamen, ['verdwenen.test.js']);
  assert.equal(uit.gemeten.waargenomen, 0);
});

test('een ontbrekend journaal levert geen meting maar een leeg gelezen-veld', () => {
  const uit = meet(['/bestaat/niet/journaal.log']);
  assert.deepEqual(uit.gelezen.journalen, []);
  assert.equal(uit.gelezen.ontbrekend.length, 1);
});

/* De bronbestand-as staat er als TEKORT en niet als nul; zodra iemand hem echt
   meet hoort dit veld te verdwijnen en niet stil op 0 te blijven staan. */
test('de niet-gemeten as wordt benoemd in plaats van als nul gepresenteerd', () => {
  const uit = meet([journaal(['TOETS GET /api/health ' + EEN])]);
  assert.match(uit.nietGemeten.bronbestanden, /niet gemeten/);
});

/* ---- DE METING DIE DE PLANNER MOET VERDIENEN ----

   Deze toets bewaakt geen drempel maar een VORM: zolang er toetsbestanden zijn
   die de statische graaf niet ziet, hoort dat getal te bestaan en groter dan
   nul te zijn. Zakt hij ooit naar nul, dan is dat geweldig nieuws en hoort
   iemand hier te komen kijken of het klopt -- en niet of de meter stuk is. */
const { meet: bereik } = require('../scripts/impactbereik');

test('de blinde vlek van de statische graaf wordt geteld en niet weggelaten', () => {
  const uit = bereik(['server/kern/pay/poort.js']);
  assert.ok(uit.gemeten.toetsbestanden > 1000, 'de noemer is de hele testmap');
  assert.ok(uit.gemeten.zonderRequireKantNaarServer > 0,
    'nul zou betekenen dat elke toets via require aan server/ hangt -- controleer dat voor je dit verwacht');
  assert.equal(typeof uit.gemeten.blindePct, 'number');
  /* En de proef zelf: een impactvraag levert een AANTAL en nooit stilte. */
  assert.equal(uit.proeven.length, 1);
  assert.equal(typeof uit.proeven[0].toetsen, 'number');
});

/* ---- WELK PROCES MAG ZICHZELF EEN NAAM GEVEN? ----

   Deze toets bestaat omdat de eerste versie van test/toetsnaam.js hier stil
   fout was: `node --test a.js b.js` maakt een REGELAAR met argv[1] = a.js, en
   die zette RTG_TOETS voor zichzelf. De kinderen erven zijn omgeving, zagen de
   naam al staan en lieten hem staan -- dus meldde het kind dat b.js draaide
   zich als a.js. Een hele scherf sporen op naam van het verkeerde bestand, en
   het register hierboven zou dat als GEMETEN hebben opgeschreven.

   MUTATIE (LAT.md regel 2): de `--test`-controle uit ikDraaiDeToets gehaald
   -> "de regelaar geeft zichzelf geen naam" ZAKT (RAAK). */
const { ikDraaiDeToets } = require('./toetsnaam');

test('een kind van de runner draagt zijn EIGEN naam, ook als hij een andere erfde', () => {
  assert.equal(ikDraaiDeToets('/repo/test/delen.test.js',
    { NODE_TEST_CONTEXT: 'child-v8', RTG_TOETS: 'pasladder.test.js' },
    ['--test-concurrency=2']), 'delen.test.js');
});

test('de regelaar geeft zichzelf geen naam -- hij draait geen toets maar verdeelt ze', () => {
  assert.equal(ikDraaiDeToets('test/pasladder.test.js', {}, ['--test', '--test-concurrency=2']), null);
});

test('een los gedraaid toetsbestand mag wel', () => {
  assert.equal(ikDraaiDeToets('/repo/test/foo.e2e.js', {}, []), 'foo.e2e.js');
});

test('een server die een toets start houdt de naam van die toets', () => {
  /* Het kleinkind erft NODE_TEST_CONTEXT, maar zijn argv[1] is geen toets:
     hij hoort te zwijgen en te houden wat hij erfde -- hij werkt namens die
     toets, en zijn sporen horen dus op diens naam. */
  assert.equal(ikDraaiDeToets('/repo/server/server.js',
    { NODE_TEST_CONTEXT: 'child-v8', RTG_TOETS: 'delen.test.js' }, []), null);
  assert.equal(ikDraaiDeToets('/repo/scripts/dekkingsvloer.js',
    { NODE_TEST_CONTEXT: 'child-v8' }, []), null);
});

/* ---- --naar: HETZELFDE REGISTER, EEN ANDER PAD ----

   De Slotsuite draait deze meter lokaal zoals de keten (ci.yml, job `dekking`):
   op het samengevoegde routejournaal en het schermjournaal, met --schrijf. In
   de keten is ATTRIBUTIE.json een artefact van een wegwerpcheckout; hier zou
   --schrijf hem in de repository zetten, als bestand dat niemand commit en dat
   de schone boom van de kwalificatie breekt. --naar schrijft hetzelfde register
   naar een pad buiten de repository, naar het voorbeeld van
   scripts/toetsroutes.js. Zonder --naar blijft alles zoals het was. */
const { spawnSync } = require('node:child_process');
const WORTEL = path.join(__dirname, '..');
const REGISTER = path.join(WORTEL, 'ATTRIBUTIE.json');

test('--naar schrijft de attributie naar dat pad, ook met --schrijf, en niet in de repository', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-attr-naar-'));
  const was = fs.existsSync(REGISTER) ? fs.readFileSync(REGISTER) : null;
  try {
    const j = path.join(map, 'journaal.log');
    fs.writeFileSync(j, 'TOETS GET /api/health ' + EEN + '\n');
    for (const extra of [[], ['--schrijf']]) {
      const naar = path.join(map, 'uit' + extra.length + '.json');
      const r = spawnSync(process.execPath, [path.join(WORTEL, 'scripts/attributie.js'), '--lees', j, ...extra, '--naar', naar],
        { cwd: WORTEL, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      assert.equal(fs.existsSync(naar), true, 'het register staat op het gevraagde pad (' + extra.join(' ') + ')');
      const uit = JSON.parse(fs.readFileSync(naar, 'utf8'));
      assert.equal(uit.per[EEN].stand, 'waargenomen');
      assert.deepEqual(uit.gelezen.journalen, [j]);
      assert.deepEqual(fs.existsSync(REGISTER) ? fs.readFileSync(REGISTER) : null, was, 'de repository bleef zoals hij was');
    }
    const zonder = spawnSync(process.execPath, [path.join(WORTEL, 'scripts/attributie.js'), '--lees', path.join(map, 'weg.log'),
      '--naar', path.join(map, 'niets.json')], { cwd: WORTEL, encoding: 'utf8' });
    assert.equal(zonder.status, 2, 'zonder journaal geen meting, ook niet naar een ander pad');
    assert.equal(fs.existsSync(path.join(map, 'niets.json')), false);
  } finally {
    /* Schreef een oude attributie.js met --schrijf toch in de repository, dan
       hoort die rommel hier weg; de toets is dan al gezakt. */
    if (was === null) fs.rmSync(REGISTER, { force: true }); else fs.writeFileSync(REGISTER, was);
    fs.rmSync(map, { recursive: true, force: true });
  }
});
