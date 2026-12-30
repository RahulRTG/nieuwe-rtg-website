/* WAT DE KASSA ZEGT over een betaling met een betaalcode (./betaalbon.js). Op een plek, zodat de bon, het antwoord aan de
   kassa en de ronde hetzelfde zeggen. */
'use strict';

const inEuro = bedrag => '€ ' + Number(bedrag || 0).toFixed(2).replace('.', ',');
const NIET_ZEKER = 'Het is nog niet zeker of de betaling gelukt is. Probeer het over een minuut opnieuw; de klant betaalt niet twee keer.';
const BEZIG = { status: 409, code: 'KASCODE_BEZIG',
  error: 'Hiervoor loopt nog een betaling met RTG Pay. Probeer het over een minuut opnieuw; er wordt niet twee keer betaald.' };
const STOND_ER_AL = { status: 409, error: 'De bon van deze betaling staat al op de kassa. Ververs het scherm.' };
const binnen = sale => 'De betaling van ' + inEuro(sale.total) + ' is binnen. Reken niet opnieuw af: de bon komt vanzelf, binnen een kwartier.';

/* Een bon op een rekening die al dicht was: dat geld moet terug. `zet` schrijft dit merk op de bon, en daaraan is hij later
   te herkennen. */
const DUBBEL = 'DUBBEL BETAALD, geef dit terug: ';
const isDubbel = sale => String((sale && sale.desc) || '').startsWith(DUBBEL);
const dubbel = sale => 'LET OP: ' + (sale.room || 'deze rekening') + ' was al betaald. Geef ' + inEuro(sale.total) + ' terug' +
  (sale.betaler ? ' aan ' + sale.betaler : '') + '.';

/* Het antwoord is de bon van een betaling die er al was. `open`: wat er op dezelfde kamer of tafel nog niet is afgerekend;
   dan hoort de kassa ook hoeveel er betaald is, want dat is minder dan er nu op de rekening staat. `waarom` (bij een losse
   verkoop): die betaling was van een ANDER lid, of voor een EERDERE verkoop. De kassa haalt na dit antwoord de bon van
   het scherm, dus zegt de zin erbij wat er nog te doen is. */
const VERVOLG = { 'ander-lid': ' De klant die nu voor u staat, heeft dus nog niet betaald: sla de verkoop opnieuw aan.',
  'andere-bon': ' Wat er nu op de kassa lag, is daarmee niet betaald: sla alleen aan wat erbij kwam.' };
const wasBinnen = (sale, open = 0, waarom) => (isDubbel(sale) ? dubbel(sale)
  : 'De betaling van ' + sale.betaler + ' was al binnen, en dit is de bon daarvan. Er is nu niet opnieuw betaald.' +
    (open > 0 ? ' Betaald is ' + inEuro(sale.total) + '; op ' + sale.room + ' staat nog ' + inEuro(open) + ' open.' : '') +
    (VERVOLG[waarom] || ''));

// de regel in het logboek van de zaak
const logregel = (sale, posten, dubbel) => (dubbel ? 'LET OP: ' + sale.room + ' is dubbel betaald. Geef € ' + sale.total + ' terug aan ' + sale.betaler
  : posten ? 'checkte ' + sale.room + ' uit: € ' + sale.total + ' (' + sale.method + ')'
  : 'rekende € ' + sale.total + ' af (' + sale.method + (sale.room ? ', ' + sale.room : '') + ')');

module.exports = { inEuro, NIET_ZEKER, BEZIG, STOND_ER_AL, binnen, DUBBEL, isDubbel, dubbel, wasBinnen, logregel };
