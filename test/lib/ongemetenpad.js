/* Een lidpad waarvan het gevolg ONBEKEND is: de herhalingsproef kwam er niet bij,
   er is geen gevolgcontract, en het mag wel in een plan.

   Vier toetsen hebben zo'n voorbeeld nodig en schreven '/api/agenda/bewaar' vast
   in. Op 29 december 2026 kwam de proef daar wel bij, en zakten ze alle vier op
   een BETERE meting. Daarom komt het voorbeeld uit het register. */
'use strict';
const assert = require('node:assert/strict');
const { compileer } = require('../../server/kern/stuur/plan');
const { gevolgVan } = require('../../server/kern/stuur/gevolg');
const vp = require('../../server/kern/stuur/gevolgcontract/voorspelling');

const ONGEMETEN = Object.values(require('../../IDEMPROEF.json').perRoute)
  .filter(r => r.rol === 'member').map(r => r.pad)
  .find(p => {
    if (gevolgVan(p).graad !== 'onbekend') return false;
    const plan = compileer({ doel: 'zoek een voorbeeld', stappen: [{ id: 'a', capability: p }] }, 'member');
    return plan.uitvoerbaar === true && vp.voorspelMet(plan).stappen[0].verklaring.stand === 'ONBEKEND';
  });
assert.ok(ONGEMETEN, 'elk lidpad is gemeten of verklaard; dan valt "onbekend" hier niet meer te toetsen');

module.exports = { ONGEMETEN };
