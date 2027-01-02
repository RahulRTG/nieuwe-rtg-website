/* De boekingsannulering blijft bij de bestaande ervaring-eigenaar. Vakwerk
   houdt het tijdvak gesloten tot Pay beide delen werkelijk heeft terugbetaald. */
'use strict';
const { nogTerugCenten, nogTerugEuro, terugVelden } = require('../../pay/bonterug');
module.exports = ctx => async function annuleerBoeking(session, ref, opties = {}) {
  const vak = ctx.vakwerkVan?.();
  if (!vak?.annuleerClaim) return { status: 503, error: 'De boekingsafhandeling is niet beschikbaar.' };
  const pay = ctx.payVan?.();
  const opdracht = b => ({ codenaam: b.customerCodename, supplierCode: b.supplierCode,
    centen: nogTerugCenten(b), bijlageCenten: b.payBijgelegdCenten || 0,
    oms: 'Boeking geannuleerd', ref: b.ref, idem: 'terug:' + b.ref });
  const poort = { ...opties, ontvangst: (w, b) => b.paid && !b.refunded && b.payBetaaldCenten != null && pay?.ontvangstTerugZaak
    ? pay.ontvangstTerugZaak(opdracht(b), w) : null };
  const start = await vak.annuleerClaim(session, ref, poort);
  if (start.error) return start;
  const b = start.boeking, wasBetaald = b.paid && !b.refunded && (b.price || 0) > 0;
  let terug = null;
  if (wasBetaald && b.payBetaaldCenten != null) {
    terug = start.ontvangst;
    // Een eerdere worp kan al een gelddeel hebben verplaatst zonder receipt.
    // Alleen positief bewijs van de Pay-eigenaar kan een pending claim afronden.
    if (!terug && !start.nieuw) return { status: 503, code: 'BOEKING_TERUGBETALING_OPEN',
      error: 'De bestaande terugbetaling moet worden gecontroleerd; de afspraak blijft gereserveerd.' };
    if (!terug) {
      if (!pay?.terugZaak || !pay?.ontvangstTerugZaak)
        return { status: 503, error: 'RTG Pay is niet beschikbaar; de afspraak blijft gereserveerd.' };
      if (opties.actueel() !== true) return { status: 403, error: 'Uw bevoegdheid voor annuleren is veranderd.' };
      try { terug = await pay.terugZaak(opdracht(b)); }
      catch (e) {
        return { status: 503, error: 'De terugbetaling moet worden gecontroleerd; de afspraak blijft gereserveerd.' };
      }
    }
    if (terug.error) {
      /* Te weinig saldo bij de zaak is een weigering VOOR er geld bewoog. Hield de claim
         dan vast, dan kon niemand het nog eens proberen, ook niet na een storting. */
      if (terug.code === 'zaak-te-weinig') await vak.annuleerClaim(session, ref, poort, { poging: b.betaalClaim.poging, laatLos: true });
      return terug;
    }
    if (terug.ok !== true || terug.bijlageOpen ||
        terug.terugCenten !== nogTerugCenten(b) + (b.payBijgelegdCenten || 0))
      return { status: 503, error: 'De terugbetaling is nog niet volledig; de afspraak blijft gereserveerd.' };
  }
  // Historische boekingen zonder Pay-marker houden hun bestaande tegenboeking;
  // er wordt geen oude betaling achteraf verzonnen of alsnog geind.
  const na = { status: 'geweigerd', geannuleerdDoor: opties.zaak ? 'zaak' : 'lid' };
  if (wasBetaald) Object.assign(na, terugVelden(ctx.nu()));
  if (terug) Object.assign(na, { payTerugCenten: terug.terugCenten, payBetaaldCenten: null, payBijgelegdCenten: null });
  const r = await vak.annuleerClaim(session, ref, poort, { poging: b.betaalClaim.poging, na,
    ontvangstNodig: wasBetaald && b.payBetaaldCenten != null });
  if (r.error) return r;
  if (!opties.slot) ctx.notifySupplier(b.supplierCode, { icon: 'betalen', title: (b.kind === 'ticket' ? 'Ticket' : 'Boeking') + ' geannuleerd',
    body: (opties.zaak ? 'U annuleerde ' + b.ref + ' van ' + b.customerCodename : b.customerCodename + ' annuleerde ' + b.ref) + (wasBetaald ? ' (€ ' + nogTerugEuro(b, b.price) + ' retour)' : '') });
  ctx.sseToSupplier(b.supplierCode, 'sync', { scope: 'orders' });
  ctx.sseToOffice('sync', { scope: 'orders' });
  if (b.kind === 'ticket' && !opties.slot) ctx.meldWachtlijst('slot:' + b.supplierCode + ':' + b.activiteitId + ':' + b.datum + ':' + b.tijd);
  else if (b.kind !== 'ticket' && b.wanneer) vak.wachtVrij(b.supplierCode, String(b.wanneer).slice(0, 10));
  return { ok: true, terugbetaald: wasBetaald ? nogTerugEuro(b, b.price) : 0, boeking: r.boeking };
};
