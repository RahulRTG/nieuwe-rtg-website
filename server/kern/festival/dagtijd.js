/* De tijdrekening van een festivaldag: opening, middernacht en kalenderdatum.
   Deze rekenregels kennen geen festivalopslag of verkoop. */
'use strict';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/* Minuten sinds middernacht. Alleen voor intern rekenen; naar buiten toe gaat
   altijd de offset, want dat is het getal dat over middernacht heen klopt. */
const klok = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/* MINUTEN NA OPENING, of null als het moment buiten de dag valt.

   De modulo doet het middernachtwerk: (tijd - opening + 1440) % 1440 geeft voor
   elk moment het aantal minuten dat er sinds de opening verstreken is, of de
   dag nu wel of niet over 00:00 heen loopt. Valt dat getal voorbij de duur van
   de dag, dan hoort het moment bij een andere dag -- en dat is precies de
   controle die anders vergeten wordt. */
function offset(dag, tijd) {
  if (!dag || !HHMM.test(String(tijd || ''))) return null;
  const o = klok(dag.open), s = klok(dag.sluit);
  const duur = (s - o + 1440) % 1440;
  const na = (klok(tijd) - o + 1440) % 1440;
  return na <= duur ? na : null;
}

/* HET MOMENT, EXACT: minuten na opening, gerekend met de KALENDERDATUM erbij.

   offset() hierboven kent alleen een kloktijd, en dat is niet genoeg zodra twee
   opeenvolgende dagen allebei over middernacht heen lopen. Een scan om 01:12 op
   4 juli hoort bij de dag van 3 juli (die om 12:00 opende en om 02:00 sluit),
   maar offset() zou hem OOK binnen de dag van 4 juli vinden -- daar is 01:12
   immers ook minuut 792, alleen dan van 5 juli. Twee dagen claimen dan hetzelfde
   moment, en welke wint hangt af van de volgorde in een lijst.

   Met de datum erbij is er geen keuze meer: de dag begint op een absoluut
   moment, het moment ligt erin of niet. Alles wat een ECHT tijdstip vergelijkt
   (welke dag hoort hierbij, wanneer werd er gescand) loopt hierlangs; offset()
   blijft voor wat het is -- een kloktijd binnen een dag, zoals een curfew of het
   venster van een recht. */
const dagnummer = (datum) => Math.floor(Date.parse(datum + 'T00:00:00Z') / 86400000);

function momentOffset(dag, datum, tijd) {
  if (!dag || !DATUM.test(String(datum || '')) || !HHMM.test(String(tijd || ''))) return null;
  const start = dagnummer(dag.datum) * 1440 + klok(dag.open);
  const na = dagnummer(datum) * 1440 + klok(tijd) - start;
  return (na >= 0 && na <= duurVan(dag)) ? na : null;
}

/* De duur van een dag in minuten. Losstaand omdat ./rechten.js hem ook nodig
   heeft om een venster te begrenzen, en een tweede berekening ervan zou de
   eerste stilletjes tegen kunnen spreken. */
const duurVan = (dag) => dag ? (klok(dag.sluit) - klok(dag.open) + 1440) % 1440 : 0;

module.exports = { HHMM, DATUM, offset, momentOffset, duurVan };
