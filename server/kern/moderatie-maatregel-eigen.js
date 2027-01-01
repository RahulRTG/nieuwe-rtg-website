/* Voor de gegevensuitvoer: zijn eigen maatregelen, zonder wie besliste. Alleen lezen, dus
   los van ./moderatie-maatregel.js, dat besluiten vastlegt. */
'use strict';
module.exports = function eigenMaatregelen({ db }) {
  const S = require('./sociaal/opslag')({ db });
  return key => (S.aanwezig(['gedragsmaatregelen']).length ? S.lijst('gedragsmaatregelen') : []).filter(m => m.key === key).map(m => ({ soort: m.soort, reden: m.reden, at: m.at, tot: m.tot || null,
    besluit: m.besluit, bezwaar: m.bezwaar ? { tekst: m.bezwaar.tekst, at: m.bezwaar.at, uitkomst: (m.bezwaar.besluit || {}).besluit || null } : null }));
};
