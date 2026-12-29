/* WIE VAN DEZELFDE AFZENDER HET LAATST KWAM (alleen op PostgreSQL, en per server).

   Een verzoek dat botst loopt nog een keer, "alsof het een tel later was gekomen" (./herkans.js). Tussen twee
   mensen is dat goed: wie van hen eerst was, maakt niet uit. Bij EEN mens klopt het niet. Wie twee keer achter
   elkaar bewaart, wil dat het laatste blijft staan. Liep het eerste na het tweede nog een keer, dan stond het
   oude er weer, terwijl het scherm twee keer "opgeslagen" zei (nalezing van 29 december 2026).

   DE REGEL. Legde een LATER aangekomen verzoek van dezelfde afzender iets vast in een collectie waar dit verzoek
   ook in schrijft, dan legt een nieuwe ronde niets vast die een oude keuze over een nieuwere heen zet
   (./overschrijft.js). Het krijgt dan het antwoord van de botsing, zoals het dat altijd al kreeg. Raken de twee
   iets anders, dan hinderen ze elkaar niet: twee bonnen kort na elkaar op een kassa, twee gerechten op een
   keukenscherm. De logboeken tellen niet mee: daar schrijft elk verzoek in, en een regel erbij verdringt niets.
   De eerste ronde van een verzoek raakt dit nooit: daar waakt de opslag zelf (../pg/verzoekmerge.js).

   ZONDER VERGELIJKING IS HET NEE. Om te zien wat een oude keuze is, moet er bewaard zijn wat het verzoek de vorige
   keer las en schreef. Dat kunnen grote lijsten zijn. Ze blijven dus alleen staan als er op dat moment een later
   verzoek van dezelfde afzender loopt of al vastlag. Kwam dat pas daarna, of ging het om een account (dat loopt
   naast de collecties), dan geldt de collectie als geheel en is er geen nieuwe ronde.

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
const overschrijft = require('./overschrijft');

/* Zo lang kan een ouder verzoek van dezelfde afzender nog onderweg zijn: ruim boven de vijf seconden van
   ./herkans.js en boven wat een verzoek mag duren. */
const HOUD_MS = 120000, MAX = 50000;
const ACCOUNTS = ' accounts';              // een accountwijziging loopt naast de collecties (../accounts/transactie.js)
const LOGBOEK = new Set(['apiSpoor', 'handelingLog', 'inzageLog', 'securityLog']);   // SPOREN uit ./verzoekspoor.js
let teller = 0;
const kwam = new WeakMap();                // req -> { nr, wie, raakt, vorige }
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
  kwam.set(req, { nr, wie: null, raakt: null, vorige: null });
  if (!res || req.method === 'GET' || req.method === 'HEAD') return;
  bezig.set(nr, req);
  res.on('close', () => bezig.delete(nr));
}

function van(req) {
  const k = req && kwam.get(req);
  if (k && k.wie === null) k.wie = afzender(req);   // staat de legitimatie in de invoer en is die nog niet gelezen: straks weer
  return k && k.wie ? k : null;   // zonder legitimatie doet het verzoek niet mee
}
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

/* Een ronde botste met fout `e`: is een nieuwe zinloos? Zo niet, dan blijft staan waarmee de volgende te vergelijken is. */
function wijkt(r, e) {
  if (e && e.ingehaald) return true;
  const k = r && van(r.req), nu = k ? context.onbevestigdeWijzigingen(r.ctx).filter(w => !LOGBOEK.has(w.sleutel)) : [];
  const raakt = geraakt(r, nu);
  if (nu.length) k.vorige = raakt.length || looptLater(k) ? new Map(nu.map(w => [w.sleutel, { basisJson: w.basisJson, waardeJson: w.waardeJson }])) : null;
  return raakt.some(c => c === ACCOUNTS || !k.vorige);
}

/* Voor de plekken die alleen de context hebben: loopt hier een nieuwe ronde, en zet die iets ouds over iets nieuws? */
const RONDE = Symbol.for('rtg.ronde');     // ./herkans.js zet hem op het verzoek
function rondeIngehaald(ctx, wijzigingen) {
  if (!ctx || !ctx.req || ctx.req[RONDE] !== ctx) return false;
  const k = van(ctx.req), nu = wijzigingen || context.onbevestigdeWijzigingen(ctx);
  return geraakt({ req: ctx.req, ctx }, nu).some(c => {
    if (c === ACCOUNTS || !k.vorige) return true;
    // een collectie die er de vorige keer niet bij was, of die al vroeg vastligt, las wat er nu staat
    const was = k.vorige.get(c);
    return !!was && nu.some(w => w.sleutel === c && overschrijft(was, w));
  });
}
const botsing = () => Object.assign(new Error('Een later verzoek van dezelfde afzender ligt al vast.'), { code: 'PG_REQUEST_CONFLICT', ingehaald: true });

module.exports = { komtAan, legdeVast, ingehaald, wijkt, rondeIngehaald, botsing, afzender, HOUD_MS, MAX, LOGBOEK };
