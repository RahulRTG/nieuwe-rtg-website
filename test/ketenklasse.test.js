/* ============================================================================
   WAT VAN NATURE ALLEEN IN DE KETEN KAN (scripts/lib/ketenklasse.js,
   eigenaarsbesluit D3 van 21 december 2026).

   De splitsing van alleenKeten is alleen eerlijk als een doel zijn klasse uit
   zijn RIJEN bewijst, en terugvalt zodra er een rij bij komt die dat niet doet.
   Elke bewering hier is een fixture met een werkstroom: eerst de vorm die de
   klasse bewijst, dan dezelfde met een rij of een gegeven minder, en dan valt
   het doel terug in alleenKeten (klasse null, met de reden).
   ========================================================================== */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const K = require('../scripts/lib/ketenklasse');
const W = require('../scripts/lib/werkstroom');
const ci = require('../scripts/ci-lokaal');

const WORTEL = path.join(__dirname, '..');
/* De aanleiding, met de invoer die een andere run is, gedeclareerd zoals
   ronde.yml en release-native.yml dat doen: overal type string (tegenkeuring
   aanval 3). Hij staat onderaan elke fixture zonder eigen on:, zodat de
   regelnummers in de toetsen blijven wat ze waren. */
const AANLEIDING = ['on:', '  push:', '  workflow_dispatch:', '    inputs:', '      ci_run:', '        type: string', '      candidate_run:', '        type: string',
  '      previous_run:', '        type: string'];
const kop = ['# de aanleiding staat onderaan (AANLEIDING)', '#', 'jobs:'];
/* Het plan van een fixture, met elke voorziening aanwezig, en de splitsing over
   elk doel erin. `bewerk` krijgt de doelen met hun rijen en geeft ze terug,
   anders geordend of met een rij die het plan zo niet maakt. */
function deelIn(bestanden, opties, bewerk) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ketenklasse-'));
  try {
    for (const [naam, regels] of Object.entries(bestanden))
      fs.writeFileSync(path.join(map, naam), (regels.some(r => /^on:/.test(r)) ? regels : regels.concat(AANLEIDING)).join('\n') + '\n');
    const rijen = ci.plan({ map, alle: true, gedekt: new Set(), register: false, voorziening: () => ({ er: true }) });
    const alle = rijen.concat(rijen.weggevallen || []);
    const doelen = [...new Set(alle.map(r => r.doel).filter(Boolean))].map(doel => ({ doel, rijen: alle.filter(r => r.doel === doel) }));
    return K.deel(bewerk ? bewerk(doelen) : doelen, Object.assign({ werkstromen: W.werkstromen(map), profiel: [] }, opties));
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
}
const job = (naam, runsOn, stappen, env, als) => ['  ' + naam + ':', '    runs-on: ' + (runsOn || 'ubuntu-latest')]
  .concat(als ? ['    if: ' + als] : [], env ? ['    env:'].concat(Object.entries(env).map(([k, v]) => '      ' + k + ': ' + v)) : [], ['    steps:'], stappen);
/* De job van de live-sonde draait alleen als de keten een live adres kent. */
const LIVE_ALS = "${{ vars.RTG_LIVE_URL != '' }}";
const stap = (run, env) => ['      - run: ' + run].concat(env ? ['        env:'].concat(Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)) : []);

test('de klassen zijn een gesloten verzameling, en de restlijst is klein en draagt zijn bewijs', () => {
  assert.deepEqual(Object.keys(K.KLASSEN), ['geheim', 'vorige-run', 'platform', 'productie', 'runner']);
  assert.ok(Object.isFrozen(K.KLASSEN) && Object.isFrozen(K.RESTLIJST));
  const rest = Object.entries(K.RESTLIJST);
  assert.ok(rest.length <= 4, 'de restlijst groeit: een nieuwe regel is een besluit, geen gemak');
  for (const [doel, r] of rest) {
    /* Alleen wat niet uit de rijen volgt: wat wel volgt, hoort in de regels. */
    assert.ok(['productie', 'runner'].includes(r.klasse), doel + ': ' + r.klasse);
    assert.ok(r.waarom && r.waarom.length > 40, doel + ' zegt niet waarom');
    assert.ok(r.rij.opdracht instanceof RegExp && r.rij.werkstroom, doel + ' noemt de vorm van zijn rij niet');
    assert.ok(r.rij.opdracht.test('node ' + doel + (r.klasse === 'runner' ? ' $gevonden' + (doel === 'scripts/toetsduur.js' ? ' --schrijf' : '') : ' "$RTG_LIVE_URL"')), doel);
    assert.ok(r.bron.length && r.bron.every(b => b.bestand && b.tekst), doel + ' noemt geen code die het bewijs is');
    assert.equal(K.bronOntbreekt(r, WORTEL), null, doel);
  }
});

test('een geheim telt alleen als de rij het gebruikt', () => {
  const doel = 'scripts/evidence-base.js';
  const token = { GITHUB_TOKEN: '${{ github.token }}' };
  const met = deelIn({ 'w.yml': kop.concat(job('basis', null, stap('node ' + doel, token))) }).get(doel);
  assert.equal(met.klasse, 'geheim', JSON.stringify(met));
  assert.match(met.rijen[0].bewijs, /^de keten geeft een geheim mee, en de code die de rij laadt, leest GITHUB_TOKEN; zonder kan hij het niet: /);
  /* Een geheim onder een naam die niets leest, is geen bewijs. */
  const ongelezen = deelIn({ 'w.yml': kop.concat(job('basis', null, stap('node ' + doel, { ANDER: '${{ secrets.ANDER }}' }))) }).get(doel);
  assert.equal(ongelezen.klasse, null);
  assert.match(ongelezen.waarom, /^w\.yml:7 krijgt een geheim, maar de opdracht en de code die hij laadt lezen het niet zichtbaar/);
  /* In de opdracht, of doorgegeven met $NAAM: dan gebruikt hij het wel. */
  const zelf = deelIn({ 'w.yml': kop.concat(job('basis', null, stap('node ' + doel + ' --sleutel=${{ secrets.ANDER }}', token))) }).get(doel);
  assert.equal(zelf.klasse, 'geheim');
  assert.match(zelf.rijen[0].bewijs, /de opdracht zelf noemt hem; zonder kan hij het niet: /);
  const door = deelIn({ 'w.yml': kop.concat(job('basis', null, stap('node ' + doel + ' "$ANDER"', Object.assign({ ANDER: '${{ secrets.ANDER }}' }, token)))) }).get(doel);
  assert.equal(door.klasse, 'geheim');
  assert.match(door.rijen[0].bewijs, /de opdracht geeft \$ANDER door; zonder kan hij het niet: /);
});

/* ZONDER GEHEIM KAN HET NIET (tegenkeuring D3 ronde 1). Een geheim dat de rij
   leest, maakt een doel nog niet keten-eigen: de droogloop van takken.js leest
   het token ook, maar zonder token geeft hij hetzelfde oordeel per tak, alleen
   zonder de bescherming van open PR's (de kop van het script zegt het zelf). Dat
   is een kleinere vorm die hier kan. Alleen een anker in de code dat laat zien
   dat het script zonder dat geheim niet kan wat de rij vraagt, maakt het
   geheim tot een klasse. */
test('een geheim telt alleen als het script zonder dat geheim niet kan wat de rij vraagt', () => {
  const doel = 'scripts/takken.js', token = { GITHUB_TOKEN: '${{ secrets.GITHUB_TOKEN }}' };
  const weg = deelIn({ 'w.yml': kop.concat(job('opruimen', null, stap('node ' + doel + ' --verwijder --max=40', token))) }).get(doel);
  assert.equal(weg.klasse, 'geheim', JSON.stringify(weg));
  assert.match(weg.rijen[0].bewijs, /leest GITHUB_TOKEN; zonder kan hij het niet: .*open PR/);
  const droog = deelIn({ 'w.yml': kop.concat(job('opruimen', null, stap('node ' + doel, token))) }).get(doel);
  assert.deepEqual(droog, { klasse: null, waarom: 'w.yml:7 krijgt een geheim en de code die de rij laadt, leest GITHUB_TOKEN, maar dat hij ' +
    'zonder dat geheim niet kan wat de rij vraagt, bewijst geen anker in de code (ZONDER_GEHEIM): lokaliseerbaar' });
  /* Zoals takken.yml: beide in een stap. De droogloop haalt het doel terug. */
  const beide = deelIn({ 'w.yml': kop.concat(job('opruimen', null, ['      - run: |', '          node ' + doel + ' --verwijder', '          node ' + doel,
    '        env:', '          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}'])) }).get(doel);
  assert.equal(beide.klasse, null);
  /* Onder een andere naam dan die het anker bewijst: geen bewijs, ook al leest de code hem. */
  assert.equal(deelIn({ 'w.yml': kop.concat(job('opruimen', null, stap('node ' + doel + ' --verwijder', { GH_TOKEN: '${{ secrets.GITHUB_TOKEN }}' }))) }).get(doel).klasse, null);
  /* Een doel zonder anker leest zijn geheim wel, maar bewijst niets. */
  const sonde = deelIn({ 'w.yml': kop.concat(job('meet', null, stap('node scripts/sonde.js --melden', { RTG_METRICS_TOKEN: '${{ secrets.METRICS }}' }))) }).get('scripts/sonde.js');
  assert.equal(sonde.klasse, null);
  assert.match(sonde.waarom, /^w\.yml:7 krijgt een geheim en de code die de rij laadt, leest RTG_METRICS_TOKEN, maar /);
  /* De naam van het anker moet zelf een geheim dragen (tegenkeuring D3 ronde 2,
     mutant G2). GITHUB_TOKEN uit vars, en een ander geheim dat de opdracht
     doorgeeft: de rij gebruikt een geheim, maar niet het geheim waarzonder het
     script niet kan. */
  const vars = deelIn({ 'w.yml': kop.concat(job('basis', null, stap('node scripts/evidence-base.js --sleutel="$ANDER"',
    { GITHUB_TOKEN: '${{ vars.TOKEN }}', ANDER: '${{ secrets.ANDER }}' }))) }).get('scripts/evidence-base.js');
  assert.equal(vars.klasse, null, JSON.stringify(vars));
  assert.match(vars.waarom, /^w\.yml:7 krijgt een geheim en de opdracht geeft \$ANDER door, maar /);
});

test('de restlijst van het geheim is klein, en zakt als het anker uit de code verdwijnt', () => {
  assert.ok(Object.isFrozen(K.ZONDER_GEHEIM));
  const regels = Object.entries(K.ZONDER_GEHEIM);
  assert.ok(regels.length <= 4, 'de restlijst van het geheim groeit: een nieuwe regel is een besluit, geen gemak');
  assert.deepEqual(regels.map(([d]) => d).sort(), ['scripts/evidence-base.js', 'scripts/gewichtvoorstel.js', 'scripts/release-workflow-bewijs.js', 'scripts/takken.js']);
  for (const [doel, r] of regels) {
    assert.ok(Object.isFrozen(r) && /^[A-Z_]+$/.test(r.naam) && r.opdracht instanceof RegExp && r.waarom.length > 40, doel);
    assert.ok(r.opdracht.test('node ' + doel + (doel === 'scripts/takken.js' ? ' --verwijder' : '')), doel);
    assert.ok(r.bron.length && r.bron.every(b => b.bestand === doel && b.tekst), doel + ' noemt geen anker in zijn eigen code');
    assert.ok(r.bron.some(b => b.tekst.includes(r.naam)), doel + ' noemt het geheim niet in zijn anker');
    assert.equal(K.bronOntbreekt(r, WORTEL), null, doel);
  }
  assert.equal(K.ZONDER_GEHEIM['scripts/takken.js'].opdracht.test('node scripts/takken.js'), false, 'de droogloop is geen vorm zonder geheim');
  assert.equal(K.ZONDER_GEHEIM['scripts/takken.js'].opdracht.test("node scripts/takken.js --max='40' --verwijder"), true);
  /* takken.js kijkt met argv.includes('--verwijder'): een waarde of een langer
     woord is voor het script een droogloop, en die is lokaliseerbaar
     (tegenkeuring D3 ronde 2, en mutant G6 zonder het eind van het woord). */
  for (const droog of ['node scripts/takken.js --verwijder=nee', 'node scripts/takken.js --verwijder=ja --max=40', 'node scripts/takken.js --verwijderen'])
    assert.equal(K.ZONDER_GEHEIM['scripts/takken.js'].opdracht.test(droog), false, droog);
  assert.ok(K.ZONDER_GEHEIM['scripts/takken.js'].bron.some(b => b.tekst.includes("process.argv.includes('--verwijder')")),
    'de vorm van de rij hangt aan hoe het script het woord leest, en dat is een anker');
  assert.equal(deelIn({ 'w.yml': kop.concat(job('opruimen', null, stap('node scripts/takken.js --verwijder=nee', { GITHUB_TOKEN: '${{ secrets.GITHUB_TOKEN }}' }))) })
    .get('scripts/takken.js').klasse, null);
  /* Het WOORD zoals de schil het aan argv geeft (tegenkeuring D3 ronde 2): in
     een waarde tussen aanhalingstekens, of na een # (commentaar), krijgt het
     script --verwijder niet, en is het een droogloop. */
  const takken = run => deelIn({ 'w.yml': kop.concat(job('opruimen', null, ['      - run: |', '          ' + run, '        env:',
    '          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}'])) }).get('scripts/takken.js').klasse;
  /* Een woord dat met # begint, opent het commentaar, ook als er meer achter
     de # staat (tegenkeuring D3 ronde 3, mutant G10: alleen een losse #). */
  for (const droog of ['node scripts/takken.js --uit="a --verwijder b"', "node scripts/takken.js --uit='a --verwijder b'",
    'node scripts/takken.js --max=40 # --verwijder', 'node scripts/takken.js --max=40 #--verwijder',
    'node scripts/takken.js --max=40 #opruimen --verwijder'])
    assert.equal(takken(droog), null, droog);
  for (const weg of ['node scripts/takken.js --verwijder # opruimen', 'node scripts/takken.js --max=40 --verwijder'])
    assert.equal(takken(weg), 'geheim', weg);
  const doel = 'scripts/release-workflow-bewijs.js';
  const regel = K.ZONDER_GEHEIM[doel];
  const wortel = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ketenklasse-geheim-'));
  try {
    const pad = path.join(wortel, doel);
    fs.mkdirSync(path.dirname(pad), { recursive: true });
    const echt = fs.readFileSync(path.join(WORTEL, doel), 'utf8');
    fs.writeFileSync(pad, echt);
    const yml = { 'w.yml': kop.concat(job('bind', null, stap('node ' + doel, { GITHUB_TOKEN: '${{ github.token }}' }))) };
    assert.equal(deelIn(yml, { wortel }).get(doel).klasse, 'geheim');
    for (const b of regel.bron) {
      fs.writeFileSync(pad, echt.split(b.tekst).join('/* ' + b.tekst + ' */'));
      assert.match(K.bronOntbreekt(regel, wortel), /bevat niet meer: /);
      assert.equal(deelIn(yml, { wortel }).get(doel).klasse, null, b.tekst);
    }
  } finally { fs.rmSync(wortel, { recursive: true, force: true }); }
});

/* STRENG: een rij die hier zou kunnen draaien, haalt het hele doel terug. */
test('een keten-eigen doel met een lokaliseerbare of een lokale rij erbij, telt niet meer als keten-eigen', () => {
  const doel = 'scripts/sonde.js';
  const live = { RTG_LIVE_URL: '${{ vars.RTG_LIVE_URL }}' };
  const eigen = job('meet', null, stap('node ' + doel + ' "$RTG_LIVE_URL" --melden', live), null, LIVE_ALS);
  assert.equal(deelIn({ 'live-monitor.yml': kop.concat(eigen) }).get(doel).klasse, 'productie');
  const artefact = job('later', null, ['      - uses: actions/download-artifact@v4'].concat(stap('node ' + doel + ' "$RTG_LIVE_URL" --melden')));
  const a = deelIn({ 'live-monitor.yml': kop.concat(eigen, artefact) }).get(doel);
  /* Dezelfde opdracht valt als tweeling uit het plan (scripts/ci-lokaal.js), en
     telt hier toch met zijn eigen oordeel. */
  assert.deepEqual(a, { klasse: null, waarom: 'live-monitor.yml:15 bewijst geen klasse (artefact): lokaliseerbaar' });
  const lokaal = job('hier', null, stap('node ' + doel + ' http://127.0.0.1:3000'));
  const l = deelIn({ 'live-monitor.yml': kop.concat(eigen, lokaal) }).get(doel);
  assert.deepEqual(l, { klasse: null, waarom: 'live-monitor.yml:14 draait hier' });
});

test('een invoer die een andere run noemt, en geen andere invoer', () => {
  const doel = 'scripts/outputcollect.js';
  const met = v => deelIn({ 'w.yml': kop.concat(job('plan', null, stap('node ' + doel + ' ../c x "$CI_RUN_ID" ../uit'), { CI_RUN_ID: '${{ inputs.' + v + ' }}' })) }).get(doel);
  assert.equal(met('ci_run').klasse, 'vorige-run');
  assert.match(met('ci_run').rijen[0].bewijs, /de opdracht geeft \$CI_RUN_ID door$/);
  assert.equal(met('previous_run').klasse, 'vorige-run');
  /* ALLEEN EEN INVOER DIE EEN RUN NOEMT (tegenkeuring D3 ronde 3). Het
     voorvoegsel previous_ zei niets over wat de invoer is: previous_commit is
     een commit (die je hier uitcheckt) en previous_sha256 een hash, en beide
     telden als vorige-run (open falen). candidate_run noemt wel een run, en
     telde niet (dicht). Nu telt inputs.ci_run en elke inputs.*_run. */
  assert.equal(met('candidate_run').klasse, 'vorige-run');
  for (const v of ['previous_commit', 'previous_sha256', 'previous', 'candidate_commit', 'run', 'ci_run_id'])
    assert.equal(met(v).klasse, null, v);
  /* De kandidaat is een waarde die D4 mag herleiden: lokaliseerbaar. */
  assert.deepEqual(met('candidate'), { klasse: null, waarom: 'w.yml:9 bewijst geen klasse (ketenwaarde): lokaliseerbaar' });
  /* EEN INVOER DIE DE WERKSTROOM ALS RUN-ID DECLAREERT, EN DE WAARDE IS DIE
     INVOER (tegenkeuring aanval 3, code en eerlijkheid). De oude regel keek of
     een expressie inputs.*_run noemde: ${{ inputs.ci_run || github.run_id }}
     is bij een push de eigen run, en dry_run, skip_run en rerun_failed_run
     telden ook, zelfs met type: boolean. Nu telt alleen een invoer onder
     workflow_dispatch of workflow_call, overal met type string, een naam op
     _run zonder vlagwoord, die de werkstroom als hele waarde van een run-id of
     een omgevingsnaam op RUN_ID gebruikt; en alleen als de waarde van de rij
     precies die invoer is. De job ander gebruikt ci_run als run-id, zodat
     alleen de waarde van de rij verschilt. */
  const ROW = 'node ' + doel + ' ../c x "$CI_RUN_ID" ../uit';
  const ander = job('ander', null, ['      - uses: actions/download-artifact@v4', '        with:', '          name: x', '          run-id: ${{ inputs.ci_run }}']);
  const metIn = (decl, env, opdracht, zonderAnder) => (deelIn({ 'w.yml': ['on:', '  workflow_dispatch:', '    inputs:'].concat(decl, ['jobs:'],
    job('plan', null, stap(opdracht || ROW), env), zonderAnder ? [] : ander) }).get(opdracht ? 'scripts/samenhang.js' : doel) || {}).klasse;
  const decl = (naam, type) => ['      ' + naam + ':', '        type: ' + type];
  assert.equal(metIn(decl('ci_run', 'string'), { CI_RUN_ID: '${{ inputs.ci_run }}' }), 'vorige-run', 'de opzet: een eigen declaratie');
  assert.equal(metIn(decl('ci_run', 'string'), { CI_RUN_ID: '${{ inputs.ci_run }}' }, null, true), 'vorige-run', 'de opzet: de omgevingsnaam op RUN_ID is het gebruik');
  assert.equal(metIn(decl('ci_run', 'string'), null, 'node scripts/samenhang.js ${{ inputs.ci_run }}'), 'vorige-run', 'de opzet: een heel woord in de opdracht');
  assert.equal(deelIn({ 'w.yml': ['on:', '  push:', 'jobs:'].concat(job('plan', null, stap(ROW), { CI_RUN_ID: '${{ inputs.ci_run }}' }), ander) }).get(doel).klasse, null,
    'een invoer die de werkstroom niet declareert');
  for (const type of ['boolean', 'number', 'choice'])
    assert.equal(metIn(decl('ci_run', type), { CI_RUN_ID: '${{ inputs.ci_run }}' }), null, 'type ' + type);
  assert.equal(metIn(decl('ci_run', 'string').concat('  workflow_call:', '    inputs:', '      ci_run:', '        type: boolean'), { CI_RUN_ID: '${{ inputs.ci_run }}' }), null,
    'type boolean in workflow_call');
  for (const naam of ['dry_run', 'skip_run', 'rerun_failed_run', 'no_run', 'force_run', 'retry_run'])
    assert.equal(metIn(decl(naam, 'string'), { CI_RUN_ID: '${{ inputs.' + naam + ' }}' }), null, 'een vlag als string: ' + naam);
  assert.equal(metIn(decl('dry_run', 'boolean'), { DRY: '${{ inputs.dry_run }}' }, 'node scripts/samenhang.js "$DRY"'), null, 'dry_run als boolean, doorgegeven als $DRY');
  assert.equal(metIn(decl('ci_run', 'string'), { DRY: '${{ inputs.ci_run }}' }, 'node scripts/samenhang.js "$DRY"', true), null, 'een invoer die de werkstroom nergens als run-id gebruikt');
  for (const w of ['${{ inputs.ci_run || github.run_id }}', '${{ github.run_id || inputs.ci_run }}', '${{ inputs.ci_run && github.run_id }}',
    "${{ format('{0}', inputs.ci_run) }}", 'x${{ inputs.ci_run }}', '${{ inputs.ci_run }}-1', '${{ matrix.inputs.ci_run }}', '${{ github.event.inputs.ci_run }}'])
    assert.equal(metIn(decl('ci_run', 'string'), { CI_RUN_ID: w }), null, 'een waarde die niet de invoer is: ' + w);
  assert.equal(metIn(decl('ci_run', 'string'), null, 'node scripts/samenhang.js x${{ inputs.ci_run }}'), null, 'in de opdracht geen heel woord');
  /* DE DECLARATIEKANT (naherstel 1 van de maat, tegenkeuring, code). Hierboven
     declareert de job ander ci_run altijd als hele run-id, en verschilt alleen
     het gebruik. Of de werkstroom de invoer zelf als HELE waarde van een run-id
     of een omgevingsnaam op RUN_ID gebruikt, en of de naam op _run eindigt
     zonder vlagwoord, had geen fixture: zonder het anker of de hele waarde, de
     naamvorm of re in VLAGWOORD (mutanten V-omg-hele, V-heleInvoer-anker,
     V-naam-run en V-vlag-re) bleef alles groen en telde samenhang hieronder
     als vorige-run. Hier gebruikt de rij de invoer als heel woord, en de
     werkstroom declareert hem alleen in een vorm die geen run-id is. */
  const RIJ = 'node scripts/samenhang.js ${{ inputs.ci_run }}';
  assert.equal(metIn(decl('ci_run', 'string'), { CI_RUN_ID: '${{ inputs.ci_run }}' }, RIJ, true), 'vorige-run', 'de opzet: de werkstroom declareert ci_run als hele waarde');
  for (const w of ['${{ inputs.ci_run || github.run_id }}', 'x${{ inputs.ci_run }}', '${{ inputs.ci_run }}-1'])
    assert.equal(metIn(decl('ci_run', 'string'), { CI_RUN_ID: w }, RIJ, true), null, 'een declaratie die niet de invoer is: CI_RUN_ID=' + w);
  const metWith = id => (deelIn({ 'w.yml': ['on:', '  workflow_dispatch:', '    inputs:'].concat(decl('ci_run', 'string'), ['jobs:'],
    job('haal', null, ['      - uses: actions/download-artifact@v4', '        with:', '          name: x', '          run-id: ' + id]), job('plan', null, stap(RIJ))) })
    .get('scripts/samenhang.js') || {}).klasse;
  assert.equal(metWith('${{ inputs.ci_run }}'), 'vorige-run', 'de opzet: een hele run-id');
  assert.equal(metWith('${{ inputs.ci_run }}-1'), null, 'een run-id die niet de invoer is');
  for (const naam of ['ci_commit', 're_run'])
    assert.equal(metIn(decl(naam, 'string'), { CI_RUN_ID: '${{ inputs.' + naam + ' }}' }, 'node scripts/samenhang.js ${{ inputs.' + naam + ' }}', true), null,
      'heel als CI_RUN_ID, maar de naam is geen run: ' + naam);
  /* Een naam die met de naam van de invoer BEGINT, is een andere variabele
     (tegenkeuring D3 ronde 2, mutant V3): $CI_RUN_IDX geeft CI_RUN_ID niet door. */
  const langer = deelIn({ 'w.yml': kop.concat(job('plan', null, stap('node scripts/samenhang.js "$CI_RUN_IDX"', { CI_RUN_ID: '${{ inputs.ci_run }}' }))) })
    .get('scripts/samenhang.js');
  assert.equal(langer.klasse, null, JSON.stringify(langer));
  assert.equal(deelIn({ 'w.yml': kop.concat(job('plan', null, stap('node scripts/samenhang.js "${CI_RUN_ID}"', { CI_RUN_ID: '${{ inputs.ci_run }}' }))) })
    .get('scripts/samenhang.js').klasse, 'vorige-run', 'met accolades wel');
});

/* PLATFORM IS macOS, EN NIETS ANDERS (tegenkeuring D3 ronde 1). D8 ging alleen
   over macOS; windows-* stond er ook in, en dat had de eigenaar niet genoemd.
   De verzameling blijft gesloten bij wat hij noemde: een windows-runner is tot
   een besluit lokaliseerbaar (dicht falen). */
test('een platform alleen met een letterlijke macos-runner, en zolang het profiel hem niet kent', () => {
  const doel = 'scripts/native-release.js';
  const op = (runsOn, opties) => deelIn({ 'w.yml': kop.concat(job('mac', runsOn, stap('node ' + doel + ' build .release/native'))) }, opties).get(doel);
  assert.equal(op('macos-15').klasse, 'platform');
  assert.match(op('macos-15').rijen[0].bewijs, /draait op runs-on macos-15, en het profiel kent geen platform:macos; zonder kan hij het niet: bouwt de native kandidaat/);
  assert.equal(op('windows-2025').klasse, null);
  assert.equal(op('windows-latest').klasse, null);
  /* D8: kent het profiel macOS, dan kan het hier. */
  assert.equal(op('macos-15', { profiel: ['platform:macos'] }).klasse, null);
  /* Een expressie of een eigen runner zegt niet welk platform het is. */
  assert.equal(op('${{ matrix.os }}').klasse, null);
  assert.equal(op('ubuntu-24.04-arm').klasse, null);
  /* ALLEEN MET EEN ANKER (tegenkeuring D3 ronde 2). test/native-artifact.test.js
     draait in release-native.yml op macos-15, maar is een eenheidstoets die van
     het platform niets vraagt: de Slotsuite draait hem hier in elke ronde. Een
     macos-runner bewijst pas iets als de code laat zien dat het script zonder
     macOS niet kan wat de rij vraagt (ZONDER_MACOS). */
  const toets = deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stap('node --test test/native-artifact.test.js'))) }).get('test/native-artifact.test.js');
  assert.deepEqual(toets, { klasse: null, waarom: 'w.yml:7 draait op runs-on macos-15, maar dat het script zonder macOS niet kan wat de rij ' +
    'vraagt, bewijst geen anker in de code (ZONDER_MACOS): lokaliseerbaar' });
  /* Een vorm buiten de regel ook niet, ook niet een die het script wel kent
     (tegenkeuring D3 ronde 2, mutant P9). */
  assert.equal(deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stap('node ' + doel + ' toon x'))) }).get(doel).klasse, null);
  assert.equal(deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stap('node ' + doel + ' stage kandidaat.rtgp x'))) }).get(doel).klasse, null);
  /* Een runner die macos- alleen in zijn naam draagt, is geen macOS (mutant P4). */
  assert.equal(op('linux-macos-15').klasse, null);
});

/* WAT HET BEWIJS ZEGT, IS WAT HET DOET (tegenkeuring D3 ronde 2). Elke rij van
   native-release droeg dezelfde reden, "zonder macOS kan hij het niet", maar
   alleen build vraagt macOS: attest en verify zijn gewone Node (hash,
   handtekening, archief), en test/native-artifact.test.js draait ze op Linux.
   Wat hen aan macOS bindt, is hun invoer: een kandidaat met een manifest van
   darwin/arm64, en die maakt alleen build, die het platform van zijn eigen
   proces erin zet en buiten macOS arm64 weigert. Zo staat het nu per rij, met
   die drie ankers; zonder een ervan bewijst de rij niets. */
test('platform: build kan het niet zonder macOS, attest en verify lezen wat alleen een build op macOS maakt', () => {
  const doel = 'scripts/native-release.js';
  const rij = opdracht => deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stap('node ' + doel + ' ' + opdracht))) }).get(doel);
  assert.match(rij('build .release/native').rijen[0].bewijs, /platform:macos; zonder kan hij het niet: bouwt de native kandidaat/);
  /* Attest en verify na de build in dezelfde job (zonder die build: de toets
     'de grond INVOER alleen met een build in de job of een download van een
     andere run' hieronder). */
  const naBouw = opdracht => deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stap('node ' + doel + ' build .release/native')
    .concat(stap('node ' + doel + ' ' + opdracht)))) }).get(doel);
  for (const opdracht of ['attest .release/native/candidate.rtgp bewijs.json', 'verify .release/native/candidate.rtgp "$GITHUB_SHA"']) {
    const r = naBouw(opdracht);
    assert.equal(r.klasse, 'platform', opdracht);
    const x = r.rijen.find(y => y.opdracht.endsWith(opdracht));
    assert.doesNotMatch(x.bewijs, /zonder kan hij het niet/, opdracht + ': verify en attest vragen zelf geen macOS');
    assert.match(x.bewijs, /platform:macos; zelf vraagt hij geen macOS, maar zijn invoer bestaat alleen na een build op macOS: /, opdracht);
    assert.match(x.bewijs, /de kandidaat komt van w\.yml:7 \(build in deze job\)$/, opdracht);
  }
  /* Een vorm die "zonder kan hij het niet" zegt, heeft een anker in de eigen
     code van het doel dat het platform van dit proces eist. Een vorm die zijn
     invoer noemt, heeft er drie: het manifest eist darwin/arm64, de bouw zet
     het platform van zijn proces erin, en de bouw eist macOS. */
  const heeft = (v, f, stuk) => v.bron.some(b => b.bestand === f && b.tekst.includes(stuk));
  for (const [d, vormen] of Object.entries(K.ZONDER_MACOS))
    for (const v of vormen) {
      const waar = d + ' ' + v.opdracht;
      if (v.grond === 'zonder kan hij het niet') assert.ok(heeft(v, d, 'process.platform'), waar + ': geen anker dat macOS van dit proces eist');
      else {
        assert.ok(heeft(v, 'scripts/lib/native-artifact.js', "m.platform !== 'darwin'"), waar + ': geen anker op het manifest');
        assert.ok(heeft(v, 'scripts/native-release.js', 'platform:process.platform'), waar + ': geen anker dat de bouw het platform zet');
        assert.ok(heeft(v, 'scripts/native-release.js', "process.platform !== 'darwin'"), waar + ': geen anker dat de bouw macOS eist');
        assert.ok(heeft(v, 'scripts/native-release.js', "path.join(output, 'candidate.rtgp')"), waar + ': geen anker dat de bouw de kandidaat in zijn map schrijft');
      }
    }
});

/* DE GROND INVOER IS EEN LEZING ZOALS DE ERFREGEL, MET DEZELFDE GRENDEL
   (tegenkeuring D3 ronde 3, eerlijkheid, vondst 1). INVOER zegt bij attest en
   verify: zelf vragen ze geen macOS, maar hun invoer bestaat alleen na een
   build op macOS. De code keek niet na of die invoer echt van een build kwam:
   een verify zonder build in de job, van een kandidaat uit de boom, of na een
   cp ervan, bleef platform (open falen). Nu moet het pad van de kandidaat
   komen van build in dezelfde job, of van een download van een andere run van
   een artefact dat een build op macOS uploadt, en geldt de grendel van de
   erfregel. */
test('de grond INVOER alleen met een build in de job of een download van een andere run, en met de grendel van de erfregel', () => {
  const doel = 'scripts/native-release.js';
  const BOUW = 'node ' + doel + ' build .release/native';
  const VERIFY = 'node ' + doel + ' verify .release/native/candidate.rtgp "$GITHUB_SHA"';
  const mac = (stappen, voor) => deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', (voor || []).concat(stappen))) }).get(doel).klasse;
  const haal = (actie, w) => ['      - uses: ' + actie, '        with:'].concat(Object.entries(w).map(([k, v]) => '          ' + k + ': ' + v));
  /* De opzet: build en verify in dezelfde job, ook met een checkout en setup-node ervoor, en attest ertussen. */
  assert.equal(mac(stap(BOUW).concat(stap(VERIFY))), 'platform', 'de opzet');
  assert.equal(mac(stap(BOUW).concat(stap('node ' + doel + ' attest .release/native/candidate.rtgp bewijs.json'), stap(VERIFY)),
    haal('actions/checkout@v4', { 'persist-credentials': 'false' }).concat(haal('actions/setup-node@v4', { 'node-version-file': '.nvmrc' }))), 'platform', 'met inrichting');
  for (const [naam, stappen] of [
    ['verify zonder build in de job', stap(VERIFY)],
    ['attest zonder build in de job', stap('node ' + doel + ' attest .release/native/candidate.rtgp bewijs.json')],
    ['verify van een kandidaat uit de boom (M1)', stap(BOUW).concat(stap('node ' + doel + ' verify test/fixtures/candidate.rtgp "$GITHUB_SHA"'))],
    ['verify na een cp uit de boom (M2)', stap(BOUW).concat(stap('cp test/fixtures/candidate.rtgp .release/native/candidate.rtgp'), stap(VERIFY))],
    ['verify voor de build', stap(VERIFY).concat(stap(BOUW))],
    ['verify van een andere map', stap('node ' + doel + ' build .release/ander').concat(stap(VERIFY))],
    ['een opdracht ertussen die het bestand kan maken', stap(BOUW).concat(stap('tar -xf oud.tar'), stap(VERIFY))],
    ['een opdracht ertussen die de kandidaat noemt', stap(BOUW).concat(stap('test -f .release/native/candidate.rtgp'), stap(VERIFY))],
    ['een download ertussen', stap(BOUW).concat(haal('actions/download-artifact@v4', { name: 'oud', path: '.release/native' }), stap(VERIFY))],
    ['een kandidaat in een variabele', stap(BOUW).concat(stap('node ' + doel + ' verify "$KANDIDAAT" "$GITHUB_SHA"'))]])
    assert.equal(mac(stappen), null, naam);
  /* Een download van een ANDERE run, van een artefact dat een build op macOS in deze werkstroom uploadt. */
  const bouwJob = job('native', 'macos-15', stap(BOUW).concat(haal('actions/upload-artifact@v4', { name: 'native-candidate-${{ github.sha }}', path: '.release/native/' })));
  const terug = (w, tussen, runsOn) => job('rollback', runsOn || 'macos-15', haal('actions/download-artifact@v4', Object.assign({ name: 'native-candidate-${{ inputs.candidate_commit }}',
    path: '.release/rollback-input/candidate' }, w)).concat(tussen || [], stap('node ' + doel + ' verify .release/rollback-input/candidate/candidate.rtgp "$CANDIDATE_SHA"')));
  const twee = (...jobs) => deelIn({ 'w.yml': kop.concat(...jobs) }).get(doel);
  const opzet = twee(bouwJob, terug({ 'run-id': '${{ inputs.candidate_run }}', 'github-token': '${{ github.token }}' }));
  assert.equal(opzet.klasse, 'platform', JSON.stringify(opzet));
  assert.match(opzet.rijen.find(x => x.rij === 'w.yml:21').bewijs, /de kandidaat komt van w\.yml:15 \(een download van een andere run\)$/);
  for (const [naam, jobs] of [
    ['een download uit dezelfde run', [bouwJob, terug({})]],
    ['een run-id die geen run noemt', [bouwJob, terug({ 'run-id': '${{ inputs.candidate_commit }}' })]],
    ['een run-id die ook de eigen run kan zijn (tegenkeuring aanval 3)', [bouwJob, terug({ 'run-id': '${{ inputs.candidate_run || github.run_id }}' })]],
    ['een run-id die meer is dan de invoer, naast een die hem heel gebruikt (tegenkeuring aanval 3)', [bouwJob, terug({ 'run-id': '${{ inputs.candidate_run }}0' }),
      job('ook', null, haal('actions/download-artifact@v4', { name: 'x', 'run-id': '${{ inputs.candidate_run }}' }))]],
    ['een artefact dat geen build op macOS uploadt', [terug({ 'run-id': '${{ inputs.candidate_run }}' })]],
    ['een artefact met die naam ook van een job zonder macOS', [bouwJob, job('ook', null, haal('actions/upload-artifact@v4', { name: 'native-candidate-x', path: 'elders' })),
      terug({ 'run-id': '${{ inputs.candidate_run }}' })]],
    ['een controle met $( ) voor de verify', [bouwJob, terug({ 'run-id': '${{ inputs.candidate_run }}' },
      stap('test "$(shasum -a 256 .release/rollback-input/candidate/candidate.rtgp | cut -d \' \' -f 1)" = "$DIGEST"'))]],
    ['een download met een pattern', [bouwJob, terug({ 'run-id': '${{ inputs.candidate_run }}', pattern: '\'*\'' })]],
    ['een download uit een andere repository', [bouwJob, terug({ 'run-id': '${{ inputs.candidate_run }}', repository: 'iemand/anders' })]],
    ['een tweede download in een map erboven', [bouwJob, terug({ 'run-id': '${{ inputs.candidate_run }}' },
      haal('actions/download-artifact@v4', { name: 'native-candidate-${{ inputs.previous_commit }}', path: '.release/rollback-input', 'run-id': '${{ inputs.previous_run }}' }))]]])
    assert.equal(twee(...jobs).klasse, null, naam);
});

/* EEN BUILD DIE NIET STIL KAN ZAKKEN, EN WAT ER DAN NOG KAN (naherstel 1,
   tegenkeuring, code). De grond INVOER faalde open: een build die mocht
   zakken (`|| true`, `; true`, `set +e`, continue-on-error, `if: false`) liet
   de verify lezen wat er lag; een werkmap verlegde de build of de verify; en
   in de job die het artefact uploadt, mocht tussen build en upload alles
   staan. En zeven grendels hadden geen toets: een andere naam, een checkout na
   de build, een schil van een andere taal, een build die weigert, een upload
   zonder build, een absoluut pad en een pad met `..`. */
test('de grond INVOER: een build die mag zakken, een werkmap of iets tussen build en upload, bewijst niets', () => {
  const doel = 'scripts/native-release.js';
  const BOUW = 'node ' + doel + ' build .release/native';
  const VERIFY = 'node ' + doel + ' verify .release/native/candidate.rtgp "$GITHUB_SHA"';
  const mac = stappen => deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stappen)) }).get(doel).klasse;
  const met = (run, extra) => ['      - run: ' + run].concat(extra || []);
  const haal = (actie, w, extra) => ['      - uses: ' + actie].concat(extra || [], ['        with:'], Object.entries(w).map(([k, v]) => '          ' + k + ': ' + v));
  assert.equal(mac(stap(BOUW).concat(stap(VERIFY))), 'platform', 'de opzet');
  assert.equal(mac(met(BOUW, ['        shell: bash']).concat(met(VERIFY, ['        shell: bash --noprofile --norc -eo pipefail {0}']))), 'platform', 'een schil die GitHub kent');
  for (const [naam, stappen] of [
    ['build || true', stap(BOUW + ' || true').concat(stap(VERIFY))],
    ['build; true', stap(BOUW + '; true').concat(stap(VERIFY))],
    ['set +e voor de build', ['      - run: |', '          set +e', '          ' + BOUW].concat(stap(VERIFY))],
    ['build met continue-on-error', met(BOUW, ['        continue-on-error: true']).concat(stap(VERIFY))],
    ['build met if: false', met(BOUW, ['        if: false']).concat(stap(VERIFY))],
    ['verify met if: always()', stap(BOUW).concat(met(VERIFY, ['        if: always()']))],
    ['build en verify in een stap', ['      - run: |', '          ' + BOUW, '          ' + VERIFY]],
    ['build in een werkmap elders, verify in de wortel', met(BOUW, ['        working-directory: elders']).concat(stap(VERIFY))],
    ['een andere naam (K9d)', stap(BOUW).concat(stap('node ' + doel + ' verify .release/native/ander.rtgp "$GITHUB_SHA"'))],
    ['een checkout na de build (K9h)', stap(BOUW).concat(haal('actions/checkout@v4', { 'persist-credentials': 'false', clean: 'true' }), stap(VERIFY))],
    ['een tussenstap in pwsh (K9i)', stap(BOUW).concat(met('echo @(Copy-Item -Recurse test/fixtures/native .release)', ['        shell: pwsh']), stap(VERIFY))],
    ['een build die weigert: een woord te veel (K9q)', stap(BOUW + ' extra').concat(stap(VERIFY))],
    ['een absoluut pad (K9b)', stap('node ' + doel + ' build /tmp/native').concat(stap('node ' + doel + ' verify /tmp/native/candidate.rtgp "$GITHUB_SHA"'))],
    ['een pad met .. (K9c)', stap('node ' + doel + ' build ../native').concat(stap('node ' + doel + ' verify ../native/candidate.rtgp "$GITHUB_SHA"'))]])
    assert.equal(mac(stappen), null, naam);
  /* De job die het artefact uploadt, voor een download van een andere run. */
  const upload = (extra) => haal('actions/upload-artifact@v4', { name: 'native-candidate-${{ github.sha }}', path: '.release/native/' }, extra);
  const terug = (w, extra) => job('rollback', 'macos-15', haal('actions/download-artifact@v4', Object.assign({ name: 'native-candidate-${{ inputs.candidate_commit }}',
    path: '.release/rollback-input/candidate', 'run-id': '${{ inputs.candidate_run }}' }, w), extra)
    .concat(stap('node ' + doel + ' verify .release/rollback-input/candidate/candidate.rtgp "$CANDIDATE_SHA"')));
  const twee = (bouw, extra) => deelIn({ 'w.yml': kop.concat(job('native', 'macos-15', bouw), terug({}, extra)) }).get(doel).klasse;
  assert.equal(twee(stap(BOUW).concat(upload())), 'platform', 'de opzet met een download');
  for (const [naam, bouw, extra] of [
    ['cp uit de boom tussen build en upload', stap(BOUW).concat(stap('cp test/fixtures/candidate.rtgp .release/native/candidate.rtgp'), upload())],
    ['tar -xf in de map tussen build en upload', stap(BOUW).concat(stap('tar -xf oud.tar -C .release/native'), upload())],
    ['een uses tussen build en upload', stap(BOUW).concat(haal('actions/cache@v4', { path: '.release/native', key: 'x' }), upload())],
    /* attest leest ARTIFACT-IDENTITY.json naast de kandidaat: die naam noemt de kandidaat niet, wel de map. */
    ['een bestand in de map tussen build en upload', stap(BOUW).concat(stap("echo '{}' > .release/native/ARTIFACT-IDENTITY.json"), upload())],
    ['een build in een werkmap elders voor de upload', met(BOUW, ['        working-directory: elders']).concat(upload())],
    ['een build die mag zakken voor de upload', stap(BOUW + ' || true').concat(upload())],
    ['een upload met if: always()', stap(BOUW).concat(upload(['        if: always()']))],
    ['een upload zonder build (K9u)', upload()],
    ['een download die mag zakken', stap(BOUW).concat(upload()), ['        continue-on-error: true']]])
    assert.equal(twee(bouw, extra), null, naam);
});

/* WAT DE YAML ZET (naherstel 1, tegenkeuring). Een toekenning aan LAAD voor de
   rij brak het bewijs, maar dezelfde naam als `env:` niet: op de stap van de
   rij, op een eerdere stap, op de job of op de werkstroom. Voor het platform,
   een geheim en de erfregel. */
test('een omgeving in de YAML die bepaalt wat er laadt, bewijst niets: op de stap, ervoor, op de job en op de werkstroom', () => {
  const omg = e => ['        env:'].concat(Object.entries(e).map(([k, v]) => '          ' + k + ': ' + v));
  const met = (werkstroomEnv, stappen, jobEnv, runsOn, als) => kop.slice(0, 2).concat(werkstroomEnv ? ['env:'].concat(Object.entries(werkstroomEnv).map(([k, v]) => '  ' + k + ': ' + v)) : [],
    ['jobs:'], job('j', runsOn, stappen, jobEnv, als));
  const REH = 'node scripts/native-rehearsal.js .release/native/candidate.rtgp';
  const TOK = { GITHUB_TOKEN: '${{ github.token }}' };
  const gevallen = [
    ['platform', 'scripts/native-rehearsal.js', (rij, voor) => voor.concat(['      - run: ' + REH].concat(rij ? omg(rij) : [])), 'macos-15'],
    ['geheim', 'scripts/evidence-base.js', (rij, voor) => voor.concat(['      - run: node scripts/evidence-base.js'], omg(Object.assign({}, TOK, rij))), null],
    ['vorige-run', 'scripts/triage.js', (rij, voor) => maker().concat(voor, ['      - run: node scripts/triage.js --uit=lijst.json'].concat(rij ? omg(rij) : [])), null]];
  for (const [klasse, doel, stappen, runsOn] of gevallen) {
    const een = (we, rij, voor, je) => deelIn({ 'w.yml': met(we, stappen(rij, voor || []), je, runsOn) }).get(doel).klasse;
    assert.equal(een(null, null), klasse, 'de opzet: ' + doel);
    assert.equal(een({ STATUS: '0' }, { STATUS: '0' }, ['      - run: echo klaar'].concat(omg({ STATUS: '0' })), { STATUS: '0' }), klasse, 'een gewone naam: ' + doel);
    for (const [naam, waarde] of [['NODE_OPTIONS', '--require=./nep.js'], ['PATH', './nep:/usr/bin'], ['BASH_ENV', './nep.sh']]) {
      const e = { [naam]: waarde };
      assert.equal(een(null, e), null, doel + ': ' + naam + ' op de stap van de rij');
      assert.equal(een(null, null, ['      - run: echo klaar'].concat(omg(e))), null, doel + ': ' + naam + ' op een stap ervoor');
      assert.equal(een(null, null, null, e), null, doel + ': ' + naam + ' op de job');
      assert.equal(een(e, null), null, doel + ': ' + naam + ' op de werkstroom');
    }
  }
});

/* EEN EIGEN SCHIL (naherstel 1, tegenkeuring). De grendel keek alleen naar het
   eerste woord, en `sh ./nep.sh {0}` of `bash --init-file ./nep.sh -i {0}`
   draait een script uit de boom terwijl de opdracht onschuldig leest. Nu
   alleen de vormen die GitHub zelf neerzet, voor de rij, voor de erfregel en
   voor INVOER. */
test('een eigen schil bewijst niets, behalve de vormen die GitHub kent', () => {
  const doel = 'scripts/native-release.js';
  const BOUW = 'node ' + doel + ' build .release/native';
  const VERIFY = 'node ' + doel + ' verify .release/native/candidate.rtgp "$GITHUB_SHA"';
  const schil = s => s ? ['        shell: ' + s] : [];
  const invoer = s => deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stap(BOUW).concat(['      - run: echo klaar'], schil(s), stap(VERIFY)))) }).get(doel).klasse;
  const erf = s => lezer(null, null, null, ['      - run: echo klaar'].concat(schil(s))).klasse;
  const rij = s => deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', ['      - run: node scripts/native-rehearsal.js .release/native/candidate.rtgp'].concat(schil(s)))) })
    .get('scripts/native-rehearsal.js').klasse;
  for (const s of [null, 'bash', 'sh', 'bash -e {0}', 'bash --noprofile --norc -eo pipefail {0}', 'sh -e {0}']) {
    assert.equal(invoer(s), 'platform', 'INVOER met ' + s);
    assert.equal(erf(s), 'vorige-run', 'de erfregel met ' + s);
    assert.equal(rij(s), 'platform', 'de rij met ' + s);
  }
  for (const s of ['sh ./nep.sh {0}', 'bash -c "python3 {0}"', 'bash --init-file ./nep.sh -i {0}', 'bash {0}', 'pwsh', 'python']) {
    assert.equal(invoer(s), null, 'INVOER met ' + s);
    assert.equal(erf(s), null, 'de erfregel met ' + s);
    assert.equal(rij(s), null, 'de rij met ' + s);
  }
});

test('de restlijst van het platform is klein, en zakt als het anker uit de code verdwijnt', () => {
  assert.ok(Object.isFrozen(K.ZONDER_MACOS));
  const regels = Object.entries(K.ZONDER_MACOS);
  assert.ok(regels.length <= 2, 'de restlijst van het platform groeit: een nieuwe regel is een besluit, geen gemak');
  assert.deepEqual(regels.map(([d]) => d).sort(), ['scripts/native-rehearsal.js', 'scripts/native-release.js']);
  const GRONDEN = ['zonder kan hij het niet', 'zelf vraagt hij geen macOS, maar zijn invoer bestaat alleen na een build op macOS'];
  for (const [doel, vormen] of regels) {
    assert.ok(Object.isFrozen(vormen) && Array.isArray(vormen) && vormen.length, doel);
    for (const r of vormen) {
      assert.ok(Object.isFrozen(r) && r.opdracht instanceof RegExp && r.waarom.length > 40 && GRONDEN.includes(r.grond), doel);
      assert.ok(r.bron.length && r.bron.some(b => b.bestand === doel) && r.bron.every(b => b.bestand && b.tekst), doel + ' noemt geen anker in zijn eigen code');
      assert.equal(K.bronOntbreekt(r, WORTEL), null, doel);
    }
  }
  /* Het manifest van de kandidaat is een anker van elke vorm die een kandidaat
     leest (tegenkeuring D3 ronde 2, mutanten P7 en P8): de lijst van ankers
     zelf kan het verliezen, en dan haalt het wegnemen ervan niets meer weg. */
  const manifest = "m.platform !== 'darwin' || m.arch !== 'arm64'";
  const leest = [K.ZONDER_MACOS['scripts/native-rehearsal.js'][0], K.ZONDER_MACOS['scripts/native-release.js'].find(v => v.opdracht.test('node scripts/native-release.js verify x y'))];
  for (const v of leest) assert.ok(v && v.bron.some(b => b.bestand === 'scripts/lib/native-artifact.js' && b.tekst === manifest), String(v && v.opdracht));
  /* Per doel en per vorm: elk anker uit de code halen, en dan bewijst de rij niets meer. */
  const gevallen = [['scripts/native-rehearsal.js', 'kandidaat.rtgp "$GITHUB_SHA" bewijs.json'], ['scripts/native-release.js', 'build .release/native'],
    ['scripts/native-release.js', 'attest .release/native/candidate.rtgp bewijs.json'], ['scripts/native-release.js', 'verify .release/native/candidate.rtgp "$GITHUB_SHA"']];
  for (const [doel, args] of gevallen) {
    const vorm = K.ZONDER_MACOS[doel].find(v => v.opdracht.test('node ' + doel + ' ' + args));
    const wortel = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ketenklasse-macos-'));
    try {
      const echt = new Map(K.ZONDER_MACOS[doel].flatMap(v => v.bron).map(b => [b.bestand, fs.readFileSync(path.join(WORTEL, b.bestand), 'utf8')]));
      for (const [f, tekst] of echt) { fs.mkdirSync(path.dirname(path.join(wortel, f)), { recursive: true }); fs.writeFileSync(path.join(wortel, f), tekst); }
      const bouw = /^(?:attest|verify) /.test(args) ? stap('node ' + doel + ' build .release/native') : [];
      const yml = { 'w.yml': kop.concat(job('mac', 'macos-15', bouw.concat(stap('node ' + doel + ' ' + args)))) };
      assert.equal(deelIn(yml, { wortel }).get(doel).klasse, 'platform', args);
      for (const b of vorm.bron) {
        fs.writeFileSync(path.join(wortel, b.bestand), echt.get(b.bestand).split(b.tekst).join('/* ' + b.tekst + ' */'));
        assert.match(K.bronOntbreekt(vorm, wortel), /bevat niet meer: /);
        assert.equal(deelIn(yml, { wortel }).get(doel).klasse, null, args + ': ' + b.tekst);
        fs.writeFileSync(path.join(wortel, b.bestand), echt.get(b.bestand));
      }
    } finally { fs.rmSync(wortel, { recursive: true, force: true }); }
  }
});

/* DE VORM VAN DE RIJ HOORT BIJ HET BEWIJS, PER INGANG (tegenkeuring D3 ronde
   3, mutanten G1, G9, G12, G13 en P5). Een regel in ZONDER_GEHEIM of
   ZONDER_MACOS geldt voor de vorm van de rij waarvoor de code het laat zien.
   `node --check` laadt het script niet eens, en een node-optie ervoor maakt er
   een andere handeling van: met hetzelfde token of op dezelfde macos-runner
   bewijst zo'n rij niets. Zonder de controle op de vorm, of met een regex die
   alleen de naam zoekt, werd hij keten-eigen: open falen. */
test('een andere vorm van de rij, met hetzelfde geheim of op dezelfde runner, bewijst niets', () => {
  const token = { GITHUB_TOKEN: '${{ secrets.GITHUB_TOKEN }}' };
  const blok = (doel, run, runsOn, env, voor) => deelIn({ 'w.yml': kop.concat(job('j', runsOn, (voor || []).concat(['      - run: |', '          ' + run])
    .concat(env ? ['        env:'].concat(Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)) : []))) }).get(doel);
  const gevallen = [
    ['scripts/evidence-base.js', '', null, token, 'geheim'],
    ['scripts/release-workflow-bewijs.js', '', null, token, 'geheim'],
    ['scripts/gewichtvoorstel.js', ' --oordeel gewichtdrift.json', null, token, 'geheim'],
    ['scripts/takken.js', ' --verwijder', null, token, 'geheim'],
    ['scripts/native-rehearsal.js', ' kandidaat.rtgp "$GITHUB_SHA" bewijs.json', 'macos-15', null, 'platform'],
    ['scripts/native-release.js', ' build .release/native', 'macos-15', null, 'platform'],
    ['scripts/native-release.js', ' attest .release/native/candidate.rtgp bewijs.json', 'macos-15', null, 'platform'],
    ['scripts/native-release.js', ' verify .release/native/candidate.rtgp "$GITHUB_SHA"', 'macos-15', null, 'platform']];
  /* Attest en verify lezen wat build in dezelfde job maakt (de grond INVOER),
     in een eigen stap ervoor: een build in de stap van de rij kan stil zakken
     (naherstel 1). */
  const metBouw = (doel, run, runsOn, env) => / (?:attest|verify) /.test(run) ? blok(doel, run, runsOn, env, ['      - run: node ' + doel + ' build .release/native']) : blok(doel, run, runsOn, env);
  for (const [doel, args, runsOn, env, klasse] of gevallen) {
    assert.equal(metBouw(doel, 'node ' + doel + args, runsOn, env).klasse, klasse, 'de opzet: ' + doel + args);
    for (const ander of ['node --check ' + doel + args, 'node --env-file=leeg.env ' + doel + args]) {
      const u = metBouw(doel, ander, runsOn, env);
      assert.ok(u, ander + ': de rij hoort bij het doel');
      assert.equal(u.klasse, null, ander);
    }
  }
});

/* Elke rij een klasse, maar niet dezelfde: geen klasse. Strenger dan nodig,
   maar een gemengd doel is een besluit en geen afleiding. */
test('rijen die elk een andere klasse bewijzen, maken het doel niet keten-eigen', () => {
  /* De native bouw: een rij op macOS, en een die een kandidaat van een andere run verifieert. */
  const doel = 'scripts/native-release.js';
  const mac = job('mac', 'macos-15', stap('node ' + doel + ' build .release/native'));
  const ander = job('linux', null, stap('node ' + doel + ' verify kandidaat.rtgp "$CI_RUN_ID"', { CI_RUN_ID: '${{ inputs.ci_run }}' }));
  assert.equal(deelIn({ 'w.yml': kop.concat(mac) }).get(doel).klasse, 'platform');
  assert.equal(deelIn({ 'w.yml': kop.concat(ander) }).get(doel).klasse, 'vorige-run');
  assert.deepEqual(deelIn({ 'w.yml': kop.concat(mac, ander) }).get(doel), { klasse: null, waarom: 'de rijen bewijzen elk een klasse, maar niet dezelfde' });
});

/* WIE HET PAD NOEMT, KAN HET MAKEN (tegenkeuring D3 ronde 1). Een producent die
   keten-eigen is (een invoer die een andere run noemt), met extra regels in zijn
   stap of extra stappen erna, en een lezer in de laatste stap. Een regex op de
   vorm van het pad zag `>pad`, `1>pad` en `"$PWD/pad"` niet, en dan werd de
   lezer keten-eigen terwijl een opdracht zonder rij het bestand hier maakt. Nu
   telt de naam van het bestand, waar hij ook staat: dicht falen. */
const maker = (extra, env) => ['      - run: |', '          node scripts/outputcollect.js "$CI_RUN_ID" --uit=lijst.json']
  .concat((extra || []).map(r => '          ' + r), ['        env:', '          CI_RUN_ID: ${{ inputs.ci_run }}'],
    Object.entries(env || {}).map(([k, v]) => '          ' + k + ': ' + v));
/* `voor`: opdrachten in de stap van de lezer, voor hem. */
const lezer = (lees, extra, env, tussen, voor) => deelIn({ 'w.yml': kop.concat(job('live', null, maker(extra, env)
  .concat(tussen || [], voor ? ['      - run: |'].concat(voor.map(r => '          ' + r), ['          node scripts/triage.js ' + (lees || '--uit=lijst.json')])
    : ['      - run: node scripts/triage.js ' + (lees || '--uit=lijst.json')]))) }).get('scripts/triage.js');
/* DE ERFREGEL (tegenkeuring D3 ronde 1). Wie alleen leest wat keten-eigen doelen
   in zijn job maken, krijgt geen eigen klasse naast de vijf van D3, maar erft
   die van zijn producent, en het register noemt die producent. */
test('de producent: de lezer erft de klasse van wat alleen een keten-eigen doel maakt, en niets anders', () => {
  const leest = ['      - run: node scripts/triage.js --uit=lijst.json'];
  const uit = deelIn({ 'w.yml': kop.concat(job('live', null, maker().concat(leest))) });
  assert.equal(uit.get('scripts/outputcollect.js').klasse, 'vorige-run');
  const t = uit.get('scripts/triage.js');
  assert.equal(t.klasse, 'vorige-run', JSON.stringify(t));
  assert.deepEqual(t.producent, ['scripts/outputcollect.js']);
  assert.deepEqual(t.rijen, [{ rij: 'w.yml:11', opdracht: 'node scripts/triage.js --uit=lijst.json',
    bewijs: 'erft vorige-run van scripts/outputcollect.js: leest lijst.json, dat w.yml:7 maakt', producent: ['scripts/outputcollect.js'] }]);
  assert.equal(Object.keys(K.KLASSEN).includes('producent-keten'), false);
  /* Is de producent zelf lokaliseerbaar, dan de lezer ook. */
  const los = deelIn({ 'w.yml': kop.concat(job('live', null, ['      - run: node scripts/outputcollect.js "$CI_RUN_ID" --uit=lijst.json'].concat(leest))) });
  assert.equal(los.get('scripts/outputcollect.js').klasse, null);
  assert.equal(los.get('scripts/triage.js').klasse, null);
  /* Twee producenten met een andere klasse: dan erft de lezer niets. (De sonde
     eerst: wie het pad na een ander noemt, leest het ook, en erft dan zelf.) */
  const twee = kop.concat(job('live', null, ['      - run: |', '          node scripts/sonde.js "$RTG_LIVE_URL" --json=lijst.json',
    '          node scripts/outputcollect.js "$CI_RUN_ID" --uit=lijst.json', '        env:', '          CI_RUN_ID: ${{ inputs.ci_run }}',
    '          RTG_LIVE_URL: ${{ vars.RTG_LIVE_URL }}'].concat(leest), null, LIVE_ALS));
  const gemengd = deelIn({ 'live-monitor.yml': twee });
  assert.equal(gemengd.get('scripts/outputcollect.js').klasse, 'vorige-run');
  assert.equal(gemengd.get('scripts/sonde.js').klasse, 'productie');
  assert.equal(gemengd.get('scripts/triage.js').klasse, null);
});

test('de producent: elke opdracht of stap die het pad in welke vorm ook noemt, kan het maken', () => {
  assert.equal(deelIn({ 'w.yml': kop.concat(job('live', null, maker())) }).get('scripts/outputcollect.js').klasse, 'vorige-run');
  assert.ok(lezer().klasse, JSON.stringify(lezer()));
  for (const extra of [['cat oud.json > lijst.json'], ['cat oud.json >lijst.json'], ['cat oud.json >>lijst.json'],
    ['printf %s x 1>lijst.json'], ['echo x 2>lijst.json'], ['echo x &>lijst.json'], ['cp oud.json "$PWD/lijst.json"'],
    ['cp oud.json ./lijst.json'], ['cp oud.json ${{ github.workspace }}/lijst.json'], ["bash <<'EOF'", 'echo {} > lijst.json', 'EOF']])
    assert.equal(lezer(null, extra).klasse, null, extra.join(' / '));
  /* In de omgeving van de stap, of in een `with` van een actie ertussen. */
  assert.equal(lezer(null, ['cp oud.json "$UIT"'], { UIT: 'lijst.json' }).klasse, null);
  assert.equal(lezer(null, null, null, ['      - uses: actions/download-artifact@v4', '        with:', '          path: lijst.json']).klasse, null);
  /* Een latere stap die het overschrijft, ook al heeft die geen enkele rij. */
  assert.equal(lezer(null, null, null, ['      - run: cat oud.json > lijst.json']).klasse, null);
  /* Leest de rij twee bestanden, dan moeten ze allebei van een keten-eigen doel komen. */
  assert.equal(lezer('--uit=lijst.json --tls=ander.json', ['cat oud.json > ander.json']).klasse, null);
});

/* ZEVEN GRENDELS VAN DE ERFREGEL ZONDER TOETS (tegenkeuring D3 ronde 2,
   mutanten E1a, E1b, E4, E7, E12, E14 en E19). Haalde je er een weg, dan bleef
   alles groen, en erfde de lezer een klasse terwijl een opdracht zonder rij zijn
   bestand hier kan maken: open falen, alleenKeten een lager. Per grendel een
   fixture, met de echte code geen klasse.
   LET OP: sinds 6c43a4c3 weigert de tweede lus van de erfregel elke opdracht
   die niet aantoonbaar onschuldig is (cp, cd, een `uses`, een node-opdracht).
   Die vangt deze fixtures nu zelf al, dus raken ze hun grendel niet meer (de
   tegenkeuring van ronde 2 zag de mutanten weer overleven). Voor de omgeving,
   de heredoc en de naam in een map raakt alleen nog een tweede keten-eigen
   producent met een ANDERE klasse de grendel: dat staat in de toets 'de
   gemengde herkomst' hieronder. De grendels op een `uses` en op de eigen rij
   elders zijn sindsdien gelijkwaardig aan die lus. */
test('de producent: de omgeving van werkstroom en job, een `uses`, de stap van de lezer en het pad in een map', () => {
  const erft = yml => deelIn({ 'w.yml': yml }).get('scripts/triage.js').klasse;
  const lees = pad => ['      - run: node scripts/triage.js --uit=' + (pad || 'lijst.json')];
  const kopie = ['      - run: cp oud.json "$UIT"'];
  assert.equal(erft(kop.concat(job('live', null, maker().concat(lees())))), 'vorige-run', 'de opzet: zonder iets ertussen erft hij');
  /* E1a en E1b: de omgeving van de werkstroom of van de job noemt de naam. */
  assert.equal(erft(kop.slice(0, 2).concat('env:', '  UIT: lijst.json', 'jobs:').concat(job('live', null, maker().concat(kopie, lees())))), null, 'werkstroom');
  assert.equal(erft(kop.concat(job('live', null, maker().concat(kopie, lees()), { UIT: 'lijst.json' }))), null, 'job');
  /* E4: een `uses` die de naam noemt. */
  assert.equal(erft(kop.concat(job('live', null, maker().concat(['      - uses: ./.github/acties/lijst.json-maker'], lees())))), null, 'uses');
  /* E7: de lezer slaat zichzelf alleen in zijn eigen stap over; in de stap van de producent schrijft hij zelf. */
  assert.equal(erft(kop.concat(job('live', null, maker(['node scripts/triage.js --maak=lijst.json']).concat(lees())))), null, 'eigen rij elders');
  /* E12: in de stap van de lezer zelf, voor hem. */
  assert.equal(erft(kop.concat(job('live', null, maker().concat(['      - run: |', '          cat oud.json > lijst.json',
    '          node scripts/triage.js --uit=lijst.json'])))), null, 'stap van de lezer');
  /* E19: in die stap slaat hij alleen zijn eigen doel over, niet een rij van een ander doel dat hier kan. */
  assert.equal(erft(kop.concat(job('live', null, maker().concat(['      - run: |', '          node scripts/outputproof.js "$CAND" --uit=lijst.json',
    '          node scripts/triage.js --uit=lijst.json', '        env:', '          CAND: ${{ inputs.candidate }}'])))), null, 'ander doel in de stap van de lezer');
  /* E14: het pad staat in een map, en een opdracht noemt alleen de naam (na cd, of in een werkmap). */
  const inMap = ['      - run: |', '          node scripts/outputcollect.js "$CI_RUN_ID" --uit=uit/lijst.json', '        env:', '          CI_RUN_ID: ${{ inputs.ci_run }}'];
  assert.equal(erft(kop.concat(job('live', null, inMap.concat(lees('uit/lijst.json'))))), 'vorige-run', 'de opzet: in een map erft hij ook');
  assert.equal(erft(kop.concat(job('live', null, inMap.concat(['      - run: cd uit && cp ../oud.json lijst.json'], lees('uit/lijst.json'))))), null, 'cd');
  assert.equal(erft(kop.concat(job('live', null, inMap.concat(['      - run: cp ../oud.json lijst.json', '        working-directory: uit'], lees('uit/lijst.json'))))), null, 'werkmap');
});

/* DE GEMENGDE HERKOMST (tegenkeuring D3 ronde 2, mutanten E1, E2, E3, E6 en
   E21). Een tweede keten-eigen producent met een andere klasse (evidence-base,
   geheim) schrijft hetzelfde bestand als outputcollect (vorige-run), maar
   noemt de naam niet in zijn opdracht: via een omgevingsnaam van de stap, de
   job of de werkstroom, in een heredoc, of met het pad in een andere
   spelling. De tweede lus slaat zijn rij over (keten-eigen), dus alleen de
   grendel op de naam ziet hem; zonder die grendel erfde de lezer vorige-run,
   terwijl een gemengde herkomst niets mag erven (dicht falen). */
test('de producent: de gemengde herkomst, ook als de tweede producent de naam alleen in zijn omgeving, een heredoc of een map noemt', () => {
  const eerste = ['      - run: node scripts/outputcollect.js "$CI_RUN_ID" --uit=' + 'PAD', '        env:', '          CI_RUN_ID: ${{ inputs.ci_run }}'];
  const tweede = (run, env) => ['      - run: ' + run, '        env:', '          GITHUB_TOKEN: ${{ github.token }}'].concat(Object.entries(env || {}).map(([k, v]) => '          ' + k + ': ' + v));
  const lees = pad => ['      - run: node scripts/triage.js --uit=' + pad];
  const uit = (stappen, pad, jobEnv, wsEnv) => deelIn({ 'w.yml': (wsEnv ? kop.slice(0, 2).concat('env:', '  UIT: ' + pad, 'jobs:') : kop)
    .concat(job('live', null, eerste.map(r => r.replace('PAD', pad)).concat(stappen, lees(pad)), jobEnv ? { UIT: pad } : null)) });
  const klassen = u => ['scripts/outputcollect.js', 'scripts/evidence-base.js', 'scripts/triage.js'].map(d => (u.get(d) || {}).klasse);
  /* De opzet: de tweede producent noemt het bestand letterlijk, en dan erft de lezer niets. */
  assert.deepEqual(klassen(uit(tweede('node scripts/evidence-base.js --uit=lijst.json'), 'lijst.json')), ['vorige-run', 'geheim', null]);
  /* Zonder de tweede producent erft hij. */
  assert.deepEqual(klassen(uit([], 'lijst.json')), ['vorige-run', undefined, 'vorige-run']);
  const gevallen = [
    ['de omgeving van de stap', uit(tweede('node scripts/evidence-base.js --uit="$UIT"', { UIT: 'lijst.json' }), 'lijst.json')],
    ['de omgeving van de job', uit(tweede('node scripts/evidence-base.js --uit="$UIT"'), 'lijst.json', true)],
    ['de omgeving van de werkstroom', uit(tweede('node scripts/evidence-base.js --uit="$UIT"'), 'lijst.json', false, true)],
    ['een heredoc', uit(['      - run: |', "          node scripts/evidence-base.js --uit-van-invoer <<'EOF'", '          lijst.json', '          EOF',
      '        env:', '          GITHUB_TOKEN: ${{ github.token }}'], 'lijst.json')],
    ['het pad in een map, in een andere spelling', uit(tweede('node scripts/evidence-base.js --uit=uit/./lijst.json'), 'uit/lijst.json')]
  ];
  for (const [naam, u] of gevallen) {
    const [oc, eb, tr] = klassen(u);
    assert.equal(oc, 'vorige-run', naam + ': de eerste producent');
    assert.equal(eb, 'geheim', naam + ': de tweede producent');
    assert.equal(tr, null, naam + ': de lezer erft van een gemengde herkomst');
  }
});

/* WIE HET BESTAND MAAKT ZONDER HET TE NOEMEN (tegenkeuring D3 ronde 2). Een
   download of cache naar `.`, een archief dat uitpakt, een kopie van een map
   of met een jokerteken, of een script met een vast uitvoerpad: zo'n stap maakt
   het bestand hier, en noemt de naam niet. Op de oude code erfde de lezer dan
   toch. Ook voor de producent (een producent die zakt voor hij schrijft, laat
   het oude bestand staan, en de triage draait juist dan) en in de stap van de
   lezer voor zijn opdracht. Wat na de lezer in zijn stap staat, raakt niet
   wat hij las. */
test('de producent: een stap of opdracht die het bestand maakt zonder de naam te noemen, bewijst niets', () => {
  const erft = (voor, tussen, inStap, na) => deelIn({ 'w.yml': kop.concat(job('live', null, (voor || []).concat(maker(inStap), tussen || [],
    ['      - run: |'], (na && na.voor || []).map(r => '          ' + r), ['          node scripts/triage.js --uit=lijst.json'],
    (na && na.na || []).map(r => '          ' + r)))) }).get('scripts/triage.js').klasse;
  const haal = (actie, w) => ['      - uses: ' + actie, '        with:'].concat(Object.entries(w).map(([k, v]) => '          ' + k + ': ' + v));
  /* De opzet: niets ertussen, of alleen wat niets schrijft. Zoals live-monitor.yml:
     een checkout en setup-node voor de producent, en in de stappen alleen set,
     een toewijzing, een test en een echo naar $GITHUB_OUTPUT. */
  assert.equal(erft(), 'vorige-run');
  const inrichting = haal('actions/checkout@v4', { 'persist-credentials': 'false' }).concat(haal('actions/setup-node@v4', { 'node-version-file': '.nvmrc' }));
  assert.equal(erft(inrichting, null, ['STATUS=$?', 'echo "status=$STATUS" >> "$GITHUB_OUTPUT"', "echo '`$(klaar)`'", 'if [ "$STATUS" -ne 0 ]; then exit 1; fi'],
    { voor: ['set -o pipefail'], na: ['cp oud/* .', 'echo klaar > klaar.txt'] }), 'vorige-run');
  /* Een stap ertussen die het bestand maakt zonder zijn naam. */
  for (const tussen of [haal('actions/download-artifact@v4', { name: 'oud', path: '.' }), haal('actions/download-artifact@v4', { name: 'lijst' }),
    haal('actions/cache@v4', { path: '.', key: 'x' }), ['      - run: tar -xf oud.tar'], ['      - run: cp -r cache/. .'], ['      - run: cp oud/*.json .'],
    ['      - run: cp oud/* .'], ['      - run: node scripts/check.js --snel'], ['      - run: echo x > "$F"'], ['      - run: X=$(node scripts/check.js)'],
    ['      - run: echo "$(tar -xf oud.tar)"'], ['      - run: echo `tar -xf oud.tar`'], ['      - run: echo ${{ inputs.tekst }}'],
    ['      - run: "[ open(\'lij\' + \'st.json\', \'w\') ]"', '        shell: python'], haal('actions/checkout@v4', { 'persist-credentials': 'false' })])
    assert.equal(erft(null, tussen), null, tussen.join(' / '));
  /* Voor de producent: een download, of een checkout van iets anders dan deze boom. */
  assert.equal(erft(haal('actions/download-artifact@v4', { name: 'oud', path: '.' })), null, 'download voor de producent');
  assert.equal(erft(haal('actions/checkout@v4', { ref: 'oud' })), null, 'checkout van een andere commit');
  /* De allowlists blijven klein (tegenkeuring D3 ronde 3, mutanten O12 en
     E27). Een woord dat een opdracht uitvoert (eval, source, ., env, exec,
     command, xargs) is geen sleutelwoord: eval voert ook uit wat tussen
     enkele aanhalingstekens stond. En een cache voor de producent haalt
     bestanden uit een vorige run terug. Zou een van beide in de allowlist
     komen, dan erfde de lezer erover heen: open falen. */
  for (const woord of ["eval echo '$(tar -xf oud.tar)'", 'source true', '. true', 'env echo x', 'exec echo x', 'command echo x', 'xargs echo < namen.txt']) {
    assert.equal(erft(null, ['      - run: |', '          ' + woord]), null, 'tussenstap ' + woord);
    assert.equal(erft(null, null, [woord]), null, 'in de stap van de producent: ' + woord);
  }
  assert.equal(erft(haal('actions/cache@v4', { path: 'oud', key: 'x' })), null, 'een cache voor de producent');
  assert.equal(erft(haal('actions/checkout@v4', { 'persist-credentials': 'false' }).concat(haal('actions/cache@v4', { path: 'oud', key: 'x' }))), null, 'een cache na de checkout');
  /* In de stap van de producent na hem, en in de stap van de lezer voor hem. */
  assert.equal(erft(null, null, ['tar -xf oud.tar']), null, 'na de producent');
  assert.equal(erft(null, null, null, { voor: ['cp oud/* .'] }), null, 'voor de lezer');
  assert.equal(erft(null, null, null, { voor: ['echo x | tee -a *.json'] }), null, 'tee met een jokerteken');
});

/* VIER GATEN IN DE ERFREGEL (tegenkeuring D3 ronde 2). Procesvervanging,
   `<( )` en `>( )`, voert de schil uit zoals $( ), maar ONSCHULDIG weigerde
   alleen $( ), backticks en een expressie. De opdracht van de lezer zelf en de
   rijen van een keten-eigen producent werden helemaal overgeslagen, ook hun
   $( ) en `<( )`, die de schil uitvoert voor het programma start. Stond de
   opdracht van de lezer twee keer in zijn stap, dan telde alles tot de EERSTE,
   en een schrijver ertussen bleef ongezien. En een omleiding naar $GITHUB_ENV
   of $GITHUB_PATH is geen uitvoer maar invoer van elke latere stap (BASH_ENV,
   NODE_OPTIONS, PATH). In elk geval erfde de lezer een klasse terwijl iets in
   de job het bestand hier kan maken: open falen. */
test('de producent: procesvervanging, een uitbreiding in de lezer of de producent, de lezer tweemaal, en invoer voor latere stappen bewijzen niets', () => {
  assert.equal(lezer().klasse, 'vorige-run', 'de opzet');
  assert.equal(lezer(null, ['echo "klaar=1" >> "$GITHUB_OUTPUT"', 'echo klaar >> "$GITHUB_STEP_SUMMARY"']).klasse, 'vorige-run', 'uitvoer van de stap mag');
  for (const tussen of ['cat <(tar -xf oud.tar)', 'cat < <(tar -xf oud.tar)', 'echo x | tee >(tar -x)', 'cat >(tar -x) < oud.tar',
    'echo "BASH_ENV=scripts/maak.sh" >> "$GITHUB_ENV"', 'echo "NODE_OPTIONS=--require ./scripts/maak.js" >> $GITHUB_ENV', 'echo "$PWD/nep" >> "${GITHUB_PATH}"']) {
    assert.equal(lezer(null, null, null, ['      - run: |', '          ' + tussen]).klasse, null, 'tussenstap ' + tussen);
    assert.equal(lezer(null, [tussen]).klasse, null, 'in de stap van de producent: ' + tussen);
  }
  /* De opdracht van de lezer zelf. */
  for (const lees of ['--uit=lijst.json "$(tar -xf oud.tar)"', '--uit=lijst.json --tls=<(tar -xf oud.tar)', '--uit=lijst.json `tar -xf oud.tar`'])
    assert.equal(lezer(lees).klasse, null, 'de lezer: ' + lees);
  /* De rij van de producent zelf. */
  const producent = opdracht => deelIn({ 'w.yml': kop.concat(job('live', null, ['      - run: |', '          ' + opdracht, '        env:',
    '          CI_RUN_ID: ${{ inputs.ci_run }}', '      - run: node scripts/triage.js --uit=lijst.json'])) });
  assert.equal(producent('node scripts/outputcollect.js "$CI_RUN_ID" --uit=lijst.json').get('scripts/triage.js').klasse, 'vorige-run', 'de opzet');
  for (const o of ['node scripts/outputcollect.js "$CI_RUN_ID" --uit=lijst.json "$(tar -xf oud.tar)"', 'node scripts/outputcollect.js "$CI_RUN_ID" --uit=lijst.json --x=<(tar -xf oud.tar)']) {
    const uit = producent(o);
    assert.equal(uit.get('scripts/outputcollect.js').klasse, 'vorige-run', o);
    assert.equal(uit.get('scripts/triage.js').klasse, null, 'de producent: ' + o);
  }
  /* De lezer tweemaal in zijn stap, met een schrijver ertussen: het plan maakt
     van de tweede een weggevallen tweeling met dezelfde opdracht. */
  const tweemaal = deelIn({ 'w.yml': kop.concat(job('live', null, maker().concat(['      - run: |', '          node scripts/triage.js --uit=lijst.json',
    '          tar -xf oud.tar', '          node scripts/triage.js --uit=lijst.json']))) }).get('scripts/triage.js');
  assert.equal(tweemaal.klasse, null, JSON.stringify(tweemaal));
});

/* WAT TUSSEN ENKELE AANHALINGSTEKENS STAAT, ZEGT DE SCHIL (tegenkeuring D3
   ronde 3). breidtUit en onschuldig haalden enkel-gequote tekst weg met een
   kale regex die "..." en \' niet kent: een apostrof in een tekst tussen
   dubbele aanhalingstekens paarde met een apostrof verderop, en de $( ),
   backticks of <( ) daartussen vielen uit het zicht. En een expressie van de
   keten vult GitHub in voor de schil hem leest, ook tussen enkele
   aanhalingstekens. In elk geval erfde de lezer, terwijl de uitbreiding het
   bestand kan maken: open falen. */
test('de producent: een uitbreiding achter een apostrof tussen dubbele aanhalingstekens of na een backslash bewijst niets', () => {
  assert.equal(lezer().klasse, 'vorige-run', 'de opzet');
  const vormen = ['echo "it\'s" $(tar -xf oud.tar) "it\'s"', 'echo "de PR\'s van $(tar -xf oud.tar) en de tak\'s"', "echo \\' $(tar -xf oud.tar) \\'",
    'echo "\'" $(tar -xf oud.tar) "\'"', 'echo "it\'s" `tar -xf oud.tar` "it\'s"', 'echo "it\'s" <(tar -xf oud.tar) "it\'s"',
    'echo "it\'s ${{ inputs.tekst }} it\'s"', 'printf \'%s\' "it\'s" $(tar -xf oud.tar) "\'"', "echo '${{ inputs.tekst }}'"];
  for (const v of vormen) {
    assert.equal(lezer(null, null, null, ['      - run: |', '          ' + v]).klasse, null, 'tussenstap ' + v);
    assert.equal(lezer(null, [v]).klasse, null, 'in de stap van de producent, na hem: ' + v);
    assert.equal(deelIn({ 'w.yml': kop.concat(job('live', null, ['      - run: |', '          ' + v,
      '          node scripts/outputcollect.js "$CI_RUN_ID" --uit=lijst.json', '        env:', '          CI_RUN_ID: ${{ inputs.ci_run }}',
      '      - run: node scripts/triage.js --uit=lijst.json'])) }).get('scripts/triage.js').klasse, null, 'in de stap van de producent, voor hem: ' + v);
  }
  /* Wat de lezer niet kent, faalt dicht: $'...' (daarin is \' een apostrof),
     en een heredoc waarvan de schil de tekst uitbreidt; die tekst staat niet
     in de opdracht. Met een begrenzer tussen aanhalingstekens is hij letterlijk. */
  for (const blok of [["echo $'\\'' $(tar -xf oud.tar) $'\\''"], ["echo $'\\'' $(tar -xf oud.tar) 'x\\'"], ['cat <<EOF > /dev/null', '$(tar -xf oud.tar)', 'EOF'], ['cat <<-EOF', '`tar -xf oud.tar`', 'EOF']]) {
    assert.equal(lezer(null, null, null, ['      - run: |'].concat(blok.map(r => '          ' + r))).klasse, null, 'tussenstap ' + blok.join(' / '));
    assert.equal(lezer(null, blok).klasse, null, 'in de stap van de producent: ' + blok.join(' / '));
  }
  /* Wat echt tussen enkele aanhalingstekens staat, voert de schil niet uit; de
     oude regex weigerde de printf (dicht, maar niet wat de schil doet). */
  for (const stil of [["echo '`$(klaar)`'"], ["echo \"it's\" klaar \"it's\""], ["printf '%s' \"it's\" '$(tar -xf oud.tar)'"], ['echo "a\\"b" klaar'],
    ["cat <<'EOF' > /dev/null", '$(tar -xf oud.tar)', 'EOF'], ['cat <<-"EOF"', '`tar -xf oud.tar`', 'EOF']])
    assert.equal(lezer(null, null, null, ['      - run: |'].concat(stil.map(r => '          ' + r))).klasse, 'vorige-run', 'tussenstap ' + stil.join(' / '));
  /* De opdracht van de lezer en de rij van de producent zelf. */
  for (const lees of ['--uit=lijst.json --a="it\'s" "$(tar -xf oud.tar)" --b="it\'s"', '--uit=lijst.json --a="\'" $(tar -xf oud.tar) --b="\'"'])
    assert.equal(lezer(lees).klasse, null, 'de lezer: ' + lees);
  const producent = deelIn({ 'w.yml': kop.concat(job('live', null, ['      - run: |',
    '          node scripts/outputcollect.js "$CI_RUN_ID" --uit=lijst.json --a="it\'s" "$(tar -xf oud.tar)" --b="it\'s"', '        env:',
    '          CI_RUN_ID: ${{ inputs.ci_run }}', '      - run: node scripts/triage.js --uit=lijst.json'])) });
  assert.equal(producent.get('scripts/outputcollect.js').klasse, 'vorige-run');
  assert.equal(producent.get('scripts/triage.js').klasse, null, 'de producent');
});

/* EEN BACKSLASH VERBERGT DE NAAM (naherstel 2, tegenkeuring, code). schilTekst
   maakte van een teken na een backslash een _ en liet dat teken weg: l\ijst.json
   werd l_jst.json, een gewoon bestand dat de naam niet noemt. De schil haalt de
   backslash weg en schrijft lijst.json, of de kandidaat. Zo hielden de erfregel
   en de grond INVOER hun klasse terwijl een stap de invoer hier maakt: open
   falen, een regressie van 7e1a8c8df. Nu blijft de backslash staan voor een
   gewoon teken, en dan is het woord geen gewoon bestand en geen onschuldig
   programma (dicht); alleen voor $, `, ", ' en \ wordt hij _, en dat teken staat
   in geen naam die een grendel bewaakt. */
test('een backslash in een pad of programma bewijst niets: de erfregel, de grond INVOER en de job van de upload', () => {
  assert.equal(lezer().klasse, 'vorige-run', 'de opzet');
  for (const v of ["echo '[]' > l\\ijst.json", "echo '[]' | tee l\\ijst.json", "echo '[]' > lijst\\.json", "echo '[]' | t\\ee lijst.json",
    "ec\\ho '[]' > lijst.json", 'P\\ATH=./nep:$PATH']) {
    assert.equal(lezer(null, null, null, ['      - run: |', '          ' + v]).klasse, null, 'tussenstap ' + v);
    assert.equal(lezer(null, [v]).klasse, null, 'in de stap van de producent, na hem: ' + v);
    assert.equal(lezer(null, null, null, null, [v]).klasse, null, 'in de stap van de lezer, voor hem: ' + v);
  }
  /* Wat de schil letterlijk laat, erft nog: een backslash als argument van echo, of voor een aanhalingsteken. */
  for (const stil of ['echo l\\ijst.json', 'echo "a\\"b" klaar'])
    assert.equal(lezer(null, null, null, ['      - run: |', '          ' + stil]).klasse, 'vorige-run', 'tussenstap ' + stil);
  const doel = 'scripts/native-release.js';
  const BOUW = 'node ' + doel + ' build .release/native';
  const VERIFY = 'node ' + doel + ' verify .release/native/candidate.rtgp "$GITHUB_SHA"';
  const mac = stappen => deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stappen)) }).get(doel).klasse;
  assert.equal(mac(stap(BOUW).concat(stap(VERIFY))), 'platform', 'de opzet');
  const verborgen = ['echo x > .release/nat\\ive/c\\andidate.rtgp', 'echo x | tee .release/native/candidate\\.rtgp'];
  for (const v of verborgen) {
    assert.equal(mac(stap(BOUW).concat(stap(v), stap(VERIFY))), null, 'tussen build en verify: ' + v);
    assert.equal(mac(stap(BOUW).concat(['      - run: |', '          ' + v, '          ' + VERIFY])), null, 'in de stap van de verify: ' + v);
  }
  const haal = (actie, w) => ['      - uses: ' + actie, '        with:'].concat(Object.entries(w).map(([k, v]) => '          ' + k + ': ' + v));
  const upload = haal('actions/upload-artifact@v4', { name: 'native-candidate-${{ github.sha }}', path: '.release/native/' });
  const terug = job('rollback', 'macos-15', haal('actions/download-artifact@v4', { name: 'native-candidate-${{ inputs.candidate_commit }}',
    path: '.release/rollback-input/candidate', 'run-id': '${{ inputs.candidate_run }}' })
    .concat(stap('node ' + doel + ' verify .release/rollback-input/candidate/candidate.rtgp "$CANDIDATE_SHA"')));
  const twee = bouw => deelIn({ 'w.yml': kop.concat(job('native', 'macos-15', bouw), terug) }).get(doel).klasse;
  assert.equal(twee(stap(BOUW).concat(upload)), 'platform', 'de opzet met een download');
  for (const v of verborgen) assert.equal(twee(stap(BOUW).concat(stap(v), upload)), null, 'tussen build en upload: ' + v);
});

/* EEN WAARDE ALS NAAM OF ALS SOM (naherstel 2, tegenkeuring, code). breidtUit
   zag alleen $(, backticks, ${{ en <( >(. Bash voert ook een $( ) uit dat in de
   WAARDE van een variabele staat, als hij die waarde als naam of als som leest:
   ${!x}, ${x@P}, $[y], een index (${a[z]}, a[z]=1, printf -v en test -v met
   a[...]) en een offset (${x:y}). Met echo of printf ervoor was zo'n opdracht
   onschuldig, en de erfregel en de grond INVOER hielden hun klasse: open falen,
   latent (geen werkstroom gebruikt die vormen). En printf -v PATH en, na set -a,
   ${NODE_OPTIONS:=...} zetten wat laadt. */
test('een waarde als naam of als som bewijst niets: indirect, prompt, rekenen, een index, printf -v en test -v', () => {
  assert.equal(lezer().klasse, 'vorige-run', 'de opzet');
  const T = '$(tar -xf oud.tar)';
  const vormen = [["x='a[" + T + "]'", 'echo ${!x}'], ["x='" + T + "'", 'echo ${x@P}'], ["y='a[" + T + "]'", 'echo $[y]'],
    ["z='b[" + T + "]'", 'echo ${a[z]}'], ["z='b[" + T + "]'", 'echo ${#a[z]}'], ["y='b[" + T + "]'", 'x=1', 'echo ${x:y}'],
    ["y='b[" + T + "]'", 'a[y]=1'], ["printf -v 'c[" + T + "]' %s x"], ['printf -v PATH %s ./nep:$PATH'],
    ["test -v 'a[" + T + "]'"], ["[ -v 'a[" + T + "]' ]"], ["o=-v", "y='a[" + T + "]'", 'test "$o" "$y"'], ["o=-v", "y='a[" + T + "]'", '[ -n x -a "$o" "$y" ]'], ['set -a', 'echo ${NODE_OPTIONS:=--require=./nep.js}']];
  for (const v of vormen) {
    assert.equal(lezer(null, null, null, ['      - run: |'].concat(v.map(r => '          ' + r))).klasse, null, 'tussenstap ' + v.join(' / '));
    assert.equal(lezer(null, v).klasse, null, 'in de stap van de producent, na hem: ' + v.join(' / '));
    assert.equal(lezer(null, null, null, null, v).klasse, null, 'in de stap van de lezer, voor hem: ' + v.join(' / '));
  }
  /* Een gewone naam, met of zonder standaardwaarde, en test zonder -v, met een variabele als operand, blijven onschuldig. */
  for (const stil of [['echo ${X}'], ['echo "${X:-standaard}" ${Y+ja}'], ['test -f klaar.txt'], ['test -n "$X"'], ['[ "$X" = ja ]'], ["printf '%s' klaar"]])
    assert.equal(lezer(null, null, null, ['      - run: |'].concat(stil.map(r => '          ' + r))).klasse, 'vorige-run', 'tussenstap ' + stil.join(' / '));
  const doel = 'scripts/native-release.js';
  const BOUW = 'node ' + doel + ' build .release/native';
  const VERIFY = 'node ' + doel + ' verify .release/native/candidate.rtgp "$GITHUB_SHA"';
  const mac = stappen => deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stappen)) }).get(doel).klasse;
  assert.equal(mac(stap(BOUW).concat(stap(VERIFY))), 'platform', 'de opzet');
  for (const v of vormen.slice(0, 4)) {
    assert.equal(mac(stap(BOUW).concat(['      - run: |'].concat(v.map(r => '          ' + r)), stap(VERIFY))), null, 'tussen build en verify: ' + v.join(' / '));
    assert.equal(mac(stap(BOUW).concat(['      - run: |'].concat(v.concat(VERIFY).map(r => '          ' + r)))), null, 'in de stap van de verify: ' + v.join(' / '));
  }
});

/* WAT BEPAALT WAT ER LAADT, EN DE CODE ZELF (tegenkeuring D3 ronde 3).
   onschuldig() nam elke toekenning aan, ook PATH=./nep:$PATH: de volgende
   `node` kan dan een nepprogramma zijn. Net zo NODE_OPTIONS, NODE_PATH,
   LD_PRELOAD en IFS. En een letterlijke omleiding naar het script van de
   producent of de lezer zelf (printf x > scripts/outputcollect.js) noemt
   het gelezen bestand niet, en maakt toch wat er gemeten wordt. Beide braken
   de erfregel niet: open falen. */
test('de producent: een toekenning die bepaalt wat er laadt, of een omleiding naar de code, bewijst niets', () => {
  assert.equal(lezer().klasse, 'vorige-run', 'de opzet');
  /* Een gewone toekenning en een omleiding naar een gewoon bestand blijven onschuldig. */
  for (const stil of ['STATUS=0', 'echo klaar > klaar.txt', 'echo klaar | tee -a log.txt'])
    assert.equal(lezer(null, null, null, ['      - run: |', '          ' + stil]).klasse, 'vorige-run', 'tussenstap ' + stil);
  for (const v of ['PATH=./nep:$PATH', 'NODE_OPTIONS=--require=./scripts/maak.js', 'NODE_PATH=./nep', 'LD_PRELOAD=./nep.so', 'IFS=,', 'PATH=./nep:$PATH echo x',
    'printf x > scripts/outputcollect.js', 'printf x > scripts/triage.js', 'echo x >> ./scripts/lib/werkstroom.js', 'echo x > server/nep.js',
    'echo x > test/nep.js', 'echo x > tooling/scripts/nep.js', 'echo x | tee scripts/outputcollect.js', 'echo x > node_modules/nep/index.js',
    /* package.json kiest hoe node laadt ("type"), Node zoekt ook in ../node_modules, en een absoluut pad kan de code zelf zijn (naherstel 1). */
    'echo \'{"type":"module"}\' > package.json', 'echo x | tee package-lock.json', 'echo x > ../node_modules/x.js',
    'echo x > /home/runner/work/r/r/scripts/triage.js', 'echo x | tee /home/runner/work/r/r/package.json', 'echo x > /home/runner/.npmrc']) {
    assert.equal(lezer(null, null, null, ['      - run: |', '          ' + v]).klasse, null, 'tussenstap ' + v);
    assert.equal(deelIn({ 'w.yml': kop.concat(job('live', null, ['      - run: |', '          ' + v,
      '          node scripts/outputcollect.js "$CI_RUN_ID" --uit=lijst.json', '        env:', '          CI_RUN_ID: ${{ inputs.ci_run }}',
      '      - run: node scripts/triage.js --uit=lijst.json'])) }).get('scripts/triage.js').klasse, null, 'in de stap van de producent, voor hem: ' + v);
  }
  /* In een stap met een eigen werkmap valt elk pad daaronder: daar is geen omleiding een gewoon bestand. */
  assert.equal(lezer(null, null, null, ['      - run: echo x > outputcollect.js']).klasse, 'vorige-run', 'zonder werkmap');
  assert.equal(lezer(null, null, null, ['      - run: echo x > outputcollect.js', '        working-directory: scripts']).klasse, null, 'met werkmap');
});

test('de producent: een stap zonder rij maakt het bestand, en dan bewijst hij niets', () => {
  const uit = deelIn({ 'w.yml': kop.concat(job('live', null, ["      - run: echo '{}' > lijst.json", '      - run: node scripts/triage.js --uit=lijst.json'])) });
  assert.deepEqual(uit.get('scripts/triage.js'), { klasse: null, waarom: 'w.yml:8 bewijst geen klasse (producent): lokaliseerbaar' });
});

/* EEN PAD DAT GEEN STAP NOEMT, BEWIJST NIETS (tegenkeuring D3 ronde 1). Het
   plan geeft een lezer alleen paden die een eerdere stap schrijft, dus dit kan
   alleen met een rij die het plan zo niet maakt: een tweede pad dat nergens
   staat. Zonder die grendel erfde de lezer via het ene pad dat wel van de
   producent komt, en telde het andere niet mee. */
test('de producent: een pad dat geen stap van de job noemt, bewijst niets', () => {
  const yml = { 'w.yml': kop.concat(job('live', null, maker().concat(['      - run: node scripts/triage.js --uit=lijst.json']))) };
  const spook = ds => ds.map(d => d.doel !== 'scripts/triage.js' ? d : Object.assign({}, d, { rijen: d.rijen.map(r =>
    Object.assign({}, r, { gat: Object.assign({}, r.gat, { producenten: r.gat.producenten.concat([{ pad: 'spook.json', regel: 7 }]) }) })) }));
  assert.equal(deelIn(yml).get('scripts/triage.js').klasse, 'vorige-run');
  assert.deepEqual(deelIn(yml, null, spook).get('scripts/triage.js'), { klasse: null, waarom: 'w.yml:11 bewijst geen klasse (producent): lokaliseerbaar' });
});

/* HET VASTE PUNT (tegenkeuring D3 ronde 1). Een lezer erft pas als zijn
   producent keten-eigen is, en de doelen komen in elke volgorde binnen. Staat
   de lezer voor zijn producent, of erft hij van een lezer die zelf erft, dan
   is een ronde niet genoeg: de uitkomst mag niet van de volgorde afhangen. */
test('de erfregel: de volgorde van de doelen verandert de uitkomst niet', () => {
  const keten = ['      - run: node scripts/triage.js --uit=lijst.json --json=duiding.json', '      - run: node scripts/samenhang.js duiding.json'];
  const yml = { 'w.yml': kop.concat(job('live', null, maker().concat(keten))) };
  const vooruit = deelIn(yml);
  assert.equal(vooruit.get('scripts/triage.js').klasse, 'vorige-run', JSON.stringify(vooruit.get('scripts/triage.js')));
  assert.equal(vooruit.get('scripts/samenhang.js').klasse, 'vorige-run', JSON.stringify(vooruit.get('scripts/samenhang.js')));
  assert.deepEqual(vooruit.get('scripts/samenhang.js').producent, ['scripts/triage.js']);
  const achteruit = deelIn(yml, null, ds => ds.slice().reverse());
  assert.deepEqual([...achteruit].sort(), [...vooruit].sort());
});

const live = (env, als) => job('sonde', null, ['      - run: |', '          node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json', '        env:',
  '          RTG_LIVE_URL: ' + env], null, als === undefined ? LIVE_ALS : als);
/* HET ANKER DRAAGT DE KLASSE (tegenkeuring D3 ronde 1): dat de rij de live
   productie bevraagt, staat in de rij. Hij krijgt vars.RTG_LIVE_URL mee en geeft
   die als adres door, in een job die alleen draait als de keten een live adres
   kent. Dat de sonde elk adres aanneemt, bewijst niets; dat is juist wat hem
   hier lokaal laat draaien. */
test('de restlijst: de productie alleen in de vorm van zijn rij, en met de code die het bewijs is', () => {
  const doel = 'scripts/sonde.js';
  const echt = deelIn({ 'live-monitor.yml': kop.concat(live('${{ vars.RTG_LIVE_URL }}')) }).get(doel);
  assert.equal(echt.klasse, 'productie');
  assert.match(echt.waarom, /vars\.RTG_LIVE_URL/);
  /* Een andere werkstroom, een andere waarde of een andere opdracht: geen bewijs. */
  assert.equal(deelIn({ 'ander.yml': kop.concat(live('${{ vars.RTG_LIVE_URL }}')) }).get(doel).klasse, null);
  assert.equal(deelIn({ 'live-monitor.yml': kop.concat(live('${{ inputs.url }}')) }).get(doel).klasse, null);
  const twee = kop.concat(live('${{ vars.RTG_LIVE_URL }}'), job('ook', null, stap('node ' + doel + ' "$U" --melden', { U: '${{ vars.RTG_LIVE_URL }}' })));
  assert.equal(deelIn({ 'live-monitor.yml': twee }).get(doel).klasse, null);
  /* Dezelfde omgeving en dezelfde job, maar de opdracht meet een ander adres:
     de vorm van de opdracht hoort bij het bewijs. */
  const hier = kop.concat(live('${{ vars.RTG_LIVE_URL }}'), job('hier', null,
    stap('node ' + doel + ' http://127.0.0.1:3000 --json=hier.json', { RTG_LIVE_URL: '${{ vars.RTG_LIVE_URL }}' }), null, LIVE_ALS));
  assert.deepEqual(deelIn({ 'live-monitor.yml': hier }).get(doel), { klasse: null, waarom: 'live-monitor.yml:16 bewijst geen klasse (ketenwaarde): lokaliseerbaar' });
  /* Zonder de voorwaarde op de job, of met een andere: geen bewijs. */
  assert.equal(deelIn({ 'live-monitor.yml': kop.concat(live('${{ vars.RTG_LIVE_URL }}', '')) }).get(doel).klasse, null);
  assert.equal(deelIn({ 'live-monitor.yml': kop.concat(live('${{ vars.RTG_LIVE_URL }}', '${{ always() }}')) }).get(doel).klasse, null);
  /* De TLS-proef net zo (tegenkeuring D3 ronde 3, mutant R16): in de live-job,
     met dezelfde omgeving, maar met een letterlijk adres of zonder adres meet
     hij niet de live productie. Zonder "$RTG_LIVE_URL" in de regex telde dat
     als productie: open falen. */
  const tls = opdracht => deelIn({ 'live-monitor.yml': kop.concat(job('sonde', null, ['      - run: |', '          node scripts/publieke-tls-proef.js ' + opdracht,
    '        env:', '          RTG_LIVE_URL: ${{ vars.RTG_LIVE_URL }}'], null, LIVE_ALS)) }).get('scripts/publieke-tls-proef.js');
  assert.equal(tls('"$RTG_LIVE_URL" --eis-release-commit --bewijs=tls-bewijs.json').klasse, 'productie', 'de opzet');
  for (const ander of ['https://staging.rtg.example --bewijs=tls-bewijs.json', '--help', '"$RTG_LIVE_URL_OUD" --bewijs=tls-bewijs.json'])
    assert.equal(tls(ander).klasse, null, ander);
});

/* DE CODE DIE HET BEWIJS IS. Een kopie van de bestanden van de restlijst in een
   eigen wortel: zo houdt het. Staat het stuk code er alleen nog als commentaar,
   of is het bestand weg, dan bewijst de rij niets meer. */
test('de restlijst zakt als het bewijs uit de code verdwijnt', () => {
  const doel = 'scripts/sonde.js';
  const wortel = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ketenklasse-wortel-'));
  try {
    const regel = K.RESTLIJST[doel];
    const pad = path.join(wortel, regel.bron[0].bestand);
    fs.mkdirSync(path.dirname(pad), { recursive: true });
    const echt = fs.readFileSync(path.join(WORTEL, regel.bron[0].bestand), 'utf8');
    fs.writeFileSync(pad, echt);
    const yml = { 'live-monitor.yml': kop.concat(live('${{ vars.RTG_LIVE_URL }}')) };
    assert.equal(deelIn(yml, { wortel }).get(doel).klasse, 'productie');
    fs.writeFileSync(pad, echt.split(regel.bron[0].tekst).join('const BASIS = (process.env.ADRES' + '\n/* ' + regel.bron[0].tekst + ' */\n'));
    assert.match(K.bronOntbreekt(regel, wortel), /^scripts\/sonde\.js bevat niet meer: /);
    assert.equal(deelIn(yml, { wortel }).get(doel).klasse, null);
    fs.rmSync(pad);
    assert.match(K.bronOntbreekt(regel, wortel), /^scripts\/sonde\.js bevat niet meer: /);
    for (const [d, r] of Object.entries(K.RESTLIJST)) assert.ok(K.bronOntbreekt(r, wortel), d + ' bewijst zonder zijn code');
  } finally { fs.rmSync(wortel, { recursive: true, force: true }); }
});

/* DE INVOER IS DE DUUR VAN DE RUNNERS (tegenkeuring D3 ronde 1). Het anker was
   eerst een stempel (`waar: ... 'ci' : 'lokaal'`) en een registerpad: dat zegt
   niets over waar de invoer vandaan komt. Nu: de rij geeft door wat `find` in
   duurmetingen vindt als --lees, na de download van de artefacten toetsduur-*,
   en elk artefact met die naam is een .toetsduur die een andere job uploadt.
   GEWICHTDRIFT IS DE TWEELING (tegenkeuring D3 ronde 3, mutanten R15 en R20):
   dezelfde fixtures met --meting. Zonder $gevonden in de regex, of met een
   stap die alleen `find duurmetingen` eist, telde een lokale meting of een
   andere find als runner: open falen. */
for (const [doel, woord, staart] of [['scripts/toetsduur.js', '--lees', ' --schrijf'], ['scripts/gewichtdrift.js', '--meting', '']])
test('de restlijst: de duur van de runners alleen na de download van hun metingen (' + doel + ')', () => {
  const scherf = (pad, naam) => job('scherf', null, ['      - run: npm test', '      - uses: actions/upload-artifact@v4', '        with:',
    '          name: ' + (naam || 'toetsduur-scherf-1'), '          path: ' + (pad || '.toetsduur')]);
  const dekking = (download, vind) => job('dekking', null, (download ? ['      - uses: actions/download-artifact@v4', '        with:',
    '          pattern: toetsduur-*', '          path: duurmetingen'] : []).concat(['      - run: |',
    '          gevonden=' + (vind === undefined ? '$(find duurmetingen -name .toetsduur -type f | sed \'s/^/' + woord + ' /\' | tr \'\\n\' \' \')' : vind),
    '          node ' + doel + ' $gevonden' + staart]));
  const uit = deelIn({ 'ci.yml': kop.concat(scherf(), dekking(true)) }).get(doel);
  assert.equal(uit.klasse, 'runner', JSON.stringify(uit));
  assert.match(uit.waarom, /toetsduur-\*/);
  assert.deepEqual(deelIn({ 'ci.yml': kop.concat(scherf(), dekking(false)) }).get(doel), { klasse: null, waarom: 'ci.yml:15 bewijst geen klasse (variabele): lokaliseerbaar' });
  /* Zonder een job die de metingen uploadt, of met een artefact van die naam dat iets anders is: geen bewijs. */
  assert.equal(deelIn({ 'ci.yml': kop.concat(dekking(true)) }).get(doel).klasse, null);
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf(), scherf('TOETSDUUR.json', 'toetsduur-register').map(r => r.replace('  scherf:', '  ander:')), dekking(true)) }).get(doel).klasse, null);
  /* Uploadt alleen de job van de rij zelf zo'n artefact, dan meet hij zichzelf en niet de runners. */
  const zelf = dekking(true).concat(['      - uses: actions/upload-artifact@v4', '        with:', '          name: toetsduur-dekking', '          path: .toetsduur']);
  assert.equal(deelIn({ 'ci.yml': kop.concat(zelf) }).get(doel).klasse, null);
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf(), zelf) }).get(doel).klasse, 'runner');
  /* Zonder de `find` die de gevonden metingen als --lees (of --meting) doorgeeft: geen bewijs. */
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf(), dekking(true, '"' + woord + ' duurmetingen/x"')) }).get(doel).klasse, null);
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf(), dekking(true, '$(find duurmetingen -name .toetsduur -type f | sed \'s/^/--ronde /\')')) }).get(doel).klasse, null);
  /* De download draagt het bewijs met zijn patroon EN zijn plek (tegenkeuring D3
     ronde 2, mutanten R7 en R8): een ander patroon naar duurmetingen, of de
     juiste download pas na de rij, bewijst niet dat de rij de runners meet. */
  const haal = patroon => ['      - uses: actions/download-artifact@v4', '        with:', '          pattern: ' + patroon, '          path: duurmetingen'];
  const rij = dekking(false);
  const metHaal = (voor, na) => rij.slice(0, 3).concat(voor || [], rij.slice(3), na || []);
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf(), metHaal(haal('toetsduur-*'))) }).get(doel).klasse, 'runner', 'de opzet');
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf(), metHaal(haal('lokaal-*'))) }).get(doel).klasse, null, 'een ander patroon');
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf(), metHaal(null, haal('toetsduur-*'))) }).get(doel).klasse, null, 'de download na de rij');
  /* En het DOEL van de download (tegenkeuring D3 ronde 2, mutant R10): naar een
     ander pad, dan vindt de `find` in duurmetingen niets van de runners. */
  const elders = ['      - uses: actions/download-artifact@v4', '        with:', '          pattern: toetsduur-*', '          path: elders'];
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf(), metHaal(elders)) }).get(doel).klasse, null, 'een download naar een ander pad');
  /* De rij zelf moet de gevonden metingen doorgeven (mutant R14): zonder
     $gevonden leest hij in dezelfde stap het gecommitte register. */
  const zonder = dekking(true).map(r => r.replace('node ' + doel + ' $gevonden' + staart, 'node ' + doel + staart));
  assert.notDeepEqual(zonder, dekking(true));
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf(), zonder) }).get(doel).klasse, null, 'de rij zonder $gevonden');
  /* Of met een eigen meting van hier in plaats van $gevonden (mutant R15). */
  const eigen = dekking(true).map(r => r.replace('node ' + doel + ' $gevonden', 'node ' + doel + ' ' + woord + ' .toetsduur'));
  assert.notDeepEqual(eigen, dekking(true));
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf(), eigen) }).get(doel).klasse, null, 'een eigen meting');
  /* Alleen een artefact waarvan de NAAM met toetsduur- begint, haalt de
     download binnen (mutant R7): een upload met toetsduur- in het midden is
     geen meting van de runners die hier binnenkomt. */
  assert.equal(deelIn({ 'ci.yml': kop.concat(scherf('.toetsduur', 'scherf-toetsduur-1'), dekking(true)) }).get(doel).klasse, null, 'toetsduur- in het midden');
});

/* WAT DE STAP VOOR DE RIJ DOET (tegenkeuring D3 ronde 3). De klasseregels
   keken naar de vorm van de rij, de omgeving van de job en runs-on, maar niet
   naar wat dezelfde stap voor de rij doet. Een toekenning, export of unset
   van de variabele die de klasse draagt, of een source of eval die dat kan,
   geeft de rij een andere waarde dan de keten: de sonde meet dan 127.0.0.1,
   outputcollect de eigen run, evidence-base zonder token. En voor de runner
   was de stap een run.includes: de find mocht in commentaar staan, in een
   echo, na de rij, of overschreven worden, en een eigen .toetsduur mocht in
   duurmetingen. In elk geval bleef de rij keten-eigen: open falen. */
test('de klasse kijkt naar wat de stap voor de rij doet', () => {
  const blok = (werkstroom, doel, rij, env, voor, als, extra) => deelIn({ [werkstroom]: kop.concat(job('j', null, (extra || []).concat(['      - run: |'],
    (voor || []).map(r => '          ' + r), ['          ' + rij, '        env:'], Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)), null, als)) })
    .get(doel).klasse;
  const LIVE = { RTG_LIVE_URL: '${{ vars.RTG_LIVE_URL }}' };
  const gevallen = [
    ['live-monitor.yml', 'scripts/sonde.js', 'node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json', LIVE, 'productie', 'RTG_LIVE_URL', LIVE_ALS],
    ['live-monitor.yml', 'scripts/publieke-tls-proef.js', 'node scripts/publieke-tls-proef.js "$RTG_LIVE_URL" --bewijs=tls-bewijs.json', LIVE, 'productie', 'RTG_LIVE_URL', LIVE_ALS],
    ['w.yml', 'scripts/outputcollect.js', 'node scripts/outputcollect.js ../c x "$CI_RUN_ID" ../uit', { CI_RUN_ID: '${{ inputs.ci_run }}' }, 'vorige-run', 'CI_RUN_ID'],
    ['w.yml', 'scripts/evidence-base.js', 'node scripts/evidence-base.js', { GITHUB_TOKEN: '${{ github.token }}' }, 'geheim', 'GITHUB_TOKEN']];
  for (const [ws, doel, rij, env, klasse, naam, als] of gevallen) {
    /* De opzet, met wat live-monitor.yml voor de sonde doet: een set, een
       andere rij die de variabele alleen doorgeeft, en een toekenning aan iets anders. */
    assert.equal(blok(ws, doel, rij, env, ['set +e', 'node scripts/publieke-tls-proef.js "$' + naam + '" --x', 'STATUS=$?', 'echo "${' + naam + '}"'], als), klasse, 'de opzet: ' + doel);
    for (const voor of [naam + '=http://127.0.0.1:3000', naam + '=', 'export ' + naam + '=1', 'unset ' + naam, 'read -r ' + naam + ' < waarde.txt',
      ': "${' + naam + ':=x}"', 'source ./waarden.sh', '. ./waarden.sh', 'eval "$(cat waarden.sh)"', 'export $(cat waarden.env)', 'declare -x "$(cat waarde.txt)"',
      'printf -v ' + naam + ' %s x', 'PATH=./nep:$PATH', 'NODE_OPTIONS="--require ./scripts/x.js"', 'IFS=,', 'node() { echo nep; }'])
      assert.equal(blok(ws, doel, rij, env, [voor], als), null, doel + ' na ' + voor);
    /* Een eerdere stap die naar $GITHUB_ENV schrijft, kan de waarde voor elke latere stap zetten. */
    assert.equal(blok(ws, doel, rij, env, null, als, ['      - run: echo "' + naam + '=1" >> "$GITHUB_ENV"']), null, doel + ' na $GITHUB_ENV');
  }
  /* De runner: de find is een toekenning aan gevonden voor de rij, buiten
     commentaar, precies zoals ci.yml, zonder latere toekenning; de rij geeft
     precies door wat ci.yml doorgeeft; en niets in de stap of tussen de
     download en de stap legt een eigen meting in duurmetingen. */
  for (const [doel, woord, staart] of [['scripts/toetsduur.js', '--lees', ' --schrijf'], ['scripts/gewichtdrift.js', '--meting', '']]) {
    const FIND = 'gevonden=$(find duurmetingen -name .toetsduur -type f | sed \'s/^/' + woord + ' /\' | tr \'\\n\' \' \')';
    const scherf = ['  scherf:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/upload-artifact@v4', '        with:', '          name: toetsduur-scherf-1', '          path: .toetsduur'];
    const haal = ['      - uses: actions/download-artifact@v4', '        with:', '          pattern: toetsduur-*', '          path: duurmetingen'];
    const ROW = 'node ' + doel + ' $gevonden' + staart;
    const duur = (regels, tussen) => deelIn({ 'ci.yml': kop.concat(scherf, ['  dekking:', '    runs-on: ubuntu-latest', '    steps:'], haal, tussen || [], ['      - run: |'],
      regels.map(r => '          ' + r)) }).get(doel).klasse;
    /* Zoals ci.yml: een stap ertussen die duurmetingen alleen leest. */
    const leest = ['      - run: |', '          rondes=$(find duurmetingen -name .toetsduur -type f | sed \'s/^/--ronde /\' | tr \'\\n\' \' \')',
      '          node scripts/veranderbereik.js $rondes --vastleggen'];
    assert.equal(duur(['set -o pipefail', FIND, 'test -n "$gevonden"', ROW], leest), 'runner', 'de opzet: ' + doel);
    for (const [naam, regels, tussen] of [
      ['de find in commentaar', ['# ' + FIND, 'gevonden="' + woord + ' eigen/.toetsduur"', ROW]],
      ['de find en daarna een andere waarde', [FIND, 'gevonden="' + woord + ' eigen/.toetsduur"', ROW]],
      ['de find in een echo', ['echo "' + FIND.replace(/"/g, '') + '"', 'gevonden="' + woord + ' eigen/.toetsduur"', ROW]],
      ['de find na de rij', ['gevonden="' + woord + ' eigen/.toetsduur"', ROW, FIND]],
      ['de find met een eigen meting erbij', [FIND.replace(" | tr '\\n' ' ')", "; echo " + woord + " .toetsduur)"), ROW]],
      ['een eigen meting in duurmetingen in de stap', ['mkdir -p duurmetingen/x && cp .toetsduur duurmetingen/x/.toetsduur', FIND, ROW]],
      ['een eigen meting erbij in de rij', [FIND, 'node ' + doel + ' $gevonden ' + woord + ' .toetsduur' + staart]],
      ['een eigen meting in duurmetingen in een stap ertussen', [FIND, ROW], ['      - run: cp .toetsduur duurmetingen/x/.toetsduur']],
      /* Een find die duurmetingen niet alleen leest (naherstel 1): alleen de vorm van ci.yml telt als lezen. */
      ['een find die kopieert, in een stap ertussen', [FIND, ROW], ['      - run: find duurmetingen -type d -exec cp .toetsduur {} \\;']],
      ['een find die wist, in een stap ertussen', [FIND, ROW], ['      - run: find duurmetingen -name .toetsduur -delete']],
      ['een tweede download naar duurmetingen', [FIND, ROW], ['      - uses: actions/download-artifact@v4', '        with:', '          pattern: lokaal-*', '          path: duurmetingen']]])
      assert.equal(duur(regels, tussen), null, doel + ': ' + naam);
  }
});

/* ELKE GRENDEL VAN WAT DE STAP VOOR DE RIJ ZET, MET EEN TOETS (naherstel 1,
   tegenkeuring). De toets hierboven loopt over de klassen met een naam in de
   omgeving; voor het platform (geen naam) droeg alleen de algemene stapZet in
   rijBewijs, en daar zakte geen toets op. Ook zakte geen toets als een woord
   uit ZETTER of een naam uit LAAD verdween, of als een toekenning aan het
   geheim alleen in de geheimregel werd gezien. Daarom elk woord en elke naam
   met de hand: wie er een weghaalt, laat hier een toets zakken. */
test('wat de stap voor de rij zet: elk woord dat iets zet of uitvoert, en elke naam die bepaalt wat er laadt', () => {
  const blok = (doel, rij, voor, runsOn, env, tussen) => deelIn({ 'w.yml': kop.concat(job('j', runsOn, (tussen || []).concat(['      - run: |'],
    voor.map(v => '          ' + v), ['          ' + rij], env ? ['        env:'].concat(Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)) : []))) })
    .get(doel).klasse;
  const TOK = { GITHUB_TOKEN: '${{ github.token }}' };
  const platform = (voor, env) => blok('scripts/native-rehearsal.js', 'node scripts/native-rehearsal.js .release/native/candidate.rtgp', voor, 'macos-15', env);
  const geheim = (voor, rij) => blok('scripts/evidence-base.js', rij || 'node scripts/evidence-base.js', voor, null, TOK);
  assert.equal(platform([]), 'platform', 'de opzet: platform');
  assert.equal(geheim([]), 'geheim', 'de opzet: geheim');
  assert.equal(platform(['STATUS=0', 'echo klaar > klaar.txt']), 'platform', 'een gewone toekenning en een gewone omleiding');
  const zetters = {
    export: 'export "$(cat waarde.txt)"', declare: 'declare -x "$(cat waarde.txt)"', typeset: 'typeset -x "$(cat waarde.txt)"',
    readonly: 'readonly "$(cat waarde.txt)"', local: 'local "$(cat waarde.txt)"', unset: 'unset "$(cat naam.txt)"', read: 'read -r "$(cat naam.txt)" < waarde.txt',
    readarray: 'readarray -t "$(cat naam.txt)" < waarde.txt', mapfile: 'mapfile -t "$(cat naam.txt)" < waarde.txt', let: 'let "$(cat waarde.txt)"',
    getopts: 'getopts a "$(cat naam.txt)"', eval: 'eval "$(cat waarden.sh)"', source: 'source ./waarden.sh', '.': '. ./waarden.sh',
    alias: 'alias node=./nep.sh', function: 'function node { echo nep; }', trap: 'trap "$(cat x.sh)" DEBUG' };
  for (const [woord, voor] of Object.entries(zetters)) {
    assert.equal(platform([voor]), null, 'platform na ' + woord);
    assert.equal(geheim([voor]), null, 'geheim na ' + woord);
  }
  for (const voor of ['printf -v PATH %s "./nep:$PATH"', 'printf -v X %s "$(cat waarde.txt)"', 'node() { echo nep; }', 'PATH=./nep:$PATH', 'export PATH=./nep:$PATH',
    'NODE_OPTIONS=--require=./nep.js']) {
    assert.equal(platform([voor]), null, 'platform na ' + voor);
    assert.equal(geheim([voor]), null, 'geheim na ' + voor);
  }
  /* Een toekenning aan het geheim, ook als de opdracht een ander geheim noemt. */
  for (const voor of ['GITHUB_TOKEN=', 'GITHUB_TOKEN=x'])
    assert.equal(geheim([voor], 'node scripts/evidence-base.js --x=${{ secrets.ANDERS }}'), null, 'geheim met een ander geheim in de opdracht, na ' + voor);
  /* Een voorbeeld van elk alternatief van LAAD: voor de rij, op de stap van de rij, en in een tussenstap voor de erfregel. */
  for (const naam of ['PATH', 'IFS', 'ENV', 'BASH_ENV', 'CDPATH', 'GLOBIGNORE', 'SHELLOPTS', 'BASHOPTS', 'HOME', 'NODE_PATH', 'LD_PRELOAD', 'DYLD_INSERT_LIBRARIES',
    'npm_config_userconfig', 'NPM_CONFIG_USERCONFIG']) {
    assert.equal(platform([naam + '=./nep']), null, 'platform na ' + naam);
    assert.equal(platform([], { [naam]: './nep' }), null, 'platform met ' + naam + ' op de stap');
    assert.equal(geheim([naam + '=./nep']), null, 'geheim na ' + naam);
    assert.equal(lezer(null, null, null, ['      - run: ' + naam + '=./nep echo klaar']).klasse, null, 'de erfregel na ' + naam);
  }
  assert.equal(lezer(null, null, null, ['      - run: STATUS=0 echo klaar']).klasse, 'vorige-run', 'de erfregel na een gewone naam');
});

/* EEN SOM ZET EEN NAAM DIE ER NIET STAAT (naherstel 2, tegenkeuring, code).
   zetIets zag alleen namen die letterlijk in de opdracht staan. Een som op een
   opgebouwde naam zet de variabele die de klasse draagt zonder hem te noemen:
   y=RTG; y=${y}_LIVE_URL; : $(( $y = 1 )). En een som leest een waarde als
   uitdrukking: met y=RTG; y=${y}_LIVE_URL=1 zet (( y )), [[ y -eq 1 ]], $[y],
   ${x:y}, ${a[y]}, a[y]=1 en [ -v a[y] ] de naam ook. De sonde bleef zo
   productie en evidence-base geheim: open falen, latent. */
test('wat de stap voor de rij zet: een som op een opgebouwde naam of op een waarde', () => {
  const blok = (ws, doel, rij, env, voor, als) => deelIn({ [ws]: kop.concat(job('j', null, ['      - run: |'].concat(voor.map(r => '          ' + r),
    ['          ' + rij, '        env:'], Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)), null, als)) }).get(doel).klasse;
  const gevallen = [
    ['live-monitor.yml', 'scripts/sonde.js', 'node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json', { RTG_LIVE_URL: '${{ vars.RTG_LIVE_URL }}' }, 'productie', 'RTG_LIVE_URL', LIVE_ALS],
    ['w.yml', 'scripts/outputcollect.js', 'node scripts/outputcollect.js ../c x "$CI_RUN_ID" ../uit', { CI_RUN_ID: '${{ inputs.ci_run }}' }, 'vorige-run', 'CI_RUN_ID'],
    ['w.yml', 'scripts/evidence-base.js', 'node scripts/evidence-base.js', { GITHUB_TOKEN: '${{ github.token }}' }, 'geheim', 'GITHUB_TOKEN']];
  for (const [ws, doel, rij, env, klasse, naam, als] of gevallen) {
    const naar = ['y=' + naam.slice(0, 3), 'y=${y}' + naam.slice(3)], som = ['y=' + naam.slice(0, 3), 'y=${y}' + naam.slice(3) + '=1'];
    assert.equal(blok(ws, doel, rij, env, naar.concat('echo "$y"'), als), klasse, 'de opzet: ' + doel);
    for (const voor of [naar.concat(': $(( $y = 1 ))'), naar.concat('(( $y = 1 ))'), naar.concat('(( $y++ ))'), som.concat('(( y ))'), som.concat('[[ y -eq 1 ]]'),
      som.concat('echo $[y]'), som.concat('x=1', 'echo ${x:y}'), som.concat('echo ${a[y]}'), som.concat('a[y]=1'), som.concat('[ -v a[y] ]'), som.concat('test -v a[y]'),
      /* Een benoemde fd met een index (tegenkeuring aanval 3, code): bash rekent de index uit. */
      som.concat(': {a[y]}>/dev/null'), som.concat('echo x {a[y]}>/dev/null'), som.concat('exec {a[y]}<&0')])
      assert.equal(blok(ws, doel, rij, env, voor, als), null, doel + ' na ' + voor.join(' / '));
  }
});

/* EEN #-REGEL IN EEN TEKST IS GEEN COMMENTAAR (tegenkeuring aanval 3, code).
   Voor de grendels hier lazen, viel elke regel weg die na trim met # begon,
   ook binnen een "..." die over regels loopt; bash voert die regel uit. Zo
   bleef de sonde productie, evidence-base geheim, de triage erfde, en INVOER
   hield zijn klasse terwijl de stap de waarde of het bestand hier maakt: open
   falen, latent. En ook zonder die strip las W.opdrachtenUit niet wat bash
   uitvoert: een apostrof in commentaar, \' of & bij het splitsen, en elke <<
   als heredoc (ook <<< en tussen aanhalingstekens) verborgen een toekenning
   achter een onschuldige opdracht, en de tekst van een heredoc voor een
   builtin rekent in de schil zelf. Elke vorm hier zet in bash echt de waarde
   (nagegaan met bash 5.2). */
test('een #-regel in een tekst, en wat de lezer van de stap anders leest dan bash, bewijst niets', () => {
  const sonde = voor => deelIn({ 'live-monitor.yml': kop.concat(job('sonde', null, ['      - run: |'].concat(voor.map(r => '          ' + r),
    ['          node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json', '        env:', '          RTG_LIVE_URL: ${{ vars.RTG_LIVE_URL }}']), null, LIVE_ALS)) })
    .get('scripts/sonde.js').klasse;
  const geheim = voor => deelIn({ 'w.yml': kop.concat(job('b', null, ['      - run: |'].concat(voor.map(r => '          ' + r),
    ['          node scripts/evidence-base.js', '        env:', '          GITHUB_TOKEN: ${{ github.token }}']))) }).get('scripts/evidence-base.js').klasse;
  assert.equal(sonde([]), 'productie', 'de opzet: de sonde');
  assert.equal(geheim([]), 'geheim', 'de opzet: evidence-base');
  /* Wat bash als commentaar of als tekst leest, laat de klasse staan. */
  for (const stil of [['# RTG_LIVE_URL=http://127.0.0.1:3000'], ['echo "a" # opmerking'], ['echo "a,', 'b"'], ['set +e', 'STATUS=$?']])
    assert.equal(sonde(stil), 'productie', 'de sonde na ' + stil.join(' / '));
  const PQ = 'p=RTG_LIVE; q=_URL', D = 'declare "${p}${q}=http://127.0.0.1:3000"';
  for (const voor of [
    ['echo "', '#" ; RTG_LIVE_URL=http://127.0.0.1:3000 ; echo "', '"'], ['echo "', '#" ; export RTG_LIVE_URL=http://127.0.0.1:3000 ; echo "', '"'],
    ["echo hi # '", PQ + '; ' + D, "echo hi # '"], [PQ, "echo \\' ; " + D + " ; echo \\'"], [PQ, 'true & ' + D],
    ["echo '<<true'", 'RTG_LIVE_URL=http://127.0.0.1:3000', 'true'], ['cat <<< true', 'RTG_LIVE_URL=http://127.0.0.1:3000', 'true'],
    [': <<EOF', '$(( RTG_LIVE_URL = 3 ))', 'EOF']])
    assert.equal(sonde(voor), null, 'de sonde na ' + voor.join(' / '));
  assert.equal(geheim(['echo "', '#" ; unset GITHUB_TOKEN ; echo "', '"']), null, 'evidence-base na een verborgen unset');
  /* De erfregel: tussen producent en lezer, in de stap van de producent na hem, en in de stap van de lezer voor hem. */
  const VORM = ['echo "', '# $(tar -xf oud.tar)', '"'];
  assert.equal(lezer(null, null, null, ['      - run: |'].concat(VORM.map(r => '          ' + r))).klasse, null, 'de erfregel: een tussenstap');
  assert.equal(lezer(null, VORM).klasse, null, 'de erfregel: in de stap van de producent');
  assert.equal(lezer(null, null, null, null, VORM).klasse, null, 'de erfregel: in de stap van de lezer');
  assert.equal(lezer(null, null, null, ['      - run: |', '          echo "', '          # $(cp oud.json lijst.json)', '          "']).klasse, null, 'de erfregel: een cp die de naam noemt');
  /* INVOER: tussen build en verify, in de stap van de verify, en tussen build en upload. */
  const doel = 'scripts/native-release.js', BOUW = 'node ' + doel + ' build .release/native';
  const VERIFY = 'node ' + doel + ' verify .release/native/candidate.rtgp "$GITHUB_SHA"';
  const CP = ['echo "', '# $(cp test/fixtures/candidate.rtgp .release/native/candidate.rtgp)', '"'];
  const blok = rs => ['      - run: |'].concat(rs.map(r => '          ' + r));
  const mac = stappen => deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stappen)) }).get(doel).klasse;
  assert.equal(mac(stap(BOUW).concat(stap(VERIFY))), 'platform', 'de opzet: INVOER');
  assert.equal(mac(stap(BOUW).concat(blok(CP), stap(VERIFY))), null, 'INVOER: tussen build en verify');
  assert.equal(mac(stap(BOUW).concat(blok(CP.concat(VERIFY)))), null, 'INVOER: in de stap van de verify');
  const haal = (actie, w) => ['      - uses: ' + actie, '        with:'].concat(Object.entries(w).map(([k, v]) => '          ' + k + ': ' + v));
  const terug = job('rollback', 'macos-15', haal('actions/download-artifact@v4', { name: 'native-candidate-${{ inputs.candidate_commit }}',
    path: '.release/rollback-input/candidate', 'run-id': '${{ inputs.candidate_run }}' })
    .concat(stap('node ' + doel + ' verify .release/rollback-input/candidate/candidate.rtgp "$CANDIDATE_SHA"')));
  const upload = haal('actions/upload-artifact@v4', { name: 'native-candidate-${{ github.sha }}', path: '.release/native/' });
  const twee = bouw => deelIn({ 'w.yml': kop.concat(job('native', 'macos-15', bouw), terug) }).get(doel).klasse;
  assert.equal(twee(stap(BOUW).concat(upload)), 'platform', 'de opzet: INVOER met een download');
  assert.equal(twee(stap(BOUW).concat(blok(CP), upload)), null, 'INVOER: tussen build en upload');
});

/* WAT DE LEZER VAN DE STAP NIET KENT, HEEFT ELK ZIJN FIXTURE (naherstel 1 van
   de maat, tegenkeuring, code). De lezer zegt null bij een backtick, case,
   $'...', een aanhalingsteken in ${ } en een regel die de begrenzer van een
   heredoc pas na trim noemt, maar geen toets kende die vormen: haalde je een
   van die grendels weg (mutanten S7, S12, S14, S9 en S10, en S20 die de
   begrenzer na trim zoekt), dan bleef alles groen en hield het doel zijn
   klasse. In elke vorm hieronder leest W.opdrachtenUit hetzelfde als de lezer
   zonder die grendel, dus de eindvergelijking vangt het niet, en voert bash
   5.2 de toekenning uit voor de rij (nagegaan met -eo pipefail: nep.js laadt,
   of de nep-node start). Equivalent bleken: een tweede heredoc op een regel en
   een heredoc in ( ) (S13, S13b en S25 vangen elkaar, met de telling van <<),
   << in een tekst of commentaar (S18: dan leest W.opdrachtenUit een heredoc en
   de lezer niet), een regel die de begrenzer pas na trim noemt in een andere
   vorm dan hieronder (S19: dan stopt W.opdrachtenUit eerder en leest hij meer
   opdrachten), een open tekst aan het eind (S21: voor de rij neemt hij de rij
   mee, na de rij raakt hij niet wat ervoor staat), woord na < of > en na
   ; & | in $( ) of aan het begin van een regel daarin (S23, S24: de lezer ziet
   daar hooguit meer opdrachten dan bash, en $( ) is een subschil), een )
   bovenaan (S26: die staat alleen in case) en woord in "..." (S27: daar al
   onwaar). */
test('wat de lezer van de stap niet kent, bewijst niets: een backtick, case, $\'...\', een aanhalingsteken in ${ } en een begrenzer na trim', () => {
  const blok = (ws, doel, rij, env, voor, runsOn, als) => deelIn({ [ws]: kop.concat(job('j', runsOn, ['      - run: |'].concat(voor.map(r => '          ' + r),
    ['          ' + rij], env ? ['        env:'].concat(Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)) : []), null, als)) }).get(doel).klasse;
  const gevallen = [
    ['live-monitor.yml', 'scripts/sonde.js', 'node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json', { RTG_LIVE_URL: '${{ vars.RTG_LIVE_URL }}' }, null, LIVE_ALS, 'productie'],
    ['w.yml', 'scripts/native-rehearsal.js', 'node scripts/native-rehearsal.js .release/native/candidate.rtgp', null, 'macos-15', null, 'platform'],
    ['w.yml', 'scripts/evidence-base.js', 'node scripts/evidence-base.js', { GITHUB_TOKEN: '${{ github.token }}' }, null, null, 'geheim'],
    ['w.yml', 'scripts/outputcollect.js', 'node scripts/outputcollect.js ../c x "$CI_RUN_ID" ../uit', { CI_RUN_ID: '${{ inputs.ci_run }}' }, null, null, 'vorige-run']];
  const vormen = zet => ({
    backtick: ['echo `echo "`', zet, 'echo `"`'],
    case: ['case x in x) ' + zet + ' ;; esac'],
    'een $\'...\' met \\\'': ["echo $'a\\'b' X ; " + zet + " ; echo $'c\\'d' \\'"],
    'een apostrof in ${ }': ['echo "${x:-\'}"\'}" ; ' + zet + " ; echo \\'"],
    'een begrenzer na trim': ["cat <<'EOF'", '  EOF', "'", 'EOF', zet, "echo \\'"] });
  for (const [ws, doel, rij, env, runsOn, als, klasse] of gevallen) {
    assert.equal(blok(ws, doel, rij, env, [], runsOn, als), klasse, 'de opzet: ' + doel);
    for (const zet of ['export NODE_OPTIONS=--require=./nep.js', 'PATH=./nep:$PATH'])
      for (const [naam, voor] of Object.entries(vormen(zet)))
        assert.equal(blok(ws, doel, rij, env, voor, runsOn, als), null, doel + ' na ' + naam + ': ' + voor.join(' / '));
  }
});

/* EEN LUS, SELECT EN TEST -a OF -o (tegenkeuring aanval 3, code). Drie
   mutanten bleven leven: K6g (de laatste naamtoets van zetIets uit) en N-K12,
   N-K13 en N-K14 (ALS_NAAM zonder -a en -o, of elk woord met een - ervoor als
   operand). Alleen die naamtoets vangt for en select over de naam, en zonder
   -a en -o leest test de volgende waarde als naam met een index, die als som
   de naam zet: met x=-v zet [ X -a "$x" 'a[n]' ] in bash 5.2 RTG_LIVE_URL op
   3000. Geen toets kende die vormen. */
test('wat de stap voor de rij zet: for, select en wait over de naam, en test -a of -o voor een naam als waarde', () => {
  const blok = (ws, doel, rij, env, voor, als) => deelIn({ [ws]: kop.concat(job('j', null, ['      - run: |'].concat(voor.map(r => '          ' + r),
    ['          ' + rij, '        env:'], Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)), null, als)) }).get(doel).klasse;
  const gevallen = [
    ['live-monitor.yml', 'scripts/sonde.js', 'node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json', { RTG_LIVE_URL: '${{ vars.RTG_LIVE_URL }}' }, 'productie', 'RTG_LIVE_URL', LIVE_ALS],
    ['w.yml', 'scripts/outputcollect.js', 'node scripts/outputcollect.js ../c x "$CI_RUN_ID" ../uit', { CI_RUN_ID: '${{ inputs.ci_run }}' }, 'vorige-run', 'CI_RUN_ID'],
    ['w.yml', 'scripts/evidence-base.js', 'node scripts/evidence-base.js', { GITHUB_TOKEN: '${{ github.token }}' }, 'geheim', 'GITHUB_TOKEN']];
  for (const [ws, doel, rij, env, klasse, naam, als] of gevallen) {
    const n = 'p=' + naam.slice(0, 3) + '; q=' + naam.slice(3) + '; n="${p}${q}=3000"';
    assert.equal(blok(ws, doel, rij, env, [n, 'x=-n; [ X = "$x" ] || true', 'test -n "$x"'], als), klasse, 'de opzet: ' + doel);
    for (const voor of [['for ' + naam + ' in http://127.0.0.1:3000; do :; done'], ['select ' + naam + ' in x; do break; done < keuze.txt'],
      ['wait -p ' + naam], [n, 'x=-v; [ X -a "$x" \'a[n]\' ] || true'], [n, 'x=-v; [ \'\' -o "$x" \'a[n]\' ] || true'], [n, 'x=-v; test X -a "$x" \'a[n]\' || true']])
      assert.equal(blok(ws, doel, rij, env, voor, als), null, doel + ' na ' + voor.join(' / '));
  }
});

/* EEN OMHULSEL, EEN MAP, DE HASHTABEL EN EEN OMLEIDING VOORAAN (tegenkeuring
   aanval 3, code). zetIets keek naar het eerste programmawoord, en dat was
   hier command, builtin, time, hash, enable, cd, pushd, popd, wait, exec of
   een omleiding. Bash draait in command export NODE_OPTIONS=--require=./nep.js
   de export in deze schil, hash -p ./nep node laat node ./nep zijn, cd elders
   laat node scripts/... een ander script laden, en time declare of
   >/dev/null declare zet de naam. De sonde bleef productie en native-rehearsal
   platform: open falen, latent. */
test('wat de stap voor de rij zet: een omhulsel, een map, de hashtabel en een omleiding vooraan', () => {
  const blok = (ws, doel, rij, voor, runsOn, env, als) => deelIn({ [ws]: kop.concat(job('j', runsOn, ['      - run: |'].concat(voor.map(v => '          ' + v),
    ['          ' + rij], env ? ['        env:'].concat(Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)) : []), null, als)) }).get(doel).klasse;
  const sonde = voor => blok('live-monitor.yml', 'scripts/sonde.js', 'node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json', voor, null,
    { RTG_LIVE_URL: '${{ vars.RTG_LIVE_URL }}' }, LIVE_ALS);
  const platform = voor => blok('w.yml', 'scripts/native-rehearsal.js', 'node scripts/native-rehearsal.js .release/native/candidate.rtgp', voor, 'macos-15');
  assert.equal(sonde([]), 'productie', 'de opzet: de sonde');
  assert.equal(platform([]), 'platform', 'de opzet: platform');
  assert.equal(sonde(['echo klaar > klaar.txt', 'STATUS=0']), 'productie', 'een omleiding achteraan en een gewone toekenning');
  const PQ = 'p=RTG_LIVE; q=_URL';
  for (const voor of [['command export NODE_OPTIONS=--require=./nep.js'], ['builtin export NODE_OPTIONS=--require=./nep.js'],
    ['command declare -x NODE_OPTIONS=--require=./nep.js'], ['hash -p ./nep node'], ['enable -f ./nep.so node'], ['cd elders'], ['pushd elders'], ['popd'],
    [PQ, 'wait -p "${p}${q}"'], ['exec node scripts/nep.js'], ['coproc node scripts/nep.js'], ['shopt -s expand_aliases'], ['fc -s'],
    [PQ, 'time declare -x "${p}${q}=http://127.0.0.1:3000"'], [PQ, '>/dev/null declare -x "${p}${q}=http://127.0.0.1:3000"'],
    [PQ, '2> /dev/null declare -x "${p}${q}=http://127.0.0.1:3000"']]) {
    assert.equal(sonde(voor), null, 'de sonde na ' + voor.join(' / '));
    assert.equal(platform(voor), null, 'platform na ' + voor.join(' / '));
  }
});

/* WAT VOOR DE RIJ STAAT, STAAT OP EEN TOEGESTANE LIJST (naherstel 1 van de
   maat, tegenkeuring, code). zetIets is een weigerlijst, en op deze vormen
   hield een doel zijn klasse terwijl bash 5.2 iets laadt of de rij overslaat:
   een functie na een sleutelwoord of {, een lus over een naam die bepaalt wat
   er laadt (ook met set -a), sed -i op het script van de rij en exit 0. Een
   ander programma voor de rij (node, npm ci) en set met een optie die
   verandert hoe de schil de rij leest (-a, -k, -f, --), bewijzen ook niets.
   Wat in de werkstromen voor een keten-eigen rij staat (set -o pipefail,
   set +e, test -n), en een gewone toekenning of echo, laten de klasse staan. */
test('wat voor de rij staat, moet onschuldig zijn: een functie na een sleutelwoord, een lus over wat laadt, sed -i, exit en een ander programma', () => {
  const blok = (ws, doel, rij, env, voor, runsOn, als) => deelIn({ [ws]: kop.concat(job('j', runsOn, ['      - run: |'].concat(voor.map(r => '          ' + r),
    ['          ' + rij], env ? ['        env:'].concat(Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)) : []), null, als)) }).get(doel).klasse;
  const gevallen = [
    ['live-monitor.yml', 'scripts/sonde.js', 'node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json', { RTG_LIVE_URL: '${{ vars.RTG_LIVE_URL }}' }, null, LIVE_ALS, 'productie'],
    ['w.yml', 'scripts/native-rehearsal.js', 'node scripts/native-rehearsal.js .release/native/candidate.rtgp', null, 'macos-15', null, 'platform'],
    ['w.yml', 'scripts/evidence-base.js', 'node scripts/evidence-base.js', { GITHUB_TOKEN: '${{ github.token }}' }, null, null, 'geheim'],
    ['w.yml', 'scripts/outputcollect.js', 'node scripts/outputcollect.js ../c x "$CI_RUN_ID" ../uit', { CI_RUN_ID: '${{ inputs.ci_run }}' }, null, null, 'vorige-run']];
  for (const [ws, doel, rij, env, runsOn, als, klasse] of gevallen) {
    assert.equal(blok(ws, doel, rij, env, [], runsOn, als), klasse, 'de opzet: ' + doel);
    assert.equal(blok(ws, doel, rij, env, ['set -o pipefail', 'set +e', 'set -euo pipefail', 'STATUS=0', 'echo klaar > klaar.txt', 'test -n "$STATUS"', 'true', ':'],
      runsOn, als), klasse, 'onschuldig voor ' + doel);
    for (const voor of [['{ node() { echo nep; }; }'], ['if node() { echo nep; }; then :; fi'], ['while node() { echo nep; }; do break; done'],
      ['for PATH in "./nep:$PATH"; do :; done'], ['set -a', 'for NODE_OPTIONS in --require=./nep.js; do :; done'], ['for HOME in ./nep; do :; done'],
      ['sed -i s/a/b/ ' + doel], ['exit 0'], ['if true; then exit 0; fi'], ['node scripts/nep.js'], ['npm ci'], ['set -a'], ['set -k'], ['set -f'], ['set -- x'], ['set - x'],
      ['set -o posix'], ['node scripts/check.js "$(cat x)"'], ['node scripts/check.js > ' + doel], ['node --require ./nep.js scripts/check.js'],
      ['node scripts/../scripts/check.js'],
      /* Naherstel 2 van de maat, tegenkeuring, code: een bestaand script buiten
         scripts/ (mutant VV1, zonder `scripts/` in het patroon) en een pad onder
         scripts/ zonder extensie, een map (VV2). Beide bestaan, en beide
         bewezen dan de klasse; de grens is een script van deze boom onder
         scripts/. */
      ['node test/startpagina.test.js'], ['node scripts/lib']])
      assert.equal(blok(ws, doel, rij, env, voor, runsOn, als), null, doel + ' na ' + voor.join(' / '));
    /* Een andere rij van de keten: een script van deze boom, met onschuldige argumenten. */
    assert.equal(blok(ws, doel, rij, env, ['node scripts/check.js "$STATUS" --x > uit.txt', 'STATUS=$?'], runsOn, als), klasse, 'een script van deze boom voor ' + doel);
  }
  /* In een eigen werkmap is scripts/ een andere map: dan bewijst ook een script van deze boom niets. */
  const elders = voor => deelIn({ 'live-monitor.yml': kop.concat(job('j', null, ['      - run: |'].concat(voor.map(v => '          ' + v),
    ['          node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json', '        env:', '          RTG_LIVE_URL: ${{ vars.RTG_LIVE_URL }}',
      '        working-directory: ${{ github.workspace }}/elders']), null, LIVE_ALS)) }).get('scripts/sonde.js').klasse;
  assert.equal(elders(['STATUS=0']), 'productie', 'de opzet: de sonde in een eigen werkmap');
  assert.equal(elders(['node scripts/check.js']), null, 'een script in een eigen werkmap');
});

/* EEN ANDERE VORM IN DE SLOTSUITE VERANDERT DE AARD NIET (tegenkeuring D3
   ronde 2). Hier haalde een andere vorm in de Slotsuite een doel met een
   bewezen klasse uit keten-eigen, maar alleen als een stap van de Slotsuite
   hem draaide: test/sonde-bewaking.test.js draait de sonde in de testlaag van
   de Slotsuite tegen een lokale server, en dat zag de regel niet. D3 noemt een
   trigger: een rij van de keten die hier draait. Een ander experiment hier
   (BEWIJSMACHINE.md par. 6a) laat de klasse uit de rijen staan, en het doel
   zegt het; zonder bewezen klasse blijft het lokaliseerbaar. */
test('een andere vorm in de Slotsuite laat een bewezen klasse staan en zegt het, en maakt niets keten-eigen', () => {
  const doel = 'scripts/sonde.js';
  const yml = { 'live-monitor.yml': kop.concat(live('${{ vars.RTG_LIVE_URL }}')) };
  const inSlotsuite = ds => ds.map(d => (d.doel === doel ? Object.assign({}, d, { slotsuite: true }) : d));
  const zonder = deelIn(yml).get(doel);
  assert.equal(zonder.klasse, 'productie');
  assert.equal(zonder.andereVorm, undefined);
  const met = deelIn(yml, null, inSlotsuite).get(doel);
  assert.equal(met.klasse, 'productie', JSON.stringify(met));
  assert.deepEqual(met.rijen, zonder.rijen);
  assert.equal(met.waarom, zonder.waarom);
  assert.match(met.andereVorm, /^de Slotsuite draait het doel hier in een andere vorm: een ander experiment \(BEWIJSMACHINE\.md par\. 6a\)/);
  /* Zonder bewezen klasse: lokaliseerbaar, met de Slotsuite als reden. */
  assert.deepEqual(deelIn({ 'live-monitor.yml': kop.concat(live('${{ inputs.url }}')) }, null, inSlotsuite).get(doel),
    { klasse: null, waarom: 'de Slotsuite draait het doel hier, in een andere vorm dan de keten' });
  /* Een rij die hier draait, blijft het doel terughalen, ook met de Slotsuite erbij. */
  const hier = kop.concat(live('${{ vars.RTG_LIVE_URL }}'), job('hier', null, stap('node ' + doel + ' http://127.0.0.1:3000')));
  assert.deepEqual(deelIn({ 'live-monitor.yml': hier }, null, inSlotsuite).get(doel), { klasse: null, waarom: 'live-monitor.yml:15 draait hier' });
});

test('zonder rij in de keten, of in de Slotsuite in een andere vorm, bewijst een doel niets', () => {
  const uit = K.deel([{ doel: 'a', rijen: [] }, { doel: 'b', slotsuite: true, rijen: [{ stand: 'niet-lokaal', gat: {} }] }, { doel: 'c', lokaal: true, rijen: [] }]);
  assert.deepEqual([...uit], [
    ['a', { klasse: null, waarom: 'geen rij in de keten om een klasse uit te bewijzen' }],
    ['b', { klasse: null, waarom: 'de Slotsuite draait het doel hier, in een andere vorm dan de keten' }],
    ['c', { klasse: null, waarom: 'het doel draait hier' }]
  ]);
});

/* ACHT DICHTE GRENDELS ZONDER FIXTURE IN HUN VORM (naherstel 2, tegenkeuring,
   code). Haalde je er een weg (mutanten K4b, K6b, K6m, KM6, KM10, KI5, KI9 en
   KO5), dan bleef alles groen en hield een doel een keten-eigen klasse: open
   falen. Een deel van de toetsen gebruikte working-directory: elders, en dat
   verlegt het doel naar elders/scripts/...; dan bereikt de fixture de grendel
   niet. Met ${{ github.workspace }}/elders blijft het doel staan. Per grendel
   hier de vorm die hem raakt, en eerst de opzet die zijn klasse houdt. */
test('elke dichte grendel heeft een fixture in de vorm die hem raakt', () => {
  const WERKMAP = '${{ github.workspace }}/elders';
  /* K4b: een open apostrof in commentaar. opdrachtenUit voegt de regels samen; bash leest commentaar en voert tar uit. */
  assert.equal(lezer(null, null, null, ['      - run: |', "          echo x # it's", '          tar -xf oud.tar']).klasse, null, 'K4b: een apostrof in commentaar');
  /* K6b: een rij die niet terug te vinden is, na een toekenning aan de naam. De regel `# b"` hoort bij de string,
     maar voorDeRij haalt hem als commentaar weg, en dan sluit de string pas na de rij (dicht falen). */
  const sonde = (voor, env) => deelIn({ 'live-monitor.yml': kop.concat(job('sonde', null, ['      - run: |'].concat(voor.map(r => '          ' + r),
    ['          node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json', '        env:', '          RTG_LIVE_URL: ${{ vars.RTG_LIVE_URL }}'], env || []), null, LIVE_ALS)) })
    .get('scripts/sonde.js').klasse;
  assert.equal(sonde([]), 'productie', 'de opzet: de sonde');
  assert.equal(sonde(['echo "a,', '# b"']), null, 'K6b: ook zonder toekenning, want de rij is niet terug te vinden');
  assert.equal(sonde(['RTG_LIVE_URL=http://127.0.0.1:3000', 'echo "a,', '# b"']), null, 'K6b: de rij is niet terug te vinden');
  /* KO5: een omgeving die een expressie is, op de werkstroom of op de job, naast het adres op de stap. */
  const sondeOmg = (wsEnv, jobEnv) => deelIn({ 'live-monitor.yml': ['on:', '  push:'].concat(wsEnv ? ['env: ' + wsEnv] : [], ['jobs:', '  sonde:',
    '    runs-on: ubuntu-latest', '    if: ' + LIVE_ALS], jobEnv ? ['    env: ' + jobEnv] : [], ['    steps:', '      - run: node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json',
    '        env:', '          RTG_LIVE_URL: ${{ vars.RTG_LIVE_URL }}']) }).get('scripts/sonde.js').klasse;
  assert.equal(sondeOmg(), 'productie', 'de opzet: de sonde met de omgeving op de stap');
  assert.equal(sondeOmg('${{ fromJSON(inputs.omgeving) }}'), null, 'KO5: een expressie als omgeving van de werkstroom');
  assert.equal(sondeOmg(null, '${{ fromJSON(inputs.omgeving) }}'), null, 'KO5: een expressie als omgeving van de job');
  /* K6m: de rij van de runner in een eigen werkmap, op de stap of in de standaard van de job. */
  const FIND = 'gevonden=$(find duurmetingen -name .toetsduur -type f | sed \'s/^/--lees /\' | tr \'\\n\' \' \')';
  const scherf = ['  scherf:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/upload-artifact@v4', '        with:', '          name: toetsduur-scherf-1', '          path: .toetsduur'];
  const duur = (stapExtra, jobExtra) => deelIn({ 'ci.yml': kop.concat(scherf, ['  dekking:', '    runs-on: ubuntu-latest'], jobExtra || [], ['    steps:',
    '      - uses: actions/download-artifact@v4', '        with:', '          pattern: toetsduur-*', '          path: duurmetingen', '      - run: |', '          set -o pipefail',
    '          ' + FIND, '          test -n "$gevonden"', '          node scripts/toetsduur.js $gevonden --schrijf'], stapExtra || []) }).get('scripts/toetsduur.js').klasse;
  assert.equal(duur(), 'runner', 'de opzet: de runner');
  assert.equal(duur(['        working-directory: ' + WERKMAP]), null, 'K6m: een werkmap op de stap van de runner');
  assert.equal(duur(null, ['    defaults:', '      run:', '        working-directory: ' + WERKMAP]), null, 'K6m: een werkmap in de standaard van de job');
  /* KI5: de verify in een eigen werkmap. */
  const doel = 'scripts/native-release.js';
  const BOUW = 'node ' + doel + ' build .release/native';
  const VERIFY = 'node ' + doel + ' verify .release/native/candidate.rtgp "$GITHUB_SHA"';
  const mac = stappen => deelIn({ 'w.yml': kop.concat(job('mac', 'macos-15', stappen)) }).get(doel).klasse;
  assert.equal(mac(stap(BOUW).concat(stap(VERIFY))), 'platform', 'de opzet: build en verify');
  assert.equal(mac(stap(BOUW).concat(stap(VERIFY), ['        working-directory: ' + WERKMAP])), null, 'KI5: de verify in een eigen werkmap');
  /* KM6 en KM10: tussen build en upload een eigen schil, of een kale tar of cp; KI9: een checkout of setup-node na de download. */
  const haal = (actie, w) => ['      - uses: ' + actie, '        with:'].concat(Object.entries(w).map(([k, v]) => '          ' + k + ': ' + v));
  const bouw = tussen => job('native', 'macos-15', stap(BOUW).concat(tussen || [], haal('actions/upload-artifact@v4', { name: 'native-candidate-${{ github.sha }}', path: '.release/native/' })));
  const terug = na => job('rollback', 'macos-15', haal('actions/download-artifact@v4', { name: 'native-candidate-${{ inputs.candidate_commit }}',
    path: '.release/rollback-input/candidate', 'run-id': '${{ inputs.candidate_run }}', 'github-token': '${{ github.token }}' })
    .concat(na || [], stap('node ' + doel + ' verify .release/rollback-input/candidate/candidate.rtgp "$CANDIDATE_SHA"')));
  const twee = (tussen, na) => deelIn({ 'w.yml': kop.concat(bouw(tussen), terug(na)) }).get(doel).klasse;
  assert.equal(twee(), 'platform', 'de opzet: een download van een andere run');
  assert.equal(twee(stap('echo klaar')), 'platform', 'de opzet: een onschuldige stap tussen build en upload');
  assert.equal(twee(stap('echo klaar').concat(['        shell: sh ./nep.sh {0}'])), null, 'KM6: een eigen schil tussen build en upload');
  for (const kaal of ['tar -xf oud.tar', 'cp -r oud/. .']) assert.equal(twee(stap(kaal)), null, 'KM10: tussen build en upload ' + kaal);
  assert.equal(twee(null, haal('actions/checkout@v4', { 'persist-credentials': 'false' })), null, 'KI9: een checkout na de download');
  assert.equal(twee(null, haal('actions/setup-node@v4', { 'node-version-file': '.nvmrc' })), null, 'KI9: setup-node na de download');
});
