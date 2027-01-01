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

   EERST VAST, DAN HET MODEL. Een model denkt seconden na, en op de balie gaat het werk
   door. Daarom staan alle nieuwe voorstellen vast, met hun opzet, voordat het model aan
   het eerste begint, en komt elke herschreven tekst er in een eigen korte handeling bij
   (./balie-plek.js). Die gaat over de versie die het model kreeg: paste iemand het
   voorstel intussen aan, of besliste hij al, dan blijft het model er van af. De versie
   wordt van ALLE voorstellen vooraf onthouden; las hij haar pas na het nadenken, dan
   klopte zij altijd en schreef hij over de tekst van een mens heen.

   ZONDER MODEL BLIJFT HET ZOALS HET WAS. Is er geen model, of staat de AI-vrije
   stand aan, dan geeft `na` de functie van de afdeling ongewijzigd en synchroon
   terug. Met een model geeft hij een belofte, met in het antwoord `model`:
   hoeveel voorstellen herschreven werden, hoeveel er van een mens bleven, en
   waarom de rest de opzet hield. */
'use strict';
const { metBroncontrole, bevoegdheidswacht } = require('../../ai-context');
const { LENGTE } = require('./uitgangregels');

const PROZA = new Set(['herinnering', 'antwoord', 'opvolging', 'kickoff', 'update', 'opener', 'reactie']);
const DOOR = 'lokaal model';
/* Een gastchat op de balie bundelt tot drie berichten, elk op EEN regel
   (opzet/kanalentoegang-afdelingen.js); het model krijgt alleen het laatste. Een mail
   of ticket is zelf een bericht van meer regels: daar is de laatste regel een groet. */
const laatste = (g, uitgang) => (!g || !g.vraag ? null : uitgang !== 'gastchat' ? String(g.vraag)
  : String(g.vraag).split('\n').map((r) => r.trim()).filter(Boolean).pop() || null);
/* Een Salon-reactie op de balie draagt haar tekst in `omschrijving`, met bij
   spoed de vlag ervoor ("Spoed (allergie): ..."); het model krijgt de tekst. */
const reactie = (r) => (r && r.omschrijving ? String(r.omschrijving).replace(/^Spoed \([^)]*\):\s*/, '') || null : null);

module.exports = ({ balie, dossier, schrijver, actief, inSlot }) => {
  const vast = inSlot || (async (werk) => werk());
  const rij = (code) => balie.lijst(code).voorstellen || [];
  const versie = (v) => v.versie || 1;

  /* Het werk van de afdeling, en welke tekstvoorstellen daar nieuw bij kwamen. */
  function eerst(code, doe) {
    const voor = new Set(rij(code).map((v) => v.id));
    const r = doe();
    const nieuw = !r || r.error ? [] : rij(code)
      .filter((v) => !voor.has(v.id) && v.status === 'wacht' && PROZA.has(v.soort))
      .map((v) => ({ ...v, versie: versie(v) }));
    return { r, nieuw, bron: dossier.huidig(code) };
  }

  async function herschrijfNieuwe(code, nieuw, opties, d) {
    const postVan = (opties && typeof opties.post === 'function') ? opties.post : () => null;
    if (!nieuw.length) return { herschreven: 0, gelaten: 0, opzet: 0, redenen: [] };
    return metBroncontrole(dossier.bewaak(code, d), async () => {
      const bevoegd = bevoegdheidswacht(); bevoegd();
      const uit = { herschreven: 0, gelaten: 0, opzet: 0, redenen: [] };
      for (const v of nieuw) {
        bevoegd();
        const nu = rij(code).find((x) => x.id === v.id);
        if (!nu || nu.status !== 'wacht' || versie(nu) !== v.versie) { uit.gelaten++; continue; }
        const s = await schrijver.herschrijf({ agent: v.soort, soort: v.soort, dossier: d, opzet: v.concept,
          klant: laatste(v.gastlijn, v.uitgang) || reactie(v.reactie), max: LENGTE[v.uitgang],
          post: v.reactie ? postVan(code, String(v.reactie.id || '').split(':')[0]) : null, behoud: true });
        bevoegd();
        const r = await vast(() => {
          bevoegd();
          return s.werkwijze === 'lokaal model'
            ? balie.beslis(code, { id: v.id, actie: 'aanpassen', concept: s.concept, versie: v.versie }, DOOR, { model: true }) : null;
        });
        if (r && r.ok) uit.herschreven++;
        else if (r && r.status === 409) uit.gelaten++;
        else {
          uit.opzet++;
          const reden = r ? r.error : s.reden;
          if (reden && !uit.redenen.includes(reden)) uit.redenen.push(reden);
        }
      }
      return uit;
    });
  }

  /* Wikkel een functie van een afdeling: eerst haar eigen werk, dan het model. */
  function na(fn, opties) {
    return (code, ...rest) => {
      if (!actief()) return fn(code, ...rest);
      return vast(() => eerst(code, () => fn(code, ...rest))).then(({ r, nieuw, bron }) => (!r || r.error ? r
        : herschrijfNieuwe(code, nieuw, opties, bron).then((model) => ({ ...r, model }))));
    };
  }

  return { na, PROZA, DOOR };
};
