'use strict';

/* Eén uitgaande refundpoging. De opdracht is al duurzaam vastgelegd door
   terug.js voordat deze functie de provider aanraakt. */
module.exports = async function voerTerugbetaling({ r, op, centen, sleutel, invoer,
  betaal, nuIso, save, gebeurtenis, zetControle, boek, publiek }) {
  op.pogingen += 1; op.bijgewerktAt = nuIso(); save();
  let p;
  try {
    p = await betaal.maakTerugbetaling({ aanbieder: r.provider,
      providerId: r.providerPaymentId || r.providerId, bedrag: centen, valuta: r.valuta,
      referentie: r.id, idempotentieSleutel: sleutel, omschrijving: invoer.reden });
  } catch (e) {
    op.laatsteFout = String(e && e.message || e).slice(0, 180); op.bijgewerktAt = nuIso();
    gebeurtenis(r, 'TERUGBETALING_PROVIDER_FOUT', { opdrachtId: op.id, poging: op.pogingen, fout: op.laatsteFout });
    save(); throw e;
  }
  if (!p || !String(p.id || '').trim()) {
    op.providerStatus = (p && p.status) || 'onbekend'; op.status = 'BIJ_PROVIDER';
    op.escalatie = { at: nuIso(), reden: 'provider gaf geen refund-ID; menselijke reconciliatie vereist' };
    op.bijgewerktAt = nuIso();
    gebeurtenis(r, 'TERUGBETALING_PROVIDER_ZONDER_ID', { opdrachtId: op.id,
      providerStatus: op.providerStatus, reden: op.escalatie.reden });
    save(); return publiek(r);
  }
  op.providerRefundId = String(p.id);
  op.providerStatus = p.status || 'wacht'; op.status = 'BIJ_PROVIDER'; op.bijgewerktAt = nuIso();
  if (Number.isFinite(p.bedrag) && Math.round(p.bedrag) !== centen)
    zetControle(r, { opdrachtId: op.id, providerRefundId: p.id, centen: p.bedrag,
      valuta: p.valuta, aanbieder: r.provider }, 'terugbetaalbedrag-wijkt-af');
  else if (p.valuta && String(p.valuta).toLowerCase() !== r.valuta)
    zetControle(r, { opdrachtId: op.id, providerRefundId: p.id, centen,
      valuta: p.valuta, aanbieder: r.provider }, 'terugbetaalvaluta-wijkt-af');
  else if (['refunded', 'succeeded'].includes(String(p.status || '').toLowerCase()))
    boek(r, { opdrachtId: op.id, providerRefundId: p.id, centen, valuta: r.valuta, aanbieder: r.provider });
  else if (['failed', 'canceled', 'cancelled'].includes(String(p.status || '').toLowerCase()))
    zetControle(r, { opdrachtId: op.id, providerRefundId: p.id, centen, valuta: r.valuta,
      aanbieder: r.provider }, 'terugbetaling-mislukt');
  else {
    r.laatsteTerugbetaling = { providerRefundId: p.id || null, centen, status: p.status || 'wacht', at: nuIso() };
    gebeurtenis(r, 'TERUGBETALING_BIJ_PROVIDER', { bron: r.provider, opdrachtId: op.id,
      providerRefundId: p.id || null, centen, providerStatus: p.status || null });
    save();
  }
  return publiek(r);
};
