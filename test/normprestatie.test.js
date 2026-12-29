/* DE PRESTATIELAT (scripts/norm.js + BEPROEVING.json).

   De ratel bewaakte tot nu toe alleen statische meters: dekking, keuring,
   dependencies. Prestatie stond nergens vast, dus p99 en doorvoer konden
   ongemerkt wegzakken -- precies wat de ratel voor de andere meters juist
   voorkomt.

   Die cijfers komen uit De Beproeving, die een kwartier draait. De koppeling
   loopt daarom via BEPROEVING.json, en dat is meteen waar het mis kan gaan.
   Drie manieren, alle drie hier vastgelegd:

     1. het bestand ontbreekt          -> geen stilte, maar een reden
     2. de ronde is GEZAKT             -> die cijfers zijn geen lat
     3. een andere machine of modus    -> niet vergelijken, en het zeggen

   Waarom een aparte toets en niet "we draaien npm run norm even": die roept
   keuring.js aan over de hele repo en duurt minuten. Deze toets pakt de functie
   zelf en voert hem bestanden die hij niet leuk vindt.

   Draai los: node --test test/normprestatie.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const norm = require('../scripts/norm.js');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-normpres-'));
test.after(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

let n = 0;
function schrijf(inhoud) {
  const p = path.join(TMP, 'bep' + (++n) + '.json');
  fs.writeFileSync(p, typeof inhoud === 'string' ? inhoud : JSON.stringify(inhoud));
  return p;
}
const goedeRonde = (extra) => Object.assign({
  gedraaid: '2026-08-01T22:00:00.000Z',
  modus: 'sqlite',
  machine: { kernen: 4, geheugenGB: 15, platform: 'linux', node: 'v22.0.0' },
  oordeel: 'PASS',
  gezakteDrempels: 0,
  meters: { p99Ms: 144, doorvoerPerSec: 1875, eventLoopP99Ms: 76.3, herstelSeconden: 1, verhalenSlaagPctStorm: 75.4, geheugenHellingMBPerMin: 0 }
}, extra || {});

test('1. een geslaagde ronde levert cijfers en een bron', () => {
  const r = norm.leesPrestatie(schrijf(goedeRonde()));
  assert.equal(r.reden, undefined, 'geen bezwaar');
  assert.equal(r.cijfers.p99Ms, 144);
  assert.equal(r.bron, '4k/15g/linux/sqlite', 'de bron bindt het cijfer aan machine EN modus');
});

test('2. een ontbrekend bestand geeft een REDEN, geen stille null', () => {
  const r = norm.leesPrestatie(path.join(TMP, 'bestaat-niet.json'));
  assert.equal(r.cijfers, undefined);
  assert.match(r.reden, /ontbreekt/, 'en de reden zegt wat je moet doen');
  assert.match(r.reden, /beproeving/, 'met de opdracht erin');
});

test('3. onleesbaar is iets anders dan afwezig, en zegt dat ook', () => {
  const r = norm.leesPrestatie(schrijf('{dit is geen json'));
  assert.match(r.reden, /onleesbaar/);
  assert.equal(r.cijfers, undefined, 'en levert zeker geen cijfers');
});

/* Dit is de scherpste van de drie. Een ronde die zijn eigen drempels niet haalt
   heeft wel getallen, en die zien er precies zo uit als goede getallen. Zou de
   ratel ze accepteren, dan zou een slechte ronde de lat VERLAGEN en daarna
   zichzelf goedkeuren -- een ratel die achteruit klikt. */
test('4. een GEZAKTE ronde levert geen lat, hoe geldig de getallen ook ogen', () => {
  const r = norm.leesPrestatie(schrijf(goedeRonde({ oordeel: 'GEZAKT', gezakteDrempels: 2 })));
  assert.equal(r.cijfers, undefined, 'de getallen worden niet doorgegeven');
  assert.match(r.reden, /GEZAKT/);
  assert.match(r.reden, /2 drempel/, 'en meldt hoeveel er zakten');
});

test('5. een ronde zonder meters is geen ronde', () => {
  const r = norm.leesPrestatie(schrijf({ oordeel: 'PASS', machine: { kernen: 4 } }));
  assert.match(r.reden, /geen meters/);
});

/* De bron is de rem op appels met peren. Verandert er iets aan de machine of de
   modus, dan MOET de sleutel verschillen -- anders vergelijkt de ratel een p99
   van vier kernen met een p99 van zestien en noemt het vooruitgang. */
test('6. de bron verschilt zodra machine of modus verschilt', () => {
  const basis = norm.bron(goedeRonde());
  assert.notEqual(basis, norm.bron(goedeRonde({ modus: 'postgres' })), 'andere modus');
  assert.notEqual(basis, norm.bron(goedeRonde({ machine: { kernen: 16, geheugenGB: 15, platform: 'linux' } })), 'andere kernen');
  assert.notEqual(basis, norm.bron(goedeRonde({ machine: { kernen: 4, geheugenGB: 64, platform: 'linux' } })), 'ander geheugen');
  assert.notEqual(basis, norm.bron(goedeRonde({ machine: { kernen: 4, geheugenGB: 15, platform: 'darwin' } })), 'ander platform');
  // maar een nieuwe node-versie wist de lat NIET: die wisselt vaker dan de machine
  assert.equal(basis, norm.bron(goedeRonde({ machine: { kernen: 4, geheugenGB: 15, platform: 'linux', node: 'v24.1.0' } })),
    'de node-versie hoort niet in de bron');
  assert.equal(norm.bron({}), null, 'zonder machine geen bron');
});

/* De meters zelf: richting is hier geen detail. Staat p99Ms per ongeluk op
   "omhoog", dan viert de ratel elke vertraging als vooruitgang. */
test('7. elke prestatiemeter heeft een richting die klopt met wat hij meet', () => {
  const verwacht = {
    p99Ms: 'omlaag', doorvoerPerSec: 'omhoog', eventLoopP99Ms: 'omlaag',
    herstelSeconden: 'omlaag', verhalenSlaagPctStorm: 'omhoog', geheugenHellingMBPerMin: 'omlaag'
  };
  assert.equal(norm.PRESTATIEMETERS.length, Object.keys(verwacht).length, 'geen meter erbij of eraf zonder deze lijst bij te werken');
  for (const m of norm.PRESTATIEMETERS) {
    assert.equal(m.richting, verwacht[m.sleutel], m.sleutel + ' wijst de verkeerde kant op');
    assert.ok(m.wat && m.wat.length > 10, m.sleutel + ' hoort uit te leggen wat hij meet');
  }
  // en het oordeel volgt die richting echt
  const p99 = norm.PRESTATIEMETERS.find(m => m.sleutel === 'p99Ms');
  assert.equal(norm.oordeel(p99, 100, 144), 'beter', 'sneller is beter');
  assert.equal(norm.oordeel(p99, 200, 144), 'slechter', 'trager is slechter');
  const dv = norm.PRESTATIEMETERS.find(m => m.sleutel === 'doorvoerPerSec');
  assert.equal(norm.oordeel(dv, 2000, 1875), 'beter', 'meer doorvoer is beter');
  assert.equal(norm.oordeel(dv, 1000, 1875), 'slechter', 'minder doorvoer is slechter');
});

/* En de andere kant van de brug: schrijft De Beproeving wel precies de sleutels
   die de ratel verwacht? Zonder deze toets kan een hernoeming aan de ene kant
   de hele prestatielat stil uitschakelen -- de meters worden dan eeuwig "niet
   gemeten" en niemand die het merkt. */
test('8. de beproeving schrijft exact de sleutels die de ratel leest', () => {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'beproeving.js'), 'utf8');
  const blok = bron.slice(bron.indexOf('const cijfers = {'));
  assert.ok(blok.length > 100, 'het cijferblok staat er nog');
  for (const m of norm.PRESTATIEMETERS) {
    assert.match(blok, new RegExp('\\b' + m.sleutel + '\\s*:'), m.sleutel + ' wordt niet weggeschreven');
  }
  for (const veld of ['gedraaid', 'modus', 'machine', 'oordeel', 'gezakteDrempels']) {
    assert.match(blok, new RegExp('\\b' + veld + '\\s*:'), veld + ' hoort in BEPROEVING.json');
  }
});

test('9. prestatieschuld sluit alleen met schoon, vergelijkbaar en volledig kandidaatbewijs', () => {
  const { assess: beoordeel } = require('../scripts/performance-debt');
  const start = { schema: require('../scripts/beproeving-ci-bewijs').SCHEMA,
    gestart: '2026-12-20T08:00:00Z', commit: '558f4e60386f862a5c3a755c97faba821651768a', proces: { exitcode: 0, logExitcode: 0 } };
  const assess = (candidate, lat, meting, profiel = false) => beoordeel(candidate, lat, meting, profiel, start);
  const commit = '558f4e60386f862a5c3a755c97faba821651768a';
  const lat = { prestatieBron: '4k/17g/linux/sqlite', prestatieKalibratie: 13.3, prestatie: { p99Ms: 233, eventLoopP99Ms: 97.9, doorvoerPerSec: 336, herstelSeconden: 1, verhalenSlaagPctStorm: 100, geheugenHellingMBPerMin: 0 } };
  const geldig = () => ({ gedraaid: '2026-12-20T08:04:00Z',
    stempel: { commit, boomVuil: false, instrument: 'scripts/beproeving.js', node: 'v26.15.0' },
    modus: 'sqlite', machine: { kernen: 4, geheugenGB: 17, platform: 'linux', node: 'v26.15.0', kalibratieBasisMs: 13.3 },
    oordeel: 'PASS', gezakteDrempels: 0, meters: { ...lat.prestatie, stormDuurSec: 180, endpointsOnbereikt: 0, p99Ms: 144, eventLoopP99Ms: 64.8 } });
  const goed = assess(commit, lat, geldig());
  assert.equal(goed.status, 'PASS');
  assert.equal(goed.normResults.length, norm.PRESTATIEMETERS.length);
  assert.ok(goed.normResults.every(r => r.status === 'PASS'));
  assert.equal(assess(commit, { ...lat, prestatie: {} }, geldig()).status, 'BLOCKED');
  assert.deepEqual(goed.targets, { p99Ms: 144, eventLoopP99Ms: 64.8 });
  assert.deepEqual(goed.blockers, []);
  const gevallen = [
    ['verkorte juiste commit', m => { m.stempel.commit = commit.slice(0, 9); }],
    ['oude meting', m => { m.gedraaid = '2026-12-19T08:00:00Z'; }],
    ['verkeerd instrument', m => { m.stempel.instrument = 'scripts/prestaties.js'; }],
    ['verkeerde commit', m => { m.stempel.commit = 'fffffffff'; }],
    ['vuile boom', m => { m.stempel.boomVuil = true; }],
    ['andere hardware', m => { m.machine.kernen = 8; }],
    ['andere kalibratie', m => { m.machine.kalibratieBasisMs = 2; }],
    ['te lage doorvoer', m => { m.meters.doorvoerPerSec = 335; }],
    ['lang herstel', m => { m.meters.herstelSeconden = 2; }],
    ['verloren journey', m => { m.meters.verhalenSlaagPctStorm = 99; }],
    ['groeiend geheugen', m => { m.meters.geheugenHellingMBPerMin = 1; }],
    ['ontbrekende meter', m => { delete m.meters.doorvoerPerSec; }],
    ['trage p99', m => { m.meters.p99Ms = 145; }],
    ['trage eventloop', m => { m.meters.eventLoopP99Ms = 64.9; }],
    ['boolean is geen cijfer', m => { m.meters.p99Ms = true; }],
    ['NaN is geen meting', m => { m.meters.eventLoopP99Ms = NaN; }],
    ['negatief is geen meting', m => { m.meters.p99Ms = -1; }],
    ['rood gedrag', m => { m.oordeel = 'GEZAKT'; }],
    ['vervalste PASS', m => { m.gezakteDrempels = 1; }],
    ['te korte storm', m => { m.meters.stormDuurSec = 179; }],
    ['onbereikte routes', m => { m.meters.endpointsOnbereikt = 1; }]
  ];
  for (const [naam, wijzig] of gevallen) {
    const m = geldig(); wijzig(m);
    const uit = assess(commit, lat, m);
    assert.equal(uit.status, 'BLOCKED', naam);
    assert.ok(uit.blockers.length, naam + ' heeft een concrete reden');
  }
  assert.equal(assess(commit, lat, null).status, 'BLOCKED', 'historisch bewijs vervangt geen verse meting');
  assert.equal(assess('558f4e603', lat, geldig()).status, 'BLOCKED', 'volledige kandidaatidentiteit is verplicht');
  assert.equal(assess(commit, lat, geldig(), true).status, 'BLOCKED', 'een profielrun is diagnose en kan geen schuld sluiten');
  for (const context of [null, { ...start, commit: 'b'.repeat(40) }, { ...start, proces: null },
    { ...start, proces: { exitcode: 1, logExitcode: 0 } }, { ...start, proces: { exitcode: 0, logExitcode: 1 } }])
    assert.equal(beoordeel(commit, lat, geldig(), false, context).status, 'BLOCKED');
});


test('de vaste producentwerklast weigert onbekende of gewijzigde meetknoppen', () => {
  const { workload, WORKLOAD } = require('../scripts/performance-debt');
  assert.deepEqual(workload({ ...WORKLOAD }), WORKLOAD);
  const { ROLPROEF_MAX, ...zonderRolgrens } = WORKLOAD;
  assert.equal(ROLPROEF_MAX, '0', 'nul bindt de volledige rolproefinventaris');
  assert.deepEqual(workload(zonderRolgrens), WORKLOAD, 'de instrumentstandaard is ook onbeperkt');
  for (const anders of [{ MEGA_NIEUW: '1' }, { STORM_WERKERS: '1' }, { SOAK_MIN: '0.1' },
    { ROLPROEF_MAX: '900' }, { ROLPROEF_MAX: '' }, { ROLPROEF_MAX: '-1' }, { ROLPROEF_NIEUW: '0' },
    { SLO_P99_MS: '99999' }, { STRENG: '1' }, { DATABASE_URL: 'postgres://fixture' },
    { NODE_OPTIONS: '--require=./ander.js' }, { RTG_EXTERNE_AI_UIT: '0' }])
    assert.throws(() => workload({ ...WORKLOAD, ...anders }));
});

test('evaluate leest het startmanifest, de eigen meetbytes en de echte procesafloop opnieuw', t => {
  const D = require('../scripts/performance-debt'), R = require('../scripts/lib/voorbereidingsrapport');
  const C = require('../scripts/beproeving-ci-bewijs'), cp = require('node:child_process');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-producentbewijs-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = args => cp.execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  fs.writeFileSync(path.join(root, '.gitignore'), 'node_modules/\n.release/\n');
  fs.mkdirSync(path.join(root, 'node_modules'));
  fs.writeFileSync(path.join(root, 'node_modules/.package-lock.json'), '{}');
  const lat = { prestatieBron: '4k/17g/linux/sqlite', prestatieKalibratie: 13.3,
    prestatie: { p99Ms: 233, eventLoopP99Ms: 97.9, doorvoerPerSec: 336,
      herstelSeconden: 1, verhalenSlaagPctStorm: 100, geheugenHellingMBPerMin: 0 } };
  fs.writeFileSync(path.join(root, 'NORM.json'), JSON.stringify(lat));
  git(['init', '-q']); git(['add', '.']);
  git(['-c', 'user.name=proef', '-c', 'user.email=proef@example.invalid', '-c', 'commit.gpgsign=false',
    '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture']);
  const commit = git(['rev-parse', 'HEAD']);
  const env = { ...D.WORKLOAD, CI: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_JOB: 'performance-debt',
    GITHUB_REPOSITORY: 'rtg/fixture', GITHUB_RUN_ID: '19', GITHUB_RUN_ATTEMPT: '1',
    GITHUB_WORKFLOW_REF: 'rtg/fixture/.github/workflows/ronde.yml@refs/heads/proef', GITHUB_WORKFLOW_SHA: 'a'.repeat(40),
    RTG_PERFORMANCE_COMMIT: commit, RTG_PERFORMANCE_WORKFLOW_COMMIT: 'a'.repeat(40), RTG_PREPARATION_HASH: 'b'.repeat(64) };
  const gestart = new Date(Date.now() - 1000).toISOString();
  const manifest = { schema: C.SCHEMA, gestart, commit, poging: require('node:crypto').randomUUID(),
    bron: D.bron(root, env), voorbereiding: env.RTG_PREPARATION_HASH, herkomst: R.herkomst(env), profiling: false };
  const out = path.join(root, 'artifacts/performance-debt'); fs.mkdirSync(out, { recursive: true });
  const schrijf = (naam, waarde) => fs.writeFileSync(path.join(out, naam), JSON.stringify(waarde));
  schrijf('RUN-IDENTITY.json', manifest);
  schrijf('WORKFLOW-IDENTITY.json', { candidateCommit: commit, workflowCommit: env.GITHUB_WORKFLOW_SHA });
  schrijf('PROCESS-RESULT.json', { exitcode: 0, logExitcode: 0 });
  fs.writeFileSync(path.join(out, 'beproeving.log'), 'fixture: volledige meting\n');
  const meting = { gedraaid: new Date().toISOString(), stempel: { commit, boomVuil: false,
    instrument: 'scripts/beproeving.js', node: 'v26.15.0' }, modus: 'sqlite',
    machine: { kernen: 4, geheugenGB: 17, platform: 'linux', node: 'v26.15.0', kalibratieBasisMs: 13.3 },
    oordeel: 'PASS', gezakteDrempels: 0,
    meters: { ...lat.prestatie, p99Ms: 144, eventLoopP99Ms: 64.8, stormDuurSec: 180, endpointsOnbereikt: 0 } };
  fs.writeFileSync(path.join(root, 'LAATSTE_METING.json'), JSON.stringify(meting));
  const goed = D.evaluate(root, env); assert.equal(goed.status, 'PASS', goed.blockers.join('\n'));
  assert.ok(goed.startSha256 && goed.processSha256 && goed.logSha256 && goed.measurementSha256);
  assert.equal(goed.beproevingSha256, null, 'een niet geschreven basislijn is expliciet afwezig');
  schrijf('PROCESS-RESULT.json', { exitcode: 1, logExitcode: 0 });
  assert.equal(D.evaluate(root, env).status, 'BLOCKED', 'PASS-bestand gevolgd door crash is geen bewijs');
  schrijf('PROCESS-RESULT.json', { exitcode: 0, logExitcode: 0 });
  assert.equal(D.evaluate(root, { ...env, GITHUB_RUN_ATTEMPT: '2' }).status, 'BLOCKED');
  schrijf('RUN-IDENTITY.json', { ...manifest, bron: { ...manifest.bron, normHash: 'f'.repeat(64) } });
  assert.equal(D.evaluate(root, env).status, 'BLOCKED');
  schrijf('RUN-IDENTITY.json', manifest);
  fs.writeFileSync(path.join(root, 'onbekend.json'), '{}');
  assert.equal(D.evaluate(root, env).status, 'BLOCKED', 'geen algemene registeruitzondering');
});

/* DE ISOLATIE IS AFGELEID, NIET BEWEERD (stap 16). RUN-IDENTITY.json zei
   altijd "Fresh GitHub-hosted runner", ook op een laptop en in de replay van
   scripts/lib/jobreplay.js. Nu noemt hij alleen wat het script zelf ziet: de
   geschiedenis van de checkout, of de boom schoon is, de opslag en welke
   sleutels leeg zijn. Een GitHub-runner claimt hij nooit, ook niet met
   GITHUB_ACTIONS in de omgeving: die naam leest hij niet, en dat houdt de job
   herspeelbaar (een script dat een waarde van de runner leest, draait in de
   lokale keten niet). En hij beschrijft de checkout zoals die binnenkwam:
   prepare haalt daarna zelf twee gevolgde registers weg en schrijft onder
   artifacts/, en dat is geen vuil van de checkout. De fixture is daarom als
   deze repo: BEPROEVING.json en LAATSTE_METING.json gevolgd, artifacts/ niet
   genegeerd. */
test('10. de isolatie in RUN-IDENTITY.json is afgeleid en claimt geen runner', t => {
  const { prepare } = require('../scripts/performance-debt');
  const { execFileSync } = require('node:child_process');
  const W = require('../scripts/lib/werkstroom');
  const schoonEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env: schoonEnv }).trim();
  const repo = fs.mkdtempSync(path.join(TMP, 'repo-'));
  git(repo, 'init', '-q'); git(repo, 'config', 'user.email', 'proef@rtg.invalid'); git(repo, 'config', 'user.name', 'proef');
  for (const naam of ['NORM.json', 'BEPROEVING.json', 'LAATSTE_METING.json']) fs.writeFileSync(path.join(repo, naam), '{}\n');
  fs.mkdirSync(path.join(repo, 'node_modules')); fs.writeFileSync(path.join(repo, 'node_modules/.package-lock.json'), '{}\n');
  git(repo, 'add', '-f', '.'); git(repo, 'commit', '-q', '-m', 'basis');
  /* Na elke prepare terug naar de commit, alleen in deze wegwerprepo's. */
  const terug = root => { git(root, 'reset', '-q', '--hard'); git(root, 'clean', '-qfdx'); };
  const kopie = path.join(TMP, 'ondiep');
  git(TMP, 'clone', '-q', '--depth=1', 'file://' + repo, kopie);
  const env = extra => Object.assign({ RTG_PERFORMANCE_COMMIT: git(repo, 'rev-parse', 'HEAD'), RTG_STORE: 'sqlite',
    RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', DATABASE_URL: '', PG_URL: '', SMTP_URL: '', ANTHROPIC_API_KEY: '' }, extra);
  /* Het bewijs van de voorbereiding heeft een eigen toets (voorbereidingsbewijs);
     hier gaat het alleen om wat prepare over de checkout opschrijft. */
  const V = require('../scripts/voorbereidingsbewijs'), echt = V.producentbewijs, werkstroom = 'b'.repeat(40);
  V.producentbewijs = () => ({ rapportHash: 'c'.repeat(64), herkomst: { workflowCommit: werkstroom } });
  t.after(() => { V.producentbewijs = echt; });
  const isolatie = (root, extra) => {
    const m = prepare(root, env({ RTG_PERFORMANCE_WORKFLOW_COMMIT: werkstroom, ...extra }));
    const opgeslagen = JSON.parse(fs.readFileSync(path.join(root, 'artifacts', 'performance-debt', 'RUN-IDENTITY.json'), 'utf8'));
    assert.equal(opgeslagen.isolation, m.isolation);
    assert.equal(fs.existsSync(path.join(root, 'BEPROEVING.json')), false, 'prepare haalde de vorige meting weg');
    terug(root);
    return m.isolation;
  };
  for (const extra of [{}, { GITHUB_ACTIONS: 'true', CI: 'true', RUNNER_ENVIRONMENT: 'github-hosted' }]) {
    const vol = isolatie(repo, extra);
    assert.doesNotMatch(vol, /github|fresh/i, 'geen runner en geen verse machine: ' + vol);
    assert.match(vol, /full history, clean/);
    assert.match(vol, /store sqlite/);
    assert.match(vol, /DATABASE_URL empty, PG_URL empty, SMTP_URL empty, ANTHROPIC_API_KEY empty/);
    assert.match(isolatie(kopie, extra), /shallow history, clean/, 'een ondiepe checkout zoals de keten hem maakt');
  }
  /* Een andere opslag, een gevulde sleutel of een vuile boom wordt geen notitie
     meer maar een weigering, zonder uitvoermap en zonder de sleutel te noemen. */
  const weigert = (extra, patroon) => assert.throws(() => isolatie(repo, extra), e => {
    assert.match(e.message, patroon);
    assert.doesNotMatch(e.message, /sk-geheim/, 'een sleutel staat er nooit met zijn waarde');
    assert.equal(fs.existsSync(path.join(repo, 'artifacts')), false);
    return true;
  });
  weigert({ RTG_STORE: 'postgres' }, /werklast: RTG_STORE/);
  weigert({ ANTHROPIC_API_KEY: 'sk-geheim' }, /werklast: ANTHROPIC_API_KEY/);
  fs.writeFileSync(path.join(repo, 'los.txt'), 'niet vastgelegd\n');
  weigert({}, /wijzigingen buiten de benoemde meetuitvoer/);
  /* De afleiding leest geen waarde over de MACHINE van de runner. De enige
     runnerwaarde is de jobnaam: het producentbewijs hoort bij precies die job. */
  const rijen = W.poorten().filter(g => g.doel === 'scripts/performance-debt.js' && g.soort === 'toets');
  assert.equal(rijen.length, 2);
  for (const g of rijen) assert.deepEqual(g.runnerwaarde.filter(w => w !== 'GITHUB_JOB'), [], g.werkstroom + ':' + g.regel);
});
