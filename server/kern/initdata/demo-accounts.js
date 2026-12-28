/* DE ACCOUNTS UIT EEN DEMO, BUITEN MAGNAAT TEST.

   Drie soorten. Het personeel van de voorbeeldzaken gaat buiten dienst. De ledenaccounts die de demo zelf
   maakte voor wie met een RTG-account op het rooster staat (opzet/demopersoneel.js, kern/staffseed-papieren.js)
   gaan weg: zij horen bij niemand, hun wachtwoord staat in de broncode en hun papieren zijn afgetekend. En
   uit het account van de eigenaar gaat alles weg waarmee iemand van toen nog binnenkomt: sessies, passkeys,
   sleutelwoorden, meldingen op een telefoon en het herstelpaar, en het wachtwoord als de demostart dat zette
   (accounts/wachtwoordbeheer.js sluitDemo). In de demo kon iedereen op dat account.

   WAARAAN DIT ZIET DAT ER EEN DEMO WAS, mag een bezoeker niet kunnen maken. Een adres alleen is dat niet:
   ook op een echte server kan iemand zich als nora@rtg.example aanmelden. Een plek op het rooster van een
   voorbeeldzaak wel, ook als die al buiten dienst is; zo'n zaakcode krijgt een echte zaak nooit
   (seed/voorbeeldcodes.js).

   De eigenaar eerst, de rest daarna: valt de server halverwege uit, dan staat er nog iets van de demo en begint
   de volgende start opnieuw. Daarna is het teken weg, en gebeurt dit dus een keer. */
'use strict';
const { adresVan } = require('../staffseed-papieren');
const voorbeeldcodes = require('../../seed/voorbeeldcodes');
const eigenaar = require('../../eigenaar');
const PLOEGEN = { ...require('../staffseed').STAFF_SEED, ...require('../staffseed2').STAFF_SEED };
const adressen = () => ['nora@rtg.example',
  ...Object.entries(PLOEGEN).flatMap(([code, ploeg]) => ploeg.map(([naam]) => adresVan(code, naam)))];

module.exports = function ruimDemoAccounts({ db, accounts }, codes) {
  const op = lijst => [...new Set(lijst)].map(a => accounts.findByLogin(a)).filter(Boolean);
  const leden = op(adressen()).filter(u => accounts.werkteBij(u.id).some(voorbeeldcodes.is));
  const zaken = codes.filter(code => accounts.listStaff(code).length);
  let personen = 0, dicht = null;
  if (leden.length || zaken.length)
    // het adres van de demo-eigenaar ligt vast; de echte eigenaar kan een ander adres hebben
    for (const u of op([eigenaar.eigenaarEmail(), eigenaar.OWNER_EMAIL])) {
      const vanToen = accounts.sluitDemo(u.id);
      dicht = vanToen || !!dicht;
      accounts.wisDemotelefoon(u.id);
      require('../vergeten/inloggen')({ db })('user-' + u.id);
      // zonder deze stap houdt de tweede factor van een bezoeker de eigenaar na "wachtwoord vergeten" buiten
      const md = vanToen && accounts.getMemberState(u.id);
      if (md && md.tweefactor) { delete md.tweefactor; accounts.saveMemberState(u.id, md); }
    }
  for (const code of zaken) personen += accounts.deactivateStaffVanZaak(code);
  for (const u of leden) accounts.deleteUser(u.id);
  return { personen, leden: leden.length, dicht };
};
