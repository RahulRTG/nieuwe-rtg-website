/* WAT EEN TREDE AAN AI BEVAT, EN WAT JE ERBIJ KUNT KOPEN.

   ../tegoed.js is de administratie: wat is er deze maand verbruikt, mag deze
   aanroep nog, wat gebeurt er aan het plafond. Dit bestand is het PRODUCT: de
   tabellen die zeggen wat een trede bevat en welke bundels er bestaan. Twee
   onderwerpen -- de een verandert als het aanbod verandert, de ander als de
   boekhouding verandert -- en ze horen niet in een bestand.

   EEN KLANT KOOPT CAPACITEIT, GEEN MODEL. Daarom staat er in geen enkele tabel
   hier een modelnaam of een tokenaantal: alleen credits en een omschrijving.
   "AI-tegoed deze maand: 72% gebruikt" is wat een mens te zien krijgt, nooit
   "je hebt nog 1.293.582 tokens".

   NUL EN NULL ZIJN NIET HETZELFDE. Nul betekent: deze trede heeft geen
   AI-tegoed, en dan is `mag()` altijd nee. `null` betekent contractueel -- de
   hoogte staat op het contract, en die staat hier dus niet.

   DE PRIJS VAN EEN BUNDEL ONTBREEKT MET OPZET. Die wordt gerekend uit de
   inkoopkant (./bundelprijs.js); een verzonnen bedrag hier zou precies de fout
   zijn die PRIJZEN.md par. 4.12 beschrijft. */
'use strict';
const { eigenVeld } = require('../../util');

/* Het inbegrepen tegoed per trede, in credits per maand. Nul betekent: deze
   trede heeft geen AI-tegoed, en dan is `mag()` altijd nee -- niet "onbeperkt".
   `null` betekent contractueel: de hoogte staat op het contract. */
const INBEGREPEN = {
  gratis: 0,
  rtg: 500,
  'business-lite': 1500,
  business: 25000,       // daarboven contractueel (contractCredits)
  lifestyle: 50000
};
/* Vastgesteld op 21 december 2026 (PRIJZEN.md par. 10): 1 credit is 1 eurocent
   inkoopwaarde aan EXTERNE modellen. De eigen modelserver kost geen credits. */

/* De bundels. Alleen capaciteit en een naam -- geen model, geen tokens. De
   prijs ontbreekt met opzet: die wordt gerekend uit de inkoopkant, en die laag
   bestaat nog niet. Een verzonnen bedrag hier zou precies de fout zijn die
   PRIJZEN.md par. 4.12 beschrijft. */
const BUNDELS = { __proto__: null,
  'ai-s': { id: 'ai-s', naam: 'AI Extra S', credits: 1000, wat: 'een kleine aanvulling' },
  'ai-m': { id: 'ai-m', naam: 'AI Extra M', credits: 5000, wat: 'een normale zakelijke aanvulling' },
  'ai-l': { id: 'ai-l', naam: 'AI Extra L', credits: 25000, wat: 'zwaar gebruik' },
  'ai-xl': { id: 'ai-xl', naam: 'AI Enterprise', credits: null, wat: 'overeengekomen capaciteit' }
};

const BELEID = { __proto__: null, STOP: 'STOP', VRAAG_MIJ: 'VRAAG_MIJ', AUTO_AANVULLEN: 'AUTO_AANVULLEN', CONTRACT: 'CONTRACT' };

// bij welk deel van het tegoed er gewaarschuwd wordt
const WAARSCHUWING = 0.8;

/* De tabel zoals hij NU geldt. Een eigenaar kan een getal zetten zonder
   codewijziging met RTG_AI_TEGOED (JSON, credits per trede); wat je niet zet,
   blijft staan, en onzin valt terug op de ingebouwde tabel. Sinds 22 december
   2026 is dit de ENIGE tabel voor extern AI-gebruik: het oude AI-budget per
   persoon (../../../ai-budget.js) leest hieruit en heeft geen eigen bedragen
   meer (PRIJZEN.md par. 10.5). */
function tabel() {
  if (!process.env.RTG_AI_TEGOED) return INBEGREPEN;
  try {
    const eigen = JSON.parse(process.env.RTG_AI_TEGOED);
    const uit = {};
    for (const pas of Object.keys(INBEGREPEN)) {
      const v = eigen && eigen[pas];
      uit[pas] = (v === null || (Number.isFinite(Number(v)) && Number(v) >= 0 && v !== '' && v !== true))
        ? (v === null ? null : Number(v)) : INBEGREPEN[pas];
    }
    return uit;
  } catch (e) { return INBEGREPEN; }
}

function inbegrepenVoor(pas) {
  const v = eigenVeld(tabel(), String(pas || ''));
  return v === undefined ? 0 : v;
}

module.exports = { INBEGREPEN, BUNDELS, BELEID, WAARSCHUWING, inbegrepenVoor, tabel };
