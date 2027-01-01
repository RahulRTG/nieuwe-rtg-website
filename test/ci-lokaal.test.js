/* ============================================================================
   DE LOKALE KETEN -- draait hier wat de CI straks draait?

   Deze toetsen bewaken twee dingen die uit elkaar kunnen lopen zonder dat
   iemand het merkt: de AFLEIDING (leest scripts/lib/werkstroom.js de
   werkstromen goed genoeg om ze na te spelen) en de KOPPELING (draait de
   gewone ronde die afleiding uberhaupt aan). Elke bewering hieronder is met
   een mutatie zien zakken -- eerst het verboden geval, dan het toegestane.
   ========================================================================== */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const W = require('../scripts/lib/werkstroom');
const lokaal = require('../scripts/ci-lokaal');
async function metFixtureHost(werk) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-test-hostslot-'));
  const hostslot = path.join(map, 'host.lock');
  try { return await require('../scripts/lib/voorbereidingsslot').metHost(__dirname, werk, { hostslot }); }
  finally { if (!fs.existsSync(hostslot)) fs.rmSync(map, { recursive: true, force: true }); }
}
const lokaalDraai = (...args) => metFixtureHost(() => lokaal.draai(...args));
const lokaalVoerUit = (...args) => metFixtureHost(() => lokaal.voerUit(...args));
const lokaalRonde = (...args) => metFixtureHost(() => lokaal.ronde(...args));
const slotDraai = (...args) => metFixtureHost(() => require('../scripts/slotsuite').draai(...args));

/* Een codeboom zonder niet-vastgelegd werk, voor toetsen die de stand van deze
   werkboom niet mogen meten (zie 'een lezer na een producent op een vuile
   codeboom'). */
const bronpoortFixture = async root => ({ kandidaat: require('../scripts/lib/pr-voorbereiding').kandidaat(root) });
const SCHONE_CODEBOOM = () => ({ code: [], anders: [] });

test('artifact dependency starts after download and never leaks into another job', () => {
  const gates = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  first:', '    steps:',
    '      - run: node scripts/document-fitness.js',
    '      - uses: actions/download-artifact@fixture',
    '      - run: node scripts/check.js',
    '  second:', '    steps:', '      - run: node scripts/check.js'
  ].join('\n')).filter(g => g.soort === 'toets');
  assert.deepEqual(gates.map(g => g.artefact), [false, true, false]);
  assert.equal(W.oordeel(gates[0]).lokaal, true);
  assert.equal(W.oordeel(gates[1]).soortReden, 'artefact');
  assert.equal(W.oordeel(gates[2]).lokaal, true);
});

/* Een artefact dat deze machine zelf maakt: de Experience-proef leest de map
   waar de drie deelmetingen hier ook schrijven. Elke voorwaarde afzonderlijk
   weg, en de stap is weer niet lokaal. */
test('een download is alleen lokaal als een needs-job precies die map hier vult en de stap ernaar wijst', () => {
  const regels = ['on:', '  pull_request:', 'jobs:', '  meten:', '    steps:',
    '      - run: node scripts/experience-a11y-deel.js --deel=1/3 --uit=uit/delen/deel-1.json',
    '      - uses: actions/upload-artifact@fixture', '        with:', '          path: uit/delen/',
    '  bewijs:', '    needs: [meten]', '    steps:',
    '      - uses: actions/download-artifact@fixture', '        with:', '          path: uit/delen',
    '      - run: node scripts/experience.js --prove', '        env:', '          DELEN: uit/delen'];
  const lezer = (van, naar) => {
    const tekst = regels.join('\n');
    if (van) assert.ok(tekst.includes(van), van);
    return W.poortenVan('fixture.yml', van ? tekst.replace(van, naar) : tekst)
      .find(g => g.job === 'bewijs' && g.soort === 'toets').artefact;
  };
  assert.equal(lezer(), false);
  for (const [van, naar] of [['needs: [meten]', 'needs: []'], ['DELEN: uit/delen', 'DELEN: elders'],
    ['--uit=uit/delen/', '--uit=elders/'], ['path: uit/delen/', 'path: elders/'],
    ['          path: uit/delen\n', '          path: ander\n']]) assert.equal(lezer(van, naar), true, van);
});

/* DE MATRIX VAN DE DEELMETING IS DE VERDELING VAN DE LEZER: een vierde deel in
   de een en niet in de ander zou in de keten pas na een uur zakken. */
test('desktop-standard meet precies de delen die de Experience-proef verlangt', () => {
  const { DELEN } = require('../scripts/experience-a11y-scan');
  const jobs = W.ontleed(fs.readFileSync(path.join(W.MAP, 'desktop-standard.yml'), 'utf8')).jobs;
  assert.deepEqual(jobs['experience-a11y'].strategy.matrix.deel.map(Number), Array.from({ length: DELEN }, (_, i) => i + 1));
  assert.ok(jobs['experience-a11y'].steps.some(s => String(s.run).includes('--deel=${{ matrix.deel }}/' + DELEN + ' ')));
  assert.ok([].concat(jobs['experience-bewijs'].needs).includes('experience-a11y'));
});

/* EEN BESTAND DAT EEN EERDERE STAP VAN ZIJN JOB MAAKT (herstelronde 7). In
   ronde.yml stelt een shellstap DEKKING-LCOV.info samen uit de lcov van de
   hele suite, en een paar stappen later leest `npm run samenhang` dat bestand.
   Hier draait die shellstap nooit: de lokale keten draait alleen poorten, en de
   Slotsuite draait samenhang bij de poorten, voor elke toets. De census meldde
   hier dan NIET GEMETEN over de servermodules, waar de keten ze meet tegen
   onbewaakt=0: een controle minder, en een oude DEKKING-LCOV.info (die in
   .gitignore staat) liet hem de dekking van een andere commit lezen. Wat een
   doel leest, is wat zijn eigen bron letterlijk noemt, net als bij een
   register (ci-lokaal.js, leestRegister). */
test('een rij die een bestand leest dat een eerdere shellstap van zijn job maakt, draait hier niet', () => {
  const gates = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  census:', '    steps:',
    '      - run: node scripts/samenhang.js',
    '      - run: |',
    '          cat delen/*.info > ./DEKKING-LCOV.info',
    '          echo "klaar" >> "$GITHUB_STEP_SUMMARY"',
    '      - run: node scripts/samenhang.js --json',
    '      - run: node scripts/check.js 2>&1',
    '  ander:', '    steps:', '      - run: node scripts/samenhang.js'
  ].join('\n')).filter(g => g.soort === 'toets');
  assert.deepEqual(gates.map(g => g.regel), [6, 10, 11, 14]);
  assert.equal(W.oordeel(gates[0]).lokaal, true, 'voor de shellstap leest hij wat de checkout heeft');
  const o = W.oordeel(gates[1]);
  assert.equal(o.lokaal, false);
  assert.equal(o.soortReden, 'producent');
  assert.match(o.reden, /DEKKING-LCOV\.info/);
  assert.match(o.reden, /regel 7/);
  assert.equal(W.oordeel(gates[2]).lokaal, true, 'wat check.js niet leest, telt niet, en een omleiding naar een variabele of &1 is geen bestand');
  assert.equal(W.oordeel(gates[3]).lokaal, true, 'een andere job heeft zijn eigen checkout');
});

/* EEN BESTAND DAT EEN SCRIPT ZELF SCHRIJFT (herstelronde 8). In
   live-monitor.yml schrijven de sonde en de TLS-proef hun uitslag zelf, naar
   het pad dat ze als argument krijgen (`--json=sonde.json`,
   `--bewijs=tls-bewijs.json`), en de triage leest die twee een stap later. De
   omleiding hierboven zag dat niet, en hier las de triage dan geen invoer
   (exit 2, "er is niets gemeten"): een geldige uitslag van een ander
   experiment (BEWIJSMACHINE.md par. 6a). Een letterlijk pad als argument of
   vlagwaarde van een eerdere stap is nu ook een producent, ook als die stap het
   pad alleen zou lezen: wie het niet zeker weet, telt het hier niet. */
test('een rij die een pad leest dat een eerdere stap van zijn job als argument meekrijgt, draait hier niet', () => {
  const gates = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  sonde:', '    steps:',
    '      - run: node scripts/triage.js --uit=sonde.json',
    '      - id: meet',
    '        run: |',
    '          node scripts/sonde.js "$RTG_LIVE_URL" --json=sonde.json',
    "          node scripts/publieke-tls-proef.js \"$RTG_LIVE_URL\" --bewijs='uit/tls-bewijs.json' \"${{ vars.X }}/ander.json\"",
    '      - run: node scripts/triage.js --uit=sonde.json',
    '      - run: node scripts/triage.js --tls=./uit/tls-bewijs.json',
    '      - run: node scripts/triage.js --uit=elders.json',
    '      - run: node scripts/triage.js --uit=ander.json',
    '  ander:', '    steps:', '      - run: node scripts/triage.js --uit=sonde.json'
  ].join('\n')).filter(g => g.soort === 'toets' && /triage/.test(g.opdracht));
  assert.deepEqual(gates.map(g => g.regel), [6, 11, 12, 13, 14, 17]);
  assert.equal(W.oordeel(gates[0]).lokaal, true, 'voor de sonde leest hij wat de checkout heeft');
  const o = W.oordeel(gates[1]);
  assert.equal(o.lokaal, false);
  assert.equal(o.soortReden, 'producent');
  assert.match(o.reden, /sonde\.json/);
  assert.match(o.reden, /regel 7/);
  assert.match(o.reden, /argument/);
  assert.equal(W.oordeel(gates[2]).soortReden, 'producent', 'een vlagwaarde tussen aanhalingstekens is hetzelfde pad');
  assert.equal(W.oordeel(gates[3]).lokaal, true, 'een pad dat geen eerdere stap noemt, leest de checkout');
  assert.equal(W.oordeel(gates[4]).lokaal, true, 'een pad achter een expressie is geen letterlijk pad');
  assert.equal(W.oordeel(gates[5]).lokaal, true, 'een andere job heeft zijn eigen checkout');
});

/* TEE EN DE WERKMAP VAN DE PRODUCENT (tegenkeuring ronde 8). Twee regels van
   de producent bewaakte geen toets: de herkenning van `tee`, en dat een pad
   van een stap in een eigen werkmap vanaf die werkmap telt. Zonder de eerste
   zag de meter `node x.js | tee uit.json` niet; zonder de tweede telde
   `> uit.json` onder `working-directory: scripts` als uit.json in de wortel,
   en las een lezer van scripts/uit.json hier stil de checkout. */
test('een producent met tee, en een producent in een eigen werkmap', () => {
  const gates = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  pijp:', '    steps:',
    '      - run: node scripts/check.js | tee uit.json',
    '      - run: node scripts/check.js --lees uit.json',
    '  werkmap:', '    steps:',
    '      - working-directory: scripts',
    '        run: |',
    '          echo klaar > uit.json',
    '          node check.js --uit=r.json',
    '      - run: node scripts/check.js --lees scripts/uit.json',
    '      - run: node scripts/check.js --lees scripts/r.json',
    '      - run: node scripts/check.js --lees uit.json',
    '      - run: node scripts/check.js --lees r.json'
  ].join('\n')).filter(g => g.soort === 'toets');
  assert.deepEqual(gates.map(g => g.regel), [6, 7, 10, 14, 15, 16, 17]);
  const tee = W.oordeel(gates[1]);
  assert.equal(tee.soortReden, 'producent', 'tee schrijft uit.json');
  assert.match(tee.reden, /uit\.json, dat een eerdere stap van zijn job \(regel 6\) in de keten maakt/);
  const omleiding = W.oordeel(gates[3]);
  assert.equal(omleiding.soortReden, 'producent', 'de omleiding schrijft scripts/uit.json');
  assert.match(omleiding.reden, /leest scripts\/uit\.json/);
  const argument = W.oordeel(gates[4]);
  assert.equal(argument.soortReden, 'producent', 'het argument noemt scripts/r.json');
  assert.match(argument.reden, /leest scripts\/r\.json/);
  assert.equal(W.oordeel(gates[5]).lokaal, true, 'uit.json in de wortel is een ander bestand');
  assert.equal(W.oordeel(gates[6]).lokaal, true, 'r.json in de wortel is een ander bestand');
});

/* EEN STAP DIE ALLEEN NA EEN RODE STAP DRAAIT (herstelronde 8). De triage in
   live-monitor.yml draait in de keten alleen als `if: failure() &&
   steps.meet.outcome == 'failure'` geldt: hij duidt een rode sonde. Hier draait
   hij los, zonder die rode uitslag ervoor, en dat is een ander experiment. Een
   voorwaarde die de keten zelf kiest (`github.event_name`), of die ook na een
   rode stap draait (`always()`, `!cancelled()`), maakt de handeling niet
   anders: die rij draait hier wel. */
test('een stap die de keten alleen na de uitslag van een eerdere stap draait, draait hier niet', () => {
  const gates = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  sonde:', '    steps:',
    '      - run: node scripts/check.js --a',
    "        if: failure() && steps.meet.outcome == 'failure'",
    '      - run: node scripts/check.js --b',
    "        if: steps.meet.conclusion == 'success'",
    '      - run: node scripts/check.js --c',
    '        if: ${{ !cancelled() }}',
    '      - run: node scripts/check.js --d',
    '        if: always()',
    '      - run: node scripts/check.js --e',
    "        if: github.event_name == 'push'",
    '  na:', '    if: failure()', '    steps:', '      - run: node scripts/check.js --f'
  ].join('\n')).filter(g => g.soort === 'toets');
  assert.deepEqual(gates.map(g => g.regel), [6, 8, 10, 12, 14, 19]);
  const o = W.oordeel(gates[0]);
  assert.equal(o.lokaal, false);
  assert.equal(o.soortReden, 'stapvoorwaarde');
  assert.match(o.reden, /failure\(\)/);
  assert.equal(W.oordeel(gates[1]).soortReden, 'stapvoorwaarde');
  assert.equal(W.oordeel(gates[2]).lokaal, true, '!cancelled() draait ook na een rode stap');
  assert.equal(W.oordeel(gates[3]).lokaal, true, 'always() draait ook na een rode stap');
  assert.equal(W.oordeel(gates[4]).lokaal, true, 'een keuze van de keten zelf is geen uitslag van een stap');
  assert.equal(W.oordeel(gates[5]).soortReden, 'stapvoorwaarde', 'een job die alleen na een rode job draait');
});

/* NA EEN AFGEBROKEN RUN, EN OP DE UITVOER VAN EEN STAP (tegenkeuring D3 ronde
   1). naUitslag ving `failure()` en `steps.X.outcome`, maar niet `cancelled()`
   zonder `!` (de keten draait de stap alleen als de run is afgebroken, en dat
   gebeurt hier nooit) en niet `steps.X.outputs.Y` (de keten draait hem alleen
   als een eerdere stap dat zo uitvoerde, en die draait hier niet). Allebei
   zijn ze de uitslag van iets wat hier niet gebeurt. */
test('een stap of job die alleen na een afbreking of op de uitvoer van een stap draait, draait hier niet', () => {
  const gates = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  sonde:', '    steps:',
    '      - run: node scripts/check.js --a',
    '        if: cancelled()',
    '      - run: node scripts/check.js --b',
    '        if: ${{ cancelled() }}',
    '      - run: node scripts/check.js --c',
    "        if: steps.basis.outputs.found == 'true'",
    '      - run: node scripts/check.js --d',
    '        if: ${{ !cancelled() }}',
    '      - run: node scripts/check.js --e',
    "        if: inputs.outputs == 'x'",
    '  na:', '    if: cancelled()', '    steps:', '      - run: node scripts/check.js --f'
  ].join('\n')).filter(g => g.soort === 'toets');
  assert.deepEqual(gates.map(g => g.regel), [6, 8, 10, 12, 14, 19]);
  assert.deepEqual(gates.map(g => W.oordeel(g).soortReden), ['stapvoorwaarde', 'stapvoorwaarde', 'stapvoorwaarde', null, null, 'stapvoorwaarde']);
  assert.match(W.oordeel(gates[2]).reden, /steps\.basis\.outputs\.found/);
});

test('onopgeloste stapcontext draait lokaal niet met een verzonnen lege waarde', () => {
  const gates = W.poortenVan('fixture.yml', [
    'on:', '  workflow_dispatch:', 'jobs:', '  bewijs:', '    steps:',
    '      - name: Alleen handmatig binden',
    "        if: github.event_name == 'workflow_dispatch'",
    '        env:', '          RTG_EXPECTED_COMMIT: ${{ inputs.verwachte_commit }}',
    '        run: node scripts/evidence-control.js bind-source'
  ].join('\n')).filter(g => g.soort === 'toets');
  assert.equal(gates.length, 1);
  assert.equal(gates[0].voorwaarde, "github.event_name == 'workflow_dispatch'");
  assert.equal(W.oordeel(gates[0]).soortReden, 'ketenwaarde');
  assert.deepEqual(W.stapOmgeving(gates[0]), {});
});

test('een geheim blijft een geheim en wordt niet als gewone ketenwaarde afgezwakt', () => {
  const gate = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  bewijs:', '    steps:',
    '      - env:', '          TOKEN: ${{ secrets.DEPLOY_TOKEN }}',
    '        run: node scripts/check.js'
  ].join('\n')).find(g => g.soort === 'toets');
  assert.equal(gate.geheim, true);
  assert.equal(W.oordeel(gate).soortReden, 'geheim');
});

test('uitvoer van een voorafgaande action is geen lokaal bestaand bewijsstuk', () => {
  const gates = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  analyse:', '    steps:',
    '      - uses: voorbeeld/analyse@vast',
    '        with:', '          output: analyse-resultaten',
    '      - run: node scripts/check.js --dir=analyse-resultaten',
    '      - run: node scripts/document-fitness.js'
  ].join('\n')).filter(g => g.soort === 'toets');
  assert.equal(gates[0].actieUitvoer, 'analyse-resultaten');
  assert.equal(W.oordeel(gates[0]).soortReden, 'actie-uitvoer');
  assert.equal(gates[1].actieUitvoer, null);
  assert.equal(W.oordeel(gates[1]).lokaal, true);
});

/* Een samenvoeging (--deel=${{ matrix.x }}/N, x precies 1..N, zie MATRIXBENEN
   hieronder) mag een onopgeloste stapomgeving net zo min laten vallen. Sinds
   stap 14 declareert de fixture zijn matrix en heeft hij een doel met de
   verdeelregel van scripts/lib/delen.js; zonder die twee wordt het geen
   samenvoeging maar een weigering of een reeks benen. */
test('een matrixherleiding laat geen onopgeloste stapomgeving vallen', t => {
  for (const waarde of ['${{ inputs.candidate }}', '${{ matrix.variant }}', '${{ secrets.TOKEN }}', 'vast']) {
    const gates = W.poortenVan('fixture.yml', [
      'on:', '  pull_request:', 'jobs:', '  bewijs:',
      '    strategy:', '      matrix:', '        scherf: [1, 2, 3, 4]', '    steps:',
      '      - run: node scripts/a11y.js --deel=${{ matrix.scherf }}/4',
      '        env:', '          RTG_PROEF: ' + waarde
    ].join('\n'));
    const stub = t.mock.method(W, 'poorten', () => gates);
    try {
      const [rij] = lokaal.plan({ gedekt: new Set() });
      assert.equal(rij.stand, waarde === 'vast' ? 'draait' : 'niet-lokaal', waarde);
      assert.equal(rij.herleid, waarde === 'vast', waarde);
      if (waarde === 'vast') assert.deepEqual(rij.omgeving, { RTG_PROEF: 'vast' });
      else assert.match(rij.opdracht, /matrix\.scherf/);
    } finally { stub.mock.restore(); }
  }
});

test('overgeerfde keteninvoer blokkeert herleiding totdat de stap haar concreet overschrijft', t => {
  for (const stapWaarde of [null, 'vast']) {
    const [gat] = W.poortenVan('fixture.yml', [
      'on:', '  pull_request:', 'env:',
      '  RTG_PROEF: ${{ inputs.workflow }}', '  WORKFLOW_ONLY: workflow',
      'jobs:', '  bewijs:', '    env:',
      '      RTG_PROEF: ${{ inputs.job }}', '      JOB_ONLY: job',
      '    strategy:', '      matrix:', '        scherf: [1, 2, 3, 4]',
      '    steps:', '      - run: node scripts/a11y.js --deel=${{ matrix.scherf }}/4',
      ...(stapWaarde ? ['        env:', '          RTG_PROEF: ' + stapWaarde] : [])
    ].join('\n'));
    assert.equal(gat.env.RTG_PROEF, stapWaarde || '${{ inputs.job }}');
    assert.equal(gat.env.WORKFLOW_ONLY, 'workflow');
    assert.equal(gat.env.JOB_ONLY, 'job');
    const stub = t.mock.method(W, 'poorten', () => [gat]);
    try {
      const [rij] = lokaal.plan({ gedekt: new Set() });
      assert.equal(rij.stand, stapWaarde ? 'draait' : 'niet-lokaal');
      assert.equal(rij.herleid, !!stapWaarde);
      assert.equal(rij.omgeving.RTG_PROEF, stapWaarde || undefined);
    } finally { stub.mock.restore(); }
  }
});

test('infrastructuur uit werkstroom en job bereikt de voorzieningen van de stap', () => {
  const [gat] = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'env:', '  DATABASE_URL: postgres://localhost/workflow',
    'jobs:', '  bewijs:', '    env:', '      REDIS_URL: redis://localhost:6379',
    '    steps:', '      - run: node scripts/check.js',
    '        env:', '          DATABASE_URL: postgres://localhost/stap'
  ].join('\n'));
  assert.deepEqual(gat.voorzieningen, ['postgres', 'redis']);
  assert.deepEqual(W.stapOmgeving(gat), {
    DATABASE_URL: 'postgres://localhost/stap', REDIS_URL: 'redis://localhost:6379'
  });
});

test('actionuitvoer herkent een pad en geen toevallig stuk van een ander argument', () => {
  for (const [opdracht, verwacht] of [
    ['node scripts/check.js', false],
    ['node scripts/check.js --dir=checker', false],
    ['node scripts/check.js --dir=other/check', false],
    ['node scripts/check.js --dir=check', true],
    ['node scripts/check.js --dir="./check/rapport.json"', true]
  ]) {
    const [gat] = W.poortenVan('fixture.yml', [
      'on:', '  pull_request:', 'jobs:', '  bewijs:', '    steps:',
      '      - uses: voorbeeld/analyse@vast', '        with:', '          output: check',
      '      - run: ' + opdracht
    ].join('\n'));
    assert.equal(W.oordeel(gat).lokaal, !verwacht, opdracht);
  }
});

test('actionuitvoer in de stapomgeving blijft een ontbrekende invoer', () => {
  const [gat] = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  bewijs:', '    steps:',
    '      - uses: voorbeeld/analyse@vast', '        with:', '          output: rapport[1]',
    '      - run: node scripts/check.js',
    '        env:', '          RESULTS_DIR: ./rapport[1]/uitvoer.json'
  ].join('\n'));
  assert.equal(W.oordeel(gat).soortReden, 'actie-uitvoer');
});

test('actionuitvoer geldt alleen na de producerende stap en binnen dezelfde job', () => {
  const gates = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  eerste:', '    steps:',
    '      - run: node scripts/check.js --dir=rapport',
    '      - uses: voorbeeld/analyse@vast', '        with:', '          output: rapport',
    '      - run: node scripts/check.js --dir=rapport/uitvoer.json',
    '  tweede:', '    steps:', '      - run: node scripts/check.js --dir=rapport'
  ].join('\n'));
  assert.deepEqual(gates.map(g => W.oordeel(g).lokaal), [true, false, true]);
});

test('de ontleder leest een werkstroom: jobs, stappen, blokschalen en regelnummers', () => {
  const doc = W.ontleed([
    'name: Proef',
    'on:',
    '  pull_request:',
    'jobs:',
    '  keuren:',
    '    name: De keuring',
    '    services:',
    '      postgres:',
    '        image: postgres:16-alpine',
    '    steps:',
    '      - uses: actions/checkout@abc # v7',
    '      - name: Twee dingen',
    '        run: |',
    '          npm run check',
    '          node scripts/ast-scan.js',
    '        env:',
    '          RTG_IETS: "1"'
  ].join('\n'));

  assert.equal(doc.name, 'Proef');
  assert.deepEqual(Object.keys(doc.on), ['pull_request']);
  assert.deepEqual(Object.keys(doc.jobs), ['keuren']);
  assert.equal(doc.jobs.keuren.services.postgres.image, 'postgres:16-alpine');
  assert.equal(doc.jobs.keuren.steps.length, 2);
  /* Het commentaar achter de sha hoort er niet meer aan te zitten, de sha wel. */
  assert.equal(doc.jobs.keuren.steps[0].uses, 'actions/checkout@abc');
  assert.equal(doc.jobs.keuren.steps[1].run, 'npm run check\nnode scripts/ast-scan.js');
  assert.equal(doc.jobs.keuren.steps[1].env.RTG_IETS, '1');
  /* Het regelnummer is wat een melding bruikbaar maakt: de stap begint op 12. */
  assert.equal(doc.jobs.keuren.steps[1].__regel, 12);
});

test('een poort verstopt zich niet achter shell: if/then, een pijp of een heredoc', () => {
  const uit = W.opdrachtenUit([
    'set -o pipefail',
    'uitslag=0',
    'npm run e2e -- --deel=1/4 2>&1 | tee /tmp/e2e.log || uitslag=$?',
    'if [ "$uitslag" -ne 0 ]; then node scripts/gezakte-toetsen.js /tmp/e2e.log; fi',
    'cat <<EINDE',
    'node scripts/dit-is-tekst.js',
    'EINDE',
    'exit "$uitslag"'
  ].join('\n')).map(o => o.opdracht);

  assert.ok(uit.includes('npm run e2e -- --deel=1/4 2>&1'), uit.join(' | '));
  assert.ok(uit.includes('node scripts/gezakte-toetsen.js /tmp/e2e.log'), uit.join(' | '));
  /* De tekst van een heredoc is INVOER en geen opdracht. Zonder die grens leest
     de meter een issue-bericht regel voor regel als shell. */
  assert.ok(!uit.some(o => o.includes('dit-is-tekst')), uit.join(' | '));
});

test('een string over meerdere regels blijft EEN opdracht', () => {
  const uit = W.opdrachtenUit([
    'KLASSE="$(node -e \'',
    '  const t = process.argv[1];',
    '  console.log(t ? "ok" : "mens");',
    '\' "$TITEL")"'
  ].join('\n'));
  assert.equal(uit.length, 1);
  assert.match(uit[0].opdracht, /^KLASSE=/);
});

test('`|| true` maakt een poort informatief: de keten zakt er zelf niet op', () => {
  const uit = W.opdrachtenUit('npm audit || true');
  assert.equal(uit[0].informatief, true);
  assert.equal(W.opdrachtenUit('npm audit --audit-level=high')[0].informatief, false);
});

/* DE FAIL-CLOSED KANT. Wat de meter niet kent, hoort ONBEKEND te heten en
   gemeld te worden -- niet stil te verdwijnen. Zonder deze eigenschap zou een
   nieuwe poort in de keten lokaal kunnen ontbreken zonder dat iets zakt, en dat
   is precies de drift waar dit hele bestand tegen is. */
test('wat de meter niet herkent heet onbekend en niet inrichting', () => {
  assert.equal(W.soortVan('npm ci'), 'inrichting');
  assert.equal(W.soortVan('sudo apt-get install -y libxml2-utils'), 'inrichting');
  assert.equal(W.soortVan('npm run check'), 'toets');
  assert.equal(W.soortVan('node scripts/ladder.js'), 'toets');
  assert.equal(W.soortVan('kwispel --hard'), 'onbekend');
});

test('een Bash-array aanvullen is inrichting en maskeert geen volgende poort', () => {
  const uit = W.opdrachtenUit('registers+=("$naam")\nnode scripts/check.js\nkwispel --hard');
  assert.deepEqual(uit.map(x => W.soortVan(x.opdracht)), ['inrichting', 'toets', 'onbekend']);
  assert.equal(W.soortVan('registers+broken'), 'onbekend');
});

test('het doel is de eenheid: drie scherven en de hele suite wijzen naar EEN script', () => {
  const s = { test: 'node scripts/test-runner.js', 'test:deel': 'node scripts/test-runner.js',
    'overleving:controle': 'node scripts/overleving.js --controle', secrets: 'node scripts/geheimen.js' };
  assert.equal(W.doelVan('npm test', s).doel, 'scripts/test-runner.js');
  assert.equal(W.doelVan('npm run test:deel -- --deel=2/4 --zonder-ijkingen', s).doel, 'scripts/test-runner.js');
  assert.equal(W.doelVan('npm run overleving:controle', s).doel, 'scripts/overleving.js');
  assert.equal(W.doelVan('npm run secrets', s).doel, 'scripts/geheimen.js');
  /* Wat geen eigen script is, houdt zijn eigen naam -- `npm audit` is een poort. */
  assert.equal(W.doelVan('npm audit --audit-level=high', s).doel, 'npm audit');
});

test('een poort die hier niet kan draaien, draagt altijd de reden', () => {
  const grond = { soort: 'toets', doel: 'scripts/check.js', opdracht: 'npm run check',
    artefact: false, geheim: false, ketenwaarde: false };
  assert.equal(W.oordeel(grond).lokaal, true);
  assert.equal(W.oordeel({ ...grond, artefact: true }).soortReden, 'artefact');
  assert.equal(W.oordeel({ ...grond, actieUitvoer: 'analyse-resultaten' }).soortReden, 'actie-uitvoer');
  assert.equal(W.oordeel({ ...grond, geheim: true }).soortReden, 'geheim');
  assert.equal(W.oordeel({ ...grond, ketenwaarde: true }).soortReden, 'ketenwaarde');
  assert.equal(W.oordeel({ ...grond, opdracht: 'node scripts/toetsduur.js $gevonden' }).soortReden, 'variabele');
  /* En het geval dat een DEFECT is in plaats van een eigenschap. */
  const weg = W.oordeel({ ...grond, doel: 'scripts/bestaat-niet-echt.js' });
  assert.equal(weg.soortReden, 'doel-weg');
  for (const geval of [{ artefact: true }, { geheim: true }, { ketenwaarde: true }])
    assert.ok(W.oordeel({ ...grond, ...geval }).reden, 'een reden mag nooit leeg zijn');
});

/* ============================================================================
   DE ZELFIJKING -- komt een NIEUWE poort er vanzelf bij?

   Dit is de bewering waar het hele bestand op staat: er is geen lijst die
   iemand moet bijwerken. De toets zet daarom een werkstroom neer die hier
   nergens genoemd wordt, en eist dat hij in het plan verschijnt.
   ========================================================================== */
test('een poort die morgen aan de keten wordt toegevoegd, staat morgen in de lokale ronde', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkstroom-'));
  try {
    fs.writeFileSync(path.join(map, 'nieuw.yml'), [
      'name: Iets nieuws',
      'on:',
      '  pull_request:',
      'jobs:',
      '  nieuw:',
      '    steps:',
      '      - run: npm ci',
      '      - name: De nieuwe poort',
      '        run: node scripts/wetten.js --controle'
    ].join('\n') + '\n');

    const rijen = lokaal.plan({ map, gedekt: new Set() });
    const nieuw = rijen.find(r => r.gat.werkstroom === 'nieuw.yml');
    assert.ok(nieuw, 'de nieuwe poort hoort in het plan te staan zonder dat er ergens een lijst is bijgewerkt');
    assert.equal(nieuw.stand, 'draait');
    assert.equal(nieuw.opdracht, 'node scripts/wetten.js --controle');
    /* En `npm ci` is inrichting: die hoort er juist NIET in te staan. */
    assert.equal(rijen.filter(r => r.gat.werkstroom === 'nieuw.yml').length, 1);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* ============================================================================
   DE KOPPELING -- draait de gewone ronde de afleiding aan?

   Zonder deze stap is scripts/ci-lokaal.js een script dat je met de hand moet
   aanroepen, en dan is het net zo vergeetbaar als de lijst die het vervangt.
   ========================================================================== */
test('de Slotsuite draait de poorten van de keten mee', () => {
  assert.equal(lokaal.slotsuiteRoeptOns(), true);
  /* En de toets kan zakken: zonder die stap in de lagen is het antwoord nee. */
  assert.equal(lokaal.slotsuiteRoeptOns([{ stappen: [['huisregels', ['node', ['scripts/check.js']]]] }]), false);
});

test('de gewone ronde kent haar eigen doelen, zodat de keten ze niet dubbel draait', () => {
  const doelen = lokaal.gewoneRonde();
  for (const doel of ['scripts/check.js', 'scripts/test-runner.js', 'scripts/a11y.js', 'scripts/build.js'])
    assert.ok(doelen.has(doel), doel + ' hoort in de gewone ronde te zitten');
});

/* GEDEKT IS DEZELFDE VORM, NIET HETZELFDE DOEL. Een rij heette `gedekt` zodra
   de Slotsuite zijn script ergens draaide, en de bewijsladder telde hem dan
   als lokaal. wacht.yml draait `npm run e2e` zonder --deel en zonder
   RTG_E2E_STRICT, en `node scripts/a11y.js` dat zelf het oordeel velt; de
   Slotsuite draait die scripts alleen in de benen van ci.yml. Zo'n rij draait
   hier in geen enkele ronde, en hoort dus in lokaalNiet. */
test('een rij is alleen gedekt als de Slotsuite hem in dezelfde vorm draait', () => {
  const map = fixtureMap({ 'vorm.yml': ['on:', '  pull_request:', 'jobs:', '  a:', '    steps:',
    '      - run: node scripts/a11y.js', '      - run: node scripts/a11y.js --deel=1/4',
    '      - run: node scripts/check.js', '        env:', '          A11Y_STRICT: "1"',
    '      - run: npm run check'] });
  const lagen = [{ id: 'x', hard: true, stappen: [['a11y', [process.execPath, ['scripts/a11y.js', '--deel=1/4']]],
    ['check', [process.execPath, ['scripts/check.js']]]] }];
  try {
    const rijen = lokaal.plan({ map, gedekt: lokaal.gewoneRonde(lagen), register: false });
    const stand = rijen.map(r => [r.gat.regel, r.stand, r.soortReden || null]).sort((a, b) => a[0] - b[0]);
    assert.deepEqual(stand, [[6, 'niet-lokaal', 'andere-vorm'], [7, 'gedekt', null], [8, 'niet-lokaal', 'andere-vorm'], [11, 'gedekt', null]],
      'een andere argumentenlijst of een andere omgeving is een andere vorm; npm run check is node scripts/check.js');
    assert.match(rijen.find(r => r.gat.regel === 6).waarom, /andere vorm/);
    /* Een losse verzameling doelen zegt niets over de vorm, en dekt dus niets. */
    assert.ok(lokaal.plan({ map, gedekt: new Set(['scripts/a11y.js']), register: false }).every(r => r.stand !== 'gedekt'));
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
  /* De echte keten: de canary van wacht.yml draait de benen van ci.yml, en
     alleen het gat dat de Slotsuite daarvoor afleidt (`ook`, tweelingen in
     scripts/slotsuite.js) dekt ze. Zonder dat gat zijn het andere vormen. */
  const doelen = ['scripts/e2e.js', 'scripts/a11y.js', 'scripts/a11y-oordeel.js'];
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const zonderOok = LAGEN.map(l => ({ ...l, stappen: (l.stappen || []).map(st => st[2] && st[2].ook ? [st[0], st[1], { keten: st[2].keten }] : st) }));
  const standen = lagenHier => {
    const echt = lokaal.plan({ alle: true, register: false, gedekt: lokaal.gewoneRonde(lagenHier), voorziening: () => ({ er: true }) });
    return doelen.map(d => [...new Set(echt.filter(x => x.gat.werkstroom === 'wacht.yml' && x.doel === d).map(r => r.stand + ' ' + (r.soortReden || r.oordeel.soortReden || '')))]);
  };
  assert.deepEqual(standen(zonderOok), [['niet-lokaal andere-vorm'], ['niet-lokaal andere-vorm'], ['niet-lokaal artefact']]);
  assert.deepEqual(standen(LAGEN).slice(0, 2), [['gedekt '], ['gedekt ']]);
});

/* EEN TWEELING OP EEN ANDER PLATFORM VALT NIET WEG. De sleutel van een rij was
   werkstroom, opdracht, omgeving en werkmap; dezelfde opdracht in een job op
   macOS of in een container viel dan als dubbele sleutel uit het plan, en
   stond dus nergens, ook niet in lokaalNiet, terwijl hij hier een andere
   handeling is. Andersom viel de Linux-rij weg als de macOS-job eerst stond. */
test('dezelfde opdracht op een ander platform of in een container is een eigen rij', () => {
  for (const volgorde of [['linux', 'mac', 'kist'], ['mac', 'kist', 'linux']]) {
    const job = { linux: ['  linux:', '    runs-on: ubuntu-latest'], mac: ['  mac:', '    runs-on: macos-15'],
      kist: ['  kist:', '    runs-on: ubuntu-latest', '    container: node:20-alpine'] };
    const map = fixtureMap({ 'tweeling.yml': ['on:', '  pull_request:', 'jobs:',
      ...volgorde.flatMap(j => [...job[j], '    steps:', '      - run: node scripts/ast-scan.js'])] });
    try {
      const rijen = lokaal.plan({ map, gedekt: new Set(), register: false });
      assert.deepEqual(rijen.map(r => [r.gat.job, r.stand, r.stand === 'niet-lokaal' ? r.oordeel.soortReden : null]).sort(),
        [['kist', 'niet-lokaal', 'container'], ['linux', 'draait', null], ['mac', 'niet-lokaal', 'platform']], volgorde.join(','));
    } finally { fs.rmSync(map, { recursive: true, force: true }); }
  }
});

/* `gedekt` telt in de bewijsladder als lokaal omdat de Slotsuite dat doel
   draait. Dan hoort de Slotsuite haar stappen ook dezelfde schone omgeving te
   geven: eerst ging de hele shell mee, en een DATABASE_URL daarin zette de
   Beproeving (ronde.yml, sqlite-schaal) hier in de PostgreSQL-modus. */
test('de Slotsuite geeft haar stappen dezelfde schone omgeving als de lokale keten', async () => {
  const slot = require('../scripts/slotsuite');
  const shell = { DATABASE_URL: 'postgresql://127.0.0.1:1/uit-de-shell', RTG_VERVAL_VANDAAG: '2099-12-31',
    NODE_OPTIONS: '--max-old-space-size=64', npm_config_node_options: '--max-old-space-size=65', BANK_RONDE_MS: '50' };
  const was = Object.fromEntries(Object.keys(shell).map(n => [n, process.env[n]]));
  try {
    Object.assign(process.env, shell);
    const r = await slotDraai(process.execPath, ['-e', 'console.log(JSON.stringify(process.env))'], { A11Y_STRICT: '1' });
    assert.equal(r.ok, true, r.uit);
    const kind = JSON.parse(r.uit.trim().split('\n').pop());
    for (const n of Object.keys(shell)) assert.equal(kind[n], undefined, n + ' komt uit de shell en niet uit de stap');
    assert.equal(kind.A11Y_STRICT, '1', 'wat de stap zet, gaat mee');
    assert.equal(kind.PATH, process.env.PATH, 'de machine blijft');
    /* Wat een poort van de lokale keten WERKELIJK krijgt, en niet een waarde
       naast de spawn: Node geeft NODE_V8_COVERAGE zelf aan elk kind mee (de
       scherven van ci.yml draaien met --dekking), ook als env hem niet noemt.
       Dan krijgt de poort hem ook, en zo hoort het: het kind schrijft zijn
       dekking weg. kindOmgeving zelf geeft hem niet door. */
    const poort = await lokaalDraai({ opdracht: [process.execPath, '-p', 'JSON.stringify(process.env)'].join(' '), omgeving: { A11Y_STRICT: '1' } });
    assert.equal(poort.ok, true, poort.uit);
    const poortEnv = JSON.parse(poort.uit.trim().split('\n').pop());
    const lease = require('../scripts/lib/voorbereidingsslot').OMGEVING;
    assert.ok(JSON.parse(kind[lease]).id); assert.ok(JSON.parse(poortEnv[lease]).id);
    delete kind[lease]; delete poortEnv[lease];
    assert.deepEqual(kind, poortEnv, 'dezelfde inhoudelijke omgeving; elke opdracht heeft haar eigen gevalideerde lease');
    const basis = lokaal.kindOmgeving({ omgeving: { A11Y_STRICT: '1' } });
    assert.equal(Object.hasOwn(basis, 'NODE_V8_COVERAGE'), false, 'kindOmgeving geeft de dekking niet zelf door');
    const vanNode = process.env.NODE_V8_COVERAGE ? { NODE_V8_COVERAGE: process.env.NODE_V8_COVERAGE } : {};
    // macOS voegt dit platformveld zelf toe, ook bij een expliciet gefilterde env.
    if (process.platform === 'darwin' && kind.__CF_USER_TEXT_ENCODING !== undefined)
      vanNode.__CF_USER_TEXT_ENCODING = kind.__CF_USER_TEXT_ENCODING;
    assert.deepEqual(kind, Object.assign(basis, vanNode), 'de omgeving is kindOmgeving, op wat Node zelf meegeeft na');
  } finally {
    for (const [n, v] of Object.entries(was)) if (v === undefined) delete process.env[n]; else process.env[n] = v;
  }
});

test('een opdracht wordt uitgevoerd zonder de shell-omleidingen als argument', () => {
  assert.deepEqual(lokaal.woorden('npm run e2e -- --deel=1/4 2>&1'), ['npm', 'run', 'e2e', '--', '--deel=1/4']);
  assert.deepEqual(lokaal.woorden('git diff --exit-code -- public server scripts'),
    ['git', 'diff', '--exit-code', '--', 'public', 'server', 'scripts']);
});

/* ============================================================================
   WAT HIER TELT, IN WELKE VOLGORDE, EN MET WELKE OMGEVING

   scripts/bewijsladder.js telt een doel als lokaal zodra een rij van dit plan
   `draait`, `gedekt` of `dubbel` is. Elke fout in die drie standen wordt dus
   een fout in BEWIJSLADDER.json, en elke fout in de uitvoering een poort die
   hier iets anders doet dan in de keten (BEWIJSMACHINE.md par. 6a).
   ========================================================================== */
function fixtureMap(bestanden) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkstroom-'));
  for (const [naam, regels] of Object.entries(bestanden))
    fs.writeFileSync(path.join(map, naam), regels.join('\n') + '\n');
  return map;
}
const TELT_LOKAAL = ['draait', 'gedekt', 'dubbel'];

/* `dubbel` werd toegekend VOOR de voorzieningstoets. Een tweede stap met de
   vorm van een poort die hier niet kon draaien, heette dan "staat er al", en
   de ladder telde hem als lokaal. De ontbrekende voorziening is hier een
   gitref die nergens bestaat: docker zou op de runner wel draaien en deze
   toets daar laten liegen. */
test('een dubbel telt alleen lokaal als zijn tweeling hier draait', () => {
  const zonder = 'node scripts/check.js --basis=origin/rtg-bestaat-hier-nergens';
  const met = 'node scripts/check.js --basis=HEAD';
  for (const [opdracht, verwacht] of [[zonder, ['voorziening', 'voorziening']], [met, ['draait', 'dubbel']]]) {
    const map = fixtureMap({
      'a.yml': ['on:', '  pull_request:', 'jobs:', '  a:', '    steps:', '      - run: ' + opdracht],
      'b.yml': ['on:', '  push:', 'jobs:', '  b:', '    steps:', '      - run: ' + opdracht]
    });
    try {
      const rijen = lokaal.plan({ map, alle: true, gedekt: new Set() });
      const stand = naam => rijen.find(r => r.gat.werkstroom === naam).stand;
      assert.deepEqual([stand('a.yml'), stand('b.yml')], verwacht, opdracht);
      if (opdracht === zonder) {
        assert.ok(!rijen.some(r => TELT_LOKAAL.includes(r.stand)),
          'dezelfde vorm als een poort die hier niet draait, is geen poort die hier al staat');
        assert.match(rijen.find(r => r.gat.werkstroom === 'b.yml').waarom, /rtg-bestaat-hier-nergens/);
      } else assert.equal(rijen.find(r => r.gat.werkstroom === 'b.yml').waarom, 'zelfde vorm als a.yml:6');
    } finally { fs.rmSync(map, { recursive: true, force: true }); }
  }
});

/* DE ARGUMENTEN NA `--` HOREN BIJ DE VORM. `npm run desktop:controle -- --width
   390` lost op tot `node scripts/desktop-audit.js`, en de vorm las alleen die
   opgeloste tekst. Dan waren de breedtes 1440 en 390 een vorm, en heette de
   tweede "staat er al" terwijl hij hier nooit draaide. */
test('twee npm-opdrachten die alleen na -- verschillen, zijn twee handelingen', () => {
  const map = fixtureMap({ 'b.yml': ['on:', '  pull_request:', 'jobs:', '  b:', '    steps:',
    '      - run: npm run desktop:controle -- --width 1440',
    '      - run: npm run desktop:controle -- --width 390',
    '      - run: node scripts/desktop-audit.js --width 390'] });
  try {
    const rijen = lokaal.plan({ map, gedekt: new Set(), register: false });
    assert.deepEqual(rijen.map(r => [r.gat.regel, r.stand, r.waarom]),
      [[6, 'draait', null], [7, 'draait', null], [8, 'dubbel', 'zelfde vorm als b.yml:7']]);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* Een job is een reeks: in ronde.yml leest `wekkers:vast` het register dat
   `activering:vast` net schreef. Het plan sorteerde alleen op de duur van de
   vorige ronde, en dan draait de snelle lezer voor zijn producent. Tussen de
   jobs blijft de goedkoopste eerst, en een job met een onbekende poort achteraan. */
test('binnen een job houdt het plan de volgorde van de YAML, ook als een latere stap sneller was', () => {
  const map = fixtureMap({ 'reeks.yml': [
    'on:', '  pull_request:', 'jobs:',
    '  reeks:', '    steps:',
    '      - run: node scripts/wetten.js --controle',
    '      - run: node scripts/getallen.js',
    '  los:', '    steps:', '      - run: node scripts/document-fitness.js',
    '  nieuw:', '    steps:', '      - run: node scripts/check.js'
  ] });
  try {
    const register = path.join(map, 'nep.cilokaal');
    const sleutel = opdracht => 'reeks.yml ' + opdracht + ' {}';
    fs.writeFileSync(register, JSON.stringify({ poorten: {
      [sleutel('node scripts/wetten.js --controle')]: { ms: 9000 },
      [sleutel('node scripts/getallen.js')]: { ms: 5 },
      [sleutel('node scripts/document-fitness.js')]: { ms: 1 }
    } }));
    const rijen = lokaal.plan({ map, gedekt: new Set(), register });
    assert.equal(rijen.find(r => r.naam === 'getallen').meting.ms, 5, 'het nepregister is gelezen');
    assert.deepEqual(rijen.map(r => r.stand), ['draait', 'draait', 'draait', 'draait']);
    assert.deepEqual(rijen.map(r => r.naam), ['document-fitness', 'wetten', 'getallen', 'check']);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* --snel EN EEN TWEELING. De duur van de vorige ronde staat onder de sleutel
   van een rij, en een tweeling in een andere werkstroom heeft een andere
   sleutel. Omdat hij altijd `dubbel` was, kreeg hij nooit een meting; sinds
   `dubbel` alleen naast een draaiende tweeling valt, haalde hij --snel zonder
   meting en draaide de trage poort alsnog (het scenario van de tegenkeuring:
   a-dubbel.yml gemeten op 300 s, b-dubbel.yml draaide). */
test('--snel slaat een tweeling over als dezelfde vorm vorige ronde traag was', () => {
  const opdracht = 'node scripts/document-fitness.js --proef';
  const map = fixtureMap({
    'a-dubbel.yml': ['on:', '  pull_request:', 'jobs:', '  a:', '    steps:', '      - run: ' + opdracht],
    'b-dubbel.yml': ['on:', '  pull_request:', 'jobs:', '  b:', '    steps:', '      - run: ' + opdracht]
  });
  try {
    const register = path.join(map, 'nep.cilokaal');
    const stand = (gemeten, snel) => {
      fs.writeFileSync(register, JSON.stringify({ poorten: Object.fromEntries(gemeten.map(w => [w + ' ' + opdracht + ' {}', { ms: 300000 }])) }));
      const rijen = lokaal.plan({ map, gedekt: new Set(), register, snel });
      return ['a-dubbel.yml', 'b-dubbel.yml'].map(w => rijen.find(r => r.gat.werkstroom === w));
    };
    let [a, b] = stand(['a-dubbel.yml'], true);
    assert.deepEqual([a.stand, b.stand], ['overgeslagen', 'overgeslagen'], 'de tweeling van een trage poort draait onder --snel ook niet');
    assert.match(b.waarom, /5m 0s \(gemeten op a-dubbel\.yml:6, dezelfde vorm\) \(--snel\)/);
    assert.match(a.waarom, /^vorige ronde 5m 0s \(--snel\)$/);
    /* Ook als alleen de LATERE rij een meting heeft. */
    [a, b] = stand(['b-dubbel.yml'], true);
    assert.deepEqual([a.stand, b.stand], ['overgeslagen', 'overgeslagen']);
    /* Zonder --snel verandert er niets: een draait, de tweeling wijst ernaar. */
    [a, b] = stand(['a-dubbel.yml'], false);
    assert.deepEqual([a.stand, b.stand], ['draait', 'dubbel']);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* EEN LEZER ZONDER ZIJN PRODUCENT. In ronde.yml schrijft de storm
   LAATSTE_METING.json en leest `npm run norm` dat een paar stappen later. De
   storm is hier gedekt (de Slotsuite draait hem, buiten deze reeks), dus de
   norm las hier de ingecheckte meting en heette toch "draait". Wie welk
   register schrijft, komt uit de tabel van scripts/versheid.js; een stap
   schrijft alleen als hij de argumenten van die opdracht meekrijgt. */
test('een lezer waarvan de producent in dezelfde job hier niet draait, draait niet', t => {
  /* Op een schone codeboom; wat een vuile boom doet, staat in een eigen toets. */
  t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', SCHONE_CODEBOOM);
  /* De job `ander` staat na `reeks` in hetzelfde bestand, met een eigen
     omgeving zodat hij geen dubbele sleutel of vorm is. */
  const job = stappen => fixtureMap({ 'reeks.yml': ['on:', '  pull_request:', 'jobs:',
    '  reeks:', '    steps:', ...stappen.map(s => '      - run: ' + s),
    '  ander:', '    steps:', '      - run: npm run versheid', '        env:', '          RTG_PROEF: ander'] });
  /* `gedekt` zijn de opdrachten die de Slotsuite in precies die vorm draait. */
  const plan = (stappen, gedekt) => {
    const map = job(stappen);
    const lagen = [{ id: 'x', hard: true, stappen: gedekt.map(o => ['x', [process.execPath, o.split(' ').slice(1)]]) }];
    try { return lokaal.plan({ map, gedekt: lokaal.gewoneRonde(lagen) }); }
    finally { fs.rmSync(map, { recursive: true, force: true }); }
  };
  const vind = (rijen, doel, j) => rijen.find(r => r.doel === doel && r.gat.job === (j || 'reeks'));

  const zonder = plan(['npm run beproeving', 'npm run norm'], ['node scripts/beproeving.js']);
  const norm = vind(zonder, 'scripts/norm.js');
  assert.equal(norm.stand, 'voorziening', 'de storm draait niet in deze reeks, dus de norm ook niet');
  assert.match(norm.waarom, /producent niet in deze reeks: reeks\.yml:6 \(beproeving, gedekt\)/);
  assert.deepEqual(norm.producent, [{ rij: 'reeks.yml:6', doel: 'scripts/beproeving.js', stand: 'gedekt',
    registers: ['LAATSTE_METING.json', 'BEPROEVING.json'] }]);
  /* Draait de producent wel in deze reeks, dan leest de norm wat hij net schreef. */
  assert.equal(vind(plan(['npm run beproeving', 'npm run norm'], []), 'scripts/norm.js').stand, 'draait');
  /* Een stap die het register niet leest, wacht er ook niet op. */
  assert.equal(vind(plan(['npm run beproeving', 'node scripts/document-fitness.js'], ['node scripts/beproeving.js']),
    'scripts/document-fitness.js').stand, 'draait');
  /* Een producent ERNA telt niet: dan leest de keten ook de vorige stand. */
  assert.equal(vind(plan(['npm run norm', 'npm run beproeving'], ['node scripts/beproeving.js']), 'scripts/norm.js').stand, 'draait');

  /* De argumenten tellen: `dekking.js --lees` schrijft DEKKING.json niet,
     `dekking.js --vastleggen` wel. En een andere job is een andere reeks. */
  const lees = plan(['node scripts/dekking.js --lees journaal.log', 'npm run versheid'], ['node scripts/dekking.js --lees journaal.log']);
  assert.equal(vind(lees, 'scripts/versheid.js').stand, 'draait');
  const vast = plan(['node scripts/dekking.js --vastleggen', 'npm run versheid'], ['node scripts/dekking.js --vastleggen']);
  assert.equal(vind(vast, 'scripts/versheid.js').stand, 'voorziening');
  assert.deepEqual(vind(vast, 'scripts/versheid.js').producent.map(p => p.registers), [['DEKKING.json']]);
  assert.equal(vind(vast, 'scripts/versheid.js', 'ander').stand, 'draait', 'de versheid in een andere job wacht niet op deze producent');
});

/* EEN PRODUCENT DIE ALS DUBBELE SLEUTEL WEGVALT, draait in de reeks van zijn
   eigen job ook niet: zijn tweeling draait in een andere job. De lezer erna in
   die job leest hier dus niet wat de keten hem vlak ervoor geeft. */
test('een producent die als dubbele sleutel wegvalt, telt in zijn eigen job als producent die niet draait', t => {
  t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', SCHONE_CODEBOOM);
  const map = fixtureMap({ 'reeks.yml': ['on:', '  pull_request:', 'jobs:',
    '  a:', '    steps:', '      - run: npm run beproeving',
    '  b:', '    steps:', '      - run: npm run beproeving', '      - run: npm run norm'] });
  try {
    const rijen = lokaal.plan({ map, gedekt: new Set() });
    assert.deepEqual(rijen.map(r => r.gat.job + ':' + r.naam + ':' + r.stand).sort(),
      ['a:beproeving:draait', 'b:norm:voorziening']);
    const norm = rijen.find(r => r.naam === 'norm');
    assert.deepEqual(norm.producent, [{ rij: 'reeks.yml:9', doel: 'scripts/beproeving.js', stand: 'weggevallen',
      registers: ['LAATSTE_METING.json', 'BEPROEVING.json'] }]);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* En op de echte keten: de norm van de beproeving-job draait hier niet meer,
   de norm van ci.yml (direct na npm ci, dus op de ingecheckte meting, net als
   hier) wel. Het mechanisme norm.js blijft dus lokaal, via die rij. */
test('de echte keten: de norm na de storm wacht op zijn producent, de norm van ci.yml niet', () => {
  const rijen = lokaal.plan({ alle: true });
  const norm = rijen.filter(r => r.doel === 'scripts/norm.js');
  const beproeving = norm.find(r => r.gat.werkstroom === 'ronde.yml' && r.gat.job === 'beproeving');
  assert.equal(beproeving.stand, 'voorziening');
  assert.ok(beproeving.producent.some(p => p.doel === 'scripts/beproeving.js' && p.registers.includes('LAATSTE_METING.json')),
    JSON.stringify(beproeving.producent));
  assert.deepEqual(norm.filter(r => r.gat.werkstroom === 'ci.yml').map(r => r.stand), ['draait']);
  const m = require('../scripts/bewijsladder').meet().sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/norm.js');
  assert.equal(m.lokaal, true, 'norm.js blijft lokaal via ci.yml');
});

/* EEN WAARDE DIE DE RUNNER ZET EN DE YAML NIET NOEMT. release-image.yml:106
   draait `node scripts/ci-pg-bewijs.js`, zonder `${{` en zonder $GITHUB_ in de
   opdracht. Het script leest zelf GITHUB_SHA, en die zet de runner in elke
   stap. Hier bestaat hij niet, dus het script gooit hier altijd, en toch stond
   de rij op "draait" en telde het Releasebewijs als lokaal. */
test('een script dat zelf een waarde van de runner leest, draait hier niet: het PostgreSQL-bewijs van de release', async () => {
  const rijen = lokaal.plan({ alle: true, gedekt: new Set() });
  const pg = rijen.filter(r => r.doel === 'scripts/ci-pg-bewijs.js');
  assert.deepEqual(pg.map(r => [r.gat.werkstroom, r.gat.job, r.stand]).sort(), [
    ['release-image.yml', 'image', 'niet-lokaal'], ['ronde.yml', 'dekking', 'niet-lokaal']
  ]);
  for (const rij of pg) {
    assert.deepEqual(rij.gat.runnerwaarde, ['GITHUB_SHA']);
    assert.equal(W.oordeel(rij.gat).soortReden, 'runnerwaarde');
    assert.match(rij.waarom, /GITHUB_SHA/);
  }
  /* De andere handeling zelf: zonder de runnerwaarde gooit het script altijd. */
  const r = await lokaalDraai({ opdracht: 'node scripts/ci-pg-bewijs.js', omgeving: {} });
  assert.equal(r.ok, false);
  assert.match(r.uit, /volledige kandidaatcommit/);
  const m = require('../scripts/bewijsladder').meet().sporten.flatMap(s => s.mechanismen)
    .find(x => x.doel === 'scripts/ci-pg-bewijs.js');
  assert.equal(m.lokaal, false, 'het Releasebewijs van de PostgreSQL-bytes draait alleen in de keten');
  /* De native kandidaat zet de run van de runner in zijn manifest; hier zou hij
     een ander pakket bouwen (buildId local-..., repository en workflow null). */
  const nativ = rijen.find(r => r.gat.werkstroom === 'release-native.yml' && r.doel === 'scripts/native-release.js' && / build /.test(r.opdracht));
  assert.equal(nativ.stand, 'niet-lokaal');
  assert.deepEqual(nativ.gat.runnerwaarde, ['GITHUB_REPOSITORY', 'GITHUB_RUN_ATTEMPT', 'GITHUB_RUN_ID', 'GITHUB_WORKFLOW_REF']);
});

test('een runnerwaarde maakt van een matrix geen lokale vorm, en een gewoon script raakt ze niet', () => {
  const map = fixtureMap({ 'm.yml': ['on:', '  pull_request:', 'jobs:', '  m:',
    '    strategy:', '      matrix:', '        deel: [1, 2]', '    steps:',
    '      - run: node scripts/ci-pg-bewijs.js --deel=${{ matrix.deel }}',
    '      - run: node scripts/check.js --deel=${{ matrix.deel }}'] });
  try {
    const rijen = lokaal.plan({ map, gedekt: new Set() });
    const pg = rijen.filter(r => r.doel === 'scripts/ci-pg-bewijs.js');
    assert.deepEqual(pg.map(r => [r.opdracht, r.stand, r.oordeel.soortReden, r.herleid]), [
      ['node scripts/ci-pg-bewijs.js --deel=1', 'niet-lokaal', 'runnerwaarde', false],
      ['node scripts/ci-pg-bewijs.js --deel=2', 'niet-lokaal', 'runnerwaarde', false]],
    'een script dat de runner leest, draait in geen enkel been, en wordt ook niet het hele doel in een keer');
    const check = rijen.filter(r => r.doel === 'scripts/check.js');
    assert.deepEqual(check.map(r => r.gat.runnerwaarde), [[], []]);
    assert.deepEqual(check.map(r => [r.opdracht, r.stand]),
      [['node scripts/check.js --deel=1', 'draait'], ['node scripts/check.js --deel=2', 'draait']], 'de gewone matrixbenen blijven');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* ============================================================================
   MATRIXBENEN IN PLAATS VAN EEN AANGENOMEN VERDELING (stap 14).

   Een `${{ matrix.x }}` las hier als "de keten verdeelt dit", en dan draaide het
   kale doel, zonder een enkel argument. desktop-standard.yml draait
   `npm run desktop:controle -- --width ${{ matrix.width }}` op 1440 en 390;
   hier werd dat `node scripts/desktop-audit.js`, dus alleen 1440 (de standaard
   van het script), en het mechanisme telde toch als lokaal.

   Nu draait elk been met zijn eigen waarde, precies zoals de keten het
   schrijft. Samenvoegen mag alleen waar de verdeling aantoonbaar een verdeling
   is, en wat hier niet af te leiden is, weigert.
   ========================================================================== */
const matrixjob = (matrix, stappen, extra) => ['on:', '  pull_request:', 'jobs:', '  m:',
  ...(matrix ? ['    strategy:', '      matrix:', ...matrix.map(r => '        ' + r)] : []),
  ...(extra || []), '    steps:', ...stappen];
const planVan = regels => {
  const map = fixtureMap({ 'w.yml': regels });
  try { return lokaal.plan({ map, gedekt: new Set(), register: false }); }
  finally { fs.rmSync(map, { recursive: true, force: true }); }
};

test('matrixbenen: een matrix zonder --deel draait per been en wordt nooit het kale doel', () => {
  const rijen = planVan(matrixjob(['width: [1440, 390]'],
    ['      - run: npm run desktop:controle -- --width ${{ matrix.width }}']));
  assert.deepEqual(rijen.map(r => [r.opdracht, r.stand, r.herleid]), [
    ['npm run desktop:controle -- --width 1440', 'draait', false],
    ['npm run desktop:controle -- --width 390', 'draait', false]]);
  assert.deepEqual(rijen.map(r => r.gat.been), [{ width: '1440' }, { width: '390' }]);

  /* Ook de omgeving krijgt de waarde van het been, en het been zijn eigen
     voorzieningen: een ref die hier niet bestaat, staat pas na het invullen in
     de opdracht. */
  const metOmgeving = planVan(matrixjob(['width: [1440, 390]'],
    ['      - run: node scripts/check.js', '        env:', '          BREEDTE: ${{ matrix.width }}']));
  assert.deepEqual(metOmgeving.map(r => [r.stand, r.omgeving.BREEDTE]), [['draait', '1440'], ['draait', '390']]);
  const metRef = planVan(matrixjob(['tak: [rtg-bestaat-hier-nergens]'],
    ['      - run: node scripts/check.js --basis=origin/${{ matrix.tak }}']));
  assert.deepEqual(metRef.map(r => [r.opdracht, r.stand]),
    [['node scripts/check.js --basis=origin/rtg-bestaat-hier-nergens', 'voorziening']]);
});

test('matrixbenen: wat hier niet af te leiden is, weigert in plaats van te raden', () => {
  const stap = ['      - run: npm run desktop:controle -- --width ${{ matrix.width }}'];
  const gevallen = {
    'geen matrix in de job': matrixjob(null, stap),
    'een sleutel die de matrix niet heeft': matrixjob(['breedte: [1440, 390]'], stap),
    'include': matrixjob(['width: [1440]', 'include:', '  - width: 390'], stap),
    'exclude': matrixjob(['width: [1440, 390]', 'exclude:', '  - width: 390'], stap),
    'een matrix uit een expressie': ['on:', '  pull_request:', 'jobs:', '  m:', '    strategy:',
      '      matrix: ${{ fromJSON(needs.plan.outputs.breedtes) }}', '    steps:', ...stap],
    'een getal dat GitHub anders schrijft': matrixjob(['width: [1440.0, 390]'], stap),
    'een waarde die de shell anders leest': matrixjob(["width: ['1440;true', 390]"], stap),
    'een voorwaarde op het been': matrixjob(['width: [1440, 390]'],
      ['      - if: matrix.width == 390', '        run: npm run desktop:controle -- --width ${{ matrix.width }}']),
    'een expressie die meer doet dan lezen': matrixjob(['width: [1440, 390]'],
      ['      - run: npm run desktop:controle -- --width ${{ fromJSON(matrix.width) }}']),
    'de job leest de matrix elders': matrixjob(['width: [1440, 390]'], stap,
      ['    continue-on-error: ${{ matrix.width == 390 }}'])
  };
  for (const [naam, regels] of Object.entries(gevallen)) {
    const rijen = planVan(regels);
    assert.deepEqual(rijen.map(r => [r.stand, r.oordeel.soortReden]), [['niet-lokaal', 'ketenwaarde']], naam);
    assert.match(rijen[0].opdracht, /\$\{\{/, naam + ': de opdracht blijft zoals de keten hem schrijft');
    assert.match(rijen[0].waarom, /matrix/, naam + ': de reden noemt de matrix');
    if (/clude/.test(naam)) assert.match(rijen[0].waarom, /include of exclude/, naam);
  }
});

/* SAMENVOEGEN ALLEEN BIJ --deel=${{ matrix.x }}/N MET x PRECIES 1..N, en alleen
   op een doel dat --deel met scripts/lib/delen.js leest (ontleedDeel en
   verdeel). De samengevoegde vorm is --deel=1/1 en niet het kale doel: een
   doel zonder --deel is een ANDERE handeling. scripts/test-runner.js doet dan
   de volle ronde (r. 167 en 430), scripts/a11y.js velt dan zelf het oordeel
   (r. 65). Met 1/1 blijft het de deelvorm van elk been, over de vereniging van
   alle benen: indeling(lijst, 1) is de hele lijst. */
test('matrixbenen: samenvoegen alleen bij --deel=${{ matrix.x }}/N met x precies 1..N', () => {
  /* Het doel is scripts/a11y.js: dat verdeelt met scripts/lib/delen.js en laadt
     niets dat een waarde van de runner leest. scripts/e2e.js laadt
     test/lib/coturn.js, en in een job zonder coturn is het daardoor hier een
     andere handeling (herstelronde 6); dat staat onderaan apart. */
  const e2e = '      - run: node scripts/a11y.js --deel=${{ matrix.deel }}/5';
  const benen = (opdracht, waarden) => waarden.map(k => opdracht.replaceAll('${{ matrix.deel }}', k));
  const gevallen = [
    ['1..5 over vijf', matrixjob(['deel: [1, 2, 3, 4, 5]'], [e2e]), ['node scripts/a11y.js --deel=1/1'], true],
    ['in een andere volgorde', matrixjob(['deel: [5, 3, 1, 2, 4]'], [e2e]), ['node scripts/a11y.js --deel=1/1'], true],
    ['npm, met een omleiding', matrixjob(['deel: [1, 2, 3, 4, 5]'],
      ['      - run: npm run a11y -- --deel=${{ matrix.deel }}/5 2>&1']), ['npm run a11y -- --deel=1/1 2>&1'], true],
    ['drie van de vijf', matrixjob(['deel: [1, 2, 3]'], [e2e]),
      benen('node scripts/a11y.js --deel=${{ matrix.deel }}/5', ['1', '2', '3']), false],
    ['vanaf nul', matrixjob(['deel: [0, 1, 2, 3, 4]'], [e2e]),
      benen('node scripts/a11y.js --deel=${{ matrix.deel }}/5', ['0', '1', '2', '3', '4']), false],
    ['de matrix ook elders in de opdracht', matrixjob(['deel: [1, 2, 3, 4]'],
      ['      - run: node scripts/a11y.js --deel=${{ matrix.deel }}/4 --meting=m/deel-${{ matrix.deel }}.json']),
      benen('node scripts/a11y.js --deel=${{ matrix.deel }}/4 --meting=m/deel-${{ matrix.deel }}.json', ['1', '2', '3', '4']), false],
    ['een doel zonder de verdeelregel', matrixjob(['deel: [1, 2, 3, 4]'],
      ['      - run: node scripts/check.js --deel=${{ matrix.deel }}/4']),
      benen('node scripts/check.js --deel=${{ matrix.deel }}/4', ['1', '2', '3', '4']), false],
    ['de matrix ook in de omgeving', matrixjob(['deel: [1, 2, 3, 4, 5]'], [e2e, '        env:', '          DEEL: ${{ matrix.deel }}']),
      benen('node scripts/a11y.js --deel=${{ matrix.deel }}/5', ['1', '2', '3', '4', '5']), false],
    ['een deel dat geen eigen woord is', matrixjob(['deel: [1, 2, 3, 4, 5]'],
      ['      - run: node scripts/a11y.js --deel=${{ matrix.deel }}/5,x']),
      benen('node scripts/a11y.js --deel=${{ matrix.deel }}/5,x', ['1', '2', '3', '4', '5']), false]
  ];
  for (const [naam, regels, verwacht, samen] of gevallen) {
    const rijen = planVan(regels);
    assert.deepEqual(rijen.map(r => r.opdracht), verwacht, naam);
    assert.ok(rijen.every(r => r.stand === 'draait' && r.herleid === samen), naam + ': ' + JSON.stringify(rijen.map(r => [r.stand, r.herleid])));
    if (samen) assert.deepEqual(rijen[0].gat.samengevoegd, { naam: 'deel', totaal: 5 }, naam);
  }
  /* De e2e voegt net zo samen, maar zonder coturn in de job beslist CI in
     test/lib/coturn.js: in de keten gooit dat bestand, hier slaat het over. */
  const zonder = planVan(matrixjob(['deel: [1, 2, 3, 4, 5]'], ['      - run: node scripts/e2e.js --deel=${{ matrix.deel }}/5']));
  assert.deepEqual(zonder.map(r => [r.opdracht, r.stand, r.oordeel.soortReden, r.gat.samengevoegd]),
    [['node scripts/e2e.js --deel=1/1', 'niet-lokaal', 'runnersluiting', { naam: 'deel', totaal: 5 }]]);
});

/* PER BEEN, OOK WAAR SAMENVOEGEN MAG. De Slotsuite draait de schermtoetsen
   zoals ci.yml: elk been zijn eigen deel met zijn eigen journaal, en daarna
   voegt het oordeel die journalen samen (scripts/slotsuite.js). Daar is
   --deel=1/1 een andere handeling: een journaal in plaats van vijf, en geen
   been meer dat leeg kan blijven. Wie per been vraagt, krijgt dus de benen,
   met de waarde ingevuld zoals in elk ander been; zonder die vraag blijft de
   samenvoeging van de lokale keten wat hij was. */
test('matrixbenen: wie per been vraagt, krijgt de benen, ook waar samenvoegen mag', () => {
  /* scripts/a11y.js en niet scripts/e2e.js: zie de toets hierboven. */
  const tekst = matrixjob(['deel: [1, 2, 3, 4, 5]'], ['      - run: npm run a11y -- --deel=${{ matrix.deel }}/5 2>&1',
    '        env:', "          A11Y_STRICT: '1'"]).join('\n') + '\n';
  const [gat, ...meer] = W.poortenVan('w.yml', tekst).filter(g => g.doel === 'scripts/a11y.js');
  assert.equal(meer.length, 0);
  assert.deepEqual(W.benen(gat).map(g => g.opdracht), ['npm run a11y -- --deel=1/1 2>&1'], 'zonder de vraag samengevoegd');
  const benen = W.benen(gat, { perBeen: true });
  const delen = ['1', '2', '3', '4', '5'];
  assert.deepEqual(benen.map(g => g.opdracht), delen.map(k => 'npm run a11y -- --deel=' + k + '/5 2>&1'));
  assert.deepEqual(benen.map(g => g.been), delen.map(deel => ({ deel })));
  assert.ok(benen.every(g => !g.samengevoegd && W.oordeel(g).lokaal && W.stapOmgeving(g).A11Y_STRICT === '1'),
    'elk been draait hier, met de omgeving van de stap');
  const kaal = W.poortenVan('w.yml', matrixjob(null, ['      - run: node scripts/a11y.js']).join('\n') + '\n')[0];
  assert.deepEqual(W.benen(kaal, { perBeen: true }), [kaal], 'een stap zonder matrix blijft zichzelf');
  assert.deepEqual(W.benen(gat, 3).map(g => g.opdracht), ['npm run a11y -- --deel=1/1 2>&1'],
    'een index uit flatMap is geen vraag om benen');
  /* Een been erft de lezingen van zijn stap, en met coturn in de job de
     voorziening die erbij hoort. */
  const metCoturn = matrixjob(['deel: [1, 2]'], ['      - run: sudo apt-get install -y coturn',
    '      - run: npm run e2e -- --deel=${{ matrix.deel }}/2']).join('\n') + '\n';
  const e2e = W.benen(W.poortenVan('w.yml', metCoturn).find(g => g.doel === 'scripts/e2e.js'), { perBeen: true });
  assert.equal(e2e.length, 2);
  assert.ok(e2e.every(g => W.oordeel(g).lokaal && g.voorzieningen.includes('programma:turnserver')), JSON.stringify(e2e.map(g => g.voorzieningen)));
});

/* De echte werkstromen, op een machine waar alles staat (geen peiling): de
   twee breedtes van desktop-standard draaien allebei, de vijf delen van de
   schermtoetsen worden een samenvoeging, de vier a11y-delen blijven vier benen
   (ze schrijven elk hun eigen meting), en de zware toets houdt zijn
   --bestanden. Geen rij uit een matrixstap is een kale aanroep van het doel. */
test('matrixbenen: de echte werkstromen draaien elk been, of voegen alleen een verdeling samen', () => {
  const rijen = lokaal.plan({ alle: true, gedekt: new Set(), register: false, voorziening: () => ({ er: true }) });
  const van = (ws, job, begin) => rijen.filter(r => r.gat.werkstroom === ws && r.gat.job === job && r.opdracht.startsWith(begin));
  assert.deepEqual(van('desktop-standard.yml', 'all-screens', 'npm run desktop:controle').map(r => [r.opdracht, r.stand]), [
    ['npm run desktop:controle -- --width 1440', 'draait'], ['npm run desktop:controle -- --width 390', 'draait']]);
  assert.deepEqual(van('ci.yml', 'schermen', 'npm run e2e').map(r => [r.opdracht, r.stand, r.herleid]),
    [['npm run e2e -- --deel=1/1 2>&1', 'draait', true]]);
  assert.deepEqual(van('ci.yml', 'a11y', 'node scripts/a11y.js').map(r => r.opdracht), [1, 2, 3, 4].map(k =>
    'node scripts/a11y.js --deel=' + k + '/4 --meting=a11ymeting/deel-' + k + '.json'));
  assert.ok(van('ci.yml', 'a11y', 'node scripts/a11y.js').every(r => r.omgeving.A11Y_STRICT === '1' && r.stand === 'draait'));
  assert.deepEqual(van('ci.yml', 'zware', 'npm run test:deel').map(r => r.opdracht),
    ['npm run test:deel -- --bestanden=ast-grens.test.js --zonder-ijkingen 2>&1']);
  for (const r of rijen.filter(x => x.gat.been || x.gat.samengevoegd))
    assert.notEqual(r.opdracht, 'node ' + r.doel, r.gat.werkstroom + ':' + r.gat.regel + ' is het kale doel geworden');
});

/* EEN SAMENGESTELD npm-SCRIPT ALS PRODUCENT. `npm run afbouw:software` is een
   `&&`-reeks die met `npm test` begint, en `npm test` schrijft SUITE.json. De
   producentregel kende alleen een schrijver met een eigen script als doel, dus
   een lezer van SUITE.json na de afbouw wachtte nergens op. */
test('een samengesteld npm-script schrijft wat zijn delen schrijven: de afbouw schrijft SUITE.json', () => {
  /* De job zet coturn neer zoals de toetsjobs van ci.yml: zonder dat is de
     afbouw hier een andere handeling (herstelronde 6), en dat staat onderaan. */
  const map = fixtureMap({ 'reeks.yml': ['on:', '  pull_request:', 'jobs:', '  reeks:', '    steps:',
    '      - run: sudo apt-get install -y coturn',
    '      - run: npm run afbouw:software', '        env:', '          DATABASE_URL: postgresql://127.0.0.1:1/rtgtest',
    '      - run: npm run versheid'],
  'kaal.yml': ['on:', '  pull_request:', 'jobs:', '  kaal:', '    steps:', '      - run: npm run afbouw:software'] });
  try {
    const rijen = lokaal.plan({ map, gedekt: new Set() });
    const afbouw = rijen.find(r => r.opdracht === 'npm run afbouw:software' && r.gat.werkstroom === 'reeks.yml');
    assert.equal(afbouw.gat.samengesteld, true);
    assert.equal(afbouw.stand, 'voorziening', 'zonder bereikbare PostgreSQL draait de afbouw hier niet');
    const versheid = rijen.find(r => r.doel === 'scripts/versheid.js');
    assert.equal(versheid.stand, 'voorziening', String(versheid.waarom));
    assert.deepEqual(versheid.producent.map(p => [p.rij, p.registers.includes('SUITE.json')]), [['reeks.yml:7', true]]);
    const kaal = rijen.find(r => r.gat.werkstroom === 'kaal.yml');
    assert.deepEqual([kaal.stand, kaal.oordeel.soortReden], ['niet-lokaal', 'runnersluiting']);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* In de keten heeft de runner geen database, geen opslagkeuze en geen poort
   van een ontwikkelaar. Hier erfde elke poort de shell: een DATABASE_URL
   daarin liet een poort die de keten op SQLite draait hier op PostgreSQL
   draaien. Wat de stap zelf zet, blijft staan, ook als het leeg is. */
test('de shell van de ontwikkelaar lekt geen opslag of poort in een poort; de stap zelf wel', async () => {
  const namen = ['DATABASE_URL', 'PG_URL', 'REDIS_URL', 'RTG_STORE', 'RTG_DATA_DIR', 'PORT'];
  const was = Object.fromEntries(namen.map(n => [n, process.env[n]]));
  const kind = async omgeving => {
    const r = await lokaalDraai({ opdracht: 'node -e console.log(JSON.stringify(process.env))', omgeving });
    assert.equal(r.ok, true, r.uit);
    return JSON.parse(r.uit.trim().split('\n').pop());
  };
  try {
    for (const n of namen) process.env[n] = 'van-de-ontwikkelaar';
    const kaal = await kind({ RTG_PROEF: 'stap' });
    for (const n of namen) assert.equal(kaal[n], undefined, n + ' komt uit de shell en niet uit de stap');
    assert.equal(kaal.RTG_PROEF, 'stap');
    assert.equal(kaal.PATH, process.env.PATH, 'de rest van de omgeving blijft');
    const eigen = await kind({ DATABASE_URL: 'postgresql://localhost:5432/stap', RTG_STORE: 'sqlite', PG_URL: '' });
    assert.equal(eigen.DATABASE_URL, 'postgresql://localhost:5432/stap');
    assert.equal(eigen.RTG_STORE, 'sqlite');
    assert.equal(eigen.PG_URL, '', 'leeg gezet door de stap is iets anders dan afwezig');
    assert.equal(eigen.REDIS_URL, undefined);
  } finally {
    for (const n of namen) if (was[n] === undefined) delete process.env[n]; else process.env[n] = was[n];
  }
});

/* NIET ALLEEN DE OPSLAG. Ook de haken van dit huis kwamen uit de shell mee:
   RTG_VERVAL_VANDAAG liet normverval (ronde.yml, job beproeving) hier zakken op
   een schuld die in de keten niet verlopen is, RTG_VERVAL_WORTEL las een andere
   NORM.json, RTG_METEN_OP_VUILE_BOOM opende een grendel. Wat eruit gaat, is
   elke naam die de code van dit huis leest plus de naamruimten RTG_, GITHUB_,
   RUNNER_ en NODE_; de machine en de proceslijn van het afbouwslot blijven.

   WISSELVALLIG, EN WAAROM (herstelronde 5). Hij zakte in een volle ronde van
   dit bestand soms: de uitvoer van de draai zonder haken hield na regel 181
   van 273 op. normverval.js deed process.exit(main()), en in een pijp schrijft
   node stdout asynchroon; bleef de lezer achter, dan ging de rest verloren.
   Dat is in normverval.js hersteld (test/normverval.test.js). Hier wordt nu de
   HELE uitvoer vergeleken en niet de laatste zes regels, en het plan peilt de
   machine niet: dat de rij hier draait, hangt dan niet af van wat er staat. */
test('geen haak uit de shell bereikt een poort die hier telt: normverval in de beproeving-job', async () => {
  const rij = lokaal.plan({ alle: true, gedekt: new Set(), voorziening: () => ({ er: true }) })
    .find(r => r.gat.werkstroom === 'ronde.yml' && r.gat.job === 'beproeving' && r.doel === 'scripts/normverval.js');
  assert.ok(rij, 'de vervalstap van de beproeving-job staat in het plan');
  assert.equal(rij.stand, 'draait');
  assert.equal(rij.omgeving.RTG_BASIS, undefined, 'deze stap zet zelf geen RTG_BASIS');
  const haken = {
    RTG_VERVAL_VANDAAG: '2099-12-31', RTG_VERVAL_WORTEL: os.tmpdir(), RTG_BASIS: 'abc1234',
    RTG_DELTA_WORTEL: os.tmpdir(), RTG_METEN_OP_VUILE_BOOM: '1', RTG_TREDEPROEF_N: '1',
    DEMO_PASS: 'uit-de-shell', NODE_OPTIONS: '--max-old-space-size=64', LOCAL_AI_URL: 'http://127.0.0.1:9',
    GITHUB_TOKEN: 'uit-de-shell', GITHUB_SHA: 'abc1234', RUNNER_TEMP: os.tmpdir()
  };
  const blijft = { RTG_AFBOUW_SLOT_ACTIEF: '1', HTTPS_PROXY: 'http://127.0.0.1:9', NODE_EXTRA_CA_CERTS: '/dev/null' };
  const was = Object.fromEntries([...Object.keys(haken), ...Object.keys(blijft)].map(n => [n, process.env[n]]));
  const zonder = await lokaalDraai(rij);
  try {
    Object.assign(process.env, haken, blijft);
    const env = lokaal.kindOmgeving(rij);
    for (const n of Object.keys(haken)) assert.equal(env[n], undefined, n + ' komt uit de shell en niet uit de stap');
    for (const [n, v] of Object.entries(blijft)) assert.equal(env[n], v, n + ' is de machine of de proceslijn, geen haak');
    assert.equal(env.RTG_BEPROEVING_NODE_MAJOR, rij.omgeving.RTG_BEPROEVING_NODE_MAJOR, 'wat de stap zet, gaat mee');
    assert.equal(env.PATH, process.env.PATH);
    /* En de uitslag zelf: met de haken in de shell dezelfde als zonder. Op de
       oude kindOmgeving gaf RTG_VERVAL_VANDAAG hier exit 1. */
    const met = await lokaalDraai(rij);
    assert.equal(met.code, zonder.code, met.uit);
    assert.ok(zonder.uit.length > 1000, 'er is uitvoer om te vergelijken');
    assert.equal(met.uit, zonder.uit);
  } finally {
    for (const [n, v] of Object.entries(was)) if (v === undefined) delete process.env[n]; else process.env[n] = v;
  }
});

/* `${{ github.token }}` is het token van de run zelf en dus net zo goed een
   geheim als `${{ secrets.GITHUB_TOKEN }}`. Het heette `ketenwaarde`, en een
   herleiding van ketenwaarden zou dan ooit een token mogen invullen. */
/* EEN ALIAS IS OOK EEN LEZING. De meting van de haken ving alleen
   `process.env.X` en `process.env['X']`; twaalf namen die de code via een alias
   leest, gingen uit de shell mee naar rijen die een echte server starten. */
/* CodeQL op PR #794: de alias ging de regex in met alleen het dollarteken
   ontsnapt. Een alias uit een destructurering was toen vrije tekst (alles na
   de dubbele punt), en met haakjes erin werd dat een groep: de lezing gaf dan
   de inhoud van die groep terug als omgevingsnaam. Een alias is letterlijke
   tekst. Sinds het naherstel van de slotkeuring is de alias de naam voor het
   is-teken (de toets hieronder), en gaat de standaardwaarde de regex niet
   meer in; van de regex-tekens kan alleen het dollarteken nog in een alias
   staan, en dat geval staat hier. */
test('een alias met regex-tekens is letterlijke tekst en stuurt de lezing niet', () => {
  const bron = ['const { env: e = (STD) } = process;', 'const t = e = STD.GEHEIM;'].join('\n');
  assert.deepEqual([...W.omgevingsNamen(bron)], []);
  // De gewone alias met een dollarteken blijft werken.
  assert.deepEqual([...W.omgevingsNamen('const $e = process.env;\n$e.MET_DOLLAR;')], ['MET_DOLLAR']);
});

/* Naherstel van de slotkeuring, vondst 5: de bron hierboven heeft een alias,
   en dat is `e`, niet de tekst `e = (STD)`. Met alles na de dubbele punt als
   alias zag de lezing `e.NAAM` daarna niet, voor en na de ontsnapping: een
   hernoemde `env` met een standaardwaarde las stil niets. De alias is de naam
   voor het is-teken; de standaardwaarde is er geen. */
test('een alias uit process met een standaardwaarde is de naam voor het is-teken', () => {
  const namen = bron => [...W.omgevingsNamen(bron)].sort();
  for (const standaard of ['reserve', '(STD)', '(a, b)', 'f(1)', 'a[0]'])
    assert.deepEqual(namen('const { env: e = ' + standaard + ' } = process;\ne.GITHUB_SHA; e["OOK"];'), ['GITHUB_SHA', 'OOK'], standaard);
  assert.deepEqual(namen('const { env = reserve, argv } = process;\nenv.KORT;'), ['KORT'], 'zonder hernoeming, met een standaardwaarde');
  assert.deepEqual(namen('const { argv, env: $o = reserve } = process;\n$o.MET_DOLLAR;'), ['MET_DOLLAR']);
  /* De standaardwaarde zelf is geen alias, en een andere sleutel ook niet. */
  assert.deepEqual(namen('const { env: e = STD } = process;\nSTD.GEHEIM; reserve.NIET;'), []);
  assert.deepEqual(namen('const { argv: e = env } = process;\ne.NIET; env.OOK_NIET;'), []);
  assert.deepEqual(namen('const { omgeving: env } = process;\nenv.NIET;'), [], 'env als nieuwe naam van iets anders');
});

test('een naam die de code via een alias leest, is ook een haak', () => {
  const bron = [
    "function ronde(env = process.env) { return env.ALLEEN_ALIAS + env['OOK_ALIAS']; }",
    "async function main({ env = process.env, root } = {}) { return env.IN_DESTRUCTURERING; }",
    'const omgeving = process.env;', 'const t = omgeving.LOS_ALIAS;',
    'const { env: e } = process;', 'e.VIA_PROCESS;',
    "const { GEDESTRUCTUREERD, ANDER: hernoemd, MET_STANDAARD = '1', ...rest } = process.env;",
    'opties.env.NIET_DIT_ALIAS; env.length; e.message;'
  ].join('\n');
  const namen = W.omgevingsNamen(bron);
  for (const n of ['ALLEEN_ALIAS', 'OOK_ALIAS', 'IN_DESTRUCTURERING', 'LOS_ALIAS', 'VIA_PROCESS', 'GEDESTRUCTUREERD', 'ANDER', 'MET_STANDAARD'])
    assert.ok(namen.has(n), n);
  for (const n of ['NIET_DIT_ALIAS', 'length', 'message', 'rest']) assert.ok(!namen.has(n), n);
  /* En op de echte rijen: de namen die de tegenkeuring in de zaakwig, de
     activering en de tredeproef zag binnenkomen. */
  const lek = { BANK_OPDRACHT_RONDE_MS: '50', BANK_RONDE_MS: '50', STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_dev',
    STRIPE_SANDBOX_SECRET_KEY: 'sk_dev', STRIPE_SANDBOX_CONNECT_ACCOUNT: 'acct_dev', TURN_USER: 'u', TURN_PASS: 'p',
    TURN_CREDENTIAL_TTL: '1', STUN_URL: 'stun:dev', STUN_PUBLIC_HOST: 'dev', STUN_FALLBACK_GOOGLE: '1', ROLPROEF_MAX: '1' };
  const rijen = lokaal.plan({ alle: true, gedekt: new Set() });
  for (const doel of ['scripts/zaakwig.js', 'scripts/activering.js', 'scripts/tredeproef.js']) {
    const rij = rijen.find(r => r.doel === doel && r.gat.werkstroom === 'ronde.yml');
    const env = lokaal.kindOmgeving(rij, { ...process.env, ...lek });
    assert.deepEqual(Object.keys(lek).filter(k => k in env), [], doel);
  }
});

/* DE NPM-CONFIGURATIE VAN DE SHELL. npm zet `npm_config_node_options` bij
   `npm run` om in NODE_OPTIONS voor het script, en vijf van de zes rijen die
   op deze tak lokaal gingen tellen, zijn `npm run ...:vast`. Zo kwam de heap
   van de shell via een omweg alsnog binnen. De proxy van npm blijft; een andere
   registry niet, want dat is een andere bron (`npm audit`) en de runner heeft
   de standaard. */
test('een npm-rij krijgt de npm-configuratie van de shell niet mee, behalve de proxy', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-npmproef-'));
  const namen = ['npm_config_node_options', 'NPM_CONFIG_SCRIPT_SHELL', 'NODE_OPTIONS', 'npm_config_https_proxy', 'npm_config_registry'];
  const was = Object.fromEntries(namen.map(n => [n, process.env[n]]));
  try {
    fs.writeFileSync(path.join(map, 'package.json'), JSON.stringify({ name: 'npmproef', private: true, scripts: {
      toon: 'node -e "console.log(JSON.stringify({ opties: process.env.NODE_OPTIONS || null }))"' } }));
    Object.assign(process.env, { npm_config_node_options: '--max-old-space-size=123', NPM_CONFIG_SCRIPT_SHELL: '/bin/false',
      NODE_OPTIONS: '--max-old-space-size=124', npm_config_https_proxy: 'http://127.0.0.1:9', npm_config_registry: 'https://registry.npmjs.org/' });
    const rij = { opdracht: 'npm --prefix ' + map + ' run -s toon', omgeving: {} };
    const env = lokaal.kindOmgeving(rij);
    for (const n of ['npm_config_node_options', 'NPM_CONFIG_SCRIPT_SHELL', 'NODE_OPTIONS', 'npm_config_registry']) assert.equal(env[n], undefined, n);
    assert.equal(env.npm_config_https_proxy, 'http://127.0.0.1:9', 'de proxy van npm is de machine');
    const r = await lokaalDraai(rij);
    assert.equal(r.ok, true, r.uit);
    assert.deepEqual(JSON.parse(r.uit.trim().split('\n').pop()), { opties: null }, 'het script ziet geen NODE_OPTIONS uit de npm-configuratie');
  } finally {
    for (const [n, v] of Object.entries(was)) if (v === undefined) delete process.env[n]; else process.env[n] = v;
    fs.rmSync(map, { recursive: true, force: true });
  }
});

/* Een naam van dit huis, de runner of node gaat niet mee, en sinds de
   toelaatlijst ook geen naam die niemand leest: wat niet als machine, netwerk,
   gereedschap of proceslijn op de lijst staat, blijft in de shell. En wat de
   stap zelf zet, wint van de shell, ook voor een naam van de machine. */
test('een naam in de naamruimte van dit huis of de runner gaat niet mee, en een naam die niemand leest ook niet; de stap wint van de shell', () => {
  const vreemd = ['RTG_ZZ_NIEMAND_LEEST_DIT', 'GITHUB_ZZ_NIEMAND_LEEST_DIT', 'RUNNER_ZZ_NIEMAND_LEEST_DIT', 'NODE_ZZ_NIEMAND_LEEST_DIT',
    'ZZ_NIEMAND_LEEST_DIT'];
  const basis = { PATH: process.env.PATH, TZ: 'Pacific/Kiritimati', LANG: 'nl_NL.UTF-8' };
  for (const n of vreemd) basis[n] = 'uit-de-shell';
  const kaal = lokaal.kindOmgeving({ omgeving: {} }, basis);
  for (const n of vreemd) assert.equal(kaal[n], undefined, n);
  /* Sinds herstelronde 8 de tijdzone en de taal van de runner, niet die van de machine. */
  assert.deepEqual([kaal.TZ, kaal.LANG], ['Etc/UTC', 'C.UTF-8'], 'de klok en de taal van de runner');
  const stap = lokaal.kindOmgeving({ omgeving: { TZ: 'Europe/Amsterdam', LANG: 'nl_NL.UTF-8', ZZ_NIEMAND_LEEST_DIT: 'stap' } }, basis);
  assert.deepEqual([stap.TZ, stap.LANG, stap.ZZ_NIEMAND_LEEST_DIT], ['Europe/Amsterdam', 'nl_NL.UTF-8', 'stap'], 'wat de stap zet, wint');
});

/* EEN TOELAATLIJST EN GEEN METING. De meting van gelezen namen zag een naam
   niet die de code leest via een omgevingsobject als argument
   (`maakSmsSandbox(process.env)` en dan `e.SMS_SANDBOX`, `ontvangst({ env })`
   en dan `env.MOLLIE_PROFILE_ID`, `fondsEconomie({ env })` en dan
   `omgeving.RTF_LOKAAL`). Die gingen mee naar rijen die een echte server
   starten: met SMS_SANDBOX=1 in de shell draaide de zaakwig hier met een
   sms-weg die in de keten uit staat. CI, GITHUB_ACTIONS en RUNNER_* gaan nooit
   mee, ook niet uit de YAML; een stap die er zelf een zet, draait hier niet. */
test('het kind krijgt alleen de machine en wat de YAML zet, in de lokale keten en in de Slotsuite', async () => {
  const shell = { SMS_SANDBOX: '1', RTF_LOKAAL: 'Fonds uit de shell', MOLLIE_PROFILE_ID: 'pfl_shell',
    npm_config_node_options: '--max-old-space-size=66', SENTRY_DSN: 'https://x@example.invalid/1', NODE_PATH: '/tmp',
    CI: 'true', GITHUB_ACTIONS: 'true', RUNNER_TEMP: os.tmpdir(), RTG_ZZ_PROXY: 'http://127.0.0.1:9',
    /* De taal van de shell gaat sinds herstelronde 8 ook niet mee: VAST zet die van de runner. */
    LC_ALL: 'C.UTF-8' };
  const machine = { HOME: os.homedir(), TERM: 'xterm', HTTPS_PROXY: 'http://127.0.0.1:9',
    no_proxy: 'localhost', SSL_CERT_FILE: '/dev/null', GIT_SSL_CAINFO: '/dev/null', PLAYWRIGHT_BROWSERS_PATH: os.tmpdir(),
    RTG_AFBOUW_RUN_ID: 'ouder' };
  const namen = Object.keys(shell).concat(Object.keys(machine));
  const was = Object.fromEntries(namen.map(n => [n, process.env[n]]));
  const rij = lokaal.plan({ alle: true, gedekt: new Set() })
    .find(r => r.gat.werkstroom === 'ronde.yml' && r.doel === 'scripts/zaakwig.js');
  assert.ok(rij, 'de zaakwig staat in het plan');
  const sms = 'console.log(JSON.stringify({ sms: require("./server/sms-sandbox").mode, env: process.env }))';
  try {
    Object.assign(process.env, shell, machine);
    const env = lokaal.kindOmgeving(rij);
    for (const n of Object.keys(shell)) assert.equal(env[n], undefined, n + ' komt uit de shell en niet uit de YAML');
    for (const [n, v] of Object.entries(machine)) assert.equal(env[n], v, n + ' is de machine');
    for (const [n, v] of Object.entries(rij.omgeving)) assert.equal(env[n], v, n + ' zet de YAML zelf');
    /* En de vaste configuratie voor git en npm (herstelronde 6), en verder niets. */
    const { VAST } = require('../scripts/lib/kindomgeving');
    for (const [n, v] of Object.entries(VAST)) assert.equal(env[n], v, n + ' is de vaste configuratie');
    assert.deepEqual(Object.keys(env).filter(n => !(n in process.env) && !(n in rij.omgeving) && !(n in VAST)), []);
    /* De kinderen zelf: de lokale keten en de Slotsuite, en de sms-weg van de server. */
    const kind = await lokaalDraai({ opdracht: "node -e '" + sms + "'", omgeving: { STAP: 'ja', CI: 'uit-de-yaml' } });
    const slot = await slotDraai(process.execPath, ['-e', sms], { STAP: 'ja' });
    for (const r of [kind, slot]) {
      assert.equal(r.ok, true, r.uit);
      const uit = JSON.parse(r.uit.trim().split('\n').pop());
      assert.equal(uit.sms, 'uit', 'de sms-weg staat uit, zoals op de runner');
      for (const n of Object.keys(shell)) assert.equal(uit.env[n], undefined, n);
      assert.equal(uit.env.STAP, 'ja');
      assert.equal(uit.env.HTTPS_PROXY, machine.HTTPS_PROXY);
    }
  } finally {
    for (const [n, v] of Object.entries(was)) if (v === undefined) delete process.env[n]; else process.env[n] = v;
  }
  /* Een stap die zelf een naam van de runner zet, draait hier niet. */
  for (const [naam, waarde] of [['CI', "'true'"], ['GITHUB_ACTIONS', "'true'"], ['RUNNER_SHA', 'abc1234']]) {
    const [gat] = W.poortenVan('fixture.yml', ['on:', '  pull_request:', 'jobs:', '  a:', '    steps:',
      '      - run: node scripts/check.js', '        env:', '          ' + naam + ': ' + waarde].join('\n'));
    assert.equal(W.oordeel(gat).soortReden, 'runnerwaarde', naam);
    assert.match(W.oordeel(gat).reden, new RegExp(naam));
  }
});

test('het token van de keten is een geheim, ook zonder `secrets.`', () => {
  for (const [waarde, verwacht] of [
    ['${{ github.token }}', 'geheim'], ['${{github.token}}', 'geheim'],
    ['${{ secrets.GITHUB_TOKEN }}', 'geheim'], ["${{ inputs.token || secrets.RESERVE }}", 'geheim'],
    ['${{ github.sha }}', 'ketenwaarde'], ['${{ github.token_naam }}', 'ketenwaarde']
  ]) {
    const [gat] = W.poortenVan('fixture.yml', [
      'on:', '  pull_request:', 'jobs:', '  bewijs:', '    steps:',
      '      - run: node scripts/check.js', '        env:', '          TOKEN: ' + waarde
    ].join('\n'));
    assert.equal(W.oordeel(gat).soortReden, verwacht, waarde);
    assert.ok(W.oordeel(gat).reden, waarde);
  }
});

/* WAAR DRAAIT DE STAP? De lokale keten draaide elke stap in de wortel, op deze
   machine. Een job met `working-directory: motor`, een `container:` of
   `runs-on: windows-latest` heette dan `draait`, ook herleid (de fixture van de
   derde tegenkeuring, met de deltapoort in alle drie). In de keten zakt de
   eerste op een ontbrekende module, en draaien de andere twee in een ander
   image of op een ander besturingssysteem. */
test('een stap in een werkmap, een container of op een ander platform draait hier niet als een stap in de wortel', async () => {
  const basis = '        env:\n          RTG_BASIS: ${{ github.event.pull_request.base.sha }}';
  const map = fixtureMap({ 'wd.yml': ['name: wd', 'on:', '  workflow_dispatch:', 'jobs:',
    '  map:', '    runs-on: ubuntu-latest', '    defaults:', '      run:', '        working-directory: motor',
    '    steps:', '      - run: node scripts/deltapoort.js --toon', basis,
    '  container:', '    runs-on: ubuntu-latest', '    container: node:20-alpine',
    '    steps:', '      - run: node scripts/deltapoort.js --toon', basis, "          X: '1'",
    '  windows:', '    runs-on: windows-latest',
    '    steps:', '      - run: node scripts/deltapoort.js --toon', basis, "          X: '2'"] });
  try {
    const rijen = lokaal.plan({ map, alle: true, gedekt: new Set() });
    const van = job => rijen.find(r => r.gat.job === job);
    assert.deepEqual(rijen.map(r => [r.gat.job, r.stand, r.oordeel.soortReden]).sort(), [
      ['container', 'niet-lokaal', 'container'], ['map', 'niet-lokaal', 'doel-weg'], ['windows', 'niet-lokaal', 'platform']]);
    assert.equal(van('map').doel, 'motor/scripts/deltapoort.js', 'het doel heet naar zijn pad vanaf de wortel');
    assert.match(van('windows').waarom, /windows-latest/);
    assert.match(van('container').waarom, /node:20-alpine/);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }

  const oordeel = (jobRegels, stapRegels, opdracht, wsRegels) => {
    const [gat] = W.poortenVan('fixture.yml', ['on:', '  pull_request:', ...(wsRegels || []), 'jobs:', '  a:', ...jobRegels,
      '    steps:', '      - run: ' + (opdracht || 'node scripts/check.js'), ...(stapRegels || [])].join('\n'));
    return Object.assign(W.oordeel(gat), { gat });
  };
  for (const label of ['macos-15', 'windows-latest', 'ubuntu-24.04-arm', 'ubuntu-slim', "'${{ matrix.os }}'", '[self-hosted, linux]'])
    assert.equal(oordeel(['    runs-on: ' + label]).soortReden, 'platform', label);
  for (const label of ['ubuntu-latest', 'ubuntu-24.04', 'ubuntu-22.04'])
    assert.equal(oordeel(['    runs-on: ' + label]).lokaal, true, label);
  assert.equal(oordeel(['    container:', '      image: node:26']).soortReden, 'container');

  /* De werkmap: van de stap, anders van de job, anders van de werkstroom. */
  const motor = oordeel([], ['        working-directory: motor'], 'cargo test --locked');
  assert.equal(motor.lokaal, true);
  assert.equal(motor.gat.werkmap, 'motor');
  assert.equal(motor.gat.doel, 'cargo test (in motor)', 'een doel zonder pad zegt in welke map');
  assert.equal(oordeel(['    defaults:', '      run:', '        working-directory: motor']).gat.doel, 'motor/scripts/check.js');
  assert.equal(oordeel([], [], undefined, ['defaults:', '  run:', '    working-directory: motor']).gat.doel, 'motor/scripts/check.js');
  const terug = oordeel(['    defaults:', '      run:', '        working-directory: motor'], ['        working-directory: .']);
  assert.deepEqual([terug.lokaal, terug.gat.doel, terug.gat.werkmap], [true, 'scripts/check.js', ''], 'de stap wint van de job');
  for (const wd of ['bestaat-hier-niet', '../buiten', '/tmp', "'${{ inputs.map }}'"])
    assert.equal(oordeel([], ['        working-directory: ' + wd]).soortReden, 'werkmap', wd);

  /* De checkout: een tweede checkout, een andere repo of een andere commit is andere code. */
  const co = (w, extra) => ['      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
    ...(w ? ['        with:', ...w.map(x => '          ' + x)] : []), ...(extra || [])];
  const metCheckout = (checkouts, stapRegels) => {
    const [gat] = W.poortenVan('fixture.yml', ['on:', '  pull_request:', 'jobs:', '  a:', '    steps:', ...checkouts,
      '      - run: node scripts/check.js', ...(stapRegels || [])].join('\n'));
    return Object.assign(W.oordeel(gat), { gat });
  };
  const tooling = metCheckout(co(['path: tooling', 'ref: ${{ github.sha }}']).concat(co(['path: candidate'])),
    ['        working-directory: tooling']);
  assert.equal(tooling.soortReden, 'checkout');
  assert.equal(tooling.gat.doel, 'scripts/check.js', 'in een tweede checkout van deze repo blijft het hetzelfde mechanisme');
  assert.equal(metCheckout(co(['path: tooling'])).soortReden, 'werkmap', 'in de wortel staat dan geen checkout van deze repo');
  assert.equal(metCheckout(co(['ref: ${{ inputs.candidate }}'])).soortReden, 'checkout');
  assert.equal(metCheckout(co(['repository: iemand/anders'])).soortReden, 'checkout');
  assert.equal(metCheckout(co(['ref: ${{ github.sha }}', 'fetch-depth: 0'])).lokaal, true);
  assert.equal(metCheckout(co()).lokaal, true);
  /* Twee checkouts op hetzelfde pad (slotherstel, tegenkeuring 3, code). In de
     keten vervangt de tweede de boom van de eerste. Hier telde de eerste: met
     eerst de commit van de run en daarna main heette de stap lokaal, terwijl
     de keten hem op main draait. Welke boom er na twee checkouts staat, leest
     deze regel niet: in beide volgordes niet-lokaal, met de reden. */
  for (const [eerste, tweede] of [['${{ github.sha }}', 'main'], ['main', '${{ github.sha }}'], ['${{ github.sha }}', '${{ github.sha }}']]) {
    const dubbel = metCheckout(co(['ref: ' + eerste]).concat(co(['ref: ' + tweede])));
    assert.deepEqual([dubbel.lokaal, dubbel.soortReden], [false, 'checkout'], eerste + ' en daarna ' + tweede);
    assert.match(dubbel.reden, /2 keer uit in de wortel/, eerste + ' en daarna ' + tweede);
  }
  const kaalDubbel = metCheckout(co().concat(co(['path: .'])));
  assert.match(kaalDubbel.reden, /2 keer uit in de wortel/, 'zonder ref, en `path: .` is de wortel');
  /* Naherstel van de slotkeuring, vondst 4: "hetzelfde pad" vergeleek
     letterlijke paden. actions/checkout lost `path:` op tegen de werkruimte,
     dus een expressie of een absoluut pad kan de wortel zijn: met de commit
     van de run en daarna main in `${{ github.workspace }}` heette de stap
     lokaal. Een pad dat hier niet te lezen is of buiten de werkruimte valt, is
     niet-lokaal, op welke checkout voor de stap het ook staat. */
  for (const pad of ['${{ github.workspace }}', '${{ env.WAAR }}', '/home/runner/work/r/r', '../buiten', 'x/../..', '~/elders']) {
    for (const reeks of [co(['ref: ${{ github.sha }}']).concat(co(['ref: main', 'path: ' + pad])), co(['path: ' + pad]).concat(co(['ref: main'])), co(['path: ' + pad])]) {
      const elders = metCheckout(reeks);
      assert.deepEqual([elders.lokaal, elders.soortReden], [false, 'checkout'], pad);
      assert.ok(elders.reden.startsWith('de job checkt voor deze stap uit in ' + JSON.stringify(pad) + ', een expressie of een pad buiten de werkruimte'), pad + ': ' + elders.reden);
    }
  }
  /* En een tweede checkout in een map van de boom waarin de stap draait.
     `path: scripts` naast de wortel vervangt scripts/ van de eerste (de stap
     `node scripts/check.js` vindt zijn script daar niet meer), en `path:
     tooling` zet er een map bij die hier niet staat. Dat heette "een ander
     pad" en dus lokaal. Nu niet-lokaal, in elke volgorde, met de map erbij;
     het blijft een andere reden dan twee keer op hetzelfde pad. */
  for (const [reeks, binnen] of [
    [co(['ref: ${{ github.sha }}']).concat(co(['ref: main', 'path: scripts'])), /^de job checkt voor deze stap ook uit in scripts\/, binnen de wortel van de werkruimte waar de stap draait/],
    [co(['path: scripts']).concat(co()), /^de job checkt voor deze stap ook uit in scripts\/, binnen de wortel van de werkruimte waar de stap draait/],
    [co().concat(co(['repository: iemand/anders', 'path: scripts/lib'])), /ook uit in scripts\/lib\/, binnen de wortel/],
    [co().concat(co(['path: tooling'])), /ook uit in tooling\/, binnen de wortel/],
    [co().concat(co(['path: tooling'])).concat(co(['path: candidate'])), /ook uit in tooling\/, candidate\/, binnen de wortel/]
  ]) {
    const erin = metCheckout(reeks);
    assert.deepEqual([erin.lokaal, erin.soortReden], [false, 'checkout'], String(binnen));
    assert.match(erin.reden, binnen);
  }
  /* Net zo onder een eigen map: tooling/sub ligt in tooling/, tooling-b en
     candidate niet. Daar blijft de reden dat de stap in een tweede checkout
     draait, en twee keer tooling/ blijft twee keer op hetzelfde pad. */
  const inTooling = reeks => metCheckout(reeks, ['        working-directory: tooling']).reden;
  assert.match(inTooling(co(['path: tooling']).concat(co(['path: tooling/sub']))), /ook uit in tooling\/sub\/, binnen tooling\/ waar de stap draait/);
  assert.match(inTooling(co(['path: tooling']).concat(co(['path: tooling-b']))), /^de stap draait in tooling\/, een tweede checkout/);
  assert.match(tooling.reden, /^de stap draait in tooling\/, een tweede checkout/, 'een checkout naast de map van de stap is er geen in');
  assert.match(inTooling(co(['path: tooling']).concat(co(['path: tooling', 'ref: main']))), /2 keer uit in tooling\//);
  const erna = W.poortenVan('fixture.yml', ['on:', '  pull_request:', 'jobs:', '  a:', '    steps:', ...co(),
    '      - run: node scripts/check.js', ...co(['ref: main'])].join('\n'))[0];
  assert.equal(W.oordeel(erna).lokaal, true, 'een checkout NA de stap raakt hem niet');

  /* En in het plan: de werkmap staat in de vorm, de sleutel en de map van draai(). */
  const twee = fixtureMap({ 'cargo.yml': ['on:', '  pull_request:', 'jobs:',
    '  wortel:', '    steps:', '      - run: cargo test --locked',
    '  motor:', '    steps:', '      - run: cargo test --locked', '        working-directory: motor'] });
  try {
    /* De peiling is hier vervangen. De stap in motor/ vraagt het kanaal dat
       rust-toolchain.toml pint, en dat stond op de ontwikkelmachine wel
       en op de runner van de toetsscherf niet: daar zakte deze toets op
       'motor:voorziening' (PR #794, 22 december 2026). Wat deze regels
       bewaken is de vorm en de sleutel, niet wat er op de machine staat; dat
       de rij het gepinde kanaal vraagt, staat er nu met zoveel woorden bij. */
    const gevraagd = new Set();
    const peil = staat => naam => { gevraagd.add(naam); return staat(naam) ? { er: true } : { er: false, hoe: 'niet op deze machine' }; };
    const rijen = lokaal.plan({ map: twee, alle: true, gedekt: new Set(), voorziening: peil(() => true) });
    assert.deepEqual(rijen.map(r => r.gat.job + ':' + r.stand).sort(), ['motor:draait', 'wortel:draait'],
      'dezelfde opdracht in een andere map is geen dubbel en geen dubbele sleutel');
    assert.match(rijen.find(r => r.gat.job === 'motor').sleutel, / @motor$/);
    assert.ok([...gevraagd].some(n => /^rust:\d+\.\d+\.\d+$/.test(n)), 'de stap in motor/ vraagt het kanaal uit rust-toolchain.toml');
    const zonder = lokaal.plan({ map: twee, alle: true, gedekt: new Set(), voorziening: peil(n => !n.startsWith('rust:')) });
    assert.deepEqual(zonder.map(r => r.gat.job + ':' + r.stand).sort(), ['motor:voorziening', 'wortel:voorziening'],
      'zonder het gedeelde gepinde kanaal draait geen van beide stappen');
  } finally { fs.rmSync(twee, { recursive: true, force: true }); }
  const r = await lokaalDraai({ opdracht: "node -e 'console.log(process.cwd())'", omgeving: {}, gat: { werkmap: 'motor' } });
  assert.equal(r.ok, true, r.uit);
  assert.equal(r.uit.trim(), path.join(__dirname, '..', 'motor'));
});

/* DEZELFDE OPDRACHT IN EEN JOB MET EEN ANDERE INRICHTING (herstelronde 5). De
   sleutel van een rij is werkstroom, opdracht, omgeving en werkmap, en niet of
   de job eerder bouwt of hoe diep hij uitcheckt. Dezelfde opdracht in twee jobs
   van een werkstroom viel dan als dubbele sleutel weg: de rij na een bouw en
   met de hele geschiedenis stond nergens, ook niet in lokaalNiet, en het doel
   telde lokaal via de kale rij. Nu krijgt de tweede rij bij een andere
   inrichting een eigen sleutel, en staat hij met zijn eigen bouwsel in het
   plan. Dezelfde inrichting blijft een dubbele sleutel. */
test('dezelfde opdracht in een job die eerder bouwt of dieper uitcheckt, valt niet als dubbele sleutel weg', () => {
  const co = diepte => ['      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1', ...(diepte === undefined ? [] : ['        with:', '          fetch-depth: ' + diepte])];
  const map = fixtureMap({ 'a.yml': ['on:', '  pull_request:', 'jobs:',
    '  kaal:', '    steps:', ...co(), '      - run: node scripts/ast-scan.js',
    '  gebouwd:', '    steps:', ...co(0), '      - run: npm run build', '      - run: node scripts/ast-scan.js',
    '  diep:', '    steps:', ...co(0), '      - run: node scripts/ast-scan.js',
    '  ook-kaal:', '    steps:', ...co(), '      - run: node scripts/ast-scan.js'] });
  try {
    const rijen = lokaal.plan({ map, alle: true, gedekt: new Set(), register: false, voorziening: () => ({ er: true }) })
      .filter(r => r.doel === 'scripts/ast-scan.js');
    assert.deepEqual(rijen.map(r => r.gat.job).sort(), ['diep', 'gebouwd', 'kaal'], 'de kale tweeling valt weg, de andere inrichtingen niet');
    const per = Object.fromEntries(rijen.map(r => [r.gat.job, r]));
    assert.deepEqual(rijen.map(r => r.gat.job + ':' + r.stand).sort(), ['diep:draait', 'gebouwd:draait', 'kaal:draait'],
      'en geen van de drie is een tweeling van de ander: hun vorm verschilt in de inrichting');
    assert.equal(per.gebouwd.bouwVooraf, true, 'de rij na de bouw ziet het bouwsel, zoals in de keten');
    assert.equal(per.kaal.bouwVooraf, false);
    assert.notEqual(per.gebouwd.sleutel, per.kaal.sleutel);
    assert.equal(per.kaal.sleutel, 'a.yml node scripts/ast-scan.js {}', 'de eerste houdt de sleutel die hij had');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* DE ECHTE KETEN: release-native.yml draait zijn job op macos-15. Daar telde
   test/native-artifact.test.js als lokaal, terwijl een macOS-profiel niet
   besloten is (D8). En de stappen in tooling/ en candidate/ (ronde.yml,
   mutationproof.yml) draaien in een tweede checkout. */
test('de echte keten: de macOS-job en de tweede checkouts draaien hier niet, en hun doelen houden hun naam', () => {
  const rijen = lokaal.plan({ alle: true, gedekt: new Set() });
  const native = rijen.filter(r => r.gat.werkstroom === 'release-native.yml' && r.gat.job === 'native');
  assert.ok(native.length >= 1);
  for (const rij of native) assert.equal(rij.oordeel.soortReden, 'platform', rij.gat.regel + ' ' + rij.opdracht);
  assert.ok(native.some(r => r.doel === 'test/native-artifact.test.js'));
  const tooling = rijen.filter(r => r.gat.werkmap === 'tooling');
  assert.ok(tooling.length >= 4, 'ronde.yml heeft vier stappen in tooling/');
  for (const rij of tooling) {
    assert.equal(rij.stand, 'niet-lokaal');
    assert.equal(rij.oordeel.soortReden, 'checkout');
    assert.match(rij.doel, /^scripts\/output(?:collect|proof)\.js$/);
  }
});

/* NIET EEN OPSOMMING VAN SCHRIJFWIJZEN. `secrets['X']` en `github['token']`
   heetten gewone ketenwaarde, en `toJSON(secrets)` en `toJSON(github)` geven
   alle geheimen, of de hele context met het token, in een keer. Elke
   verwijzing naar `secrets` is een geheim, en `github` alleen niet als hij een
   vaste eigenschap leest die niet `token` is. Ook in de opdracht zelf. */
test('een geheim is elke verwijzing naar secrets of naar het token, in elke schrijfwijze', () => {
  const gat = (opdracht, waarde) => W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:', '  bewijs:', '    steps:', '      - run: ' + opdracht,
    ...(waarde === undefined ? [] : ['        env:', '          T: ' + waarde])].join('\n'))[0];
  for (const waarde of ["${{ secrets['GITHUB_TOKEN'] }}", '${{ secrets [ "X" ] }}', "${{ github['token'] }}",
    "${{ github [ 'TOKEN' ] }}", '${{ GITHUB.TOKEN }}', '${{ Secrets.X }}', '${{ toJSON(secrets) }}',
    '${{ toJSON(github) }}', "${{ github[format('{0}', 'token')] }}", "${{ inputs.x || secrets['RESERVE'] }}"])
    assert.equal(W.oordeel(gat('node scripts/check.js', waarde)).soortReden, 'geheim', waarde);
  for (const waarde of ["${{ github['sha'] }}", '${{ github.event.pull_request.base.sha }}', '${{ github.token_naam }}',
    "${{ contains(inputs.x, 'secrets') }}", '${{ inputs.secrets }}', "${{ format('github.token') }}"])
    assert.equal(W.oordeel(gat('node scripts/check.js', waarde)).soortReden, 'ketenwaarde', waarde);
  assert.equal(W.oordeel(gat("node scripts/check.js --t=${{ secrets['X'] }}")).soortReden, 'geheim', 'een geheim in de opdracht');
  assert.equal(W.oordeel(gat('node scripts/check.js --t=${{ github.sha }}')).soortReden, 'ketenwaarde');
});

/* `DATABASE_URL: ''` (ronde.yml, performance-debt) zet de database juist UIT.
   Dat las als "deze poort vraagt PostgreSQL", en dan peilde het plan de
   DATABASE_URL uit de shell voor een stap die er nooit een gebruikt. */
test('een lege DATABASE_URL of REDIS_URL vraagt geen voorziening', () => {
  for (const [regel, verwacht] of [
    ["DATABASE_URL: ''", []], ['DATABASE_URL: ""', []], ["REDIS_URL: ''", []],
    ['DATABASE_URL: postgresql://localhost:5432/x', ['postgres']], ['REDIS_URL: redis://localhost:6379', ['redis']]
  ]) {
    const [gat] = W.poortenVan('fixture.yml', [
      'on:', '  push:', 'jobs:', '  bewijs:', '    env:', '      ' + regel,
      '    steps:', '      - run: node scripts/check.js'
    ].join('\n'));
    assert.deepEqual(gat.voorzieningen, verwacht, regel);
    assert.equal(Object.keys(W.stapOmgeving(gat)).length, 1, regel + ': de stap geeft de waarde nog steeds mee');
  }
});

/* ============================================================================
   DE HERLEIDING: EEN WAARDE DIE DE KETEN ZELF LEEG GEEFT, EN NIETS ANDERS

   `${{ github.event.pull_request.base.sha }}` is bij push en workflow_dispatch
   leeg; dan zoekt scripts/lib/basis.js zelf het aftakpunt. Alleen die ene
   expressie, alleen als hele waarde in de omgeving, alleen in een werkstroom die
   een van die twee gebeurtenissen kent, en alleen zonder `if:` ervoor. Al het
   andere blijft ketenwaarde, en er wordt nooit een sha ingevuld.
   ========================================================================== */
const BASIS_SHA = '${{ github.event.pull_request.base.sha }}';
function basisGat(env, opties) {
  const o = opties || {};
  return W.poortenVan('fixture.yml', [
    'on:', ...(o.on || ['  push:']),
    'jobs:',
    ...(o.voor || []),
    '  keur:', ...(o.jobRegels || []), '    steps:',
    '      - run: ' + (o.opdracht || 'node scripts/check.js'),
    ...(o.stapIf ? ['        if: ' + o.stapIf] : []),
    '        env:', ...Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)
  ].join('\n')).find(g => g.job === 'keur');
}

const CURE_BASIS_SHA = "${{ github.event.pull_request.base.sha || github.event.before || '' }}";
test('CURE-basis wordt uitsluitend als lege dispatchwaarde herleid', () => {
  const gat = basisGat({ RTG_BASIS: BASIS_SHA, RTG_CURE_BASIS: CURE_BASIS_SHA }, { on: ['  pull_request:', '  push:', '  workflow_dispatch:'] });
  assert.equal(W.oordeel(gat).lokaal, true, 'De exacte CURE-dispatchvorm moet lokaal uitvoerbaar blijven');
  assert.deepEqual(gat.herleiding.find(h => h.naam === 'RTG_CURE_BASIS'), {
    naam: 'RTG_CURE_BASIS', atoom: CURE_BASIS_SHA, waarde: '', vorm: 'workflow_dispatch',
    eist: ['gitref:origin/main', 'schone-checkout']
  });
  assert.deepEqual(W.stapOmgeving(gat), { RTG_BASIS: '', RTG_CURE_BASIS: '' });
  assert.ok(gat.herleiding.every(h => h.vorm === 'workflow_dispatch'), 'Alle waarden moeten bij dezelfde gebeurtenis horen');
});
test('CURE-basis verzint geen lege PR- of push-basis en omzeilt geen voorwaarden', () => {
  for (const opties of [{on:['  push:']}, {on:['  pull_request:']},
    {on:['  workflow_call:']}, {on:['  schedule:', "    - cron: '0 3 * * *'"]},
    {on:['  workflow_dispatch:'],stapIf:'always()'},
    {on:['  workflow_dispatch:'],opdracht:'export RTG_CURE_BASIS=HEAD~1\n          node scripts/check.js'}]) {
    const gat = basisGat({RTG_CURE_BASIS:CURE_BASIS_SHA},opties);
    assert.equal(W.oordeel(gat).lokaal,false, 'Een echte of onbekende CURE-basis mag nooit tot leeg worden herleid');
    assert.deepEqual(gat.herleiding,[]);
  }
  for (const env of [{ ANDERE_BASIS:CURE_BASIS_SHA },
    { RTG_CURE_BASIS:CURE_BASIS_SHA.replace("''",'github.sha') },
    { RTG_CURE_BASIS:CURE_BASIS_SHA,BASH_ENV:'opstart.sh' }]) {
    const gat=basisGat(env,{on:['  workflow_dispatch:']});
    assert.equal(W.oordeel(gat).lokaal,false, 'Een echte of onbekende CURE-basis mag nooit tot leeg worden herleid');
    assert.deepEqual(gat.herleiding,[]);
  }
});

test('de herleidingstabel is gesloten: bekende lege waarden en nooit een sha', () => {
  assert.deepEqual(W.HERLEIDING.map(h => [h.atoom, h.waarde, [...h.vormen], [...h.eist]]),
    [[BASIS_SHA, '', ['push', 'workflow_dispatch'], ['gitref:origin/main', 'schone-checkout']],
      [CURE_BASIS_SHA, '', ['workflow_dispatch'], ['gitref:origin/main', 'schone-checkout']]]);
  assert.ok(Object.isFrozen(W.HERLEIDING) && W.HERLEIDING.every(h => Object.isFrozen(h)));
  assert.throws(() => W.HERLEIDING.push({ atoom: '${{ github.sha }}', waarde: 'HEAD' }), TypeError);
});

test('alleen de exacte base.sha wordt herleid; elke andere ketenwaarde blijft keten', () => {
  const herleid = basisGat({ RTG_BASIS: BASIS_SHA });
  assert.equal(W.oordeel(herleid).lokaal, true);
  assert.deepEqual(herleid.herleiding.map(h => [h.naam, h.waarde, h.vorm]), [['RTG_BASIS', '', 'push']]);
  assert.deepEqual(W.stapOmgeving(herleid), { RTG_BASIS: '' }, 'aanwezig en leeg, zoals de keten hem geeft');
  assert.equal(herleid.env.RTG_BASIS, BASIS_SHA, 'de YAML-omgeving zelf blijft wat er staat');

  for (const [waarde, reden] of [
    ['${{ github.event.pull_request.head.sha }}', 'ketenwaarde'],
    ['${{github.event.pull_request.base.sha}}', 'ketenwaarde'],
    ['${{ github.event.pull_request.base.sha || github.sha }}', 'ketenwaarde'],
    ['x${{ github.event.pull_request.base.sha }}', 'ketenwaarde'],
    ['${{ github.event.merge_group.base_sha }}', 'ketenwaarde'],
    ['${{ inputs.basis }}', 'ketenwaarde'],
    ['${{ github.run_id }}', 'ketenwaarde'],
    ['${{ github.sha }}', 'ketenwaarde'],
    ['${{ secrets.BASIS }}', 'geheim']
  ]) {
    const gat = basisGat({ RTG_BASIS: waarde });
    assert.equal(W.oordeel(gat).soortReden, reden, waarde);
    assert.deepEqual(gat.herleiding, [], waarde);
    assert.deepEqual(W.stapOmgeving(gat), {}, waarde + ' gaat niet mee, ook niet leeg');
  }
  /* Een herleide waarde naast een die het niet is: de stap blijft keten. */
  const gemengd = basisGat({ RTG_BASIS: BASIS_SHA, RTG_KANDIDAAT: '${{ inputs.candidate }}' });
  assert.equal(W.oordeel(gemengd).soortReden, 'ketenwaarde');
  /* En in de opdracht zelf is het geen omgevingswaarde maar een argument. */
  const inOpdracht = basisGat({ RTG_BASIS: BASIS_SHA }, { opdracht: 'node scripts/check.js --basis=' + BASIS_SHA });
  assert.equal(W.oordeel(inOpdracht).soortReden, 'ketenwaarde');
  assert.deepEqual(inOpdracht.herleiding, []);
});

test('de herleiding vraagt een gebeurtenis waarin de keten de waarde zelf leeg geeft, zonder if ervoor', () => {
  for (const on of [['  pull_request:'], ['  schedule:', "    - cron: '0 3 * * *'"], ['  workflow_call:'],
    ['  workflow_run:', '    workflows: [CI]']]) {
    const gat = basisGat({ RTG_BASIS: BASIS_SHA }, { on });
    assert.equal(W.oordeel(gat).soortReden, 'ketenwaarde', on[0]);
    assert.deepEqual(gat.herleiding, [], on[0]);
  }
  const dispatch = basisGat({ RTG_BASIS: BASIS_SHA }, { on: ['  pull_request:', '  workflow_dispatch:'] });
  assert.equal(W.oordeel(dispatch).lokaal, true);
  assert.equal(dispatch.herleiding[0].vorm, 'workflow_dispatch', 'de vorm is wat de werkstroom kent');
  /* EEN PUSH MET EEN FILTER draait de keten op een tak niet (of alleen als
     bepaalde paden veranderen). Eerst herleidden ze alle drie tot de pushvorm. */
  for (const on of [['  push:', '    branches: [ main ]', '  pull_request:'], ['  push:', '    tags: [ "v*" ]', '  pull_request:'],
    ['  push:', "    branches-ignore: [ '**' ]"], ['  push:', '    paths: [ "scripts/**" ]']]) {
    const gat = basisGat({ RTG_BASIS: BASIS_SHA }, { on });
    assert.equal(W.oordeel(gat).soortReden, 'ketenwaarde', on.join(' '));
    assert.deepEqual(gat.herleiding, [], on.join(' '));
    assert.deepEqual(W.stapOmgeving(gat), {}, on.join(' '));
  }
  /* Met workflow_dispatch ernaast draait de keten hem wel op een tak, en dan is
     dat de vorm; de push op main niet. */
  const beide = basisGat({ RTG_BASIS: BASIS_SHA }, { on: ['  push:', '    branches: [ main ]', '  workflow_dispatch:'] });
  assert.deepEqual(beide.herleiding.map(h => h.vorm), ['workflow_dispatch']);
  const kaal = basisGat({ RTG_BASIS: BASIS_SHA }, { on: ['  push:', '  pull_request:'] });
  assert.deepEqual(kaal.herleiding.map(h => h.vorm), ['push'], 'een push zonder filter draait op elke tak');

  const voorwaarde = [
    { stapIf: "github.event_name == 'pull_request'" },
    { jobRegels: ['    if: always()'] },
    { jobRegels: ['    needs: plan'], voor: ['  plan:', "    if: github.event_name == 'pull_request'", '    steps:', '      - run: npm ci'] },
    { jobRegels: ['    needs: [ bestaat-niet ]'] }
  ];
  for (const opties of voorwaarde) {
    const gat = basisGat({ RTG_BASIS: BASIS_SHA }, opties);
    assert.equal(W.oordeel(gat).soortReden, 'ketenwaarde', JSON.stringify(opties));
    assert.deepEqual(gat.herleiding, [], JSON.stringify(opties));
  }
  const zonder = basisGat({ RTG_BASIS: BASIS_SHA },
    { jobRegels: ['    needs: plan'], voor: ['  plan:', '    steps:', '      - run: npm ci'] });
  assert.equal(W.oordeel(zonder).lokaal, true, 'een needs zonder if verandert niets');
});

/* HET RUN-BLOK, NIET ALLEEN DE OPDRACHT. De lokale ronde voert de losse
   opdracht uit, de keten het hele blok. Een `export` of `unset` een regel eerder
   gaf de opdracht in de keten een andere waarde dan de lege die hier wordt
   ingevuld, en toch heette de rij herleid. Elk geval hieronder was herleid
   voordat alleenDezeOpdracht() er stond. */
function blokGat(run, opties) {
  const o = opties || {};
  return W.poortenVan('fixture.yml', [
    'on:', '  push:', '  workflow_dispatch:', ...(o.wsRegels || []), 'jobs:', '  keur:', ...(o.jobRegels || []), '    steps:',
    ...(o.voor || []),
    '      - run: |', ...run.map(r => '          ' + r),
    ...(o.stapRegels || []),
    '        env:', '          RTG_BASIS: ' + BASIS_SHA, ...(o.env || []).map(r => '          ' + r)
  ].join('\n')).find(g => g.job === 'keur' && /scripts\/check\.js/.test(g.opdracht));
}

test('een run-blok met meer dan de ene opdracht wordt niet herleid', () => {
  const geweigerd = [
    [['export RTG_BASIS=HEAD~1', 'node scripts/check.js']],
    [['export RTG_BASIS="${{ github.event.before }}"', 'node scripts/check.js']],
    [['unset RTG_BASIS', 'node scripts/check.js']],
    [['echo voorbereiden', 'node scripts/check.js'], {}, 'ook een onschuldige regel: het blok is meer dan de opdracht'],
    [['node scripts/check.js', 'echo klaar'], {}, 'ook erna'],
    [['RTG_BASIS=HEAD~1 node scripts/check.js'], {}, 'de opdracht zet de naam zelf'],
    [['env RTG_BASIS=HEAD~1 node scripts/check.js']],
    [["bash -c 'RTG_BASIS=HEAD~1 node scripts/check.js'"], {}, 'een poort die de naam zelf noemt'],
    [['node scripts/check.js'], { env: ['BASH_ENV: ./zet-basis.sh'] }, 'bash leest eerst een opstartbestand'],
    [['node scripts/check.js'], { stapRegels: ['        shell: pwsh'] }],
    [['node scripts/check.js'], { jobRegels: ['    defaults:', '      run:', '        shell: python {0}'] }],
    [['node scripts/check.js'], { voor: ['      - run: echo "RTG_BASIS=HEAD~1" >> "$GITHUB_ENV"'] }, 'een eerdere stap schrijft de omgeving van de job'],
    [['node scripts/check.js'], { wsRegels: ['defaults:', '  run:', '    shell: pwsh'] }, 'de shell van de hele werkstroom'],
    [['node scripts/check.js'], { env: ['ENV: ./zet-basis.sh'] }, 'sh leest ENV zoals bash BASH_ENV leest'],
    [['node scripts/check.js'], { voor: ['      - uses: derde/zet-basis@0123456789abcdef0123456789abcdef01234567'] },
      'een action kan de omgeving van de job zetten (core.exportVariable)'],
    [['node scripts/check.js'], { voor: ['      - uses: actions/checkout@v7'] }, 'een bekende action, maar niet vastgepind'],
    [['node scripts/check.js'], { voor: ['      - run: node scripts/zet-basis-bestaat-niet.js'] }, 'een eerder script dat hier niet te lezen is'],
    [['node scripts/check.js'], { voor: ['      - run: node scripts/lib/werkstroom.js'] }, 'een eerder script dat GITHUB_ENV noemt']
  ];
  for (const [run, opties, waarom] of geweigerd) {
    const gat = blokGat(run, opties);
    const wie = JSON.stringify([run, opties || {}]) + (waarom ? ' (' + waarom + ')' : '');
    assert.ok(gat, wie + ': de poort hoort gevonden te worden');
    assert.deepEqual(gat.herleiding, [], wie);
    assert.equal(W.oordeel(gat).lokaal, false, wie);
    /* Een opdracht met een toewijzing ervoor is voor deze meter geen poort; de
       rest is een poort met een waarde uit de keten. */
    if (gat.soort === 'toets') assert.equal(W.oordeel(gat).soortReden, 'ketenwaarde', wie);
    assert.equal(W.stapOmgeving(gat).RTG_BASIS, undefined, wie + ': geen lege RTG_BASIS die de keten zo niet geeft');
  }
  assert.ok(geweigerd.filter(([run, o]) => blokGat(run, o).soort === 'toets').length >= 9,
    'de weigering hoort over poorten te gaan, niet over wat de meter toch al geen poort noemt');
  /* En wat het niet raakt: commentaar draait niet, `shell: bash` is de shell
     die de keten al gebruikt, en een eerdere stap zonder $GITHUB_ENV verandert
     de omgeving van deze stap niet. */
  for (const [run, opties] of [
    [['# de deltapoort', 'node scripts/check.js']],
    [['node scripts/check.js'], { wsRegels: ['defaults:', '  run:', '    shell: bash'] }],
    [['node scripts/check.js'], { stapRegels: ['        shell: bash'] }],
    [['node scripts/check.js'], { voor: ['      - run: npm ci'] }],
    [['node scripts/check.js'], { voor: ['      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
      '      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce', '      - run: npm run check'] }]
  ]) {
    const gat = blokGat(run, opties);
    const wie = JSON.stringify([run, opties || {}]);
    assert.deepEqual(gat.herleiding.map(h => h.naam), ['RTG_BASIS'], wie);
    assert.equal(W.oordeel(gat).lokaal, true, wie);
  }
});

/* EEN WEGWERPREPO ALS WORTEL. Deze toetsen kozen eerst hun verwachting op de
   stand van deze werkboom (`heeft && schoon ? 'draait' : 'voorziening'`): op een
   schone checkout met origin/main, zoals in de keten, bewaakten ze dan de vuile
   kant niet, en een mutant die de schone checkout altijd aanwezig noemde
   overleefde. Nu meet het plan de repo die de toets zelf schoon of vuil maakt. */
function wegwerpRepo(opties) {
  const { execFileSync } = require('node:child_process');
  const env = Object.fromEntries(Object.entries(process.env).filter(([n]) => !/^GIT_/i.test(n)));
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wortel-'));
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8', env });
  git('init', '-q'); git('config', 'user.email', 'proef@rtg.invalid'); git('config', 'user.name', 'proef');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'a\n');
  git('add', '.'); git('commit', '-q', '-m', 'basis');
  if (!opties || opties.main !== false) git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  return { repo, git, weg: () => fs.rmSync(repo, { recursive: true, force: true }) };
}

test('een herleide rij eist origin/main en een schone checkout, en geeft de lege waarde door over die van de shell heen', t => {
  const gat = basisGat({ RTG_BASIS: BASIS_SHA });
  assert.deepEqual(gat.voorzieningen, ['gitref:origin/main', 'schone-checkout']);
  t.mock.method(W, 'poorten', () => [gat]);
  const { repo, git, weg } = wegwerpRepo();
  const was = process.env.RTG_BASIS;
  try {
    const rij = () => lokaal.plan({ gedekt: new Set(), alle: true, wortel: repo })[0];
    let r = rij();
    assert.equal(r.stand, 'draait', 'schoon en met origin/main: ' + r.waarom);
    assert.equal(r.herleid, false, 'geen matrixvertaling: de opdracht blijft wat er staat');
    assert.equal(r.opdracht, 'node scripts/check.js');
    process.env.RTG_BASIS = 'abc1234';
    assert.equal(lokaal.kindOmgeving(r).RTG_BASIS, '', 'de shell van de ontwikkelaar wint niet van de stap');

    fs.writeFileSync(path.join(repo, 'los.txt'), 'x\n');
    r = rij();
    assert.equal(r.stand, 'voorziening', 'een ongetrackt bestand');
    assert.match(r.waarom, /niet-vastgelegd of ongetrackt werk \(los\.txt\) -- deze vorm keurt de commit/);
    fs.rmSync(path.join(repo, 'los.txt'));
    fs.writeFileSync(path.join(repo, 'a.txt'), 'b\n');
    r = rij();
    assert.equal(r.stand, 'voorziening', 'niet-vastgelegd werk');
    assert.match(r.waarom, /\(a\.txt\)/);
    git('checkout', '-q', '--', 'a.txt');
    assert.equal(rij().stand, 'draait', 'weer schoon');

    git('update-ref', '-d', 'refs/remotes/origin/main');
    r = rij();
    assert.equal(r.stand, 'voorziening');
    assert.match(r.waarom, /^origin\/main bestaat hier niet/);
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');

    /* Via de export: zo stubt test/bewijsladder.test.js de stand. Onleesbaar is
       niet schoon. */
    const stub = t.mock.method(lokaal, 'schoneCheckout', () => ({ schoon: null, bestanden: [] }));
    r = rij();
    assert.equal(r.stand, 'voorziening');
    assert.match(r.waarom, /de stand van de werkboom is hier niet te lezen/);
    assert.deepEqual(stub.mock.calls.map(c => c.arguments[0]), [repo], 'de wortel van het plan, niet deze werkboom');
  } finally {
    weg();
    if (was === undefined) delete process.env.RTG_BASIS; else process.env.RTG_BASIS = was;
  }
});

/* DE HERCONTROLE TIJDENS DE RONDE. Een poort kan de boom vuil maken zonder dat
   het plan dat weet (hij schrijft een bestand dat geen register is). Een latere
   poort die een schone checkout vraagt, kijkt daarom vlak voor hij draait
   opnieuw; die hercontrole stond alleen in ronde() en was niet te toetsen. */
test('een poort na een poort die de boom vuil maakte, draait niet als hij een schone checkout vraagt', async t => {
  t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', SCHONE_CODEBOOM);
  const { repo, weg } = wegwerpRepo();
  const map = fixtureMap({ 'reeks.yml': ['on:', '  push:', 'jobs:',
    '  los:', '    steps:', '      - run: node scripts/ci-keten.js',
    '  keur:', '    steps:', '      - run: node scripts/check.js', '        env:', '          RTG_BASIS: ' + BASIS_SHA] });
  try {
    const register = path.join(map, 'nep.cilokaal');
    const poorten = {};
    for (const r of lokaal.plan({ map, alle: true, gedekt: new Set(), wortel: repo }))
      poorten[r.sleutel] = { ms: r.gat.job === 'los' ? 1 : 400000 };
    fs.writeFileSync(register, JSON.stringify({ poorten }));
    for (const vuil of [false, true]) {
      const rijen = lokaal.plan({ map, alle: true, gedekt: new Set(), register, wortel: repo });
      assert.deepEqual(rijen.map(r => r.gat.job + ':' + r.stand), ['los:draait', 'keur:draait']);
      const gedraaid = [];
      const uit = await lokaalVoerUit(rijen, { bronpoort: bronpoortFixture, wortel: repo, log: () => {}, draai: (rij, wortel) => {
        gedraaid.push(rij.gat.job);
        assert.equal(wortel, repo);
        if (vuil) fs.writeFileSync(path.join(repo, 'los.txt'), 'x\n');
        return { ok: true, code: 0, uit: '', ms: 1 };
      } });
      if (!vuil) {
        assert.deepEqual(gedraaid, ['los', 'keur']);
        assert.equal(uit.gedraaid, 2);
        assert.equal(uit.vuil, 0);
        continue;
      }
      assert.deepEqual(gedraaid, ['los'], 'de herleide poort draait niet op de vuil geworden boom');
      assert.equal(uit.gedraaid, 1);
      assert.equal(uit.vuil, 1, 'de ronde telt dat hij zelf de boom vuil maakte (--eis-schoon)');
      const keur = rijen.find(r => r.gat.job === 'keur');
      assert.equal(keur.stand, 'niet-gedraaid');
      assert.match(keur.waarom, /Kandidaat is niet schoon/);
      assert.equal(uit.boek.ongeldig, true);
      assert.equal(uit.boek.uitvoering, 'fixture');
      assert.deepEqual(Object.keys(uit.boek.poorten), [rijen[0].sleutel], 'alleen wat draaide, staat in het boek');
    }
  } finally {
    weg();
    fs.rmSync(map, { recursive: true, force: true });
  }
});

/* --eis-schoon (herstelronde 6): de keten-laag van de Slotsuite zakt als de
   ronde zelf de boom vuil maakte voor een poort die schoon vraagt. Zonder de
   vlag blijft het ONBEWEZEN met exit 0, zoals voor een ontwikkelaar. */
test('de exitcode: --eis-schoon laat een ronde zakken die zelf de boom vuil maakte, en verder niets', () => {
  const { eindcode } = lokaal;
  assert.equal(typeof eindcode, 'function');
  assert.equal(eindcode('ONBEWEZEN', 1, {}), 0);
  assert.equal(eindcode('ONBEWEZEN', 1, { eisSchoon: true }), 1);
  assert.equal(eindcode('ONBEWEZEN', 0, { eisSchoon: true }), 0, 'een ontbrekende voorziening is iets anders dan een boom die de ronde vuil maakte');
  assert.equal(eindcode('BEWEZEN', 0, { eisSchoon: true }), 0);
  assert.equal(eindcode('ONBEWEZEN', 0, { eisBewezen: true }), 1);
  assert.equal(eindcode('GEZAKT', 0, {}), 1);
  /* Een rij uit het plan die niet liep (naherstel 1): met --eis-schoon gezakt. */
  assert.equal(eindcode('ONBEWEZEN', 0, { eisSchoon: true }, 1), 1);
  assert.equal(eindcode('ONBEWEZEN', 0, {}, 1), 0, 'zonder de vlag blijft het voor een ontwikkelaar ONBEWEZEN');
});

/* DE DRAAD TUSSEN DE VLAG EN DE EXITCODE (herstelronde 7). De laag van de
   Slotsuite geeft --eis-schoon mee en eindcode() zakt met eisSchoon, maar
   dat ronde() de vlag ook leest, toetste niemand: zonder die regel verdween de
   handhaving stil, en de laag bleef groen op een boom die hij zelf vuil
   maakte. */
test('ronde() zakt bij gewijzigde kandidaat met en zonder --eis-schoon', async t => {
  t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', SCHONE_CODEBOOM);
  t.mock.method(console, 'log', () => {});
  const { repo, git, weg } = wegwerpRepo();
  const map = fixtureMap({ 'reeks.yml': ['on:', '  push:', 'jobs:',
    '  los:', '    steps:', '      - run: node scripts/ci-keten.js',
    '  keur:', '    steps:', '      - run: node scripts/check.js', '        env:', '          RTG_BASIS: ' + BASIS_SHA] });
  try {
    const register = path.join(map, 'nep.cilokaal');
    const codes = {};
    for (const vlaggen of [[], ['--eis-schoon']]) for (const vuil of [false, true]) {
      fs.rmSync(path.join(repo, 'los.txt'), { force: true });
      const poorten = {};
      for (const r of lokaal.plan({ map, alle: true, gedekt: new Set(), wortel: repo, register: false }))
        poorten[r.sleutel] = { ms: r.gat.job === 'los' ? 1 : 400000 };
      fs.writeFileSync(register, JSON.stringify({ poorten }));
      const rijen = lokaal.plan({ map, alle: true, gedekt: new Set(), register, wortel: repo });
      assert.deepEqual(rijen.map(r => r.gat.job + ':' + r.stand), ['los:draait', 'keur:draait']);
      const gedraaid = [];
      codes[(vlaggen[0] || 'zonder') + (vuil ? ' vuil' : ' schoon')] = await lokaalRonde({ bronpoort: bronpoortFixture,
        argv: [process.execPath, 'scripts/ci-lokaal.js'].concat(vlaggen), rijen, extern: [], wortel: repo, register, log: () => {},
        draai: rij => {
          gedraaid.push(rij.gat.job);
          if (vuil) fs.writeFileSync(path.join(repo, 'los.txt'), 'x\n');
          return { ok: true, code: 0, uit: '', ms: 1 };
        } });
      assert.deepEqual(gedraaid, vuil ? ['los'] : ['los', 'keur'], 'de ronde draaide zoals voerUit dat doet');
    }
    assert.deepEqual(codes, { 'zonder schoon': 0, 'zonder vuil': 1, '--eis-schoon schoon': 0, '--eis-schoon vuil': 1 });
    /* De basis waartegen keur vergelijkt, staat in het register (refStand). */
    const basis = JSON.parse(fs.readFileSync(register, 'utf8')).oordeel.basis;
    assert.deepEqual(basis.map(b => [b.ref, b.sha, typeof b.bijgewerkt]), [['origin/main', git('rev-parse', 'HEAD').trim(), 'string']]);
  } finally {
    weg();
    fs.rmSync(map, { recursive: true, force: true });
  }
});

/* HOE OUD IS DE BASIS (herstelronde 7, tegenkeuring). gitref:origin/main
   vroeg alleen of de ref bestaat; een origin/main van een fetch van weken
   terug haalde hem ook, terwijl de keten main vers ophaalt. De ronde zegt nu
   welke sha het is en wanneer de ref hier voor het laatst is bijgewerkt. */
test('refStand: de sha van een ref en de tijd van zijn laatste bijwerking, en zonder reflog onbekend', () => {
  const { repo, git, weg } = wegwerpRepo({ main: false });
  try {
    assert.equal(lokaal.refStand('origin/main', repo), null, 'zonder ref');
    git('update-ref', '-m', 'fetch: proef', 'refs/remotes/origin/main', 'HEAD');
    const s = lokaal.refStand('origin/main', repo);
    assert.equal(s.sha, git('rev-parse', 'HEAD').trim());
    assert.ok(Math.abs(Date.parse(s.bijgewerkt) - Date.now()) < 120000, s.bijgewerkt);
    fs.rmSync(path.join(repo, '.git', 'logs', 'refs', 'remotes'), { recursive: true, force: true });
    assert.equal(lokaal.refStand('origin/main', repo).bijgewerkt, null, 'zonder reflog: onbekend, niet nu');
  } finally { weg(); }
});

/* DE NODE VAN EEN STAP: DE LAATSTE SETUP-NODE ERVOOR, EN EEN VERSIEBESTAND DAT
   HIER NIET TE LEZEN IS (herstelronde 7, tegenkeuring). Twee setup-node in een
   job: een stap ertussen draait op de eerste, een stap erna op de tweede. En
   mutationproof.yml en ronde.yml lezen candidate/.nvmrc, een bestand van een
   tweede checkout dat in de werkboom niet bestaat: dat is geen node van deze
   machine, en de rij draait dan niet. Gaf de lezing daar null (geen eis), dan
   telde de rij hier op de node van het profiel. */
test('de node van een stap: de laatste setup-node ervoor, en een versiebestand dat hier niet te lezen is, is geen node van deze machine', () => {
  const doc = W.ontleed(['on:', '  pull_request:', 'jobs:', '  j:', '    runs-on: ubuntu-latest', '    steps:',
    '      - uses: actions/setup-node@v6', '        with:', "          node-version: '22'",
    '      - run: node scripts/wetten.js --a',
    '      - uses: actions/setup-node@v6', '        with:', "          node-version-file: '.nvmrc'",
    '      - run: node scripts/wetten.js --b',
    '      - uses: actions/setup-node@v6', '        with:', '          node-version-file: candidate/.nvmrc',
    '      - run: node scripts/wetten.js --c'].join('\n') + '\n');
  const stappen = doc.jobs.j.steps;
  const nvmrc = fs.readFileSync(path.join(__dirname, '..', '.nvmrc'), 'utf8').trim();
  assert.equal(W.nodeVoor(stappen, stappen[1]), '22', 'tussen de twee: de eerste');
  assert.equal(W.nodeVoor(stappen, stappen[3]), nvmrc, 'na de tweede: de tweede');
  assert.equal(W.nodeVoor(stappen, stappen[5]), 'onleesbaar:candidate/.nvmrc');
  assert.equal(W.nodeVoor(stappen, stappen[0]), null, 'de setup-node zelf heeft er geen voor zich');
  const onleesbaar = lokaal.voorzieningStaat('node:onleesbaar:candidate/.nvmrc', { opdracht: '' }, true);
  assert.equal(onleesbaar.er, false, 'geen node van deze machine');
  /* En zo staat het in de echte werkstromen: elke rij na een setup-node met
     candidate/.nvmrc eist die onleesbare node, en die draait hier dan niet. */
  const kandidaat = W.poorten().filter(g => g.node === 'onleesbaar:candidate/.nvmrc');
  assert.ok(kandidaat.some(g => g.werkstroom === 'mutationproof.yml') && kandidaat.some(g => g.werkstroom === 'ronde.yml'),
    'mutationproof.yml en ronde.yml lezen candidate/.nvmrc');
  for (const g of kandidaat) assert.ok(lokaal.eisenVan(g).includes('node:onleesbaar:candidate/.nvmrc'), g.werkstroom + ':' + g.regel);
});

/* DE GLOBALE NPMRC (herstelronde 7, tegenkeuring). Een kind leest als globale
   configuratie een pad dat niet kan bestaan, en niet de npmrc van de
   installatie (<prefix>/etc/npmrc) waar een ontwikkelaar een registry of
   ignore-scripts kan zetten. Zonder die regel in VAST zei npm hier de
   globale npmrc van deze node. */
test('een kind leest de globale npmrc van de installatie niet', async () => {
  const { spawnSync } = require('node:child_process');
  const r = await lokaalDraai({ opdracht: 'node -e console.log(JSON.stringify(process.env))', omgeving: {} });
  assert.equal(r.ok, true, r.uit);
  const kind = JSON.parse(r.uit.trim().split('\n').pop());
  const npm = spawnSync('npm', ['config', 'get', 'globalconfig'], { cwd: os.tmpdir(), env: kind, encoding: 'utf8', timeout: 60000 });
  assert.equal(npm.stdout.trim(), path.join(os.devNull, 'npmrc'), npm.stderr);
});

/* DE HERLEIDE VORM KEURT DE COMMIT, NIET DE WERKBOOM. De deltapoort keurt het
   verschil tot wat er in de boom staat, ook niet-vastgelegd en ongetrackt werk.
   Een herstel dat alleen in de werkboom stond, gaf hier groen op een HEAD die
   in de keten zakt. Daarom vraagt de herleiding een schone checkout; een
   genegeerd bestand telt niet, want dat keurt de deltapoort ook niet. */
test('een schone checkout: geen niet-vastgelegd en geen ongetrackt werk, een genegeerd bestand mag', () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-checkout-'));
  const git = (...a) => require('node:child_process').execFileSync('git', a, { cwd: repo, encoding: 'utf8' });
  try {
    git('init', '-q'); git('config', 'user.email', 'proef@rtg.invalid'); git('config', 'user.name', 'proef');
    fs.writeFileSync(path.join(repo, '.gitignore'), 'genegeerd.txt\n');
    fs.writeFileSync(path.join(repo, 'a.txt'), 'a\n');
    git('add', '.'); git('commit', '-q', '-m', 'basis');
    assert.deepEqual(lokaal.schoneCheckout(repo), { schoon: true, bestanden: [] });
    fs.writeFileSync(path.join(repo, 'genegeerd.txt'), 'x\n');
    assert.equal(lokaal.schoneCheckout(repo).schoon, true, 'een genegeerd bestand keurt de deltapoort ook niet');
    fs.writeFileSync(path.join(repo, 'nieuw.txt'), 'x\n');
    assert.deepEqual(lokaal.schoneCheckout(repo), { schoon: false, bestanden: ['nieuw.txt'] });
    fs.rmSync(path.join(repo, 'nieuw.txt'));
    fs.writeFileSync(path.join(repo, 'a.txt'), 'b\n');
    assert.deepEqual(lokaal.schoneCheckout(repo), { schoon: false, bestanden: ['a.txt'] });
    assert.equal(lokaal.schoneCheckout(path.join(repo, 'bestaat-niet')).schoon, null, 'onleesbaar is niet schoon');
  } finally { fs.rmSync(repo, { recursive: true, force: true }); }
});

/* DE GIT-CONFIGURATIE BEPAALT NIET WAT SCHOON IS. Met `status.showUntrackedFiles
   no` (uit de repo, of via GIT_CONFIG_* in de shell) zag `git status
   --porcelain` geen ongetrackt bestand, terwijl de deltapoort het wel keurt: de
   herleide rij draaide dan en keurde de werkboom. Hetzelfde voor een submodule
   met `ignore = all`, een GIT_DIR die naar een andere, schone repo wijst, en een
   codepad met een niet-ASCII-teken (dat zette git tussen aanhalingstekens). */
test('de stand van de boom volgt de git-configuratie en de GIT_-namen van de shell niet', () => {
  const { execFileSync } = require('node:child_process');
  const stempel = require('../scripts/lib/stempel');
  const maak = () => {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gitlezing-'));
    const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_COUNT: '0' } });
    git('init', '-q'); git('config', 'user.email', 'proef@rtg.invalid'); git('config', 'user.name', 'proef');
    fs.writeFileSync(path.join(repo, 'a.txt'), 'a\n');
    git('add', '.'); git('commit', '-q', '-m', 'basis');
    return { repo, git };
  };
  const namen = ['GIT_CONFIG_COUNT', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0', 'GIT_DIR', 'GIT_WORK_TREE'];
  const was = Object.fromEntries(namen.map(n => [n, process.env[n]]));
  const weg = [];
  try {
    for (const n of namen) delete process.env[n];
    const { repo, git } = maak(); weg.push(repo);
    const schoon = maak(); weg.push(schoon.repo);
    git('config', 'status.showUntrackedFiles', 'no');
    fs.writeFileSync(path.join(repo, 'los.txt'), 'x\n');
    fs.mkdirSync(path.join(repo, 'server', 'nieuw'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'server', 'nieuw', 'é.js'), 'x\n');
    const verwacht = () => {
      assert.deepEqual(lokaal.schoneCheckout(repo), { schoon: false, bestanden: ['los.txt', 'server/nieuw/é.js'] });
      assert.deepEqual(stempel.vuileBoom(repo), { code: ['?? server/nieuw/é.js'], anders: ['?? los.txt'] });
    };
    verwacht();
    git('config', '--unset', 'status.showUntrackedFiles');
    Object.assign(process.env, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'status.showUntrackedFiles', GIT_CONFIG_VALUE_0: 'no' });
    verwacht();
    /* GIT_DIR met GIT_WORK_TREE naar de schone repo: zonder die twee namen
       weg te laten las git daar de schone boom (herstelronde 5; met alleen
       GIT_DIR bleef de cwd de werkboom, en dan maakte het filter geen
       verschil). */
    process.env.GIT_DIR = path.join(schoon.repo, '.git');
    process.env.GIT_WORK_TREE = schoon.repo;
    verwacht();
    for (const n of namen) delete process.env[n];
    /* Een submodule met gewijzigd werk erin, en de configuratie zegt `ignore = all`. */
    const sub = maak(); weg.push(sub.repo);
    const { repo: hoofd, git: hgit } = maak(); weg.push(hoofd);
    hgit('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', sub.repo, 'sub');
    hgit('commit', '-q', '-m', 'met submodule');
    hgit('config', 'submodule.sub.ignore', 'all');
    fs.writeFileSync(path.join(hoofd, 'sub', 'a.txt'), 'gewijzigd\n');
    assert.equal(lokaal.schoneCheckout(hoofd).schoon, false, 'een gewijzigde submodule is geen schone checkout');
    assert.deepEqual(lokaal.schoneCheckout(hoofd).bestanden, ['sub']);
  } finally {
    for (const [n, v] of Object.entries(was)) if (v === undefined) delete process.env[n]; else process.env[n] = v;
    for (const r of weg) fs.rmSync(r, { recursive: true, force: true });
  }
});

/* EEN RAPPORT VAN EEN EERDERE RONDE (tegenkeuring ronde 8). `npm run
   pr:ready:voorbereiding` (ci.yml:166) hergebruikt een voorbereidingsrapport
   in .release/ (in .gitignore) als de kandidaat gelijk is, en dan draaien de
   zes stappen niet. Schone-checkout ziet zo'n bestand niet. De keten heeft
   het op een schone runner nooit, en draait ze daar altijd. Hier draait de
   rij daarom met --opnieuw, en de uitvoer zegt het. */
test('een rij van pr-ready draait hier met --opnieuw, zoals op een schone runner', async () => {
  const rij = lokaal.plan({ alle: true, register: false, voorziening: () => ({ er: true }) })
    .find(r => r.gat.werkstroom === 'ci.yml' && r.gat.opdracht === 'npm run pr:ready:voorbereiding');
  assert.ok(rij, 'de rij staat in het plan');
  assert.equal(rij.doel, 'scripts/pr-ready.js');
  assert.deepEqual(lokaal.argvVan(rij), ['npm', 'run', 'pr:ready:voorbereiding', '--', '--opnieuw']);
  assert.deepEqual(lokaal.argvVan({ doel: 'scripts/pr-ready.js', opdracht: 'node scripts/pr-ready.js --voorbereiding' }),
    ['node', 'scripts/pr-ready.js', '--voorbereiding', '--opnieuw']);
  assert.deepEqual(lokaal.argvVan({ doel: 'scripts/pr-ready.js', opdracht: 'npm run pr:ready -- --opnieuw' }),
    ['npm', 'run', 'pr:ready', '--', '--opnieuw'], 'een keer');
  assert.deepEqual(lokaal.argvVan({ doel: 'scripts/check.js', opdracht: 'node scripts/check.js' }), ['node', 'scripts/check.js']);
  /* En draai() start die vorm echt. */
  const r = await lokaalDraai({ doel: 'scripts/pr-ready.js', opdracht: 'node -e console.log(JSON.stringify(process.argv.slice(1))) --', omgeving: {} });
  assert.deepEqual(JSON.parse(r.uit.trim().split('\n').pop()), ['--opnieuw']);
  assert.match(lokaal.vormTekst(rij), /--opnieuw/);
});

/* DE TIJDZONE EN DE TAAL VAN DE RUNNER (tegenkeuring ronde 8). TZ, LANG en
   LC_* gingen als machine mee naar elk kind. De runner (ubuntu-latest) draait
   in UTC met LANG=C.UTF-8 en zonder LC_*; hier draaide een stap in de
   tijdzone en de taal van de ontwikkelaar, en een tijdgevoelige toets gaf
   een andere uitslag (test/sparren.test.js zakt onder Pacific/Kiritimati).
   Nu krijgt elk kind de waarden van de runner. Wat de stap zelf zet, wint. */
test('een kind draait in de tijdzone en de taal van de runner, niet in die van de ontwikkelaar', async () => {
  const namen = ['TZ', 'LANG', 'LC_ALL', 'LC_TIME'];
  const was = Object.fromEntries(namen.map(n => [n, process.env[n]]));
  const lees = 'console.log(JSON.stringify([process.env.TZ,process.env.LANG,process.env.LC_ALL,process.env.LC_TIME,Reflect.construct(Date,[Date.UTC(2026,0,1,23)]).getDate()]))';
  try {
    Object.assign(process.env, { TZ: 'Pacific/Kiritimati', LANG: 'nl_NL.UTF-8', LC_ALL: 'nl_NL.UTF-8', LC_TIME: 'nl_NL.UTF-8' });
    const r = await lokaalDraai({ opdracht: 'node -e ' + lees, omgeving: {} });
    assert.equal(r.ok, true, r.uit);
    assert.deepEqual(JSON.parse(r.uit.trim().split('\n').pop()), ['Etc/UTC', 'C.UTF-8', null, null, 1], 'de klok en de taal van de runner');
    const eigen = await lokaalDraai({ opdracht: 'node -e ' + lees, omgeving: { TZ: 'Pacific/Kiritimati' } });
    assert.equal(JSON.parse(eigen.uit.trim().split('\n').pop())[4], 2, 'wat de stap zelf zet, wint');
  } finally {
    for (const n of namen) if (was[n] === undefined) delete process.env[n]; else process.env[n] = was[n];
  }
});

/* DE CONFIGURATIE VAN DE ONTWIKKELAAR GAAT NIET MEE (herstelronde 6). De
   toelaatlijst liet HOME door, en daarmee ~/.gitconfig en ~/.npmrc, en
   /etc/gitconfig kwam er ook bij; de vorm in de omgeving (GIT_CONFIG_*,
   npm_config_*) ging er wel uit. Met core.quotepath=false keurde de herleide
   deltapoort een nieuw bestand met een niet-ASCII-naam dat hij op de runner
   overslaat, met registry= las npm audit een andere bron, en met
   ignore-scripts=true sloeg npm test zijn voorhaak over (de Rust-motor). Een
   kind krijgt nu een vaste configuratie: geen globale en geen systeem-config
   voor git, en geen gebruikers- en globale npmrc. De lezing van de boom
   (scripts/lib/stempel.js, gitOmgeving) net zo. */
test('de configuratie in HOME en /etc gaat niet mee naar een poort of naar de lezing van de boom', async () => {
  const { spawnSync } = require('node:child_process');
  const stempel = require('../scripts/lib/stempel');
  const thuis = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-thuis-'));
  const pakket = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-voorhaak-'));
  const namen = ['HOME', 'XDG_CONFIG_HOME', 'NPM_CONFIG_USERCONFIG', 'npm_config_userconfig', 'NPM_CONFIG_GLOBALCONFIG', 'npm_config_globalconfig',
    'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM', 'GIT_CONFIG_COUNT'];
  const was = Object.fromEntries(namen.map(n => [n, process.env[n]]));
  try {
    fs.writeFileSync(path.join(thuis, '.gitconfig'), '[core]\n\tquotepath = false\n[status]\n\tshowUntrackedFiles = no\n');
    fs.writeFileSync(path.join(thuis, '.npmrc'), 'registry=http://127.0.0.1:9/\nignore-scripts=true\n');
    fs.writeFileSync(path.join(pakket, 'package.json'), JSON.stringify({ name: 'voorhaak', version: '1.0.0', private: true,
      scripts: { pretoets: 'echo VOORHAAK-DRAAIT', toets: 'echo TOETS-DRAAIT' } }));
    for (const n of namen) delete process.env[n];
    process.env.HOME = thuis;
    const lees = (env, cmd, args, cwd) => spawnSync(cmd, args, { cwd: cwd || pakket, env, encoding: 'utf8', timeout: 60000 });
    /* Eerst de opzet: met de shell zoals hij is, ziet een proces de configuratie. */
    assert.equal(lees(process.env, 'git', ['config', '--get', 'core.quotepath']).stdout.trim(), 'false');
    assert.equal(lees(process.env, 'npm', ['config', 'get', 'registry']).stdout.trim(), 'http://127.0.0.1:9/');
    assert.doesNotMatch(lees(process.env, 'npm', ['run', 'toets']).stdout, /VOORHAAK-DRAAIT/);

    /* De omgeving die een poort krijgt (lokaal.draai, via kindOmgeving). */
    const r = await lokaalDraai({ opdracht: 'node -e console.log(JSON.stringify(process.env))', omgeving: {} });
    assert.equal(r.ok, true, r.uit);
    const kind = JSON.parse(r.uit.trim().split('\n').pop());
    assert.equal(kind.HOME, thuis, 'de thuismap zelf blijft: Playwright en cargo vinden er hun spullen');
    const git = lees(kind, 'git', ['config', '--get', 'core.quotepath']);
    assert.equal([git.status, git.stdout.trim()].join(' '), '1 ', 'core.quotepath komt niet uit ~/.gitconfig');
    assert.doesNotMatch(lees(kind, 'git', ['config', '--list', '--show-origin']).stdout, /\/etc\/gitconfig|\.gitconfig/, 'ook niet uit /etc/gitconfig');
    assert.equal(lees(kind, 'npm', ['config', 'get', 'registry']).stdout.trim(), 'https://registry.npmjs.org/', 'de standaardbron, zoals de runner');
    assert.equal(lees(kind, 'npm', ['config', 'get', 'ignore-scripts']).stdout.trim(), 'false');
    assert.match(lees(kind, 'npm', ['run', 'toets']).stdout, /VOORHAAK-DRAAIT[\s\S]*TOETS-DRAAIT/, 'de voorhaak draait, zoals in de keten');
    /* Wat de stap zelf zet, wint: dat staat in de YAML en dus ook in de keten. */
    const eigen = await lokaalDraai({ opdracht: 'node -e console.log(process.env.npm_config_userconfig)', omgeving: { npm_config_userconfig: '/stap/npmrc' } });
    assert.equal(eigen.uit.trim().split('\n').pop(), '/stap/npmrc');

    /* De lezing van de boom: dezelfde vaste git-configuratie. */
    const boom = lees(stempel.gitOmgeving(), 'git', ['config', '--list', '--show-origin']);
    assert.doesNotMatch(boom.stdout, /\/etc\/gitconfig|\.gitconfig/);
    assert.equal(lees(stempel.gitOmgeving(), 'git', ['config', '--get', 'core.quotepath']).status, 1);
  } finally {
    for (const n of namen) if (was[n] === undefined) delete process.env[n]; else process.env[n] = was[n];
    fs.rmSync(thuis, { recursive: true, force: true });
    fs.rmSync(pakket, { recursive: true, force: true });
  }
});

/* WAT GIT UIT HOME LEEST, OOK ZONDER GLOBALE CONFIGURATIE (herstelronde 7).
   GIT_CONFIG_GLOBAL=/dev/null houdt ~/.gitconfig buiten, maar de standaard
   van core.excludesFile en core.attributesFile staat daar los van:
   ~/.config/git/ignore en ~/.config/git/attributes. Met `lib/` in die ignore
   (een gangbaar sjabloon) zag de lezing van de boom een ongevolgd
   test/lib-bestand niet, en heette een werkboom schoon waarin een toets een
   bestand laadt dat de commit niet heeft: lokaal groen, in de keten 'Cannot
   find module'. Hetzelfde met .git/info/exclude: dat bestand is van deze
   kloon, niet van de checkout van de keten. Alleen een .gitignore uit de
   commit telt. */
test('een ongevolgd bestand onder de ignore van de ontwikkelaar of van de kloon is geen schone checkout', () => {
  const { spawnSync } = require('node:child_process');
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-negeer-'));
  const thuis = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-thuis-'));
  const namen = ['HOME', 'XDG_CONFIG_HOME', 'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM', 'GIT_CONFIG_COUNT', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE'];
  const was = Object.fromEntries(namen.map(n => [n, process.env[n]]));
  try {
    for (const n of namen) delete process.env[n];
    process.env.HOME = thuis;
    const git = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8', env: Object.assign({}, process.env,
      { GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1' }) });
    git('init', '-q');
    fs.mkdirSync(path.join(repo, 'test', 'lib'), { recursive: true });
    fs.writeFileSync(path.join(repo, '.gitignore'), 'gebouwd/\n');
    fs.writeFileSync(path.join(repo, 'test', 'a.test.js'), "require('./lib/hulp');\n");
    git('add', '.');
    assert.equal(git('-c', 'user.email=a@b', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'a').status, 0);
    fs.writeFileSync(path.join(repo, 'test', 'lib', 'hulp.js'), 'module.exports = 1;\n');
    fs.mkdirSync(path.join(thuis, '.config', 'git'), { recursive: true });
    fs.writeFileSync(path.join(thuis, '.config', 'git', 'ignore'), 'lib/\n');
    fs.writeFileSync(path.join(thuis, '.config', 'git', 'attributes'), '*.js -diff\n');
    /* Eerst de opzet: met HOME zoals hij is, ziet git het bestand niet. */
    assert.equal(git('status', '--porcelain', '--untracked-files=all').stdout, '');

    assert.deepEqual(lokaal.schoneCheckout(repo), { schoon: false, bestanden: ['test/lib/hulp.js'] });
    assert.equal(lokaal.voorzieningStaat('schone-checkout', { opdracht: 'x', env: {} }, true, repo).er, false);
    /* Elk kind leest de ignore en de attributen van de ontwikkelaar ook niet. */
    const kind = require('../scripts/lib/kindomgeving').kindOmgeving({ omgeving: {} });
    const inKind = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8', env: kind });
    assert.equal(inKind('check-ignore', '-q', 'test/lib/hulp.js').status, 1, 'een kind negeert het bestand niet');
    assert.match(inKind('check-attr', 'diff', '--', 'test/a.test.js').stdout, /: diff: unspecified$/m);
    assert.equal(spawnSync('git', ['check-ignore', '-q', 'test/lib/hulp.js'], { cwd: repo, env: require('../scripts/lib/stempel').gitOmgeving() }).status, 1);

    /* .git/info/exclude is van deze kloon, en verbergt het evenmin. */
    fs.rmSync(path.join(thuis, '.config'), { recursive: true, force: true });
    fs.writeFileSync(path.join(repo, '.git', 'info', 'exclude'), 'lib/\n');
    assert.equal(git('status', '--porcelain', '--untracked-files=all').stdout, '');
    assert.deepEqual(lokaal.schoneCheckout(repo), { schoon: false, bestanden: ['test/lib/hulp.js'] });

    /* Wat de .gitignore van de commit negeert, heeft de keten ook niet: schoon. */
    fs.rmSync(path.join(repo, 'test', 'lib', 'hulp.js'));
    fs.mkdirSync(path.join(repo, 'gebouwd'));
    fs.writeFileSync(path.join(repo, 'gebouwd', 'x.js'), '1;\n');
    assert.deepEqual(lokaal.schoneCheckout(repo), { schoon: true, bestanden: [] });
  } finally {
    for (const n of namen) if (was[n] === undefined) delete process.env[n]; else process.env[n] = was[n];
    fs.rmSync(repo, { recursive: true, force: true });
    fs.rmSync(thuis, { recursive: true, force: true });
  }
});

/* EEN BESTAND DAT GIT NIET MEER BEKIJKT (tegenkeuring ronde 8). Met
   `git update-index --skip-worktree` of `--assume-unchanged` laat git een
   gewijzigd bestand weg uit git status, en ls-files --others ziet het ook
   niet: het is gevolgd. Dan heette de werkboom schoon (schone-checkout,
   vuileBoom), terwijl de lokale stap andere code draait dan de commit. Een
   verse checkout van de keten heeft zo'n vlag nooit; een bestand met die vlag
   telt dus als niet schoon, ook als het nog gelijk is (wat git niet bekijkt,
   weet hij niet). */
test('een bestand met skip-worktree of assume-unchanged is geen schone checkout', () => {
  const { spawnSync } = require('node:child_process');
  const stempel = require('../scripts/lib/stempel');
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-verborgen-'));
  try {
    const git = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8', env: stempel.gitOmgeving() });
    git('init', '-q');
    fs.mkdirSync(path.join(repo, 'scripts'));
    fs.writeFileSync(path.join(repo, 'scripts', 'a.js'), 'module.exports = 1;\n');
    fs.writeFileSync(path.join(repo, 'scripts', 'b.js'), 'module.exports = 2;\n');
    git('add', '.');
    assert.equal(git('-c', 'user.email=a@b', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'a').status, 0);
    assert.deepEqual(lokaal.schoneCheckout(repo), { schoon: true, bestanden: [] }, 'de opzet: vers is hij schoon');
    git('update-index', '--skip-worktree', 'scripts/a.js');
    fs.appendFileSync(path.join(repo, 'scripts', 'a.js'), 'module.exports = 3;\n');
    assert.equal(git('status', '--porcelain', '--untracked-files=all').stdout, '', 'de opzet: git status ziet het niet');
    assert.deepEqual(lokaal.schoneCheckout(repo), { schoon: false, bestanden: ['scripts/a.js'] });
    assert.equal(lokaal.voorzieningStaat('schone-checkout', { opdracht: 'x', env: {} }, true, repo).er, false);
    assert.equal(stempel.vuileBoom(repo).code.length, 1, 'en het is code');
    git('update-index', '--no-skip-worktree', 'scripts/a.js');
    git('checkout', '--', 'scripts/a.js');
    git('update-index', '--assume-unchanged', 'scripts/b.js');
    assert.deepEqual(lokaal.schoneCheckout(repo), { schoon: false, bestanden: ['scripts/b.js'] }, 'ook ongewijzigd: git kijkt niet');
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

/* EEN PRODUCENT DIE HIER DRAAIT, OP EEN VUILE CODEBOOM. `activering:vast` stempelt
   ACTIVERING.json dan met boomVuil: true, en `wekkers:vast` weigert daarop met
   exit 1; de keten schrijft op een schone checkout en slaagt. De lezer draait
   dan niet. Op een schone codeboom wel. */
test('een lezer na een producent op een vuile codeboom draait niet; op een schone wel', t => {
  const stempel = require('../scripts/lib/stempel');
  const map = fixtureMap({ 'reeks.yml': ['on:', '  pull_request:', 'jobs:', '  reeks:', '    steps:',
    '      - run: npm run activering:vast', '      - run: npm run wekkers:vast', '      - run: node scripts/check.js'] });
  try {
    const vuil = t.mock.method(stempel, 'vuileBoom', () => ({ code: ['M scripts/zaakwig.js'], anders: [] }));
    let rijen = lokaal.plan({ map, gedekt: new Set() });
    const stand = r => Object.fromEntries(r.map(x => [x.naam, x.stand]));
    assert.deepEqual(stand(rijen), { activering: 'draait', wekkers: 'voorziening', check: 'draait' });
    const wekkers = rijen.find(r => r.naam === 'wekkers');
    assert.match(wekkers.waarom, /reeks\.yml:6 \(activering\) schrijft ACTIVERING\.json hier op een vuile codeboom \(scripts\/zaakwig\.js\)/);
    assert.deepEqual(wekkers.producent.map(p => [p.rij, p.registers]), [['reeks.yml:6', ['ACTIVERING.json']]]);
    vuil.mock.mockImplementation(() => null);
    assert.equal(lokaal.plan({ map, gedekt: new Set() }).find(r => r.naam === 'wekkers').stand, 'voorziening',
      'een codeboom waarvan de stand niet te lezen is, telt niet als schoon');
    vuil.mock.mockImplementation(SCHONE_CODEBOOM);
    rijen = lokaal.plan({ map, gedekt: new Set() });
    assert.deepEqual(stand(rijen), { activering: 'draait', wekkers: 'draait', check: 'draait' });
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* HET PLAN MET EEN EIGEN OORDEEL OVER DE VOORZIENINGEN. scripts/bewijsladder.js
   geeft het referentieprofiel mee (eigenaarsbesluit D1). Dan vraagt het plan de
   machine niets: niet de peiling, niet de stand van de codeboom (die is schoon
   als het profiel een schone checkout heeft) en met `register: false` ook niet
   de duur van een vorige ronde, die de volgorde bepaalt. */
test('met een eigen oordeel over de voorzieningen vraagt het plan de machine niets', t => {
  const map = fixtureMap({ 'reeks.yml': ['on:', '  pull_request:', 'jobs:', '  reeks:', '    steps:',
    '      - run: npm run activering:vast', '      - run: npm run wekkers:vast', '      - run: node scripts/containerproef.js'] });
  try {
    const machine = () => { throw new Error('het plan vroeg de machine'); };
    t.mock.method(lokaal, 'voorzieningStaat', machine);
    t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', machine);
    const leesEcht = fs.readFileSync;
    const sleutel = 'reeks.yml node scripts/containerproef.js {}';
    t.mock.method(fs, 'readFileSync', function (pad) {
      if (pad === lokaal.REGISTER) return JSON.stringify({ poorten: { [sleutel]: { ms: 5 } } });
      return leesEcht.apply(this, arguments);
    });
    const gevraagd = [];
    const profiel = aanwezig => naam => { gevraagd.push(naam);
      return aanwezig.includes(naam) ? { er: true } : { er: false, hoe: naam + ' valt buiten het profiel' }; };
    const stand = r => Object.fromEntries(r.map(x => [x.naam, x.stand]));
    let rijen = lokaal.plan({ map, gedekt: new Set(), voorziening: profiel(['docker', 'schone-checkout']), register: false });
    assert.deepEqual(stand(rijen), { activering: 'draait', wekkers: 'draait', containerproef: 'draait' });
    assert.ok(rijen.every(r => r.meting === null), 'geen duur van een vorige ronde');
    assert.deepEqual([...new Set(gevraagd)].sort(), ['docker', 'schone-checkout'], 'de codeboom via de schone checkout van het profiel');
    rijen = lokaal.plan({ map, gedekt: new Set(), voorziening: profiel([]), register: false });
    assert.deepEqual(stand(rijen), { activering: 'draait', wekkers: 'voorziening', containerproef: 'voorziening' });
    assert.match(rijen.find(r => r.naam === 'wekkers').waarom,
      /ACTIVERING\.json hier op een codeboom die niet als schoon telt \(schone-checkout valt buiten het profiel\)/);
    assert.equal(rijen.find(r => r.naam === 'containerproef').waarom, 'docker valt buiten het profiel');
    /* Zonder `register: false` leest hij de vorige ronde wel: de grendel hierboven ziet iets. */
    assert.deepEqual(lokaal.plan({ map, gedekt: new Set(), voorziening: profiel(['docker']) })
      .find(r => r.naam === 'containerproef').meting, { ms: 5 });
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* IN DE KETEN HEEFT ELKE JOB ZIJN EIGEN CHECKOUT; HIER DELEN ZE EEN WERKBOOM.
   Een job die een gevolgd register schrijft, ging voor een lezer in een andere
   job zodra hij goedkoper was, en dan las `npm run norm` (ci.yml) de net
   geschreven ACTIVERING.json in plaats van de ingecheckte. */
test('een job die een register schrijft, draait na de lezers van dat register in een andere job', t => {
  t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', SCHONE_CODEBOOM);
  const map = fixtureMap({ 'reeks.yml': ['on:', '  pull_request:', 'jobs:',
    '  schrijft:', '    steps:', '      - run: npm run activering:vast',
    '  leest:', '    steps:', '      - run: npm run norm',
    '  los:', '    steps:', '      - run: node scripts/check.js'] });
  try {
    const register = path.join(map, 'nep.cilokaal');
    const sleutel = opdracht => 'reeks.yml ' + opdracht + ' {}';
    fs.writeFileSync(register, JSON.stringify({ poorten: {
      [sleutel('npm run activering:vast')]: { ms: 1 }, [sleutel('npm run norm')]: { ms: 400000 },
      [sleutel('node scripts/check.js')]: { ms: 5 } } }));
    const rijen = lokaal.plan({ map, gedekt: new Set(), register });
    assert.deepEqual(rijen.map(r => r.naam + ':' + r.stand), ['check:draait', 'norm:draait', 'activering:draait'],
      'de goedkoopste eerst, maar de lezer voor de schrijver');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
  /* Twee jobs die elkaars register lezen: een van de twee leest hier altijd de
     verse versie, en die draait dan niet. */
  const kring = fixtureMap({ 'kring.yml': ['on:', '  pull_request:', 'jobs:',
    '  a:', '    steps:', '      - run: npm run activering:vast', '      - run: npm run norm',
    '  b:', '    steps:', '      - run: npm run wekkers:vast'] });
  try {
    const rijen = lokaal.plan({ map: kring, gedekt: new Set() });
    const draait = rijen.filter(r => r.stand === 'draait').map(r => r.gat.job + ':' + r.naam);
    const tweede = rijen.find(r => r.stand === 'voorziening');
    assert.ok(tweede, JSON.stringify(rijen.map(r => r.naam + ':' + r.stand)));
    assert.match(tweede.waarom, /een andere job schrijft .* eerder in deze ronde/);
    assert.equal(draait.length, 2, JSON.stringify(draait));
  } finally { fs.rmSync(kring, { recursive: true, force: true }); }
});

/* NA DE KRING OPNIEUW: DE TWEELING EN DE LEZER IN DEZELFDE JOB. De kringregel
   zette een draaiende lezer achteraf op `voorziening`, en wat op die rij leunde
   bleef staan. Twee fixtures van de derde tegenkeuring: een `dubbel` naast de
   gedegradeerde rij bleef dubbel (en meetronde telde op de ladder als lokaal,
   terwijl hij nergens draaide), en een latere stap in dezelfde job die
   POORTWACHT.json leest, bleef draaien. */
test('na de kring draait ook de tweeling niet, en ook de lezer na de gedegradeerde stap niet', t => {
  t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', SCHONE_CODEBOOM);
  const kop = naam => ['name: ' + naam, 'on:', '  pull_request:', 'jobs:'];
  const x = [...kop('x'), '  matrix:', '    steps:', '      - run: npm run bewijsmatrix:vast'];
  const y = [...kop('y'), '  ronde:', '    steps:', '      - run: npm run meetronde -- --alleen=poortwacht'];
  const z = [...kop('z'), '  tweeling:', '    steps:', '      - run: npm run meetronde -- --alleen=poortwacht'];
  const een = fixtureMap({ 'x.yml': x, 'y.yml': y, 'z.yml': z });
  const twee = fixtureMap({ 'x.yml': x, 'y.yml': [...y, '      - run: node scripts/vertrouwen.js', '      - run: node scripts/ci-keten.js'] });
  const stand = rijen => Object.fromEntries(rijen.map(r => [r.gat.werkstroom + ':' + r.gat.regel, r.stand]));
  const lokaalTelt = rijen => [...new Set(rijen.filter(r => TELT_LOKAAL.includes(r.stand)).map(r => r.doel))];
  try {
    let rijen = lokaal.plan({ map: een, gedekt: new Set() });
    assert.deepEqual(stand(rijen), { 'x.yml:7': 'draait', 'y.yml:7': 'voorziening', 'z.yml:7': 'voorziening' });
    assert.match(rijen.find(r => r.gat.werkstroom === 'y.yml').waarom, /een andere job schrijft BEWIJSMATRIX\.json eerder in deze ronde \(x\.yml:7\)/);
    assert.match(rijen.find(r => r.gat.werkstroom === 'z.yml').waarom, /^de tweeling y\.yml:7 draait hier niet: een andere job schrijft/);
    assert.deepEqual(lokaalTelt(rijen), ['scripts/bewijsmatrix.js'], 'meetronde draait nergens, dus telt hij nergens');

    rijen = lokaal.plan({ map: twee, gedekt: new Set() });
    assert.deepEqual(stand(rijen), { 'x.yml:7': 'draait', 'y.yml:7': 'voorziening', 'y.yml:8': 'voorziening', 'y.yml:9': 'draait' });
    assert.deepEqual(rijen.map(r => r.stand), ['draait', 'draait', 'voorziening', 'voorziening'],
      'na het herzien opnieuw geordend: wat draait staat voor de rest');
    const lezer = rijen.find(r => r.gat.regel === 8);
    assert.match(lezer.waarom, /^producent niet in deze reeks: y\.yml:7 \(meetronde, voorziening\) schrijft in de keten POORTWACHT\.json/);
    assert.deepEqual(lezer.producent.map(p => [p.rij, p.registers]), [['y.yml:7', ['POORTWACHT.json']]]);
    assert.deepEqual(lokaalTelt(rijen).sort(), ['scripts/bewijsmatrix.js', 'scripts/ci-keten.js'], 'een stap die niets van de twee leest, draait gewoon');
  } finally { for (const m of [een, twee]) fs.rmSync(m, { recursive: true, force: true }); }
});

/* Hetzelfde tijdens de ronde: de hercontrole zet een herleide schrijver op
   `voorziening` omdat een eerdere poort de boom vuil maakte. Zijn tweeling in
   een andere werkstroom en de lezer na hem in zijn job draaien dan ook niet. */
test('na de hercontrole in de ronde draaien de tweeling en de lezer van de gedegradeerde stap ook niet', async t => {
  t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', SCHONE_CODEBOOM);
  const { repo, weg } = wegwerpRepo();
  const herleid = ['        env:', '          RTG_BASIS: ' + BASIS_SHA];
  const map = fixtureMap({
    'reeks.yml': ['on:', '  push:', 'jobs:',
      '  los:', '    steps:', '      - run: node scripts/ci-keten.js',
      '  keur:', '    steps:', '      - run: npm run activering:vast', ...herleid, '      - run: npm run wekkers:vast'],
    'tweeling.yml': ['on:', '  push:', 'jobs:', '  tweeling:', '    steps:', '      - run: npm run activering:vast', ...herleid] });
  try {
    const register = path.join(map, 'nep.cilokaal');
    const poorten = {};
    for (const r of lokaal.plan({ map, alle: true, gedekt: new Set(), wortel: repo }))
      poorten[r.sleutel] = { ms: r.gat.job === 'los' ? 1 : 400000 };
    fs.writeFileSync(register, JSON.stringify({ poorten }));
    const rijen = lokaal.plan({ map, alle: true, gedekt: new Set(), register, wortel: repo });
    const stand = () => rijen.map(r => r.gat.job + ':' + r.naam + ':' + r.stand);
    assert.deepEqual(stand(), ['los:ci-keten:draait', 'keur:activering:draait', 'keur:wekkers:draait', 'tweeling:activering:dubbel']);
    const gedraaid = [];
    await lokaalVoerUit(rijen, { bronpoort: bronpoortFixture, wortel: repo, log: () => {}, draai: rij => {
      gedraaid.push(rij.gat.job + ':' + rij.naam);
      fs.writeFileSync(path.join(repo, 'los.txt'), 'x\n');
      return { ok: true, code: 0, uit: '', ms: 1 };
    } });
    assert.deepEqual(gedraaid, ['los:ci-keten']);
    assert.deepEqual(stand(), ['los:ci-keten:draait', 'keur:activering:niet-gedraaid', 'keur:wekkers:niet-gedraaid', 'tweeling:activering:dubbel']);
    assert.match(rijen[2].waarom, /Kandidaat is niet schoon/);
  } finally {
    weg();
    fs.rmSync(map, { recursive: true, force: true });
  }
});

/* EEN JOB MET EEN SCHONE CHECKOUT GAAT VOOR EEN JOB DIE SCHRIJFT. De herleide
   deltapoort keurt de commit alleen op een boom zonder nieuw werk; een goedkopere
   job die eerst een register schrijft, maakt die boom vuil. De toets daarvoor
   leunde op de echte keten en een schone werkboom; nu een wegwerprepo en een
   nepregister waarin de schrijvende job het goedkoopst is. */
test('een job die een schone checkout vraagt, draait voor een goedkopere job die een register schrijft', t => {
  t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', SCHONE_CODEBOOM);
  const { repo, weg } = wegwerpRepo();
  const yaml = keur => ['on:', '  push:', 'jobs:',
    '  schrijft:', '    steps:', '      - run: npm run activering:vast',
    '  keur:', '    steps:', '      - run: node scripts/check.js', ...(keur ? ['        env:', '          RTG_BASIS: ' + BASIS_SHA] : [])];
  const metHerleiding = fixtureMap({ 'reeks.yml': yaml(true) });
  const zonder = fixtureMap({ 'reeks.yml': yaml(false) });
  try {
    for (const [map, verwacht, waarom] of [
      [metHerleiding, ['keur:check:draait', 'schrijft:activering:draait'], 'de schone checkout gaat voor de schrijver'],
      [zonder, ['schrijft:activering:draait', 'keur:check:draait'], 'zonder schone checkout de goedkoopste eerst']]) {
      const register = path.join(map, 'nep.cilokaal');
      const poorten = {};
      for (const r of lokaal.plan({ map, alle: true, gedekt: new Set(), wortel: repo }))
        poorten[r.sleutel] = { ms: r.gat.job === 'schrijft' ? 1 : 400000 };
      fs.writeFileSync(register, JSON.stringify({ poorten }));
      const rijen = lokaal.plan({ map, alle: true, gedekt: new Set(), register, wortel: repo });
      assert.deepEqual(rijen.map(r => r.gat.job + ':' + r.naam + ':' + r.stand), verwacht, waarom);
    }
  } finally {
    weg();
    for (const m of [metHerleiding, zonder]) fs.rmSync(m, { recursive: true, force: true });
  }
});

test('de echte keten: de norm van ci.yml leest de ingecheckte registers, ook als de beproeving-job goedkoper is', t => {
  t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', SCHONE_CODEBOOM);
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kruis-'));
  try {
    const register = path.join(map, 'nep.cilokaal');
    const poorten = {};
    /* Zonder replay: dan draait de norm in deze werkboom, en telt de volgorde.
       Met --alle herspeelt de lokale keten de job norm sinds herstelronde 6 in
       zijn geheel (de `git diff` is anders een tautologie): dan leest hij de
       registers van zijn eigen verse werkboom, en dat staat onderaan. */
    for (const r of lokaal.plan({ alle: true, replay: false }).filter(r => r.stand === 'draait')) {
      const g = r.gat.werkstroom + ' / ' + r.gat.job;
      poorten[r.sleutel] = { ms: g === 'ci.yml / norm' ? 400000 : g === 'ronde.yml / beproeving' ? 30000 : 1000 };
    }
    fs.writeFileSync(register, JSON.stringify({ poorten }));
    const rijen = lokaal.plan({ alle: true, replay: false, register }).filter(r => r.stand === 'draait');
    const norm = rijen.findIndex(r => r.gat.werkstroom === 'ci.yml' && r.doel === 'scripts/norm.js');
    assert.ok(norm >= 0, 'de norm van ci.yml draait');
    for (const doel of ['scripts/activering.js', 'scripts/wekkers.js', 'scripts/zaakwig.js']) {
      const i = rijen.findIndex(r => r.gat.werkstroom === 'ronde.yml' && r.doel === doel);
      assert.ok(i > norm, doel + ' (plek ' + i + ') hoort na de norm van ci.yml (plek ' + norm + ')');
    }
    const storm = rijen.filter(r => r.gat.werkstroom === 'ronde.yml' && r.gat.job === 'beproeving');
    assert.ok(storm.length > 1);
    assert.deepEqual(storm.map(r => r.gat.regel), storm.map(r => r.gat.regel).toSorted((a, b) => a - b), 'binnen de job blijft de YAML-volgorde');
    const herspeeld = lokaal.plan({ alle: true, register }).filter(r => r.gat.werkstroom === 'ci.yml' && r.gat.job === 'norm');
    assert.ok(herspeeld.some(r => r.doel === 'scripts/norm.js') && herspeeld.every(r => r.replay && r.replay.reeks === 'ci.yml#norm'),
      'met de replay draait de norm in zijn eigen werkboom, en leest hij daar de ingecheckte registers');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* ============================================================================
   DE ECHTE WERKSTROMEN
   ========================================================================== */
test('elke opdracht in de echte keten is herkend, en elk doel bestaat', () => {
  const onbekend = W.poorten().filter(g => g.soort === 'onbekend');
  assert.deepEqual(onbekend.map(g => g.werkstroom + ':' + g.regel + ' ' + g.opdracht), []);
  const weg = W.poorten().filter(g => g.soort === 'toets' && W.oordeel(g).soortReden === 'doel-weg');
  assert.deepEqual(weg.map(g => g.werkstroom + ':' + g.regel + ' ' + g.doel), []);
});

/* DE BEPROEVING-JOB VAN ronde.yml, na de verhuizing van de verwachte commit.

   Zes stappen in die job lezen geen enkele ketenwaarde, maar erfden er een uit
   de job-omgeving en stonden daarom hier als "hier niet". Nu draaien ze, met
   de omgeving die de stap zet en zonder iets uit de keten. De twee stappen die
   de commit WEL lezen, blijven keten: zonder het event-SHA is die binding hier
   een andere handeling, en daar hoort geen herleiding bij. */
test('de beproeving-job: zes poorten draaien hier, de commitbinding blijft in de keten', t => {
  const vuil = t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', SCHONE_CODEBOOM);
  const job = () => lokaal.plan({ alle: true, gedekt: new Set() })
    .filter(r => r.gat.werkstroom === 'ronde.yml' && r.gat.job === 'beproeving');
  const rijen = job();
  const stand = doel => rijen.filter(r => r.doel === doel).map(r => r.stand);
  for (const doel of ['scripts/normverval.js', 'scripts/verstrengeling.js', 'scripts/activering.js',
    'scripts/wekkers.js', 'scripts/tredeproef.js', 'scripts/zaakwig.js']) {
    assert.deepEqual(stand(doel), ['draait'], doel);
    const rij = rijen.find(r => r.doel === doel);
    assert.equal(rij.gat.ketenwaarde, false, doel);
    assert.equal(rij.herleid, false, doel + ' draait zoals de YAML hem schrijft, zonder vertaling');
    for (const [k, v] of Object.entries(rij.gat.env)) assert.doesNotMatch(String(v), /\$\{\{/, doel + ': ' + k);
  }
  const bewijs = rijen.filter(r => r.doel === 'scripts/beproeving-ci-bewijs.js');
  assert.equal(bewijs.length, 3);
  // De vergelijking met main leest geen event-SHA en is hier dezelfde handeling.
  const paar = bewijs.filter(r => / --paar\b/.test(r.opdracht));
  assert.equal(paar.length, 1);
  assert.equal(paar[0].gat.ketenwaarde, false);
  const binding = bewijs.filter(r => r !== paar[0]);
  for (const r of binding) {
    assert.equal(r.stand, 'niet-lokaal', r.opdracht);
    assert.equal(W.oordeel(r.gat).soortReden, 'ketenwaarde', r.opdracht);
  }
  /* En de volgorde van stap 1 houdt hier: de activering ververst wat de wekkers
     lezen, dus hij staat ervoor. */
  const plek = doel => rijen.findIndex(r => r.doel === doel);
  assert.ok(plek('scripts/activering.js') < plek('scripts/wekkers.js'));
  /* Op een vuile codeboom stempelt de activering ACTIVERING.json met boomVuil:
     true, en dan weigeren de wekkers met exit 1 waar de keten op een schone
     checkout slaagt. De wekkers draaien dan niet; de activering zelf wel. */
  vuil.mock.mockImplementation(() => ({ code: ['M scripts/zaakwig.js'], anders: [] }));
  const vuileRijen = job();
  const wekkers = vuileRijen.find(r => r.doel === 'scripts/wekkers.js');
  assert.equal(wekkers.stand, 'voorziening');
  assert.match(wekkers.waarom, /ACTIVERING\.json hier op een vuile codeboom/);
  assert.equal(vuileRijen.find(r => r.doel === 'scripts/activering.js').stand, 'draait');
});

/* T4, ZELFDE HANDELING. Een herleide rij in de echte keten draait de opdracht
   zoals de YAML hem schrijft, met dezelfde omgevingssleutels; alleen de waarde
   van het herleide atoom is vervangen, door de lege waarde. De YAML wordt hier
   zelf gelezen en niet via scripts/lib/werkstroom.js samengevoegd, zodat een
   fout in die samenvoeging hier zichtbaar wordt. */
test('een herleide rij in de echte keten: zelfde argv, zelfde sleutels, alleen het atoom leeg', t => {
  // De deltapoort verhuisde naar de gedeelde P0-bronpoort. De kleine YAML
  // bewaart haar herleidingscontract; overige echte herleidingen blijven meegetoetst.
  const map = fixtureMap({ 'herleiding.yml': ['on:', '  push:', 'jobs:', '  bron:', '    steps:',
    '      - run: node scripts/deltapoort.js --toon', '        env:', '          RTG_BASIS: ' + BASIS_SHA] });
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  assert.ok(require('../scripts/lib/pr-voorbereiding').STAPPEN.some(s => s.fase === 'bron' && s.script === 'scripts/deltapoort.js'));
  const rijen = lokaal.plan({ alle: true, gedekt: new Set() }).concat(lokaal.plan({ map, alle: true, gedekt: new Set() }))
    .filter(r => (r.gat.herleiding || []).length);
  assert.ok(rijen.some(r => r.gat.werkstroom === 'herleiding.yml' && r.doel === 'scripts/deltapoort.js'));
  for (const rij of rijen) {
    const plek = rij.gat.werkstroom + ':' + rij.gat.regel;
    const doc = W.ontleed(fs.readFileSync(path.join(rij.gat.werkstroom === 'herleiding.yml' ? map : W.MAP, rij.gat.werkstroom), 'utf8'));
    const job = doc.jobs[rij.gat.job];
    const stap = job.steps.find(s => s.__regel === rij.gat.regel);
    assert.ok(stap && stap.run.includes(rij.opdracht), plek + ': de opdracht staat zo in de YAML');
    /* Het hele blok is deze ene opdracht: anders draait de keten er iets omheen
       dat de lokale ronde niet draait (een `export` of `unset` ervoor). */
    assert.equal(stap.run.trim(), rij.gat.opdracht, plek + ': het run-blok is precies deze opdracht');
    assert.deepEqual(lokaal.woorden(rij.opdracht), lokaal.woorden(rij.gat.opdracht), plek);
    assert.equal(rij.herleid, false, plek + ': geen matrixvertaling');
    const yaml = Object.assign({}, doc.env || {}, job.env || {}, stap.env || {});
    assert.deepEqual(Object.keys(rij.omgeving).sort(), Object.keys(yaml).sort(), plek + ': dezelfde sleutels');
    const atomen = new Set(rij.gat.herleiding.map(h => h.naam));
    for (const [k, v] of Object.entries(yaml)) {
      if (atomen.has(k)) {
        assert.equal(v, k === 'RTG_CURE_BASIS' ? CURE_BASIS_SHA : BASIS_SHA, plek + ' ' + k);
        if (k === 'RTG_CURE_BASIS') assert.ok(rij.gat.herleiding.every(h => h.vorm === 'workflow_dispatch'), plek + ': uitsluitend dispatch');
        assert.equal(rij.omgeving[k], '', plek + ' ' + k + ' is leeg, niet berekend');
      } else assert.equal(rij.omgeving[k], v, plek + ' ' + k);
    }
    assert.ok(['push', 'workflow_dispatch'].some(g => rij.gat.aanleiding.includes(g)), plek);
    for (const k of Object.keys(rij.omgeving)) assert.doesNotMatch(k, /^(?:GITHUB_|RUNNER_|CI$)/, plek + ' zet geen runner-identiteit');
  }
});

test('elke poort van de merge-keten draait hier of zegt waarom niet', () => {
  const poorten = W.poorten().filter(g => g.soort === 'toets' && (g.aanleiding || []).includes('pull_request'));
  assert.ok(poorten.length > 20, 'de merge-keten hoort tientallen poorten te hebben, niet ' + poorten.length);
  for (const gat of poorten) {
    const o = W.oordeel(gat);
    if (!o.lokaal) assert.ok(o.reden && o.reden.length > 10,
      gat.werkstroom + ':' + gat.regel + ' (' + gat.opdracht + ') kan hier niet draaien en zegt niet waarom');
  }
});

/* ============================================================================
   HET OORDEEL HEEFT DRIE UITKOMSTEN, EN DE DERDE IS DE REDEN DAT HIJ ER IS.

   Op 15 september 2026 las een lezer van deze uitvoer "geen poort gezakt" als
   bewijs, terwijl er een stapel poorten niet had gedraaid. De uitvoer zei het
   goede ("niet gedraaid: N -- en dat is geen groen") en de exitcode zei het
   tegenovergestelde. Dezelfde fout maakte de keten die dag met een GEANNULEERDE
   run: nul gezakte jobs, en dus "niets rood".

   Afwezigheid van falen is geen bewijs. Niet gemeten is geen goede uitslag
   (LAT.md regel 12), en een poort bewijst alleen zijn eigen bereik (regel 17).
   ========================================================================== */
test('een gezakte poort wint van alles: de stand is GEZAKT', () => {
  assert.equal(lokaal.oordeelVan(1, 0, 0), 'GEZAKT');
  assert.equal(lokaal.oordeelVan(1, 9, 9), 'GEZAKT', 'ook als er van alles niet draaide');
});

test('niets gezakt maar niet alles gedraaid is ONBEWEZEN -- niet groen en niet rood', () => {
  assert.equal(lokaal.oordeelVan(0, 1, 0), 'ONBEWEZEN');
  assert.equal(lokaal.oordeelVan(0, 33, 0), 'ONBEWEZEN');
});

/* Een poort die alleen bij GitHub bestaat, is hier net zo goed geen uitspraak.
   Zou die niet meetellen, dan heet een lokale ronde "bewezen" terwijl de helft
   van de keten er niet in zat. */
test('een poort die alleen in de keten draait telt ook als ONBEWEZEN', () => {
  assert.equal(lokaal.oordeelVan(0, 0, 1), 'ONBEWEZEN');
});

test('BEWEZEN is alleen BEWEZEN als er niets ontbreekt en niets viel', () => {
  assert.equal(lokaal.oordeelVan(0, 0, 0), 'BEWEZEN');
});

/* ============================================================================
   DE DIENSTEN VAN EEN JOB (`services:`), EN DE WERKRUIMTE VAN DE RUNNER

   De Slotsuite start de diensten van de job `keuringen` zoals de runner dat
   doet (scripts/slotsuite.js, de PostgreSQL-laag). Image, omgeving, poorten en
   gezondheid komen uit de werkstroom en worden nergens overgetypt: wat hier
   niet letterlijk staat of wat docker anders zou lezen, is een fout, en dan
   start er niets.
   ========================================================================== */
const dienstJob = regels => W.ontleed(['jobs:', '  j:', '    runs-on: ubuntu-latest', '    services:',
  ...regels.map(r => '      ' + r), '    steps:', '      - run: node scripts/check.js'].join('\n')).jobs.j;
const PG_DIENST = ['postgres:', '  image: postgres:16-alpine', '  env:', '    POSTGRES_USER: postgres',
  '    POSTGRES_DB: rtgtest', '  ports:', '    - 5432:5432', '  options: >-',
  '    --health-cmd "pg_isready -U postgres" --health-interval 10s', '    --health-timeout 5s --health-retries 5'];

test('de diensten van een job: image, omgeving, poorten en gezondheid zoals ze er staan', () => {
  assert.equal(typeof W.dienstenVan, 'function', 'werkstroom.js leest de diensten van een job niet');
  const uit = W.dienstenVan(dienstJob([...PG_DIENST, 'redis:', '  image: redis:7-alpine', '  ports:', '    - 6379:6379',
    '  options: --health-cmd "redis-cli ping"']));
  assert.equal(uit.fout, undefined, uit.fout);
  assert.deepEqual(uit.diensten, [
    { naam: 'postgres', image: 'postgres:16-alpine', env: { POSTGRES_USER: 'postgres', POSTGRES_DB: 'rtgtest' },
      poorten: [{ host: 5432, container: 5432 }],
      opties: ['--health-cmd', 'pg_isready -U postgres', '--health-interval', '10s', '--health-timeout', '5s', '--health-retries', '5'],
      gezondheid: { cmd: 'pg_isready -U postgres', interval: 10000, timeout: 5000, retries: 5, start: 0 } },
    { naam: 'redis', image: 'redis:7-alpine', env: {}, poorten: [{ host: 6379, container: 6379 }],
      opties: ['--health-cmd', 'redis-cli ping'],
      gezondheid: { cmd: 'redis-cli ping', interval: 30000, timeout: 30000, retries: 3, start: 0 } }
  ], 'wat de YAML niet zet, is wat docker zelf neemt (30s, 30s, 3, 0s)');
  assert.deepEqual(W.dienstenVan(W.ontleed('jobs:\n  j:\n    steps:\n      - run: node scripts/check.js').jobs.j), { diensten: [] });
  const echt = W.dienstenVan(W.ontleed(fs.readFileSync(path.join(__dirname, '..', '.github/workflows/ci.yml'), 'utf8')).jobs.keuringen);
  assert.equal(echt.fout, undefined, echt.fout);
  assert.deepEqual(echt.diensten.map(d => d.naam), ['postgres', 'redis'], 'de echte keuringen-job');
});

test('een dienst die hier een andere container zou zijn, is een fout en geen dienst', () => {
  const zonder = (van, naar) => PG_DIENST.map(r => r === van ? naar : r);
  for (const [naam, regels, fout] of [
    ['een kaal image', ['postgres: postgres:16-alpine'], /geen afbeelding/],
    ['een lijst', ['- postgres'], /geen afbeelding van diensten/],
    ['credentials', [...PG_DIENST, '  credentials:', '    username: x'], /credentials/],
    ['volumes', [...PG_DIENST, '  volumes:', '    - /x:/y'], /volumes/],
    ['een image uit de matrix', zonder('  image: postgres:16-alpine', '  image: postgres:${{ matrix.pg }}'), /image/],
    ['een geheim in de omgeving', zonder('    POSTGRES_USER: postgres', '    POSTGRES_USER: ${{ secrets.PG }}'), /omgeving/],
    ['een shellvariabele in de omgeving', zonder('    POSTGRES_USER: postgres', '    POSTGRES_USER: $USER'), /omgeving/],
    ['een poort zonder host', zonder('    - 5432:5432', '    - 5432'), /poort/],
    ['een poort uit een expressie', zonder('    - 5432:5432', '    - ${{ x }}:5432'), /poort/],
    ['een poort buiten bereik', zonder('    - 5432:5432', '    - 70000:5432'), /poort/],
    ['twee diensten op dezelfde poort', [...PG_DIENST, 'tweede:', '  image: postgres:16-alpine', '  ports:', '    - 5432:5433',
      '  options: --health-cmd "pg_isready"'], /poort/],
    ['een andere optie', zonder('    --health-timeout 5s --health-retries 5', '    --health-timeout 5s --shm-size 1g'), /--shm-size/],
    ['een optie twee keer', zonder('    --health-timeout 5s --health-retries 5', '    --health-timeout 5s --health-retries 5 --health-retries 9'), /twee keer/],
    ['een optie zonder waarde', zonder('    --health-timeout 5s --health-retries 5', '    --health-timeout 5s --health-retries'), /zonder waarde/],
    ['geen gezondheidscontrole', zonder('    --health-cmd "pg_isready -U postgres" --health-interval 10s', '    --health-interval 10s'), /--health-cmd/],
    ['een variabele in de controle', zonder('    --health-cmd "pg_isready -U postgres" --health-interval 10s',
      '    --health-cmd "pg_isready -U $PGUSER" --health-interval 10s'), /opties/],
    ['een open aanhaling', zonder('    --health-cmd "pg_isready -U postgres" --health-interval 10s', '    --health-cmd "pg_isready -U postgres --health-interval 10s'), /opties/],
    ['een duur die docker anders leest', zonder('    --health-timeout 5s --health-retries 5', '    --health-timeout 5 --health-retries 5'), /--health-timeout/],
    ['een telling die geen getal is', zonder('    --health-timeout 5s --health-retries 5', '    --health-timeout 5s --health-retries vijf'), /--health-retries/]
  ]) {
    const uit = W.dienstenVan(dienstJob(regels));
    assert.deepEqual(uit.diensten, [], naam + ': geen enkele dienst');
    assert.match(String(uit.fout), fout, naam);
  }
});

/* `${{ github.workspace }}` is op de runner de checkout waarin de stap draait;
   hier is dat de wortel van deze werkboom. De Slotsuite vult hem in voor de
   PostgreSQL-stap (NODE_OPTIONS met test/toetsnaam.js), en alleen in een
   waarde waarin elke expressie die ene is. Het is geen regel van de
   herleidingstabel: de lokale keten leest hem niet, en een rij die er een
   draagt, blijft daar ketenwaarde. */
test('de werkruimte van de runner wordt de wortel, alleen in een waarde waarin elke expressie de werkruimte is', () => {
  assert.equal(typeof W.metWerkruimte, 'function', 'werkstroom.js vult de werkruimte nergens in');
  const gat = (env, opdracht) => W.poortenVan('fixture.yml', ['on:', '  push:', 'jobs:', '  j:', '    steps:',
    '      - run: ' + (opdracht || 'node scripts/check.js'), '        env:',
    ...Object.entries(env).map(([k, v]) => '          ' + k + ': ' + v)].join('\n')).find(g => g.soort === 'toets');
  const g = gat({ NODE_OPTIONS: '--require "${{ github.workspace }}/test/toetsnaam.js"', PAD: '${{github.workspace}}/a:${{ github.workspace }}/b' });
  assert.equal(W.oordeel(g).soortReden, 'ketenwaarde', 'in de keten is het een ketenwaarde');
  const m = W.metWerkruimte(g, '/w/boom');
  assert.deepEqual(W.stapOmgeving(m), { NODE_OPTIONS: '--require "/w/boom/test/toetsnaam.js"', PAD: '/w/boom/a:/w/boom/b' });
  assert.equal(W.oordeel(m).lokaal, true, 'met de wortel ingevuld is het dezelfde stap');
  assert.equal(W.oordeel(g).soortReden, 'ketenwaarde', 'het gat zelf blijft zoals het was');
  const gemengd = W.metWerkruimte(gat({ X: '${{ github.workspace }}/${{ github.sha }}' }), '/w/boom');
  assert.equal(W.stapOmgeving(gemengd).X, undefined, 'een andere expressie ernaast: niets ingevuld');
  assert.equal(W.oordeel(gemengd).soortReden, 'ketenwaarde');
  const geheim = W.metWerkruimte(gat({ X: '${{ github.workspace }}', T: '${{ secrets.T }}' }), '/w/boom');
  assert.equal(W.oordeel(geheim).soortReden, 'geheim', 'een geheim blijft een geheim');
  const opdracht = W.metWerkruimte(gat({}, 'node scripts/check.js --pad=${{ github.workspace }}'), '/w/boom');
  assert.equal(W.oordeel(opdracht).soortReden, 'ketenwaarde', 'in de opdracht vult hij niets in');
  for (const wortel of ['/w/"boom', '/w/$boom', '/w/b\\oom', 'relatief'])
    assert.equal(W.oordeel(W.metWerkruimte(g, wortel)).soortReden, 'ketenwaarde', wortel + ': geen wortel die de waarde anders laat lezen');
  const db = W.metWerkruimte(gat({ DATABASE_URL: 'postgresql://x@localhost:5432/x', W: '${{ github.workspace }}' }), '/w/boom');
  assert.deepEqual(db.voorzieningen, ['postgres'], 'de voorzieningen blijven die van de stap');
});

/* DE BROWSER VAN DE KETEN (herstelronde 4). De keten installeert de Chromium
   van de playwright die de lockfile pint (npm ci, dan scripts/browserinstall.js).
   De voorziening `browser` nam hier elke Chromium aan: een globale playwright
   met een andere build, of de eigen CDP-driver. Een schermtoets of een a11y-scan
   in een andere build is een ander experiment, ook waar de laag gelijkAan heet.
   Nu telt alleen de build van de vastgelegde playwright. */
test('de voorziening browser is de Chromium van de playwright uit de lockfile, en geen andere', () => {
  const basis = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-browserwortel-'));
  const wortel = (naam, o) => {
    const w = path.join(basis, naam);
    fs.mkdirSync(path.join(w, 'node_modules', 'playwright'), { recursive: true });
    fs.writeFileSync(path.join(w, 'package-lock.json'), JSON.stringify({ packages: { 'node_modules/playwright': { version: o.lock } } }));
    if (o.heeft) fs.writeFileSync(path.join(w, 'node_modules', 'playwright', 'package.json'), JSON.stringify({ name: 'playwright', version: o.heeft, main: 'index.js' }));
    const chrome = path.join(w, 'chromium-' + o.lock, 'chrome');
    if (o.binary) { fs.mkdirSync(path.dirname(chrome), { recursive: true }); fs.writeFileSync(chrome, ''); }
    fs.writeFileSync(path.join(w, 'node_modules', 'playwright', 'index.js'),
      'module.exports = { chromium: { executablePath: () => ' + JSON.stringify(chrome) + ' } };\n');
    return w;
  };
  const staat = w => lokaal.voorzieningStaat('browser', { opdracht: '' }, true, w);
  try {
    assert.equal(staat(wortel('goed', { lock: '1.66.0', heeft: '1.66.0', binary: true })).er, true);
    const anders = staat(wortel('anders', { lock: '1.66.0', heeft: '1.65.0', binary: true }));
    assert.equal(anders.er, false, 'een playwright buiten de lockfile om');
    assert.match(anders.hoe, /1\.65\.0.*1\.66\.0/);
    const zonder = staat(wortel('zonder', { lock: '1.66.0', heeft: '1.66.0', binary: false }));
    assert.equal(zonder.er, false, 'de gepinde build staat er niet, wat er verder ook staat');
    assert.match(zonder.hoe, /browserinstall/);
    assert.equal(staat(wortel('leeg', { lock: '1.66.0', heeft: null, binary: false })).er, false, 'geen playwright in node_modules');
  } finally { fs.rmSync(basis, { recursive: true, force: true }); }
});

/* HET BOUWSEL HOORT BIJ DE JOB DIE BOUWT (herstelronde 4). De laag bouw van de
   Slotsuite draait scripts/build.js voor de laag keten, en public/dist staat in
   .gitignore. Een job van de keten begint op een verse checkout: hij ziet
   public/dist alleen als een eerdere stap van dezelfde job bouwt (ci.yml#norm).
   Hier zag elke rij die hier draait het bouwsel van de Slotsuite, ook de
   schermtoetsen van desktop-standard.yml, en daar levert statischGzip dan het
   verkleinde bouwsel in plaats van de bron. Nu ziet een rij het alleen als zijn
   job eerder bouwt, en wat een rij erin schrijft, blijft niet staan. */
test('een rij ziet public/dist alleen als zijn job eerder bouwt, en wat een rij erin schrijft blijft niet staan', async () => {
  const fixture = wegwerpRepo(), wortel = fixture.repo;
  fs.writeFileSync(path.join(wortel, '.gitignore'), 'public/dist/\n');
  fixture.git('add', '.gitignore'); fixture.git('commit', '-qm', 'genegeerd bouwsel');
  const map = fixtureMap({ 'bouw.yml': ['on:', '  push:', 'jobs:',
    '  bouwt:', '    steps:', '      - run: node scripts/check.js', '      - run: npm run build', '      - run: node scripts/ci-keten.js',
    '  kaal:', '    steps:', '      - run: node scripts/ast-scan.js'] });
  const dist = path.join(wortel, 'public', 'dist');
  const inhoud = () => fs.existsSync(dist) ? fs.readdirSync(path.join(dist, 'min')).sort().join(',') : null;
  try {
    fs.mkdirSync(path.join(dist, 'min'), { recursive: true });
    fs.writeFileSync(path.join(dist, 'min', 'a.js'), 'van de bouw');
    const rijen = lokaal.plan({ map, alle: true, replay: false, gedekt: new Set(), register: false, wortel, voorziening: () => ({ er: true }) });
    assert.deepEqual(rijen.map(r => r.gat.job + ':' + r.doel + ':' + r.stand + ':' + r.bouwVooraf).sort(), [
      'bouwt:scripts/build.js:draait:false', 'bouwt:scripts/check.js:draait:false',
      'bouwt:scripts/ci-keten.js:draait:true', 'kaal:scripts/ast-scan.js:draait:false']);
    const zag = {};
    const uit = await lokaalVoerUit(rijen, { bronpoort: bronpoortFixture, wortel, log: () => {}, draai: (rij, w) => {
      assert.equal(w, wortel);
      zag[rij.doel] = inhoud();
      fs.mkdirSync(path.join(dist, 'min'), { recursive: true });
      fs.writeFileSync(path.join(dist, 'min', 'van-' + path.basename(rij.doel)), 'x');
      return { ok: true, code: 0, uit: '', ms: 1 };
    } });
    assert.equal(uit.gedraaid, 4);
    assert.deepEqual(zag, { 'scripts/check.js': null, 'scripts/build.js': null, 'scripts/ci-keten.js': 'a.js', 'scripts/ast-scan.js': null },
      'alleen de rij na de bouw in zijn eigen job ziet het bouwsel, en geen rij ziet wat een andere schreef');
    assert.equal(inhoud(), 'a.js', 'na de ronde staat het bouwsel van de bouw er weer, en niets anders');
    assert.equal(fs.readFileSync(path.join(dist, 'min', 'a.js'), 'utf8'), 'van de bouw');
    const stuk = await lokaalVoerUit(rijen, { bronpoort: bronpoortFixture, wortel, log: () => {}, draai: () => { throw new Error('stuk'); } });
    assert.equal(stuk.gezakt, 1); assert.equal(stuk.boek.fout, 'stuk');
    assert.equal(inhoud(), 'a.js', 'ook als een rij omvalt');
    assert.ok(!fs.readdirSync(os.tmpdir()).some(n => n.startsWith('rtg-bouwsel-') && !n.startsWith('rtg-bouwsel-wortel-') &&
      fs.existsSync(path.join(os.tmpdir(), n, 'dist'))), 'er blijft geen bouwsel opzij staan');
  } finally {
    fs.rmSync(wortel, { recursive: true, force: true });
    fs.rmSync(map, { recursive: true, force: true });
  }
});

/* EEN ONBEKENDE VOORZIENING IS ER NIET (herstelronde 5). voorzieningStaat gaf
   voor een naam zonder eigen tak {er: true}: een nieuwe voorziening waar
   niemand een peiling voor schreef, telde dan meteen als aanwezig, ook in
   laagMist van de Slotsuite. Nu andersom: zonder peiling is ze er niet, en de
   reden zegt dat. */
test('een voorziening zonder eigen peiling is er niet, en zegt waarom', () => {
  for (const naam of ['rtg-onbekend', 'xvfb', 'rust']) {
    const s = lokaal.voorzieningStaat(naam, { opdracht: '' }, true);
    assert.equal(s.er, false, naam + ' heeft geen peiling en telt toch als aanwezig');
    assert.match(s.hoe, /onbekende voorziening/);
  }
});

/* WEBKIT IS GEEN `browser` (herstelronde 5). Elke `playwright install` maakte
   van een job een browserjob met de voorziening `browser`, de vastgelegde
   Chromium, ook `npx playwright install --with-deps webkit`. Een rij met
   RTG_TEST_MOTOR=webkit (desktop-standard.yml: mobile-content en de
   kernroutes) telde zo als lokaal op het referentieprofiel, en sloeg hier zonder
   WebKit al zijn toetsen over met exitcode 0. Nu eist zo'n rij `webkit`, met
   een eigen peiling, en een job heet alleen naar de browsers die hij neerzet. */
test('een rij die in WebKit draait, eist webkit en niet alleen de vastgelegde Chromium', () => {
  const rijen = W.poortenVan('fixture.yml', [
    'on:', '  pull_request:', 'jobs:',
    '  beide:', '    runs-on: ubuntu-24.04', '    steps:',
    '      - run: node scripts/browserinstall.js',
    '      - run: npx playwright install --with-deps webkit',
    '      - run: node scripts/desktop-audit.js',
    '      - run: node --test test/mobile-content.e2e.js',
    '        env:', '          RTG_TEST_MOTOR: webkit',
    '  alleen-webkit:', '    runs-on: ubuntu-24.04', '    steps:',
    '      - run: npx playwright install --with-deps webkit',
    '      - run: node --test test/kantoordeur.e2e.js',
    '        env:', '          RTG_TEST_MOTOR: webkit',
    '  zonder-browser:', '    runs-on: ubuntu-24.04', '    steps:',
    '      - run: node scripts/check.js',
    /* Herstelronde 6: `playwright install` zonder naam zet alle drie neer, en
       een motor buiten Chromium en WebKit vraagt een eigen voorziening. */
    '  alles:', '    runs-on: ubuntu-24.04', '    steps:',
    '      - run: npx playwright install --with-deps',
    '      - run: node --test test/agenda.e2e.js',
    '      - run: node --test test/adaptief.e2e.js',
    '        env:', '          RTG_TEST_MOTOR: firefox',
    '      - run: node --test test/apps-ui.e2e.js',
    '        env:', '          RTG_TEST_MOTOR: webkit'
  ].join('\n'));
  const van = doel => rijen.find(g => g.doel === doel).voorzieningen.slice().sort();
  assert.deepEqual(van('scripts/desktop-audit.js'), ['browser'], 'een rij in Chromium vraagt alleen de vastgelegde Chromium');
  assert.deepEqual(van('test/mobile-content.e2e.js'), ['browser', 'webkit'], 'Chromium als referentie, en WebKit');
  assert.deepEqual(van('test/kantoordeur.e2e.js'), ['webkit'], 'een job die alleen WebKit neerzet');
  assert.deepEqual(van('scripts/check.js'), []);
  assert.deepEqual(van('test/agenda.e2e.js'), ['browser'], 'playwright install zonder naam zet Chromium neer');
  assert.deepEqual(van('test/adaptief.e2e.js'), ['browser', 'browsermotor:firefox'], 'Firefox heeft geen peiling: een eigen voorziening');
  assert.deepEqual(van('test/apps-ui.e2e.js'), ['browser', 'webkit'], 'en WebKit ook');
  assert.equal(lokaal.voorzieningStaat('browsermotor:firefox', { opdracht: '' }, true).er, false, 'die hier niet als aanwezig telt');
  // De echte werkstroom: beide WebKit-rijen van desktop-standard.yml.
  const echt = W.poorten().filter(g => g.werkstroom === 'desktop-standard.yml' && (g.env || {}).RTG_TEST_MOTOR === 'webkit');
  assert.equal(echt.length, 2);
  for (const g of echt) assert.ok(g.voorzieningen.includes('webkit'), g.werkstroom + ':' + g.regel + ' eist geen webkit');
  // Op een profiel zonder webkit (hier met de hand: browser en docker) draait geen van beide hier.
  const oordeel = n => ['browser', 'docker'].includes(n) ? { er: true } : { er: false, hoe: n + ' valt buiten het profiel' };
  const plan = lokaal.plan({ alle: true, gedekt: lokaal.gewoneRonde([]), voorziening: oordeel, register: false });
  for (const g of echt) {
    const rij = plan.find(r => r.gat.werkstroom === g.werkstroom && r.gat.regel === g.regel);
    assert.equal(rij.stand, 'voorziening', g.regel + ' telt hier als ' + rij.stand);
  }
});

test('de voorziening webkit is de WebKit van de playwright uit de lockfile, en hij start', () => {
  const basis = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-webkitwortel-'));
  const wortel = (naam, o) => {
    const w = path.join(basis, naam);
    fs.mkdirSync(path.join(w, 'node_modules', 'playwright'), { recursive: true });
    fs.writeFileSync(path.join(w, 'package-lock.json'), JSON.stringify({ packages: { 'node_modules/playwright': { version: o.lock } } }));
    fs.writeFileSync(path.join(w, 'node_modules', 'playwright', 'package.json'), JSON.stringify({ name: 'playwright', version: o.heeft, main: 'index.js' }));
    const webkit = path.join(w, 'webkit-' + o.lock, 'pw_run.sh');
    if (o.binary) { fs.mkdirSync(path.dirname(webkit), { recursive: true }); fs.writeFileSync(webkit, ''); }
    fs.writeFileSync(path.join(w, 'node_modules', 'playwright', 'index.js'),
      'module.exports = { webkit: { executablePath: () => ' + JSON.stringify(webkit) + ', launch: async () => ' +
      (o.start ? '({ close: async () => {} })' : '{ throw new Error("libwoff2dec.so.1.0.2: cannot open shared object file"); }') + ' } };\n');
    return w;
  };
  const staat = w => lokaal.voorzieningStaat('webkit', { opdracht: '' }, true, w);
  try {
    assert.equal(staat(wortel('goed', { lock: '1.66.0', heeft: '1.66.0', binary: true, start: true })).er, true);
    assert.equal(staat(wortel('anders', { lock: '1.66.0', heeft: '1.65.0', binary: true, start: true })).er, false, 'een playwright buiten de lockfile om');
    const zonder = staat(wortel('zonder', { lock: '1.66.0', heeft: '1.66.0', binary: false, start: true }));
    assert.equal(zonder.er, false, 'de WebKit van de lockfile staat er niet');
    assert.match(zonder.hoe, /playwright install --with-deps webkit/);
    const kaal = staat(wortel('kaal', { lock: '1.66.0', heeft: '1.66.0', binary: true, start: false }));
    assert.equal(kaal.er, false, 'zonder de systeembibliotheken van --with-deps start WebKit niet');
    assert.match(kaal.hoe, /start hier niet/);
  } finally { fs.rmSync(basis, { recursive: true, force: true }); }
});

/* DE HAKEN VAN npm HOREN BIJ DE VORM (herstelronde 5). `npm run test:deel --
   x` draait eerst pretest:deel (`npm run motor:build`, dus cargo), en `node
   scripts/test-runner.js x` niet. Die twee waren hier een vorm: een stap van de
   Slotsuite zonder de haak dekte de rij van de keten met de haak. Nu staan de
   haken in de vorm, en vraagt een rij met een haak die cargo draait de
   voorziening `cargo`; een cargo-stap in motor/ vraagt het kanaal dat
   rust-toolchain.toml pint. */
test('een npm-rij met een haak is een andere vorm dan het kale script, en vraagt wat de haak draait', () => {
  const map = fixtureMap({ 'haak.yml': ['on:', '  pull_request:', 'jobs:', '  a:', '    steps:',
    '      - run: npm run test:deel -- --bestanden=a.test.js',
    '      - run: cargo build --release --locked', '        working-directory: motor'] });
  const kaal = [{ id: 'x', hard: true, stappen: [['been', [process.execPath, ['scripts/test-runner.js', '--bestanden=a.test.js'], {}]]] }];
  const metHaak = [{ id: 'x', hard: true, stappen: [['been', [process.execPath, ['scripts/test-runner.js', '--bestanden=a.test.js'], {}, undefined, undefined,
    { voor: ['pretest:deel'], na: [] }]]] }];
  try {
    const stand = lagen => lokaal.plan({ map, gedekt: lokaal.gewoneRonde(lagen), voorziening: () => ({ er: true }), register: false })
      .find(r => r.gat.regel === 6).stand;
    assert.notEqual(stand(kaal), 'gedekt', 'een stap zonder de haak dekt de rij met de haak niet');
    assert.equal(stand(metHaak), 'gedekt', 'met dezelfde haak wel');
    const rijen = W.poorten({ map });
    assert.deepEqual(W.hakenVan('npm run test:deel -- --bestanden=a.test.js'), { voor: ['pretest:deel'], na: [] });
    assert.ok(rijen.find(g => g.regel === 6).voorzieningen.includes(W.rustVan('')), 'de haak bouwt met de gedeelde toolchain');
    const kanaal = /^\s*channel\s*=\s*"([\w.-]+)"/m.exec(fs.readFileSync(path.join(__dirname, '..', 'rust-toolchain.toml'), 'utf8'))[1];
    assert.equal(W.rustVan('motor'), 'rust:' + kanaal, 'in motor/ pint rust-toolchain.toml het kanaal');
    assert.equal(W.rustVan(''), 'rust:' + kanaal, 'de wortel gebruikt dezelfde pin als motor/');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

test('de voorziening cargo is een stabiele cargo op het PATH van een stap, en rust:<kanaal> een kanaal van rustup', t => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cargo-'));
  const was = process.env.PATH;
  t.after(() => { process.env.PATH = was; fs.rmSync(bin, { recursive: true, force: true }); });
  const nep = versie => {
    fs.writeFileSync(path.join(bin, 'cargo'), '#!/bin/sh\necho "' + versie + '"\n', { mode: 0o755 });
    fs.writeFileSync(path.join(bin, 'rustup'), '#!/bin/sh\n[ "$1 $2 $3 $4" = "run 1.97.1 cargo --version" ] && [ "$RUSTUP_AUTO_INSTALL" = 0 ] && echo "cargo 1.97.1 (x)" && exit 0\nexit 1\n', { mode: 0o755 });
  };
  process.env.PATH = bin + path.delimiter + was;
  nep('cargo 1.97.0 (c980f4866 2026-06-30)');
  assert.equal(lokaal.voorzieningStaat('cargo', { opdracht: '' }, true).er, true);
  nep('cargo 1.99.0-nightly (abc 2026-12-01)');
  const nightly = lokaal.voorzieningStaat('cargo', { opdracht: '' }, true);
  assert.equal(nightly.er, false, 'een nightly is een ander kanaal dan de runner bouwt');
  assert.match(nightly.hoe, /nightly/);
  assert.equal(lokaal.voorzieningStaat('rust:1.97.1', { opdracht: '' }, true).er, true);
  assert.equal(lokaal.voorzieningStaat('rust:1.2.3', { opdracht: '' }, true).er, false, 'een kanaal dat rustup hier niet heeft, en zonder het op te halen');
  fs.rmSync(path.join(bin, 'cargo'));
  fs.writeFileSync(path.join(bin, 'cargo'), '#!/bin/sh\nexit 127\n', { mode: 0o755 });
  assert.equal(lokaal.voorzieningStaat('cargo', { opdracht: '' }, true).er, false);
});

/* DE CONFIGURATIE VAN CARGO (herstelronde 7). CARGO_HOME gaat mee naar elk
   kind (scripts/lib/kindomgeving.js, GEREEDSCHAP), en cargo leest
   $CARGO_HOME/config.toml (anders ~/.cargo/config.toml) en .cargo/config.toml
   in elke map boven de plek waar hij draait. `npm run motor:build` bouwde de
   motor hier dan met de [build]- en [profile]-instellingen van de
   ontwikkelaar (een target-dir elders, overflow-checks uit). De runner heeft
   geen van die bestanden; een .cargo in de commit wel, en die telt. */
test('een eigen configuratie van cargo, in CARGO_HOME of in een map boven de wortel, maakt cargo en rust:<kanaal> afwezig', t => {
  const { spawnSync } = require('node:child_process');
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cargo-'));
  const thuis = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cargothuis-'));
  const boven = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-boven-'));
  const wortel = path.join(boven, 'repo');
  const was = { PATH: process.env.PATH, CARGO_HOME: process.env.CARGO_HOME };
  t.after(() => {
    for (const [n, v] of Object.entries(was)) if (v === undefined) delete process.env[n]; else process.env[n] = v;
    for (const m of [bin, thuis, boven]) fs.rmSync(m, { recursive: true, force: true });
  });
  fs.writeFileSync(path.join(bin, 'cargo'), '#!/bin/sh\necho "cargo 1.97.0 (c980f4866 2026-06-30)"\n', { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'rustup'), '#!/bin/sh\n[ "$1 $2" = "run 1.97.1" ] && echo "cargo 1.97.1 (x)" && exit 0\nexit 1\n', { mode: 0o755 });
  process.env.PATH = bin + path.delimiter + was.PATH;
  process.env.CARGO_HOME = thuis;
  fs.mkdirSync(path.join(wortel, 'motor'), { recursive: true });
  const git = (...a) => spawnSync('git', a, { cwd: wortel, encoding: 'utf8', env: Object.assign({}, process.env, { GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1' }) });
  git('init', '-q');
  const staat = naam => lokaal.voorzieningStaat(naam, { opdracht: '' }, true, wortel);
  assert.equal(staat('cargo').er, true, 'zonder eigen configuratie');
  assert.equal(staat('rust:1.97.1').er, true);

  fs.writeFileSync(path.join(thuis, 'config.toml'), '[build]\ntarget-dir = "elders"\n');
  for (const naam of ['cargo', 'rust:1.97.1']) {
    const s = staat(naam);
    assert.equal(s.er, false, naam + ' met $CARGO_HOME/config.toml');
    assert.ok(s.hoe.includes(path.join(thuis, 'config.toml')), s.hoe);
  }
  fs.rmSync(path.join(thuis, 'config.toml'));
  fs.writeFileSync(path.join(thuis, 'config'), '[build]\n');
  assert.equal(staat('cargo').er, false, 'ook de oude naam zonder .toml');
  fs.rmSync(path.join(thuis, 'config'));

  fs.mkdirSync(path.join(boven, '.cargo'));
  fs.writeFileSync(path.join(boven, '.cargo', 'config.toml'), '[profile.release]\noverflow-checks = false\n');
  const voorouder = staat('cargo');
  assert.equal(voorouder.er, false, 'een .cargo in een map boven de wortel');
  assert.ok(voorouder.hoe.includes(path.join(boven, '.cargo', 'config.toml')), voorouder.hoe);
  fs.rmSync(path.join(boven, '.cargo'), { recursive: true });

  /* Een .cargo die de commit zelf draagt, heeft de keten ook; ongevolgd niet. */
  fs.mkdirSync(path.join(wortel, '.cargo'));
  fs.writeFileSync(path.join(wortel, '.cargo', 'config.toml'), '[build]\n');
  assert.equal(staat('cargo').er, false, 'een ongevolgde .cargo in de wortel');
  git('add', '.cargo/config.toml');
  assert.equal(git('-c', 'user.email=a@b', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'c').status, 0);
  assert.equal(staat('cargo').er, true, 'een .cargo uit de commit');
});

/* DE NPM VAN DE NODE (herstelronde 7). setup-node zet een node met de npm die
   bij die node hoort (26.15.0 levert npm 11.21.3). node:<versie> keek naar de
   node van dit proces en die op het PATH van een stap, maar niet naar npm: met
   node 26.15.0 en een npm van een andere installatie op het PATH (hier 10.9.9)
   stond node:26.15.0 op aanwezig, en `npm audit` (ci.yml:1188, lokaal), `npm
   ci` in een replay en elke `npm run` draaiden op een andere npm. Nu moet de
   npm op het PATH van een stap de npm zijn die naast die node staat. */
test('node:<versie> vraagt ook de npm die bij die node hoort, op het PATH van een stap', t => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-npm-'));
  const was = process.env.PATH;
  t.after(() => { process.env.PATH = was; fs.rmSync(bin, { recursive: true, force: true }); });
  const eigen = JSON.parse(fs.readFileSync(path.join(path.dirname(path.dirname(fs.realpathSync(process.execPath))),
    'lib', 'node_modules', 'npm', 'package.json'), 'utf8')).version;
  const wil = 'node:' + process.versions.node;
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  fs.writeFileSync(path.join(bin, 'npm'), '#!/bin/sh\necho 10.9.9\n', { mode: 0o755 });
  process.env.PATH = bin + path.delimiter + was;
  const anders = lokaal.voorzieningStaat(wil, { opdracht: '' }, true);
  assert.equal(anders.er, false, 'een andere npm naast de goede node');
  assert.match(anders.hoe, /npm 10\.9\.9/);
  assert.ok(anders.hoe.includes(eigen), anders.hoe);
  fs.writeFileSync(path.join(bin, 'npm'), '#!/bin/sh\necho ' + eigen + '\n', { mode: 0o755 });
  assert.equal(lokaal.voorzieningStaat(wil, { opdracht: '' }, true).er, true, 'de npm van die node');
  fs.rmSync(path.join(bin, 'npm'));
  fs.writeFileSync(path.join(bin, 'npm'), '#!/bin/sh\nexit 127\n', { mode: 0o755 });
  assert.equal(lokaal.voorzieningStaat(wil, { opdracht: '' }, true).er, false, 'geen werkende npm');
});

/* EN ALS DIE NPM NIET TE LEZEN IS (tegenkeuring ronde 8, mutant NA2). Staat
   naast de node op het PATH van een stap geen lib/node_modules/npm, dan weet
   de peiling niet welke npm die node levert. Dan is node:<versie> er niet:
   een npm die toevallig werkt, is nog niet de npm van setup-node. */
test('node:<versie> zonder leesbare npm naast de node is er niet', t => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-npmweg-'));
  const was = process.env.PATH;
  t.after(() => { process.env.PATH = was; fs.rmSync(bin, { recursive: true, force: true }); });
  const eigen = JSON.parse(fs.readFileSync(path.join(path.dirname(path.dirname(fs.realpathSync(process.execPath))),
    'lib', 'node_modules', 'npm', 'package.json'), 'utf8')).version;
  const wil = 'node:' + process.versions.node;
  /* Een node die zegt wie hij is, met een prefix zonder npm ernaast. */
  fs.mkdirSync(path.join(bin, 'bin'));
  const node = path.join(bin, 'bin', 'node');
  fs.writeFileSync(node, '#!/bin/sh\ncase "$1" in\n  --version) echo v' + process.versions.node + ' ;;\n  -p) echo ' + node + ' ;;\nesac\n', { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'bin', 'npm'), '#!/bin/sh\necho ' + eigen + '\n', { mode: 0o755 });
  process.env.PATH = path.join(bin, 'bin') + path.delimiter + was;
  const weg = lokaal.voorzieningStaat(wil, { opdracht: '' }, true);
  assert.equal(weg.er, false, 'geen npm naast de node');
  assert.match(weg.hoe, /niet te lezen/);
  fs.mkdirSync(path.join(bin, 'lib', 'node_modules', 'npm'), { recursive: true });
  fs.writeFileSync(path.join(bin, 'lib', 'node_modules', 'npm', 'package.json'), JSON.stringify({ version: eigen }));
  assert.equal(lokaal.voorzieningStaat(wil, { opdracht: '' }, true).er, true, 'de opzet: met de npm ernaast is hij er');
});

/* DE WORTEL IN HET GEHEUGEN VAN CARGO (tegenkeuring ronde 8, mutant CG6). Of
   cargo er is, hangt van de wortel af: een eigen .cargo boven de motor maakt
   hem afwezig (cargoConfig). Zonder de wortel in de sleutel deelde een proces
   dat voor twee wortels meet de eerste uitslag. */
test('het geheugen van de voorziening cargo is per wortel', t => {
  const { spawnSync } = require('node:child_process');
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cargo2-'));
  const thuis = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cargothuis2-'));
  const kaal = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cargokaal-'));
  const eigen = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cargoeigen-'));
  const was = { PATH: process.env.PATH, CARGO_HOME: process.env.CARGO_HOME };
  t.after(() => {
    for (const [n, v] of Object.entries(was)) if (v === undefined) delete process.env[n]; else process.env[n] = v;
    for (const m of [bin, thuis, kaal, eigen]) fs.rmSync(m, { recursive: true, force: true });
  });
  fs.writeFileSync(path.join(bin, 'cargo'), '#!/bin/sh\necho "cargo 1.97.0 (c980f4866 2026-06-30)"\n', { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'rustup'), '#!/bin/sh\n[ "$1 $2" = "run 1.97.1" ] && echo "cargo 1.97.1 (x)" && exit 0\nexit 1\n', { mode: 0o755 });
  process.env.PATH = bin + path.delimiter + was.PATH;
  process.env.CARGO_HOME = thuis;
  for (const w of [kaal, eigen]) {
    fs.mkdirSync(path.join(w, 'motor'));
    spawnSync('git', ['init', '-q'], { cwd: w, env: Object.assign({}, process.env, { GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1' }) });
  }
  fs.mkdirSync(path.join(eigen, '.cargo'));
  fs.writeFileSync(path.join(eigen, '.cargo', 'config.toml'), '[build]\n');
  for (const naam of ['cargo', 'rust:1.97.1']) {
    assert.equal(lokaal.voorzieningStaat(naam, { opdracht: '' }, false, kaal).er, true, naam + ' zonder eigen configuratie');
    assert.equal(lokaal.voorzieningStaat(naam, { opdracht: '' }, false, eigen).er, false, naam + ' met een eigen .cargo, na de andere wortel');
    assert.equal(lokaal.voorzieningStaat(naam, { opdracht: '' }, false, kaal).er, true, naam + ' en weer de eerste');
  }
});

/* DE DOCKER DIE HET KIND KRIJGT (herstelronde 8). De voorziening docker
   peilde met de omgeving van de ontwikkelaar, en het kind krijgt
   kindOmgeving: wat daar niet in staat (DOCKER_CONTEXT, DOCKER_CONFIG) gaat
   niet mee. Een peiling die een andere daemon ziet dan de stap, keurt de
   verkeerde. De nep-docker hier zegt ja zonder DOCKER_CONTEXT en nee met. */
test('de voorziening docker peilt de docker die het kind krijgt', t => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-docker-'));
  const was = { PATH: process.env.PATH, DOCKER_CONTEXT: process.env.DOCKER_CONTEXT };
  t.after(() => {
    for (const [n, v] of Object.entries(was)) if (v === undefined) delete process.env[n]; else process.env[n] = v;
    fs.rmSync(bin, { recursive: true, force: true });
  });
  fs.writeFileSync(path.join(bin, 'docker'), '#!/bin/sh\n[ "$1" = info ] && [ -z "$DOCKER_CONTEXT" ] && exit 0\nexit 1\n', { mode: 0o755 });
  process.env.PATH = bin + path.delimiter + was.PATH;
  process.env.DOCKER_CONTEXT = 'alleen-in-de-shell-van-de-ontwikkelaar';
  assert.equal(lokaal.kindOmgeving({ omgeving: {} }).DOCKER_CONTEXT, undefined, 'de opzet: het kind krijgt de context niet');
  assert.equal(lokaal.voorzieningStaat('docker', { opdracht: '' }, true).er, true, 'dus peilt de voorziening zonder');
});

/* DE VOORZIENING IS DE POORT (herstelronde 6). `git diff --exit-code -- public
   server scripts` (ci.yml, job norm) vraagt schone-werkboom, en die peiling is
   dezelfde git diff over dezelfde paden, vlak voor de rij nog een keer
   (voerUit). Los gedraaid kan de rij dus niet zakken, alleen niet draaien; in
   de keten keurt hij wat `npm run build` in de checkout verandert. Los is het
   dus geen lokale handeling. Met --alle herspeelt de lokale keten de job in
   zijn geheel in een verse werkboom (scripts/lib/jobreplay.js): bouw en dan de
   diff, de vorm van de keten. */
test('een git diff --exit-code is los een tautologie, en draait alleen in de replay van zijn job', () => {
  const [gat] = W.poortenVan('w.yml', ['on:', '  pull_request:', 'jobs:', '  bouw:', '    steps:',
    '      - run: git diff --exit-code -- public server scripts'].join('\n') + '\n');
  assert.deepEqual(gat.voorzieningen, ['schone-werkboom']);
  const o = W.oordeel(gat);
  assert.deepEqual([o.lokaal, o.soortReden], [false, 'tautologie']);
  assert.match(o.reden, /niet zakken, alleen niet draaien/);
  const los = lokaal.plan({ register: false, voorziening: () => ({ er: true }) }).filter(r => /^git diff --exit-code/.test(r.gat.opdracht));
  assert.deepEqual(los.map(r => [r.gat.werkstroom, r.stand, r.oordeel.soortReden]), [['ci.yml', 'niet-lokaal', 'tautologie']]);
  const vol = lokaal.plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  const diff = vol.filter(r => /^git diff --exit-code/.test(r.gat.opdracht));
  assert.deepEqual(diff.map(r => [r.stand, r.replay && r.replay.reeks]), [['draait', 'ci.yml#norm']]);
  assert.ok(vol.some(r => r.doel === 'scripts/build.js' && r.replay && r.replay.reeks === 'ci.yml#norm'), 'met de bouw ervoor, in dezelfde werkboom');
});

/* DE NODE VAN EEN LOSSE RIJ (herstelronde 6). Een rij die scripts/ci-lokaal.js
   zelf draait, uit een job die zijn node met setup-node zet, vraagt die node:
   onder een andere node is het een ander experiment, en dan stond hij hier op
   `draait` (ci.yml:639, ci.yml:648 en ronde.yml:486 tot 511 onder Node 22).
   Een stap voor de setup-node draait op de node van de runner en vraagt niets.
   Een versie die hier niet te lezen is, vraagt een node die er niet is. */
test('een losse rij na setup-node vraagt de node die die actie zet, en draait niet op een andere', () => {
  const nvmrc = fs.readFileSync(path.join(__dirname, '..', '.nvmrc'), 'utf8').trim();
  const zet = '      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce';
  const map = fixtureMap({ 'node.yml': ['on:', '  push:', 'jobs:',
    '  na:', '    steps:', '      - run: node scripts/ci-keten.js --voor', zet, '        with:', "          node-version-file: '.nvmrc'",
    '      - run: node scripts/ci-keten.js --na',
    '  letterlijk:', '    steps:', zet, '        with:', '          node-version: v20', '      - run: node scripts/ci-keten.js --twintig',
    '  kaal:', '    steps:', zet, '      - run: node scripts/ci-keten.js --kaal'] });
  try {
    const gaten = W.poortenVan('node.yml', fs.readFileSync(path.join(map, 'node.yml'), 'utf8')).filter(g => g.soort === 'toets');
    assert.deepEqual(gaten.map(g => [g.opdracht.split(' ').pop(), g.node]),
      [['--voor', null], ['--na', nvmrc], ['--twintig', '20'], ['--kaal', 'onleesbaar:geen versie']]);
    assert.deepEqual(lokaal.eisenVan(gaten[1]), (gaten[1].voorzieningen || []).concat('node:' + nvmrc));
    assert.deepEqual(lokaal.eisenVan(gaten[0]), gaten[0].voorzieningen || []);
    const peil = n => n.startsWith('node:') ? { er: n === 'node:' + nvmrc, hoe: 'de keten zet ' + n.slice(5) } : { er: true };
    const rijen = lokaal.plan({ map, alle: true, replay: false, register: false, gedekt: new Set(), voorziening: peil });
    assert.deepEqual(rijen.map(r => [r.gat.opdracht.split(' ').pop(), r.stand]).sort(),
      [['--kaal', 'voorziening'], ['--na', 'draait'], ['--twintig', 'voorziening'], ['--voor', 'draait']]);
    const zonder = lokaal.plan({ map, alle: true, replay: false, register: false, gedekt: new Set(), voorziening: n => n.startsWith('node:') ? { er: false, hoe: 'andere node' } : { er: true } });
    assert.deepEqual(zonder.filter(r => r.stand === 'draait').map(r => r.gat.opdracht.split(' ').pop()), ['--voor']);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
  /* De echte keten, zoals de tegenkeuring het zag: zonder de node van .nvmrc
     draait geen van die rijen meer. */
  const echt = lokaal.plan({ alle: true, register: false, replay: false, voorziening: n => ({ er: !n.startsWith('node:'), hoe: n + ' ontbreekt' }) });
  const beschikbaar = lokaal.plan({ alle: true, register: false, replay: false, voorziening: () => ({ er: true }) })
    .filter(r => ['ci.yml', 'ronde.yml'].includes(r.gat.werkstroom) && r.gat.node === nvmrc && r.stand === 'draait');
  assert.ok(beschikbaar.length >= 8, 'de echte keten heeft meerdere losse rijen op de vastgezette node');
  for (const rij of beschikbaar) {
    const r = echt.find(x => x.sleutel === rij.sleutel);
    assert.ok(r, rij.sleutel + ' staat niet in het plan');
    assert.equal(r.stand, 'voorziening', rij.sleutel);
    assert.match(r.waarom, new RegExp('node:' + nvmrc.replace(/\./g, '\\.')));
  }
});

/* WAT EEN POORT ACHTERLAAT, GAAT MET HEM MEE (proefdraai van de Slotsuite).
   draai() startte een rij met spawnSync, en die doodt bij afloop of bij zijn
   grens alleen het directe kind. De proefdraai vond daarna nog servers op
   PORT 35173 en 4091: een volgende poort op die poort beproefde dan een wees
   en niet HEAD. Nu draait de rij in een eigen procesgroep
   (scripts/lib/procesgroep.js), en na afloop gaat die hele groep weg, zoals
   de runner aan het eind van een job opruimt. */
function kleinkind(map, stdio) {
  const pidbestand = path.join(map, stdio + '.pid');
  const js = "const c = require('child_process').spawn('sleep', ['20'], { stdio: '" + stdio + "' }); c.unref();" +
    " require('fs').writeFileSync(process.argv[1], String(c.pid));";
  return { pidbestand, opdracht: process.execPath + " -e \"" + js + "\" " + pidbestand };
}
const leeftNog = pid => {
  try { process.kill(pid, 0); } catch (e) { return e.code === 'EPERM'; }
  try { const st = fs.readFileSync('/proc/' + pid + '/stat', 'utf8'); return st.slice(st.lastIndexOf(')') + 2, st.lastIndexOf(')') + 3) !== 'Z'; }
  catch (e) { return true; }
};
async function sterftBinnen(pid, ms) {
  for (const t0 = Date.now(); Date.now() - t0 < ms;) { if (!leeftNog(pid)) return true; await new Promise(r => setTimeout(r, 50)); }
  return !leeftNog(pid);
}

test('een rij laat geen kleinkind achter, ook niet een dat de uitvoer vasthoudt', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-rijgroep-'));
  try {
    for (const stdio of ['ignore', 'inherit']) {
      const k = kleinkind(map, stdio);
      const t0 = Date.now();
      const r = await lokaalDraai({ opdracht: k.opdracht, omgeving: {} });
      assert.equal(r.ok, true, r.uit);
      assert.ok(Date.now() - t0 < 10000, stdio + ': de rij wacht niet op het kleinkind (' + (Date.now() - t0) + ' ms)');
      const pid = Number(fs.readFileSync(k.pidbestand, 'utf8'));
      assert.ok(await sterftBinnen(pid, 3000), stdio + ': het kleinkind ' + pid + ' leeft na de rij nog');
    }
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* En als de ronde zelf weggaat terwijl de rij loopt: de ronde wacht in
   spawnSync en kan op een signaal niets meer doen. Ook met SIGKILL op de
   ronde alleen gaat de groep van de rij mee. En met SIGKILL op de hele
   procesgroep van de ronde (de grens van een Slotsuite-stap,
   scripts/lib/onderbreekbaar.js): dan ging procesgroep.js mee, en bleef de
   groep van de rij leven (naherstel 1, tegenkeuring P5). */
test('gaat de ronde weg tijdens een rij, dan gaat de groep van de rij mee', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-rijgroep-'));
  const { spawn } = require('node:child_process');
  const pids = [];
  try {
    for (const wijze of ['de ronde', 'de groep van de ronde']) {
      const pidbestand = path.join(map, pids.length + '.pid');
      const js = "const c = require('child_process').spawn('sleep', ['20'], { stdio: 'ignore' });" +
        " require('fs').writeFileSync(process.argv[1], String(c.pid)); setTimeout(() => {}, 20000);";
      const rij = { opdracht: process.execPath + " -e \"" + js + "\" " + pidbestand, omgeving: {} };
      /* De ronde gaat met SIGKILL weg en ruimt zijn eigen rijmap dan niet op:
         TMPDIR zet die map in de map van deze toets, en die gaat hieronder weg. */
      const ronde = spawn(process.execPath, ['-e', 'require(' + JSON.stringify(path.join(__dirname, '..', 'scripts', 'ci-lokaal.js')) +
        ');require(' + JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot')) + ').metHost(' + JSON.stringify(map) + ',()=>require(' + JSON.stringify(require.resolve('../scripts/ci-lokaal')) + ').draai(' + JSON.stringify(rij) + '),{hostslot:' + JSON.stringify(path.join(map, 'host-')) + '+' + pids.length + '})'], { stdio: 'ignore', detached: true, env: Object.assign({}, process.env, { TMPDIR: map }) });
      for (const t0 = Date.now(); !fs.existsSync(pidbestand) && Date.now() - t0 < 10000;) await new Promise(r => setTimeout(r, 50));
      await new Promise(r => setTimeout(r, 300));
      const pid = Number(fs.readFileSync(pidbestand, 'utf8'));
      /* De groep van de rij (op Linux), om hem na een gezakte toets op te ruimen. */
      try { const st = fs.readFileSync('/proc/' + pid + '/stat', 'utf8'); pids.push(-Number(st.slice(st.lastIndexOf(')') + 2).split(' ')[2])); } catch (e) { /* geen /proc */ }
      pids.push(pid);
      if (wijze === 'de ronde') ronde.kill('SIGKILL'); else process.kill(-ronde.pid, 'SIGKILL');
      assert.ok(await sterftBinnen(pid, 3000), wijze + ' met SIGKILL: het kleinkind ' + pid + ' leeft nog');
    }
    assert.equal(fs.readdirSync(map).filter(n => n.startsWith('host-')).length, 2, 'SIGKILL laat beide fixtureleases voor inspectie staan');
  } finally {
    for (const pid of pids) try { if (pid) process.kill(pid, 'SIGKILL'); } catch (e) { /* al weg */ }
    fs.rmSync(map, { recursive: true, force: true });
  }
});

/* Een resultaat kan alleen groen zijn na een normale, succesvolle procesafloop. */
test('een rij met een spawnfout, signaal of niet-nul exit is niet groen', async () => {
  await assert.rejects(lokaalDraai({ opdracht: process.execPath + ' -e 1', omgeving: { X: 'a\u0000b' } }), /null bytes/);
  for (const js of ['process.exitCode=7', 'process.kill(process.pid,"SIGTERM")']) {
    const r = await lokaalDraai({ opdracht: process.execPath + " -e '" + js + "'", omgeving: {} });
    assert.equal(r.ok, false);
  }
  assert.equal((await lokaalDraai({ opdracht: process.execPath + ' -e 1', omgeving: {} })).ok, true);
});

test('PR794 status nul met fout, timeout of signaal blijft afgebroken', async t => {
  const slots = require('../scripts/lib/voorbereidingsslot');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-statusnul-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  for (const probleem of [{ error: Object.assign(new Error('tijdslimiet'), { code: 'ETIMEDOUT' }) },
    { error: new Error('spawnfout') }, { signal: 'SIGTERM' }]) {
    const stub = t.mock.method(slots, 'proces', async () => ({ status: 0, stdout: '', stderr: '', ...probleem }));
    try {
      await slots.metHost(map, async () => {
        const r = await lokaalDraai({ opdracht: 'node -e 1', omgeving: {} });
        assert.equal(r.ok, false);
        assert.equal(r.code, 'afgebroken');
      }, { hostslot: path.join(map, 'host.lock') });
    } finally { stub.mock.restore(); }
  }
});

/* DE SUITE SCHRIJFT HET ROUTEJOURNAAL, DE MEETRONDE LEEST HET (proefdraai van
   de Slotsuite). ronde.yml draait de suite met `RTG_ROUTELOG: ${{
   github.workspace }}/routejournaal.log` en daarna de meetronde, en de
   outputproef daarin las .routejournaal: in de keten bestond dat niet, en hier
   las hij het journaal van een eerdere suite. Nu krijgt de meetronde het
   journaal van zijn job (--journaal), en een pad in de werkruimte uit de
   omgeving van een stap is een product van die stap (scripts/lib/werkstroom.js):
   een lezer erna draait hier niet, soort producent, want de suite draait hier
   niet in die vorm voor hem. */
test('een pad in de werkruimte uit de omgeving van een stap is zijn product, en de lezer erna draait hier niet', () => {
  const map = fixtureMap({ 'journaal.yml': ['on:', '  push:', 'jobs:',
    '  j:', '    steps:',
    '      - run: node scripts/ci-keten.js', '        env:', '          RTG_ROUTELOG: ${{ github.workspace }}/journaal.log',
    '      - run: node scripts/check.js --lees=journaal.log',
    '      - run: node scripts/check.js --anders',
    '  elders:', '    steps:',
    '      - run: node scripts/ci-keten.js --x', '        env:', '          RTG_ROUTELOG: /tmp/journaal.log',
    '      - run: node scripts/check.js --lees=journaal.log --y'] });
  try {
    const rijen = lokaal.plan({ map, alle: true, gedekt: new Set(), register: false, voorziening: () => ({ er: true }) });
    const van = o => rijen.find(r => r.gat.opdracht === o);
    const lezer = van('node scripts/check.js --lees=journaal.log');
    assert.equal(lezer.stand, 'niet-lokaal');
    assert.equal(lezer.oordeel.soortReden, 'producent');
    assert.deepEqual(lezer.gat.producent, { pad: 'journaal.log', regel: van('node scripts/ci-keten.js').gat.regel, hoe: 'omgeving' });
    assert.match(lezer.waarom, /in zijn omgeving meekrijgt/);
    assert.equal(van('node scripts/check.js --anders').stand, 'draait', 'wie het pad niet leest, draait');
    assert.equal(van('node scripts/check.js --lees=journaal.log --y').stand, 'draait', 'een pad buiten de werkruimte is geen product van de job');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }

  /* De echte keten: de meetronde krijgt het journaal van de suite in zijn job,
     en draait daarom hier niet. */
  const ronde = W.poorten().filter(g => g.werkstroom === 'ronde.yml');
  const meet = ronde.find(g => g.doel === 'scripts/meetronde.js');
  const suite = ronde.find(g => g.job === meet.job && g.env.RTG_ROUTELOG);
  const pad = (/^\$\{\{ github\.workspace \}\}\/(.+)$/.exec(suite.env.RTG_ROUTELOG) || [])[1];
  assert.ok(pad, 'de suite schrijft het journaal in de werkruimte');
  assert.ok(meet.opdracht.split(/\s+/).includes('--journaal=' + pad), 'de meetronde leest het journaal van de suite: ' + meet.opdracht);
  assert.deepEqual(meet.producent, { pad, regel: suite.regel, hoe: 'omgeving' });
  assert.equal(W.oordeel(meet).soortReden, 'producent');
  /* En de meetronde geeft het door aan de twee stappen die het lezen. */
  const M = require('../scripts/meetronde');
  const met = M.metJournaal(M.STAPPEN, 'j.log');
  assert.deepEqual(met.find(s => s.id === 'outputproef').cmd, ['scripts/outputproef.js', '--lees=' + path.resolve('j.log')]);
  assert.deepEqual(met.find(s => s.id === 'bewijsmatrix').cmd, ['scripts/bewijsmatrix.js', '--journaal=' + path.resolve('j.log')]);
  const rest = l => l.filter(s => !['outputproef', 'bewijsmatrix'].includes(s.id));
  assert.deepEqual(rest(met), rest(M.STAPPEN), 'de andere stappen lezen geen journaal');
  assert.equal(M.metJournaal(M.STAPPEN, ''), M.STAPPEN);
});

/* EEN RELATIEF PAD UIT DE OMGEVING IS OOK EEN PRODUCT (naherstel 2,
   tegenkeuring, code). Hierboven telde alleen ${{ github.workspace }}/pad. Met
   RTG_ROUTELOG: journaal.log of ./journaal.log schrijft de stap hetzelfde
   bestand (de schil draait in de werkruimte), en de lezer erna draaide hier en
   telde lokaal, terwijl hij in de keten het journaal van die stap leest: open
   falen, latent. Nu telt ook een letterlijk relatief pad zonder .. dat op een
   pad lijkt (een / of een extensie), vanaf de werkmap van de stap. Een waarde
   als productie, 1 of 0.0.0.0 is geen pad. */
test('een relatief pad uit de omgeving van een stap is ook zijn product, vanaf zijn werkmap', () => {
  const vorm = (waarde, extra) => fixtureMap({ 'journaal.yml': ['on:', '  push:', 'jobs:', '  j:', '    steps:',
    '      - run: node scripts/ci-keten.js', '        env:', '          RTG_ROUTELOG: ' + waarde].concat(extra || [],
    ['      - run: node scripts/check.js --lees=journaal.log', '      - run: node scripts/check.js --lees=sub/journaal.log',
      '      - run: node scripts/check.js --lees=ander.log', '      - run: node scripts/check.js --lees=uit/journaal',
      '      - run: node scripts/check.js --lees=journaal']) });
  const plan = map => { try { return lokaal.plan({ map, alle: true, gedekt: new Set(), register: false, voorziening: () => ({ er: true }) }); }
    finally { fs.rmSync(map, { recursive: true, force: true }); } };
  const stand = (rijen, o) => { const r = rijen.find(x => x.gat.opdracht === o); return [r.stand, (r.oordeel && r.oordeel.soortReden) || null]; };
  for (const waarde of ['journaal.log', './journaal.log', '${{ github.workspace }}/journaal.log']) {
    const rijen = plan(vorm(waarde));
    assert.deepEqual(stand(rijen, 'node scripts/check.js --lees=journaal.log'), ['niet-lokaal', 'producent'], waarde);
    assert.deepEqual(stand(rijen, 'node scripts/check.js --lees=ander.log'), ['draait', null], waarde + ': een ander pad');
  }
  /* Een pad zonder extensie, met een / (tegenkeuring aanval 3, code, mutant
     N-WS4): zonder de tak voor de / las de lezer hier wat de stap in de keten
     schrijft, en telde hij lokaal. */
  for (const [waarde, lees] of [['uit/journaal', 'uit/journaal'], ['./journaal', 'journaal']]) {
    const rijen = plan(vorm(waarde));
    assert.deepEqual(stand(rijen, 'node scripts/check.js --lees=' + lees), ['niet-lokaal', 'producent'], waarde);
    assert.deepEqual(stand(rijen, 'node scripts/check.js --lees=ander.log'), ['draait', null], waarde + ': een ander pad');
  }
  /* Vanaf de werkmap van de stap. */
  const sub = plan(vorm('journaal.log', ['        working-directory: sub']));
  assert.deepEqual(stand(sub, 'node scripts/check.js --lees=sub/journaal.log'), ['niet-lokaal', 'producent'], 'in de werkmap sub');
  assert.deepEqual(stand(sub, 'node scripts/check.js --lees=journaal.log'), ['draait', null], 'niet in de wortel');
  /* Wat geen pad is of buiten de werkruimte ligt, maakt niets. */
  for (const waarde of ['productie', '1', '0.0.0.0', '../journaal.log', '/tmp/journaal.log'])
    for (const o of ['node scripts/check.js --lees=journaal.log', 'node scripts/check.js --lees=sub/journaal.log', 'node scripts/check.js --lees=ander.log'])
      assert.equal(stand(plan(vorm(waarde)), o)[0], 'draait', waarde + ': ' + o);
});

/* HET HOOFDPAD GEEFT --journaal DOOR (naherstel 2, tegenkeuring, code, MR2).
   De toets hierboven roept metJournaal zelf aan; dat de ronde het ook doet, zag
   geen toets. Liet het hoofdpad metJournaal weg, dan werd --journaal stil
   genegeerd, en las de outputproef lokaal een ouder .routejournaal als meting
   van deze ronde. Hier draait meetronde.js echt, met --alleen en --journaal, en
   een preload die alleen de instrumenten vervangt: hij schrijft hun argv op en
   geeft status 0, zodat er niets meet of schrijft. */
test('de meetronde geeft --journaal in zijn hoofdpad door aan de outputproef en de bewijsmatrix', (t) => {
  const map = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-meetronde-')));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const log = path.join(map, 'argv.log'), stub = path.join(map, 'stub.js');
  fs.writeFileSync(stub, ["'use strict';", "const cp = require('child_process'), fs = require('fs');", 'const echt = cp.spawnSync;',
    'cp.spawnSync = function (bestand, args) {',
    "  if (bestand === process.execPath && Array.isArray(args) && String(args[0]).startsWith('scripts/')) {",
    "    fs.appendFileSync(process.env.RTG_STUB_LOG, JSON.stringify(args) + '\\n'); return { status: 0, stdout: '', stderr: '' };", '  }',
    '  return echt.apply(this, arguments);', '};'].join('\n'));
  const ronde = (...args) => {
    fs.rmSync(log, { force: true });
    const r = require('node:child_process').spawnSync(process.execPath, ['-r', stub, path.join(__dirname, '..', 'scripts', 'meetronde.js')].concat(args),
      { cwd: map, encoding: 'utf8', env: Object.assign({}, process.env, { RTG_STUB_LOG: log }), timeout: 60000 });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  };
  const journaal = path.join(map, 'routejournaal.log');
  assert.deepEqual(ronde('--alleen=outputproef', '--journaal=' + journaal), [['scripts/outputproef.js', '--lees=' + journaal]]);
  assert.deepEqual(ronde('--alleen=bewijsmatrix', '--journaal=routejournaal.log'), [['scripts/bewijsmatrix.js', '--journaal=' + journaal]],
    'een relatief pad geldt vanaf de map waar de ronde start');
  assert.deepEqual(ronde('--alleen=outputproef'), [['scripts/outputproef.js']], 'zonder --journaal leest de outputproef zoals altijd');
});

test('de gewone motorbuild en staging delen een enkele vastgepinde Rust-toolchain', () => {
  const pin = fs.readFileSync(path.join(__dirname, '..', 'rust-toolchain.toml'), 'utf8');
  const kanaal = /^channel\s*=\s*"([^"]+)"/m.exec(pin)[1];
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'motor', 'rust-toolchain.toml')), false);
  assert.equal(W.rustVan(''), 'rust:' + kanaal);
  assert.equal(W.rustVan('motor'), 'rust:' + kanaal);
  assert.ok(W.poorten().filter(g => /npm run test:deel/.test(g.opdracht))
    .every(g => g.voorzieningen.includes('rust:' + kanaal)), 'de pretest-haak vraagt dezelfde compiler');
});
