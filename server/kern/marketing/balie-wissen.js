/* WISSEN BIJ DE ZAKEN, VAN BUITEN DIT DOMEIN.

   Twee lagen mogen de marketingbalie laten wissen, en verder niets: het recht op
   vergetelheid (kern/vergeten/zaken.js) en het vernietigen van een tenant met zijn
   Werk OS-werkruimtes (kern/tenant/levensloop.js). Zij krijgen dus geen balie in
   handen maar deze twee handelingen; wat er precies weggaat en wat er blijft,
   staat bij de eigenaar in ./balie-vergeten.js. Elke wissing komt in het journaal
   van de balie, met dezelfde keten als elke andere stap. */
'use strict';

module.exports = ({ db, save }) => {
  const balie = require('./balie')({ db, save, journaal: require('./journaal')({ db, keten: require('../../lib/keten') }) });
  return { wisPersoon: balie.vergeet, wisRuimtes: balie.vergeetRuimtes };
};
