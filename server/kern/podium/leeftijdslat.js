/* Podium (deelmodule): de harde leeftijdscontrole achter de zones. */
'use strict';
const accountOpSleutel = require('../../lib/account-op-sleutel');
const MIN_LEEFTIJD = 18;

module.exports = ({ accounts, leeftijdVan }) => {
  /* ---- de poort ----
     `lat` is de harde controle die dit huis al had, nu als losse maat: is dit
     een echt account, en (waar de zone dat vraagt) is het geverifieerd en oud
     genoeg. Welke zone WELKE eis stelt staat in ./zones.js -- daar hoort dat
     besluit, niet hier. */
  const accountVanKey = key => accountOpSleutel(accounts, key);
  function lat(key, minLeeftijd, opties) {
    const u = accountVanKey(key);
    if (!u) return { ok: false, reden: 'Alleen voor RTG-leden met een eigen account.' };
    if (opties && opties.alleenAccount) return { ok: true };
    if (u.verified !== 'verified') return { ok: false, reden: 'Activeer eerst uw RTG-geverifieerde paspoort.' };
    let md = {}; try { md = accounts.getMemberState(u.id) || {}; } catch (e) {}
    const lft = md.geboren ? leeftijdVan(md.geboren) : null;
    const eis = minLeeftijd || MIN_LEEFTIJD;
    if (lft == null || lft < eis) return { ok: false, reden: 'Deze zone is vanaf ' + eis + ' jaar.' };
    return { ok: true };
  }
  return { accountVanKey, lat };
};
