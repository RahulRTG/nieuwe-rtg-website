/* Dezelfde capaciteit bij tonen en uitvoeren; de reserveringsbron blijft leidend.

   EEN TAFEL IS TWEE UUR BEZET. Hier telde alleen exact dezelfde tijd mee: wie om
   19:00 volzat, was om 19:30 weer leeg. Nu telt elke reservering vanaf haar tijd
   twee uur mee, en is een moment vol als het DRUKSTE punt van uw eigen twee uur
   vol is. Twee gezelschappen die elkaar niet raken (18:00 en 20:30) tellen dus
   niet bij elkaar op.

   WAT GEEN PLEK HOUDT: een nee, een annulering, een no-show, wie al weg is, een
   verlopen tegenvoorstel, een aanvraag waar de zaak te lang niet op antwoordde en een
   tafel die niet op tijd vooraf is betaald. Die laatste drie worden berekend, zonder opruimtaak. */
'use strict';
const hoogstens = require('../../db/hoogstens');
const klok = require('../../lib/klok');
const tijdzone = require('../tijdzone');
const { betaalVerlopen } = require('./aanbetaling');

const TAFELDUUR_MIN = 120;
const UUR = 3600000;
const ANTWOORD_MS = 48 * UUR;   // zo lang heeft de zaak om op een aanvraag te antwoorden
const VOORAF_MS = UUR;          // en nooit later dan een uur voor de tafel zelf
const MINSTENS_MS = UUR / 2;    // een aanvraag voor straks houdt een half uur om gezien te worden
const VRIJ = ['geannuleerd', 'geweigerd', 'verlopen', 'no-show', 'afgerond'];

const minuten = t => { const [u, m] = String(t || '').split(':').map(Number); return u * 60 + m; };
function plaatsen(zaak) { return (zaak.tables || []).reduce((n, t) => n + (Number(t.seats) || 0), 0); }

function tegenvoorstelVerlopen(r) {
  return r.status === 'tegenvoorstel' && !(Date.parse(r.tegenvoorstel && r.tegenvoorstel.geldigTot) > klok.nu());
}
/* Tot wanneer kan de zaak nog antwoorden? In de tijdzone van de zaak; zonder zaak
   die van het huis. Leeg als de reservering geen leesbaar moment heeft. */
function antwoordTot(r, zaak) {
  const op = Date.parse(r.at), m = minuten(r.tijd);
  if (!Number.isFinite(op) || !/^\d{4}-\d{2}-\d{2}$/.test(String(r.datum)) || !Number.isFinite(m)) return null;
  const start = +tijdzone.moment(r.datum, m, zaak ? tijdzone.zaakZoneOfHuis(zaak) : undefined);
  return new Date(Math.min(op + ANTWOORD_MS, start, Math.max(start - VOORAF_MS, op + MINSTENS_MS))).toISOString();
}
function aanvraagVerlopen(r) {
  if (r.status !== 'aangevraagd') return false;
  const tot = Date.parse(r.antwoordTot || antwoordTot(r));
  return Number.isFinite(tot) && tot <= klok.nu();
}

// houdt deze reservering een plek vast die een tafel om `van` raakt?
const raaktAan = (code, datum, van) => r => r.supplierCode === code && r.datum === datum &&
  Math.abs(minuten(r.tijd) - van) < TAFELDUUR_MIN && !VRIJ.includes(r.status) && !tegenvoorstelVerlopen(r) && !aanvraagVerlopen(r) && !betaalVerlopen(r);

function bezet(reserveringen, code, datum, tijd) {
  const van = minuten(tijd), raakt = (reserveringen || []).filter(raaktAan(code, datum, van))
    .map(r => ({ van: minuten(r.tijd), personen: Number(r.personen) || 0 }));
  const om = m => raakt.filter(r => r.van <= m && m < r.van + TAFELDUUR_MIN).reduce((n, r) => n + r.personen, 0);
  return Math.max(om(van), ...raakt.filter(r => r.van > van).map(r => om(r.van)));
}
function past(zaak, reserveringen, datum, tijd, personen) {
  return bezet(reserveringen, zaak.code, datum, tijd) + personen <= plaatsen(zaak);
}
/* Wie een plek neemt, zegt dit erbij: samen met wie op hetzelfde moment boekt, nooit meer dan er stoelen zijn.
   De opslag telt per moment na (../../db/hoogstens.js) en kent het drukste punt niet vooraf. Daarom staat hier
   elke vijf minuten van de eigen twee uur een grens; op elk daarvan telt wie er dan zit. */
function houdPlek(zaak, datum, tijd) {
  const van = minuten(tijd), raakt = raaktAan(zaak.code, datum, van), stoelen = plaatsen(zaak);
  for (let m = van; m < van + TAFELDUUR_MIN; m += 5)
    hoogstens('reserveringen', r => (raakt(r) && minuten(r.tijd) <= m && m < minuten(r.tijd) + TAFELDUUR_MIN ? Number(r.personen) || 0 : 0), stoelen);
}
module.exports = { plaatsen, bezet, past, houdPlek, tegenvoorstelVerlopen, aanvraagVerlopen, antwoordTot, TAFELDUUR_MIN };
