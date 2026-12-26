/* ============================================================================
   HET LOKALE MODEL BIJ DE AFDELINGEN (MARKETING.md par. 6.6b, besluit van de
   eigenaar op 20 december 2026).

   Finance, Support, Pipeline, Delivery en Outreach leggen een vaste opzet op de
   balie, zoals ze dat altijd deden. Daarna mag de eigen modelserver die NIEUWE
   voorstellen herschrijven (./schrijver.js). Het besluit, letterlijk:
   - alleen lokaal en op codenaam: het model krijgt de opzet zoals de afdeling
     hem maakte (codenamen, bedragen, nummers), nooit een echte naam uit de kluis;
   - van de klant alleen het ene bericht waarop geantwoord wordt (een gastchat,
     een postdraad of een ticket), niet de geschiedenis, en het wordt nergens
     bewaard;
   - elk getal uit de opzet moet blijven staan, en er komt geen nieuw bij. Een
     herinnering houdt dus haar bedrag, nummer en vervaldatum.
   Op 21 december 2026 besloot de eigenaar dat het antwoord op een Salon-reactie
   (Comment & DM, ./studio.js) onder dezelfde regels valt: het model ziet de ene
   reactie (op codenaam) waarop de zaak antwoordt, en de eigen post van de zaak
   waaronder die staat (anders weet het niet waarop het antwoordt), maar geen
   andere reacties.

   ALLEEN PROZA. Een afboeking en een factuurvoorstel zijn boekhouding, geen
   tekst aan een klant; die blijven zoals de afdeling ze maakte.

   EEN AANPASSING, ZICHTBAAR. De herschreven tekst gaat de balie op als een
   aanpassing "door lokaal model" (balie.beslis 'aanpassen'): het journaal toont
   wie hem veranderde, de huisregels worden opnieuw getoetst, en de manager keurt
   goed, past aan of wijst af zoals altijd. Er gaat niets de deur uit.

   ZONDER MODEL BLIJFT HET ZOALS HET WAS. Is er geen model, of staat de AI-vrije
   stand aan, dan geeft `na` de functie van de afdeling ongewijzigd en synchroon
   terug. Met een model geeft hij een belofte, met in het antwoord `model`:
   hoeveel voorstellen herschreven werden en waarom de rest de opzet hield. */
'use strict';

const PROZA = new Set(['herinnering', 'antwoord', 'opvolging', 'kickoff', 'update', 'opener', 'reactie']);
const DOOR = 'lokaal model';
/* Een gastvraag op de balie bundelt tot drie berichten, elk op een regel
   (opzet/kanalentoegang-afdelingen.js); het model krijgt alleen de laatste. */
const laatste = (vraag) => (vraag ? String(vraag).split('\n').map((r) => r.trim()).filter(Boolean).pop() || null : null);
/* Een Salon-reactie op de balie draagt haar tekst in `omschrijving`, met bij
   spoed de vlag ervoor ("Spoed (allergie): ..."); het model krijgt de tekst. */
const reactie = (r) => (r && r.omschrijving ? String(r.omschrijving).replace(/^Spoed \([^)]*\):\s*/, '') || null : null);

module.exports = ({ balie, dossier, schrijver, actief }) => {
  const ids = (code) => new Set((balie.lijst(code).voorstellen || []).map((v) => v.id));

  async function herschrijfNieuwe(code, voor, opties) {
    const postVan = (opties && typeof opties.post === 'function') ? opties.post : () => null;
    const nieuw = (balie.lijst(code).voorstellen || [])
      .filter((v) => !voor.has(v.id) && v.status === 'wacht' && !v.geblokkeerd && PROZA.has(v.soort));
    const d = dossier.huidig(code);
    const uit = { herschreven: 0, opzet: 0, redenen: [] };
    for (const eerder of nieuw) {
      const v = (balie.lijst(code).voorstellen || []).find(x => x.id === eerder.id && x.status === 'wacht' && !x.geblokkeerd);
      if (!v) { uit.opzet++; continue; }
      const s = await schrijver.herschrijf({ agent: v.soort, soort: v.soort, dossier: d, opzet: v.concept,
        klant: laatste(v.gastlijn && v.gastlijn.vraag) || reactie(v.reactie),
        post: v.reactie ? postVan(code, String(v.reactie.id || '').split(':')[0]) : null, behoud: true });
      const r = s.werkwijze === 'lokaal model' ? balie.beslis(code, { id: v.id, actie: 'aanpassen', gezienConcept: v.concept, concept: s.concept }, DOOR) : null;
      if (r && r.ok) uit.herschreven++;
      else {
        uit.opzet++;
        const reden = (r && r.error) || s.reden;
        if (reden && !uit.redenen.includes(reden)) uit.redenen.push(reden);
      }
    }
    return uit;
  }

  /* Wikkel een functie van een afdeling: eerst haar eigen werk, dan het model. */
  function na(fn, opties) {
    return (code, ...rest) => {
      if (!actief()) return fn(code, ...rest);
      const voor = ids(code);
      const r = fn(code, ...rest);
      if (!r || r.error) return r;
      return herschrijfNieuwe(code, voor, opties).then((model) => ({ ...r, model }));
    };
  }

  return { na, PROZA, DOOR };
};
