/* Het ledenbeeld van RTG Pay: verzoeken, grootboekregels en beschikbare ruimte.
   Deze lezer krijgt uitsluitend leesfuncties. Verzoekaanmaak, intrekken en
   betalen blijven bij verzoeken.js; het openen van een overzicht kan geen
   betaling starten of ontbrekende opslag aanmaken. */
'use strict';

module.exports = ({ klompjesKijk, grootboekKijk, rekLid, saldoVan, waarde, walletMax, walletRuimte, vrijgavePoort }) => {
  function verzoekenVoor(codenaam) {
    const alle = klompjesKijk();
    return {
      aanMij: alle.filter(v => v.aan === codenaam && v.status === 'open').slice(0, 20),
      vanMij: alle.filter(v => v.van === codenaam).slice(0, 20)
    };
  }
  /* ---------- het overzicht voor het lid (alles in een scherm) ---------- */
  function overzicht(codenaam) {
    const rek = rekLid(codenaam);
    const rijen = grootboekKijk().filter(r => r.van === rek || r.naar === rek).slice(0, 30).map(r => ({
      id: r.id, at: r.at, oms: r.oms, soort: r.soort,
      centen: r.naar === rek ? r.centen : -r.centen,
      tegen: (r.naar === rek ? r.van : r.naar).replace(/^lid:/, '').replace(/^partner:/, 'zaak ').replace(/^extern:oplaad$/, 'opgeladen').replace(/^extern:uitbetaald$/, 'bank')
    }));
    const v = verzoekenVoor(codenaam);
    /* Saldo, gereserveerd en beschikbaar staan hier alle drie, en dat is geen
       uitgebreidheid maar een noodzaak: zonder het tweede getal ziet een lid
       saldo dat hij niet kan uitgeven en kan niemand hem uitleggen waarom. Een
       zaak die een borg vastzet, moet zichtbaar zijn op het scherm van degene
       bij wie hij vastzit. Zonder waardelaag zijn saldo en beschikbaar gewoon
       hetzelfde getal en staat er geen reservering. */
    const vast = waarde ? waarde.gereserveerd(rek) : 0;
    /* En het PLAFOND staat er ook bij, want een grens die je pas raakt is een
       grens die je niet kende: de wallet toont hoeveel er nog bij kan voordat
       opladen weigert. Twee getallen, geen oordeel -- dat blijft aan het scherm
       (ONTWERP.md, uitzonderingsgestuurd). */
    // staat opladen uit door het geldmodel, dan zegt het scherm dat in plaats van een dode knop te tonen
    const uit = vrijgavePoort ? vrijgavePoort.nieuwSaldoDicht() : null;
    return { ok: true, opladenUit: uit ? uit.error : null, codenaam, saldo: saldoVan(rek), plafond: walletMax(), ruimte: walletRuimte(codenaam),
      gereserveerd: vast, beschikbaar: saldoVan(rek) - vast,
      reserveringen: waarde ? waarde.reserveringen(rek).map(r => ({
        id: r.id, centen: r.centen, doel: r.doel, tot: r.tot, door: r.ref })) : [],
      geschiedenis: rijen, aanMij: v.aanMij, vanMij: v.vanMij };
  }


  return { verzoekenVoor, overzicht };
};
