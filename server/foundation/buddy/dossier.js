'use strict';
const { AI_KINDS } = require('./coachdata');
// Vaste projectie van eigen opgaven. Geen interpretatie, profiel of opslag.
function dossier(body) {
  const keys = ['code', 'token', 'kind', 'opdracht', 'waarnemingen', 'vragen', 'eigenStap'];
  const regel = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 300 &&
    !/[\x00-\x1f\x7f\u2028\u2029]/.test(s);
  const lijst = (a, min) => Array.isArray(a) && a.length >= min && a.length <= 10 && a.every(regel);
  if (!body || Object.keys(body).some(k => !keys.includes(k)) || body.opdracht !== 'gespreksdossier' ||
      !AI_KINDS.includes(body.kind) || !lijst(body.waarnemingen, 1) || !lijst(body.vragen, 0) ||
      !(body.eigenStap === '' || regel(body.eigenStap))) {
    return { error: 'Gebruik uitsluitend de dossieropdracht: 1 tot 10 eigen waarnemingen, 0 tot 10 vragen en een optionele eigen stap; maximaal 300 tekens per regel. Geen vrije coachvraag of extra velden.' };
  }
  const waarnemingen = body.waarnemingen.map(s => s.trim()), vragen = body.vragen.map(s => s.trim());
  const eigenStap = body.eigenStap.trim();
  const controles = { waarnemingen: waarnemingen.length, vragen: vragen.length, eigenStapIngevuld: !!eigenStap };
  const grens = 'Eigen opgaven, niet geverifieerd. Alleen ordening en veldcontrole; geen analyse, diagnose, advies, urgentiebeoordeling of besluit. Persoonlijke beoordeling blijft bij een bevoegde mens. Niet automatisch opgeslagen of gedeeld.';
  const regels = (titel, a) => [titel].concat(a.length ? a.map((s, i) => (i + 1) + '. ' + s) : ['Niet ingevuld.']);
  return { ok: true, ai: false, handmatig: false, automatisch: true, modus: 'afgebakend',
    persoonlijkAntwoord: false, bewaarAlsCoachbeurt: false, bron: 'foundation-gespreksdossier-v1',
    kind: body.kind, waarnemingen, vragen, eigenStap, controles, grens,
    text: ['Gespreksdossier · automatisch zonder AI', grens,
      ...regels('Eigen waarnemingen', waarnemingen), ...regels('Eigen vragen', vragen),
      'Zelf gekozen stap', eigenStap || 'Niet ingevuld.',
      'Veldcontrole: ' + controles.waarnemingen + ' waarnemingen; ' + controles.vragen + ' vragen; eigen stap ' + (eigenStap ? 'ingevuld.' : 'niet ingevuld.')].join('\n') };
}
module.exports = { dossier };
