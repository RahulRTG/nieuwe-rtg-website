/* PostgreSQL-opslag, deel "verzoekmerge": DE BASIS IS WAT DE DATABASE KENDE.

   WAAROM DIT BESTAAT (gemeten op 28 december 2026). In het gedeelde geheugen kan meer staan dan
   PostgreSQL weet: een lezer legt bij zijn eerste blik soms een lege lijst of een standaard klaar, zonder
   iets te bewaren. Dat mag niets betekenen, en deed het wel. Een verzoek nam die lijst mee in zijn basis,
   de database had haar niet, en dat las als "een ander haalde haar weg": een botsing, ook bij opnieuw
   proberen. En bij het inlezen gold zij als een eigen wijziging, die won van wat een ander net schreef.

   DE REGEL. `kende` is wat PostgreSQL bevestigd had van precies deze stand. Staat een deel daar niet in,
   dan is het hier klaargelegd en door niemand bewaard. Wat een verzoek er werkelijk in zet, landt dan
   gewoon; wat het niet aanraakte, legt het niet vast; en wat een ander schreef, gaat ervoor.

   WAT EEN ANDER WERKELIJK VERANDERDE of weghaalde stond wel in `kende`, en botst dus nog steeds. Een lijst
   zonder eigen nummers is een geheel: daarvan is niet te zeggen welke rij bij welke hoort.

   DE KENNIS HANGT AAN HET OBJECT, en niet aan de naam van de collectie. Een verzoek werkt soms door op een
   stand van voor een herlading; de JSON van nu hoort daar niet bij, en ernaast gelegd zou die het werk van
   een ander stil overschrijven. Wie een stand in het gedeelde geheugen zet, zegt er met `onthoud` bij wat er
   in de database stond. Zonder die kennis verandert er niets, en botst het. */
'use strict';

const { itemSleutel } = require('../db/merge');
const { alleenErbij } = require('../db/legebak');
const { ruw } = require('../db/mutatietracker'); // het geheugen geeft een wikkel terug; de kennis hangt aan wat eronder zit
const bevestigd = new WeakMap();
const isObject = (v) => !!v && typeof v === 'object';
function onthoud(waarde, dbJson) { if (isObject(waarde) && dbJson !== undefined) bevestigd.set(ruw(waarde), dbJson); return waarde; }
/* De JSON die de database van deze stand kende, als dat iets anders is dan wat er nu in het geheugen staat. */
function kendeNaast(waarde, nuJson) {
  const kende = isObject(waarde) ? bevestigd.get(ruw(waarde)) : undefined;
  return kende === nuJson ? undefined : kende;
}

const json = (v) => JSON.stringify(v);
const isKaart = (v) => isObject(v) && !Array.isArray(v);
const veld = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined);
// Een lijst op eigen nummer, of null: dan is niet te zeggen welke rij bij welke hoort.
function opNummer(lijst) {
  const kaart = new Map((lijst || []).map((rij) => [itemSleutel(rij), rij]));
  return kaart.size === (lijst || []).length && !kaart.has(null) ? kaart : null;
}

/* DE COMMIT. De basis van een verzoek, zonder wat hier alleen was klaargelegd. */
function bekendeBasis(basis, ons, hun, kende) {
  if (basis === undefined || json(ons) === json(basis)) return basis;
  if (hun === undefined && kende === undefined) return undefined;
  const rest = [ons, hun, kende].filter((v) => v !== undefined);
  if (isKaart(basis) && rest.every(isKaart)) {
    const uit = {};
    for (const k of Object.keys(basis)) {
      const v = bekendeBasis(basis[k], veld(ons, k), veld(hun, k), veld(kende, k));
      if (v !== undefined) uit[k] = v;
    }
    return uit;
  }
  if (Array.isArray(basis) && rest.every(Array.isArray)) {
    const [b, o, h, w] = [basis, ons, hun, kende].map(opNummer);
    if (b && o && h && w) return [...b].map(([n, rij]) => bekendeBasis(rij, o.get(n), h.get(n), w.get(n))).filter((rij) => rij !== undefined);
  }
  return json(hun) === json(kende) ? kende : basis;
}

/* HET INLEZEN (./inlezen.js, en de twee vroege commits). Wat een ander schreef, met wat hier echt nog openstaat erop.
   Geeft [stand, basis]. Veranderden beide kanten hetzelfde, dan blijft het onze staan en houdt dat deel zijn oude
   basis: dan botst het straks bij de commit, in plaats van stil over het werk van de ander heen te gaan. */
function volg(basis, lokaal, hun) {
  if (json(hun) === json(basis)) return [lokaal, hun];
  if (lokaal === undefined || json(lokaal) === json(basis)) return [hun, hun];
  const kanten = [basis, lokaal, hun].filter((v) => v !== undefined);
  if (hun !== undefined && kanten.every(isKaart)) {
    const stand = {}, bekend = {};
    for (const k of new Set([hun, lokaal, basis || {}].flatMap(Object.keys))) {
      const [s, b] = volg(veld(basis, k), lokaal[k], veld(hun, k));
      if (s !== undefined) stand[k] = s;
      if (b !== undefined) bekend[k] = b;
    }
    return [stand, bekend];
  }
  const [b, l, h] = hun !== undefined && kanten.every(Array.isArray) ? [basis, lokaal, hun].map(opNummer) : [];
  if (b && l && h) {
    const rijen = [...new Set([...h.keys(), ...l.keys(), ...b.keys()])].map((n) => volg(b.get(n), l.get(n), h.get(n)));
    return [0, 1].map((i) => rijen.map((r) => r[i]).filter((rij) => rij !== undefined));
  }
  return alleenErbij(basis, lokaal, () => true) ? [hun, hun] : [lokaal, basis];
}

module.exports = { onthoud, kendeNaast, bekendeBasis, volg };
