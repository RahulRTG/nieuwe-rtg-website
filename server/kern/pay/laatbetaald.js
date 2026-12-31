/* EEN BESTELLING OF RIT UIT DE APP WAARVAN DE BETALING LUKTE, MAAR HET ANTWOORD WEGVIEL.

   De rij staat dan op onbetaald. Wordt zij geannuleerd of geweigerd, dan ging er niets
   terug: "niet betaald, dus niets terug te geven". Hier wordt eerst aan RTG Pay gevraagd of
   er is afgeschreven, met dezelfde sleutel als de betaling zelf (../lidacties/betalen.js en
   ../lidacties/ritbetalen.js). Is dat zo, dan staat `laatBetaald` op de rij en gaat het geld
   langs de ene terugweg (./bonterug.js) naar het lid, precies een keer.

   De rij wordt daarbij NIET op betaald gezet: er is niets verkocht, dus het is geen omzet en
   er hoort geen factuur, commissie of creditnota bij. */
'use strict';
const { bonTerug } = require('./bonterug');
const SLEUTEL = { order: 'order:', ride: 'rit:' };
const ONZEKER = 'Er kwam geen bevestiging van uw betaling. Is er toch iets afgeschreven, dan gaat dat vanzelf terug naar uw RTG-saldo.';

const ontvangst = (pay, item, soort) => (pay && pay.ontvangstZaak && item.customerCodename
  ? pay.ontvangstZaak({ codenaam: item.customerCodename, supplierCode: item.supplierCode, idem: SLEUTEL[soort] + item.ref, ref: item.ref }) : null);
const betaald = (pay, item, soort) => !!(ontvangst(pay, item, soort) || {}).ok;
// staat er nog geld van een gestopte bestelling of rit dat terug moet?
const nogTerug = item => !!(item.laatBetaald && !item.laatBetaald.terugAt);

/* De rij stopt onbetaald. Er kan nog een betaling onderweg zijn, of er een zijn waarvan niemand
   het antwoord zag. `nagaan` zegt de ronde (../ervaring/leden/betaalnaloop.js) dat zij RTG Pay
   moet blijven vragen; een rij van voor deze regel draagt het niet en blijft met rust. */
const gestopt = (item, op) => { if (!item.paid && !item.refunded && !item.laatBetaald) item.nagaan = op; };

/* Alleen voor een rij die niet doorgaat. Zet niets als RTG Pay geen betaling kent. */
function vind(pay, item, soort, op) {
  if (item.laatBetaald) return nogTerug(item);
  if (item.paid || item.refunded || item.payBetaaldCenten != null) return false;
  const r = ontvangst(pay, item, soort);
  if (!r || !r.ok) return false;
  Object.assign(item, { payBetaaldCenten: r.betaaldCenten, payBijgelegdCenten: r.bijgelegdCenten, laatBetaald: { at: op, centen: r.betaaldCenten } });
  delete item.poging; delete item.nagaan;
  return true;
}
/* Terug naar het lid. Lukt het niet, dan blijft `laatBetaald` open en doet de ronde het. */
async function geefTerug(pay, item, op) {
  let r;
  try { r = await bonTerug(pay, item, 'Betaling teruggegeven'); } catch (e) { r = { status: 503, error: 'De terugbetaling kon niet worden geboekt.' }; }
  if (r.error || r.overgeslagen) return { error: r.error || 'RTG Pay is niet bereikbaar.', status: r.status || 503 };
  if (item.laatBetaald.terugAt) return { ok: true, herhaald: true, centen: 0 };
  item.laatBetaald.terugAt = op;
  return { ok: true, centen: item.laatBetaald.centen };
}
// wat het lid leest zolang het niet terug of niet zeker is
const zin = item => (nogTerug(item) ? 'Uw betaling gaat vanzelf terug naar uw RTG-saldo.' : item.poging && !item.paid ? ONZEKER : null);

module.exports = { betaald, gestopt, vind, nogTerug, geefTerug, zin, ONZEKER };
