/* DE ACCOUNTS UIT EEN DEMO, BUITEN MAGNAAT TEST.

   Drie soorten. Het personeel van de voorbeeldzaken gaat buiten dienst. De ledenaccounts die de demo zelf
   maakte voor wie met een RTG-account op het rooster staat (opzet/demopersoneel.js, kern/staffseed-papieren.js)
   gaan weg: zij horen bij niemand, hun wachtwoord staat in de broncode en hun papieren zijn afgetekend. Hun
   adressen komen uit dezelfde lijsten als waaruit ze gemaakt zijn; `.example` kan niemand bezitten. En het
   account van de demo-eigenaar (opzet/demo-eigenaar.js) gaat dicht: wachtwoord en sessies van toen openen niets
   meer, ook als de demo een eigen wachtwoord had.

   De eigenaar eerst, de rest daarna: valt de server halverwege uit, dan staat er nog iets van de demo en begint
   de volgende start opnieuw. */
'use strict';
const { adresVan } = require('../staffseed-papieren');
const PLOEGEN = { ...require('../staffseed').STAFF_SEED, ...require('../staffseed2').STAFF_SEED };
const adressen = () => ['nora@rtg.example',
  ...Object.entries(PLOEGEN).flatMap(([code, ploeg]) => ploeg.map(([naam]) => adresVan(code, naam)))];

module.exports = function ruimDemoAccounts(accounts, codes) {
  const leden = [...new Set(adressen())].map(a => accounts.findByLogin(a)).filter(Boolean);
  const zaken = codes.filter(code => accounts.listStaff(code).length);
  let personen = 0;
  if (leden.length || zaken.length)
    for (const naam of [require('../../eigenaar').eigenaarEmail(), 'Rahul']) {
      const u = accounts.findByLogin(naam);
      if (u) accounts.sluitWachtwoord(u.id);
    }
  for (const code of zaken) personen += accounts.deactivateStaffVanZaak(code);
  for (const u of leden) accounts.deleteUser(u.id);
  return { personen, leden: leden.length };
};
