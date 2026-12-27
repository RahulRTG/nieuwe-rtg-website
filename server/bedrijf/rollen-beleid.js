'use strict';

const { ROLLEN } = require('./rollen-register');

const dagVan = dag => String(dag || new Date().toISOString().slice(0,10));
const loopt = (rol, vandaag) => (!rol.van || rol.van <= vandaag) && (!rol.tot || rol.tot >= vandaag);

function rollenVan(lid, dag) {
  const vandaag = dagVan(dag);
  return (lid && lid.rollen || []).filter(rol => loopt(rol, vandaag)).map(rol => rol.id);
}

function rechtenVan(lid, dag) {
  const rechten = new Set();
  for (const id of rollenVan(lid,dag)) {
    const rol = ROLLEN.find(row=>row.id===id);
    for (const recht of rol ? rol.rechten : []) rechten.add(recht);
  }
  return [...rechten];
}

const mag = (lid,recht,dag) => rechtenVan(lid,dag).includes(recht);
const leest = (lid,dag) => rollenVan(lid,dag).some(id=>(ROLLEN.find(row=>row.id===id)||{}).alleenLezen);

/* HET LID VAN DIT ACCOUNT, als het dit recht vandaag heeft; anders null. Voor
   lagen die een werkruimte lezen zonder door haar deur te komen (de contractklok
   van een onderneming, ./zaakketen.js). Precies EEN lidrecord, zoals de
   productiepoort het eist: staat een account er twee keer in, dan mag de
   volgorde in de opslag niet bepalen welke rol telt. */
function lidMetRecht(w, key, recht, dag) {
  if (!w || !key || !w.leden || typeof w.leden !== 'object') return null;
  const van = Object.values(w.leden).filter(l => l && l.rtgKey === key);
  return van.length === 1 && van[0].status === 'actief' && mag(van[0], recht, dag) ? van[0] : null;
}

/* SINDS WANNEER, ZONDER ONDERBREKING. Een rol draagt wanneer ze begon (`at`, of haar
   `van` als die later viel). Dat moment blijft staan als dezelfde rol opnieuw wordt
   gezet terwijl ze vandaag gold en vandaag blijft gelden: een beheerder die het
   lijstje nog eens bewaart, en elke inlog via de identiteitsprovider van de klant
   (../kern/tenant/brug.js), maken geen gat. Zat er wel een gat, dan begint ze
   opnieuw. Een rol zonder `at` zegt niet sinds wanneer zij er is, en telt bij
   `magSinds` niet mee. */
function begin(rol) {
  const at = rol.at ? String(rol.at) : null;
  return at && rol.van && rol.van > at.slice(0,10) ? rol.van + 'T00:00:00.000Z' : at;
}

/* Het `at` voor een rol die nu wordt gezet. */
function sinds(lid, rol, nu, dag) {
  const vandaag = dagVan(dag);
  const liep = loopt(rol, vandaag) ? (lid && lid.rollen || []).filter(r => r.id === rol.id && loopt(r, vandaag)) : [];
  return liep.map(begin).filter(Boolean).sort()[0] || nu;
}

/* Had dit lid dit recht op `moment`, en sindsdien elke dag tot en met vandaag? */
function magSinds(lid, recht, moment, dag) {
  const vandaag = dagVan(dag);
  return !!moment && (lid && lid.rollen || []).some(rol => {
    const rij = ROLLEN.find(row=>row.id===rol.id), vanaf = begin(rol);
    return !!rij && rij.rechten.includes(recht) && loopt(rol, vandaag) && !!vanaf && vanaf <= moment;
  });
}

/* EEN KEUZE GELDT ZOLANG WIE KOOS ER BLEEF. De eigenaar van een entiteit kiest dat de
   werkruimte van haar rekening betaalt (./entiteitkoppeling.js) of dat zijn zaak
   meeleest (./zaakafdelingen.js). Gaat hij uit dienst of verliest hij het recht
   `werkruimte`, en laat een ander hem later weer toe, dan kiest hij opnieuw; anders
   was het die ander die zijn keuze weer aanzette. `k` is { entiteit, lid, at } en
   `lid` is wie er NU voor instaat (./zaakketen.js `entiteitAchter`). */
const keuzeGeldt = (w, k, lid, dag) => !!k && !!lid && k.entiteit === w.entiteitId && k.lid === lid.id &&
  !(lid.toegelatenAt > k.at) && magSinds(lid, 'werkruimte', k.at, dag);

module.exports = { rollenVan, rechtenVan, mag, leest, lidMetRecht, sinds, magSinds, keuzeGeldt };
