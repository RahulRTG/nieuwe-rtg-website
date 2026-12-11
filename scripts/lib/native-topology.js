'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

// Een bevroren release bouwt en initialiseert niets bij het starten. Alle
// schrijfbare toestand blijft buiten de app, ook wanneer een pad een symlink is.
function external(root, value) {
  if (!value || !path.isAbsolute(value)) throw Error('Native runtimepad moet absoluut zijn.');
  const resolved = path.resolve(value);
  let ancestor = resolved;
  while (!fs.existsSync(ancestor)) {
    try { if (fs.lstatSync(ancestor).isSymbolicLink()) throw Error('Native runtimepad heeft een gebroken symlink.'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    ancestor = path.dirname(ancestor);
  }
  const real = path.resolve(fs.realpathSync(ancestor), path.relative(ancestor, resolved));
  if (real === root || real.startsWith(root + path.sep))
    throw Error('Native runtimegegevens mogen niet in de bevroren app staan.');
  return resolved;
}

function configuration(root, env) {
  root = fs.realpathSync(root);
  const immutable = path.dirname(root);
  const data = external(immutable, env.RTG_DATA_DIR);
  const motor = path.join(data, 'motor');
  const sentinelData = external(immutable, env.RTG_SENTINEL_DATA || path.join(data, 'sentinel'));
  const token = external(immutable, env.RTG_SENTINEL_TOKEN_FILE || path.join(sentinelData, 'token'));
  const proof = path.join(root, 'release-bewijs.json');
  if (!/^[a-f0-9]{64}$/.test(env.RTG_RELEASE_BEWIJS_SHA256 || '') ||
      crypto.createHash('sha256').update(fs.readFileSync(proof)).digest('hex') !== env.RTG_RELEASE_BEWIJS_SHA256)
    throw Error('Native releasebewijs wijkt af van het geverifieerde pakket.');
  for (const file of [token, path.join(root, 'motor/target/release/rtg-motor'),
    path.join(root, 'motor/target/release/rtg-sentinel')])
    if (!fs.statSync(file).isFile()) throw Error('Native startbestand ontbreekt: ' + path.basename(file));
  const runtime = {};
  for (const [key, name] of [['RTG_MOTOR_DATA', 'state.json'], ['RTG_MOTOR_GIDS', 'gids.bin'],
    ['RTG_KLUIS_KEY_FILE', 'secret.key'], ['RTG_KLUIS_DATA', 'kluis.json'], ['RTG_MOTOR_STATE_KEY_FILE', 'snapshot.key']])
    runtime[key] = external(immutable, env[key] || path.join(motor, name));
  return { data, motor:external(immutable, motor), sentinelData, token, proof, runtime };
}

module.exports = { configuration, external };
