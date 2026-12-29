/* Contracten van het nakijkscherm voor vakspecialisten (server/routes/
   leerstof-nakijk.js, 28 december 2026). Een route schrijft, drie lezen. */
'use strict';
const OP = '2026-12-28';
const AF = { door: 'Claude, de handlers geschreven en beproefd; niet door een mens nagelezen', op: OP };
const PROEF = 'test/leerstofnakijk.test.js: ';
const LID = { klasse: 'AUTHENTICATED', uitleg: 'de specialist komt uit de sessie en nooit uit het lijf; zonder eigen account 403' };
const VAK = { klasse: 'CAPABILITY_GATED', bevoegdheid: 'een eigen account met vastgestelde identiteit en een door RTG afgetekend vakbewijs voor DAT vak (kern/leerstof-nakijk.js mag); anders 403' };
const KANTOOR = { klasse: 'AUTHENTICATED', uitleg: 'officeAuth; de lijst draagt geen naam of codenaam van de specialist' };
const leest = (pad, toegang) => ['POST /api/' + pad, {
  mutatieId: pad.replace(/\//g, '.'), herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang, stand: 'NOT_APPLICABLE',
  bewijs: { gemeten: PROEF + 'lezen laat de opslag gelijk en roept save() niet aan', op: OP },
  nagekeken: 'de handler en de regels eronder gelezen door Claude: geen save(), geen tak(), geen bericht of externe dienst', afgetekend: AF }];

const CONTRACTEN = Object.fromEntries([
  leest('leerstof/nakijken', LID),
  leest('leerstof/nakijken/stuk', VAK),
  ['POST /api/leerstof/nakijken/oordeel', { mutatieId: 'leerstof.nakijken.oordeel', herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang: VAK, stand: 'PROTECTED',
    bewijs: { gemeten: PROEF + 'hetzelfde oordeel een tweede keer antwoordt met ongewijzigd en voegt geen regel toe', op: OP }, afgetekend: AF }],
  leest('office/leerstof/afgekeurd', KANTOOR)
]);
module.exports = { CONTRACTEN };
