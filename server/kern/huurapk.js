/* De APK van een huurauto. Wat de verhuurder zelf invulde gaat voor en heet ook
   zo; het register in Magnaat Test vult alleen aan wat niemand opgaf. */
'use strict';
const { demoAan } = require('./demostand');
const { datumIn } = require('./tijdzone');

function apkVan({ plate, apkTot }, register) {
  const geldig = tot => tot >= datumIn();
  if (apkTot) return { bekend: true, apkTot, geldig: geldig(apkTot), opgave: true };
  if (!demoAan()) return null;
  const kt = String(plate || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (kt.length < 4) return null;
  const v = (register || []).find(x => x.kenteken === kt);
  return v ? { bekend: true, apkTot: v.apkTot, geldig: !v.geschorst && geldig(v.apkTot) } : null;
}
module.exports = { apkVan };
