/* RTG School, leerlijn rekenen: de vaste rijtjes waaruit ../leerstof-gen-wiskunde.js
   en ../leerstof-gen-toepassen.js kiezen. [vraag, goed, twee foute] */
const LICHAMEN = [
  ['kubus', { vlakken: 6, ribben: 12, hoekpunten: 8 }], ['balk', { vlakken: 6, ribben: 12, hoekpunten: 8 }],
  ['piramide met een vierkant als bodem', { vlakken: 5, ribben: 8, hoekpunten: 5 }], ['piramide met een driehoek als bodem', { vlakken: 4, ribben: 6, hoekpunten: 4 }]];
const METEN = [
  ['hoe lang een klaslokaal is', 'met een rolmaat', ['met een maatbeker', 'met een thermometer']],
  ['hoeveel water er in een vaas past', 'met een maatbeker', ['met een liniaal', 'met een stopwatch']],
  ['hoe lang je over een rondje rennen doet', 'met een stopwatch', ['met een weegschaal', 'met een kalender']],
  ['of iemand koorts heeft', 'met een thermometer', ['met een weegschaal', 'met een rolmaat']],
  ['hoe lang een paperclip is', 'met een liniaal', ['met een rolmaat van 50 meter', 'met een maatbeker']],
  ['hoeveel meel je in een beslag doet', 'met een keukenweegschaal', ['met een weegschaal voor mensen', 'met een liniaal']]];
const MATEN = [
  ['de hoogte van een deur', '2 meter', ['20 cm', '20 meter']], ['een pak melk', '1 liter', ['1 ml', '100 liter']],
  ['het gewicht van een appel', '150 gram', ['15 kilo', '1 gram']], ['de lengte van een potlood', '15 cm', ['15 mm', '150 cm']],
  ['het gewicht van een fiets', '15 kilo', ['150 gram', '1500 kilo']], ['de temperatuur in een warm klaslokaal', '22 graden', ['2 graden', '60 graden']]];
const VRAGERS = [
  ['wat de hele school het liefst eet', 'aan kinderen uit alle groepen', ['alleen aan je vrienden', 'alleen aan groep 8']],
  ['of mensen in de wijk tevreden zijn', 'aan mensen in allerlei straten', ['alleen aan je buren', 'alleen aan mensen op het voetbalveld']],
  ['hoeveel kinderen een huisdier hebben', 'aan een grote groep door elkaar', ['alleen in de dierenwinkel', 'aan een kind']],
  ['welke sport het populairst is', 'aan kinderen met en zonder sportclub', ['alleen bij de zwemclub', 'alleen aan de trainer']]];
const KIJK = [
  ['Je loopt naar een raam toe. Hoeveel zie je dan van buiten?', 'meer'], ['Je loopt achteruit van een raam weg. Hoeveel zie je dan van buiten?', 'minder'],
  ['Een hoge toren staat achter een muur. Hoeveel zie je van de toren als je naar de muur toe loopt?', 'minder'],
  ['Een hoge toren staat achter een muur. Hoeveel zie je van de toren als je van de muur weg loopt?', 'meer']];

module.exports = { LICHAMEN, METEN, MATEN, VRAGERS, KIJK };
