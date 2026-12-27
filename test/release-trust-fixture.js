'use strict';
// Synthetic test keys only. Private keys never leave process memory.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const trust = require('../server/config/release-trust');
const { pem, tweedePaar } = require('./lib/hybride-sleutels');
function trustFixture(root, supplied = {}) {
  fs.mkdirSync(path.join(root, 'deploy'), { recursive:true });
  const keys = {};
  for (const [name, entry] of Object.entries(trust.ROLES)) {
    const file = path.join(root, entry.publicFile);
    if (!supplied[name] && fs.existsSync(file)) continue;
    keys[name] = supplied[name] || crypto.generateKeyPairSync('ed25519');
    fs.writeFileSync(file, keys[name].publicKey.export({ type:'spki', format:'pem' }));
  }
  return keys;
}
/* Zet voor deze rollen de ratel om: een echt ML-DSA-87-anker naast het Ed25519-
   anker. keys[rol].pq draagt daarna het tweede paar, als PEM. */
function tweedeAnkers(root, keys, namen = Object.keys(trust.ROLES)) {
  for (const naam of namen) {
    keys[naam].pq = tweedePaar();
    fs.writeFileSync(path.join(root, trust.ROLES[naam].hybride.publicFile), keys[naam].pq.publiek);
  }
  return keys;
}
/* De secrets van een rol, zoals ze in de omgeving van de ondertekenaar staan. */
function geheimen(keys, naam) {
  const rol = trust.ROLES[naam], env = { [rol.secret]:pem(keys[naam].privateKey) };
  if (keys[naam].pq) env[rol.hybride.secret] = keys[naam].pq.prive;
  return env;
}
module.exports = { trustFixture, tweedeAnkers, geheimen };
