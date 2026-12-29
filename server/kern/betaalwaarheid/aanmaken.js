'use strict';

module.exports = function maakBetaalwaarheidAanmaker(deps) {
  const { doos, hash, idVan, nuIso, gebeurtenis, save, STATUS } = deps;
  /* Het nummer van de poging die onder deze sleutel nu telt: een geweigerde of geannuleerde betaling is af, en een
     volgende poging op dezelfde knop is een nieuwe. */
  /* EEN GEWEIGERDE KAART BIJ STRIPE IS NIET AF: de bank houdt diezelfde betaling open voor een andere kaart, en zij
     kan dus later alsnog slagen. Een nieuwe ernaast werd twee keer afschrijven voor een factuur. Die houdt haar
     nummer, en begin() vraagt de bank hoe zij er nu voor staat. */
  const nogOpen = r => r.status === STATUS.GEWEIGERD && r.provider === 'stripe' && /^pi_/.test(r.providerId || '');
  const af = r => r && [STATUS.GEWEIGERD, STATUS.GEANNULEERD].includes(r.status) && !nogOpen(r);
  function pogingVan(actor, idem) {
    let id = idVan(actor, idem);
    for (let n = 2; af(doos()[id]); n++) id = idVan(actor, idem + '|' + n);
    return id;
  }
  function maakNieuweBetaalwaarheid(invoer) {
    const actor = String(invoer.actor || ''), idem = String(invoer.idem || '');
    const centen = Math.round(Number(invoer.centen));
    if (!actor || !idem) throw new Error('Betaling mist een eigenaar of idempotentiesleutel.');
    if (!Number.isFinite(centen) || centen <= 0) throw new Error('Betaling mist een geldig bedrag.');
    const id = invoer.opnieuw ? pogingVan(actor, idem) : idVan(actor, idem);
    const bestaand = doos()[id];
    if (bestaand) {
      if (bestaand.actor !== actor || bestaand.centen !== centen ||
        bestaand.bronRef !== String(invoer.bronRef || ''))
        throw new Error('Deze veilige betaalsleutel hoort al bij een andere betaling.');
      return bestaand;
    }
    const record = doos()[id] = { id, actor, idemHash: hash(idem),
      soort: String(invoer.soort || 'betaling'), bronRef: String(invoer.bronRef || ''),
      supplierCode: invoer.supplierCode || null, centen,
      valuta: String(invoer.valuta || 'eur').toLowerCase(), status: STATUS.AANGEMAAKT,
      provider: null, providerId: null, providerStatus: null,
      context: invoer.context || null, aangemaaktAt: nuIso(), bijgewerktAt: nuIso(),
      gebeurtenissen: [], terugbetaaldCenten: 0 };
    gebeurtenis(record, 'AANGEMAAKT', { bron: 'server' });
    save();
    return record;
  }
  return Object.assign(maakNieuweBetaalwaarheid, { pogingVan });
};
