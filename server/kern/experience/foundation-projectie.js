/* Foundation-projectie uitsluitend over onderwijs en persoonlijke ontwikkeling.
   Geen sociale of financiële levenslijn, ranglijst of beste scores. */
'use strict';
const { kopie } = require('./canon');
module.exports = ({ kern }) => {
  function foundation(key) {
    /* FoundationOS leest uitsluitend bronnen die ontwikkeling bezitten. De
       algemene levenslijn hoort bij LivingOS; hem hier projecteren liet een
       werkafspraak of paspoorttermijn onbedoeld in FoundationOS verschijnen. */
    const sources = ['onderwijs', 'leren.lijsten', 'leren.projecten'];
    const silent = [];
    const lees = (naam, doe, terug) => {
      try {
        const uit = doe();
        if (!uit || (uit.status && uit.status >= 400)) throw new Error(naam + ' niet beschikbaar');
        return uit;
      } catch (e) { silent.push(naam); return terug; }
    };
    const onderwijs = lees('onderwijs', () => kern.onderwijs.mijn(key),
      { fase: null, jaar: null, verder: { volgende: null, doorstroom: [], via: null }, doelen: {} });
    const leerLijsten = lees('leren.lijsten', () => kern.leren.lijstenVan(key), { lijsten: [] });
    const leerProjecten = lees('leren.projecten', () => kern.leren.projectenVan(key),
      { projecten: [], uitnodigingen: [] });

    /* Beste scores reizen bewust niet mee. Foundation mag persoonlijke
       voortgang tonen, maar bouwt geen rangschikbare mensmaat. */
    const lijsten = (leerLijsten.lijsten || []).map(x => ({
      id: x.id, naam: x.naam, aantal: x.aantal, bijgewerktAt: x.at || null
    }));
    const projecten = (leerProjecten.projecten || []).map(x => ({
      id: x.id, titel: x.titel, wat: x.wat || '', taken: x.taken || 0,
      afgerond: x.af || 0, bijgewerktAt: x.at || null
    }));
    const uitnodigingen = (leerProjecten.uitnodigingen || []).map(x => ({
      id: x.id, titel: x.titel, van: x.van || ''
    }));
    const view = {
      development: {
        phase: onderwijs.fase ? { id: onderwijs.fase.id, name: onderwijs.fase.naam,
          track: onderwijs.fase.trap, year: onderwijs.jaar } : null,
        next: kopie(onderwijs.verder || { volgende: null, doorstroom: [], via: null }),
        goals: Object.entries(onderwijs.doelen || {}).map(([id, x]) => ({
          id, mastery: x && x.beheersing || null, evidenceCount: x && x.stukken || 0
        }))
      },
      learning: { lists: lijsten, projects: projecten },
      opportunities: { invitations: uitnodigingen },
      safeguards: { humanWorthScoring: false, publicFailureMetrics: false }
    };
    const items = [];
    if (view.development.phase) items.push({ soort: 'education-phase', domain: 'education',
      titel: view.development.phase.name, status: 'actief', kenmerk: view.development.phase.id,
      app: 'Leerpaspoort', link: '/apps/foundation/leerpaspoort.html' });
    lijsten.forEach(x => items.push({ soort: 'learning-list', domain: 'education',
      titel: x.naam, status: 'actief', kenmerk: x.id,
      app: 'Overhoren', link: '/apps/foundation/overhoren.html' }));
    projecten.forEach(x => items.push({ soort: 'learning-project', domain: 'education',
      titel: x.titel, status: 'actief', kenmerk: x.id,
      app: 'Projecten', link: '/apps/foundation/projecten.html' }));
    uitnodigingen.forEach(x => items.push({ soort: 'learning-invitation', domain: 'education',
      titel: x.titel, status: 'uitnodiging', sig: 'aandacht', kenmerk: x.id,
      uitleg: x.van ? 'Uitnodiging van ' + x.van + '.' : 'Er ligt een uitnodiging voor u klaar.',
      app: 'Projecten', link: '/apps/foundation/projecten.html' }));
    return { view, items, sources, silent };
  }
  return { foundation };
};
