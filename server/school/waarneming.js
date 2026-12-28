/* School: wat een waarneming is, op een plek.

   Een collega die een klas overneemt bij ziekte krijgt toegang tot die klas.
   Dat hoort TIJDELIJK te zijn: zonder einddatum is een overname een tweede
   vaste leraar via de achterdeur -- ze begint als "even invallen" en staat er
   een half jaar later nog.

   De einddatum wordt gezet door de collega zelf (./verbonden.js) of door
   personeelszaken (./hr-verlof.js). WIE ER NU VOOR DE KLAS STAAT vraagt iedereen
   hier: de poorten, het belkanaal met de gezinnen, het beginscherm, de werkdruk,
   de online les en het dashboard. Elk van die plekken had zijn eigen regel, en
   alleen de poort keek naar de datum. */
const { datum } = require('../lib/klok');

const WAARNEEM_DAGEN = 14;
const MAX_DAGEN = 90;
const MELD_DAGEN = 3;       // zoveel dagen vooraf hoort de school dat een vervanging stopt

/* Een waarneming zonder 'tot' is er een van voor deze regel; die blijft staan
   tot iemand hem stopt. Bestaande toegang stilletjes intrekken bij een
   herstart is erger dan de kwaal. */
function loopt(w, nu) {
  return !!(w && (!w.tot || w.tot > nu));
}

const totWanneer = (dagen, vanaf) =>
  new Date(vanaf + Math.min(MAX_DAGEN, Math.max(1, Number(dagen) || WAARNEEM_DAGEN)) * 86400000).toISOString();

// wie de klas nu waarneemt, of niemand
const waarnemerVan = (k) => (loopt(k.waarnemer, datum().toISOString()) ? k.waarnemer : null);

// geeft deze medewerker de klas: als eigen leraar, als een van het vaste team, of zolang hij haar waarneemt
function geeftKlas(k, p) {
  const w = waarnemerVan(k);
  return p.id === k.leraarId || (k.leraren || []).some(x => x.id === p.id) || !!(w && w.id === p.id);
}

/* De klassen waar niemand voor staat: het hele vaste team is er niet en er
   neemt niemand waar, nu of zodra de lopende vervanging stopt. Dat zij vanzelf
   stopt is de bedoeling; dat niemand het merkt niet. Een verlof waarbij geen
   vervanging nodig is laat geen gat achter. Er komt geen naam en geen reden
   uit: wie er ziek is, staat bij personeelszaken. */
function zonderDocent(klassen, hr) {
  const nu = datum().getTime();
  const weg = (id, dag) => (((hr || {})[id] || {}).verlof || []).some(v => (v.soort === 'ziek' || v.status === 'toegekend')
    && v.vervangingNodig !== false && v.van <= dag && (!v.tot || v.tot >= dag));
  return klassen.map(k => {
    const team = k.leraren || (k.leraarId ? [{ id: k.leraarId }] : []), w = waarnemerVan(k);
    if (!team.length || (w && !(w.tot && Date.parse(w.tot) - nu <= MELD_DAGEN * 86400000))) return null;
    const vanaf = (w ? w.tot : new Date(nu).toISOString()).slice(0, 10);
    if (!team.every(x => weg(x.id, vanaf))) return null;
    return { klas: k.naam, klasCode: k.code, loopt: !!w, tot: k.waarnemer && k.waarnemer.tot ? k.waarnemer.tot.slice(0, 10) : null };
  }).filter(Boolean);
}

module.exports = { loopt, totWanneer, waarnemerVan, geeftKlas, zonderDocent, WAARNEEM_DAGEN, MAX_DAGEN };
