'use strict';
/* DE LIJST IN STUKKEN, voor wie iets over het HELE journaal moet uitrekenen.

   WAAROM. De projectie (./audit-projectie.js) bewaart een journaal in gesloten
   pagina's van 128 rijen die nooit meer veranderen, plus een korte open staart.
   Een controle die de lijst rij voor rij leest, pakt per aanroep elke gesloten
   pagina opnieuw uit: bij 18.000 regels 250 ms op de lus (gemeten 17 december
   2026). Wat een lezer over een gesloten pagina eenmaal heeft uitgerekend,
   blijft waar zolang het dezelfde pagina is.

   `stukkenVan(lijst)` geeft de stukken in lijstvolgorde, aaneengesloten:
     vanaf, einde  de lijstindexen [vanaf, einde) van dit stuk
     sleutel       een merk dat voor precies deze rijen in deze volgorde staat,
                   of null waar niets beloofd wordt: de open staart en een
                   pagina waar de retentie al rijen van heeft afgehaald
     afdruk()      sha256 over de bytes van de pagina zoals ze NU in RAM staan
     lees()        een EIGEN kopie van de rijen, uit de tekst van de pagina
   De opslag belooft onveranderlijkheid en volgorde, en de afdruk laat een lezer
   die belofte bij elke vraag narekenen in plaats van haar te geloven. Wat hij
   bij een merk onthoudt (een hash, een telling) blijft van de lezer.

   WAAROM DIT NAAST DE PROJECTIE STAAT EN ER NIET IN. De projectie zelf blijft
   alleen volgorde en teller kennen; dit bestand leest het beeld dat zij maakt,
   net als ./audit-stage.js. Een pagina-object gaat de opslaglaag niet uit: een
   lezer krijgt een merk, geen pagina.

   ALLEEN EEN LIJST DIE HIER GEMAAKT IS, HEEFT STUKKEN. Er hangt geen eigenschap
   aan de lijst die een ander kan namaken: de stukken staan in een eigen kaart
   op de lijst zelf (kaal en in de alleen-lezen wikkel van ./audit-vorm.js).
   Een gewone array, een kopie of een lijst van elders krijgt `null`, en de
   lezer rekent dan over de hele lijst zoals voorheen.

   WAT DE LEZER KRIJGT, IS WAT ER STAAT. Een lezer van de stukken rekent uit de
   TEKST van een pagina; de lijst deelt rijen uit via een identiteitskaart op
   rijnummer (`refs`). Dat is alleen hetzelfde als die kaart nooit een rij uit
   een ANDERE tekst teruggeeft. Die belofte woont in ./audit-projectie.js
   (invariant 2 in de kop daar: een staart die rijen erbij krijgt, krijgt een
   eigen kopie van de kaart) en wordt hier niet herhaald: een bundel die
   mislukt of wordt ingehaald laat de lezer zo de vastgelegde regel zien, en
   test/keten-stukken.test.js legt het oordeel uit de stukken daar naast de
   lijst van de lezer en naast de ruwe rijen. */
const { inflateRawSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const vorm = require('./audit-vorm');

const bekend = new WeakMap();

module.exports = projectie => {
  /* Een merk per pagina per leesrichting: het staat voor de rijen EN hun
     volgorde, en het verdwijnt met de pagina. */
  const merken = new WeakMap();
  function merk(pagina, omgekeerd) {
    let paar = merken.get(pagina);
    if (!paar) merken.set(pagina, paar = [Object.freeze({}), Object.freeze({})]);
    return paar[omgekeerd ? 1 : 0];
  }
  function stukken(beeld, omgekeerd) {
    const uit = beeld.delen.map(({ pagina: p, begin, vanaf, einde }) => ({
      sleutel: p.bytes && begin === 0 ? merk(p, omgekeerd) : null,
      vanaf: omgekeerd ? beeld.lengte - einde : vanaf,
      einde: omgekeerd ? beeld.lengte - vanaf : einde,
      afdruk: () => p.bytes ? createHash('sha256').update(p.bytes).digest('base64') : null,
      lees() {
        const rijen = (p.bytes ? JSON.parse(inflateRawSync(p.bytes).toString('utf8'))
          : p.tekst.map(t => JSON.parse(t))).slice(begin);
        return omgekeerd ? rijen.reverse() : rijen;
      }
    }));
    return omgekeerd ? uit.reverse() : uit;
  }
  function lijst(beeld, omgekeerd) {
    const kaal = projectie.lijst(beeld, omgekeerd), haal = () => stukken(beeld, omgekeerd);
    bekend.set(kaal, haal); bekend.set(vorm.alleenLezen(kaal), haal);
    return kaal;
  }
  return { volgende: projectie.volgende, lijst };
};
module.exports.stukkenVan = lijst => { const haal = bekend.get(lijst); return haal ? haal() : null; };
