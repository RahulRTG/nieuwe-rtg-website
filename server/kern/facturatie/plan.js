/* EEN FACTUURPLAN UIT GEWONE TAAL, EN TERUG (MARKETING.md par. 6.6a).

   De factuur-AI boekte een factuur meteen uit een zin. Sinds het besluit van
   de eigenaar van 20 december 2026 legt hij een PLAN op de marketingbalie, en
   pas goedkeuren boekt (kern/marketing/finance.js, de uitgang `facturen`).

   Het plan staat op de balie als vier regels die een mens kan lezen en
   aanpassen. De uitgang leest precies die regels terug: wat goedgekeurd is, is
   wat er staat, ook na een aanpassing. Een regel die niet te lezen is, wordt
   geweigerd en niet geraden, en ook niet overgeslagen of afgeknipt: wie er
   "Korting: 10%" bij zet, hoort dat dit plan geen korting kent en krijgt geen
   factuur zonder. Puur: geen opslag, geen kluis.

   DE PRIJS IS INCLUSIEF BTW, en dat staat er ook. Zo rekent dit huis een stukprijs
   (kern/regelsom.js). Tot 22 december 2026 stond er "Totaal zonder btw" onder een
   bedrag dat inclusief geboekt werd: wie 240 euro zonder btw goedkeurde, kreeg een
   factuur van 240 euro inclusief. Een opdracht of een oud voorstel dat over een
   prijs ZONDER btw praat, wordt daarom teruggegeven en niet stil anders gelezen. */
'use strict';

const rond = (n) => Math.round(n * 100) / 100;
const isMaak = (tekst) => /(maak|stuur|schrijf).*(factuur|rekening)/i.test(String(tekst || ''));

/* "80", "80,50", "1250,50", "1.250" en "1.250,50" zijn bedragen. Een punt met drie
   cijfers erachter is een duizendtal: wie "1.250 euro" typt, bedoelt geen 1,25. Wat
   op twee manieren te lezen is ("1 250 euro", "1,250 euro") is geen bedrag. */
const BEDRAG = /(?<![\d.,]|\d\s)(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![.,]?\d|\s\d{3}(?!\d))/.source;
const GEHEEL = new RegExp('^' + BEDRAG + '$');
function bedrag(t) {
  const x = String(t || '');
  if (!GEHEEL.test(x)) return null;
  return Number((/^\d{1,3}(?:\.\d{3})+(?:,|$)/.test(x) ? x.replace(/\./g, '') : x).replace(',', '.'));
}
const MET_EURO = [BEDRAG + '\\s*(?:euro|eur|€)', '(?:€|\\beur)\\s*' + BEDRAG];
function bedragUit(q) {
  for (const vorm of [...MET_EURO, '\\ba\\s+' + BEDRAG]) {
    const m = new RegExp(vorm, 'i').exec(q);
    if (m) return bedrag(new RegExp(BEDRAG).exec(m[0])[0]);
  }
  return null;
}
function aantalUit(q) { const m = q.match(/(\d+)\s*(?:x|stuks?|uur|uren|keer|dag(?:en)?)/i); return m ? parseInt(m[1], 10) : 1; }
/* alles tussen "voor" en de eerste komma is de koper (codenaam of naam) */
function codenaamUit(orig) { const m = orig.match(/\bvoor\s+([^,]{2,60})(?:,|$)/i); return m ? m[1].trim() : null; }

const MAX = { koper: 60, omschrijving: 120, aantal: 10000, stuk: 1000000 };
const ZONDER_BTW = /(?:\b(?:ex|excl|exclusief|zonder|plus)\b\.?|\+)\s*(?:de\s+)?btw\b/i;
const INCLUSIEF = 'een prijs op een factuur van RTG is inclusief btw';

function uitOpdracht(opdracht) {
  const o = String(opdracht || '').slice(0, 400);
  const stuk = bedragUit(o);
  if (!stuk) return { error: 'Ik lees geen bedrag. Schrijf het zo: "... a 80 euro" of "... a 1.200,50 euro".' };
  if (ZONDER_BTW.test(o)) return { error: 'Dit gaat over een prijs zonder btw, en ' + INCLUSIEF + '. Noem de prijs inclusief btw.' };
  const koper = codenaamUit(o);
  if (!koper) return { error: 'Voor wie is de factuur? Zeg bijv. "maak een factuur voor Gouden Vos, ...".' };
  let rest = o.replace(/.*factuur\s+(voor\s+[^,]+)?,?\s*/i, '');
  for (const vorm of MET_EURO) rest = rest.replace(new RegExp(vorm, 'gi'), '');
  const omschrijving = rest.replace(/\bincl(?:usief)?\b\.?\s*(?:de\s+)?btw\b/gi, '').replace(/\ba\b/gi, '').replace(/\b\d+\s*(x|stuks?|uur|uren|keer|dagen?)\b/gi, '')
    .replace(/\s+/g, ' ').replace(/^[\s,.;]+|[\s,.;]+$/g, '') || 'Dienst';
  return { ok: true, plan: { koper, omschrijving: omschrijving.slice(0, MAX.omschrijving), aantal: aantalUit(o), stuk: rond(stuk) } };
}

const LABELS = { koper: 'Factuur voor', omschrijving: 'Omschrijving', aantal: 'Aantal', stuk: 'Prijs per stuk inclusief btw' };
const TOTAAL = 'Totaal inclusief btw';
const VELD = new Map([...Object.entries(LABELS), ['totaal', TOTAAL], ['stuk', 'Prijs per stuk']].map(([veld, label]) => [label.toLowerCase(), veld]));
const geld = (n) => rond(n).toFixed(2).replace('.', ',');

function tekst(p) {
  return [LABELS.koper + ': ' + p.koper, LABELS.omschrijving + ': ' + p.omschrijving,
    LABELS.aantal + ': ' + p.aantal, LABELS.stuk + ': ' + geld(p.stuk),
    TOTAAL + ': ' + geld(p.aantal * p.stuk)].join('\n');
}

/* De regels terug naar een plan. Het totaal is een uitkomst en wordt niet gelezen:
   het volgt uit aantal en prijs. */
function uitTekst(concept) {
  const niet = (waarom) => ({ error: waarom + '; er is niets geboekt' });
  const v = {};
  for (const regel of String(concept || '').split('\n').map((r) => r.trim()).filter(Boolean)) {
    const i = regel.indexOf(':');
    const veld = i > 0 ? VELD.get(regel.slice(0, i).trim().toLowerCase()) : null;
    if (!veld && ZONDER_BTW.test(regel)) return niet('er staat "' + regel.slice(0, 60) + '", en ' + INCLUSIEF + '. Haal die regel weg en kijk of de prijs per stuk inclusief btw klopt');
    if (!veld) return niet('de regel "' + regel.slice(0, 60) + '" hoort niet in een factuurplan');
    if (veld in v) return niet('"' + (LABELS[veld] || TOTAAL) + '" staat er twee keer');
    v[veld] = regel.slice(i + 1).trim();
  }
  const aantal = Number(v.aantal), stuk = bedrag(String(v.stuk || '').replace(/[€\s]/g, ''));
  if (!v.koper || !v.omschrijving) return niet('het plan mist "Factuur voor" of "Omschrijving"');
  for (const veld of ['koper', 'omschrijving']) {
    if (v[veld].length > MAX[veld]) return niet('"' + LABELS[veld] + '" is hooguit ' + MAX[veld] + ' tekens; dit zijn er ' + v[veld].length);
  }
  if (!Number.isInteger(aantal) || aantal < 1 || aantal > MAX.aantal) return niet('het aantal is geen heel getal');
  if (!(stuk > 0) || stuk > MAX.stuk) return niet('de prijs per stuk is niet te lezen');
  return { ok: true, plan: { koper: v.koper, omschrijving: v.omschrijving, aantal, stuk: rond(stuk) } };
}

module.exports = { isMaak, bedragUit, aantalUit, codenaamUit, uitOpdracht, tekst, uitTekst };
