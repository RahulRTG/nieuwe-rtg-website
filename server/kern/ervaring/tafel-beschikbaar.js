/* Ervaring-deel: is er op dit moment nog plek voor dit gezelschap, met de meting erbij.
   Het rooster rekent (../reservering/capaciteit.js); ./tafels.js vraagt het bij het reserveren. */
const capaciteit = require('../reservering/capaciteit');

module.exports = ({ observe, metricTimer, finish }) => (s, reserveringen, { datum, tijd, personen, sleutel }) => {
  const capacityTimer = metricTimer({ capability: 'hospitality.availability.check',
    boundary: 'supplier:' + s.code });
  let beschikbaar;
  try {
    beschikbaar = capaciteit.past(s, reserveringen, datum, tijd, personen);
    finish(capacityTimer, { outcome: 'SUCCEEDED', domainOutcome: beschikbaar ? 'AVAILABLE' : 'FULL',
      measurementKey: sleutel ? 'availability:' + sleutel : null });
  } catch (e) {
    finish(capacityTimer, { outcome: 'FAILED', domainOutcome: 'CAPACITY_CHECK_FAILED',
      errorClass: e.code || 'CAPACITY_EXCEPTION' });
    throw e;
  }
  observe({ capability: 'hospitality.availability.check', boundary: 'supplier:' + s.code,
    subjectRef: { domain: 'hospitality', type: 'availability-window', id: s.code + ':' + datum + ':' + tijd },
    predicate: 'hospitality.capacity.available', value: { available: beschikbaar },
    evidence: { available: beschikbaar, requestedSeats: personen, source: 'reservation-capacity' },
    policy: { id: 'hospitality-policy', version: 1, decision: 'SHADOW' } });
  return beschikbaar;
};
