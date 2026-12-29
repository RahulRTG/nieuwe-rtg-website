/* Beroepen-Bibliotheek, deel "data": de namen van 200 beroepen in twee werelden.
   Het stadsweefsel herkent er vacatures mee. Een naam in deze lijst is nog geen
   les; welke beroepen een les hebben, staat in ./index.js. */

// wereld 1: technische en agrarische beroepen (100)
const TECHNIEK_BEROEPEN = [
  // bouw & afbouw
  'Timmerman', 'Metselaar', 'Stukadoor', 'Dakdekker', 'Tegelzetter', 'Voeger', 'Betonwerker', 'Steigerbouwer', 'Glaszetter', 'Schilder',
  // installatie & energie
  'Elektricien', 'Loodgieter', 'CV-monteur', 'Zonnepanelenmonteur', 'Warmtepompmonteur', 'Windturbinemonteur', 'Liftmonteur', 'Koeltechnicus', 'Isolatiemonteur', 'Netbeheerder',
  // metaal & machine
  'Lasser', 'Constructiebankwerker', 'Verspaner', 'Machinebouwer', 'Onderhoudsmonteur', 'Hydraulicamonteur', 'Apparatenbouwer', 'Plaatwerker', 'Smid', 'Gereedschapsmaker',
  // voertuigen & mobiliteit
  'Automonteur', 'Vrachtwagenmonteur', 'Fietstechnicus', 'Scootertechnicus', 'Landbouwmechanisatiemonteur', 'Scheepsmonteur', 'Vliegtuigmonteur', 'Autoschadehersteller', 'Autospuiter', 'Bandenmonteur',
  // techniek breed
  'Mechatronicus', 'Robottechnicus', 'Domotica-installateur', 'Servicetechnicus', 'Meet- en regeltechnicus', 'Procesoperator', 'Waterzuiveraar', 'Rioolbeheerder', 'Wegenbouwer', 'Grondwerker',
  'Kraanmachinist', 'Heier', 'Sloper', 'Asfalteerder', 'Stratenmaker', 'Spoorwerker', 'Bruggenbouwer', 'Baggeraar', 'Duiker (onderwaterwerk)', 'Installatie-inspecteur',
  // hout & interieur
  'Meubelmaker', 'Interieurbouwer', 'Parketteur', 'Trappenmaker', 'Scheepsinterieurbouwer', 'Restauratietimmerman', 'Houtdraaier', 'Kastenmaker', 'Kozijnenmaker', 'Modelmaker',
  // agrarisch: dieren
  'Melkveehouder', 'Varkenshouder', 'Pluimveehouder', 'Geitenhouder', 'Schapenhouder', 'Paardenverzorger', 'Bijenhouder', 'Viskweker', 'Dierenartsassistent (landbouw)', 'Hoefsmid',
  // agrarisch: land & teelt
  'Akkerbouwer', 'Vollegrondsteler', 'Glastuinder', 'Fruitteler', 'Bollenkweker', 'Boomkweker', 'Champignonteler', 'Kruidenteler', 'Wijnboer', 'Zaadveredelaar',
  // agrarisch: groen & buiten
  'Hovenier', 'Greenkeeper', 'Boomverzorger', 'Bosbouwer', 'Natuurbeheerder', 'Loonwerker', 'Melkmachinemonteur', 'Agrarisch drone-piloot', 'Visser', 'Composteerder'
];

// wereld 2: het bedrijfsleven (100)
const ZAKEN_BEROEPEN = [
  // ondernemen & leiding
  'Ondernemer', 'Winkelier', 'Franchisenemer', 'Startup-oprichter', 'Bedrijfsleider', 'Teamleider', 'Projectmanager', 'Operationeel manager', 'Directiesecretaresse', 'Officemanager',
  // verkoop & marketing
  'Verkoper', 'Accountmanager', 'Marketeer', 'Online marketeer', 'Merkstrateeg', 'Marktonderzoeker', 'Communicatieadviseur', 'PR-adviseur', 'Contentmaker (zakelijk)', 'Winkeletaleur',
  // geld & administratie
  'Boekhouder', 'Administrateur', 'Controller', 'Belastingadviseur', 'Salarisadministrateur', 'Debiteurenbeheerder', 'Kredietbeoordelaar', 'Verzekeringsadviseur', 'Hypotheekadviseur', 'Kassamedewerker',
  // mensen & organisatie
  'HR-adviseur', 'Recruiter', 'Opleidingscoordinator', 'Arbeidsbemiddelaar', 'Vertrouwenspersoon (werk)', 'Planner', 'Roostermaker', 'Kwaliteitsmanager', 'Arbo-adviseur', 'Bedrijfsjurist',
  // logistiek & handel
  'Inkoper', 'Logistiek planner', 'Magazijnbeheerder', 'Expediteur', 'Importeur', 'Exporteur', 'Groothandelaar', 'Voorraadbeheerder', 'Transportplanner', 'Douanedeclarant',
  // horeca & toerisme als bedrijf
  'Horeca-ondernemer', 'Restaurantmanager', 'Hotelmanager', 'Cateraar', 'Evenementenorganisator', 'Reisorganisator', 'Campinghouder', 'Barista-ondernemer', 'Foodtruck-ondernemer', 'Zaalverhuurder',
  // diensten & vakmanschap als zaak
  'Kapsalon-eigenaar', 'Schoonheidssalon-eigenaar', 'Sportschoolhouder', 'Rijschoolhouder', 'Fotostudio-eigenaar', 'Webshop-eigenaar', 'Kringloopondernemer', 'Uitgever', 'Drukkerij-eigenaar', 'Wasserette-eigenaar',
  // zakelijke dienstverlening
  'Consultant', 'Boekhoudkantoor-eigenaar', 'Administratiekantoor-eigenaar', 'Makelaar', 'Taxateur', 'Notarisklerk', 'Incassomedewerker', 'Klantenservicemanager', 'Callcentermanager', 'Dataanalist (zakelijk)',
  // digitaal ondernemen
  'E-commercemanager', 'SEO-specialist', 'Advertentiespecialist', 'Socialmediamanager', 'Platformbeheerder', 'App-ondernemer', 'SaaS-ondernemer', 'Affiliatemarketeer', 'Dropshipper', 'Marktplaatsverkoper',
  // groei & samenleving
  'Franchisegever', 'Investeerder', 'Bedrijfsovernameadviseur', 'Subsidieadviseur', 'Duurzaamheidsadviseur', 'Innovatiemanager', 'Exportmanager', 'Familiebedrijfsopvolger', 'Cooperatiebestuurder', 'Sociaal ondernemer'
];

module.exports = { TECHNIEK_BEROEPEN, ZAKEN_BEROEPEN };
