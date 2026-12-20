/* DE KETEN PER STUK NALOPEN -- hetzelfde oordeel als ./keten-verifieer.js, maar
   de hashes van een gesloten pagina worden maar EEN keer nagerekend.

   WAAROM. verifieer() rekent van elke regel de hash na. Over een journaal in de
   rijopslag liep dat bij elke aanroep door de hele geschiedenis: 250 ms op de
   lus bij 18.000 regels handelingsspoor (gemeten 17 december 2026), en dat bij
   elk verzoek dat de ketenstand toont (het kantoor, de AVG-export van een lid)
   en bij elke ronde van de auditwacht. De geschiedenis zelf verandert daarbij
   niet: de rijopslag bewaart haar in pagina's die nooit meer wijzigen.

   WAT ER ONTHOUDEN WORDT, EN WAT NIET. Per stuk een samenvatting van wat
   ALLEEN van de bytes van dat stuk afhangt: klopt elke regel met zijn eigen
   hash, kloppen de verwijzingen BINNEN het stuk, welke regels dragen geen hash,
   en de twee uiteinden (de hash van de nieuwste regel, de `vorige` van de
   oudste). Alles wat van de REST van het journaal afhangt, wordt bij elke
   aanroep opnieuw beslist uit die samenvattingen:
     - de naad tussen twee stukken (verwijst de oudste regel van het ene stuk
       naar de nieuwste van het volgende?);
     - of een hashloze regel erfenis is of een gat (dat hangt af van de oudste
       geketende regel van het HELE journaal);
     - de afkap aan het einde, de plaats van elke breuk en de telling.
   Wanneer een samenvatting niet meer geldt, staat in ./stukgeheugen.js: nooit
   zolang het stuk bestaat, want een stuk met een merk is onveranderlijk. Wat
   wel verandert -- de staart, een aangevreten pagina, een herschreven tijdvak --
   heeft geen (of een nieuw) merk en wordt gewoon nagerekend.

   DE OUDE VERIFICATIE BLIJFT DE MAAT. Een lijst zonder stukken (een gewone
   array: PostgreSQL, het inzagejournaal, een toets) gaat ongewijzigd door
   `heleKeten`. En `test/keten-stukken.test.js` legt beide naast elkaar over
   duizenden vervalste journalen: elk verschil in ok, breuk, plaats, reden,
   afkap of telling laat die toets zakken.

   UIT DE TEKST, EN DUS OVER WAT DE LEZER KRIJGT. De oude verificatie las de
   rijen die de lijst uitdeelt; deze rekent uit de tekst van de pagina's. Dat
   is alleen hetzelfde oordeel zolang de lijst niets anders uitdeelt dan er
   staat, en daar staat db/audit-projectie.js voor in (invariant 2 in de kop
   daar: de voorlopige regel van een mislukte bundel komt niet terug bij de
   lezer). Dezelfde toets legt dat op de echte rijopslag vast. */
'use strict';

const { WAAROM } = require('./keten-verifieer');
const { maakStukgeheugen } = require('./stukgeheugen');
const { stapel } = require('../db/audit-vorm');

const AFGEKAPT = Symbol('afgekapt');
const { freeze } = Object, GEEN = freeze([]);

/* De verwijzing van een regel naar zijn voorganger. `ouder` is wat er van de
   voorganger bekend is ({ leeg, hash }), of null als er geen plek meer onder
   zit. Dezelfde drie vragen, in dezelfde volgorde, als in verifieer(). */
function toetsSchakel(vorige, ouder) {
  if (!ouder || ouder.leeg) return vorige ? AFGEKAPT : null;
  if (!ouder.hash) return vorige ? WAAROM.kwijt : null;
  return vorige !== ouder.hash ? WAAROM.tussenuit : null;
}

module.exports = function maakStukVerifieer(hashVan, heleKeten, bron) {
  /* Een stuk samenvatten; `rijen` staat nieuwste eerst, net als het journaal.
     De oudste regel van het stuk (de laatste) kan zijn voorganger hier niet
     zien: zijn verwijzing blijft open staan in `voet`. De samenvatting wordt
     onthouden en is daarom DIEP bevroren, en haar lijsten komen niet via push
     tot stand (een index-setter zou ze anders in handen krijgen). */
  function vatSamen(rijen) {
    const n = rijen.length, gebroken = stapel(), hashloos = stapel();
    let oudste = -1, afgekapt = false, voet = null;
    for (let i = 0; i < n; i++) {
      const r = rijen[i];
      if (!r || !r.hash) { hashloos.leg(i); continue; }
      oudste = i;
      if (hashVan(r) !== r.hash) { gebroken.leg(freeze({ index: i, waarom: WAAROM.inhoud })); continue; }
      if (i === n - 1) { voet = freeze({ vorige: r.vorige }); continue; }
      const o = rijen[i + 1];
      const uit = toetsSchakel(r.vorige, { leeg: !o, hash: o ? o.hash : undefined });
      if (uit === AFGEKAPT) afgekapt = true;
      else if (uit) gebroken.leg(freeze({ index: i, waarom: uit }));
    }
    const kop = rijen[0];
    return freeze({ n, oudste, afgekapt, voet,
      kop: freeze({ leeg: !kop, hash: kop ? kop.hash : undefined }),
      gebroken: gebroken.aantal() ? freeze(gebroken.af()) : GEEN, hashloos: hashloos.aantal() ? freeze(hashloos.af()) : GEEN });
  }

  const perStuk = maakStukgeheugen(vatSamen, bron);

  /* Het oordeel over het hele journaal, uit de samenvattingen. Breuken komen
     er in oplopende plaats uit, zoals verifieer() ze meldt. */
  function oordeel(delen) {
    let oudsteGeketend = -1;
    for (let j = delen.length - 1; j >= 0 && oudsteGeketend < 0; j--)
      if (delen[j].uit.oudste >= 0) oudsteGeketend = delen[j].vanaf + delen[j].uit.oudste;
    const gebroken = stapel();
    let zonderKeten = 0, afgekapt = false, geteld = 0;
    for (let j = 0; j < delen.length; j++) {
      const { uit: s, vanaf } = delen[j];
      geteld += s.n;
      if (s.afgekapt) afgekapt = true;
      let a = 0, b = 0;
      while (a < s.gebroken.length || b < s.hashloos.length) {
        if (b >= s.hashloos.length || (a < s.gebroken.length && s.gebroken[a].index < s.hashloos[b])) {
          const g = s.gebroken[a++];
          gebroken.leg({ index: vanaf + g.index, waarom: g.waarom });
        } else {
          const i = vanaf + s.hashloos[b++];
          if (i < oudsteGeketend) gebroken.leg({ index: i, waarom: WAAROM.hashloos });
          else zonderKeten++;
        }
      }
      if (s.voet) {
        const naad = toetsSchakel(s.voet.vorige, j + 1 < delen.length ? delen[j + 1].uit.kop : null);
        if (naad === AFGEKAPT) afgekapt = true;
        else if (naad) gebroken.leg({ index: vanaf + s.n - 1, waarom: naad });
      }
    }
    return { ok: gebroken.aantal() === 0, gebroken: gebroken.af(), afgekapt, zonderKeten, geteld };
  }

  return function verifieer(regels) {
    /* Bij twijfel de hele keten: een gewone array, of stukken die hun belofte
       niet houden (./stukgeheugen.js rekent dat na). */
    const delen = perStuk(regels);
    return delen ? oordeel(delen) : heleKeten(regels);
  };
};
