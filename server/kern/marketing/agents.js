/* ============================================================================
   DE EERSTE DRIE AGENTS VAN HET MARKETINGTEAM (MARKETING.md par. 4, stap 3).

   Post Writer, Email Writer en Page Updater. Een agent is hier geen app maar
   een voorstelmaker: hij bouwt een opzet uit het merkdossier en legt die op de
   balie. Daar keurt de manager goed, past aan of wijst af; niets gaat vanzelf
   de deur uit (MARKETING.md par. 2).

   EERST EEN OPZET, DAN MISSCHIEN EEN MODEL. Deze agents bouwen een vaste opzet:
   de aanspreekvorm uit het dossier, het onderwerp, de kern en de oproep die de
   manager meegeeft. Is er een eigen modelserver, dan herschrijft ./schrijver.js
   die opzet in de stem van het dossier (aangereikt als `schrijver`, geen
   require naar de AI-laag). Het antwoord zegt altijd welke het werd met
   `werkwijze: 'opzet'` of `'lokaal model'`, en bij een opzet waarom, zodat geen
   scherm een opzet als modeltekst toont (server/lib/ai-vrij.js).

   De uitgang moet bij de agent passen (een mail gaat niet naar de website) en
   in het dossier staan; dat laatste bewaakt de balie zelf. */
'use strict';
const { metBroncontrole, bevoegdheidswacht } = require('../../ai-context');
const { LENGTE: PAST, teLang } = require('./uitgangregels');

const AGENTS = {
  post: { naam: 'Post Writer', soort: 'post', uitgangen: ['salon', 'extern'] },
  mail: { naam: 'Email Writer', soort: 'mail', uitgangen: ['rtmail'] },
  pagina: { naam: 'Page Updater', soort: 'pagina', uitgangen: ['website'] }
};

const LENGTE = { onderwerp: 120, kern: 1500, oproep: 200 };

const AANHEF = {
  je: { groet: 'Hoi,', slot: 'Tot snel,' },
  u: { groet: 'Beste gast,', slot: 'Met vriendelijke groet,' }
};

function opzet(agent, vorm, delen) {
  const { onderwerp, kern, oproep } = delen;
  const staart = oproep ? ['', oproep] : [];
  if (agent === 'mail') {
    const a = AANHEF[vorm] || AANHEF.u;
    return ['Onderwerp: ' + onderwerp, '', a.groet, '', kern, ...staart, '', a.slot].join('\n');
  }
  if (agent === 'pagina') return ['# ' + onderwerp, '', kern, ...staart].join('\n');
  return [onderwerp, '', kern, ...staart].join('\n');
}

module.exports = ({ schoon, dossier, balie, schrijver, inSlot }) => {
  const vast = inSlot || (async werk => werk());
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n));

  async function schrijf(code, body, door) {
    const b = body || {};
    const id = String(b.agent || '');
    const agent = Object.prototype.hasOwnProperty.call(AGENTS, id) ? AGENTS[id] : null;
    if (!agent) return { error: 'Onbekende agent. Kies post, mail of pagina.', status: 400 };
    const uitgang = String(b.uitgang || agent.uitgangen[0]);
    if (!agent.uitgangen.includes(uitgang)) {
      return { error: agent.naam + ' schrijft alleen voor: ' + agent.uitgangen.join(', ') + '.', status: 400 };
    }
    const lang = teLang(b.onderwerp, LENGTE.onderwerp, 'Het onderwerp') || teLang(b.kern, LENGTE.kern, 'De kern van de boodschap') || teLang(b.oproep, LENGTE.oproep, 'De oproep');
    if (lang) return lang;
    const onderwerp = scho(b.onderwerp, LENGTE.onderwerp);
    const kern = scho(b.kern, LENGTE.kern);
    if (!onderwerp || !kern) return { error: 'Geef de agent een onderwerp en de kern van de boodschap.', status: 400 };
    const d = await vast(() => dossier.huidig(code));
    if (!d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };
    return metBroncontrole(dossier.bewaak(code, d), async () => {
      const bevoegd = bevoegdheidswacht(); bevoegd();
      const delen = { onderwerp, kern, oproep: scho(b.oproep, LENGTE.oproep) };
      const basis = opzet(id, d.voice && d.voice.aanspreekvorm, delen);
      const s = schrijver ? await schrijver.herschrijf({ agent: id, soort: agent.soort, dossier: d, delen, opzet: basis, max: PAST[uitgang] })
        : { concept: basis, werkwijze: 'opzet', reden: 'Er is geen lokaal model ingesteld.' };
      bevoegd();
      const r = await vast(() => {
        bevoegd();
        return balie.voorstel(code, { soort: agent.soort, uitgang, concept: s.concept, moment: b.moment, agent: agent.naam }, door, { werkwijze: s.werkwijze });
      });
      if (r.error) return r;
      const uitleg = s.werkwijze === 'lokaal model'
        ? 'Herschreven door het eigen lokale model, in de stem uit uw merkdossier. Kijk namen en feiten na op de balie voordat u goedkeurt.'
        : 'Opgebouwd uit het merkdossier en uw invoer, zonder model. ' + s.reden + ' Vul aan op de balie voordat u goedkeurt.';
      return { ...r, werkwijze: s.werkwijze, uitleg };
    });
  }

  /* De opzet is ook van de Repurposer (./hergebruik.js): één vorm per uitgang. */
  return { schrijf, opzet, AGENTS };
};
