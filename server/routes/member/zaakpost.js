/* Domein "member", deel van winkel: POST VAN ZAKEN (MARKETING.md par. 3.2).

   Hier meldt een lid zich aan of af voor post van een zaak -- de toestemming
   waar de draaiboeken van die zaak (kern/marketing/draaiboeken.js) aan hangen.
   Besluit van de eigenaar van 20 december 2026: alleen na aanmelding. Kopen of
   volgen is geen aanmelding.

   De codenaam komt uit de sessie, nooit uit het verzoek: een lid meldt alleen
   zichzelf aan. Een eigen account en codenaam zijn vereist, een betaalpas niet. */
'use strict';

module.exports = (kern) => {
  const { app, auth, db, save, findSupplier, liveCodename } = kern;
  const aanmelding = require('../../kern/marketing/aanmelding')({ db, save });

  const lid = (req, res) => {
    if (!req.session.account) { res.status(403).json({ error: 'Log in met uw eigen account om post van zaken te beheren.' }); return null; }
    const c = liveCodename(req.session);
    if (!c) { res.status(403).json({ error: 'Uw codenaam is niet te bepalen.' }); return null; }
    return c;
  };
  const naamVan = (code) => { const s = findSupplier(code); return s ? s.name : null; };

  app.post('/api/member/zaakpost', auth, (req, res) => {
    const c = lid(req, res);
    if (!c) return;
    res.json({ ok: true, zaken: aanmelding.aanmeldingenVan(c).map((z) => ({ ...z, naam: naamVan(z.zaak) })), journaal: aanmelding.journaalVan(c) });
  });

  app.post('/api/member/zaakpost/zet', auth, (req, res) => {
    const c = lid(req, res);
    if (!c) return;
    const b = req.body || {};
    const zaak = findSupplier(String(b.zaak || ''));
    if (!zaak) return res.status(404).json({ error: 'Deze zaak bestaat niet.' });
    if (typeof b.aan !== 'boolean') return res.status(400).json({ error: 'Zeg of u post wilt ontvangen: aan of uit.' });
    const r = aanmelding.zet(zaak.code, c, b.aan);
    if (r.error) return res.status(r.status || 400).json(r);
    res.json({ ...r, zaak: zaak.code, naam: zaak.name });
  });
};
