/* De keten (./ai.js) met een antwoord in stukken: params.opTekst krijgt elk
   tekststuk terwijl het model schrijft (./openai-stroom.js).

   Twee regels, en daarom een eigen bestand in plaats van drie losse regels in
   de keten:
   - De callback gaat alleen mee naar een aanbieder die zegt dat hij kan
     stromen (kanStromen). De andere krijgen hun params zoals altijd, en hun
     hele antwoord gaat daarna als een stuk naar opTekst.
   - Staat er al tekst bij het lid, dan wijkt de keten NIET meer uit. Een
     tweede aanbieder zou zijn antwoord achter de halve zin van de eerste
     zetten, en het lid leest dan twee antwoorden door elkaar. */
'use strict';

function stroomwacht(opTekst) {
  let verzonden = 0;
  const geef = typeof opTekst === 'function'
    ? (t) => { if (!t) return; verzonden += t.length; opTekst(t); } : null;
  return {
    params(aanbieder, params) {
      return geef && aanbieder.kanStromen ? Object.assign({}, params, { opTekst: geef }) : params;
    },
    na(uit) {
      if (!geef || verzonden) return;
      geef(((uit && uit.content) || []).filter(b => b.type === 'text').map(b => b.text).join('\n'));
    },
    begonnen() { return verzonden > 0; }
  };
}

module.exports = { stroomwacht };
