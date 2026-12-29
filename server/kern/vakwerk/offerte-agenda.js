'use strict';
module.exports = ({ datumVan, tijdVan, geldigeDatum, geldigeTijd, findSupplier, heeftAgenda, urenVan, nuBijZaak, naarMin, controleerActivatie }) => {
  function controleerOfferte(b) {
    const datum = datumVan(b), tijd = tijdVan(b), duur = b.service?.duurMin;
    if (!geldigeDatum(datum) || !geldigeTijd(tijd) || !Number.isInteger(duur) || duur < 15 || duur > 540)
      return { status: 400, error: 'Geef een geldige datum, begintijd en duur van 15 tot 540 minuten.' };
    const s = findSupplier(b.supplierCode);
    if (!heeftAgenda(s) || s.settings?.ordersOpen === false) return { status: 409, error: 'De agenda is niet beschikbaar.' };
    const u = urenVan(s), hier = nuBijZaak(s), start = naarMin(tijd);
    if (datum < hier.datum || (datum === hier.datum && start <= hier.minuten) ||
      !u.dagen[new Date(datum + 'T12:00:00Z').getUTCDay()] || u.geblokkeerd.includes(datum) || start < naarMin(u.van) || start + duur > naarMin(u.tot))
      return { status: 409, error: 'Dit tijdvak valt buiten de beschikbare werktijden.' };
    return controleerActivatie(b);
  }

  return controleerOfferte;
};
