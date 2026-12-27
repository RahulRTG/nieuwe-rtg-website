/* GAAT DEZE TEKST OVER EEN PRIJS ZONDER BTW?

   Een prijs op een factuur van RTG is inclusief btw (kern/regelsom.js). Wie "excl. 21% btw",
   "100 euro netto" of "btw komt er nog bij" schrijft, bedoelt een ander bedrag. Zo'n opdracht
   (./opdracht.js) of omschrijving op de balie (./plan.js) gaat terug: stil inclusief lezen
   kost de zaak de btw, en de klant krijgt een factuur die zichzelf tegenspreekt.

   WIE BTW-WERK DOET, SCHRIJFT HET WOORD OOK, en bedoelt zijn werk: "aangifte btw 3e kwartaal
   150 euro". Daarom:
     een wending die zegt dat de btw er niet in zit, telt altijd: "zonder btw", "btw verlegd"
     het losse woord telt alleen ACHTER het bedrag ("80 euro en btw"), en niet als het bij het
       werk hoort ("150 euro voor de btw-aangifte")
     staat vast dat de prijs inclusief is, dan telt het losse woord niet. Dat staat vast als het
       er staat ("150 euro inclusief btw"), en op de kaart, waar het label het zegt (`vast`)
   Los "excl.", "exclusief" en "netto" tellen als zij bij een bedrag staan of een zinsdeel
   afsluiten; "exclusief diner", "exclusief reiskosten" en "netto 30 dagen" gaan daar niet over.

   Puur: tekst erin, het stukje dat erover gaat eruit, of null. */
'use strict';

const W = '(?<!\\p{L})', E = '(?!\\p{L})';
const PROCENT = '\\d+(?:[.,]\\d+)?\\s*(?:%|procent' + E + ')';
const BTW = W + '(?:btw|b\\.t\\.w\\.?)' + E;
const BEDRAG = '(?:€\\s*\\d|\\d[\\d.,]*\\s*(?:€|euro?' + E + '|,-))';
/* Eerst kijken of `wat` er staat, en dan pas terug naar het bedrag. Andersom zoekt hij bij elke letter de hele tekst
   ervoor af, en kost een geplakte lap tekst op een kaart een seconde. Daarom begint WERK ook bij het begin van een woord. */
const achter = (bedrag, wat) => '(?=' + wat + ')' + bedrag + wat;
const ACHTER_BEDRAG = '(?<=(?:' + BEDRAG + '|(?<![\\p{L}\\d])[aà@]\\s*\\d)[\\d.,-]*\\s*\\(?)';

/* Btw als werk: "btw-aangifte", "btw kwartaal", en met het werk ervoor "uitleg over btw". */
const BIJ_WERK = '[-\\s](?:aangiften?|nummers?|nr|id|advies|administratie|boekhouding|controle|correcties?|kwartaal|suppletie|teruggaaf|teruggave|regels?|regeling|cursus|training|verwerking|vragen)' + E;
const WERK = W + '\\p{L}*(?:aangiften?|administratie|advies|boekhouding|controle|correcties?|cursus|suppletie|teruggaaf|teruggave|training|uitleg|verwerken|verwerking)\\s+(?:(?:van|over|de)\\s+)*';
/* De btw zit er niet in: wat er dan achter en voor het woord staat. */
const ERACHTER = '(?:(?:\\s+\\p{L}+){0,2}?[-\\s]+(?:niet|nog|vrij|verlegd|apart|extra|erbij|ex|excl(?:usief)?)' + E + ')';
const ERVOOR = '(?:\\+|' + W + '(?:plus|min(?:us)?|zonder|geen|niet|buiten|ex(?:cl(?:usief)?)?|e\\.x\\.|incl(?:usief)?|(?:prijs|bedrag)\\s+voor|(?:vrij|vrijgesteld)\\s+van|(?:vermeerder(?:en|d)|verhoogd)\\s+met)' + E + '\\.?)[-\\s]*(?:de\\s+)?(?:' + PROCENT + '\\s*)?';

/* "inclusief btw-aangifte" gaat over het werk; vlak achter het bedrag gaat "inclusief btw" altijd over de prijs. */
const MET_BTW = W + 'incl(?:usief)?' + E + '\\.?\\s*(?:de\\s+)?(?:' + PROCENT + '\\s*(?:en\\s+)?)*' + BTW, STAART = '(?:\\s*\\(?' + PROCENT + '\\)?)?';
const INCLUSIEF = new RegExp(achter(ACHTER_BEDRAG, MET_BTW) + STAART +
  '|(?<!' + W + '(?:niet|geen|zonder)\\s)' + MET_BTW + '(?!' + BIJ_WERK + ')' + STAART +
  '|(?:(?<!\\d)' + PROCENT + '\\s*)?' + BTW + '\\s+(?:is\\s+)?(?:al\\s+)?(?:inbegrepen' + E + '|inclusief' + E + '(?=\\s*(?:$|[,;.)]|' + BEDRAG + ')))', 'giu');
const ONDERWERP = new RegExp('(?:' + BTW + BIJ_WERK + '|' + WERK + BTW + ')(?!' + ERACHTER + ')', 'giu');

const LOS = W + '(?:excl(?:usief)?|netto)' + E + '\\.?';
const OVER_BTW = [
  ERVOOR + BTW, BTW + ERACHTER, W + 'ex(?:cl)?btw' + E,
  '(?:\\+|' + W + 'plus' + E + ')\\s*' + PROCENT,
  W + 'netto\\s?(?:prijs|bedrag|\\p{L}*tarief|factuur)' + E,
  '(?<!' + W + '(?:dagen|dgn|week|weken|maand|maanden)\\s)' + LOS + '(?=\\s*(?:$|[,;:)]|(?:de\\s+)?(?:' + PROCENT + '|(?:omzet)?belasting)|(?:[aà@]\\s*)?' + BEDRAG + '))',
  '(?<=(?:€|\\d|\\d\\s?euro?|,-)\\s?)' + W + 'ex(?:cl(?:usief)?)?' + E + '\\.?(?=\\s*(?:$|[,;:)]|(?:per|voor|en|op|in|van|te|bij|aan|met|om)' + E + '))'
].map((bron) => new RegExp(bron, 'iu'));
/* Het losse woord achter een bedrag: "80 euro en btw", "a 80 btw". */
const NA_BEDRAG = '(?<=(?:' + BEDRAG + '|(?<![\\p{L}\\d])[aà@]\\s*\\d).*)';
const LOS_WOORD = new RegExp(achter(NA_BEDRAG, BTW), 'iu');
/* Dezelfde zinnen met een ander woord. Alleen achter het bedrag: "aangifte belasting" is werk, en een vat bier een vat. */
const TAX = '(?:omzet)?belasting' + E, PLUS = '(?:\\+|' + W + '(?:plus|zonder|ex(?:cl(?:usief|uding)?)?)' + E + '\\.?)\\s*(?:de\\s+)?';
OVER_BTW.push(new RegExp(achter(NA_BEDRAG, '(?:' + PLUS + '(?:' + TAX + '|vat(?=\\s*(?:$|[,;.)])))|' + W + '(?:' + TAX + ERACHTER + '|vat\\s+(?:excluded|exempt|extra|not)' + E + '))'), 'iu'));

/* Even lang gevuld, zodat een plek in de gevulde tekst dezelfde plek in de echte is. */
const vulop = (t, re, teken) => t.replace(re, (m) => teken.repeat(m.length));

/* Het stukje om de vondst heen, zodat de mens leest welke woorden er staan. */
function omtrek(t, i) {
  const ervoor = /(?:[^\s,;()]+\s+){0,2}$/.exec(t.slice(0, i))[0];
  return (ervoor + /^[^\s,;()]+(?:\s+[^\s,;()]+){0,4}/.exec(t.slice(i))[0]).trim();
}

function zonderBtw(tekst, vast) {
  const echt = String(tekst || '');
  const zonder = vulop(echt, INCLUSIEF, '·'), t = vulop(zonder, ONDERWERP, '·');
  for (const re of vast || zonder !== echt ? OVER_BTW : [...OVER_BTW, LOS_WOORD]) {
    const m = re.exec(t);
    if (m) return omtrek(echt, m.index);
  }
  return null;
}

/* "inclusief btw" is op deze factuur de regel en zegt in een omschrijving niets extra. `inclusiefIn`
   wijst het aan in de hele opdracht, waar het bedrag nog voor de woorden staat. */
const inclusiefIn = (tekst) => [...tekst.matchAll(INCLUSIEF)].map((m) => ({ van: m.index, tot: m.index + m[0].length }));
const inclusiefWeg = (tekst) => tekst.replace(INCLUSIEF, ' ').replace(new RegExp(W + 'incl(?:usief)?' + E + '\\.?(?=\\s*(?:$|[,;)]))', 'giu'), ' ');

module.exports = { zonderBtw, inclusiefIn, inclusiefWeg, vulop };
