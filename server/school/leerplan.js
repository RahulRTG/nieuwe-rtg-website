/* School (deelmodule): het leerplan van een klas nakijken. De regels, en wat er
   bewust niet in staat, wonen in kern/leerplan.js. Deze routes lezen alleen:
   wat er met een gat gebeurt, beslist de leraar. */
const { keur, raakt } = require('../kern/leerplan');
const { officieel } = require('../kern/leerplan-officieel');
const { datumIn } = require('../kern/tijdzone');
const { datum } = require('../lib/klok');

const MAATSTAF = 'Nagekeken tegen de leerlijn van RTG, niet tegen de wettelijke kerndoelen of een examenprogramma.';

module.exports = (sctx) => {
  const { router, klasVan, poort, K } = sctx;
  const vandaag = () => datumIn(datum());

  require('./leerlijn')(sctx); // eigen leerlijnen en cursussen van de school

  router.post('/school/leerplan/keur', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const eind = (Array.isArray(req.body.einddoelen) ? req.body.einddoelen : []).slice(0, 50).map(String);
    const uit = keur(k, eind, vandaag());
    if (uit.error) return res.status(400).json({ error: uit.error });
    res.json(Object.assign({ ok: true, uitleg: MAATSTAF }, uit));
  });

  router.post('/school/leerplan/raakt', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const uit = raakt(k, String(req.body.doel || ''));
    if (uit.error) return res.status(404).json({ error: uit.error });
    res.json(Object.assign({ ok: true, uitleg: 'Alleen binnen deze klas. Dit is een lijst om na te kijken; er wordt niets gewijzigd.' }, uit));
  });

  /* Naast de officiele eisen: voor een klas, en voor de hele school. */
  router.post('/school/leerplan/officieel', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const uit = officieel([k], vandaag(), null, req.body, sctx.nakijkStand);
    if (uit.error) return res.status(400).json({ error: uit.error });
    res.json(Object.assign({ ok: true }, uit));
  });

  router.post('/school/leerplan/school', (req, res) => {
    const g = poort(req, res, 'analyse'); if (!g) return;
    const klassen = Object.values(K()).filter(k => k.schoolCode === g.sch.code);
    const uit = officieel(klassen, vandaag(), null, req.body, sctx.nakijkStand);
    if (uit.error) return res.status(400).json({ error: uit.error });
    res.json(Object.assign({ ok: true, klassen: klassen.length }, uit));
  });
};
