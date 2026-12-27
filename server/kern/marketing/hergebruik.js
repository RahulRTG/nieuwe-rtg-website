/* ============================================================================
   DE REPURPOSER (MARKETING.md par. 4, stap 6).

   Eén goedgekeurd stuk wordt voorstellen voor de ANDERE uitgangen van het
   merkdossier: een Salon-post wordt een pagina-update en een RTMAIL-concept,
   een mail wordt een post, enzovoort. Voor `extern` komen er twee varianten om
   zelf te plaatsen, een korte (tot 280 tekens) en een lang bijschrift (tot 2200
   tekens). Er is geen koppeling met een extern platform (besluit 3.1).

   NIETS GAAT HIER DE DEUR UIT. De Repurposer legt alleen voorstellen op de
   balie; elk ervan keurt de manager apart goed, past aan of wijst af. De
   huisregels gelden voor elk afgeleid concept opnieuw (./balie.js).

   ZONDER MODEL, net als ./agents.js. Hij haalt onderwerp en kern uit het
   goedgekeurde concept en zet die in de opzet van de nieuwe uitgang. Hij
   verzint niets en maakt geen beeld: beeldverhouding en ondertitels uit par.
   3.1 vragen beeldmateriaal, en dat levert de ondernemer zelf. Het antwoord
   zegt `werkwijze: 'opzet'`.

   EEN STUK WORDT ÉÉN KEER HERGEBRUIKT PER UITGANG. Staat er al een afgeleid
   voorstel voor die uitgang dat niet is afgewezen, dan komt er geen tweede;
   het antwoord zegt welke uitgangen zijn overgeslagen en waarom. */
'use strict';

/* Welke soort voorstel bij welke uitgang hoort. */
const SOORT_VAN = Object.freeze({ salon: 'post', website: 'pagina', rtmail: 'mail', extern: 'post' });
const AGENT_VAN = Object.freeze({ salon: 'post', website: 'pagina', rtmail: 'mail', extern: 'post' });

const EXTERN_FORMATEN = Object.freeze([
  Object.freeze({ id: 'kort', naam: 'kort bericht', max: 280 }),
  Object.freeze({ id: 'bijschrift', naam: 'lang bijschrift', max: 2200 })
]);

const LENGTE = { onderwerp: 120, kern: 1500 };

/* Haalt onderwerp en kern uit een concept in een van de drie opzetten van
   ./agents.js (post, mail, pagina). Een groet- of slotregel van een mail
   valt weg; wat overblijft is de boodschap zelf. */
const GROETEN = ['hoi,', 'beste gast,', 'tot snel,', 'met vriendelijke groet,'];
function ontleedConcept(concept) {
  const regels = String(concept || '').split('\n');
  let onderwerp = '';
  const rest = [];
  for (const r of regels) {
    const t = r.trim();
    if (!onderwerp && t) {
      onderwerp = t.replace(/^onderwerp:\s*/i, '').replace(/^#\s*/, '');
      continue;
    }
    if (GROETEN.includes(t.toLowerCase())) continue;
    if (t === '--') break;
    rest.push(r);
  }
  let kern = rest.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  /* Een stuk van één regel ("Nieuw wintermenu: zeven gangen") is zelf de kern;
     het onderwerp is dan wat vóór de eerste dubbele punt of punt staat. */
  if (!kern && onderwerp) {
    kern = onderwerp;
    onderwerp = inkortenTot(onderwerp.split(/[:.!?]/)[0], 60);
  }
  return { onderwerp: onderwerp.slice(0, LENGTE.onderwerp), kern: kern.slice(0, LENGTE.kern) };
}

/* Inkorten op een woordgrens, met een beletselteken als er iets af ging. */
function inkortenTot(tekst, max) {
  const t = String(tekst || '').trim();
  if (t.length <= max) return t;
  const stuk = t.slice(0, max - 1);
  const grens = stuk.lastIndexOf(' ');
  return (grens > max / 2 ? stuk.slice(0, grens) : stuk).replace(/[\s,.;:]+$/, '') + '…';
}

module.exports = ({ dossier, balie, agents }) => {
  function hergebruik(code, body, door) {
    const b = body || {};
    const rij = balie.lijst(code).voorstellen;
    const bron = rij.find((v) => v.id === String(b.id || ''));
    if (!bron) return { error: 'Voorstel niet gevonden.', status: 404 };
    if (bron.status !== 'goedgekeurd') return { error: 'Alleen een goedgekeurd stuk kan worden hergebruikt.', status: 409 };
    /* Een afgeleid stuk opnieuw hergebruiken zou het origineel terug naar zijn eigen uitgang brengen. */
    if (bron.afgeleidVan) return { error: 'Dit stuk is zelf al afgeleid; hergebruik het origineel.', status: 409 };
    /* Een herinnering of afboeking gaat over een factuur van een klant, niet over het merk. */
    if (bron.factuur || bron.gastlijn || bron.offerte || bron.klus || bron.aanvraag || bron.kans || bron.project || bron.reactie || ['gastchat', 'postvak', 'tickets', 'teampost'].includes(bron.uitgang)) return { error: 'Een finance-, support-, pipeline-, delivery- of outreachvoorstel wordt niet hergebruikt als marketing.', status: 409 };
    const d = dossier.huidig(code);
    if (!d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };

    const gevraagd = Array.isArray(b.uitgangen) ? b.uitgangen.map(String) : null;
    const doelen = d.uitgangen.filter((u) => u !== bron.uitgang && (!gevraagd || gevraagd.includes(u)));
    if (!doelen.length) return { error: 'Er is geen andere uitgang in het merkdossier om dit stuk naartoe te brengen.', status: 400 };

    const { onderwerp, kern } = ontleedConcept(bron.concept);
    if (!onderwerp || !kern) return { error: 'Dit stuk heeft geen onderwerp en kern die te hergebruiken zijn.', status: 400 };
    const vorm = d.voice && d.voice.aanspreekvorm;

    const al = new Set(rij.filter((v) => v.afgeleidVan === bron.id && v.status !== 'afgewezen').map((v) => v.uitgang));
    const gemaakt = [];
    const overgeslagen = [];
    for (const u of doelen) {
      if (al.has(u)) { overgeslagen.push({ uitgang: u, reden: 'er ligt al een afgeleid voorstel voor deze uitgang' }); continue; }
      const concepten = u === 'extern'
        ? EXTERN_FORMATEN.map((f) => ({ formaat: f.id, tekst: 'Formaat: ' + f.naam + ' (tot ' + f.max + ' tekens)\n\n' + inkortenTot(onderwerp + '\n\n' + kern, f.max) }))
        : [{ formaat: null, tekst: agents.opzet(AGENT_VAN[u], vorm, { onderwerp, kern, oproep: '' }) }];
      for (const c of concepten) {
        const r = balie.voorstel(code, { soort: SOORT_VAN[u], uitgang: u, concept: c.tekst, agent: 'Repurposer' }, door, { afgeleidVan: bron.id });
        if (r.error) return r;
        gemaakt.push(r.voorstel);
      }
    }
    return {
      ok: true, voorstellen: gemaakt, overgeslagen, werkwijze: 'opzet',
      uitleg: 'Opgebouwd uit het goedgekeurde stuk, zonder model. Elk voorstel ligt apart op de balie; beeld voor een extern platform levert u zelf.'
    };
  }

  return { hergebruik, EXTERN_FORMATEN };
};
module.exports.ontleedConcept = ontleedConcept;
module.exports.inkortenTot = inkortenTot;
