/* HOE EEN BEDRAG EN EEN DAG IN EEN BERICHT AAN EEN KLANT STAAN, en hoe RTG ze er weer uit
   leest. Op een plek, omdat de uitgang (routes/supplier/marketing-uitgangen.js) een bericht
   vlak voor het klaarzetten nog eens naast de stand van nu legt (./nogwaar.js): staat er een
   bedrag of een dag in die intussen anders is, dan gaat het niet de deur uit. De manager
   schrijft zo'n bedrag of dag op zijn eigen manier. */
'use strict';

const { naarCenten } = require('../geld/eenheid');
const { MAANDEN } = require('../postdatum-lezer');

function euro(bedrag) {
  const c = naarCenten(bedrag) || 0;
  const [heel, deel] = (Math.abs(c) / 100).toFixed(2).split('.');
  return (c < 0 ? '-' : '') + '€ ' + heel.replace(/\B(?=(\d{3})+$)/g, '.') + ',' + deel;
}

/* 2027-01-05 wordt 5-1-2027; iets anders wordt niets. */
function dag(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? Number(m[3]) + '-' + Number(m[2]) + '-' + m[1] : '';
}

/* Elk bedrag dat een tekst noemt, in centen: "€ 1.250,00", "€ 1 250,00", "1.250,00 euro",
   "EUR 1250", "1250€", "€ 1,250.00", "1.250,00", "200,-" en "nog 1250 open". Een ander getal
   zonder euro of centen telt niet: dat is een dag, een aantal of een stuk van het factuurnummer. */
const HEEL = '(?:\\d{1,3}(?:(?:\\.\\d{3})+|(?:,\\d{3})+)|\\d+)(?!\\d)', LOS = '(?<![\\d.,-])';
const BEDRAG = new RegExp('(?:€\\s*[.:]?|(?<!\\p{L})euro?)\\s*(?:\\d{1,3}(?:[ \u00a0\u202f]\\d{3})+(?!\\d)|' + HEEL + ')(?:[.,]\\d{2}(?!\\d))?' +
  '|' + LOS + HEEL + '(?:[.,]\\d{2}(?!\\d)|,-*)?\\s*(?:€|euro?(?!\\p{L}))' +
  '|' + LOS + '(?:' + HEEL + ',(?:\\d{2}(?!\\d)|-)|\\d{1,3}(?:,\\d{3})+\\.\\d{2}(?!\\d))' +
  '|(?<=(?<!\\p{L})nog\\s+)' + HEEL + '(?=\\s+(?:open|te\\s+(?:betalen|voldoen))(?!\\p{L}))', 'giu');
const bedragenIn = (tekst) => [...String(tekst || '').matchAll(BEDRAG)].map((m) => {
  const g = m[0].replace(/[^\d.,]+/g, '').replace(/^[.,]+|[.,]+$/g, ''), cent = /[.,](\d{2})$/.exec(g);
  return naarCenten((cent ? g.slice(0, -3) : g).replace(/\D/g, '') + '.' + (cent ? cent[1] : '00'));
}).filter((c) => c !== null);

/* Elke dag die een tekst noemt, als 2027-01-05: "5-1-2027", "05/01/27", "5 januari 2027", "dinsdag 5
   jan.", "5 en 6 januari", "op 5-1". Staat er geen jaar bij, dan is het de keer die het dichtst bij `rond`
   ligt. "2-3 uur" is geen dag, en "dinsdag" alleen zegt niet welke. */
const RIJ = '(\\d{1,2}(?:(?:e|ste|de)?\\s*(?:,|/|-|\u2013|t/m|tot(?:\\s+en\\s+met)?|en|of)\\s*\\d{1,2})*)(?:e|ste|de)?';
const DAG = new RegExp('(?<!\\d)(\\d{4})-(\\d{1,2})-(\\d{1,2})(?!\\d)' +
  '|(?<![\\d./-])(\\d{1,2})([-/.])(\\d{1,2})\\5(\\d{4}|\\d{2})(?![-/]?\\d)' +
  '|(?<![\\d.,/-])' + RIJ + '\\s+(' + Object.keys(MAANDEN).sort((a, b) => b.length - a.length).join('|') + ')(?!\\p{L})\\.?(?:\\s+(\\d{4}))?' +
  '|(?<=(?:dag|(?<!\\p{L})(?:op|van|naar|tot|vanaf|voor|en|of|t/m|is|wordt))\\s+)(\\d{1,2})[-/](\\d{1,2})(?![-/.,]?\\d|\\s*(?:u|uur|uren|dag|dagen|week|weken|maanden|keer|x|man|personen)(?!\\p{L}))', 'giu');
function dagenIn(tekst, rond) {
  const [j0, m0] = String(rond || '').split('-').map(Number), uit = [], twee = (n) => String(n).padStart(2, '0');
  const zet = (d, m, j) => (d >= 1 && d <= 31 && m >= 1 && m <= 12 &&
    uit.push((j ? Number(j) + (Number(j) < 100 ? 2000 : 0) : (j0 || 0) + (m - m0 > 6 ? -1 : m - m0 < -6 ? 1 : 0)) + '-' + twee(m) + '-' + twee(d)));
  for (const x of String(tekst || '').matchAll(DAG)) {
    if (x[1]) zet(+x[3], +x[2], x[1]);
    else if (x[4]) zet(+x[4], +x[6], x[7]);
    else if (x[8]) x[8].match(/\d+/g).forEach((d) => zet(+d, MAANDEN[x[9].toLowerCase()], x[10]));
    else zet(+x[11], +x[12]);
  }
  return uit;
}

module.exports = { euro, dag, bedragenIn, dagenIn };
