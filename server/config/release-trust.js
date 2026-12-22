'use strict';

// No keys are supplied by statements. The three fixed repository anchors define
// authority; domain separation additionally prevents cross-protocol replay.
/* HET TWEEDE ANKER IS EEN RATEL. Elke rol kan naast zijn Ed25519-anker een
   ML-DSA-87-anker krijgen. Zodra dat bestand er staat, telt voor die rol alleen
   nog een handtekening van BEIDE sleutels, onder een eigen v2-domein. Er is geen
   schakelaar terug: een tweede anker dat er wel staat maar niet deugt, is een
   fout en nooit "dan maar alleen Ed25519". Zolang het ontbreekt werkt de rol
   zoals hij deed, en zegt gat() dat hardop. Zie deploy/TRUST.md. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const hybride = require('../lib/hybride-handtekening');
const PROFIEL = 'ed25519+ml-dsa-87';
const ROLES = Object.freeze({
  BUILD: Object.freeze({ domain:'RTG:BUILD:v1', publicFile:'deploy/release-sleutel.pub', secret:'RTG_RELEASE_SIGN_KEY',
    hybride:Object.freeze({ domain:'RTG:BUILD:v2', publicFile:'deploy/release-sleutel.mldsa87.pub', secret:'RTG_RELEASE_SIGN_KEY_PQ' }) }),
  EVIDENCE: Object.freeze({ domain:'RTG:EXTERNAL-EVIDENCE:v1', publicFile:'deploy/evidence-sleutel.pub', secret:'RTG_EVIDENCE_SIGN_KEY',
    hybride:Object.freeze({ domain:'RTG:EXTERNAL-EVIDENCE:v2', publicFile:'deploy/evidence-sleutel.mldsa87.pub', secret:'RTG_EVIDENCE_SIGN_KEY_PQ' }) }),
  PROMOTION: Object.freeze({ domain:'RTG:PROMOTION:v1', publicFile:'deploy/promotie-sleutel.pub', secret:'RTG_PROMOTION_SIGN_KEY',
    hybride:Object.freeze({ domain:'RTG:PROMOTION:v2', publicFile:'deploy/promotie-sleutel.mldsa87.pub', secret:'RTG_PROMOTION_SIGN_KEY_PQ' }) })
});
const KLASSIEK = /^[A-Za-z0-9+/]{86}==$/;
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function role(name) {
  if (!Object.hasOwn(ROLES, name)) throw new Error('Onbekende release-trustrol.');
  return ROLES[name];
}
const onderDomein = (domein, bytes) => Buffer.concat([Buffer.from(domein + '\0', 'utf8'), Buffer.from(bytes)]);
function framed(name, bytes) { return onderDomein(role(name).domain, bytes); }

/* `key` komt van authorizedPrivate(): een Ed25519-sleutel, of voor een rol met
   twee ankers het hele stel. Dan tekenen beide, en anders geen van beide. */
function sign(name, bytes, key) {
  const entry = role(name);
  if (key && key.hybride) {
    if (key.naam !== name) throw new Error('Deze sleutels horen bij de rol ' + key.naam + ' en niet bij ' + name + '.');
    return hybride.teken({ domein:entry.hybride.domain, set:key.set, prive:key.prive }, bytes);
  }
  if (!key || key.type !== 'private' || key.asymmetricKeyType !== 'ed25519')
    throw new Error('De rolsleutel moet een private Ed25519-sleutel zijn.');
  return crypto.sign(null, framed(name, bytes), key).toString('base64');
}

/* Geef het HELE anker uit anchors() mee. Een hybride anker keurt alleen beide
   helften onder het v2-domein; een losse Ed25519-sleutel kent alleen v1. Kan deze
   Node ML-DSA niet nakijken, dan gooit dit (isRuntimeFout) in plaats van "nee". */
function keur(entry, bytes, signature, anker) {
  if (anker && anker.hybride) return hybride.verifieer({ domein:entry.hybride.domain, set:anker.set }, bytes, signature);
  try {
    const key = anker && anker.key ? anker.key : anker;
    const publicKey = key && key.type === 'public' ? key : crypto.createPublicKey(key);
    if (publicKey.asymmetricKeyType !== 'ed25519' || !KLASSIEK.test(String(signature || '')))
      return false;
    const sig = Buffer.from(signature, 'base64');
    return sig.length === 64 && crypto.verify(null, onderDomein(entry.domain, bytes), publicKey, sig);
  } catch { return false; }
}
function verify(name, bytes, signature, anker) {
  const entry = role(name);
  return !(anker && anker.naam && anker.naam !== name) && keur(entry, bytes, signature, anker);
}
/* Voor wie klachten verzamelt: { ok, code, uitleg }. `uitleg` plakt achter de klacht
   en zegt wanneer het niet aan de sleutel ligt: deze Node kan het niet nakijken, of de
   handtekening is klassiek terwijl de rol er twee vraagt. `code` zegt hetzelfde voor
   een machine. Afgekeurd is het in beide gevallen. */
function beoordeel(name, bytes, signature, anker) {
  try {
    const ok = verify(name, bytes, signature, anker);
    if (ok || !anker || !anker.hybride || !KLASSIEK.test(String(signature || ''))) return { ok, code:'', uitleg:'' };
    return { ok, code:'ALLEEN_ED25519', uitleg:' (alleen Ed25519; sinds zijn tweede anker vraagt ' + name + ' beide handtekeningen, zie deploy/TRUST.md)' };
  } catch (e) { if (!hybride.isRuntimeFout(e)) throw e; return { ok:false, code:e.code, uitleg:' (' + e.message + ')' }; }
}

function leesSleutelbestand(file) {
  let fd;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > 16384) throw new Error();
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const bytes = fs.readFileSync(fd);
    if (bytes.length !== stat.size || fs.fstatSync(fd).size !== stat.size) throw new Error();
    // createPublicKey also accepts a private PEM: reject that before parsing.
    if (!hybride.PEM_PUBLIEK.test(bytes.toString('ascii'))) throw new Error();
    return bytes;
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}
function readPublic(file) {
  try {
    const bytes = leesSleutelbestand(file), key = crypto.createPublicKey(bytes);
    if (key.asymmetricKeyType !== 'ed25519') throw new Error();
    return { key, bytes, der:key.export({ type:'spki', format:'der' }) };
  } catch { throw new Error('Publiek Ed25519-vertrouwensanker ontbreekt of is ongeldig: ' + path.basename(file) + '.'); }
}
/* Alleen "het bestand is er niet" telt als afwezig. Een map, een link, een leeg
   bestand of geen leesrecht is een anker dat niet deugt. */
function tweedeAnker(file, klassiekDer) {
  if (!fs.lstatSync(file, { throwIfNoEntry:false })) return null;
  try { return hybride.sleutelset(PROFIEL, [klassiekDer, leesSleutelbestand(file)]); }
  catch { throw new Error('Publiek ML-DSA-87-vertrouwensanker is ongeldig: ' + path.basename(file) + '. Deze rol valt niet terug op alleen Ed25519.'); }
}
/* Wie de Ed25519-helft los uit een hybride anker haalt, gaat op een helft
   controleren. Dat mag niet per ongeluk lukken. */
const NIET_LOS = { get() { throw new Error('Deze rol heeft twee ankers: geef het hele anker door, geen losse sleutel.'); } };
function leesAnker(root, entry, naam) {
  const klassiek = readPublic(path.join(root, entry.publicFile));
  const set = tweedeAnker(path.join(root, entry.hybride.publicFile), klassiek.der);
  if (!set) return { naam, hybride:false, domein:entry.domain, algoritme:'ed25519', sha256:sha256(klassiek.bytes),
    vingerafdrukken:[{ algoritme:'ed25519', sha256:sha256(klassiek.der) }], ...klassiek };
  return Object.defineProperties({ naam, hybride:true, domein:entry.hybride.domain, algoritme:PROFIEL, sha256:set.sha256,
    vingerafdrukken:set.sleutels.map(s => ({ algoritme:s.algoritme, sha256:s.sha256 })), set },
  { key:NIET_LOS, bytes:NIET_LOS, der:NIET_LOS });
}
function anchors(root) {
  const result = {};
  for (const [name, entry] of Object.entries(ROLES)) result[name] = leesAnker(root, entry, name);
  const verschillend = i => {
    const af = Object.values(result).map(a => a.vingerafdrukken[i]).filter(Boolean).map(v => v.sha256);
    return new Set(af).size === af.length;
  };
  if (!verschillend(0)) throw new Error('Build, evidence en promotie vereisen drie verschillende Ed25519-sleutels.');
  if (!verschillend(1)) throw new Error('Build, evidence en promotie vereisen verschillende ML-DSA-87-sleutels.');
  return result;
}
/* Welke rollen tekenen nog met alleen Ed25519? Leeg als er niets ontbreekt. */
function gat(ankers) {
  const rollen = Object.keys(ankers).filter(naam => !ankers[naam].hybride);
  return rollen.length ? 'nog alleen Ed25519, zonder ML-DSA-87-anker: ' + rollen.join(', ') + ' (zie deploy/TRUST.md)' : '';
}

function privateKey(name, env) {
  const secret = role(name).secret;
  const value = String((env || process.env)[secret] || '');
  if (!value) throw new Error(secret + ' ontbreekt.');
  try {
    const key = crypto.createPrivateKey(value.includes('BEGIN') ? value : Buffer.from(value, 'base64'));
    if (key.asymmetricKeyType !== 'ed25519') throw new Error();
    return key;
  } catch { throw new Error(secret + ' is geen geldige private Ed25519-sleutel.'); }
}
function authorizedPrivate(root, name, env) {
  const known = anchors(root)[name], entry = role(name);
  if (known.hybride) {
    const prive = hybride.privaten(known.set, [entry, entry.hybride].map(e => ({ naam:e.secret, waarde:(env || process.env)[e.secret] })));
    return Object.freeze({ type:'private', hybride:true, naam:name, set:known.set, prive });
  }
  const key = privateKey(name, env);
  const actual = crypto.createPublicKey(key).export({ type:'spki', format:'der' });
  if (!actual.equals(known.der))
    throw new Error(entry.secret + ' hoort niet bij het vaste vertrouwensanker voor ' + name + '.');
  return key;
}
module.exports = { ROLES, PROFIEL, MAX_HANDTEKENING:hybride.MAX_REGEL_BYTES, role, framed, sign, keur, verify, beoordeel,
  isRuntimeFout:hybride.isRuntimeFout, readPublic, leesAnker, anchors, gat, privateKey, authorizedPrivate };
