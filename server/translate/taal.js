/* Kleine, uitlegbare taalgok voor een ontbrekende broncode. Dit is geen
   vertaling en kent alleen de twee vaakste brontalen van de interface. */
'use strict';

function detect(text) {
  const t = ' ' + String(text).toLowerCase() + ' ';
  const nl = [' de ', ' het ', ' een ', ' ik ', ' je ', ' en ', ' niet ', ' met ', ' voor ', ' zijn ', ' dat ', ' dit ', ' uw '];
  const en = [' the ', ' a ', ' is ', ' i ', ' you ', ' and ', ' not ', ' with ', ' for ', ' this ', ' that ', ' are ', ' of '];
  const score = arr => arr.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0);
  return score(en) > score(nl) ? 'en' : 'nl';
}

module.exports = { detect };
