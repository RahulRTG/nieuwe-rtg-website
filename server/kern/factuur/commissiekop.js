/* De kop van een factuur die RTG zelf stuurt: de commissie aan een zaak, of het aandeel in
   de besparing van een instelling (BankingOS).

   Op een gewone factuur is RTG bemiddelaar tussen twee partijen. Hier is RTG de
   verkoper, dus horen naam, adres, KvK- en btw-nummer van RTG en naam, adres en
   btw-nummer van de koper op het stuk te staan, met de maand van de dienst. */
'use strict';
const T = (x, y, text, size, font) => ({ x, y, text, size, font: font || 'F1' });

module.exports = function commissiekop(f, RTG) {
  const c = f.commissie || f.bankingos, k = c.koper || {}, credit = f.documentSoort === 'creditnota';
  const onder = (x, rijen) => rijen.filter(Boolean).map((t, i) => T(x, 176 + i * 11, String(t).slice(0, 52), 8));
  const waarvoor = f.commissie ? ' commissie ' + c.maand : ' BankingOS' + (c.gemetenTotEnMet ? ', gemeten tot en met ' + c.gemetenTotEnMet : '');
  return {
    titel: (credit ? 'Creditnota' : 'Factuur') + waarvoor + (f.creditVan ? ', correctie op ' + f.creditVan.nummer : ''),
    regels: [...onder(56, [RTG.adres, RTG.kvk + '  .  ' + RTG.btwnr]),
      ...onder(300, [k.adres, [k.plaats, k.land].filter(Boolean).join(', '), k.btwNummer && 'btw ' + k.btwNummer])],
    slot: c.vermelding,
    voet: f.commissie ? 'Dit bedrag is al verrekend met het tegoed van de zaak bij RTG. Betalen is niet nodig.'
      : credit ? 'RTG betaalt dit bedrag aan u terug of verrekent het met een open factuur.'
        : 'Betalen op IBAN ' + RTG.iban + ' onder vermelding van ' + f.nummer + '.'
  };
};
