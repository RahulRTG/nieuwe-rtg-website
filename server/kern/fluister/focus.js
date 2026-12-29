/* De gebruikstellers van Rahul: welke schermen en kaarten iemand het meest
   gebruikt. Alleen tellers per naam, nooit inhoud.

   EEN GEWISTE TELLER MOET GEWIST BLIJVEN. Een toestel houdt zijn eigen totalen
   bij en stuurt ze telkens opnieuw. Zonder nummer zette het eerstvolgende scherm
   terug wat het lid net met "vergeet alles" had weggehaald, en dat op elk toestel.
   Daarom krijgt elke wissing een versie: wie een andere noemt, levert niets af en
   hoort dat ook zijn eigen tellers weg moeten. */
'use strict';
module.exports = ({ van, save, schoon }) => {
  function fluisterFocus(key, scoresIn, versie) {
    const p = van(key);
    if (p.focusVersie && versie !== p.focusVersie) return { ok: true, wis: true, versie: p.focusVersie };
    const scores = scoresIn && typeof scoresIn === 'object' ? scoresIn : {};
    for (const [naam, n] of Object.entries(scores).slice(0, 40)) {
      const k = schoon(naam, 40);
      // alleen een echt getal telt; een array/object als waarde negeren we
      // (Number() op een diep geneste array laat anders de stack overlopen)
      if (k && (typeof n === 'number' || typeof n === 'string') && Number.isFinite(Number(n)))
        p.focus[k] = Math.min(100000, Math.max(0, Math.round(Number(n))));
    }
    save();
    return { ok: true };
  }
  const wisFocus = p => { p.focus = {}; p.focusVersie = require('node:crypto').randomUUID(); };
  const topFocus = (p, n) => Object.entries(p.focus).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
  return { fluisterFocus, wisFocus, topFocus };
};
