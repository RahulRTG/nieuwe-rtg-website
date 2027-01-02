/* Mutatiecontracten van BankingOS (BANKINGOS.md; server/bedrijf/bankingos.js en
   server/routes/kantoren/geld/bankingos.js). Geen van acht verplaatst geld: afrekenen maakt
   een factuur of creditnota, en betalen is een aparte handeling. */
'use strict';
const OP = '2026-12-29', TOETS = 'test/bankingos-http.test.js: ';
const AF = { door: 'Claude, de handlers geschreven en beproefd; niet door een mens nagelezen', op: OP };
const RUIMTE = { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' };
const KANTOOR = { klasse: 'AUTHENTICATED', uitleg: 'een geldige kantoorsessie (officeAuth)' };
const BOARD = { klasse: 'CAPABILITY_GATED', bevoegdheid: 'boardroom', uitleg: 'alleen de boardroom (boardroomAuth)' };
const zet = (pad, toegang, gemeten) => ['POST /api/' + pad, { mutatieId: pad.replace(/\//g, '.'), herkomst: 'mens',
  semantiek: { klasse: 'idempotent' }, toegang, stand: 'PROTECTED', bewijs: { gemeten: TOETS + gemeten, op: OP }, afgetekend: AF }];
const leest = (pad, toegang, gemeten) => { const r = zet(pad, toegang, gemeten);
  r[1].stand = 'NOT_APPLICABLE'; r[1].nagekeken = 'de handler en het rekenwerk eronder gelezen door Claude: geen save(), geen boeking, bericht of externe dienst';
  return r; };
const CONTRACTEN = Object.fromEntries([
  leest('bedrijf/bankingos/beeld', RUIMTE, 'een andere instelling, een extern lid en het gedeelde beheer-token zien niets'),
  leest('bedrijf/bankingos/factuur', RUIMTE, 'alleen de stukken van de eigen overeenkomst; een andere instelling krijgt 404'),
  leest('bedrijf/bankingos/uitvoer', RUIMTE, 'de uitkomst is uit de uitvoer na te rekenen; een andere instelling krijgt 404'),
  zet('bedrijf/bankingos/doe', RUIMTE, 'dezelfde herhaalsleutel geeft hetzelfde antwoord en één wijziging; drie verschillende mensen meten, controleren en keuren goed'),
  leest('office/bankingos', KANTOOR, 'toont bedragen en standen, geen kostenposten of bewijsstukken'),
  leest('office/bankingos/factuur', KANTOOR, 'geeft alleen de pdf van een factuur of creditnota van deze overeenkomst'),
  zet('office/bankingos/voorstel', BOARD, 'hetzelfde voorstel twee keer legt er één neer'),
  zet('office/bankingos/afrekenen', BOARD, 'twee keer afrekenen maakt één factuur; het tweede verschil is nul')
]);
module.exports = { CONTRACTEN };
