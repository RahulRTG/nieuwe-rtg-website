/* De bestaande branche- en situatievoorwaarden voor een oprichtingsplan.
   De voortgangsregistratie en rechtsvormkeuze staan bij hun eigenaren. */
'use strict';
/* Per branche wat er bovenop de rechtsvorm komt. Bewust kort en bewust
   herkenbaar: liever vijf stappen die kloppen dan dertig die suggereren dat
   dit de volledige regelgeving is. */
const PER_BRANCHE = {
  restaurant: ['Alcoholvergunning aanvragen', 'HACCP-plan opstellen', 'Exploitatievergunning bij de gemeente', 'Melding bij de NVWA'],
  bar: ['Alcoholvergunning aanvragen', 'Exploitatievergunning bij de gemeente', 'Geluidsnormen navragen'],
  club: ['Alcoholvergunning aanvragen', 'Exploitatievergunning bij de gemeente', 'Geluids- en sluitingstijden navragen'],
  beachclub: ['Alcoholvergunning aanvragen', 'Vergunning voor het strandseizoen', 'HACCP-plan opstellen'],
  hotel: ['Toeristenbelasting aanmelden bij de gemeente', 'Brandveiligheidsmelding', 'Nachtregister inrichten'],
  vervoer: ['Vergunning voor personenvervoer', 'Chauffeurskaart(en) regelen', 'Boordcomputer of rittenregistratie'],
  charter: ['Vervoersvergunning controleren', 'Verzekering voor passagiers', 'Onderhoudsprogramma vastleggen'],
  care: ['Kwaliteitseisen en registratie navragen', 'VOG voor iedereen die met clienten werkt', 'Klachtenregeling inrichten'],
  tandarts: ['BIG-registratie controleren', 'Praktijkinrichting laten keuren', 'Klachtenregeling inrichten'],
  dierenarts: ['Registratie als dierenarts controleren', 'Praktijkvergunning navragen', 'Medicijnadministratie inrichten'],
  rijschool: ['Instructeurspas (WRM) controleren', 'Aanmelden bij het CBR', 'Lesvoertuig laten keuren'],
  bouw: ['Inschrijving bij een branchekeurmerk overwegen', 'VCA-certificering voor uzelf en uw mensen', 'Aansprakelijkheid voor werk in uitvoering verzekeren'],
  schoonmaak: ['Werken met gevaarlijke stoffen: veiligheidsbladen op orde', 'Aansprakelijkheidsverzekering voor werk bij derden'],
  hovenier: ['Spuitlicentie als u gewasbescherming gebruikt', 'Afvoer van groenafval regelen'],
  autogarage: ['Erkenning voor APK aanvragen', 'Milieuvergunning voor olie en chemicalien', 'Afvalstoffenregistratie inrichten'],
  wasserij: ['Milieumelding voor water en chemicalien', 'Afvoer van afvalwater regelen'],
  retail: ['Openingstijden bij de gemeente navragen', 'Retour- en garantiebeleid opstellen'],
  modehuis: ['Retour- en garantiebeleid opstellen', 'Herkomst en etikettering van kleding controleren'],
  fotograaf: ['Portretrecht en modelcontracten opstellen', 'Auteursrecht in uw voorwaarden regelen'],
  creator: ['Auteursrecht en licenties in uw voorwaarden regelen'],
  verhuizer: ['Vervoersvergunning controleren', 'Transportverzekering afsluiten'],
  vastgoed: ['Vergunning voor bemiddeling navragen', 'Erfpacht- en huurregels controleren'],
  verhuur: ['Borg- en schadevoorwaarden opstellen', 'Verzekering voor het verhuurde regelen'],
  boerderij: ['Registratie bij de RVO', 'Dier- en perceelregistratie inrichten'],
  ithulp: ['Verwerkersovereenkomst opstellen voor klantdata', 'Aansprakelijkheid voor dataverlies verzekeren'],
  kantoorgebouw: ['Brandveiligheidsmelding', 'Huurcontract en servicekosten vastleggen'],
  activiteiten: ['Evenementenvergunning per activiteit navragen', 'Aansprakelijkheid voor deelnemers verzekeren']
};

/* Wat uit het plan zelf volgt. Elke regel noemt zijn eigen voorwaarde, zodat
   een stap nooit verschijnt zonder dat er iets in de intake staat wat hem
   oproept. */
const SITUATIE = [
  { id: 'samen', stap: 'Samenwerkingsafspraken op papier zetten',
    waarom: 'U onderneemt samen. Wie wat inbrengt, wie beslist en wat er gebeurt als iemand eruit stapt, hoort vast te liggen voordat het misgaat.',
    wanneer: (i) => i.persoon.samen === 'team' },
  { id: 'abonnement', stap: 'Doorlopende voorwaarden en opzegtermijn opstellen',
    waarom: 'Bij een abonnement loopt de afspraak door. Zonder heldere opzegtermijn is elke discussie er een zonder grond.',
    wanneer: (i) => i.idee.verkoopmodel === 'abonnement' },
  { id: 'personeel', stap: 'Loonheffingennummer aanvragen en arbozaken regelen',
    waarom: 'Zodra u iemand in dienst neemt, bent u werkgever met de plichten die daarbij horen.',
    wanneer: (i) => i.persoon.samen === 'team' },
  { id: 'buffer', stap: 'Een buffer opbouwen voor de aanloopmaanden',
    waarom: 'U begint zonder startkapitaal. De eerste maanden kosten geld voordat ze het opleveren.',
    wanneer: (i) => !(Number(i.persoon.startkapitaal) > 0) },
  { id: 'prijslijst', stap: 'Prijzen en algemene voorwaarden publiceren',
    waarom: 'Wat u rekent en waarvoor, hoort vast te staan voordat de eerste klant iets anders begrijpt dan u.',
    wanneer: () => true }
];

module.exports = { PER_BRANCHE, SITUATIE };
