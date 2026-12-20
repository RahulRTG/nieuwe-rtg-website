/* ============================================================================
   DE BEURT -- hooguit een verzoek begint per lusronde.

   WAAROM DIT ER IS. De lusmeter (server/meting-lus.js, monitorEventLoopDelay
   met resolutie 10) neemt een monster telkens als zijn eigen timer vuurt: hoe
   laat die was. node:http start elk verzoek meteen in de pollfase waarin het
   binnenkomt, en in de storm (twaalf werkers) bleken de lange lusrondes zo'n
   twaalf handlers achter elkaar te bevatten. De meter zag hun SOM als een
   vertraging, ook als elk verzoek op zich kort was.

   WAT HET DOET. Elke motor geeft zijn 'request' hier af (web/index.js,
   app.listen). Het verzoek gaat achteraan in EEN rij voor het hele proces;
   een setImmediate start er per lusronde precies een, de oudste eerst, en
   plant de volgende alleen als er nog iets wacht. Tussen twee starts komen
   de timers en de andere I/O aan de beurt. Een lege rij kost niets: er staat
   dan geen immediate klaar en de lus slaapt gewoon in zijn poll.

   WAT HET NIET DOET: het werk wordt er niet minder van. Elk verzoek kost
   evenveel; het krijgt alleen een andere plek in de tijd. Een kladversie
   met dezelfde regel (lokaal, een storm per variant, geen CI) bracht de
   lusmeter van p99 104,8 naar 80,0 ms, met een latentie p50/p95/p99 van
   21/89/144 ms in BEIDE (op emmerresolutie: 144 is een emmergrens) en
   546 -> 658 verhalen, alle geslaagd. Wat boven de 65 ms overbleef, zijn
   losse zware verzoeken en GC; die splitst dit niet. De meter telt monsters
   en geen tijd: zijn timer vuurt nu vaker op tijd, en dat is een deel van de
   winst. Er staat ook een prijs tegenover, in dezelfde twee stormen: de
   RSS-piek van 966 naar 1151 MB, de gauntlet van ~394 naar ~377 calls/s en
   de GC-pauzes boven 10 ms van 58 naar 73 (scavenges 25 -> 48). Bij een
   storm per variant is ruis niet uitgesloten, in beide richtingen. Over deze
   versie en over het TLS-pad van productie (RTG_TLS=1) zegt die meting
   niets; dat moet de storm op CI nog laten zien.

   DE WACHT IS ECHT, en de serverduur ziet hem niet: log.js en meting.js
   starten hun klok in de middleware, dus NA de beurt; de p99 van de storm
   meet aan de clientkant en telt hem wel. Daarom staan de rij en de wacht
   apart op /api/metrics (rtg_beurt_*). Werk dat met setImmediate ademt
   (meting-lijf, de grootboekveger) wisselt nu af met een verzoek in plaats
   van met een dozijn.

   DE CONTEXT (invariant I4). Een motor biedt het verzoek aan in een context
   (bij node:http die van listen(), bij de eigen motor die van de socket), en
   de app hoort precies die te krijgen. Daarom legt elk verzoek bij
   binnenkomst zijn EIGEN AsyncResource vast en draait de app in diens
   scope: nooit twee verzoeken in een scope, nooit een verzoek in de context
   van de rij of van een vorig verzoek. De rij zelf wordt gepland via
   losVanVerzoek, in de nulcontext, met de globale setImmediate (die ziet
   scripts/contextdoorgifte.js). Alleen de executionAsyncId van de start
   verandert, en niets in server/, scripts/ of test/ leest die.

   GEEN SNELPAD. Onder het plafond valt elke start in een checkfase, een per
   checkfase, en dat is na te tellen. Een verzoek direct starten als de rij
   leeg is, scheelt lokaal gemeten een tot twee microseconden per verzoek (de
   setImmediate-hop alleen al een), verwaarloosbaar naast een verzoek, en
   opent een rand: de eigen motor brengt zijn volgende verzoek met
   setImmediate binnen, dus ook in een checkfase.

   EEN GOOI UIT DE APP blijft een uncaughtException voor procesbewaking, en
   de client van dat verzoek krijgt, net als zonder beurt, geen antwoord. Bij
   een gewone start gaat de gooi uit de immediate van de rij; de volgende
   ronde wordt in een finally gepland, dus de rest van de rij blijft niet
   staan. Boven het plafond start het oudste verzoek BINNEN de aanroep
   waarmee de motor een ander verzoek aanbiedt, en daar rolde zijn gooi de
   parser van die onschuldige verbinding af: het volgende gepijplijnde
   verzoek verdween, het volgende keep-alive-verzoek kreeg 400. Daar vangt
   de beurt hem dus en gooit hem opnieuw in een nextTick, in de nulcontext:
   buiten de stapel van de motor, en nog altijd niet opgevangen.

   HET ENIGE ANDERE GEDRAG: een verzoek waarvan de client weg is voordat het
   aan de beurt is, start niet. Node heeft 'close' en 'aborted' dan al
   uitgezonden; een app die daar later naar luistert, hoort het nooit, en dan
   lekken de teller van open verzoeken (meting.js), de idem-vlucht, het
   verzoekframe, een body die nooit 'end' geeft en de pings van een SSE-
   stroom. De client ziet hetzelfde als anders: geen antwoord. Maar een
   volledig ontvangen POST van zo'n client wordt niet uitgevoerd, en een
   client die na zijn verzoek halfsluit, verliest zijn antwoord zodra hij
   moest wachten. Telt als `overgeslagen`.

   HET PLAFOND IS EEN KEUZE, geen meting. Zonder grens trekt elke korte
   pollfase alles wat klaarstaat de heap in (gemeten 2,3 tot 2,8 KB per
   verzoek, de body daarbuiten), en valt de TCP-tegendruk van de kernel weg.
   Wachten er meer dan PLAFOND (de storm komt tot zo'n 12), dan start het
   OUDSTE meteen, in zijn eigen context: de volgorde blijft en de starts
   stapelen weer zoals vroeger, maar elk verzoek wacht dan nog achter 64
   anderen. Telt als `doorgestart`. Geen 503 en geen afwijzing: dat is een
   besluit van de eigenaar en staat hier niet.

   DE EIGEN MOTOR (lib/http1.js) leest de body pas als de app begint: hij
   geeft daarvoor een derde argument mee, en LATER als antwoord zegt hem dat
   de app nog niet begonnen is.
   ========================================================================== */
'use strict';
const { AsyncResource } = require('async_hooks');
const { performance } = require('perf_hooks');
const { losVanVerzoek } = require('./losvanverzoek');

const PLAFOND = 64;
const LATER = Symbol('beurt: de app begint later');

/* Begrensd door PLAFOND, dus shift() blijft goedkoop. */
const rij = [];
let gepland = false;
const tel = { gestart: 0, overgeslagen: 0, doorgestart: 0, maxWachtend: 0, wachtSomMs: 0, wachtMaxMs: 0 };

/* Is de client weg? Per motor een andere plek. */
function weg(req, res) {
  if (req.destroyed === true || res.destroyed === true) return true;   // node:http, https, HTTP/1 onder TLS
  if (res.stream) return res.stream.destroyed === true;                // http2: alleen de stream weet het
  return !!(req.socket && req.socket.destroyed);                       // de eigen motor
}

function draai(v) {
  v.app(v.req, v.res);
  if (v.begin !== null) v.begin();
}

/* De wacht telt ook als het verzoek wordt overgeslagen: die client wachtte ook. */
function start(v) {
  const wacht = performance.now() - v.binnen;
  tel.wachtSomMs += wacht;
  if (wacht > tel.wachtMaxMs) tel.wachtMaxMs = wacht;
  if (weg(v.req, v.res)) { tel.overgeslagen++; v.bron.emitDestroy(); return; }
  tel.gestart++;
  try { v.bron.runInAsyncScope(draai, null, v); }
  finally { v.bron.emitDestroy(); }
}

function plan() {
  if (gepland || rij.length === 0) return;
  gepland = true;
  losVanVerzoek(setImmediate, aanDeBeurt);
}

/* Een start per ronde; de volgende ronde in de finally, na de scope. */
function aanDeBeurt() {
  gepland = false;
  try { if (rij.length > 0) start(rij.shift()); }
  finally { plan(); }
}

function gooiOpnieuw(e) { throw e; }

/* De handler die een motor krijgt in plaats van de app. Boven het plafond
   draait een ANDER verzoek op de stapel van deze motor; zijn gooi gaat
   daarom via een nextTick (zie de kop). */
function metBeurt(app) {
  return function beurtIngang(req, res, begin) {
    rij.push({ app, req, res, begin: typeof begin === 'function' ? begin : null,
      bron: new AsyncResource('RTG_BEURT', { requireManualDestroy: true }), binnen: performance.now() });
    plan();
    if (rij.length > PLAFOND) {
      tel.doorgestart++;
      try { start(rij.shift()); } catch (e) { losVanVerzoek(process.nextTick, gooiOpnieuw, e); }
    }
    if (rij.length > tel.maxWachtend) tel.maxWachtend = rij.length;
    return LATER;
  };
}

/* De stand, voor /api/metrics en de toets. */
function beurtStand() {
  return Object.assign({ wachtend: rij.length, gepland }, tel);
}

module.exports = { metBeurt, beurtStand, LATER, PLAFOND };
