/* BankingOS, het rekenwerk: van goedgekeurde nulmeting naar nettobesparing en recht.

   Alles in gehele centen, met BigInt zodra er een verhouding in zit, en zonder klok,
   opslag of model. De bank kan elke uitkomst dus narekenen met alleen de export.

   HET RECHT IS CUMULATIEF OVER DE HELE OVEREENKOMST (BANKINGOS.md par. 4). Een slechte
   maand of een verliesgevend project telt mee tegen de goede. Wat nog niet vaststaat
   telt uitsluitend in het NADEEL van RTG: een open plus is nul, een open min is een min. */
'use strict';
const SOORT_AFTREK = ['implementatie', 'migratie', 'infrastructuur', 'operationeel', 'transitie', 'niet-toerekenbaar', 'correctie'];
const B = n => BigInt(n);

const maandnr = m => /^\d{4}-(0[1-9]|1[0-2])$/.test(m || '') ? Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1 : null;
const maandVan = n => Math.floor(n / 12) + '-' + String(n % 12 + 1).padStart(2, '0');
const maanden = (van, tot) => maandnr(tot) - maandnr(van) + 1;

/* Symmetrisch afronden: een halve cent gaat van nul af, voor winst en verlies gelijk. */
function deel(teller, noemer) {
  const min = teller < 0n, t = min ? -teller : teller, uit = (2n * t + noemer) / (2n * noemer);
  return Number(min ? -uit : uit);
}

/* Wat een post in deze periode ZOU hebben gekost. Alleen het variabele deel loopt met het
   volume mee; de vaste kosten alleen met de tijd. De index is vooraf afgesproken. */
function normkosten(post, nul, periode) {
  const v = post.variabelBps, nB = maanden(nul.van, nul.tot), nP = maanden(periode.van, periode.tot);
  const v0 = nul.volume || 1, index = 10000 + (post.index ? periode.indexen[post.index].bps : 0);
  return deel(B(post.centen) * (B(10000 - v) * B(nP) * B(v0) + B(v) * B(periode.volume) * B(nB)) * B(index),
    B(10000) * B(nB) * B(v0) * B(10000));
}

function berekenPeriode(nul, periode) {
  const posten = nul.posten.map(p => {
    const w = periode.werkelijk.find(x => x.post === p.id), ref = normkosten(p, nul, periode);
    return { post: p.id, naam: p.naam, referentieCenten: ref, werkelijkCenten: w.centen, verschilCenten: ref - w.centen };
  });
  const som = (l, k) => l.reduce((n, x) => n + x[k], 0);
  const referentieCenten = som(posten, 'referentieCenten'), werkelijkCenten = som(posten, 'werkelijkCenten');
  const aftrek = Object.fromEntries(SOORT_AFTREK.map(s => [s, som(periode.aftrek.filter(a => a.soort === s), 'centen')]));
  const brutoCenten = referentieCenten - werkelijkCenten, nettoCenten = brutoCenten - som(periode.aftrek, 'centen');
  if (![referentieCenten, werkelijkCenten, nettoCenten].every(Number.isSafeInteger)) throw new RangeError('Bedrag buiten het rekenbereik.');
  const kwaliteit = nul.kwaliteit.map(k => {
    const waarde = periode.kwaliteit[k.id];
    return { id: k.id, naam: k.naam, grens: k.grens, richting: k.richting, waarde,
      gehaald: k.richting === 'max' ? waarde <= k.grens : waarde >= k.grens };
  });
  return { posten, referentieCenten, werkelijkCenten, brutoCenten, aftrek, nettoCenten, kwaliteit,
    kwaliteitGehaald: kwaliteit.every(k => k.gehaald) };
}

/* Het hoogste bedrag dat een goedkeurder mag vaststellen. Is een afgesproken grens voor
   kwaliteit of veiligheid gebroken, dan levert die periode niets op. */
const hoogstens = r => r.kwaliteitGehaald ? r.nettoCenten : Math.min(0, r.nettoCenten);

/* Naar beneden, op het CUMULATIEVE bedrag: afronding kan zich nooit opstapelen bij RTG. */
function recht(nettoCenten, voorwaarden) {
  if (nettoCenten <= 0) return 0;
  const r = Number(B(nettoCenten) * B(voorwaarden.bps) / 10000n);
  return voorwaarden.maxVergoedingCenten == null ? r : Math.min(r, voorwaarden.maxVergoedingCenten);
}

/* Wat telt een periode mee? `vast` = wat de bank heeft goedgekeurd. `zeker` = daarvan wat
   nu onbetwist is, met een lopende correctie alleen als die lager uitkomt. */
function telt(p) {
  const vast = p.besluit ? p.besluit.centen : 0;
  let zeker = vast - (p.geschil ? p.geschil.centen : 0);
  if (p.meting && !p.meting.besloten) zeker = Math.min(zeker, p.meting.uitkomst.nettoCenten);
  return { vast, zeker };
}

function stand(o, gefactureerdCenten) {
  const projecten = Object.values(o.projecten || {}).filter(p => p.nulmetingen.some(n => n.stand === 'goedgekeurd'));
  /* Factureren kan pas tot en met de maand die ELK lopend project heeft gemeten. Anders
     lag een verliesgevend project stil terwijl het winstgevende werd afgerekend. */
  let gedekt = Infinity;
  for (const p of projecten) {
    const einde = maandnr(p.tot), laatste = p.perioden.length ? maandnr(p.perioden[p.perioden.length - 1].tot) : maandnr(p.van) - 1;
    if (laatste < Math.min(einde, maandnr(o.einde || o.voorwaarden.tot))) gedekt = Math.min(gedekt, laatste);
  }
  let vast = 0, zeker = 0, wacht = 0, betwist = 0, bruto = 0, referentieTotaal = 0, werkelijk = 0, aftrek = 0;
  for (const p of projecten) for (const q of p.perioden) {
    const t = telt(q), m = q.besluit ? q.besluit.uitkomst : null;
    vast += t.vast;
    zeker += maandnr(q.tot) <= gedekt ? t.zeker : Math.min(0, t.zeker);
    betwist += q.geschil ? q.geschil.centen : 0;
    if (q.meting && !q.meting.besloten) wacht += q.meting.uitkomst.nettoCenten;
    if (m) { bruto += m.brutoCenten; referentieTotaal += m.referentieCenten; werkelijk += m.werkelijkCenten; aftrek += m.brutoCenten - m.nettoCenten; }
  }
  const rechtVast = recht(vast, o.voorwaarden), rechtZeker = recht(zeker, o.voorwaarden);
  /* Crediteren volgt het vastgestelde bedrag, factureren alleen het onbetwiste. Een geschil
     dat nog loopt, houdt dus een factuur tegen maar maakt geen creditnota. */
  const verschilCenten = rechtVast < gefactureerdCenten ? rechtVast - gefactureerdCenten
    : Math.max(0, rechtZeker - gefactureerdCenten);
  return { referentieCenten: referentieTotaal, werkelijkCenten: werkelijk, brutoCenten: bruto, aftrekCenten: aftrek,
    nettoGoedgekeurdCenten: vast, nettoFactureerbaarCenten: zeker, nettoOngeverifieerdCenten: wacht, betwistCenten: betwist,
    rechtCenten: rechtZeker, gefactureerdCenten, verschilCenten,
    voordeelBankCenten: vast - gefactureerdCenten, gemetenTotEnMet: Number.isFinite(gedekt) ? maandVan(gedekt) : null };
}

module.exports = { SOORT_AFTREK, maandnr, maandVan, maanden, normkosten, berekenPeriode, hoogstens, recht, telt, stand };
