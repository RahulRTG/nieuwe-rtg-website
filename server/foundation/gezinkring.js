/* RTFoundation (deelmodule): wie hoort bij het gezin van dit profiel? Voor het bericht na een
   gegronde melding (kern/moderatie-gezin.js). Geeft alleen sleutels, nooit een naam, en null als
   het profiel er niet meer is.

   `ouder` is het account dat het gezin beheert, en alleen bij een kind dat nog niet zelfstandig is.
   `volwassenen` zijn alle sleutels van de volwassenen: hun profiel en, als dat er is, hun account. */
'use strict';
const { zelfstandig } = require('../lib/leeftijd');
module.exports = ({ G, eigenVeld }) => function kring(handle) {
  const m = /^rtf:([A-Z0-9]+):(.+)$/.exec(String(handle || '')), g = m && eigenVeld(G(), m[1]), p = g && eigenVeld(g.profielen, m[2]);
  if (!p) return null;
  const isKind = x => x.rol === 'kind' && !zelfstandig(x), acc = id => (id == null ? [] : ['user-' + id]);
  const sleutels = x => ['rtf:' + m[1] + ':' + x.id].concat(acc(x.koppel && x.koppel.userId), acc(x.account && x.account.userId));
  const alle = Object.values(g.profielen).filter(Boolean), eigenaar = g.eigenaar && g.eigenaar.via !== 'zelfstandig' ? acc(g.eigenaar.userId) : [];
  return { kind: isKind(p), ouder: (isKind(p) && eigenaar[0]) || null, code: m[1], profielId: p.id,
    volwassenen: [...new Set(eigenaar.concat(...alle.filter(x => !isKind(x)).map(sleutels)))],
    leden: [...new Set(eigenaar.concat(...alle.map(sleutels)))] };
};
