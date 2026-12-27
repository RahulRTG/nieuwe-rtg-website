/* Domein "member", deel van winkel: POST VAN ZAKEN (MARKETING.md par. 3.2).

   Hier meldt een lid zich aan of af voor post van een zaak -- de toestemming
   waar de draaiboeken van die zaak (kern/marketing/draaiboeken.js) aan hangen.
   Besluit van de eigenaar van 20 december 2026: alleen na aanmelding. Kopen of
   volgen is geen aanmelding.

   De codenaam komt uit de sessie, nooit uit het verzoek: een lid meldt alleen
   zichzelf aan.

   AANMELDEN VRAAGT EEN PAS, AFMELDEN NIET. Wie zijn pas opzegt houdt zijn
   account en zijn postvak, en krijgt dus nog de post waar hij om vroeg. Die moet
   hij kunnen zien en uitzetten: toestemming intrekken is net zo makkelijk als
   haar geven (AVG art. 7 lid 3). Alleen een bezoeker zonder account blijft
   buiten; die heeft geen postvak (zelfde onderscheid als ./privacy.js).

   BIJ EEN ZAAK DIE RTG HEEFT STILGEZET meldt niemand zich meer aan: haar link
   staat nog op De Salon en op haar site, maar zij verstuurt niets. Afmelden kan
   ook daar altijd. */
'use strict';
const huislink = require('../../../public/shared/huislink');
const { stilgezet } = require('../../kern/partnerstand');

module.exports = (kern) => {
  const { app, auth, db, save, findSupplier, liveCodename } = kern; // en kern.rtmail voor de klikmelding
  const aanmelding = require('../../kern/marketing/aanmelding')({ db, save });

  const zonderAccount = (req) => req.session.tier === 'guest' && !req.session.account;
  const zonderPas = (req) => req.session.tier === 'guest';
  const lid = (req, res) => {
    if (zonderAccount(req)) { res.status(403).json({ error: 'Hiervoor heeft u een account nodig.' }); return null; }
    const c = liveCodename(req.session);
    if (!c) { res.status(403).json({ error: 'Uw codenaam is niet te bepalen.' }); return null; }
    return c;
  };
  const naamVan = (code) => { const s = findSupplier(code); return s ? s.name : null; };

  /* DE KLIKMELDING van de RTMAIL-lezer (kern/marketing/kliks.js). Alleen voor een
     bericht in het EIGEN postvak, van een zaak, en een link die echt in dat
     bericht staat: een externe, of een adres in RTG (public/shared/huislink.js). Er
     wordt geteld per mail; wie klikte wordt niet bewaard. */
  const kliks = require('../../kern/marketing/kliks')({ db, save });
  app.post('/api/member/rtmail/klik', auth, (req, res) => {
    const c = lid(req, res);
    if (!c) return;
    const b = req.body || {};
    const m = (kern.rtmail ? kern.rtmail.postvak(c, { limit: 500 }) : []).find((x) => x.id === String(b.bericht || ''));
    const erin = m && m.bron === 'zaak' ? [...((m.links && m.links.externeLinks) || []), ...huislink.alle(m.tekst)] : [];
    if (!erin.includes(String(b.url || ''))) return res.json({ ok: true, geteld: false });
    res.json(kliks.klik(m.id, b.url, kern.rtmail.zendingVan(c, m.id)));
  });

  app.post('/api/member/zaakpost', auth, (req, res) => {
    const c = lid(req, res);
    if (!c) return;
    // een aanmeldlink van een zaak (de Lead Magnet): alleen haar naam, aanmelden doet het lid zelf
    const gevraagd = (req.body || {}).ook ? findSupplier(String(req.body.ook)) : null;
    const z = stilgezet(gevraagd) ? null : gevraagd;
    res.json({ ok: true, magAanmelden: !zonderPas(req),
      zaken: aanmelding.aanmeldingenVan(c).map((z) => ({ ...z, naam: naamVan(z.zaak) })), journaal: aanmelding.journaalVan(c),
      ook: z ? { zaak: z.code, naam: z.name } : null });
  });

  app.post('/api/member/zaakpost/zet', auth, (req, res) => {
    const c = lid(req, res);
    if (!c) return;
    const b = req.body || {}, code = String(b.zaak || '');
    const zaak = findSupplier(code);
    // afmelden kan ook van een zaak die er niet meer is, zolang het een eigen aanmelding is
    if (!zaak && !(b.aan === false && aanmelding.aanmeldingenVan(c).some((z) => z.zaak === code))) return res.status(404).json({ error: 'Deze zaak bestaat niet.' });
    if (typeof b.aan !== 'boolean') return res.status(400).json({ error: 'Zeg of u post wilt ontvangen: aan of uit.' });
    if (b.aan && stilgezet(zaak)) return res.status(409).json({ error: 'Deze zaak is nu niet actief op RTG. U kunt zich niet aanmelden voor haar post.' });
    if (b.aan && zonderPas(req)) return res.status(403).json({ error: 'Aanmelden voor post van een zaak kan met een pas. Afmelden kan altijd.' });
    const r = aanmelding.zet(zaak ? zaak.code : code, c, b.aan);
    if (r.error) return res.status(r.status || 400).json(r);
    res.json({ ...r, zaak: zaak ? zaak.code : code, naam: naamVan(code) });
  });
};
