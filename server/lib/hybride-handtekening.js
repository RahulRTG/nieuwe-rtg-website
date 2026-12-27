/* ============================================================================
   TWEE HANDTEKENINGEN ONDER EEN STUK, EN BEIDE MOETEN KLOPPEN.

   De publieke Ed25519-sleutels staan in deploy/. Een kwantumcomputer die groot
   genoeg is, rekent daar de private helft uit en tekent daarna elke release.
   ML-DSA-87 (FIPS 204) heeft dat gat niet, maar is te jong om er alleen op te
   vertrouwen. Daarom allebei: een aanvaller moet ze allebei breken.
   Met opzet neemt hier niets met een van de twee genoegen.

   WAT ER GETEKEND WORDT. domein 00 profiel 00 SHA-256(elke publieke sleutel,
   SPKI DER, in de volgorde van het profiel) en dan de inhoud. Stelsels en
   sleutels staan dus ONDER de handtekening: een helft uit een ander paar of een
   ander profiel past nergens anders bij.

   WIE HET PROFIEL KIEST. De verifieerder, via zijn eigen vaste sleutels. Een
   document mag zeggen waarmee het getekend is, maar beslist dat niet. Een
   nieuw stelsel is een regel in PROFIELEN en een nieuw anker.

   EEN NODE DIE HET NIET KAN. ML-DSA tekenen gaat pas vanaf Node 24.7. Node 22
   met OpenSSL 3.5 kan alleen controleren en kent de sleutel niet bij naam; daarom
   herkennen we hem aan het begin en de lengte van zijn SPKI. Wat een Node niet
   kan is een FOUT met code HYBRIDE_RUNTIME en nooit `false`: "ik kon het niet
   nakijken" is iets anders dan "dit is vals". De context-optie van ML-DSA
   gebruiken we niet: Node 22 negeert hem stil, en het domein staat al in de
   getekende bytes.

   Alle rekenwerk zit in node:crypto (OpenSSL); hier staat alleen de opmaak.
   ========================================================================== */
'use strict';
const crypto = require('node:crypto');

const VERSIE = 'v2';
const STELSELS = Object.freeze({
  ed25519: Object.freeze({ algoritme:'ed25519', naam:'Ed25519', tekentVanaf:'22.13',
    begin:'302a300506032b6570032100', spkiBytes:44, handtekeningBytes:64 }),
  mldsa87: Object.freeze({ algoritme:'ml-dsa-87', naam:'ML-DSA-87', tekentVanaf:'24.7',
    begin:'30820a32300b060960864801650304031303820a2100', spkiBytes:2614, handtekeningBytes:4627 })
});
const PROFIELEN = Object.freeze({
  'ed25519+ml-dsa-87': Object.freeze([STELSELS.ed25519, STELSELS.mldsa87])
});
const PEM_PUBLIEK = /^-----BEGIN PUBLIC KEY-----\r?\n([A-Za-z0-9+/=\r\n]+)\r?\n-----END PUBLIC KEY-----\s*$/;
const base64Lengte = bytes => 4 * Math.ceil(bytes / 3);
/* De langste regel van een profiel plus regeleinde: de grens voor wie een
   .sig-bestand inleest. */
const MAX_REGEL_BYTES = 2 + Math.max(...Object.values(PROFIELEN).map(delen =>
  VERSIE.length + delen.reduce((som, deel) => som + 1 + base64Lengte(deel.handtekeningBytes), 0)));

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest();
const fout = (code, tekst) => Object.assign(new Error(tekst), { code });
const runtimeFout = (stelsel, wat) => fout('HYBRIDE_RUNTIME', 'Deze Node (' + process.version + ', OpenSSL ' +
  process.versions.openssl + ') kan niet met ' + stelsel.naam + ' ' + wat + '; gebruik Node ' + stelsel.tekentVanaf + ' of nieuwer.');
const isRuntimeFout = e => !!e && e.code === 'HYBRIDE_RUNTIME';

function profiel(naam) {
  if (typeof naam !== 'string' || !Object.hasOwn(PROFIELEN, naam)) throw fout('HYBRIDE_PROFIEL', 'Onbekend handtekeningprofiel.');
  return PROFIELEN[naam];
}
function eisAantal(naam, delen, lijst, wat, soort) {
  if (!Array.isArray(lijst) || lijst.length !== delen.length)
    throw fout('HYBRIDE_SLEUTEL', 'Het profiel ' + naam + ' ' + wat + ' ' + delen.length + ' ' + soort + ' sleutels.');
}
const vormKlopt = (stelsel, der) => der.length === stelsel.spkiBytes &&
  der.subarray(0, stelsel.begin.length / 2).toString('hex') === stelsel.begin;
const spkiVan = sleutel => sleutel.export({ type:'spki', format:'der' });
const leesSpki = der => crypto.createPublicKey({ key:der, format:'der', type:'spki' });

/* Kan deze Node met dit stelsel TEKENEN? Alleen dan noemt hij het bij naam. Een
   sleutel van nullen is genoeg: er wordt alleen gelezen. */
function kanTekenen(stelsel) {
  try {
    const begin = Buffer.from(stelsel.begin, 'hex');
    return leesSpki(Buffer.concat([begin, Buffer.alloc(stelsel.spkiBytes - begin.length)])).asymmetricKeyType === stelsel.algoritme;
  } catch (e) { return false; }
}

/* PEM (tekst of bytes), SPKI DER of een publiek KeyObject. Het PEM lezen we zelf:
   zo is een anker ook leesbaar op een Node die er niet mee rekent. */
function publiek(stelsel, invoer) {
  let der;
  if (invoer && invoer.type === 'public') der = spkiVan(invoer);
  else {
    const bytes = Buffer.isBuffer(invoer) ? invoer : Buffer.from(String(invoer || ''), 'latin1');
    const pem = PEM_PUBLIEK.exec(bytes.toString('latin1'));
    der = pem ? Buffer.from(pem[1], 'base64') : bytes;
  }
  if (!vormKlopt(stelsel, der)) throw fout('HYBRIDE_SLEUTEL', 'Geen geldige publieke ' + stelsel.naam + '-sleutel.');
  return Object.freeze({ algoritme:stelsel.algoritme, der, sha256:sha256(der).toString('hex') });
}

/* De vaste publieke sleutels van een verifieerder, in de volgorde van het
   profiel. `sha256` is de vingerafdruk van het stel. */
function sleutelset(naam, sleutels) {
  const delen = profiel(naam);
  eisAantal(naam, delen, sleutels, 'heeft', 'publieke');
  const vast = Object.freeze(delen.map((stelsel, i) => publiek(stelsel, sleutels[i])));
  return Object.freeze({ profiel:naam, sleutels:vast, sha256:sha256(kop(naam, vast)).toString('hex') });
}
const kop = (naam, sleutels) => Buffer.concat([Buffer.from(naam + '\0', 'utf8'), ...sleutels.map(s => sha256(s.der))]);

function getekendeBytes(domein, set, inhoud) {
  if (typeof domein !== 'string' || !/^[\x21-\x7e]{3,80}$/.test(domein)) throw fout('HYBRIDE_PROFIEL', 'Ongeldig handtekeningdomein.');
  return Buffer.concat([Buffer.from(domein + '\0', 'utf8'), kop(set.profiel, set.sleutels), Buffer.from(inhoud)]);
}

function leesPrive(waarde) {
  const bytes = waarde.includes('-----BEGIN') ? Buffer.from(waarde) : Buffer.from(waarde, 'base64');
  return bytes.includes('-----BEGIN') ? crypto.createPrivateKey(bytes)
    : crypto.createPrivateKey({ key:bytes, format:'der', type:'pkcs8' });
}
/* De private helften uit de omgeving: `geheimen` is per stelsel { naam, waarde },
   waarde als PEM of base64 daarvan. Ontbreekt er een, of hoort er een
   niet bij zijn eigen publieke sleutel, dan wordt er niets getekend. */
function privaten(set, geheimen) {
  const delen = profiel(set.profiel);
  eisAantal(set.profiel, delen, geheimen, 'tekent met', 'private');
  for (const g of geheimen) if (!g.waarde) throw fout('HYBRIDE_SLEUTEL', g.naam + ' ontbreekt.');
  return delen.map((stelsel, i) => {
    const { naam, waarde } = geheimen[i];
    if (!kanTekenen(stelsel)) throw runtimeFout(stelsel, 'tekenen');
    let sleutel, der;
    try { sleutel = leesPrive(String(waarde)); der = spkiVan(crypto.createPublicKey(sleutel)); } catch (e) { der = Buffer.alloc(0); }
    if (!vormKlopt(stelsel, der)) throw fout('HYBRIDE_SLEUTEL', naam + ' is geen geldige private ' + stelsel.naam + '-sleutel.');
    if (!der.equals(set.sleutels[i].der)) throw fout('HYBRIDE_SLEUTEL', naam + ' hoort niet bij het vaste vertrouwensanker.');
    return sleutel;
  });
}

function teken({ domein, set, prive }, inhoud) {
  const delen = profiel(set.profiel), bericht = getekendeBytes(domein, set, inhoud);
  eisAantal(set.profiel, delen, prive, 'tekent met', 'private');
  const helften = delen.map((stelsel, i) => {
    if (!prive[i] || prive[i].type !== 'private') throw fout('HYBRIDE_SLEUTEL', 'De private ' + stelsel.naam + '-sleutel ontbreekt.');
    try { return crypto.sign(null, bericht, prive[i]).toString('base64'); }
    catch (e) { throw runtimeFout(stelsel, 'tekenen'); }
  });
  const regel = [VERSIE, ...helften].join('.');
  // Meteen nakijken: zo valt een verkeerd paar hier om, niet pas bij de ontvanger.
  if (!verifieer({ domein, set }, inhoud, regel))
    throw fout('HYBRIDE_SLEUTEL', 'De private sleutels horen niet bij de vaste publieke sleutels.');
  return regel;
}

/* Een regel ASCII: v2.<base64 van helft 1>.<base64 van helft 2>. Exacte lengtes
   en een enkele schrijfwijze; al het andere is geen handtekening. */
function ontleed(delen, regel) {
  const stukken = typeof regel === 'string' && regel.length <= MAX_REGEL_BYTES ? regel.split('.') : [];
  if (stukken.length !== delen.length + 1 || stukken[0] !== VERSIE) return null;
  const helften = delen.map((stelsel, i) => {
    const bytes = Buffer.from(stukken[i + 1], 'base64');
    return bytes.length === stelsel.handtekeningBytes && bytes.toString('base64') === stukken[i + 1] ? bytes : null;
  });
  return helften.includes(null) ? null : helften;
}

/* true alleen als ELKE helft klopt. We bekijken ze alle, ook als de
   eerste fout is: zo zegt een Node die een helft niet kan nakijken dat altijd. */
function verifieer({ domein, set }, inhoud, regel) {
  const delen = profiel(set.profiel), helften = ontleed(delen, regel);
  if (!helften) return false;
  const bericht = getekendeBytes(domein, set, inhoud);
  const uitslagen = delen.map((stelsel, i) => {
    try { return crypto.verify(null, bericht, leesSpki(set.sleutels[i].der), helften[i]); }
    catch (e) { throw runtimeFout(stelsel, 'controleren'); }
  });
  return uitslagen.every(u => u === true);
}

module.exports = { PROFIELEN, PEM_PUBLIEK, MAX_REGEL_BYTES, isRuntimeFout, sleutelset, privaten, teken, verifieer };
