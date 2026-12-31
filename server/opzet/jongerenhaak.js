/* Vrijwilligers van 16 en 17 (kern/rtfos/vrijwilligerouder.js): de leeftijd komt uit het account en
   de ouder uit het gezin. De RTFoundation-kern kent geen van beide zelf en krijgt ze hier. */
'use strict';
const { niveauVan, bronVan, leeftijdGezien } = require('../kern/betrouwbaarheid');
module.exports = (kern, { accounts, leeftijdVan }) => ({
  leeftijdVanLid: key => leeftijdVan((accounts.getMemberState(Number(String(key).replace('user-', ''))) || {}).geboren),
  // staat die leeftijd op een gezien document, of typte het lid hem zelf? (kern/betrouwbaarheid.js)
  leeftijdGezienVanLid: key => {
    const id = Number(String(key).replace('user-', '')), account = accounts.getUserById(id), md = accounts.getMemberState(id) || {};
    return !!account && leeftijdGezien({ account: true, niveau: niveauVan({ account, verified: account.verified }), leeftijd: leeftijdVan(md.geboren), leeftijdBron: bronVan(md) });
  },
  gezinVoorJongere: () => (kern.rtf && kern.rtf.achttien ? kern.rtf.achttien.jongere : null)
});
