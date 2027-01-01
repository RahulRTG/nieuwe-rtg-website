/* Een ontwikkelvraag, bestaande bronnen. Geen register of tweede oordeel:
   Code Architect blijft eigenaar van context, impact, versheid en herkomst.
   Scherm-eigenaarschap is geen gegevensgezag of uitvoeringsbevoegdheid. */
'use strict';
const A = require('./codearchitect');
const fs = require('node:fs');
const path = require('node:path');
const { testsFor } = require('./proof-envelope');

function dossier(lezer, onderwerp) {
  const context = A.context(lezer, 'code-wijzigen', onderwerp);
  const uit = {
    onderwerp, gevonden: context.gevonden, context,
    grens: 'Alleen bronprojectie; geen uitvoer-, merge- of releasebevoegdheid. Onbekende impact vereist volledige CI.',
    kennisgaten: [], regels: []
  };
  if (!context.gevonden) return { ...uit, reden: context.reden, kandidaten: context.kandidaten || [] };
  const bestanden = context.bestanden || [];
  uit.impact = A.impact(lezer, bestanden);
  uit.uitleg = A.uitleg(lezer, onderwerp);
  const gitBeschikbaar = lezer.bron && fs.existsSync(path.join(lezer.bron, '.git'));
  uit.toetsvindplaatsen = {
    bron: 'scripts/lib/proof-envelope.js#testsFor', graad: 'vermoed',
    kandidaten: gitBeschikbaar ? testsFor(lezer.bron, bestanden, bestanden) : null,
    grens: 'Letterlijke bronverwijzingen en beperkte Git-historie; geen volledige dekking of toestemming om tests over te slaan.'
  };
  uit.kennisgaten.push(gitBeschikbaar
    ? 'Toetsvindplaatsen omvatten alleen getrackte bestanden en begrensde historie; dynamische relaties kunnen ontbreken.'
    : 'Geen lokale Git-bron voor aanvullende toetsvindplaatsen.');
  const bron = naam => lezer.laad(naam);
  function projectie(register, veld, pad, waarde, geldig, graad, toelichting) {
    const r = A.regel(lezer, { veld, waarde: geldig ? waarde : null, register, pad,
      navolgbaar: false, toelichting });
    if (geldig && !bron(register).ontbreekt) r.graad = graad;
    if (!geldig) {
      r.graad = 'onbekend';
      r.reden = r.reden || register + ': benodigde bronstructuur of relatie ontbreekt';
      uit.kennisgaten.push(veld + ': ' + r.reden);
    }
    uit.regels.push(r);
  }
  const rb = bron('ROUTEBRON.json').data;
  const routeRijen = rb && Array.isArray(rb.perRoute) ? rb.perRoute : null;
  const routes = context.soort === 'route' ? [context.id] :
    (routeRijen || []).filter(r => bestanden.includes(r.bestand)).map(r => r.route);
  const routeSet = new Set(routes);
  const paden = new Set(routes.map(r => r.slice(r.indexOf(' ') + 1)));
  const mc = bron('MUTATIECONTRACT.json').data;
  const contractGeldig = !!mc && Array.isArray(mc.rijen) && mc.rijen.every(r => r && typeof r.route === 'string' && typeof r.stand === 'string');
  const contracten = contractGeldig ? mc.rijen.filter(r => routeSet.has(r.route)) : [];
  projectie('MUTATIECONTRACT.json', 'mutatiecontracten', 'rijen', contracten,
    contractGeldig && !!routes.length && !!contracten.length, 'gemeten',
    'Exacte methode en route; de stand per rij is leidend, aanwezigheid is geen gedragsbewijs.');
  uit.kennisgaten.push(...routes.filter(r => !contracten.some(c => c.route === r))
    .map(r => 'Geen mutatiecontract gevonden voor ' + r + '; niet gelijk aan bewezen alleen-lezen.'));
  const sr = bron('SCHERMROUTES.json').data;
  const schermGeldig = !!sr && Array.isArray(sr.perScherm) && sr.perScherm.every(s => s && typeof s.bestand === 'string' &&
    Array.isArray(s.exact) && s.exact.every(p => typeof p === 'string') &&
    Array.isArray(s.voorvoegsels) && s.voorvoegsels.every(p => typeof p === 'string' && p.length > 0));
  const schermen = schermGeldig ? sr.perScherm.filter(s =>
    bestanden.includes(s.bestand) || (s.exact || []).some(p => paden.has(p)) ||
    (s.voorvoegsels || []).some(prefix => [...paden].some(p => p.startsWith(prefix)))) : [];
  projectie('SCHERMROUTES.json', 'schermrelaties', 'perScherm', schermen,
    schermGeldig && (!!routes.length || bestanden.some(f => f.startsWith('public/'))), 'gemeten',
    'Letterlijke paden en mogelijke voorvoegselrelaties; geen volledige aanroepgraaf of bewijs van gebruik.');
  const se = bron('SCHERMEIGENAAR.json').data;
  const schermSet = new Set(bestanden.concat(schermen.map(s => s.bestand)).map(s => s.replace(/^public\//, '')));
  const eigenaars = se && se.schermen && typeof se.schermen === 'object' && !Array.isArray(se.schermen)
    ? Object.entries(se.schermen).filter(([scherm]) => schermSet.has(scherm)).map(([scherm, verklaring]) => ({ scherm, verklaring })) : [];
  projectie('SCHERMEIGENAAR.json', 'verklaard scherm-eigenaarschap', 'schermen', eigenaars,
    !!se && !!eigenaars.length, 'vermoed',
    'Verklaringen van schermdoel en capability; geen afleiding van zakelijk eigenaarschap, datarechten of mandaat.');
  const tegenspraken = mc && Array.isArray(mc.tegenspraken) && mc.tegenspraken.every(t => t && typeof t.route === 'string')
    ? mc.tegenspraken.filter(t => routeSet.has(t.route)) : null;
  projectie('MUTATIECONTRACT.json', 'toegangstegenspraken', 'tegenspraken', tegenspraken,
    !!routes.length && tegenspraken !== null, 'gemeten', 'Alleen de tegenspraken die deze bron voor deze routes meldt.');
  if (tegenspraken && tegenspraken.length) uit.regels[uit.regels.length - 1].tegenspraak = 'gevonden';
  uit.kennisgaten.push('Gegevensgezag, zakelijke eigenaar, herstelgaranties en actuele mandaten vereisen onderzoek bij de domeinbron.',
    'Open PR-overlap is hier niet opgehaald; gebruik preflight met een actuele PR-snapshot.',
    ...uit.impact.kennisgaten);
  for (const r of uit.regels) if (r.versheid !== 'actueel')
    uit.kennisgaten.push(r.veld + ': versheid ' + r.versheid);
  return uit;
}

module.exports = { dossier };
