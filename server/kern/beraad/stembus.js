/* ============================================================================
   DE STEMBUS -- wat er gestemd is, zonder de mens ernaast.

   "Wie wat stemde, ziet niemand" gold op het scherm en niet in de opslag. Daar
   stond per ledensleutel de keuze, dus elke kopie van de database was een lijst
   van wie er tegen was. Ook bij een gevoelig beraad, en daar is het besluit
   juist: standaard niet individueel herleidbaar (besluit 4, GEMEENSCHAP-FASE0.md).

   Nu liggen er twee dingen los van elkaar:
     stemmen   { merkteken: keuze }     WAT er gestemd is
     stemmers  { ledensleutel: true }   DAT iemand stemde; hij krijgt de uitkomst
   Het merkteken is een HMAC over het beraad, de ronde, de versie van het voorstel
   en de ledensleutel, onder een sleutel die niet in de database staat
   (accounts.merkVoor). Een lid dat terugkomt levert hetzelfde merkteken op en
   vindt zijn eigen stem: wijzigen kan dus gewoon, en twee keer stemmen niet.

   DE VOLGORDE ZEGT NIETS. Beide kaarten staan op sleutelvolgorde, bij elke stem
   en nog eens bij het sluiten. Op volgorde van binnenkomst hoort de eerste
   stemmer bij de eerste stem.

   ZONDER SLEUTEL GAAT ER GEEN STEM IN. Terugvallen op de ledensleutel is precies
   wat hier weg moest. Is de sleutel vervangen, dan telt een eerdere stem gewoon
   mee, maar is hij niet meer te wijzigen: liever dat dan twee stemmen van een lid.

   WAT DIT NIET KAN. Wie de database EN de sleutel heeft, rekent het na; RTG zelf
   dus ook. Buiten productie ligt die sleutel als secret.key in dezelfde map; in
   productie start de server niet zonder RTG_SECRET_KEY uit de omgeving. Wie de
   opslag voor en na een stem leest, ziet welke erbij kwam, en het WAL-bestand
   van de database is zo'n voor en na: daar staat elke versie tot de volgende
   checkpoint. Daartegen helpt RTG_ENC_KEY, want dan zijn het versleutelde
   versies. En in een kleine kring zegt de uitslag soms al genoeg (./zicht.js,
   regel 3).
   ========================================================================== */
'use strict';

const DOEL = 'beraad-stem-v1';

const opVolgorde = (kaart) => Object.fromEntries(Object.entries(kaart || {}).sort(([a], [b]) => (a < b ? -1 : 1)));
const heeft = (kaart, k) => !!kaart && Object.hasOwn(kaart, k);
const leeg = () => ({ stemmen: {}, stemmers: {} });
const teken = (merk, b, r, key) =>
  merk(DOEL, JSON.stringify([String(b.id), r.nr, r.voorstel ? r.voorstel.versie : 0, String(key)]));

/* Een ronde van voor 22 december 2026: { ledensleutel: keuze }. */
function zetRondeOm(b, r, merk) {
  const uit = leeg();
  for (const [key, keuze] of Object.entries(r.stemmen || {})) {
    const t = teken(merk, b, r, key);
    if (!t) throw new Error('beraad: zonder sleutel voor ' + DOEL + ' gaat een oude stem niet om.');
    uit.stemmen[t] = keuze;
    uit.stemmers[key] = true;
  }
  sorteer(Object.assign(r, uit));
}
function sorteer(r) { r.stemmen = opVolgorde(r.stemmen); r.stemmers = opVolgorde(r.stemmers); }

function maakStembus({ merk = () => null }) {
  function van(b, r, key) {
    const t = r.stemmers ? teken(merk, b, r, key) : null;
    return t && heeft(r.stemmen, t) ? r.stemmen[t] : null;
  }

  /* Weegt een stem en legt hem nog niet in de bus: ./ronde.js hangt eerst de
     regel aan de tijdlijn en roept daarna `leg` aan. */
  function weeg(b, r, key, keuze) {
    if (!r.stemmers) zetRondeOm(b, r, merk);
    const t = teken(merk, b, r, key);
    if (!t) return { status: 503, error: 'Stemmen kan nu niet: je stem is niet geheim te bewaren. Probeer het later opnieuw.' };
    const was = heeft(r.stemmen, t) ? r.stemmen[t] : null;
    if (was === keuze) return { ok: true, herhaling: true };
    if (!was && heeft(r.stemmers, key)) return { status: 409, error: 'Je hebt al gestemd. Die stem telt mee, maar is niet meer te wijzigen.' };
    return { ok: true, was, leg() { r.stemmen[t] = keuze; r.stemmers[key] = true; sorteer(r); } };
  }

  return { leeg, van, weeg, sorteer, stemmers: (r) => Object.keys(r.stemmers || {}) };
}

/* De overgang bij de start (../../opzet/stemgeheim-overgang.js). */
const oud = (kaart) => (kaart && Array.isArray(kaart.lijst) ? kaart.lijst : [])
  .flatMap(b => (b.rondes || []).filter(r => !r.stemmers).map(r => [b, r]));
const nodig = (kaart) => oud(kaart).length > 0;
const zetOm = (kaart, merk) => { for (const [b, r] of oud(kaart)) zetRondeOm(b, r, merk); };

module.exports = { maakStembus, nodig, zetOm, DOEL };
