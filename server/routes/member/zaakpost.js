/* Domein "member", deel van winkel: POST VAN ZAKEN (MARKETING.md par. 3.2).

   Hier meldt een lid zich aan of af voor post van een zaak -- de toestemming
   waar de draaiboeken van die zaak (kern/marketing/draaiboeken.js) aan hangen.
   Besluit van de eigenaar van 20 december 2026: alleen na aanmelding. Kopen of
   volgen is geen aanmelding.

   De codenaam komt uit de sessie, nooit uit het verzoek: een lid meldt alleen
   zichzelf aan. Een gast heeft geen postvak en meldt zich dus niet aan. */
'use strict';

module.exports = (kern) => {
  const { app, auth, db, save, findSupplier, liveCodename } = kern; // en kern.rtmail voor de klikmelding
  const aanmelding = require('../../kern/marketing/aanmelding')({ db, save });

  const lid = (req, res) => {
    if (req.session.tier === 'guest') { res.status(403).json({ error: 'Hiervoor heeft u een pas nodig.' }); return null; }
    const c = liveCodename(req.session);
    if (!c) { res.status(403).json({ error: 'Uw codenaam is niet te bepalen.' }); return null; }
    return c;
  };
  const naamVan = (code) => { const s = findSupplier(code); return s ? s.name : null; };

  /* DE KLIKMELDING van de RTMAIL-lezer (kern/marketing/kliks.js). Alleen voor een
     bericht in het EIGEN postvak, van een zaak, en een link die echt in dat
     bericht staat. Er wordt geteld per mail; wie klikte wordt niet bewaard. */
  const kliks = require('../../kern/marketing/kliks')({ db, save });
  app.post('/api/member/rtmail/klik', auth, (req, res) => {
    const c = lid(req, res);
    if (!c) return;
    const b = req.body || {};
    const m = (kern.rtmail ? kern.rtmail.postvak(c, { limit: 500 }) : []).find((x) => x.id === String(b.bericht || ''));
    if (!m || m.bron !== 'zaak' || !((m.links && m.links.externeLinks) || []).includes(String(b.url || ''))) return res.json({ ok: true, geteld: false });
    res.json(kliks.klik(m.id, b.url));
  });

  app.post('/api/member/zaakpost', auth, (req, res) => {
    const c = lid(req, res);
    if (!c) return;
    // een aanmeldlink van een zaak (de Lead Magnet): alleen haar naam, aanmelden doet het lid zelf
    const z = (req.body || {}).ook ? findSupplier(String(req.body.ook)) : null;
    res.json({ ok: true, zaken: aanmelding.aanmeldingenVan(c).map((z) => ({ ...z, naam: naamVan(z.zaak) })), journaal: aanmelding.journaalVan(c),
      ook: z ? { zaak: z.code, naam: z.name } : null });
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
