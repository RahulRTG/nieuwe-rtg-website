'use strict';
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const assert = require('node:assert/strict'), { setTimeout:pause } = require('node:timers/promises');
const native = require('./native-artifact');

// Alleen de pakketproef maakt een nieuw synthetisch geldvolume. De native
// productiestart gebruikt uitsluitend de vooraf ingerichte externe toestand.
function prepare(release, data) {
  const root = path.join(release, 'app'), motor = path.join(data, 'motor'), sentinel = path.join(data, 'sentinel');
  assert.ok(fs.existsSync(path.join(root, 'scripts/lib/native-topology.js')), 'pakket bezit de bevroren ketenstart');
  fs.mkdirSync(motor, { recursive:true, mode:0o700 }); fs.mkdirSync(sentinel, { recursive:true, mode:0o700 });
  const money = require('./staging-motor').initialiseer(root, motor);
  const token = path.join(sentinel, 'token');
  const r = cp.spawnSync(path.join(root, 'motor/target/release/rtg-sentinel'), ['init', token],
    { cwd:sentinel, encoding:'utf8', env:{} });
  if (r.error || r.status !== 0) throw Error('Eigen native proef-Sentinel kon niet worden geïnitialiseerd.');
  return { ...money, RTG_SENTINEL_TOKEN_FILE:token, RTG_SENTINEL_DATA:sentinel };
}
async function environment(release, env) {
  const ports = await require('../../test/helper').vrijePoortReeks(92);
  const root = path.join(release, 'app');
  return { ...env, PORT:String(ports[0]), RTG_TRIO_BASIS:String(ports[21]),
    RTG_NATIVE_RELEASE:'1', RTG_RELEASE_BEWIJS_SHA256:native.hashFile(path.join(root, 'release-bewijs.json')),
    RTG_SENTINEL_BEWIJS:path.join(root, 'release-bewijs.json'),
    RTG_SENTINEL_APP_PORT:String(ports[20]), RTG_SENTINEL_ADDR:'127.0.0.1:' + ports[0],
    RTG_SENTINEL_CONTROL_ADDR:'127.0.0.1:' + ports[91], RTG_MOTOR_ADDR:'127.0.0.1:' + ports[10] };
}
async function prove(release, env) {
  const base = 'http://127.0.0.1:' + env.PORT, root = path.join(release, 'app');
  const read = async url => {
    const r = await fetch(url, { signal:AbortSignal.timeout(6000) });
    return { status:r.status, body:await r.json() };
  };
  const until = async (fn, ms, message) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { try { const r = await fn(); if (r) return r; } catch (_) {} await pause(100); }
    throw Error(message);
  };
  const servers = [];
  for (let i = 0; i < 3; i++) servers.push(await until(async () => {
    const r = await read('http://127.0.0.1:' + (Number(env.RTG_TRIO_BASIS) + i) + '/api/health');
    return r.status === 200 && r.body.server === i + 1 && r.body.pid > 1 ? r.body : null;
  }, 60000, 'Drie gezonde native app-instanties zijn vereist.'));
  assert.equal(new Set(servers.map(s => s.pid)).size, 3);
  const active = (await read(base + '/api/health')).body;
  const direct = servers.find(s => s.pid === active.pid && s.server === active.server && s.active === true);
  assert.ok(direct, 'uitsluitend een via de eigen trio-poort bevestigde actieve PID mag worden gestopt');
  process.kill(active.pid, 'SIGKILL');
  const started = Date.now();
  const healthy = await until(async () => { const r = await read(base + '/api/health');
    return r.status === 200 && r.body.pid !== active.pid ? r.body : null;
  }, 9000, 'Native failover leverde geen andere gezonde instantie.');
  const elapsedMs = Date.now() - started;
  assert.ok(elapsedMs <= 3000, 'native failover binnen dezelfde staginggrens van 3 seconden');
  const restarted = await until(async () => {
    const r = await read('http://127.0.0.1:' + (Number(env.RTG_TRIO_BASIS) + active.server - 1) + '/api/health');
    return r.status === 200 && r.body.pid !== active.pid ? r.body : null;
  }, 15000, 'De native trio-instantie werd niet opnieuw gestart.');
  const control = args => {
    const r = cp.spawnSync(path.join(release, 'runtime/node'), ['scripts/sentinel-beheer.js', ...args],
      { cwd:root, env, encoding:'utf8', timeout:20000 });
    if (r.error || r.status !== 0) throw Error('Native Sentinel-proef faalde bij ' + args[0] + ': ' + (r.stderr || r.error?.message));
  };
  control(['restrict', '/api/ready', 'Eigen native pakketproef']);
  assert.equal((await read(base + '/api/ready')).status, 503);
  assert.equal((await read(base + '/api/health')).status, 200);
  control(['isolate', 'Eigen native pakketproef', 'ISOLEER RTG']);
  assert.equal((await read(base + '/api/health')).status, 503);
  control(['scan']); control(['restore', 'Eigen native pakketproef', 'HERSTEL RTG']);
  assert.equal((await read(base + '/api/ready')).status, 200);
  control(['verify-audit']);
  return { name:'immutable Sentinel/trio topology, failover and safety controls', status:'PASS',
    topology:'sentinel-trio-v1', processes:servers.map(s => s.pid), stoppedPid:active.pid,
    replacementPid:healthy.pid, restartedPid:restarted.pid, failoverMs:elapsedMs,
    sentinel:['restrict', 'isolate', 'scan', 'restore', 'verify-audit'] };
}
module.exports = { prepare, environment, prove };
