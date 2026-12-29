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
const { TEKST, isDeel, vries, tekstVan, maakStand, einden, verdeel, stel } = require('./collectie-stand');
const bak = new Map();       // soort:naam -> laatste stand

/* Ontleed json, altijd een uitkomst van JSON.stringify in dit proces (zie de
   twee aanroepers); een kapotte rij valt al eerder af. Wat letterlijk in de
   vorige stand staat, komt daaruit; alleen de rest wordt ontleed en gekeurd.
   Elk stuk is op zichzelf geldige JSON, dus de samenstelling heeft maar een lezing. Geeft null
   als de tekst niet de canonieke tekst van haar inhoud is. */
function open(contract, k, json) {
  const lijst = contract.soort(k) === 'lijst', naam = contract.invoer[k] + ':' + k, oud = bak.get(naam);
  if (oud && oud.json === json) return oud;
  const [begin, eind] = lijst ? '[]' : '{}';
  if (json[0] !== begin || json.at(-1) !== eind) return null;
  const vers = stuk => {
    const x = JSON.parse(begin + stuk + eind);
    contract.controleer(k, x);
    const namen = lijst ? null : Object.keys(x), delen = Object.values(x), teksten = delen.map(d => JSON.stringify(d));
    return teksten.map((s, i) => (lijst ? '' : JSON.stringify(namen[i]) + ':') + s).join(',') === stuk ? { namen, delen, teksten } : null;
  };
  const lees = sprong => (oud ? verdeel(oud, json, sprong) : json.length > 2 ? [json.slice(1, -1)] : [])
    .map(s => typeof s === 'string' ? vers(s) : s);
  let stukken = null;
  if (oud && !lijst) try { stukken = lees(true); } catch (e) { /* zonder sprong valt hieronder het echte oordeel */ }
  if (!stukken || stukken.includes(null)) stukken = lees(false);
  if (stukken.includes(null)) return null;
  const stand = stel(oud, json, !lijst, stukken);
  if (stand.namen && new Set(stand.namen).size !== stand.namen.length) return null;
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
  /* Hetzelfde bevroren object (of dezelfde kale waarde) op dezelfde plek is
     dezelfde tekst: alleen wat daartussen ligt wordt opnieuw geschreven. */
  const oud = s.vast, m = oud.delen.length, n = delen.length, kort = Math.min(m, n);
  const zelfde = (i, j) => delen[i] === oud.delen[j] && (!namen || namen[i] === oud.namen[j]);
  let a = 0, b = 0;
  while (a < kort && zelfde(a, a)) a++;
  while (b < kort - a && zelfde(n - 1 - b, m - 1 - b)) b++;
  const midden = { namen: namen && namen.slice(a, n - b), delen: delen.slice(a, n - b) };
  midden.teksten = midden.delen.map(tekstVan);
  const eind = einden(oud), [begin, dicht] = namen ? '{}' : '[]';
  const json = begin + [...(a ? [oud.json.slice(1, eind[a - 1])] : []),
    ...midden.teksten.map((t, i) => namen ? JSON.stringify(midden.namen[i]) + ':' + t : t),
    ...(b ? [oud.json.slice(m - b ? eind[m - b - 1] + 1 : 1, -1)] : [])].join(',') + dicht;
  const stand = stel(oud, json, !!namen, [[0, a], midden, [m - b, m]]);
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

/* Wat ./collectie-publicatie.js nodig heeft: de nieuwe levende waarde, gemaakt uit
   de ruwe huidige, en of er sinds begin() niets is geschreven. Wacht de poort
   ergens op (PostgreSQL), dan geldt dat laatste nooit als bewezen. */
const uitLive = (data, s, metWachten) => s.vastNa && Object.assign(
  () => levend(s, Object.getOwnPropertyDescriptor(data, s.k).value),
  { ongemoeid: live => !metWachten && ongemoeid(s, live) });

module.exports = { begin, verstevig, werkkopie, sluit, levend, uitLive, isGekeurd: x => TEKST.has(x) };
