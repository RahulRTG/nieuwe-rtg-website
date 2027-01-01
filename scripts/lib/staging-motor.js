/* Een eigen geldvolume voor de stagingrepetitie. Sleutel, genesis en snapshot
   leven uitsluitend in haar nieuw gemaakte tijdelijke motormap. Productiestart
   initialiseert nooit stil een geldvolume en behoudt zijn fail-closed controle. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { kindOmgeving } = require('./kindomgeving');

function initialiseer(root, map) {
  const basis = kindOmgeving({});
  const bin = path.join(root, 'motor/target/release/rtg-motor');
  if (!fs.existsSync(bin)) {
    const build = spawnSync('cargo', ['build', '--release', '--locked'],
      { cwd: path.join(root, 'motor'), env: basis, stdio: 'inherit' });
    if (build.error || build.status !== 0 || !fs.existsSync(bin)) throw Error('Stagingmotor kon niet worden gebouwd.');
  }
  const sleutel = path.join(map, 'snapshot.key');
  const genesis = 'g-' + crypto.randomBytes(16).toString('hex');
  fs.writeFileSync(sleutel, 'k-' + crypto.randomBytes(8).toString('hex') + ':' +
    crypto.randomBytes(32).toString('hex') + '\n', { flag: 'wx', mode: 0o600 });
  const env = { RTG_MOTOR_DATA: path.join(map, 'state.json'),
    RTG_MOTOR_STATE_KEY_FILE: sleutel, RTG_MOTOR_EXPECT_GENESIS: genesis };
  const init = spawnSync(bin, ['init-state'], { cwd: map, env: { ...basis, ...env }, encoding: 'utf8' });
  if (init.error || init.status !== 0) throw Error('Het eigen staging-geldvolume kon niet worden geïnitialiseerd: ' + (init.error?.message || init.stderr));
  return env;
}
module.exports = { initialiseer };
