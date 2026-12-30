/* RTG Eten aan de partnerkant: DE WEG TERUG. Weigeren, en straks alles waarbij
   een bestelling niet gewoon doorloopt. De heenweg staat in ./eten.js.

   Een onbetaalde bestelling weigert iedereen op de vloer. Is er betaald, dan gaat
   er geld van de zaak terug, en dat doet de manager (eigenaarsbesluit van 4
   oktober 2026, zie kern/horeca/teruggave.js). */
'use strict';
const { eigenVeld } = require('../../kern/util');

module.exports = (kern, { horeca, beeld }) => {
  const { app, supplierAuth, managerOnly, schoon, sseToSupplier, logActivity, etenLus } = kern;

  function eigenOrder(req, res) {
    const r = eigenVeld(horeca.Hlees(req.supplier.code).rekeningen, (req.body || {}).rekeningId);
    if (!r || !beeld.OPEN_KANALEN.includes(r.kanaal)) { res.status(404).json({ error: 'Deze RTG Eten-order is niet gevonden.' }); return null; }
    return r;
  }
  const antwoord = (req, rek, meer) => Object.assign({ ok: true, order: beeld.zonderIntern(beeld.projecteerRekening({
    zaakcode: req.supplier.code, zaak: req.supplier, rekening: rek, horecaDoos: horeca.Hlees(req.supplier.code) })) }, meer);
  const sein = req => { if (sseToSupplier) { sseToSupplier(req.supplier.code, 'sync', { scope: 'eten' }); sseToSupplier(req.supplier.code, 'sync', { scope: 'horeca' }); } };

  async function stopDoorZaak(req, res, rek, door, reden) {
    if ((rek.betalingen || []).length && !managerOnly(req, res)) return;
    const uit = await etenLus.stop(req.supplier.code, rek, { door, wie: req.actor.name, reden });
    sein(req);
    if (!uit.ok) return res.status(uit.status || 409).json(uit);
    if (uit.nieuw) logActivity(req.supplier.code, req.actor, 'stopte RTG Eten-order ' + rek.id + ': ' + reden);
    res.json(antwoord(req, rek, { herhaald: !!uit.herhaald, terug: uit.terug }));
  }

  app.post('/api/supplier/eten/weiger', supplierAuth, async (req, res) => {
    const rek = eigenOrder(req, res); if (!rek) return;
    const reden = schoon((req.body || {}).reden, 160);
    if (!reden && !rek.stopt) return res.status(400).json({ error: 'Waarom gaat deze bestelling niet door? Dat leest de gast.' });
    await stopDoorZaak(req, res, rek, 'zaak', reden || rek.stopt.reden);
  });

};
