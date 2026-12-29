/* Contracten van het oefenbedrijf in de klas (29 december 2026;
   server/school/oefenbedrijf.js en oefenbedrijf-leerling.js). Alles staat in de
   klas zelf: geen zaak, geen betaling en geen bericht. De herhaling van elke
   schrijvende route is gemeten in test/schooloefenbedrijf.test.js. */
'use strict';
const OP = '2026-12-29';
const AF = { door: 'Claude, de handlers geschreven en beproefd; niet door een mens nagelezen', op: OP };
const KLAS = { klasse: 'OBJECT_SCOPED', objectVeld: 'klasCode',
  uitleg: 'de klascode uit het lijf plus een token dat DIE klas opent (school/poorten.js klasVan); een verkeerd token krijgt 403' };
const LEERLING = { klasse: 'OBJECT_SCOPED', objectVeld: 'klasCode',
  uitleg: 'de gezins- en profielsessie van een leerling die in DIE klas zit (school/poorten.js klasLeerling); schrijven kan alleen het kind zelf, niet de ouder' };
const zet = (pad, toegang, gemeten) => ['POST /api/foundation/school/oefenbedrijf/' + pad, {
  mutatieId: 'foundation.school.oefenbedrijf.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang, stand: 'PROTECTED',
  bewijs: { gemeten: 'test/schooloefenbedrijf.test.js: ' + gemeten, op: OP },
  afgetekend: AF }];
const leest = (pad, toegang) => ['POST /api/foundation/school/oefenbedrijf/' + pad, {
  mutatieId: 'foundation.school.oefenbedrijf.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang, stand: 'NOT_APPLICABLE',
  bewijs: { gemeten: 'scripts/idemproef-route.js met de klas uit scripts/lib/idemschoolles.js: geslaagde oproepen die niets achterlieten in de gemeten collecties', op: OP },
  nagekeken: 'de handler en de regels eronder gelezen door Claude: geen save(), geen toewijzing aan de klas, geen bestand, bericht of externe dienst', afgetekend: AF }];
const CONTRACTEN = Object.fromEntries([
  leest('lijst', KLAS), leest('bedrijf', KLAS), leest('mijn', LEERLING),
  zet('maak', KLAS, 'dezelfde oproep twee keer laat een oefening achter en geen twee'),
  zet('stel', KLAS, 'zet een stand; de tweede keer staat hij er al zo in'),
  zet('leen', KLAS, 'de tweede keer staat het bedrijf niet meer stil en volgt 409; er komt een lening bij en geen twee'),
  zet('weg', KLAS, 'wat al weg is, geeft al en verandert niets'),
  zet('begin', LEERLING, 'de tweede keer krijgt de leerling hetzelfde bedrijf terug'),
  zet('week', LEERLING, 'dezelfde keuzes voor dezelfde week geven de gespeelde week terug; de kas gaat een keer omlaag'),
  zet('reken', LEERLING, 'een nagerekende week blijft nagerekend'),
  zet('terugblik', LEERLING, 'dezelfde tekst twee keer is dezelfde stand')
]);
module.exports = { CONTRACTEN };
