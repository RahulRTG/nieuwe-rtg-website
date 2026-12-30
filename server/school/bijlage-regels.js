/* School: de regels voor een bijlage bij een opdracht. Alleen rekenen en
   keuren; opslaan en wissen staat in ./opdracht-bijlage.js.

   Een foto van een kind weegt zwaarder dan zijn tekst. Daarom:

   1. DE LERAAR ZET HET AAN, per opdracht. Standaard staat het uit.
   2. ALLEEN FOTO'S EN PDF, en als de leraar dat apart aanzet een opname
      (./bijlage-opname.js). Een stem of gezicht zegt wie het is; bij een anonieme
      opdracht kan dat dus niet. Het type komt uit de bytes en niet uit wat de
      browser zegt. Elke foto wordt opnieuw geschreven zonder locatie en
      cameragegevens (media/beeld.js).
   3. GEEN BESTANDSNAAM. Die bewaren we niet: "verslag-Aya.pdf" verraadt bij
      anoniem beoordelen alsnog wie het was. Een pdf draagt de naam vaak ook
      van binnen, en die krijgen wij er niet betrouwbaar uit. Bij een anonieme
      opdracht kan er dus geen pdf mee.
   4. ALLES VERLOOPT. Het oordeel en de tekst blijven; de bijlage gaat weg. Hoe
      lang na het oordeel kiest de school (./bijlage-termijn.js); de standaard en
      de twee andere termijnen zijn van RTG. Geen ervan is een wettelijke. */
'use strict';
const { normaliseer } = require('../media/beeld');
const { inzendingen } = require('../kern/opdracht');
const { keurOpname, isOpname, OPNAMES } = require('./bijlage-opname');

const DAG = 86400000;
const PER_VERSIE = 5;
const PER_LEERLING = 30;               // per opdracht, met de gewiste erbij: een rem en geen doel
const MAX_BYTES = 4 * 1024 * 1024;     // de grens van de privéopslag (media/prive-leven.js)
const TERMIJN = { nietIngeleverd: 7, naOordeel: 180, zonderOordeel: 365 };
const KEUZES = [30, 90, 180, 365, 730];   // dagen na het oordeel, meer dan dit kan niet
const inWoorden = (d) => ({ 30: '30 dagen', 90: '3 maanden', 180: 'een half jaar', 365: 'een jaar', 730: 'twee jaar' })[d];
// een losse klas zonder school, of een school die niets koos, krijgt de standaard
const termijnVan = (sch) => (sch && KEUZES.includes(sch.bijlageDagen) ? sch.bijlageDagen : TERMIJN.naOordeel);

/* Wat een pdf meer laat doen dan bladzijden tonen. Dit leest de open delen; een
   ingepakt deel ziet deze regel niet. De virusscanner gaat eraan vooraf, en het
   scherm opent een pdf nooit zelf maar geeft hem als download. */
const ACTIEF = /\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia)\b/;

function keurBytes(buf, mime, anoniem) {
  if (!buf.length || buf.length > MAX_BYTES) return { error: 'Dit bestand is te groot. Het mag tot 4 MB zijn.' };
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') {
    if (mime !== 'application/pdf') return { error: 'Dit bestand is iets anders dan het zegt te zijn.' };
    if (anoniem) return { error: 'Deze opdracht wordt anoniem beoordeeld. In een pdf staat vaak je naam, dus stuur foto\'s van je werk.' };
    const tekst = buf.toString('latin1');
    if (/\/Encrypt\b/.test(tekst)) return { error: 'Deze pdf heeft een wachtwoord. Sla hem op zonder wachtwoord.' };
    if (ACTIEF.test(tekst)) return { error: 'In deze pdf zit meer dan tekst en beeld. Sla hem opnieuw op, of maak er foto\'s van.' };
    return { bytes: buf, mime, soort: 'pdf' };
  }
  try { const f = normaliseer(buf, mime); return { bytes: f.bytes, mime: f.mime, soort: 'foto' }; }
  catch (e) { return { error: 'Dit kunnen we niet lezen als foto of pdf. Gebruik een JPEG, een PNG of een pdf.' }; }
}

// welke opnames bij deze opdracht mogen: null, 'geluid' of 'video'
const opnameVan = (o) => (!o.anoniem && OPNAMES.includes(o.magOpname) ? o.magOpname : null);
const magIets = (o) => !!(o.magBijlagen || opnameVan(o));
function keurVoor(o, buf, mime) {
  if (!isOpname(mime)) return o.magBijlagen ? keurBytes(buf, mime, o.anoniem) : { error: 'Bij deze opdracht lever je een opname in, geen foto of pdf.' };
  if (!opnameVan(o)) return { error: 'Bij deze opdracht kun je geen opname inleveren.' };
  if (buf.length > MAX_BYTES) return { error: 'Deze opname is te groot. Maak hem korter.' };
  return keurOpname(buf, opnameVan(o));
}

const alle = (o) => Object.values(o.bijlagen || {});
const leeft = (b) => !!(b && b.klaar && b.ref && !b.wissen);
const werkMet = (o, id) => inzendingen(o).find(w => w.versies.some(v => (v.bijlagen || []).includes(id))) || null;
/* Gesproken feedback van de leraar staat bij dezelfde bijlagen, met `voor`: het
   werk waar zij over gaat. Pas met het oordeel of het terugsturen is zij `vrij`. */
const werkBij = (o, b) => (b.voor ? (Object.hasOwn(o.werk || {}, b.voor) ? o.werk[b.voor] : null) : werkMet(o, b.id));
const gesproken = (o, w) => alle(o).filter(b => b.voor === w.id && b.klaar);
// de eigen bijlagen die nog in geen enkele versie zitten
const klaargezet = (o, sleutel) => alle(o).filter(b => b.door === sleutel && leeft(b) && !werkMet(o, b.id));

/* Wat een scherm mag weten: het soort, en of (en waarom) hij weg is. */
const REDEN = { leerling: 'weggehaald door de leerling', leraar: 'weggehaald door de leraar',
  termijn: 'gewist na de bewaartermijn', gezin: 'gewist met het profiel van de leerling' };
const toonbaar = (o, ids) => (ids || []).map(id => {
  const b = Object.hasOwn(o.bijlagen || {}, id) ? o.bijlagen[id] : null;
  const uit = { id, soort: b ? b.soort : 'foto', weg: leeft(b) ? null : REDEN[b && b.wissen] || 'niet meer beschikbaar' };
  if (b && b.voor) uit.vrij = !!b.vrij;
  if (!uit.weg && b.over) uit.over = b.over; // wat er te horen of te zien is, in woorden
  return uit;
});

function verlopen(o, b, t, naOordeel) {
  const na = (iso, dagen) => t - Date.parse(iso) > dagen * DAG;
  const w = werkBij(o, b);
  if (!w || (b.voor && !b.vrij)) return na(b.at, TERMIJN.nietIngeleverd);
  return w.beoordeling ? na(w.beoordeling.at, naOordeel || TERMIJN.naOordeel) : na(b.at, TERMIJN.zonderOordeel);
}

/* De keuze bij het inleveren: alleen eigen bijlagen, of wat al in het werk van
   deze groep zat. */
function kies(o, w, sleutel, ruw) {
  if (ruw != null && !Array.isArray(ruw)) return { error: 'De lijst met bijlagen klopt niet.' };
  const ids = [...new Set((ruw || []).map(String))];
  if (ids.length > PER_VERSIE) return { error: 'Je kunt hooguit ' + PER_VERSIE + ' bijlagen meesturen.' };
  for (const id of ids) {
    const b = Object.hasOwn(o.bijlagen || {}, id) ? o.bijlagen[id] : null;
    if (!leeft(b) || !(b.door === sleutel || (w && werkMet(o, id) === w)))
      return { error: 'Een van je bijlagen is er niet meer. Kies hem opnieuw.' };
  }
  return { ids };
}

module.exports = { keurBytes, keurVoor, opnameVan, magIets, alle, leeft, werkMet, werkBij, gesproken, klaargezet, toonbaar, verlopen, kies,
  PER_VERSIE, PER_LEERLING, MAX_BYTES, TERMIJN, KEUZES, inWoorden, termijnVan };
