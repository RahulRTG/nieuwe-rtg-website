/* Kantoren, deel "assets": het poolbestuur van RTG Shared Assets -- taxatie,
   aanvragen en servicefee. Stond bij de Salon-veiligheid in routes/office; sinds
   29 december 2026 bij ./terugkoop.js, dat dezelfde pool uitbetaalt. */
'use strict';
module.exports = (ctx) => {
  const { app, officeAuth, kluisAuth, afdelingen, kern, zwaar, boardroomUser } = ctx;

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
  /* De jaarlijkse servicekosten innen, per actief ticket een keer per jaar. Dit
     schrijft af bij leden, dus een mens op naam met een passkey, gebonden aan dit
     jaar; tot 29 december 2026 kon de gedeelde code het. */
  const ronde = () => 'servicekosten:' + require('../../kern/tijdzone').jaarIn();
  app.post('/api/office/asset/fees/opties', kluisAuth, async (req, res) => {
    const r = await zwaar.opties(boardroomUser(req), 'asset.fees', ronde(), req);
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/office/asset/fees', kluisAuth, async (req, res) => {
    const zw = await zwaar.eis(boardroomUser(req), 'asset.fees', ronde(), req, 'De servicekosten innen', { zonderTerugval: true });
    if (!zw.ok) return zwaar.stuur(res, zw);
    const r = await kern.assetsKantoor.assetFeesInnen(req.officeKey);
    afdelingen.audit(req.officeKey, 'Shared Assets: servicekosten geind bij ' + r.geind + ' ticket(s), ' + r.mislukt + ' mislukt');
    res.json(r);
  });
  require('./terugkoop')(ctx); // een terugkoop uitbetalen of afwijzen
};
