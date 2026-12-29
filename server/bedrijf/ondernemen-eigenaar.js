'use strict';
// De werkruimte kiest de keten; de aanroeper kiest geen losse zaak of entiteit.
module.exports = ({ db, kern }) => ({ verkoper(g) {
  // De bestaande vinders mogen ontbrekende bakken aanmaken. Zonder een
  // aanwezige bron is er hier niets te lezen en worden ze niet aangeroepen.
  const data = db.data, entiteiten = data.concern?.entiteiten;
  if (!entiteiten || typeof entiteiten !== 'object' || Array.isArray(entiteiten) ||
      !Array.isArray(data.ondernemingen) || !Array.isArray(data.suppliers))
    return { error: 'De verbinding tussen werkruimte, entiteit en zaak ontbreekt.', status: 409 };
  const e = g.w.entiteitId && kern.concernWerk.entiteitVind(g.w.entiteitId);
  const o = e?.onderneming && kern.ondernemingVind(e.onderneming);
  const NIET_EENDUIDIG = { error: 'De verbinding tussen werkruimte, entiteit en zaak is niet eenduidig.', status: 409 };
  if (!e || !o || e.id !== g.w.entiteitId || o.id !== e.onderneming || e.eigenaar !== o.eigenaar ||
      data.ondernemingen.filter(x => x?.id === o.id).length !== 1) return NIET_EENDUIDIG;
  if (!g.l.rtgKey || g.l.rtgKey !== e.eigenaar)
    return { error: 'Alleen de persoonlijke eigenaar kan dit grootboek lezen.', status: 403, recht: 'entiteit.eigenaar' };
  // of de zaak NU nog bij hem hoort, zegt de onderneming (kern/onderneming/zaakband.js); zo niet, dan legt het grootboek uit waarom
  const s = kern.ondernemingZaak(o);
  if (s && data.suppliers.filter(x => x?.code === s.code).length !== 1) return NIET_EENDUIDIG;
  return { entiteitId: e.id, onderneming: o };
} });
