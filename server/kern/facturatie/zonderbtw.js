/* GAAT DEZE TEKST OVER EEN PRIJS ZONDER BTW?

   Een prijs op een factuur van RTG is inclusief btw (kern/regelsom.js). Wie "excl. 21% btw",
   "100 euro netto" of "btw komt er nog bij" schrijft, bedoelt een ander bedrag. Zo'n opdracht
   (./opdracht.js) of omschrijving op de balie (./plan.js) gaat terug: stil inclusief lezen
   kost de zaak de btw, en de klant krijgt een factuur die zichzelf tegenspreekt.

   Het woord "btw" telt altijd, behalve in "inclusief btw" en als het over btw als ONDERWERP
   gaat ("btw-aangifte"). Los "excl.", "exclusief" en "netto" tellen als zij bij een bedrag
   staan of een zinsdeel afsluiten; "exclusief diner", "exclusief reiskosten" en "netto 30
   dagen" gaan daar niet over.

   Puur: tekst erin, het stukje dat erover gaat eruit, of null. */
'use strict';

const W = '(?<!\\p{L})', E = '(?!\\p{L})';
const PROCENT = '\\d+(?:[.,]\\d+)?\\s*(?:%|procent' + E + ')';
const BTW = W + '(?:btw|b\\.t\\.w\\.?)' + E;
const BEDRAG = '(?:€\\s*\\d|\\d[\\d.,]*\\s*(?:€|euro?' + E + '|,-))';

const INCLUSIEF = new RegExp(
  '(?<!' + W + '(?:niet|geen|zonder)\\s)' + W + 'incl(?:usief)?' + E + '\\.?\\s*(?:de\\s+)?(?:' + PROCENT + '\\s*(?:en\\s+)?)*' + BTW + '(?:\\s*\\(?' + PROCENT + '\\)?)?' +
  '|' + BTW + '\\s+(?:is\\s+)?(?:al\\s+)?(?:inbegrepen|inclusief)' + E, 'giu');
const ONDERWERP = new RegExp(BTW + '[-\\s](?:aangiften?|nummers?|nr|id|advies|administratie|controle|correcties?|suppletie|teruggaaf|teruggave|regeling|cursus|training)' + E, 'giu');

const LOS = W + '(?:excl(?:usief)?|netto)' + E + '\\.?';
const OVER_BTW = [
  BTW,
  '(?:\\+|' + W + 'plus' + E + ')\\s*' + PROCENT,
  W + 'netto\\s?(?:prijs|bedrag|\\p{L}*tarief|factuur)' + E,
  '(?<!' + W + '(?:dagen|dgn|week|weken|maand|maanden)\\s)' + LOS + '(?=\\s*(?:$|[,;:)]|(?:de\\s+)?(?:' + PROCENT + '|(?:omzet)?belasting)|(?:[aà@]\\s*)?' + BEDRAG + '))',
  '(?<=(?:€|\\d|\\d\\s?euro?|,-)\\s?)' + W + 'ex(?:cl(?:usief)?)?' + E + '\\.?(?=\\s*(?:$|[,;:)]|(?:per|voor|en|op|in|van|te|bij|aan|met|om)' + E + '))'
].map((bron) => new RegExp(bron, 'iu'));

/* Even lang gevuld, zodat een plek in de gevulde tekst dezelfde plek in de echte is. */
const vulop = (t, re, teken) => t.replace(re, (m) => teken.repeat(m.length));

/* Het stukje om de vondst heen, zodat de mens leest welke woorden er staan. */
function omtrek(t, i) {
  const ervoor = /(?:[^\s,;()]+\s+){0,2}$/.exec(t.slice(0, i))[0];
  return (ervoor + /^[^\s,;()]+(?:\s+[^\s,;()]+){0,4}/.exec(t.slice(i))[0]).trim();
}

function zonderBtw(tekst) {
  const echt = String(tekst || '');
  const t = vulop(vulop(echt, INCLUSIEF, '·'), ONDERWERP, '·');
  for (const re of OVER_BTW) {
    const m = re.exec(t);
    if (m) return omtrek(echt, m.index);
  }
  return null;
}

/* "inclusief btw" is op deze factuur de regel en zegt in een omschrijving niets extra. */
const inclusiefWeg = (tekst) => tekst.replace(INCLUSIEF, ' ').replace(new RegExp(W + 'incl(?:usief)?' + E + '\\.?(?=\\s*(?:$|[,;)]))', 'giu'), ' ');

module.exports = { zonderBtw, inclusiefWeg, vulop };
