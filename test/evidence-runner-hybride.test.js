'use strict';
/* De externe meetrunner met twee sleutels (server/config/evidence-runner-trust.js en
   scripts/lib/extern-meter.js). De runner hier is test/lib/proefrunner.js: gebouwd uit
   het contract in deploy/EVIDENCE-RUNNER.md en niet uit onze eigen handtekeningmodule.

   Een Node die geen ML-DSA tekent, kan geen runner spelen. Wat hij wel kan, is een
   verkeerde of een klassieke meting weigeren, en dat doet hij hier. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const meter = require('../scripts/lib/extern-meter');
const runnerTrust = require('../server/config/evidence-runner-trust');
const extern = require('../server/config/external-release');
const { canon } = require('../server/kern/bewijsvlak/canon');
const { tekenMeting } = require('./lib/proefrunner');
const { COMMIT, maakGetekendeVrijgave } = require('./foundation-vrijgave-fixture');
const { ed25519, mldsa87, losAnker, pem, KAN_TEKENEN, KAN_CONTROLEREN } = require('./lib/hybride-sleutels');

const NU = Date.parse('2026-10-01T12:00:00.000Z');
const ENV = { RTG_EVIDENCE_RUNNER_URL:'https://runner.rtg.example/probe', RTG_EVIDENCE_RUNNER_TOKEN:'x'.repeat(32),
  RTG_EVIDENCE_RUNNER_TRUST_VERSION:'v1' };

function opstelling(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-runner-hybride-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  fs.mkdirSync(path.join(root, 'deploy'));
  const ed = ed25519(), ml = KAN_CONTROLEREN ? mldsa87() : null;
  const zet = (naam, inhoud) => fs.writeFileSync(path.join(root, 'deploy', naam), inhoud);
  zet('evidence-runner-v1.pub', pem(ed.publicKey));
  return { root, ed, ml, zet, tweede:() => zet('evidence-runner-v1.mldsa87.pub', ml ? pem(ml.publicKey) : losAnker()) };
}
/* Een meting zoals de runner haar teruggeeft; `teken` maakt de waarde van signature. */
const meet = (root, teken) => meter.meet('observabilityIncident', {}, { env:ENV, root, commit:COMMIT, nu:() => NU, correlationId:'proef-12345678',
  runnerCall:async vraag => {
    const body = { format:meter.FORMAAT, runnerTrustVersion:vraag.runnerTrustVersion, control:vraag.control, commit:vraag.commit,
      correlationId:vraag.correlationId, measurementId:'meter-12345678', requestSha256:vraag.requestSha256,
      startedAt:vraag.requestedAt, finishedAt:vraag.requestedAt, observations:{ gemeten:true } };
    return { ...body, signature:teken(body) };
  } });
const KLOPT_NIET = ['de handtekening van de externe meting klopt niet'];

test('na het tweede runneranker telt een meting met alleen Ed25519 niet meer', async t => {
  const { root, ed, tweede } = opstelling(t);
  assert.equal((await meet(root, m => tekenMeting(m, { ed }))).stand, 'OK');
  tweede();
  assert.equal(runnerTrust.laad(root, 'v1').anker.hybride, true);
  const r = await meet(root, m => tekenMeting(m, { ed }));
  assert.deepEqual([r.stand, r.redenen], ['FAIL', KLOPT_NIET]);
});

test('een runner die alleen het contract kent, tekent met twee sleutels en komt erdoor; elke halve meting niet', async t => {
  const { root, ed, ml, tweede } = opstelling(t);
  tweede();
  if (!KAN_TEKENEN) {
    if (ml) assert.throws(() => crypto.sign(null, Buffer.from('x'), ml.privateKey), 'deze Node kan toch tekenen');
    // Een regel van de goede vorm die niet klopt: nee, of "dat kan ik niet nakijken". Nooit OK.
    const nep = ['v2', Buffer.alloc(64, 1).toString('base64'), Buffer.alloc(4627, 1).toString('base64')].join('.');
    const r = await meet(root, () => nep);
    assert.equal(r.stand, 'FAIL');
    return assert.match(r.redenen[0], KAN_CONTROLEREN ? /klopt niet/ : /gebruik Node 24\.7 of nieuwer/);
  }
  const goed = await meet(root, m => tekenMeting(m, { ed, ml }));
  assert.equal(goed.stand, 'OK', JSON.stringify(goed.redenen));
  assert.equal(goed.runnerKeySha256, runnerTrust.laad(root, 'v1').sha256, 'het verslag noemt beide sleutels');
  const helften = m => tekenMeting(m, { ed, ml }).split('.');
  for (const [naam, teken] of [
    ['een andere Ed25519-sleutel', m => tekenMeting(m, { ed:{ ...ed, privateKey:ed25519().privateKey }, ml })],
    ['een andere ML-DSA-sleutel', m => tekenMeting(m, { ed, ml:{ ...ml, privateKey:mldsa87().privateKey } })],
    ['de Ed25519-helft los', m => helften(m)[1]],
    ['het v2-domein met een hybride regel', m => ['v2', tekenMeting(m, { ed }), helften(m)[2]].join('.')],
    ['getekend over een andere waarneming', m => tekenMeting({ ...m, observations:{ gemeten:false } }, { ed, ml })]
  ]) { const r = await meet(root, teken); assert.deepEqual([r.stand, r.redenen], ['FAIL', KLOPT_NIET], naam); }
});

test('een versie met een anker is geen weg terug zodra een andere versie er twee heeft', t => {
  const { root, zet, tweede } = opstelling(t);
  tweede();
  zet('evidence-runner-v2.pub', pem(ed25519().publicKey));
  assert.throws(() => runnerTrust.laad(root, 'v2'), /runnerversie v2 heeft alleen een Ed25519-anker.*terug kan niet/);
  assert.match(meter.configuratie({ ...ENV, RTG_EVIDENCE_RUNNER_TRUST_VERSION:'v2' }, root).fout, /terug kan niet/);
  zet('evidence-runner-v2.mldsa87.pub', losAnker());
  assert.equal(runnerTrust.laad(root, 'v2').anker.hybride, true);
  zet('evidence-runner-v1.mldsa87.pub', 'beschadigd');
  assert.throws(() => runnerTrust.laad(root, 'v1'), /ontbreekt of is ongeldig/, 'een beschadigd tweede anker is geen v1 met een sleutel');
});

test('de dossierlaag keurt de runner opnieuw, met dezelfde twee ankers', t => {
  const { root, ed, ml } = opstelling(t);
  maakGetekendeVrijgave(root, { runnerKeys:ed });
  assert.equal(extern.controleerReleaseRoot(root, COMMIT).ok, true);
  fs.writeFileSync(path.join(root, 'deploy', 'evidence-runner-v1.mldsa87.pub'), ml ? pem(ml.publicKey) : losAnker());
  assert.equal(extern.controleerReleaseRoot(root, COMMIT).reden, 'runner-trustanker-wijkt-af', 'de oude metingen noemen een sleutel');
  if (!KAN_TEKENEN) return assert.equal(runnerTrust.laad(root, 'v1').anker.hybride, true);
  const nieuw = opstelling(t).root;
  const { bewijsMap, dossier, trustKeys } = maakGetekendeVrijgave(nieuw, { runnerKeys:{ ...ed, ml } });
  assert.equal(extern.controleerReleaseRoot(nieuw, COMMIT).ok, true);
  // Een meting die alleen klassiek getekend is maar wel de nieuwe vingerafdruk noemt.
  const pad = path.join(bewijsMap, 'connection-realtime-turn.bewijs'), rapport = JSON.parse(fs.readFileSync(pad)), g = rapport.gegevens;
  g.externalMeasurement.signature = tekenMeting(g.externalMeasurement, { ed });
  g.responseSha256 = extern.sha256(Buffer.from(canon(g.externalMeasurement)));
  fs.writeFileSync(pad, JSON.stringify(rapport));
  dossier.controles.connectionRealtime.bewijs.sha256 = extern.sha256(fs.readFileSync(pad));
  const bytes = Buffer.from(JSON.stringify(dossier));
  fs.writeFileSync(path.join(nieuw, '.release/external-release.json'), bytes);
  fs.writeFileSync(path.join(nieuw, '.release/external-release.sig'),
    require('../server/config/release-trust').sign('EVIDENCE', bytes, trustKeys.EVIDENCE.privateKey));
  assert.equal(extern.controleerReleaseRoot(nieuw, COMMIT).reden, 'runner-handtekening-klopt-niet-bij-gepind-anker');
});
