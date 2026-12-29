/* Kantoren, deel "assets": het poolbestuur van RTG Shared Assets -- taxatie,
   aanvragen en servicefee. Stond bij de Salon-veiligheid in routes/office; sinds
   29 december 2026 bij ./terugkoop.js, dat dezelfde pool uitbetaalt. */
'use strict';
module.exports = (ctx) => {
  const { app, officeAuth, kluisAuth, kern } = ctx;

  /* Toren 3, RTG Shared Assets: het kantoor hertaxeert een object. De
     ticketwaarde, de uitstapwaarde en de prijzen van beide smaken (Access
     25% van de ticketwaarde, Asset ticketwaarde + 15%) schuiven automatisch
     mee; de pool-leden krijgen direct bericht. */
  /* Op naam: de taxatie bepaalt wat een terugkoop uitbetaalt, dus de gedeelde code zet haar niet. */
  app.post('/api/office/asset/waarde', kluisAuth, (req, res) => {
    const r = kern.assetsKantoor.assetHertaxeer(req.body.assetId, req.body.waarde, req.officeKey);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  // het poolbestuur: verkoop, poolkas, wachtlijst, open terugkopen en restdagen
  app.post('/api/office/asset/overzicht', officeAuth, (req, res) => res.json(kern.assetsKantoor.assetKantoor()));
  /* De aanvragen van Shared Assets: een mens van RTG OP NAAM beoordeelt
     (kern/assets/aanvraag.js). De sleutel komt uit de kantoorsessie, nooit uit
     het lijf; de gedeelde code heeft er geen en wordt geweigerd. */
  app.post('/api/office/asset/aanvragen', officeAuth, (req, res) => res.json(kern.assetsKantoor.assetAanvragenKantoor()));
  app.post('/api/office/asset/aanvraag/beslis', officeAuth, (req, res) => {
    const r = kern.assetsKantoor.assetAanvraagBeslis({ id: req.body.id, besluit: String(req.body.besluit || ''), reden: req.body.reden,
      doorKey: req.officeKey || null });
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  // de jaarlijkse servicefee innen (per actief ticket een keer per jaar)
  app.post('/api/office/asset/fees', officeAuth, async (req, res) => res.json(await kern.assetsKantoor.assetFeesInnen('RTG-kantoor')));
  require('./terugkoop')(ctx); // een terugkoop uitbetalen of afwijzen
};
