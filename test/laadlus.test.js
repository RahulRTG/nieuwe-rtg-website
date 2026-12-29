/* ============================================================================
   EEN MISLUKT VERZOEK MAG GEEN EINDELOZE LUS WORDEN.

   Het patroon: laadX() zet X op null als het verzoek mislukt en roept renderX()
   aan; renderX() ziet dat X leeg is en roept laadX() aan. Zolang het verzoek
   blijft mislukken, blijven die twee elkaar aanroepen. Offline of bij het
   sluiten van de pagina mislukt een verzoek meteen, en dan is de lus zo strak
   dat de pagina niet meer reageert. In de toetsen liep daardoor het scherm vast
   dat na app.html kwam (CI op #796, test/appmenu.e2e.js op appcel.html).

   Deze toets leest de bron van de bundels. Het gedrag in een echte browser
   staat in test/laadlus.e2e.js.

   MUTATIE GEZIEN ZAKKEN: op de stand voor het herstel noemde deze toets alle
   negen plekken bij naam.
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const APPS = path.join(__dirname, '..', 'public', 'apps');
function bronnen(map = APPS, uit = []) {
  for (const naam of fs.readdirSync(map)) {
    const p = path.join(map, naam);
    if (fs.statSync(p).isDirectory()) bronnen(p, uit);
    // een bundel heeft een map met dezelfde naam; daar staat de bron
    else if (/\.(js|html)$/.test(naam) && !fs.existsSync(p.replace(/\.js$/, '/'))) uit.push(p);
  }
  return uit;
}
/* De stukken tussen twee functiekoppen. Grof, maar deze functies staan plat
   onder elkaar en een te ruim stuk kan hier alleen te veel melden. */
function functies(tekst) {
  const koppen = [...tekst.matchAll(/(?:async )?function (\w+)\s*\(/g)];
  return new Map(koppen.map((m, i) => [m[1], tekst.slice(m.index, koppen[i + 1] ? koppen[i + 1].index : undefined)]));
}
function lussen(tekst) {
  const alle = functies(tekst), uit = [];
  for (const [teken, lijf] of alle) {
    for (const m of lijf.matchAll(/if\s*\(!\s*(\w+)[^)]*\)\s*(?:\{[^{}]*?)?\b(\w+)\(\)/g)) {
      const [, gegeven, laad] = m, bron = alle.get(laad);
      if (!bron || laad === teken) continue;
      const leeg = new RegExp('catch\\s*\\(\\w*\\)\\s*\\{\\s*' + gegeven + '\\s*=\\s*null;\\s*\\}').test(bron);
      if (leeg && new RegExp('\\b' + teken + '\\(\\)').test(bron)) uit.push(laad + ' <-> ' + teken);
    }
  }
  return uit;
}

test('de zoeker herkent de lus, en een vorm die stopt niet', () => {
  const lus = 'async function laadX(){ try { x = await api(); } catch(e){ x = null; } renderX(); }\nfunction renderX(){ if (!x){ laadX(); return; } }';
  assert.deepEqual(lussen(lus), ['laadX <-> renderX']);
  assert.deepEqual(lussen(lus.replace('x = null; }', 'x = null; return; }')), []);
  assert.deepEqual(lussen(lus.replace('x = null; }', 'x = { lijst: [] }; }')), []);
});

test('geen scherm laadt opnieuw omdat het laden net mislukte', () => {
  const gevonden = [];
  for (const p of bronnen()) {
    for (const l of lussen(fs.readFileSync(p, 'utf8'))) gevonden.push(path.relative(APPS, p) + ': ' + l);
  }
  assert.deepEqual(gevonden, [], 'deze schermen blijven bij een mislukt verzoek eindeloos laden:\n' + gevonden.join('\n'));
});
