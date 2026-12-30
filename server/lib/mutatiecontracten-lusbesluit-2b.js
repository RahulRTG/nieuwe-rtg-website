/* ============================================================================
   MUTATIECONTRACTEN -- LUSBESLUIT 2, DEEL B: LEZERS DIE EEN KEER KLAARZETTEN.

   Deel van server/lib/mutatiecontracten.js; zie de kop daar voor de vorm.
   Deze routes geven een beeld terug, maar de eerste oproep kan een lege zaak,
   een demostand, een gesprek of een inzageregel neerzetten. Dat gebeurt achter
   een vlag, dus de tweede oproep vindt het er al. "Leest alleen" zou daarom
   niet waar zijn: ze staan op PROTECTED.
   ========================================================================== */
'use strict';

const AF = { door: 'Claude, op grond van de route en de kern erachter; niet door een mens nagelezen', op: '2026-12-30' };
const KAAL = 'gemeten in de kale ronde zonder sleutel: twee geslaagde oproepen, geen van beide liet iets achter in de gemeten collecties. ';

const eenKeer = (mutatieId, bewijs, let_) => ({
  mutatieId, herkomst: 'mens',
  semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'AUTHENTICATED', let: let_ },
  stand: 'PROTECTED',
  bewijs: { gemeten: bewijs, op: '2026-12-30' },
  afgetekend: AF
});

/* De zes branchebeelden delen zaakVan in kern/inrichting.js. In de ronde legde
   de allereerste oproep (met sleutel) de collectie aan en geen latere iets. */
const branche = (mutatieId, wat, let_) => eenKeer(mutatieId,
  'gemeten: de eerste oproep van de ronde legde de zaak aan in de eigen collectie; de twee kale oproepen daarna ' +
  'lieten niets meer achter. Gelezen: zaakVan (kern/inrichting.js) maakt een zaak alleen aan als zij er nog niet is; ' + wat, let_);

const SPORT = 'supplierAuth; poort in de route laat alleen een sportclub door';
const sport = (mutatieId, wat) => eenKeer(mutatieId,
  KAAL + 'Gelezen: seed() (kern/sportclub/index.js) vult alleen in de demostand en een keer per club, achter de vlag _seed; ' + wat, SPORT);

const CONTRACTEN = {
  'POST /api/supplier/advies': branche('supplier.advies.overzicht',
    'het overzicht van de praktijk leest daarna alleen.', 'supplierAuth; de handler eist de functie advies'),
  'POST /api/supplier/alpine': branche('supplier.alpine.overzicht',
    'het overzicht van het skibedrijf leest daarna alleen.', 'supplierAuth; de handler eist de functie alpine'),
  'POST /api/supplier/beauty': branche('supplier.beauty.overzicht',
    'het overzicht van de salon leest daarna alleen.', 'supplierAuth; de handler eist de functie beauty'),
  'POST /api/supplier/fitclub': branche('supplier.fitclub.overzicht',
    'het overzicht van de fitnessclub leest daarna alleen.', 'supplierAuth; de handler eist de functie fitclub'),
  'POST /api/supplier/gebouw': branche('supplier.gebouw.overzicht',
    'het overzicht van het gebouw leest daarna alleen.', 'supplierAuth; de handler eist de functie gebouw'),
  'POST /api/supplier/golf': branche('supplier.golf.overzicht',
    'het overzicht van de golfclub leest daarna alleen.', 'supplierAuth; de handler eist de functie golf'),

  'POST /api/sport/cockpit': sport('sport.cockpit',
    'cockpit() telt teams, wedstrijden, tickets en velden op en bewaart die tellingen niet.'),
  'POST /api/sport/financien': sport('sport.financien',
    'financien() telt geregistreerde bedragen op en boekt niets.'),
  'POST /api/sport/kampen': sport('sport.kampen',
    'de lijst van trainingskampen wordt gelezen; aanvragen en bevestigen zijn eigen routes.'),
  'POST /api/sport/momenten': sport('sport.momenten',
    'de lijst van clubmomenten wordt gelezen; maken gebeurt op /api/sport/moment/maak.'),
  'POST /api/sport/plattegrond': sport('sport.plattegrond',
    'vakken en voorzieningen worden gelezen; bewaren gebeurt op /api/sport/plattegrond/zet.'),
  'POST /api/sport/programma': sport('sport.programma',
    'het wedstrijdprogramma wordt gelezen; maken en een uitslag zetten zijn eigen routes.'),
  'POST /api/sport/sponsors': sport('sport.sponsors',
    'pakketten en hun stand worden gelezen; sluiten is een eigen route.'),
  'POST /api/sport/stand': sport('sport.stand',
    'de ranglijst van de competitie wordt bij elke vraag uit de uitslagen berekend en niet bewaard.'),
  'POST /api/sport/teams': sport('sport.teams',
    'de teams met hun spelers worden gelezen; toevoegen zijn eigen routes.'),
  'POST /api/sport/velden': sport('sport.velden',
    'de velden met hun status worden gelezen; een status zetten is een eigen route.'),
  'POST /api/sport/ai': sport('sport.ai',
    'sportAI (kern/sportclub/cockpit.js) heeft geen opslagweg. De vaste opdracht cockpitoverzicht is een telling zonder ' +
    'model. Een vrije vraag kan wel opnieuw naar een aangesloten model gaan, dus de tekst mag per keer verschillen; ' +
    'die aanroep valt buiten wat gemeten is.'),

  'POST /api/staff/dm/lijst': eenKeer('staff.dm.lijst',
    'gemeten: de eerste oproep van de ronde legde 2 gesprekken en 2 berichten aan; de oproepen daarna veranderden geen ' +
    'collectie, al schreef de kale ronde wel 4 keer weg zonder verschil. Gelezen: het gesprek van twee collega\'s wordt ' +
    'opgezocht voor het wordt gemaakt, en oude berichten komen een keer over, met een merk in de gespreksgegevens ' +
    '(kern/comm/collega.js).',
    'supplierAuth; de handler weigert zonder persoonlijke personeelslogin met 403'),
  'POST /api/rtgid/inzage': eenKeer('rtgid.inzage',
    KAAL + 'Gelezen: inzage (kern/rtgid-regie.js) leest koppelingen, sessies en logregels, maar draait binnen metStaat ' +
    '(kern/rtgid.js). Die sluit eerst koppelingen in de oude vorm: de kale code gaat weg en daarmee slaat de volgende ' +
    'oproep dezelfde rij over. Dat er in de ronde zo\'n oude rij stond is niet gemeten.',
    'auth; de handler eist het eigen account'),
  'POST /api/supplier/care/agenda': eenKeer('supplier.care.agenda',
    KAAL + 'Gelezen: careAgenda (kern/care/zaak.js) leest de afspraken van een dag. Toont zij een gedeeld zorgprofiel, ' +
    'dan schrijft zorgVoor (kern/gastzorg.js) een inzageregel voor het lid, hooguit een per lid en zaak per 24 uur; een ' +
    'tweede oproep binnen die tijd schrijft dus geen tweede regel. De ronde had geen afspraak met gedeeld profiel, dus ' +
    'die regel is gelezen en niet gemeten.',
    'supplierAuth; een zaak die geen zorgaanbieder is krijgt 409, en persoonlijke bevoegdheid bepaalt per afspraak wat zichtbaar is')
};

module.exports = { CONTRACTEN };
