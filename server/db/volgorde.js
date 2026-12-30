/* EEN NIEUWE RONDE ZET GEEN OUDE KEUZE OVER EEN NIEUWERE HEEN (alleen op PostgreSQL).

   Een verzoek dat botst loopt nog een keer, "alsof het een tel later was gekomen" (./herkans.js). Rekent het opnieuw,
   dan is dat goed. Zet het blind dezelfde tekst neer als zonet, dan verdwijnt wat een ander intussen koos.

   DE REGEL. Wijzigen twee mensen tegelijk hetzelfde veld, dan krijgt de tweede het antwoord van de botsing: "laad
   opnieuw" (besluit van de eigenaar, 30 december 2026). Dat is te zien aan wat het verzoek de vorige keer las en
   schreef (./vorigeronde.js en ./overschrijft.js), dus ook als de ander op een andere server zat. Raken de twee iets
   anders, dan hinderen ze elkaar niet: twee bestellingen, twee bonnen op een kassa, twee gerechten op een
   keukenscherm. De logboeken tellen niet mee: daar schrijft elk verzoek in, en een regel erbij verdringt niets.
   De eerste ronde van een verzoek raakt dit nooit: daar waakt de opslag zelf (../pg/verzoekmerge.js).

   WAT AL VASTLIGT WORDT AFGEMAAKT. Legde dit verzoek al een stap vast, zoals een betaling (./vroegestap.js), dan weigert
   deze regel het niet meer om wat een ander schreef: afgeschreven geld zonder bestelling is erger dan een veld dat twee
   keer verandert. Voor die stap weigert hij wel.

   WIE ZIJN GEGEVENS WIST, KRIJGT NOOIT "LAAD OPNIEUW" om wat een ander schreef: een wissing heeft in de opslag haar eigen
   regels voor wat er naast landt (../pg/verzoekmerge-wissing.js).

   WIE VAN DEZELFDE AFZENDER HET LAATST KWAM gaat verder. Wie twee keer achter elkaar bewaart, wil dat het laatste blijft
   staan (nalezing van 29 december 2026). Is er niets om te vergelijken, dan wijkt het oudere verzoek: bij een account,
   dat naast de collecties loopt, en bij een stap die het nog wil vastleggen terwijl niet te zien is wat erna komt.

   WIE DE AFZENDER IS. Deze laag draait voor de inlogcontrole, dus er is nog geen account. Wel de legitimatie die
   het verzoek aanbiedt. Die gaat er gehasht in, zoals bij ../lib/dubbeltik.js: er staat geen token in het
   geheugen. Zonder legitimatie is er geen afzender en geldt de regel niet: een adres is geen mens. Een klas die
   zich vanaf een schooladres tegelijk aanmeldt, of een zaal op een wifi, zou anders als een afzender tellen en de
   nieuwe ronde kwijt zijn die juist voor hen bedoeld is. Wie een legitimatie deelt (een toestel met een
   personeelscode) telt wel als een afzender en krijgt dan soms het antwoord van de botsing terug.

   DE GRENS. Wie de afzender is, is het geheugen van een server. Een account dat twee mensen tegelijk wijzigen, krijgt
   de laatste stand. En dit gaat over HETZELFDE MOMENT: wie een scherm van een uur geleden bewaart, botst niet. */
'use strict';

const crypto = require('crypto');
const context = require('./verzoekcontext');
const ronde = require('./vorigeronde');
const { metLijst } = require('./overschrijft');

/* Zo lang kan een ouder verzoek van dezelfde afzender nog onderweg zijn: ruim boven de vijf seconden van
   ./herkans.js en boven wat een verzoek mag duren. */
const HOUD_MS = 120000, MAX = 50000;
const ACCOUNTS = ' accounts';              // een accountwijziging loopt naast de collecties (../accounts/transactie.js)
const LOGBOEK = new Set(['apiSpoor', 'handelingLog', 'inzageLog', 'securityLog']);   // SPOREN uit ./verzoekspoor.js
let teller = 0;
const kwam = new WeakMap();                // req -> { nr, wie, raakt, vorige, naast }
const bezig = new Map();                   // wat nu loopt: nr -> req, op volgorde van aankomst
const laatst = new Map();                  // afzender -> { waar: collectie -> hoogste nr dat er vastlegde, tot }

function afzender(req) {
  const kop = (req.headers && req.headers.authorization) || '', koek = (req.headers && req.headers.cookie) || '';
  const lijf = req.body && typeof req.body.token === 'string' ? req.body.token : '';
  if (!kop && !koek && !lijf) return null;
  return crypto.createHash('sha256').update('wie|' + kop + '|' + koek + '|' + lijf).digest('hex').slice(0, 32);
}

/* Bij binnenkomst: het volgnummer. Wie de afzender is volgt pas als het telt; dan is de invoer gelezen. */
function komtAan(req, res) {
  if (kwam.has(req)) return;
  const nr = ++teller;
  kwam.set(req, { nr, wie: null, raakt: null, vorige: null, naast: false });
  if (!res || req.method === 'GET' || req.method === 'HEAD') return;
  bezig.set(nr, req);
  /* Is de klant weg, dan loopt zijn ronde nog door, en die moet nog te vergelijken zijn. Antwoordt zij nooit, dan gaat het hier weg. */
  res.on('close', () => { bezig.delete(nr); if (kwam.get(req).vorige) setTimeout(() => klaar(req), HOUD_MS).unref(); });
}

function van(req) {
  const k = req && kwam.get(req);
  if (k && k.wie === null) k.wie = afzender(req);   // staat de legitimatie in de invoer en is die nog niet gelezen: straks weer
  return k && k.wie ? k : null;   // zonder legitimatie doet het verzoek niet mee
}

/* De uitkomst van dit verzoek staat vast (./postgres-verzoeken.js). */
function klaar(req) { const k = kwam.get(req); if (k && k.vorige) { ronde.laatGaan(k.vorige); k.vorige = null; } }

const looptLater = k => { for (const [nr, req] of bezig) if (nr > k.nr) { const l = van(req); if (l && l.wie === k.wie) return true; } return false; };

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

/* In welke collecties waar `r` ook in schrijft, legde een later aangekomen verzoek van dezelfde afzender iets vast?
   `r` is het verzoek met de ronde die nu loopt of net botste; wat een eerdere ronde wilde schrijven telt mee. */
function geraakt(r, wijzigingen) {
  const k = r && van(r.req);
  if (!k) return [];
  const mijn = k.raakt || (k.raakt = new Set()), l = laatst.get(k.wie);
  if (r.ctx) for (const c of collecties(r.ctx, wijzigingen)) mijn.add(c);
  return l ? [...mijn].filter(c => l.waar.get(c) > k.nr) : [];
}
const ingehaald = (r, wijzigingen) => geraakt(r, wijzigingen).length > 0;

const ligtVast = ctx => !!(ctx.stappen || ctx.eerdereStappen || ctx.achter);

const verdringt = (k, ctx, nu) => !!k && !!k.vorige && !ctx.wissing && nu.some(w => ronde.verdringt(k.vorige, w, metLijst(ctx.req && ctx.req.body)));

/* Een ronde botste met fout `e`: is een nieuwe zinloos? Zo niet, dan blijft staan waarmee de volgende te vergelijken is.
   Zonder plek om dat te bewaren komt er geen nieuwe ronde, behalve voor wie iets heeft af te maken. */
function wijkt(r, e) {
  if (e && e.ingehaald) return true;
  const k = r && kwam.get(r.req);
  if (!k) return false;
  const nu = context.onbevestigdeWijzigingen(r.ctx).filter(w => !LOGBOEK.has(w.sleutel));
  const raakt = geraakt(r, nu), mag = ligtVast(r.ctx);
  if (!mag && (raakt.includes(ACCOUNTS) || verdringt(k, r.ctx, nu))) return true;
  if (!nu.length) return false;
  k.naast = raakt.length > 0 || (!!van(r.req) && looptLater(k));
  k.vorige = ronde.bewaar(nu, k.vorige);
  return !k.vorige && !mag;
}

/* Voor de plekken die alleen de context hebben: loopt hier een nieuwe ronde, en zet die iets ouds over iets nieuws?
   `voorStap`: het gaat nu iets vastleggen en is nog niet klaar, dus wat het gaat schrijven is niet altijd te zien. Kwam
   het latere verzoek van dezelfde afzender pas na de botsing binnen, dan zet het die stap niet: anders lag de stap
   vast en werd de rest daarna geweigerd. */
const RONDE = Symbol.for('rtg.ronde');     // ./herkans.js zet hem op het verzoek
function rondeIngehaald(ctx, wijzigingen, voorStap = false) {
  if (!ctx || !ctx.req || ctx.req[RONDE] !== ctx) return false;
  if (ligtVast(ctx)) return false;
  const k = kwam.get(ctx.req), nu = wijzigingen || context.onbevestigdeWijzigingen(ctx), later = geraakt({ req: ctx.req, ctx }, nu);
  if (later.includes(ACCOUNTS) || (later.length && (!k.vorige || (voorStap && !k.naast)))) return true;
  return verdringt(k, ctx, nu);
}
const botsing = () => Object.assign(new Error('Een later verzoek van dezelfde afzender ligt al vast.'), { code: 'PG_REQUEST_CONFLICT', ingehaald: true });

module.exports = { komtAan, klaar, legdeVast, ingehaald, wijkt, rondeIngehaald, botsing, afzender, HOUD_MS, MAX, LOGBOEK };
