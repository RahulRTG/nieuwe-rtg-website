'use strict';
// Alleen reeds geredigeerde fouten komen hier binnen; server/log.js bewaakt die grens.
/* Eigen fout-aggregatie (in-memory), zodat de eigenaar op het techniekbord
   meteen ziet wat er stuk is -- zonder een externe dienst zoals Sentry.
   Storingen worden gegroepeerd op een vingerafdruk (genormaliseerd bericht +
   bovenste stackframe): "order 123 mislukt" en "order 456 mislukt" vallen
   samen tot een groep met een teller. Bewust begrensd op RING groepen; loopt
   die vol, dan valt de groep weg die het langst niet meer opdook. Alles blijft
   in het RAM en verdwijnt bij een herstart -- geen persistente foutenopslag. */
const RING = 60;
const foutGroepen = new Map(); // vinger -> { vinger, bericht, waar, aantal, eerst, laatst, volg, bron }
let foutTotaal = 0;
let foutVolg = 0; // monotone teller: "recentst geraakt" ordenen we hierop, niet op
                  // de klok (twee storingen in dezelfde ms zouden anders willekeurig staan)

function vingerVan(err, context) {
  const bericht = ((err && err.message) || String(err)).slice(0, 200);
  let waar = '';
  const st = err && err.stack ? String(err.stack).split('\n') : [];
  const at = st.find(r => /^\s*at\s/.test(r));
  if (at) waar = at.trim().replace(/^at\s+/, '');
  else if (context && context.p) waar = String(context.p);
  // cijfers/ids wegnormaliseren zodat dezelfde fout met andere id's samenvalt
  const kern = bericht.replace(/\d+/g, '#');
  return { vinger: (kern + '|' + waar).slice(0, 260), bericht, waar: waar.slice(0, 200) };
}

function noteerFout(err, context) {
  foutTotaal++;
  const { vinger, bericht, waar } = vingerVan(err, context);
  const nu = Date.now();
  let g = foutGroepen.get(vinger);
  if (!g) {
    if (foutGroepen.size >= RING) { // ring vol: gooi de langst-stille groep weg
      let oudsteK = null, oudsteV = Infinity;
      for (const [k, v] of foutGroepen) if (v.volg < oudsteV) { oudsteV = v.volg; oudsteK = k; }
      if (oudsteK != null) foutGroepen.delete(oudsteK);
    }
    g = { vinger, bericht, waar, aantal: 0, eerst: nu, laatst: nu, volg: 0, bron: (context && (context.bron || context.p)) || null };
    foutGroepen.set(vinger, g);
  }
  g.aantal++; g.laatst = nu; g.volg = ++foutVolg; g.bericht = bericht; g.waar = waar;
}

// Samenvatting voor het techniekbord: totalen + de recentst geraakte groepen bovenaan.
function foutenSamenvatting(limiet) {
  const groepen = [...foutGroepen.values()].sort((a, b) => b.volg - a.volg)
    .slice(0, limiet || 12)
    .map(g => ({ bericht: g.bericht, waar: g.waar, aantal: g.aantal, eerst: g.eerst, laatst: g.laatst, bron: g.bron }));
  return { totaal: foutTotaal, distinct: foutGroepen.size, recent: groepen };
}
function foutenReset() { foutGroepen.clear(); foutTotaal = 0; foutVolg = 0; }
module.exports = { noteerFout, foutenSamenvatting, foutenReset };
