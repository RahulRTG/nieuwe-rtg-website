/* De Foundation-domeinschakelaars: kantoor, bescherming, onderzoek en leren.
   Eigen doelgroep- en nooddeurregels, met behoud van de catalogusvolgorde. */
'use strict';
module.exports = ({ ALLE, LEDEN_GAST }) => [
  { id: 'dom-rtfkantoor', categorie: 'RTFoundation', naam: 'Het RTF-kantoor', standaard: true, doelgroepen: ['foundation'],
    uitleg: 'Het eigen kantoor van de stichting: kamers, clubs en het onderzoekslab.', paden: ['/api/rtfkantoor'] },
  { id: 'dom-rtfos', categorie: 'RTFoundation', naam: 'Foundation OS', standaard: true, doelgroepen: ['foundation'],
    uitleg: 'Steden, partnerstichtingen, projecten, vrijwilligers, geld, hulpvragen en verantwoording.', paden: ['/api/rtfos'] },
  /* DE VOORDEUR VAN DE BESCHERMZAAK STAAT APART VAN 'dom-rtfos', en dat is geen
     ordening maar een besluit dat zichtbaar hoort te zijn. Achter deze vier
     routes begint een mens ZELF een zaak over geweld of uitbuiting: zonder
     account, zonder BSN, zonder adres. Hij hoort in de kast omdat een deur die
     niemand in de boardroom ziet, ook niet per stad open of dicht kan -- en dat
     is precies hoe hij bedoeld is: alleen open waar een stad de zaak kan
     oppakken.

     WIE HEM UITZET, ZET EEN HULPDEUR DICHT. Dat mag een besluit zijn, maar het
     hoort er een te zijn die iemand met naam neemt. Vandaar deze uitleg en niet
     alleen een regel. */
  { id: 'dom-beschermdeur', categorie: 'RTFoundation', naam: 'Voordeur beschermzaak (zonder account)', standaard: true, doelgroepen: ['foundation'],
    uitleg: 'De eigen ingang naar hulp bij geweld en uitbuiting: eerst "ben je nu veilig", dan pas de rest, en een code ' +
      'die de mens zelf weer kan intrekken. Zonder inlog, want wie hier aanklopt heeft vaak geen account. Uitzetten sluit ' +
      'die deur; de wegwijzer toont dan dat er geen plaats is die dit oppakt.',
    paden: ['/api/bescherming/deur'] },
  { id: 'dom-lab', categorie: 'RTFoundation', naam: 'Het Onderzoekslab', standaard: true, doelgroepen: ['foundation'],
    uitleg: 'Projecten, fases, bevindingen en de kennisbank van het lab.', paden: ['/api/lab'] },
  /* Het Living Lab staat als TWEE schakelaars in de kast, en dat is met opzet.
     De kantoorkant en de bewonerskant zijn hier echt verschillende deuren: de
     eerste zit achter de kantoorinlog, de tweede staat open op een labpas of
     helemaal zonder code. Een lab dat zijn publieke kant even wil sluiten (een
     gemeente die eerst het beleid rond wil hebben, een stad waar het nog niet
     loopt) moet dat kunnen doen zonder het onderzoek zelf plat te leggen --
     en omgekeerd. Eén schakelaar over allebei had die keuze onmogelijk gemaakt. */
  { id: 'dom-livinglab', categorie: 'RTFoundation', naam: 'Het RTF Living Lab', standaard: true, doelgroepen: ['foundation'],
    uitleg: 'De onderzoekscyclus, de ethieklaag, de bewijsmotor, de apparatuur en de pijplijn naar verandering.',
    paden: ['/api/lab2'] },
  { id: 'dom-livinglab-bewoner', categorie: 'RTFoundation', naam: 'Living Lab: de bewonerskant', standaard: true, doelgroepen: ALLE,
    uitleg: 'Meedoen met een labpas, een onderzoeksvraag aandragen, stemmen en het labpaspoort.',
    paden: ['/api/lab2/bewoner', '/api/lab2/mijn'] },
  /* dom-labfonds en dom-samen staan in ./cat-domeinen5.js: ze kregen er een
     gezinsdeur bij en dit bestand zat aan de bandbreedte van keuringsregel 13. */
  { id: 'dom-les', categorie: 'RTFoundation', naam: 'Klaslokaal (lesmaker)', standaard: true, doelgroepen: ['foundation'],
    uitleg: 'De live les: klascode, vragen en antwoorden.', paden: ['/api/les'] },
  { id: 'dom-leerstof', categorie: 'RTFoundation', naam: 'Leerstof', standaard: true, doelgroepen: LEDEN_GAST,
    uitleg: 'Het lesmateriaal achter het onderwijs.', paden: ['/api/leerstof'] },
  { id: 'dom-onderwijs', categorie: 'RTFoundation', naam: 'Onderwijs (paspoort en ladder)', standaard: true, doelgroepen: LEDEN_GAST,
    uitleg: 'Inschrijven, het leerpaspoort en de leerladder.', paden: ['/api/onderwijs'] },

];
