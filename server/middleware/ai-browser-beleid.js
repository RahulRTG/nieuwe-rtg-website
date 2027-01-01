/* De browser krijgt één afgeleide van de harde AI-stand, vóór elk appscript.

   `RTG_AI_UIT=1` is serverwaarheid; de browser mag die nooit raden uit de
   aanwezigheid van een API. Web Speech Recognition en Web Speech Synthesis
   vallen in die stand uit, omdat de browserleverancier ze kan verwerken.
   Hetzelfde geldt voor een lokaal browsermodel: de harde stand gaat over
   modelinference, niet over waar de bytes vandaan komen. Dit object bevat
   bewust geen configuratie, providernaam of geheim: alleen het capability-
   besluit dat een scherm nodig heeft. */
'use strict';

const { isAiVrij } = require('../lib/ai-vrij');

function browserBeleid(env) {
  const aiVrij = isAiVrij(env);
  return {
    versie: 1,
    aiVrij,
    browserSpraakherkenning: !aiVrij,
    browserSpraaksynthese: !aiVrij,
    browserToestelModellen: !aiVrij
  };
}

function scriptInhoud(env) {
  /* JSON is hier alleen vaste booleans en een versie. Toch escapen we `<`,
     zodat deze grens veilig blijft wanneer later een tekstveld wordt
     toegevoegd. */
  const inhoud = JSON.stringify(browserBeleid(env)).replace(/</g, '\\u003c');
  return 'window.RTGAIBeleid=Object.freeze(' + inhoud + ');';
}

function script(nonce, env) {
  return '<script nonce="' + nonce + '">' + scriptInhoud(env) + '</script>';
}

module.exports = { browserBeleid, scriptInhoud, script };
