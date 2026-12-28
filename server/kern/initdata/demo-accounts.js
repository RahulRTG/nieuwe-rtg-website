/* DE ACCOUNTS UIT EEN DEMO, BUITEN MAGNAAT TEST.

   Het personeel van de voorbeeldzaken gaat buiten dienst. De ledenaccounts die de demo zelf maakte voor wie
   met een RTG-account op het rooster staat (opzet/demopersoneel.js, kern/staffseed-papieren.js) gaan weg: zij
   horen bij niemand, hun wachtwoord staat in de broncode en hun papieren zijn afgetekend.

   HET ACCOUNT VAN DE EIGENAAR GAAT DICHT, en alle rechten die daar zijn uitgedeeld vervallen (./demo-rechten.js).
   In de demo kon iedereen op dat account. Wat er staat kan dus van een bezoeker zijn, ook een wachtwoord dat
   niet van de demostart is. Wachtwoord, sessies, passkeys, telefoonnummer, sleutelwoorden, meldingen en tweede
   stap gaan weg; terug komt alleen wie bij de mailbox kan, met "wachtwoord vergeten". Dat geldt voor het account
   op het adres van de echte eigenaar en voor dat van de demo-eigenaar. Is dat een ander, dan is het voortaan een
   gewoon gratis account: de pas en het keurmerk kwamen van de demostart en niet van een mens.

   WAARAAN DIT ZIET DAT ER EEN DEMO WAS, mag een bezoeker niet kunnen maken. Een adres alleen is dat niet:
   ook op een echte server kan iemand zich als nora@rtg.example aanmelden. Een plek op het rooster van een
   voorbeeldzaak wel, ook als die al buiten dienst is; zo'n zaakcode krijgt een echte zaak nooit
   (seed/voorbeeldcodes.js).

   De eigenaar eerst, de rest daarna: valt de server halverwege uit, dan staat er nog iets van de demo en begint
   de volgende start opnieuw. Daarna is het teken weg, en gebeurt dit dus een keer. */
'use strict';
const { adresVan } = require('../staffseed-papieren');
const voorbeeldcodes = require('../../seed/voorbeeldcodes');
const { bedrijfslogins, ruimDemoRechten } = require('./demo-rechten');
const { OWNER_EMAIL } = require('../../eigenaar');
const { DEMO_EIGENAAR } = require('../../testomgeving');
const PLOEGEN = { ...require('../staffseed').STAFF_SEED, ...require('../staffseed2').STAFF_SEED };
const adressen = () => ['nora@rtg.example',
  ...Object.entries(PLOEGEN).flatMap(([code, ploeg]) => ploeg.map(([naam]) => adresVan(code, naam)))];

/* Wie in de demo eigenaar was, en wie het nu wordt. De demostart zet elke keer dezelfde naam op zijn account
   (opzet/demo-eigenaar.js), ook als een bezoeker het adres verzette; de technische pagina onthoudt het nummer. */
function eigenaars({ db, accounts }) {
  const { eigenaarId, eigenaarEmail } = db.data.techniek || {}, toen = accounts.findByLogin(DEMO_EIGENAAR.username);
  const wie = [accounts.findByLogin(OWNER_EMAIL), toen && accounts.realNameOf(toen) === DEMO_EIGENAAR.realName ? toen : null,
    eigenaarId && !eigenaarEmail ? accounts.getUserById(eigenaarId) : null];
  return [...new Map(wie.filter(Boolean).map(u => [u.id, u])).values()];
}

function sluit({ db, accounts }, u) {
  accounts.sluitDemo(u.id);
  require('../vergeten/inloggen')({ db })('user-' + u.id);
  // bleef de tweede factor van een bezoeker staan, dan hield die de eigenaar ook na "wachtwoord vergeten" buiten
  const md = accounts.getMemberState(u.id);
  if (md && md.tweefactor) { delete md.tweefactor; accounts.saveMemberState(u.id, md); }
  if (String(accounts.emailOf(u) || '').toLowerCase() === OWNER_EMAIL) return;
  accounts.setTier(u.id, 'guest'); accounts.setVerification(u.id, 'unverified');
}

module.exports = function ruimDemoAccounts(ctx, codes) {
  const { accounts } = ctx, op = lijst => [...new Set(lijst)].map(a => accounts.findByLogin(a)).filter(Boolean);
  const leden = op(adressen()).filter(u => accounts.werkteBij(u.id).some(voorbeeldcodes.is));
  const zaken = codes.filter(code => accounts.listStaff(code).length);
  if (!leden.length && !zaken.length) return { personen: 0, leden: 0 };
  bedrijfslogins();
  for (const u of eigenaars(ctx)) sluit(ctx, u);
  ruimDemoRechten(ctx);
  let personen = 0;
  for (const code of zaken) personen += accounts.deactivateStaffVanZaak(code);
  for (const u of leden) accounts.deleteUser(u.id);
  return { personen, leden: leden.length };
};
