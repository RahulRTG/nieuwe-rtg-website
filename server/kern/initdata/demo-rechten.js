/* RECHTEN OP HET PLATFORM DIE IN EEN DEMO ZIJN UITGEDEELD, als die database echt wordt (./demo-accounts.js).

   In de demo kan iedereen als eigenaar binnen, en een eigenaar deelt alles uit: het eigenaarschap zelf, de
   technische pagina, de boardroom, het kantoor, de ledenbalie en een plek bij de zaak van RTG zelf. Aan een recht
   is niet te zien wie erom vroeg. Alles vervalt dus, en de eigenaar van het echte huis deelt opnieuw uit.
   Wat over iemands eigen zaak gaat, blijft: dat gaf niet de eigenaar. */
'use strict';
const koppelingen = require('../../sso/koppelingen'), identiteiten = require('../../sso/identiteiten');
const scimsleutels = require('../../scim/sleutels');
const LIJSTEN = ['boardroomToegang', 'balieZetels', 'kantoorUitnodigingen'];
const KAARTEN = ['eigenaarHerstel', 'rtgAfdelingen', 'sessions'];

/* Een bedrijfslogin (SSO) laat binnen wie zijn provider noemt, op elk adres in dat domein. Hij gaat uit, en zijn
   provisioningsleutel en de gelegde verbanden vervallen; de eigenaar kijkt hem na en zet hem weer aan. Dit gaat
   voor de accounts: op PostgreSQL houdt een open accountwijziging deze tabellen op slot. */
function bedrijfslogins() {
  const alle = koppelingen.lijst();
  for (const k of alle) koppelingen.zet({ ...k, actief: false });
  for (const { org } of alle) { scimsleutels.weg(org); for (const i of identiteiten.identiteitenVan(org)) identiteiten.verwijder(i.id); }
}

function ruimDemoRechten({ db, accounts, sessions }) {
  const d = db.data, t = d.techniek;
  if (t) { delete t.eigenaarEmail; delete t.eigenaarId; t.toegang = []; }
  for (const naam of LIJSTEN) if (d[naam] && d[naam].length) d[naam] = [];
  for (const naam of KAARTEN) if (d[naam] && Object.keys(d[naam]).length) d[naam] = {};
  if (sessions) sessions.clear(); // de index van ../sessies.js: iedereen logt een keer opnieuw in
  for (const [key, rollen] of Object.entries(d.accountRollen || {}))
    if (rollen.some(r => r.rol === 'kantoor')) d.accountRollen[key] = rollen.filter(r => r.rol !== 'kantoor');
  // wie daar werkt en een kamer heeft, heeft de kantoorsleutel (../vrijheid/rtgzetel.js)
  const huis = (d.suppliers || []).filter(s => s.type === 'rtg').map(s => s.code);
  for (const code of huis) accounts.deactivateStaffVanZaak(code);
  if (huis.length) d.suppliers = d.suppliers.filter(s => !huis.includes(s.code));
}
module.exports = { bedrijfslogins, ruimDemoRechten };
