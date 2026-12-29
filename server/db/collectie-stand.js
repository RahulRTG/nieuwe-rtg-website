/* De stand van een vaste collectie (./collectie-vast.js): haar tekst, haar delen
   en waar elk deel in die tekst ophoudt. Van een nieuwe tekst wordt gezocht
   welke stukken letterlijk uit de vorige stand komen; de rest wordt ontleed. */
'use strict';
const TEKST = new WeakMap(); // gekeurd en diep bevroren deel -> zijn tekst

const vries = x => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.values(x).forEach(vries); Object.freeze(x); }
  return x;
};
const isDeel = x => x !== null && typeof x === 'object';
const tekstVan = x => (isDeel(x) && TEKST.get(x)) || JSON.stringify(x);
const kop = (stand, i) => stand.namen ? JSON.stringify(stand.namen[i]) + ':' : '';
const maakStand = (json, namen, delen, eind) => ({ json, namen, delen, eind });

/* Een deel in de voorraad is altijd een verse ontleding van zijn eigen tekst. */
function neemOp(x, tekst) {
  if (!isDeel(x) || TEKST.has(x)) return x;
  const vast = vries(JSON.parse(tekst));
  TEKST.set(vast, tekst);
  return vast;
}

/* Waar elk deel in stand.json ophoudt; een keer per stand geteld. */
function einden(stand) {
  if (!stand.eind) { let p = 0; stand.eind = stand.delen.map((x, i) => (p += 1 + kop(stand, i).length + tekstVan(x).length)); }
  return stand.eind;
}
/* Het grootste aantal tot n waarvoor `klopt` geldt; klopt het voor i, dan ook voor minder. */
function meeste(n, klopt) {
  let laag = 0, hoog = n;
  while (laag < hoog) { const m = (laag + hoog + 1) >> 1; if (klopt(m)) laag = m; else hoog = m - 1; }
  return laag;
}

/* Verdeel json in stukken: [van, tot) wijst delen van `oud` aan die er letterlijk
   staan, een tekst is nieuw. Zonder `sprong` is er hooguit een nieuw stuk. Met
   `sprong` mag een kaart er meer hebben: payIdem begint met zijn sleutelring en
   groeit achteraan, dus daar verandert altijd iets aan BEIDE kanten. Een sprong
   landt op de naam van het volgende oude deel. Staat die naam toevallig in een
   tekst, dan is het stuk ervoor geen geldige JSON; de aanroeper valt dan terug. */
function verdeel(oud, json, sprong) {
  const n = oud.delen.length, eind = einden(oud), start = i => i ? eind[i - 1] + 1 : 1, slot = json.length - 1;
  // hoeveel delen vanaf i staan er letterlijk op plek p (=== is een kale geheugenvergelijking)
  const loop = (i, p, max) => {
    const klopt = c => json.slice(p, p + eind[i + c - 1] - start(i)) === oud.json.slice(start(i), eind[i + c - 1]);
    let c = meeste(max, klopt);
    if (c) { const na = p + eind[i + c - 1] - start(i); if (json[na] !== ',' && na !== slot) c--; }
    return c;
  };
  const uit = [];
  let i = loop(0, 1, n), van = 1;
  if (i) { uit.push([0, i]); van = Math.min(eind[i - 1] + 1, slot); }
  const staart = c => oud.json.length - start(n - c); // lengte van de laatste c delen met slotteken
  let b = meeste(n - i, c => json.length - staart(c) > van && json.slice(-staart(c)) === oud.json.slice(-staart(c)));
  if (b && json[json.length - staart(b) - 1] !== ',') b--;
  const tot = b ? json.length - staart(b) - 1 : slot;
  for (let keer = 0; sprong && oud.namen && keer < 4 && i + 1 < n - b; keer++) {
    const q = json.indexOf(',' + kop(oud, i + 1), van - 1);
    if (q < 0 || q >= tot) break;
    const c = loop(i + 1, q + 1, n - b - i - 1);
    if (!c) break;
    if (q > van) uit.push(json.slice(van, q));
    uit.push([i + 1, i + 1 + c]);
    van = Math.min(q + 1 + eind[i + c] - start(i + 1) + 1, tot);
    i += 1 + c;
  }
  if (tot > van) uit.push(json.slice(van, tot));
  if (b) uit.push([n - b, n]);
  return uit;
}

/* Zet een stand samen uit [van, tot) van `oud` en verse { namen, delen, teksten }.
   Oude plekken schuiven mee en worden niet hergeteld. */
function stel(oud, json, kaart, stukken) {
  const namen = kaart ? [] : null, delen = [], eind = [];
  let p = 0;
  for (const s of stukken) {
    if (Array.isArray(s)) {
      const eo = einden(oud), schuif = p - (s[0] ? eo[s[0] - 1] : 0);
      for (let i = s[0]; i < s[1]; i++) { delen.push(oud.delen[i]); if (kaart) namen.push(oud.namen[i]); eind.push(eo[i] + schuif); }
      p = eind.length ? eind[eind.length - 1] : 0;
    } else s.delen.forEach((x, i) => {
      delen.push(neemOp(x, s.teksten[i]));
      if (kaart) namen.push(s.namen[i]);
      eind.push(p += 1 + (kaart ? JSON.stringify(s.namen[i]).length + 1 : 0) + s.teksten[i].length);
    });
  }
  return maakStand(json, namen, delen, eind);
}

module.exports = { TEKST, isDeel, vries, tekstVan, maakStand, einden, verdeel, stel };
