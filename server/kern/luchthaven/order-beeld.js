/* Wat een lid van zijn vluchtorder te zien krijgt: de order zelf, een voorstel
   en de andere delen van dezelfde reis. Leest alleen. Interne velden (sleutel
   van het lid, herhaalsleutels) gaan er hier uit en nergens anders. */
'use strict';

const R = require('./order-regels');
const GEEN_BETALING = 'Er is niets afgerekend. RTG regelt in deze oefenversie geen betaling en geen ticket.';

module.exports = (ctx) => {
  const { vandaag, publiek, reisVan } = ctx;
  const kort = v => ({ id: v.id, nummer: v.nummer, bestemming: v.bestemming, datum: v.datum, tijd: v.tijd });

  function beeld(l, o) {
    const v = l.vluchten.find(x => x.id === o.vluchtId);
    const vervallen = !!v && v.status === 'geannuleerd' && o.status === 'actief';
    return { id: o.id, versie: o.versie, status: vervallen ? 'vlucht-vervallen' : o.status,
      vlucht: v ? publiek(v) : null, totaal: R.totaal(o), betaling: GEEN_BETALING,
      reizigers: o.reizigers.map(r => ({ nr: r.nr, prijs: r.prijs, weg: !!r.weg, boekingId: r.boekingId,
        status: (l.boekingen.find(b => b.id === r.boekingId) || {}).status || 'onbekend' })),
      alternatieven: v && o.status === 'actief' ? R.alternatieven(l, o, v, vandaag())
        .map(x => Object.assign(kort(x), { prijs: x.verkoop.prijs })) : [],
      historie: o.historie.map(h => ({ wat: h.wat, at: h.at })) };
  }
  /* Wat hangt er nog meer aan deze reis? RTG zegt welke onderdelen het in
     dezelfde reis ziet staan en past ze NIET aan: die horen bij andere zaken,
     met eigen voorwaarden. Kan de reis niet gelezen worden, dan staat dat er. */
  function geraakt(key, o) {
    try {
      const eigen = new Set(o.reizigers.map(r => r.boekingId));
      const reis = (reisVan(key).reizen || []).find(x => x.onderdelen.some(d => eigen.has(d.kenmerk)));
      const delen = reis ? reis.onderdelen.filter(d => !eigen.has(d.kenmerk)) : [];
      return { gelezen: true, delen: delen.map(d => ({ titel: d.titel || d.soort, soort: d.soort, van: d.van, link: d.link || null })) };
    } catch (e) { return { gelezen: false, delen: [] }; }
  }
  const planBeeld = p => ({ soort: p.soort, reizigers: p.nrs, oudTotaal: p.oudTotaal, nieuwTotaal: p.nieuwTotaal,
    verschil: p.verschil, versie: p.versie, naar: p.naar ? kort(p.naar) : null,
    toelichting: p.vervallen && p.soort === 'verplaats' ? 'De vlucht is geschrapt; omboeken kost u niets extra.'
      : p.verschil < 0 ? 'Dit is het verschil in prijs. Wat u werkelijk terugkrijgt, hangt af van de voorwaarden van de airline.' : '',
    betaling: GEEN_BETALING });
  return { beeld, planBeeld, geraakt, kort, GEEN_BETALING };
};
