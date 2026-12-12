'use strict';
/* Een gerichte foutclaim hoort bij de diagnose van dezelfde falende TAP-rij.
   Node schrijft subtests ingesprongen; de ouder draagt alleen ERR_TEST_FAILURE.
   Lees geen TAP of assertiecode uit een meerregelige fouttekst. */
module.exports = (tap, verwacht) => {
  if (typeof verwacht !== 'string' || !verwacht.trim()) return false;
  let rij = null, diagnose = null;
  for (const regel of String(tap).split(/\r?\n/)) {
    if (diagnose) {
      if (regel === diagnose.inspring + '...') {
        if (rij.faalt && diagnose.regels.some(r =>
          r === diagnose.inspring + "code: 'ERR_ASSERTION'" ||
          r === diagnose.inspring + 'code: "ERR_ASSERTION"') &&
          diagnose.regels.join('\n').includes(verwacht)) return true;
        diagnose = null; rij = null;
      } else diagnose.regels.push(regel);
      continue;
    }
    const resultaat = regel.match(/^( *)(not ok|ok) \d+(?:\s|$)/);
    if (resultaat) {
      rij = { inspring: resultaat[1], faalt: resultaat[2] === 'not ok' && !/#\s*(?:SKIP|TODO)\b/i.test(regel) };
    } else if (rij && regel === rij.inspring + '  ---') {
      diagnose = { inspring: rij.inspring + '  ', regels: [] };
    } else if (regel.trim()) rij = null;
  }
  return false;
};
