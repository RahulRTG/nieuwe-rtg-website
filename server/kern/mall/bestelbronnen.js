'use strict';
/* DE KOOPKANT VAN "WAT U LOPEN HEEFT" (hoort bij ./bestellingen.js): boerderij en
   eigen merk, de boutiek, de groothandel, het hotel en de ritten. Zij ontbraken,
   dus wie in de Mall iets kocht zag het daarna nergens terug.

   Zelfde regels als de bronnen ernaast: alleen lezen, de status van het domein
   ongewijzigd, `betaald` null waar niemand het bijhoudt, en een bron die er niet
   is meldt zich als `stuk` in plaats van een korter lijstje te geven. */
module.exports = (ctx, regel) => {
  const deel = (naam) => {
    const fn = ctx.haalLopend && ctx.haalLopend()[naam];
    if (typeof fn !== 'function') throw new Error('deze bron is niet aangesloten');
    return fn;
  };
  const namen = (items, veld) => (items || []).map(i => i[veld] || i.naam).filter(Boolean).slice(0, 3).join(', ');

  const winkel = key => ctx.winkelorders.vanKoper(key).map(o => regel({ id: o.id, bron: 'mall', soort: 'winkel',
    titel: o.aantal + '× ' + o.product, aanbieder: o.verkoper, status: o.status, statusLabel: o.statusLabel, reden: o.reden,
    kanAnnuleren: o.kanAnnuleren, betaald: null, bedrag: Number(o.prijs) * o.aantal, at: o.at, pagina: '/apps/mijnmall.html#bestellingen' }));

  const boutiek = key => deel('bezorging')(key).map(b => regel({ id: b.ref, bron: 'boutiek', soort: 'bezorging',
    titel: namen(b.items, 'naam') || 'Bestelling', aanbieder: b.supplierName, status: b.status,
    betaald: b.betaald && !b.terugbetaald, bedrag: (b.waarde || 0) + (b.kosten || 0), at: b.at, pagina: '/apps/app.html' }))
    .concat(deel('apart')(key).map(a => regel({ id: a.id, bron: 'boutiek', soort: 'winkel',
      titel: a.artikelNaam, aanbieder: a.supplierName, aanbiederCode: a.supplierCode, status: a.status, statusLabel: 'Ligt apart tot ' + a.tot,
      betaald: null, bedrag: a.price, at: a.at, pagina: '/apps/app.html' })));

  const groothandel = key => deel('groothandel')({ soort: 'lid', id: key }).map(o => regel({ id: o.ref, bron: 'groothandel', soort: 'groothandel',
    titel: namen(o.regels, 'naam') || 'Boodschappen', aanbieder: o.groothandelNaam, aanbiederCode: o.groothandelCode,
    status: o.status, betaald: null, bedrag: o.subtotaal, at: o.at, pagina: '/apps/app.html' }));

  const hotel = key => deel('verblijven')(key).map(v => regel({ id: v.ref || v.id, bron: 'hotel', soort: 'verblijf',
    titel: v.roomName, aanbieder: v.supplierName, aanbiederCode: v.supplierCode, status: v.status, reden: v.reden,
    betaald: null, bedrag: v.totaal, wanneer: v.aankomst + ' t/m ' + v.vertrek, at: v.at, pagina: '/apps/hotels.html' }));

  const ritten = key => (ctx.db.data.rides || []).filter(r => r && (r.customerKey || r.customerTier) === key).map(r => regel({
    id: r.ref, bron: 'ritten', soort: 'ride', titel: r.from + ' naar ' + (r.to || 'bestemming'), aanbieder: r.supplierName,
    aanbiederCode: r.supplierCode, status: r.status, betaald: r.paid, bedrag: r.quote, wanneer: r.when, at: r.at, pagina: '/apps/rit.html' }));

  return [['mall', winkel], ['boutiek', boutiek], ['groothandel', groothandel], ['hotel', hotel], ['ritten', ritten]];
};
