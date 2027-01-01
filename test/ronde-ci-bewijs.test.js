/* De runner bindt metingen aan één bron en de volledige app-noemer. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const commit = 'a'.repeat(40), werkstroom = 'c'.repeat(40), op = '2026-12-11T12:00:00Z';
const rows = [{ app: 'a', functie: 'fa', ingang: '/a' }, { app: 'b', functie: 'fb', ingang: '/b' }];
function fixture() {
  const start = { commit, startedAt: op, node: 'v26.15.0', opslag: 'sqlite' };
  const files = { '.release/appbewijs/start.json': start, '.release/staging-runner.json': start,
    '.release/staging-bewijs.json': { bron: { commit, boomVuil: false }, geslaagd: true,
      tijdelijkeDataVerwijderd: true, gestart: op, omgeving: { opslag: 'geisoleerde-sqlite-staging' } } };
  for (const name of ['VOLTOOIPROEF', 'ROLPROEF', 'IDOR', 'LIEGRONDE', 'BEVOEGD', 'APPWERKT', 'RAAKVLAK'])
    files[name + '.json'] = { stempel: { commit, boomVuil: false, op } };
  files['APPWERKT.json'].regels = rows.map(r => ({ ...r, status: 'BEWEZEN' }));
  const steps = Object.fromEntries(['taken', 'rollen', 'objecten', 'waarheid', 'bevoegd', 'bediening', 'versheid'].map(k => [k, { outcome: 'success' }]));
  return { files, steps, clean: true };
}
function run(name, f) {
  const process = { env: { CANDIDATE_SHA: commit, WORKFLOW_SHA: werkstroom, STEP_OUTCOMES: JSON.stringify(f.steps) } };
  const output = new Map();
  const mocks = {
    'node:fs': { readFileSync: p => { if (!f.files[p]) throw Error('ontbreekt: ' + p); return Buffer.from(JSON.stringify(f.files[p])); },
      mkdirSync() {}, writeFileSync: (p, b) => output.set(p, String(b)) },
    'node:child_process': { execFileSync: (_cmd, args) => args.includes('--verify') ? String(args.at(-1)).replace(/\^\{commit\}$/, '') : commit },
    './lib/stempel': { eisSchoneBoom: () => ({ ok: f.clean, reden: 'vuile bron' }) },
    './lib/bewijsraakvlak': { REGISTER: 'RAAKVLAK.json' }, './appwerkt': { rijen: () => rows }
  };
  let error;
  try { vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../scripts/', name + '.js'), 'utf8'), {
    require: n => Object.hasOwn(mocks, n) ? mocks[n] : require(n), process, console: { log() {} }, Buffer
  }); } catch (e) { error = e; }
  return { error, exitCode: process.exitCode || 0,
    report: output.has('.release/appbewijs/report.json') ? JSON.parse(output.get('.release/appbewijs/report.json')) : null };
}
test('appbewijs accepteert uitsluitend alle verse en geslaagde metingen van dezelfde bron', () => {
  const good = run('appbewijs-ci-bewijs', fixture());
  assert.ifError(good.error); assert.equal(good.exitCode, 0); assert.equal(good.report.status, 'PASS');
  assert.equal(good.report.runner, werkstroom, 'de revisie van de werkstroom (WORKFLOW_SHA) staat naast de kandidaat');
  const cases = [
    f => { f.files['APPWERKT.json'].regels[1] = { ...f.files['APPWERKT.json'].regels[0] }; },
    f => { f.files['APPWERKT.json'].regels[1].ingang = '/ander'; },
    f => { f.files['APPWERKT.json'].regels[1].status = 'NIET_GETEST'; },
    f => { f.files['IDOR.json'].stempel.commit = 'b'.repeat(40); },
    f => { f.files['IDOR.json'].stempel.op = '2026-12-10T12:00:00Z'; },
    f => { f.files['IDOR.json'].stempel.boomVuil = true; },
    f => { delete f.files['IDOR.json']; },
    f => { delete f.steps.waarheid; },
    f => { f.steps.taken.outcome = 'failure'; },
    f => { f.files['.release/appbewijs/start.json'].commit = 'b'.repeat(40); },
    f => { f.clean = false; }
  ];
  for (const change of cases) {
    const f = fixture(); change(f); const r = run('appbewijs-ci-bewijs', f);
    assert.ifError(r.error); assert.equal(r.exitCode, 1, String(change)); assert.equal(r.report.status, 'INCOMPLETE');
  }
});
test('stagingbewijs vereist dezelfde schone bron, geslaagde proef en opgeruimde tijdelijke data', () => {
  assert.ifError(run('staging-ci-bewijs', fixture()).error);
  for (const change of [f => { f.clean = false; },
    f => { f.files['.release/staging-bewijs.json'].geslaagd = false; },
    f => { f.files['.release/staging-bewijs.json'].tijdelijkeDataVerwijderd = false; },
    f => { f.files['.release/staging-bewijs.json'].bron.commit = 'b'.repeat(40); },
    f => { f.files['.release/staging-bewijs.json'].bron.boomVuil = true; },
    f => { f.files['.release/staging-bewijs.json'].gestart = '2026-12-10T12:00:00Z'; },
    f => { f.files['.release/staging-runner.json'].startedAt = 'geen datum'; }]) {
    const f = fixture(); change(f); assert.ok(run('staging-ci-bewijs', f).error, String(change));
  }
});

test('stagingbewijs bindt de opslagkeuze en weigert een achtergelaten PG-database', () => {
  const pg = () => {
    const f = fixture(); f.files['.release/staging-runner.json'].opslag = 'postgres';
    Object.assign(f.files['.release/staging-bewijs.json'], {
      omgeving: { opslag: 'geisoleerde-postgres-staging', eigenDatabase: true }, databaseVerwijderd: true });
    return f;
  };
  assert.ifError(run('staging-ci-bewijs', pg()).error);
  for (const change of [
    f => { delete f.files['.release/staging-runner.json'].opslag; },
    f => { f.files['.release/staging-runner.json'].opslag = 'onbekend'; },
    f => { f.files['.release/staging-bewijs.json'].omgeving.opslag = 'geisoleerde-sqlite-staging'; },
    f => { f.files['.release/staging-bewijs.json'].omgeving.eigenDatabase = false; },
    f => { f.files['.release/staging-bewijs.json'].databaseVerwijderd = false; },
    f => { delete f.files['.release/staging-bewijs.json'].databaseVerwijderd; }
  ]) { const f = pg(); change(f); assert.ok(run('staging-ci-bewijs', f).error, String(change)); }
});
