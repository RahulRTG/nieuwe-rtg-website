/* RTG Eten voor het lid: DE WEG TERUG. Annuleren kan tot de keuken begint, en
   wat online of met een bon betaald is gaat dan meteen terug
   (kern/eten/stoppen.js). */
'use strict';

module.exports = (kern, { eigenRekening }) => {
  const { app, auth, sseToSupplier } = kern;
  const etenLus = kern.rtgEten.lus;

  app.post('/api/gast/eten/annuleer', auth, async (req, res) => {
    const x = eigenRekening(req, res); if (!x) return;
    const uit = await etenLus.stop(x.s.code, x.rek, { door: 'gast', wie: 'gast', reden: 'Geannuleerd door de gast' });
    if (sseToSupplier) { sseToSupplier(x.s.code, 'sync', { scope: 'eten' }); sseToSupplier(x.s.code, 'sync', { scope: 'horeca' }); }
    if (!uit.ok) return res.status(uit.status || 409).json(uit);
    res.json({ ok: true, herhaald: !!uit.herhaald, terug: uit.terug });
  });
};
