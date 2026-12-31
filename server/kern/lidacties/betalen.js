/* Lidacties (deelmodule): DE BESTELLING BETALEN.

   Afgesplitst van ./bestellen.js om dezelfde reden als ./rekening.js: dat
   bestand kwam met de factuurregel hieronder over de omvangsgrens heen, en de
   naad tussen PLAATSEN en BETALEN is de eerlijkste die er ligt -- het zijn twee
   momenten met twee eigen grendels, en alleen het tweede raakt geld.

   Wat hier gebeurt: de grendels (al betaald, geannuleerd, verlopen), de fooi,
   het puntentegoed, de punten, de FACTUUR (zie ./factuur.js)
   en pas daarna het bericht aan de zaak -- betaald is definitief.

   Krijgt dezelfde gedeelde context als ./bestellen.js. */

module.exports = (ctx) => {
  const { findSupplier, fooiUit,
    keuken, notifySupplier, sseToSupplier, sseToOffice, orderMetRef, factuurVoorLid, afhaalcode } = ctx;
  const { regelsVanItems } = require('./factuur');
  const { ONZEKER } = require('../pay/laatbetaald');
  const { rekenAf, metBetaalslot } = require('./afrekenen')(ctx);
  const poging = require('../../lib/betaalpoging')({ vind: orderMetRef, save: () => (ctx.save.bestaande || ctx.save)(['orders']) });
async function betaalOrderVoor(session, body) {
  return metBetaalslot(session, async () => {
  let o = orderMetRef(body.ref);
  if (!o || (o.customerKey || o.customerTier) !== session.key) return { status: 404, error: 'Bestelling niet gevonden.' };
  /* Een terugbetaalde of geannuleerde bon mag NIET opnieuw betaald worden, en
     deze grendel staat VOOR die op `o.paid` -- anders krijgt een teruggestorte
     bon "Al betaald" te horen in plaats van de reden die klopt.

     Die volgorde deed er vroeger niet toe: een annulering zette `paid` op false
     (ervaring/leden/annuleren.js), dus de eerste grendel viel dan weg en deze
     ving hem op. Zonder die tweede kon dezelfde retour-bon nog een keer betaald
     worden: punten er nog eens bij, de ingredienten nog eens afgeboekt en de
     zaak kreeg 'Nieuwe bestelling (betaald)' voor iets wat al retour was.

     Sinds 13 september 2026 blijft `paid` na een terugstorting WEL staan (een
     terugbetaling is een tegenboeking, geen wisser), en daarmee zou de
     eerste grendel hem nu afvangen met een melding die niet klopt. Vandaar de
     omdraaiing: de specifieke reden gaat voor de algemene. De verloopgrens
     hieronder ving dit geen van beide keren, want die geldt alleen bij
     'wacht-op-betaling'. */
  if (o.refunded || ['terugbetaald', 'geweigerd', 'geannuleerd'].includes(o.status))
    return { status: 409, error: 'Deze bestelling is geannuleerd (' + o.status + ') en kan niet opnieuw betaald worden.' };
  if (o.paid) return { status: 409, error: 'Al betaald.' };
  // de verloopgrens geldt alleen voor vooraf betalen; achteraf mag later
  const vraag = { codenaam: ctx.liveCodename(session), supplierCode: o.supplierCode, idem: 'order:' + o.ref, ref: o.ref };
  const ontvangst = ctx.pay.ontvangstZaak(vraag);
  if (!ontvangst && o.status === 'wacht-op-betaling' && Date.now() - new Date(o.at) > 30 * 60000) return { status: 410, error: 'Deze bestelling is verlopen. Plaats hem opnieuw.' };
  /* EEN BALIE-BON HEEFT TWEE BETAALWEGEN: deze app, en de kassa die op de
     afhaalcode afrekent. Wie eerst is, legt dat vast in de collectietransactie
     van kern/afhaalcode.js; de ander krijgt daarna 409 in plaats van een tweede
     afrekening. Een bon die niet aan de balie loopt krijgt pas een afhaalcode
     als hij betaald is, dus daar is geen tweede weg om tegen te houden. */
  const balie = !!(o.aanBalie && afhaalcode);
  if (balie) {
    let weg;
    try { weg = await afhaalcode.betaalBegin(o); }
    catch (e) { return { status: 503, error: 'De betaling kon niet veilig worden vastgelegd. Er is niets afgeschreven.' }; }
    if (weg.error) return weg;
  }
  // geen ja of nee: ../ervaring/leden/betaalnaloop.js vraagt het na
  const geld = await poging.rond(o.ref, { at: new Date().toISOString() }, () => ctx.pay.ontvangstZaak(vraag), () => rekenAf({ session, supplierCode: o.supplierCode, supplierNaam: o.supplierName,
    bedrag: o.total, fooi: fooiUit(body, o.total), soort: 'bestelling', ref: o.ref, idem: 'order:' + o.ref,
    onderwerpen: [o], collectie: 'orders' }));
  /* Mislukt het afmelden, dan blijft de betaalweg 'app' open staan en wacht de
     kassa het venster af; dat is de voorzichtige kant, en het staat in het log. */
  /* In SQLite en JSON is de transactie synchroon, in PostgreSQL een belofte;
     Promise.resolve().then() vangt allebei, ook een synchrone worp. */
  if (balie) await Promise.resolve().then(() => afhaalcode.betaalEinde(o, !geld.error, ctx.pay.geldModus === 'motor'))
    .catch(e => require('../../log').log.uitzondering(e, { bron: 'afhaalcode-betaalweg', ref: o.ref }));
  if (geld.error && (orderMetRef(body.ref) || {}).nagaan) return { status: 409, error: 'Deze bestelling is intussen gestopt. ' + ONZEKER };
  if (geld.error) return geld;   // rekenAf gaf het tegoed al terug
  if (geld.herhaald) return { status: 409, error: 'Al betaald.' };
  // De collectiepoort kan het object hebben vervangen; gebruik het bevestigde exemplaar.
  o = orderMetRef(body.ref);
  /* Betaald = definitief, dus ook: een factuur voor beide partijen. Zie de kop
     van ./factuur.js -- deze transactie had er geen, en dat was de oorzaak
     achter "omzet zonder factuur" in de btw-aangifte. */
  const factuur = await factuurVoorLid({ supplierCode: o.supplierCode, supplierNaam: o.supplierName,
    codenaam: o.customerCodename, ref: o.ref, methode: 'rtg', regels: regelsVanItems(o.items) });
  // betaald = definitief: het keukenbrein boekt de ingredienten af via de recepten
  try { keuken.boekVerkoopAf(findSupplier(o.supplierCode), o.items || [], 'bestelling ' + o.ref); } catch (e) {}
  // nu pas hoort de zaak ervan: betaald = definitief
  (notifySupplier.naOpslag || notifySupplier)(o.supplierCode, { icon: 'hotel', title: 'Nieuwe bestelling (betaald)', body: o.customerCodename + ', ' + o.items.reduce((n, i) => n + i.qty, 0) + ' item(s), \u20AC ' + o.total + (o.allergyNote ? ' \u00B7 allergie: ' + o.allergyNote : '') });
  sseToSupplier(o.supplierCode, 'sync', { scope: 'orders' });
  sseToOffice('sync', { scope: 'orders' });
  return { ok: true, order: o, bijgeladen: geld.bijgeladen || 0, ...factuur };
  });
}

  return { betaalOrderVoor };
};
