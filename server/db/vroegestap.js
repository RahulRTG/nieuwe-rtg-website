/* WAT EEN VERZOEK HALVERWEGE AL DEED, en dus niet meer terugdraait als het botst.

   Een nieuwe ronde (./herkans.js) begint van voren af aan. Liet de vorige iets achter dat de nieuwe nog
   eens zou doen (een code die nu op is, een mail die weg is), dan komt er geen: `laatAchter(wat)`.

   MET EEN SLEUTEL MAG HET WEL. Een lid betaalt zijn bestelling en zijn saldo is te laag. Dan is de
   bijlading al bij de bank betaald en bijgeschreven voordat de bestelling vastligt. Botst die daarna met
   een ander, dan ziet een nieuwe ronde het saldo gewoon staan. Zo'n stap draagt een sleutel: het id van
   de betaling, de economische sleutel van de boeking. DIE SLEUTEL IS EEN BELOFTE van wie hem meegeeft:
   dezelfde stap nog eens zetten verandert niets.

   DE BELOFTE GAAT OVER DIE ENE STAP. Een vroege vastlegging neemt ook mee wat het verzoek zelf al in
   dezelfde collectie had gezet (../pg/eigenwerk.js), en daar zegt de sleutel niets over: een boeking
   zonder sleutel die zo meeging, zou een nieuwe ronde nog eens doen. Dan komt er dus geen (`eigenMee`).

   EN DE OPSLAG HOUDT DE REST TEGEN (`zetVast`, vlak voor de COMMIT). Een volgende ronde zet de stappen van
   de vorige onder dezelfde sleutels, en mag verder komen dan zij: botste die tussen de code en het geld,
   dan begint de betaling nu pas. Maar dezelfde SOORT stap onder een andere sleutel is er een te veel. Die
   draait terug, en de klant krijgt het antwoord van de botsing.

   WAT EEN SOORT IS. De bank is er een, samen met de bijschrijving van diezelfde betaling: daar komt nooit
   een tweede van, dus de server begint niet uit zichzelf aan een tweede afschrijving. Elke soort boeking in
   het grootboek is er ook een (een rit, een deel aan de kassa). Na het bijladen betaalt de nieuwe ronde de
   rit dus gewoon, van het saldo dat er al bij kwam. En zette zij alles van zo'n soort eerst opnieuw onder
   dezelfde sleutels, dan is een stap erbij geen vervanger maar het vervolg (het tweede deel van een
   betaling in delen), en mag hij. Bij de bank geldt dat laatste niet. */
'use strict';
const { AsyncLocalStorage } = require('node:async_hooks');
const context = require('./verzoekcontext');
const { maakSleutel } = require('./economische-identiteit');
const volgorde = require('./volgorde');

const buitenshuis = new AsyncLocalStorage();   // de stap waar een aanroep naar buiten bij hoort

function laatAchter(wat, stap) {
  const ctx = context.huidige();
  if (!ctx || !ctx.open) return;
  if (stap) (ctx.stappen || (ctx.stappen = new Set())).add(stap);
  else if (!ctx.achter) ctx.achter = wat;
}

const andereStap = () => Object.assign(new Error('Een nieuwe ronde zet deze stap niet nog eens onder een andere sleutel.'),
  { code: 'PG_REQUEST_CONFLICT', andereStap: true });
/* Een stap heet `soort:nummer`; een boeking draagt de soort van haar economische sleutel mee (`boeking:pay-kas:...`). */
const soort = stap => stap.split(':', stap.startsWith('boeking:') ? 2 : 1).join(':');
/* Om welke bankbetaling gaat deze stap? De betaling zelf en haar bijschrijving (../kern/pay/oplaadwaarheid.js) zijn dezelfde. */
const betaling = stap => (stap.startsWith('boeking:pay-oplaad:') ? stap.slice(8)
  : stap.startsWith('betaling:') && stap.length > 9 ? maakSleutel('pay-oplaad', [stap.slice(9)]) : null);
/* Mag dit verzoek deze stap zetten? null, of de fout waarmee hij weigert. `eerdereStappen` komt van ./herkans.js;
   `weer` is wat deze ronde daarvan al opnieuw zette. */
function belet(stap) {
  const ctx = context.huidige(), eerder = ctx && ctx.open && ctx.eerdereStappen;
  if (ctx && ctx.open && volgorde.rondeIngehaald(ctx, undefined, true)) return volgorde.botsing();   // het latere verzoek gaat voor
  if (!eerder) return null;
  if (!stap) return andereStap();
  if (eerder.has(stap)) { (ctx.weer || (ctx.weer = new Set())).add(stap); return null; }
  const mijn = betaling(stap), zelfde = [...eerder].filter(s => (mijn ? betaling(s) : soort(s) === soort(stap)));
  if (!zelfde.length) return null;
  if (mijn) return zelfde.some(s => betaling(s) === mijn) ? null : andereStap();
  return zelfde.every(s => ctx.weer && ctx.weer.has(s)) ? null : andereStap();
}

/* Is dit een nieuwe ronde na een die al iets had vastgelegd? */
const naStap = () => { const ctx = context.huidige(); return !!(ctx && ctx.open && ctx.eerdereStappen); };

/* Voor de transacties die halverwege een verzoek vastleggen. `poging` is het blaadje dat zij invullen, en
   `klaar` zegt daarna wat er is achtergebleven, ook als er na de COMMIT nog iets misging. */
const poging = stap => ({ nee: belet(stap), sleutel: stap });
function zetVast(blaadje, eigenMee) {
  if (blaadje.nee) throw blaadje.nee;
  blaadje.vast = true;
  if (eigenMee) blaadje.sleutel = null;
}
const klaar = blaadje => { if (blaadje.vast) laatAchter('vastgelegd', blaadje.sleutel); };

/* Naar buiten bellen als deel van een stap: de bank, met het id van de betaling als vaste sleutel. */
function metStap(stap, fn) {
  const nee = belet(stap), ctx = context.huidige();
  if (nee) { ctx.hardeFout = ctx.hardeFout || nee; throw nee; }   // ook wie hem opvangt maakt er geen 200 van
  return buitenshuis.run(stap, fn);
}
const naarBuiten = () => laatAchter('buiten', buitenshuis.getStore());

module.exports = { laatAchter, belet, naStap, poging, zetVast, klaar, metStap, naarBuiten };
