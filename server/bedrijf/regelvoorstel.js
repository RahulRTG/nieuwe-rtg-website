'use strict';
// Tijdelijke projectie van één regel. Geen opslag, rechten of tweede regelmotor.
function projecteer(b, w, normaliseer) {
  let p = b.voorstel;
  let herstelIndex;
  if (!p || typeof p !== 'object' || Array.isArray(p) ||
      Object.keys(p).some(k => !['regelId', 'soort', 'boven', 'land', 'afdeling', 'eist', 'besluitSoort', 'herstelIndex'].includes(k)))
    return { status: 400, error: 'Een voorstel bevat uitsluitend regelvelden.' };
  if (typeof b.regelsVersie !== 'string' || !b.regelsVersie)
    return { status: 428, error: 'Lees de huidige regelversie voordat u een wijziging simuleert.' };
  if (Object.hasOwn(p, 'herstelIndex')) {
    if (Object.keys(p).some(k => !['regelId', 'soort', 'herstelIndex'].includes(k)) ||
        !Number.isSafeInteger(p.herstelIndex) || p.herstelIndex < 0 || typeof p.regelId !== 'string')
      return { status: 400, error: 'Herstel kiest uitsluitend een bestaande regel en historie-index, zonder eigen regelwaarden.' };
    const r = Object.hasOwn(w.regels || {}, p.regelId) ? w.regels[p.regelId] : null;
    if (!r) return { status: 404, error: 'De te herstellen regel bestaat niet.' };
    if (r.soort !== p.soort) return { status: 409, error: 'De regelsoort komt niet overeen.' };
    const oud = Array.isArray(r.historie) ? r.historie[p.herstelIndex]?.was : null;
    if (!oud) return { status: 404, error: 'Die historische regelversie bestaat niet.' };
    // Oudere historie bewaarde land/afdeling niet. Ontbrekend is geen bewijs
    // voor alle landen/afdelingen: nooit een onbekende scope verbreden.
    if (!['bovenCenten', 'besluitSoort', 'land', 'afdeling', 'eist'].every(k => Object.hasOwn(oud, k)) ||
        !Number.isSafeInteger(oud.bovenCenten) || oud.bovenCenten < 0 || !Array.isArray(oud.eist))
      return { status: 409, error: 'Deze historische versie is onvolledig en kan niet automatisch worden hersteld.' };
    herstelIndex = p.herstelIndex;
    p = { regelId: p.regelId, soort: r.soort, boven: oud.bovenCenten / 100,
      besluitSoort: oud.besluitSoort, land: oud.land, afdeling: oud.afdeling, eist: [...oud.eist] };
  }
  const r = normaliseer(p);
  if (r.error) return { status: 400, error: r.error };
  if (r.soort !== b.soort) return { status: 400, error: 'Het voorstel en de proef moeten dezelfde regelsoort gebruiken.' };
  const regels = { ...(w.regels || {}) };
  let id = r.regelId;
  if (id) {
    if (!Object.hasOwn(regels, id)) return { status: 404, error: 'De te wijzigen regel bestaat niet.' };
    if (regels[id].soort !== r.soort) return { status: 409, error: 'Een bestaande regel kan niet van soort veranderen.' };
  } else {
    id = '$voorstel';
    while (Object.hasOwn(regels, id)) id += '_';
  }
  const regel = { id, soort: r.soort, bovenCenten: r.bovenCenten, besluitSoort: r.besluitSoort,
    land: r.land, afdeling: r.afdeling, eist: r.eist };
  regels[id] = regel;
  return { werkruimte: { ...w, regels }, regel,
    ...(herstelIndex == null ? {} : { herstelIndex }) };
}
module.exports = { projecteer };
