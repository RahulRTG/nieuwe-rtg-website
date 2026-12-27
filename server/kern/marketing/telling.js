/* WAT EEN AFDELING DEED, MET DE ECHTE REDEN (MARKETING.md par. 1.2).

   Een knop als "Herinneringen voorstellen" legt voorstellen op de balie en slaat over
   wat daar niet (nog eens) hoort. Tot 22 december 2026 gaf een afdeling alleen een
   getal terug en bedacht het scherm de reden erbij ("omdat er al een antwoord
   wacht"), ook als de grens van twintig was bereikt of de balie zelf weigerde. Nu
   telt de afdeling per reden en staat de zin klaar in `waarom`.

   Er komen er hooguit PER_KEER tegelijk bij: een wachtrij die een mens moet lezen
   is na honderd voorstellen geen wachtrij meer. */
'use strict';

const PER_KEER = 20;
const VOL = 'er hooguit ' + PER_KEER + ' per keer bij komen (behandel deze en klik dan nog eens)';
/* Voor een mail, ticket of klus waarvan het voorstel op verzoek is gewist (./balie-vergeten.js
   `isGewist`). De zin zegt dat niet: achter dat nummer staat in de lijsten van de zaak soms nog
   een naam, en dan las zij alsnog wie er wegging. */
const EERDER = 'het al eerder is afgehandeld';

module.exports = () => {
  const redenen = new Map();
  let gemaakt = 0, overgeslagen = 0;
  const over = (reden) => { overgeslagen++; redenen.set(reden, (redenen.get(reden) || 0) + 1); return false; };

  /* `reden` past na "omdat"; leeg is: dit hoort op de balie. `maak` legt het voorstel
     er neer en geeft terug wat de balie zei. */
  function leg(reden, maak) {
    if (reden) return over(reden);
    if (gemaakt >= PER_KEER) return over(VOL);
    const r = maak();
    if (!r || r.error) return over('de balie hem niet aannam: ' + String((r && r.error) || 'onbekende fout').replace(/\.$/, ''));
    gemaakt++;
    return true;
  }

  function uit() {
    const t = { gemaakt, overgeslagen };
    if (!overgeslagen) return t;
    const rij = [...redenen.entries()];
    t.waarom = overgeslagen + ' overgeslagen' + (rij.length === 1 ? ' omdat ' + rij[0][0]
      : ': ' + rij.map(([reden, n]) => n + ' omdat ' + reden).join('; ')) + '.';
    return t;
  }

  return { leg, uit };
};
Object.assign(module.exports, { PER_KEER, EERDER });
