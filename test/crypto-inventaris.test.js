/* DE CRYPTO-INVENTARIS ALS LEZER (scripts/lib/crypto-inventaris.js en de drie
   bestanden ernaast): hij vindt elke vorm die hij kent, en niet wat er alleen op
   lijkt. Wat een treffer betekent en welke fase hij heeft, toetst
   test/cryptografie.test.js.

   Een inventaris die iets mist, meldt dat niet uit zichzelf: hij is dan gewoon
   groen. Daarom staat naast elke vorm die gevonden moet worden ook een vorm die
   dat juist niet mag, en worden de OID's en de back-upenvelop aan het echte
   gelegd: sleutels die deze runtime maakt, en de scripts die werkelijk draaien.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2), op een
   kopie van de boom:
   - een open quote gooit geen fout meer            -> 'een shellscript met een quote die nooit sluit'
   - een parsefout telt als gelezen                 -> 'bekend-foute bron' en 'een quote die nooit sluit'
   - de eigen woordenlijst telt mee, of verbergt
     juist ook aanroepen                            -> 'de woordenlijst van de inventaris telt zichzelf niet'
   - voorfilter zonder protocolnamen, zonder
     algoritmenamen of zonder veldnamen, en juist
     een dat elk woord in commentaar doorlaat       -> 'het voorfilter laat elke schrijfwijze door'
   - een parameter telt als vaste sleutel, of
     promisify verbergt een aanroep                 -> 'het sleuteltype wordt nooit geraden'
   - een eigen functie `sign` telt als crypto       -> 'alleen een aanroep op crypto is cryptografie'
   - EC en rsa tellen overal                        -> 'EC en rsa tellen alleen op een plek over sleutels'
   - een half herkende lijst telt toch              -> 'een lijst telt als al zijn leden, of als geen'
   - een veldnaam telt niet, of een uitgepakt veld
     telt mee                                       -> 'een tabel met JOSE-namen als veld telt'
   - git dat ophaalt telt niet, of elke git-opdracht
     telt                                           -> 'git dat iets ophaalt is een eindpunt'
   - ingelezen scripts of heredocs overgeslagen, of
     een openssl-bewerking zonder type telt niet    -> 'shell: vlaggen, vervolgregels, ...'
   - -keyopt niet gelezen (de RSA-OAEP-helft)       -> 'de back-upscripts tonen beide helften'
   - andere programma's tellen niet, of tellen ook
     als gewoon woord                               -> "andere programma's die tekenen, versleutelen"
   - scripts met dezelfde naam verdringen elkaar    -> 'twee scripts met dezelfde naam'
   - een taal die niet gelezen wordt telt als nul   -> 'een programma zonder extensie wordt gelezen'
   - fetch als waarde telt niet                     -> 'een sleuteluitwisseling van TLS, WebRTC, ...'
   - een sleutel zegt niet welk algoritme hij is    -> 'een vastgepinde publieke sleutel'
   - niet opgelost wordt niet geteld                -> 'totalen per klasse' */
'use strict';
const test = require('node:test');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { scanJs, scanRust, scanHtml, scanYaml, scanSleutel, kanTreffen, LABELTABELLEN,
  inventariseer } = require('../scripts/lib/crypto-inventaris');
const { AANROEPEN } = require('../scripts/lib/crypto-scanjs');
const { scanTekst, constantenVan, PROGRAMMAS } = require('../scripts/lib/crypto-scantekst');
const labels = require('../scripts/lib/cryptolabels');

const ROOT = path.join(__dirname, '..');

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
    { cwd: ROOT, encoding: 'utf8' });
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

/* ------------------------------------------------------- woorden en klassen */

const namen = (r, soort) => [...new Set(r.filter(t => t.algoritme && (!soort || t.soort === soort)).map(t => t.algoritme))].sort();

test('elke naam die een migratie gebruikt heeft een klasse', () => {
  const verwacht = {
    kwantumkwetsbaar: ['rsa', 'RSA-OAEP', 'ec', 'ecdsa', 'ecdh', 'prime256v1', 'P-256', 'secp384r1', 'ed25519', 'ed448', 'x25519',
      'x448', 'ES256', 'RS256', 'PS256', 'EdDSA', 'dh', 'ECDHE-RSA-AES256-GCM-SHA384', 'AES256-GCM-SHA384', '1.2.840.10045.4.3.2'],
    'post-kwantum': ['ml-kem-512', 'ml-kem-768', 'ML-KEM-1024', 'ml-dsa-44', 'ml-dsa-65', 'mldsa87', 'slh-dsa-sha2-128s',
      'SLH-DSA-SHAKE-256f', '2.16.840.1.101.3.4.3.19'],
    hybride: ['X25519MLKEM768', 'SecP256r1MLKEM768', 'SecP384r1MLKEM1024'],
    symmetrisch: ['aes-256-gcm', 'A256GCM', 'chacha20-poly1305', 'hmac', 'hkdf', 'scrypt', 'HS256', 'TLS_AES_256_GCM_SHA384'],
    hash: ['sha256', 'SHA-384', 'sha3-256', 'shake256', 'blake2b512'],
    verouderd: ['md5', 'sha1', 'SHA-1', 'des', 'des-ede3-cbc', '3des', 'rc4', 'RSA-SHA1', '1.2.840.113549.1.1.5']
  };
  assert.deepEqual(Object.keys(verwacht).sort(), Object.keys(labels.KLASSEN).sort());
  for (const [klasse, lijst] of Object.entries(verwacht)) for (const naam of lijst)
    assert.equal(labels.klasseVan(labels.labelVan(naam)), klasse, naam);
  for (const w of labels.schrijfwijzen()) assert.ok(labels.klasseVan(labels.labelVan(w)) in labels.KLASSEN, w + ' heeft geen klasse');
  for (const niets of ['', 'EG', 'sha', 'rsa-achtig', 'aes', 'ed2551', 'x25519mlkem', 'P-25', 'DEFAULT', null, 7]) assert.equal(labels.labelVan(niets), null);
});

test('een lijst telt als al zijn leden, of als geen', () => {
  assert.deepEqual(labels.labelsIn('X25519MLKEM768:SecP384r1MLKEM1024/X25519:?prime256v1'), ['X25519MLKEM768', 'SecP384r1MLKEM1024', 'X25519', 'P-256']);
  assert.deepEqual(labels.labelsIn('Ed25519+ML-DSA-87'), ['Ed25519', 'ML-DSA-87']);
  assert.deepEqual(labels.labelsIn('*X25519MLKEM768:DEFAULT'), ['X25519MLKEM768']);
  assert.deepEqual(labels.labelsIn('sha256: klopt'), []);
  assert.deepEqual(labels.labelsIn('SHA-512/256'), ['SHA-512/256'], 'dit is een hash en geen lijst van twee');
});

/* Het voorfilter slaat een bestand over zonder het te ontleden. Laat het een
   naam vallen, dan verdwijnt dat gebruik geruisloos. */
test('het voorfilter laat elke schrijfwijze, elke aanroep en elk protocol door', () => {
  for (const w of labels.schrijfwijzen()) for (const vorm of [w, w.toUpperCase()])
    assert.ok(kanTreffen("doe('" + vorm + "')", 'browser'), vorm);
  // Zonder quotes telt een naam alleen als veld van een tabel, en alleen de namen waar een migratie over gaat.
  for (const w of labels.schrijfwijzen().filter(x => /^[a-z]\w*$/.test(x))) for (const naam of [w, w.toUpperCase()]) {
    const bron = '({ ' + naam + ' : 1 })', telt = scanJs(bron).length > 0;
    assert.ok(!telt || kanTreffen(bron, 'browser'), bron);
    assert.equal(telt, !['hash', 'symmetrisch'].includes(labels.klasseVan(labels.labelVan(w))) && !labels.dubbelzinnig(w), bron);
  }
  for (const a of AANROEPEN) assert.ok(kanTreffen('k.' + a + '(x)', 'browser'), a);
  for (const bron of ["require('node:tls')", "require('https')", 'new RTCPeerConnection(c)', 'navigator.credentials.get(o)',
    'reg.pushManager.subscribe(o)', '({ alg: -7 })', "({ 'alg': -257 })", 'e.RTG_TLS_BELEID', "({ ecdhCurve: g })", 'tls.DEFAULT_MIN_VERSION = v',
    "'ECDHE-RSA-AES128-GCM-SHA256'", "'AES128-SHA'", "fetch('https://voorbeeld.invalid')", "x('openssl genrsa 2048')",
    // Een lijst, met een merkteken voor het eerste lid, en de naam in een XML-handtekening.
    "'?X25519MLKEM768:X25519'", '`*X25519/P-256`', "' : RSA-SHA256'", "'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256'",
    // Verbindingen en programma's zonder een woord over cryptografie.
    "new WebSocket('wss://voorbeeld.invalid')", "new EventSource(`https://voorbeeld.invalid/${pad}`)",
    ...PROGRAMMAS.filter(p => p !== 'openssl' && p !== 'rsync').map(p => "spawnSync('" + p + "', ['x'])"), "execSync('ssh-keygen -t rsa -f k')"]) {
    assert.ok(kanTreffen(bron, 'browser'), bron);
    assert.ok(scanJs(bron).length, 'het voorbeeld is zelf een treffer: ' + bron);
  }
  assert.ok(!kanTreffen("fetch('/api/mij').then(toon)", 'browser'), 'de eigen voordeur staat al bij de server');
  assert.ok(kanTreffen('fetch(adres)', 'server'));
  assert.ok(!kanTreffen('const a = 1; // gewone code', 'server'));
  assert.ok(!kanTreffen("// de HMAC onder het pakket, met SHA-256\nconst a = b;", 'server'), 'een woord in commentaar kost geen ontleding');
});

/* ---------------------------------------------------- herkomst en sleuteltype */

test('een tabel met JOSE-namen als veld telt; het uitpakken ervan en een veld dat sha256 heet niet', () => {
  const r = scanJs(`const ALG = {
      RS256: { hash: 'sha256' },
      ES384: { hash: 'sha384' }, sha256: x, rsa: y };
    const { ES512 } = ALG, { PS256: p } = ALG; doe({ ES256 });`).filter(t => t.algoritme && !/^SHA/.test(t.algoritme));
  assert.deepEqual(r.map(t => [t.lijn, t.soort, t.algoritme]), [[2, 'algoritmeverwijzing', 'RS256'], [3, 'algoritmeverwijzing', 'ES384']]);
});

test('alleen een aanroep op crypto is cryptografie; een eigen functie die sign heet niet', () => {
  const r = scanJs(`const { sign: teken, createHash } = require('node:crypto'); const { subtle } = globalThis.crypto;
    const tokens = require('./tokens');
    teken(null, a, b); tokens.sign(uid); subtle.sign('Ed25519', k, a); createHash('sha256').update(a).digest('hex');
    function verify(x) { return x; } verify(1);`).filter(t => t.operatie);
  const bij = (op, i = 0) => r.filter(t => t.operatie === op)[i];
  assert.equal(bij('sign').herkomst, 'node:crypto');
  assert.equal(bij('sign').sleutel, 'asymmetrisch');
  assert.equal(bij('sign', 1).herkomst, 'onbekend');
  assert.equal(bij('sign', 1).sleutel, undefined, 'een token tekenen met tokens.js is geen asymmetrische aanroep');
  assert.equal(bij('sign', 2).herkomst, 'webcrypto');
  assert.deepEqual(bij('sign', 2).opgelost, ['Ed25519']);
  assert.equal(bij('digest').sleutel, undefined, 'digest() op een lopende hash is geen tweede bewerking');
  assert.equal(bij('verify').sleutel, undefined);
});

test('het sleuteltype komt uit dezelfde of de makende aanroep en wordt nooit geraden', () => {
  const type = bron => scanJs("const crypto = require('node:crypto');\n" + bron).filter(t => t.sleutel === 'asymmetrisch').pop();
  const opgelost = bron => type(bron).opgelost;
  assert.deepEqual(opgelost("const { privateKey } = crypto.generateKeyPairSync('ed25519'); crypto.sign(null, d, privateKey);"), ['Ed25519']);
  assert.deepEqual(opgelost("const kp = crypto.generateKeyPairSync('ml-dsa-87'); crypto.verify(null, d, kp.publicKey, s);"), ['ML-DSA-87']);
  assert.deepEqual(opgelost("const t = x ? 'rsa' : 'ec'; crypto.generateKeyPairSync(t, o);"), ['RSA', 'EC']);
  assert.deepEqual(opgelost("crypto.verify('sha256', d, crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x, y }, format: 'jwk' }), s);"), ['P-256']);
  assert.deepEqual(opgelost("crypto.sign('sha256', d, { key, dsaEncoding: 'ieee-p1363' });"), ['ECDSA']);
  assert.deepEqual(opgelost("crypto.createSign('RSA-SHA256');"), ['RSA-SHA256']);
  assert.deepEqual(opgelost("crypto.publicEncrypt({ key }, d);"), ['RSA']);
  assert.deepEqual(opgelost("crypto.createECDH('prime256v1');"), ['ECDH']);
  assert.deepEqual(opgelost("const maak = util.promisify(crypto.generateKeyPair); maak('rsa', o);"), ['RSA']);
  assert.deepEqual(opgelost("async function f() { const { privateKey } = await promisify(crypto.generateKeyPair)('ed25519'); crypto.sign(null, d, privateKey); }"), ['Ed25519']);
  // Niet te zien, dus niet opgelost: een sleutel van buiten, een parameter, een naam die later iets anders krijgt.
  assert.equal(opgelost("crypto.sign(null, d, sleutel);"), null);
  assert.equal(opgelost("crypto.sign('sha256', d, sleutel);"), null, 'een hash zegt niets over het sleuteltype');
  assert.equal(opgelost("const k = crypto.generateKeyPairSync('ed25519').privateKey; function teken(k) { return crypto.sign(null, d, k); }"), null);
  assert.equal(opgelost("let k = crypto.generateKeyPairSync('ed25519').privateKey; k = lees(); crypto.sign(null, d, k);"), null);
  assert.equal(opgelost("crypto.encapsulate(sleutel);"), null);
  assert.equal(opgelost("crypto.generatePrimeSync(2048);"), null, 'een priemgetal zegt niet waar het voor is');
  assert.equal(opgelost("crypto.diffieHellman({ privateKey, publicKey });"), null);
});

test('EC en rsa tellen alleen op een plek die over sleutels gaat', () => {
  const tel = bron => scanJs(bron).filter(t => t.algoritme && t.soort !== 'dubbelzinnig').length;
  for (const bron of ["({ kty: 'EC' })", "k.asymmetricKeyType === 'rsa'", "crypto.generateKeyPairSync('ec', o)", "const soort = o.type || 'rsa';"])
    assert.ok(tel(bron), bron);
  for (const bron of ["const landen = ['EC', 'NL'];", "({ land: 'EC' })", "proef('rsa')", "zin.includes('des')"]) {
    assert.equal(tel(bron), 0, bron);
    assert.equal(scanJs(bron).filter(t => t.soort === 'dubbelzinnig').length, 1, bron + ' blijft wel zichtbaar');
  }
});

test('COSE-nummers van een passkeylijst krijgen hun algoritme', () => {
  assert.deepEqual(namen(scanJs("const p = [{ type: 'public-key', alg: -7 }, { alg: -257 }, { alg: -8 }, { alg: -49 }];")), ['ES256', 'EdDSA', 'ML-DSA-65', 'RS256']);
  assert.deepEqual(scanJs('({ alg: 7, x: -7 })'), []);
});

/* ------------------------------------------------------------- eindpunten */

test('een sleuteluitwisseling van TLS, WebRTC, WebAuthn en Web Push is zichtbaar zonder algoritmenaam', () => {
  const punten = bron => scanJs(bron).filter(t => t.soort === 'eindpunt').map(t => t.protocol + (t.doel ? ' ' + t.doel : ''));
  assert.deepEqual(punten("const https = require('node:https'); https.createServer(o); https.request(u);"), ['TLS-server', 'TLS-client']);
  assert.deepEqual(punten("const m = veilig ? require('https') : require('http');\nm.request(u);"), ['TLS-client']);
  assert.deepEqual(punten("const { connect } = require('tls');\nconnect(o);"), ['TLS-client']);
  assert.deepEqual(punten("const tls = require('tls');\nnew tls.TLSSocket(s, Object.assign({ isServer: true }, o));"), ['TLS-server']);
  assert.deepEqual(punten("const tls = require('tls');\nnew tls.TLSSocket(s, o);"), ['TLS-client']);
  assert.deepEqual(punten("module.exports = require('node:tls');"), ['TLS (rol niet opgelost)'], 'een geladen TLS-module verdwijnt niet');
  assert.deepEqual(punten("const http = require('http'); http.createServer(o); http.request(u);"), []);
  assert.deepEqual(punten("fetch('https://a.invalid/x')"), ['TLS-client https']);
  assert.deepEqual(punten("fetch('http://127.0.0.1:1')"), []);
  assert.deepEqual(punten("const haal = eigen || globalThis.fetch;"), ['TLS-client niet_opgelost'], 'fetch als waarde belt ook naar buiten');
  assert.deepEqual(punten("new WebSocket('wss://a.invalid/x')"), ['TLS-client https']);
  assert.deepEqual(punten("new globalThis.EventSource(`https://a.invalid/${x}`)"), ['TLS-client https']);
  assert.deepEqual(punten("new EventSource('/api/stroom')"), []);
  assert.deepEqual(punten("const p = new RTCPeerConnection(c);"), ['WebRTC']);
  assert.deepEqual(punten("window.RTCPeerConnection = function () { throw 1; };"), [], 'uitzetten is geen gebruik');
  assert.deepEqual(punten("navigator.credentials.create({ publicKey: o })"), ['WebAuthn']);
  assert.deepEqual(punten("r.pushManager.subscribe(o)"), ['Web Push']);
});

test('een TLS-instelling gaat mee als vaste waarde en anders zonder waarde', () => {
  const inst = bron => scanJs(bron).filter(t => t.soort === 'instelling').map(t => t.instelling + '=' + t.waarde);
  assert.deepEqual(inst("({ minVersion: 'TLSv1.2', ecdhCurve: 'X25519MLKEM768:X25519' })"), ['minVersion=TLSv1.2', 'ecdhCurve=X25519MLKEM768:X25519']);
  assert.deepEqual(namen(scanJs("({ ecdhCurve: 'X25519MLKEM768:X25519' })")), ['X25519', 'X25519MLKEM768']);
  assert.deepEqual(inst("const tls = require('tls'); tls.DEFAULT_MIN_VERSION = 'TLSv1.3'; tls.connect({ minVersion: beleid });"), ['DEFAULT_MIN_VERSION=TLSv1.3', 'minVersion=null']);
  assert.deepEqual(inst("({ minVersion: '0.1.0', groups: leden })"), [], 'een versienummer van een module is geen TLS-instelling');
  assert.ok(!JSON.stringify(scanJs("({ minVersion: 'GEHEIM' })")).includes('GEHEIM'));
});

/* -------------------------------------------------------- shell en gegevens */

test('de back-upscripts tonen beide helften van de envelop en van de handtekening', t => {
  const root = wereld(t), map = path.join(root, 'scripts/docker');
  fs.mkdirSync(map, { recursive: true });
  for (const n of fs.readdirSync(path.join(ROOT, 'scripts/docker')).filter(n => n.endsWith('.sh')))
    fs.copyFileSync(path.join(ROOT, 'scripts/docker', n), path.join(map, n));
  const lees = () => {
    const r = inventariseer(root);
    assert.deepEqual(r.problemen, []);
    return new Map(r.bronnen.map(b => [path.basename(b.bestand), namen(b.treffers)]));
  };
  const envelop = lees().get('backup-envelop.sh');
  for (const l of ['ML-KEM-1024', 'RSA-OAEP', 'AES-256-CTR', 'Ed25519', 'ML-DSA-87', 'SLH-DSA-SHA2-256s'])
    assert.ok(envelop.includes(l), 'backup-envelop.sh toont ' + l + ' niet: ' + envelop);
  // De tegenproef: valt een helft uit het script, dan valt hij uit de inventaris.
  const pad = path.join(map, 'backup-envelop.sh');
  fs.writeFileSync(pad, fs.readFileSync(pad, 'utf8').replace(/ML-KEM-1024/g, 'X'));
  assert.ok(!lees().get('backup-envelop.sh').includes('ML-KEM-1024'));
});

test('shell: vlaggen, vervolgregels, substituties, heredocs en een ingelezen script', t => {
  const van = (bron, constanten) => scanTekst(bron, { constanten });
  assert.deepEqual(namen(van('openssl genpkey -algorithm ML-DSA-87 -out k')), ['ML-DSA-87']);
  assert.deepEqual(namen(van('openssl req -x509 -newkey rsa:3072 \\\n  -sha256 -out c')), ['RSA', 'SHA-256']);
  assert.deepEqual(namen(van('v="$(printf %s "$m" | openssl cms -encrypt -aes256 -keyopt rsa_padding_mode:oaep -keyopt rsa_oaep_md:sha256)"')), ['AES-256-CBC', 'RSA-OAEP', 'SHA-256']);
  assert.deepEqual(namen(van("sh -c 'openssl enc -aes-256-ctr -in a'")), ['AES-256-CTR']);
  assert.deepEqual(namen(van('cat <<EIND\nopenssl genrsa 2048\nEIND\n')), ['RSA']);
  assert.deepEqual(namen(van("ALG='ML-KEM-1024'\nopenssl genpkey -algorithm \"$ALG\"")), ['ML-KEM-1024']);
  assert.deepEqual(van('# openssl genrsa 2048\necho klaar'), [], 'commentaar is geen gebruik');
  assert.deepEqual(van('openssl version; openssl rand -hex 32; openssl pkey -in k'), [], 'lezen en tonen is geen bewerking');
  const open = van('openssl genpkey -algorithm "$1" -out k');
  assert.deepEqual(open.map(t => [t.opdracht, t.algoritme, t.opgelost]), [['openssl genpkey', null, null]], 'een onbekende waarde heet niet opgelost');
  // Elke bewerking met een sleutel telt, ook als nergens staat welk type dat is.
  for (const b of ['pkeyutl -encap', 'pkeyutl -decap', 'pkeyutl -sign', 'pkeyutl -verify', 'pkeyutl -encrypt', 'pkeyutl -decrypt', 'pkeyutl -derive',
    'cms -encrypt', 'cms -decrypt', 'cms -sign', 'cms -verify', 'smime -encrypt', 'smime -decrypt', 'smime -sign', 'smime -verify',
    'dgst -sign', 'dgst -verify', 'req -new', 'req -x509', 'req -newkey', 'x509 -req', 'ca', 'genpkey'])
    assert.deepEqual(van('openssl ' + b + ' "$SLEUTEL" -out f').map(t => [t.sleutel, t.opgelost]), [['asymmetrisch', null]], b);
  assert.equal(van('a\nb \\\nc\nopenssl genrsa 2048')[0].lijn, 4);
  assert.deepEqual(van('openssl s_client -connect a:443 -groups X25519MLKEM768').map(t => t.protocol).filter(Boolean), ['TLS-client']);

  // De naam staat in het ene script, het gebruik in het andere.
  const root = wereld(t);
  fs.writeFileSync(path.join(root, 'scripts/namen.sh'), "PQ_ALG='ML-KEM-1024'\n");
  fs.writeFileSync(path.join(root, 'scripts/doe.sh'), '. "$(dirname "$0")/namen.sh"\nopenssl genpkey -algorithm "$PQ_ALG" -out k\n');
  assert.deepEqual([...constantenVan("PQ_ALG='ML-KEM-1024'")], [['PQ_ALG', new Set(['ML-KEM-1024'])]]);
  assert.deepEqual(namen(inventariseer(root).bronnen.find(b => b.bestand === 'scripts/doe.sh').treffers), ['ML-KEM-1024']);
});

test('een shellscript met een quote die nooit sluit is niet gelezen, en dat staat er', t => {
  const root = wereld(t);
  fs.writeFileSync(path.join(root, 'scripts/stuk.sh'), 'echo "open\nopenssl genrsa 2048\n');
  const r = inventariseer(root);
  assert.equal(r.bronScanCompleet, false);
  assert.deepEqual(r.problemen, [{ bestand: 'scripts/stuk.sh', reden: 'niet_ontleed' }]);
});

test('twee scripts met dezelfde naam worden allebei gelezen, elk met de namen uit het script ernaast', t => {
  const root = wereld(t);
  fs.mkdirSync(path.join(root, 'bin'));
  for (const [map, alg] of [['bin', 'RSA'], ['scripts', 'ML-KEM-1024']]) {
    fs.writeFileSync(path.join(root, map, 'start.sh'), '. /usr/local/bin/namen.sh\nopenssl genpkey -algorithm "$ALG" -out k\n');
    fs.writeFileSync(path.join(root, map, 'namen.sh'), 'ALG=' + alg + '\n');
  }
  const van = p => namen(inventariseer(root).bronnen.find(b => b.bestand === p).treffers);
  assert.deepEqual([van('bin/start.sh'), van('scripts/start.sh')], [['RSA'], ['ML-KEM-1024']]);
});

test('een programma zonder extensie wordt gelezen; een taal die we niet lezen maakt de scan onvolledig', t => {
  const root = wereld(t), zet = (p, inhoud) => fs.writeFileSync(path.join(root, p), inhoud);
  zet('scripts/start', '#!/usr/bin/env bash\nopenssl genrsa 2048\n');
  zet('scripts/los', "#!/usr/bin/env node\nrequire('crypto').createHash('md5');\n");
  zet('server/oud.cjs', "require('crypto').createHash('sha1');\n");
  zet('scripts/LEESMIJ', 'openssl genrsa 2048, maar dit is een tekst\n');
  let r = inventariseer(root);
  assert.deepEqual(r.problemen, []);
  assert.deepEqual(r.bronnen.map(b => b.bestand + ' ' + namen(b.treffers)), ['scripts/los MD5', 'scripts/start RSA', 'server/oud.cjs SHA-1']);
  zet('scripts/teken.py', 'from cryptography.hazmat.primitives.asymmetric import rsa\n');
  zet('scripts/teken', '#!/usr/bin/perl\nuse Crypt::RSA;\n');
  zet('server/nieuw.mjs', "import { sign } from 'node:crypto';\nsign(null, d, k);\n");
  r = inventariseer(root);
  assert.equal(r.bronScanCompleet, false);
  assert.deepEqual(r.problemen.map(p => p.bestand + ' ' + p.reden),
    ['server/nieuw.mjs niet_ontleed', 'scripts/teken taal_niet_gelezen', 'scripts/teken.py taal_niet_gelezen']);
});

test("andere programma's die tekenen, versleutelen of een oude hash nemen tellen waar ze beginnen", () => {
  const ziet = (bron, vorm) => scanTekst(bron, { vorm }).map(t => t.algoritme || t.protocol || t.opdracht + ' ' + t.sleutel);
  for (const [bron, uit] of [['md5sum f', 'MD5'], ['find . -exec md5sum {} +', 'MD5'], ['ls | xargs -0 sha1sum', 'SHA-1'], ['shasum f', 'SHA-1'],
    ['sudo ssh-keygen -t rsa -b 4096 -f k', 'RSA'], ['ssh-keygen -t ed25519 -f k', 'Ed25519'], ['ssh-keygen -f k', 'ssh-keygen asymmetrisch'],
    ['gpg --sign f', 'gpg asymmetrisch'], ['X=1 age -r a f', 'age asymmetrisch'], ['sh -c "minisign -S -m f"', 'minisign asymmetrisch'],
    ['ssh a@b ls', 'SSH'], ['rsync -a k b:', 'SSH'], ['openssl dhparam 2048', 'DH'], ['openssl passwd -1 x', 'MD5'], ['openssl pkcs12 -export -legacy', '3DES']])
    assert.deepEqual(ziet(bron, 'shell'), [uit], bron);
  assert.deepEqual(ziet('  - run: gpg --sign f', 'regels'), ['gpg asymmetrisch']);
  assert.deepEqual(ziet('RUN sha1sum f', 'regels'), ['SHA-1']);
  // Dezelfde woorden waar geen programma begint, en de vormen die niets ouds of asymmetrisch doen.
  for (const bron of ['command -v gpg', 'apt-get install -y gpg age', 'echo age ssh', 'echo "draai md5sum f"', 'rsync -a k b', 'shasum -a 256 f', 'openssl passwd -6 x'])
    assert.deepEqual(ziet(bron, 'shell'), [], bron);
  assert.deepEqual(namen(scanJs("execSync('ssh-keygen -t rsa -f k'); execFileSync('/usr/bin/md5sum', [pad])")), ['MD5', 'RSA']);
  assert.deepEqual(scanJs("keur('age', ['jaar', 'maand']); toon('ssh', [1])"), [], 'een veldnaam start geen programma');
});

test('openssl in een string en in een argumentenlijst van JavaScript telt mee', () => {
  assert.deepEqual(namen(scanJs("execSync('openssl req -x509 -newkey rsa:2048 -nodes')"), 'opdracht'), ['RSA']);
  assert.deepEqual(namen(scanJs("spawnSync('openssl', ['cms', '-encrypt', '-aes-256-gcm', '-recip', cert])"), 'opdracht'), ['AES-256-GCM']);
  assert.deepEqual(namen(scanJs("docker(['run', beeld, 'openssl', 'genpkey', '-algorithm', 'ML-KEM-1024'])"), 'opdracht'), ['ML-KEM-1024']);
  assert.deepEqual(scanJs("console.log('openssl is nodig')").filter(t => t.soort === 'opdracht'), []);
});

test('Dockerfile, compose, workflow en een cloudsjabloon worden gelezen', t => {
  const root = wereld(t);
  const zet = (p, inhoud) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), inhoud); };
  zet('Dockerfile', 'FROM x\nRUN openssl genpkey \\\n  -algorithm ED25519 -out k\n');
  zet('docker-compose.live.yml', 'services:\n  app:\n    environment:\n      RTG_TLS: "1"\n    # hier geen rsa\n  relay:\n    image: coturn/coturn:4.7.0\n');
  zet('.github/workflows/bouw.yml', "      - run: openssl s_client -connect a:443\n      - run: echo 'don't'\n      - run: certbot certonly\n");
  zet('infra/brug.yaml', 'A:\n  NextSigningKeyLength: RSA_2048_BIT\n  TlsPolicy: Optional\n  ZipFile: |\n    const c = require("node:crypto");\n    c.sign(null, d, k);\n    await fetch(adres);\n  B: 1\n');
  zet('server/leeg.js', '1;');
  const r = inventariseer(root), van = p => r.bronnen.find(b => b.bestand === p).treffers;
  assert.deepEqual(r.problemen, []);
  assert.deepEqual(namen(van('Dockerfile')), ['Ed25519']);
  assert.equal(van('Dockerfile')[0].lijn, 2);
  assert.deepEqual(van('docker-compose.live.yml').map(t => t.instelling || t.protocol), ['RTG_TLS', 'TLS door coturn']);
  assert.deepEqual(van('.github/workflows/bouw.yml').map(t => t.lijn + t.protocol), ['1TLS-client', '3TLS door certbot'], 'een losse apostrof verstoort alleen zijn eigen regel');
  assert.deepEqual(van('infra/brug.yaml').map(t => [t.lijn, t.algoritme || t.instelling || t.operatie || t.protocol]),
    [[2, 'RSA'], [3, 'TlsPolicy'], [6, 'sign'], [7, 'TLS-client']]);
  assert.deepEqual(scanYaml('ZipFile: geen blok\n'), []);
});

test('git dat iets ophaalt is een eindpunt: of die code klopt, hangt aan TLS of SSH', () => {
  const r = scanTekst('until git fetch origin "$TAK"; do sleep 1; done\nsudo -u x /usr/bin/git -C "$REPO" pull --ff-only || echo "geen git pull"\n' +
    'git clone https://voorbeeld.invalid/x\n# git pull\ngit merge --ff-only origin/main\ngit log --grep fetch\ngit -C pull status\n');
  assert.deepEqual(r.filter(t => t.soort === 'eindpunt').map(t => [t.lijn, t.protocol]), [1, 2, 3].map(n => [n, 'TLS of SSH door git']));
});

test('een pagina wordt gelezen per script, op het regelnummer van de pagina', () => {
  const pagina = '<!doctype html>\n<p>new RTCPeerConnection()</p>\n<script type="application/json">{"alg":"ES256"}</script>\n' +
    "<script>\nconst p = new RTCPeerConnection();\n</script>\n<script type=\"module\">navigator.credentials.get(o)</script>\n";
  assert.deepEqual(scanHtml(pagina).map(t => [t.lijn, t.protocol]), [[5, 'WebRTC'], [7, 'WebAuthn']]);
});

test('een vastgepinde publieke sleutel zegt zelf welk algoritme hij is', () => {
  const pem = (type, opties) => crypto.generateKeyPairSync(type, opties).publicKey.export({ type: 'spki', format: 'pem' });
  const label = p => scanSleutel('kop\n' + p).map(t => [t.lijn, t.algoritme]);
  for (const [type, opties, wil] of [['rsa', { modulusLength: 2048 }, 'RSA'], ['ec', { namedCurve: 'P-256' }, 'EC'],
    ['ed25519', undefined, 'Ed25519'], ['ed448', undefined, 'Ed448'], ['x25519', undefined, 'X25519'], ['x448', undefined, 'X448']])
    assert.deepEqual(label(pem(type, opties)), [[2, wil]]);
  const pq = ['ml-dsa-44', 'ml-dsa-65', 'ml-dsa-87', 'ml-kem-512', 'ml-kem-768', 'ml-kem-1024', 'slh-dsa-sha2-128s', 'slh-dsa-sha2-256s', 'slh-dsa-shake-256f'];
  if (parseInt(process.versions.node, 10) < 24) {
    // Deze runtime kan de sleutels niet maken. Dan hoort hij dat te zeggen.
    for (const type of pq) assert.throws(() => pem(type), { code: 'ERR_INVALID_ARG_VALUE' });
    return;
  }
  for (const type of pq) assert.deepEqual(label(pem(type)), [[2, labels.labelVan(type)]], type);
});

test('de woordenlijst van de inventaris telt zichzelf niet, een aanroep daar wel', t => {
  const root = wereld(t), eigen = [...LABELTABELLEN][0];
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  const bron = "const T = ['ml-kem-768', 'rsa', 'ES256'];\nrequire('node:crypto').generateKeyPairSync('rsa');\n";
  fs.writeFileSync(path.join(root, eigen), bron);
  let r = inventariseer(root);
  assert.equal(r.algoritmeTreffers['ML-KEM-768'], undefined);
  assert.equal(r.algoritmeTreffers.ES256, undefined);
  assert.equal(r.algoritmeTreffers.RSA, 1, 'een echte RSA-aanroep in dit bestand is niet te verstoppen');
  fs.renameSync(path.join(root, eigen), path.join(root, 'scripts/lib/ander.js'));
  r = inventariseer(root);
  assert.equal(r.algoritmeTreffers['ML-KEM-768'], 1);
  for (const p of LABELTABELLEN) assert.ok(fs.existsSync(path.join(ROOT, p)), p + ' bestaat niet (meer)');
});

test('totalen per klasse, met wat niet op te lossen is apart', t => {
  const root = wereld(t);
  fs.writeFileSync(path.join(root, 'server/a.js'), "const crypto = require('crypto');\ncrypto.sign(null, d, k);\ncrypto.generateKeyPairSync('rsa', o);\n" +
    "crypto.createHash('sha1');\nconst g = 'X25519MLKEM768';\nconst s = ['ml-dsa-87', 'aes-256-gcm'];\nconst land = ['EC'];\nfetch(u);\n");
  const r = inventariseer(root);
  // De literal en de aanroep tellen elk: dat zijn treffers en geen unieke plekken.
  assert.deepEqual(r.klasseTreffers, { kwantumkwetsbaar: 2, 'post-kwantum': 1, hybride: 1, symmetrisch: 1, hash: 0, verouderd: 2 });
  assert.deepEqual(r.opgelosteAanroepen, { RSA: 1 });
  assert.deepEqual(r.nietOpgelost, { asymmetrisch: 1, symmetrisch: 0, doelVanFetch: 1 });
  assert.deepEqual(r.dubbelzinnig, { EC: 1 });
  assert.equal(r.cryptografischeDekkingBewezen, false);
});
