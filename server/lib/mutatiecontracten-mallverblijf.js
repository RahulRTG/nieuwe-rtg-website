'use strict';
/* De lussen van kopen in de Mall, zakelijk inkopen, verblijf en reis. Elke stap
   leest eerst de stand van de bron: een tweede tik geeft hetzelfde beeld terug
   (`herhaald`) of een 409, en verandert niets. */
const AF = { door: 'Claude (lussen Mall en verblijf), kern, routes en toetsen gelezen en beproefd; niet door een mens nagelezen', op: '2026-12-30' };
const stap = (id, deur, veld, gemeten) => ({
  mutatieId: id, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', deur, objectVeld: veld, uitleg: 'het object moet bij deze sessie of deze zaak horen; dat van een ander geeft 404' },
  stand: 'PROTECTED', bewijs: { gemeten, op: '2026-12-30' }, afgetekend: AF });
const lees = (id, deur, wat, gemeten) => ({
  mutatieId: id, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'AUTHENTICATED', deur }, stand: 'NOT_APPLICABLE', nagekeken: wat, bewijs: { gemeten, op: '2026-12-30' }, afgetekend: AF });

const WINKEL = 'test/mall-winkelorders.test.js: de lus via de echte routes, elke stap twee keer, voorraad precies een keer terug';
const CONTRACTEN = {
  'POST /api/mall/bestelling/annuleer': stap('mall.bestelling.annuleren', 'auth', 'id', WINKEL),
  'POST /api/supplier/boerderij/bestellingen': lees('mall.bestellingen.boer', 'supplierAuth', 'winkelorders.voorVerkoper filtert en kopieert; geen save()', WINKEL),
  'POST /api/supplier/boerderij/bestelling': stap('mall.bestelling.boerstap', 'supplierAuth', 'id', WINKEL),
  'POST /api/office/mall/bestellingen': lees('mall.bestellingen.kantoor', 'officeAuth', 'winkelorders.voorVerkoper en aanvragen.kantoorbeeld filteren en kopieren; geen save()', WINKEL),
  'POST /api/office/mall/bestelling': stap('mall.bestelling.kantoorstap', 'officeAuth', 'id', WINKEL)
};
module.exports = { CONTRACTEN };
