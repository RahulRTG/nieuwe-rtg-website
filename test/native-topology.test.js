'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const crypto = require('node:crypto'), { spawnSync } = require('node:child_process');
const { configuration } = require('../scripts/lib/native-topology');
const { topologyProven } = require('../scripts/lib/native-kandidaat');

test('een groene losse Node-proef of oude topologiestempel is geen native productiekwalificatie', () => {
  const commit = 'a'.repeat(40);
  const proof = { topology:'sentinel-trio-v1', steps:[{ commit, topology:'sentinel-trio-v1', status:'PASS',
    processes:[101, 102, 103], stoppedPid:101, replacementPid:102, restartedPid:104, failoverMs:50,
    sentinel:['restrict', 'isolate', 'scan', 'restore', 'verify-audit'] }] };
  assert.equal(topologyProven(proof, commit), true);
  assert.equal(topologyProven(proof, 'b'.repeat(40)), false);
  assert.equal(topologyProven({ ...proof, topology:'single-node-v1' }, commit), false);
  for (const change of [{ processes:[101, 101, 103] }, { sentinel:['scan'] },
    { failoverMs:3001 }, { stoppedPid:900 }, { replacementPid:101 }, { restartedPid:101 }])
    assert.equal(topologyProven({ ...proof, steps:[{ ...proof.steps[0], ...change }] }, commit), false);
});

function fixture(t) {
  const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-native-topology-')));
  const root = path.join(temp, 'release/app'), data = path.join(temp, 'data');
  const write = (p, value, mode = 0o600) => { fs.mkdirSync(path.dirname(p), { recursive:true }); fs.writeFileSync(p, value, { mode }); };
  write(path.join(root, 'release-bewijs.json'), '{}');
  write(path.join(data, 'sentinel/token'), 'synthetic');
  for (const name of ['rtg-motor', 'rtg-sentinel']) write(path.join(root, 'motor/target/release', name), '', 0o700);
  const env = { RTG_NATIVE_RELEASE:'1', RTG_DATA_DIR:data,
    RTG_RELEASE_BEWIJS_SHA256:crypto.createHash('sha256').update('{}').digest('hex') };
  t.after(() => {
    const pids = path.join(temp, 'children');
    if (fs.existsSync(pids)) for (const name of fs.readdirSync(pids)) {
      try { process.kill(Number(fs.readFileSync(path.join(pids, name))), 'SIGKILL'); } catch (_) {}
    }
    fs.rmSync(temp, { recursive:true, force:true });
  });
  return { root, data, temp, env, write };
}
test('native start bindt het pakketbewijs en houdt alle toestand buiten de release', t => {
  const f = fixture(t), c = configuration(f.root, f.env);
  assert.equal(c.proof, path.join(f.root, 'release-bewijs.json'));
  assert.equal(c.token, path.join(f.data, 'sentinel/token'));
  assert.ok(Object.values(c.runtime).every(p => p.startsWith(f.data + path.sep)));
  assert.equal(fs.existsSync(c.motor), false, 'configuratie initialiseert niets');
});
test('native start weigert gewijzigde bewijsbytes en ontbrekende startbestanden', t => {
  const f = fixture(t);
  assert.throws(() => configuration(f.root, { ...f.env, RTG_RELEASE_BEWIJS_SHA256:'0'.repeat(64) }), /releasebewijs/);
  fs.unlinkSync(path.join(f.data, 'sentinel/token'));
  assert.throws(() => configuration(f.root, f.env), /ENOENT/);
  assert.equal(fs.existsSync(path.join(f.data, 'sentinel/token')), false);
});
test('native start weigert runtimepaden via relatieve namen, traversal en symlinks in de release', t => {
  const f = fixture(t);
  for (const bad of ['relative', path.join(f.root, 'server/data'), path.join(f.root, '../runtime/data')])
    assert.throws(() => configuration(f.root, { ...f.env, RTG_DATA_DIR:bad }), /Native runtime/);
  fs.symlinkSync(f.root, path.join(f.temp, 'alias'));
  assert.throws(() => configuration(f.root, { ...f.env, RTG_MOTOR_DATA:path.join(f.temp, 'alias/new/state.json') }), /bevroren/);
});
for (const protocol of ['', 'http', 'https']) test('de bevroren keten bewaart het voordeurprotocol ' + (protocol || 'standaard http') + ' en de procesfout', { timeout:10000 }, t => {
  const f = fixture(t);
  for (const name of ['scripts/start-met-motor.js', 'scripts/lib/native-topology.js'])
    f.write(path.join(f.root, name), fs.readFileSync(path.join(__dirname, '..', name)));
  for (const name of ['scripts/build.js', 'scripts/release-bewijs.js'])
    f.write(path.join(f.root, name), "require('fs').writeFileSync('UNEXPECTED_BUILD','bad');process.exit(29);");
  const pids = path.join(f.temp, 'children'); fs.mkdirSync(pids);
  for (const [name, relative] of [['motor','motor/target/release/rtg-motor'], ['sentinel','motor/target/release/rtg-sentinel'], ['trio','server/trio.js']]) {
    f.write(path.join(f.root, relative), (name === 'trio' ? '' : '#!' + process.execPath + '\n') +
      "require('fs').writeFileSync(" + JSON.stringify(path.join(pids, name)) + ",String(process.pid));" +
      (name === 'sentinel' ? "require('fs').writeFileSync(" + JSON.stringify(path.join(f.temp, 'protocol')) + ",process.env.RTG_SENTINEL_FORWARDED_PROTO);" : '') +
      (name === 'motor' ? 'setInterval(()=>{if(require("fs").readdirSync(' + JSON.stringify(pids) + ').length===3)process.exit(17);},50);' : 'setInterval(()=>{},1000);'), 0o700);
  }
  const r = spawnSync(process.execPath, ['scripts/start-met-motor.js'], {
    cwd:f.root, env:{ ...process.env, ...f.env, RTG_SENTINEL_FORWARDED_PROTO:protocol }, timeout:5000, encoding:'utf8' });
  assert.ifError(r.error); assert.equal(r.status, 17, r.stderr);
  assert.equal(fs.readFileSync(path.join(f.temp, 'protocol'), 'utf8'), protocol || 'http',
    'een TLS-voordeur mag geen http aan de productie-HTTPS-poort doorgeven');
  assert.equal(fs.existsSync(path.join(f.root, 'UNEXPECTED_BUILD')), false);
  assert.equal(fs.existsSync(path.join(f.root, '.sentinel-token')), false);
  assert.equal(fs.existsSync(path.join(f.root, 'server/data')), false);
  assert.deepEqual(fs.readdirSync(pids).sort(), ['motor', 'sentinel', 'trio']);
});
test('een ongeldig voordeurprotocol stopt vóór bouwen, initialiseren of kinderen starten', t => {
  const f = fixture(t);
  f.write(path.join(f.root, 'scripts/start-met-motor.js'), fs.readFileSync(path.join(__dirname, '../scripts/start-met-motor.js')));
  for (const protocol of ['ftp', 'https\r\nX-Injected: yes']) {
    const r = spawnSync(process.execPath, ['scripts/start-met-motor.js'], {
      cwd:f.root, env:{ ...process.env, RTG_SENTINEL_FORWARDED_PROTO:protocol }, timeout:5000, encoding:'utf8' });
    assert.ifError(r.error); assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Ongeldig Sentinel-voordeurprotocol/);
    assert.equal(fs.existsSync(path.join(f.root, 'server/data')), false);
    assert.equal(fs.existsSync(path.join(f.root, '.sentinel-token')), false);
    assert.equal(fs.existsSync(path.join(f.root, '.release')), false);
  }
});
