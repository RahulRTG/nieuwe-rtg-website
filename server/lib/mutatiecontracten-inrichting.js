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
const CONTRACTEN = Object.fromEntries([zet('basis'), zet('rij'), zet('rij/weg')]);
module.exports = { CONTRACTEN };
