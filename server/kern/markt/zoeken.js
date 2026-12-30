/* Marktplaats (deelmodule van ../markt.js): zoeken en bladeren. Wat iemand mag zien (`zichtbaar`)
   en hoe het eruitziet (`pub`) beslist ../markt.js. */
'use strict';
const { CATEGORIEEN } = require('./regels');

module.exports = ({ kijk, zichtbaar, pub }) => {
  return function marktLijst(opt = {}, kijker) {
    const m = kijk();
    const q = String(opt.q || '').toLowerCase().trim();
    const cat = CATEGORIEEN.includes(opt.categorie) ? opt.categorie : null;
    const min = opt.min != null ? Number(opt.min) : null;
    const max = opt.max != null ? Number(opt.max) : null;
    const plaats = String(opt.plaats || '').toLowerCase().trim();
    let res = m.ads.filter(a => a.status !== 'verkocht' && zichtbaar(a, kijker));
    if (cat) res = res.filter(a => a.categorie === cat);
    if (q) res = res.filter(a => (a.titel + ' ' + a.beschrijving).toLowerCase().includes(q));
    if (plaats) res = res.filter(a => (a.plaats || '').toLowerCase().includes(plaats));
    if (min != null && !isNaN(min)) res = res.filter(a => a.prijs >= min);
    if (max != null && !isNaN(max)) res = res.filter(a => a.prijs <= max);
    const totaal = res.length;
    const page = Math.max(1, Number(opt.page) || 1);
    const per = Math.min(60, Math.max(1, Number(opt.per) || 30));
    return { ads: res.slice((page - 1) * per, page * per).map(a => pub(a, kijker)), totaal, page, per, categorieen: CATEGORIEEN };
  };
};
