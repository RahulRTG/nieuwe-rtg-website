'use strict';
// RTG-eisen uit de opdracht, geen externe certificering of NIST-score.
const reeks = (prefix, aantal, breedte = 2) => Array.from({ length:aantal }, (_, i) => prefix + String(i + 1).padStart(breedte, '0'));
const groepen = Object.freeze({
  werkpakketten:reeks('S', 13), proeven:reeks('T', 54), bestuur:reeks('A', 5, 1),
  capaciteiten:reeks('C', 20), metingen:reeks('M', 12), standaard:reeks('RS-', 5, 1),
  certificaten:['ISO27001', 'ISO27701', 'ISO22301', 'ISO42001'],
  basis:['NIST-TIER4', 'ASVS-L3', 'SLSA-BUILD-L3', 'ZERO-TRUST', 'EU-SOVEREIGNTY']
});
for (const ids of Object.values(groepen)) Object.freeze(ids);
const ids = Object.freeze(Object.values(groepen).flat());
const extern = Object.freeze([...groepen.bestuur, ...groepen.certificaten,
  'NIST-TIER4', 'M11', 'M12', 'ASVS-L3', 'SLSA-BUILD-L3', 'EU-SOVEREIGNTY']);
module.exports = { versie:'rtg-rs5-2026-12-16-v1', groepen, ids, extern };
