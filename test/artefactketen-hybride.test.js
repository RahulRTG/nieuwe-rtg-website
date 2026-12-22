'use strict';
/* De artefactketen onder twee ankers per rol (scripts/lib/artefactketen.js). De
   gewone toetsen staan in artefactketen.test.js; hier staat wat er verandert zodra
   een rol zijn ML-DSA-87-anker krijgt: de oude keten is geschiedenis, en in de
   nieuwe telt geen record met een halve handtekening.

   Een Node die geen ML-DSA tekent kan niets toevoegen; dan is dat de uitslag. */
const test = require('node:test');
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const trust = require('../server/config/release-trust');
const k = require('../scripts/lib/artefactketen');
const zelfproef = require('../scripts/lib/artefactketen-zelfproef');
const { wortel, tweedeAnkers, COMMIT, dig, bouw, test_ } = require('./lib/artefact-fixture');
const { KAN_TEKENEN, isRuntimeWeigering } = require('./lib/hybride-sleutels');

const pad = w => path.join(w.root, k.REL);
const zet = (w, soort, velden, extra) => k.voegToe(w.root, soort, velden, { env:w.env, ...extra });
function cyclus(w, c, imageId = dig('1')) {
  const g = zet(w, 'gebouwd', bouw(c, { imageId })), t = zet(w, 'getest', test_(g));
  return zet(w, 'gepromoveerd', { commit:COMMIT, digest:g.velden.digest, backupDigest:g.velden.backupDigest, imageId, backupImageId:dig('2'),
    omgeving:'productie', besluit:'CAB-1', goedgekeurdDoor:'authority', testRecord:t.hash });
}
/* Kan deze Node niet tekenen, dan weigert hij het eerste record en ligt er niets. */
function weigert(w) {
  if (KAN_TEKENEN) return false;
  assert.throws(() => zet(w, 'gebouwd', bouw('a')), isRuntimeWeigering);
  assert.equal(fs.existsSync(pad(w)), false);
  return true;
}
const bytes = r => Buffer.from(k.kanoniek({ nr:r.nr, soort:r.soort, tijd:r.tijd, vorige:r.vorige, velden:r.velden }));
const keur = (w, records) => k.controleer({ formaat:k.FORMAAT, records }, trust.anchors(w.root));

test('de volledige keten met twee handtekeningen per record: bouwen, testen, promoveren, terugdraaien', t => {
  const w = wortel(t, { hybride:true });
  if (weigert(w)) return;
  const pa = cyclus(w, 'a'); cyclus(w, 'c', dig('3'));
  zet(w, 'terugdraai', { vanDigest:dig('c'), naarDigest:dig('a'), naarBackupDigest:dig('b'), naarImageId:dig('1'), naarBackupImageId:dig('2'),
    omgeving:'productie', besluit:'CAB-2', goedgekeurdDoor:'authority', doelRecord:pa.hash });
  const keten = k.geverifieerd(w.root);
  assert.equal(keten.records.length, 7);
  for (const r of keten.records) assert.match(r.handtekening, /^v2\./);
  assert.equal(k.rollbackDoel(keten, { naarDigest:dig('a'), omgeving:'productie' }).imageId, dig('1'));
});

test('een tweede anker maakt van de lopende keten een dossier: niets verifieert en er komt niets bij', t => {
  const w = wortel(t);
  cyclus(w, 'a');
  const voor = fs.readFileSync(pad(w));
  assert.equal(k.geverifieerd(w.root).records.length, 3);
  tweedeAnkers(w, ['BUILD']);
  const oud = e => e.code === 'KETEN_ONGELDIG' && /record 1: handtekening is niet van de rol BUILD \(alleen Ed25519; sinds zijn tweede anker/.test(e.message);
  assert.throws(() => k.geverifieerd(w.root), oud);
  assert.throws(() => zet(w, 'gebouwd', bouw('c')), oud);
  assert.deepEqual(fs.readFileSync(pad(w)), voor, 'het oude dossier is niet aangeraakt');
  // De rol zonder tweede anker houdt zijn eigen, klassieke handtekening.
  assert.doesNotMatch(k.controleer(JSON.parse(voor), trust.anchors(w.root)).fouten.join(), /rol PROMOTION/);
  fs.renameSync(pad(w), path.join(w.root, 'dossier.json'));
  if (weigert(w)) return;
  cyclus(w, 'c');
  assert.equal(k.geverifieerd(w.root).records.length, 3, 'de volgende kandidaat begint een nieuwe keten');
});

test('in een hybride keten telt geen record met een helft, een vreemde rol of een nagemaakte helft', t => {
  const w = wortel(t, { hybride:true });
  if (weigert(w)) return;
  cyclus(w, 'a');
  const echt = k.geverifieerd(w.root).records;
  const met = (naam, i, maak) => {
    const r = { ...echt[i], handtekening:maak(echt[i]) }; r.hash = k.recordHash(r);
    const u = keur(w, [...echt.slice(0, i), r]);
    assert.equal(u.ok, false, naam);
    assert.equal(u.fouten.length, 1, naam + ': ' + u.fouten.join('; '));
    assert.match(u.fouten[0], /handtekening is niet van de rol/, naam);
  };
  assert.equal(keur(w, echt).ok, true);
  const helft = (r, n) => r.handtekening.split('.')[n], ander = w2 => trust.authorizedPrivate(w2.root, 'BUILD', w2.env);
  met('alleen de echte Ed25519-sleutel, het oude domein', 1, r => trust.sign('BUILD', bytes(r), w.sleutels.BUILD));
  met('de Ed25519-helft van een ander record', 1, r => ['v2', helft(echt[0], 1), helft(r, 2)].join('.'));
  met('de ML-DSA-helft van een ander record', 1, r => ['v2', helft(r, 1), helft(echt[0], 2)].join('.'));
  met('de bouwrol onder een promotie', 2, r => trust.sign('BUILD', bytes(r), ander(w)));
  met('een ander paar', 1, r => trust.sign('BUILD', bytes(r), ander(wortel(t, { hybride:true }))));
});

test('zonder een van de vier geheimen komt er geen record, ook geen klassiek', t => {
  const w = wortel(t, { hybride:true });
  for (const weg of ['RTG_RELEASE_SIGN_KEY', 'RTG_RELEASE_SIGN_KEY_PQ'])
    assert.throws(() => k.voegToe(w.root, 'gebouwd', bouw('a'), { env:{ ...w.env, [weg]:'' } }), new RegExp('^Error: ' + weg + ' ontbreekt'));
  assert.equal(fs.existsSync(pad(w)), false);
});

test('een keten die te groot wordt om terug te lezen, wordt niet geschreven', t => {
  const w = wortel(t);
  zet(w, 'gebouwd', bouw('a'));
  const voor = fs.readFileSync(pad(w));
  assert.throws(() => zet(w, 'gebouwd', bouw('c'), { max:voor.length + 100 }), e => e.code === 'KETEN_VOL');
  assert.deepEqual(fs.readFileSync(pad(w)), voor);
  assert.deepEqual(fs.readdirSync(path.dirname(pad(w))), [path.basename(k.REL)], 'geen half bestand achtergelaten');
  zet(w, 'gebouwd', bouw('c'));
  assert.equal(k.geverifieerd(w.root).records.length, 2);
});

test('de zelfproef probeert ook de hybride aanvallen, of zegt dat hij dat niet kan', () => {
  const cli = cp.spawnSync(process.execPath, [path.join(__dirname, '../scripts/artefactketen.js'), 'zelfproef'], { encoding:'utf8' });
  assert.equal(cli.status, 0, cli.stdout + cli.stderr);
  if (!KAN_TEKENEN) return assert.match(cli.stdout, /NIET geprobeerd met ML-DSA-87: deze Node .* tekent dat niet/);
  assert.match(cli.stdout, /\(Ed25519; Ed25519 en ML-DSA-87\)$/m);
  assert.deepEqual(zelfproef.proef({ hybride:true }), { ok:true, faal:[] });
  /* Een verificateur die met een halve handtekening genoegen neemt, moet de proef
     laten zakken. trust.beoordeel wordt hier alleen verzwakt, de aanval is echt. */
  const echt = trust.beoordeel;
  try {
    trust.beoordeel = (rol, stuk, sig, anker) => { const u = echt(rol, stuk, sig, anker); return u.ok ? u : { ok:!String(sig).startsWith('v2.') && String(sig).length === 88 && !/^AQEB/.test(sig), uitleg:'' }; };
    assert.deepEqual(zelfproef.proef({ hybride:true }).faal, ['alleen de Ed25519-sleutel van de rol: keten bleef geldig']);
  } finally { trust.beoordeel = echt; }
});
