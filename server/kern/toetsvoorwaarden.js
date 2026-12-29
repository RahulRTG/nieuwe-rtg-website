/* RTG School: de voorwaarden rond een toets -- tijd, pogingen, en de
   aanpassing voor een enkele leerling.

   Een aparte vraag van de toets zelf: school/toets.js weet WAT er gevraagd
   wordt, dit weet HOE LANG en HOE VAAK. Zuivere regels, geen opslag.

   Drie regels die het eerlijk houden:

   1. DE SERVER HOUDT DE TIJD BIJ. Het einde staat vast bij het starten; een
      scherm toont het alleen. Een klok in de browser is geen klok.
   2. TIJD OM IS INGELEVERD, NIET GEZAKT. Wat er dan staat telt, ook als het
      kind het tabblad gewoon dichtdeed. Er blijft niets eeuwig "bezig".
   3. EEN AANPASSING HEEFT GEEN REDEN. Extra tijd zegt iets over een kind, en
      waarom hoort in het zorgdossier achter zijn eigen poort. Hier staat dus
      alleen hoeveel, en er is geen veld waar het waarom in past. */
const MAX_MINUTEN = 240;
const MAX_POGINGEN = 5;
const geheel = (x, van, tot) => {
  const n = Math.round(Number(x));
  return Number.isFinite(n) ? Math.min(tot, Math.max(van, n)) : van;
};

/* Leeg of nul minuten betekent: geen tijdslimiet. */
const lees = (d) => ({ minuten: geheel(d && d.minuten, 0, MAX_MINUTEN) || null,
  pogingen: geheel(d && d.pogingen, 1, MAX_POGINGEN) });
const leesAanpassing = (d) => ({ extraMinuten: geheel(d && d.extraMinuten, 0, MAX_MINUTEN),
  extraPogingen: geheel(d && d.extraPogingen, 0, MAX_POGINGEN) });

/* Wat voor DEZE leerling geldt. Een toets van voor deze laag draagt geen
   velden: geen limiet en een poging, precies zoals hij altijd deed. */
function voorLeerling(t, sleutel) {
  const extra = (t.aanpassingen && Object.hasOwn(t.aanpassingen, sleutel) && t.aanpassingen[sleutel]) || {};
  return { minuten: t.minuten ? t.minuten + (extra.extraMinuten || 0) : null,
    pogingen: (t.pogingen || 1) + (extra.extraPogingen || 0) };
}

const eindeVan = (minuten, nuIso) => (minuten ? new Date(Date.parse(nuIso) + minuten * 60000).toISOString() : null);
const tijdOm = (w, nuIso) => !!(w && w.eindigt && nuIso >= w.eindigt);
/* De ene vraag die iedereen stelt: is dit werk ingeleverd? */
const isKlaar = (w, nuIso) => !!(w && (w.klaar || tijdOm(w, nuIso)));
const teBecijferen = (t, nuIso) => Object.values(t.werk || {}).filter(w => isKlaar(w, nuIso) && !w.becijferd).length;

const eerdereVan = (t, sleutel) => (t.eerder && Object.hasOwn(t.eerder, sleutel) && t.eerder[sleutel]) || [];
const pogingenGebruikt = (t, sleutel) => eerdereVan(t, sleutel).length + (t.werk[sleutel] ? 1 : 0);
const magOpnieuw = (t, sleutel) => pogingenGebruikt(t, sleutel) < voorLeerling(t, sleutel).pogingen;

/* De toetsmatrijs: hoeveel vragen elk leerdoel krijgt. Een toets zonder eigen
   verdeling geeft elk leerdoel er evenveel (`perDoel`), zoals altijd. */
const MAX_PER_DOEL = 10;
const aantalVan = (t, doel) => (t.aantallen && Object.hasOwn(t.aantallen, doel) && t.aantallen[doel]) || t.perDoel;
const totaalVan = (t) => t.doelen.reduce((n, d) => n + aantalVan(t, d), 0);
function leesAantallen(x, doelen) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
  const aantallen = Object.fromEntries(doelen.filter(d => Object.hasOwn(x, d)).map(d => [d, geheel(x[d], 1, MAX_PER_DOEL)]));
  return Object.keys(aantallen).length ? { aantallen } : {};
}

module.exports = { aantalVan, totaalVan, leesAantallen, lees, leesAanpassing, voorLeerling, eindeVan, tijdOm, isKlaar, teBecijferen,
  eerdereVan, pogingenGebruikt, magOpnieuw, MAX_MINUTEN, MAX_POGINGEN };
