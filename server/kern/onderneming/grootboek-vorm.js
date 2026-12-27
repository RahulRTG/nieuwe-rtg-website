'use strict';
// Rekenen en journaalvorm; geen opslag of bronmutaties.
const { createHash } = require('node:crypto');
const REKENINGEN = Object.freeze([
  ['1000', 'RTG-rekening', 'bezit'], ['1010', 'Externe bank', 'bezit'], ['1020', 'Kas', 'bezit'],
  ['1090', 'Betalingen onderweg', 'bezit'], ['1100', 'Debiteuren', 'bezit'], ['1200', 'Voorraad', 'bezit'],
  ['1600', 'Crediteuren', 'schuld'], ['1800', 'Btw uit verkoopfacturen', 'schuld'],
  ['1810', 'Opgegeven voorbelasting', 'bezit'], ['2000', 'Eigen vermogen', 'eigen'],
  ['4000', 'Kosten', 'kosten'], ['8000', 'Omzet', 'opbrengst']
].map(([code, naam, soort]) => Object.freeze({ code, naam, soort })));
const MAX = 100000000000;
const fout = (error, status = 400) => ({ error, status });
const tekst = (v, max) => typeof v === 'string' && v.trim().length <= max ? v.trim() : '';
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
const hash = v => createHash('sha256').update(JSON.stringify(canon(v))).digest('hex');
const datum = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const maand = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const bedrag = n => Number.isSafeInteger(n) && Math.abs(n) <= MAX;
const boek = (o, entiteitId) => o.grootboek || { entiteitId, journaal: [] };
const rekeningen = gb => [...REKENINGEN, ...gb.journaal.filter(r => r.soort === 'rekening').map(r => r.rekening)];
const boekingen = gb => gb.journaal.filter(r => ['boeking', 'opening'].includes(r.soort));
const vanaf = gb => gb.journaal.find(r => r.soort === 'opening')?.datum || null;
const actief = (gb, periode) => {
  const bs = boekingen(gb).filter(b => !periode || b.datum.slice(0, 7) <= periode);
  const hersteld = new Set(bs.map(b => b.tegenboekingVan).filter(Boolean));
  return bs.filter(b => !b.tegenboekingVan && !hersteld.has(b.id));
};
const gesloten = (gb, periode) => gb.journaal.findLast(r => r.periode === periode && ['afsluiten', 'heropenen'].includes(r.soort))?.soort === 'afsluiten';
function controleRegels(regels, gb) {
  if (!Array.isArray(regels) || regels.length < 2 || regels.length > 60) return fout('Een boeking vraagt 2 tot 60 regels.');
  const codes = new Set(rekeningen(gb).map(r => r.code));
  let debet = 0n, credit = 0n;
  for (const r of regels) {
    if (!r || !codes.has(r.rekening) || !bedrag(r.debetMinor) || !bedrag(r.creditMinor) ||
        r.debetMinor < 0 || r.creditMinor < 0 || (r.debetMinor > 0) === (r.creditMinor > 0))
      return fout('Elke regel heeft een bestaande rekening en één positief bedrag in hele centen.');
    debet += BigInt(r.debetMinor); credit += BigInt(r.creditMinor);
  }
  if (debet !== credit || debet > BigInt(MAX)) return fout('Debet en credit moeten exact gelijk zijn en binnen de boekingsgrens blijven.');
  return { ok: true, totaalMinor: Number(debet), regels: regels.map(r => ({ rekening: r.rekening, debetMinor: r.debetMinor, creditMinor: r.creditMinor })) };
}
function journaalControle(gb) {
  if (!gb || !Array.isArray(gb.journaal) || gb.journaal.length > 20000) return false;
  const codes = new Set(REKENINGEN.map(r => r.code));
  const bron = r => r && typeof r.id === 'string' && r.id && typeof r.bronVersie === 'string';
  let opening = null;
  for (const r of gb.journaal) {
    if (!r || typeof r.id !== 'string' || !r.id ||
        !['opening', 'boeking', 'rekening', 'dubbele-bron', 'afsluiten', 'heropenen'].includes(r.soort) ||
        (r.datum !== undefined && !datum(r.datum)) || (r.periode !== undefined && !maand(r.periode))) return false;
    if (['opening', 'boeking'].includes(r.soort) && (!datum(r.datum) || !Array.isArray(r.regels))) return false;
    if (r.soort === 'opening') {
      if (opening || r.datum < '1900-01-01' || !r.datum.endsWith('-01')) return false;
      opening = r.datum;
    }
    if (r.soort === 'boeking' && (!opening || r.datum < opening)) return false;
    if (r.bron != null && !bron(r.bron)) return false;
    if (r.soort === 'dubbele-bron' && (!bron(r.bron) || !bron(r.verwijstNaar))) return false;
    if (['afsluiten', 'heropenen'].includes(r.soort) && (!opening || !maand(r.periode) || r.periode < opening.slice(0, 7))) return false;
    if (r.soort === 'afsluiten' && (!r.controle || typeof r.controle.bronVersie !== 'string' || !Array.isArray(r.opgaven))) return false;
    if (r.soort === 'rekening') {
      const k = r.rekening;
      if (!k || typeof k.code !== 'string' || !/^\d{4}$/.test(k.code) || codes.has(k.code) ||
          !tekst(k.naam, 80) || !['bezit', 'schuld', 'eigen', 'opbrengst', 'kosten'].includes(k.soort)) return false;
      codes.add(k.code);
    }
  }
  let vorigeHash = null;
  const ids = new Set();
  for (const r of gb.journaal) {
    const { hash: afdruk, ...inhoud } = r;
    if (!r.id || ids.has(r.id) || r.vorigeHash !== vorigeHash || hash(inhoud) !== afdruk) return false;
    if (['boeking', 'opening'].includes(r.soort) && !(r.soort === 'opening' && r.nulsaldo === true && r.regels.length === 0) && controleRegels(r.regels, gb).error) return false;
    ids.add(r.id); vorigeHash = afdruk;
  }
  return true;
}
function proefbalans(gb, periode) {
  const rijen = rekeningen(gb).map(r => ({ ...r, beginMinor: 0, debetMinor: 0, creditMinor: 0, saldoMinor: 0 }));
  const perCode = new Map(rijen.map(r => [r.code, r]));
  for (const b of boekingen(gb)) {
    const m = b.datum.slice(0, 7); if (m > periode) continue;
    for (const p of b.regels) {
      const r = perCode.get(p.rekening); if (!r) continue;
      if (m < periode) r.beginMinor += p.debetMinor - p.creditMinor;
      else { r.debetMinor += p.debetMinor; r.creditMinor += p.creditMinor; }
      r.saldoMinor += p.debetMinor - p.creditMinor;
    }
  }
  return rijen;
}
module.exports = { REKENINGEN, MAX, fout, tekst, hash, datum, maand, bedrag, boek, rekeningen, boekingen, vanaf, actief, gesloten, controleRegels, journaalControle, proefbalans };
