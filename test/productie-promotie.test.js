'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const promotie = require('../scripts/lib/productie-promotie');
const { BRONNEN } = require('../scripts/lib/productie-vrijgave');
const extern = require('../server/config/external-release');
const { maakGetekendeVrijgave } = require('./foundation-vrijgave-fixture');
const trust = require('../server/config/release-trust');
const keten = require('../scripts/lib/artefactketen');
const { tweedeAnkers, geheimen } = require('./release-trust-fixture');
const { KAN_TEKENEN, isRuntimeWeigering } = require('./lib/hybride-sleutels');

const COMMIT = 'a'.repeat(40);
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function kandidaat(backup) {
  const teken = backup ? '6' : '5';
  const digest = 'sha256:' + teken.repeat(64);
  const tag = backup ? 'candidate-backup-' : 'candidate-';
  const verwijzing = 'ghcr.io/rtg/test:' + tag + COMMIT.slice(0, 12) + '-123';
  return { verwijzing, digest, immutable:verwijzing + '@' + digest,
    id:'sha256:' + (backup ? '8' : '7').repeat(64),
    bewijsBestandSha256:'9'.repeat(64), herkomstSha256:'b'.repeat(64),
    sbomSha256:'c'.repeat(64) };
}

function opstelling(t, stand = 'READY', documentStand = stand) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-promotie-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const { trustKeys } = maakGetekendeVrijgave(root, { commit:COMMIT });
  const bronnen = {};
  for (const [naam, rel] of Object.entries(BRONNEN)) {
    const pad = path.join(root, rel);
    if (!fs.existsSync(pad)) {
      fs.mkdirSync(path.dirname(pad), { recursive:true });
      fs.writeFileSync(pad, JSON.stringify({ naam, commit:COMMIT }) + '\n');
    }
    bronnen[naam] = { pad:rel, sha256:sha(fs.readFileSync(pad)) };
  }
  const image = kandidaat(false), backup = kandidaat(true);
  const status = { formaat:'rtg-production-status-v1', gemaakt:new Date().toISOString(),
    commit:COMMIT, release:'1.2.3', PRODUCTION_STATUS:stand, blokkades:[], bronnen,
    externeVrijgave:extern.samenvatting(extern.controleerReleaseRoot(root, COMMIT)),
    kandidaatVrijgave:{ ok:true, commit:COMMIT, bewijsSha256:'d'.repeat(64), image, backup } };
  status.bewijsSha256 = sha(JSON.stringify(status));
  const statusPad = path.join(root, '.release', 'productie-status.json');
  fs.writeFileSync(statusPad, JSON.stringify(status) + '\n');
  const keys = trustKeys.PROMOTION;
  const document = { formaat:'rtg-productie-promotie-v2', ondertekenDomein:trust.ROLES.PROMOTION.domain, gemaakt:new Date().toISOString(),
    commit:COMMIT, release:status.release, goedgekeurdDoor:'Release Authority', besluit:'CAB-123',
    productieStand:documentStand,
    productionStatus:{ pad:'.release/productie-status.json',
      sha256:sha(fs.readFileSync(statusPad)), bewijsSha256:status.bewijsSha256 },
    kandidaat:{ image:{ immutable:image.immutable, id:image.id, digest:image.digest,
      bewijsBestandSha256:image.bewijsBestandSha256 },
    backup:{ immutable:backup.immutable, id:backup.id, digest:backup.digest,
      herkomstSha256:backup.herkomstSha256 } }, bewijzen:promotie.bewijskaart(root),
    externeBewijzen:status.externeVrijgave.bewijsBestanden };
  const bytes = Buffer.from(JSON.stringify(document, null, 2) + '\n');
  fs.writeFileSync(path.join(root, promotie.REL.document), bytes);
  fs.writeFileSync(path.join(root, promotie.REL.handtekening),
    promotie.teken(bytes, keys.privateKey) + '\n');
  return { root, status, statusPad, trustKeys, bytes };
}

test('aparte Ed25519-promotie bindt READY, kandidaat en alle bewijsbytes', t => {
  const { root } = opstelling(t);
  const document = promotie.controleer(root, COMMIT);
  assert.equal(document.commit, COMMIT);
  assert.equal(Object.keys(document.bewijzen).length, Object.keys(BRONNEN).length);
  assert.equal(document.kandidaat.image.digest, 'sha256:' + '5'.repeat(64));
  assert.ok(document.externeBewijzen.some(b => b.controle === 'deploymentRollback'));
});

test('een zelf herschreven READY en bewijs-hash kan de release-authority niet nabootsen', t => {
  const { root, status, statusPad } = opstelling(t);
  const rel = BRONNEN.golive;
  fs.writeFileSync(path.join(root, rel), '{"verzonnen":"PASS"}\n');
  status.bronnen.golive.sha256 = sha(fs.readFileSync(path.join(root, rel)));
  delete status.bewijsSha256;
  status.bewijsSha256 = sha(JSON.stringify(status));
  fs.writeFileSync(statusPad, JSON.stringify(status) + '\n');
  assert.throws(() => promotie.controleer(root, COMMIT), /promotie hoort niet exact|READY/);
});

test('tamper, verkeerde signer en ontbrekende promotieartefacten falen gesloten', t => {
  let s = opstelling(t);
  fs.appendFileSync(path.join(s.root, promotie.REL.handtekening), 'x');
  assert.throws(() => promotie.controleer(s.root, COMMIT), /handtekening/);

  s = opstelling(t);
  const vreemd = crypto.generateKeyPairSync('ed25519').publicKey.export({ type:'spki', format:'pem' });
  fs.writeFileSync(path.join(s.root, promotie.REL.sleutel), vreemd);
  assert.throws(() => promotie.controleer(s.root, COMMIT), /handtekening/);

  s = opstelling(t);
  fs.rmSync(path.join(s.root, promotie.REL.document));
  assert.throws(() => promotie.controleer(s.root, COMMIT), /ontbreekt/);
});

test('build/evidence keys cannot authorize promotion even with a correctly typed promotion statement', t => {
  const s = opstelling(t);
  for (const wrong of ['BUILD', 'EVIDENCE']) {
    fs.writeFileSync(path.join(s.root, promotie.REL.handtekening), promotie.teken(s.bytes, s.trustKeys[wrong].privateKey));
    assert.throws(() => promotie.controleer(s.root, COMMIT), /release-authority-handtekening/);
  }
  fs.writeFileSync(path.join(s.root, promotie.REL.handtekening), trust.sign('BUILD', s.bytes, s.trustKeys.PROMOTION.privateKey));
  assert.throws(() => promotie.controleer(s.root, COMMIT), /release-authority-handtekening/);
  fs.writeFileSync(path.join(s.root, promotie.REL.handtekening), crypto.sign(null, s.bytes, s.trustKeys.PROMOTION.privateKey).toString('base64'));
  assert.throws(() => promotie.controleer(s.root, COMMIT), /release-authority-handtekening/);
});

test('a valid promotion signature never upgrades a legacy or relabelled statement', t => {
  const s = opstelling(t), document = JSON.parse(s.bytes);
  for (const patch of [{ formaat:'rtg-productie-promotie-v1' }, { ondertekenDomein:trust.ROLES.EVIDENCE.domain }]) {
    const bytes = Buffer.from(JSON.stringify({ ...document, ...patch }));
    fs.writeFileSync(path.join(s.root, promotie.REL.document), bytes);
    fs.writeFileSync(path.join(s.root, promotie.REL.handtekening), promotie.teken(bytes, s.trustKeys.PROMOTION.privateKey));
    assert.throws(() => promotie.controleer(s.root, COMMIT), /niet exact/);
  }
});

/* DE BEPERKTE RELEASE (besluit B2a, RELEASEKANDIDAAT.md): zonder kaartrail
   heet de stand READY_ZONDER_RAIL. De promotie draagt die stand in het
   getekende document, een ander label faalt, en wie promoveert typt een ander
   bevestigingswoord -- het woord van een volle release promoveert geen
   beperkte, en omgekeerd. */
test('een beperkte release promoveert alleen als beperkte release', t => {
  const { root } = opstelling(t, 'READY_ZONDER_RAIL');
  assert.equal(promotie.controleer(root, COMMIT).productieStand, 'READY_ZONDER_RAIL');
});

test('een promotie met het label READY over een beperkte stand faalt gesloten', t => {
  const { root } = opstelling(t, 'READY_ZONDER_RAIL', 'READY');
  assert.throws(() => promotie.controleer(root, COMMIT));
});

test('het bevestigingswoord volgt de stand', t => {
  const { root } = opstelling(t, 'READY_ZONDER_RAIL');
  const env = { RTG_PROMOTION_APPROVER: 'Release Authority', RTG_PROMOTION_TICKET: 'CAB-9' };
  assert.throws(() => promotie.maak(root, COMMIT, Object.assign({}, env, { RTG_PROMOTION_CONFIRM: 'PROMOVEER-' + COMMIT.slice(0, 12) })),
    /PROMOVEER-ZONDER-RAIL-/);
  assert.throws(() => promotie.maak(root, COMMIT, Object.assign({}, env,
    { RTG_PROMOTION_CONFIRM: 'PROMOVEER-ZONDER-RAIL-' + COMMIT.slice(0, 12) })),
  e => !/RTG_PROMOTION_CONFIRM/.test(e.message), 'met het juiste woord komt hij voorbij de bevestiging');
  const vol = opstelling(t, 'READY');
  assert.throws(() => promotie.maak(vol.root, COMMIT, Object.assign({}, env,
    { RTG_PROMOTION_CONFIRM: 'PROMOVEER-ZONDER-RAIL-' + COMMIT.slice(0, 12) })), /RTG_PROMOTION_CONFIRM/);
});

/* DE TWEEDE PROMOTIESLEUTEL. schrijf() is wat scripts/promotie-teken.js draait. De
   kandidaatkeuring heeft haar eigen toetsen (live-kandidaat) en zegt hier alleen
   wie de kandidaat is; keten, secrets, ondertekening en controle zijn echt. */
function promoveer(s, env) {
  const { image, backup } = s.status.kandidaatVrijgave, live = require('../scripts/lib/live-kandidaat'), echt = live.controleer;
  const bouw = { commit:COMMIT, digest:image.digest, backupDigest:backup.digest }, bouwEnv = geheimen(s.trustKeys, 'BUILD');
  if (!fs.existsSync(path.join(s.root, keten.REL))) {
    const g = keten.voegToe(s.root, 'gebouwd', { ...bouw, run:'r', imageId:image.id, backupImageId:backup.id }, { env:bouwEnv });
    const u = keten.voegToe(s.root, 'getest', { ...bouw, waargenomenDigest:image.digest, waargenomenBackupDigest:backup.digest,
      testBewijsSha256:'c'.repeat(64), geslaagd:true, gebouwdRecord:g.hash }, { env:bouwEnv });
    keten.voegToe(s.root, 'gepromoveerd', { ...bouw, imageId:image.id, backupImageId:backup.id, omgeving:'productie', besluit:'CAB-1',
      goedgekeurdDoor:'authority', testRecord:u.hash }, { env:geheimen(s.trustKeys, 'PROMOTION') });
  }
  live.controleer = () => ({ image, backup });
  try {
    return promotie.schrijf(s.root, COMMIT, { RTG_PROMOTION_APPROVER:'Release Authority', RTG_PROMOTION_TICKET:'CAB-9',
      RTG_PROMOTION_CONFIRM:'PROMOVEER-' + COMMIT.slice(0, 12), ...env });
  } finally { live.controleer = echt; }
}

test('met een tweede promotieanker tekent promotie-teken met beide sleutels, en telt een besluit met een sleutel niet', t => {
  const s = opstelling(t), sigPad = path.join(s.root, promotie.REL.handtekening);
  assert.equal(promotie.controleer(s.root, COMMIT).commit, COMMIT, 'voor de ratel goed');
  tweedeAnkers(s.root, s.trustKeys, ['PROMOTION']);
  assert.throws(() => promotie.controleer(s.root, COMMIT), /release-authority-handtekening \(alleen Ed25519; sinds zijn tweede anker vraagt PROMOTION/);
  const env = geheimen(s.trustKeys, 'PROMOTION');
  if (!KAN_TEKENEN) return assert.throws(() => promoveer(s, env), isRuntimeWeigering);

  const oud = fs.readFileSync(sigPad);
  assert.throws(() => promoveer(s, { RTG_PROMOTION_SIGN_KEY:env.RTG_PROMOTION_SIGN_KEY }), /RTG_PROMOTION_SIGN_KEY_PQ ontbreekt/);
  assert.deepEqual(fs.readFileSync(sigPad), oud, 'zonder het tweede secret wordt er niets geschreven');

  const document = promoveer(s, env);
  assert.equal(document.ondertekenDomein, 'RTG:PROMOTION:v2');
  assert.match(fs.readFileSync(sigPad, 'ascii'), /^v2\./);
  assert.equal(promotie.controleer(s.root, COMMIT).besluit, 'CAB-9');

  // Dezelfde bytes, maar met alleen de Ed25519-helft: afgekapt, of klassiek getekend.
  const bytes = fs.readFileSync(path.join(s.root, promotie.REL.document)), goed = fs.readFileSync(sigPad, 'ascii');
  for (const half of [goed.split('.').slice(0, 2).join('.'), goed.split('.')[1], promotie.teken(bytes, s.trustKeys.PROMOTION.privateKey)]) {
    fs.writeFileSync(sigPad, half + '\n');
    assert.throws(() => promotie.controleer(s.root, COMMIT), /geen geldige release-authority-handtekening/);
  }
  // Een .sig groter dan een handtekening kan zijn, wordt niet eens ingelezen.
  fs.writeFileSync(sigPad, goed + ' '.repeat(trust.MAX_HANDTEKENING));
  assert.throws(() => promotie.controleer(s.root, COMMIT), /ontbreekt/);
});

test('een hybride getekend besluit van een andere rol, of dat zelf nog het oude domein noemt, is geen promotie', t => {
  const s = opstelling(t);
  tweedeAnkers(s.root, s.trustKeys, ['PROMOTION']);
  const env = geheimen(s.trustKeys, 'PROMOTION');
  if (!KAN_TEKENEN) return assert.throws(() => trust.authorizedPrivate(s.root, 'PROMOTION', env), isRuntimeWeigering);
  const zet = (rol, secrets) => fs.writeFileSync(path.join(s.root, promotie.REL.handtekening),
    trust.sign(rol, s.bytes, trust.authorizedPrivate(s.root, rol, secrets)));
  // Beide handtekeningen kloppen, maar het document is van voor de ratel.
  assert.equal(JSON.parse(s.bytes).ondertekenDomein, 'RTG:PROMOTION:v1');
  zet('PROMOTION', env);
  assert.throws(() => promotie.controleer(s.root, COMMIT), /Productiepromotie hoort niet exact bij READY/);
  tweedeAnkers(s.root, s.trustKeys, ['EVIDENCE']);
  zet('EVIDENCE', geheimen(s.trustKeys, 'EVIDENCE'));
  assert.throws(() => promotie.controleer(s.root, COMMIT), /geen geldige release-authority-handtekening\.$/);
});
