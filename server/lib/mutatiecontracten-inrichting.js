/* Contracten van de inrichting van een zaak (server/routes/inrichting.js):
   haar eigen prijzen, plaatsen, groepen en behandelingen. */
'use strict';
const OP = '2026-12-29';
const AF = { door: 'Claude, de handlers geschreven en beproefd; niet door een mens nagelezen', op: OP };
const TOEGANG = { klasse: 'OBJECT_SCOPED', objectVeld: 'cap',
  uitleg: 'de zaak komt uit de sessie (supplierAuth) en nooit uit het lijf; een onderdeel dat niet bij die zaak hoort geeft 403, en wijzigen kan alleen met een managersessie (managerOnly)' };
const zet = pad => ['POST /api/supplier/inrichting/' + pad, {
  mutatieId: 'supplier.inrichting.' + pad.replace(/\//g, '.'), herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang: TOEGANG,
  stand: 'PROTECTED', bewijs: { gemeten: 'test/inrichting.test.js: dezelfde oproep twee keer laat precies dezelfde stand achter', op: OP }, afgetekend: AF }];
const kijk = ['POST /api/supplier/inrichting', {
  mutatieId: 'supplier.inrichting.beeld', herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: Object.assign({}, TOEGANG, { uitleg: 'de zaak komt uit de sessie (supplierAuth); iedereen in die zaak mag kijken' }),
  stand: 'NOT_APPLICABLE', bewijs: { gemeten: 'test/inrichting.test.js: het beeld lezen laat dezelfde stand achter', op: OP },
  nagekeken: 'de handler gelezen door Claude: hij leest alleen; een zaak van voor de inrichting wordt hier hooguit een keer van voorbeelden opgeschoond',
  afgetekend: AF }];
const CONTRACTEN = Object.fromEntries([kijk, zet('basis'), zet('rij'), zet('rij/weg')]);
module.exports = { CONTRACTEN };
