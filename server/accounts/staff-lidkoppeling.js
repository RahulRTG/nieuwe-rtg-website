/* De koppeling tussen een personeelsplek en een persoonlijk account.
   Claim en vrijgave houden hun eigenaarvoorwaarde in dezelfde SQL-update;
   de account- en PIN-uitgifte blijven bij staff.js. */
'use strict';
const S = require('./state');
const naam = require('./staff-naam');
module.exports = ({ getStaffById }) => {
// Actief personeelsaccount van een lid binnen een bedrijf (voorkomt dubbel aanmelden).
function staffByMember(supplierCode, memberId) {
  if (memberId == null) return null;
  return naam.open(S.zin('SELECT * FROM supplier_staff WHERE supplier_code = ? AND member_id = ? AND active = 1')
    .get(String(supplierCode || '').toUpperCase(), Number(memberId)));
}
// Alle actieve personeelsplekken van één RTG-lid, over alle bedrijven heen.
// Basis voor de "1x aanmelden"-inlog: log één keer in en land meteen op het
// juiste bedrijf; wie bij meer bedrijven werkt, ziet die allemaal als opties.
function staffPositions(memberId) {
  if (memberId == null) return [];
  return S.zin('SELECT * FROM supplier_staff WHERE member_id = ? AND active = 1 ORDER BY supplier_code')
    .all(Number(memberId)).map(naam.open);
}
// Bij welke zaken dit lid op het rooster stond of staat, ook uit dienst.
const werkteBij = memberId => S.zin('SELECT DISTINCT supplier_code FROM supplier_staff WHERE member_id = ?')
  .all(Number(memberId)).map(r => r.supplier_code);
/* Alle plekken, OOK die van uit dienst: voor wat iemand over zijn eigen verleden mag
   lezen (zijn loonstroken) en voor de vraag of toegang en dienstverband gelijk lopen.
   Nooit voor toegang: die vraagt om active = 1, zoals hierboven. */
const staffPlekkenOoit = memberId => memberId == null ? []
  : S.zin('SELECT * FROM supplier_staff WHERE member_id = ? ORDER BY supplier_code, id').all(Number(memberId)).map(naam.open);
const staffVanZaakOoit = code => S.zin('SELECT * FROM supplier_staff WHERE supplier_code = ? ORDER BY id')
  .all(String(code || '').toUpperCase()).map(naam.open);
// Koppel een bestaand personeelsaccount aan een RTG-lid (voor de demo-seed en
// voor het achteraf verbinden van een naam-account met een echt RTG-account).
function setStaffMember(id, memberId, memberTier) {
  S.zin('UPDATE supplier_staff SET member_id = ?, member_tier = ? WHERE id = ?')
    .run(memberId != null ? Number(memberId) : null, memberTier ? String(memberTier).slice(0, 20) : null, id);
  naam.geschreven(id);
  return getStaffById(id);
}
/* Een nog ongekoppelde personeelsplek eenmalig claimen. De voorwaarde staat in
   DE UPDATE en niet alleen in JavaScript: twee gelijktijdige juiste PIN-pogingen
   kunnen daardoor nooit allebei de laatste schrijver worden. Dezelfde eigenaar
   mag de handeling veilig herhalen. */
function claimStaffMember(id, memberId, memberTier) {
  const lid = Number(memberId);
  if (!Number.isInteger(lid) || lid <= 0) return null;
  const info = S.zin(`UPDATE supplier_staff SET member_id = ?, member_tier = ?
    WHERE id = ? AND active = 1 AND (member_id IS NULL OR member_id = ?)`)
    .run(lid, memberTier ? String(memberTier).slice(0, 20) : null, id, lid);
  if (info.changes) naam.geschreven(id);
  const staff = getStaffById(id);
  return staff && Number(staff.member_id) === lid ? staff : null;
}
/* Ontkoppel uitsluitend de eigenaar die de plek nu bezit. De member-id staat
   in de UPDATE, zodat een verouderd verzoek nooit de koppeling van een later
   gekoppeld account kan losmaken. */
function releaseStaffMember(id, memberId) {
  const lid = Number(memberId);
  if (!Number.isSafeInteger(lid) || lid < 1) return false;
  const info = S.zin(`UPDATE supplier_staff SET member_id = NULL, member_tier = NULL
    WHERE id = ? AND active = 1 AND member_id = ?`).run(id, lid);
  if (!info.changes) return false;
  naam.geschreven(id);
  return true;
}

return { staffByMember, staffPositions, werkteBij, staffPlekkenOoit, staffVanZaakOoit, setStaffMember, claimStaffMember, releaseStaffMember };
};
