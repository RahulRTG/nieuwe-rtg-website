/* HET STUKGEHEUGEN -- per onveranderlijk stuk van een auditjournaal EEN keer
   rekenen, in plaats van bij elke vraag het hele journaal opnieuw.

   WAAROM. De rijopslag (db/audit-projectie.js) bewaart een journaal in gesloten
   pagina's van 128 rijen die nooit meer veranderen, plus een korte open staart.
   Wie iets over het HELE journaal wil weten -- klopt de keten, hoeveel regels
   staan er onder deze sleutel -- las tot nu toe elke rij opnieuw door twee
   proxy's heen en pakte daarbij elke pagina weer uit. Dat groeit met de lengte
   van het spoor en liep op de lus: 250 ms voor een handelingsspoor van 18.000
   regels (gemeten 17 december 2026), bij elk verzoek dat de ketenstand toont.

   HOE. `maak(rijen)` rekent over EEN stuk; de uitkomst wordt onthouden onder
   het merk van dat stuk (alleen als de ingebouwde prototypen ongemoeid zijn:
   zie perStuk). Het merk is een object dat de opslag alleen uitgeeft
   voor een gesloten, volledig zichtbare pagina in een vaste leesrichting
   (db/audit-stukken.js). De stukken komen van de opslag zelf en van niemand
   anders: een lijst die daar niet gemaakt is, heeft er geen. `bron` bestaat
   alleen opdat een toets een opslag kan spelen die haar belofte breekt.

   WANNEER HET GEHEUGEN NIET MEER GELDT, en dat is de hele veiligheid ervan:
     - een toevoeging komt in de staart (geen merk: altijd opnieuw) of sluit
       een NIEUWE pagina (nieuw merk: nog nooit gezien);
     - de retentie haalt een hele pagina weg (het stuk doet niet meer mee) of
       een deel ervan (geen merk meer: altijd opnieuw);
     - een herschrijving -- een wissing, een vervanging, een herstel -- begint
       een nieuw tijdvak, en de opslag bouwt dan ALLE pagina's opnieuw: nieuwe
       objecten, dus geen enkel oud merk past nog;
     - een herstart begint zonder geheugen.
   Er wordt hier dus niets ongeldig VERKLAARD: een merk dat nog bestaat, staat
   per constructie voor dezelfde bytes. En toch wordt dat niet GELOOFD: bij het
   merk hoort de sha256 van de paginabytes, en die wordt bij elke vraag opnieuw
   genomen (1,7 ms over 18.000 regels, tegen 250 ms voor opnieuw uitpakken en
   hashen). De oude controle las de bytes elke keer; een pagina die in RAM
   beschadigd raakt, viel dus op. Dat blijft zo: wijkt de afdruk af, dan telt
   het geheugen niet en loopt de hele lijst. Het geheugen is een WeakMap; met
   de pagina verdwijnt ook wat erover onthouden is.

   WAT DIT NIET IS. Geen oordeel: wat `maak` teruggeeft en hoe de stukken samen
   een antwoord vormen, is van de aanroeper (./keten-stukken.js,
   ./handelingselectie.js). Een gewone array heeft geen stukken en krijgt
   `null`: de aanroeper rekent dan zoals voorheen over de hele lijst. */
'use strict';

const opslag = require('../db/audit-stukken').stukkenVan;
const { ongemoeid } = require('../db/audit-vorm');

/* De stukken van een lijst, of null. De belofte wordt nagerekend voordat
   iemand erop bouwt: de stukken sluiten aan en dekken precies de lijst. Klopt
   dat niet, dan bestaat er voor de aanroeper geen stuk en loopt de hele lijst. */
function stukkenVan(lijst, bron = opslag) {
  if (!Array.isArray(lijst)) return null;
  const stukken = bron(lijst);
  if (!Array.isArray(stukken)) return null;
  let verwacht = 0;
  for (let j = 0; j < stukken.length; j++) {
    const st = stukken[j];
    if (st.vanaf !== verwacht || !(st.einde > st.vanaf)) return null;
    verwacht = st.einde;
  }
  return verwacht === lijst.length ? stukken : null;
}

/* WAT ONTHOUDEN WORDT, KOMT IN GEEN SETTER. `delen` wordt met Array.from
   gebouwd en niet met push: een index-setter ERBIJ op Array.prototype kreeg
   zo eerder het onthouden `uit` in handen en veranderde het oordeel blijvend
   (aanval op de vijfde herstelronde, december 2026). `maak` geeft een DIEP
   bevroren uitkomst (./keten-stukken.js, ./handelingselectie.js). */
function maakStukgeheugen(maak, bron) {
  const geheugen = new WeakMap();
  return function perStuk(lijst) {
    const stukken = stukkenVan(lijst, bron);
    if (!stukken) return null;
    /* Is er een stuk met een merk dat nog niet onthouden is, dan rekent hier
       alleen iets als ongemoeid() (db/audit-vorm.js) nu waar is; anders is de
       hele lijst stukloos en rekent de aanroeper zoals voorheen. */
    let koud = false;
    for (let j = 0; j < stukken.length && !koud; j++) koud = !!stukken[j].sleutel && !geheugen.has(stukken[j].sleutel);
    if (koud && !ongemoeid()) return null;
    let af = false;
    const delen = Array.from({ __proto__: null, length: stukken.length }, (_, j) => {
      if (af) return null;
      const st = stukken[j], n = st.einde - st.vanaf;
      const oud = st.sleutel ? geheugen.get(st.sleutel) : undefined;
      /* Ook hier de belofte narekenen: een merk dat eerder voor een ander
         aantal rijen of voor andere bytes stond, of een stuk dat iets anders
         teruggeeft dan het aankondigt, maakt de hele lijst stukloos. */
      if (oud) {
        if (oud.n !== n || oud.afdruk !== st.afdruk()) { af = true; return null; }
        return { vanaf: st.vanaf, einde: st.einde, uit: oud.uit, lees: st.lees };
      }
      /* De afdruk VOOR het lezen: wat onthouden wordt, hoort bij deze bytes.
         Onthouden alleen als ongemoeid() ook NA het lezen en na het rekenen
         waar is: wat het lezen (zlib) erbij hangt, ziet zo de tweede blik. */
      const afdruk = st.sleutel ? st.afdruk() : null;
      const rijen = st.lees(), schoon = st.sleutel && ongemoeid();
      if (!Array.isArray(rijen) || rijen.length !== n) { af = true; return null; }
      const uit = maak(rijen);
      if (schoon && ongemoeid()) geheugen.set(st.sleutel, { n, afdruk, uit });
      /* De net gelezen kopie gaat mee terug: een aanroeper die de rijen van
         dit stuk ook nodig heeft, pakt de pagina niet nog eens uit. */
      return { vanaf: st.vanaf, einde: st.einde, uit, lees: () => rijen };
    });
    return af ? null : delen;
  };
}

module.exports = { maakStukgeheugen, stukkenVan };
