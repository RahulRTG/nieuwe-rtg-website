/* Vergeten, deelbestand "zaken": WAT EEN ZAAK VAN DIT LID BEWAART OM HEM POST
   TE STUREN OF TE ANTWOORDEN (MARKETING.md par. 3.2).

   Twee collecties hangen aan de CODENAAM en niet aan de sleutel: voor welke
   zaken het lid zich aanmeldde, met het journaal daarvan, en de voorstellen op
   de marketingbalie die over hem gaan. EIGEN_TAKKEN in ./eigen.js wist op de
   sleutel en zag ze dus niet; de bezem van test/vergeten.test.js ook niet,
   omdat zijn proeflid zich nergens aanmeldde.

   Wat er per collectie gebeurt, beslist de eigenaar: `vergeet` in
   kern/marketing/aanmelding.js (weg) en in kern/marketing/balie-vergeten.js (de
   klant eruit, het besluit van de zaak blijft). Deze laag vraagt het alleen, en
   geeft het adresmodel van RTMAIL mee: een vraag die per mail binnenkwam staat
   op de balie onder het adres van het lid en niet onder zijn codenaam. */
'use strict';
const { zelfdeBus } = require('../rtmail-adres');

module.exports = ({ db, save }) => {
  const aanmelding = require('../marketing/aanmelding')({ db, save });
  const { wisPersoon } = require('../marketing/balie-wissen')({ db, save });

  function wisBijZaken(key, codenaam) {
    if (!codenaam) return { aanmeldingen: 0, voorstellen: 0 };
    return { aanmeldingen: aanmelding.vergeet(codenaam),
      voorstellen: wisPersoon({ codenaam, key, isVan: (wie) => !!wie && zelfdeBus(wie, codenaam) }) };
  }

  return { wisBijZaken };
};
