/* DE KAART VAN DE VERMOGENS -- wat dit huis KAN, en wat waarvan afhangt.

   HET VERSCHIL MET DE PULS. ./puls.js kijkt naar de GEGEVENS: hoeveel objecten,
   wat staat open, waar verloopt een termijn. Dat is niet dezelfde vraag als
   "doet betalen het?". Een domein kan brandschoon zijn terwijl de dienst eronder
   plat ligt, en andersom.

   DEZE KAART IS DE ENIGE NIEUWE GEGEVENS IN DEZE LAAG: hij GROEPEERT en MEET
   NIET. Elk getal dat ./gezondheid.js toont, komt uit een laag die er al was.
   Een kaart die zelf telt, zegt op een dag iets anders dan het scherm waar hij
   over gaat -- dezelfde reden die in ./alarm.js staat.

   DE GROEPERING GAAT PER CATEGORIE, NIET PER FUNCTIE-ID. Er zijn 191
   schakelaars; een kaart die ze stuk voor stuk noemt, loopt binnen een maand
   achter en controleert dan precies de nieuwe niet. Per categorie VEROUDERT
   niet: een nieuwe schakelaar landt vanzelf goed. Dat elke categorie ergens
   valt, wordt onderaan afgedwongen -- eentje die nergens valt, verdwijnt stil,
   en dan staat er groen omdat er niets staat.

   HET FUNDAMENT DRAAGT DE REST. `bereikbaar` en `binnenkomen` hebben geen
   categorie: het zijn geen functies maar voorwaarden. Wie ze weghaalt, houdt een
   kaart over waarop alles groen staat terwijl de voordeur dicht zit. */
'use strict';
const { VERMOGENS } = require('./vermogenscatalogus');

const { CATEGORIEEN } = require('../../functies/register');

/* `bronnen` zegt welke bestaande laag over dit vermogen iets mag zeggen; de
   motor weigert te oordelen als ze allemaal zwijgen. `proefHoudbaarUren` is hoe
   lang een gedraaide proef nog iets betekent -- daarna is het vervallen bewijs,
   en vervallen bewijs is geen bewijs. `alarmen` KOPPELT een alarm uit ./alarm.js
   aan het vermogen waar het over gaat; het oordeel blijft van het alarm. Een
   alarm dat hier bij niemand hangt, verdwijnt niet: ./gezondheid.js meldt het
   als "buiten de kaart" -- een alarm dat afgaat terwijl de kaart groen staat, is
   precies het geval waarvoor de kaart bestaat. */


const OP_ID = { __proto__: null, ...Object.fromEntries(VERMOGENS.map(v => [v.id, v])) };

/* De fail-fasts. Ze falen bij het OPSTARTEN en niet bij het tekenen: een kaart
   die pas op het scherm blijkt te rammelen, heeft iemand al gerustgesteld. */

/* 1. Leunen op iets dat niet bestaat, laat de doorwerking stil een tak overslaan. */
for (const v of VERMOGENS) for (const op of v.leuntOp)
  if (!OP_ID[op]) throw new Error('vermogens: "' + v.id + '" leunt op onbekend vermogen "' + op + '"');

/* 2. Een kring laat de doorwerking eeuwig lopen. */
{
  const staat = {};
  const loop = (id, pad) => {
    if (staat[id] === 'klaar') return;
    if (staat[id] === 'bezig') throw new Error('vermogens: kring in leuntOp: ' + pad.concat(id).join(' -> '));
    staat[id] = 'bezig';
    for (const o of OP_ID[id].leuntOp) loop(o, pad.concat(id));
    staat[id] = 'klaar';
  };
  for (const v of VERMOGENS) loop(v.id, []);
}

/* 3. Elke categorie valt in precies EEN vermogen. Nergens: die schakelaars
      verdwijnen van de kaart en er staat groen omdat er niets staat. Twee keer:
      dezelfde verzoeken worden dubbel geteld en elk cijfer erboven is onjuist. */
{
  const gezien = new Map();
  for (const v of VERMOGENS) for (const c of v.categorieen) {
    if (gezien.has(c)) throw new Error('vermogens: categorie "' + c + '" valt in twee vermogens (' +
      gezien.get(c) + ' en ' + v.id + '): elk verzoek erin wordt dan dubbel geteld');
    gezien.set(c, v.id);
  }
  const kwijt = CATEGORIEEN.filter(c => !gezien.has(c));
  if (kwijt.length) throw new Error('vermogens: categorie(en) zonder vermogen: ' + kwijt.join(', ') +
    ' -- zet ze hier neer, anders vallen die functies van de gezondheidskaart');
  const vreemd = [...gezien.keys()].filter(c => !CATEGORIEEN.includes(c));
  if (vreemd.length) throw new Error('vermogens: onbekende categorie(en): ' + vreemd.join(', '));
}

/* 4. Twee vermogens die hetzelfde alarm claimen, tellen dezelfde storing dubbel. */
{
  const gezien = new Map();
  for (const v of VERMOGENS) for (const a of (v.alarmen || [])) {
    if (gezien.has(a)) throw new Error('vermogens: alarm "' + a + '" hangt aan twee vermogens (' +
      gezien.get(a) + ' en ' + v.id + ')');
    gezien.set(a, v.id);
  }
}

/* Alles waar dit vermogen op leunt, ook twee stappen verderop. De doorwerking
   heeft de VOLLE keten nodig: een kassa die niet werkt omdat de voordeur dicht
   zit, hoort dat te lezen en niet "geen bekende oorzaak". */
function ketenVan(id) {
  const uit = [], zien = new Set();
  const loop = (x) => {
    for (const op of (OP_ID[x] ? OP_ID[x].leuntOp : [])) {
      if (zien.has(op)) continue;
      zien.add(op); uit.push(op); loop(op);
    }
  };
  loop(id);
  return uit;
}

/* Bij welk vermogen hoort dit alarm? Null is een uitslag, geen fout. */
function vermogenVanAlarm(alarmId) {
  const v = VERMOGENS.find(x => (x.alarmen || []).includes(alarmId));
  return v ? v.id : null;
}

module.exports = { VERMOGENS, OP_ID, ketenVan, vermogenVanAlarm };
