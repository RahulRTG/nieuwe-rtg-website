/* WAT DE BALIE VASTLEGT NA EEN UITGANG (./balie.js `beslis`).

   Een uitgang zegt wat hij deed ({ ok, uitkomst, verwijzing }) of waarom niet
   ({ error }). Dat wordt op het voorstel gezet, en niets meer: waar het
   resultaat te vinden is voor de Post Analyst (./analyse.js) is een Salon-post
   of een aantal bezorgde mails, nooit een ontvanger. Sommige uitgangen wachten
   (een factuur boeken wacht op de kluis); daarvoor is `wacht` er. */
'use strict';
const { ZELF_UITGANGEN } = require('./vorm');

function pasToe(v, r, scho) {
  v.uitgevoerd = !!r.ok;
  v.afhandeling = r.ok ? (['concept', 'bezorgd', 'geplaatst', 'gepland', 'geboekt'].includes(r.afhandeling) ? r.afhandeling : 'onbekend') : null;
  v.uitkomst = r.ok ? (scho(r.uitkomst, 200) || null) : null;
  const w = r.ok && r.verwijzing;
  if (w && w.soort === 'salon' && w.id) v.verwijzing = { soort: 'salon', id: scho(String(w.id), 40) };
  if (w && w.soort === 'zaakpost') v.verwijzing = { soort: 'zaakpost', bezorgd: Math.max(0, Number(w.bezorgd) || 0) };
  v.uitgangReden = r.ok ? null : scho(r.error || 'de uitgang weigerde', 200);
}

/* Geen uitgang: extern, kansen en projecten zijn een concept om zelf te versturen; de rest is niet aangesloten. */
function zonderUitgang(v) {
  v.uitgevoerd = false;
  v.afhandeling = null;
  v.uitgangReden = v.uitgang === 'extern'
    ? 'concept om zelf te plaatsen; RTG koppelt geen extern platform'
    : (ZELF_UITGANGEN.includes(v.uitgang) ? 'concept om zelf te versturen; Werk OS heeft geen kanaal naar deze klant'
      : 'deze uitgang is nog niet aangesloten op de balie');
}

/* Een uitgang die een belofte teruggeeft, wordt afgewacht; een fout erin wordt een reden. */
function wacht(r, klaar) {
  if (r && typeof r.then === 'function') return r.then((x) => klaar(x || {}), (e) => klaar({ error: (e && e.message) || 'de uitgang faalde' }));
  return klaar(r || {});
}

module.exports = { pasToe, zonderUitgang, wacht };
