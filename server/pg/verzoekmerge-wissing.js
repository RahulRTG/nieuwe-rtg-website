/* PostgreSQL-opslag, deel "verzoekmerge", voor EEN SOORT VERZOEK: "verwijder mijn gegevens".

   Een wissing raakt tientallen lijsten, en op een drukke site schrijft er altijd iemand in een
   daarvan. ./verzoekmerge.js weigert dan elke lijst waarvan de rijen geen `id` dragen: de
   verblijven, de boekingen, en de lijst van alle zaken samen. Voor een boeking is dat goed, want
   zo krijgen twee mensen nooit dezelfde nacht. Voor een wissing betekende het dat iemand zijn
   recht pas kreeg op een moment dat niemand iets deed.

   EEN WISSING NEEMT NIETS IN. Zij haalt rijen weg, haalt een naam uit een rij, en zet er hooguit
   een regel bij. Daarom neemt zij de lijst van de ander, en doet daarop wat zij met haar eigen
   lijst deed. Een rij die zij aanraakt moet daar nog precies zo staan. Veranderde een ander juist
   die rij, dan botst het nog steeds, tenzij de rij een eigen nummer heeft (`id`, `ref`, `code`)
   en de twee verschillende velden raakten.

   EEN GETAL DAT BEIDE KANTEN EVENVEEL VERANDERDEN, BOTST OOK. Twee stukken terug in de verkoop is
   twee erbij, en gelijk aan elkaar zien ze eruit als een. Onderaan staat waar dat voor een gewoon
   verzoek ook geldt.

   EEN LOGBOEK DAT AAN ELKAAR HANGT (lib/keten.js: elke regel draagt het zegel van de vorige) is
   geen lijst om rijen in te passen. Wat de wissing erin schreef, wordt opnieuw geschreven boven
   op wat er nu staat, zoals ./verzoekinlog.js dat met het inlogspoor doet.

   EN HIJ KOMT NIET TERUG. Schreef een ander hem intussen in een verzameling die de wissing
   schoonmaakt, dan staat hij er vaker in dan zij hem liet staan, en botst het: opnieuw gedaan
   neemt zij die regel mee. Tellen en niet kijken of hij er staat, want een bestelling houdt zijn
   sleutel met een reden. WAT DIT NIET ZIET: een verzameling die de wissing niet aanraakte, en
   een verzoek dat hem nog zag en pas na haar landt. Daar staat hij dan weer. */
'use strict';

const { itemSleutel } = require('../db/merge');
const { voegVeilig, conflict } = require('./verzoekmerge');
const heelnaam = require('../lib/heelnaam');
const keten = require('../lib/keten');

const json = (v) => JSON.stringify(v);
const veld = (naam) => (rij) => rij && typeof rij === 'object' && typeof rij[naam] === 'string' && rij[naam] ? rij[naam] : null;
const NUMMERS = [itemSleutel, veld('ref'), veld('code')];
const uniek = (lijst, nummer) => {
  const gezien = new Set(lijst.map(nummer));
  return gezien.size === lijst.length && !gezien.has(null);
};
/* Zonder eigen nummer heet een rij naar zijn inhoud; de tweede die precies gelijk is, is "de tweede". */
function naarInhoud(lijst) {
  const keer = new Map();
  return lijst.map((rij) => { const j = json(rij), n = keer.get(j) || 0; keer.set(j, n + 1); return j + '#' + n; });
}

/* Alleen bijschrijven: onder haar nieuwe regels staat nog precies wat zij las. Een vol logboek liet
   daarbij zijn oudste regels vallen, en dat doet het nu weer. */
const geketend = (lijst) => lijst.some((rij) => rij && typeof rij === 'object' && rij.hash && 'vorige' in rij);
function ketenNaWissing(b, ons, hun) {
  const n = b.length ? ons.findIndex((rij) => json(rij) === json(b[0])) : ons.length, oud = ons.length - n;
  if (n < 0 || json(ons.slice(n)) !== json(b.slice(0, oud))) return null;
  const uit = hun.slice();
  for (const { hash, vorige, nr, ...regel } of ons.slice(0, n).reverse()) keten.noteerIn(uit, regel, oud < b.length ? ons.length : 0);
  return uit;
}

/* Welke rij van nu bij welke rij van toen hoort. Op eigen nummer, en anders op inhoud: wat gelijk bleef valt weg, de rest
   hoort op volgorde bij elkaar. Op plaats vergelijken zag na het weghalen van een rij overal andere getallen staan. */
function paren(a, b) {
  const nummer = NUMMERS.find((n) => uniek(a, n) && uniek(b, n));
  if (nummer) { const oud = new Map(a.map((rij) => [nummer(rij), rij])); return b.map((rij) => [oud.get(nummer(rij)), rij]); }
  const na = naarInhoud(a), nb = naarInhoud(b), inA = new Set(na), inB = new Set(nb), rest = a.filter((_, i) => !inB.has(na[i]));
  return b.filter((_, i) => !inA.has(nb[i])).map((rij, i) => [rest[i], rij]);
}
/* Veranderde er tussen `a` en `b` een getal waar `telt` ja op zegt? Een nieuw record brengt een beginstand mee: geen wijziging. */
const anders = (telt) => function loop(a, b, pad) {
  if (typeof b === 'number') return typeof a === 'number' && a !== b && telt(pad);
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) && Array.isArray(b)) return paren(a, b).some(([x, y]) => loop(x, y, pad));
  return Object.keys(b).some((k) => loop(a[k], b[k], pad + '.' + k));
};
const getalAnders = anders(() => true);

/* `b` is wat de wissing las, `ons` wat zij ervan maakte, `hun` wat er nu staat. Geeft de lijst, of
   null als niet te zeggen is waar iets hoort: dan geldt de gewone regel van ./verzoekmerge.js. */
function lijstNaWissing(b, ons, hun, pad, verder) {
  if ([b, ons, hun].some(geketend)) return ketenNaWissing(b, ons, hun);
  const nummer = NUMMERS.find((n) => [b, ons, hun].every((lijst) => uniek(lijst, n)));
  const namen = (lijst) => (nummer ? lijst.map(nummer) : naarInhoud(lijst));
  // even lang: dan ging er alleen iets uit een rij, en staat elke rij nog op zijn plek
  const opPlek = !nummer && ons.length === b.length, nb = namen(b), nh = namen(hun);
  const no = opPlek ? ons.map((rij, i) => (json(rij) === json(b[i]) ? nb[i] : 'anders:' + i)) : namen(ons);
  const inB = new Set(nb), inOns = new Set(no);
  const cellen = hun.map((rij) => ({ rij, blijft: true, erna: [] }));
  const cel = new Map(nh.map((naam, i) => [naam, cellen[i]])), vooraan = [], achteraan = [];

  for (let i = 0, j = 0; i < b.length || j < ons.length;) {
    if (i < b.length && nb[i] === no[j]) {
      // dezelfde rij; met een eigen nummer kan er iets uit gehaald zijn. Haalde een ander hem weg, dan is hij weg.
      const c = cel.get(nb[i]);
      if (c && json(b[i]) !== json(ons[j])) c.rij = verder(b[i], ons[j], c.rij, pad + '[' + nb[i] + ']');
      i++; j++; continue;
    }
    const vanI = i, vanJ = j, erbij = [];
    let plek = null;
    for (; i < b.length && !inOns.has(nb[i]); i++) {
      const c = cel.get(nb[i]);
      if (!c && nummer) continue;                        // die haalde een ander al weg
      if (!c || json(c.rij) !== json(b[i])) return null; // en deze veranderde juist nu
      c.blijft = false; plek = plek || c.erna;
    }
    for (; j < ons.length && !inB.has(no[j]); j++) {
      const c = nummer && cel.get(no[j]);
      if (!c) erbij.push(ons[j]);
      else if (json(c.rij) !== json(ons[j])) return null; // hetzelfde nummer, en iets anders
    }
    if (i === vanI && j === vanJ) return null;            // een andere volgorde
    if (!erbij.length) continue;
    if (!plek) plek = i >= b.length ? achteraan : i === 0 ? vooraan : (cel.get(nb[i - 1]) || {}).erna;
    if (!plek) return null;
    plek.push(...erbij);
  }
  return [...vooraan, ...cellen.flatMap((c) => (c.blijft ? [c.rij, ...c.erna] : c.erna)), ...achteraan];
}

/* `wie` is { key, codenaam } van wie er gewist wordt. */
function voegWissingSamen(basis, ons, hun, sleutel, wie) {
  const uit = voegVeilig(basis, ons, hun, sleutel, { lijst: lijstNaWissing, telde: getalAnders });
  if (uit === ons) return uit;
  const naam = heelnaam(wie.codenaam), key = new RegExp(String(wie.key).replace(/[^\w]/g, '\\$&') + '(?!\\d)', 'g');
  const keer = (waarde) => ((json(waarde) || '').match(key) || []).length + naam.keerIn(waarde);
  return keer(uit) > keer(ons) ? conflict(sleutel) : uit;
}

/* Voor een verzoek dat zelf twee keer aan dezelfde collectie schreef (../db/verzoekwijziging.js). */
const TELT = { lijst: () => null, telde: getalAnders };

/* EEN SALDO IS EEN OPTELLING. Boeken twee verzoeken tegelijk hetzelfde bedrag, dan komen ze op hetzelfde getal uit, en
   dat is twee keer en niet een keer. Ook op een rekening die er nog niet was: die stond op nul. */
const saldoAnders = (a, b) => (typeof b === 'number' ? b !== (a || 0)
  : !!b && typeof b === 'object' && Object.keys(b).some((k) => saldoAnders((a || {})[k], b[k])));
const SALDO = { lijst: () => null, telde: saldoAnders };
const SALDI = new Set(['paySaldi', 'bankSaldi', 'directOntvangsten']);

/* WAT OPRAAKT OF WAARDE HEEFT, OOK, in welke collectie het ook staat: twee klanten die tegelijk elk een stuk kopen,
   halen er samen twee van de plank. Op naam, want bij een ander getal (een teller van kijkers, een stand die twee
   mensen op hetzelfde zetten) is hetzelfde antwoord geen verlies, en een "laad opnieuw" wel. Bij een nieuw record is
   het een beginstand en geen wijziging. */
const OP_NAAM = /(?:^|\.)(?:voorraad|saldo|tegoed(?:Centen)?|restCenten|punten|pot|besteed|uitgekeerd|opgehaald(?:Centen)?|bezet|beschikbaar)$/;
const OPRAAK = { lijst: () => null, telde: anders((pad) => OP_NAAM.test(pad)) };
const telling = (w) => (SALDI.has(w.sleutel) ? SALDO : w.dubbel ? TELT : OPRAAK);

module.exports = { voegWissingSamen, telling };
