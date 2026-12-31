/* Mobility OS (deelmodule): EEN RIT BETALEN, DE BON, EN HET GELD TERUG.

   'Afgerekend' was een knop van de chauffeur: een rit stond op betaald zonder dat
   er ergens geld was bewogen. RTG Pay had de weg al -- de gewone rit uit de
   ledenapp betaalt via betaalZaak en krijgt geld terug via terugZaak
   (kern/pay/zaakbetaling*.js). Dezelfde twee functies staan hier, met een vaste
   sleutel per rit: `mobrit:<ref>` en `mobrit-terug:<ref>`. Een dubbele tik of een
   nieuwe poging na een storing is daardoor dezelfde boeking.

   DE STAND ZEGT HOE. `afgerekend.weg` is een van drie:
     rtg-pay     het lid betaalde; `ritBetaling` draagt het bewijs
     buiten-rtg  de vervoerder MELDT dat er is betaald (contant, pin). RTG zag dat
                 geld niet en zegt dat ook zo tegen het lid
     no-show     de rit is gesloten; er is niets afgeschreven

   EEN RIT OP REKENING VAN EEN BEDRIJF betaalt niemand hier: die komt op de
   maandfactuur (./zakenfactuur.js). */
'use strict';

const BETAALBAAR = ['voltooid', 'betaalprobleem'];
const euroTekst = c => '\u20AC\u00A0' + (c / 100).toFixed(2).replace('.', ',');
const opRekening = o => !!(o.betaler && o.betaler.soort === 'organisatie');

/* Wat elk scherm over het geld laat zien. `openCenten` is er alleen als het lid
   nu zelf kan betalen. */
function betaalBeeld(o) {
  const a = o.afgerekend || null, t = o.ritTerug || null;
  const kan = BETAALBAAR.includes(o.status) && !opRekening(o) && !o.uitApp && o.prijs > 0 && !!o.reiziger;
  return { openCenten: kan ? o.prijs : null, weg: a ? (a.weg || null) : null,
    opRekening: opRekening(o), viaRitten: !!o.uitApp, factuur: o.factuur ? o.factuur.nummer : null,
    terug: t ? { centen: t.centen, at: t.at } : null };
}

module.exports = (ctx) => {
  const { nu, save, schoon, codenaamVan, opdrachtMet, opdrachtBeeld, logActivity } = ctx;
  const { maakFactuurVoorLid } = require('../lidacties/factuur');

  // zegt RTG Pay dat deze rit is betaald? Een onleesbaar bewijs is geen ja
  const ritBewijs = (o, p) => !!(ctx.pay && ctx.pay.ontvangstZaak &&
    (ctx.pay.ontvangstZaak({ codenaam: p.codenaam, supplierCode: o.vervoerder, idem: 'mobrit:' + o.ref, ref: o.ref }) || {}).ok);
  const poging = require('../../lib/betaalpoging')({ vind: opdrachtMet, save, veld: 'ritPoging' });

  /* De enige plek die 'afgerekend' een inhoud geeft; ./voortgang.js roept dit aan
     voordat de stand verandert. */
  function afrekenStand(o, door, extra) {
    if (extra.betaling) return { stand: { bedrag: extra.betaling.centen, weg: 'rtg-pay' },
      bericht: 'U betaalde ' + euroTekst(extra.betaling.centen) + ' met RTG Pay. ' + (extra.later ? 'Uw factuur komt bij Betalen te staan.' : 'Uw factuur staat bij Betalen.') };
    if (opRekening(o)) return { status: 409, error: 'Deze rit staat op rekening van een bedrijf en komt op de maandfactuur.' };
    if (o.uitApp) return { status: 409, error: 'Deze rit rekent het lid af bij zijn ritten in de app.' };
    if (o.status === 'no-show') return { stand: { bedrag: 0, weg: 'no-show' },
      bericht: o.ritKosten ? 'De rit is gesloten.' : 'De rit is gesloten. RTG heeft niets afgeschreven.' };
    /* Viel het antwoord van een betaling weg, dan weet het grootboek of zij er is.
       Zo wordt een betaalde rit nooit "buiten RTG om betaald". */
    const p = o.ritPoging || { codenaam: o.reizigerCodenaam, at: nu() };
    if (!o.ritBetaling && ritBewijs(o, p)) {
      o.ritBetaling = { centen: o.prijs, at: p.at, codenaam: p.codenaam };
      return afrekenStand(o, door, { betaling: o.ritBetaling, later: true });   // de factuur: ./ritfactuur.js
    }
    return { stand: { bedrag: o.prijs, weg: 'buiten-rtg', gemeldDoor: door || 'vervoerder' },
      bericht: 'De vervoerder meldt dat u de rit buiten RTG om heeft betaald. Klopt dat niet, dien dan een klacht in bij de rit.' };
  }

  async function ritBetaal(session, body = {}) {
    let o = opdrachtMet(schoon(body.ref, 30));
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    if (o.reiziger !== session.key) return { status: 403, error: 'Dit is uw rit niet.' };
    if (o.ritBetaling) return { ok: true, herhaald: true, opdracht: opdrachtBeeld(o, true) };
    if (opRekening(o)) return { status: 409, error: 'Uw werkgever betaalt deze rit.' };
    if (o.uitApp) return { status: 409, error: 'U betaalt deze rit bij uw ritten in de app.' };
    if (!BETAALBAAR.includes(o.status)) return { status: 409, error: o.status === 'afgerekend'
      ? 'Deze rit is al afgerekend.' : 'U betaalt als de rit is gereden.' };
    const centen = o.prijs;
    if (!Number.isSafeInteger(centen) || centen <= 0) return { status: 409, error: 'De prijs van deze rit staat nog niet vast. Vraag de vervoerder ernaar.' };
    if (Number(body.centen) !== centen) return { status: 409, code: 'BEVESTIG_BEDRAG', centen,
      error: 'De rit kost ' + euroTekst(centen) + '. Bevestig dit bedrag om te betalen.' };
    if (!ctx.pay || typeof ctx.pay.betaalZaak !== 'function') return { status: 503, error: 'RTG Pay is niet bereikbaar. ' + (o.ritPoging ? 'Uw betaling is nog niet bevestigd; probeer het straks opnieuw.' : 'Er is niets afgeschreven.') };
    const codenaam = codenaamVan(session.key), zaakCode = o.vervoerder;
    poging.begin(o.ref, { at: nu(), codenaam });
    let r;
    try {
      r = await ctx.pay.betaalZaak({ codenaam, supplierCode: zaakCode, centen, bijlageCenten: 0, soort: 'rit',
        oms: 'Rit ' + ctx.ritRoute(o), ref: o.ref, idem: 'mobrit:' + o.ref });
    } catch (e) { return { status: 503, error: 'De betaling kon niet worden bevestigd. Probeer het opnieuw; u betaalt nooit dubbel.' }; }
    o = opdrachtMet(o.ref);
    if (r.error) { if (r.status < 500) poging.einde(o.ref); return { status: r.status || 402, error: r.error, code: r.code }; }
    if (o.ritBetaling) return { ok: true, herhaald: true, opdracht: opdrachtBeeld(o, true) };   // een gelijktijdige tik was eerst
    o.ritBetaling = { centen, at: nu(), codenaam };
    // meldde de vervoerder intussen "buiten RTG betaald", dan wint het bewijs
    if (o.status === 'afgerekend') { o.afgerekend = { bedrag: centen, weg: 'rtg-pay', at: nu() }; save(); }
    else { const s = ctx.opdrachtNaar(o.ref, 'afgerekend', 'lid', { betaling: o.ritBetaling }); if (s.error) return s; }
    ctx.vervoerderHoort(zaakCode, 'Rit betaald', o.ref + ' (' + ctx.ritRoute(o) + '): ' + euroTekst(centen) + ' via RTG Pay.');
    const zaak = ctx.findSupplier(zaakCode);
    const bon = await maakFactuurVoorLid(ctx.facturatieVan && ctx.facturatieVan())({ soort: 'dienst', supplierCode: zaakCode,
      supplierNaam: zaak && zaak.name, codenaam, ref: o.ref, methode: 'rtg',
      regels: [{ omschrijving: 'Rit van ' + ctx.ritRoute(o), aantal: 1, stuk: centen / 100 }] });
    return { ok: true, opdracht: opdrachtBeeld(opdrachtMet(o.ref), true), bijgeladen: r.bijgeladen || 0, ...bon };
  }

  /* Geld terug door de vervoerder: eerst het geld, dan de stand. Is het lid weg, dan
     bestaat zijn rekening niet meer en boekt de software niets. */
  async function ritGeldTerug(vervoerder, actor, body = {}) {
    let o = opdrachtMet(schoon(body.ref, 30));
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    if (o.vervoerder !== vervoerder) return { status: 403, error: 'Deze rit hoort bij een andere vervoerder.' };
    if (o.ritTerug) return { ok: true, herhaald: true, centen: o.ritTerug.centen };
    if (!o.ritBetaling) return { status: 409, error: 'Deze rit is niet via RTG Pay betaald. Regel het geld zelf met de reiziger.' };
    const reden = schoon(body.reden, 200);
    if (!reden) return { status: 400, error: 'Schrijf op waarom u het geld teruggeeft. De reiziger leest dit.' };
    if (!o.reiziger || !o.ritBetaling.codenaam) return { status: 409, error: 'Dit lid is niet meer bij RTG. Hier kan geen geld naartoe worden geboekt.' };
    if (!ctx.pay || typeof ctx.pay.terugZaak !== 'function') return { status: 503, error: 'RTG Pay is niet bereikbaar; er is niets veranderd.' };
    let r;
    try {
      r = await ctx.pay.terugZaak({ codenaam: o.ritBetaling.codenaam, supplierCode: vervoerder, centen: o.ritBetaling.centen,
        bijlageCenten: 0, oms: 'Rit terugbetaald', ref: o.ref, idem: 'mobrit-terug:' + o.ref });
    } catch (e) { r = { status: 503, error: 'De terugbetaling kon niet worden geboekt; er is niets veranderd.' }; }
    if (r.error) return { status: r.status || 409, error: r.error, code: r.code };
    o = opdrachtMet(o.ref);
    if (o.ritTerug) return { ok: true, herhaald: true, centen: o.ritTerug.centen };
    o.ritTerug = { centen: r.terugCenten, at: nu(), reden, creditnota: { stand: 'open' } };
    save();
    logActivity(vervoerder, actor, 'betaalde rit ' + o.ref + ' terug');
    ctx.reizigerHoort(o, 'afgerekend', euroTekst(r.terugCenten) + ' voor uw rit staat terug op uw RTG-saldo. Reden: ' + reden);
    return { ok: true, centen: r.terugCenten };
  }
  return { ritBewijs, afrekenStand, ritBetaal, ritGeldTerug };
};
module.exports.betaalBeeld = betaalBeeld;
module.exports.opRekening = opRekening;
module.exports.euroTekst = euroTekst;
