/* Begrensde, deterministische compositie. Geen combinatorische bundelzoeker:
   één doorgang over aanbod, maximaal acht behoeften en drie opties per behoefte.
   Geen prijsoptelling van onvergelijkbare nachten, personen en losse producten. */
'use strict';
const contract = require('./network-contract');
const { normal } = require('./network-offers');
const types = new Set(contract.offerTypes.map(t => t.id));
const invalid = error => ({ status: 400, error, code: 'INVALID_NETWORK_INTENT' });
function validate(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return invalid('Geef uw bedoeling op.');
  if (typeof b.goal !== 'string' || !b.goal.trim() || b.goal.length > 120)
    return invalid('Geef uw plan een naam van maximaal 120 tekens.');
  if (!Array.isArray(b.needs) || !b.needs.length || b.needs.length > contract.limits.needs ||
      b.needs.some(t => !types.has(t)) || new Set(b.needs).size !== b.needs.length)
    return invalid('Kies één tot acht verschillende onderdelen.');
  if (b.city != null && (typeof b.city !== 'string' || b.city.length > 60)) return invalid('Ongeldige plaats.');
  if (b.country != null && (typeof b.country !== 'string' || (b.country && !/^[A-Z]{2}$/.test(b.country))))
    return invalid('Gebruik de tweeletterige landcode, bijvoorbeeld NL of IT.');
  return { goal: b.goal.trim(), needs: b.needs.slice(), city: (b.city || '').trim(), country: b.country || '' };
}
/* Beschikbaarheid uit de bron is sterker dan onbekend, maar geen reservering.
   Prijzen worden alleen BINNEN zo'n groep gerangschikt als alle kandidaten
   dezelfde expliciete valuta en eenheid dragen, zonder vanaf- of niveauprijs.
   Twee begrensde selecties blijven bewaard: een late onvergelijkbare prijs
   moet de alfabetische terugval kunnen herstellen zonder een tweede scan. */
const alfabetisch = (a, b) => a.title.localeCompare(b.title, 'und') || a.id.localeCompare(b.id, 'und');
function prijsbasis(p) {
  return p && Number.isFinite(p.amount) && p.amount >= 0 && /^[A-Z]{3}$/.test(p.currency) &&
    typeof p.unit === 'string' && p.unit.trim() && p.from === false && p.kind == null
    ? JSON.stringify([p.currency, p.unit]) : null;
}
function keuzeGroep(availability) {
  let count = 0, basis = null, comparable = true;
  const alphabetic = [], cheapest = [];
  function bewaar(lijst, offer, compare) {
    lijst.push(offer); lijst.sort(compare);
    if (lijst.length > contract.limits.alternativesPerNeed) lijst.pop();
  }
  return {
    add(offer) {
      const prijs = prijsbasis(offer.price);
      if (!count) basis = prijs;
      if (!prijs || prijs !== basis) comparable = false;
      count++;
      bewaar(alphabetic, offer, alfabetisch);
      if (comparable) bewaar(cheapest, offer, (a, b) => a.price.amount - b.price.amount || alfabetisch(a, b));
    },
    finish() {
      return { options: comparable ? cheapest : alphabetic,
        selection: { availability, candidates: count,
          priceOrder: count && comparable ? 'ASCENDING' : 'NOT_COMPARABLE',
          priceBasis: count && comparable ? { currency: JSON.parse(basis)[0], unit: JSON.parse(basis)[1] } : null } };
    }
  };
}
function collector(intent) {
  const buckets = new Map(intent.needs.map(type => [type, { type, matches: 0, unavailable: 0,
    reported: keuzeGroep('SOURCE_REPORTED'), unknown: keuzeGroep('UNKNOWN') }]));
  let examined = 0;
  const city = normal(intent.city);
  function add(offer) {
    examined++;
    const bucket = buckets.get(offer.type);
    if (!bucket) return;
    if ((intent.city || intent.country) && !offer.locations.some(p =>
      (!city || normal(p.city) === city) && (!intent.country || p.country === intent.country))) return;
    if (offer.availability === 'UNAVAILABLE') { bucket.unavailable++; return; }
    bucket.matches++;
    (offer.availability === 'SOURCE_REPORTED' ? bucket.reported : bucket.unknown).add(offer);
  }
  function finish(snapshot) {
    const needs = [...buckets.values()].map(b => {
      const groepen = [b.reported.finish(), b.unknown.finish()];
      return { type: b.type, matches: b.matches, unavailable: b.unavailable,
        options: groepen.flatMap(g => g.options).slice(0, contract.limits.alternativesPerNeed),
        selection: groepen.map(g => g.selection).filter(g => g.candidates),
        status: b.matches ? 'OPTIONS_FOUND' : snapshot.missing.length ? 'SOURCE_UNAVAILABLE' : 'NO_MATCH' };
    });
    return { intent, needs, status: needs.every(n => n.matches) ? 'PROPOSAL' : 'INCOMPLETE',
    bookingStatus: 'NOT_BOOKED', totalPrice: null,
    measurements: { examinedOffers: examined, needs: needs.length,
      returnedOptions: needs.reduce((n, b) => n + b.options.length, 0) } };
  }
  return { add, finish };
}
function compose(intent, snapshot) {
  const stream = collector(intent); for (const o of snapshot.offers) stream.add(o);
  return stream.finish(snapshot);
}
module.exports = { validate, compose, collector };
