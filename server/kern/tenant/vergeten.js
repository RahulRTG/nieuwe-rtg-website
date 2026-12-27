/* Vergeten, het deel van Werk OS: WIE ZIJN GEGEVENS LAAT VERWIJDEREN, GAAT UIT ELKE WERKRUIMTE.
   Gevraagd door kern/vergeten/eigenladen.js.

   Een lidmaatschap droeg de sleutel van zijn RTG-account, zijn codenaam en zijn echte naam
   naast elkaar, ook van iemand die alleen op de wachtlijst stond. Precies die drie bij elkaar
   mogen er na "verwijder mijn gegevens" nergens meer zijn.

   WEG GAAN de koppeling met RTG (sleutel, codenaam en het moment), elke open sessie en de
   toegang. Wie nooit is toegelaten deed hier nog niets: van hem blijft er geen regel over.

   WAT BLIJFT is de naam waaronder hij hier werkte, en zijn werk. Dat is het dossier van de
   organisatie, dat RTG in haar opdracht bewaart (de privacyverklaring zegt dat bij het
   personeel): zij moet kunnen zien wie nog een laptop heeft en wie een contract tekende. Wie
   daar ook weg wil, vraagt het de organisatie.

   ELKE WERKRUIMTE, ook een zonder contract en ook de kopie van een herstelproef: allemaal staan
   ze in dezelfde kaart (./opslag.js). Het Loop-logboek van een werkruimte (`loopProtocol`)
   houdt de kale sleutel bij wat hij daar meldde: dat is een zegelketen, waar geen regel uit kan. */
'use strict';

const { sluit } = require('../../bedrijf/sleutels');
const { datum } = require('../../lib/klok');
const { schrijf } = require('./journaal');

const REDEN = 'Het RTG-account achter dit lidmaatschap bestaat niet meer.';

/* Toegelaten was wie werkt of gewerkt heeft. Een oude rij heeft geen `toegelatenAt`; een rol
   zegt dan hetzelfde. */
const ooitBinnen = (l) => !!l.toegelatenAt || !['wacht', 'afgewezen'].includes(l.status) || (l.rollen || []).length > 0;

module.exports = ({ db }) => {
  const opslag = require('./opslag')({ db });

  return function vergeet(key) {
    if (!key) return 0;
    const nu = datum().toISOString();
    let geraakt = 0;
    for (const w of Object.values(opslag.werkruimtesKijk())) {
      for (const [id, l] of Object.entries((w && w.leden) || {})) {
        if (!l || l.rtgKey !== key) continue;
        geraakt++;
        if (!ooitBinnen(l)) { delete w.leden[id]; continue; }
        sluit(l);
        l.rtgKey = null; l.rtgCodenaam = null; l.gekoppeldAt = null;
        if (l.status !== 'actief') continue;   // wie al weg was houdt zijn eigen reden en datum
        l.status = 'uit dienst'; l.uitReden = REDEN; l.uitAt = nu; l.laatsteDag = nu.slice(0, 10);
        schrijf(w, 'RTG', 'lid-account-weg', l.id, REDEN);
      }
    }
    return geraakt;
  };
};
