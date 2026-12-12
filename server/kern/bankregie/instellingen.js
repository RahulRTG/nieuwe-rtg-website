/* Bankregie, deel "instellingen": de getallen waarmee de bank rekent -- de
   spaarrente, de standaard rood-staan-ruimte en de tarieven.

   Bewust naast de drie-standen-knop en niet erin. De knop verandert WAT RTG
   Bank is (en vraagt daarom vier ogen en een vergunning); dit verandert wat hij
   REKENT, en dat is dagelijks werk. Elke waarde heeft hier een bovengrens: een
   spaarrente of een tarief dat per ongeluk een factor honderd te hoog staat is
   geen instelling maar een storing. Krijgt de gedeelde ctx van
   kern/bankregie/index.js. */
'use strict';

const RENTE_BP_MAX = 2000;         // spaarrente tot 20% (basispunten); ruim, RTG stelt in
const ROOD_MAX_CENTEN = 5000000;   // rood staan tot 50.000 euro als bovengrens
const FOOI_MAX_CENTEN = 100000;    // een tarief is nooit meer dan 1000 euro

/* DE GRENZEN OM DE TWEE PLAFONDS, en die zijn hier scherper dan bij de andere
   getallen -- want dit zijn niet de getallen waarmee de bank REKENT maar de
   getallen waar een BESLUIT op rust (kern/bevoegdheid/lijst.js, WALLET_SALDO).

   De ondergrens van het walletplafond is geen smaak. Twee plekken rekenen erop
   dat een tekort altijd bij te laden is (het autolaad-pad in kern/pay/opladen.js),
   en dat klopt alleen zolang het plafond boven de grootste toegestane boeking
   ligt. Zakt hij daaronder, dan bestaat er een betaling die een lid niet meer
   kan dekken en faalt "EEN knop" -- stil, en alleen voor wie toevallig veel op
   zijn wallet heeft staan. Vandaar dat de ondergrens gelijk is aan MAX_CENTEN
   uit kern/pay/stand.js; die staat hier als eigen getal omdat de bankregie niets
   uit de betaallaag hoort te importeren, met een toets die de twee vergelijkt.

   De bovengrens is wel een keuze: hoe hoger het plafond, hoe zwakker de grond
   onder het besluit. Honderdduizend euro is ruim genoeg om nooit in de weg te
   zitten en laag genoeg om nog "een beperkt netwerk" te heten. */
const WALLET_PLAFOND_MIN = 500000;      // gelijk aan MAX_CENTEN: 5.000 euro per boeking
const WALLET_PLAFOND_MAX = 10000000;    // 100.000 euro per wallet
const PUNTEN_PLAFOND_MAX = 500000;      // 5.000 euro aan punten-tegoed

module.exports = (ctx) => {
  const { d, save } = ctx;

  function instellingenZet({ spaarrenteBp: rente, roodLimietEuro, tarieven, walletPlafondEuro, puntenPlafondEuro }) {
    const wijziging = {}, tariefWijziging = {};
    if (rente != null) {
      const bp = Math.round(Number(rente));
      if (!Number.isFinite(bp) || bp < 0 || bp > RENTE_BP_MAX) return { status: 400, error: 'De spaarrente moet tussen 0 en 20% liggen.' };
      wijziging.spaarrenteBp = bp;
    }
    if (roodLimietEuro != null) {
      const centen = Math.round(Number(roodLimietEuro) * 100);
      if (!Number.isFinite(centen) || centen < 0 || centen > ROOD_MAX_CENTEN) return { status: 400, error: 'De rood-staan-limiet moet tussen 0 en 50.000 euro liggen.' };
      wijziging.roodLimietCenten = centen;
    }
    if (tarieven && typeof tarieven === 'object') {
      for (const naam of ['sepaUitCenten', 'spoedCenten', 'passenCenten']) {
        if (tarieven[naam] == null) continue;
        const c = Math.round(Number(tarieven[naam]));
        if (!Number.isFinite(c) || c < 0 || c > FOOI_MAX_CENTEN) return { status: 400, error: 'Een tarief moet tussen 0 en 1000 euro liggen.' };
        tariefWijziging[naam] = c;
      }
    }
    if (walletPlafondEuro != null) {
      const centen = Math.round(Number(walletPlafondEuro) * 100);
      if (!Number.isFinite(centen) || centen < WALLET_PLAFOND_MIN || centen > WALLET_PLAFOND_MAX)
        return { status: 400, error: 'Het walletplafond moet tussen ' + (WALLET_PLAFOND_MIN / 100) +
          ' en ' + (WALLET_PLAFOND_MAX / 100) + ' euro liggen. Lager breekt het automatisch bijladen.' };
      wijziging.walletPlafondCenten = centen;
    }
    if (puntenPlafondEuro != null) {
      const centen = Math.round(Number(puntenPlafondEuro) * 100);
      if (!Number.isFinite(centen) || centen < 0 || centen > PUNTEN_PLAFOND_MAX)
        return { status: 400, error: 'Het punten-tegoedplafond moet tussen 0 en ' + (PUNTEN_PLAFOND_MAX / 100) + ' euro liggen.' };
      wijziging.puntenTegoedMaxCenten = centen;
    }
    // Keur de hele opdracht vóór de eerste wijziging, ook vóór luie defaults.
    const b = d();
    Object.assign(b, wijziging);
    Object.assign(b.tarieven, tariefWijziging);
    save();
    return { ok: true, spaarrenteBp: b.spaarrenteBp, roodLimietCenten: b.roodLimietCenten, tarieven: { ...b.tarieven },
      walletPlafondCenten: b.walletPlafondCenten, puntenTegoedMaxCenten: b.puntenTegoedMaxCenten };
  }

  return { instellingenZet };
};

module.exports.GRENZEN = { WALLET_PLAFOND_MIN, WALLET_PLAFOND_MAX, PUNTEN_PLAFOND_MAX };
