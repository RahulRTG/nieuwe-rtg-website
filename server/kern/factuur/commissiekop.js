/* De kop van een factuur die RTG zelf stuurt: de commissie aan een zaak.

   Op een gewone factuur is RTG bemiddelaar tussen twee partijen. Hier is RTG de
   verkoper, dus horen naam, adres, KvK- en btw-nummer van RTG en naam, adres en
   btw-nummer van de zaak op het stuk te staan, met de maand van de dienst. */
'use strict';
const T = (x, y, text, size, font) => ({ x, y, text, size, font: font || 'F1' });

module.exports = function commissiekop(f, RTG) {
  const c = f.commissie, k = c.koper || {};
  const onder = (x, rijen) => rijen.filter(Boolean).map((t, i) => T(x, 176 + i * 11, String(t).slice(0, 52), 8));
  return {
    titel: (f.documentSoort === 'creditnota' ? 'Creditnota' : 'Factuur') + ' commissie ' + c.maand +
      (f.creditVan ? ', correctie op ' + f.creditVan.nummer : ''),
    regels: [...onder(56, [RTG.adres, RTG.kvk + '  .  ' + RTG.btwnr]),
      ...onder(300, [k.adres, [k.plaats, k.land].filter(Boolean).join(', '), k.btwNummer && 'btw ' + k.btwNummer])],
    slot: c.vermelding,
    voet: 'Dit bedrag is al verrekend met het tegoed van de zaak bij RTG. Betalen is niet nodig.'
  };
};
