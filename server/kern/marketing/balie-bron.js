/* DE BRON VAN EEN VOORSTEL KAN DICHTGAAN (MARKETING.md par. 6.4).

   Support, Pipeline en Delivery leggen ook voorstellen op de balie over werk uit
   Werk OS: de vraag van een melder, de naam van een klant, de titel van een
   offerte. Dat is een KOPIE van gegevens van die werkruimte. De zaak leest mee
   zolang de werkruimte dat toelaat (bedrijf/zaakketen.js); gaat die keuze uit,
   vertrekt de eigenaar of gaat de werkruimte dicht, dan zwijgt ook de kopie.

   Daarom bij elke lezing van de balie opnieuw de vraag: leest deze werkruimte NU
   mee? Zo niet, dan staat het voorstel er nog wel -- dat de zaak het kreeg en wat
   zij ermee deed is haar eigen administratie -- maar zonder naam, vraag en tekst,
   en afwijzen is het enige dat er nog mee kan. Er is dan niets gewist: gaat de
   werkruimte weer open, dan is het er weer. Wissen gebeurt als de werkruimte zelf
   wordt vernietigd (./balie-vergeten.js `ruimtes`).

   Hetzelfde geldt voor een antwoord uit een RTMAIL-TEAMPOSTVAK. Dat team is van een
   beheerder en niet van de zaak (./teampost.js). Is het ontkoppeld, hangt er een ander
   team, of vertrok zijn eigenaar, dan is die post niet meer voor de zaak en zwijgt ook
   wat er al uit op de balie lag.

   En voor een GASTCHAT: heeft de zaak of de gast geen toegang meer tot dat gesprek
   (`gastOpen(code, sleutel)`), dan zwijgt het voorstel dat eruit kwam.

   Een pagina met veelgestelde vragen (./support.js `helpDocs`) herhaalt woorden uit
   meer dan een voorstel en noemt ze in `uitVoorstellen`. Zwijgt een ervan, of is het
   er niet meer, dan zwijgt de pagina ook: welke zin van wie was, is niet te zien. Een
   pagina van voor 22 december 2026 noemt haar bronnen niet, en zwijgt dus altijd.

   `meelezers(code)` komt van buiten (opzet/kanalentoegang-afdelingen.js
   `werkRuimtes`) en geeft de codes van de werkruimtes die nu meelezen; `gekoppeldTeam(code)`
   is het team dat nu bij de zaak hoort. Een balie zonder die ingangen, of een voorstel
   zonder werkruimte of team erop, toont niets.

   EEN KLEIN AANTAL BLIJFT DICHT (par. 3.3). Een mailing van voor 22 december 2026
   bewaart haar echte aantal nog, in de uitkomst en in `verwijzing.bezorgd`. Hier leest
   de zaak daar "minder dan 5"; aan de opslag verandert niets. */
'use strict';
const { WERKOS_UITGANGEN } = require('./vorm');
const klein = require('../kleinaantal');

const DICHT = 'De Werk OS-werkruimte waar dit uit komt, leest niet meer mee met uw zaak. De naam en de tekst zijn daarom verborgen.';

const TEAM_DICHT = 'Dit komt uit een teampostvak dat niet meer aan uw zaak is gekoppeld. De naam en de tekst zijn daarom verborgen.';

const GAST_DICHT = 'Dit komt uit een gastchat die niet meer voor uw zaak open is. De naam en de tekst zijn daarom verborgen.';

const PAGINA_DICHT = 'Deze pagina is gemaakt voordat RTG bijhield uit welke vragen zij komt. De tekst is daarom verborgen; maak de pagina opnieuw.';
const isVragenpagina = (v) => !!(v.bron && v.bron.agent === 'help-docs');
const zonderBronnen = (v) => isVragenpagina(v) && !Array.isArray(v.uitVoorstellen);

/* De sleutel van een teamdraad noemt haar team: `team:<team>:<draad>` (opzet/kanalentoegang-post.js).
   Liet de afzender zich vergeten, dan is zij leeg, en de tekst ook (./balie-vergeten.js): dan valt er
   niets te verbergen, en zou "niet meer gekoppeld" niet kloppen. */
const teamVan = (v) => (/^team:([^:]+):/.exec(String((v.gastlijn || {}).key || '')) || [])[1] || null;
const gewist = (v) => (v.gastlijn || {}).key === '';

const zonderTekst = (v, waarom) => {
  const n = Object.assign({}, v, { concept: waarom, treffers: [], bronDicht: true });
  if (v.gastlijn) n.gastlijn = Object.assign({}, v.gastlijn, { gast: '', afdeling: '', vraag: '', spoed: [] });
  for (const veld of ['kans', 'project']) if (v[veld]) n[veld] = Object.assign({}, v[veld], { klant: '', omschrijving: '' });
  return n;
};

const zonderKleinGetal = (v) => {
  const w = v.verwijzing, uitkomst = klein.zin(v.uitkomst);
  const telt = !!w && w.bezorgd != null && klein.klein(w.bezorgd);
  if (uitkomst === v.uitkomst && !telt) return v;
  return Object.assign({}, v, { uitkomst }, telt ? { verwijzing: Object.assign({}, w, { bezorgd: null }) } : null);
};

/* Per lezing een kijker op de balie van deze zaak (`rij`): elke vraag wordt hooguit een
   keer gesteld, en alleen als er iets uit Werk OS of uit een team op de balie ligt.
   `dicht` geeft de reden waarom een voorstel zwijgt, of null. */
module.exports = ({ meelezers, gekoppeldTeam, gastOpen }) => (code, rij) => {
  let open = null, gekoppeld;
  const zwijgt = (v) => {
    if (v.uitgang === 'teampost') {
      if (gewist(v)) return null;
      if (gekoppeld === undefined) gekoppeld = (typeof gekoppeldTeam === 'function' && gekoppeldTeam(code)) || null;
      return gekoppeld && teamVan(v) === gekoppeld ? null : TEAM_DICHT;
    }
    if (v.uitgang === 'gastchat') return typeof gastOpen !== 'function' || gewist(v) || gastOpen(code, (v.gastlijn || {}).key) ? null : GAST_DICHT;
    if (!WERKOS_UITGANGEN.includes(v.uitgang)) return null;
    if (!open) open = new Set((typeof meelezers === 'function' && meelezers(code)) || []);
    return open.has(v.werkruimte) ? null : DICHT;
  };
  const dicht = (v) => [zonderBronnen(v) ? PAGINA_DICHT : zwijgt(v), ...(v.uitVoorstellen || []).map((id) => {
    const bron = rij.find((x) => x.id === id);
    return bron ? zwijgt(bron) : DICHT;
  })].find(Boolean) || null;
  return { dicht, zicht: (v) => { const waarom = dicht(v); return zonderKleinGetal(waarom ? zonderTekst(v, waarom) : v); } };
};
Object.assign(module.exports, { DICHT, isVragenpagina, zonderBronnen });
