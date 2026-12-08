'use strict';
/* Broninventaris naast de bestaande imageherkomst. Geen cryptografische keuring:
   een AST-treffer is een kandidaat, geen bewijs dat een algoritme live draait.
   Alleen paden, hashes, regelnummers en gesloten labels verlaten deze lezer. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { parse } = require('../ast/parser');
const { loop } = require('../ast/walk');
const { bundels } = require('../bundel');

const ALGORITMEN = new Map([
  ['aes-256-gcm', 'AES-256-GCM'], ['aes-128-gcm', 'AES-128-GCM'],
  ['aes-256-cbc', 'AES-256-CBC'], ['chacha20-poly1305', 'ChaCha20-Poly1305'],
  ['aes-gcm', 'AES-GCM (sleutellengte niet bepaald)'], ['aes-cbc', 'AES-CBC (sleutellengte niet bepaald)'],
  ['rsa-oaep', 'RSA-OAEP'], ['rsa-pss', 'RSA-PSS'], ['ecdh', 'ECDH'], ['hkdf', 'HKDF'], ['pbkdf2', 'PBKDF2'],
  ['xchacha20-poly1305', 'XChaCha20-Poly1305'], ['ed25519', 'Ed25519'],
  ['rsa', 'RSA'], ['rsa-sha256', 'RSA-SHA256'], ['rsa-sha384', 'RSA-SHA384'],
  ['rsa-sha512', 'RSA-SHA512'], ['ec', 'EC'], ['ecdsa', 'ECDSA'],
  ['x25519', 'X25519'], ['prime256v1', 'P-256'], ['p-256', 'P-256'],
  ['sha256', 'SHA-256'], ['sha-256', 'SHA-256'], ['sha384', 'SHA-384'],
  ['sha-384', 'SHA-384'], ['sha512', 'SHA-512'], ['sha-512', 'SHA-512'],
  ['sha1', 'SHA-1'], ['sha-1', 'SHA-1'], ['md5', 'MD5'], ['scrypt', 'scrypt'],
  ['ml-kem-768', 'ML-KEM-768'], ['ml-kem-1024', 'ML-KEM-1024'],
  ['ml-dsa-65', 'ML-DSA-65'], ['ml-dsa-87', 'ML-DSA-87']
]);
const AANROEPEN = new Set(['createCipheriv', 'createDecipheriv', 'createHash',
  'createHmac', 'generateKeyPair', 'generateKeyPairSync', 'createSign', 'createVerify',
  'sign', 'verify', 'diffieHellman', 'createECDH', 'scrypt', 'scryptSync',
  'pbkdf2', 'pbkdf2Sync', 'publicEncrypt', 'privateDecrypt', 'encapsulate', 'decapsulate',
  'encrypt', 'decrypt', 'digest', 'generateKey', 'importKey', 'exportKey',
  'deriveKey', 'deriveBits', 'wrapKey', 'unwrapKey']);
const UITGESLOTEN = new Set(['data', 'node_modules', '.git', 'target', 'dist']);
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const tekst = node => node && node.type === 'Literal' && node.kind === 'string'
  ? node.raw.slice(1, -1) : null;
const algoritme = value => typeof value === 'string'
  ? ALGORITMEN.get(value.toLowerCase()) || null : null;

function scanJs(bron) {
  const treffers = [];
  loop(parse(bron), node => {
    const bekend = algoritme(tekst(node));
    if (bekend) treffers.push({ lijn: node.lijn, soort: 'algoritmeverwijzing', algoritme: bekend });
    if (node.type !== 'CallExpression') return;
    const c = node.callee;
    const naam = c && c.type === 'Identifier' ? c.name
      : c && c.type === 'MemberExpression' ? c.computed ? tekst(c.property) : c.property.name : null;
    if (!AANROEPEN.has(naam)) return;
    treffers.push({ lijn: node.lijn, soort: 'aanroepkandidaat', operatie: naam,
      algoritme: algoritme(tekst(node.arguments[0])), binding: 'niet_opgelost' });
  });
  return treffers;
}

function scanRust(bron) {
  // Geen Rust-parser: ook commentaar kan treffen. Altijd als tekstkandidaat
  // benoemd; hierdoor verdwijnt eigen native crypto niet uit de inventaris.
  const uit = [];
  bron.split('\n').forEach((regel, i) => {
    for (const naam of ['XChaCha20-Poly1305', 'ChaCha20-Poly1305', 'SHA-256', 'Ed25519']) {
      if (new RegExp('(^|[^a-z0-9])' + naam + '(?=$|[^a-z0-9])', 'i').test(regel))
        uit.push({ lijn: i + 1, soort: 'native_tekstkandidaat', algoritme: naam });
    }
  });
  return uit;
}

function inventariseer(root) {
  const bestanden = [], problemen = [], overgeslagen = [];
  const browserBronnen = new Map();
  const deelEigenaren = new Map(Object.entries(bundels).map(([uit, map]) => ['public/' + map, 'public/' + uit]));
  const roots = ['server', 'scripts', 'motor/src', 'public'];
  const echteRoot = fs.realpathSync(root);
  const relatief = p => path.relative(root, p).split(path.sep).join('/');
  function bezoek(p) {
    let stat;
    try { stat = fs.lstatSync(p); }
    catch { problemen.push({ bestand: relatief(p), reden: 'niet_leesbaar' }); return; }
    if (stat.isSymbolicLink()) {
      problemen.push({ bestand: relatief(p), reden: 'symlink_niet_gevolgd' }); return;
    }
    let echt;
    try { echt = fs.realpathSync(p); }
    catch { problemen.push({ bestand: relatief(p), reden: 'niet_leesbaar' }); return; }
    if (echt !== echteRoot && !echt.startsWith(echteRoot + path.sep)) {
      problemen.push({ bestand: relatief(p), reden: 'buiten_bronwortel' }); return;
    }
    if (stat.isDirectory()) {
      if (UITGESLOTEN.has(path.basename(p))) { overgeslagen.push(relatief(p)); return; }
      let namen;
      try { namen = fs.readdirSync(p).sort(); }
      catch { problemen.push({ bestand: relatief(p), reden: 'map_niet_leesbaar' }); return; }
      for (const n of namen) bezoek(path.join(p, n));
      return;
    }
    if (!stat.isFile() || !/\.(js|rs)$/.test(p)) return;
    let bytes;
    try {
      if (stat.size > 2 * 1024 * 1024) throw new Error('te groot');
      const fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try { bytes = fs.readFileSync(fd); } finally { fs.closeSync(fd); }
      if (bytes.length > 2 * 1024 * 1024) throw new Error('te groot');
    } catch { problemen.push({ bestand: relatief(p), reden: 'bron_niet_gelezen' }); return; }
    const bestand = relatief(p);
    const categorie = bestand.startsWith('scripts/') ? 'gereedschap'
      : bestand.startsWith('motor/') ? 'native' : bestand.startsWith('public/') ? 'browser' : 'server';
    const rij = { bestand, categorie, sha256: sha(bytes), bytes: bytes.length, treffers: [] };
    if (categorie === 'browser') browserBronnen.set(bestand, bytes);
    const eigenaar = deelEigenaren.get(path.posix.dirname(bestand));
    if (eigenaar) rij.ontleedVia = eigenaar;
    try { if (!eigenaar) rij.treffers = p.endsWith('.rs') ? scanRust(bytes.toString('utf8')) : scanJs(bytes.toString('utf8')); }
    catch { problemen.push({ bestand: relatief(p), reden: 'niet_ontleed' }); }
    bestanden.push(rij);
  }
  for (const r of roots) bezoek(path.join(root, r));
  // Losse delen zijn vaak opzettelijk geen zelfstandige programma's. Alleen
  // de canonieke bundel mag hun AST vertegenwoordigen, na bytecontrole.
  // Alle delen houden hun eigen hash; nooit afwijkende bron stilzwijgend bouwen.
  for (const [map, eigenaar] of deelEigenaren) {
    const delen = [...browserBronnen.keys()].filter(p => path.posix.dirname(p) === map).sort();
    if (!delen.length && !browserBronnen.has(eigenaar)) continue;
    if (!delen.length || !browserBronnen.has(eigenaar)) {
      problemen.push({ bestand: eigenaar, reden: 'bundelbron_ontbreekt' }); continue;
    }
    const samengesteld = Buffer.concat(delen.map(p => browserBronnen.get(p)));
    if (!samengesteld.equals(browserBronnen.get(eigenaar)))
      problemen.push({ bestand: eigenaar, reden: 'bundel_wijkt_af' });
  }
  bestanden.sort((a, b) => a.bestand.localeCompare(b.bestand));
  if (!bestanden.length) problemen.push({ reden: 'geen_bronbestanden' });
  const telling = {}, perCategorie = { server: {}, native: {}, browser: {}, gereedschap: {} };
  for (const b of bestanden) for (const t of b.treffers) if (t.algoritme) {
    telling[t.algoritme] = (telling[t.algoritme] || 0) + 1;
    const groep = perCategorie[b.categorie];
    groep[t.algoritme] = (groep[t.algoritme] || 0) + 1;
  }
  return {
    schemaVersion: 1, scope: 'rtg-crypto-bronkandidaten',
    bronScanCompleet: problemen.length === 0, cryptografischeDekkingBewezen: false,
    bronSha256: sha(JSON.stringify(bestanden.map(b => [b.bestand, b.sha256]))),
    wortels: roots, extensies: ['.js', '.rs'], overgeslagen,
    nietGemeten: ['inline HTML-scripts', 'configuratiebestanden', 'sleutels en secrets',
      'dependencies en OS', 'provider/TLS-runtime', 'aliassen en gegevensstroom',
      'Rust-semantiek', 'sleutelrotatie', 'bewaartermijnen', 'productiegebruik'],
    grens: 'Kandidaten voor menselijke beoordeling; geen CycloneDX-CBOM of veiligheidsbewijs. Canonieke bundeldelen worden via hun bytegelijke bundel ontleed; alle bronbestanden behouden hun hash. Trefferaantallen zijn geen unieke implementaties.',
    bestanden: bestanden.length, algoritmeTreffers: telling,
    algoritmeTreffersPerBroncategorie: perCategorie, problemen,
    bronnen: bestanden
  };
}

module.exports = { inventariseer, scanJs, scanRust };
