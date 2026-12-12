'use strict';
const { createHash } = require('node:crypto');
const { profielVan } = require('../werkvormen');

// Compositie van bestaande zaakprofielen, geen rechten- of activatiemotor.
// De vestiging bezit de verwijzingen; werkvormen bezit de afleiding.
module.exports = ({ db, findSupplier }, v) => {
  const units = [...new Set(v.units || [])].sort().map(code => {
    const zaak = findSupplier(code);
    return { code, profiel: zaak ? profielVan(db, zaak) : null };
  });
  const activiteiten = new Map(), caps = new Set(), ontbrekend = [];
  for (const unit of units) {
    if (!unit.profiel) { ontbrekend.push(unit.code); continue; }
    if (v.gesloten) continue;
    for (const a of unit.profiel.activiteiten) {
      if (!activiteiten.has(a.id)) activiteiten.set(a.id, { id: a.id, label: a.label, units: [] });
      activiteiten.get(a.id).units.push(unit.code);
    }
    for (const cap of unit.profiel.kandidaatCaps) caps.add(cap);
  }
  const basis = { schemaVersie: 1, entiteit: v.entiteit, vestiging: v.id,
    land: v.land || null, gesloten: v.gesloten || null, units,
    activiteiten: [...activiteiten.values()].sort((a, b) => a.id.localeCompare(b.id)),
    kandidaatCaps: [...caps].sort(), ontbrekendeUnits: ontbrekend,
    bevoegdheidsclaim: false, operationeelBewezen: false };
  return { ...basis, versie: 'vestiging_' + createHash('sha256').update(JSON.stringify(basis)).digest('hex') };
};
