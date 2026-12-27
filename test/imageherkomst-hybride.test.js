'use strict';
/* De buildherkomst onder een hybride BUILD-anker: scripts/imageherkomst.js en wie
   daarop bouwt (de imagescan en het machinebewijs in het externe dossier). Het
   anker beslist of er een of twee handtekeningen nodig zijn, het document niet.

   Het vaste voorbeeld is een herkomstdocument dat Go heeft getekend. Daarom kan
   ook een Node die zelf geen ML-DSA tekent hier echt goed- en afkeuren. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const trust = require('../server/config/release-trust');
const machine = require('../server/config/external-machine-evidence');
const H = require('../scripts/imageherkomst');
const { kandidaatHerkomst } = require('../scripts/lib/image-vuln-proef');
const { canon } = require('../server/kern/bewijsvlak/canon');
const VAST = require('./fixtures/hybride-handtekening.json');
const { KAN_CONTROLEREN, KAN_TEKENEN, tweedePaar, isRuntimeWeigering } = require('./lib/hybride-sleutels');
const { trustFixture, tweedeAnkers, geheimen } = require('./release-trust-fixture');
const SBOM = Buffer.from(VAST.sbom), BESCHRIJVING = JSON.parse(VAST.inhoud);

function map(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-herkomst-hybride-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  return root;
}
/* De BUILD-ankers van het voorbeeld, met of zonder het tweede. */
function voorbeeldRoot(t, tweede = true) {
  const root = map(t), rol = trust.ROLES.BUILD;
  trustFixture(root);
  fs.writeFileSync(path.join(root, rol.publicFile), VAST.ed25519);
  if (tweede) fs.writeFileSync(path.join(root, rol.hybride.publicFile), VAST.mldsa87);
  return root;
}
const getekend = (wijzig = {}, waarde = VAST.handtekening, algoritme = trust.PROFIEL) =>
  ({ ...JSON.parse(VAST.inhoud), ...wijzig, handtekening:{ algoritme, waarde } });
const keur = (root, document, extra = {}) => H.controleerHerkomst({ document, sbomBytes:SBOM, anker:trust.anchors(root).BUILD,
  draait:BESCHRIJVING.image.digest, ...extra });

test('een hybride herkomst klopt onder beide ankers, en bij de minste wijziging niet meer', t => {
  const root = voorbeeldRoot(t);
  assert.equal(H.canoniek(BESCHRIJVING), VAST.inhoud, 'het voorbeeld is precies wat maakHerkomst() tekent');
  const uitslag = keur(root, getekend());
  if (!KAN_CONTROLEREN) {
    assert.equal(uitslag.ok, false);
    assert.match(uitslag.klachten.join(' '), /niet met ML-DSA-87 controleren; gebruik Node 24\.7/);
    return;
  }
  assert.deepEqual(uitslag, { ok:true, klachten:[] });
  assert.match(keur(root, getekend({ gemaakt:'2026-12-02T00:00:00.000Z' })).klachten.join(' '), /handtekening klopt niet/);
  assert.match(keur(root, getekend(), { sbomBytes:Buffer.from('{}') }).klachten.join(' '), /niet de stuklijst waaronder getekend is/);
  assert.match(keur(root, getekend(), { draait:'sha256:' + '2'.repeat(64) }).klachten.join(' '), /niet het getekende image/);
  // Een ander tweede anker: de Ed25519-helft klopt nog, en dat is niet genoeg.
  fs.writeFileSync(path.join(root, trust.ROLES.BUILD.hybride.publicFile), tweedePaar().publiek);
  assert.match(keur(root, getekend()).klachten.join(' '), /handtekening klopt niet/);
});

test('het etiket op het document beslist niet: domein en algoritme volgen uit het anker', t => {
  const root = voorbeeldRoot(t), alleenEd = voorbeeldRoot(t, false);
  assert.match(keur(root, getekend({}, VAST.handtekening, 'ed25519')).klachten.join(' '), /verplichte ondertekening ed25519\+ml-dsa-87/);
  assert.match(keur(root, getekend({ ondertekenDomein:trust.ROLES.BUILD.domain })).klachten.join(' '), /vereist: RTG:BUILD:v2/);
  assert.match(keur(alleenEd, getekend()).klachten.join(' '), /vereist: RTG:BUILD:v1/, 'zonder tweede anker telt een hybride document ook niet half');
});

test('na het tweede anker telt een klassieke herkomst van de echte bouwsleutel niet meer', t => {
  const root = map(t), keys = trustFixture(root), klassiek = trust.anchors(root).BUILD;
  const maak = anker => H.maakHerkomst({ image:'ghcr.io/rtg/app:x', digest:BESCHRIJVING.image.digest, sbomBytes:SBOM, sbomComponenten:0, gemaakt:'t', anker });
  const teken = (document, algoritme) => ({ ...document, handtekening:{ algoritme, waarde:H.teken(document, keys.BUILD.privateKey) } });
  const oud = teken(maak(klassiek), 'ed25519');
  assert.equal(keur(root, oud).ok, true, 'voor de ratel goed');
  tweedeAnkers(root, keys, ['BUILD']);
  const hybride = trust.anchors(root).BUILD;
  assert.match(keur(root, oud).klachten.join(' '), /vereist: RTG:BUILD:v2/);
  // Ook niet als hij zich hybride noemt: er staat maar een handtekening onder.
  const uitslag = keur(root, teken(maak(hybride), trust.PROFIEL));
  assert.equal(uitslag.ok, false);
  assert.match(uitslag.klachten.join(' '), /alleen Ed25519; sinds zijn tweede anker vraagt BUILD beide/);
  if (!KAN_TEKENEN) return assert.throws(() => trust.authorizedPrivate(root, 'BUILD', geheimen(keys, 'BUILD')), isRuntimeWeigering);
  const nieuw = maak(hybride);
  nieuw.handtekening = { algoritme:hybride.algoritme, waarde:H.teken(nieuw, trust.authorizedPrivate(root, 'BUILD', geheimen(keys, 'BUILD'))) };
  assert.deepEqual(keur(root, nieuw), { ok:true, klachten:[] });
});

test('de imagescan en het machinebewijs nemen de hybride herkomst over, met de vingerafdruk van beide sleutels', t => {
  const root = voorbeeldRoot(t), anker = trust.anchors(root).BUILD;
  fs.mkdirSync(path.join(root, '.release'));
  fs.writeFileSync(path.join(root, '.release/herkomst.json'), JSON.stringify(getekend()));
  const release = { inhoudSha256:BESCHRIJVING.releasebewijs.inhoudSha256 }, commit = BESCHRIJVING.bron.commit;
  const lees = () => kandidaatHerkomst({ root, imageDigest:BESCHRIJVING.image.digest, commit, release });
  if (!KAN_CONTROLEREN) return assert.throws(lees, /niet met ML-DSA-87 controleren/);
  const candidateProvenance = lees();
  assert.equal(candidateProvenance.buildKeySha256, anker.sha256);
  const keurDeel = (wijzig = {}, tegen = anker, rol = 'app') => machine.verifieerBeeld({ imageDigest:BESCHRIJVING.image.digest,
    blocking:{ high:0, critical:0 }, candidateProvenance:{ ...candidateProvenance, ...wijzig } }, rol, release, commit, tegen);
  assert.doesNotThrow(() => keurDeel());
  assert.throws(() => keurDeel({}, anker, 'backup'), /niet-van-rol-backup/, 'de herkomst van de app dekt het back-upimage niet');
  const alleenEd = trust.anchors(voorbeeldRoot(t, false)).BUILD;
  assert.throws(() => keurDeel({}, alleenEd), /kandidaatherkomst-ontbreekt/);
  assert.throws(() => keurDeel({ buildKeySha256:alleenEd.sha256 }), /hash-wijkt-af/);
  const klassiek = getekend({}, crypto.sign(null, Buffer.from(canon(BESCHRIJVING)), crypto.generateKeyPairSync('ed25519').privateKey).toString('base64'));
  assert.throws(() => keurDeel({ document:klassiek }), /handtekening-ongeldig/);
});
