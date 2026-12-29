/* ============================================================================
   DE GRENS PER PERSOON OP EXTERNE AI -- EEN LAAG MET HET AI-TEGOED.

   Er stonden al twee grenzen op de modelkraan, en allebei missen ze iets:

     ./ai-meter.js  telt het HELE HUIS en draait dicht op een dagbedrag. Dat
                    vangt een lek, maar pas als iedereen er last van heeft.
     ./ai-rem.js    telt aanroepen per MINUUT per IP. Dat vangt een uitschieter,
                    maar een script dat netjes 59 per minuut doet loopt door.

   Wat er tussen zat: een grens die bij de PERSOON hoort. Die staat hier.

   EEN LAAG, SINDS 22 DECEMBER 2026 (PRIJZEN.md par. 10.5). Tot die dag had dit
   bestand een eigen tabel in centen en een eigen teller, naast het AI-tegoed
   in credits (./kern/commercie/tegoed.js). Twee lagen met hetzelfde getal
   lopen uiteen, en erger: een lid dat een bundel kocht, kreeg er hier niets
   bij. Nu is het tegoed de ENIGE bron. Dit bestand doet nog drie dingen die
   het tegoed niet kan weten:
     - WIE dit is, uit de sessie van het verzoek (./ai-context.js);
     - of dit pad de RTFoundation is, die nooit sluit;
     - wat de aanroep kostte, omgerekend van dollar naar credits.
   1 credit = 1 eurocent inkoop aan EXTERNE modellen; de eigen modelserver
   komt hier niet langs.

   EEN IP IS GEEN PERSOON. Een lid telt op sess.key ('user-<id>'), pseudoniem,
   dezelfde houder als de tegoedroute. Wie niet is ingelogd telt op het IP en
   krijgt het gratis-tegoed (nul: geen externe AI), anders is uitloggen de
   manier om er onderuit te komen.

   DE FOUNDATION SLUIT NOOIT, MAAR TELT WEL -- apart, en niet van iemands
   credits af (./kern/commercie/tegoed/gedaan.js). Alleen het huisplafond kan
   die aanroepen nog stoppen.

   EN WAT DIT NIET IS: geen aftelteller, en geen verkooptrechter. Het bericht
   bij een leeg tegoed noemt met opzet geen andere pas (CLAUDE.md, LIFE.md).
   ========================================================================== */
'use strict';
const ctx = require('./ai-context');
const beleid = require('./ai-budget-beleid');
const { pasVan, vrijgesteldPad, usdNaarEuro, koers } = beleid;

/* De houder in het tegoed. Een lid: zijn sess.key, precies zoals de route
   /api/member/ai/tegoed hem gebruikt -- anders zien lid en kraan twee
   verschillende standen. Zonder sessie het IP, met een voorvoegsel zodat een
   IP nooit een lidsleutel kan raken. */
function sleutelVan(sessie, ip) {
  if (sessie && sessie.key) return String(sessie.key);
  return ip ? 'ip:' + ip : null;
}

/* Het tegoed wordt INGESPOTEN zodat dit los te beproeven is; zonder komt het
   uit ./db. Laat-gebonden: ai-budget wordt geladen voordat de opslag klaar is. */
let tegoedHaak = null;
let standaard = null;
function zetTegoed(haak) { tegoedHaak = haak; }
function tegoed() {
  if (tegoedHaak) return tegoedHaak();
  if (!standaard) {
    const { db, save } = require('./db');
    standaard = require('./kern/commercie/tegoed').maakTegoed({ db, save });
  }
  return standaard;
}

function wieIs(opties) {
  const o = opties || {};
  const sessie = o.sessie !== undefined ? o.sessie : ctx.sessie();
  const ip = o.ip !== undefined ? o.ip : ctx.ip();
  return { sleutel: sleutelVan(sessie, ip), pas: pasVan(sessie) };
}

/* Mag deze persoon nog een EXTERNE aanroep doen? De vraag gaat VOORAF; wat de
   aanroep kost is pas achteraf bekend en wordt dan in boek() geboekt. Wie
   precies op nul zit, mag niet meer: het tegoed is op. */
function magNog(opties) {
  const o = opties || {};
  const vrij = o.vrijgesteld !== undefined ? o.vrijgesteld : vrijgesteldPad(ctx.pad());
  if (vrij) return { mag: true, vrijgesteld: true };
  /* Een medewerker of de eigenaar heeft geen ledensessie en zou anders op zijn
     IP als GRATIS tellen -- zonder externe AI. Kantoorwerk is werk van het
     huis: het huisplafond is de grens, net als bij achtergrondwerk. */
  if (o.kantoor !== undefined ? o.kantoor : ctx.kantoor()) return { mag: true, kantoor: true };
  const { sleutel, pas } = wieIs(o);
  /* Geen verzoek eromheen: een achtergrondtaak of een script. Die horen
     niemands tegoed op te maken; voor hen is het huisplafond de grens. */
  if (!sleutel) return { mag: true, buitenVerzoek: true };
  const s = tegoed().stand(sleutel, pas);
  if (s.contractueel) return { mag: true, pas, contractueel: true };
  return { mag: s.rest > 0, pas, verbruiktCredits: s.verbruikt, totaalCredits: s.inbegrepen + s.bijgekocht };
}

/* Boek wat deze aanroep kostte. `usd` komt uit ai-meter.kostenVan(). */
function boek(usd, opties) {
  const o = opties || {};
  if (o.kantoor !== undefined ? o.kantoor : ctx.kantoor()) return null;   // huiswerk: de meter telt het
  const { sleutel, pas } = wieIs(o);
  if (!sleutel) return null;
  const credits = usdNaarEuro(usd) * 100;
  const vrij = o.vrijgesteld !== undefined ? o.vrijgesteld : vrijgesteldPad(ctx.pad());
  return tegoed().boekGedaan(sleutel, pas, credits, { vrij });
}

/* De stand van EEN persoon, voor een eerlijk bericht. Geen scherm hoort dit
   als aftelteller te tonen -- zie de kop. */
function stand(opties) {
  const uit = magNog(Object.assign({}, opties, { vrijgesteld: false }));
  if (uit.buitenVerzoek) return null;
  return {
    pas: uit.pas,
    contractueel: !!uit.contractueel,
    verbruiktCredits: uit.verbruiktCredits == null ? null : Math.round(uit.verbruiktCredits),
    totaalCredits: uit.totaalCredits == null ? null : uit.totaalCredits,
    op: !uit.mag,
    koers: koers(),
    koersPeildatum: beleid.KOERS_PEILDATUM,
    let: 'schatting: de aanbieders factureren in dollar, dit rekent om tegen een vaste koers'
  };
}

/* Het bericht bij een leeg tegoed. Het noemt met opzet GEEN andere pas. */
const BERICHT = 'Je AI-tegoed voor deze periode is op. De rest van RTG werkt gewoon door: ' +
  'navigatie, schermen en workflows blijven beschikbaar, en je kunt alles ook handmatig doen.';

/* De rijen van deze maand, voor het kostenluik. */
function alleTellingen() { return tegoed().alleRijen(); }

module.exports = { magNog, boek, stand, sleutelVan, zetTegoed, alleTellingen, BERICHT, beleid };
