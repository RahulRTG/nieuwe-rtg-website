/* Merge van handelingLog: nieuwste eerst, retentie aan de staart.
   Zelfstandig domeincontract onder het PostgreSQL-collectieslot. */
'use strict';
const keten = require('../lib/keten');
const { conflict, gebroken, zonder } = require('./spoorketen');
const HANDELING_MAX = 50000;
const json = v => JSON.stringify(v);

/* handelingLog staat nieuwste-eerst. Een geldige requesttoevoeging is daarom
   een nieuwe kop, gevolgd door een ongewijzigde prefix van de oude lijst (de
   alleroudste staart mag door de bewaarlimiet zijn afgekapt). */
function handelingToevoegingen(basis, variant, naam) {
  const b = Array.isArray(basis) ? basis : [];
  const v = Array.isArray(variant) ? variant : conflict(naam + ' is geen lijst.');
  const oud = new Map(b.filter(Boolean).map(r => [r.hash, json(r)]));
  let grens = v.findIndex(r => r && oud.has(r.hash));
  if (grens < 0) grens = v.length;
  const nieuw = v.slice(0, grens), gedeeld = v.slice(grens);
  if (nieuw.some(r => !r || typeof r.hash !== 'string' || !r.hash || oud.has(r.hash)) ||
      gedeeld.some(r => !r || !oud.has(r.hash)))
    conflict(naam + ' is niet uitsluitend aan de kop uitgebreid.');
  if (b.length && !gedeeld.length && nieuw.length)
    conflict(naam + ' deelt geen bestaande ketenschakel meer.');
  const verwacht = b.slice(0, gedeeld.length);
  if (gedeeld.length !== verwacht.length || gedeeld.some((r, i) => json(r) !== json(verwacht[i])))
    conflict(naam + ' herschrijft bestaand bewijs.');
  let ouder = gedeeld.find(r => r && r.hash) || null;
  for (const r of nieuw.slice().reverse()) {
    const nr = ouder ? Number(ouder.nr) || 0 : 0;
    if (r.vorige !== (ouder ? ouder.hash : null) || Number(r.nr) !== nr + 1)
      conflict(naam + ' heeft geen oplopende ketenschakel.');
    ouder = r;
  }
  return nieuw;
}

function mergeHandeling(basis, ons, hun) {
  if (!keten.verifieer(hun).ok) gebroken('handelingLog', 'database', 'De actuele handelingLog-keten is gebroken.');
  if (!keten.verifieer(ons).ok) gebroken('handelingLog', 'verzoek', 'De request handelingLog-keten is gebroken.');
  /* Retentie verwijdert uitsluitend de oudste staart. Als de andere kant niet
     veranderde is de volledige geldige variant daarom leidend; via alleen de
     append-merge zou zo'n legitieme snoei stil verloren gaan. */
  if (json(hun) === json(basis)) {
    handelingToevoegingen(basis, ons, 'handelingLog/request');
    return ons;
  }
  if (json(ons) === json(basis)) {
    handelingToevoegingen(basis, hun, 'handelingLog/database');
    return hun;
  }
  const nieuw = handelingToevoegingen(basis, ons, 'handelingLog/request');
  const hunNieuw = handelingToevoegingen(basis, hun, 'handelingLog/database');
  const uit = hun.slice();
  /* Een al gecommitte regel komt er niet nog een keer bij: een vroege commit
     (db/verzoekspoor.js) naast de requestcommit van hetzelfde verzoek biedt
     dezelfde regel aan. Zelfde inhoud (tijd, wie, pad, verzoek-id) is
     dezelfde gebeurtenis. */
  const al = new Set(hunNieuw.map(r => json(zonder(r, ['hash', 'vorige', 'nr']))));
  /* `nieuw` staat nieuwste-eerst; hang de oudste toevoeging eerst aan de
     actuele DB-kop om de requestvolgorde te behouden. */
  for (const regel of nieuw.slice().reverse()) {
    const kern = zonder(regel, ['hash', 'vorige', 'nr']);
    if (al.has(json(kern))) continue;
    keten.noteerIn(uit, kern, HANDELING_MAX);
  }
  return uit;
}

module.exports = { mergeHandeling, handelingToevoegingen };
