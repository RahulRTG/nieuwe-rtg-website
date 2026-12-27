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
   twee erbij, en gelijk aan elkaar zien ze eruit als een.

   EN HIJ KOMT NIET TERUG. Schreef een ander hem intussen in een lijst die de wissing al schoon
   had, dan botst het: opnieuw gedaan neemt zij die regel mee. Anders stond hij na zijn wissing in
   een rij waar niemand nog naar kijkt. */
'use strict';

const { itemSleutel } = require('../db/merge');
const { voegVeilig, conflict } = require('./verzoekmerge');
const heelnaam = require('../lib/heelnaam');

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

function getalAnders(a, b) {
  if (typeof b === 'number') return typeof a === 'number' && a !== b;
  return !!a && !!b && typeof a === 'object' && typeof b === 'object' && Object.keys(b).some((k) => getalAnders(a[k], b[k]));
}

/* `b` is wat de wissing las, `ons` wat zij ervan maakte, `hun` wat er nu staat. Geeft de lijst, of
   null als niet te zeggen is waar iets hoort: dan geldt de gewone regel van ./verzoekmerge.js. */
function lijstNaWissing(b, ons, hun, pad, verder) {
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
  const naam = heelnaam(wie.codenaam), key = new RegExp(String(wie.key).replace(/[^\w]/g, '\\$&') + '(?!\\d)');
  const noemt = (waarde) => { const t = json(waarde) || ''; return key.test(t) || naam.noemt(t); };
  return noemt(uit) && !noemt(ons) ? conflict(sleutel) : uit;
}

module.exports = { voegWissingSamen };
