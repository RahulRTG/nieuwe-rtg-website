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
const RETOUR = 'test/mall-retourlus.test.js: de retour via de echte routes, dubbele aanvraag en dubbel uitbetalen, voorraad en creditnota precies een keer';
const SLAAP = 'test/mall-verblijflussen.test.js: hotel en Thuis via de echte routes, annuleren twee keer, meldingen precies een keer, verloop met een latere klok';
const INKOOP = 'test/mall-inkooplus.test.js: groothandel en handelsketen via de echte routes, elke stap twee keer, voorraad en creditnota precies een keer';
const CONTRACTEN = {
  'POST /api/mall/bestelling/annuleer': stap('mall.bestelling.annuleren', 'auth', 'id', WINKEL),
  'POST /api/supplier/boerderij/bestellingen': lees('mall.bestellingen.boer', 'supplierAuth', 'winkelorders.voorVerkoper filtert en kopieert; geen save()', WINKEL),
  'POST /api/supplier/boerderij/bestelling': stap('mall.bestelling.boerstap', 'supplierAuth', 'id', WINKEL),
  'POST /api/office/mall/bestellingen': lees('mall.bestellingen.kantoor', 'officeAuth', 'winkelorders.voorVerkoper en aanvragen.kantoorbeeld filteren en kopieren; geen save()', WINKEL),
  'POST /api/office/mall/bestelling': stap('mall.bestelling.kantoorstap', 'officeAuth', 'id', WINKEL),
  'POST /api/commerce/retour/bestellingen': lees('commerce.retour.kiesbaar', 'auth', 'retourlus.kiesbaar leest de eigen bestellingen van het lid; geen save()', RETOUR),
  'POST /api/office/mall/retour': stap('commerce.retour.kantoorstap', 'officeAuth', 'id', RETOUR),
  'POST /api/supplier/verblijf/annuleer': stap('verblijf.huis.annuleren', 'supplierAuth', 'id', SLAAP),
  'POST /api/thuis/host/annuleer': stap('thuis.host.annuleren', 'auth', 'ref', SLAAP),
  'POST /api/thuis/host/rondaf': stap('thuis.host.afronden', 'auth', 'ref', SLAAP),
  'POST /api/supplier/thuis/annuleer': stap('thuis.zaak.annuleren', 'supplierAuth', 'ref', SLAAP),
  'POST /api/supplier/thuis/rondaf': stap('thuis.zaak.afronden', 'supplierAuth', 'ref', SLAAP),
  'POST /api/supplier/inkoop/keur': stap('inkoop.levering.keuren', 'supplierAuth', 'ref', INKOOP),
  'POST /api/supplier/inkoop/grens': stap('inkoop.grens.zetten', 'supplierAuth', 'centen', INKOOP),
  'POST /api/supplier/inkoop/akkoord': stap('inkoop.bestelling.akkoord', 'supplierAuth', 'ref', INKOOP),
  'POST /api/supplier/groothandel/keuring': stap('groothandel.keuring.antwoord', 'supplierAuth', 'ref', INKOOP),
  'POST /api/supplier/handel/afkeuren': stap('handel.levering.keuren', 'supplierAuth', 'id', INKOOP),
  'POST /api/supplier/handel/erkennen': stap('handel.keuring.erkennen', 'supplierAuth', 'id', INKOOP),
  'POST /api/supplier/handel/betwisten': stap('handel.keuring.betwisten', 'supplierAuth', 'id', INKOOP)
};
// het vooraf betalen van deze twee lussen staat in een eigen bestand
module.exports = { CONTRACTEN: { ...CONTRACTEN, ...require('./mutatiecontracten-voorafgeld').CONTRACTEN } };
