'use strict';
/* De JavaScript-lezer van de crypto-inventaris: van een AST naar treffers.

   Hij zegt drie dingen die een lijst woorden niet zegt.

   1. WAAR een aanroep vandaan komt (`herkomst`). `sign`, `verify` en `encrypt`
      zijn ook gewone functienamen; alleen een aanroep op node:crypto of op
      `subtle` is cryptografie. De namen worden binnen het bestand gevolgd
      (require, destructuring, een variabele die `subtle` heet), niet over
      bestandsgrenzen heen.
   2. WELK SLEUTELTYPE erbij hoort (`opgelost`), als dat in dezelfde aanroep of
      in de makende aanroep staat. `crypto.sign(null, data, sleutel)` noemt geen
      algoritme; komt `sleutel` uit generateKeyPairSync('ed25519') in hetzelfde
      bestand, dan is het Ed25519. Anders blijft `opgelost` leeg en telt de
      aanroep als niet opgelost. Er wordt nooit een type geraden.
   3. WAAR een protocol zelf de sleutel uitwisselt (`eindpunt`): TLS, WebRTC,
      WebAuthn en Web Push. Daar staat vaak geen enkel algoritme in de code, en
      juist dat verkeer is nu op te nemen en later te ontsleutelen.

   `binding` blijft `niet_opgelost`: dat een aanroep werkelijk draait, met deze
   sleutel, bewijst een bron nooit. */
const { parse } = require('../ast/parser');
const { loop } = require('../ast/walk');
const { labelVan, labelsIn, labelVanCose, klasseVan, dubbelzinnig } = require('./cryptolabels');
const { scanTekst, scanWoorden, vasteWaarde, SHELLTEKST, PROGRAMMAS } = require('./crypto-scantekst');

const AANROEPEN = new Set(['createCipheriv', 'createDecipheriv', 'createHash',
  'createHmac', 'generateKeyPair', 'generateKeyPairSync', 'createSign', 'createVerify',
  'sign', 'verify', 'diffieHellman', 'createECDH', 'scrypt', 'scryptSync',
  'pbkdf2', 'pbkdf2Sync', 'publicEncrypt', 'privateDecrypt', 'encapsulate', 'decapsulate',
  'encrypt', 'decrypt', 'digest', 'generateKey', 'importKey', 'exportKey',
  'deriveKey', 'deriveBits', 'wrapKey', 'unwrapKey',
  'createPrivateKey', 'createPublicKey', 'privateEncrypt', 'publicDecrypt',
  'createDiffieHellman', 'createDiffieHellmanGroup', 'getDiffieHellman', 'X509Certificate', 'generatePrime', 'generatePrimeSync',
  'encapsulateBits', 'decapsulateBits', 'encapsulateKey', 'decapsulateKey', 'hkdf', 'hkdfSync']);
/* Aanroepen van node:crypto met een asymmetrische sleutel. De waarde is het
   algoritme dat de naam zelf al vastlegt, of null als de sleutel het bepaalt. */
const NODE_ASYM = new Map([['generateKeyPair', null], ['generateKeyPairSync', null], ['createSign', null],
  ['createVerify', null], ['sign', null], ['verify', null], ['diffieHellman', null], ['createECDH', 'ECDH'],
  ['encapsulate', null], ['decapsulate', null], ['createPrivateKey', null], ['createPublicKey', null],
  ['X509Certificate', null], ['generatePrime', null], ['generatePrimeSync', null], ['publicEncrypt', 'RSA'], ['privateDecrypt', 'RSA'], ['privateEncrypt', 'RSA'],
  ['publicDecrypt', 'RSA'], ['createDiffieHellman', 'DH'], ['createDiffieHellmanGroup', 'DH'], ['getDiffieHellman', 'DH']]);
/* Idem met een gedeelde sleutel of zonder sleutel. null: het eerste argument
   noemt het algoritme. */
const NODE_SYM = new Map([['createHash', null], ['createHmac', null], ['createCipheriv', null], ['createDecipheriv', null],
  ['scrypt', 'scrypt'], ['scryptSync', 'scrypt'], ['pbkdf2', 'PBKDF2'], ['pbkdf2Sync', 'PBKDF2'], ['hkdf', 'HKDF'], ['hkdfSync', 'HKDF']]);
/* Deze namen bestaan buiten node:crypto niet. Ze tellen dus ook als niet te
   zien is waar `crypto` vandaan komt (een module die hem meekrijgt). */
const EIGEN_NAAM = new Set([...NODE_ASYM.keys(), ...NODE_SYM.keys()]
  .filter(n => !['sign', 'verify', 'encapsulate', 'decapsulate'].includes(n)));
/* WebCrypto: op welke plek in de aanroep het algoritme staat. */
const WEB_ALG = { sign: 0, verify: 0, encrypt: 0, decrypt: 0, digest: 0, generateKey: 0, deriveKey: 0,
  deriveBits: 0, encapsulateBits: 0, decapsulateBits: 0, encapsulateKey: 0, decapsulateKey: 0,
  importKey: 2, wrapKey: 3, unwrapKey: 3 };
const GEDEELD = new Set(['HMAC', 'HKDF', 'PBKDF2', 'Argon2', 'scrypt', 'HS256', 'HS384', 'HS512']);

const TLS_MODULE = new Set(['https', 'tls', 'http2']);
const TLS_ROL = {
  https: { createServer: 'TLS-server', request: 'TLS-client', get: 'TLS-client', Agent: 'TLS-client' },
  tls: { createServer: 'TLS-server', connect: 'TLS-client' },
  http2: { createSecureServer: 'TLS-server', connect: 'TLS-client' }
};
const TLS_OPTIE = new Set(['minVersion', 'maxVersion', 'ecdhCurve', 'groups', 'sigalgs', 'ciphers',
  'DEFAULT_MIN_VERSION', 'DEFAULT_MAX_VERSION', 'DEFAULT_ECDH_CURVE', 'DEFAULT_CIPHERS']);
const RTC = /^(?:webkit|moz)?RTCPeerConnection$/;
/* Deze openen een verbinding naar het adres in hun eerste argument. */
const NAAR_BUITEN = new Set(['fetch', 'WebSocket', 'EventSource']);

const naamVan = p => !p ? null : p.computed ? tekstVan(p.property) : (p.property || {}).name || null;
function tekstVan(n) {
  if (!n) return null;
  if (n.type === 'Literal' && /^['"]/.test(n.raw || '')) return n.raw.slice(1, -1);
  if (n.type === 'TemplateLiteral' && !n.expressions.length) return n.quasis.map(q => q.cooked).join('');
  return null;
}
const sleutelNaam = p => !p || p.type !== 'Property' || p.computed ? null
  : p.key.type === 'Identifier' ? p.key.name : tekstVan(p.key);
const eigenschap = (o, naam) => o && o.type === 'ObjectExpression'
  ? (o.properties.find(p => sleutelNaam(p) === naam) || {}).value || null : null;

/* ------------------------------------------------ namen binnen een bestand */

/* naam -> { knopen, vaag }. Er is geen scope: twee functies met elk een `key`
   zien elkaars binding. Daarom moet ELKE binding hetzelfde zeggen voordat er
   iets is opgelost, en is een naam die ook ergens een parameter is `vaag`: dan
   zegt een vaste waarde elders in het bestand niets over deze plek. */
function maakLezer() {
  const bind = new Map(), uitPatroon = new Map();
  const vak = naam => { if (!bind.has(naam)) bind.set(naam, { knopen: [], vaag: false }); return bind.get(naam); };
  const gebonden = naam => (bind.get(naam) || { knopen: [] }).knopen;
  const vast = naam => bind.has(naam) && !bind.get(naam).vaag ? bind.get(naam).knopen : [];
  function parameter(p) {
    if (!p) return;
    if (p.type === 'Identifier') vak(p.name).vaag = true;
    else if (p.type === 'AssignmentPattern') parameter(p.left);
    else if (p.type === 'ObjectPattern') for (const x of p.properties) parameter(x.value || x.argument);
    else if (p.type === 'ArrayPattern') for (const x of p.elements) parameter(x);
    else if (p.type === 'RestElement') parameter(p.argument);
  }
  /* Een knoop die een naam bindt. Pas als de hele boom langs is gekomen, zijn de
     vragen hieronder te stellen: `const` en gebruik staan niet op volgorde. */
  function onthoud(n) {
    if (n.type === 'VariableDeclarator') {
      if (!n.init) return;
      if (n.id.type === 'Identifier') { vak(n.id.name).knopen.push(n.init); return; }
      if (n.id.type !== 'ObjectPattern') return;
      for (const p of n.id.properties) {
        const doel = p.value && p.value.type === 'AssignmentPattern' ? p.value.left : p.value;
        if (!doel || doel.type !== 'Identifier') continue;
        if (!uitPatroon.has(doel.name)) uitPatroon.set(doel.name, []);
        uitPatroon.get(doel.name).push({ lid: sleutelNaam(p), van: n.init });
      }
    } else if (n.params) for (const p of n.params) parameter(p);
    else if (n.type === 'AssignmentExpression' && n.operator === '=' && n.left.type === 'Identifier')
      vak(n.left.name).knopen.push(n.right);
  }

  /* Welke module staat hier? 'node:crypto', 'webcrypto' (het subtle-object),
     'https', 'tls', 'http2', of null. */
  function moduleVan(n, diep = 0) {
    if (!n || diep > 6) return null;
    if (n.type === 'Identifier') {
      for (const b of gebonden(n.name)) { const m = moduleVan(b, diep + 1); if (m) return m; }
      for (const p of uitPatroon.get(n.name) || []) {
        if (p.lid === 'subtle') return 'webcrypto';
        if (p.lid === 'webcrypto') return 'node:crypto';
      }
      if (n.name === 'subtle') return 'webcrypto';
      return /^(?:node|web)?crypto(?:node)?$/i.test(n.name) ? 'node:crypto' : null;
    }
    if (n.type === 'MemberExpression') {
      const lid = naamVan(n);
      if (lid === 'subtle') return 'webcrypto';
      return lid === 'crypto' || lid === 'webcrypto' ? 'node:crypto' : null;
    }
    if (n.type === 'CallExpression') {
      if (n.callee.type === 'Identifier' && n.callee.name === 'require') return requireVan(n.arguments[0]);
      return n.callee.type === 'Identifier' && n.callee.name === 'subtle' ? 'webcrypto' : null;
    }
    if (n.type === 'LogicalExpression') return moduleVan(n.right, diep + 1) || moduleVan(n.left, diep + 1);
    if (n.type === 'ConditionalExpression') {
      const a = moduleVan(n.consequent, diep + 1), b = moduleVan(n.alternate, diep + 1);
      return TLS_MODULE.has(a) ? a : TLS_MODULE.has(b) ? b : a || b;
    }
    return null;
  }
  function requireVan(arg) {
    if (arg && arg.type === 'ConditionalExpression') return requireVan(arg.consequent) || requireVan(arg.alternate);
    const naam = (tekstVan(arg) || '').replace(/^node:/, '');
    return naam === 'crypto' ? 'node:crypto' : TLS_MODULE.has(naam) ? naam : null;
  }
  /* De module en de werkelijke naam achter een aanroep. promisify(f) is f. */
  const inPromise = n => n.type === 'CallExpression' && n.arguments[0] && (n.callee.name || naamVan(n.callee)) === 'promisify' ? n.arguments[0] : null;
  function herkomst(callee, diep = 0) {
    const kern = inPromise(callee);
    if (kern && diep < 6) return herkomst(kern, diep + 1);
    if (callee.type === 'Identifier') {
      for (const p of uitPatroon.get(callee.name) || []) {
        const m = moduleVan(p.van);
        if (m && p.lid) return { module: m, naam: p.lid };
      }
      for (const b of gebonden(callee.name)) {
        if (b.type === 'MemberExpression') { const m = moduleVan(b.object); if (m) return { module: m, naam: naamVan(b) }; }
        else if (inPromise(b) && diep < 6) { const h = herkomst(b, diep + 1); if (h.module) return h; }
      }
      return { module: null, naam: callee.name };
    }
    if (callee.type !== 'MemberExpression') return { module: null, naam: null };
    return { module: moduleVan(callee.object), naam: naamVan(callee) };
  }

  /* De algoritmen die een argument noemt, of null als dat niet vastligt. Een
     keuze (a ? 'rsa' : 'ec') is opgelost als beide takken dat zijn. */
  function algoritmen(n, diep = 0) {
    if (!n || diep > 6) return null;
    const t = tekstVan(n);
    if (t !== null) { const l = labelsIn(t); return l.length ? l : null; }
    if (n.type === 'ObjectExpression') return algoritmen(eigenschap(n, 'name'), diep + 1);
    if (n.type === 'Identifier') return samen(vast(n.name).map(b => algoritmen(b, diep + 1)));
    if (n.type === 'ConditionalExpression') return samen([algoritmen(n.consequent, diep + 1), algoritmen(n.alternate, diep + 1)]);
    if (n.type === 'LogicalExpression') return samen([algoritmen(n.left, diep + 1), algoritmen(n.right, diep + 1)]);
    return null;
  }
  const samen = lijst => lijst.length && lijst.every(Boolean) ? [...new Set(lijst.flat())] : null;

  /* Het type van een sleutel, uit dezelfde of uit de makende aanroep. */
  function sleuteltype(n, diep = 0) {
    if (!n || diep > 8) return null;
    if (n.type === 'Identifier') {
      const uit = (uitPatroon.get(n.name) || []).filter(p => /^(?:private|public)Key$/.test(p.lid || ''));
      if (uit.length) return bind.has(n.name) ? null : samen(uit.map(p => sleuteltype(p.van, diep + 1)));
      return samen(vast(n.name).map(b => sleuteltype(b, diep + 1)));
    }
    if (n.type === 'MemberExpression') return /^(?:private|public)Key$/.test(naamVan(n) || '') ? sleuteltype(n.object, diep + 1) : null;
    if (n.type === 'ConditionalExpression') return samen([sleuteltype(n.consequent, diep + 1), sleuteltype(n.alternate, diep + 1)]);
    if (n.type === 'AwaitExpression') return sleuteltype(n.argument, diep + 1);
    if (n.type === 'ObjectExpression') {
      const kty = eigenschap(n, 'kty');
      if (kty) return algoritmen(eigenschap(n, 'crv')) || algoritmen(kty);
      if (eigenschap(n, 'dsaEncoding')) return ['ECDSA'];
      return sleuteltype(eigenschap(n, 'key'), diep + 1);
    }
    if (n.type !== 'CallExpression') return null;
    const h = herkomst(n.callee);
    if (/^generateKeyPair(?:Sync)?$/.test(h.naam || '')) return algoritmen(n.arguments[0]);
    if (h.module === 'webcrypto' && h.naam === 'generateKey') return algoritmen(n.arguments[0]);
    if (/^create(?:Private|Public)Key$/.test(h.naam || '')) return sleuteltype(n.arguments[0], diep + 1);
    return null;
  }
  /* Het begin van een adres, voor zover dat vastligt. */
  function begin(n, diep = 0) {
    if (!n || diep > 6) return null;
    const t = tekstVan(n);
    if (t !== null) return t;
    if (n.type === 'TemplateLiteral') return n.quasis[0].cooked || begin(n.expressions[0], diep + 1);
    if (n.type === 'BinaryExpression' && n.operator === '+') return begin(n.left, diep + 1);
    if (n.type === 'Identifier' && vast(n.name).length === 1) return begin(vast(n.name)[0], diep + 1);
    return null;
  }
  return { onthoud, herkomst, moduleVan, algoritmen, sleuteltype, begin };
}

/* ------------------------------------------- waar staat een kort woord in? */

const CRYPTOPLEK = /^(?:kty|type|key_?type|sleuteltype|soort|subject_?type|name|alg|algorithms?|algoritmen?|crv|curve|named_?curve|asymmetrickeytype)$/i;
/* 'EC' en 'rsa' tellen alleen als de plek zegt dat het om een sleuteltype gaat:
   een veld of vergelijking met zo'n naam, of een aanroep van node:crypto. Een
   landenlijst of een testnaam is dat niet. */
function opCryptoplek(pad, knoop) {
  for (let i = pad.length - 1, kind = knoop; i >= 0; kind = pad[i--]) {
    const n = pad[i];
    if (n.type === 'ConditionalExpression') continue;
    if (n.type === 'LogicalExpression') {                              // o.subjectType || 'ec'
      const ander = n.left === kind ? n.right : n.left;
      if (CRYPTOPLEK.test(ander.name || naamVan(ander) || '')) return true;
      continue;
    }
    if (n.type === 'Property') return n.value === kind && CRYPTOPLEK.test(sleutelNaam(n) || '');
    if (n.type === 'VariableDeclarator') return CRYPTOPLEK.test(n.id.name || '');
    if (n.type === 'AssignmentExpression') return CRYPTOPLEK.test(n.left.name || naamVan(n.left) || '');
    if (n.type === 'BinaryExpression') {
      const ander = n.left === kind ? n.right : n.left;
      return CRYPTOPLEK.test(ander.name || naamVan(ander) || '');
    }
    if (n.type === 'CallExpression' || n.type === 'NewExpression')
      return n.callee !== kind && AANROEPEN.has(n.callee.name || naamVan(n.callee));
    return false;
  }
  return false;
}

/* ------------------------------------------------------------- de treffers */

function leesAanroep(node, naam, lezer) {
  const args = node.arguments || [], h = lezer.herkomst(node.callee);
  const echt = AANROEPEN.has(h.naam) ? h.naam : naam;
  const t = { lijn: node.lijn, soort: 'aanroepkandidaat', operatie: echt,
    algoritme: tekstVan(args[0]) === null ? null : labelVan(tekstVan(args[0])), binding: 'niet_opgelost',
    herkomst: h.module === 'webcrypto' || h.module === 'node:crypto' ? h.module : 'onbekend' };
  if (t.herkomst === 'webcrypto') {
    if (!(echt in WEB_ALG)) return t;
    t.opgelost = lezer.algoritmen(args[WEB_ALG[echt]]);
    t.sleutel = echt === 'digest' || (t.opgelost || []).some(l => GEDEELD.has(l) || /^AES/.test(l)) ? 'symmetrisch' : 'asymmetrisch';
    return t;
  }
  // Een eigen functie die `encrypt` heet, of `.digest()` op een lopende hash.
  if (t.herkomst === 'onbekend' && !EIGEN_NAAM.has(echt)) return t;
  if (NODE_SYM.has(echt)) {
    t.sleutel = 'symmetrisch';
    t.opgelost = NODE_SYM.get(echt) ? [NODE_SYM.get(echt)] : lezer.algoritmen(args[0]);
    return t;
  }
  if (!NODE_ASYM.has(echt)) return t;
  t.sleutel = 'asymmetrisch';
  if (NODE_ASYM.get(echt)) t.opgelost = [NODE_ASYM.get(echt)];
  else if (/^generateKeyPair/.test(echt)) t.opgelost = lezer.algoritmen(args[0]);
  else if (echt === 'sign' || echt === 'verify') t.opgelost = lezer.sleuteltype(args[2]) || genoemd(lezer.algoritmen(args[0]));
  else if (echt === 'createSign' || echt === 'createVerify') t.opgelost = genoemd(lezer.algoritmen(args[0]));
  else if (echt === 'diffieHellman') t.opgelost = lezer.sleuteltype(eigenschap(args[0], 'privateKey')) || lezer.sleuteltype(eigenschap(args[0], 'publicKey'));
  else t.opgelost = lezer.sleuteltype(args[0]);
  return t;
}
/* 'RSA-SHA256' noemt het sleuteltype, 'sha256' niet. */
const genoemd = labels => labels && labels.every(l => /^(?:RSA|ECDSA)/.test(l)) ? labels : null;

function scanJs(bron) {
  const lezer = maakLezer(), treffers = [], aanroepen = [], opties = [];
  const meld = (lijn, soort, rest) => treffers.push({ lijn, soort, ...rest });
  loop(parse(bron), (node, pad) => {
    lezer.onthoud(node);
    if (node.type === 'CallExpression' || node.type === 'NewExpression') aanroepen.push(node);
    else if (node.type === 'Property') { opties.push({ lijn: node.lijn, naam: sleutelNaam(node), waarde: node.value }); leesVeldnaam(node, pad, meld); }
    else if (node.type === 'AssignmentExpression' && node.left.type === 'MemberExpression')
      opties.push({ lijn: node.lijn, naam: naamVan(node.left), waarde: node.right });
    else if (node.type === 'ArrayExpression') arrayAlsOpdracht(node, pad, treffers);
    else if (node.type === 'Identifier') leesNaam(node, pad, meld);
    else if (node.type === 'MemberExpression') { if (/^RTG_TLS/.test(naamVan(node) || '')) meld(node.lijn, 'instelling', { instelling: naamVan(node), waarde: null }); }
    else if (node.type === 'Literal' || node.type === 'TemplateLiteral') leesTekst(node, pad, meld, treffers);
  });
  for (const a of aanroepen) leesCall(a, lezer, meld, treffers);
  for (const o of opties) leesOptie(o, meld, lezer);
  return afronden(treffers);
}

/* Twee namen zijn zelf al een eindpunt. RTCPeerConnection, behalve waar hij
   wordt overschreven (de Magnaat-sandbox zet hem uit). En `fetch` als WAARDE:
   `const haal = fetchFn || global.fetch` belt net zo goed naar buiten, alleen
   heet de aanroep daarna anders. */
function leesNaam(node, pad, meld) {
  const ouder = pad[pad.length - 1] || {}, lid = ouder.type === 'MemberExpression' && ouder.property === node && !ouder.computed;
  const plek = lid ? pad[pad.length - 2] || {} : ouder, zelf = lid ? ouder : node;
  if (RTC.test(node.name) && !(plek.type === 'AssignmentExpression' && plek.left === zelf)) meld(node.lijn, 'eindpunt', { protocol: 'WebRTC' });
  if (node.name !== 'fetch' || (lid && !/^(?:global|globalThis|window|self)$/.test(ouder.object.name || ''))) return;
  if (plek.type === 'CallExpression' && plek.callee === zelf) return;           // leesCall ziet hem
  if (plek.type === 'Property' && plek.value !== zelf) return;
  if (['LogicalExpression', 'ConditionalExpression', 'VariableDeclarator', 'AssignmentPattern', 'AssignmentExpression', 'Property',
    'CallExpression', 'ReturnStatement', 'ArrowFunctionExpression'].includes(plek.type) && plek.test !== zelf)
    meld(node.lijn, 'eindpunt', { protocol: 'TLS-client', doel: 'niet_opgelost' });
}

/* Een tabel als { RS256: {...}, ES256: {...} } noemt zijn algoritmen zonder quotes
   (server/sso/jwt.js). Alleen de namen waar een migratie over gaat: een veld dat
   `sha256` heet is meestal een uitkomst en geen keuze. */
function veldlabel(naam) {
  const label = dubbelzinnig(naam) ? null : labelVan(naam);
  return label && !['hash', 'symmetrisch'].includes(klasseVan(label)) ? label : null;
}
function leesVeldnaam(node, pad, meld) {
  if (node.shorthand || node.computed || node.key.type !== 'Identifier' || (pad[pad.length - 1] || {}).type !== 'ObjectExpression') return;
  const label = veldlabel(node.key.name);
  if (label) meld(node.lijn, 'algoritmeverwijzing', { algoritme: label });
}

function leesTekst(node, pad, meld, treffers) {
  const tekst = tekstVan(node);
  if (tekst !== null) for (const label of labelsIn(tekst))
    meld(node.lijn, dubbelzinnig(tekst) && !opCryptoplek(pad, node) ? 'dubbelzinnig' : 'algoritmeverwijzing', { algoritme: label });
  if (tekst === null && node.type !== 'TemplateLiteral') return;
  const heel = tekst !== null ? tekst.replace(/\\n/g, '\n').replace(/\\(['"\\])/g, '$1') : node.quasis.map(q => q.cooked).join('$X');
  if (SHELLTEKST.test(heel)) for (const t of scanTekst(heel, { vorm: 'regels', eersteLijn: node.lijn })) treffers.push({ ...t, via: 'string' });
}

function leesCall(node, lezer, meld, treffers) {
  const c = node.callee, args = node.arguments || [];
  const naam = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' ? naamVan(c) : null;
  const h = lezer.herkomst(c);
  if (AANROEPEN.has(naam) || (h.module && AANROEPEN.has(h.naam))) treffers.push(leesAanroep(node, naam, lezer));
  if (naam === 'require' && TLS_MODULE.has(lezer.moduleVan(node))) meld(node.lijn, 'tlsmodule', {});
  if (TLS_MODULE.has(h.module) && TLS_ROL[h.module][h.naam]) meld(node.lijn, 'eindpunt', { protocol: TLS_ROL[h.module][h.naam] });
  if (h.module === 'tls' && h.naam === 'TLSSocket') {
    // De opties staan hier rechtstreeks of in een Object.assign({ isServer: true }, ...).
    const plekken = args[1] && args[1].type === 'CallExpression' ? args[1].arguments : [args[1]];
    const server = plekken.map(p => eigenschap(p, 'isServer')).find(Boolean);
    meld(node.lijn, 'eindpunt', { protocol: server && server.raw === 'true' ? 'TLS-server' : 'TLS-client' });
  }
  if (NAAR_BUITEN.has(h.naam)) {
    const adres = lezer.begin(args[0]);
    if (adres === null || /^(?:https|wss):/i.test(adres)) meld(node.lijn, 'eindpunt', { protocol: 'TLS-client', doel: adres === null ? 'niet_opgelost' : 'https' });
  }
  if ((naam === 'get' || naam === 'create') && naamVan(c.object) === 'credentials') meld(node.lijn, 'eindpunt', { protocol: 'WebAuthn' });
  if (naam === 'subscribe' && naamVan(c.object) === 'pushManager') meld(node.lijn, 'eindpunt', { protocol: 'Web Push' });
}

function leesOptie({ lijn, naam, waarde: v }, meld, lezer) {
  if (naam === 'alg' && v && v.type === 'UnaryExpression' && v.operator === '-') {
    const label = labelVanCose('-' + (v.argument || {}).raw);
    if (label) meld(lijn, 'algoritmeverwijzing', { algoritme: label });
  }
  if (!TLS_OPTIE.has(naam)) return;
  const waarde = lezer.begin(v);
  // `minVersion: '0.1.0'` van een workspacemodule is geen TLS-instelling.
  if (waarde === null || vasteWaarde(waarde) !== null)
    meld(lijn, 'instelling', { instelling: naam, waarde: waarde === null ? null : vasteWaarde(waarde) });
}

/* Een bestand dat een TLS-module laadt en verder niets herkenbaars doet, is geen
   bestand zonder TLS. En een optie als `groups: x` zegt alleen iets over TLS in
   een bestand waar verder ook TLS in zit; `ecdhCurve: x` altijd, want dat woord
   bestaat nergens anders. */
const ALLEEN_TLS = /^(?:RTG_TLS|ecdhCurve$|sigalgs$|DEFAULT_)/;
function afronden(treffers) {
  const module = treffers.find(t => t.soort === 'tlsmodule');
  const rand = treffers.some(t => t.soort === 'eindpunt' && /^TLS/.test(t.protocol));
  const tls = module || treffers.some(t => t.soort === 'instelling' && t.waarde !== null);
  const uit = treffers.filter(t => t.soort !== 'tlsmodule' && (t.soort !== 'instelling' || t.waarde !== null || tls || ALLEEN_TLS.test(t.instelling)));
  if (module && !rand) uit.push({ lijn: module.lijn, soort: 'eindpunt', protocol: 'TLS (rol niet opgelost)' });
  const gezien = new Set();
  return uit.sort((a, b) => a.lijn - b.lijn).filter(t => {
    if (t.soort !== 'eindpunt') return true;
    const k = t.lijn + t.protocol;
    return !gezien.has(k) && gezien.add(k);
  });
}

/* spawnSync('openssl', ['req', ...]) en ['run', beeld, 'openssl', 'req', ...].
   Een naam als 'age' of 'ssh' telt alleen in een aanroep die iets start. */
function arrayAlsOpdracht(node, pad, treffers) {
  const ouder = pad[pad.length - 1] || {};
  const woord = n => ({ tekst: tekstVan(n) === null ? '$?' : tekstVan(n), lijn: (n || node).lijn || node.lijn });
  let woorden = node.elements.map(woord), van = woorden.findIndex(w => /(?:^|\/)openssl$/.test(w.tekst));
  if (ouder.type === 'CallExpression' && ouder.arguments[1] === node) {
    const programma = (tekstVan(ouder.arguments[0]) || '').split('/').pop();
    const start = /spawn|exec/i.test(ouder.callee.name || naamVan(ouder.callee) || '');
    if (programma === 'openssl' || (start && PROGRAMMAS.includes(programma))) { woorden = [woord(ouder.arguments[0]), ...woorden]; van = 0; }
  }
  if (van >= 0) for (const t of scanWoorden(woorden.slice(van))) treffers.push({ ...t, via: 'argumentenlijst' });
}

module.exports = { scanJs, veldlabel, AANROEPEN, NAAR_BUITEN };
