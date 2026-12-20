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
   net als ./audit-stage.js. Een lezer krijgt hier een merk, geen pagina. De
   bytes en de staarttekst leest dit bestand via de projectie zelf (vers en
   afdruk): een pagina-object draagt buiten ./audit-projectie.js alleen zijn
   bevroren nummers, want het gaat wel naar buiten (auditMotor().snapshots()).

   ALLEEN EEN LIJST DIE HIER GEMAAKT IS, HEEFT STUKKEN. Er hangt geen eigenschap
   aan de lijst die een ander kan namaken: de stukken staan in een eigen kaart
   op de lijst zelf (kaal en in de alleen-lezen wikkel van ./audit-vorm.js).
   Een gewone array, een kopie of een lijst van elders krijgt `null`, en de
   lezer rekent dan over de hele lijst zoals voorheen.

   WAT DE LEZER KRIJGT, IS WAT ER STAAT. Een lezer van de stukken rekent uit de
   TEKST van een pagina; de lijst deelt rijen uit via een identiteitskaart op
   rijnummer, binnen de projectie. Dat is alleen hetzelfde als die kaart nooit
   een rij uit een ANDERE tekst teruggeeft. Die belofte woont in
   ./audit-projectie.js (invariant 2 in de kop daar: een staart die rijen
   erbij krijgt, krijgt een eigen kopie van de kaart) en wordt hier niet
   herhaald: een bundel die mislukt of wordt ingehaald laat de lezer zo de
   vastgelegde regel zien, en test/keten-stukken.test.js legt het oordeel uit
   de stukken daar naast de lijst van de lezer en naast de ruwe rijen.

   DE OPSLAG ZIET DE PROJECTIE ALLEEN DOOR DIT BESTAND (./audit-sqlite.js en
   ./audit-stage.js krijgen wat hieronder wordt teruggegeven). Daarom staan
   hier ook twee controles die de rechter van 18 december 2026 als risico
   noemde.

   HET BEELD HOORT BIJ DE LEZING (risico 3). Verder bouwen gebeurt alleen op
   het beeld waaruit een lezing zelf gemaakt is. merk() legt dat vast in een
   eigen kaart van deze instantie (bij een lezing van leesBinnen met journaal,
   epoch en kop van toen), van() leest het terug; het beeld, het epoch en de
   kop op de ingang van de cache of in de doos worden daarvoor niet gelezen.
   leesBinnen bouwt alleen verder op de gecachte lezing als die van hetzelfde
   journaal en epoch is; de bundel bouwt op het beeld van de lezing die hij
   als basis ziet (zijn voorlopige, anders die van view()). Een vreemd,
   nagemaakt of vervangen beeld daar doet dus niets, en een lezing zonder
   passende vermelding heeft geen beeld: leesBinnen bouwt dan opnieuw op uit
   SQL (lezer = SQL) en de bundel maakt de volledige kopie, in plaats van het
   journaal tot een herstart te laten gooien. Een beeld van elders dat toch
   bij de projectie komt, weigert zij nog steeds ('Vreemd beeld.'). Bij een
   GELIJKE versie geeft de opslag de ingang alleen terug als haar lezing een
   is die leesBinnen van dit journaal bij die versie maakte (vast(): versie
   en journaal uit de herkomst, en die versie ook op de metarij), en die
   lezing ligt vast op de ingang (./audit-ingang.js). Een andere lezing of
   versie daar leest de lezer dus niet, ook niet als basis van een bundel
   (rijen: 'een vervangen lezing of versie op de ingang').

   EEN GESLOTEN PAGINA TELT OMVANG RIJEN (risico 2). lees() in
   ./audit-projectie.js rekent een plek uit met precies OMVANG rijen per
   gesloten pagina en neemt aan dat alleen de eerste pagina rijen onder het
   minimum heeft. volgende() hieronder rekent dat na bij ieder beeld dat de
   opslag krijgt, zonder werk per pagina per toevoeging: iedere gesloten
   pagina die er nieuw bij kwam telt OMVANG nummers, de nieuwe rijen lopen op
   na de laatste van het oude beeld, en de tweede pagina (of de staart achter
   de enige pagina) begint niet onder het minimum; mist de eerste pagina dan
   al haar rijen, dan klopt lees() nog steeds. Klopt het niet, dan gooit
   volgende en krijgt de opslag geen beeld. Getoetst:
   test/sqlite-audit-rijen.test.js ('het beeld hoort bij de lezing', 'de
   lezing van een ander journaal van dezelfde vorm op de ingang') en
   test/sqlite-audit-snapshot.test.js ('een gesloten pagina die korter is',
   'een beeld van een andere instantie of een nagemaakt beeld', 'de nakijk
   telt iedere nieuwe gesloten pagina'). */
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
    /* Waar het beeld in zijn eerste pagina begint, zegt de projectie (een
       beeld van elders weigert zij); alleen die pagina mist rijen. Alleen de
       staart is open; elke andere pagina van het beeld is gesloten. */
    const eerste = projectie.beginVan(beeld), alle = beeld.staart ? [...beeld.paginas, beeld.staart] : beeld.paginas;
    let tot = 0;
    const uit = alle.map((p, j) => {
      const begin = j ? 0 : eerste, vanaf = tot, einde = tot += p.nummers.length - begin;
      return {
        sleutel: p !== beeld.staart && begin === 0 ? merk(p, omgekeerd) : null,
        vanaf: omgekeerd ? beeld.lengte - einde : vanaf,
        einde: omgekeerd ? beeld.lengte - vanaf : einde,
        afdruk: () => p !== beeld.staart ? projectie.afdruk(p) : null,
        lees() {
          const rijen = projectie.vers(p).slice(begin);
          return omgekeerd ? rijen.reverse() : rijen;
        }
      };
    });
    return omgekeerd ? uit.reverse() : uit;
  }
  function lijst(beeld, omgekeerd) {
    const kaal = projectie.lijst(beeld, omgekeerd), haal = () => stukken(beeld, omgekeerd), w = vorm.alleenLezen(kaal, 1);
    bekend.set(kaal, haal); bekend.set(w, haal);
    return w;
  }
  // OMVANG zoals in ./audit-projectie.js; wijkt die af, dan gooit volgende.
  const herkomst = new WeakMap(), OMVANG = 128;
  // meta: de metarij van leesBinnen; een voorlopige lezing heeft er geen.
  function lezing(waarde, beeld, meta) {
    herkomst.set(waarde, meta ? { beeld, naam: meta.naam, epoch: meta.epoch, kop: meta.kop, versie: meta.versie }
      : { beeld, naam: null, epoch: null, kop: null, versie: null });
    return waarde;
  }
  // Met m (de metarij van leesBinnen): alleen een lezing van hetzelfde journaal
  // in hetzelfde epoch; de lezing van een ander journaal op de ingang telt niet.
  const van = (waarde, m) => { const h = herkomst.get(waarde);
    return h && (!m || (h.naam === m.naam && h.epoch === m.epoch)) ? h : null; };
  const mis = () => { throw new Error('Auditbeeld klopt niet met OMVANG of het minimum.'); };
  function volgende(oud, nieuw, minimum) {
    const beeld = projectie.volgende(oud, nieuw, minimum);
    if (minimum === null) return beeld;
    const p = beeld.paginas, n = p.length, st = beeld.staart, op = oud ? oud.paginas : [], was = op.length ? op[op.length - 1] : null;
    const oudSt = oud && oud.staart ? oud.staart.nummers : null;
    let laatst = oudSt ? oudSt[oudSt.length - 1] : was ? was.nummers[was.nummers.length - 1] : -Infinity;
    for (let i = 0; i < nieuw.length; i++) { if (!(nieuw[i].nr > laatst)) mis(); laatst = nieuw[i].nr; }
    for (let j = n - 1; j >= 0 && p[j] !== was; j--) if (p[j].nummers.length !== OMVANG) mis();
    const tweede = n > 1 ? p[1].nummers[0] : n && st ? st.nummers[0] : minimum;
    if (!(tweede >= minimum)) mis();
    return beeld;
  }
  // De lezing op ingang c als leesBinnen haar van dit journaal maakte bij de
  // versie m in SQL, en c.meta die versie draagt; anders null.
  const vast = (c, naam, m) => { const w = c && m ? c.waarde : null, h = herkomst.get(w);
    return h && h.versie === m.versie && h.naam === naam && c.meta.versie === m.versie ? w : null; };
  return { volgende, lijst, beginVan: projectie.beginVan, merk: lezing, van, vast };
};
vorm.zet(module.exports, 'stukkenVan', lijst => { const haal = bekend.get(lijst); return haal ? haal() : null; });
