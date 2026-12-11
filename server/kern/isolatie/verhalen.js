/* DE KRITIEKE GEBRUIKERSVERHALEN -- de MENS-baan: iedereen, een lid, een gezin.

   WAAROM DE LIJST LOS STAAT VAN DE METER. ./bruikbaarheid.js is de machine: hij
   loopt per verhaal de paden na en zegt of ze open staan. Dit bestand is het
   OORDEEL: welke verhalen ertoe doen. Die twee schuiven om verschillende
   redenen -- de lijst groeit mee met de app, de meter verandert bijna nooit --
   en wie ze samen laat, past op een dag de meter aan om een verhaal kwijt te
   raken. Dezelfde naad als beschermstand-lijst.js tegenover beschermstand.js.

   DE ZAAK-BAAN STAAT IN ./verhalen-zaak.js, en dat is geen kilobyte-knip maar
   dezelfde snede die er al ligt tussen /apps/mijn-isolatie.html (het lid) en
   /apps/isolatie.html (het kantoor). Een lid hoort op zijn eigen scherm niet te
   lezen dat "afrekenen aan de kassa" niet meer werkt.

   DE METHODE STAAT IN HET PAD. `'GET /api/foundation/gezin/:code/locaties'`;
   zonder voorvoegsel is het POST. Dat moest, want de meter legde elk pad hard op
   POST met de opmerking "deze paden zijn allemaal POST, want dat is wat dit huis
   is" -- waar voor de negen die er stonden, en niet voor het gezinsportaal, waar
   een ouder juist via GET leest. Een GET die als POST wordt gemeten krijgt een
   strenger antwoord dan de werkelijkheid, en dan meldt de meter een gat dat er
   niet is. Dat is precies wat een meter waardeloos maakt.

   `moetHeel` IS EEN BELOFTE EN GEEN WENS. Hij staat alleen op verhalen die
   vandaag GEMETEN heel blijven onder alle vijf de standen. Een vlaggetje
   uitdelen dat de bouw laat zakken is geen strengheid maar een kapotte keten --
   en een keten die altijd rood staat, wordt uitgezet. Waar de belofte moreel
   voor de hand ligt maar de meting hem niet haalt (medicatie, het kind), staat
   `moetHeel: false` MET de meting in `waarom`. Dat is een besluit dat zichtbaar
   openstaat, geen stilzwijgen.

   WAT DEZE METER MEET IS HET CONTRACT EN NIET HET VERKEER. `isolatie.besluit()`
   wordt in de HTTP-keten nergens afgedwongen: middleware/functieschakelaars.js
   kijkt alleen naar de HUIS-modus. De isolatiekolom hieronder is dus wat de laag
   BELOOFT (afgedwongen in kern/stuur/isolatiefilter.js en getoond in de
   cockpitproef), niet wat een draaiende server vandaag doet. Wie dat verwart,
   leest een vondst hier als een productiestoring. */

const { LID } = require('./verhalen-lid');
'use strict';

const IEDEREEN = [
  { id: 'inloggen', wie: 'iedereen', wat: 'binnenkomen', moetHeel: true,
    paden: ['/api/login', '/api/auth/login', '/api/logout'],
    waarom: 'wie niet kan inloggen, kan ook niets lezen; dan is "lezen loopt door" een zin zonder inhoud' },
  { id: 'inloggen-passkey', wie: 'iedereen', wat: 'binnenkomen met een passkey', moetHeel: true,
    paden: ['/api/webauthn/opties', '/api/webauthn/login'],
    waarom: 'BESLUIT VAN DE EIGENAAR, 2 september 2026. Dit stond op "werkt beperkt": /opties kwam ' +
      'er als bewezen lezer doorheen en /login niet, want die hing aan de functie `webauthn` in de ' +
      'bevroren categorie "Betalen & verificatie". Een halfopen voordeur is erger dan een dichte. ' +
      'De twee inlogpaden horen nu bij `tg-inlog` -- de voordeur -- en registreren en verwijderen ' +
      'blijven bij `webauthn` en dus bevroren: binnenkomen met een sleutel die je al had is geen ' +
      'voorrecht, een nieuwe sleutel aanmaken tijdens een incident wel.' },
  { id: 'wachtwoord-kwijt', wie: 'iedereen', wat: 'weer binnenkomen na een vergeten wachtwoord', moetHeel: true,
    paden: ['/api/auth/forgot', '/api/auth/reset'],
    waarom: 'een mens die zijn wachtwoord kwijt is tijdens een incident, is precies de mens die er ' +
      'weer bij moet kunnen' },
  { id: 'hulpdienst', wie: 'iedereen', wat: 'een hulpdienst bereiken', moetHeel: true,
    paden: ['/api/veiligheid/alarm', '/api/veiligheid/alarm/afsluiten'],
    waarom: 'een hulpdienst stilzetten om een incident in te dammen is nooit de goedkoopste keuze' },
  { id: 'storing-melden', wie: 'iedereen', wat: 'melden dat er iets stuk is', moetHeel: true,
    paden: ['/api/fout/client'],
    waarom: 'dit is het kanaal waarlangs wij HOREN dat er iets mis is' }
];



/* Het GEZINSPORTAAL staat in ./verhalen-gezin.js. Dat is geen kilobyte-knip: de
   Foundation-kant is een eigen deur met een eigen inlog (een gezinscode, geen
   ledentoken) en een eigen toon, en hij groeit met FOUNDATION.md mee in plaats
   van met de ledenapp. */
const { GEZIN } = require('./verhalen-gezin');

module.exports = { IEDEREEN, LID, GEZIN, MENSBAAN: [].concat(IEDEREEN, LID, GEZIN) };
