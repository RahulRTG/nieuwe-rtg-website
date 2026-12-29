/* EEN DIENST MET EEN EIGEN BOEKING: een rit of een abonnement in het openbaar vervoer. Er hoort een afschrijving
   bij, en de economische sleutel hangt aan dat ding zelf. Ging er iets mis nadat het geld was geboekt, dan moet
   dezelfde vraag nog eens kunnen zonder tweede financieel effect. Daarom, net als ./dekking.js:

   1. Eerst boeken, en alleen bij een tekort bijladen. Daarna opnieuw, met dezelfde sleutel. Andersom ziet een
      herhaling een saldo waar de betaling al af is, en laadt zij de wallet nog eens bij.
   2. Staat de boeking er al voor een ANDER bedrag, dan geldt wat er betaald is: het lid checkt de tweede keer verderop
      uit, het instappunt is na een herstart weg, of het tarief veranderde. Zonder dit is zo'n dienst nooit meer af te
      ronden, want een sleutel hoort bij een bedrag.

   `boekingen` geeft de grootboekregels. Die worden pas gelezen als de sleutel al bezet blijkt. */
'use strict';

const ZELFDE = ['van', 'naar', 'soort', 'ref'];

module.exports = async function dienstBoeking({ pay, boekingen, boeking, laad }) {
  let b = await pay.boekAsync(boeking);
  const tekort = b.status === 402 ? boeking.centen - pay.saldoVan(boeking.van) : 0;
  if (tekort > 0) {
    const l = await laad(tekort);
    if (l.error) return { status: l.status || 402, error: l.error };
    b = await pay.boekAsync(boeking);
  }
  if (b.status !== 409) return b;
  const al = (boekingen() || []).find(r => r && ZELFDE.every(k => r[k] === boeking[k]));
  return al ? { ok: true, boeking: al, herhaald: true } : b;
};
