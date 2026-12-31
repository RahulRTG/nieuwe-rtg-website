/* Domein "supplier" (deelmodule): wat er volgt op een mislukte bezorging. De bezorger
   meldt haar op zijn telefoon (./bezorg-mislukt.js) of in het afleverbewijs
   (./horeca/bezorgrit.js), en dat loopt langs dezelfde weg. De regels staan in
   kern/horeca/nietthuis.js; hier staat wie het hoort. Bewaart zelf niets. */
'use strict';
const klok = require('../../lib/klok');

module.exports = (kern) => {
  const { save, notify, notifySupplier } = kern;
  const laag = require('../../kern/horeca/nietthuis')({ nu: () => klok.datum().toISOString(), nuMs: klok.nu });

  const lid = (o, body) => { if (o.customerKey) notify(o.customerKey, { icon: 'logistiek', title: o.supplierName || 'Uw bestelling', body, scope: 'orders' }); };
  const zaak = (code, title, body) => notifySupplier(code, { icon: 'logistiek', title, body, scope: 'bezorg' });

  function nietThuis(req, o, notitie) {
    const uit = laag.meldNietThuis(o, req.actor, notitie);
    if (uit.ok && !uit.herhaald) {
      lid(o, 'De bezorger was er, maar er deed niemand open. De zaak laat u weten of de bestelling opnieuw komt.');
      zaak(req.supplier.code, 'Bezorging mislukt: niemand thuis', o.ref + ': kies opnieuw bezorgen of terug naar de zaak.');
    }
    return uit;
  }

  /* Leest de zaak haar leveringen, dan komt boven wat te lang op een besluit wacht. */
  const herinner = (code) => {
    const oud = kern.transactiesZaak.ordersVanZaak(code).filter(laag.wachtTeLang);
    if (!oud.length) return;
    zaak(code, 'Bezorging wacht op uw besluit', oud.map(o => o.ref).join(', ') + ': niemand thuis. Opnieuw bezorgen of terug naar de zaak?');
    save();
  };
  return { laag, lid, zaak, nietThuis, herinner };
};
