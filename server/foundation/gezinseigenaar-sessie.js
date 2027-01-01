/* RTFoundation (deelmodule van ./gezinseigenaar.js): WELKE INGANG EEN ACCOUNT OPENT.

   Het gezin maken, kinderen toevoegen en wissen staat in ./gezinseigenaar.js; hier staat
   alleen wie met zijn account in welk profiel binnenkomt, en wat hij dan van zijn gezin ziet. */
'use strict';
const { zelfstandig } = require('../lib/leeftijd');

module.exports = (gctx, ctx, { accountGezin, beheerderVanAccount, overzicht }) => {
  const { save, pubProfiel, pubGezin, gezinstoken, isBeschermd } = gctx;
  const eigenLid = userId => (ctx.achttien ? ctx.achttien.lidVan(userId) : null); // ./gezinachttien.js

  /* De sessie van de ouder zelf, of -- met volwassen -- die van een kind. */
  function sessie({ userId, profielId, volwassen }) {
    // wie 18 is en een eigen ingang heeft, opent met zijn account alleen zijn eigen profiel
    const lid = eigenLid(userId), eigenG = accountGezin(userId);
    if (lid && (!eigenG || profielId === lid.p.id)) {
      const token = gezinstoken.geef(lid.g, lid.p); save();
      return { code: lid.g.code, token, profiel: pubProfiel(lid.p, true), gezin: pubGezin(lid.g) };
    }
    const g = eigenG;
    if (!g) return { status: 404, error: 'Er hangt nog geen gezin aan dit account.' };
    const p = profielId ? g.profielen[String(profielId)] : beheerderVanAccount(g, userId);
    if (!p || !Object.prototype.hasOwnProperty.call(g.profielen, p.id))
      return { status: 404, error: 'Dit profiel bestaat niet in je gezin.' };
    if (p.rol === 'gast') return { status: 409, error: 'Een oppas of familielid logt in met een eigen account en uitnodiging.' };
    if (p.rol === 'beheerder' && !(p.account && p.account.userId === userId))
      return { status: 403, error: 'Een andere beheerder logt zelf in.' };
    if (zelfstandig(p)) return { status: 403, error: 'Dit gezinslid is 18 of ouder en opent het eigen profiel zelf.' };
    if (isBeschermd(p) && volwassen !== true)
      return { status: 403, error: 'Kinderfuncties gaan open zodra RTG je paspoort heeft gecontroleerd.', hoe: 'paspoort' };
    const token = gezinstoken.geef(g, p); save();
    return { code: g.code, token, profiel: pubProfiel(p, true), gezin: pubGezin(g) };
  }

  // Alleen de echte ceremonie kan deze eenmalige interne ontvangst maken.
  // De aanroeper publiceert dit binnen de duurzame foundation-transactie.
  function eigenGezinBewijsSessie(g, p, ontvangst) {
    const token = gezinstoken.geefEigen(g, p, ontvangst);
    return token ? { code:g.code, token, profiel:pubProfiel(p, true), gezin:pubGezin(g) }
      : { status:403, error:'Een verse eigen passkeybevestiging ontbreekt.' };
  }

  function mijn(userId) {
    const g = accountGezin(userId), lid = eigenLid(userId);
    const ingang = g && ctx.achttien ? ctx.achttien.hulp.bezwaar.voorOuder(userId) : [];
    return Object.assign(g ? overzicht(g, userId) : { gezin: null }, ingang.length ? { ingangVragen: ingang } : {},
      lid ? { eigenIngang: { gezinNaam: lid.g.naam, profiel: pubProfiel(lid.p, true) } } : {},
      !lid && ctx.achttien && ctx.achttien.hulp.mijn(userId) ? { ingangHulp: ctx.achttien.hulp.mijn(userId) } : {});
  }

  return { sessie, eigenGezinBewijsSessie, mijn };
};
