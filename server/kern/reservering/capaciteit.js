/* Dezelfde capaciteit bij tonen en uitvoeren; de reserveringsbron blijft leidend. */
'use strict';
const hoogstens = require('../../db/hoogstens');
function plaatsen(zaak) { return (zaak.tables || []).reduce((n,t)=>n+(Number(t.seats)||0),0); }
/* Een tegenvoorstel houdt zijn plek vast zolang het geldt, en daarna niet meer:
   berekend, zonder opruimtaak (kern/ervaring/tafeluitzondering.js). */
function tegenvoorstelVerlopen(r) {
  return r.status==='tegenvoorstel'&&!(Date.parse(r.tegenvoorstel&&r.tegenvoorstel.geldigTot)>Date.now());
}
// hoeveel stoelen een reservering op dit moment bezet houdt
const telt = (code, datum, tijd) => r => (r.supplierCode===code&&r.datum===datum&&r.tijd===tijd&&
  !['geannuleerd','geweigerd'].includes(r.status)&&!tegenvoorstelVerlopen(r) ? Number(r.personen)||0 : 0);
function bezet(reserveringen, code, datum, tijd) { const t=telt(code,datum,tijd); return (reserveringen || []).reduce((n,r)=>n+t(r),0); }
function past(zaak, reserveringen, datum, tijd, personen) {
  return bezet(reserveringen,zaak.code,datum,tijd)+personen<=plaatsen(zaak);
}
/* Wie zo'n plek neemt, zegt dit erbij: samen met wie op hetzelfde moment boekt, nooit meer dan er stoelen zijn. */
const houdPlek = (zaak, datum, tijd) => hoogstens('reserveringen', telt(zaak.code, datum, tijd), plaatsen(zaak));
module.exports={plaatsen,bezet,past,houdPlek,tegenvoorstelVerlopen};
