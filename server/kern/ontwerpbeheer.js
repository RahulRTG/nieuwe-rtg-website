/* Gedeelde invoerbewerking voor de ontwerpbureaus: ontwerpMaak/ontwerpZet
   voor architect, hardwarelab en studio; collectieMaak ook voor atelier.
   Opslag, catalogus, toegestane statussen en projectie blijven bij het domein.
   De verschillende conceptgeneratoren blijven in de afzonderlijke bank.js. */
'use strict';

const maakCollectiebeheer = ({ scho, id, nu, store, save, naamFout }) => {
  function collectieMaak(data) {
    const naam = scho(data && data.naam, 80);
    if (!naam) return { status: 400, error: naamFout };
    const c = { id: id(), naam, seizoen: scho(data.seizoen, 40) || null, huis: scho(data.huis, 80) || null, at: nu() };
    store().collecties.push(c); save();
    return { ok: true, collectie: c };
  }
  return { collectieMaak };
};

module.exports = ({ scho, _maak, save, publiek, vind, STATUS, nu }) => {
  function ontwerpMaak(data) {
    if (!scho(data && data.naam, 100)) return { status: 400, error: 'Geef het concept een naam.' };
    const o = _maak(data || {}); save();
    return { ok: true, ontwerp: publiek(o) };
  }
  function ontwerpZet(oid, patch) {
    const o = vind(oid); if (!o) return { status: 404, error: 'Concept niet gevonden.' };
    patch = patch || {};
    if (patch.naam != null) o.naam = scho(patch.naam, 100) || o.naam;
    if (patch.brief != null) o.brief = scho(patch.brief, 600);
    if (patch.huis != null) o.huis = scho(patch.huis, 80) || null;
    if (patch.collectie != null) o.collectie = scho(patch.collectie, 80) || null;
    if (patch.status != null && STATUS.includes(patch.status)) o.status = patch.status;
    if (patch.verhaal != null && o.concept) o.concept.verhaal = scho(patch.verhaal, 800);
    o.updatedAt = nu(); save();
    return { ok: true, ontwerp: publiek(o) };
  }
  return { ontwerpMaak, ontwerpZet };
};
// Alle vier bureaus delen deze opslaghandeling; taal, IDs en opslag blijven lokaal.
module.exports.maakCollectiebeheer = maakCollectiebeheer;
