/* School (deelmodule): een les overnemen zonder dat er iets van een kind meegaat.
   Een plek voor drie wegen: naar een andere klas, naar een leerlijn van de
   school, en van de leerlijn naar een klas.

   Een opdracht komt mee als sjabloon: zonder werk, groepen, uitstel of datum.
   Een toets komt niet mee; die hoort bij de klas die hem maakt. */
'use strict';

const leegSjabloon = (o) => JSON.parse(JSON.stringify(Object.assign({}, o,
  { werk: {}, bijlagen: {}, peer: null, uitstel: {}, groepen: [], deadline: null, status: 'open' })));

/* `bron` geeft de opdrachten waar de stukken naar wijzen. */
function kopieerStukken(stukken, bron, { rid, nu }) {
  const uit = { stukken: [], opdrachten: [], overgeslagen: 0 };
  for (const s of stukken) {
    const kopie = Object.assign({}, s, { id: rid(4) });
    if (s.soort === 'toets') { uit.overgeslagen++; continue; }
    if (s.soort === 'opdracht') {
      const o = (bron || []).find(x => x.id === s.ref);
      if (!o) { uit.overgeslagen++; continue; }
      const n = Object.assign(leegSjabloon(o), { id: rid(5), at: nu() });
      uit.opdrachten.push(n); kopie.ref = n.id;
    }
    uit.stukken.push(kopie);
  }
  return uit;
}
module.exports = { kopieerStukken };
