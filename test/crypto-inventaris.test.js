'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { scanJs, scanRust, inventariseer } = require('../scripts/lib/crypto-inventaris');

function wereld(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-crypto-bron-'));
  for (const p of ['server', 'scripts', 'motor/src', 'public']) fs.mkdirSync(path.join(dir, p), { recursive: true });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('inventaris leest calls en algoritmelabels zonder comments, secrets of vrije invoer te exporteren', () => {
  const bron = "// crypto.createCipheriv('aes-128-gcm', secret, iv)\n" +
    "const secret = 'GEHEIM-NIET-UITVOEREN';\n" +
    "crypto.createCipheriv('aes-256-gcm', secret, iv);\n" +
    "crypto.createCipheriv(process.env.ALG, secret, iv);\n" +
    "crypto.sign(null, data, key);";
  const r = scanJs(bron);
  assert.ok(r.some(x => x.algoritme === 'AES-256-GCM' && x.lijn === 3));
  assert.ok(!r.some(x => x.algoritme === 'AES-128-GCM'));
  assert.equal(r.filter(x => x.soort === 'aanroepkandidaat' && x.algoritme === null).length, 2);
  assert.ok(!JSON.stringify(r).includes('GEHEIM-NIET-UITVOEREN'));
  assert.ok(!JSON.stringify(r).includes('process.env'));
});

test('computed call, destructuring en templates blijven kandidaten zonder binding te verzinnen', () => {
  const r = scanJs("const {createHash}=require('node:crypto'); createHash('sha256'); c['createHmac']('sha512',k); const s=`${c.createHash('md5')}`;");
  assert.equal(r.filter(x => x.soort === 'aanroepkandidaat').length, 3);
  assert.ok(r.filter(x => x.operatie).every(x => x.binding === 'niet_opgelost'));
  assert.ok(r.some(x => x.algoritme === 'MD5'));
});

test('bekend-foute bron laat de inventaris aantoonbaar onvolledig worden', t => {
  const root = wereld(t), file = path.join(root, 'server/voorbeeld.js');
  fs.writeFileSync(file, "crypto.createHash('sha256');");
  const voor = inventariseer(root);
  assert.equal(voor.bronScanCompleet, true);
  fs.writeFileSync(file, "crypto.createHash('sha256'); /* niet gesloten");
  const na = inventariseer(root);
  assert.equal(na.bronScanCompleet, false);
  assert.equal(na.problemen[0].reden, 'niet_ontleed');
  assert.notEqual(voor.bronSha256, na.bronSha256);
});

test('stabiele bronbinding wijzigt ook wanneer een bestand zonder crypto wijzigt', t => {
  const root = wereld(t), file = path.join(root, 'server/gewone.js');
  fs.writeFileSync(file, 'const waarde=1;');
  const voor = inventariseer(root);
  assert.deepEqual(voor, inventariseer(root));
  assert.equal(voor.cryptografischeDekkingBewezen, false);
  fs.writeFileSync(file, 'const waarde=2;');
  assert.notEqual(voor.bronSha256, inventariseer(root).bronSha256);
});

test('geen bron, ontbrekende map en symlink geven geen geslaagde scan; data blijft buiten bereik', t => {
  const root = wereld(t);
  assert.equal(inventariseer(root).bronScanCompleet, false);
  fs.writeFileSync(path.join(root, 'server/goed.js'), 'const x=1;');
  fs.mkdirSync(path.join(root, 'server/data'));
  fs.writeFileSync(path.join(root, 'server/data/geheim.js'), "const x='SECRET';");
  fs.symlinkSync(path.join(root, 'server/data/geheim.js'), path.join(root, 'server/link.js'));
  const r = inventariseer(root);
  assert.equal(r.bronScanCompleet, false);
  assert.ok(r.problemen.some(x => x.reden === 'symlink_niet_gevolgd'));
  assert.ok(!r.bronnen.some(x => x.bestand.includes('/data/')));
  assert.ok(!JSON.stringify(r).includes('SECRET'));
  fs.rmdirSync(path.join(root, 'scripts'));
  assert.ok(inventariseer(root).problemen.some(x => x.bestand === 'scripts'));
});

test('native cryptografie blijft zichtbaar met expliciete beperking van de meetwijze', () => {
  const r = scanRust('// XChaCha20-Poly1305 eigen implementatie');
  assert.ok(r.some(x => x.algoritme === 'XChaCha20-Poly1305'));
  assert.ok(r.every(x => x.soort === 'native_tekstkandidaat'));
  assert.equal(r.length, 1, 'XChaCha mag niet ook als losse ChaCha worden geteld');
});

test('een symlink in een bovenliggende map kan de bronwortel niet verlaten', t => {
  const root = wereld(t), buiten = wereld(t);
  fs.writeFileSync(path.join(buiten, 'motor/src/prive.rs'), '// Ed25519');
  fs.rmdirSync(path.join(root, 'motor/src'));
  fs.rmdirSync(path.join(root, 'motor'));
  fs.symlinkSync(path.join(buiten, 'motor'), path.join(root, 'motor'));
  const r = inventariseer(root);
  assert.ok(r.problemen.some(x => x.reden === 'buiten_bronwortel'));
  assert.equal(r.bronnen.length, 0);
});

test('algoritmen in meetgereedschap bewijzen geen runtime-adoptie', t => {
  const root = wereld(t);
  fs.writeFileSync(path.join(root, 'scripts/woorden.js'), "const label='ml-kem-768';");
  const r = inventariseer(root);
  assert.equal(r.algoritmeTreffersPerBroncategorie.gereedschap['ML-KEM-768'], 1);
  assert.equal(r.algoritmeTreffersPerBroncategorie.server['ML-KEM-768'], undefined);
});

test('read-only inventaris mag releasevlaggen niet stilzwijgend overslaan', () => {
  const r = spawnSync(process.execPath, ['scripts/imageherkomst.js', '--crypto-inventaris', '--binden'],
    { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /uitsluitend lezen/);
  assert.equal(r.stdout, '');
});

test('browsercrypto wordt afzonderlijk gevonden zonder sleutellengte of runtimegebruik te verzinnen', t => {
  const root = wereld(t);
  fs.writeFileSync(path.join(root, 'public/client.js'),
    "crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},key,bytes); crypto.subtle.digest('SHA-256',bytes);");
  const r = inventariseer(root);
  assert.equal(r.bronScanCompleet, true);
  const b = r.bronnen.find(x => x.bestand === 'public/client.js');
  assert.equal(b.categorie, 'browser');
  assert.equal(b.treffers.filter(x => x.soort === 'aanroepkandidaat').length, 2);
  assert.equal(r.algoritmeTreffersPerBroncategorie.browser['AES-GCM (sleutellengte niet bepaald)'], 1);
  assert.equal(r.algoritmeTreffersPerBroncategorie.server['AES-256-GCM'], undefined);
  assert.equal(r.cryptografischeDekkingBewezen, false);
});

test('canonieke bundeldelen worden uitsluitend via een bytegelijke bundel ontleed', t => {
  const root = wereld(t), map = path.join(root, 'public/shared/qr');
  fs.mkdirSync(map, { recursive: true });
  const delen = ['(function(){', "crypto.subtle.digest('SHA-256',bytes);})();"];
  delen.forEach((bron, i) => fs.writeFileSync(path.join(map, `qr-0${i + 1}.js`), bron));
  const eigenaar = path.join(root, 'public/shared/qr.js');
  fs.writeFileSync(eigenaar, delen.join(''));
  const goed = inventariseer(root);
  assert.equal(goed.bronScanCompleet, true);
  assert.equal(goed.bronnen.filter(b => b.ontleedVia === 'public/shared/qr.js').length, 2);
  assert.equal(goed.algoritmeTreffersPerBroncategorie.browser['SHA-256'], 2);
  fs.writeFileSync(eigenaar, delen.join('') + '\n');
  const scheef = inventariseer(root);
  assert.equal(scheef.bronScanCompleet, false);
  assert.ok(scheef.problemen.some(p => p.reden === 'bundel_wijkt_af'));
  assert.notEqual(scheef.bronSha256, goed.bronSha256);
  fs.unlinkSync(eigenaar);
  assert.ok(inventariseer(root).problemen.some(p => p.reden === 'bundelbron_ontbreekt'));
  fs.writeFileSync(eigenaar, 'const alleenBundel=1;');
  delen.forEach((_, i) => fs.unlinkSync(path.join(map, `qr-0${i + 1}.js`)));
  assert.ok(inventariseer(root).problemen.some(p => p.reden === 'bundelbron_ontbreekt'));
});
