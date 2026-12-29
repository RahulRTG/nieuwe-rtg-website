/* Routes "consent": het Consent Center (kern/consent.js). Lezen wie wat mag, en
   het bij de bron intrekken. Alleen voor het lid zelf; er staat hier niets dat
   een zaak of een kantoor kan opvragen. */
module.exports = (kern) => {
  const { app, auth, consentVan, consentIntrek, relatiesVan, gevolgenVan, relatieSluit } = kern;
  const stuur = (res, r) => { const { status, ...rest } = r; res.status(status || 200).json(rest); };

  const sleutelBepaling = require('../lib/idem-sleutelbepaling');
  const { TTL_MS, afdrukVan } = require('../lib/idem-kast');
  const { STANDAARD_TTL } = require('../lib/dubbeltikkast');
  function legacySleutel(req) {
    const kop = sleutelBepaling.sleutelVan(req), b = req.body || {};
    if (kop) return { sleutel: kop, vensterMs: TTL_MS };
    const lang = typeof b.idempotentieSleutel === 'string' ? b.idempotentieSleutel :
      typeof b.idem === 'string' ? b.idem : null;
    if (lang) return { sleutel: lang.trim(), vensterMs: TTL_MS };
    return { sleutel: require('../lib/dubbeltik').sleutelUit(req), vensterMs: STANDAARD_TTL };
  }
  const legacyOntvangst = require('../lib/idem-poort')({ naAutorisatie: {
    authority: req => req.documentAuthority(),
    sleutel: req => legacySleutel(req).sleutel,
    vensterMs: req => legacySleutel(req).vensterMs,
    afdruk: req => {
      const { idempotencyKey, ...inhoud } = req.body || {};
      return afdrukVan(inhoud);
    }
  } });
  const mutatieOntvangst = async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.path.toLowerCase().replace(/\/$/, '') === '/api/toestemming/intrek')
      return String(req.body?.laag || '') === 'rtg-drop' ? next() : legacyOntvangst(req, res, next);
    // Drop owns durable receipts; only legacy mutations use this window.
    if (String(req.body?.partij || '').startsWith('drop-lid:')) return next();
    try {
      const stand = await relatiesVan(req.session.key, context(req));
      const relatie = stand?.relaties?.find(r => r.partij === String(req.body?.partij || ''));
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
  app.post('/api/toestemming/intrek', auth, mutatieOntvangst, run(req => consentIntrek(req.session.key, req.body || {}, context(req))));
  app.post('/api/toestemming/relaties', auth, run(req => relatiesVan(req.session.key, context(req))));
  app.post('/api/toestemming/relatie/gevolgen', auth, run(req =>
    gevolgenVan(req.session.key, String((req.body || {}).partij || ''), context(req))));
  app.post('/api/toestemming/relatie/sluit', auth, mutatieOntvangst, run(req => {
    const body = req.body || {}, opdracht = context(req);
    const keys = [req.get('Idempotency-Key'), body.idem, body.idempotentieSleutel, body.idempotencyKey].filter(x => x !== undefined);
    const invalid = Object.keys(body).some(k => !['partij', 'idem', 'idempotentieSleutel', 'idempotencyKey'].includes(k)) ||
      keys.some(k => typeof k !== 'string' || !/^[a-zA-Z0-9_-]{16,100}$/.test(k)) ||
      new Set(keys).size > 1 || typeof body.partij !== 'string';
    if (invalid) opdracht.operationError = { status: 400, error: 'De sluitopdracht bevat ongeldige of tegenstrijdige invoer.' };
    else opdracht.operationId = keys[0];
    return relatieSluit(req.session.key, String(body.partij || ''), opdracht);
  }));
};
