/* DE COMMISSIE LEZEN: de maandafrekening van een zaak en de werklijst van het kantoor.
   Er wordt hier niets gerekend dat niet al op de verkoop staat (./commissierekening.js)
   en niets geboekt. */
'use strict';
const { inMaandVan, datumVan } = require('../tijdzone');

module.exports = ({ afspraken, verkopen, tijd, wachtOp }) => {
  const rijVan = ({ soort, v }) => { const c = v.verkoopcommissie; return { ref: v.ref, titel: v.titel || null, soort, at: v.at, vastgesteldOp: c.at,
    verkoper: c.verkoper, koper: c.koper, pct: c.pct, verkoopCenten: c.verkoopCenten, eigenDeelCenten: c.eigenDeelCenten ?? null, grondslagCenten: c.grondslagCenten ?? null,
    commissieCenten: c.commissieCenten ?? null, btwCenten: c.btwCenten ?? null, inhoudingCenten: c.inhoudingCenten ?? null,
    terugCenten: (c.terug || {}).inhoudingCenten || 0, status: c.status, reden: c.reden || null, factuur: c.factuur || null }; };

  /* De afrekening van een zaak in een maand. Inhouding en teruggave tellen elk in
     hun eigen maand, net als de omzet en de terugstorting in de boekhouding. */
  function commissieMaand(code, maand) {
    const c = String(code || '').toUpperCase(), m = maand || datumVan(new Date(tijd()).toISOString()).slice(0, 7);
    const inMaand = inMaandVan(m), iso = t => new Date(t).toISOString();
    const alle = verkopen(c).filter(x => x.v.verkoopcommissie);
    const van = alle.filter(x => inMaand(iso(x.v.verkoopcommissie.at)) && x.v.verkoopcommissie.status !== 'vervallen');
    const tel = (rijen, f) => rijen.reduce((s, x) => s + (f(x.v.verkoopcommissie) || 0), 0);
    const inh = van.filter(x => ['verrekend', 'open'].includes(x.v.verkoopcommissie.status));
    const terug = alle.filter(x => (x.v.verkoopcommissie.terug || {}).op && inMaand(iso(x.v.verkoopcommissie.terug.op)));
    const commissieCenten = tel(inh, k => k.commissieCenten) - tel(terug, k => k.terug.commissieCenten);
    const btwCenten = tel(inh, k => k.btwCenten) - tel(terug, k => k.terug.btwCenten);
    return { maand: m, commissieCenten, btwCenten, totaalCenten: commissieCenten + btwCenten,
      openCenten: tel(inh.filter(x => x.v.verkoopcommissie.status === 'open'), k => k.inhoudingCenten),
      uitTeZoeken: van.filter(x => x.v.verkoopcommissie.status === 'uit-te-zoeken').length,
      aantal: van.length, rijen: van.map(rijVan).sort((a, b) => b.vastgesteldOp - a.vastgesteldOp) };
  }

  /* Voor het kantoor: wat staat er nog open, en wat vraagt een besluit? */
  function commissieOpen() {
    const rijen = afspraken.alleAfspraken().flatMap(a => verkopen(a.code).filter(x => x.v.verkoopcommissie &&
      ['open', 'uit-te-zoeken'].includes(x.v.verkoopcommissie.status)).map(x => ({ code: a.code, ...rijVan(x) })));
    const open = rijen.filter(r => r.status === 'open');
    const wachten = afspraken.alleAfspraken().map(a => ({ code: a.code, op: wachtOp(a.code) })).filter(x => x.op);
    return { factuurWacht: wachten.slice(0, 100), open: { aantal: open.length, centen: open.reduce((s, r) => s + r.inhoudingCenten, 0) },
      uitTeZoeken: rijen.filter(r => r.status === 'uit-te-zoeken').slice(0, 100) };
  }

  return { commissieMaand, commissieOpen };
};
