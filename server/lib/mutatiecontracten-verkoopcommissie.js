/* Contracten van de verkoopafspraak en de commissie (29 december 2026;
   server/routes/supplier/verkoopafspraak.js en server/routes/kantoren/geld/commissie.js).
   De twee leesroutes tonen; de vier andere zetten een stand die bij herhaling gelijk blijft.
   Geld verplaatsen doet geen van zes: dat doet de ronde (kern/commercie/commissierekening.js). */
'use strict';
const OP = '2026-12-29';
const AF = { door: 'Claude, de handlers geschreven en beproefd; niet door een mens nagelezen', op: OP };
const ZAAK = { klasse: 'CAPABILITY_GATED', bevoegdheid: 'manager van de zaak uit de sessie',
  uitleg: 'de sessie van de zaak, en alleen een manager; de zaak komt uit de sessie en nooit uit het verzoek' };
const KANTOOR = { klasse: 'AUTHENTICATED', uitleg: 'een geldige kantoorsessie (officeAuth)' };
const BOARD = { klasse: 'CAPABILITY_GATED', bevoegdheid: 'boardroom', uitleg: 'alleen de boardroom (boardroomAuth)' };
const NAGEKEKEN = 'de handler en de rekenregels eronder gelezen door Claude: geen save(), geen boeking, bericht of externe dienst';
const zet = (pad, toegang, gemeten) => ['POST /api/' + pad, { mutatieId: pad.replace(/\//g, '.'), herkomst: 'mens',
  semantiek: { klasse: 'idempotent' }, toegang, stand: 'PROTECTED', bewijs: { gemeten, op: OP }, afgetekend: AF }];
const leest = (pad, toegang, gemeten) => { const r = zet(pad, toegang, gemeten);
  r[1].stand = 'NOT_APPLICABLE'; r[1].nagekeken = NAGEKEKEN; return r; };

const CONTRACTEN = Object.fromEntries([
  leest('supplier/verkoopafspraak', ZAAK, 'test/verkoopafspraak.test.js: herhaald lezen verandert afspraak en maandstand niet'),
  zet('supplier/verkoopafspraak/aanvaard', ZAAK, 'test/verkoopafspraak.test.js: twee keer aanvaarden laat precies dezelfde afspraak staan'),
  zet('supplier/verkoopafspraak/factuurgegevens', ZAAK, 'test/verkoopafspraak.test.js: dezelfde gegevens twee keer laten dezelfde stand staan'),
  leest('office/commissie', KANTOOR, 'test/verkoopafspraak.test.js: het overzicht toont de afspraak; een lid krijgt 401'),
  zet('office/commissie/btw', BOARD, 'test/verkoopafspraak.test.js: dezelfde keuze twee keer geeft dezelfde stand'),
  zet('office/commissie/besluit', BOARD, 'test/verkoopcommissie.test.js: een besluit legt een stand vast; de inhouding daarna boekt een keer')
]);
module.exports = { CONTRACTEN };
