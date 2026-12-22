'use strict';
/* Een Node die ML-DSA niet kent, mag een hybride rol nooit goedkeuren en ook niet
   doen alsof de handtekening vals is: hij zegt welke Node er nodig is. De
   vertrouwensankers zelf moet hij wel kunnen lezen, want scripts/check.js doet dat
   op elke Node. Zie test/lib/oude-node.js voor hoe die Node hier ontstaat. */
const { onbekend } = require('./lib/oude-node');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const trust = require('../server/config/release-trust');
const voorbeeld = require('./fixtures/hybride-handtekening.json');
const { pem, losAnker, isRuntimeWeigering } = require('./lib/hybride-sleutels');
const { trustFixture } = require('./release-trust-fixture');
const NODIG = /niet met ML-DSA-87 controleren; gebruik Node 24\.7 of nieuwer/;

/* BUILD draagt de ankers van het vaste voorbeeld, en de handtekening is echt. */
function opstelling(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-oude-node-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const keys = trustFixture(root), rol = trust.ROLES.BUILD;
  fs.writeFileSync(path.join(root, rol.publicFile), voorbeeld.ed25519);
  fs.writeFileSync(path.join(root, rol.hybride.publicFile), onbekend(voorbeeld.mldsa87));
  return { root, keys, ankers:trust.anchors(root) };
}

test('hij leest de ankers, houdt de rol hybride en laat de andere rollen werken', t => {
  const { root, keys, ankers } = opstelling(t);
  assert.equal(ankers.BUILD.hybride, true);
  assert.match(trust.gat(ankers), /: EVIDENCE, PROMOTION /);
  const sig = trust.sign('EVIDENCE', 'stuk', trust.authorizedPrivate(root, 'EVIDENCE', { RTG_EVIDENCE_SIGN_KEY:pem(keys.EVIDENCE.privateKey) }));
  assert.deepEqual(trust.beoordeel('EVIDENCE', 'stuk', sig, ankers.EVIDENCE), { ok:true, uitleg:'' });
});

test('een echte hybride handtekening is dan "niet na te kijken": geen ja en geen nee', t => {
  const { ankers } = opstelling(t);
  assert.throws(() => trust.verify('BUILD', voorbeeld.inhoud, voorbeeld.handtekening, ankers.BUILD), e => isRuntimeWeigering(e) && NODIG.test(e.message));
  const uitslag = trust.beoordeel('BUILD', voorbeeld.inhoud, voorbeeld.handtekening, ankers.BUILD);
  assert.equal(uitslag.ok, false);
  assert.match(uitslag.uitleg, NODIG);
  assert.equal(trust.verify('BUILD', voorbeeld.inhoud, 'A'.repeat(86) + '==', ankers.BUILD), false, 'een klassieke handtekening is gewoon fout');
});

test('tekenen weigert hij, ook met beide secrets', t => {
  const { root, keys } = opstelling(t);
  fs.writeFileSync(path.join(root, trust.ROLES.PROMOTION.hybride.publicFile), onbekend(losAnker()));
  const env = { RTG_PROMOTION_SIGN_KEY:pem(keys.PROMOTION.privateKey) };
  assert.throws(() => trust.authorizedPrivate(root, 'PROMOTION', env), /RTG_PROMOTION_SIGN_KEY_PQ ontbreekt/);
  assert.throws(() => trust.authorizedPrivate(root, 'PROMOTION', { ...env, RTG_PROMOTION_SIGN_KEY_PQ:'x' }),
    e => isRuntimeWeigering(e) && /niet met ML-DSA-87 tekenen/.test(e.message));
});
