/* EEN FACTUURPLAN UIT GEWONE TAAL, EN TERUG (MARKETING.md par. 6.6a).

   De factuur-AI boekte een factuur meteen uit een zin. Sinds het besluit van
   de eigenaar van 20 december 2026 legt hij een PLAN op de marketingbalie, en
   pas goedkeuren boekt (kern/marketing/finance.js, de uitgang `facturen`).

   Het plan staat op de balie als vier regels die een mens kan lezen en
   aanpassen. De uitgang leest precies die regels terug: wat goedgekeurd is, is
   wat er staat, ook na een aanpassing. Een regel die niet te lezen is, wordt
   geweigerd en niet geraden. Puur: geen opslag, geen kluis. */
'use strict';

const rond = (n) => Math.round(n * 100) / 100;
const isMaak = (tekst) => /(maak|stuur|schrijf).*(factuur|rekening)/i.test(String(tekst || ''));

function bedragUit(q) {
  const m = q.match(/(\d+[.,]?\d*)\s*(?:euro|eur|€)/i) || q.match(/(?:€|eur)\s*(\d+[.,]?\d*)/i) || q.match(/\ba\s+(\d+[.,]?\d*)/i);
  return m ? Number(m[1].replace(',', '.')) : null;
}
function aantalUit(q) { const m = q.match(/(\d+)\s*(?:x|stuks?|uur|uren|keer|dag(?:en)?)/i); return m ? parseInt(m[1], 10) : 1; }
/* alles tussen "voor" en de eerste komma is de koper (codenaam of naam) */
function codenaamUit(orig) { const m = orig.match(/\bvoor\s+([^,]{2,60})(?:,|$)/i); return m ? m[1].trim() : null; }

function uitOpdracht(opdracht) {
  const o = String(opdracht || '').slice(0, 400);
  const stuk = bedragUit(o);
  if (!stuk) return { error: 'Ik heb een bedrag nodig, bijv. "... a 80 euro".' };
  const koper = codenaamUit(o);
  if (!koper) return { error: 'Voor wie is de factuur? Zeg bijv. "maak een factuur voor Gouden Vos, ...".' };
  const omschrijving = o.replace(/.*factuur\s+(voor\s+[^,]+)?,?\s*/i, '').replace(/\b\d+[.,]?\d*\s*(euro|eur|€)\b/gi, '')
    .replace(/(?:€|\beur)\s*\d+[.,]?\d*/gi, '')
    .replace(/\ba\b/gi, '').replace(/\b\d+\s*(x|stuks?|uur|uren|keer|dagen?)\b/gi, '').replace(/\s+/g, ' ').trim() || 'Dienst';
  return { ok: true, plan: { koper, omschrijving: omschrijving.slice(0, 120), aantal: aantalUit(o), stuk: rond(stuk) } };
}

const LABELS = { koper: 'Factuur voor', omschrijving: 'Omschrijving', aantal: 'Aantal', stuk: 'Prijs per stuk' };
const geld = (n) => rond(n).toFixed(2).replace('.', ',');

function tekst(p) {
  return [LABELS.koper + ': ' + p.koper, LABELS.omschrijving + ': ' + p.omschrijving,
    LABELS.aantal + ': ' + p.aantal, LABELS.stuk + ': ' + geld(p.stuk),
    'Totaal zonder btw: ' + geld(p.aantal * p.stuk)].join('\n');
}

function uitTekst(concept) {
  const v = {};
  for (const r of String(concept || '').split('\n')) {
    const i = r.indexOf(':');
    if (i > 0) v[r.slice(0, i).trim().toLowerCase()] = r.slice(i + 1).trim();
  }
  const koper = (v[LABELS.koper.toLowerCase()] || '').slice(0, 60);
  const omschrijving = (v[LABELS.omschrijving.toLowerCase()] || '').slice(0, 120);
  const aantal = Number(v[LABELS.aantal.toLowerCase()]);
  const stuk = Number(String(v[LABELS.stuk.toLowerCase()] || '').replace(/[€\s]/g, '').replace(',', '.'));
  if (!koper || !omschrijving) return { error: 'het plan mist "Factuur voor" of "Omschrijving"; er is niets geboekt' };
  if (!Number.isInteger(aantal) || aantal < 1 || aantal > 10000) return { error: 'het aantal is geen heel getal; er is niets geboekt' };
  if (!(stuk > 0) || stuk > 1000000) return { error: 'de prijs per stuk is niet te lezen; er is niets geboekt' };
  return { ok: true, plan: { koper, omschrijving, aantal, stuk: rond(stuk) } };
}

module.exports = { isMaak, bedragUit, aantalUit, codenaamUit, uitOpdracht, tekst, uitTekst };
