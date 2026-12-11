/* Privé makerswerk voor een lid zonder zaak. Geen supplier-context of
   publicatie-/betaalroute. Mount met de bestaande ledenauthenticatie. */
'use strict';
module.exports = ({ app, auth, accounts, crypto }) => {
  const creatorLid = require('../kern/creator-lid')({ accounts, crypto });
  function account(req, res) {
    const id = req.session && req.session.account && req.session.account.id;
    const a = id == null ? null : accounts.getUserById(id);
    if (!a || !a.codename) { res.status(403).json({ error: 'Log in met uw eigen RTG-account voor uw privéwerkruimte.' }); return null; }
    res.set('Cache-Control', 'no-store');
    return a;
  }
  app.post('/api/creator/overzicht', auth, (req, res) => {
    const a = account(req, res); if (a) res.json(creatorLid.overzicht(a));
  });
  const doe = naam => async (req, res, next) => {
    const a = account(req, res); if (!a) return;
    try {
      const r = await creatorLid[naam](a, req.body || {}, { accountId: a.id });
      if (r.error) return res.status(r.status || 400).json(r);
      res.json({ ...creatorLid.overzicht(a), ontvangst: r.ontvangst, herhaald: r.herhaald });
    } catch (e) { next(e); }
  };
  app.post('/api/creator/doel', auth, doe('zetDoel'));
  app.post('/api/creator/proef', auth, doe('zetProef'));
  app.post('/api/creator/waarneming', auth, doe('zetWaarneming'));
  app.post('/api/creator/evaluatie', auth, doe('zetEvaluatie'));
  app.post('/api/creator/export', auth, (req, res) => {
    const a = account(req, res); if (!a) return;
    const r = creatorLid.exportGroei(a, { accountId: a.id });
    res.status(r.status || 200).json(r);
  });
};
