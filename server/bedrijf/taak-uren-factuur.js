'use strict';
const V = require('./praktijk-vorm');
// Een goedgekeurde urenregel kan éénmaal bij één factuur horen. Oude regels
// zonder identiteit zijn geen bewijs en worden niet stil gemigreerd.
function kies(w, projectId, ids) {
  if (ids === undefined) return { ok: true, regels: [] };
  if (!Array.isArray(ids) || ids.length > 200 || ids.some(id => typeof id !== 'string') || new Set(ids).size !== ids.length)
    return V.fout('Kies maximaal 200 verschillende urenregels.');
  const alle = Object.values(w.taken || {}).filter(t => t.projectId === projectId && !t.geannuleerd)
    .flatMap(t => (t.urenlijst || []).map(r => ({ ...r, taakId: t.id })));
  const regels = [];
  for (const id of ids) {
    const r = alle.find(x => x.id === id);
    if (!r || r.status !== 'goedgekeurd' || r.factureerbaar !== true || !r.lidId || !r.beoordeeldDoor || r.beoordeeldDoor === r.lidId || r.factuurRef)
      return V.fout('Een gekozen urenregel is niet vrij en goedgekeurd voor facturatie bij deze opdracht.', 409);
    regels.push(r);
  }
  return { ok: true, regels };
}
function verbind(w, regels, factuurId) {
  for (const r of regels) {
    const bron = w.taken[r.taakId].urenlijst.find(x => x.id === r.id);
    bron.factuurRef = factuurId; bron.versie++;
  }
}
module.exports = { kies, verbind };
