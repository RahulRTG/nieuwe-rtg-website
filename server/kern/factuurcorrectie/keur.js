/* DE KEURING VAN EEN FACTUURCORRECTIE -- mag het, en om hoeveel gaat het?

   Afgesplitst van ../factuurcorrectie.js omdat twee plekken hetzelfde antwoord
   nodig hebben: de motor, vlak voor hij boekt, en de kantoorroute, VOORDAT zij om
   een passkey of een tweede mens vraagt. Een medewerker die eerst zijn vinger
   geeft en dan hoort dat er een reden ontbreekt, leert zijn vinger geven.

   Puur: geen opslag, geen geld. */
'use strict';
const { GRONDEN, GROND } = require('../factuurcorrectie-gronden');

/* Wat er op deze factuur werkelijk is binnengekomen. NIET `bijdrage`: dat is
   wat er gevraagd werd, en bij een deelbetaling is dat meer dan er staat. */
const ontvangenCenten = inv => Math.round(Number(inv && inv.deelbetaald) || 0);

function keurOpgave({ grond, reden }) {
  const g = GROND.get(String(grond || ''));
  if (!g) return { status: 400, error: 'Kies een grond: ' + GRONDEN.map(x => x.id).join(', ') + '.' };
  const uitleg = String(reden || '').trim();
  if (uitleg.length < 3) return { status: 400, error: 'Een correctie draagt altijd een reden.' };
  return { ok: true, g, uitleg };
}

function keurFactuur(inv) {
  if (!inv) return { status: 404, error: 'Factuur niet gevonden.' };
  /* ALLEEN EEN BETAALDE FACTUUR. Op een openstaande factuur valt niets te
     compenseren -- die trek je in, en dat is een andere handeling. */
  if (inv.status !== 'paid') return { status: 409, error: 'Alleen een betaalde factuur kan worden gecorrigeerd.' };
  const centen = ontvangenCenten(inv);
  if (centen < 1) return { status: 409, error: 'Op deze factuur is niets ontvangen om terug te boeken.' };
  return { ok: true, centen, al: (Array.isArray(inv.correcties) && inv.correcties[0]) || null };
}

/* Wat het kantoor te zien krijgt van de facturen van een lid: alleen wat betaald
   is, en alleen wat nodig is om de juiste te kiezen. `bron` staat op de factuur zelf
   of is null; hij wordt niet geraden. */
const kiesbaar = facturen => (facturen || []).filter(i => i && i.status === 'paid').slice(0, 60).map(i => ({
  id: i.id, wat: String(i.desc || '').slice(0, 80), datum: i.date || null, centen: ontvangenCenten(i),
  bron: i.abonnement ? 'abonnement' : i.verbruik ? 'verbruik' : null,
  gecorrigeerd: !!(Array.isArray(i.correcties) && i.correcties.length)
}));

module.exports = { ontvangenCenten, keurOpgave, keurFactuur, kiesbaar };
