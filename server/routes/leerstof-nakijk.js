/* Routes van het nakijkscherm voor vakspecialisten. De regels, ook wie het mag,
   staan in kern/leerstof-nakijk.js. Een vakspecialist is een lid met een eigen
   account; een demo of gast heeft geen mens om een oordeel aan te hangen. */
'use strict';
module.exports = (kern) => {
  const { app, auth, officeAuth } = kern;
  const { nakijk: n } = kern.leerMateriaal;
  const stuur = (res, r) => r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r);
  const lid = (req, res) => {
    if (req.session.account) return req.session.account.id;
    res.status(403).json({ error: 'Nakijken kan alleen met een eigen RTG-account.' });
    return null;
  };

  app.post('/api/leerstof/nakijken', auth, (req, res) => { const id = lid(req, res); if (id != null) stuur(res, n.overzicht(id, req.body || {})); });
  app.post('/api/leerstof/nakijken/stuk', auth, (req, res) => { const id = lid(req, res); if (id != null) stuur(res, n.stuk(id, req.body || {})); });
  app.post('/api/leerstof/nakijken/oordeel', auth, (req, res) => { const id = lid(req, res); if (id != null) stuur(res, n.oordeel(id, req.body || {})); });
  app.post('/api/office/leerstof/afgekeurd', officeAuth, (req, res) => stuur(res, n.afgekeurd()));
};
