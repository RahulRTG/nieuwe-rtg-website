/* Domein "supplier" (deelmodule): de bezorging die niet lukt, en de rit die
   iemand toch niet kan rijden. De regels staan in kern/horeca/nietthuis.js;
   terug naar de zaak MET geld terug loopt langs supplier/refund. */
'use strict';
const klok = require('../../lib/klok');

module.exports = (kern) => {
  const { app, supplierAuth, managerOnly, save, schoon, notify, notifySupplier, logActivity, sseToSupplier, sseToCustomer, sseToOffice } = kern;
  const { orderMetRef, ordersVanZaak } = kern.transactiesZaak;
  const laag = kern.horecaNietThuis = require('../../kern/horeca/nietthuis')({ nu: () => klok.datum().toISOString(), nuMs: klok.nu });

  const levering = (req, res) => {
    const o = orderMetRef(String((req.body || {}).ref || ''));
    if (o && o.supplierCode === req.supplier.code && o.levering) return o;
    res.status(404).json({ error: 'Levering niet gevonden.' });
    return null;
  };
  const lid = (o, body) => { if (o.customerKey) notify(o.customerKey, { icon: 'logistiek', title: o.supplierName || 'Uw bestelling', body, scope: 'orders' }); };
  const zaak = (code, title, body) => notifySupplier(code, { icon: 'logistiek', title, body, scope: 'bezorg' });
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

  function nietThuis(req, o, notitie) {
    const uit = laag.meldNietThuis(o, req.actor, notitie);
    if (uit.ok && !uit.herhaald) {
      lid(o, 'De bezorger was er, maar er deed niemand open. De zaak laat u weten of de bestelling opnieuw komt.');
      zaak(req.supplier.code, 'Bezorging mislukt: niemand thuis', o.ref + ': kies opnieuw bezorgen of terug naar de zaak.');
    }
    return uit;
  }
  kern.bezorgNietThuis = nietThuis; // het afleverbewijs (horeca/bezorgrit.js) meldt langs dezelfde weg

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

  /* Leest de zaak haar leveringen, dan komt boven wat te lang op een besluit wacht. */
  kern.bezorgHerinner = (code) => {
    const oud = ordersVanZaak(code).filter(laag.wachtTeLang);
    if (!oud.length) return;
    zaak(code, 'Bezorging wacht op uw besluit', oud.map(o => o.ref).join(', ') + ': niemand thuis. Opnieuw bezorgen of terug naar de zaak?');
    save();
  };
};
