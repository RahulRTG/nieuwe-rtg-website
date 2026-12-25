/* SYSTEEMWET: DROOGLOOP, IDEMPOTENTIE, SOFT-COMMIT EN COMPENSATIE.

   Drie uniforme regels voor elke muterende handeling in RTG:
   1. DROOGLOOP verandert de werkelijkheid nooit (`verandertWerkelijkheid: false`)
      en geeft vooraf gezag, frictie en compensatiepad terug.
   2. IDEMPOTENTIE: een verzoek met dezelfde idempotentiesleutel binnen dezelfde
      zaak levert exact dezelfde eerdere uitkomst terug (`herhaald: true`) in
      plaats van dubbel te boeken of een dubbele bon aan te maken.
   3. SOFT-COMMIT & COMPENSATIE: een wachtend voorstel kan veilig worden
      ingetrokken (`ingetrokken`, append-only); na uitvoering staat het
      compensatiepad expliciet vast -- nooit stilzwijgend wissen. */
'use strict';

const { canoniek, sha256 } = require('./herkomst');

const MAX_SLEUTEL = 120;

function leesIdemSleutel(invoer, headers) {
  const ruw = (invoer && (invoer.idempotencyKey || invoer.idempotentieSleutel || invoer.idem))
    || (headers && (headers['idempotency-key'] || headers['x-idempotency-key']))
    || '';
  const schoon = String(ruw).replace(/[\x00-\x1f\x7f\s]+/g, '').slice(0, MAX_SLEUTEL);
  return schoon || null;
}

function idemAfdruk(kernInvoer) {
  return sha256(canoniek(kernInvoer == null ? null : kernInvoer)).slice(0, 32);
}

function vindIdempotent(lijst, sleutel, afdruk) {
  if (!sleutel || !Array.isArray(lijst)) return null;
  const bestaand = lijst.find((item) => item && item.idempotencyKey === sleutel) || null;
  if (!bestaand) return null;
  if (afdruk && bestaand.idemAfdruk && bestaand.idemAfdruk !== afdruk) {
    return { conflict: true, status: 409,
      error: 'Deze idempotentiesleutel is eerder gebruikt voor een andere handeling of andere gegevens.' };
  }
  return { bestaand };
}

function compensatieContract({ voorUitvoering, naUitvoering, weg, uitleg } = {}) {
  return Object.freeze({
    voorUitvoering: voorUitvoering || 'intrekbaar',
    naUitvoering: naUitvoering || 'geen',
    weg: weg || null,
    uitleg: String(uitleg || 'Na uitvoering is deze handeling niet stilzwijgend terug te draaien.')
  });
}

function droogloopBeeld({ handeling, oordeel, frictie, compensatie, uitkomstVoorbeeld }) {
  return {
    ok: true,
    droogloop: true,
    verandertWerkelijkheid: false,
    handeling: handeling || (oordeel && oordeel.handeling && oordeel.handeling.id) || null,
    oordeel: oordeel || null,
    frictie: frictie || null,
    compensatie: compensatie || null,
    uitkomstVoorbeeld: uitkomstVoorbeeld || null,
    grens: 'Dit is een droogloop. Er is niets opgeslagen, gewijzigd, geboekt of verzonden.'
  };
}

module.exports = { leesIdemSleutel, idemAfdruk, vindIdempotent, compensatieContract, droogloopBeeld };
