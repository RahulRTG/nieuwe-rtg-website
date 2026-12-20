'use strict';
const V = require('./praktijk-vorm');
// Een opgegeven meetbron en factor zijn aannames, geen door RTG gekeurde
// emissiefactor. Geen factor invullen voor een ontbrekende bron; geen euro/CO2-score.
const EENHEDEN = ['kWh', 'km', 'liter', 'kg', 'stuk'];
module.exports = b => {
  if (b === undefined || b === null) return { ok: true, berekening: null };
  if (!b || typeof b !== 'object' || Array.isArray(b)) return V.fout('Geef een volledige milieuberekening.');
  if (typeof b.hoeveelheid !== 'number' || !Number.isFinite(b.hoeveelheid) || b.hoeveelheid < 0 || b.hoeveelheid > 1e9 ||
      typeof b.factor !== 'number' || !Number.isFinite(b.factor) || b.factor < 0 || b.factor > 1e6 || b.factor * b.hoeveelheid > 1e12)
    return V.fout('Geef een eindige, niet-negatieve hoeveelheid en factor.');
  if (!EENHEDEN.includes(b.eenheid) || b.factorEenheid !== 'kg CO2e/' + b.eenheid)
    return V.fout('De hoeveelheidseenheid moet aansluiten op de factor in kg CO2e per eenheid.');
  if (!['gemeten', 'schatting'].includes(b.meetwijze) || !V.datum(b.meetdatum)) return V.fout('Benoem meetwijze en meetdatum.');
  for (const veld of ['meetbron', 'factorBron', 'factorVersie', 'bereik']) {
    if (typeof b[veld] !== 'string' || !b[veld].trim() || b[veld].length > 300) return V.fout('Benoem meetbron, factorbron, factorversie en bereik (maximaal 300 tekens per veld).');
  }
  return { ok: true, berekening: { hoeveelheid: b.hoeveelheid, eenheid: b.eenheid, factor: b.factor,
    factorEenheid: b.factorEenheid, meetwijze: b.meetwijze, meetdatum: b.meetdatum,
    meetbron: b.meetbron.trim(), factorBron: b.factorBron.trim(), factorVersie: b.factorVersie.trim(), bereik: b.bereik.trim(),
    kgCO2e: Math.round(b.hoeveelheid * b.factor * 1000) / 1000,
    let: 'Berekening met uw bronopgave en factor; RTG heeft die bron niet onafhankelijk gevalideerd. Geen totaalvoetafdruk, fiscale maat of maatschappelijke totaalscore.' } };
};
