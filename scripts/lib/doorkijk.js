/* DOOR EEN VERNAUWDE TOEGANG HEEN KIJKEN.

   Routes krijgen steeds vaker niet de dienst zelf maar een beperkt venster erop
   (server/opzet/*toegang.js): een bevroren object met alleen de methoden die die
   route nodig heeft. De activeringsmeter zag dan het venster, dat uit de
   bedrading komt, en niet de dienst erachter. De functie leek daardoor smaller
   dan zij is, en heette toch "gemeten". Zo verloor de Website-maker zijn eigen
   publicatieklok (28 december 2026).

   Het venster zelf draagt geen spoor, dus dit is een AFLEIDING met een eis:

     1. op naam: het venster heeft een onderdeel `webmaker`, de tas heeft een
        dienst `webmaker`, en ELKE methode van het venster bestaat daar ook;
     2. op methoden: minstens drie methoden die samen in precies EEN dienst van
        de tas voorkomen.

   Lukt geen van beide, dan is het venster niet herleid en dat wordt geteld.
   Puur: krijgt de tas en de bekende bronnen mee, start niets. */
'use strict';

const BEDRADING = b => b === 'server/server.js' || String(b).startsWith('server/opzet/');
const methodenVan = o => { try { return Object.keys(o).filter(k => typeof o[k] === 'function'); } catch (e) { return []; } };
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

function doorkijk(tas, kernBron) {
  const diensten = Object.keys(kernBron)
    .filter(k => !BEDRADING(kernBron[k]) && isObject(tas[k]))
    .map(k => ({ naam: k, methoden: new Set(methodenVan(tas[k])) })).filter(d => d.methoden.size);
  const past = (d, methoden) => methoden.every(m => d.methoden.has(m));
  const zoek = (naam, venster) => {
    const methoden = methodenVan(venster);
    if (!methoden.length) return null;
    const opNaam = diensten.find(d => d.naam === naam && past(d, methoden));
    if (opNaam) return kernBron[opNaam.naam];
    if (methoden.length < 3) return null;
    const bronnen = new Set(diensten.filter(d => past(d, methoden)).map(d => kernBron[d.naam]));
    return bronnen.size === 1 ? [...bronnen][0] : null;
  };
  const achter = {}, dicht = [];
  for (const k of Object.keys(kernBron)) {
    if (!BEDRADING(kernBron[k]) || !isObject(tas[k])) continue;
    const delen = Object.keys(tas[k]).filter(n => isObject(tas[k][n]) && methodenVan(tas[k][n]).length);
    const vensters = delen.map(n => [n, tas[k][n]]);
    if (methodenVan(tas[k]).length) vensters.push([k, tas[k]]);
    if (!vensters.length) continue;
    const gevonden = vensters.map(([n, v]) => zoek(n, v));
    const bronnen = [...new Set(gevonden.filter(Boolean))].sort();
    if (bronnen.length) achter[k] = bronnen;
    if (gevonden.some(g => !g)) dicht.push(k);
  }
  return { achter, dicht: dicht.sort() };
}

module.exports = { doorkijk };
