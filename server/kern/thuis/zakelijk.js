/* RTG Thuis, deel "zakelijk": de COMMERCIELE TAK voor leveranciers.

   Een prive-host verhuurt zijn eigen huis: geen btw, geen commissie, en het
   lid betaalt 0% servicekosten. Een zaak die beroepsmatig verhuurt is iets
   anders, en dat moet je ook zo behandelen:
   - op een commerciele overnachting hoort logies-btw. Het percentage komt
     uit de landtabel die de Regelwacht bijhoudt, dus het klopt overal ter
     wereld en het blijft kloppen;
   - een zaak mag een portefeuille draaien in plaats van een enkel huis;
   - langverblijf (zakenreis, project, relocatie) rekent vanaf 28 nachten op
     een maandtarief in plaats van de nachtprijs;
   - een zakelijke gast kan op factuur boeken, met een kostenplaats erbij;
   - RTG rekent NUL commissie over de omzet van de zaak, net als overal
     (kern/commercie/vergoeding.js), en het lid betaalt 0% servicekosten. Tot
     20 augustus 2026 was dit de enige plek waar wel een commissie werd
     afgetrokken -- met een eigen terugval van 10% en over het tarief van het
     eerste huis van de host. Dat was in strijd met de partnervoorwaarden.

   Wat we nooit doen: beweren dat er al betaald is. De gast betaalt vooraf via
   RTG Pay en de zaak krijgt het geld 1 dag na vertrek (./geldvrij.js), met een
   factuur voor de gast. Zonder RTG Pay spreken zij het zelf af.
   Krijgt de gedeelde ctx van kern/thuis/index.js. */
const vergoeding = require('../commercie/vergoeding');
const { eigenVeld } = require('../util');

module.exports = (ctx) => {
  const { save, schoon, huizen, boekingen, nachten, TYPES, LANDEN, findSupplier, hostNaam, ratingVan } = ctx;

  const getal = (v, min, max, std) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : std; };
  const isZaak = h => String((h && h.host) || '').startsWith('zaak:');
  const codeVan = h => String(h.host).slice(5);
  /* Commercieel = een zaak die de tak heeft aangezet. Een lid-host blijft
     altijd prive verhuren, ook als hij tien huizen heeft. */
  const commercieel = h => !!(h && h.zakelijk && h.zakelijk.aan && isZaak(h));

  /* Het logies-btw-tarief van het land, uit de landtabel van de Regelwacht.
     Kent het land geen logiestarief, dan rekenen we eerlijk met 0. */
  function logiesBtw(land) {
    const L = LANDEN && LANDEN[String(land || '')];
    const t = L && L.tarieven && Number(L.tarieven.logies);
    return Number.isFinite(t) ? Math.max(0, Math.min(30, t)) : 0;
  }
  const landNaam = land => ((LANDEN && LANDEN[String(land || '')]) || {}).naam || null;

  /* De partnervergoeding over omzet is NUL, hier net zo goed als overal
     (kern/commercie/vergoeding.js). Dit was de enige plek op het platform waar
     een commissie ook echt van een partneruitbetaling werd afgetrokken -- met
     een eigen terugval van 10 procent terwijl de standaard elders 12 was, en
     berekend over het tarief van het EERSTE huis van de host. Drie fouten in
     vier regels, en ze bestonden alleen omdat het tarief op vier plekken woonde.

     De functie blijft staan zodat het commerciele profiel en het
     omzetoverzicht hun veld houden; het antwoord is nul. */
  function commissiePct() { return vergoeding.PARTNER_COMMISSIE * 100; }

  /* ---------- het commerciele profiel van een huis ---------- */
  function zakelijkZet(hostVlag, id, data) {
    const h = eigenVeld(huizen(), String(id || ''));
    if (!h || h.host !== hostVlag) return { status: 404, error: 'Dit huis beheert u niet.' };
    if (!isZaak(h)) return { status: 403, error: 'De commerciele tak is voor zaken. Een prive-host verhuurt zonder btw.' };
    data = data || {};
    h.zakelijk = {
      aan: data.aan !== false,
      opFactuur: data.opFactuur === true,
      maandprijs: getal(data.maandprijs, 0, 200000, 0),
      doelgroep: schoon(data.doelgroep, 80),
      contact: schoon(data.contact, 80)
    };
    save();
    return { ok: true, huis: profiel(h) };
  }

  function profiel(h) {
    const pct = logiesBtw(h.land);
    return {
      id: h.id, titel: h.titel, plaats: h.plaats, land: h.land, landNaam: landNaam(h.land),
      type: h.type, typeLabel: TYPES[h.type] || h.type, prijs: h.prijs, live: !!h.live,
      zakelijk: Object.assign({ aan: false, opFactuur: false, maandprijs: 0, doelgroep: '', contact: '' }, h.zakelijk || {}),
      commercieel: commercieel(h),
      btwPct: pct,
      btwTekst: pct
        ? 'Logies-btw ' + pct + '% in ' + (landNaam(h.land) || 'dit land') + ', uit de landtabel die de Regelwacht bijhoudt.'
        : 'In dit land staat er geen apart logiestarief; er wordt geen btw op de overnachting gerekend.',
      commissiePct: commissiePct(h)
    };
  }

  /* ---------- de prijsopbouw van een commercieel verblijf ----------
     Bovenop de gewone opbouw (nachten, week-/maandkorting, schoonmaak,
     0% servicekosten): het maandtarief bij langverblijf en de logies-btw.
     Een prive-huis gaat hier ongewijzigd doorheen. */
  function zakelijkOpbouw(h, n, p) {
    if (!commercieel(h)) return p;
    const z = h.zakelijk;
    const uit = Object.assign({}, p);
    if (z.maandprijs > 0 && n >= 28) {
      const perNacht = Math.round(z.maandprijs / 30 * 100) / 100;
      uit.perNacht = perNacht;
      uit.basis = Math.round(perNacht * n * 100) / 100;
      uit.kortingPct = 0;
      uit.korting = 0;
      uit.langverblijf = { maandprijs: z.maandprijs, perNacht,
        tekst: 'Langverblijf: vanaf 28 nachten geldt het maandtarief van de zaak, niet de nachtprijs.' };
    }
    const excl = Math.round((uit.basis - uit.korting + uit.schoonmaak) * 100) / 100;
    const sp = ctx.servicePct ? ctx.servicePct() : 0;
    const sk = sp ? Math.round((uit.basis - uit.korting) * sp) / 100 : 0;
    const pct = logiesBtw(h.land);
    const btw = Math.round(excl * pct) / 100;
    uit.serviceKosten = sk;
    uit.serviceTekst = sp ? sp + '% servicekosten' : '0% servicekosten voor leden -- bij RTG betaal je wat de host vraagt';
    uit.zakelijk = true;
    uit.exclBtw = excl;
    uit.btwPct = pct;
    uit.btw = btw;
    uit.btwTekst = pct
      ? 'Logies-btw ' + pct + '% (' + (landNaam(h.land) || h.land) + '), automatisch uit de landtabel.'
      : 'Geen logies-btw in dit land.';
    uit.opFactuur = !!z.opFactuur;
    uit.totaal = Math.round((excl + btw + sk) * 100) / 100;
    return uit;
  }

  /* ---------- het commerciele bord van de zaak ----------
     Wat de zaak wil weten en wat de boekhouder van haar vraagt: omzet
     exclusief btw, de af te dragen logies-btw, de partnercommissie en wat
     er netto overblijft. Alleen afgeronde verblijven tellen mee. */
  function zakelijkBord(hostVlag) {
    const mijn = Object.values(huizen()).filter(h => h.host === hostVlag);
    const comm = mijn.filter(commercieel);
    const ids = comm.map(h => h.id);
    const klaar = boekingen().filter(b => ids.includes(b.huisId) && b.status === 'uitgecheckt');
    const som = (f) => Math.round(klaar.reduce((s, b) => s + (Number(f(b)) || 0), 0) * 100) / 100;
    const excl = som(b => (b.prijsopbouw || {}).exclBtw != null ? b.prijsopbouw.exclBtw : (b.prijsopbouw || {}).totaal);
    const btw = som(b => (b.prijsopbouw || {}).btw);
    const bruto = Math.round((excl + btw) * 100) / 100;
    const pct = commissiePct();
    const commissie = Math.round(excl * pct) / 100;
    const nachtenTotaal = klaar.reduce((s, b) => s + nachten(b.van, b.tot), 0);
    return {
      ok: true,
      zaak: hostNaam(hostVlag),
      portefeuille: { huizen: mijn.length, commercieel: comm.length, live: comm.filter(h => h.live).length },
      verblijven: klaar.length, nachten: nachtenTotaal,
      omzetExclBtw: excl, btwAfTeDragen: btw, omzetInclBtw: bruto,
      commissiePct: pct, commissie, nettoUitbetaling: Math.round((excl - commissie) * 100) / 100,
      opFactuur: klaar.filter(b => b.opFactuur).length,
      huizen: comm.map(profiel),
      uitleg: 'Het lid betaalt ' + (ctx.servicePct ? ctx.servicePct() : 0) + '% servicekosten en RTG rekent over deze verblijven geen commissie; u draagt alleen de logies-btw af. ' + (ctx.geld.pay() ? 'Het geld komt 1 dag na vertrek op uw zaaksaldo.' : 'RTG rekent verblijven nog niet af. Spreek de betaling zelf af met uw gast.')
    };
  }

  const { mallAanbod } = require("./mallaanbod")({ huizen, commercieel, TYPES, hostNaam, landNaam, logiesBtw, ratingVan, servicePct: ctx.servicePct });

  return { thuisZakelijkZet: zakelijkZet, thuisZakelijkBord: zakelijkBord,
    thuisMallAanbod: mallAanbod, thuisCommercieel: commercieel,
    thuisZakelijkOpbouw: zakelijkOpbouw, thuisLogiesBtw: logiesBtw };
};
