/* DE RECENTE LAGEN VAN DE IDEMPOTENTIEVERKLARINGEN, voor ./idemsleutels.js.

   Afgesplitst omdat ./idemsleutels.js na de samenvoeging van oktober 2026 over de
   omvanggrens van keuringsregel 13 ging. Dezelfde volgorde als daar stond: deze
   lijst komt als laatste, en Object.assign laat de laatste winnen. */
'use strict';

const SLEUTELS = Object.assign({
  /* Een verse projectie: dezelfde leesvraag moet de huidige wereld teruggeven. */
  'POST /api/living-world/view': { leest: true },
  /* Plancontrole voert niets uit; elke herhaling toetst de actuele bevoegdheid. */
  'POST /api/member/doe/plan': { leest: true }
},
  require('./idemsleutels-connection-final').SLEUTELS,
  require('./idemsleutels-leerhuis').SLEUTELS,
  require('./idemsleutels-loop-fabric').SLEUTELS,
  require('./idemsleutels-conciergelus').SLEUTELS,
  require('./idemsleutels-reisconcept').SLEUTELS,
  require('./idemsleutels-eigengezin').SLEUTELS,
  require('./idemsleutels-toestemming').SLEUTELS,
  require('./idemsleutels-reisteruggave').SLEUTELS,
  require('./idemsleutels-terugboeken').SLEUTELS,
  require('./idemsleutels-vrijgave').SLEUTELS,
  require('./idemsleutels-horecateruggave').SLEUTELS,
  require('./idemsleutels-verkoopcommissie').SLEUTELS,
  require('./idemsleutels-leidingtermijn').SLEUTELS,
  require('./idemsleutels-reisgezelschap').SLEUTELS,
  // RTG Office in en uit: exporteer en importeer zijn met opzet een tweede handeling
  require('./idemsleutels-officeformaten').SLEUTELS,
  /* De TURN-uitgifte: elk antwoord is een vers geheim. Zie de kop daar. */
  require('./idemsleutels-rtc').SLEUTELS,
  /* Vier routes uit de samenvoeging van #542. Zie de kop daar. */
  require('./idemsleutels-samenvoeging').SLEUTELS,
  require('./idemsleutels-werkgeld').SLEUTELS,
  require('./idemsleutels-sociaallus').SLEUTELS,
  require('./idemsleutels-aankoop').SLEUTELS,
  require('./idemsleutels-terugweg').SLEUTELS,
  require('./idemsleutels-eten-lus').SLEUTELS,
  require('./idemsleutels-vervoerlus').SLEUTELS,
  require('./idemsleutels-vooraf').SLEUTELS,
  /* De Living Mall is een POST-projectie zonder mutatie. */
  require('./idemsleutels-mall-living').SLEUTELS,
  /* De apps van de Lifestyle Pass: gevonden door de voltooiproef van Reisboek. */
  require('./idemsleutels-rechterhand').SLEUTELS,
  /* RTG Veilig: een dubbeltik op de alarmknop gaf de kring twee alarmen. */
  require('./idemsleutels-veilig').SLEUTELS,
  /* De kluis: een dubbeltik op "document toevoegen" gaf twee documenten. */
  require('./idemsleutels-bestanden').SLEUTELS,
  /* Pulse, De Salon en RTMail: een dubbeltik gaf de ander alles twee keer. */
  require('./idemsleutels-tweedelid').SLEUTELS,
  /* WorkOS-zaakregie projecteert een bestaande eigen zaak en schrijft niet. */
  require('./idemsleutels-zaakregie').SLEUTELS,
  /* De expliciet bewuste tweede handelingen uit Deep Green ronde 3. */
  require('./idemsleutels-deepgreen-r3').SLEUTELS,
  /* Achttien leesvragen uit #813 en #826; zie de kop daar. */
  require('./idemsleutels-leesronde').SLEUTELS,
  /* Het marketingteam van een zaak (MARKETING.md). */
  require('./idemsleutels-marketing').SLEUTELS,
  /* Mall, zakelijk inkopen en verblijf: de lussen van december 2026. */
  require('./idemsleutels-mallverblijf').SLEUTELS,
  require('./idemsleutels-voorafgeld').SLEUTELS,
  /* Vijftien maak-routes waar een dubbeltik er twee gaf. */
  require('./idemsleutels-lusdubbel').SLEUTELS,
  /* De lussen van de RTFoundation: 18 worden, vrijwilliger, opvang, gift, meldingen. */
  require('./idemsleutels-foundationlus').SLEUTELS);

module.exports = { SLEUTELS };
