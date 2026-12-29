/* Care (deelmodule): DE TERUGWEG VAN EEN BOEKING. Hoe lang een onbetaalde boeking het tijdslot
   vasthoudt, en hoe het geld van een betaalde afspraak terugkomt. Gevraagd door ./leden.js. */
'use strict';

module.exports = ({ ctx, aanbiederVan, save, nu }) => {
  /* Een boeking die na dertig minuten niet betaald is, kan niet meer betaald
     worden (careBetaal: 410). Dan houdt hij ook het tijdslot niet meer vast:
     anders blokkeert een afgebroken boeking de agenda van de behandelaar voor
     altijd, zonder dat iemand hem nog kan gebruiken of opruimen. */
  const BETAALTIJD_MS = 30 * 60000;
  const verlopenOnbetaald = x => !x.paid && x.status === 'wacht-op-betaling' &&
    Date.now() - Date.parse(x.at) > BETAALTIJD_MS;

  /* GELD TERUG BIJ EEN BETAALDE AFSPRAAK. Annuleren zette alleen de stand; het
     geld bleef bij de aanbieder en het lid las "Afspraak geannuleerd". De
     terugweg is die van RTG Pay zelf (pay.terugZaak), met een sleutel per
     boeking: twee keer annuleren is een keer terugbetalen. */
  async function geldTerug(bk) {
    const b = bk.betaling;
    if (!bk.paid || bk.terugbetaald || !b || !(b.centen + (b.bijgelegd || 0) > 0)) return { ok: true, overgeslagen: true };
    const code = b.supplierCode || (aanbiederVan(bk.aanbiederId) || {}).supplierCode;
    if (typeof ctx.terugZaak !== 'function' || !code)
      return { status: 503, error: 'RTG Pay is niet bereikbaar; de afspraak is niet geannuleerd en er is niets veranderd.' };
    let r;
    try { r = await ctx.terugZaak({ codenaam: bk.codenaam, supplierCode: code, centen: b.centen,
      bijlageCenten: b.bijgelegd || 0, oms: 'Afspraak geannuleerd ' + bk.ref, ref: bk.ref, idem: 'care-terug:' + bk.ref }); }
    catch (e) { r = { status: 503, error: 'De terugbetaling kon niet worden geboekt; de afspraak is niet geannuleerd.' }; }
    if (r.error) return r;
    bk.terugbetaald = { centen: r.terugCenten, op: nu() };
    save();
    return r;
  }

  // het lid hoort wat er terugkwam; het antwoord is het bedrag in centen
  function meldTerug(bk, terug) {
    const centen = terug.overgeslagen ? 0 : terug.terugCenten;
    if (centen > 0) ctx.notify(bk.key, { icon: 'betalen', title: bk.aanbiederNaam, scope: 'orders',
      body: 'Afspraak geannuleerd. ' + ctx.eur(centen) + ' staat terug op uw RTG Pay-saldo.' });
    return centen;
  }

  return { BETAALTIJD_MS, verlopenOnbetaald, geldTerug, meldTerug };
};
