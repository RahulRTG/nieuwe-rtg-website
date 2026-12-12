/* De ouder ziet en verwijdert uitsluitend contacten van zijn eigen
   beschermde kind. Zoeken en nieuwe verbindingen blijven bij hun eigenaren. */
'use strict';
module.exports = ({ rtf, S, codenaamVan, soortVan, isKindHandle, verbActief, save }) => {
function kindContacten(gezinCode, kidHandle) {
  const okKid = rtf.socialProfielen().some(sp => sp.handle === kidHandle && sp.gezinCode === gezinCode && sp.beschermd);
  if (!okKid) return { status: 403, error: 'Dit is geen kind van jouw gezin.' };
  const contacten = S.lijst('connections').filter(c => c.a === kidHandle || c.b === kidHandle).map(c => {
    const ander = c.a === kidHandle ? c.b : c.a;
    return { key: ander, codename: codenaamVan(ander), soort: soortVan(ander), volwassene: !isKindHandle(ander), status: verbActief(c) ? 'vriend' : (c.voogdWacht && c.voogdWacht.length ? 'wacht-op-ouder' : 'aangevraagd') };
  });
  return { status: 200, contacten };
}
function kindVerwijder(gezinCode, kidHandle, anderHandle) {
  const okKid = rtf.socialProfielen().some(sp => sp.handle === kidHandle && sp.gezinCode === gezinCode && sp.beschermd);
  if (!okKid) return { status: 403, error: 'Dit is geen kind van jouw gezin.' };
  S.zet('connections', S.lijst('connections').filter(c => !((c.a === kidHandle && c.b === anderHandle) || (c.a === anderHandle && c.b === kidHandle))));
  save();
  return { status: 200, ok: true };
}
  return { kindContacten, kindVerwijder };
};
