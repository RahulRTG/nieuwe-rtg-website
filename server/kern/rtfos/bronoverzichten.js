/* Begrensde lezingen binnen Foundation OS. De oorspronkelijke routes blijven
   eigenaar van de toegang; deze lezers kunnen geen takken aanmaken of betalen. */
'use strict';
module.exports = ({ kijk }) => ({
  bestellingen(codenaam) {
    return { bestellingen: kijk('winkelbestellingen').filter(o => o.codenaam === codenaam).slice(-4).reverse()
      .map(o => ({ artikel: o.naam, stand: o.stand, at: o.at })) };
  },
  giftplannen(codenaam) {
    return { ok: true, plannen: kijk('giftplannen').filter(p => p.codenaam === codenaam).slice(-4).reverse()
      .map(p => ({ naam: 'Periodieke gift', stand: p.stand, jaren: p.jaren })),
      uitleg: 'Een voorstel is geen vastgelegde overeenkomst. Deze weergave bevestigt geen betaling of fiscale aftrek.' };
  },
  ruil(codenaam) {
    return { ok: true, ruil: kijk('ruil').filter(r => r.codenaam === codenaam)
      .sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 4)
      .map(r => ({ titel: r.titel, soort: r.soort, status: r.status })) };
  },
  projecten(soort) {
    const steden = kijk('steden'), open = new Map(steden.filter(s => s.status === 'actief').map(s => [s.id, s.naam]));
    return { ok: true, projecten: kijk('projecten').filter(p => p.status === 'actief' && open.has(p.stad) && (!soort || p.soort === soort)).slice(0, 4)
      .map(p => ({ naam: p.naam, soort: p.soort, stad: open.get(p.stad) })),
      uitleg: 'Actieve projecten in open steden. Een vermelding is geen gift of toezegging.' };
  }
});
