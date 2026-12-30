/* Vrijwilligers van 16 en 17 (kern/rtfos/vrijwilligerouder.js): de leeftijd komt uit het account en
   de ouder uit het gezin. De RTFoundation-kern kent geen van beide zelf en krijgt ze hier. */
'use strict';
module.exports = (kern, { accounts, leeftijdVan }) => ({
  leeftijdVanLid: key => leeftijdVan((accounts.getMemberState(Number(String(key).replace('user-', ''))) || {}).geboren),
  gezinVoorJongere: () => (kern.rtf && kern.rtf.achttien ? kern.rtf.achttien.jongere : null)
});
