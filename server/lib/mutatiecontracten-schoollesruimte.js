/* Contracten van de schoollesruimte: lesmodules, inleveropdrachten en de
   aanpassing bij een toets, en het nakijken van het leerplan (28 december 2026; server/school/lesmateriaal*.js,
   invoer*.js, opdracht*.js en bijlage-regels.js, toets-aanpassing.js en leerplan.js, die laatste met
   test/schoolleerplan.test.js).

   Drie vormen, en het verschil staat er per route bij:
   - STAND   schrijft een stand; de tweede keer staat er al wat er hoort;
   - EENMAAL maakt iets, en de herhaling wordt opgevangen door de verklaring in
             ./idemsleutels-schoollesruimte.js en ./idemsleutels-proefronde.js (zelfdeVerzoek);
   - leest() schrijft niets, ook al is het een POST.
   Een route waarvan de herhaling NIET is gemeten, zegt dat hier ook. */
'use strict';
const OP = '2026-12-28';
const AF = { door: 'Claude, de handlers geschreven en beproefd; niet door een mens nagelezen', op: OP };
const PROEF = 'test/schoollesruimte.test.js: ';
const KLAS = { klasse: 'OBJECT_SCOPED', objectVeld: 'klasCode',
  uitleg: 'de klascode uit het lijf plus een token dat DIE klas opent (school/poorten.js klasVan); een verkeerd token krijgt 403' };
const SCHOOL = { klasse: 'OBJECT_SCOPED', objectVeld: 'schoolCode',
  uitleg: 'de schoolcode plus het beheertoken of een personeeltoken met het recht analyse (school/rollen.js poort); anders 403' };
const DIRECTIE = { klasse: 'OBJECT_SCOPED', objectVeld: 'schoolCode',
  uitleg: 'de schoolcode plus het beheertoken van DIE school (school/poorten.js schoolVan); een personeeltoken krijgt 403' };
const COLLEGA = { klasse: 'OBJECT_SCOPED', objectVeld: 'schoolCode',
  uitleg: 'de schoolcode plus het token van een actief personeelslid van DIE school (school/poorten.js personeelVan); een ander token krijgt 403' };
const MAKER = { klasse: 'OBJECT_SCOPED', objectVeld: 'schoolCode',
  uitleg: 'de schoolcode plus het beheertoken, of het token van een actieve docent of mentor van DIE school (school/leerlijn.js maker); vaststellen en sluiten alleen met het beheertoken; anders 403' };
const LEERLING = { klasse: 'OBJECT_SCOPED', objectVeld: 'klasCode',
  uitleg: 'de gezinssessie plus een plek in DIE klas (school/poorten.js klasLeerling); een ander gezin of een andere klas krijgt 403' };

const zet = (pad, toegang, gemeten) => ['POST /api/foundation/school/' + pad, {
  mutatieId: 'foundation.school.' + pad.replace(/\//g, '.'), herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang, stand: 'PROTECTED', bewijs: { gemeten: PROEF + gemeten, op: OP }, afgetekend: AF }];
const zetBij = (pad, toegang, gemeten) => { const r = zet(pad, toegang, '');
  r[1].bewijs.gemeten = 'test/schoolbijlage.test.js: ' + gemeten; return r; };
const zetIn = (pad, toegang, gemeten) => { const r = zet(pad, toegang, '');
  r[1].bewijs.gemeten = 'test/schoolinvoer.test.js: ' + gemeten; return r; };
const zetMee = (pad, toegang, gemeten) => { const r = zet(pad, toegang, '');
  r[1].bewijs.gemeten = 'test/schoolmeelezen.test.js: ' + gemeten; return r; };
const zetLijn = (pad, toegang, gemeten) => { const r = zet(pad, toegang, '');
  r[1].bewijs.gemeten = 'test/schoolleerlijn.test.js: ' + gemeten; return r; };
const zetAi = (pad, toegang, gemeten) => { const r = zet(pad, toegang, '');
  r[1].bewijs.gemeten = 'test/schoolaiconcept.test.js: ' + gemeten; return r; };
const zetReactie = (pad, toegang, gemeten) => { const r = zet(pad, toegang, '');
  r[1].bewijs.gemeten = 'test/schoolreactie.test.js: ' + gemeten; return r; };
const zetVraag = (pad, toegang, gemeten) => { const r = zet(pad, toegang, '');
  r[1].bewijs.gemeten = 'test/schoolvragenbank.test.js: ' + gemeten; return r; };
/* Een leesroute krijgt NOT_APPLICABLE met twee bewijslijnen: de meting, en wie
   de handler heeft gelezen op wat die meter niet ziet. */
const leest = (pad, toegang) => ['POST /api/foundation/school/' + pad, {
  mutatieId: 'foundation.school.' + pad.replace(/\//g, '.'), herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang, stand: 'NOT_APPLICABLE',
  bewijs: { gemeten: 'scripts/idemproef-route.js met de klas uit scripts/lib/idemschoolles.js: geslaagde oproepen met en zonder sleutel, en geen enkele liet iets achter in de gemeten collecties', op: OP },
  nagekeken: 'de handler en de rekenregels eronder gelezen door Claude: geen save(), geen toewijzing aan de klas, geen bestand, bericht of externe dienst',
  afgetekend: AF }];
const leestWatals = leest('watals', { klasse: 'OBJECT_SCOPED', objectVeld: 'schoolCode',
  uitleg: 'het beheertoken van DIE school, of een actief personeelslid van die school met het recht bestuur (school/rollen.js poort); een ander krijgt 403' });
leestWatals[1].bewijs.gemeten = 'test/schoolwatals.test.js: vier vragen laten klassen, roosters en budgetten precies zoals ze waren';
const TWEEMAAL = 'dezelfde oproep twee keer geeft twee keer 200 en daarna exact dezelfde opgeslagen stand';
const DUBBELTIK = 'dezelfde oproep twee keer achter elkaar laat een nieuw stuk achter en geen twee';

const CONTRACTEN = Object.fromEntries([
  zet('opdracht/maak', KLAS, DUBBELTIK),
  zet('opdracht/uitstel', KLAS, TWEEMAAL),
  zet('opdracht/beoordeel', KLAS, TWEEMAAL + '; bijstellen vervangt het cijfer en geeft geen tweede bewijs'),
  zet('opdracht/sluit', KLAS, TWEEMAAL),
  zet('opdracht/peer-verdeel', KLAS, 'de tweede keer antwoordt met alVerdeeld en verdeelt niet opnieuw'),
  zet('opdracht/peer-vrijgeven', KLAS, 'zet per stuk een stand; twee keer dezelfde vrijgave geeft dezelfde aantallen door en tegengehouden'),
  zet('opdracht/inleveren', LEERLING, 'dezelfde tekst een tweede keer geeft ongewijzigd en geen extra versie'),
  zet('opdracht/peer-geef', LEERLING, 'schrijft alleen zolang er nog niets staat, daarna 409; de herhaling zelf is niet apart gemeten'),
  zetBij('opdracht/bijlage/kies', LEERLING, 'dezelfde foto een tweede keer geeft dezelfde bijlage terug en geen tweede bestand'),
  zetBij('opdracht/bijlage/weg', LEERLING, 'de tweede keer staat hij al op weg; er blijft geen bestand over'),
  zetBij('opdracht/feedback-opname', KLAS, 'dezelfde opname een tweede keer geeft dezelfde terug en geen tweede bestand (test/schoolopname.test.js)'),
  zet('module/casus', LEERLING, 'dezelfde keuzes twee keer geven hetzelfde antwoord, en uitgespeeld staat er een keer (test/schoolcasus.test.js)'),
  zetBij('opdracht/bijlage/wis', KLAS, 'de tweede keer staat hij al op weg; er blijft geen bestand over'),
  zetBij('directie/bijlagetermijn', DIRECTIE, 'dezelfde termijn een tweede keer geeft ongewijzigd en geen tweede regel in het journaal'),
  leestWatals,
  leest('opdracht/bijlage/toon', LEERLING),
  leest('opdracht/bijlage/lees', KLAS),
  leest('opdracht/rubric-concept', KLAS),
  leest('opdracht/lijst', KLAS),
  leest('opdracht/inzending', KLAS),
  leest('opdracht/mijn', LEERLING),
  zet('module/maak', KLAS, DUBBELTIK),
  zet('module/kopieer', KLAS, DUBBELTIK),
  zetIn('invoer/neem', KLAS, DUBBELTIK),
  zetIn('invoer/lees', KLAS, 'na het lezen staat er geen module in de klas; alleen de virusscanner noteert elke keuring'),
  leest('tekst/lijst', KLAS),
  leest('opdracht/reacties', KLAS),
  zetReactie('opdracht/reacties-zet', KLAS, TWEEMAAL),
  zetReactie('opdracht/reactie-besluit', KLAS, TWEEMAAL),
  zetReactie('opdracht/reactie', LEERLING, 'dezelfde tekst een tweede keer geeft ongewijzigd en geen tweede reactie'),
  zetReactie('opdracht/reactie-terug', LEERLING, 'de tweede keer is hij al weg en verandert er niets'),
  zetAi('ai-concept', KLAS, 'geeft een voorstel; na de aanvraag staat er niets nieuws in de klas of de vragenbank'),
  zetVraag('vraag/bewaar', KLAS, DUBBELTIK),
  zetVraag('vraag/weg', KLAS, 'de tweede keer staat hij er al niet meer; een klaarstaande toets houdt zijn kopie'),
  zetVraag('vraag/deel', KLAS, 'de tweede keer staat hij er al: verplaatst 0 en geen tweede exemplaar'),
  zetVraag('vraag/lees', KLAS, 'na het lezen staat er geen vraag in de bank; alleen de virusscanner noteert elke keuring'),
  leest('vraag/lijst', KLAS),
  zetMee('module/meelees-vraag', KLAS, 'een tweede vraag geeft ongewijzigd en verandert niets'),
  zetMee('module/meelees-oordeel', COLLEGA, 'hetzelfde oordeel een tweede keer verandert niets, ook de tijd niet'),
  leest('module/meelees-lijst', COLLEGA),
  zetMee('directie/meelezen', DIRECTIE, 'dezelfde keuze een tweede keer geeft ongewijzigd en geen tweede regel in het journaal'),
  zetLijn('leerlijn/zet', MAKER, DUBBELTIK + '; met leerlijnId geeft dezelfde opzet ongewijzigd'),
  zetLijn('leerlijn/les', MAKER, 'dezelfde les een tweede keer geeft ongewijzigd en geen tweede exemplaar'),
  zetLijn('leerlijn/stand', MAKER, 'twee keer vaststellen geeft een versie en een regel in het journaal'),
  zetLijn('leerlijn/start', KLAS, 'twee keer starten geeft een keer de lessen'),
  leest('leerlijn/lijst', MAKER),
  leest('leerlijn/open', MAKER),
  leest('leerlijn/klas', KLAS),
  zet('module/zet', KLAS, TWEEMAAL),
  zet('module/weg', KLAS, TWEEMAAL),
  zet('module/stuk-af', LEERLING, 'een verzameling stuk-ids: twee keer af is een keer af'),
  leest('module/lijst', KLAS),
  leest('module/mijn', LEERLING),
  leest('leerplan/keur', KLAS),
  leest('leerplan/raakt', KLAS),
  leest('leerplan/officieel', KLAS),
  leest('leerplan/school', SCHOOL),
  zet('toets/aanpassing', KLAS, 'zet de extra ruimte op een waarde en telt niet op; twee keer dezelfde waarde geeft hetzelfde')
]);
module.exports = { CONTRACTEN };
