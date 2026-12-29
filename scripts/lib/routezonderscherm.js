/* WELKE ROUTE NOEMT GEEN ENKEL SCHERM -- de omgekeerde vraag van
   scripts/schermroutes.js.

   Dat register zegt welk scherm welk pad noemt en vindt paden zonder route. De
   andere kant stond nergens: een motor die af is en waar geen scherm bij komt.
   Zo kon niemand de tweede factor aanzetten terwijl de inlog er al om vroeg.

   DIT IS EEN SCHATTING, EN BEWUST EEN VOORZICHTIGE. Een pad telt als genoemd
   zodra het ergens onder public/ te vormen is:
     1. het hele pad staat er, met of zonder /api ervoor (schermen gebruiken
        een hulpje met een vast begin);
     2. een staart van twee of meer delen staat er ergens;
     3. een staart van een deel staat in een map waar ook het begin staat;
     4. het begin staat er en gaat dynamisch verder ('/api/x/' + naam); is dat
        begin kort of onvolledig, dan moeten de andere delen in die map staan;
     5. het laatste deel is een onderscheidend woord (een streepje, of acht
        tekens of meer) en staat ergens: het begin zit dan in een variabele.
   Een route die hier als genoemd uitkomt, kan dus nog steeds geen knop hebben.
   Een route die hier uitkomt als NIET genoemd, heeft er vrijwel zeker geen. */
'use strict';
const fs = require('fs');
const path = require('path');

const { alleRoutes, WORTEL } = require('./routes');

/* Een stuk pad in een string: letters, cijfers en streepjes, met schuine
   strepen ertussen. Het teken erachter zegt of het verdergaat. */
const STUK = /['"`]((?:\/?[a-zA-Z0-9_.-]+)(?:\/[a-zA-Z0-9_.-]+)*\/?)(\$\{|\?|['"`]\s*\+|['"`])/g;

function bestanden(map, exts) {
  const uit = [];
  (function loop(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'dist' || e.name === 'fonts' || e.name.startsWith('.')) continue;
      const vol = path.join(d, e.name);
      if (e.isDirectory()) loop(vol);
      else if (exts.some((x) => e.name.endsWith(x))) uit.push(vol);
    }
  })(path.join(WORTEL, map));
  return uit;
}

/* Uit de router en niet uit de brontekst: ./routes.js is de ene lijst. */
function routes() {
  const uit = new Map();
  for (const r of alleRoutes()) if (r.pad.startsWith('/api/')) uit.set(r.methode.toUpperCase() + ' ' + r.pad, r.bestand || 'bron onbekend');
  return uit;
}

const kaal = (s) => s.replace(/^\/+|\/+$/g, '').replace(/^api\//, '');

function schermstukken() {
  const overal = new Set(), dynamisch = new Set(), perMap = new Map();
  for (const f of bestanden('public', ['.js', '.html'])) {
    const map = path.dirname(f);
    if (!perMap.has(map)) perMap.set(map, new Set());
    const hier = perMap.get(map);
    for (const m of fs.readFileSync(f, 'utf8').matchAll(STUK)) {
      const s = kaal(m[1]);
      if (!s) continue;
      overal.add(s); hier.add(s);
      if (m[1].endsWith('/') && /^\/(api\/)?/.test(m[1]) && !/^['"`]$/.test(m[2])) dynamisch.add(s);
    }
  }
  return { overal, dynamisch, mappen: [...perMap.values()] };
}

function genoemd(pad, s) {
  const delen = kaal(pad.split('/:')[0]).split('/');
  const heel = delen.join('/'), laatste = delen[delen.length - 1];
  if (s.overal.has(heel)) return true;
  if (delen.length > 1 && (laatste.includes('-') || laatste.length >= 8) && s.overal.has(laatste)) return true;
  for (let i = 1; i < delen.length; i++) {
    const begin = delen.slice(0, i).join('/'), staart = delen.slice(i).join('/');
    if (i >= 2 && s.dynamisch.has(begin)) return true;
    for (let j = 0; j < i; j++) {
      const stuk = delen.slice(j, i).join('/');   // een hulpje voegt het eerste deel vaak zelf toe
      if (s.dynamisch.has(stuk) && s.mappen.some((m) => m.has(stuk) && delen.slice(i).every((d) => m.has(d)))) return true;
    }
    if (delen.length - i >= 2 && s.overal.has(staart)) return true;
    if (delen.length - i === 1 && s.mappen.some((m) => m.has(begin) && m.has(staart))) return true;
  }
  return false;
}

/* Geeft { totaal, zonder: [route...], bron: Map } */
function meet() {
  const alle = routes(), s = schermstukken();
  return { totaal: alle.size, zonder: [...alle.keys()].filter((r) => !genoemd(r.split(' ')[1], s)).sort(), bron: alle };
}

module.exports = { meet, genoemd };
