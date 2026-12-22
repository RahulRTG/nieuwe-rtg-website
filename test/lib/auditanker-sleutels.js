'use strict';
/* De sleutels van het auditanker (server/kern/auditboek/sleutels.js) voor toetsen:
   elke keer een nieuw stel van Ed25519 en ML-DSA-87. De private helften blijven in
   het geheugen of gaan naar een kindproces dat de toets zelf start.

   Een anker zetten vraagt een Node die ML-DSA-87 tekent. Op een andere Node bestaat
   het stel wel, en moet het zetten geweigerd worden (KAN_TEKENEN). */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { sleutelset } = require('../../server/lib/hybride-handtekening');
const { PROFIEL } = require('../../server/config/release-trust');
const { ed25519, tweedePaar, pem, KAN_CONTROLEREN } = require('./hybride-sleutels');

/* { publiek, prive } zoals laadSleutels() het geeft, plus de vier stukken PEM. */
function nieuw() {
  const ed = ed25519(), ml = tweedePaar(), pems = { ed: pem(ed.publicKey), ml: ml.publiek };
  return { publiek: sleutelset(PROFIEL, [pems.ed, pems.ml]), pems,
    prive: [ed.privateKey, KAN_CONTROLEREN ? crypto.createPrivateKey(ml.prive) : { type: 'private' }],
    geheimen: { RTG_AUDIT_ANKER_SIGN_KEY: pem(ed.privateKey), RTG_AUDIT_ANKER_SIGN_KEY_PQ: ml.prive } };
}
/* De twee publieke bestanden in `map`; geeft de omgeving die ernaar wijst. */
function publiekeEnv(map, sleutels = nieuw()) {
  const eerste = path.join(map, 'audit-anker.pub'), tweede = path.join(map, 'audit-anker.mldsa87.pub');
  fs.writeFileSync(eerste, sleutels.pems.ed);
  fs.writeFileSync(tweede, sleutels.pems.ml);
  return { RTG_AUDIT_ANKER_PUBLIC_KEY_FILE: eerste, RTG_AUDIT_ANKER_PUBLIC_KEY_FILE_PQ: tweede };
}
module.exports = { nieuw, publiekeEnv };
