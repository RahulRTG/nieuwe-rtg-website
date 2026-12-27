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
const { ed25519, pem, losAnker, isRuntimeWeigering } = require('./lib/hybride-sleutels');
const { trustFixture } = require('./release-trust-fixture');
const { COMMIT, maakGetekendeVrijgave } = require('./foundation-vrijgave-fixture');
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
  assert.deepEqual(trust.beoordeel('EVIDENCE', 'stuk', sig, ankers.EVIDENCE), { ok:true, code:'', uitleg:'' });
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

/* IEDERE POORT die een releasehandtekening leest, op zo'n Node. De regel heeft de
   goede vorm, dus er is niets af te keuren dan dat deze Node het niet kan: dan is
   het nee, en staat er bij welke Node het wel kan. */
test('geen poort gaat open op een handtekening die deze Node niet kan nakijken', t => {
  const { root } = opstelling(t), regel = voorbeeld.handtekening, document = JSON.parse(voorbeeld.inhoud);
  fs.writeFileSync(path.join(root, trust.ROLES.PROMOTION.hybride.publicFile), onbekend(losAnker()));
  const ankers = trust.anchors(root), zet = (rel, inhoud) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive:true });
    fs.writeFileSync(path.join(root, rel), typeof inhoud === 'string' ? inhoud : JSON.stringify(inhoud));
  };
  const herkomst = { ...document, handtekening:{ algoritme:voorbeeld.profiel, waarde:regel } };
  const promotie = { formaat:'rtg-native-promotie-v1', ondertekenDomein:'RTG:PROMOTION:v2', commit:COMMIT, kandidaat:{} };
  zet('.release/productie-promotie.json', promotie); zet('.release/productie-promotie.sig', regel + '\n');

  const keten = require('../scripts/lib/artefactketen'), record = { nr:1, soort:'gebouwd', tijd:'2026-10-01T12:00:00.000Z', vorige:null,
    velden:{ commit:COMMIT, run:'r', digest:'sha256:' + 'a'.repeat(64), backupDigest:'sha256:' + 'b'.repeat(64),
      imageId:'sha256:' + '1'.repeat(64), backupImageId:'sha256:' + '2'.repeat(64) }, handtekening:regel };
  record.hash = keten.recordHash(record);
  const ketenklacht = keten.controleer({ formaat:keten.FORMAAT, records:[record] }, ankers);
  assert.deepEqual([ketenklacht.ok, ketenklacht.fouten.length], [false, 1], ketenklacht.fouten.join('; '));
  assert.match(ketenklacht.fouten[0], NODIG, 'artefactketen');

  const H = require('../scripts/imageherkomst');
  const beeld = H.controleerHerkomst({ document:herkomst, sbomBytes:Buffer.from(voorbeeld.sbom), anker:ankers.BUILD, draait:document.image.digest });
  assert.equal(beeld.ok, false);
  assert.match(beeld.klachten.join('; '), NODIG, 'imageherkomst');

  const bytes = w => Buffer.from(JSON.stringify(w));
  const boek = require('../scripts/lib/promotieboek').controleerBytes(root, { promotie:bytes({ ...promotie, kandidaat:{ image:{}, backup:{} } }),
    promotieSig:Buffer.from(regel), herkomst:bytes(herkomst), backupHerkomst:bytes(herkomst) }, { record:{ soort:'gepromoveerd', velden:{} } });
  assert.deepEqual(boek.filter(k => NODIG.test(k)).map(k => k.split(' heeft')[0]),
    ['De bewaarde promotie', 'De app-herkomst', 'De backup-herkomst'], 'promotieboek');

  assert.throws(() => require('../scripts/lib/productie-promotie').controleer(root, COMMIT), NODIG, 'productiepromotie');
  assert.throws(() => require('../scripts/lib/native-host').rollbackAuthorization(root, COMMIT), NODIG, 'native rollback');
  assert.throws(() => require('../scripts/lib/native-artifact').verify('/bestaat/niet', { signature:regel,
    statement:{ schema:'rtg-native-build-v1', domain:'RTG:BUILD:v2', commit:COMMIT } }, root, COMMIT), NODIG, 'native pakket');
});

test('de externe vrijgave blijft dan dicht, en zegt dat het aan de Node ligt en niet aan het dossier', t => {
  const extern = require('../server/config/external-release'), { canoniek } = require('../scripts/imageherkomst');
  const KAN_NIET = 'runtime-kan-ml-dsa-87-niet-nakijken:node-24.7-of-nieuwer';
  const maak = () => { const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-oude-node-')); t.after(() => fs.rmSync(root, { recursive:true, force:true }));
    return { root, ...maakGetekendeVrijgave(root) }; };
  const zet = (root, dossier, teken) => {
    const bytes = Buffer.from(JSON.stringify(dossier));
    fs.writeFileSync(path.join(root, '.release/external-release.json'), bytes);
    fs.writeFileSync(path.join(root, '.release/external-release.sig'), teken(bytes));
  };
  // Het dossier zelf is hybride getekend.
  const a = maak();
  fs.writeFileSync(path.join(a.root, trust.ROLES.EVIDENCE.hybride.publicFile), onbekend(losAnker()));
  zet(a.root, { ...a.dossier, ondertekenDomein:'RTG:EXTERNAL-EVIDENCE:v2' }, () => voorbeeld.handtekening);
  assert.equal(extern.controleerReleaseRoot(a.root, COMMIT).reden, KAN_NIET);
  // Het dossier is klassiek en klopt, maar de beeldscan erin hangt aan een hybride bouwrol.
  const b = maak(), rol = trust.ROLES.BUILD, scan = path.join(b.bewijsMap, 'image-vulnerability-scan.bewijs');
  assert.equal(extern.controleerReleaseRoot(b.root, COMMIT).ok, true);
  fs.writeFileSync(path.join(b.root, rol.publicFile), voorbeeld.ed25519);
  fs.writeFileSync(path.join(b.root, rol.hybride.publicFile), onbekend(voorbeeld.mldsa87));
  const document = { ...JSON.parse(voorbeeld.inhoud), handtekening:{ algoritme:voorbeeld.profiel, waarde:voorbeeld.handtekening } };
  const rapport = JSON.parse(fs.readFileSync(scan));
  rapport.gegevens = { imageDigest:document.image.digest, release:{ inhoudSha256:document.releasebewijs.inhoudSha256 },
    candidateProvenance:{ canonicalSha256:extern.sha256(Buffer.from(canoniek(document))), buildKeySha256:trust.anchors(b.root).BUILD.sha256, document } };
  fs.writeFileSync(scan, JSON.stringify(rapport));
  b.dossier.controles.imageVulnerabilityScan.bewijs.sha256 = extern.sha256(fs.readFileSync(scan));
  zet(b.root, b.dossier, bytes => trust.sign('EVIDENCE', bytes, b.trustKeys.EVIDENCE.privateKey));
  assert.equal(extern.controleerReleaseRoot(b.root, COMMIT).reden, KAN_NIET);
});

test('het auditanker: de sleutels zijn te lezen, maar een anker is dan niet na te kijken en dus niet in orde', t => {
  const vast = require('./fixtures/auditanker.json'), map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-oude-node-'));
  t.after(() => fs.rmSync(map, { recursive:true, force:true }));
  fs.writeFileSync(path.join(map, 'a.pub'), vast.ed25519);
  fs.writeFileSync(path.join(map, 'b.pub'), onbekend(vast.mldsa87));
  const env = { RTG_AUDIT_ANKER_PUBLIC_KEY_FILE:path.join(map, 'a.pub'), RTG_AUDIT_ANKER_PUBLIC_KEY_FILE_PQ:path.join(map, 'b.pub') };
  const { laadPubliek, laadSleutels } = require('../server/kern/auditboek/sleutels'), { publiek } = laadPubliek(env);
  assert.ok(publiek, 'de productiekeuring moet ook hier de sleutels kunnen lezen');
  assert.throws(() => require('../server/kern/auditboek/anker').controleerLijst(vast.ankers, { boekId:vast.boekId, publiek }), isRuntimeWeigering);
  assert.throws(() => laadSleutels({ ...env, RTG_AUDIT_ANKER_SIGN_KEY:'x', RTG_AUDIT_ANKER_SIGN_KEY_PQ:'x' }), /RTG_AUDIT_ANKER_SIGN_KEY/);
});

test('ook een meting van een runner met twee sleutels is dan geen bewijs, bij de meter en in de dossierlaag', async t => {
  const { root } = opstelling(t), NU = Date.parse('2026-10-01T12:00:00.000Z');
  fs.writeFileSync(path.join(root, 'deploy/evidence-runner-v1.pub'), pem(ed25519().publicKey));
  fs.writeFileSync(path.join(root, 'deploy/evidence-runner-v1.mldsa87.pub'), onbekend(losAnker()));
  const meter = require('../scripts/lib/extern-meter'), regel = voorbeeld.handtekening;
  let meting;
  const r = await meter.meet('observabilityIncident', {}, { root, commit:COMMIT, nu:() => NU, correlationId:'proef-12345678',
    env:{ RTG_EVIDENCE_RUNNER_URL:'https://runner.rtg.example/probe', RTG_EVIDENCE_RUNNER_TOKEN:'x'.repeat(32), RTG_EVIDENCE_RUNNER_TRUST_VERSION:'v1' },
    runnerCall:async v => meting = { format:meter.FORMAAT, runnerTrustVersion:'v1', control:v.control, commit:v.commit, correlationId:v.correlationId,
      requestSha256:v.requestSha256, measurementId:'meter-12345678', startedAt:v.requestedAt, finishedAt:v.requestedAt, observations:{ gemeten:true }, signature:regel } });
  assert.equal(r.stand, 'FAIL');
  assert.match(r.redenen[0], NODIG);
  const { sha256 } = require('../server/config/evidence-runner-trust').laad(root, 'v1');
  assert.throws(() => require('../server/config/external-machine-evidence').verifieerRunnerMeting(
    { runnerTrustVersion:'v1', runnerKeySha256:sha256 }, meting, root), isRuntimeWeigering);
});
