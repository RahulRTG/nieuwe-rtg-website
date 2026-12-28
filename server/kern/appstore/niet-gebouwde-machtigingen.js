/* Afwijzingsgronden voor niet uitgevoerde appmachtigingen. Dit is geen
   capabilitycatalogus: deze namen verlenen geen recht en blijven geweigerd. */
'use strict';
const NIET_GEBOUWD = {
  __proto__: null,
  'betalen': 'Een app van derden kan geen betaling starten. Geld verlaat het huis nooit vanzelf (GELD.md par. 3), en er is nog geen weg waarlangs een lid een betaling van een derde bevestigt in RTG Pay.',
  'agenda': 'Er is geen leesweg naar de agenda die een codenaam niet terugvoert op een mens: een afspraaktitel bevat namen. Wel te bouwen, nog niet gebouwd.',
  'bestanden': 'De bestandenlaag kent delen per persoon en per zaak, niet per app. Een vierde deelmodel erbij zou de vraag "wie mag hierbij" op twee plekken beantwoordbaar maken (LAT-regel 4).',
  'locatie': 'De locatie van een lid is de gevoeligste waarde in dit huis. Zolang er geen intrekbare, zichtbare en tijdgebonden vorm van staat, komt er geen ruwe vorm van.',
  'contacten': 'Het adresboek van een lid is dat van andere mensen. Die hebben deze app niet geinstalleerd en niets verleend.',
  'push': 'Push onderbreekt. Een derde krijgt geen kanaal dat een telefoon laat trillen; bericht.klaarzetten legt het bericht neer en het lid haalt het op.'
};
module.exports = { NIET_GEBOUWD };
