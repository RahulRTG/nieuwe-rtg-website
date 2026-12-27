/* DE STAND VAN EEN FACTUUR, op een plek uitgerekend. De zaak, het lid en de pdf
   lezen dezelfde.

   HIJ KOMT UIT HET SALDO (./afwikkeling.js) en niet uit `betaald`. Dat veld zegt
   alleen of er niets meer openstaat. Na een volledige creditnota is het waar
   zonder dat iemand betaalde, en krijgt de klant geld terug, dan is het onwaar:
   die las hier dan "te betalen uiterlijk". `betaald` zelf blijft wat het was.

     open        er staat nog een bedrag open, met tot wanneer. Meldde de koper dat hij
                 voldaan heeft (./koperopgave.js), dan staat die dag erbij
     betaald     er staat niets meer open
     terug       de verkoper moet de klant nog geld terugbetalen
     verrekend   een creditnota dekt het hele bedrag

   `null` is geen uitspraak: een creditnota is zelf geen vordering, en een factuur
   van voor de betaalstand zegt niet of hij betaald is. */
'use strict';
const tijdzone = require('../tijdzone');
const { saldo } = require('./afwikkeling');
const { beeld } = require('./betaalregeling-beeld');

/* Met een betaalafspraak telt de eerstvolgende termijn en niet meer de oude
   vervaldatum; een afspraak die herbeoordeeld moet worden telt niet mee
   (dezelfde keuze als ./posten.js maakt voor de debiteurenlijst). */
function openstaand(f, s) {
  const afspraak = beeld(f);
  const termijn = afspraak.stand === 'actief' ? afspraak.termijnen.find((t) => t.resterendMinor > 0) : null;
  return { wat: 'open', bedrag: s.openMinor / 100, deels: s.openMinor !== s.totaalMinor,
    termijn: termijn ? termijn.resterendMinor / 100 : null,
    uiterlijk: termijn ? termijn.datum : f.vervaldatum || null,
    voldaanGemeld: tijdzone.datumVan(f.koperVoldaanOp) };
}

function factuurstand(f) {
  if (!f || f.documentSoort === 'creditnota') return null;
  if (!(f.afwikkelingen && f.afwikkelingen.length) && typeof f.betaald !== 'boolean') return null;
  const s = saldo(f);
  if (s.terugTeBetalenMinor) return { wat: 'terug', bedrag: s.terugTeBetalenMinor / 100, uiterlijk: f.terugbetaalDatum || null };
  if (s.openMinor) return openstaand(f, s);
  if (s.creditMinor && s.creditMinor >= s.totaalMinor) return { wat: 'verrekend' };
  /* `direct`: afgerekend met pin, vooraf of via de notaris. Dan zegt de betaalwijze
     het al. Op factuur is geen betaalwijze die al geweest is. */
  return { wat: 'betaald', direct: !!f.methode && f.methode !== 'factuur' };
}

module.exports = { factuurstand };
