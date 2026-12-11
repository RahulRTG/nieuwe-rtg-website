/* Gebouwprojectie voor de beheerder. De gebouwkern levert de toren en
   de dag; boekingen, toegang en meldingsmutaties blijven bij hun eigenaar. */
'use strict';
module.exports = ({ torenVan, vandaag, MELDING_SOORTEN, JETSET_SOORTEN, ZAAL_VOORZ }) => {
  function overzicht(code) {
    const t = torenVan(code);
    const verhuurd = new Set(); for (const h of t.huurders) for (const v of h.verdiepingen) verhuurd.add(v);
    const d = vandaag();
    return {
      naam: t.naam, vloeren: t.vloeren, huurders: t.huurders, zalen: t.zalen,
      boekingen: t.boekingen.filter(b => b.datum >= d).slice(0, 60),
      bezoekers: t.bezoekers.slice(0, 40), meldingen: t.meldingen.slice(0, 40),
      valet: t.valet.slice(0, 20), jetset: t.jetset.slice(0, 30),
      soorten: { melding: MELDING_SOORTEN, jetset: JETSET_SOORTEN, voorzieningen: ZAAL_VOORZ },
      kpi: {
        huurders: t.huurders.length,
        bezetting: Math.round(verhuurd.size / Math.max(1, t.vloeren - 1) * 100),
        zalenVandaag: t.boekingen.filter(b => b.datum === d).length,
        openMeldingen: t.meldingen.filter(m => m.status !== 'klaar').length,
        bezoekersBinnen: t.bezoekers.filter(b => b.status === 'binnen').length,
        jetsetOpen: t.jetset.filter(j => j.status !== 'afgerond').length
      }
    };
  }


  return overzicht;
};
