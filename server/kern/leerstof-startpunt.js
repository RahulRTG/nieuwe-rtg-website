/* RTG School: het startpunt -- wat weten we van iemand na een korte startcheck.

   Voor wie nergens staat ingeschreven, of na jaren terugkomt zonder papieren.
   Hij kiest waar hij naartoe wil, en in hooguit acht stappen kijken we waar hij
   het best begint. Dit bestand rekent alleen; de vragen en de opslag staan in
   ./leerstof-peiling.js.

   1. EEN STARTPUNT IS GEEN BEWIJS. Twee goede antwoorden zeggen waar je kunt
      beginnen en niet dat een leerdoel behaald is. Het komt dus nooit bij de
      behaalde doelen en gaat niet mee naar een school.
   2. DE VOORKENNIS DOET HET WERK. Wie een doel laat zien, slaat over wat eronder
      ligt. Wie het niet laat zien, krijgt niets wat erop staat. Alleen lijnen
      die er echt zijn tellen; "hogere groep" alleen zegt niets.
   3. GEEN LABEL. Er komt geen niveau en geen cijfer uit, alleen een leerdoel om
      mee te beginnen. */
const { oefenbaar, volgorde, pad } = require('./leerstof-fabric');
const { FASEN } = require('./onderwijs-ladder');

const MAX_STAPPEN = 8;
/* Onder dit aantal open doelen is gewoon beginnen sneller dan een check. */
const DE_MOEITE = 4;

const fasePlek = (faseId) => {
  const po = /^po-g(\d)$/.exec(faseId);
  return po ? Number(po[1]) : 100 + FASEN.findIndex(f => f.id === faseId);
};
const voorkennisVan = (id, doelen) => pad(id, {}, doelen).map(x => x.id).filter(x => x !== id);

/* Wat iemand kent of liet zien in de startcheck, met alles wat daaronder ligt.
   Afgeleid en niet opgeslagen: verandert de leerlijn, dan verandert dit mee. */
function gekend(behaald, startpunt, doelen) {
  const uit = Object.assign({}, behaald);
  for (const s of Object.values(startpunt || {})) for (const id of s.kent || []) if (doelen[id])
    for (const x of [id].concat(voorkennisVan(id, doelen))) if (!uit[x]) uit[x] = true;
  return uit;
}

/* De oefenbare doelen van een vak tot en met de gekozen fase, van onder naar boven. */
const vakLijn = (vak, faseId, doelen) => Object.values(doelen)
  .filter(d => d.vak === vak && oefenbaar(d) && volgorde(d) <= fasePlek(faseId))
  .sort((a, b) => volgorde(a) - volgorde(b)).map(d => d.id);

/* Het volgende doel om naar te vragen: dat waarvan het antwoord, goed of niet,
   het meest over de rest zegt. null = genoeg gezien. */
function peilDoel({ lijn, kent, niet, doelen }) {
  const hoog = new Set(kent.flatMap(id => [id].concat(voorkennisVan(id, doelen))));
  const open = lijn.filter(id => !hoog.has(id) && !niet.includes(id) && !voorkennisVan(id, doelen).some(v => niet.includes(v)));
  let beste = null, punten = [0, 0];
  for (const id of open) {
    const omlaag = voorkennisVan(id, doelen).filter(x => open.includes(x)).length;
    const omhoog = open.filter(x => x !== id && voorkennisVan(x, doelen).includes(id)).length;
    const p = [Math.min(omlaag, omhoog), omlaag + omhoog];
    if (!beste || p[0] > punten[0] || (p[0] === punten[0] && p[1] > punten[1])) { beste = id; punten = p; }
  }
  return beste;
}

/* Waar je in dit vak begint, dicht bij wat je liet zien en nooit onnodig laag:
   1. het laagste doel dat niet lukte en waarvan de voorkennis er wel is;
   2. anders wat daar nog aan ontbreekt, van boven naar onder;
   3. lukte alles, dan het hoogste doel dat we nog niet zagen.
   Zonder die volgorde begon wie alles van groep 8 kon bij een los doeltje uit
   groep 1 waar toevallig niet naar was gevraagd. */
function beginDoel(vak, faseId, kennis, doelen, niet) {
  const lijn = vakLijn(vak, faseId, doelen), kan = id => !kennis[id] && (doelen[id].vereist || []).every(v => kennis[v]);
  const mis = lijn.filter(id => (niet || []).includes(id) && !kennis[id]);
  const lukte = mis.find(kan);
  if (lukte) return lukte;
  const nodig = mis.length ? voorkennisVan(mis[0], doelen).filter(id => oefenbaar(doelen[id])) : lijn;
  return nodig.filter(kan).sort((a, b) => volgorde(doelen[b]) - volgorde(doelen[a]))[0] || null;
}

/* Voor welke vakken een startcheck iets oplevert. */
function peilbaar(faseId, kennis, doelen) {
  return [...new Set(Object.values(doelen).map(d => d.vak))]
    .filter(vak => vakLijn(vak, faseId, doelen).filter(id => !kennis[id]).length >= DE_MOEITE);
}

module.exports = { MAX_STAPPEN, gekend, vakLijn, peilDoel, beginDoel, peilbaar };
