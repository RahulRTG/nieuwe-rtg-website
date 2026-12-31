/* Lidacties (deelmodule): een rit betalen (betaalRitVoor). Aanvragen staat in ./ritten.js.
   Context: kern/lidacties.js. */
module.exports = (ctx, { ritten }) => {
  const { fooiUit, pushLive, notifySupplier: meld, sseToSupplier, sseToOffice, factuurVoorLid } = ctx;
  const { rekenAf, metBetaalslot } = require('./afrekenen')(ctx);
  const poging = require('../../lib/betaalpoging')({ vind: ref => ritten().find(x => x.ref === ref), save: () => ctx.save(['rides']) });
async function betaalRitVoor(session, body) {
  return metBetaalslot(session, async () => {
  let r = ritten().find(x => x.ref === body.ref && (x.customerKey || x.customerTier) === session.key);
  if (!r) return { status: 404, error: 'Rit niet gevonden.' };
  if (r.paid) return { status: 409, error: 'Al betaald.' };
  /* Dezelfde grendel als bij een bestelling, en om dezelfde reden: de annulering
     zet `paid` juist weer op false (ervaring/leden/annuleren.js: paid=false,
     refunded=true, status 'geweigerd'), zodat de poort hierboven wegvalt en een
     al terugbetaalde rit opnieuw betaald kon worden -- punten er nog eens bij en
     de vervoerder kreeg opnieuw "Nieuwe ritaanvraag (betaald)" voor een rit die
     niet meer bestaat. De verloopgrens hieronder ving dat niet: die geldt alleen
     bij 'wacht-op-betaling'. */
  if (r.refunded || ['geweigerd', 'terugbetaald', 'geannuleerd'].includes(r.status))
    return { status: 409, error: 'Deze rit is geannuleerd (' + r.status + ') en kan niet opnieuw betaald worden.' };
  // de verloopgrens geldt alleen voor vooraf betalen; achteraf mag later
  const ontvangst = ctx.pay.ontvangstZaak({ codenaam: ctx.liveCodename(session), supplierCode: r.supplierCode,
    idem: 'rit:' + r.ref, ref: r.ref });
  if (!ontvangst && r.status === 'wacht-op-betaling' && Date.now() - new Date(r.at) > 30 * 60000) return { status: 410, error: 'Deze aanvraag is verlopen. Vraag de rit opnieuw aan.' };
  poging.begin(r.ref, { at: new Date().toISOString() });
  const geld = await rekenAf({ session, supplierCode: r.supplierCode, supplierNaam: r.supplierName,
    bedrag: r.quote, fooi: fooiUit(body, r.quote), soort: 'rit', ref: r.ref, idem: 'rit:' + r.ref,
    onderwerpen: [r], collectie: 'rides' });
  if (!(geld.status >= 500) && geld.code !== 'BETAALBEWIJS_CONFLICT') poging.einde(body.ref); // ja of nee; anders vraagt ../ervaring/leden/betaalnaloop.js het na
  if (geld.error) return geld;
  if (geld.herhaald) return { status: 409, error: 'Deze rit is al betaald.' };
  r = ritten().find(x => x.ref === body.ref);
  // en de factuur, net als bij een bestelling (zie ../lidacties.js)
  const factuur = await factuurVoorLid({ soort: 'dienst', supplierCode: r.supplierCode, supplierNaam: r.supplierName,
    codenaam: r.customerCodename, ref: r.ref, methode: 'rtg',
    regels: [{ omschrijving: (r.type === 'jet' ? 'Vlucht ' : 'Rit ') + r.from + ' naar ' + (r.to || 'bestemming'),
      aantal: 1, stuk: r.quote || 0 }] });
  (meld.naOpslag || meld)(r.supplierCode, { icon: r.type === 'jet' ? 'vluchten' : 'auto', title: 'Nieuwe ritaanvraag (betaald)', body: r.customerCodename + ': ' + r.from + ' naar ' + (r.to || 'bestemming') + ' \u00B7 ' + r.passengers + 'p \u00B7 \u20AC ' + r.quote + (r.plannedFor ? ' \u00B7 ' + r.when : '') });
  sseToSupplier(r.supplierCode, 'sync', { scope: 'orders' });
  sseToOffice('sync', { scope: 'orders' });
  pushLive(session.key);
  return { ok: true, ride: r, bijgeladen: geld.bijgeladen || 0, ...factuur };
  });
}
  return { betaalRitVoor };
};
