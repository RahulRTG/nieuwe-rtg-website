/* Routes "consent": het Consent Center (kern/consent.js). Lezen wie wat mag, en
   het bij de bron intrekken. Alleen voor het lid zelf; er staat hier niets dat
   een zaak of een kantoor kan opvragen. */
module.exports = (kern) => {
  const { app, auth, consentVan, consentIntrek, relatiesVan, gevolgenVan, relatieSluit } = kern;
  const stuur = (res, r) => { const { status, ...rest } = r; res.status(status || 200).json(rest); };

  const context = req => ({ authority: req.documentAuthority, sessionBinding: req.documentSessionBinding });
  const run = fn => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const result = await fn(req);
      if (req.documentAuthority() !== true) return stuur(res, { status: 401, error: 'Uw sessie is ingetrokken.' });
      stuur(res, result);
    }
    catch (e) { stuur(res, { status: 503, error: 'De toestemmingsbron is niet bereikbaar; de uitkomst is niet bevestigd.' }); }
  };
  app.post('/api/toestemming', auth, run(req => consentVan(req.session.key, context(req))));
  app.post('/api/toestemming/intrek', auth, run(req => consentIntrek(req.session.key, req.body || {}, context(req))));
  app.post('/api/toestemming/relaties', auth, run(req => relatiesVan(req.session.key, context(req))));
  app.post('/api/toestemming/relatie/gevolgen', auth, run(req =>
    gevolgenVan(req.session.key, String((req.body || {}).partij || ''), context(req))));
  app.post('/api/toestemming/relatie/sluit', auth, run(req =>
    relatieSluit(req.session.key, String((req.body || {}).partij || ''), context(req))));
};
