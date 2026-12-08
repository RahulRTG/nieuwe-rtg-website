'use strict';
const { naarCenten } = require('../kern/geld/eenheid');
// Een onleesbare grens is geen nulgrens. Dezelfde geldomzetter als uitvoering;
// geen object-, boolean- of lege-tekstcoercie vóór de gezamenlijke geldgrens.
function drempelCenten(v) {
  if (!['string', 'number'].includes(typeof v) || (typeof v === 'string' && !v.trim())) return null;
  if (Number(v) < 0) return null;
  return naarCenten(v);
}
// Eén validatie voor bewaren en de tijdelijke voorstelprojectie.
function normaliseer(b, sctx, soorten) {
  const { schoon } = sctx;
  const soort = String(b.soort || '');
  const plek = Object.hasOwn(soorten, soort) ? soorten[soort] : null;
  if (!plek) return { error: 'Voor "' + soort + '" is er geen plek in de code waar zo\'n regel iets kan tegenhouden.',
    let: 'Een regel die niets tegenhoudt is theater. Wat wel kan: ' + Object.keys(soorten).join(', ') + '.' };
  const eist = Array.isArray(b.eist) ? [...new Set(b.eist.map(String))] : [];
  if (!eist.length) return { error: 'Welke goedkeuring eist deze regel? Zonder eis verandert hij niets.' };
  const onbekend = eist.filter(x => !sctx.RECHTEN.includes(x));
  if (onbekend.length) return { error: 'Onbekend recht: ' + onbekend.join(', ') + '.' };
  const land = (schoon(b.land, 2) || '').toUpperCase() || null;
  const afdeling = schoon(b.afdeling, 40) || null;
  if ((land || afdeling) && plek.voorwaarde !== 'boven')
    return { error: 'Land en afdeling zijn voorwaarden op een contract; een ' + soort + '-regel leest ze nergens.' };
  const besluitSoort = schoon(b.besluitSoort, 30) || null;
  if (besluitSoort && !sctx.BESLUITSOORTEN.includes(besluitSoort))
    return { error: 'Onbekende besluitsoort: ' + besluitSoort + '.' };
  if (plek.voorwaarde === 'boven' && besluitSoort)
    return { error: 'Een contractregel drempelt op een bedrag, niet op een besluitsoort.' };
  if (plek.voorwaarde === 'besluitSoort' && b.boven != null)
    return { error: 'Een besluitregel geldt voor een SOORT besluit; een bedrag wordt daar nergens gelezen.' };
  const bovenCenten = plek.voorwaarde === 'boven' ? drempelCenten(b.boven) : null;
  if (plek.voorwaarde === 'boven' && bovenCenten == null)
    return { error: 'Geef een geldig niet-negatief drempelbedrag binnen de rekengrens.' };
  const regelId = schoon(b.regelId, 20) || null;
  if (['__proto__', 'constructor', 'prototype'].includes(regelId))
    return { error: 'Ongeldige regelidentificatie.' };
  return { soort, plek, eist, land, afdeling, besluitSoort, bovenCenten, regelId };
}
module.exports = { drempelCenten, normaliseer };
