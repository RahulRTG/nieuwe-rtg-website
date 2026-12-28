/* School: wat een waarneming is, op een plek.

   Een collega die een klas overneemt bij ziekte krijgt toegang tot die klas.
   Dat hoort TIJDELIJK te zijn: zonder einddatum is een overname een tweede
   vaste leraar via de achterdeur -- ze begint als "even invallen" en staat er
   een half jaar later nog.

   De einddatum wordt gezet door de collega zelf (./verbonden.js) of door
   personeelszaken (./hr-verlof.js). WIE ER NU VOOR DE KLAS STAAT vraagt iedereen
   hier: de poorten, het belkanaal met de gezinnen, het beginscherm, de werkdruk,
   de online les en het dashboard. Elk van die plekken had zijn eigen regel, en
   alleen de poort keek naar de datum. Hetzelfde geldt voor WIE ER NIET IS:
   personeelszaken, de vervanging en het dashboard lezen het hier. */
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

/* De regels in een dossier waarmee iemand er op die dag niet is: ziek gemeld, of
   met toegekend verlof. Zonder einddatum geldt een regel tot nader order. Wie zich
   terugmeldt is er die dag weer, ook al is dat meteen de laatste dag van die regel. */
const vandaag = () => datum().toISOString().slice(0, 10);
const afwezig = (dossier, dag = vandaag()) => ((dossier || {}).verlof || []).filter(v =>
  (v.soort === 'ziek' || v.status === 'toegekend') && !v.beterAt && v.van <= dag && (!v.tot || v.tot >= dag));

// werkt deze medewerker hier op die dag nog? Wie is ingetrokken of afgewezen, niet
function inDienst(sch, id, dag) {
  const p = (sch.personeel || {})[id];
  return !!p && (p.status === 'actief' || String(p.ingetrokkenAt || '').slice(0, 10) > dag);
}

// de waarnemer die er vandaag ook echt is: niet zelf ziek, met verlof of van school
function vervangerNu(k, sch) {
  const w = waarnemerVan(k), dag = vandaag();
  return w && inDienst(sch, w.id, dag) && !afwezig((sch.hr || {})[w.id], dag).length ? w : null;
}

/* De klassen waar niemand voor staat: het hele vaste team is er niet en er
   neemt niemand waar, nu of zodra de lopende vervanging stopt. Dat zij vanzelf
   stopt is de bedoeling; dat niemand het merkt niet. Een verlof waarbij geen
   vervanging nodig is laat geen gat achter; een leraar die van school is altijd.
   Er komt geen naam en geen reden uit: wie er ziek is, staat bij personeelszaken. */
function zonderDocent(klassen, sch) {
  const nu = datum().getTime();
  // is hij er op `dag` niet, en was dat op `toen` ook al zo?
  const gat = (id, dag, toen) => !inDienst(sch, id, toen)
    || afwezig((sch.hr || {})[id], dag).some(v => v.vervangingNodig !== false && v.van <= toen);
  return klassen.map(k => {
    const team = k.leraren || (k.leraarId ? [{ id: k.leraarId }] : []), w = vervangerNu(k, sch);
    const weg = (dag, toen = dag) => team.length > 0 && team.every(x => gat(x.id, dag, toen));
    const rij = { klas: k.naam, klasCode: k.code, loopt: !!w, tot: null };
    if (w) return w.tot && Date.parse(w.tot) - nu <= MELD_DAGEN * 86400000 && weg(w.tot.slice(0, 10)) ? { ...rij, tot: w.tot.slice(0, 10) } : null;
    if (!weg(vandaag())) return null;
    // Een oude einddatum zegt alleen iets als het team er sinds die dag niet is.
    const eind = waarnemerVan(k) ? '' : String((k.waarnemer || {}).tot || '').slice(0, 10);
    return { ...rij, vervangerWeg: !!waarnemerVan(k), tot: eind && weg(vandaag(), eind) ? eind : null };
  }).filter(Boolean);
}

module.exports = { loopt, totWanneer, waarnemerVan, geeftKlas, afwezig, vervangerNu, zonderDocent, WAARNEEM_DAGEN, MAX_DAGEN };
