/* ============================================================================
   DE EERSTE DRIE AGENTS VAN HET MARKETINGTEAM (MARKETING.md par. 4, stap 3).

   Post Writer, Email Writer en Page Updater. Een agent is hier geen app maar
   een voorstelmaker: hij bouwt een opzet uit het merkdossier en legt die op de
   balie. Daar keurt de manager goed, past aan of wijst af; niets gaat vanzelf
   de deur uit (MARKETING.md par. 2).

   ZONDER MODEL, EN DAT STAAT ERBIJ. Deze agents schrijven uit een vaste opzet:
   de aanspreekvorm uit het dossier, het onderwerp, de kern en de oproep die de
   manager meegeeft. Ze verzinnen geen inhoud. Het antwoord zegt dat met
   `werkwijze: 'opzet'`, zodat geen scherm het als een modeltekst kan tonen
   (server/lib/ai-vrij.js: RTG doet niet alsof er automatisch inhoud is
   gemaakt). Een schrijvend model komt later, lokaal-eerst, en dan door
   injectie in deze fabriek en niet door een require naar de AI-laag.

   De uitgang moet bij de agent passen (een mail gaat niet naar de website) en
   in het dossier staan; dat laatste bewaakt de balie zelf. */
'use strict';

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

module.exports = ({ schoon, dossier, balie }) => {
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n));

  function schrijf(code, body, door) {
    const b = body || {};
    const id = String(b.agent || '');
    const agent = Object.prototype.hasOwnProperty.call(AGENTS, id) ? AGENTS[id] : null;
    if (!agent) return { error: 'Onbekende agent. Kies post, mail of pagina.', status: 400 };
    const uitgang = String(b.uitgang || agent.uitgangen[0]);
    if (!agent.uitgangen.includes(uitgang)) {
      return { error: agent.naam + ' schrijft alleen voor: ' + agent.uitgangen.join(', ') + '.', status: 400 };
    }
    const onderwerp = scho(b.onderwerp, LENGTE.onderwerp);
    const kern = scho(b.kern, LENGTE.kern);
    if (!onderwerp || !kern) return { error: 'Geef de agent een onderwerp en de kern van de boodschap.', status: 400 };
    const d = dossier.huidig(code);
    if (!d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };
    const concept = opzet(id, d.voice && d.voice.aanspreekvorm, { onderwerp, kern, oproep: scho(b.oproep, LENGTE.oproep) });
    const r = balie.voorstel(code, { soort: agent.soort, uitgang, concept, moment: b.moment, agent: agent.naam }, door);
    if (r.error) return r;
    return { ...r, werkwijze: 'opzet', uitleg: 'Opgebouwd uit het merkdossier en uw invoer, zonder model. Vul aan op de balie voordat u goedkeurt.' };
  }

  /* De opzet is ook van de Repurposer (./hergebruik.js): één vorm per uitgang. */
  return { schrijf, opzet, AGENTS };
};
