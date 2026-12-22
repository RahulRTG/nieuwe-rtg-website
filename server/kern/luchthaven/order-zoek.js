/* EEN REIS ZOEKEN: van deur-stad naar deur-stad, met tot zeven overstappen en
   als het lid wil ook terug. Zoekt alleen in wat vervoerders bij RTG in de
   verkoop zetten; er is geen bron van buiten, en het antwoord zegt dat.

   NIETS GEVONDEN IS EEN ANTWOORD, met de dagen eromheen waarop het wel kan. */
'use strict';

const klok = require('../../lib/klok');
const tz = require('../tijdzone');
const R = require('./order-regels');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const { zoek: zoekWegen } = require('./verbinding-zoek');
const DAG = 86400000, REISDUUR = 8 * DAG, ROND = 3;
const { isDag } = R;
const BRON = 'RTG zoekt in wat vervoerders hier in de verkoop zetten. Vluchten van andere aanbieders kennen we niet.';

module.exports = (ctx) => {
  const { boardingPass, vandaag } = ctx;
  const { papierVan } = require('./order-beeld')(ctx);

  /* `na`: de gekozen heenreis. Dan telt alleen wat daarna nog kan. */
  function dag(l, key, n, van, naar, datum, max, na) {
    const past = R.pastOp(l, key, n), dagVan = s => B.tijden({ id: '', vluchten: [s.v], stukken: [s] }).datum;
    const zoek = (extra, eerst) => { const mid = Date.parse(datum); return zoekWegen(l, { van, naar, max, past, eerst,
      vanaf: Math.max(klok.nu(), mid - (extra + 1) * DAG), tot: mid + (extra + 1) * DAG + REISDUUR }); };
    const kan = s => !na || R.volgtOp(na, { stukken: [s] });
    const rij = zoek(0, s => dagVan(s) === datum && kan(s));
    const anders = rij.length ? [] : [...new Set(zoek(ROND, s => kan(s) && Math.abs(Date.parse(dagVan(s)) - Date.parse(datum)) <= ROND * DAG).map(vb => dagVan(vb.stukken[0])))].sort();
    return Object.assign({ van, naar, datum, anders }, B.lijst(rij, papierVan));
  }

  /* Alleen het lezen gaat door de transactie; het rekenen erna niet. Een lange
     zoektocht mag niemand ophouden die net een plaats boekt. */
  const reisZoek = async (sess, b) => {
    const l = await boardingPass.metLuchthaven(x => ({ vluchten: x.vluchten.slice(), boekingen: x.boekingen, orders: R.normaal(x).orders }));
    const koop = l.vluchten.filter(v => R.teKoop(v)).map(V.stuk);
    const plaatsen = f => [...new Map(koop.map(f).filter(Boolean).map(p => [V.norm(p), p])).values()].sort((a, c) => a.localeCompare(c));
    const uit = { ok: true, bron: BRON, vertrekpunten: plaatsen(s => s.van), bestemmingen: plaatsen(s => s.naar) };
    if (!b.naar) return uit;
    const van = String(b.van || V.VELD).slice(0, 60), naar = String(b.naar).slice(0, 60), n = Number(b.aantal || 1), over = b.overstappen === undefined ? V.MAX_VLUCHTEN - 1 : Number(b.overstappen);
    if (!isDag(b.datum) || b.datum < vandaag()) return { status: 400, error: 'Kies een dag vanaf vandaag.' };
    if (b.terugDatum && (!isDag(b.terugDatum) || b.terugDatum < b.datum)) return { status: 400, error: 'De terugreis kan niet voor de heenreis liggen.' };
    if (!Number.isInteger(n) || n < 1 || n > R.MAX_REIZIGERS) return { status: 400, error: 'Kies 1 tot ' + R.MAX_REIZIGERS + ' reizigers.' };
    if (!Number.isInteger(over) || over < 0 || over >= V.MAX_VLUCHTEN) return { status: 400, error: 'Kies 0 tot ' + (V.MAX_VLUCHTEN - 1) + ' overstappen.' };
    if (V.norm(van) === V.norm(naar)) return { status: 400, error: 'Kies twee verschillende plaatsen.' };
    const gekozen = b.heenId ? V.verbinding(l, String(b.heenId)) : null;
    if (b.heenId && (!gekozen || !V.klopt(gekozen))) return { status: 404, error: 'Die heenreis is er niet meer. Zoek opnieuw.' };
    return Object.assign(uit, { aantal: n, heen: dag(l, sess.key, n, van, naar, b.datum, over + 1), terug: b.terugDatum ? dag(l, sess.key, n, naar, van, b.terugDatum, over + 1, gekozen) : null });
  };
  return { reisZoek };
};
