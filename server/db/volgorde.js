/* WIE VAN DEZELFDE AFZENDER HET LAATST KWAM (alleen op PostgreSQL, en per server).

   Een verzoek dat botst loopt nog een keer, "alsof het een tel later was gekomen" (./herkans.js). Tussen twee
   mensen is dat goed: wie van hen eerst was, maakt niet uit. Bij EEN mens klopt het niet. Wie twee keer achter
   elkaar bewaart, wil dat het laatste blijft staan. Liep het eerste na het tweede nog een keer, dan stond het
   oude er weer, terwijl het scherm twee keer "opgeslagen" zei (nalezing van 29 december 2026).

   DE REGEL. Een verzoek krijgt geen nieuwe ronde, en een nieuwe ronde die al loopt legt niets meer vast, zodra
   een LATER aangekomen verzoek van dezelfde afzender iets heeft vastgelegd in een collectie waar dit verzoek
   ook in schrijft. Het krijgt dan het antwoord van de botsing, zoals het dat altijd al kreeg. Raken de twee
   iets anders (een bestelling en een profielkeuze), dan hinderen ze elkaar niet. De logboeken tellen niet mee:
   daar schrijft elk verzoek in, en een regel erbij verdringt niets. De eerste ronde van een verzoek raakt dit
   nooit: daar waakt de opslag zelf (../pg/verzoekmerge.js).

   WIE DE AFZENDER IS. Deze laag draait voor de inlogcontrole, dus er is nog geen account. Wel de legitimatie die
   het verzoek aanbiedt. Die gaat er gehasht in, zoals bij ../lib/dubbeltik.js: er staat geen token in het
   geheugen. Zonder legitimatie is er geen afzender en geldt de regel niet: een adres is geen mens. Een klas die
   zich vanaf een schooladres tegelijk aanmeldt, of een zaal op een wifi, zou anders als een afzender tellen en de
   nieuwe ronde kwijt zijn die juist voor hen bedoeld is. Wie een legitimatie deelt (een toestel met een
   personeelscode) telt wel als een afzender en krijgt dan soms het antwoord van de botsing terug.

   DE GRENS. Dit is het geheugen van een server. Komt het latere verzoek bij een andere server binnen, dan weet
   deze het niet. Een scherm dat uit zichzelf blijft bewaren stuurt daarom een bewaring tegelijk. */
'use strict';

const crypto = require('crypto');
const context = require('./verzoekcontext');

/* Zo lang kan een ouder verzoek van dezelfde afzender nog onderweg zijn: ruim boven de vijf seconden van
   ./herkans.js en boven wat een verzoek mag duren. */
const HOUD_MS = 120000, MAX = 50000;
const ACCOUNTS = ' accounts';              // een accountwijziging loopt naast de collecties (../accounts/transactie.js)
const LOGBOEK = new Set(['apiSpoor', 'handelingLog', 'inzageLog', 'securityLog']);   // SPOREN uit ./verzoekspoor.js
let teller = 0;
const kwam = new WeakMap();                // req -> { nr, wie, raakt }
const laatst = new Map();                  // afzender -> { waar: collectie -> hoogste nr dat er vastlegde, tot }

function afzender(req) {
  const kop = (req.headers && req.headers.authorization) || '', koek = (req.headers && req.headers.cookie) || '';
  const lijf = req.body && typeof req.body.token === 'string' ? req.body.token : '';
  if (!kop && !koek && !lijf) return null;
  return crypto.createHash('sha256').update('wie|' + kop + '|' + koek + '|' + lijf).digest('hex').slice(0, 32);
}

/* Bij binnenkomst: het volgnummer. Wie de afzender is volgt pas als het telt; dan is de invoer gelezen. */
function komtAan(req) { if (!kwam.has(req)) kwam.set(req, { nr: ++teller, wie: null, raakt: null }); }

function van(req) {
  const k = req && kwam.get(req);
  if (k && k.wie === null) k.wie = afzender(req) || '';
  return k && k.wie ? k : null;   // zonder legitimatie doet het verzoek niet mee
}

/* De collecties waar dit verzoek in schrijft: wat al vroeg vastlag (./verzoekwijziging.js) en wat klaarstaat. */
function collecties(ctx, wijzigingen, accounts) {
  const uit = new Set(ctx.gezet);
  for (const w of wijzigingen || context.onbevestigdeWijzigingen(ctx)) uit.add(w.sleutel);
  if (accounts === undefined ? context.deelnemersMetWerk(ctx).length : accounts) uit.add(ACCOUNTS);
  for (const naam of LOGBOEK) uit.delete(naam);
  return uit;
}

/* Dit verzoek heeft `wijzigingen` vastgelegd. De oudste regels gaan weg zodra hun tijd om is. */
function legdeVast(ctx, wijzigingen = [], accounts = false, nu = performance.now()) {
  const k = ctx && van(ctx.req), raakt = k && collecties(ctx, wijzigingen, accounts);
  if (!k || !raakt.size) return;
  const was = laatst.get(k.wie), waar = was ? was.waar : new Map();
  for (const c of raakt) if (!(waar.get(c) > k.nr)) waar.set(c, k.nr);
  laatst.delete(k.wie);
  laatst.set(k.wie, { waar, tot: nu + HOUD_MS });
  for (const [wie, l] of laatst) { if (l.tot > nu && laatst.size <= MAX) break; laatst.delete(wie); }
}

/* Heeft een later aangekomen verzoek van dezelfde afzender iets vastgelegd waar `r` ook in schrijft? `r` is het
   verzoek met de ronde die nu loopt of net botste; wat een eerdere ronde wilde schrijven telt mee. */
function ingehaald(r, wijzigingen) {
  const k = r && van(r.req);
  if (!k) return false;
  const mijn = k.raakt || (k.raakt = new Set()), l = laatst.get(k.wie);
  if (r.ctx) for (const c of collecties(r.ctx, wijzigingen)) mijn.add(c);
  if (l) for (const c of mijn) if (l.waar.get(c) > k.nr) return true;
  return false;
}

/* Voor de plekken die alleen de context hebben: loopt hier een nieuwe ronde, en is die ingehaald? */
const RONDE = Symbol.for('rtg.ronde');     // ./herkans.js zet hem op het verzoek
const rondeIngehaald = (ctx, wijzigingen) => !!(ctx && ctx.req && ctx.req[RONDE] === ctx && ingehaald({ req: ctx.req, ctx }, wijzigingen));
const botsing = () => Object.assign(new Error('Een later verzoek van dezelfde afzender ligt al vast.'), { code: 'PG_REQUEST_CONFLICT', ingehaald: true });

module.exports = { komtAan, legdeVast, ingehaald, rondeIngehaald, botsing, afzender, HOUD_MS, MAX, LOGBOEK };
