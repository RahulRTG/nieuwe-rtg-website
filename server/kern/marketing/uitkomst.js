/* WAT DE BALIE VASTLEGT NA EEN UITGANG (./balie-besluit.js).

   GELUKT. Een uitgang zegt wat hij deed ({ ok, uitkomst, verwijzing }). Dat wordt
   op het voorstel gezet, en niets meer: waar het resultaat te vinden is voor de
   Post Analyst (./analyse.js) is een Salon-post of een aantal bezorgde mails,
   nooit een ontvanger; onder de vijf ook het aantal niet (../kleinaantal.js: null),
   en bij een draaiboek dat te weinig klanten raakt alleen dat (`dicht`, ./draaiboeken.js).
   Bij een klaargezet concept is het nummer van dat concept de verwijzing: de kaart wijst erheen.
   Zegt hij `gepland`, dan is er nog niets naar buiten: de post staat op de PR-klok
   en ./balie-stand.js vraagt bij elke lezing hoe het ermee staat. Zegt hij
   `klaargezet`, dan ligt er een concept in RTMAIL of op de site en verstuurt of
   publiceert een mens het: gedaan, maar niet naar buiten (./ochtend.js).

   NIET GELUKT. Een uitgang die weigert ({ error }) heeft niets gedaan. Dan wacht het
   voorstel weer op de manager, met de reden en de poging erbij: aanpassen, opnieuw
   proberen of afwijzen kan allemaal nog. Tot 22 december 2026 bleef het dan op
   `goedgekeurd` staan en was er niets meer mee te doen.

   ZELF. extern, kansen en projecten hebben geen kanaal: goedkeuren zet het concept
   klaar en de ondernemer verstuurt het. Dat is geen weigering. */
'use strict';
const klein = require('../kleinaantal');

function gelukt(v, r, scho) {
  v.uitgevoerd = !r.gepland;
  v.uitkomst = scho(r.uitkomst, 200) || null;
  v.uitgangReden = null;
  delete v.poging;
  if (r.gepland) v.gepland = { op: String(r.gepland) };
  if (r.klaargezet) v.klaargezet = true; else delete v.klaargezet;
  const w = r.verwijzing;
  if (w && ['salon', 'concept'].includes(w.soort) && w.id) v.verwijzing = { soort: w.soort, id: scho(String(w.id), 40) };
  if (w && w.soort === 'zaakpost') v.verwijzing = { soort: 'zaakpost', ...(w.dicht ? { bezorgd: null, dicht: true } : { bezorgd: klein.getal(w.bezorgd) }) };
}

function weerWacht(v) {
  v.status = 'wacht';
  v.uitgevoerd = false;
  v.uitkomst = null;
  v.uitgangReden = null;
  delete v.besluit;
  delete v.gepland;
}

function nietGelukt(v, reden, wie, op, scho) {
  weerWacht(v);
  v.uitgangReden = scho(reden || 'de uitgang weigerde', 200);
  v.poging = { op, door: wie, nr: ((v.poging && v.poging.nr) || 0) + 1 };
}

function zelf(v) {
  v.uitgevoerd = false;
  v.uitgangReden = v.uitgang === 'extern'
    ? 'concept om zelf te plaatsen; RTG koppelt geen extern platform'
    : 'concept om zelf te versturen; Werk OS heeft geen kanaal naar deze klant';
}

/* Een uitgang mag wachten (een factuur boeken wacht op de kluis) en mag stukgaan.
   Beide horen op een plek: `klaar` bij een antwoord, `fout` bij een fout, ook als
   die valt voordat er een belofte was. */
function voerUit(doe, klaar, fout) {
  let r;
  try { r = doe(); } catch (e) { return fout(e); }
  if (r && typeof r.then === 'function') return r.then((x) => klaar(x || {}), fout);
  return klaar(r || {});
}

module.exports = { gelukt, nietGelukt, weerWacht, zelf, voerUit };
