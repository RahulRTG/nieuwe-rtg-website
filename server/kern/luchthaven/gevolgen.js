/* DE GEVOLGEN VAN EEN ANDERE VLUCHT, over alle apps heen: het hotel, de tafel,
   het ticket, de afspraak, de rit en de eigen agenda van het lid, in een lijst
   en voordat er iets verandert.

   VIJF UITKOMSTEN, en elk zegt wie er aan zet is:
     gaat-mee   RTG regelt het zodra het lid akkoord geeft: de ritten van deze
                reis, en een andere kamer of tafel die niet duurder is
     keuze      RTG kan het regelen, maar het kost meer; het lid zet hem aan
     zelf       het botst, en alleen het lid of de zaak kan het verzetten
     nakijken   RTG weet te weinig om het te zeggen
     klopt      geen gevolg; het staat er wel, want "niet genoemd" leest als
                "vergeten"
   Een bron die niet te lezen was staat in `stil`: dan is de lijst niet compleet
   en zegt hij dat. Aanvragen loopt langs het domein zelf (`herstelVan`). */
'use strict';

const tz = require('../tijdzone');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const { weegTerug, N } = require('./gevolgen-terug');
const MIN = 60000, DAG = 86400000, VOORAF_MS = 2 * 60 * MIN, NA_DAGEN = 14;
const iso = ms => new Date(ms).toISOString();

/* Oud en nieuw komen binnen als tijden (./verbinding-beeld). Voor een verblijf
   telt de dag van landen; kennen we die niet, dan de dag van vertrek. */
const landt = v => v.landt || v.datum;
const nachten = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAG);

/* Puur: een onderdeel, de oude en de nieuwe vlucht (null = de reis vervalt). */
function weeg(x, oud, nieuw) {
  if (!nieuw) return { uitkomst: 'zelf', uitleg: 'Dit blijft staan. Annuleer het apart als u niet gaat.' };
  if (x.soort === 'verblijf') {
    const van = landt(oud), naar = landt(nieuw);
    if (x.tot && x.tot <= naar) return x.tot > nieuw.datum && nieuw.nummer && nieuw.nummer.includes(' + ')
      ? { uitkomst: 'nakijken', uitleg: 'Dit verblijf valt tijdens uw reis. Kijk of het bij uw overstap hoort.' }
      : { uitkomst: 'zelf', uitleg: 'Dit verblijf is voorbij voordat u aankomt.' };
    if (x.van >= van && x.van < naar) return { uitkomst: 'zelf', uitleg: 'U komt ' + N(nachten(x.van, naar)) + ' later aan. Vraag het hotel de kamer vast te houden.' };
    if (naar < van && x.van > naar) return { uitkomst: 'zelf', uitleg: 'U bent er ' + N(nachten(naar, x.van)) + ' eerder. Voor die tijd heeft u hier nog geen kamer.' };
    return { uitkomst: 'klopt', uitleg: 'Geen gevolg.' };
  }
  const o = Date.parse(oud.vertrekAt), n = Date.parse(nieuw.vertrekAt), land = nieuw.aankomstAt ? Date.parse(nieuw.aankomstAt) : null;
  if (!x.tijd) {
    const [a, b] = [oud.datum, nieuw.datum].sort();
    return x.van >= a && x.van <= b ? { uitkomst: 'nakijken', uitleg: 'Hier staat geen tijd bij. Kijk of het nog past.' } : { uitkomst: 'klopt', uitleg: 'Geen gevolg.' };
  }
  const [u, m] = x.tijd.split(':').map(Number), at = tz.moment(x.van, u * 60 + m).getTime();
  if (at >= n - VOORAF_MS && at < (land || n)) return { uitkomst: 'zelf', uitleg: 'Dit valt tijdens uw nieuwe vlucht of vlak ervoor.' };
  if (n > o && at >= o && at < n) return { uitkomst: 'zelf', uitleg: 'Op dit moment bent u nog niet vertrokken.' };
  if (n < o && at >= n && at < o) return { uitkomst: 'zelf', uitleg: 'Op dit moment bent u al op reis.' };
  if (!land && at >= n && x.van === nieuw.datum) return { uitkomst: 'nakijken', uitleg: 'We weten niet hoe laat u landt. Kijk of u dit haalt.' };
  return { uitkomst: 'klopt', uitleg: 'Geen gevolg.' };
}
const RANG = { zelf: 0, keuze: 1, 'gaat-mee': 2, nakijken: 3, klopt: 4 };
const dagen = (a, b) => nachten(landt(a), landt(b));

module.exports = (ctx) => {
  const { L, lagenVan, vervoerVan, herstelVan, polisVan } = ctx;
  const geld = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');
  /* Wat zegt de verzekeraar over deze wijziging? Alleen zijn eigen antwoord. */
  function verzekering(key, orderId, versie, oud, nieuw) {
    const rij = { soort: 'verzekering', titel: 'Uw reisverzekering', van: null, tijd: null, link: null, uitkomst: 'nakijken' };
    let p = null, kapot = false; try { p = polisVan().voorReis(key, orderId, versie, nieuw && nieuw.id, oud.datum); } catch (e) { kapot = true; }
    if (!p) return Object.assign(rij, { uitleg: kapot ? 'We konden uw reisverzekering nu niet lezen. Vraag het uw verzekeraar.'
      : 'RTG kent uw reisverzekering niet. Vraag uw verzekeraar of de wijziging gedekt is.' });
    Object.assign(rij, { titel: 'Reisverzekering bij ' + p.verzekeraar, polis: { stand: p.stand } });
    const u = p.uitkomst;
    if (!u) return Object.assign(rij, { uitleg: p.stand === 'open' ? 'Uw vraag ligt bij de verzekeraar. Wacht liever op het antwoord voordat u akkoord geeft.'
      : p.stand === 'antwoord' || !nieuw ? 'Over deze keuze heeft uw verzekeraar niets gezegd. Bel hem om het te vragen.' : 'U kunt vooraf vragen wat er gedekt is.' });
    return Object.assign(rij, { uitkomst: 'klopt', uitleg: 'Extra kosten ' + geld(u.totaal) + '. De verzekeraar zegt ' + geld(u.vergoed) + ' toe; u betaalt zelf ' + geld(u.zelf) + '.' +
      (u.vergoed && u.rechtstreeks ? ' Hij wil de zaken rechtstreeks betalen.' : '') });
  }
  const vluchtTijden = id => { const vb = V.verbinding(L(), id); return vb ? B.tijden(vb) : null; };

  /* Kan RTG het zelf oplossen? Dan staat de beste vervanger er al bij. Hij gaat
     vanzelf mee als hij niet duurder is; kost hij meer, dan kiest het lid. */
  function metVervanger(key, x, rij, oud, nieuw) {
    if (rij.uitkomst !== 'zelf' || !nieuw || landt(nieuw) === landt(oud)) return rij;
    let o = null; const n = dagen(oud, nieuw);
    try { const h = herstelVan(x.soort); o = h && h.opties(key, x.kenmerk, n).find(p => weeg(Object.assign({}, x, { van: p.van, tot: p.tot }), oud, nieuw).uitkomst !== 'zelf'); } catch (e) { o = null; }
    if (!o) return rij;
    return Object.assign(rij, { uitkomst: o.totaal > o.was ? 'keuze' : 'gaat-mee', vervang: { soort: x.soort, kenmerk: x.kenmerk, keuze: o.keuze, titel: o.titel, van: o.van, tot: o.tot || null, tijd: o.tijd || null, totaal: o.totaal, was: o.was },
      uitleg: 'RTG vraagt dit voor u aan. Uw oude boeking blijft staan tot de nieuwe is bevestigd.' });
  }

  /* `boekingen` zijn de eigen vluchtboekingen van deze order; die staan ook in
     de bronnen en horen niet als gevolg van zichzelf terug te komen. */
  function gevolgen(key, orderId, boekingen, oud, nieuw, versie, terug) {
    const stil = [], regels = [];
    const eigen = new Set(boekingen), datums = [oud.datum, (nieuw || oud).datum].sort(), weging = terug ? weegTerug : weeg;
    const totEn = iso(Date.parse(datums[1]) + (terug ? 0 : NA_DAGEN) * DAG).slice(0, 10);
    /* Wie net na middernacht terugvliegt, checkte de dag ervoor uit. */
    const vanAf = iso(Date.parse(datums[0]) - (terug ? DAG : 0)).slice(0, 10);
    for (const [naam, lees] of Object.entries(lagenVan(key))) {
      let rijen; try { rijen = lees(); } catch (e) { stil.push(naam); continue; }
      if (rijen.onvolledig) stil.push(naam);
      for (const x of rijen) if (!eigen.has(x.kenmerk) && x.van && x.van <= totEn && (x.tot || x.van) >= vanAf) {
        const h = herstelVan(x.soort);
        if (h && h.verborgen(x.kenmerk)) continue;
        const rij = Object.assign({ soort: x.soort, titel: x.titel, van: x.van, tijd: x.tijd || null, link: x.link }, weging(x, oud, nieuw));
        regels.push(terug ? rij : metVervanger(key, x, rij, oud, nieuw));
      }
    }
    let vervoer = { regels: [], bijkomend: 0 };
    if (!terug) try { vervoer = vervoerVan().heelGevolg(key, orderId, nieuw); } catch (e) { stil.push('vervoer'); }
    if (!nieuw || nieuw.id !== oud.id) regels.push(verzekering(key, orderId, versie, oud, nieuw));
    return { regels: regels.concat(vervoer.regels).sort((a, b) => RANG[a.uitkomst] - RANG[b.uitkomst]), bijkomend: vervoer.bijkomend, stil };
  }
  /* Na het akkoord: de gekozen vervangers aanvragen. Elk apart: lukt er een niet,
     dan staat de oude boeking er nog en krijgt het lid dat per regel te lezen. */
  function vervang(sess, keuzes, n) {
    const uit = { gevraagd: [], mislukt: [] };
    for (const w of (Array.isArray(keuzes) ? keuzes : []).slice(0, 12)) {
      let r; try { const h = herstelVan(w && w.soort); r = h ? h.vraag(sess, { kenmerk: String(w.kenmerk || ''), keuze: String(w.keuze || ''), totaal: w.totaal, dagen: n }) : { error: 'Dit kan RTG niet vervangen.' }; }
      catch (e) { r = { error: 'Aanvragen lukte nu niet.' }; }
      if (r.error) uit.mislukt.push(r.error + ' Uw oude boeking staat er nog.'); else uit.gevraagd.push(r.titel);
    }
    return uit;
  }
  return { gevolgen, vervang, vluchtTijden };
};
Object.assign(module.exports, { weeg, dagen });
