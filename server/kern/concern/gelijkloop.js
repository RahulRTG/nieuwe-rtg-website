/* CONCERN (deelmodule): LOPEN HET DIENSTVERBAND EN DE TOEGANG TOT DE ZAAK GELIJK?

   Een aanname zet allebei neer (./aanname.js), maar uit dienst gaan gebeurt op twee
   plekken: het dienstverband eindigt hier, de plek in het team eindigt bij de zaak.
   Wie de ene deur sluit, moet zien dat de andere nog open staat. Deze module TELT dat
   en verandert niets: elke stap is een eigen knop van een mens, per persoon.

   Alleen zaken die NU meetellen (./vestigingzaak.js), dus wie daar geen beheerder meer
   is, leest hier ook geen namen. `teamVan(code)` geeft de plekken van een zaak, ook die
   van wie er weg is. */
'use strict';

module.exports = (ctx) => {
  const { vestigingAlleVanEntiteit, vestigingZaken, employmentVanPersoon } = ctx;

  function concernGelijkloop(e, teamVan, zelf) {
    const plekken = [];
    for (const v of vestigingAlleVanEntiteit(e.id)) {
      if (v.gesloten) continue;
      for (const code of vestigingZaken(v)) for (const p of teamVan(code)) {
        if (p.memberId != null) plekken.push(Object.assign({ code }, p));
      }
    }
    const nogToegang = [], nogDienst = [], gezien = new Set();
    for (const p of plekken) {
      const sleutel = 'user-' + p.memberId;
      const banen = employmentVanPersoon(sleutel, true).filter(x => x.entiteit === e.id && x.telt);
      const open = banen.filter(x => x.stand !== 'beëindigd');
      if (p.actief && banen.length && !open.length) {
        nogToegang.push({ code: p.code, staffId: p.id, naam: p.naam, zaak: p.zaak,
          einde: banen.map(x => x.tot).sort().pop(), zelf: sleutel === zelf });
      }
      if (p.actief || gezien.has(sleutel) || plekken.some(q => q.actief && q.memberId === p.memberId)) continue;
      gezien.add(sleutel);
      for (const x of open) if (!x.tot) nogDienst.push({ employment: x.id, naam: p.naam, rol: x.rol, zaak: p.zaak });
    }
    return { ok: true, nogToegang, nogDienst };
  }
  /* Iemand is uit het team van een zaak: loopt zijn dienstverband bij de werkgever van
     die zaak nog door zonder einddatum? Dan wie dat moet weten, anders null. */
  function concernDienstLoopt(zaak, persoon) {
    const v = ctx.vestigingVanUnit(zaak), e = v && ctx.entiteitVind(v.entiteit);
    return e && employmentVanPersoon(persoon, true).some(x => x.entiteit === e.id && x.telt && !x.tot)
      ? { eigenaar: e.eigenaar } : null;
  }
  return { concernGelijkloop, concernDienstLoopt };
};
