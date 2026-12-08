/* Alleen-lezen Experience-adapter. De bestaande WerkOS-poort en assembler
   blijven eigenaar; dit opent geen Concern-scope en geen brokeracties. */
'use strict';
module.exports = (sctx, identiteit) => async (req, res, projecteer) => {
  const sessie = req.session;
  if (!sessie || !/^user-\d+$/.test(sessie.key || '') || !sessie.account ||
      !sctx.kern.accounts.isActief(sessie.account))
    return res.status(401).json({ error: 'Een actueel persoonlijk RTG-account is vereist.' });
  const lees = () => {
    const g = sctx.werkPoort(req, res); if (!g) return;
    if (g.directie || g.l.rtgKey !== sessie.key)
      return res.status(403).json({ error: 'Deze werkruimtecontext hoort niet bij uw account.' });
    return projecteer(sctx.startBeeld(g, 'werkruimte'));
  };
  if (identiteit.productie) return identiteit.laadContext(req, res, lees);
  return lees();
};
