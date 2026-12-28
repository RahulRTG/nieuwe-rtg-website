/* VASTE COLLECTIES: `vastelijst` en `vastekaart` in ./collectie-contract.js.

   Een factuur boeken voegt een regel toe, maar de collectiepoort ontleedde,
   keurde en serialiseerde daarvoor elke bestaande factuur en elke zaak: 428 ms
   synchroon bij 20.000 facturen, 114 op main (28 december 2026).

   De bewerker krijgt hier een losse lijst of kaart waarvan de BESTAANDE delen
   diep bevroren zijn. Toevoegen, vervangen en weglaten mag; een bestaand deel
   wijzigen gooit in strict code, en dan rolt de transactie terug. Een deel dat
   na afloop hetzelfde object is, is dus letterlijk zijn tekst: alleen nieuwe
   delen worden gekeurd en geserialiseerd.

   De bak hieronder is een voorraad en geen waarheid. Elke lezing vergelijkt
   haar met de tekst uit de database, onder hetzelfde slot; wat afwijkt wordt
   opnieuw ontleed en gekeurd. Een teruggerolde stand kan er dus in staan zonder
   ooit als bron te gelden. */
'use strict';
const { serialiseerVoorOpslag, laatste, isBewaakt } = require('./mutatietracker');
const TEKST = new WeakMap(); // gekeurd en diep bevroren deel -> zijn tekst
const bak = new Map();       // soort:naam -> laatste stand

const vries = x => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.values(x).forEach(vries); Object.freeze(x); }
  return x;
};
const isDeel = x => x !== null && typeof x === 'object';
const tekstVan = x => (isDeel(x) && TEKST.get(x)) || JSON.stringify(x);
const kop = (stand, i) => stand.namen ? JSON.stringify(stand.namen[i]) + ':' : '';
const maakStand = (json, namen, delen) => ({ json, namen, delen });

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

/* Ontleed json, altijd een uitkomst van JSON.stringify in dit proces (zie de
   twee aanroepers); een kapotte rij valt al eerder af. Wat aan het begin en het
   eind letterlijk de vorige stand is, komt daaruit; alleen het midden wordt ontleed en gekeurd. Elk stuk is op
   zichzelf geldige JSON, dus de samenstelling heeft maar een lezing. Geeft null
   als de tekst niet de canonieke tekst van haar inhoud is. */
function open(contract, k, json) {
  const lijst = contract.soort(k) === 'lijst', naam = contract.invoer[k] + ':' + k, oud = bak.get(naam);
  if (oud && oud.json === json) return oud;
  const [begin, eind] = lijst ? '[]' : '{}';
  if (json[0] !== begin || json.at(-1) !== eind) return null;
  let van = 1, tot = json.length - 1, a = 0, b = 0;
  if (oud) {
    const n = oud.delen.length, eind = einden(oud), start = i => i ? eind[i - 1] + 1 : 1;
    a = meeste(n, i => json.slice(0, eind[i - 1]) === oud.json.slice(0, eind[i - 1])); // === is een kale geheugenvergelijking
    if (a && json[eind[a - 1]] !== ',' && eind[a - 1] !== tot) a--;
    if (a) van = Math.min(eind[a - 1] + 1, tot);
    const staart = i => oud.json.length - start(n - i); // lengte van de laatste i delen met slotteken
    b = meeste(n - a, i => json.length - staart(i) > van && json.slice(-staart(i)) === oud.json.slice(-staart(i)));
    if (b && json[json.length - staart(b) - 1] !== ',') b--;
    if (b) tot = json.length - staart(b) - 1;
  }
  const midden = json.slice(van, tot);
  const vers = JSON.parse(begin + midden + eind);
  contract.controleer(k, vers);
  const versNamen = lijst ? null : Object.keys(vers), versDelen = Object.values(vers);
  const teksten = versDelen.map(x => JSON.stringify(x));
  if (teksten.map((s, i) => (lijst ? '' : JSON.stringify(versNamen[i]) + ':') + s).join(',') !== midden) return null;
  const n = oud ? oud.delen.length : 0;
  const rond = (vorig, nieuw) => a || b ? [...vorig.slice(0, a), ...nieuw, ...vorig.slice(n - b)] : nieuw;
  const namen = lijst ? null : rond(oud ? oud.namen : [], versNamen);
  if (namen && new Set(namen).size !== namen.length) return null;
  const stand = maakStand(json, namen, rond(oud ? oud.delen : [], versDelen.map((x, i) => neemOp(x, teksten[i]))));
  bak.set(naam, stand);
  return stand;
}

function werkkopie(stand) {
  if (!stand.namen) return stand.delen.slice();
  const uit = {};
  stand.namen.forEach((s, i) => { uit[s] = stand.delen[i]; });
  return uit;
}

/* Het exacte begin: rij, cache en levende stand zijn dezelfde tekst. Alles
   anders loopt het gewone samenvoegpad en komt bij verstevig() weer terug. De
   bewerker leest hier uitsluitend de databasestand. Waar: waarde en stand staan klaar. */
function begin({ contract, k, dataNu, laatsteJson, waarden, standen }, stand) {
  const jsonVoor = stand.jsonVoor;
  if (!contract.isVast?.(k) || laatsteJson.get(k) !== jsonVoor || dataNu[k] == null ||
      serialiseerVoorOpslag(dataNu[k]) !== jsonVoor) return false;
  const vast = open(contract, k, jsonVoor);
  if (!vast) return false;
  waarden[k] = werkkopie(vast);
  standen.push({ k, ...stand, vast, publicatieBasisJson: jsonVoor, versieNa: null,
    sinds: isBewaakt(dataNu) ? { nummer: laatste(k), waarde: dataNu[k] } : null });
  return true;
}
/* Na de gewone samenvoeging: dezelfde bevroren delen voor de bewerker. */
function verstevig(contract, k, waarden) {
  if (!contract.isVast?.(k)) return null;
  const stand = open(contract, k, JSON.stringify(waarden[k]));
  if (stand) waarden[k] = werkkopie(stand);
  else Object.values(waarden[k]).forEach(vries);
  return stand;
}

/* Na de bewerker en NA contract.controleerMap: de tekst van de uitkomst. Onwaar
   voor een gewone collectie. */
function sluit(contract, s, waarde) {
  if (!s.vast) return false;
  const namen = Array.isArray(waarde) ? null : Object.keys(waarde), delen = Object.values(waarde);
  const teksten = delen.map(tekstVan);
  const [begin, eind] = namen ? '{}' : '[]';
  const json = begin + teksten.map((s, i) => namen ? JSON.stringify(namen[i]) + ':' + s : s).join(',') + eind;
  const stand = maakStand(json, namen, delen.map((x, i) => neemOp(x, teksten[i])));
  bak.set(contract.invoer[s.k] + ':' + s.k, stand);
  s.vastNa = stand; s.jsonNa = json;
  return true;
}

/* De nieuwe levende waarde terwijl de levende stand nog letterlijk de basis is:
   ongewijzigde delen houden hun eigen, gewone object. Bevroren delen komen
   nooit in db.data terecht. Begon de bewerker NIET vanaf die basis (een ander
   proces schreef, of er lag lokaal werk), dan wijzen de plekken in `voor` naar
   iets anders en komt de waarde vers uit de tekst. */
function levend({ vast: voor, vastNa: na, publicatieBasisJson }, live) {
  if (voor.json !== publicatieBasisJson) return JSON.parse(na.json);
  const plek = new Map(voor.delen.map((x, i) => [x, i]));
  const vers = x => isDeel(x) ? JSON.parse(TEKST.get(x)) : x;
  const oud = Object.values(live), gebruikt = new Set();
  const delen = na.delen.map(x => {
    const i = isDeel(x) ? plek.get(x) : undefined;
    if (i === undefined || gebruikt.has(i)) return vers(x);
    gebruikt.add(i); return oud[i];
  });
  return na.namen ? werkkopie(maakStand('', na.namen, delen)) : delen;
}

/* Is de levende stand sinds begin() aantoonbaar niet geschreven? Alleen voor de
   SQLite-poort: daar zit geen await tussen begin en publicatie, en elke schrijf
   via db.data verhoogt het nummer. Dan is een tweede serialisatie overbodig. */
const ongemoeid = (s, live) => !!s.sinds && s.sinds.waarde === live && laatste(s.k) === s.sinds.nummer;

module.exports = { begin, ongemoeid, verstevig, werkkopie, sluit, levend, isGekeurd: x => TEKST.has(x) };
