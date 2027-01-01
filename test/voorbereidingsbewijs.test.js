'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const P = require('../scripts/lib/pr-voorbereiding');
const B = require('../scripts/voorbereidingsbewijs');

function omgeving(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bronbewijs-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  fs.writeFileSync(path.join(root, '.gitignore'), '.release/\n');
  for (const bestand of B.protocolbestanden) {
    fs.mkdirSync(path.dirname(path.join(root, bestand)), { recursive: true });
    fs.copyFileSync(path.join(__dirname, '..', bestand), path.join(root, bestand));
  }
  fs.writeFileSync(path.join(root, 'controle.js'), 'console.log("gemeten");');
  const git = args => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git(['init', '-q']);
  git(['add', '.']);
  git(['-c', 'user.name=proef', '-c', 'user.email=proef@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture']);
  return root;
}
const stappen = [{ fase: 'bron', id: 'controle', script: 'controle.js', args: [] }];

test('de workflow weigert gewijzigd protocol zonder kandidaatcode uit te voeren', t => {
  for (const bestand of B.protocolbestanden) {
    const root = omgeving(t);
    const marker = path.join(root, 'uitgevoerd');
    fs.appendFileSync(path.join(root, bestand),
      '\nrequire("node:fs").writeFileSync(' + JSON.stringify(marker) + ', "fout");');
    assert.throws(() => B.protocol(root), /verplichte bronprotocol/);
    assert.equal(fs.existsSync(marker), false);
    assert.equal(fs.existsSync(path.join(root, '.release')), false);
  }
});

test('de workflow accepteert uitsluitend compleet bronbewijs op haar verwachte plan en bron', async t => {
  const root = omgeving(t);
  B.protocol(root);
  await P.uitvoeren(root, { stappen, hostslot: path.join(root, '.release/hostslot') });
  const rapport = B.bewijs(root, stappen);
  assert.equal(rapport.stand, 'VOORBEREID');
  assert.throws(() => B.bewijs(root, [...stappen, { ...stappen[0], id: 'ontbreekt' }]), /andere kandidaat/);
  const log = path.join(root, '.release/pr-voorbereiding', rapport.ronde, 'controle.log');
  fs.appendFileSync(log, 'vervalst');
  assert.throws(() => B.bewijs(root, stappen), /gewijzigd/);
});

test('een apart verificatieproces vereist hetzelfde zoekpad als de meting', async t => {
  const root = omgeving(t);
  await P.uitvoeren(root, { stappen, hostslot: path.join(root, '.release/hostslot') });
  const code = 'const B = require(' + JSON.stringify(require.resolve('../scripts/voorbereidingsbewijs')) + ');' +
    'B.bewijs(' + JSON.stringify(root) + ',' + JSON.stringify(stappen) + ');';
  const lees = env => execFileSync(process.execPath, ['-e', code], { env, stdio: 'pipe' });
  assert.doesNotThrow(() => lees(process.env));
  assert.throws(() => lees({ ...process.env, PATH: root + path.delimiter + process.env.PATH }),
    /andere kandidaat, omgeving of controleset/);
});

function producentRapport(t, runner = false) {
  const R = require('../scripts/lib/voorbereidingsrapport');
  /* De echte norm heeft deze drie schulden inmiddels ingelost. De fixture zet de
     twee waarden terug op de stand waarin ze openstonden: daar gaat dit bewijs over. */
  const root = omgeving(t), fixtureNorm = JSON.parse(fs.readFileSync(path.join(__dirname, '../NORM.json')));
  Object.assign(fixtureNorm.prestatie, { p99Ms: 233, eventLoopP99Ms: 97.9 });
  const normBytes = Buffer.from(JSON.stringify(fixtureNorm, null, 2));
  fs.writeFileSync(path.join(root, 'NORM.json'), normBytes);
  if (runner) {
    fs.appendFileSync(path.join(root, '.gitignore'), 'node_modules/\n');
    fs.mkdirSync(path.join(root, 'node_modules'));
    fs.writeFileSync(path.join(root, 'node_modules/.package-lock.json'), '{}');
    for (const naam of ['BEPROEVING.json', 'LAATSTE_METING.json'])
      fs.writeFileSync(path.join(root, naam), JSON.stringify({ historisch: naam }));
  }
  execFileSync('git', ['add', '.'], { cwd: root });
  execFileSync('git', ['-c', 'user.name=proef', '-c', 'user.email=proef@example.invalid',
    '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'normfixture'], { cwd: root });
  const env = { CI: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_JOB: 'bron',
    GITHUB_REPOSITORY: 'rtg/fixture', GITHUB_RUN_ID: '19', GITHUB_RUN_ATTEMPT: '1',
    GITHUB_WORKFLOW_REF: 'rtg/fixture/.github/workflows/ronde.yml@refs/heads/proef', GITHUB_WORKFLOW_SHA: 'a'.repeat(40) };
  const nu = P.kandidaat(root), norm = JSON.parse(normBytes);
  const fouten = norm.notities.filter(n => n?.soort === 'schuld' && ['p99Ms', 'eventLoopP99Ms'].includes(n.sleutel))
    .map(n => ({ code: 'VERLOPEN_SCHULD', schuld: { notitie: n, richting: 'omlaag', nu: norm.prestatie[n.sleutel] } }));
  const verval = { formaat: 'rtg-normverval-v1', normHash: R.hash(normBytes), meetdag: nu.meetdag,
    basis: nu.commit, fouten };
  const map = path.join(root, '.release/pr-voorbereiding'), ronde = require('node:crypto').randomUUID();
  fs.mkdirSync(path.join(map, ronde), { recursive: true });
  const bytes = Buffer.from(JSON.stringify(verval));
  fs.writeFileSync(path.join(map, ronde, 'normverval.log.json'), bytes);
  const rapport = { formaat: 'rtg-pr-voorbereiding-v2', doel: R.PRODUCENT.doel, producent: R.PRODUCENT,
    herkomst: R.herkomst(env), kandidaat: nu, ronde, normHash: R.hash(normBytes),
    planHash: R.producentPlanHash(P.PRODUCENT_STAPPEN), stand: 'PRODUCENT_GEREED',
    openAfhankelijkheden: R.afhankelijkheden(verval, normBytes, nu.meetdag), stappen: P.PRODUCENT_STAPPEN.map(s => {
      const log = Buffer.from(s.id + '\n'); fs.writeFileSync(path.join(map, ronde, s.id + '.log'), log);
      return { id: s.id, stand: s.id === 'normverval' ? 'ROOD_WACHT_OP_METING' : 'GESLAAGD',
        exitcode: s.id === 'normverval' ? 1 : 0, signaal: null, fout: null, logHash: R.hash(log),
        ...(s.id === 'normverval' ? { bewijsHash: R.hash(bytes) } : {}) };
    }) };
  rapport.rapportHash = R.hash(rapport);
  fs.writeFileSync(path.join(map, 'rapport.json'), JSON.stringify(rapport));
  return { root, env, rapport, map, R };
}

test('producentrapport blijft buiten gewone bewijscontrole en bindt de overdracht aan dezelfde run', t => {
  const f = producentRapport(t);
  assert.throws(() => B.bewijs(f.root), /geslaagde voorbereiding/);
  assert.equal(B.producentbewijs(f.root, false, f.env).stand, 'PRODUCENT_GEREED');
  const env = { ...f.env, GITHUB_JOB: 'performance-debt', RTG_PREPARATION_HASH: f.rapport.rapportHash };
  assert.equal(B.producentbewijs(f.root, true, env).openAfhankelijkheden.length, 3);
  for (const wijziging of [{ GITHUB_RUN_ATTEMPT: '2' }, { GITHUB_RUN_ID: '20' },
    { GITHUB_REPOSITORY: 'elders/fixture' }, { GITHUB_WORKFLOW_SHA: 'b'.repeat(40) },
    { GITHUB_JOB: 'kwalificatie' }, { RTG_PREPARATION_HASH: 'f'.repeat(64) }])
    assert.throws(() => B.producentbewijs(f.root, true, { ...env, ...wijziging }));
  fs.appendFileSync(path.join(f.map, f.rapport.ronde, 'normverval.log.json'), ' ');
  assert.throws(() => B.producentbewijs(f.root, true, env), /Normverval/);
});

test('producentbewijs weigert gewijzigde schuld, doel, plan of ontbrekende controle ook met herberekende rapporthash', t => {
  for (const verander of [r => { r.doel = 'voorbereiding'; }, r => { r.stappen.pop(); },
    r => { r.openAfhankelijkheden.pop(); }, r => { r.planHash = 'f'.repeat(64); },
    r => { r.stappen[0].stand = 'GEZAKT'; }, r => { r.stappen[0].signaal = 'SIGTERM'; }]) {
    const f = producentRapport(t); verander(f.rapport); delete f.rapport.rapportHash;
    f.rapport.rapportHash = f.R.hash(f.rapport);
    fs.writeFileSync(path.join(f.map, 'rapport.json'), JSON.stringify(f.rapport));
    assert.throws(() => B.producentbewijs(f.root, false, f.env));
  }
});

test('bronrapport draagt alleen dezelfde run over aan prepare en het nieuwe meetbewijs aan evaluate', t => {
  const D = require('../scripts/performance-debt');
  const bronFixture = producentRapport(t, true);
  assert.equal(B.producentbewijs(bronFixture.root, false, bronFixture.env).stand, 'PRODUCENT_GEREED');
  const runner = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-producentrunner-'));
  t.after(() => fs.rmSync(runner, { recursive: true, force: true }));
  execFileSync('git', ['clone', '-q', '--no-hardlinks', bronFixture.root, runner]);
  const map = path.join(runner, '.release/pr-voorbereiding');
  fs.cpSync(bronFixture.map, map, { recursive: true });
  fs.mkdirSync(path.join(runner, 'node_modules'));
  fs.writeFileSync(path.join(runner, 'node_modules/.package-lock.json'), '{"runner":true}');
  const f = { ...bronFixture, root: runner, map }, out = path.join(runner, 'artifacts/performance-debt');
  const env = { ...f.env, ...D.WORKLOAD, GITHUB_JOB: 'performance-debt',
    RTG_PERFORMANCE_COMMIT: f.rapport.kandidaat.commit,
    RTG_PERFORMANCE_WORKFLOW_COMMIT: f.env.GITHUB_WORKFLOW_SHA,
    RTG_PREPARATION_HASH: f.rapport.rapportHash };
  const lees = naam => fs.readFileSync(path.join(f.root, naam));
  const normBytes = lees('NORM.json'), rapportBytes = fs.readFileSync(path.join(f.map, 'rapport.json'));
  const historisch = Object.fromEntries(['BEPROEVING.json', 'LAATSTE_METING.json'].map(n => [n, lees(n)]));
  const ongewijzigd = () => {
    assert.equal(fs.existsSync(out), false, 'afgewezen prepare maakt geen uitvoermap');
    for (const [naam, bytes] of Object.entries(historisch)) assert.deepEqual(lees(naam), bytes);
    assert.deepEqual(fs.readFileSync(path.join(f.map, 'rapport.json')), rapportBytes);
  };
  assert.equal(B.producentbewijs(f.root, true, env).stand, 'PRODUCENT_GEREED');
  for (const anders of [{ GITHUB_RUN_ID: '20' }, { GITHUB_RUN_ATTEMPT: '2' },
    { RTG_PREPARATION_HASH: 'f'.repeat(64) }, { RTG_PERFORMANCE_COMMIT: 'b'.repeat(40) },
    { RTG_PERFORMANCE_WORKFLOW_COMMIT: 'b'.repeat(40) }, { GITHUB_JOB: 'kwalificatie' },
    { ROLPROEF_MAX: '900' }, { ROLPROEF_NIEUW: '1' }]) {
    assert.throws(() => D.prepare(f.root, { ...env, ...anders }));
    ongewijzigd();
  }
  for (const bestand of ['controle.js', 'NORM.json',
    '.release/pr-voorbereiding/' + f.rapport.ronde + '/' + P.PRODUCENT_STAPPEN[0].id + '.log']) {
    const bytes = lees(bestand);
    fs.appendFileSync(path.join(f.root, bestand), '\n');
    assert.throws(() => D.prepare(f.root, env));
    ongewijzigd();
    fs.writeFileSync(path.join(f.root, bestand), bytes);
  }
  const start = D.prepare(f.root, env);
  assert.equal(start.voorbereiding, f.rapport.rapportHash);
  assert.equal(start.bron.workload.ROLPROEF_MAX, '0');
  assert.deepEqual(start.herkomst, f.rapport.herkomst);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'RUN-IDENTITY.json'))), start);
  assert.deepEqual(fs.readdirSync(out).sort(), ['RUN-IDENTITY.json',
    'previous-BEPROEVING.json', 'previous-LAATSTE_METING.json'].sort());
  for (const [naam, bytes] of Object.entries(historisch)) {
    assert.deepEqual(fs.readFileSync(path.join(out, 'previous-' + naam)), bytes);
    assert.equal(fs.existsSync(path.join(f.root, naam)), false, 'oude meetbytes staan alleen in het archief');
  }
  const schrijf = (naam, waarde) => fs.writeFileSync(path.join(out, naam), JSON.stringify(waarde));
  schrijf('WORKFLOW-IDENTITY.json', { candidateCommit: start.commit, workflowCommit: f.env.GITHUB_WORKFLOW_SHA });
  schrijf('PROCESS-RESULT.json', { exitcode: 0, logExitcode: 0 });
  fs.writeFileSync(path.join(out, 'beproeving.log'), 'fixture: volledige meting\n');
  const norm = JSON.parse(normBytes), meting = { gedraaid: new Date().toISOString(),
    stempel: { commit: start.commit, boomVuil: false, instrument: 'scripts/beproeving.js', node: 'v26.15.0' },
    modus: 'sqlite', machine: { kernen: 4, geheugenGB: 17, platform: 'linux', node: 'v26.15.0',
      kalibratieBasisMs: norm.prestatieKalibratie }, oordeel: 'PASS', gezakteDrempels: 0,
    meters: { ...norm.prestatie, ...D.TARGETS, stormDuurSec: 180, endpointsOnbereikt: 0 } };
  const metingBytes = Buffer.from(JSON.stringify(meting));
  fs.writeFileSync(path.join(f.root, 'LAATSTE_METING.json'), metingBytes);
  fs.writeFileSync(path.join(f.root, 'BEPROEVING.json'), metingBytes);
  const goed = D.evaluate(f.root, env);
  assert.equal(goed.status, 'PASS', goed.blockers.join('\n'));
  assert.equal(goed.beproevingSha256, f.R.hash(metingBytes));
  assert.notEqual(goed.beproevingSha256, f.R.hash(historisch['BEPROEVING.json']));
  assert.equal(goed.voorbereiding, f.rapport.rapportHash);
  assert.equal(goed.poging, start.poging);
  assert.deepEqual(lees('NORM.json'), normBytes, 'een meetbewijs verandert geen norm of termijn');
  assert.deepEqual(fs.readFileSync(path.join(f.map, 'rapport.json')), rapportBytes);
  assert.ok(f.rapport.openAfhankelijkheden.every(a => a.stand === 'ROOD_WACHT_OP_METING'));
  assert.throws(() => B.bewijs(f.root), /geslaagde voorbereiding|niet schoon/);
  for (const anders of [{ GITHUB_RUN_ID: '20' }, { GITHUB_RUN_ATTEMPT: '2' },
    { RTG_PREPARATION_HASH: 'f'.repeat(64) }, { ROLPROEF_MAX: '900' }])
    assert.equal(D.evaluate(f.root, { ...env, ...anders }).status, 'BLOCKED');
  for (const bestand of ['controle.js', 'NORM.json', 'node_modules/.package-lock.json']) {
    const bytes = lees(bestand);
    fs.appendFileSync(path.join(f.root, bestand), '\n');
    assert.equal(D.evaluate(f.root, env).status, 'BLOCKED', 'bronbinding: ' + bestand);
    fs.writeFileSync(path.join(f.root, bestand), bytes);
  }
  fs.unlinkSync(path.join(f.root, 'BEPROEVING.json'));
  fs.symlinkSync('LAATSTE_METING.json', path.join(f.root, 'BEPROEVING.json'));
  assert.equal(D.evaluate(f.root, env).status, 'BLOCKED', 'basislijnbewijs moet een gewoon bestand zijn');
});
