#!/usr/bin/env node
'use strict';

// Alleen de onafhankelijk vastgezette workflow levert deze vier identiteiten.
// Dit commando lokaal draaien verleent geen merge- of productiebevoegdheid.
const { controleer } = require('./lib/ci-beleidsgrens');

if (require.main === module) {
  try {
    const [root, policyRoot, policy, basis, kandidaat, ...extra] = process.argv.slice(2);
    if (!root || !policyRoot || !policy || !basis || !kandidaat || extra.length)
      throw new Error('Gebruik: ci-beleidsgrens.js kandidaat-map policy-map policy-SHA basis-SHA kandidaat-SHA');
    const rapport = controleer({ root, policyRoot, policy, basis, kandidaat });
    console.log(JSON.stringify(rapport, null, 2));
    if (!rapport.geldig) process.exitCode = 2;
  } catch (e) {
    console.error('[ci-beleidsgrens] ' + e.message);
    process.exitCode = 2;
  }
}
