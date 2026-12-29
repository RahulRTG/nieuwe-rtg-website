'use strict';
// Een creditnota is een afzonderlijk, negatief document bij de oorspronkelijke
// factuur. Bedragen en btw worden uit die bron verdeeld; geen nieuwe tariefkeuze.
const { saldo } = require('./afwikkeling');
const { datumIn } = require('../tijdzone');
const { btwCenten } = require('../afgeleid');
const cent = n => Math.round(n * 100);
const fout = (error, status = 400) => ({ error, status });
const datum = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
// Cumulatief verdelen voorkomt dat drie kleine credits meer btw terugnemen
// dan op de oorspronkelijke regel stond. BigInt houdt de tussenstap exact.
function deel(btw, bedrag, totaal) {
  return Number((BigInt(btw) * BigInt(bedrag) * 2n + BigInt(totaal)) / (2n * BigInt(totaal)));
}
function creditruimte(f) {
  return (f.regels || []).map((r, i) => {
    const eerder = (f.afwikkelingen || []).filter(x => x.soort === 'creditnota').flatMap(x => x.regels || []).filter(x => x.bronRegel === i);
    return { bronRegel: i, omschrijving: r.omschrijving, btw: r.btw, oorspronkelijkMinor: cent(r.incl),
      gecrediteerdMinor: eerder.reduce((n, x) => n + x.bedragMinor, 0),
      btwGecrediteerdMinor: eerder.reduce((n, x) => n + x.btwMinor, 0),
      resterendMinor: cent(r.incl) - eerder.reduce((n, x) => n + x.bedragMinor, 0) };
  });
}
module.exports = ({ vind, store, nummer, publiek, factuurSave, crypto, nu, gebonden }) => {
  const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  function creditnotaVoorbeeld(b) {
    const f = vind(b.factuurId);
    if (!f) return fout('Factuur niet gevonden.', 404);
    if (!b.verkoperCode || f.verkoper.code !== b.verkoperCode || !b.actor) return fout('Alleen de bevoegde verkoper kan crediteren.', 403);
    if (f.documentSoort === 'creditnota' || !(f.totaal > 0)) return fout('Kies de oorspronkelijke positieve factuur.', 409);
    if (store().facturen.length >= 100000 || (f.afwikkelingen || []).length >= 1000) return fout('Het bewaarlimiet is bereikt; boeken kan geen eerdere stukken verwijderen.', 429);
    const reden = typeof b.reden === 'string' ? b.reden.trim() : '';
    if (!reden || reden.length > 500) return fout('Geef de reden van de correctie, maximaal 500 tekens.');
    if (!Array.isArray(b.creditregels) || !b.creditregels.length || b.creditregels.length > 60) return fout('Kies de te corrigeren factuurregels en bedragen.');
    const ruimte = creditruimte(f), gekozen = new Set(), regels = [];
    let totaalMinor = 0, btwMinor = 0;
    // Oude of beschadigde facturen zonder sluitende regelbron eerst herstellen.
    const bronBtw = (f.regels || []).map(r => btwCenten(r.incl, r.btw));
    if (!ruimte.length || ruimte.some((r, i) => !Number.isSafeInteger(r.oorspronkelijkMinor) || r.oorspronkelijkMinor <= 0 || !Number.isFinite(r.btw) || r.btw < 0 || r.btw > 100 || bronBtw[i] < 0) ||
        ruimte.reduce((n, r) => n + r.oorspronkelijkMinor, 0) !== cent(f.totaal) ||
        bronBtw.reduce((n, r) => n + r, 0) !== cent(f.btwBedrag) || cent(f.subtotaal) + cent(f.btwBedrag) !== cent(f.totaal))
      return fout('De oorspronkelijke factuurregels sluiten niet aan op de bedragen. Laat de bron eerst controleren.', 409);
    for (const r of b.creditregels) {
      if (!r || !Number.isInteger(r.bronRegel) || gekozen.has(r.bronRegel) || !ruimte[r.bronRegel] || !Number.isSafeInteger(r.bedragMinor) || r.bedragMinor < 1)
        return fout('Kies iedere regel hoogstens eenmaal met een positief bedrag in centen.');
      const p = ruimte[r.bronRegel];
      if (r.bedragMinor > p.resterendMinor) return fout('Het creditbedrag overschrijdt de resterende oorspronkelijke regel.', 409);
      const belasting = deel(bronBtw[r.bronRegel], p.gecrediteerdMinor + r.bedragMinor, p.oorspronkelijkMinor) - p.btwGecrediteerdMinor;
      if (belasting < 0 || belasting > r.bedragMinor) return fout('De bestaande creditverdeling vraagt bronherstel.', 409);
      gekozen.add(r.bronRegel);
      regels.push({ bronRegel: r.bronRegel, bedragMinor: r.bedragMinor, btwMinor: belasting, omschrijving: p.omschrijving, btw: p.btw });
      totaalMinor += r.bedragMinor; btwMinor += belasting;
    }
    const s = saldo(f), terugTeBetalenMinor = Math.max(0, totaalMinor - s.saldoMinor);
    if (terugTeBetalenMinor && !datum(b.terugbetaalDatum)) return fout('Leg de afgesproken terugbetaaldatum vast.');
    const terugbetaalDatum = terugTeBetalenMinor ? b.terugbetaalDatum : null;
    const inhoud = { factuur: f, actor: b.actor, regels, reden, terugbetaalDatum };
    return { ok: true, documentSoort: 'creditnota', origineelId: f.id, origineelNummer: f.nummer, verkoper: f.verkoper.naam,
      koper: f.koper.naam, regels, reden, totaalMinor, btwMinor, subtotaalMinor: totaalMinor - btwMinor,
      openNaCreditMinor: Math.max(0, s.saldoMinor - totaalMinor), terugTeBetalenMinor, terugbetaalDatum, bronVersie: hash(inhoud),
      let: 'Boeken maakt een afzonderlijke creditnota en verlaagt de vordering. Een terugbetaling vraagt een aparte betaalhandeling en ontvangstopgave.' };
  }
  function crediteerInBundel(b) {
    if (typeof gebonden !== 'function' || gebonden() !== true) return fout('Crediteren vraagt de fysieke factuurcommit.', 503);
    const p = creditnotaVoorbeeld(b); if (p.error) return p;
    if (!Object.hasOwn(b, 'akkoord') || b.akkoord !== true || b.bronVersie !== p.bronVersie) return fout('Controleer en bevestig het actuele creditnotavoorbeeld.', 409);
    const f = vind(b.factuurId), at = nu();
    const c = { id: 'f' + crypto.randomBytes(5).toString('hex'), nummer: nummer(at), documentSoort: 'creditnota', soort: f.soort,
      creditVan: { id: f.id, nummer: f.nummer }, reden: p.reden, actor: b.actor,
      verkoper: { ...f.verkoper }, koper: { ...f.koper }, ref: f.ref, classificatie: f.classificatie,
      regels: p.regels.map(r => ({ omschrijving: r.omschrijving, bronRegel: r.bronRegel, aantal: 1,
        stuk: -r.bedragMinor / 100, incl: -r.bedragMinor / 100, btw: r.btw, btwVastCenten: -r.btwMinor })),
      totaal: -p.totaalMinor / 100, btwBedrag: -p.btwMinor / 100, subtotaal: -p.subtotaalMinor / 100,
      at, datum: datumIn(at), methode: null, betaald: true, betaaldAt: null, verrekening: 'oorspronkelijke-factuur' };
    // Bewaar een oudere betaalnotitie als benoemde beginstand, geen bankbewijs.
    if (!f.afwikkelingen?.length && f.betaald !== false)
      f.afwikkelingBasis = { ontvangenMinor: cent(f.totaal), bron: 'bestaande-betaalnotitie', at: f.betaaldAt || null };
    f.afwikkelingen = [...(f.afwikkelingen || []), { id: crypto.randomUUID(), soort: 'creditnota', creditnotaId: c.id,
      bedragMinor: p.totaalMinor, regels: p.regels.map(r => ({ bronRegel: r.bronRegel, bedragMinor: r.bedragMinor, btwMinor: r.btwMinor })),
      reden: p.reden, actor: b.actor, at }];
    f.terugbetaalDatum = p.terugbetaalDatum;
    const na = saldo(f); f.betaald = na.saldoMinor === 0;
    if (!f.betaald) f.betaaldAt = null;
    store().facturen.unshift(c); factuurSave();
    return { ok: true, factuur: publiek(c), afwikkeling: na };
  }
  return { creditnotaVoorbeeld, crediteerInBundel, creditruimte };
};
module.exports.creditruimte = creditruimte;
