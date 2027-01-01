'use strict';
/* Vooraf betalen in de Mall en bij RTG Thuis (besluiten van 30 december 2026). Het geld
   gaat langs RTG Pay met een vaste sleutel per bestelling of verblijf; een tweede tik is
   dezelfde boeking. */
const AF = { door: 'Claude (vooraf betalen Mall en Thuis), kern, routes en toetsen gelezen en beproefd; niet door een mens nagelezen', op: '2026-12-30' };
const stap = (id, deur, veld, gemeten) => ({
  mutatieId: id, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', deur, objectVeld: veld, uitleg: 'het object moet bij deze sessie horen; dat van een ander geeft 404' },
  stand: 'PROTECTED', bewijs: { gemeten, op: '2026-12-30' }, afgetekend: AF });

const MALL = 'test/mall-winkelbetaling.test.js: betalen, dubbel betalen en een vreemde via de echte routes; precies een afschrijving';
const MODE = 'test/modebezorg.test.js 12 tot 14: versturen, ontvangen, een tweede tik en een vreemde via de echte routes';
const THUIS = 'test/thuis-geld.test.js: betalen, een tweede tik en een vreemde via de echte routes; precies een afschrijving';
const CONTRACTEN = {
  'POST /api/mall/bestelling/betaal': stap('mall.bestelling.betalen', 'auth', 'id', MALL),
  'POST /api/mall/bestelling/maand': stap('mall.bestelling.maandbedrag', 'auth', 'id', 'test/mall-winkelbetaling.test.js: kiezen, betalen, dubbel betalen, opzeggen en een vreemde via de echte routes'),
  'POST /api/mode/bezorg/ontvangst': stap('mode.bezorg.ontvangst', 'auth', 'ref', MODE),
  'POST /api/supplier/mode/bezorg/verstuur': stap('supplier.mode.bezorg.verstuurd', 'supplierAuth', 'ref', MODE),
  'POST /api/thuis/betaal': stap('thuis.verblijf.betalen', 'auth', 'ref', THUIS),
  'POST /api/office/service/klacht/geld': { ...stap('service.klacht.geldbesluit', 'balieAuth', 'klachtId',
    'test/thuis-geld.test.js: een deel terug, dezelfde klik nog eens geeft herhaald en boekt niets'),
  toegang: { klasse: 'AUTHENTICATED', deur: 'officeAuth + balieAuth', let: 'alleen een medewerker op naam aan de balie' } }
};
module.exports = { CONTRACTEN };
