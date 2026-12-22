'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const snapshotModule = require('../scripts/lib/repository-snapshot');
const dagModule = require('../scripts/lib/evidence-dag');
const bb = require('../scripts/lib/bewijsboek');
const planner = require('../scripts/plan');
const uitvoerder = require('../scripts/evidence');
const basis = require('../scripts/evidence-base');
const prReady = require('../scripts/pr-ready');
const evidenceGate = require('../scripts/evidence-gate');
const controlPlane = require('../scripts/evidence-control');
const calibration = require('../scripts/evidence-calibration');
const werkelijkheid = require('../scripts/lib/werkelijkheid');
const { metGedeeldeBrowser } = require('./helper');

let snapshot;
test.before(() => { snapshot = snapshotModule.maak(['scripts/lib', 'test', '.']); });

test('RepositorySnapshot leest een keer en memoized transitieve sluitingen', () => {
  assert.match(snapshot.rootHash, /^[0-9a-f]{64}$/);
  assert.ok(snapshot.aantalBestanden > 10);
  const een = snapshot.sluiting(['test/bewijsboek.test.js']);
  const twee = snapshot.sluiting(['test/bewijsboek.test.js']);
  assert.equal(een, twee, 'dezelfde vraag levert exact hetzelfde immutable resultaat');
  assert.ok(Object.isFrozen(een));
  assert.ok(een.paden.includes('scripts/lib/bewijsboek.js'));
});

test('een dynamisch zoekpad naar hetzelfde externe pakket maakt de interne graaf niet onbegrensd', () => {
  const bron = "const x = require(p ? require.resolve('playwright', { paths: [p] }) : 'playwright');";
  const kanten = werkelijkheid.kantenUit(bron, [[1, bron]], __filename, 'test/x.test.js');
  assert.deepEqual(kanten.onbekend, []);
});

test('Evidence DAG loopt vanaf gewijzigde bron naar afhankelijk bewijs', () => {
  const dag = dagModule.bouw(snapshot, ['test/bewijsboek.test.js']);
  const geraakt = dag.ongeldigVanaf(['bestand:scripts/lib/bewijsboek.js']);
  assert.ok(geraakt.includes('bewijs:test/bewijsboek.test.js'));
  const invoer = dag.bewijsInvoer('test/bewijsboek.test.js');
  assert.match(invoer.hash, /^[0-9a-f]{64}$/);
  assert.ok(invoer.invoer.length > 1);
});

test('bewijsplanner onderscheidt REUSED, REPROVE en UNKNOWN fail-closed', () => {
  const toets = 'test/bewijsboek.test.js';
  const omgeving = bb.omgeving();
  const profiel = bb.omgevingVoor(toets, omgeving);
  const stempel = bb.stempel(snapshot.index, [toets], profiel);
  let nu = 1_800_000_000_000;
  while (bb.inSteekproef(stempel.hash, Math.floor(nu / 86400000))) nu += 86400000;
  const boek = bb.nieuwBoek();
  boek.bewijzen[toets] = bb.bewijsRecord(toets, stempel, profiel, 'groen',
    { vertrouwd: true, commit: 'abc', run: '1', bron: 'test' }, nu - 1000);

  const hergebruik = planner.plan({ snapshot, toetsen: [toets], omgeving, boek, nu,
    wijziging: { basis: 'basis', bestanden: [] } });
  assert.equal(hergebruik.toetsen[0].status, 'REUSED');

  const opnieuw = planner.plan({ snapshot, toetsen: [toets], omgeving, boek, nu,
    wijziging: { basis: 'basis', bestanden: [{ pad: 'scripts/lib/bewijsboek.js',
      verwijderd: false, klasse: 'besturing' }] } });
  assert.equal(opnieuw.toetsen[0].status, 'REPROVE');

  const onbekend = planner.plan({ snapshot, toetsen: [toets], omgeving, boek, nu,
    wijziging: { basis: 'basis', bestanden: [{ pad: 'buiten/de-index.xyz',
      verwijderd: false, klasse: 'implementation' }] } });
  assert.equal(onbekend.toetsen[0].status, 'UNKNOWN');
  assert.equal(onbekend.mode, 'full');
});

test('uitvoerder versmalt alleen REPROVE en schaalt UNKNOWN op naar full', () => {
  const basis = { telling: { REUSED: 1, REPROVE: 1, UNKNOWN: 0 }, toetsen: [
    { toets: 'test/a.test.js', status: 'REUSED' },
    { toets: 'test/b.e2e.js', status: 'REPROVE' }
  ] };
  assert.deepEqual(uitvoerder.selectie(basis), {
    volledig: false, unit: [], e2e: ['b.e2e.js'], reused: 1
  });
  const onzeker = { mode: 'full', telling: { REUSED: 0, REPROVE: 0, UNKNOWN: 1 }, toetsen: [
    { toets: 'test/a.test.js', status: 'UNKNOWN' }
  ] };
  assert.deepEqual(uitvoerder.selectie(onzeker), {
    volledig: true, unit: ['a.test.js'], e2e: [], reused: 0
  });
  const gemengd = { mode: 'incremental', telling: { REUSED: 1, REPROVE: 0, UNKNOWN: 1 }, toetsen: [
    { toets: 'test/a.test.js', status: 'REUSED' },
    { toets: 'test/b.test.js', status: 'UNKNOWN' }
  ] };
  assert.deepEqual(uitvoerder.selectie(gemengd).unit, ['b.test.js'],
    'een lokaal onbekend bewijs draait zelf, zonder alle onafhankelijke bewijzen ongeldig te maken');
  assert.deepEqual(uitvoerder.selectie({ ...gemengd, toetsen: gemengd.toetsen.concat([
    { toets: 'test/c.e2e.js', status: 'REPROVE' }
  ]) }, 'unit').e2e, [], 'de unithelft start geen browserwerk');
  assert.deepEqual(uitvoerder.selectie({ ...gemengd, toetsen: gemengd.toetsen.concat([
    { toets: 'test/c.e2e.js', status: 'REPROVE' }
  ]) }, 'e2e').unit, [], 'de browserhelft start geen unitwerk');
});

test('de nachtelijke force-full vlag bereikt de planner echt', () => {
  assert.deepEqual(uitvoerder.planOpties([], { RTG_FORCE_FULL: '1' }), { forceFull: true });
  assert.deepEqual(uitvoerder.planOpties(['--full'], {}), { forceFull: true });
  assert.deepEqual(uitvoerder.planOpties([], { RTG_FORCE_FULL: '0' }), { forceFull: false });
  let ontvangen = null;
  const plan = uitvoerder.maakPlan([], { RTG_FORCE_FULL: '1' }, (opties) => {
    ontvangen = opties;
    return { mode: 'full' };
  });
  assert.deepEqual(ontvangen, { forceFull: true });
  assert.equal(plan.mode, 'full');
});

test('een handmatige bewijsrun bindt input, event en echte HEAD aan dezelfde commit', () => {
  const sha = 'a'.repeat(40);
  assert.deepEqual(controlPlane.bindCommit(sha, sha, sha), { commit:sha, event:sha, head:sha });
  assert.throws(() => controlPlane.bindCommit('a'.repeat(39), sha, sha), /geen volledige/);
  assert.throws(() => controlPlane.bindCommit(sha, 'b'.repeat(40), sha), /eventcommit/);
  assert.throws(() => controlPlane.bindCommit(sha, sha, 'b'.repeat(40)), /HEAD/);
});

test('de GitHub-samenvatting ontsnapt backslashes vóór tabelstrepen', () => {
  assert.equal(uitvoerder.markdownCel('reden \\| tweede\nregel'),
    'reden ' + '\\'.repeat(3) + '| tweede regel');
});

test('bewijsbasis kiest alleen een groene push-run van exact dezelfde commit', () => {
  const runs = [
    { id: 1, head_sha: 'abc', status: 'completed', conclusion: 'failure', event: 'push' },
    { id: 2, head_sha: 'anders', status: 'completed', conclusion: 'success', event: 'push' },
    { id: 3, head_sha: 'abc', status: 'completed', conclusion: 'success', event: 'pull_request' },
    { id: 4, head_sha: 'abc', status: 'completed', conclusion: 'success', event: 'push' }
  ];
  assert.equal(basis.kiesRun(runs, 'abc').id, 4);
  assert.equal(basis.kiesRun(runs, 'weg'), null);
});

test('bewijsbasis valt alleen terug op een groene voorouder en houdt exact vooraan', () => {
  const runs = [
    { id: 9, head_sha: 'zijtak', status: 'completed', conclusion: 'success', event: 'push' },
    { id: 8, head_sha: 'ouder', status: 'completed', conclusion: 'success', event: 'push' },
    { id: 7, head_sha: 'basis', status: 'completed', conclusion: 'success', event: 'push' },
    { id: 6, head_sha: 'rood', status: 'completed', conclusion: 'failure', event: 'push' }
  ];
  const voorouders = new Set(['ouder', 'basis']);
  assert.deepEqual(basis.kiesRuns(runs, 'basis', (a) => voorouders.has(a)).map((r) => r.id),
    [7, 8], 'exact wint; alleen bewezen voorouders volgen');
  assert.deepEqual(basis.kiesRuns(runs, 'nieuw', (a) => voorouders.has(a)).map((r) => r.id),
    [8, 7], 'zonder exacte run blijven niet-voorouders buiten beeld');
});

test('een nieuwere rode nachtelijke ijking degradeert ouder bewijs fail-closed', () => {
  const bewijs = { created_at: '2026-09-29T12:00:00Z' };
  assert.equal(basis.kalibratieBlokkeert(bewijs, {
    created_at: '2026-09-30T02:00:00Z', status: 'completed', conclusion: 'failure' }), true);
  assert.equal(basis.kalibratieBlokkeert(bewijs, {
    created_at: '2026-09-30T02:00:00Z', status: 'completed', conclusion: 'success' }), false);
  assert.equal(basis.kalibratieBlokkeert({ created_at: '2026-09-30T03:00:00Z' }, {
    created_at: '2026-09-30T02:00:00Z', status: 'completed', conclusion: 'failure' }), false,
  'een later schoon bewijs herstelt het vertrouwen');
  assert.equal(basis.laatsteAndereRun([{ id: 12 }, { id: 11 }], '12').id, 11,
    'de lopende schedule is nog geen kalibratie-uitspraak over zichzelf');
});

test('de planner noemt de volledige fallback en de risicobaan expliciet', () => {
  const besluit = planner.modusbesluit({ volledig: true },
    { REUSED: 0, REPROVE: 4, UNKNOWN: 0 }, { bewijzen: {} }, false);
  assert.deepEqual(besluit, { mode: 'full', code: 'geen-vertrouwd-bewijsboek',
    reden: 'geen vertrouwd content-addressed bewijsboek beschikbaar' });
  assert.equal(planner.risicobaan('money'), 'sensitive');
  assert.equal(planner.risicobaan('cosmetic'), 'light');
});

test('een gewijzigde bewijsmachine geeft altijd de volledige route, ook als er bewijs zou passen', () => {
  /* Main na de merge van #614: test/helper.js gewijzigd en toch incrementeel,
     met 1307 + 332 toetsen in twee jobs die tegen hun timeout liepen. */
  const boek = { bewijzen: { x: {} } };
  assert.deepEqual(planner.modusbesluit({ volledig: true }, { REUSED: 900, REPROVE: 1307, UNKNOWN: 0 }, boek, true),
    { mode: 'full', code: 'bewijsmachine-gewijzigd', reden: 'de code die bewijs selecteert of uitvoert is zelf gewijzigd' });
  assert.equal(planner.modusbesluit({ volledig: true }, { REUSED: 0, REPROVE: 4, UNKNOWN: 0 }, boek, true).code,
    'bewijsmachine-gewijzigd');
  assert.equal(planner.modusbesluit({ volledig: true }, { REUSED: 900, REPROVE: 3, UNKNOWN: 0 }, boek, false).mode,
    'incremental', 'zonder gewijzigde machine blijft hergebruik gewoon toegestaan');
  assert.equal(planner.modusbesluit({ volledig: false }, { REUSED: 900, REPROVE: 3, UNKNOWN: 0 }, boek, true).code,
    'impact-onvolledig', 'een onbegrensde impact blijft de eerste reden');
});

test('wijzigingen aan de PR-voorpoort en haar slots gelden als gewijzigde bewijsmachine', () => {
  for (const pad of ['scripts/pr-ready.js', 'scripts/lib/pr-voorbereiding.js', 'scripts/lib/voorbereidingsslot.js']) {
    const plan = planner.plan({ snapshot, toetsen: ['test/bewijsboek.test.js'],
      boek: bb.nieuwBoek(), omgeving: bb.omgeving(),
      wijziging: { basis: 'basis', bestanden: [{ pad, verwijderd: false, klasse: 'besturing' }] } });
    assert.equal(plan.bewijsMachineGewijzigd, true, 'voorpoort vereist volledige herkwalificatie: ' + pad);
    assert.equal(plan.mode, 'full');
    assert.notEqual(plan.toetsen[0].status, 'REUSED');
  }
});

test('een te brede incrementele selectie gebruikt de bestaande volledige scherven', () => {
  const boek = { bewijzen: { x: {} } };
  const capaciteit = {
    past: false,
    unit: { past: false, geschatMs: 41 * 60 * 1000, budgetMs: 40 * 60 * 1000 },
    e2e: { past: true, geschatMs: 4 * 60 * 1000, budgetMs: 20 * 60 * 1000 }
  };
  assert.deepEqual(planner.modusbesluit({ volledig: true },
    { REUSED: 900, REPROVE: 300, UNKNOWN: 0 }, boek, false, capaciteit), {
    mode: 'full', code: 'incrementieel-te-breed',
    reden: 'de selectie past niet betrouwbaar in de onverdeelde runners (unit 41m/40m); gebruik de bestaande volledige scherven'
  });
  assert.equal(planner.modusbesluit({ volledig: true },
    { REUSED: 900, REPROVE: 3, UNKNOWN: 0 }, boek, false,
    { ...capaciteit, past: true, unit: { ...capaciteit.unit, past: true } }).mode, 'incremental');
});

test('de capaciteitsmeting telt alleen opnieuw te bewijzen unit- en browserbestanden', () => {
  const capaciteit = planner.werkbelasting([
    { toets: 'test/grondwacht.test.js', status: 'REPROVE' },
    { toets: 'test/experience-travel.e2e.js', status: 'UNKNOWN' },
    { toets: 'test/pg.test.js', status: 'REPROVE' },
    { toets: 'test/evidence-engine.test.js', status: 'REUSED' }
  ], { unit: 1, e2e: 1 });
  assert.equal(capaciteit.unit.bestanden, 1);
  assert.equal(capaciteit.e2e.bestanden, 1);
  assert.ok(capaciteit.unit.geschatMs > 1);
  assert.ok(capaciteit.e2e.geschatMs > 0,
    'zonder bekende duur blijft een browserbestand minstens een positieve, fail-closed prijs houden');
  assert.equal(capaciteit.past, false);
});

test('de Evidence Control Plane bindt elke hergebruikte toets aan een negatieve claim', () => {
  const plan = { formaat: 'rtg-evidence-plan-v2', basis: 'basis',
    snapshot: { rootHash: 'snap' }, gewijzigd: ['server/a.js'], mode: 'incremental',
    baan: 'product', betrouwbaar: true, gedwongenVolledig: false,
    besluit: { code: 'bewijs-hergebruikt' }, telling: { REUSED: 1, REPROVE: 1, UNKNOWN: 0 },
    impactClaims: [{ pad: 'server/a.js', via: 'zeker', kant: 'wijziging',
      vertrouwen: 1, afstand: 0, reden: 'zelf gewijzigd' }],
    toetsen: [
      { toets: 'test/a.test.js', status: 'REPROVE' },
      { toets: 'test/b.test.js', status: 'REUSED', reden: 'inhoudelijk geldig',
        bewijsSleutel: 'bewijs', invoerHash: 'invoer', omgeving: 'omgeving', onbegrensd: null }
    ] };
  const control = controlPlane.bouwen(plan, { commit: 'c', nu: '2026-09-30T00:00:00.000Z' });
  assert.equal(control.uitsluitingen.length, 1);
  assert.equal(control.uitsluitingen[0].claim, 'niet-geraakt');
  assert.equal(controlPlane.verifieren(control, plan).geldig, true);
  assert.throws(() => controlPlane.verifieren({ ...control, uitsluitingen: [] }, plan),
    /hash klopt niet|REUSED zonder uitsluitingsgrond/);
});

test('nachtelijke kalibratie bevestigt of degradeert iedere uitsluitingsclaim fail-closed', () => {
  const control = {
    formaat: 'rtg-evidence-control-v1', controlHash: 'control', commit: 'c',
    plan: { hash: 'plan' }, kalibratie: { vereist: true },
    uitsluitingen: [{ toets: 'test/a.test.js', claim: 'niet-geraakt', vertrouwen: 1 }],
    kanten: [{ bron: 'server/a.js', doel: 'test/a.test.js', soort: 'opgelost', vertrouwen: 1 }]
  };
  const groen = calibration.kalibreer(control, { unit: 'success', browser: 'success' },
    { nu: '2026-09-30T00:00:00.000Z' });
  assert.equal(groen.stand, 'BEVESTIGD');
  assert.equal(groen.uitsluitingen[0].daarna, 1);
  assert.equal(calibration.verifieren(groen).geldig, true);

  const rood = calibration.kalibreer(control, { unit: 'failure', browser: 'success' },
    { nu: '2026-09-30T00:00:00.000Z' });
  assert.equal(rood.stand, 'GEDEGRADEERD');
  assert.equal(rood.uitsluitingen[0].daarna, 0);
  assert.equal(rood.kanten[0].daarna, 0);
  assert.deepEqual(rood.afwijkingen, [{ naam: 'unit', waarde: 'failure' }]);
});

test('pr:ready kiest geraakte bewijzen en niet toevallig alle ontbrekende boekrecords', () => {
  const selectie = prReady.geraakteSelectie({ toetsen: [
    { toets: 'test/a.test.js', status: 'REPROVE', geraakt: 0 },
    { toets: 'test/b.test.js', status: 'REPROVE', geraakt: 2 },
    { toets: 'test/c.e2e.js', status: 'UNKNOWN', geraakt: 0 }
  ] });
  assert.deepEqual(selectie, { unit: ['b.test.js'], e2e: ['c.e2e.js'], totaal: 2 });
});

test('de gesplitste incrementele poort is fail-closed over beide helften', () => {
  assert.match(evidenceGate.controleer({ mode: 'split', unit: 'success', 'unit-count': '2',
    browser: 'success', 'browser-count': '1' }),
    /onafhankelijk groen/);
  assert.match(evidenceGate.controleer({ mode: 'split', unit: 'success', 'unit-count': '2',
    browser: 'skipped', 'browser-count': '0' }), /onafhankelijk groen/,
  'een lege helft mag zonder runner worden overgeslagen');
  assert.throws(() => evidenceGate.controleer({ mode: 'split', unit: 'success', 'unit-count': '2',
    browser: 'skipped', 'browser-count': '1' }),
    /browser=skipped/);
  assert.throws(() => evidenceGate.controleer({ mode: 'split', unit: 'failure', 'unit-count': '2',
    browser: 'success', 'browser-count': '1' }),
    /unit=failure/);
  assert.throws(() => evidenceGate.controleer({ mode: 'split', unit: 'success',
    browser: 'success', 'browser-count': '1' }), /unit=success/,
  'een ontbrekend aantal is onbekend en dus rood');
});

test('de mergepoort eist alleen de poorten van de gekozen risicobaan en niets minder', () => {
  const basis = { mode: 'merge', route: 'incremental', risk: 'product', event: 'pull_request',
    keuringen: 'success', norm: 'success', security: 'success', dependency: 'success', adversarial: 'skipped',
    container: 'success', schermen: 'skipped' };
  assert.match(evidenceGate.controleer(basis), /Merge Gate/);
  assert.throws(() => evidenceGate.controleer({ ...basis, keuringen: 'failure' }), /keuringen=failure/);
  assert.throws(() => evidenceGate.controleer({ ...basis, keuringen: 'skipped' }), /keuringen=skipped/);
  assert.throws(() => evidenceGate.controleer({ ...basis, dependency: 'skipped' }), /dependency=skipped/);
  assert.throws(() => evidenceGate.controleer({ ...basis, risk: 'sensitive', adversarial: 'skipped' }),
    /adversarial=skipped/);
  assert.match(evidenceGate.controleer({ ...basis, risk: 'light', container: 'skipped' }), /Merge Gate/);
  assert.throws(() => evidenceGate.controleer({ ...basis, route: 'full', schermen: 'failure',
    adversarial: 'success', container: 'success' }), /schermen=failure/);
  assert.throws(() => evidenceGate.controleer({ ...basis, route: 'full', schermen: 'skipped',
    adversarial: 'success', container: 'success' }), /schermen=skipped/);
  assert.match(evidenceGate.controleer({ ...basis, route: 'full', schermen: 'success',
    adversarial: 'success', container: 'success' }), /Merge Gate/);
  assert.throws(() => evidenceGate.controleer({ ...basis, risk: '' }), /onbekende risicobaan/);
});

test('de gebundelde adversarial runner kan geen rood onderdeel verbergen', () => {
  const groen = { mode: 'adversarial', ladder: 'success', roles: 'success',
    'gluur-self': 'success', gluur: 'success' };
  assert.match(evidenceGate.controleer(groen), /adversarial bewijs/);
  assert.throws(() => evidenceGate.controleer({ ...groen, gluur: 'failure' }), /gluur=failure/);
});

/* DE NAMEN DIE DE POORT LEEST, KOMEN UIT CI.YML. De adversarial-poort geeft
   per proef `--naam=${{ steps.<id>.outcome }}` mee, en scripts/lib/jobreplay.js
   vult die in met de uitkomst van de stap die in de replay echt liep. Elke naam
   is wat controleer() eist en niets meer, elk id een eerdere stap van dezelfde
   job met continue-on-error, en een proef die niet liep (skipped, cancelled,
   of een uitkomst die ontbreekt) is nooit groen. */
test('de adversarial-poort leest de uitkomst van precies de proeven uit ci.yml', () => {
  const W = require('../scripts/lib/werkstroom');
  const job = W.werkstromen().find(w => w.bestand === 'ci.yml').doc.jobs.adversarial;
  const i = job.steps.findIndex(s => typeof s.run === 'string' && /evidence-gate\.js --mode=adversarial/.test(s.run));
  assert.ok(i > 0, 'de poort staat in ci.yml#adversarial');
  assert.equal(job.steps[i].if, 'always()', 'de poort draait ook na een zakker');
  const args = [...job.steps[i].run.matchAll(/--([\w-]+)=\$\{\{\s*steps\.([\w-]+)\.outcome\s*\}\}/g)].map(m => [m[1], m[2]]);
  const proeven = job.steps.slice(0, i).filter(s => s.id);
  assert.deepEqual(args.map(([, id]) => id), proeven.map(s => s.id));
  assert.ok(proeven.every(s => String(s['continue-on-error']) === 'true'), 'elke proef met continue-on-error');
  const groen = Object.fromEntries([['mode', 'adversarial']].concat(args.map(([naam]) => [naam, 'success'])));
  assert.match(evidenceGate.controleer(groen), /adversarial bewijs/);
  for (const [naam] of args) for (const anders of ['failure', 'skipped', 'cancelled', '', undefined])
    assert.throws(() => evidenceGate.controleer({ ...groen, [naam]: anders }), new RegExp(naam + '='), naam + '=' + anders);
});

test('warme browserfabriek ruimt contexten op zonder het gedeelde proces te sluiten', async () => {
  let verbonden = null, browserDicht = 0, geisoleerd = 0;
  const browser = {
    close: async () => { browserDicht++; },
    newContext: async () => 'context'
  };
  const mod = { chromium: {
    connect: async (endpoint) => { verbonden = endpoint; return browser; },
    launch: async () => { geisoleerd++; return browser; }
  } };
  const gedeeld = metGedeeldeBrowser(mod, 'ws://bewijs');
  const client = await Reflect.get(gedeeld.chromium, 'launch')({
    headless: true, args: ['--no-sandbox'], executablePath: '/warme-host/chromium'
  });
  assert.equal(await client.newContext(), 'context');
  await client.close();
  assert.equal(verbonden, 'ws://bewijs',
    'de standaardopties van browserOpties mogen de warme browser niet omzeilen');
  assert.equal(browserDicht, 1, 'een testbestand moet zijn clientverbinding afsluiten');
  const apart = await Reflect.get(gedeeld.chromium, 'launch')({ args: ['--use-fake-device-for-media-stream'] });
  await apart.close();
  assert.equal(geisoleerd, 1, 'procesvlaggen krijgen een eigen browserproces');
});

test('de tijdlijn noemt de modus van het besluit, niet een afgeleide uit UNKNOWN', () => {
  /* Run 38718725654 meldde "116 onbekend → volledige ronde" terwijl het plan
     incrementeel bleef en twee onverdeelde runners tegen hun timeout liepen. */
  const plan = { snapshot: { bestanden: 1, duurMs: 1 }, telling: { REUSED: 1174, REPROVE: 1429, UNKNOWN: 116 },
    mode: 'incremental', besluit: { code: 'bewijs-hergebruikt' } };
  const regels = uitvoerder.tijdlijn(plan, { unit: ['a.test.js'], e2e: [] });
  assert.ok(!regels.some((r) => /volledige ronde/.test(r)), regels.join('\n'));
  assert.ok(regels.includes('modus incremental (bewijs-hergebruikt)'));
  assert.ok(uitvoerder.tijdlijn({ ...plan, mode: 'full', besluit: { code: 'incrementieel-te-breed' } },
    { unit: [], e2e: [] }).includes('modus full (incrementieel-te-breed)'));
});
