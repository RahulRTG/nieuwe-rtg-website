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

   DE VORIGE VERSIE KAN ERTUSSEN HEBBEN GEZETEN. Na een rollback schrijft die weer
   { ledensleutel: keuze } in dezelfde kaart en herkent ze geen merkteken: een lid
   stemt er dan nog eens. Zo'n regel gaat alsnog om, bij de start, bij de volgende
   stem en voor het tellen. De laatste stem van een lid telt, en telt een keer.

   NA HET SLUITEN IS DE BUS LEEG (besluit van de eigenaar, 27 december 2026). De
   uitslag is dan geteld en ligt vast; de merktekens en de lijst met stemmers gaan
   weg. Daarna is per persoon niets meer na te rekenen, ook niet met de sleutel, en
   dus ook geen stem meer terug te lezen door wie hem uitbracht. Een ronde die al
   gesloten was, of die de vorige versie na een rollback sloot, gaat bij de start.

   WAT BLIJFT. De terugkoppeling staat op naam van wie inbracht of stemde: die
   krijgt de uitkomst te zien. DAT iemand meedeed blijft dus in de opslag, en is de
   uitslag unaniem, dan zegt dat ook wat hij stemde.

   WAT DIT NIET KAN. Zolang er gestemd wordt, rekent wie de database EN de sleutel
   heeft het na; RTG zelf dus ook. Een back-up die tijdens de stemming is gemaakt,
   houdt de merktekens tot die back-up verloopt. Buiten productie ligt die sleutel
   als secret.key in dezelfde map; in productie start de server niet zonder
   RTG_SECRET_KEY uit de omgeving. Wie de opslag voor en na een stem leest, ziet welke erbij kwam, en het WAL-bestand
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

const MERKTEKEN = /^[0-9a-f]{32}$/;
const aantal = (kaart) => Object.keys(kaart || {}).length;
const kaal = (r) => Object.entries(r.stemmen || {}).filter(([k]) => !MERKTEKEN.test(k));
/* Er zijn altijd evenveel stemmers als stemmen. Zijn er meer stemmers, dan zette de
   vorige versie de stemmen terug bij een nieuw voorstel en liet ze die lijst staan. */
const teruggezet = (r) => aantal(r.stemmers) > aantal(r.stemmen) - kaal(r).length;
const besloten = (r) => r.stand === 'besloten';
const isOud = (r) => besloten(r) ? !r.stemmers || aantal(r.stemmen) + aantal(r.stemmers) > 0 : !r.stemmers || teruggezet(r) || kaal(r).length > 0;

/* Een ronde van voor 22 december 2026: { ledensleutel: keuze }, of een waar de
   vorige versie na een rollback in verder schreef. */
function zetRondeOm(b, r, merk) {
  if (besloten(r)) { Object.assign(r, leeg()); return; }
  const uit = leeg(), was = teruggezet(r) ? {} : r.stemmers || {};
  Object.assign(uit.stemmers, was);
  for (const [k, keuze] of Object.entries(r.stemmen || {})) if (MERKTEKEN.test(k)) uit.stemmen[k] = keuze;
  for (const [key, keuze] of kaal(r)) {
    const t = teken(merk, b, r, key);
    if (!t) throw new Error('beraad: zonder sleutel voor ' + DOEL + ' gaat een oude stem niet om.');
    // stemde hij al onder een vorige sleutel, dan telt die stem (zie weeg)
    if (heeft(was, key) && !heeft(uit.stemmen, t)) continue;
    uit.stemmen[t] = keuze;
    uit.stemmers[key] = true;
  }
  ordenStembus(Object.assign(r, uit));
}
function ordenStembus(r) { r.stemmen = opVolgorde(r.stemmen); r.stemmers = opVolgorde(r.stemmers); }

function maakStembus({ merk = () => null }) {
  function van(b, r, key) {
    const t = r.stemmers ? teken(merk, b, r, key) : null;
    return t && heeft(r.stemmen, t) ? r.stemmen[t] : null;
  }

  const recht = (b, r) => { if (isOud(r)) zetRondeOm(b, r, merk); };

  /* Weegt een stem en legt hem nog niet in de bus: ./ronde.js hangt eerst de
     regel aan de tijdlijn en roept daarna `leg` aan. */
  function weeg(b, r, key, keuze) {
    recht(b, r);
    const t = teken(merk, b, r, key);
    if (!t) return { status: 503, error: 'Stemmen kan nu niet: je stem is niet geheim te bewaren. Probeer het later opnieuw.' };
    const was = heeft(r.stemmen, t) ? r.stemmen[t] : null;
    if (was === keuze) return { ok: true, herhaling: true };
    if (!was && heeft(r.stemmers, key)) return { status: 409, error: 'Je hebt al gestemd. Die stem telt mee, maar is niet meer te wijzigen.' };
    return { ok: true, was, leg() { r.stemmen[t] = keuze; r.stemmers[key] = true; ordenStembus(r); } };
  }

  return { leeg, van, recht, weeg, stemmers: (r) => Object.keys(r.stemmers || {}) };
}

/* De overgang bij de start (../../opzet/stemgeheim-overgang.js). */
const oud = (kaart) => (kaart && Array.isArray(kaart.lijst) ? kaart.lijst : [])
  .flatMap(b => (b.rondes || []).filter(isOud).map(r => [b, r]));
const nodig = (kaart) => oud(kaart).length > 0;
const zetOm = (kaart, merk) => { for (const [b, r] of oud(kaart)) zetRondeOm(b, r, merk); };

module.exports = { maakStembus, nodig, zetOm, DOEL };
