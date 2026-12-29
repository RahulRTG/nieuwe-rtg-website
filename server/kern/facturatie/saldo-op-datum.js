'use strict';
// Historische lezing van canonieke factuuropgaven; geen opslag of afwikkelwriter.
const { datumIn } = require('../tijdzone');
const minor = n => Math.round(n * 100);
const kalenderdag = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
// Standaard de dag van het huis: `f.datum` is ook de Nederlandse dag. Het grootboek
// vraagt voor uitgaven UTC, net als zijn maandgrenzen.
function registratiedag(s, zone) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(s) ||
      !kalenderdag(s.slice(0, 10)) || s.slice(11, 13) > '23' || !Number.isFinite(Date.parse(s))) return null;
  const dag = datumIn(new Date(s), zone);
  return kalenderdag(dag) ? dag : null;
}
// Kalenderstand uit de huidige opgaven, geen bewijs van wat toen bekend was.
// Een herstel telt op zijn eigen registratiedag; het wist geen oudere ontvangst.
function saldoOpDatum(f, dag) {
  const onbekend = { bekend: false, saldoMinor: null };
  if (!f || !kalenderdag(dag) || !kalenderdag(f.datum) || f.datum > dag ||
      f.documentSoort === 'creditnota' || (f.valuta && f.valuta !== 'EUR') ||
      typeof f.totaal !== 'number' || f.totaal < 0) return onbekend;
  const totaal = minor(f.totaal), historie = f.afwikkelingen === undefined ? [] : f.afwikkelingen;
  if (!Number.isSafeInteger(totaal) || Math.abs(f.totaal * 100 - totaal) > 0.000001 || !Array.isArray(historie)) return onbekend;
  let rest = totaal;
  const basis = f.afwikkelingBasis;
  if (basis !== undefined) {
    if (!basis || !Number.isSafeInteger(basis.ontvangenMinor) || basis.ontvangenMinor < 0) return onbekend;
    if (basis.ontvangenMinor) {
      const betaaldag = registratiedag(basis.at);
      if (!betaaldag || betaaldag < f.datum) return onbekend;
      if (betaaldag <= dag) rest -= basis.ontvangenMinor;
    }
  } else if (!historie.length && f.betaald !== false) {
    const betaaldag = registratiedag(f.betaaldAt);
    if (!betaaldag || betaaldag < f.datum) return onbekend;
    if (betaaldag <= dag) rest = 0;
  }
  const gezien = new Map(), hersteld = new Set();
  const richtingen = { ontvangst: -1, herstel: 1, creditnota: -1, terugbetaling: 1, 'terugbetaling-herstel': -1 };
  for (const r of historie) {
    if (!r || typeof r.id !== 'string' || !r.id || gezien.has(r.id)) return onbekend;
    const richting = Object.hasOwn(richtingen, r.soort) ? richtingen[r.soort] : 0;
    if (!richting && r.soort !== 'betwisting') return onbekend;
    if (!richting) { gezien.set(r.id, r); continue; }
    const correctie = r.soort === 'herstel' || r.soort === 'terugbetaling-herstel';
    if (correctie && Object.hasOwn(r, 'datum')) return onbekend;
    const datum = Object.hasOwn(r, 'datum') ? (kalenderdag(r.datum) ? r.datum : null) : registratiedag(r.at);
    if (!datum || datum < f.datum || !Number.isSafeInteger(r.bedragMinor) || r.bedragMinor <= 0) return onbekend;
    if (correctie) {
      const oud = gezien.get(r.correctieVan), soort = r.soort === 'herstel' ? 'ontvangst' : 'terugbetaling';
      if (!oud || oud.soort !== soort || hersteld.has(r.correctieVan) || oud.bedragMinor !== r.bedragMinor || oud.datum > datum)
        return onbekend;
      hersteld.add(r.correctieVan);
    }
    gezien.set(r.id, { ...r, datum });
    if (datum <= dag) rest += richting * r.bedragMinor;
    if (!Number.isSafeInteger(rest)) return onbekend;
  }
  return { bekend: true, saldoMinor: rest };
}
module.exports = { saldoOpDatum, registratiedag };
