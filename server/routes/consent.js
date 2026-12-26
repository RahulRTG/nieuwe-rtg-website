/* Routes "consent": het Consent Center (kern/consent.js). Lezen wie wat mag, en
   het bij de bron intrekken. Alleen voor het lid zelf; er staat hier niets dat
   een zaak of een kantoor kan opvragen. */
module.exports = (kern) => {
  const { app, auth, consentVan, consentIntrek, relatiesVan, gevolgenVan, relatieSluit } = kern;
  const stuur = (res, r) => { const { status, ...rest } = r; res.status(status || 200).json(rest); };

  const legacyOntvangst = require('../lib/idem-poort')({ naAutorisatie: {
    authority: req => req.documentAuthority(),
    sleutel: req => require('../lib/idem-sleutelbepaling').sleutelVan(req) ||
      (typeof req.body?.idempotentieSleutel === 'string' ? req.body.idempotentieSleutel :
        typeof req.body?.idem === 'string' ? req.body.idem : null)
  } });
  const sluitOntvangst = async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // Drop owns durable receipts; only the existing legacy route uses this window.
    if (String(req.body?.partij || '').startsWith('drop-lid:')) return next();
    try {
      const stand = await relatiesVan(req.session.key, context(req));
      const relatie = stand?.relaties?.find(r => r.partij === req.body?.partij);
      if (!stand?.ok || stand.storingen?.length || relatie?.rijen.some(r => r.laag === 'rtg-drop')) return next();
    } catch (_) { return next(); }
    return legacyOntvangst(req, res, next);
  };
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
  app.post('/api/toestemming/relatie/sluit', auth, sluitOntvangst, run(req => {
    const body = req.body || {}, ctx = context(req);
    const keys = [req.get('Idempotency-Key'), body.idem, body.idempotentieSleutel].filter(x => x !== undefined);
    const invalid = Object.keys(body).some(k => !['partij', 'idem', 'idempotentieSleutel'].includes(k)) ||
      keys.some(k => typeof k !== 'string' || !/^[a-zA-Z0-9_-]{16,100}$/.test(k)) ||
      new Set(keys).size > 1 || typeof body.partij !== 'string';
    if (invalid) ctx.operationError = { status: 400, error: 'De sluitopdracht bevat ongeldige of tegenstrijdige invoer.' };
    else ctx.operationId = keys[0];
    return relatieSluit(req.session.key, String(body.partij || ''), ctx);
  }));
};
