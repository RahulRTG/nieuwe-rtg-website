/* Contracten van het nakijkscherm voor vakspecialisten (server/routes/
   leerstof-nakijk.js, 28 december 2026): een route schrijft, drie lezen. En van de
   startcheck (kern/leerstof-peiling.js, 29 december 2026), achter twee deuren. */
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

const CHECK = 'test/startcheck.test.js: ';
const peil = (deur, wie) => [
  ['POST /api/' + deur + '/peiling', { mutatieId: deur.replace(/\//g, '.') + '.peiling', herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang: wie, stand: 'PROTECTED',
    bewijs: { gemeten: CHECK + 'twee keer beginnen laat een check lopen, met niets erbij in het paspoort', op: '2026-12-29' }, afgetekend: Object.assign({}, AF, { op: '2026-12-29' }) }],
  ['POST /api/' + deur + '/peiling-antwoord', { mutatieId: deur.replace(/\//g, '.') + '.peiling-antwoord', herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang: wie, stand: 'PROTECTED',
    bewijs: { gemeten: CHECK + 'een tweede antwoord op dezelfde vraag geeft 409 en verandert niets', op: '2026-12-29' }, afgetekend: Object.assign({}, AF, { op: '2026-12-29' }) }]];

const CONTRACTEN = Object.fromEntries([
  ...peil('leerstof', { klasse: 'AUTHENTICATED', uitleg: 'het lid komt uit de sessie; de check gaat alleen over hemzelf' }),
  ...peil('rtf/leerling', { klasse: 'AUTHENTICATED', uitleg: 'gezinscode en profieltoken van een leerlingprofiel met leeftijdspas; anders 403' }),
  leest('leerstof/nakijken', LID),
  leest('leerstof/nakijken/stuk', VAK),
  ['POST /api/leerstof/nakijken/oordeel', { mutatieId: 'leerstof.nakijken.oordeel', herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang: VAK, stand: 'PROTECTED',
    bewijs: { gemeten: PROEF + 'hetzelfde oordeel een tweede keer antwoordt met ongewijzigd en voegt geen regel toe', op: OP }, afgetekend: AF }],
  leest('office/leerstof/afgekeurd', KANTOOR)
]);
module.exports = { CONTRACTEN };
