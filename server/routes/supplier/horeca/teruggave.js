/* Horeca OS (deellaag): de TERUGGAVE na een correctie uitvoeren.

   De kern staat in kern/horeca/teruggave.js (per wijze, en waarom). Deze laag
   doet de poort: alleen de MANAGER van de zaak voert een teruggave uit -- het
   is het geld van de zaak, en wie het teruggeeft komt uit de sessie en nooit
   uit het lijf. Het RTG-kantoor heeft hier geen deur.

   Gemount vanuit routes/supplier/horeca.js, na ./correctie.js. */
const { werkStaat } = require('../../../db/blijvend');

module.exports = (kern) => {
  const { app, save, supplierAuth, managerOnly, logActivity, sseToSupplier, horeca } = kern;
  const rekVan = kern.horecaRekVan;
  const publiek = kern.horecaPubliek;
  const teruggave = require('../../../kern/horeca/teruggave')({
    betaalWaarheid: horeca.terugbetaling, bonlaag: horeca.bonlaag, nu: horeca.nu });

  app.post('/api/supplier/horeca/teruggave', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = rekVan(req, res); if (!r) return;
    const b = req.body || {};
    const uit = await teruggave.uitvoeren(r, { correctieId: b.correctieId, betalingId: b.betalingId,
      centen: b.centen, reden: b.reden, door: req.actor.name, zaak: req.supplier.code, idem: b.idem });
    save();
    // een poging die misging staat als mislukt op de rekening, ook al is het antwoord een nee; ging er niets
    // de deur uit, dan is er ook niets te onthouden
    if (!uit.ok && uit.terugbetaling && !uit.nietVerstuurd) werkStaat();
    if (!uit.ok) return res.status(uit.status || 400).json(uit);
    if (!uit.herhaald) logActivity(req.supplier.code, req.actor, 'betaalde ' + (uit.terugbetaling.centen / 100).toFixed(2) +
      ' terug op ' + (r.tafel || r.id) + ' (' + uit.terugbetaling.wijze + ', ' + uit.terugbetaling.stand + ')');
    sseToSupplier(req.supplier.code, 'sync', { scope: 'horeca' });
    res.json({ ok: true, herhaald: !!uit.herhaald, terugbetaling: uit.terugbetaling, teruggave: uit.teruggave, rekening: publiek(r) });
  });
};
