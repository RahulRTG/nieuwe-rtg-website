'use strict';
// Referenties, geen tweede personeels- of dienstverbandadministratie.
function controleer(g, medewerkerId, employmentId, kern, dag) {
  const l = medewerkerId && Object.hasOwn(g.w.leden || {}, medewerkerId) ? g.w.leden[medewerkerId] : null;
  if (medewerkerId && !l) return { status: 404, error: 'Die medewerker bestaat niet in deze werkruimte.' };
  if (l && !['wacht', 'actief'].includes(l.status))
    return { status: 409, error: 'Dit lidmaatschap is gesloten. Koppel geen nieuw arbeidscontract.' };
  if (!employmentId) return null;
  if (!l || !g.w.entiteitId || !l.rtgKey)
    return { status: 409, error: 'Koppel eerst de werkruimte aan een entiteit en de medewerker aan diens RTG-account.' };
  if (!kern || !kern.concernWerk || typeof kern.concernWerk.employmentVind !== 'function')
    return { status: 503, error: 'De dienstverbandbron is niet beschikbaar.' };
  const e = kern.concernWerk.employmentVind(employmentId);
  const personen = [l.rtgKey, l.rtgCodenaam].filter(Boolean);
  if (!e || e.entiteit !== g.w.entiteitId || e.soort !== 'employment' || !personen.includes(e.persoon))
    return { status: 404, error: 'Geen passend dienstverband binnen deze werkruimte.' };
  if (e.tot && e.tot < dag()) return { status: 409, error: 'Dit dienstverband is beëindigd.' };
  return null;
}
function invoer(g, body, bestaand, soort, kern, dag) {
  let medewerkerId = bestaand && bestaand.medewerkerId || null;
  let employmentId = bestaand && bestaand.employmentId || null;
  const verandert = ['medewerkerId', 'employmentId'].some(k => Object.hasOwn(body, k));
  if (verandert && !g.directie && !(g.rechten || []).includes('mens'))
    return { status: 403, recht: 'mens', error: 'Een contract aan een medewerker koppelen vraagt ook personeelsinzage.' };
  for (const k of ['medewerkerId', 'employmentId']) if (Object.hasOwn(body, k)) {
    if (body[k] !== null && typeof body[k] !== 'string') return { status: 400, error: 'Kies een geldig ' + k + '.' };
    if (k === 'medewerkerId') medewerkerId = body[k] || null;
    else employmentId = body[k] || null;
  }
  if ((medewerkerId || employmentId) && soort !== 'arbeid')
    return { status: 400, error: 'Een medewerkerkoppeling hoort bij een arbeidscontract.' };
  const fout = controleer(g, medewerkerId, employmentId, kern, dag);
  return fout || { medewerkerId, employmentId };
}
// Vóór de werkpoort: zowel het lid als diens dienstverband komen daarna uit
// dezelfde actuele requestbasis. Ook de lokale HTTP-tokenstroom kan op PG
// draaien; een LISTEN/poll die later komt is geen huidige arbeidsrelatie.
function metActueleBron(sctx, handler, sleutel = 'concern') {
  return (req, res) => {
    const db = sctx.db;
    if (!db) return handler(req, res); // zelfstandige domeinproeven zonder opslag
    const nietLeesbaar = () => res.status(503).json({
      error: 'De actuele contract- en dienstverbandbron is niet beschikbaar. Probeer het opnieuw.' });
    if (typeof db.verversVerzoekCollectie !== 'function') return nietLeesbaar();
    return Promise.resolve().then(() => db.verversVerzoekCollectie(sleutel, { bewaarLezing: true }))
      .then(() => handler(req, res), nietLeesbaar);
  };
}
module.exports = { invoer, controleer, metActueleBron };
