/* Vergeten, deelbestand "gezinsprofiel": HET SPOOR VAN EEN GEZINSLID BUITEN ZIJN GEZIN.

   Een profiel in FoundationOS heeft geen lidsleutel. Zijn sollicitatie draagt `rtf: { code,
   profielId }`, zijn vriendschappen en berichten staan op `rtf:<code>:<profielId>`. De wissing van
   een lid zoekt op `user-<id>` en liep daar dus langs: naam, contact en cv van een jongere bleven bij
   de werkgever staan nadat zijn profiel weg was.

   Gevraagd door de twee plekken waar zo'n profiel verdwijnt: foundation/gezinwissen.js (het gezin) en
   foundation/gezinachttien-bewaar.js (het profiel van een 18-jarige). Dezelfde lezing als bij een lid:
   wat van hem is gaat weg, wat van een ander is blijft zonder hem (./anoniem.js, ./gesprekken.js,
   ../sociaal/vergeten.js). */
'use strict';
const { wisGesprekkenVan, wisGezinswerkgesprekken } = require('./gesprekken');

module.exports = ({ db }) => {
  const anoniem = require('./anoniem')({ db }), sociaal = require('../sociaal/vergeten')({ db });
  const werk = require('../werk-opslag')({ db }), meldingen = require('../inhoudmelding').vergeet({ db });

  return function wisGezinsprofiel(code, profielId, codenaam) {
    const handle = 'rtf:' + code + ':' + profielId;
    const hoort = x => !!x && !!x.rtf && x.rtf.code === code && x.rtf.profielId === profielId;
    wisGezinswerkgesprekken(db, code, profielId);
    const talent = werk.talent();
    if (talent.some(hoort)) werk.zetTalent(talent.filter(x => !hoort(x)));
    sociaal(handle);
    wisGesprekkenVan(db, handle, codenaam);
    meldingen(handle, codenaam);
    anoniem.gezinslid(handle, hoort, codenaam);
  };
};
