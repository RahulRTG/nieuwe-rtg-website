/* WAT KOMT ER VAN EEN KAARTJE TERUG? Een voorwaarde is een percentage. Na een ruil
   zit er verschillend geld in een kaartje; dan is het een lijst van [aandeel,
   percentage]. Null is onbekend, en dat heet nooit stilletjes "terug".

   ELKE EURO HOUDT ZIJN VOORWAARDE. Wie een kaartje zonder terugbetaling ruilt, maakt
   er geen geld van: voor dat bedrag blijft de strengste van de oude en de nieuwe
   vlucht gelden. Wat wel terugkwam blijft terugkomen, en wat de reiziger nu
   bijbetaalt krijgt de voorwaarde van de nieuwe vlucht.

   HET GELD BLIJFT BIJ ZIJN KAARTJE. Wie twee losse vluchten een dag verschuift,
   verliest zo niet bij elke ruil een stuk van wat terugkwam. Eerst telt hetzelfde
   traject bij dezelfde airline, dan hetzelfde traject, dan dezelfde airline. Wat dan
   nog geen plek heeft, landt waar plaats is. Steeds geldt: streng op streng.

   WAT ERUIT GAAT ONTHOUDEN WE (`eruit`). Wordt de reis goedkoper, dan gaat het
   soepelste geld van een kaartje het eerst. Of het strengere geld dat ook wegging
   echt terugkwam, weten we niet. Betaalt de reiziger later weer bij, dan is voor dat
   bedrag dus niet bekend welke voorwaarde geldt: de oude, of die van het nieuwe
   kaartje. Anders maakt heen en weer ruilen van niets iets. */
'use strict';

const V = require('./verbinding');

const lagen = d => (Array.isArray(d) ? d : [[1, d]]);
const eigenVan = x => ((x.v.verkoop || {}).terugDeel == null ? null : x.v.verkoop.terugDeel);
const voorwaarde = (deel, x, i) => (deel.terugDeel && deel.terugDeel[i] !== undefined ? deel.terugDeel[i] : eigenVan(x));
/* De strengste van twee: niets terug wint altijd, daarna onbekend. */
const strengste = (a, b) => (a === 0 || b === 0 ? 0 : a == null || b == null ? null : Math.min(a, b));
const rang = d => (d === 0 ? -1 : d == null ? 0 : d);
const som = geld => geld.reduce((n, x) => n + x[0], 0);

/* Wat komt er van een kaartje terug? Zeker is wat zijn voorwaarde geeft, en alles
   als de airline zelf schrapte. Een voorwaarde geldt tot het vertrek. Daarna, en
   voor de rest van een gedekt kaartje, moet de airline het zeggen. */
function waarde(deel, x, i, dek) {
  const p = deel.prijzen[i], weg = V.weg(x); let terug = 0, open = 0;
  for (const [aandeel, d] of lagen(voorwaarde(deel, x, i))) { if (d == null || (d > 0 && weg)) open += aandeel; else terug += aandeel * d / 100; }
  const zeker = dek && dek.geschrapt ? p : Math.round(p * terug), onbekend = dek ? p - zeker : Math.min(p - zeker, Math.round(p * open));
  return { zeker, onbekend, kwijt: p - zeker - onbekend };
}

/* Geld als lijst van [bedrag, percentage, kaartje waar het in zat], het strengste
   voorop. Aandelen zijn breuken: een miljoenste cent is niets meer. */
const KLEIN = 1e-6;
const strengEerst = geld => geld.flatMap(([bedrag, d, wie]) => lagen(d).map(([aandeel, p]) => [bedrag * aandeel, p, wie])).filter(x => x[0] > KLEIN).sort((a, b) => rang(a[1]) - rang(b[1]));
/* Pak een bedrag uit de pot, van voren af aan, uit de lagen die mogen. */
function neem(pot, bedrag, mag) {
  const uit = [];
  for (const laag of pot) {
    const nu = !mag || mag(laag[2]) ? Math.min(laag[0], bedrag) : 0;
    if (nu > KLEIN) { uit.push([nu, laag[1], laag[2]]); laag[0] -= nu; bedrag -= nu; }
  }
  return uit;
}
/* De voorwaarde van een vlucht, uit het geld dat erin zit. Koos de airline de
   vlucht, dan is er geen `eigen` en verandert er voor het lid niets. */
const WEER = { weer: true };
function meng(geld, eigen) {
  const per = new Map();
  for (const [bedrag, p, wie] of geld) {
    const s = eigen === undefined ? p : strengste(p, eigen), d = wie === WEER && s !== eigen ? null : s;
    per.set(d, (per.get(d) || 0) + bedrag);
  }
  return per.size > 1 ? [...per].map(([p, bedrag]) => [bedrag / som(geld), p]) : per.size ? [...per.keys()][0] : eigen === undefined ? null : eigen;
}

/* Waar landt het geld? `door` zijn de vluchten die de airline in de plaats geeft, met
   het geld van wat zij vervangt (`vast`). `eigen` koos de reiziger zelf, met wat hij al
   betaalde (`los`) en wat er nu bijkomt (`vers`). Is er maar een van de twee, dan
   landt alles daar. `op` zegt hoeveel er op elke vlucht komt. */
const ZELFDE = [['van', 'naar', 'airline'], ['van', 'naar'], ['airline']];
function land({ door, eigen, vast, los, vers, op, eruit }) {
  const eerder = (eruit || []).map(x => x.slice()), weer = neem(eerder, vers).map(([bedrag, p]) => [bedrag, p, WEER]), per = new Map(), alles = vast.concat(los);
  const leg = (vluchten, geld, wat) => {
    const pot = vluchten.length ? strengEerst(geld) : [], zit = new Map(vluchten.map(x => [x.id, []]));
    const vul = (x, mag) => zit.get(x.id).push(...neem(pot, op.get(x.id) - som(zit.get(x.id)), mag));
    const streng = vluchten.slice().sort((a, b) => rang(wat(a)) - rang(wat(b)));   // het strengste geld ligt vooraan, dus in elke ronde ook de strengste vlucht
    for (const velden of ZELFDE) for (const x of streng) vul(x, was => !!was && velden.every(k => x[k] && V.norm(x[k]) === V.norm(was[k])));
    for (const x of streng) vul(x);
    for (const x of vluchten) per.set(x.id, meng(zit.get(x.id), wat(x)));
    return pot;
  };
  const over = leg(door, eigen.length ? vast : alles, () => undefined)
    .concat(leg(eigen, (door.length ? los : alles).concat(weer, [[vers - som(weer), 100]]), eigenVan));
  return { per, eruit: strengEerst(eerder.concat(over.filter(x => x[1] !== 100))).map(x => x.slice(0, 2)) };
}

module.exports = { voorwaarde, waarde, land, som };
