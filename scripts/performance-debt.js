'use strict';
/* Herhaalbare voorbereiding en beoordeling van de geïsoleerde CI-storm.
   Dit start geen belasting en verandert geen norm. Een meting hoort bij één
   schone kandidaat en moet op vergelijkbare hardware de originele doelen halen. */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const R = require('./lib/voorbereidingsrapport');
const C = require('./beproeving-ci-bewijs');
const OUT = path.join('artifacts', 'performance-debt');
const TARGETS = Object.freeze({ p99Ms: 144, eventLoopP99Ms: 64.8 });
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const { PRESTATIEMETERS, oordeel } = require('./norm');
const finite = n => typeof n === 'number' && Number.isFinite(n);

function assess(candidate, norm, measurement, profiling = false, start = null) {
  const proof = { commit: candidate, status: 'BLOCKED', blockers: [], targets: TARGETS };
  if (profiling) proof.blockers.push('Profiler is active; diagnostic timings cannot close performance debt.');
  if (!/^[a-f0-9]{40}$/.test(candidate || '')) proof.blockers.push('No full candidate commit was supplied.');
  if (!measurement) {
    proof.blockers.push('The current storm produced no completed measurement; historical values cannot stand in for it.');
    return proof;
  }
  proof.measurement = measurement;
  const beoordeling = C.beoordeel({ meting: measurement, norm, start,
    verwachteCommit: candidate, verwachteNodeMajor: 26, vandaag: start?.gestart });
  proof.blockers.push(...beoordeling.fouten);
  proof.hardwareComparison = { current: beoordeling.bron, baseline: norm.prestatieBron,
    calibration: beoordeling.kalibratie };
  if (start?.proces?.exitcode !== 0 || start?.proces?.logExitcode !== 0)
    proof.blockers.push('Producer did not complete successfully, including its log pipeline.');
  const metrics = measurement.meters || {};
  if (measurement.oordeel !== 'PASS' || measurement.gezakteDrempels !== 0) proof.blockers.push('Existing storm correctness/recovery assertions did not all pass.');
  if (!finite(metrics.stormDuurSec) || metrics.stormDuurSec < 180 || metrics.endpointsOnbereikt !== 0) {
    proof.blockers.push('The required duration or discovered-endpoint coverage was not completed.');
  }
  for (const [name, target] of Object.entries(TARGETS)) {
    const value = metrics[name];
    if (!finite(value) || value < 0 || value > target) proof.blockers.push(name + ': measured ' + value + ', original target ' + target);
  }
  // De twee af te lossen schulden vervangen de overige bestaande lat niet.
  proof.normResults = PRESTATIEMETERS.map(m => {
    const value = metrics[m.sleutel], limit = norm.prestatie?.[m.sleutel];
    const pass = finite(value) && finite(limit) && oordeel(m, value, limit) !== 'slechter';
    if (!pass) proof.blockers.push(m.sleutel + ': measured ' + value + ', existing norm ' + limit + ' (' + m.richting + ')');
    return { metric: m.sleutel, direction: m.richting, value, limit, status: pass ? 'PASS' : 'BLOCKED' };
  });
  if (!proof.blockers.length) proof.status = 'PASS';
  return proof;
}

// De bestaande SQLite-werklast, inclusief de eerder impliciete knoppen.
const WORKLOAD = Object.freeze({ STORM_WERKERS: '12', SOAK_MIN: '3', MEGA_SEED: '1234567',
  LEK_MS: '15000', LEK_RONDES: '2', ROLPROEF_MAX: '0', MEGA_PORT: '4090', MEGA_CHUNK: '5000000',
  MEGA_LEDEN: '0', MEGA_ORDERS: '0', MEGA_BOEK: '0', MEGA_BETAAL: '0', MEGA_VERZ: '0',
  MEGA_MELD: '0', MEGA_REVIEW: '0', MEGA_PSQL: '', MEGA_TRGM: '1', STRENG: '0',
  TOKEN_VERS_MS: '10000', SLO_P99_MS: '2000', SLO_DEKKING: '3', SLO_VLOER_MBMIN: '40',
  HERSTEL_VENSTER_MS: '60000', RUIS_UIT: '0', DATABASE_URL: '', PG_URL: '',
  RTG_OWNER_EMAIL: '', DEMO_PASS: '', SMTP_URL: '', ANTHROPIC_API_KEY: '',
  RTG_STORE: 'sqlite', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', NODE_OPTIONS: '' });
const UITVOER = ['RUN-IDENTITY.json', 'WORKFLOW-IDENTITY.json', 'PROCESS-RESULT.json',
  'PERFORMANCE-DEBT-PROOF.json', 'beproeving.log', 'previous-BEPROEVING.json', 'previous-LAATSTE_METING.json'];
function workload(env) {
  for (const [k, v] of Object.entries(WORKLOAD))
    if (env[k] !== undefined && String(env[k]) !== v) throw new Error('Afwijkende producerwerklast: ' + k);
  for (const k of Object.keys(env))
    if (/^(MEGA_|SLO_|LEK_|SOAK_|STORM_|HERSTEL_|ROLPROEF_)/.test(k) && !(k in WORKLOAD))
      throw new Error('Onbekende producerknop: ' + k);
  if (env.RTG_STORE !== 'sqlite' || env.RTG_AI_UIT !== '1' || env.RTG_EXTERNE_AI_UIT !== '1')
    throw new Error('Producent vereist geïsoleerde SQLite zonder externe AI.');
  return WORKLOAD;
}
function bestand(root, rel) {
  const p = path.join(root, rel);
  if (!fs.lstatSync(p).isFile()) throw new Error('Bewijs is geen gewoon bestand: ' + rel);
  return fs.readFileSync(p);
}
function bron(root, env, naStart = false) {
  const gewijzigd = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'],
    { cwd: root, encoding: 'utf8' }).trimEnd().split('\n').filter(Boolean);
  const toegestaan = new Set(['BEPROEVING.json', 'LAATSTE_METING.json', ...UITVOER.map(n => OUT + '/' + n)]);
  if (gewijzigd.some(regel => !naStart || !toegestaan.has(regel.slice(3)) || /R|C/.test(regel.slice(0, 2))))
    throw new Error('Producentbron bevat wijzigingen buiten de benoemde meetuitvoer.');
  return { commit: R.git(root, ['rev-parse', 'HEAD']), boom: R.git(root, ['rev-parse', 'HEAD^{tree}']),
    normHash: hash(bestand(root, 'NORM.json')),
    installatie: hash(bestand(root, 'node_modules/.package-lock.json')),
    node: process.version, platform: [os.platform(), os.release(), os.arch()].join('/'),
    omgeving: R.hash(Object.fromEntries(Object.entries(env).filter(([k]) =>
      /^(NODE_|RTG_|CI$)/.test(k) && k !== require('./lib/voorbereidingsslot').OMGEVING).sort(([a], [b]) => a.localeCompare(b)))), workload: workload(env) };
}
/* DE ISOLATIE IS AFGELEID, NIET BEWEERD (20 december 2026). Hier stond vast
   "Fresh GitHub-hosted runner", ook op een laptop en in de replay van
   scripts/lib/jobreplay.js. Op welke machine dit draait, ziet het script niet
   zonder een waarde van de runner te lezen (GITHUB_ACTIONS), en dan neemt het
   hier een andere tak en speelt de lokale keten de job niet
   (runnerwaardeVan in scripts/lib/werkstroom.js). Het noemt dus alleen wat het
   zelf vaststelt: de geschiedenis van de checkout, of de boom schoon is
   zoals hij binnenkwam, voor prepare de vorige meting weghaalt
   (stempel.boomStatus, met vlaggen die de git-configuratie niet overrulet),
   de opslag en welke sleutels leeg zijn, bij naam en nooit met hun waarde.
   Waar het liep, zegt de run die dit bestand bewaart. */
const KEYS = ['DATABASE_URL', 'PG_URL', 'SMTP_URL', 'ANTHROPIC_API_KEY'];
function isolation(root, env) {
  const { boomStatus, gitOmgeving } = require('./lib/stempel');
  const tree = boomStatus(root);
  let shallow = null;
  try { shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: root, encoding: 'utf8', env: gitOmgeving() }).trim() === 'true'; } catch (e) { /* onbekend */ }
  return 'Checkout of the candidate with ' + (shallow === null ? 'unknown history' : shallow ? 'shallow history' : 'full history') + ', ' +
    (tree === null ? 'tree state unknown' : tree.length ? tree.length + ' uncommitted path(s)' : 'clean') +
    '; store ' + (env.RTG_STORE || '(unset)') + '; ' + KEYS.map(k => k + (env[k] ? ' set' : ' empty')).join(', ') +
    '; runner not asserted: this script reads no runner value, the run that keeps this file says where it ran.';
}

function prepare(root = process.cwd(), env = process.env) {
  const rapport = require('./voorbereidingsbewijs').producentbewijs(root, true, env);
  const identiteit = bron(root, env);
  if (identiteit.commit !== env.RTG_PERFORMANCE_COMMIT ||
      env.RTG_PERFORMANCE_WORKFLOW_COMMIT !== rapport.herkomst.workflowCommit)
    throw new Error('Candidate or workflow commit mismatch.');
  const out = path.join(root, OUT);
  if (fs.existsSync(path.join(out, 'RUN-IDENTITY.json'))) throw new Error('Deze producentpoging bestaat al; inspecteer het bewijs.');
  const manifest = { schema: C.SCHEMA, gestart: new Date().toISOString(), commit: identiteit.commit,
    poging: crypto.randomUUID(), bron: identiteit, voorbereiding: rapport.rapportHash,
    herkomst: rapport.herkomst, profiling: Boolean(env.RTG_CPU_PROFILE_DIR), isolation: isolation(root, env) };
  fs.mkdirSync(out, { recursive: true });
  for (const name of ['BEPROEVING.json', 'LAATSTE_METING.json']) {
    const source = path.join(root, name);
    if (fs.existsSync(source)) {
      fs.writeFileSync(path.join(out, 'previous-' + name), bestand(root, name), { flag: 'wx' });
      fs.unlinkSync(source);
    }
  }
  fs.writeFileSync(path.join(out, 'RUN-IDENTITY.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  return manifest;
}

function evaluate(root = process.cwd(), env = process.env) {
  const out = path.join(root, OUT);
  fs.mkdirSync(out, { recursive: true });
  let proof = { commit: env.RTG_PERFORMANCE_COMMIT, status: 'BLOCKED', blockers: [] };
  try {
    const startBytes = bestand(root, OUT + '/RUN-IDENTITY.json'), start = JSON.parse(startBytes);
    const herkomst = R.herkomst(env), nu = bron(root, env, true);
    if (start.schema !== C.SCHEMA || !/^[a-f0-9-]{36}$/.test(start.poging || '') ||
        start.commit !== env.RTG_PERFORMANCE_COMMIT || R.hash(start.bron) !== R.hash(nu) ||
        R.hash(start.herkomst) !== R.hash(herkomst) || start.voorbereiding !== env.RTG_PREPARATION_HASH ||
        env.GITHUB_JOB !== 'performance-debt' || env.RTG_PERFORMANCE_WORKFLOW_COMMIT !== herkomst.workflowCommit ||
        String(start.gestart).slice(0, 10) !== new Date().toISOString().slice(0, 10) ||
        start.profiling !== Boolean(env.RTG_CPU_PROFILE_DIR)) throw new Error('Startmanifest past niet bij deze ongewijzigde producentpoging.');
    const workflow = JSON.parse(bestand(root, OUT + '/WORKFLOW-IDENTITY.json'));
    if (workflow.candidateCommit !== start.commit || workflow.workflowCommit !== herkomst.workflowCommit)
      throw new Error('Workflowherkomst is gewijzigd.');
    const metingBytes = bestand(root, 'LAATSTE_METING.json');
    const procesBytes = bestand(root, OUT + '/PROCESS-RESULT.json');
    const logBytes = bestand(root, OUT + '/beproeving.log');
    let beproevingSha256 = null;
    try { beproevingSha256 = hash(bestand(root, 'BEPROEVING.json')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (!logBytes.length) throw new Error('Producentlog ontbreekt.');
    const norm = JSON.parse(bestand(root, 'NORM.json'));
    proof = assess(start.commit, norm, JSON.parse(metingBytes), start.profiling,
      { ...start, proces: JSON.parse(procesBytes) });
    Object.assign(proof, { startSha256: hash(startBytes), measurementSha256: hash(metingBytes),
      processSha256: hash(procesBytes), logSha256: hash(logBytes), beproevingSha256, voorbereiding: start.voorbereiding,
      herkomst, bron: nu, poging: start.poging });
  } catch (e) { proof.status = 'BLOCKED'; proof.blockers.push(e.message); }
  fs.writeFileSync(path.join(out, 'PERFORMANCE-DEBT-PROOF.json'), JSON.stringify(proof, null, 2) + '\n');
  return proof;
}

if (require.main === module) {
  const command = process.argv[2];
  if (command === 'prepare') console.log(JSON.stringify(prepare(), null, 2));
  else if (command === 'evaluate') {
    const proof = evaluate();
    console.log(JSON.stringify(proof, null, 2));
    process.exitCode = proof.status === 'PASS' ? 0 : 1;
  } else { console.error('Usage: node scripts/performance-debt.js prepare|evaluate'); process.exitCode = 2; }
}
module.exports = { assess, prepare, evaluate, TARGETS, workload, WORKLOAD, bron };
