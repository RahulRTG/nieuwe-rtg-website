/* Het ritbeeld met een expliciet onderscheid tussen lijstgegevens en
   volledige veiligheidsdetails. Boeking en dispatch blijven bij hun eigenaren. */
'use strict';
const { betaalBeeld } = require('./ritgeld');
module.exports = ({ ontvangstBeeld, verlopen, kostenBeeld }) => {
  /* Wat de reiziger en de dispatcher zien. `vol` geeft de chauffeurs- en
     veiligheidsgegevens erbij; die horen niet in een lijstweergave. */
  function opdrachtBeeld(o, vol) {
    const b = { ref: o.ref, ritsoort: o.ritsoort, module: o.module, categorie: o.categorie, boeking: o.boeking,
      van: o.van, naar: o.naar, stops: o.stops || [],
      vertrekWens: o.vertrekWens, aankomstWens: o.aankomstWens,
      reizigers: o.reizigers, bagage: o.bagage, eisen: o.eisen,
      reizigerCodenaam: o.reizigerCodenaam, betaler: o.betaler, organisatie: o.organisatie,
      medewerker: o.medewerkerNaam || null, goedkeuring: o.goedkeuring || null,
      kostenplaats: o.kostenplaats, geboektDoor: o.geboektDoor,
      vervoerder: o.vervoerder, voertuig: o.voertuig, chauffeur: o.chauffeur,
      km: o.km, minuten: o.minuten, prijs: o.prijs, tarief: o.tarief,
      status: o.status, gemaakt: o.gemaakt, stad: o.stad, notitie: o.notitie,
      annulering: o.annulering, afgerekend: o.afgerekend || null,
      betaling: betaalBeeld(o), ritkosten: kostenBeeld ? kostenBeeld(o) : null, verlopen: o.verlopen ? o.verlopen.reden : (verlopen(o) ? 'geen-chauffeur' : null),
      // wat de chauffeur meldde en wat de reiziger bevestigde, naast elkaar (./ontvangst.js)
      ontvangst: ontvangstBeeld(o) };
    if (vol) { b.veiligheid = o.veiligheid; b.gebeurtenissen = o.gebeurtenissen || []; }
    return b;
  }

  return { opdrachtBeeld };
};
