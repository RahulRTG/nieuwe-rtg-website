/* Gezinsgezag, los van de domeinmontage. Een gast heeft een sessie maar
   geen toegang tot privezaken. De passkeyceremonie zoekt het profiel na
   afloop opnieuw op; een verdwenen profiel wordt nooit teruggeschreven.
   De bestaande deur en tokenverificatie blijven de autoriteitsbron. */
'use strict';

module.exports = ({ G, gctx, save, nu, eigenVeld, gezinVan, profielVan, tokenUit, isGast }) => {
  // De zware passkeypoort komt later in opzet/kernlaag7-eigenaar.js.
  const setPasskey = f => { gctx.passkeyVan = f; };
  function koppelPasskey(s, userId) {
    const g = G()[s.g.code], p = g && eigenVeld(g.profielen, s.p.id);
    if (p) { p.passkey = { userId, at: nu() }; save(); }
    return !!p;
  }
  function sessieVan(req, res) {
    const g = gezinVan(req, res); if (!g) return null;
    const p = profielVan(g, tokenUit(req));
    if (!p) { res.status(403).json({ error: 'Log opnieuw in bij je gezin.' }); return null; }
    return { g, p };
  }
  function familieVan(req, res) {
    const s = sessieVan(req, res); if (!s) return null;
    if (isGast(s.p)) { res.status(403).json({ error: 'Dit hoort bij de privezaken van het gezin. Als oppas of familie heb je hier geen toegang toe.' }); return null; }
    return s;
  }
  return { setPasskey, koppelPasskey, sessieVan, familieVan };
};
