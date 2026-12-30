/* GEKOPIEERDE SCHERMCODE -- het verschil tussen een dubbel woord en dubbel werk.

   `overlap` in handelingcontract.js telt hetzelfde etiket op twee schermen van één wereld.
   "Plaats" in Clips en "Plaats" in het Theater kunnen twee handelingen zijn, dus dat getal
   is een kandidatenlijst. Dit telt wat er echt dubbel ligt: regels in het eigen <script>
   van een scherm die letterlijk ook in een ander scherm staan.

   Grens: alleen letterlijk gelijke regels (witruimte telt niet) van meer dan 45 tekens die
   op hoogstens drie schermen staan. Wat op meer schermen staat is een huisgewoonte (esc,
   de sessiekop); wat herschreven is, ziet deze meter niet. Het is dus een ondergrens. */
'use strict';
const fs = require('fs'), path = require('path');
const APPS = path.join(__dirname, '../../public/apps');
const VANAF = 1000;   // tekens; daaronder is het een losse regel en geen gekopieerd stuk

function eigenScript(html) {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
}
function regels(html) {
  return new Set(eigenScript(html).split('\n').map((r) => r.trim().replace(/\s+/g, ' ')).filter((r) => r.length > 45 && !/^(\/\/|\*|\/\*)/.test(r)));
}
function kopieparen(bronnen) {
  const waar = new Map();
  for (const [naam, html] of Object.entries(bronnen)) for (const r of regels(html)) waar.set(r, (waar.get(r) || []).concat(naam));
  const paren = new Map();
  for (const [r, s] of waar) if (s.length > 1 && s.length <= 3) {
    for (let a = 0; a < s.length; a++) for (let b = a + 1; b < s.length; b++) {
      const k = [s[a], s[b]].sort().join(' + '); paren.set(k, (paren.get(k) || 0) + r.length);
    }
  }
  return [...paren].filter(([, n]) => n >= VANAF).map(([paar, tekens]) => ({ paar, tekens })).sort((x, y) => y.tekens - x.tekens || x.paar.localeCompare(y.paar));
}
function schermen(map = APPS, voor = '') {
  const uit = {};
  for (const e of fs.readdirSync(map, { withFileTypes: true })) {
    if (e.isDirectory()) Object.assign(uit, schermen(path.join(map, e.name), voor + e.name + '/'));
    else if (e.name.endsWith('.html')) uit[voor + e.name.slice(0, -5)] = fs.readFileSync(path.join(map, e.name), 'utf8');
  }
  return uit;
}
module.exports = { kopieparen, schermen, VANAF };
