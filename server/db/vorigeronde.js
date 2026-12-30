/* WAT EEN VERZOEK DE VORIGE KEER LAS EN SCHREEF (alleen op PostgreSQL; hoort bij ./volgorde.js).

   Een verzoek dat botst loopt nog een keer (./herkans.js). Dan leest het wat een ander net vastlegde, en de opslag ziet
   geen botsing meer. Zet het daar blind zijn eigen tekst overheen, dan is de keuze van die ander weg zonder dat iemand
   het weet. Besluit van de eigenaar (30 december 2026): wijzigen twee mensen tegelijk hetzelfde veld, dan krijgt de
   tweede "laad opnieuw". Om dat te zien blijft hier per collectie staan wat de vorige ronde las en schreef;
   ./overschrijft.js vergelijkt.

   ALLEEN ERBIJ GEZET, DAN VALT ER NIETS TE VERDRINGEN. Een bon, een factuur of een bericht erbij laat alles staan wat er
   stond. Dat zijn ook de grootste lijsten. Van zo'n wijziging blijft alleen dat feit bewaard, niet de lijst.

   MET EEN GRENS. De rest kan groot zijn en er kunnen veel verzoeken wachten. Is de ruimte op, dan komt er geen nieuwe
   ronde: zonder vergelijking is het nee, en de klant krijgt het antwoord van de botsing. */
'use strict';

const overschrijft = require('./overschrijft');

const MAX_TEKENS = 128 * 1024 * 1024;
let vol = 0;
const tekst = v => (typeof v === 'string' ? v : '');

/* Staat alles wat er stond er nog letterlijk, met alleen iets erachter of ervoor? */
function alleenErbij(w) {
  const was = tekst(w.basisJson), is = tekst(w.waardeJson);
  if (was.length < 2 || was[0] !== '[' || is[0] !== '[' || is.length <= was.length) return false;
  return was === '[]' || is.startsWith(was.slice(0, -1) + ',') || is.endsWith(',' + was.slice(1));
}

/* Geeft de bewaarde ronde, of null als er geen plek meer is. */
function bewaar(wijzigingen, max = MAX_TEKENS) {
  const per = new Map();
  let maat = 0;
  for (const w of wijzigingen) {
    if (alleenErbij(w)) { per.set(w.sleutel, null); continue; }
    per.set(w.sleutel, { basisJson: w.basisJson, waardeJson: w.waardeJson });
    maat += tekst(w.basisJson).length + tekst(w.waardeJson).length;
  }
  if (vol + maat > max) return null;
  vol += maat;
  return { per, maat };
}
function laatGaan(v) { if (v) { vol -= v.maat; v.maat = 0; v.per.clear(); } }

/* Zet deze wijziging een keuze van de vorige ronde over iets nieuwers heen? Een collectie die er toen niet bij was,
   las wat er nu staat. */
function verdringt(v, w) {
  const was = v.per.get(w.sleutel);
  return !!was && was.basisJson !== w.basisJson && !alleenErbij(w) && overschrijft(was, w);
}

module.exports = { bewaar, laatGaan, verdringt, alleenErbij, bezet: () => vol, MAX_TEKENS };
