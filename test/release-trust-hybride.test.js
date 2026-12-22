'use strict';
/* De ratel op de releaserollen. Zodra een rol een ML-DSA-87-anker heeft, telt
   alleen nog een handtekening van beide sleutels onder het v2-domein. Een oude
   handtekening, een helft, een andere rol of een kapot tweede anker komt er niet
   door, en er is geen weg terug naar alleen Ed25519.

   De sleutels zijn echt en ontstaan in de toets. Een Node die ML-DSA niet kan
   tekenen, slaat niets over: daar bewijst de toets de weigering, en keurt hij het
   voorbeeld dat een andere uitvoering heeft getekend. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const trust = require('../server/config/release-trust');
const hybride = require('../server/lib/hybride-handtekening');
const voorbeeld = require('./fixtures/hybride-handtekening.json');
const h = require('./lib/hybride-sleutels');
const { trustFixture, tweedeAnkers, geheimen } = require('./release-trust-fixture');
const NAMEN = Object.keys(trust.ROLES);
const STUK = Buffer.from('een precieze verklaring');

function opstelling(t, rollen = NAMEN) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-trust-hybride-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  return { root, keys:tweedeAnkers(root, trustFixture(root), rollen) };
}
const tweede = (root, naam) => path.join(root, trust.ROLES[naam].hybride.publicFile);
/* Op een Node die niet kan tekenen is de weigering zelf de uitslag. */
function sleutels(root, keys, naam) {
  if (h.KAN_TEKENEN) return trust.authorizedPrivate(root, naam, geheimen(keys, naam));
  assert.throws(() => trust.authorizedPrivate(root, naam, geheimen(keys, naam)), h.isRuntimeWeigering);
  return null;
}
/* De twee ankers van het vaste voorbeeld: die handtekening keurt ook Node 22. */
function voorbeeldRoot(t) {
  const { root } = opstelling(t, []);
  fs.writeFileSync(path.join(root, trust.ROLES.BUILD.publicFile), voorbeeld.ed25519);
  fs.writeFileSync(tweede(root, 'BUILD'), voorbeeld.mldsa87);
  return root;
}
const klassiek = (naam, key, domein = trust.ROLES[naam].domain) =>
  crypto.sign(null, Buffer.concat([Buffer.from(domein + '\0'), STUK]), key).toString('base64');

test('zonder tweede anker werkt een rol als voorheen, en het gat staat er met naam', t => {
  const { root, keys } = opstelling(t, []);
  const ankers = trust.anchors(root);
  for (const naam of NAMEN) {
    const sig = trust.sign(naam, STUK, trust.authorizedPrivate(root, naam, geheimen(keys, naam)));
    assert.match(sig, /^[A-Za-z0-9+/]{86}==$/);
    assert.equal(trust.verify(naam, STUK, sig, ankers[naam]), true);
    assert.deepEqual([ankers[naam].hybride, ankers[naam].domein, ankers[naam].algoritme], [false, trust.ROLES[naam].domain, 'ed25519']);
  }
  assert.match(trust.gat(ankers), /alleen Ed25519.*BUILD, EVIDENCE, PROMOTION.*deploy\/TRUST\.md/);
  tweedeAnkers(root, keys, ['EVIDENCE']);
  assert.match(trust.gat(trust.anchors(root)), /: BUILD, PROMOTION /);
  tweedeAnkers(root, keys);
  assert.equal(trust.gat(trust.anchors(root)), '');
});

test('de ratel: met een tweede anker telt een klassieke handtekening van de juiste sleutel niet meer', t => {
  const { root, keys } = opstelling(t);
  const ankers = trust.anchors(root);
  for (const naam of NAMEN) {
    const v2 = trust.ROLES[naam].hybride.domain;
    assert.equal(trust.verify(naam, STUK, klassiek(naam, keys[naam].privateKey), ankers[naam]), false, naam + ' v1');
    const oud = trust.beoordeel(naam, STUK, klassiek(naam, keys[naam].privateKey), ankers[naam]);
    assert.equal(oud.ok, false);
    assert.match(oud.uitleg, new RegExp('alleen Ed25519; sinds zijn tweede anker vraagt ' + naam));
    assert.equal(trust.verify(naam, STUK, klassiek(naam, keys[naam].privateKey, v2), ankers[naam]), false, naam + ' klassiek onder het nieuwe domein');
    const prive = sleutels(root, keys, naam);
    if (!prive) continue;
    const sig = trust.sign(naam, STUK, prive);
    assert.match(sig, /^v2\.[A-Za-z0-9+/]{86}==\.[A-Za-z0-9+/=]+$/);
    assert.ok(sig.length < trust.MAX_HANDTEKENING);
    assert.equal(trust.verify(naam, STUK, sig, ankers[naam]), true, naam);
    assert.equal(trust.verify(naam, Buffer.concat([STUK, Buffer.from('!')]), sig, ankers[naam]), false);
    assert.equal(trust.verify(naam, STUK, sig, keys[naam].publicKey), false, 'een losse Ed25519-sleutel keurt geen hybride handtekening');
  }
});

test('een hybride handtekening onder het oude domein is een andere verklaring', t => {
  const { root, keys } = opstelling(t);
  const { set } = trust.anchors(root).BUILD, prive = sleutels(root, keys, 'BUILD');
  if (!prive) return;
  const oud = hybride.teken({ domein:trust.ROLES.BUILD.domain, set, prive:prive.prive }, STUK);
  assert.equal(hybride.verifieer({ domein:trust.ROLES.BUILD.domain, set }, STUK, oud), true, 'op zichzelf klopt hij');
  assert.equal(trust.verify('BUILD', STUK, oud, trust.anchors(root).BUILD), false);
});

test('elke rol keurt alleen zijn eigen handtekening, en tekent alleen met zijn eigen paar', t => {
  const { root, keys } = opstelling(t);
  const ankers = trust.anchors(root);
  for (const van of NAMEN) for (const naar of NAMEN) {
    const prive = sleutels(root, keys, van);
    if (!prive) continue;
    if (van !== naar) assert.throws(() => trust.sign(naar, STUK, prive), new RegExp('horen bij de rol ' + van));
    const sig = trust.sign(van, STUK, prive);
    assert.equal(trust.verify(naar, STUK, sig, ankers[naar]), van === naar, van + ' -> ' + naar);
    // Het goede domein, en toch getekend met het paar van een andere rol.
    const geleend = hybride.teken({ domein:trust.ROLES[naar].hybride.domain, set:prive.set, prive:prive.prive }, STUK);
    assert.equal(trust.verify(naar, STUK, geleend, ankers[van]), van === naar, 'het anker van ' + van + ' beslist niet over ' + naar);
    assert.equal(trust.verify(naar, STUK, geleend, ankers[naar]), van === naar);
  }
});

test('het vaste voorbeeld van een andere uitvoering: goed op elke Node die ML-DSA leest, anders een fout', t => {
  const root = voorbeeldRoot(t), anker = trust.anchors(root).BUILD, inhoud = Buffer.from(voorbeeld.inhoud);
  if (!h.KAN_CONTROLEREN) {
    assert.throws(() => trust.verify('BUILD', inhoud, voorbeeld.handtekening, anker), h.isRuntimeWeigering);
    const uitslag = trust.beoordeel('BUILD', inhoud, voorbeeld.handtekening, anker);
    assert.equal(uitslag.ok, false);
    assert.equal(uitslag.code, 'HYBRIDE_RUNTIME');
    assert.match(uitslag.uitleg, /Node 24\.7/);
    return;
  }
  assert.deepEqual(trust.beoordeel('BUILD', inhoud, voorbeeld.handtekening, anker), { ok:true, code:'', uitleg:'' });
  assert.deepEqual(trust.beoordeel('BUILD', Buffer.from('iets anders'), voorbeeld.handtekening, anker), { ok:false, code:'', uitleg:'' });
  assert.equal(trust.verify('EVIDENCE', inhoud, voorbeeld.handtekening, anker), false);
  // Alleen het tweede anker anders: de Ed25519-helft klopt nog, en dat is niet genoeg.
  fs.writeFileSync(tweede(root, 'BUILD'), h.tweedePaar().publiek);
  assert.equal(trust.verify('BUILD', inhoud, voorbeeld.handtekening, trust.anchors(root).BUILD), false);
});

test('een tweede anker dat er staat maar niet deugt, is een fout en nooit "dan maar klassiek"', t => {
  const { root, keys } = opstelling(t, []);
  const pad = tweede(root, 'BUILD'), goed = h.losAnker();
  const der = Buffer.from(goed.split('\n').slice(1, -2).join(''), 'base64');
  const weigert = (naam, zet) => {
    fs.rmSync(pad, { recursive:true, force:true }); zet();
    assert.throws(() => trust.anchors(root), /ML-DSA-87-vertrouwensanker is ongeldig: release-sleutel\.mldsa87\.pub.*niet terug op alleen Ed25519/, naam);
    assert.throws(() => trust.authorizedPrivate(root, 'BUILD', geheimen(keys, 'BUILD')), /ML-DSA-87-vertrouwensanker is ongeldig/, naam);
  };
  weigert('leeg bestand', () => fs.writeFileSync(pad, ''));
  weigert('geen PEM', () => fs.writeFileSync(pad, 'hier komt de sleutel nog'));
  weigert('de Ed25519-sleutel nog een keer', () => fs.copyFileSync(path.join(root, trust.ROLES.BUILD.publicFile), pad));
  weigert('een byte te kort', () => fs.writeFileSync(pad, h.wikkel(der.subarray(0, -1))));
  weigert('een byte te veel', () => fs.writeFileSync(pad, h.wikkel(Buffer.concat([der, Buffer.alloc(1)]))));
  weigert('kopje van een private sleutel', () => fs.writeFileSync(pad, goed.replaceAll('PUBLIC KEY', 'PRIVATE KEY')));
  weigert('twee sleutels in een bestand', () => fs.writeFileSync(pad, goed + h.losAnker()));
  weigert('een map', () => fs.mkdirSync(pad));
  weigert('een te groot bestand', () => fs.writeFileSync(pad, goed + '\n'.repeat(20000)));
  const elders = path.join(root, 'elders.pub');
  fs.writeFileSync(elders, goed);
  weigert('een link', () => fs.symlinkSync(elders, pad));
  weigert('een link die nergens heen wijst', () => fs.symlinkSync(path.join(root, 'bestaat-niet'), pad));
  fs.rmSync(pad); fs.writeFileSync(pad, goed);
  assert.equal(trust.anchors(root).BUILD.hybride, true, 'het onbeschadigde anker wordt wel gelezen');
});

test('een private sleutel hoort niet in een ankerbestand, ook niet als zijn publieke helft klopt', t => {
  const { root, keys } = opstelling(t);
  /* Wegwerpsleutels voor alleen deze regel; crypto.createPublicKey zou ze slikken. */
  for (const [pad, prive] of [[tweede(root, 'BUILD'), h.tweedePaar().prive], [path.join(root, trust.ROLES.EVIDENCE.publicFile), h.pem(h.ed25519().privateKey)]]) {
    const was = fs.readFileSync(pad);
    fs.writeFileSync(pad, prive);
    assert.throws(() => trust.anchors(root), /ongeldig: /, path.basename(pad));
    fs.writeFileSync(pad, was);
  }
  assert.equal(trust.anchors(root).BUILD.hybride, true);
  assert.ok(keys.BUILD.pq);
});

test('twee rollen delen nooit een tweede sleutel', t => {
  const { root, keys } = opstelling(t);
  for (let i = 0; i < NAMEN.length; i++) for (let j = i + 1; j < NAMEN.length; j++) {
    for (const naam of NAMEN) fs.writeFileSync(tweede(root, naam), keys[naam].pq.publiek);
    fs.copyFileSync(tweede(root, NAMEN[i]), tweede(root, NAMEN[j]));
    assert.throws(() => trust.anchors(root), /verschillende ML-DSA-87-sleutels/, NAMEN[i] + ' en ' + NAMEN[j]);
  }
});

test('wie de losse Ed25519-sleutel uit een hybride anker haalt, krijgt een fout en geen halve controle', t => {
  const { root } = opstelling(t, ['BUILD']);
  const ankers = trust.anchors(root);
  for (const veld of ['key', 'bytes', 'der']) {
    assert.throws(() => ankers.BUILD[veld], /twee ankers/, veld);
    assert.ok(ankers.EVIDENCE[veld], 'de rol zonder tweede anker houdt ' + veld);
  }
  assert.notEqual(ankers.BUILD.sha256, ankers.EVIDENCE.sha256);
  assert.deepEqual(ankers.BUILD.vingerafdrukken.map(v => v.algoritme), ['ed25519', 'ml-dsa-87']);
  assert.doesNotThrow(() => JSON.stringify(ankers.BUILD.vingerafdrukken));
});

test('tekenen vraagt beide secrets van deze rol; een helft tekent niet stil klassiek', t => {
  const { root, keys } = opstelling(t);
  const env = geheimen(keys, 'EVIDENCE'), rol = trust.ROLES.EVIDENCE, tweedeNaam = rol.hybride.secret;
  for (const naam of [rol.secret, tweedeNaam]) {
    assert.throws(() => trust.authorizedPrivate(root, 'EVIDENCE', { ...env, [naam]:'' }), e => e.message === naam + ' ontbreekt.', naam);
  }
  if (!sleutels(root, keys, 'EVIDENCE')) return;
  const vreemd = geheimen(keys, 'PROMOTION');
  assert.throws(() => trust.authorizedPrivate(root, 'EVIDENCE', { ...env, [rol.secret]:vreemd[trust.ROLES.PROMOTION.secret] }),
    /^Error: RTG_EVIDENCE_SIGN_KEY hoort niet bij het vaste vertrouwensanker/);
  assert.throws(() => trust.authorizedPrivate(root, 'EVIDENCE', { ...env, [tweedeNaam]:vreemd[trust.ROLES.PROMOTION.hybride.secret] }),
    /^Error: RTG_EVIDENCE_SIGN_KEY_PQ hoort niet bij het vaste vertrouwensanker/);
  assert.throws(() => trust.authorizedPrivate(root, 'EVIDENCE', { [rol.secret]:env[tweedeNaam], [tweedeNaam]:env[rol.secret] }), /geen geldige private/);
  // De Ed25519-sleutel van een hybride rol mag niet los tekenen en dan doorgaan voor de rol.
  assert.equal(trust.verify('EVIDENCE', STUK, trust.sign('EVIDENCE', STUK, keys.EVIDENCE.privateKey), trust.anchors(root).EVIDENCE), false);
});
