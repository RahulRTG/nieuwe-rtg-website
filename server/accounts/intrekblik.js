/* Eén blik per beurt op de intreklijst, voor de sid van een sessie.

   Een verzoek passeert een handvol poorten (isolatie, functiebeleid, beleidsmotor,
   de inlogpoort) en elke poort vraagt vers of de sessie nog mag. Meestal gebeurt
   dat in dezelfde ononderbroken beurt van de lus, en dan was het vijf keer
   dezelfde databasevraag met vijf keer dezelfde handtekeningen: samen ruim 5%
   van alle rekentijd onder druk.

   Het antwoord geldt daarom hooguit tot het einde van die beurt. Na elke `await`
   die op iets buiten het proces wacht, wordt opnieuw gelezen, want juist daar kan
   een sessie zijn gesloten. Een intrekking door dit proces wist de blik meteen
   (./intrekking-opslag.js, de enige schrijver). Binnen een accounttransactie
   geldt de blik niet: die leest haar eigen werkkopie. Een fout wordt nooit
   onthouden. */
'use strict';
const S = require('./state');
const kluis = require('./kluis');
const { vingerVanToken } = require('../kern/intreksignaal');

const MAX = 5000;
let blik = null, namen = new Map(), geheim = null;

/* De twee sleutels van een sid in de tabel. Puur rekenwerk op sid en geheim; de
   sid is zelf geen geheim. */
function sleutels(sid) {
  if (geheim !== S.SECRET || namen.size >= MAX) { namen = new Map(); geheim = S.SECRET; }
  let r = namen.get(sid);
  if (!r) { r = [vingerVanToken('sessie:' + sid), kluis.sign('sessie:' + sid)]; namen.set(sid, r); }
  return r;
}

function lees(sid) {
  const r = S.zin('SELECT MAX(verloopt) AS verloopt FROM ingetrokken_tokens WHERE hash IN (?, ?)').get(...sleutels(sid));
  return Number(r && r.verloopt) || 0;
}

const wis = () => { blik = null; };

/* Tot wanneer deze sid is ingetrokken; 0 als hij niet op de lijst staat. */
function ingetrokkenTot(sid) {
  const db = S.huidigeDb();
  if (db !== S.db) return lees(sid);
  if (!blik || blik.db !== db) { blik = { db, tot: new Map() }; process.nextTick(wis); }
  let tot = blik.tot.get(sid);
  if (tot === undefined) { tot = lees(sid); blik.tot.set(sid, tot); }
  return tot;
}

module.exports = { ingetrokkenTot, wis };
