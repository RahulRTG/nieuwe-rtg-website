'use strict';
/* Het externe vrijgavedossier onder twee ankers (server/config/external-release.js).
   De gewone toetsen staan in foundation-vrijgave.test.js en release-trust.test.js;
   hier staat wat er verandert zodra EVIDENCE of BUILD zijn ML-DSA-87-anker krijgt.
   Aan het einde hangen de poorten die op dit dossier opengaan: de beschermde
   Foundation-functies, Werk OS en de geldrails.

   Een Node die geen ML-DSA tekent, maakt hier geen dossier. Dat is dan de uitslag. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const extern = require('../server/config/external-release');
const trust = require('../server/config/release-trust');
const foundation = require('../server/config/foundation-vrijgave');
const werkos = require('../server/config/werkos-vrijgave');
const { maakBewijs } = require('../server/kern/vrijgave/bewijs');
const { COMMIT, maakGetekendeVrijgave, maakRuntimeBewijs } = require('./foundation-vrijgave-fixture');
const { tweedeAnkers, geheimen } = require('./release-trust-fixture');
const { KAN_TEKENEN, isRuntimeWeigering } = require('./lib/hybride-sleutels');

function map(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-extern-hybride-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  return root;
}
const sigPad = root => path.join(root, '.release', 'external-release.sig');
const reden = root => extern.controleerReleaseRoot(root, COMMIT).reden;
/* Een dossier met beide handtekeningen, of (op een oudere Node) de weigering. */
function hybrideRoot(t, opties) {
  const root = map(t);
  if (KAN_TEKENEN) return { root, ...maakGetekendeVrijgave(root, opties) };
  assert.throws(() => maakGetekendeVrijgave(root, opties), isRuntimeWeigering);
  assert.equal(fs.existsSync(sigPad(root)), false);
  return null;
}

test('na het tweede EVIDENCE-anker telt een dossier met alleen Ed25519 niet meer, ook niet onder het nieuwe domein', t => {
  const root = map(t), { trustKeys, dossier } = maakGetekendeVrijgave(root);
  assert.equal(extern.controleerReleaseRoot(root, COMMIT).ok, true);
  tweedeAnkers(root, trustKeys, ['EVIDENCE']);
  assert.equal(reden(root), 'ondertekendomein-is-niet:RTG:EXTERNAL-EVIDENCE:v2');
  const bytes = Buffer.from(JSON.stringify({ ...dossier, ondertekenDomein:'RTG:EXTERNAL-EVIDENCE:v2' }));
  fs.writeFileSync(path.join(root, '.release', 'external-release.json'), bytes);
  fs.writeFileSync(sigPad(root), trust.sign('EVIDENCE', bytes, trustKeys.EVIDENCE.privateKey));
  assert.equal(reden(root), 'handtekening-mist-ml-dsa-87');
  // Andersom ook: een hybride document hoort niet bij een rol met een anker.
  fs.unlinkSync(path.join(root, trust.ROLES.EVIDENCE.hybride.publicFile));
  assert.equal(reden(root), 'ondertekendomein-is-niet:RTG:EXTERNAL-EVIDENCE:v1');
});

test('een beschadigd tweede anker sluit de vrijgave en valt niet terug op alleen Ed25519', t => {
  const root = map(t); maakGetekendeVrijgave(root);
  fs.writeFileSync(path.join(root, trust.ROLES.EVIDENCE.hybride.publicFile), 'geen sleutel\n');
  assert.equal(reden(root), 'vertrouwensanker-ontbreekt');
});

test('met beide handtekeningen klopt het dossier, en elke halve, verwisselde of te grote handtekening sluit het', t => {
  const s = hybrideRoot(t, { hybride:['EVIDENCE', 'BUILD'] });
  if (!s) return;
  const { root, trustKeys, dossierBytes } = s, ankers = trust.anchors(root);
  const goed = extern.controleerReleaseRoot(root, COMMIT);
  assert.equal(goed.ok, true, goed.reden);
  assert.equal(goed.sleutelSha256, ankers.EVIDENCE.sha256, 'de pin noemt beide sleutels');
  assert.equal(goed.moneyMode, 'LIVE');
  const regel = fs.readFileSync(sigPad(root), 'ascii').trim(), [versie, ed, ml] = regel.split('.');
  const ander = deel => (deel[0] === 'A' ? 'B' : 'A') + deel.slice(1);
  for (const [naam, sig, verwacht] of [
    ['Ed25519-helft veranderd', [versie, ander(ed), ml].join('.'), 'handtekening-klopt-niet'],
    ['ML-DSA-helft veranderd', [versie, ed, ander(ml)].join('.'), 'handtekening-klopt-niet'],
    ['alleen de Ed25519-helft', ed, 'handtekening-mist-ml-dsa-87'],
    ['afgeknipt', regel.slice(0, -4), 'handtekening-klopt-niet'],
    ['de bouwrol', trust.sign('BUILD', dossierBytes, trust.authorizedPrivate(root, 'BUILD', geheimen(trustKeys, 'BUILD'))), 'handtekening-klopt-niet'],
    ['groter dan een handtekening kan zijn', regel + ' '.repeat(trust.MAX_HANDTEKENING), 'bewijsbestand-onbruikbaar']
  ]) { fs.writeFileSync(sigPad(root), sig + '\n'); assert.equal(reden(root), verwacht, naam); }
});

test('de beeldscan in het dossier volgt het BUILD-anker: herkomst met een handtekening telt niet na zijn ratel', t => {
  const root = map(t), { trustKeys } = maakGetekendeVrijgave(root);
  tweedeAnkers(root, trustKeys, ['BUILD']);
  assert.equal(reden(root), 'image-scan-kandidaatherkomst-ontbreekt', 'EVIDENCE is nog klassiek en klopt; de scan niet meer');
});

test('de poorten van de Foundation en Werk OS volgen hetzelfde anker', t => {
  const poorten = { foundation, werkos }, klassiek = map(t), { trustKeys } = maakGetekendeVrijgave(klassiek);
  const open = [true, 'ondertekend-bewijs-geldig'];
  const oordeel = (naam, root) => poorten[naam].beoordeel({ env:{ [poorten[naam].ENV_NAAM]:'1' }, root });
  const elk = (root, verwacht, wat) => { for (const naam of Object.keys(poorten)) {
    const o = oordeel(naam, root);
    assert.deepEqual([o.vrijgegeven, o.reden], verwacht, naam + ': ' + wat);
  } };
  elk(klassiek, open, 'zonder tweede anker telt een handtekening');
  tweedeAnkers(klassiek, trustKeys, ['EVIDENCE']);
  maakRuntimeBewijs(klassiek);
  elk(klassiek, [false, 'ondertekendomein-is-niet:RTG:EXTERNAL-EVIDENCE:v2'], 'erna is hetzelfde dossier geschiedenis');
  const s = hybrideRoot(t, { hybride:['EVIDENCE', 'BUILD'] });
  if (!s) return;
  elk(s.root, open, 'met beide handtekeningen gaan zij open');
  assert.equal(oordeel('foundation', s.root).sleutelSha256, trust.anchors(s.root).EVIDENCE.sha256);
  fs.writeFileSync(sigPad(s.root), fs.readFileSync(sigPad(s.root), 'ascii').split('.')[1]);
  elk(s.root, [false, 'handtekening-mist-ml-dsa-87'], 'een helft opent niets');
});

test('de vrijgavepoort: een geldrail opent op beide handtekeningen, en sluit meteen als het anker verandert', t => {
  const eis = { bewijs:{ controles:['paymentProvider', 'reconciliation'], provider:'stripe' } }, klok = { nu:1e12 };
  const poort = root => maakBewijs({ root, nu:() => klok.nu });
  const klassiek = map(t), k = maakGetekendeVrijgave(klassiek), oud = poort(klassiek);
  assert.equal(oud.oordeel(eis).geverifieerd, true);
  /* De klok staat stil en het dossier is hetzelfde: het bewaarde ja telt toch niet
     door. Eerst hoort de boom niet meer bij zijn eigen releasebewijs, en daarna,
     met een nieuwe release, het dossier niet meer bij het anker. */
  tweedeAnkers(klassiek, k.trustKeys, ['EVIDENCE']);
  assert.equal(oud.oordeel(eis).reden, 'releasebewijs-ongeldig');
  maakRuntimeBewijs(klassiek);
  assert.equal(oud.oordeel(eis).reden, 'dossier-ondertekendomein-is-niet:RTG:EXTERNAL-EVIDENCE:v2');
  const s = hybrideRoot(t, { hybride:['EVIDENCE', 'BUILD'] });
  if (!s) return;
  const nieuw = poort(s.root);
  assert.equal(nieuw.oordeel(eis).geverifieerd, true);
  fs.writeFileSync(sigPad(s.root), fs.readFileSync(sigPad(s.root), 'ascii').split('.')[1]);
  assert.equal(nieuw.oordeel(eis).reden, 'dossier-handtekening-mist-ml-dsa-87');
});
