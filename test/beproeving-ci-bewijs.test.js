'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bewijs = require('../scripts/beproeving-ci-bewijs');

test('beproeving exporteert ook de verborgen herkomst en oordelen als bewijs', () => {
  const { ontleed } = require('../scripts/lib/werkstroom');
  const workflow = ontleed(fs.readFileSync(path.join(__dirname, '..', '.github/workflows/ronde.yml'), 'utf8'));
  const upload = workflow.jobs.beproeving.steps.find(step => step.uses?.startsWith('actions/upload-artifact@'));
  assert.equal(String(upload.with['include-hidden-files']), 'true', 'verborgen meetbewijzen worden werkelijk geupload');
  const bestanden = upload.with.path.trim().split(/\s+/);
  for (const naam of ['start', 'meting', 'oordeel'])
    assert.ok(bestanden.includes('.release/beproeving-ci-' + naam + '.json'));
  assert.ok(bestanden.every(naam => !naam.includes('*') && !naam.endsWith('/')), 'alleen benoemde bewijsbestanden');
});

const COMMIT = 'a'.repeat(40);
const norm = {
  prestatieBron: '4k/17g/linux/sqlite', prestatieKalibratie: 13.3,
  prestatie: { p99Ms: 233, eventLoopP99Ms: 97.9 },
  notities: [
    { datum: '2026-08-27', soort: 'schuld', sleutel: 'p99Ms', van: 144, vervalt: '2026-09-30' },
    { datum: '2026-08-27', soort: 'schuld', sleutel: 'eventLoopP99Ms', van: 64.8, vervalt: '2026-09-30' }
  ]
};
function meting(extra = {}) {
  const basis = {
    gedraaid: '2026-10-01T10:01:00.000Z',
    stempel: { commit: COMMIT, boomVuil: false, instrument: 'scripts/beproeving.js', node: 'v26.1.0' },
    modus: 'sqlite', machine: { kernen: 4, geheugenGB: 17, platform: 'linux', node: 'v26.1.0', kalibratieBasisMs: 13.4 },
    oordeel: 'PASS', gezakteDrempels: 0, meters: { p99Ms: 140, eventLoopP99Ms: 64 }
  };
  return Object.assign(basis, extra);
}
const start = { schema: bewijs.SCHEMA, gestart: '2026-10-01T10:00:00.000Z', commit: COMMIT };

test('verlopen prestatieschuld gebruikt de oude lat en niet de verlaagde huidige norm', () => {
  const r = bewijs.doelenUitNorm(norm, '2026-10-01');
  assert.deepEqual(r.fouten, []);
  assert.equal(r.doelen.p99Ms.waarde, 144);
  assert.equal(r.doelen.eventLoopP99Ms.waarde, 64.8);
  assert.equal(r.doelen.p99Ms.bron, 'verlopen schuld');
});

test('een exacte, schone en vergelijkbare Node 26-meting kan de twee schulden bewijzen', () => {
  const r = bewijs.beoordeel({ meting: meting(), norm, start, verwachteCommit: COMMIT,
    verwachteNodeMajor: 26, vandaag: '2026-10-01' });
  assert.equal(r.ok, true, r.fouten.join('\n'));
  assert.equal(r.bron, norm.prestatieBron);
});

test('bron, kalibratie, commit, Node en tijd zijn ieder fail-closed', () => {
  const gevallen = [
    meting({ stempel: { commit: 'b'.repeat(40), boomVuil: false, instrument: 'scripts/beproeving.js', node: 'v26.1.0' } }),
    meting({ stempel: { commit: COMMIT, boomVuil: true, instrument: 'scripts/beproeving.js', node: 'v26.1.0' } }),
    meting({ stempel: { commit: COMMIT, boomVuil: false, instrument: 'scripts/anders.js', node: 'v26.1.0' } }),
    meting({ machine: { kernen: 8, geheugenGB: 17, platform: 'linux', node: 'v26.1.0', kalibratieBasisMs: 13.4 } }),
    meting({ machine: { kernen: 4, geheugenGB: 17, platform: 'linux', node: 'v26.1.0', kalibratieBasisMs: 30 } }),
    meting({ machine: { kernen: 4, geheugenGB: 17, platform: 'linux', node: 'v24.0.0', kalibratieBasisMs: 13.4 } }),
    meting({ gedraaid: '2026-10-01T09:59:59.000Z' })
  ];
  for (const invoer of gevallen) {
    const r = bewijs.beoordeel({ meting: invoer, norm, start, verwachteCommit: COMMIT,
      verwachteNodeMajor: 26, vandaag: '2026-10-01' });
    assert.equal(r.ok, false, 'een onvergelijkbare meting mag niet groen worden');
  }
});

test('een gewone PASS betaalt de schuld niet als de twee echte prestatielatten niet zijn gehaald', () => {
  const r = bewijs.beoordeel({ meting: meting({ meters: { p99Ms: 145, eventLoopP99Ms: 65 } }),
    norm, start, verwachteCommit: COMMIT, verwachteNodeMajor: 26, vandaag: '2026-10-01' });
  assert.equal(r.ok, false);
  assert.match(r.fouten.join('\n'), /p99Ms/);
  assert.match(r.fouten.join('\n'), /eventLoopP99Ms/);
});

test('de workflow publiceert uitsluitend het runartefact en bewaart meting plus log', () => {
  const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ronde.yml'), 'utf8');
  assert.match(yml, /workflow_dispatch:/);
  assert.match(yml, /default:\s*'beproeving'/,
    'een handmatige prestatiemeting hoort niet ook de drie andere urenlange jobs te starten');
  assert.match(yml, /inputs\.omvang == 'alles'/,
    'de volledige wekelijkse ronde moet handmatig nog steeds aanroepbaar blijven');
  assert.match(yml, /node scripts\/beproeving-ci-bewijs\.js --voorbereiden/);
  assert.match(yml, /if:\s*always\(\)[\s\S]{0,240}node scripts\/beproeving-ci-bewijs\.js --controleer/);
  assert.match(yml, /beproeving\.log/);
  assert.match(yml, /\.release\/beproeving-ci-meting\.json/);
  assert.doesNotMatch(yml, /cat LAATSTE_METING\.json/,
    'een oude tracked meting mag nooit als actuele CI-meting in de samenvatting staan');
  assert.match(yml, /beproeving-ci-oordeel\.json/);
  assert.match(yml, /if-no-files-found:\s*error/);
  assert.match(yml, /node-version-file:\s*'\.nvmrc'/);
  assert.match(yml, /ref:\s*\$\{\{ github\.sha \}\}/);
  assert.equal(fs.readFileSync(path.join(__dirname, '..', '.nvmrc'), 'utf8').trim(), '26.15.1');
});

/* DE VERWACHTE COMMIT HOORT BIJ DE TWEE STAPPEN DIE HEM LEZEN, en nergens anders.

   Hij stond in de omgeving van de hele job `beproeving`. Dan erft elke stap
   hem, en scripts/ci-lokaal.js zag in het verval, de verstrengeling, de
   activering, de wekkers, de tredeproef en de zaakwig een ketenwaarde die hier
   niet bestaat; scripts/bewijsladder.js telde ze daarom als "alleen in de
   keten", om een waarde die ze geen van zessen lezen. Hier staat de structuur
   en niet een regex over het hele bestand: die bleef slagen zolang de regel
   ergens in ronde.yml stond, ook op jobniveau. */
test('de verwachte commit staat alleen op de twee stappen van scripts/beproeving-ci-bewijs.js', () => {
  const W = require('../scripts/lib/werkstroom');
  const tekst = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ronde.yml'), 'utf8');
  const job = W.ontleed(tekst).jobs.beproeving;
  for (const [naam, waarde] of Object.entries(job.env || {}))
    assert.doesNotMatch(String(waarde), /\$\{\{/, 'jobs.beproeving.env.' + naam + ' is een ketenwaarde, en die erft elke stap');
  // --paar leest hem niet: die meet, en bindt aan HEAD van de checkout
  const lezers = job.steps.filter(s => typeof s.run === 'string' && /scripts\/beproeving-ci-bewijs\.js --(?!paar)/.test(s.run));
  assert.deepEqual(lezers.map(s => s.run.match(/--(voorbereiden|controleer)/)[1]), ['voorbereiden', 'controleer']);
  for (const s of lezers)
    assert.equal(s.env && s.env.RTG_BEPROEVING_EXPECTED_COMMIT, '${{ github.sha }}', s.name + ' bindt aan het event-SHA');
  /* Nergens anders, ook niet als `$RTG_...` of `env.RTG_...` in een run-blok:
     twee sleutels in de hele werkstroommap, en dat zijn deze twee. */
  const map = path.join(__dirname, '..', '.github', 'workflows');
  const vermeldingen = fs.readdirSync(map).filter(n => /\.ya?ml$/.test(n)).reduce((n, bestand) =>
    n + fs.readFileSync(path.join(map, bestand), 'utf8').split('\n')
      .filter(r => /RTG_BEPROEVING_EXPECTED_COMMIT/.test(W.zonderCommentaar(r))).length, 0);
  assert.equal(vermeldingen, 2);
});

/* DE ANDERE KANT VAN DEZELFDE VERHUIZING. Leest straks een ander script de naam,
   dan krijgt dat in de keten niets meer mee en zakt het daar stil op een lege
   commit. Deze toets zakt dan eerst; zet de waarde dan op DIE stap, en niet terug
   op de job. Gezocht wordt naar de naam in scripts/ en server/. Wat hij niet
   ziet: een script dat ALLE RTG_*-namen opneemt zonder er een te noemen
   (scripts/lib/bewijsboek.js). Dat geen stap van deze job zo'n script laadt, is
   op 20 december 2026 met de hand nagegaan en wordt hier niet bewaakt. */
test('alleen scripts/beproeving-ci-bewijs.js leest RTG_BEPROEVING_EXPECTED_COMMIT', () => {
  const wortel = path.join(__dirname, '..');
  const lezers = [];
  const loop = rel => {
    for (const e of fs.readdirSync(path.join(wortel, rel), { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'data') continue;
      const kind = rel + '/' + e.name;
      if (e.isDirectory()) loop(kind);
      else if (/\.(?:c|m)?js$/.test(e.name) &&
        fs.readFileSync(path.join(wortel, kind), 'utf8').includes('RTG_BEPROEVING_EXPECTED_COMMIT')) lezers.push(kind);
    }
  };
  for (const rel of ['scripts', 'server']) loop(rel);
  assert.deepEqual(lezers.sort(), ['scripts/beproeving-ci-bewijs.js']);
});

/* EN DE NAAM ZONDER DE NAAM (slotherstel, tegenkeuring 3, code). De Slotsuite
   noemt de verwachte commit niet letterlijk: zij leest hem uit de export
   VERWACHTE_COMMIT van scripts/beproeving-ci-bewijs.js, voor haar toegestane
   lijst. Daarmee kan ook een tweede LEZER om de toets hierboven heen:
   `process.env[require('./beproeving-ci-bewijs').VERWACHTE_COMMIT]` bevat de
   naam niet, en zakt in de keten net zo stil op een lege commit. Daarom mag
   onder scripts/ en server/ precies een regel de export noemen of het script
   laden, en dat is deze regel van scripts/slotsuite.js; de lijst die zij
   vult, wordt daar alleen in voorDeStorm geraadpleegd.

   Naherstel van de slotkeuring, vondst 7: "het script laden" was een regel
   met `require` of `import` EN het pad erop. Een require over twee regels,
   of het pad in een variabele, met daarna Object.values over de exports,
   noemt de export niet en ging er ongezien langs. Daarom telt nu elke
   VERMELDING van de naam van het script, waar ook in een bestand en ook in
   commentaar: het woord waar de naam in staat, per bestand. Dat zijn er
   vier, en een vijfde laat deze toets zakken, wat het ook is. Wat de toets
   niet ziet: een naam die in stukken wordt samengesteld, en een lader die
   het script niet noemt (alles uit de map scripts/ bijvoorbeeld). */
test('de export VERWACHTE_COMMIT dient alleen de toegestane lijst van de Slotsuite', () => {
  const wortel = path.join(__dirname, '..');
  const gebruik = [];
  const vermeldingen = [];
  const loop = rel => {
    for (const e of fs.readdirSync(path.join(wortel, rel), { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'data') continue;
      const kind = rel + '/' + e.name;
      if (e.isDirectory()) loop(kind);
      else if (/\.(?:c|m)?js$/.test(e.name) && kind !== 'scripts/beproeving-ci-bewijs.js') {
        const bron = fs.readFileSync(path.join(wortel, kind), 'utf8');
        for (const regel of bron.split('\n'))
          if (/(?<![\w$])VERWACHTE_COMMIT(?![\w$])/.test(regel) || /(?:require|import)\b.*beproeving-ci-bewijs/.test(regel)) gebruik.push([kind, regel.trim()]);
        for (const m of bron.matchAll(/\S*beproeving-ci-bewijs\S*/g)) vermeldingen.push([kind, m[0]]);
      }
    }
  };
  for (const rel of ['scripts', 'server']) loop(rel);
  /* De prestatieproducent gebruikt het hele beoordelingscontract, maar niet deze export. */
  const producent = ['scripts/performance-debt.js', "const C = require('./beproeving-ci-bewijs');"];
  assert.doesNotMatch(fs.readFileSync(path.join(wortel, producent[0]), 'utf8'), /VERWACHTE_COMMIT/);
  assert.deepEqual(gebruik, [producent, ['scripts/slotsuite.js',
    "const VOOR_DE_STORM = new Map([['npm ci', []], ['node scripts/beproeving-ci-bewijs.js --voorbereiden', [require('./beproeving-ci-bewijs').VERWACHTE_COMMIT]]]);"]]);
  /* Elke vermelding van het script: het patroon van de bewijsladder (een
     regex, geen pad), de opdracht van de binding in de kop en in de lijst van
     de Slotsuite, en de ene require. */
  assert.deepEqual(vermeldingen.map(v => v.join(' :: ')).sort(), [
    'scripts/bewijsladder.js :: /beproeving-ci-bewijs\\.js$/]',
    "scripts/performance-debt.js :: require('./beproeving-ci-bewijs');",
    "scripts/slotsuite.js :: [require('./beproeving-ci-bewijs').VERWACHTE_COMMIT]]]);",
    'scripts/slotsuite.js :: scripts/beproeving-ci-bewijs.js',
    'scripts/slotsuite.js :: scripts/beproeving-ci-bewijs.js']);
  const lijst = fs.readFileSync(path.join(wortel, 'scripts', 'slotsuite.js'), 'utf8').split('\n').filter(r => /(?<![\w$])VOOR_DE_STORM(?![\w$])/.test(r));
  assert.equal(lijst.length, 2, 'de lijst wordt gevuld en op een plek geraadpleegd');
  assert.match(lijst[1], /^\s*const mag = .*VOOR_DE_STORM\.get\(regels\[0\]\);$/);
});

test('voorbereiden raakt tracked LAATSTE_METING niet en alleen een verse run wordt gepubliceerd', () => {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'beproeving-ci-bewijs.js'), 'utf8');
  const voorbereiding = bron.slice(bron.indexOf('function voorbereiden'), bron.indexOf('function controleren'));
  assert.doesNotMatch(voorbereiding, /schrijf\(METING/,
    'de wachtstand mag tracked LAATSTE_METING niet self-invalidating wijzigen');
  assert.match(voorbereiding, /schrijf\(CI_METING/);
  assert.equal(bewijs.isVers(meting(), start, COMMIT), true);
  assert.equal(bewijs.isVers(meting({ gedraaid: '2026-10-01T09:59:00.000Z' }), start, COMMIT), false);
  assert.equal(bewijs.isVers(meting(), start, 'b'.repeat(40)), false);
});

test('de Beproeving gebruikt een exacte en geen verkorte Git-stempel', () => {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'beproeving.js'), 'utf8');
  assert.match(bron, /stempel:\s*exactStempel\(\)/);
});

test('productiecode kopieert de twee schuldlatten niet als tweede handmatige waarheid', () => {
  const productie = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'beproeving-ci-bewijs.js'), 'utf8') +
    fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ronde.yml'), 'utf8');
  assert.doesNotMatch(productie, /\b144\b|64[,.]8/,
    'de waarden horen uitsluitend uit NORM.json/vervalcontract te komen');
});


test('de schuldproducent hergebruikt de volledige bron-, start- en machinebeoordeling', () => {
  const { assess } = require('../scripts/performance-debt');
  const extra = { doorvoerPerSec: 336, herstelSeconden: 1, verhalenSlaagPctStorm: 100, geheugenHellingMBPerMin: 0 };
  const lat = { ...norm, prestatie: { ...norm.prestatie, ...extra } };
  const volledig = () => { const m = meting(); Object.assign(m.meters, extra, { stormDuurSec: 180, endpointsOnbereikt: 0 }); return m; };
  for (const wijzig of [() => {}, m => { m.stempel.commit = COMMIT.slice(0, 12); },
    m => { m.stempel.node = 'v24.0.0'; }, m => { m.stempel.instrument = 'ander'; },
    m => { m.machine.kalibratieBasisMs = 100; }, m => { m.gedraaid = '2026-09-01'; }]) {
    const m = volledig(); wijzig(m);
    const gedeeld = bewijs.beoordeel({ meting: m, norm: lat, start, verwachteCommit: COMMIT,
      verwachteNodeMajor: 26, vandaag: '2026-10-01' });
    const schuld = assess(COMMIT, lat, m, false, { ...start, proces: { exitcode: 0, logExitcode: 0 } });
    assert.equal(schuld.status === 'PASS', gedeeld.ok);
    for (const fout of gedeeld.fouten) assert.ok(schuld.blockers.includes(fout));
  }
});

/* SNELHEID TEGEN MAIN OP DEZELFDE MACHINE (scripts/lib/machinepaar.js, besluit eigenaar van
   28 december 2026). Drie metingen: de kandidaat, main, en nog eens de kandidaat. */
const PAAR = require('../scripts/lib/machinepaar');
const MAIN = 'c'.repeat(40);
function drie(eerste = {}, main = {}, tweede = {}) {
  const maak = (commit, minuut, meters) => meting({ gedraaid: '2026-10-01T10:' + minuut + ':00.000Z',
    stempel: { commit, boomVuil: false, instrument: 'scripts/beproeving.js', node: 'v26.1.0' },
    meters: { p99Ms: 233, eventLoopP99Ms: 130, doorvoerPerSec: 430, ...meters,
      p99FijnMs: meters.p99FijnMs ?? meters.p99Ms ?? 200 } });
  return { eerste: maak(COMMIT, '01', eerste), basis: maak(MAIN, '10', main), tweede: maak(COMMIT, '20', tweede),
    kandidaatCommit: COMMIT, basisCommit: MAIN };
}
const oordeelMet = (d, paar = PAAR.vergelijk(d)) => bewijs.beoordeel({ meting: d.eerste, norm, start,
  verwachteCommit: COMMIT, verwachteNodeMajor: 26, vandaag: '2026-10-01', paar });

test('machinepaar: een trage runner is niet rood zolang de kandidaat main bijhoudt, en de lat blijft in beeld', () => {
  const d = drie(), r = oordeelMet(d);
  assert.deepEqual(r.fouten, []);
  assert.equal(r.ok, true);
  assert.equal(r.resultaten.eventLoopP99Ms.gehaald, false);
  assert.match(r.streefdoelen.join('\n'), /eventLoopP99Ms is 130/);
  assert.equal(oordeelMet(d, null).ok, false, 'zonder paar blijft de vaste lat hard');
});

test('machinepaar: rood als beide metingen slechter zijn, niet bij een uitschieter, en ook op doorvoer', () => {
  const traag = oordeelMet(drie({ eventLoopP99Ms: 150 }, {}, { eventLoopP99Ms: 160 }));
  assert.equal(traag.ok, false);
  assert.match(traag.fouten.join('\n'), /trager dan main.*eventLoopP99Ms: 150 en 160.*130/);
  assert.equal(oordeelMet(drie({ eventLoopP99Ms: 190 })).ok, true, 'een van de twee is ruis');
  assert.equal(oordeelMet(drie({ eventLoopP99Ms: 142 }, {}, { eventLoopP99Ms: 142 })).ok, true, 'binnen de marge');
  assert.equal(oordeelMet(drie({ doorvoerPerSec: 380 }, {}, { doorvoerPerSec: 370 })).ok, false);
  // een gehaald streefdoel praat een echte vertraging niet goed
  const snel = { p99Ms: 100, eventLoopP99Ms: 50 };
  assert.equal(oordeelMet(drie(snel, { p99Ms: 55, eventLoopP99Ms: 30 }, snel)).ok, false);
});

test('machinepaar: een vertraging binnen een meetvak van de Beproeving telt, en een vakgrens alleen niet', () => {
  assert.equal(oordeelMet(drie({ p99FijnMs: 225 }, { p99FijnMs: 150 }, { p99FijnMs: 226 })).ok, false, 'alle drie "233", toch 50% trager');
  assert.equal(oordeelMet(drie({ p99Ms: 233, p99FijnMs: 146 }, { p99Ms: 144, p99FijnMs: 143 }, { p99Ms: 233, p99FijnMs: 147 })).ok, true, 'een vak verder, 2% trager');
  const zonder = drie(); delete zonder.basis.meters.p99FijnMs;
  assert.match(PAAR.vergelijk(zonder).fouten.join(), /main: p99Ms is niet gemeten/);
});

test('fijnmeter: telt per milliseconde en komt ongewijzigd in een Beproeving zonder teller, of helemaal niet', () => {
  const { maak, voegToe } = require('../scripts/lib/fijnmeter'), m = maak();
  assert.equal(m.deel(0.99), null);
  for (let i = 1; i <= 200; i++) m.noteer(i);
  assert.equal(m.deel(0.99), 198); assert.equal(m.deel(0.5), 100);
  m.noteer(1e9); assert.equal(m.deel(1), 20000);
  const eigen = require('fs').readFileSync(require.resolve('../scripts/beproeving.js'), 'utf8');
  assert.equal(voegToe(eigen), eigen, 'deze versie heeft hem al');
  const oud = eigen.replace(/^const fijn = .*\n/m, '').replace(' fijn.noteer(ms);', '').replace(' p99FijnMs: fijn.deel(0.99),', '');
  assert.ok(!oud.includes('fijn.'));
  const nieuw = voegToe(oud);
  assert.equal(nieuw.split('fijn.noteer(ms)').length, 2); assert.equal(nieuw.split('p99FijnMs: fijn.deel(0.99)').length, 2);
  assert.throws(() => voegToe(oud.replace('latN++;', 'latN += 1;')), /andere vorm/);
});

test('machinepaar: ontbrekend, ongeldig of andermans bewijs is nooit een vrijspraak', () => {
  const kapot = [d => { d.basis = null; }, d => { d.tweede = null; }, d => { d.basis.oordeel = 'GEZAKT'; },
    d => { d.basis.stempel.commit = 'd'.repeat(40); }, d => { d.tweede.stempel.boomVuil = true; },
    d => { d.basis.machine.kernen = 8; }, d => { d.basis.gedraaid = '2026-10-01T10:30:00.000Z'; },
    d => { d.basisCommit = COMMIT; }, d => { delete d.basis.meters.doorvoerPerSec; }];
  for (const breek of kapot) {
    const d = drie(); breek(d);
    const paar = PAAR.vergelijk(d);
    assert.ok(paar.fouten.length, String(breek));
    assert.equal(PAAR.geldtVoor(paar, d.eerste), false);
    assert.equal(oordeelMet(d, paar).ok, false, 'dan geldt de vaste lat weer');
  }
  const d = drie(), ander = { ...PAAR.vergelijk(d), gedraaid: '2026-10-01T09:00:00.000Z' };
  assert.equal(PAAR.geldtVoor(ander, d.eerste), false, 'een paar van een andere ronde');
});

test('machinepaar: de basis is main, en op main zelf een versie van minstens een week eerder', () => {
  const { kiesBasis } = require('../scripts/lib/machinepaar-meten');
  const git = (opMain, eerder) => Object.assign(() => COMMIT, { stil: a => a[0] === 'rev-parse' ? MAIN
    : a[0] === 'merge-base' ? (opMain ? '' : null) : (assert.ok(a.includes('--before=2026-12-21T00:00:00.000Z')), eerder) });
  const nu = Date.parse('2026-12-28T00:00:00.000Z');
  assert.equal(kiesBasis(git(false), nu).basis, MAIN);
  assert.equal(kiesBasis(git(true, 'e'.repeat(40)), nu).basis, 'e'.repeat(40));
  assert.match(kiesBasis(git(true, null), nu).fout, /week eerder/);
  assert.match(kiesBasis(Object.assign(() => COMMIT, { stil: () => null }), nu).fout, /origin\/main ontbreekt/);
});

test('machinepaar: de weekronde meet het paar na de storm en voor de controle, en bewaart het', () => {
  const { ontleed } = require('../scripts/lib/werkstroom');
  const stappen = ontleed(fs.readFileSync(path.join(__dirname, '..', '.github/workflows/ronde.yml'), 'utf8')).jobs.beproeving.steps;
  const plek = re => stappen.findIndex(s => re.test(s.run || ''));
  const paar = plek(/^node scripts\/beproeving-ci-bewijs\.js --paar/);
  assert.ok(plek(/^npm run beproeving/) < paar && paar < plek(/--controleer/) && plek(/--controleer/) < plek(/^npm run norm/));
  assert.match(stappen.find(s => s.uses?.startsWith('actions/upload-artifact@')).with.path, /beproeving-ci-paar\.json/);
});
