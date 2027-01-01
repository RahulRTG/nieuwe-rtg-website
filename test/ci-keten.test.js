const test = require('node:test');
const assert = require('node:assert/strict');
const { losseActions } = require('../scripts/ci-keten');

test('de CI-keten weigert tags en accepteert alleen lokale acties of 40-hex SHA', () => {
  const sha = 'a'.repeat(40);
  const tekst = [
    '  - uses: actions/checkout@v7',
    `  - uses: actions/checkout@${sha} # v7`,
    '  - uses: ./eigen-action'
  ].join('\n');
  assert.deepEqual(losseActions(tekst, 'ci.yml'), ['ci.yml:1 actions/checkout@v7']);
});

/* DE DRIE REGELS DIE ER OP 31 AUGUSTUS 2026 BIJ KWAMEN. Elke toets hieronder
   is ZIEN ZAKKEN met de echte werkstromen ernaast: eerst het verboden geval
   (moet melden), dan het toegestane (moet zwijgen). Een keuring waarvan
   niemand de rode kant heeft gezien, is geen keuring -- LAT.md regel 11. */
const { checkoutMetCredential, overgetypteRuntime,
  installatieBuitenLockfile, controleer } = require('../scripts/ci-keten');
const path = require('node:path');

test('een checkout zonder persist-credentials: false wordt gemeld', () => {
  const sha = 'a'.repeat(40);
  const kaal = [
    `      - uses: actions/checkout@${sha} # v7`,
    '      - uses: actions/setup-node@' + 'b'.repeat(40),
    '        with:',
    '          persist-credentials: false'   // hoort NIET bij de checkout
  ].join('\n');
  assert.deepEqual(checkoutMetCredential(kaal, 'ci.yml'),
    ['ci.yml:1 checkout zonder persist-credentials: false']);

  const goed = [
    `      - uses: actions/checkout@${sha} # v7`,
    '        with:',
    '          persist-credentials: false',
    '          fetch-depth: 0'
  ].join('\n');
  assert.deepEqual(checkoutMetCredential(goed, 'ci.yml'), []);
});

/* DE OPMAAK MAG DE KEURING NIET UITZETTEN. Een stap die met `- name:` opent
   heeft geen streepje voor zijn `uses:`; de eerste versie van deze regel eiste
   dat streepje wel en miste daardoor precies een checkout in dit huis -- die
   van takken.yml, het enige bestand dat werkelijk push-recht vraagt. */
test('een checkout onder een `- name:` telt net zo hard mee', () => {
  const sha = 'a'.repeat(40);
  const kaal = [
    '      - name: De repo',
    `        uses: actions/checkout@${sha} # v7`,
    '        with:',
    '          fetch-depth: 0'
  ].join('\n');
  assert.deepEqual(checkoutMetCredential(kaal, 'takken.yml'),
    ['takken.yml:2 checkout zonder persist-credentials: false']);

  const goed = [
    '      - name: De repo',
    `        uses: actions/checkout@${sha} # v7`,
    '        with:',
    '          fetch-depth: 0',
    '          persist-credentials: false'
  ].join('\n');
  assert.deepEqual(checkoutMetCredential(goed, 'takken.yml'), []);

  /* En het blok houdt nog steeds op bij de volgende stap: een
     persist-credentials van de BUURSTAP redt deze checkout niet. */
  const buurman = [
    '      - name: De repo',
    `        uses: actions/checkout@${sha} # v7`,
    '      - name: Nog een checkout',
    `        uses: actions/checkout@${sha} # v7`,
    '        with:',
    '          persist-credentials: false'
  ].join('\n');
  assert.deepEqual(checkoutMetCredential(buurman, 'takken.yml'),
    ['takken.yml:2 checkout zonder persist-credentials: false']);
});

test('een overgetypte node-versie wordt gemeld, een matrix niet', () => {
  assert.deepEqual(overgetypteRuntime("          node-version: '26'", 'ci.yml').length, 1);
  assert.deepEqual(overgetypteRuntime("          node-version-file: '.nvmrc'", 'ci.yml'), []);
  assert.deepEqual(overgetypteRuntime('          node-version: ${{ matrix.node }}', 'ci.yml'), []);
});

test('een installatie buiten de lockfile om wordt gemeld, npm ci niet', () => {
  assert.equal(installatieBuitenLockfile('          npm i --no-save playwright@^1.49.0', 'ci.yml').length, 1);
  assert.equal(installatieBuitenLockfile('      - run: npm ci', 'ci.yml').length, 0);
  assert.equal(installatieBuitenLockfile('          npx playwright install chromium', 'ci.yml').length, 0);
  /* Commentaar is geschiedenis en geen commando: deze bestanden leggen juist
     vast welke fout er ooit stond, en daar mag de keuring niet op zakken. */
  assert.equal(installatieBuitenLockfile('      # hier stond `npm i --no-save playwright`', 'ci.yml').length, 0);
});

test('de echte werkstromen voldoen aan alle vier de regels', () => {
  const map = path.join(__dirname, '..', '.github', 'workflows');
  assert.deepEqual(controleer(map), []);
});

test('de echte CI weigert een ontbrekende, vrijblijvende of omzeilde kandidaatvoorbereiding', () => {
  const { kandidaatVoorbereiding } = require('../scripts/ci-keten');
  const workflow = require('node:fs').readFileSync(path.join(__dirname, '../.github/workflows/ci.yml'), 'utf8');
  assert.deepEqual(kandidaatVoorbereiding(workflow, 'ci.yml'), []);
  for (const stuk of [
    workflow.replace('run: npm run pr:ready:voorbereiding', 'run: echo overgeslagen'),
    workflow.replace('run: npm run pr:ready:voorbereiding', 'continue-on-error: true\n        run: npm run pr:ready:voorbereiding'),
    workflow.replace('    needs: preflight', '    needs: []')
  ]) assert.ok(kandidaatVoorbereiding(stuk, 'ci.yml').length > 0);
});

test('handmatige full-run en beschermd eindoordeel zijn fail-closed bedraad', () => {
  const fs = require('node:fs');
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/ci.yml'), 'utf8');
  const blok = naam => {
    const m = workflow.match(new RegExp('^  ' + naam + ':\\n([\\s\\S]*?)(?=^  [a-zA-Z][\\w-]*:|$(?![\\s\\S]))', 'm'));
    assert.ok(m, 'workflowjob bestaat: ' + naam);
    return m[0];
  };
  assert.match(workflow, /workflow_dispatch:\n\s+inputs:\n\s+verwachte_commit:[\s\S]*?required: true/);
  const preflight = blok('preflight');
  assert.match(preflight, /ref:\s*\$\{\{ github\.sha \}\}/);
  assert.match(preflight, /RTG_EXPECTED_COMMIT:\s*\$\{\{ inputs\.verwachte_commit \}\}/);
  assert.ok(preflight.indexOf('evidence-control.js bind-source') < preflight.indexOf('evidence:plan'),
    'de bronbinding hoort vóór het bewijsplan te staan');
  assert.match(preflight, /RTG_FORCE_FULL:[^\n]*schedule[^\n]*workflow_dispatch[^\n]*'1'/,
    'schedule en manual moeten beide aantoonbaar full afdwingen');

  const oordeel = blok('test');
  assert.match(oordeel, /needs:\s*\[[^\]]*keuringen[^\]]*\]/);
  assert.match(oordeel, /needs:\s*\[[^\]]*schermen-oordeel[^\]]*\]/);
  assert.match(oordeel, /--keuringen=\$\{\{ needs\.keuringen\.result \}\}/,
    'alleen wachten is niet genoeg: het resultaat moet door de poort worden beoordeeld');
  assert.match(oordeel, /--schermen=\$\{\{ needs\.schermen-oordeel\.result \}\}/,
    'de volledige schermsuite moet door dezelfde beschermde poort worden beoordeeld');
  const publiceren = blok('evidence-publish');
  assert.match(publiceren, /workflow_dispatch[\s\S]*github\.ref == 'refs\/heads\/main'[\s\S]*mode == 'full'/,
    'een handmatige full-run op main mag een vertrouwd bewijsboek publiceren');
  assert.match(publiceren, /github\.event_name == 'workflow_dispatch' && github\.ref_type == 'branch'/,
    'een handmatige full-run op een branch (de V1-integratiebranch) publiceert zijn eigen bewijsboek');
  assert.doesNotMatch(publiceren.replace(/#.*/g, ''), /pull_request/,
    'een PR-run schrijft nooit zijn eigen vrijbrief');
});

test('de ronde plant onafhankelijke refs en scopes zonder lopende metingen af te breken', () => {
  const fs = require('node:fs');
  const { ontleed } = require('../scripts/lib/werkstroom');
  const workflow = ontleed(fs.readFileSync(path.join(__dirname, '..', '.github/workflows/ronde.yml'), 'utf8'));
  assert.equal(workflow.concurrency.group, "ronde-${{ github.ref }}-${{ inputs.scope || 'full' }}");
  assert.equal(workflow.concurrency['cancel-in-progress'], 'false');
});

test('de afzonderlijke suite bewaart gekoppelde PostgreSQL-bytes zonder publicatie', () => {
  const fs = require('node:fs');
  const { ontleed } = require('../scripts/lib/werkstroom');
  const workflow = ontleed(fs.readFileSync(path.join(__dirname, '..', '.github/workflows/ronde.yml'), 'utf8'));
  const job = workflow.jobs.dekking;
  assert.match(job.if, /inputs.scope == 'suite'/);
  assert.ok(job.services.postgres && job.services.redis);
  const suite = job.steps.findIndex(s => s.run === 'npm test -- --dekking=dekkinglcov');
  const binding = job.steps.findIndex(s => s.run === 'node scripts/ci-pg-bewijs.js');
  const archive = job.steps.findIndex(s => s.with?.name?.startsWith('suite-pg-'));
  assert.ok(suite >= 0 && binding > suite && archive > binding);
  assert.match(job.steps[suite].env.DATABASE_URL, /^postgresql:/);
  assert.equal(job.steps[archive].if, 'always()');
  assert.deepEqual(job.steps[archive].with.path.trim().split(/\s+/), ['SUITE.json', '.release/pg-bewijs.json']);
  assert.equal(job.steps[archive].with['include-hidden-files'], 'true');
  assert.equal(job.steps[archive].with['if-no-files-found'], 'error');
  assert.match(workflow.jobs['registers-pr'].if, /inputs.scope != 'suite'/);
  assert.equal(workflow.permissions.contents, 'read');
});

test('de suite weigert een andere kandidaat dan de uitgecheckte bron', () => {
  const fs = require('node:fs');
  const { spawnSync, execFileSync } = require('node:child_process');
  const { ontleed } = require('../scripts/lib/werkstroom');
  const root = path.join(__dirname, '..');
  const workflow = ontleed(fs.readFileSync(path.join(root, '.github/workflows/ronde.yml'), 'utf8'));
  const step = workflow.jobs.dekking.steps.find(s => s.name === 'De suite draait op de gevraagde bron');
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const run = candidate => spawnSync('bash', ['-e', '-c', step.run], {
    cwd: root, env: { ...process.env, CANDIDATE_SHA: candidate }
  }).status;
  assert.equal(run(head), 0);
  for (const invalid of ['', 'main', head.slice(0, 12), '0'.repeat(40), head + '\n', '$(exit 0)'])
    assert.notEqual(run(invalid), 0, 'weiger ' + JSON.stringify(invalid));
});

test('prestaties meten de volledige gevalideerde kandidaat, met afzonderlijke workflowherkomst', () => {
  const fs = require('node:fs');
  const { spawnSync } = require('node:child_process');
  const { ontleed } = require('../scripts/lib/werkstroom');
  const workflow = ontleed(fs.readFileSync(path.join(__dirname, '..', '.github/workflows/ronde.yml'), 'utf8'));
  const job = workflow.jobs['performance-debt'];
  assert.equal(job.env.RTG_PERFORMANCE_COMMIT, '${{ inputs.candidate || github.sha }}');
  assert.equal(job.env.RTG_PERFORMANCE_WORKFLOW_COMMIT, '${{ github.workflow_sha }}');
  const checkout = job.steps.findIndex(step => step.uses?.startsWith('actions/checkout@'));
  assert.equal(checkout, 1, 'candidate validation must run before any checkout');
  assert.equal(job.steps[checkout].with.ref, '${{ env.RTG_PERFORMANCE_COMMIT }}');
  const check = job.steps[0].run;
  const full = 'b'.repeat(40);
  const invoke = (candidate, runner = full) => spawnSync('bash', ['-e', '-c', check], {
    env: { ...process.env, RTG_PERFORMANCE_COMMIT: candidate, RTG_PERFORMANCE_WORKFLOW_COMMIT: runner }
  }).status;
  assert.equal(invoke(full), 0);
  for (const invalid of ['', 'main', full.slice(0, 12), full + '0', full + '\n', '$(exit 0)']) {
    assert.notEqual(invoke(invalid), 0, 'reject invalid candidate ' + JSON.stringify(invalid));
    assert.notEqual(invoke(full, invalid), 0, 'reject invalid workflow identity');
  }
  const provenance = job.steps.find(step => step.run?.includes('WORKFLOW-IDENTITY.json'));
  assert.match(provenance.run, /"candidateCommit".*"workflowCommit"/);
  assert.match(provenance.run, /"\$RTG_PERFORMANCE_COMMIT" "\$RTG_PERFORMANCE_WORKFLOW_COMMIT"/);
  const upload = job.steps.find(step => step.uses?.startsWith('actions/upload-artifact@'));
  assert.equal(upload.with.name, 'performance-debt-${{ env.RTG_PERFORMANCE_COMMIT }}');
});

test('volledige bewijsconsumenten hangen niet transitief aan de overgeslagen incrementele route', () => {
  const fs = require('node:fs');
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/ci.yml'), 'utf8');
  function afhankelijkheden(tekst, doel, gezien = new Set()) {
    if (gezien.has(doel)) return gezien;
    gezien.add(doel);
    const blok = tekst.match(new RegExp('^  ' + doel + ':\\n([\\s\\S]*?)(?=^  [a-zA-Z][\\w-]*:|$(?![\\s\\S]))', 'm'));
    assert.ok(blok, 'workflowjob bestaat: ' + doel);
    const needs = blok[1].match(/^    needs: (.+)$/m)?.[1];
    for (const naam of (needs || '').replace(/[\[\]]/g, '').split(/[,\s]+/).filter(Boolean))
      afhankelijkheden(tekst, naam, gezien);
    return gezien;
  }
  for (const job of ['dekking', 'evidence-publish']) {
    const needs = afhankelijkheden(workflow, job);
    assert.ok(needs.has('test-volledig'), job + ' vereist de volledige suite');
    assert.ok(!needs.has('incremental'), job + ' mag niet worden overgeslagen door de alternatieve route');
  }
  const oudeFout = workflow.replace('needs: [preflight, test-volledig, schermen-oordeel]',
    'needs: [preflight, test, test-volledig, schermen-oordeel]');
  assert.notEqual(oudeFout, workflow, 'negatieve controle wijzigt de echte afhankelijkheid');
  assert.ok(afhankelijkheden(oudeFout, 'dekking').has('incremental'), 'oude transitieve skip wordt gedetecteerd');
});


test('ook niet-matrixjobs wachten op alle vroege poorten', () => {
  const { kandidaatVoorbereiding } = require('../scripts/ci-keten');
  const fs = require('node:fs');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/ci.yml'), 'utf8');
  const extra = '\n  nieuwe-proef:\n    runs-on: ubuntu-latest\n    needs: [preflight, norm, security, dependency-review]\n    steps:\n      - run: node scripts/ladder.js\n';
  assert.deepEqual(kandidaatVoorbereiding(workflow + extra, 'ci.yml'), []);
  for (const weg of ['preflight', 'norm', 'security', 'dependency-review']) {
    // Alleen preflight is transitief via de overige drie nog aanwezig.
    const needs = weg === 'preflight' ? [] : ['preflight', 'norm', 'security', 'dependency-review'].filter(n => n !== weg);
    const fout = extra.replace('[preflight, norm, security, dependency-review]', '[' + needs.join(', ') + ']');
    assert.ok(kandidaatVoorbereiding(workflow + fout, 'ci.yml').some(x => x.includes('nieuwe-proef')), weg);
  }
  assert.ok(kandidaatVoorbereiding(workflow + extra.replace('    runs-on:', '    if: always()\n    runs-on:'), 'ci.yml').length);
});

test('verplichte vroege stappen en statusvoorwaarden kunnen geen groen veinzen', () => {
  const { kandidaatVoorbereiding } = require('../scripts/ci-keten');
  const fs = require('node:fs');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/ci.yml'), 'utf8');
  for (const [van, naar] of [
    ['run: npm audit --audit-level=high', 'continue-on-error: true\n        run: npm audit --audit-level=high'],
    ['run: npm run norm', 'if: false\n        run: npm run norm'],
    ["        if: github.event_name == 'pull_request'", '        if: false'],
    ['uses: actions/dependency-review-action@', 'uses: andere/actie@'],
    ["if: needs.preflight.outputs.mode == 'full'", 'if: success() || true'],
    ['needs: [preflight, norm, security, dependency-review]', 'needs: calibration']
  ]) {
    assert.notEqual(workflow.replace(van, naar), workflow, 'echte aangrijpingsplaats: ' + van);
    assert.ok(kandidaatVoorbereiding(workflow.replace(van, naar), 'ci.yml').length, van);
  }
});

test('aparte kostbare ingangen vereisen dezelfde bronpoort en kandidaat', () => {
  const fs = require('node:fs');
  const { controleer } = require('../scripts/lib/ci-voorbereiding');
  for (const naam of ['desktop-standard.yml', 'codeql.yml', 'kwalificatie-lokaal.yml',
    'release-image.yml', 'release-native.yml', 'mutationproof.yml', 'ronde.yml', 'wacht.yml']) {
    const bron = fs.readFileSync(path.join(__dirname, '../.github/workflows', naam), 'utf8');
    assert.deepEqual(controleer(bron, naam), [], naam);
    assert.ok(controleer(bron.replace('needs: voorbereiding', 'needs: []'), naam).length, naam + ' zonder needs');
    assert.ok(controleer(bron.replace('uses: ./.github/workflows/voorbereiding.yml',
      'uses: ./.github/workflows/iets-anders.yml'), naam).length, naam + ' andere voorbereiding');
  }
  assert.ok(controleer('jobs: {}', 'nieuwe-meting.yml').length, 'onbekende ingang vereist indeling');
  const bron = fs.readFileSync(path.join(__dirname, '../.github/workflows/voorbereiding.yml'), 'utf8');
  assert.deepEqual(controleer(bron, 'voorbereiding.yml'), []);
  for (const [van, naar] of [
    ['run: node scripts/pr-ready.js --voorbereiding --bron', 'if: false\n        run: node scripts/pr-ready.js --voorbereiding --bron'],
    ['node scripts/pr-ready.js --voorbereiding --bron', 'npm run pr:ready:voorbereiding -- --bron'],
    ['run: npm audit --audit-level=high', 'continue-on-error: true\n        run: npm audit --audit-level=high'],
    ['ref: ${{ inputs.candidate }}', 'ref: main']
  ]) assert.ok(controleer(bron.replace(van, naar), 'voorbereiding.yml').length, van);
});

test('een extra job, andere checkout of nieuwe proef kan geen vrijstelling kapen', () => {
  const fs = require('node:fs');
  const { controleer } = require('../scripts/lib/ci-voorbereiding');
  const lees = naam => fs.readFileSync(path.join(__dirname, '../.github/workflows', naam), 'utf8');
  const extra = '\n  rollback-voorbereiding:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm test\n';
  for (const naam of ['voorbereiding.yml', 'desktop-standard.yml'])
    assert.ok(controleer(lees(naam) + extra, naam).length, naam);
  const desktop = lees('desktop-standard.yml').replace('persist-credentials: false', 'persist-credentials: false\n          ref: main');
  assert.ok(controleer(desktop, 'desktop-standard.yml').length);
  const bron = lees('voorbereiding.yml');
  assert.ok(controleer(bron.replace('      - run: npm ci', '      - run: npm test\n      - run: npm ci'), 'voorbereiding.yml').length);
  assert.ok(controleer(bron.replace('      - run: npm ci', '').replace('      - name: Bronrapport bewaren', '      - run: npm ci\n      - name: Bronrapport bewaren'), 'voorbereiding.yml').length);
  for (const naam of ['wacht.yml', 'ronde.yml', 'mutationproof.yml', 'live-monitor.yml', 'pages.yml', 'herstel.yml', 'automerge.yml', 'takken.yml']) {
    const tekst = lees(naam);
    assert.ok(controleer(tekst + extra, naam).length, naam + ' extra job');
    const job = naam === 'ronde.yml' ? 'registers-pr' : naam === 'mutationproof.yml' ? 'aggregate' : naam === 'wacht.yml' ? 'runtime' : null;
    const begin = job ? tekst.indexOf('  ' + job + ':') : 0;
    const stuk = tekst.slice(0, begin) + tekst.slice(begin).replace('    steps:', '    steps:\n      - run: npm test');
    assert.notEqual(stuk, tekst);
    assert.ok(controleer(stuk, naam).length, naam + ' extra uitvoeringsstap');
  }
});


test('producentdoel is beperkt tot de vaste performancejob en dezelfde bewijsrun', () => {
  const fs = require('node:fs'), { controleer } = require('../scripts/lib/ci-voorbereiding');
  const bron = fs.readFileSync(path.join(__dirname, '../.github/workflows/ronde.yml'), 'utf8');
  assert.deepEqual(controleer(bron, 'ronde.yml'), []);
  for (const [van, naar] of [
    ["inputs.scope == 'performance' && 'prestatiebewijs'", "inputs.scope == 'full' && 'prestatiebewijs'"],
    ['run: node scripts/performance-debt.js prepare', 'run: node scripts/prestaties.js'],
    ['node scripts/beproeving.js 2>&1 | tee', 'node scripts/beproeving.js --snel 2>&1 | tee'],
    ['RTG_PREPARATION_HASH: ${{ needs.voorbereiding.outputs.rapport_hash }}', 'RTG_PREPARATION_HASH: zelfgekozen'],
    ['name: bronvoorbereiding-ronde-${{ env.RTG_PERFORMANCE_COMMIT }}-${{ github.run_id }}-${{ github.run_attempt }}', 'name: oud-bewijs'],
    ['path: .release/pr-voorbereiding/', 'path: .release/pr-voorbereiding/\n          run-id: 12'],
    ["printf '{\"exitcode\":%s,\"logExitcode\":%s}", "printf '{\"exitcode\":0,\"logExitcode\":0}"],
    ["inputs.scope == 'staging'", "inputs.scope == 'performance'"],
    ["      SOAK_MIN: '3'", "      SOAK_MIN: '0.1'"]
  ]) {
    const gewijzigd = bron.replace(van, naar); assert.notEqual(gewijzigd, bron, van);
    assert.ok(controleer(gewijzigd, 'ronde.yml').length, van);
  }
  const gedeeld = fs.readFileSync(path.join(__dirname, '../.github/workflows/voorbereiding.yml'), 'utf8');
  for (const [van, naar] of [['default: voorbereiding', 'default: prestatiebewijs'],
    ['id: bewijs', 'id: ander'], ['server/lib/canonieke-json.js; do', '; do'],
    ['value: ${{ jobs.bron.outputs.rapport_hash }}', 'value: onbewezen']])
    assert.ok(controleer(gedeeld.replace(van, naar), 'voorbereiding.yml').length, van);
});
