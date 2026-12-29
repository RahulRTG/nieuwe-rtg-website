/* DE NIEUWSBRIEF VAN EEN ZAAK: EEN REM EN EEN MAAT, langs welke weg hij ook gaat.

   Er zijn twee wegen naar dezelfde lezers (wie zich aanmeldde, ./aanmelding.js): de PR-kamer
   (routes/supplier/prplus.js) en het draaiboek Nieuwsbrief op de marketingbalie
   (./draaiboeken.js, routes/supplier/marketing-draaiboekpost.js). Elk had zijn eigen regels:
   de PR-kamer hield een zaak zeven dagen tegen, en via de balie gingen er drie op een dag
   naar dezelfde mensen. Daarom woont hier wat voor allebei geldt.

   DE REM: hoogstens een brief per zeven dagen, over beide wegen samen. Hij begint pas te
   lopen als er een brief weg is; is er niemand of geen ruimte, dan is er niets verstuurd.
   Tot 22 december 2026 hield hij een zaak een week tegen na een brief die niemand kreeg. De
   balie vraagt hem twee keer, bij het klaarzetten en bij het goedkeuren: daartussen kan er
   langs de andere weg een brief zijn gegaan. Dan blijft het voorstel wachten, met de reden.

   DE MAAT: hooguit `MAX` leden in een keer. Wie er niet in past wordt genoemd en niet
   verzwegen: de PR-kamer in haar uitslag, een draaiboek in de telling en in de uitkomst.

   Dit bestand bezit `nieuwsbrieven`: per zaak de laatste brief, met een aantal en nooit wie
   (../kleinaantal.js). Lezen schept niets. */
'use strict';
const { eigenVeld } = require('../util');
const klein = require('../kleinaantal');
const klok = require('../../lib/klok');

const MAX = 5000;
const UUR = 3600000, DAG = 24 * UUR, REM = 7 * DAG;

module.exports = ({ db, save }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/nieuwsbrief', bezit: { nieuwsbrieven: 'kaart' } });
  const vorige = (code) => eigenVeld(eigen.kijk('nieuwsbrieven'), code) || null;

  /* Waarom er nu geen brief weg mag, of null als het mag. */
  function rem(code) {
    const v = vorige(code), rest = v ? Date.parse(v.at) + REM - klok.nu() : 0;
    if (!(rest > 0)) return null;
    return { status: 429, error: 'Hoogstens 1 nieuwsbrief per 7 dagen: zo blijft de brief welkom. De volgende kan over ' +
      (rest > DAG ? Math.ceil(rest / DAG) + ' dagen.' : Math.ceil(rest / UUR) + ' uur.') };
  }

  /* Er is een brief weg: vanaf nu loopt de rem, voor beide wegen. */
  function verstuurd(code, { onderwerp, aantal, door }) {
    eigen.bak('nieuwsbrieven')[String(code)] = { onderwerp, at: klok.datum().toISOString(), verstuurd: klein.getal(aantal), door };
    save();
  }

  /* Zoals de PR-kamer hem toont. */
  function stand(code) {
    const v = vorige(code);
    return { laatste: v && { ...v, verstuurd: klein.getal(v.verstuurd), tekst: klein.woorden(v.verstuurd, 'keer bezorgd') }, magWeer: !rem(code) };
  }

  return { rem, verstuurd, stand };
};

module.exports.MAX = MAX;
