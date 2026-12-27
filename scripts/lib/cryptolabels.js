'use strict';
/* De gesloten woordenlijst van de crypto-inventaris: welke schrijfwijze bij welk
   algoritme hoort, en in welke KLASSE dat algoritme valt.

   De klasse staat naast het label en niet in een aparte lijst, want een label
   zonder klasse is voor een migratie onbruikbaar: je ziet dat er iets staat en
   niet of het weg moet. scripts/lib/crypto-inventaris.js telt per klasse op,
   scripts/cryptografie.js eist per gebruik van de klassen in TE_VERANTWOORDEN
   een regel in scripts/lib/cryptografie-indeling.js.

   Een naam die hier niet staat is ONZICHTBAAR voor de inventaris. Dat is de
   prijs van een gesloten lijst: er lekt nooit vrije tekst naar buiten, maar een
   nieuw algoritme moet hier eerst worden bijgeschreven.

   Dit bestand is zelf een tabel met algoritmenamen. De inventaris telt de labels
   uit deze tabel daarom niet mee (LABELTABELLEN in crypto-inventaris.js). */

const KLASSEN = Object.freeze({
  kwantumkwetsbaar: 'asymmetrisch en klassiek: een kwantumcomputer die groot genoeg is breekt dit',
  'post-kwantum': 'asymmetrisch volgens FIPS 203, 204 of 205',
  hybride: 'een klassieke en een post-kwantumhelft in een schema; beide moeten breken',
  symmetrisch: 'gedeelde sleutel, ook MAC en sleutelafleiding',
  hash: 'hashfunctie die nog in gebruik mag zijn',
  verouderd: 'ook zonder kwantumcomputer niet meer geschikt voor nieuwe beveiliging'
});
/* Van deze twee klassen moet elk gebruik een regel in de indeling hebben. */
const TE_VERANTWOORDEN = Object.freeze(['kwantumkwetsbaar', 'verouderd']);

const K = 'kwantumkwetsbaar', P = 'post-kwantum', H = 'hybride', S = 'symmetrisch', V = 'verouderd';

/* [label, klasse, primitief, schrijfwijzen]. `primitief` gebruikt de woorden van
   CycloneDX 1.6 (algorithmProperties.primitive), zodat de uitvoer daarvan geen
   tweede vertaaltabel nodig heeft. Een OID is ook een schrijfwijze: x509.js en
   de DER-lezers noemen een algoritme zo en niet bij naam. */
const TABEL = [
  ['RSA', K, 'pke', 'rsa ssh-rsa rsaencryption rsa_1024_bit rsa_2048_bit 1.2.840.113549.1.1.1'],
  ['RSA-OAEP', K, 'pke', 'rsa-oaep rsa-oaep-256 1.2.840.113549.1.1.7'],
  ['RSA-PSS', K, 'signature', 'rsa-pss rsassa-pss sha256-rsa-mgf1 rsa_pss_rsae_sha256 rsa_pss_pss_sha256 1.2.840.113549.1.1.10'],
  ['RSASSA-PKCS1-v1_5', K, 'signature', 'rsassa-pkcs1-v1_5'],
  ['RSA-SHA256', K, 'signature', 'rsa-sha256 sha256withrsa rsa_pkcs1_sha256 1.2.840.113549.1.1.11'],
  ['RSA-SHA384', K, 'signature', 'rsa-sha384 sha384withrsa rsa_pkcs1_sha384 1.2.840.113549.1.1.12'],
  ['RSA-SHA512', K, 'signature', 'rsa-sha512 sha512withrsa rsa_pkcs1_sha512 1.2.840.113549.1.1.13'],
  ['EC', K, 'other', 'ec 1.2.840.10045.2.1'],
  ['ECDSA', K, 'signature', 'ecdsa'],
  ['ECDSA-SHA256', K, 'signature', 'ecdsa-sha256 ecdsa_secp256r1_sha256 1.2.840.10045.4.3.2'],
  ['ECDSA-SHA384', K, 'signature', 'ecdsa-sha384 ecdsa_secp384r1_sha384 1.2.840.10045.4.3.3'],
  ['ECDSA-SHA512', K, 'signature', 'ecdsa-sha512 ecdsa_secp521r1_sha512 1.2.840.10045.4.3.4'],
  ['ECDH', K, 'key-agree', 'ecdh'],
  ['P-256', K, 'other', 'p-256 prime256v1 secp256r1 1.2.840.10045.3.1.7'],
  ['P-384', K, 'other', 'p-384 secp384r1 1.3.132.0.34'],
  ['P-521', K, 'other', 'p-521 secp521r1 1.3.132.0.35'],
  ['secp256k1', K, 'other', 'secp256k1 1.3.132.0.10'],
  ['Ed25519', K, 'signature', 'ed25519 1.3.101.112'],
  ['Ed448', K, 'signature', 'ed448 1.3.101.113'],
  ['X25519', K, 'key-agree', 'x25519 1.3.101.110'],
  ['X448', K, 'key-agree', 'x448 1.3.101.111'],
  ['OKP', K, 'other', 'okp'],
  ['DH', K, 'key-agree', 'dh diffie-hellman ffdhe2048 ffdhe3072 ffdhe4096'],
  ['DSA', K, 'signature', 'dsa ssh-dss'],
  // JOSE en COSE noemen sleutel en hash in een woord; dat blijft een eigen label.
  ['ES256', K, 'signature', 'es256'], ['ES384', K, 'signature', 'es384'], ['ES512', K, 'signature', 'es512'],
  ['ES256K', K, 'signature', 'es256k'],
  ['RS256', K, 'signature', 'rs256'], ['RS384', K, 'signature', 'rs384'], ['RS512', K, 'signature', 'rs512'],
  ['PS256', K, 'signature', 'ps256'], ['PS384', K, 'signature', 'ps384'], ['PS512', K, 'signature', 'ps512'],
  ['EdDSA', K, 'signature', 'eddsa'],
  ['ECDH-ES', K, 'key-agree', 'ecdh-es ecdh-es+a128kw ecdh-es+a256kw'],

  ['ML-KEM-512', P, 'kem', 'ml-kem-512 mlkem512 id-alg-ml-kem-512 2.16.840.1.101.3.4.4.1'],
  ['ML-KEM-768', P, 'kem', 'ml-kem-768 mlkem768 id-alg-ml-kem-768 2.16.840.1.101.3.4.4.2'],
  ['ML-KEM-1024', P, 'kem', 'ml-kem-1024 mlkem1024 id-alg-ml-kem-1024 2.16.840.1.101.3.4.4.3'],
  ['ML-DSA-44', P, 'signature', 'ml-dsa-44 mldsa44 id-ml-dsa-44 2.16.840.1.101.3.4.3.17'],
  ['ML-DSA-65', P, 'signature', 'ml-dsa-65 mldsa65 id-ml-dsa-65 2.16.840.1.101.3.4.3.18'],
  ['ML-DSA-87', P, 'signature', 'ml-dsa-87 mldsa87 id-ml-dsa-87 2.16.840.1.101.3.4.3.19'],

  ['X25519MLKEM768', H, 'combiner', 'x25519mlkem768'],
  ['SecP256r1MLKEM768', H, 'combiner', 'secp256r1mlkem768'],
  ['SecP384r1MLKEM1024', H, 'combiner', 'secp384r1mlkem1024'],
  // De conceptversie van voor FIPS 203. Een andere groep, dus een eigen label.
  ['X25519Kyber768Draft00', H, 'combiner', 'x25519kyber768draft00'],

  ['AES-GCM (sleutellengte niet bepaald)', S, 'ae', 'aes-gcm'],
  ['AES-CBC (sleutellengte niet bepaald)', S, 'block-cipher', 'aes-cbc'],
  ['AES-CTR (sleutellengte niet bepaald)', S, 'block-cipher', 'aes-ctr'],
  ['AES-KW (sleutellengte niet bepaald)', S, 'block-cipher', 'aes-kw'],
  ['ChaCha20-Poly1305', S, 'ae', 'chacha20-poly1305'],
  ['XChaCha20-Poly1305', S, 'ae', 'xchacha20-poly1305'],
  ['HMAC', S, 'mac', 'hmac'],
  ['HS256', S, 'mac', 'hs256'], ['HS384', S, 'mac', 'hs384'], ['HS512', S, 'mac', 'hs512'],
  ['HKDF', S, 'kdf', 'hkdf'], ['PBKDF2', S, 'kdf', 'pbkdf2'],
  ['scrypt', S, 'kdf', 'scrypt'], ['Argon2', S, 'kdf', 'argon2 argon2id argon2i argon2d'],

  ['SHA-224', 'hash', 'hash', 'sha224 sha-224'],
  ['SHA-256', 'hash', 'hash', 'sha256 sha-256 2.16.840.1.101.3.4.2.1'],
  ['SHA-384', 'hash', 'hash', 'sha384 sha-384 2.16.840.1.101.3.4.2.2'],
  ['SHA-512', 'hash', 'hash', 'sha512 sha-512 2.16.840.1.101.3.4.2.3'],
  ['SHA-512/256', 'hash', 'hash', 'sha512-256 sha-512/256'],
  ['SHA3-256', 'hash', 'hash', 'sha3-256'], ['SHA3-384', 'hash', 'hash', 'sha3-384'],
  ['SHA3-512', 'hash', 'hash', 'sha3-512'],
  ['SHAKE128', 'hash', 'xof', 'shake128 shake-128'], ['SHAKE256', 'hash', 'xof', 'shake256 shake-256'],
  ['BLAKE2', 'hash', 'hash', 'blake2b512 blake2s256 blake2b blake2s'], ['BLAKE3', 'hash', 'hash', 'blake3'],

  ['MD4', V, 'hash', 'md4'], ['MD5', V, 'hash', 'md5 1.2.840.113549.2.5'],
  ['SHA-1', V, 'hash', 'sha1 sha-1 1.3.14.3.2.26'],
  ['RIPEMD-160', V, 'hash', 'ripemd160 ripemd-160 rmd160'],
  ['RSA-MD5', V, 'signature', 'rsa-md5 1.2.840.113549.1.1.4'],
  ['RSA-SHA1', V, 'signature', 'rsa-sha1 1.2.840.113549.1.1.5'],
  ['ECDSA-SHA1', V, 'signature', 'ecdsa-sha1 1.2.840.10045.4.1'],
  ['DES', V, 'block-cipher', 'des des-cbc des-ecb'],
  ['3DES', V, 'block-cipher', '3des des3 tripledes des-ede3 des-ede3-cbc'],
  ['RC4', V, 'stream-cipher', 'rc4 rc4-40 arcfour'],
  ['Blowfish', V, 'block-cipher', 'blowfish bf-cbc']
];
/* SLH-DSA kent twaalf parametersets met dezelfde naamvorm (FIPS 205 tabel 2);
   de OID's lopen in deze volgorde door van .20 tot .31. */
let slhNr = 20;
for (const h of ['SHA2', 'SHAKE']) for (const n of ['128', '192', '256']) for (const v of ['s', 'f']) {
  const naam = 'SLH-DSA-' + h + '-' + n + v;
  TABEL.push([naam, P, 'signature', naam.toLowerCase() + ' 2.16.840.1.101.3.4.3.' + slhNr++]);
}
/* AES met een vaste sleutellengte: aes-256-gcm, aes256gcm en de id-vorm van
   OpenSSL. De twee JOSE-namen horen bij de GCM-varianten. */
for (const n of ['128', '192', '256']) for (const m of ['gcm', 'ccm', 'ocb', 'siv', 'cbc', 'ctr', 'ecb', 'cfb', 'ofb', 'xts', 'kw']) {
  const ae = ['gcm', 'ccm', 'ocb', 'siv'].includes(m), kort = 'aes-' + n + '-' + m;
  TABEL.push(['AES-' + n + '-' + m.toUpperCase(), S, ae ? 'ae' : 'block-cipher',
    [kort, 'aes' + n + m, 'aes' + n + '-' + m, 'id-aes' + n + '-' + m].concat(m === 'gcm' ? 'a' + n + 'gcm' : m === 'kw' ? 'aes' + n + '-wrap' : []).join(' ')]);
}

/* Suitenamen van TLS. In TLS 1.3 zegt de suite niets over de sleuteluitwisseling
   en telt alleen de cipher; in TLS 1.2 noemt de suite die wel, en daar is hij
   altijd klassiek. */
const TLS12_DHE = 'TLS 1.2 met (EC)DHE', TLS12_RSA = 'TLS 1.2 met RSA-sleuteltransport';
TABEL.push([TLS12_DHE, K, 'key-agree', ''], [TLS12_RSA, K, 'pke', '']);
const SUITES = [
  [/^tls_aes_(128|256)_(gcm|ccm)(?:_8)?_sha\d+$/, m => 'AES-' + m[1] + '-' + m[2].toUpperCase()],
  [/^tls_chacha20_poly1305_sha256$/, () => 'ChaCha20-Poly1305'],
  [/^(?:tls_)?(?:ecdhe|dhe)[-_](?:ecdsa|rsa|dss)[-_].+/, () => TLS12_DHE],
  [/^(?:aes(?:128|256)-(?:gcm-)?sha\d*|tls_rsa_with_.+)$/, () => TLS12_RSA]
];

/* Schrijfwijzen die ook iets heel anders kunnen zijn: EC is de landcode van
   Ecuador, 'rsa' een testnaam, 'des' een Frans lidwoord. De lezers tellen ze
   alleen waar de plek in de code zegt dat het over cryptografie gaat. */
const DUBBELZINNIG = new Set(['ec', 'rsa', 'dsa', 'dh', 'des', 'okp']);

/* COSE-nummers (IANA), met de volledig benoemde varianten uit RFC 9864. -48 tot
   en met -50 zijn ML-DSA: zodra een passkeylijst ze noemt, hoort de inventaris
   dat te zien. */
const COSE = Object.freeze({ '-7': 'ES256', '-8': 'EdDSA', '-35': 'ES384', '-36': 'ES512',
  '-37': 'PS256', '-38': 'PS384', '-39': 'PS512', '-47': 'ES256K', '-257': 'RS256',
  '-258': 'RS384', '-259': 'RS512', '-65535': 'RSA-SHA1',
  '-9': 'ES256', '-51': 'ES384', '-52': 'ES512', '-19': 'Ed25519', '-53': 'Ed448',
  '-48': 'ML-DSA-44', '-49': 'ML-DSA-65', '-50': 'ML-DSA-87' });

const LABELS = new Map();          // label -> { klasse, primitief }
const SCHRIJFWIJZE = new Map();    // kleine letters -> label
for (const [label, klasse, primitief, vormen] of TABEL) {
  LABELS.set(label, { klasse, primitief });
  for (const v of vormen.split(' ').filter(Boolean)) SCHRIJFWIJZE.set(v, label);
}

/* Een algoritme-URI van XML-DSig noemt het algoritme achter het hekje. */
const XML = /^http:\/\/www\.w3\.org\/\d{4}\/\d{2}\/xml(?:dsig-more|dsig|enc)#(.+)$/;

/* De enige vertaling van tekst naar label. Geeft null voor alles wat niet
   letterlijk in de tabel of als TLS-suite past. */
function labelVan(waarde) {
  if (typeof waarde !== 'string' || !waarde || waarde.length > 80) return null;
  let v = waarde.toLowerCase();
  const xml = XML.exec(v);
  if (xml) v = xml[1];
  const direct = SCHRIJFWIJZE.get(v);
  if (direct) return direct;
  if (!/^(?:tls_|ecdhe|dhe|aes)/.test(v)) return null;
  for (const [re, maak] of SUITES) { const m = re.exec(v); if (m) return maak(m); }
  return null;
}

/* Een groepenlijst ('X25519MLKEM768:X25519', met / tussen de voorkeuren) of een
   samengestelde naam ('Ed25519+ML-DSA-87') telt als al zijn leden, zodat van een
   hybride schema beide helften zichtbaar zijn. Alleen als ELK lid een label is:
   anders is het gewone tekst met een dubbele punt erin. */
const leden = waarde => waarde.split(/\s*[:+,/]\s*/).map(d => d.replace(/^[*?]/, '')).filter(d => d && d !== 'DEFAULT');
function labelsIn(waarde) {
  const een = labelVan(waarde);
  if (een) return [een];
  if (typeof waarde !== 'string' || waarde.length > 400 || !/[:+,/]/.test(waarde)) return [];
  const labels = leden(waarde).map(labelVan);
  return labels.every(Boolean) ? labels : [];
}

const klasseVan = label => (LABELS.get(label) || {}).klasse || null;
const primitiefVan = label => (LABELS.get(label) || {}).primitief || 'unknown';
const dubbelzinnig = waarde => typeof waarde === 'string' && waarde.length < 80 &&
  (DUBBELZINNIG.has(waarde.toLowerCase()) || (/[:+,/]/.test(waarde) && leden(waarde).every(d => DUBBELZINNIG.has(d.toLowerCase()))));
const labelVanCose = nummer => COSE[String(nummer)] || null;

/* Alle schrijfwijzen, voor het voorfilter van de lezer: een bestand zonder een
   van deze woorden kan geen treffer opleveren. */
const schrijfwijzen = () => [...SCHRIJFWIJZE.keys()];

module.exports = { KLASSEN, TE_VERANTWOORDEN, labelVan, labelsIn, labelVanCose,
  klasseVan, primitiefVan, dubbelzinnig, schrijfwijzen };
