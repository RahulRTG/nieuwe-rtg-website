/* WAT EEN AFDELING DEED, MET DE ECHTE REDEN (MARKETING.md par. 1.2).

   Een knop als "Herinneringen voorstellen" legt voorstellen op de balie en slaat over
   wat daar niet (nog eens) hoort. Tot 22 december 2026 gaf een afdeling alleen een
   getal terug en bedacht het scherm de reden erbij ("omdat er al een antwoord
   wacht"), ook als de grens van twintig was bereikt of de balie zelf weigerde. Nu
   telt de afdeling per reden en staat de zin klaar in `waarom`.

   Er komen er hooguit PER_KEER tegelijk bij: een wachtrij die een mens moet lezen
   is na honderd voorstellen geen wachtrij meer. De rest volgt bij de volgende klik,
   en dan in een volgorde waarin iedereen aan de beurt komt (`nieuwEerst`). */
'use strict';

const PER_KEER = 20;
const VOL = 'er hooguit ' + PER_KEER + ' per keer bij komen (behandel deze en klik dan nog eens)';
/* Voor een mail, ticket of klus waarvan het voorstel op verzoek is gewist (./balie-vergeten.js
   `isGewist`). De zin zegt dat niet: achter dat nummer staat in de lijsten van de zaak soms nog
   een naam, en dan las zij alsnog wie er wegging. */
const EERDER = 'het al eerder is afgehandeld';

module.exports = () => {
  const redenen = new Map();
  let gemaakt = 0, overgeslagen = 0, bijgewerkt = 0, metSpoed = 0;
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

  /* Een voorstel dat al wachtte en de nieuwe vraag kreeg (./balie-vraag.js). Het lag er al
     en telt dus niet als nieuw; de zin zegt het wel, want de tekst is van voor die vraag. */
  function bij(spoed) {
    bijgewerkt++;
    if (spoed) metSpoed++;
  }
  const bijZin = () => (bijgewerkt === 1 ? '1 voorstel dat al wachtte kreeg de nieuwe vraag erbij' + (metSpoed ? ', met spoed' : '') + '; lees de tekst na voordat u goedkeurt.'
    : bijgewerkt + ' voorstellen die al wachtten kregen de nieuwe vraag erbij' + (metSpoed ? ', waarvan ' + metSpoed + ' met spoed' : '') + '; lees de teksten na voordat u goedkeurt.');

  function uit() {
    const rij = [...redenen.entries()];
    const overZin = overgeslagen && overgeslagen + ' overgeslagen' + (rij.length === 1 ? ' omdat ' + rij[0][0]
      : ': ' + rij.map(([reden, n]) => n + ' omdat ' + reden).join('; ')) + '.';
    const waarom = [bijgewerkt && bijZin(), overZin].filter(Boolean).join(' ');
    return { gemaakt, overgeslagen, ...(bijgewerkt ? { bijgewerkt } : {}), ...(waarom ? { waarom } : {}) };
  }

  return { leg, bij, uit };
};

/* WIE IS ER AAN DE BEURT. Wat is afgewezen mag terugkomen, maar niet voor zijn beurt. Tot
   27 december 2026 kreeg wie twintig voorstellen afwees bij de volgende klik dezelfde
   twintig terug, en kwam nummer 21 nooit op de balie. Nu gaat achteraan wat bij het laatste
   voorstel is afgewezen, het oudste voorstel eerst. Er valt niets af.
   `voorstellen` heeft de nieuwste voorop (./balie.js lijst). `van` zegt waar een voorstel
   over gaat, of niets als het niet meetelt; `id` doet dat voor een regel uit `rij`. */
function nieuwEerst(rij, voorstellen, van, id = (x) => x.id) {
  const beurt = new Map();
  voorstellen.forEach((v, i) => {
    const waarover = van(v);
    if (waarover && !beurt.has(waarover)) beurt.set(waarover, v.status === 'afgewezen' ? voorstellen.length - i : 0);
  });
  const rang = (x) => beurt.get(id(x)) || 0;
  return rij.slice().sort((a, b) => rang(a) - rang(b));
}
Object.assign(module.exports, { PER_KEER, EERDER, nieuwEerst });
