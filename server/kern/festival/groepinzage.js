/* Lidgebonden festivalgroepinzage en intern zoeken op groepscode.
   Lezing behoudt de bestaande collectietransactie en codegeldigheid. */
'use strict';
const { eigenVeld } = require('../util');
module.exports = ({ schoon, transactie, editieIn, bak, isLid, toegang, publiek, festivalCollectieLezen }) => {
  /* Alleen een lid ziet de stand; zonderPas blijft een getal, geen aansporing. */
  function groepStand(fid, eid, id, codenaam) {
    const wie = schoon(codenaam, 60);
    return transactie(bron => {
      const e = editieIn(bron, fid, eid);
      if (!e) return { status: 404, error: 'Deze editie bestaat niet.' };
      const g = eigenVeld(bak(e), String(id || ''));
      if (!g || g.beeindigd || !isLid(g, wie)) return { status: 404, error: 'Deze groep bestaat niet.' };
      const passen = Object.values(e.passen || {});
      const leden = g.leden.map(l => ({ codenaam: l.codenaam, sinds: l.sinds,
        heeftPas: passen.some(p => !p.ingetrokken && p.drager === l.codenaam) }));
      return { ok: true, id: g.id, naam: g.naam, maker: g.maker, toegang: toegang.publiek(g),
        leden, zonderPas: leden.filter(l => !l.heeftPas).length };
    });
  }

  const groepenVan = (e, codenaam) => Object.values((e && e.groepen) || {})
    .filter(g => !g.beeindigd && isLid(g, codenaam)).map(publiek);

  /* Alleen intern: een gast zonder bestaand festival kan met een code meedoen.
     Bij nul of meerdere treffers wordt niet gegokt. */
  function groepEditieVanCode(code) {
    const c = schoon(code, 100);
    if (!c) return null;
    const bron = festivalCollectieLezen();
    const treffers = toegang.zoek(bron, c).filter(x => !toegang.reden(x.g))
      .map(x => ({ fid: x.f.id, eid: x.e.id }));
    if (!treffers.length) return null;
    if (treffers.length > 1) return { meerdere: true };
    return treffers[0];
  }

  return { groepStand, groepenVan, groepEditieVanCode };
};
