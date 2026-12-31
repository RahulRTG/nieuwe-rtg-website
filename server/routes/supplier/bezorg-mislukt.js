/* Domein "supplier" (deelmodule): de bezorging die niet lukt, en de rit die
   iemand toch niet kan rijden. De regels staan in kern/horeca/nietthuis.js;
   terug naar de zaak MET geld terug loopt langs supplier/refund. */
'use strict';

module.exports = (kern) => {
  const { app, supplierAuth, managerOnly, save, schoon, logActivity, sseToSupplier, sseToCustomer, sseToOffice } = kern;
  const { orderMetRef } = kern.transactiesZaak;
  const { laag, lid, zaak, nietThuis } = require('./bezorg-vervolg')(kern);

  const levering = (req, res) => {
    const o = orderMetRef(String((req.body || {}).ref || ''));
    if (o && o.supplierCode === req.supplier.code && o.levering) return o;
    res.status(404).json({ error: 'Levering niet gevonden.' });
    return null;
  };
  function klaar(req, res, o, uit, wat) {
    if (!uit.ok) return res.status(uit.status || 409).json(uit);
    if (!uit.herhaald) {
      save();
      logActivity(req.supplier.code, req.actor, wat + ' (' + o.ref + ')');
      sseToSupplier(req.supplier.code, 'sync', { scope: 'bezorg' });
      sseToCustomer(o.customerKey || o.customerTier, 'bezorg', { ref: o.ref, kind: 'status', status: o.status });
      sseToOffice('sync', { scope: 'orders' });
    }
    res.json({ ok: true, herhaald: !!uit.herhaald, ref: o.ref, status: o.status });
  }

  app.post('/api/supplier/bezorg/niet-thuis', supplierAuth, (req, res) => {
    const o = levering(req, res); if (!o) return;
    klaar(req, res, o, nietThuis(req, o, schoon(req.body.notitie, 160)), 'meldde dat er niemand thuis was');
  });

  app.post('/api/supplier/bezorg/niet-thuis/besluit', supplierAuth, (req, res) => {
    const o = levering(req, res); if (!o) return;
    const besluit = String(req.body.besluit || '');
    if (besluit === 'retour' && !managerOnly(req, res)) return; // geld houden is een besluit van de zaak
    const uit = laag.besluitNietThuis(o, req.actor, besluit, schoon(req.body.reden, 160));
    if (uit.ok && !uit.herhaald) lid(o, besluit === 'opnieuw' ? 'Uw bestelling wordt opnieuw bezorgd.'
      : 'Uw bestelling is terug bij de zaak en wordt niet meer bezorgd. U krijgt geen geld terug: ' + schoon(req.body.reden, 160));
    klaar(req, res, o, uit, besluit === 'opnieuw' ? 'laat opnieuw bezorgen' : 'nam de levering terug');
  });

  app.post('/api/supplier/bezorg/teruggeef', supplierAuth, (req, res) => {
    const o = levering(req, res); if (!o) return;
    const uit = laag.geefRitTerug(o, req.actor);
    if (uit.ok && !uit.herhaald) zaak(req.supplier.code, 'Bezorgrit weer vrij', o.ref + ' heeft weer een bezorger nodig.');
    klaar(req, res, o, uit, 'gaf de rit terug');
  });
};
