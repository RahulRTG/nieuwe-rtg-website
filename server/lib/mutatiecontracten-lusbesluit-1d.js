/* MUTATIECONTRACTEN, lusbesluit deel 1d: beschermd omdat dezelfde invoer dezelfde
   eindstand geeft. Vorm, meting en aftekening: ./mutatiecontracten-lusbesluit-1.js.

   Bij een deel stond de kale ronde op `onbeschermd`. Dat klopt: er verandert bij
   de tweede oproep iets in de collectie. Per route staat hieronder WAT, en dat is
   telkens een tijdstip of een regel in het spoor en niet het bedrag of de keuze. */
'use strict';
const { AUTH, authLet, object, beschermd } = require('./mutatiecontracten-lusbesluit-1');

const TAFEL = object('sleutel', 'gastAuth: de tafelsleutel uit het lichaam wijst een open rekening en een deelnemer aan');
const EIGEN = authLet('alleen met een eigen account; de sleutel komt uit de sessie en niet uit het lichaam');
const LAB = authLet('officeAuth, de sessie van het RTG-kantoor');
const WIJZIGT = (bak, wat) => 'allebei de oproepen gaven 200 en allebei wijzigden ' + bak + '; de meter noemt dat ' +
  'onbeschermd. Volgens de code is dat ' + wat + '.';
const LEDENSTAAT = 'beide oproepen gaven 200 zonder verschil in de gemeten collecties. Deze keuze staat in de ' +
  'versleutelde ledenstaat en die ziet de meter niet; het besluit rust dus op het lezen.';

const CONTRACTEN = {
  'POST /api/gast/fooi': beschermd('gast.fooi', 'idempotent', TAFEL,
    WIJZIGT('horeca', 'het tijdstip en een extra regel in het spoor'),
    'kern/gast/betalen.js zet fooiCenten op het gevraagde bedrag. Het is een waarde en geen optelling: twee keer ' +
    'vijf euro is vijf euro fooi.'),
  'POST /api/gast/verdeel': beschermd('gast.verdeel', 'idempotent', TAFEL,
    WIJZIGT('horeca', 'het tijdstip en een extra regel in het spoor'),
    'kern/gast/verdeling.js vervangt de hele verdeling door de nieuwe. Dezelfde invoer geeft dezelfde verdeling.'),
  'POST /api/gast/eten/probleem': beschermd('gast.eten.probleem', 'idempotent',
    object('rekeningId', 'auth, en eigenRekening laat alleen een bestelling van dit lid door'),
    'beide oproepen gaven 200 en deden een save(), zonder verschil in de gemeten collecties. test/eten-klacht.test.js ' +
    'meldt twee keer hetzelfde en telt een bericht aan de zaak.',
    'staat er nog een open of opgepakt verzoek, dan geeft de kern dat terug in plaats van een tweede. Is het eerste beantwoord, ' +
    'dan is een nieuwe melding een nieuwe melding.'),
  'POST /api/gast/pols': beschermd('gast.pols', 'idempotent', TAFEL,
    'beide oproepen gaven 200 en lieten niets na.',
    'kern/horeca/pols.js geeft de stand en ruimt verlopen meldingen op; alleen als er iets op te ruimen viel volgt ' +
    'een save(). Een tweede oproep vindt niets meer. Daarom beschermd en niet "leest alleen".'),
  'POST /api/gast/pols/meld': beschermd('gast.pols.meld', 'idempotent', TAFEL,
    'beide oproepen gaven 200 en deden een save(), zonder verschil in de gemeten collecties.',
    'een melding over hetzelfde onderwerp vervangt de vorige van deze deelnemer; er komt geen tweede stem bij.'),
  'POST /api/ik/geloof': beschermd('ik.geloof', 'idempotent', EIGEN, LEDENSTAAT,
    'profielZet vervangt het veld door wat er in het lichaam staat. Er is geen lijst die aangroeit.'),
  'POST /api/ik/toegankelijk/zet': beschermd('ik.toegankelijk.zet', 'idempotent', EIGEN, LEDENSTAAT,
    'de handler zet de gekozen instellingen op de gevraagde waarde; nog eens zetten geeft dezelfde instelling.'),
  'POST /api/ik/zet': beschermd('ik.zet', 'idempotent', EIGEN, LEDENSTAAT,
    'profielZet zet de meegestuurde velden op hun nieuwe waarde. Het zijn waarden en geen toevoegingen.'),
  'POST /api/ik/workspace/zet': beschermd('ik.workspace.zet', 'idempotent', EIGEN,
    'de herhaling werd opgevangen door de idem-poort, op grond van de verklaring in idemsleutels. ' +
    'De ledenstaat zelf ziet de meter niet.',
    'de schikking wordt vervangen. Komt dezelfde oproep buiten het venster van de poort terug, dan blijft de ' +
    'schikking gelijk en loopt alleen het revisienummer op; met expectedRevision volgt dan 409.'),
  'POST /api/lab2/lab/budget': beschermd('lab2.lab.budget', 'idempotent', LAB,
    WIJZIGT('livingLab', 'een extra schakel in het auditspoor'),
    'budgetZet (kern/livinglab/bestuur.js) zet het toegekende en bestede bedrag op de opgegeven waarde. Er wordt ' +
    'niets bij opgeteld.'),
  'POST /api/lab2/lab/zet': beschermd('lab2.lab.zet', 'idempotent', LAB,
    WIJZIGT('livingLab', 'een extra schakel in het auditspoor'),
    'de handler zet de meegestuurde velden van het lab op hun nieuwe waarde; het lab zelf is na twee keer gelijk.'),
  'POST /api/mijn/post/alles-uit': beschermd('mijn.post.alles-uit', 'idempotent', EIGEN,
    'beide oproepen gaven 200 en deden een save(), zonder verschil in de gemeten collecties.',
    'zet alle commerciële post uit. Wat al uit staat, geeft geen nieuwe regel in de geschiedenis van de keuze; het ' +
    'handelingsspoor krijgt wel per oproep een regel.'),
  'POST /api/ontmoeten/aan': beschermd('ontmoeten.aan', 'idempotent', AUTH,
    WIJZIGT('ontmoetVoorkeur', 'het tijdstip'),
    'zet() in kern/ontmoeting.js krijgt aan of uit mee en is geen schakelaar die omklapt. Uitzetten haalt de positie ' +
    'weg en sluit open voorstellen; de tweede keer is daar niets meer van over.')
};

module.exports = { CONTRACTEN };
