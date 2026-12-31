/* Het operationele shiftbeeld: gasten, team, voorraadverlies en verblijf.
   Omzet, belasting en betaalwijzen blijven uit het bestaande dagrapport komen. */
'use strict';
module.exports = ({ dagrapport, dagVanBon, ordersVoor, posVerkopenVan, reserveringen, verblijven, rondEuro }) => {
function shiftSamenvatting(s, datum) {
    const z = dagrapport(s, datum);
    const opDag = iso => dagVanBon(s, iso) === z.datum;
    // toppers: de meest verkochte items over kassa en app samen
    const per = { __proto__: null };
    const telItems = (items, teken = 1) => { for (const it of items || []) per[it.name] = (per[it.name] || 0) + teken * (it.qty || 1); };
    for (const o of ordersVoor(s.code)) if (o.paid && opDag(o.paidAt || o.at)) telItems(o.items);
    for (const v of posVerkopenVan(s.code)) if (opDag(v.at)) telItems(v.items, v.retour ? -1 : 1);
    const toppers = Object.entries(per).filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([naam, aantal]) => ({ naam, aantal }));
    // de gasten van vandaag
    // Eén pass, zonder vier tijdelijke arrays. Op grote reserveringsbestanden
    // scheelt dit zowel CPU als kortlevende heapobjecten/GC-pauzes.
    const gasten = { reserveringen: 0, walkIns: 0, noShows: 0, personen: 0 };
    for (const r of reserveringen()) {
      if (r.supplierCode !== s.code || r.datum !== z.datum) continue;
      if (r.walkIn) gasten.walkIns++;
      else if (r.status !== 'geannuleerd' && r.status !== 'geweigerd') gasten.reserveringen++;
      if (r.status === 'no-show') gasten.noShows++;
      if (r.status === 'aangekomen' || r.status === 'afgerond') gasten.personen += r.personen || 0;
    }
    // de derving van vandaag, tegen kostprijs
    let derving = 0;
    for (const l of s.voorraadLog || []) {
      if (l.soort !== 'verspilling' || !opDag(l.at)) continue;
      const art = (s.voorraad || []).find(a => a.id === l.artikelId);
      derving += Math.abs(l.delta || 0) * ((art && art.kostprijs) || 0);
    }
    // wie stond er op de kassa
    const team = { __proto__: null };
    for (const v of posVerkopenVan(s.code)) if (opDag(v.at) && v.actor) team[v.actor] = rondEuro((team[v.actor] || 0) + (v.total || 0));
    // de hotelkant: bezetting, aankomsten en vertrekken van vandaag, en de
    // gemiddelde kamerprijs van wie er nu slaapt (ADR)
    let verblijf = null;
    if (Array.isArray(s.rooms) && s.rooms.length) {
      let aankomsten = 0, vertrekken = 0, noShows = 0, inHuis = 0, kamerOmzet = 0;
      for (const v of verblijven()) {
        if (v.supplierCode !== s.code) continue;
        if (opDag(v.ingechecktAt)) aankomsten++;
        if (opDag(v.uitgechecktAt)) vertrekken++;
        if (v.status === 'no-show' && v.aankomst === z.datum) noShows++;
        if (v.status === 'ingecheckt') { inHuis++; kamerOmzet += v.prijsPerNacht || 0; }
      }
      verblijf = {
        bezet: s.rooms.filter(r => r.hk && r.hk.status === 'bezet').length,
        totaal: s.rooms.length,
        aankomsten, vertrekken, noShows,
        adr: inHuis ? rondEuro(kamerOmzet / inHuis) : 0
      };
    }
    return {
      ok: true, datum: z.datum,
      omzet: z.omzet, bonnen: z.bonnen, fooien: z.fooien, betaalwijzen: z.betaalwijzen,
      gasten, toppers, derving: rondEuro(derving), verblijf,
      team: Object.entries(team).sort((a, b) => b[1] - a[1]).map(([naam, omzet]) => ({ naam, omzet }))
    };
  }
return shiftSamenvatting;
};
