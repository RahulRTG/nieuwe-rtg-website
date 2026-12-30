/* Kern-module "geldregie": RTG bepaalt de geldkant van het platform, vanuit
   de boardroom en binnen het model van de voorwaarden.

   - PASPRIJZEN: de maandbijdragen van de passen, volgens de ladder in
     kern/pasladder.js. De gratis app is en blijft gratis (vast 0); RTG stelt de
     RTG Pass en Business Lite in, maar nooit onder de bodem van hun trede; de
     Business Pass en de Lifestyle Pass zijn contractueel en dragen alleen een
     "vanaf". De bedragen zijn ex btw en 30% gaat naar de RTFoundation; het
     publieke endpoint voedt o.a. de voorwaardenpagina, dus wat de boardroom zet
     is meteen overal het geldende bedrag.
   - PARTNERVERGOEDING: nul, en dat is een eigenschap van het product en geen
     instelling (kern/commercie/vergoeding.js). Wat RTG wel in rekening brengt
     zijn benoemde diensten -- betaaldienst, bemiddeling, tickets, inrichting --
     en die heten nergens meer "commissie".
   - LEDENVOORDEEL: van de zaak zelf (kern/ledenvoordeel.js). RTG leest het hier
     alleen en stelt het niet in.

   maakGeldregie(state) volgt het vaste kern-patroon. */

const vergoeding = require('./commercie/vergoeding');
const ledenvoordeel = require('./ledenvoordeel');

const PAS_MAX_CENTEN = 10000000; // 100.000 euro per maand als bovengrens

function maakGeldregie({ db, save }) {
  function d() {
    if (!db.data.geldregie || typeof db.data.geldregie !== 'object')
      db.data.geldregie = { pasprijzen: {}, commissies: { standaard: {}, perZaak: {} } };
    const g = db.data.geldregie;
    if (!g.pasprijzen) g.pasprijzen = {};
    if (!g.commissies) g.commissies = { standaard: {}, perZaak: {} };
    if (!g.commissies.standaard) g.commissies.standaard = {};
    if (!g.commissies.perZaak) g.commissies.perZaak = {};
    return g;
  }

  const { pasprijzen, pasprijsZet } = require("./geldregie/pasprijzen")({ d, save, PAS_MAX_CENTEN });

  /* ---- partnervergoeding: NUL, en dat is geen instelling ----
     De generieke commissieknop is weg (20 augustus 2026). Hij stond op 12
     procent standaard, tot 30 procent per genre of per zaak, terwijl de
     partnervoorwaarden 0% beloofden en twee schermen hard "EUR 0,00" printten.
     Vier antwoorden op een vraag. De reden en de vier vergoedingssoorten die er
     WEL zijn, staan in kern/commercie/vergoeding.js.

     commissieVoor blijft bestaan omdat de aanroepers hem kennen; hij geeft nu
     altijd nul. Zo hoeft geen enkele beller te weten dat dit is veranderd, en
     kan er ook geen beller achterblijven die nog een oud tarief leest. */
  function commissieVoor(s) {
    if (!s) return null;
    return vergoeding.commissieVoor(s);
  }
  function commissieZet() {
    return { status: 400, error: vergoeding.waaromGeenCommissie() };
  }

  /* ---- ledenvoordeel: van de ZAAK, en niet van deze knop ----
     Hier stond een percentage per genre dat RTG bijlegde. Sinds het besluit van
     29 december 2026 kiest elke zaak zelf (kern/ledenvoordeel.js). Net als de
     commissieknop weigert deze met uitleg; het overzicht toont wie meedoet. */
  function kortingZet() {
    return { status: 400, error: 'Een zaak bepaalt zelf of zij ledenvoordeel geeft en hoeveel; RTG stelt dat niet in.' };
  }

  /* ---- de betaaldienst: transactiekosten, DIRECT bij de ondernemer ----
     Geen verzamelfactuur achteraf: elke kassabetaling via RTG Pay verrekent
     de kosten van de betaaldienst meteen op de rekening van de zaak, als
     eigen grootboekregel naast de ontvangst. RTG stelt het tarief (vaste
     voet + percentage) vanuit de boardroom; het lid merkt er niets van. */
  function betaaldienst() {
    const t = d().betaaldienst || {};
    return { vastCenten: Number.isFinite(t.vastCenten) ? t.vastCenten : 10,
      pct: Number.isFinite(t.pct) ? t.pct : 1 };
  }
  function betaaldienstZet(data) {
    const vast = Math.round(Number(data.vastCenten));
    const pct = Number(data.pct);
    if (!Number.isFinite(vast) || vast < 0 || vast > 1000) return { status: 400, error: 'De vaste voet is 0 tot 1000 centen.' };
    if (!Number.isFinite(pct) || pct < 0 || pct > 5) return { status: 400, error: 'Het percentage is 0 tot 5.' };
    d().betaaldienst = { vastCenten: vast, pct: Math.round(pct * 100) / 100 };
    save();
    return { status: 200, ok: true, ...d().betaaldienst };
  }
  // de kosten voor een kassabetaling van dit aantal centen (nooit meer dan het bedrag)
  function betaaldienstKosten(centen) {
    const c = Math.round(Number(centen) || 0);
    if (c <= 0) return 0;
    const t = betaaldienst();
    return Math.min(c, t.vastCenten + Math.round(c * t.pct / 100));
  }

  /* ---- de AI-inkoopkosten: de basis onder de bundelprijzen ----
     Wat capaciteit RTG werkelijk kost, per 1000 credits. Alleen de boardroom
     weet dat, want alleen daar is bekend wat er wordt betaald. Staat er niets,
     dan is er GEEN bundelprijs -- en dat is een antwoord, geen fout
     (kern/commercie/bundelprijs.js). */
  function aiInkoop() {
    const t = d().aiInkoop || {};
    return { inkoopCentenPer1000: Number.isFinite(t.inkoopCentenPer1000) ? t.inkoopCentenPer1000 : null };
  }
  function aiInkoopZet(data) {
    const c = Math.round(Number((data || {}).centenPer1000));
    if (!Number.isFinite(c) || c < 0 || c > 100000)
      return { status: 400, error: 'Geef de inkoopkosten in centen per 1000 credits (0 tot 100.000).' };
    d().aiInkoop = { inkoopCentenPer1000: c };
    save();
    return { status: 200, ok: true, ...aiInkoop() };
  }

  /* ---- het boardroom-overzicht: alles op een bord ---- */
  function overzicht() {
    const g = d();
    return { status: 200,
      pasprijzen: pasprijzen().passen,
      ledenvoordeel: db.data.suppliers.filter(s => ledenvoordeel.pctVan(s))
        .map(s => ({ code: s.code, naam: s.name, pct: ledenvoordeel.pctVan(s) })),
      betaaldienst: betaaldienst(),
      aiInkoop: aiInkoop(),
      aiBundels: require('./commercie/bundelprijs').lijst(aiInkoop()),
      /* Geen commissietabel meer: er valt niets te zetten. Wat er wel is, zijn
         de benoemde vergoedingssoorten -- de boardroom hoort te kunnen lezen
         wat RTG een partner in rekening brengt en waarvoor. */
      partnervergoeding: { overOmzet: vergoeding.PARTNER_COMMISSIE, uitleg: vergoeding.waaromGeenCommissie() },
      vergoedingssoorten: vergoeding.soorten(),
      genres: Object.entries(db.data.supplierTypes).map(([id, t]) => ({ id, label: t.label, icon: t.icon })),
      zaken: db.data.suppliers.map(s => ({ code: s.code, naam: s.name, genre: s.type, rate: commissieVoor(s) })) };
  }

  // Eén beperkte instelinterface voor de bevoegde kantoren en technische boardroom.
  // De setterregels blijven hier; uitlezen en afrekenen staan daarbuiten.
  return { geldPasprijzen: pasprijzen,
    geldInstellingen: Object.freeze({ pasprijsZet, commissieZet, kortingZet }),
    geldOverzicht: overzicht, commissieVoor,
    geldBetaaldienst: betaaldienst, geldBetaaldienstZet: betaaldienstZet, betaaldienstKosten,
    geldAiInkoop: aiInkoop, geldAiInkoopZet: aiInkoopZet };
}

module.exports = { maakGeldregie };
