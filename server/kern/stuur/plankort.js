/* HET PLAN VOOR HET MODEL, ZONDER HERHALING.

   Een gewogen plan zegt per stap drie keer hetzelfde: in `stappen`, in
   `gevolg.stappen` en in elk scenario van de Plan Twin. En uitgelegde
   handelingen delen bijna hun hele waarborg. Een plan van drie uitgelegde
   stappen kwam zo boven de contextgrens en Rahul brak het af: hoe meer wij
   uitlegden, hoe minder hij kon plannen.

   Hier staat elk feit een keer. Er valt niets weg en er wordt niets
   samengevat; de toets bouwt het volledige plan er weer uit op. Wat niet
   LETTERLIJK gelijk is blijft staan. Vier verwijzingen, uitgelegd in `leeswijzer`:
     - een stap met hetzelfde id draagt al de capability en de afhankelijkheden;
     - "zie gevolg.stappen" als een scenario hetzelfde gevolg herhaalt;
     - `voorElk` naast `rijen`: velden die in elke rij gelijk zijn;
     - "zie gedeeld.gN": een stuk dat op meer plekken staat.
   Het scherm en de actie houden het volledige plan, want dit bouwt een kopie. */
'use strict';

const LEESWIJZER = 'voorElk geldt voor elke rij, postVoorElk voor elke postconditie; ontbrekende capability of afhankelijkVan: zie de stap met dat id.';
const MIN_DEEL = 30, VERWIJZING = 20; // een verwijzing kost zelf ook tekens
const loont = (s, n) => n > 1 && n * s.length > s.length + n * VERWIJZING + 8;
const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/* Van buiten naar binnen, dus het grootste gelijke stuk wint. */
function deelGelijk(stukken) {
  const tel = new Map(), naam = new Map(), gedeeld = {};
  const loop = (v, f) => (Array.isArray(v) ? v.map(f) : isObject(v)
    ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, f(x)])) : v);
  const telt = (v) => {
    const s = JSON.stringify(v) || '', al = tel.get(s) || 0;
    // binnen een herhaald stuk niet verder tellen: dat verhuist in zijn geheel
    if (s.length >= MIN_DEEL) { tel.set(s, al + 1); if (!al) loop(v, telt); }
    return v;
  };
  const kort = (v) => {
    const s = JSON.stringify(v) || '';
    if (s.length < MIN_DEEL) return v;
    if (!loont(s, tel.get(s))) return loop(v, kort);
    if (!naam.has(s)) { const g = 'g' + (naam.size + 1); naam.set(s, g); gedeeld[g] = null; gedeeld[g] = loop(v, kort); }
    return 'zie gedeeld.' + naam.get(s);
  };
  stukken.forEach(x => loop(x, telt));
  return { stukken: stukken.map(x => loop(x, kort)), gedeeld };
}

/* Velden die in elke rij bestaan en gelijk zijn, een keer erboven. */
function tabel(rijen) {
  if (!Array.isArray(rijen) || rijen.length < 2 || !rijen.every(isObject)) return rijen;
  const vast = Object.keys(rijen[0]).filter(k => rijen.every(r => Object.hasOwn(r, k) && gelijk(r[k], rijen[0][k])));
  if (!vast.length) return rijen;
  return { voorElk: Object.fromEntries(vast.map(k => [k, rijen[0][k]])),
    rijen: rijen.map(r => Object.fromEntries(Object.entries(r).filter(([k]) => !vast.includes(k)))) };
}

function planEenKeer(uit) {
  const tw = uit && uit.tweeling;
  if (!tw || !Array.isArray(tw.scenarios) || !tw.scenarios.length) return uit;
  const stappen = uit.stappen || [], gevolgen = (uit.gevolg && uit.gevolg.stappen) || [];
  const stapVan = new Map(stappen.map(s => [s.id, s])), gevolgVan = new Map(gevolgen.map(g => [g.id, g]));
  const zonderStap = (rij) => {
    const s = stapVan.get(rij.id), k = Object.assign({}, rij);
    if (s) for (const v of ['capability', 'afhankelijkVan']) if (v in k && gelijk(k[v], s[v])) delete k[v];
    return k;
  };
  const waarborgen = [];
  const scenarios = tw.scenarios.map(s => {
    const k = zonderStap(s), g = gevolgVan.get(s.id);
    if (g && s.gevolg && Object.keys(s.gevolg).every(v => gelijk(s.gevolg[v], g[v]))) k.gevolg = 'zie gevolg.stappen';
    if (s.waarborg && s.waarborg.capability === s.capability) {
      const { capability, ...w } = s.waarborg; delete k.waarborg;
      const al = waarborgen.find(x => gelijk(x.waarborg, w));
      if (al) al.voor.push(s.id); else waarborgen.push({ voor: [s.id], waarborg: w });
    }
    return k;
  });
  // Elke postconditie draagt dezelfde "nog niet getoetst"; verschilt er een, dan blijven ze allemaal uitgeschreven.
  const post = waarborgen.flatMap(w => w.waarborg.postcondities || []);
  const vast = tabel(post), vastVeld = vast.voorElk || null;
  const plat = waarborgen.map(w => Object.assign({ voor: w.voor }, w.waarborg, vastVeld && w.waarborg.postcondities
    ? { postcondities: w.waarborg.postcondities.map(p => Object.fromEntries(Object.entries(p).filter(([k]) => !(k in vastVeld)))) } : {}));
  // `stappen` blijft heel: daar leest het model per stap of een mens ja moet zeggen.
  const { stukken: [gv, sc, wb], gedeeld } = deelGelijk([gevolgen.map(zonderStap), scenarios, plat].map(tabel));
  return Object.assign({}, uit, { leeswijzer: LEESWIJZER },
    uit.gevolg ? { gevolg: Object.assign({}, uit.gevolg, { stappen: gv }) } : {},
    { tweeling: Object.assign({}, tw, { scenarios: sc, waarborgen: wb }, vastVeld ? { postVoorElk: vastVeld } : {}), gedeeld });
}

module.exports = { planEenKeer };
