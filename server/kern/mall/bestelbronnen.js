'use strict';
/* DE KOOPKANT VAN "WAT U LOPEN HEEFT" (hoort bij ./bestellingen.js): boerderij en
   eigen merk, de boutiek, de groothandel, het hotel en de ritten. Zij ontbraken,
   dus wie in de Mall iets kocht zag het daarna nergens terug.

   Zelfde regels als de bronnen ernaast: alleen lezen, de status van het domein
   ongewijzigd, `betaald` null waar niemand het bijhoudt, en een bron die er niet
   is meldt zich als `stuk` in plaats van een korter lijstje te geven. */
const { eigenVeld } = require('../util');
const { naarCenten, regelCenten } = require('../geld/eenheid');
module.exports = (ctx, regel, { winkels, bonnen, ritten: alleRitten }) => {
  const deel = (naam) => {
    const fn = ctx.haalLopend && ctx.haalLopend()[naam];
    if (typeof fn !== 'function') throw new Error('deze bron is niet aangesloten');
    return fn;
  };
  const namen = (items, veld) => (items || []).map(i => i[veld] || i.naam).filter(Boolean).slice(0, 3).join(', ');

  // een onleesbare prijs telt hier als nul: de regel blijft staan, zonder bedrag
  const stukMaal = (prijs, aantal) => regelCenten(naarCenten(prijs) || 0, aantal || 1);

  // een boerderijprijs draagt zijn totaal, het eigen merk een prijs per stuk of per maand
  const winkelbedrag = o => { const p = o.prijs || {}; if (o.totaalCenten) return o.totaalCenten / 100; return p.totaal != null ? p.totaal : (Number(p.eenmalig || p.perMaand) || 0) * o.aantal; };

  /* Gekocht aan de kassa van een boutiek, met zijn lidmaatschap erbij: per bon een
     bestelling. Zonder deze kon hij in RTG niets terugsturen wat hij daar kocht. */
  function aankopen(key) {
    const uit = [];
    for (const s of winkels()) {
      const rec = eigenVeld(s && s.klanten, key), perBon = new Map();
      for (const h of (rec && rec.historie) || []) if (h.bon) perBon.set(h.bon, (perBon.get(h.bon) || []).concat(h));
      for (const [bon, rijen] of perBon) {
        const b = bonnen(s.code).find(x => x.id === bon);
        const delen = rijen.map(h => { const a = (s.artikelen || []).find(x => (x.varianten || []).some(v => v.vsku === h.sku));
          return a && { koopbaarId: 'artikel:' + s.code + ':' + a.id, vsku: h.sku, titel: h.naam, aantal: h.aantal || 1, centen: Math.round(h.bedrag * 100) }; }).filter(Boolean);
        uit.push(regel({ id: bon, delen, bron: 'boutiek', soort: 'winkel', titel: namen(rijen, 'naam') || 'Aankoop', aanbieder: s.name, aanbiederCode: s.code,
          status: b && b.geannuleerd ? 'geannuleerd' : 'afgerond', statusLabel: b && b.geannuleerd ? 'Teruggedraaid' : 'Gekocht in de winkel',
          betaald: b ? !b.betaling && !b.geannuleerd : null, bedrag: rijen.reduce((n, h) => n + (h.bedrag || 0), 0), at: rijen[0].at, pagina: '/apps/app.html' }));
      }
    }
    return uit;
  }

  const winkel = key => ctx.winkelorders.vanKoper(key).map(o => regel({ id: o.id, delen: [{ koopbaarId: o.koopbaarId, titel: o.product, aantal: o.aantal, centen: Math.round(winkelbedrag(o) * 100) }], bron: 'mall',
    aanbiederCode: o.leverancier, soort: 'winkel',
    titel: o.aantal + '× ' + o.product, aanbieder: o.verkoper, status: o.status, statusLabel: o.statusLabel, reden: o.reden,
    kanAnnuleren: o.kanAnnuleren, kanBetalen: o.kanBetalen, geldzin: o.afrekenen, maand: o.maand, betaald: o.betaald, bedrag: winkelbedrag(o), at: o.at, pagina: '/apps/mijnmall.html#bestellingen' }));

  // twee stukken van dezelfde maat zijn een regel van twee; anders kan het tweede niet terug
  function perMaat(b) {
    const per = new Map();
    for (const i of (b.items || []).filter(x => x.artikelId)) {
      const k = i.artikelId + '|' + i.vsku, d = per.get(k) || { koopbaarId: 'artikel:' + b.supplierCode + ':' + i.artikelId, vsku: i.vsku, titel: i.naam + (i.maat ? ' (' + i.maat + ')' : ''), aantal: 0, centen: 0 };
      d.aantal += i.aantal || 1; d.centen += stukMaal(i.prijs, i.aantal); per.set(k, d);
    }
    return [...per.values()];
  }

  const boutiek = key => deel('bezorging')(key).map(b => regel({ id: b.ref, bron: 'boutiek', soort: 'bezorging',
    aanbiederCode: b.supplierCode, delen: perMaat(b),
    titel: namen(b.items, 'naam') || 'Bestelling', aanbieder: b.supplierName, status: b.status, statusLabel: b.statusLabel, reden: b.reden,
    kanAnnuleren: b.kanAnnuleren, kanBetalen: b.kanBetalen, geldzin: b.terugbetaald ? 'Het geld staat weer op uw RTG Pay.' : b.kanBetalen ? 'Nog niet betaald. Zonder betaling vervalt de bestelling na een uur.' : null,
    levering: { wijze: b.wijze, zending: b.zending, nietOntvangen: b.nietOntvangen, vraagOntvangst: b.wijze === 'post' && b.status === 'onderweg' },
    betaald: b.betaald && !b.terugbetaald, bedrag: (b.waarde || 0) + (b.kosten || 0), at: b.at, pagina: '/apps/mijnmall.html#bestellingen' }))
    .concat(deel('apart')(key).map(a => regel({ id: a.id, koopbaarIds: a.artikelId ? ['artikel:' + a.supplierCode + ':' + a.artikelId] : [], bron: 'boutiek', soort: 'winkel',
      titel: a.artikelNaam, aanbieder: a.supplierName, aanbiederCode: a.supplierCode, status: a.status, statusLabel: 'Ligt apart tot ' + a.tot,
      betaald: null, bedrag: a.price, at: a.at, pagina: '/apps/app.html' })))
    .concat(aankopen(key));

  const groothandel = key => deel('groothandel')({ soort: 'lid', id: key }).map(o => regel({ id: o.ref, bron: 'groothandel',
    delen: (o.regels || []).map(r => ({ koopbaarId: 'gh:' + o.groothandelCode + ':' + r.productId, titel: r.naam, aantal: r.aantal, centen: stukMaal(r.prijs, r.aantal) })), soort: 'groothandel',
    titel: namen(o.regels, 'naam') || 'Boodschappen', aanbieder: o.groothandelNaam, aanbiederCode: o.groothandelCode,
    status: o.status, betaald: null, bedrag: o.subtotaal, at: o.at, pagina: '/apps/app.html' }));

  const hotel = key => deel('verblijven')(key).map(v => regel({ id: v.ref || v.id, koopbaarIds: ['verblijf:' + v.supplierCode], bron: 'hotel', soort: 'verblijf',
    titel: v.roomName + (v.zakelijk ? ' (op rekening van ' + v.zakelijk.orgNaam + ')' : ''), aanbieder: v.supplierName, aanbiederCode: v.supplierCode, status: v.status, reden: v.reden,
    betaald: null, bedrag: v.totaal, wanneer: v.aankomst + ' t/m ' + v.vertrek, at: v.at, pagina: '/apps/hotels.html' }));

  const ritten = key => alleRitten().filter(r => r && (r.customerKey || r.customerTier) === key).map(r => regel({
    id: r.ref, koopbaarIds: ['vervoer:' + r.supplierCode], bron: 'ritten', soort: 'ride', titel: r.from + ' naar ' + (r.to || 'bestemming'), aanbieder: r.supplierName,
    aanbiederCode: r.supplierCode, status: r.status, betaald: !!r.paid && !r.refunded, bedrag: r.quote, wanneer: r.when, at: r.at, pagina: '/apps/rit.html' }));

  return [['mall', winkel], ['boutiek', boutiek], ['groothandel', groothandel], ['hotel', hotel], ['ritten', ritten]];
};
