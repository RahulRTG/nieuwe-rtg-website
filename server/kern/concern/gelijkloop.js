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
        const laatste = banen.slice().sort((a, b) => String(a.tot).localeCompare(String(b.tot))).pop();
        nogToegang.push({ employment: laatste.id, code: p.code, staffId: p.id, naam: p.naam, zaak: p.zaak,
          einde: laatste.tot, zelf: sleutel === zelf });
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
  /* DE EINDDATUM IS VOORBIJ EN DE DEUR STAAT NOG OPEN. Eindigt een dienstverband pas later,
     dan zei op die dag niemand iets. De uurronde (opzet/verloopronde.js) kijkt daarom na, en
     de eigenaar leest het een keer per dienstverband, zonder naam: die staat op het scherm.
     Er gaat niets vanzelf dicht. */
  function concernToegangRonde(teamVan, meld) {
    let n = 0;
    for (const e of ctx.entiteitAlle()) {
      const zaken = new Map();
      for (const p of concernGelijkloop(e, teamVan, e.eigenaar).nogToegang) {
        const baan = ctx.employmentVind(p.employment);
        if (!baan || p.zelf || (baan.toegangGemeld === p.einde && !zaken.has(baan))) continue;
        baan.toegangGemeld = p.einde; // een nieuwe einddatum is een nieuw bericht
        zaken.set(baan, (zaken.get(baan) || []).concat(p.zaak));
      }
      if (!zaken.size) continue;
      ctx.save(); // eerst vastleggen: een dubbele ronde meldt het geen tweede keer
      for (const [, waar] of zaken) { n++; meld(e.eigenaar, { icon: '\u{1F4BC}', title: 'Uit dienst, maar nog toegang', body: 'Een dienstverband is afgelopen, maar die persoon kan nog inloggen bij ' +
        [...new Set(waar)].join(' en ') + '. Er sluit niets vanzelf. Kijk in RTG Concern bij Uit dienst.' }); }
    }
    return n;
  }
  return { concernGelijkloop, concernDienstLoopt, concernToegangRonde };
};
// de plekken van een zaak, ook die van wie er weg is
module.exports.teamVan = ({ accounts, findSupplier }) => (code) => {
  const zaak = findSupplier(code), naam = (zaak && zaak.name) || code;
  return accounts.staffVanZaakOoit(code).map(st => ({ id: st.id, naam: st.name, zaak: naam, memberId: st.member_id, actief: !!st.active }));
};
