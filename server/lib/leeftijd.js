/* Leeftijdshulp: zuivere functies, losgetrokken uit de kern. De leeftijd komt
   uit de geverifieerde paspoortdatum en stuurt welke functies een lid mag.

   DEZE MODULE VRAAGT DE TIJD AAN DE KLOK (server/lib/klok.js) EN NIET AAN HET
   BESTURINGSSYSTEEM, en dat is hier geen detail maar de reden dat de klok
   bestaat. Hierop hangt de 18+-poort: CLAUDE.md legt vast dat alles wat een
   prestatie bewaart buiten het potje pas mag als iemand achttien is. Wat er
   gebeurt op de dag dat een lid precies achttien wordt, was tot nu toe niet te
   toetsen -- je kunt niet wachten tot de jarige jarig is. Met de klok wel. */

const { datum } = require('./klok');
const tijdzone = require('../kern/tijdzone');

/* DE LEEFTIJDSGRENZEN VAN EEN RTG-LIDMAATSCHAP: EEN PLEK.

   Ze stonden op twee (routes/auth/aanmeldcontrole.js en
   kern/aanmeldgesprek-aanmeld.js), en scripts/eigenaar-aanmaken.js zou de derde
   zijn geworden -- precies de vorm waarin `pasVan` en de pasprijs hier al een
   keer uiteen zijn gelopen (LAT.md regel 4). De TEKSTEN blijven staan waar ze
   staan: die dragen het getal in woorden en hangen aan het woordenboek
   (translate/woordenboek), dus die mogen hier niet vandaan komen.

   De bovengrens is geen leeftijd maar een INVOERCONTROLE: 121 is geen mens maar
   een typefout in het jaartal, en die hoort bij de invoer geweigerd te worden en
   niet als bijzonder lid door het huis te reizen. */
const LID_MIN_LEEFTIJD = 15;
const LID_MAX_LEEFTIJD = 120;

// Hele jaren tussen een geboortedatum (YYYY-MM-DD) en vandaag; null bij ongeldig.
function leeftijdVan(geboren) {
  if (!geboren || !/^\d{4}-\d{2}-\d{2}$/.test(String(geboren))) return null;
  if (isNaN(new Date(geboren))) return null;
  /* Vandaag is vandaag in Nederland: wie om half een 's nachts jarig wordt, is
     dat in een UTC-container pas om twee uur. Een geboortedatum is een
     kalenderdag, dus hij wordt als tekst vergeleken en niet als moment. */
  const nu = tijdzone.datumIn(datum());
  let j = Number(nu.slice(0, 4)) - Number(geboren.slice(0, 4));
  if (nu.slice(5) < String(geboren).slice(5, 10)) j--;
  return j;
}

// Leeftijdsgroep die functies stuurt: jeugd (15-17), jongvolwassen (18-21), 21+.
function leeftijdsgroepVan(lft) {
  if (lft == null) return null;
  if (lft < 18) return '15-17';
  if (lft <= 21) return '18-21';
  return '21+';
}

/* AVG-TOESTEMMING: onder 16 geeft een ouder hem (UAVG art. 5). Een kind zonder
   geboortedatum telt als jonger -- bij twijfel de strengere weg. Een plek, want
   het dagboek (kern/welzijn.js) en het intrekken door de ouder
   (foundation/gezondheidstoestemming.js) moeten precies hetzelfde kind bedoelen. */
const AVG_TOESTEMMING_LEEFTIJD = 16;
function ouderGeeftToestemming(p) {
  const l = leeftijdVan(p && p.geboren);
  return l == null ? !!(p && p.rol === 'kind') : l < AVG_TOESTEMMING_LEEFTIJD;
}

/* 18 GEWORDEN IN EEN GEZIN. Vanaf die dag is het profiel van de jongvolwassene zelf en
   heeft de ouder er geen inzage meer in (foundation/gezinachttien.js). Gerekend uit de
   geboortedatum, dus geldig op de verjaardag zelf en niet pas na een ronde van de klok.
   Een profiel zonder geboortedatum wordt hier nooit vanzelf 18. */
const ZELFSTANDIG_LEEFTIJD = 18;
function zelfstandig(p) {
  if (!p || p.rol === 'gast') return false;
  if (p.zelfstandig) return true;
  return p.rol === 'kind' && (leeftijdVan(p.geboren) || 0) >= ZELFSTANDIG_LEEFTIJD;
}

/* Was dit kind 18 volgens een datum die er eerder stond? Een ouder die hem voor de verjaardag veranderde,
   kan het profiel na de echte verjaardag niet laten verdwijnen (foundation/gezinachttien-bewaak.js). */
const ooitZelfstandig = p => zelfstandig(p) ||
  !!p && p.rol === 'kind' && (p.geborenWas || []).some(d => (leeftijdVan(d) || 0) >= ZELFSTANDIG_LEEFTIJD);

module.exports = { zelfstandig, ooitZelfstandig, ZELFSTANDIG_LEEFTIJD, leeftijdVan, ouderGeeftToestemming, AVG_TOESTEMMING_LEEFTIJD, leeftijdsgroepVan, LID_MIN_LEEFTIJD, LID_MAX_LEEFTIJD };
