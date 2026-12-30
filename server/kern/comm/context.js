/* Gesprekscontext uit bestaande deelnemersidentiteiten; geen tweede rechtenlaag. */
'use strict';
const wie = require('./wie');
const context = require('../wereld/levenscontext');

function organisatieVan(deelnemers) {
  const lijst = deelnemers || [];
  const eerste = lijst[0];
  return lijst.length && lijst.every(d => wie.zelfdeZaak(eerste, d))
    ? wie.ontleed(eerste).code : null;
}

function voorDeelnemers(waarde, deelnemers) {
  const organisatie = organisatieVan(deelnemers);
  const id = waarde == null ? (organisatie ? 'werk' : 'prive') : context.selectie(waarde);
  if (id === 'alles') throw new Error('Alles is een overzicht, geen gesprekscontext.');
  if (id === 'werk' && !organisatie)
    throw new Error('Open een werkgesprek vanuit de bevoegde bedrijfsidentiteit.');
  if (organisatie && id !== 'werk')
    throw new Error('Een bedrijfsidentiteit kan geen privécontext aannemen.');
  return { id, organisatie };
}

function vanGesprek(g) {
  if (!g) return null;
  try {
    const c = g.levenscontext;
    const uit = voorDeelnemers(c == null ? null : c.id, g.deelnemers);
    if (c != null && (!c.id || c.organisatie !== uit.organisatie)) return null;
    return uit;
  } catch (_) { return null; } // onbekende opgeslagen context wordt nergens verbreed
}

module.exports = { CONTEXTEN: context.CONTEXTEN, selectie: context.selectie,
  organisatieVan, voorDeelnemers, vanGesprek,
  past: (g, gekozen) => context.past(vanGesprek(g), gekozen),
  eisSelectie: (g, gekozen) => context.eisSelectie(vanGesprek(g), gekozen) };
