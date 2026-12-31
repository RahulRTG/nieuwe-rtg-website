/* UIT HET TEAM: een plek bij een zaak dichtzetten, op een plek voor beide deuren --
   de zaak zelf (./personeel.js) en de eigenaar in RTG Concern (routes/concern/gelijkloop.js).

   Eerst trekt hij alles in wat aan de plek hangt (codes N36, uitnodigingen N52,
   doossleutels N53, telling N55), dan pas gaat de plek uit, met de werkmail. Wie
   vertrekt krijgt een bewaard bericht in zijn eigen app: hij kan niet meer bij de zaak,
   dus de bel van de zaak bereikt hem niet meer. */
'use strict';
module.exports = (kern, uitnodiging) => {
  const { accounts, logActivity, werkmail } = kern;
  const doosUitgever = require('../../../kern/zaakdoos/sleutels-uitgever');

  const telling = n => n.uitnodigingen || n.doossleutels ? ' (ingetrokken: ' + n.uitnodigingen +
    ' uitnodiging(en), ' + n.doossleutels + ' doossleutel(s))' : '';
  async function trekAllesIn(code, st, door) {
    const u = await Promise.resolve(uitnodiging.trekInVoorStaff(code, st, door));
    const d = await doosUitgever.trekInVanPlek(kern.doosSleutels, code, st.id, door);
    return { uitnodigingen: u.ingetrokken, doossleutels: d };
  }

  async function uitTeam(zaak, st, actor) {
    const ingetrokken = await trekAllesIn(zaak.code, st, actor.name);
    accounts.deactivateStaff(st.id);
    if (werkmail && werkmail.trekPersoneelIn) werkmail.trekPersoneelIn(zaak.code, st.id);
    logActivity(zaak.code, actor, actor.name + ' verwijderde ' + st.name + ' uit het team' + telling(ingetrokken));
    if (st.member_id != null) kern.notify('user-' + st.member_id, { icon: '\u{1F4BC}', title: 'U werkt niet meer bij ' + zaak.name,
      body: 'Uw toegang tot deze zaak is gesloten. Uw loonstroken blijven staan bij Loon in uw app.' });
    return ingetrokken;
  }
  return { uitTeam, trekAllesIn, telling };
};
