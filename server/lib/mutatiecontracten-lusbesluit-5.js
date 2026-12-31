/* ============================================================================
   MUTATIECONTRACTEN -- LUSBESLUIT 5: veertien routes die op "niet te meten" stonden.

   De herhaalproef van 30 december 2026 kwam hier wel bij het werk, dus de
   afgeleide regel (BLOCKED_BY_TEST_FIXTURE) verviel. Elke route is gelezen.
   ========================================================================== */
'use strict';
const { OP, AFGETEKEND, LID, ZAAK, CHEF, met, leest, gelijk, eens, sleutel, opnieuw, STIL } = require('./mutatiecontracten-lusbesluit-3');

const TIK = 'met een verse sleutel en kaal wijzigde elke oproep de agenda opnieuw';
const WIJZIG = 'wijzig() in kern/agenda.js zet de meegegeven velden; na een tweede keer staat er hetzelfde, alleen de revisieteller loopt door';

const CONTRACTEN = {
  'POST /api/agenda/bereik': leest('agenda.bereik', LID, STIL,
    'bereik() in kern/agenda-pro.js en ecosysteem() lezen afspraken en eigen boekingen'),
  'POST /api/agenda/antwoord': gelijk('agenda.antwoord', LID,
    'de eerste oproep wijzigde agenda en melding; een verse sleutel en beide kale oproepen gaven 200 en veranderden niets',
    'antwoordUitnodiging in kern/agenda-pro.js geeft een gelijk antwoord terug zonder te schrijven of te melden'),
  'POST /api/agenda/uitnodig': eens('agenda.uitnodig', LID,
    'de eerste oproep nodigde uit; een verse sleutel en beide kale oproepen gaven 400 en veranderden niets',
    'nodigUit in kern/agenda-pro.js weigert wie al op de lijst staat'),
  'POST /api/agenda/wijzig': gelijk('agenda.wijzig', LID, TIK, WIJZIG),
  'POST /api/supplier/agenda/wijzig': gelijk('supplier.agenda.wijzig', CHEF, TIK, WIJZIG),
  'POST /api/agenda/bewaar': sleutel('agenda.bewaar', LID,
    TIK + '; test/lus-dubbel-maken.test.js: twee gelijke nieuwe afspraken zonder sleutel geven er een',
    'bewaarAfspraak in kern/agenda-bewaren.js maakt zonder id een nieuwe afspraak; de sleutel komt uit ./idemsleutels-lusdubbel.js'),
  'POST /api/locatie/deel': gelijk('locatie.deel', met(LID, 'een gast krijgt 403'),
    'de eerste oproep maakte een deling en een melding; een verse sleutel en beide kale oproepen lieten niets na',
    'locDeel in kern/gastzorg.js geeft de lopende deling met deze zaak terug'),
  'POST /api/locatie/stop': eens('locatie.stop', LID,
    'de eerste oproep stopte de deling; een verse sleutel en beide kale oproepen gaven 404 en veranderden niets',
    'locStopKlant in kern/gastzorg.js zoekt alleen een eigen, actieve deling'),
  'POST /api/pin/vergeten': opnieuw('pin.vergeten', met(LID, 'echtAccount in de handler'),
    'Elke aanvraag geeft een verse herstelsleutel en trekt de vorige in; een herhaald antwoord zou een ingetrokken link tonen.',
    'met en zonder sleutel wijzigde elke oproep de herstelsleutel',
    'geef() in kern/algpin-herstel.js wist de vorige sleutel van dit lid in dezelfde transactie'),
  'POST /api/pin/check': {
    mutatieId: 'pin.check', herkomst: 'mens', semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: met(LID, 'echtAccount in de handler'), stand: 'BLOCKED_BY_TEST_FIXTURE',
    bewijs: { gemeten: 'herhaalproef met de juiste pincode: ' + STIL + '. Een foute pincode is niet aangeboden', op: OP },
    nagekeken: 'gelezen, niet gemeten: pinCheck in kern/algpin.js telt elke foute poging, en dat hoort ook bij een tweede gelijke',
    watErMoetKomen: 'een proef die twee keer dezelfde foute pincode aanbiedt en twee getelde pogingen ziet',
    afgetekend: AFGETEKEND },
  'POST /api/rtgid/intrek': gelijk('rtgid.intrek', LID,
    'met een verse sleutel en kaal wijzigde elke oproep de opslag',
    'intrek() in kern/rtgid-regie.js trekt alleen in wat nog open staat; een tweede keer raakt geen sessie en zet alleen een regel in het logboek'),
  'POST /api/staff/clock': opnieuw('staff.clock', met(ZAAK, 'alleen met een persoonlijke login'),
    'De klok is een schakelaar: na inklokken is de volgende tik uitklokken. Wie per ongeluk inklokt, moet meteen weer uit kunnen.',
    'met een verse sleutel en kaal wijzigde elke oproep de klok',
    'routes/staff/dienst-klok.js sluit een open regel of opent een nieuwe; de knop in de personeelsapp zegt welke kant hij op wil, ' +
    'dus een herhaling na een netwerkfout verandert niets (test/kritieke-punten.test.js); zonder `actie` blijft het een schakelaar'),
  'POST /api/supplier/boerderij/ai': sleutel('supplier.boerderij.ai', ZAAK,
    'een vraag: ' + STIL + '. test/lus-dubbel-maken.test.js: dezelfde opdracht twee keer voegt een keer dieren toe',
    'cannedActie in kern/boerderij/adviseur.js voert een opdracht uit; de sleutel komt uit ./idemsleutels-lusdubbel.js'),
  'POST /api/supplier/groothandel/order/status': sleutel('supplier.groothandel.order.status', met(ZAAK, 'eisGroothandel in de handler'),
    'een verse sleutel zette de bestelling een stap verder; van de kale oproepen gaf de tweede 409',
    'orderVerder in kern/groothandel/orderlaag.js weigert als `van` niet meer de stand is; het scherm stuurt `van` altijd mee, zonder `van` gaat een herhaling een stap verder')
};

module.exports = { CONTRACTEN };
