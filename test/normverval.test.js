/* DE IJKING VAN HET VERVAL -- regel 2 van de lat, op de bewaker van de ratel.

   scripts/normverval.js bewaakt de enige plek waar de lat omlaag kan: de hand.
   Hij meldde bij zijn eerste draai groen, en dat zei niets -- er stond nog geen
   enkele notitie onder de eis. Een bewaker die nog nooit iets heeft
   tegengehouden is een geruststelling en geen bewaker.

   Elke proef hieronder zet een bekend-FOUTE NORM.json neer in een wegwerprepo
   en eist dat hij zakt, en meteen daarna de goede vorm en eist dat hij opent.
   Dat tweede is niet vanzelfsprekend: een regel die op alles uitslaat, houdt
   net zo weinig tegen als een regel die op niets uitslaat.

   VANDAAG KOMT UIT EEN OMGEVINGSVARIABELE (RTG_VERVAL_VANDAAG). Zonder dat
   haakje zou een verlopen schuld alleen te beproeven zijn door de klok van de
   machine te verzetten, en dat laat rommel achter zodra de proef halverwege
   sneuvelt -- de val die test/meterijk.test.js een halve bladzijde beschrijft.

   Draai los: node --test test/normverval.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'normverval.js');
const VANAF = '2026-01-01';

function metRepo(doe) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-verval-'));
  const git = (...a) => cp.execFileSync('git', a, { cwd: map, encoding: 'utf8' });
  const schrijfNorm = (obj) => fs.writeFileSync(path.join(map, 'NORM.json'), JSON.stringify(obj, null, 2) + '\n');
  try {
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'ijking@rtg.test');
    git('config', 'user.name', 'ijking');
    return doe({
      map, git, schrijfNorm,
      draai: (vandaag, ...extra) => {
        const r = cp.spawnSync(process.execPath, [SCRIPT, ...extra], {
          cwd: map, encoding: 'utf8',
          env: { ...process.env, RTG_VERVAL_WORTEL: map, RTG_VERVAL_VANDAAG: vandaag || '2026-06-01' }
        });
        return { code: r.status, uit: (r.stdout || '') + (r.stderr || '') };
      }
    });
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
}

/* Een NORM.json met de vervalregel erin en een echte meter (keuringTeGroot is
   'omlaag': hoger is slechter). Bewust een BESTAANDE meter, want de richting
   moet uit dezelfde bron komen als waar de ratel hem vandaan haalt. */
const grond = (extra) => ({ vastgelegd: '2026-01-01', vervalregel: { vanaf: VANAF }, meters: { keuringTeGroot: 10 }, ...extra });

function commitGrond(h, extra) {
  h.schrijfNorm(grond(extra));
  h.git('add', '-A'); h.git('commit', '-qm', 'grondslag');
  return h.git('rev-parse', 'HEAD').trim();
}

test('verlopen prestatieschuld leest de echte prestatiegrens en blijft blokkeren tot afbetaling', () => {
  for (const [sleutel, van, verhoogd] of [['p99Ms', 144, 233], ['eventLoopP99Ms', 64.8, 97.9]]) {
    metRepo(h => {
      const basis = commitGrond(h, { prestatie: { [sleutel]: van } });
      const notities = [{ datum: '2026-05-01', meter: sleutel, reden: 'tijdelijke gemeten achterstand',
        soort: 'schuld', sleutel, van, vervalt: '2026-05-31' }];
      h.schrijfNorm(grond({ prestatie: { [sleutel]: verhoogd }, notities }));
      const open = h.draai('2026-06-01', '--basis', basis);
      assert.equal(open.code, 1, open.uit);
      assert.ok(open.uit.includes('de meter staat op ' + verhoogd + ' en hoort terug naar ' + van), open.uit);
      assert.doesNotMatch(open.uit, /staat niet meer in NORM/);
      h.schrijfNorm(grond({ prestatie: { [sleutel]: van }, notities }));
      const betaald = h.draai('2026-06-01', '--basis', basis);
      assert.equal(betaald.code, 0, betaald.uit);
      assert.match(betaald.uit, /is afbetaald/);
      h.schrijfNorm(grond({ prestatie: {}, notities }));
      const ontbreekt = h.draai('2026-06-01', '--basis', basis);
      assert.equal(ontbreekt.code, 1, ontbreekt.uit);
      assert.match(ontbreekt.uit, /staat niet meer in NORM/);
    });
  }
});

/* ==================== 1. DE STILLE VERLAGING ==================== */

test('een lat die met de hand wordt verlaagd ZONDER notitie laat hem zakken', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    h.schrijfNorm(grond({ meters: { keuringTeGroot: 14 } }));      // slechter: hoger mag niet
    const r = h.draai(null, '--basis', basis);
    assert.equal(r.code, 1, 'dit is het gat waar dit script voor bestaat\n' + r.uit);
    assert.match(r.uit, /met de hand verlaagd van 10 naar 14 zonder notitie/);
  });
});

test('dezelfde verlaging MET een notitie die de meter noemt, komt erdoor', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    h.schrijfNorm(grond({
      meters: { keuringTeGroot: 14 },
      notities: [{ datum: '2026-05-01', meter: 'keuringTeGroot 10 -> 14', reden: 'vier modules meeverhuisd',
        soort: 'schuld', sleutel: 'keuringTeGroot', van: 10, vervalt: '2026-12-01' }]
    }));
    const r = h.draai(null, '--basis', basis);
    assert.equal(r.code, 0, 'een verantwoorde verlaging hoort erdoor te komen\n' + r.uit);
    assert.match(r.uit, /verzet van 10 naar 14, met notitie/);
  });
});

test('een notitie over een ANDERE meter dekt de verlaging niet af', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    h.schrijfNorm(grond({
      meters: { keuringTeGroot: 14 },
      notities: [{ datum: '2026-05-01', meter: 'dekkingPct 71 -> 70', reden: 'x', soort: 'structureel', waarheen: 'elders' }]
    }));
    const r = h.draai(null, '--basis', basis);
    assert.equal(r.code, 1, 'anders dekt een willekeurige notitie elke verlaging af\n' + r.uit);
    assert.match(r.uit, /zonder notitie/);
  });
});

test('de lat STRAKKER zetten mag zonder enige notitie', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    h.schrijfNorm(grond({ meters: { keuringTeGroot: 6 } }));
    assert.equal(h.draai(null, '--basis', basis).code, 0, 'beter mag altijd, anders straft de bewaker vooruitgang af');
  });
});

test('een meter die HELEMAAL uit NORM.json verdwijnt, is de stilste verlaging van allemaal', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    h.schrijfNorm(grond({ meters: {} }));
    const r = h.draai(null, '--basis', basis);
    assert.equal(r.code, 1, 'een weggehaalde meter mag niet als "niets veranderd" gelden\n' + r.uit);
    assert.match(r.uit, /is weg/);
  });
});

/* ==================== 2. DE VORM VAN DE NOTITIE ==================== */

/* ==================== 1b. ONTDEKT: een betere meter is geen slechtere code ====================
   ZERO.md par. 3. Een stijging die komt doordat de meter meer ziet, wordt niet
   tegengehouden -- maar ook niet stil opgenomen. De notitie moet een bestaand
   meetscript noemen, een afbouwdoel en een datum dragen, en na die datum het doel
   gehaald hebben. */
const ontdekt = (over) => Object.assign({ datum: '2026-05-01', meter: 'keuringTeGroot 10 -> 14',
  reden: 'de meter telt nu ook de bundeldelen', soort: 'ontdekt', sleutel: 'keuringTeGroot',
  van: 10, naar: 14, doel: 12, meterwijziging: 'scripts/keuring.js leest nu ook de bundeldelen',
  afbouw: 'twee modules knippen langs de naden in check.js regel 13', vervalt: '2026-12-01' }, over || {});

test('ontdekt: een complete notitie dekt een stijging af, en de poort blijft open', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    fs.mkdirSync(path.join(h.map, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(h.map, 'scripts', 'keuring.js'), '// meter\n');
    h.schrijfNorm(grond({ meters: { keuringTeGroot: 14 }, notities: [ontdekt()] }));
    const r = h.draai('2026-06-01', '--basis', basis);
    assert.equal(r.code, 0, r.uit);
    assert.match(r.uit, /afbouw naar 12 tot 2026-12-01/);
  });
});

test('ontdekt: zonder bestaand meetscript, zonder afbouw of zonder doel zakt hij', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    const met = (over) => {
      h.schrijfNorm(grond({ meters: { keuringTeGroot: 14 }, notities: [ontdekt(over)] }));
      return h.draai('2026-06-01', '--basis', basis);
    };
    /* scripts/keuring.js bestaat in deze wegwerprepo NIET: een bewering over een
       meter die er niet is, wijst naar niets. */
    assert.match(met().uit, /bestaat niet/);
    fs.mkdirSync(path.join(h.map, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(h.map, 'scripts', 'keuring.js'), '// meter\n');
    assert.match(met({ meterwijziging: 'de meter is beter' }).uit, /welk meetscript/);
    assert.match(met({ afbouw: '' }).uit, /zonder afbouwplan/);
    assert.match(met({ doel: undefined }).uit, /zonder getal in "doel"/);
    assert.match(met({ vervalt: undefined }).uit, /zonder vervaldatum/);
  });
});

test('ontdekt: na de datum moet het doel gehaald zijn, anders zakt hij', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    fs.mkdirSync(path.join(h.map, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(h.map, 'scripts', 'keuring.js'), '// meter\n');
    h.schrijfNorm(grond({ meters: { keuringTeGroot: 14 }, notities: [ontdekt({ vervalt: '2026-05-31' })] }));
    const open = h.draai('2026-06-01', '--basis', basis);
    assert.equal(open.code, 1, open.uit);
    assert.match(open.uit, /afbouw van ontdekte schuld is verlopen/);
    h.schrijfNorm(grond({ meters: { keuringTeGroot: 12 }, notities: [ontdekt({ vervalt: '2026-05-31' })] }));
    const af = h.draai('2026-06-01', '--basis', basis);
    assert.equal(af.code, 0, af.uit);
    assert.match(af.uit, /is afgebouwd/);
  });
});

test('een notitie onder de eis zonder soort laat hem zakken; met soort niet', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    const met = (n) => { h.schrijfNorm(grond({ notities: [n] })); return h.draai(null, '--basis', basis); };

    let r = met({ datum: '2026-05-01', meter: 'iets', reden: 'omdat' });
    assert.equal(r.code, 1, 'zonder soort hoort hij te zakken\n' + r.uit);
    assert.match(r.uit, /geen soort/);

    r = met({ datum: '2026-05-01', meter: 'iets', reden: 'omdat', soort: 'structureel', waarheen: 'test/x.test.js' });
    assert.equal(r.code, 0, 'een volledige structurele notitie hoort erdoor\n' + r.uit);
  });
});

test('structureel zonder WAARHEEN is verlies en geen vormverandering', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    h.schrijfNorm(grond({ notities: [{ datum: '2026-05-01', meter: 'iets', reden: 'omdat', soort: 'structureel' }] }));
    const r = h.draai(null, '--basis', basis);
    assert.equal(r.code, 1, r.uit);
    assert.match(r.uit, /WAARHEEN/);
  });
});

test('een schuld zonder vervaldatum, zonder sleutel of zonder "van" laat hem zakken', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    const met = (n) => { h.schrijfNorm(grond({ notities: [Object.assign({ datum: '2026-05-01', meter: 'keuringTeGroot', reden: 'r', soort: 'schuld' }, n)] })); return h.draai(null, '--basis', basis); };
    assert.match(met({ sleutel: 'keuringTeGroot', van: 10 }).uit, /zonder vervaldatum/);
    assert.match(met({ sleutel: 'keuringTeGroot', vervalt: '2026-12-01' }).uit, /zonder "van"/);
    assert.match(met({ van: 10, vervalt: '2026-12-01' }).uit, /zonder bekende meter/);
    assert.equal(met({ sleutel: 'keuringTeGroot', van: 10, vervalt: '2026-12-01' }).code, 0, 'compleet hoort erdoor');
  });
});

test('een notitie van VOOR de begindatum wordt niet met terugwerkende kracht ingedeeld', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    h.schrijfNorm(grond({ notities: [{ datum: '2025-11-01', meter: 'oud', reden: 'uit het register van voor de regel' }] }));
    assert.equal(h.draai(null, '--basis', basis).code, 0,
      'zonder deze grens struikelt de regel over de eigen historie en wordt hij binnen een dag uitgezet');
  });
});

/* ==================== 3. DE SCHULD WORDT GEIND ==================== */

test('een VERLOPEN schuld laat hem zakken zolang de meter niet terug is, en opent zodra hij dat wel is', () => {
  metRepo(h => {
    const schuld = (meterstand) => grond({
      meters: { keuringTeGroot: meterstand },
      notities: [{ datum: '2026-05-01', meter: 'keuringTeGroot 10 -> 14', reden: 'even niet', soort: 'schuld',
        sleutel: 'keuringTeGroot', van: 10, vervalt: '2026-07-01' }]
    });
    h.schrijfNorm(schuld(14));
    h.git('add', '-A'); h.git('commit', '-qm', 'met schuld');
    const basis = h.git('rev-parse', 'HEAD').trim();

    /* VOOR de vervaldatum: een lopende schuld is geen fout. */
    const voor = h.draai('2026-06-01', '--basis', basis);
    assert.equal(voor.code, 0, 'een schuld binnen zijn termijn mag staan\n' + voor.uit);
    assert.match(voor.uit, /loopt tot 2026-07-01/);

    /* NA de vervaldatum, meter nog steeds slecht: innen. */
    const na = h.draai('2026-08-01', '--basis', basis);
    assert.equal(na.code, 1, 'na de datum hoort de schuld geind te worden\n' + na.uit);
    assert.match(na.uit, /verlopen op 2026-07-01/);
    assert.match(na.uit, /staat op 14 en hoort terug naar 10/);

    /* NA de vervaldatum, meter hersteld: dan is hij afbetaald. */
    h.schrijfNorm(schuld(9));
    const betaald = h.draai('2026-08-01', '--basis', basis);
    assert.equal(betaald.code, 0, 'een afbetaalde schuld hoort geen fout meer te zijn\n' + betaald.uit);
    assert.match(betaald.uit, /afbetaald/);
  });
});

test('een oude tranche kan alleen met een numeriek voldoende, gedateerde aflossing sluiten', () => {
  metRepo(h => {
    const notitie = (aflossingsbewijs) => ({ datum: '2026-05-01', meter: 'keuringTeGroot 10 -> 14', reden: 'even niet',
      soort: 'schuld', sleutel: 'keuringTeGroot', van: 10, naar: 14, vervalt: '2026-07-01', aflossingsbewijs });
    const latere = (begin) => [
      { datum: '2026-06-01', meter: 'keuringTeGroot 14 -> 20', reden: 'nieuwe noemer', soort: 'structureel', waarheen: 'nieuwe noemer' },
      { datum: '2026-06-01', meter: 'keuringTeGroot ' + begin + ' -> 30', reden: 'volgende noemer', soort: 'structureel', waarheen: 'volgende noemer' }
    ];
    const bewijs = (naar) => ({ datum: '2026-06-01', van: 20, naar, bewijs: 'twee vastgelegde overgangen',
      bronVan: 'keuringTeGroot 14 -> 20', bronNaar: 'keuringTeGroot ' + naar + ' -> 30' });
    const norm = (naar) => grond({ meters: { keuringTeGroot: 30 }, notities: [notitie(bewijs(naar)), ...latere(naar)] });
    h.schrijfNorm(norm(17));
    h.git('add', '-A'); h.git('commit', '-qm', 'latere stand met historische schuld');
    const basis = h.git('rev-parse', 'HEAD').trim();

    const teKlein = h.draai('2026-08-01', '--basis', basis);
    assert.equal(teKlein.code, 1, 'drie verbetering betaalt geen schuld van vier\n' + teKlein.uit);
    assert.match(teKlein.uit, /verbetert 3, maar de schuld is 4/);

    h.schrijfNorm(norm(16));
    const betaald = h.draai('2026-08-01', '--basis', basis);
    assert.equal(betaald.code, 0, 'een bewezen verbetering van vier betaalt de oude +4, ook als latere schuld apart bestaat\n' + betaald.uit);
    assert.match(betaald.uit, /als tranche afbetaald/);
  });
});

test('een verlopen schuld op een PRESTATIEmeter wordt in norm.prestatie gezocht, niet als verdwenen gemeld', () => {
  metRepo(h => {
    const schuld = (p99) => grond({
      prestatie: { p99Ms: p99 },
      notities: [{ datum: '2026-05-01', meter: 'p99Ms 144 -> 233', reden: 'samenvoeging', soort: 'schuld',
        sleutel: 'p99Ms', van: 144, vervalt: '2026-07-01' }]
    });
    h.schrijfNorm(schuld(233));
    h.git('add', '-A'); h.git('commit', '-qm', 'met prestatieschuld');
    const basis = h.git('rev-parse', 'HEAD').trim();
    const na = h.draai('2026-08-01', '--basis', basis);
    assert.equal(na.code, 1, na.uit);
    assert.doesNotMatch(na.uit, /staat niet meer in NORM/, 'de meter staat er wel: in prestatie');
    assert.match(na.uit, /staat op 233 en hoort terug naar 144/);
    h.schrijfNorm(schuld(140));
    const betaald = h.draai('2026-08-01', '--basis', basis);
    assert.match(betaald.uit, /afbetaald/, betaald.uit);
  });
});

/* ==================== 4. DE UITZONDERINGEN VAN DE DELTAPOORT ==================== */

test('een uitzondering zonder vervaldatum of over de datum laat hem zakken', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    const met = (u) => { h.schrijfNorm(grond({ uitzonderingen: [u] })); return h.draai('2026-06-01', '--basis', basis); };
    fs.mkdirSync(path.join(h.map, 'public'), { recursive: true });
    fs.writeFileSync(path.join(h.map, 'public', 'x.html'), '<p style="x">x</p>\n');
    assert.match(met({ regel: 'inline-stijl', pad: 'public/x.html', reden: 'r' }).uit, /geen vervaldatum/);
    assert.match(met({ regel: 'inline-stijl', pad: 'public/x.html', reden: 'r', vervalt: '2026-01-05' }).uit, /verlopen op/);
    assert.equal(met({ regel: 'inline-stijl', pad: 'public/x.html', reden: 'r', vervalt: '2026-12-01' }).code, 0);
  });
});

test('een uitzondering op een bestand dat niet bestaat laat hem zakken, ook met een geldige datum', () => {
  /* Twee stonden er in NORM.json, met een reden en een datum in de toekomst, en
     ze werden door niets gezien. Een uitzondering die naar niets wijst, dekt
     niets af -- maar leest als een besluit. */
  metRepo(h => {
    const basis = commitGrond(h);
    h.schrijfNorm(grond({ uitzonderingen: [{ regel: 'zelfpoortende-toets', pad: 'test/bestaat-niet.pg.test.js',
      reden: 'r', vervalt: '2026-12-01' }] }));
    const r = h.draai('2026-06-01', '--basis', basis);
    assert.equal(r.code, 1, r.uit);
    assert.match(r.uit, /bestaat niet/);
  });
});

/* ==================== 5. WAT ER GEBEURT ALS HIJ NIETS KAN ZIEN ==================== */

test('zonder vervalregel.vanaf zakt hij, en meldt hij niet dat het in orde is', () => {
  metRepo(h => {
    const basis = commitGrond(h);
    h.schrijfNorm({ vastgelegd: '2026-01-01', meters: { keuringTeGroot: 10 } });
    const r = h.draai(null, '--basis', basis);
    assert.equal(r.code, 2, r.uit);
    assert.match(r.uit, /geen vervalregel\.vanaf/);
    assert.doesNotMatch(r.uit, /Geen verlaging zonder reden/);
  });
});

test('zonder basis zakt hij met exitcode 2 en zegt hij dat de verlaging NIET is gemeten', () => {
  metRepo(h => {
    commitGrond(h);
    h.git('branch', '-m', 'main', 'losse-tak');
    const r = h.draai();
    assert.equal(r.code, 2, r.uit);
    assert.match(r.uit, /GEEN BASIS/);
    assert.doesNotMatch(r.uit, /Geen verlaging zonder reden/);
  });
});

test('een meter in NORM.json zonder vindbare richting laat hem zakken in plaats van gokken', () => {
  metRepo(h => {
    h.schrijfNorm(grond({ meters: { keuringTeGroot: 10, zzVerzonnenMeter: 5 } }));
    h.git('add', '-A'); h.git('commit', '-qm', 'met vreemde meter');
    const basis = h.git('rev-parse', 'HEAD').trim();
    h.schrijfNorm(grond({ meters: { keuringTeGroot: 10, zzVerzonnenMeter: 9 } }));
    const r = h.draai(null, '--basis', basis);
    assert.equal(r.code, 1, 'zonder richting is "slechter" niet te bepalen; dan hoort hij te zakken\n' + r.uit);
    assert.match(r.uit, /nergens een richting/);
  });
});

test('de richting van een meter die in een EIGEN script woont wordt gevonden', () => {
  /* Vijf meters wonen niet in norm.js maar in het script dat ze meet
     (dekking, samenhang, schermen, wetten). Die richting staat daar naast de
     METER-constante. Vindt dit script hem niet, dan valt elk van die vijf in
     de tak hierboven -- en dan is de bewaker onbruikbaar op precies de meters
     die het verst van de ratel af staan. */
    metRepo(h => {
    fs.mkdirSync(path.join(h.map, 'scripts'));
    fs.writeFileSync(path.join(h.map, 'scripts', 'proef.js'),
      "const METER = 'zzEigenMeter';\nconst RICHTING = 'omlaag';\n");
    h.schrijfNorm(grond({ meters: { keuringTeGroot: 10, zzEigenMeter: 3 } }));
    h.git('add', '-A'); h.git('commit', '-qm', 'eigen meter');
    const basis = h.git('rev-parse', 'HEAD').trim();

    h.schrijfNorm(grond({ meters: { keuringTeGroot: 10, zzEigenMeter: 8 } }));
    const r = h.draai(null, '--basis', basis);
    assert.equal(r.code, 1, r.uit);
    assert.match(r.uit, /zzEigenMeter/);
    assert.match(r.uit, /verlaagd van 3 naar 8 zonder notitie/,
      'hij moet de RICHTING kennen -- niet klagen dat hij hem niet weet');
  });
});

/* ==================== 6. DE TWEE FUNCTIES APART ====================
   Alles hierboven start het script als proces, en dat is met opzet: zo wordt de
   hele weg gelopen (git lezen, NORM.json parsen, oordelen, exitcode). Wat het
   NIET doet is de twee functies aanraken waar de fijne logica in zit, en de
   mutatiemotor merkte dat meteen op: hij vond geen module bij dit bestand, want
   het laadt er geen. Een toets waarvan de motor niet kan vaststellen WAT hij
   beproeft, telt terecht mee in `toetsenNietGemeten`.

   Deze twee proeven repareren dat bij de oorzaak in plaats van bij het getal. */
const verval = require('../scripts/normverval.js');

test('genoemdeMeters leest de metersleutels uit de vrije tekst van een notitie', () => {
  const bekend = new Set(['kernBreedte', 'kernGedeeld', 'dekkingPct']);
  assert.deepEqual(
    verval.genoemdeMeters({ meter: 'kernBreedte 1394 -> 1395; kernGedeeld 187 -> 188' }, bekend).sort(),
    ['kernBreedte', 'kernGedeeld'], 'twee meters in een notitie horen er allebei uit te komen');

  assert.deepEqual(verval.genoemdeMeters({ meter: 'niets bijzonders' }, bekend), []);
  assert.deepEqual(verval.genoemdeMeters({ sleutel: 'dekkingPct' }, bekend), ['dekkingPct'],
    'ook het gestructureerde veld telt mee, anders dekt een schuldnotitie zichzelf niet af');

  /* GEEN DEELWOORDEN. Zou dit op deelstring matchen, dan dekt een notitie over
     "kernBreedte" ook "kernBreedteXl" af, en dat is precies de soort stille
     dekking waar deze bewaker tegen is. */
  assert.deepEqual(verval.genoemdeMeters({ meter: 'kernBreedteXl 3 -> 4' }, new Set(['kernBreedte'])), [],
    'een langere naam die met een metersleutel begint, is niet die meter');
});

test('slechter kent het verschil tussen een vloer en een plafond', () => {
  assert.equal(verval.slechter('omlaag', 5, 3), true, 'hoger is slechter bij een plafond');
  assert.equal(verval.slechter('omlaag', 2, 3), false);
  assert.equal(verval.slechter('omhoog', 68, 71), true, 'lager is slechter bij een vloer');
  assert.equal(verval.slechter('omhoog', 75, 71), false);
  assert.equal(verval.slechter('omlaag', 3, 3), false, 'gelijk is niet slechter');
});

test('overgang leest uitsluitend de genoemde meter en ondersteunt decimale komma', () => {
  assert.deepEqual(verval.overgang({ meter: 'p99Ms 144 -> 233, eventLoopP99Ms 64,8 -> 97,9' }, 'eventLoopP99Ms'),
    { van: 64.8, naar: 97.9 });
  assert.equal(verval.overgang({ meter: 'p99MsExtra 1 -> 2' }, 'p99Ms'), null, 'geen deelwoordmatch');
});


test('verlopen prestatieschuld krijgt volledige gestructureerde bevindingen zonder de rode exit te veranderen', () => {
  const R = require('../scripts/lib/voorbereidingsrapport');
  const historisch = JSON.parse(fs.readFileSync(path.join(__dirname, '../NORM.json'))).notities
    .filter(n => n?.soort === 'schuld' && ['p99Ms', 'eventLoopP99Ms'].includes(n.sleutel));
  assert.equal(historisch.length, 3);
  metRepo(h => {
    const basis = commitGrond(h, { prestatie: { p99Ms: 144, eventLoopP99Ms: 64.8 } });
    h.schrijfNorm(grond({ prestatie: { p99Ms: 233, eventLoopP99Ms: 97.9 }, notities: historisch }));
    const pad = path.join(h.map, 'verval.json');
    const uit = h.draai('2026-12-20', '--basis', basis, '--rapport', pad);
    assert.equal(uit.code, 1, uit.uit);
    const normBytes = fs.readFileSync(path.join(h.map, 'NORM.json'));
    const verval = JSON.parse(fs.readFileSync(pad));
    const open = R.afhankelijkheden(verval, normBytes, '2026-12-20');
    assert.equal(open.length, 3);
    assert.equal(open.filter(n => n.sleutel === 'p99Ms').length, 2);
    assert.ok(open.every(n => n.stand === 'ROOD_WACHT_OP_METING'));
    for (const verander of [v => v.fouten.pop(), v => v.fouten.push({ code: 'BRONFOUT' }),
      v => { v.fouten[0].code = 'BRONFOUT'; }, v => { v.fouten[0].schuld.nu = 144; },
      v => { v.fouten[0].schuld.notitie.reden = 'andere schuld'; }, v => { v.normHash = 'f'.repeat(64); }]) {
      const v = structuredClone(verval); verander(v);
      assert.throws(() => R.afhankelijkheden(v, normBytes, '2026-12-20'));
    }
    const verschoven = JSON.parse(normBytes);
    verschoven.notities[0].vervalt = '2099-12-31';
    const andereBytes = Buffer.from(JSON.stringify(verschoven));
    assert.throws(() => R.afhankelijkheden({ ...verval, normHash: R.hash(andereBytes) }, andereBytes, '2026-12-20'),
      /schuldobjecten/);
    fs.unlinkSync(pad);
    const ongeldig = h.draai('2026-12-20', '--basis', 'bestaat-niet', '--rapport', pad);
    assert.equal(ongeldig.code, 2);
    assert.equal(fs.existsSync(pad), false, 'een ongecontroleerde basis levert geen bruikbaar rapport');
  });
});

/* DE HELE UITVOER, OOK AAN EEN PIJP (herstelronde 5). In een pijp of een
   socket schrijft node stdout asynchroon, en process.exit() wacht niet tot
   wat nog in de wachtrij staat, weg is. Met `process.exit(main())` kapte hij
   zijn uitslag zo af zodra de lezer achterbleef: test/ci-lokaal.test.js zag in
   een volle ronde de uitvoer na regel 181 van 273 ophouden (rond 16 KB). Hier
   is een trage lezer nagebootst: een haak voor het script laat elke write op
   stdout een beurt van de lus wachten. Wie zijn uitslag zet en de lus laat
   leeglopen, levert dan alles; wie process.exit() roept, niets meer. */
test('hij levert zijn hele uitvoer, ook aan een lezer die achterblijft', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-normverval-traag-'));
  try {
    const haak = path.join(dir, 'traag.js');
    fs.writeFileSync(haak, 'const w = process.stdout.write.bind(process.stdout);\n' +
      'process.stdout.write = (deel, ...rest) => { setImmediate(() => w(deel, ...rest)); return true; };\n');
    const env = Object.assign({}, process.env, { RTG_VERVAL_VANDAAG: '2026-06-01' });
    const direct = cp.spawnSync(process.execPath, [SCRIPT], { cwd: path.join(__dirname, '..'), encoding: 'utf8', env });
    const traag = cp.spawnSync(process.execPath, ['-r', haak, SCRIPT], { cwd: path.join(__dirname, '..'), encoding: 'utf8', env });
    assert.ok(direct.stdout.length > 1000, 'er is uitvoer om te verliezen');
    assert.equal(traag.status, direct.status);
    assert.equal(traag.stdout.length, direct.stdout.length, 'de trage lezer krijgt alles');
    assert.equal(traag.stdout, direct.stdout);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
