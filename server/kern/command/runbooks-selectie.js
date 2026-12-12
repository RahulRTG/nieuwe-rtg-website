/* Selectie en risicobeeld van runbookdoelen. De operatorselectie wordt vóór
   de rondegrens toegepast; uitvoeren en terugdraaien blijven bij de motor. */
'use strict';
const { s } = require('./register');
module.exports = ({ reg, db, beleid, risico, BOEKEN }) => {
  /* Welke objecten past dit runbook nu? Begrensd, en het echte aantal staat
     erbij -- een herstelronde die "39 gevallen" zegt terwijl er 400 zijn, is
     een leugen met een geruststellend gezicht. */
  function kandidaten(rb, max) {
    const soort = reg.OP_TYPE.get(rb.type);
    if (!soort) return { rijen: [], totaal: 0 };
    const alle = reg.rijen(db, soort).filter(r => r && rb.past(r));
    const grens = Number(max || beleid.getal('herstel.maxPerRonde', 50));
    return { rijen: alle.slice(0, grens), totaal: alle.length, soort };
  }

  /* HET VENSTER MOET GROOT GENOEG ZIJN OM DE GEVRAAGDE GEVALLEN TE BEVATTEN.

     Waarom dit een eigen functie is en geen `slice` ergens: `alleen` komt van de
     operator, en die kijkt met een RUIMER venster dan de rondegrens (hij wil
     ook zien wat er buiten de ronde valt). Zocht `voer` daarna alleen in de
     eerste maxPerRonde kandidaten, dan verdwenen precies de veilige gevallen
     die verderop in de lijst stonden -- stil, met "0 hersteld" als uitkomst en
     geen enkele fout. Dus: met een `alleen`-lijst kijken we ruim, en pas NA het
     filteren geldt de rondegrens. */
  function doelenVoor(rb, alleen, max) {
    const grens = Number(max || beleid.getal('herstel.maxPerRonde', 50));
    if (!alleen) { const k = kandidaten(rb, grens); return { k, doelen: k.rijen }; }
    const k = kandidaten(rb, Number.MAX_SAFE_INTEGER);
    const soort = k.soort;
    const wil = new Set(alleen.map(String));
    return { k, doelen: k.rijen.filter(r => wil.has(s(r[soort.sleutel]))).slice(0, grens) };
  }

  function oordeel(rb, aantal) {
    return risico.beoordeel(rb.actie, { aantal, klantImpact: rb.klantImpact, onomkeerbaar: !rb.terugDraaibaar });
  }

  function lijst() {
    return BOEKEN.map(rb => {
      const k = kandidaten(rb);
      const o = oordeel(rb, k.totaal || 1);
      return { id: rb.id, naam: rb.naam, wat: rb.wat, type: rb.type, veld: rb.veld,
        naar: rb.naar == null && typeof rb.naarVoor === 'function' ? 'per geval' : rb.naar,
        oorzaak: rb.oorzaak, terugDraaibaar: rb.terugDraaibaar, klantImpact: rb.klantImpact,
        kandidaten: k.totaal, oordeel: o };
    });
  }

  return { kandidaten, doelenVoor, oordeel, lijst };
};
