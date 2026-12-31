/* Een bewaard bericht aan een lid van de werkruimte: een taak op zijn naam, zijn
   uren beoordeeld. Het gaat naar zijn RTG-account, want dat is de enige bel die een
   mens in het Werk OS heeft. Wie zijn account niet koppelde krijgt niets en ziet
   zijn taken op het startscherm; er wordt geen adres geraden. Nooit aan wie het
   zelf deed. */
'use strict';
module.exports = (sctx) => {
  const { kern, eigenVeld } = sctx;
  function meldLid(g, lidId, title, body) {
    const l = lidId && lidId !== (g.l && g.l.id) ? eigenVeld(g.w.leden || {}, lidId) : null;
    if (!l || l.status !== 'actief' || !l.rtgKey || typeof kern.notify !== 'function') return false;
    kern.notify(l.rtgKey, { icon: 'werk', title, body: String(g.w.naam || 'Uw werkruimte') + ': ' + body });
    return true;
  }
  return { meldLid };
};
