/* MUTATIECONTRACTEN, lusbesluit deel 1e: een tweede oproep is bewust een tweede
   handeling. Vorm, meting en aftekening: ./mutatiecontracten-lusbesluit-1.js. */
'use strict';
const { authLet, tweede } = require('./mutatiecontracten-lusbesluit-1');

const DOOS = { klasse: 'SERVICE_TO_SERVICE', let: 'geen bewakerslaag op de router; de handler keurt de doossleutel ' +
  '(routes/doos-wacht.js). Met een eigen sleutel staat vast welke doos het is, met de gedeelde sleutel niet.' };
const RIJ = (bak) => 'elke oproep zette een rij bij in ' + bak + '. Met een idem-sleutel ving de platformlaag de herhaling op.';

const CONTRACTEN = {
  'POST /api/doos/meting': tweede('doos.meting', DOOS,
    'een meting is een meetpunt met een eigen tijdstip. Meldt een doos twee keer dezelfde rondreistijd, dan zijn dat ' +
    'twee waarnemingen, en ze samenvoegen maakt de lijn onzichtbaar. De lijst stopt bij tweeduizend. Een ' +
    'openstaande opdracht reist een keer mee: wereld.js vinkt haar af bij het eerste antwoord.',
    RIJ('doosMetingen')),
  'POST /api/doos/rapport': tweede('doos.rapport', DOOS,
    'een rapport is een momentopname met een eigen tijdstip. De doos stuurt er een in de nacht en nog een als het ' +
    'kantoor om hulp vraagt, dus twee rapporten met dezelfde datum horen te kunnen bestaan. Keerzijde: het kantoor ' +
    'ziet en telt een echte herhaling ook als tweede rapport. De lijst stopt bij duizend.',
    RIJ('doosRapporten')),
  'POST /api/doos/update/status': tweede('doos.update.status', DOOS,
    'elke melding is de uitslag van een poging om bij te werken. Twee mislukte pogingen achter elkaar zien er gelijk ' +
    'uit en zijn toch twee pogingen; het kantoor wil ze allebei zien. De lijst stopt bij tweehonderd.',
    RIJ('doosUpdateStatus en in kantoorAudit')),
  'POST /api/mijn/toestel/uitdaging': tweede('mijn.toestel.uitdaging',
    authLet('alleen met een eigen account; de uitdaging hangt aan de sleutel uit de sessie'),
    'een uitdaging is voor een keer en moet elke keer vers zijn. De tweede vervangt de eerste, zodat er nooit twee ' +
    'tegelijk geldig zijn. Dezelfde teruggeven zou een onderschepte uitdaging langer bruikbaar maken.',
    'allebei de oproepen wijzigden toesteluitdaging. Met een idem-sleutel ving de platformlaag de herhaling op.'),
  'POST /api/auth/resend': tweede('auth.resend',
    authLet('alleen met een eigen account; de mail gaat naar het adres van dat account'),
    'wie nog eens om de bevestigingsmail vraagt, heeft de eerste niet gekregen en wil er nog een. De nieuwe link ' +
    'vervangt het bewaarde bewijs van de vorige; de mail gaat naar het eigen adres en nergens anders heen.',
    'de effectmeter telde bij allebei de oproepen een mail. In de gemeten collecties bleef niets achter; het nieuwe ' +
    'bewijs staat in de ledenstaat en die ziet de meter niet.')
};

module.exports = { CONTRACTEN };
