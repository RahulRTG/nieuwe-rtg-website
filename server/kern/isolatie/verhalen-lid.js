/* Het bestaande ledenpad tijdens isolatie. Het overkoepelende register
   combineert dit met algemene toegang en gezin; de vereiste doorgangen blijven gelijk. */
'use strict';
const LID = [
  { id: 'geld-lezen', wie: 'lid', wat: 'zien wat er van mijn geld af ging', moetHeel: true,
    paden: ['/api/pay/overzicht', '/api/bank/afschrift', '/api/bank/overzicht'],
    waarom: 'juist wie denkt dat er iets mis is, moet kunnen kijken. Dit is de eerste handeling van ' +
      'een mens die zijn account niet vertrouwt' },
  { id: 'geld-sturen', wie: 'lid', wat: 'geld sturen', moetHeel: false,
    paden: ['/api/pay/stuur'],
    waarom: 'hoort onder een gesloten stand juist DICHT te zitten; hij staat hier zodat zichtbaar is ' +
      'dat de stand werkelijk iets doet -- de tegenproef van deze hele lijst' },
  { id: 'zelf-beschermen', wie: 'lid', wat: 'mezelf strenger zetten', moetHeel: true,
    paden: ['/api/isolatie/mijn', '/api/isolatie/mijn/zet'],
    waarom: 'de knop waarmee een mens zich beschermt, mag nooit dichtvallen door de bescherming zelf' },
  { id: 'ontsluiten-aanvragen', wie: 'lid', wat: 'vragen om er weer uit te mogen', moetHeel: true,
    paden: ['/api/isolatie/mijn/ontsluiting', '/api/isolatie/mijn/ontsluiting/stap/opties',
      '/api/isolatie/mijn/ontsluiting/stap', '/api/isolatie/mijn/ontsluiting/commit',
      '/api/isolatie/mijn/ontsluiting/afbreken'],
    waarom: 'een stand zonder uitgang is een val, en een val zet niemand aan. De commit en het ' +
      'afbreken stonden wel in EIGEN_UITGANG maar niet in dit verhaal: de helft van de uitgang werd ' +
      'dus nooit gemeten' },
  { id: 'eigen-gegevens-inzien', wie: 'lid', wat: 'zien wat RTG van mij heeft', moetHeel: true,
    paden: ['/api/privacy/inzage', '/api/privacy/export', '/api/inzagekaart'],
    waarom: 'een AVG-recht is geen functie die RTG kan uitzetten, ook niet tijdelijk' },
  { id: 'toestemming-intrekken', wie: 'lid', wat: 'toestemming intrekken', moetHeel: true,
    paden: ['/api/toestemming', '/api/toestemming/intrek'],
    waarom: 'intrekken maakt de verzameling wat mag alleen KLEINER; een beveiligingslaag die een ' +
      'versmalling tegenhoudt, werkt tegen zichzelf in' },
  { id: 'noodkring-bereiken', wie: 'lid', wat: 'mijn noodkring bereiken', moetHeel: true,
    paden: ['/api/veiligheid/kring', '/api/veiligheid/kring/mail'],
    waarom: 'dit is de kring die je belt als je in de problemen zit; hem dichtzetten om een ' +
      'account te beschermen is de verkeerde ruil' },
  { id: 'codewoord-gebruiken', wie: 'lid', wat: 'mijn codewoord gebruiken', moetHeel: true,
    paden: ['/api/veiligheid/codewoord/check'],
    waarom: 'het codewoord is de weg voor een mens die onder dwang staat; die weg is nooit een ' +
      'goede plek voor een beveiligingsdrempel' },
  { id: 'stil-alarm-lopen', wie: 'lid', wat: 'een stil alarm laten lopen', moetHeel: false,
    paden: ['/api/veiligheid/wacht/start', '/api/veiligheid/wacht/checkin', '/api/veiligheid/wacht/stop'] },
  { id: 'noodgegevens-lezen', wie: 'lid', wat: 'mijn noodkaart lezen', moetHeel: false,
    paden: ['/api/noodkaart'] },
  { id: 'noodgegevens-bijwerken', wie: 'lid', wat: 'mijn noodkaart bijwerken', moetHeel: false,
    paden: ['/api/noodkaart/zet'] },
  { id: 'medicatie-lezen', wie: 'lid', wat: 'zien welke medicijnen ik moet nemen', moetHeel: false,
    paden: ['/api/medicatie'],
    waarom: 'moreel ligt een belofte hier voor de hand; de meting haalt hem vandaag niet, en een ' +
      'vlaggetje dat de bouw laat zakken is geen strengheid' },
  { id: 'medicatie-afvinken', wie: 'lid', wat: 'een medicijn afvinken', moetHeel: false,
    paden: ['/api/medicatie/af', '/api/medicatie/voorraad'] },
  { id: 'agenda-lezen', wie: 'lid', wat: 'zien wat er vandaag op de agenda staat', moetHeel: false,
    paden: ['/api/agenda/mijn', '/api/agenda/mijn-lijst'] },
  { id: 'bericht-lezen', wie: 'lid', wat: 'mijn post lezen', moetHeel: false,
    paden: ['/api/member/rtmail/inbox', '/api/comm/inbox'] },
  { id: 'bericht-sturen', wie: 'lid', wat: 'een bericht sturen', moetHeel: false,
    paden: ['/api/comm/stuur'] },
  { id: 'identiteit-tonen', wie: 'lid', wat: 'zien met welke diensten ik ben gekoppeld', moetHeel: false,
    paden: ['/api/rtgid/wie', '/api/rtgid/inzage'] },
  { id: 'passkey-beheren', wie: 'lid', wat: 'mijn passkeys beheren', moetHeel: false,
    paden: ['/api/webauthn/lijst', '/api/webauthn/weg'] },
  { id: 'reis-zien', wie: 'lid', wat: 'zien welke reizen ik heb', moetHeel: false,
    paden: ['/api/reis/reizen', '/api/reis/wereld'] },
  { id: 'reis-onderweg', wie: 'lid', wat: 'onderweg bij mijn vlucht en mijn kamer kunnen', moetHeel: false,
    paden: ['/api/member/vluchten/mijn', '/api/member/vluchten/incheck', '/api/verblijf/mijn',
      '/api/verblijf/deur'],
    waarom: 'BESLUIT VAN DE EIGENAAR, 2 september 2026: /api/verblijf/deur -- de sleutel van je ' +
      'hotelkamer -- blijft open onder isolatie (kern/isolatie/openpaden-lijst.js: FYSIEKE_DEUR). ' +
      'Iemand die op reis is en zijn kamer niet meer in kan omdat zijn account onder verdenking ' +
      'staat, is echte schade in de fysieke wereld, en een deur openen vergroot geen digitaal ' +
      'vermogen. GEEN moetHeel: incheck en de vluchtlijst blijven onder isolatie dicht, en die ' +
      'belofte is niet gedaan.' },
  { id: 'reisregels-lezen', wie: 'lid', wat: 'de reisregels van mijn bestemming lezen', moetHeel: false,
    paden: ['/api/reis/wijzer'] }
];
module.exports = { LID };
