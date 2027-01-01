/* Gezinsgezag, los van de domeinmontage. Een gast heeft een sessie maar
   geen toegang tot privezaken. De passkeyceremonie zoekt het profiel na
   afloop opnieuw op; een verdwenen profiel wordt nooit teruggeschreven.
   De bestaande deur en tokenverificatie blijven de autoriteitsbron. */
'use strict';
const { zelfstandig } = require('../lib/leeftijd');

/* WIENS PASSKEY HOORT AAN DIT PROFIEL? Van dit profiel zelf, nooit van een ander uit het gezin: met
   zijn eigen vinger verlengde een ouder de sessie van zijn kind steeds met zeven dagen. Hangt er een
   account aan het profiel, dan alleen dat account. */
function eigenPasskey(g, p, userId) {
  if (userId == null) return false;
  if (p.account) return p.account.userId === userId;
  if (zelfstandig(p) || (g.eigenaar && g.eigenaar.userId === userId)) return false;
  return !Object.values(g.profielen || {}).some(x => x !== p && [x.account, x.koppel].some(a => a && a.userId === userId));
}

/* Hoort dit account al bij dit gezin? De beheerder, een gekoppelde gast, een eigen ingang, en ook een
   uitgenodigde ouder: die heeft alleen een pincode, dus zijn passkey is het enige spoor van zijn account.
   `behalve` is het profiel waar het om gaat: een passkey daarop kan van de jongere zelf zijn. */
function accountInGezin(g, userId, behalve) {
  if (userId == null) return false;
  if (g.eigenaar && g.eigenaar.userId === userId) return true;
  return Object.values(g.profielen || {}).some(x => [x.account, x.koppel, x !== behalve && x.passkey].some(a => a && a.userId === userId));
}

module.exports = ({ G, gctx, save, nu, eigenVeld, gezinVan, profielVan, tokenUit, isGast }) => {
  // De zware passkeypoort komt later in opzet/kernlaag7-eigenaar.js.
  const setPasskey = f => { gctx.passkeyVan = f; };
  gctx.eigenPasskey = eigenPasskey; // voor ./gezinsdeur.js
  function koppelPasskey(s, userId) {
    const g = G()[s.g.code], p = g && eigenVeld(g.profielen, s.p.id);
    if (!p) return false;
    if (!eigenPasskey(g, p, userId)) return { status: 403, error: 'Een passkey hangt alleen aan uw eigen profiel.' };
    p.passkey = { userId, at: nu() }; save();
    return true;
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
Object.assign(module.exports, { eigenPasskey, accountInGezin });

// Een wachtend sociaal verzoek blijft aan dezelfde geloofsbrief en rol gebonden.
// Geen document- of AI-bevoegdheid: de bestaande gezinstokenverificatie beslist.
module.exports.bindSociaal = (req, sessie, verifieer) => {
  const code = req.body.code, token = req.body.token;
  const kenmerken = s => s && !s.gast ? JSON.stringify([
    s.g?.code, s.p?.id, s.handle, s.p?.rol, s.beheerder, s.beschermd, s.kind
  ]) : null;
  const begin = kenmerken(sessie);
  let dicht = !begin;
  const authority = () => {
    if (dicht) return false;
    try {
      dicht = req.socialAuthority !== authority || req.body.code !== code || req.body.token !== token ||
        kenmerken(verifieer(code, token)) !== begin;
    } catch (_) { dicht = true; }
    return !dicht;
  };
  req.socialAuthority = authority;
  return authority;
};
