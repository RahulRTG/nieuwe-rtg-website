/* Vergeten, deelbestand "gezinsprofiel": HET SPOOR VAN EEN GEZINSLID BUITEN ZIJN GEZIN.

   Een profiel in FoundationOS heeft geen lidsleutel. Zijn sollicitatie draagt `rtf: { code,
   profielId }`, zijn vriendschappen en berichten staan op `rtf:<code>:<profielId>`. De wissing van
   een lid zoekt op `user-<id>` en liep daar dus langs: naam, contact en cv van een jongere bleven bij
   de werkgever staan nadat zijn profiel weg was.

   Gevraagd door de twee plekken waar zo'n profiel verdwijnt: foundation/gezinwissen.js (het gezin) en
   foundation/gezinachttien-bewaar.js (het profiel van een 18-jarige). Dezelfde lezing als bij een lid:
   wat van hem is gaat weg, wat van een ander is blijft zonder hem (./anoniem.js, ./gesprekken.js,
   ../sociaal/vergeten.js).

   HET GESPREK BIJ EEN SOLLICITATIE gaat per gesprek en niet op de sleutel van de sollicitant: die
   sleutel (../comm/wie.js gezin()) onderscheidt twee kinderen uit een gezin niet. */
'use strict';
const { wisGesprekkenVan } = require('./gesprekken');

module.exports = ({ db }) => {
  const anoniem = require('./anoniem')({ db }), sociaal = require('../sociaal/vergeten')({ db });
  const werk = require('../werk-opslag')({ db });

  return function wisGezinsprofiel(code, profielId, codenaam) {
    const handle = 'rtf:' + code + ':' + profielId;
    const hoort = x => !!x && !!x.rtf && x.rtf.code === code && x.rtf.profielId === profielId;
    for (const chat of Object.values(db.data.applyChats || {})) {
      const a = chat && chat.applicant;
      if (!a || a.gezinCode !== code || a.profielId !== profielId) continue;
      const g = (db.data.commGesprekken || []).find(x => x && x.meta && x.meta.sleutel === 'werk:' + chat.id);
      const wie = g && (g.deelnemers || []).find(d => String(d).startsWith('gezin:'));
      if (wie) wisGesprekkenVan({ data: { commGesprekken: [g], commBerichten: db.data.commBerichten } }, wie, a.naam);
      if (Array.isArray(chat.berichten)) chat.berichten = chat.berichten.filter(m => m && m.van !== 'sollicitant');
      Object.assign(a, { kind: 'weg', naam: '(op verzoek verwijderd)', gezinCode: null, profielId: null });
    }
    const talent = werk.talent();
    if (talent.some(hoort)) werk.zetTalent(talent.filter(x => !hoort(x)));
    sociaal(handle);
    wisGesprekkenVan(db, handle, codenaam);
    if (db.data.notifications) delete db.data.notifications[handle];
    anoniem.gezinslid(handle, hoort, codenaam);
  };
};
