/* ============================================================================
   DE REPURPOSER (MARKETING.md par. 4, stap 6).

   Eén goedgekeurd stuk wordt voorstellen voor de ANDERE uitgangen van het
   merkdossier: een Salon-post wordt een pagina-update en een RTMAIL-concept,
   een mail wordt een post, enzovoort. Voor `extern` komen er twee varianten om
   zelf te plaatsen, een korte (tot 280 tekens) en een lang bijschrift (tot 2200
   tekens). Welke van de twee staat bij het voorstel en niet in de tekst: wie hem
   kopieert, krijgt alleen wat er geplaatst wordt. Er is geen koppeling met een
   extern platform (besluit 3.1).

   ALLEEN MARKETING IS TE HERGEBRUIKEN (`HERBRUIKBAAR`): een post, een mail, een
   pagina of een aanbieding. Een factuur, een antwoord aan een gast of de
   trefwoorden van de site zijn dat niet, ook niet als een nieuwe afdeling ze
   straks anders noemt.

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
   het antwoord zegt welke uitgangen zijn overgeslagen en waarom.

   WAT NIET PAST WORDT INGEKORT, EN DAT STAAT ERBIJ. De maat is die van de uitgang
   en niet een eigen getal: een stuk dat in een mail past, gaat er helemaal in. Is
   het te lang, dan stopt de tekst na een heel woord met een beletselteken, en zegt
   `letOp` in het antwoord bij welk voorstel dat zo is.

   ALLES OF NIETS. Eerst staat vast wat het wordt, dan of dat op de balie past. Past
   het niet, dan komt er geen een: een uitgang die half gevuld is, geldt als gedaan. */
'use strict';
const { LENGTE: PAST, REGEL } = require('./uitgangregels');
const { GRENZEN } = require('./vorm');
const { isVragenpagina } = require('./balie-bron');

const HERBRUIKBAAR = Object.freeze(['post', 'mail', 'pagina', 'aanbieding']);
const magHergebruikt = (v) => v.status === 'goedgekeurd' && !v.afgeleidVan && HERBRUIKBAAR.includes(v.soort) && !isVragenpagina(v);
/* Waarheen dit stuk NU nog kan: de uitgangen uit het merkdossier, zonder zijn eigen en
   zonder die waar al een afgeleid voorstel voor ligt. Leeg is: geen knop op het scherm. */
function doelenVan(v, rij, d) {
  if (!d || !magHergebruikt(v)) return [];
  const al = new Set(rij.filter((x) => x.afgeleidVan === v.id && x.status !== 'afgewezen').map((x) => x.uitgang));
  return d.uitgangen.filter((u) => u !== v.uitgang && !al.has(u));
}
/* Welke soort voorstel bij welke uitgang hoort. */
const SOORT_VAN = Object.freeze({ salon: 'post', website: 'pagina', rtmail: 'mail', extern: 'post' });
const AGENT_VAN = Object.freeze({ salon: 'post', website: 'pagina', rtmail: 'mail', extern: 'post' });

const EXTERN_FORMATEN = Object.freeze([
  Object.freeze({ id: 'kort', naam: 'kort bericht', max: 280 }),
  Object.freeze({ id: 'bijschrift', naam: 'lang bijschrift', max: 2200 })
]);

/* Haalt onderwerp en kern uit een concept in een van de drie opzetten van
   ./agents.js (post, mail, pagina). Een groet- of slotregel van een mail
   valt weg; wat overblijft is de boodschap zelf, helemaal. */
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
  const samen = (r) => r.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  let kern = samen(rest);
  /* Een stuk van één regel ("Nieuw wintermenu: zeven gangen") is zelf de kern;
     het onderwerp is dan wat vóór de eerste dubbele punt of punt staat. Een eerste
     regel die geen uitgang als onderwerp of kop aanneemt, is ook tekst: een post van
     een alinea heeft geen kop. */
  if (onderwerp && (!kern || onderwerp.length > REGEL)) {
    kern = samen([onderwerp, ...rest]);
    onderwerp = inkortenTot(onderwerp.split(/[:.!?]/).find((x) => x.trim()) || onderwerp, 60);
  }
  return { onderwerp, kern };
}

/* Inkorten op een woordgrens (een spatie of een nieuwe regel), met een beletselteken
   als er iets af ging. */
function inkortenTot(tekst, max) {
  const t = String(tekst || '').trim();
  if (t.length <= max) return t;
  const stuk = t.slice(0, max - 1);
  const grens = stuk.search(/\s\S*$/);
  return (grens > max / 2 ? stuk.slice(0, grens) : stuk).replace(/[\s,.;:]+$/, '') + '…';
}
const INGEKORT = 'ingekort, want het stuk is langer dan daar past';

module.exports = ({ dossier, balie, agents }) => {
  /* Wat het stuk in een uitgang wordt: per voorstel de tekst, hoe het heet, en wat de
     manager moet weten voordat hij goedkeurt. Van een mail blijven groet en slot staan. */
  function vormenVoor(u, vorm, { onderwerp, kern }) {
    if (u === 'extern') {
      const heel = onderwerp + '\n\n' + kern;
      return EXTERN_FORMATEN.map((f) => ({ formaat: f.naam + ', tot ' + f.max + ' tekens', tekst: inkortenTot(heel, f.max), reden: heel.length > f.max ? INGEKORT : '' }));
    }
    const opzet = (k) => agents.opzet(AGENT_VAN[u], vorm, { onderwerp, kern: k, oproep: '' });
    const ruimte = (PAST[u] || GRENZEN.concept) - opzet('').length;
    return [{ formaat: null, tekst: opzet(inkortenTot(kern, ruimte)), reden: kern.length > ruimte ? INGEKORT : '' }];
  }

  function hergebruik(code, body, door) {
    const b = body || {};
    const { voorstellen: rij, open } = balie.lijst(code);
    const bron = rij.find((v) => v.id === String(b.id || ''));
    if (!bron) return { error: 'Voorstel niet gevonden.', status: 404 };
    if (bron.status !== 'goedgekeurd') return { error: 'Alleen een goedgekeurd stuk kan worden hergebruikt.', status: 409 };
    /* Een afgeleid stuk opnieuw hergebruiken zou het origineel terug naar zijn eigen uitgang brengen. */
    if (bron.afgeleidVan) return { error: 'Dit stuk is zelf al afgeleid; hergebruik het origineel.', status: 409 };
    /* Veelgestelde vragen zijn woorden van gasten (./support.js); die gaan niet ook nog naar een post of een mail. */
    if (isVragenpagina(bron)) return { error: 'Deze pagina is gemaakt uit vragen van gasten en wordt niet hergebruikt als marketing.', status: 409 };
    /* Een herinnering gaat over een factuur van een klant en trefwoorden zijn geen verhaal; dat is geen marketing. */
    if (!magHergebruikt(bron)) return { error: 'Alleen een post, een mail of een stuk van de site wordt hergebruikt als marketing.', status: 409 };
    const d = dossier.huidig(code);
    if (!d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };

    const gevraagd = Array.isArray(b.uitgangen) ? b.uitgangen.map(String) : null;
    const doelen = d.uitgangen.filter((u) => u !== bron.uitgang && (!gevraagd || gevraagd.includes(u)));
    if (!doelen.length) return { error: 'Er is geen andere uitgang in het merkdossier om dit stuk naartoe te brengen.', status: 400 };

    const { onderwerp, kern } = ontleedConcept(bron.concept);
    if (!onderwerp || !kern) return { error: 'Dit stuk heeft geen onderwerp en kern die te hergebruiken zijn.', status: 400 };
    const vorm = d.voice && d.voice.aanspreekvorm;

    const kan = doelenVan(bron, rij, d);
    const overgeslagen = doelen.filter((u) => !kan.includes(u)).map((u) => ({ uitgang: u, reden: 'er ligt al een afgeleid voorstel voor deze uitgang' }));
    const klaar = doelen.filter((u) => kan.includes(u)).flatMap((u) => vormenVoor(u, vorm, { onderwerp, kern }).map((c) => ({ ...c, uitgang: u })));
    const n = klaar.length, plek = Math.max(0, GRENZEN.open - open);
    if (n > plek) {
      return { error: (n === 1 ? 'Dit wordt 1 voorstel' : 'Dit worden ' + n + ' voorstellen') + ' en op de balie is ' + (plek ? 'nog plaats voor ' + plek : 'geen plaats meer') +
        '. Er is niets gemaakt. Handel eerst open voorstellen af.', status: 409 };
    }
    const gemaakt = [];
    for (const c of klaar) {
      const r = balie.voorstel(code, { soort: SOORT_VAN[c.uitgang], uitgang: c.uitgang, concept: c.tekst, agent: 'Repurposer' }, door, { afgeleidVan: bron.id, formaat: c.formaat });
      if (r.error) return r;
      gemaakt.push(r.voorstel);
    }
    const letOp = klaar.filter((c) => c.reden).map(({ uitgang, formaat, reden }) => ({ uitgang, formaat, reden }));
    return {
      ok: true, voorstellen: gemaakt, overgeslagen, letOp, werkwijze: 'opzet',
      uitleg: 'Opgebouwd uit het goedgekeurde stuk, zonder model. Elk voorstel ligt apart op de balie; beeld voor een extern platform levert u zelf.'
    };
  }

  return { hergebruik, EXTERN_FORMATEN };
};
module.exports.ontleedConcept = ontleedConcept;
module.exports.inkortenTot = inkortenTot;
module.exports.doelenVan = doelenVan;
