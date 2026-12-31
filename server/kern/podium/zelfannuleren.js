/* RTG Podium, deelbestand "zelfannuleren": MAG EEN KOPER ZIJN KAARTJE TERUGGEVEN ALS HET
   EVENEMENT GEWOON DOORGAAT? Dat beslist de maker, per evenement (besluit van de eigenaar,
   30 december 2026). Zegt hij niets, dan is het nee. De koper leest het voor hij koopt.

   `terugUur` is het aantal uren voor de begintijd tot wanneer het mag; null is nee. Het
   gaat bij de koop mee op de verkoop. Strenger maken raakt een bestaande koper dus niet,
   ruimer maken geldt ook voor hem. Wie al binnen was, geeft zijn kaartje niet meer terug. */
'use strict';
const klok = require('../../lib/klok');
const UUR = 3600 * 1000, MAX_UUR = 720;

/* Wat de maker invult: leeg of null is nee; undefined betekent dat er niets is gevraagd. */
function keurUur(waarde) {
  if (waarde == null || waarde === '') return { uur: null };
  const uur = Number(waarde);
  return Number.isInteger(uur) && uur >= 0 && uur <= MAX_UUR ? { uur } : { status: 400, error: 'Kies een aantal hele uren van 0 tot ' + MAX_UUR + '.' };
}
const van = x => (x && Number.isInteger(x.terugUur) ? x.terugUur : null);
/* De ruimste van wat bij de koop gold en wat de maker nu toestaat. */
function geldend(k, v) {
  const toen = van(v), nu = k.evenement && k.evenement.id === v.evenementId ? van(k.evenement) : null;
  return toen == null ? nu : nu == null ? toen : Math.min(toen, nu);
}
const totMs = (start, uur) => new Date(start).getTime() - uur * UUR;
function zin(uur, start) {
  if (uur == null) return 'Zelf annuleren kan niet.';
  const tot = uur === 0 ? 'het begint' : uur + ' uur voor het begin';
  return 'Zelf annuleren kan tot ' + tot + '; u krijgt dan alles terug.' + (klok.nu() > totMs(start, uur) ? ' Die tijd is al voorbij.' : '');
}
const voorKoop = ev => zin(van(ev), ev.start) + ' Gaat het niet door, dan krijgt u altijd uw geld terug.';

/* Mag deze koper zijn kaartje nu zelf teruggeven? */
function mag(k, v) {
  if (v.stand !== 'betaald' || !v.koper || !v.start || v.uitgezonden || v.gebruikt) return false;
  const uur = geldend(k, v);
  return uur != null && klok.nu() <= totMs(v.start, uur);
}
const tekst = (k, v) => (v.gebruikt || v.uitgezonden ? 'Dit kaartje is gebruikt of het evenement is geweest; annuleren kan niet meer.' : v.start ? zin(geldend(k, v), v.start) : zin(null));
/* De kijker is binnen: vanaf nu is het kaartje gebruikt. */
function gebruikt(k, key, nu) {
  let raak = false;
  for (const v of k.kaartVerkoop || []) if (v.koper === key && v.stand === 'betaald' && !v.gebruikt && (!k.evenement || v.evenementId === k.evenement.id)) { v.gebruikt = nu; raak = true; }
  return raak;
}
module.exports = { keurUur, voorKoop, mag, tekst, gebruikt, van };
