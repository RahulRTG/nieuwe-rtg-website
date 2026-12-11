/* Evaluatie van aangeleverde schijf- en kortingstabellen. Dit kent geen
   jaartarieven, loonperiode of betaalroute; de loonheffing componeert de uitkomst. */
'use strict';
const rond = x => Math.round(x);
function overSchijven(jaarloonCenten, schijven) {
  let rest = Math.max(0, jaarloonCenten), onder = 0, som = 0;
  const stappen = [];
  for (const s of schijven) {
    if (rest <= 0) break;
    const boven = (s.tot == null) ? Infinity : s.tot;
    const inDeze = Math.min(rest, boven - onder);
    if (inDeze <= 0) { onder = boven; continue; }
    const centen = rond(inDeze * s.deel);
    som += centen;
    stappen.push({ van: onder, tot: (boven === Infinity ? null : boven), deel: s.deel,
      grondslag: rond(inDeze), centen });
    rest -= inDeze; onder = boven;
  }
  return { centen: som, stappen };
}

function kortingUit(jaarloonCenten, stukken) {
  if (!Array.isArray(stukken) || !stukken.length) return null;
  let onder = 0;
  for (const s of stukken) {
    const boven = (s.tot == null) ? Infinity : s.tot;
    if (jaarloonCenten <= boven || boven === Infinity) {
      const basis = Number(s.vast) || 0;
      const deel = Number(s.deel) || 0;
      const bedrag = basis + (jaarloonCenten - onder) * deel;
      return { centen: Math.max(0, rond(bedrag)), stuk: { van: onder,
        tot: (boven === Infinity ? null : boven), vast: basis, deel } };
    }
    onder = boven;
  }
  return { centen: 0, stuk: null };
}
module.exports = { overSchijven, kortingUit };
