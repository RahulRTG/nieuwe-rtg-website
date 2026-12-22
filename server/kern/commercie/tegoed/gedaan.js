/* VERBRUIK DAT AL GEDAAN IS.

   `verbruik()` in ../tegoed.js vraagt eerst `mag()` en boekt alleen wat is
   toegestaan. Bij een modelaanroep kan dat niet: wat een antwoord kost, is pas
   bekend als het antwoord er is. De vraag wordt dan VOORAF gesteld (is er nog
   tegoed?) en de rekening ACHTERAF geboekt -- hier. Weigeren helpt op dat
   moment niemand meer: de aanroep is gedaan en betaald.

   Twee dingen die dit anders maakt dan `verbruik()`:
     - Een deel van een credit telt. Een korte aanroep kost een fractie van een
       eurocent; afronden naar nul zou die aanroepen gratis maken.
     - Een VRIJGESTELDE aanroep (een Foundation-oppervlak: school, bijles, een
       kind) gaat niet van het tegoed af. Hij wordt apart geteld, zodat je ziet
       wat de Foundation kost, maar een ouder betaalt het schoolbord van zijn
       kind niet met zijn eigen credits. */
'use strict';

const rond = v => Math.round(v * 10000) / 10000;

function maakGedaan({ rijVan, save }) {
  return function boekGedaan(houder, pas, credits, opties) {
    const o = opties || {};
    const c = Math.max(0, Number(credits) || 0);
    const r = rijVan(houder, pas, o.contractCredits);
    if (o.vrij) r.vrijCredits = rond((Number(r.vrijCredits) || 0) + c);
    else r.verbruikt = rond((Number(r.verbruikt) || 0) + c);
    r.aanroepen = (Number(r.aanroepen) || 0) + 1;
    /* Niet stil (LAT.md regel 5): een uitgave die niet is bewaard, telt na een
       herstart niet mee. Melden, niet weigeren. */
    try { save(); } catch (e) { console.warn('[ai-tegoed] verbruik niet bewaard:', e && e.message); }
    return r;
  };
}

module.exports = { maakGedaan };
