/* Mutatiecontracten voor het melden van wat een ander lid deelde (kern/inhoudmelding.js): RTG
   Sound, de Zaal van Klankwerk en het prikbord van een genootschap. Een tweede tik op dezelfde
   open melding geeft hetzelfde antwoord en legt niets bij. */
'use strict';
const meldt = (mutatieId, gemeten) => ({ mutatieId, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'AUTHENTICATED' }, stand: 'PROTECTED',
  bewijs: { gemeten: 'test/inhoudmelding.test.js ' + gemeten, op: '2027-01-02' },
  afgetekend: { door: 'Claude, kern en routes geschreven en met drie leden en twee medewerkers beproefd', op: '2027-01-02' } });
const CONTRACTEN = {
  'POST /api/muziek/meld': meldt('muziek.feed.melden', 'meldt een nummer twee keer en vindt een melding in de wachtrij'),
  'POST /api/muziek/uitgave/meld': meldt('muziek.uitgave.melden', 'meldt een uitgave en een reactie, en toont de hele lus tot en met het bezwaar'),
  'POST /api/genootschap/meld': meldt('genootschap.prikbord.melden', 'meldt alleen als lid van de groep, en toont de hele lus tot en met het bezwaar')
};
module.exports = { CONTRACTEN };
