/* Eén opslagcontract voor de persoonlijke Agenda en Agenda Pro. Beide
   engines bezitten gedrag; alleen deze deur bezit de gedeelde collectie. */
'use strict';

module.exports = function maakAgendaOpslag({ db }) {
  function agendaWortel() {
    if (!db.data.agendas || typeof db.data.agendas !== 'object' || Array.isArray(db.data.agendas))
      db.data.agendas = {};
    return db.data.agendas;
  }
  function agendaItems(ownerKey) {
    const r = agendaWortel();
    if (!Array.isArray(r[ownerKey])) r[ownerKey] = [];
    return r[ownerKey];
  }
  function agendaLees(ownerKey) {
    const items = db.data.agendas?.[ownerKey];
    return Array.isArray(items) ? items : [];
  }
  // Voor ./agenda-vergeten.js: een agenda weg, en alle andere ([van wie, items]). Legt niets aan.
  function agendaWeg(ownerKey) { if (db.data.agendas) delete db.data.agendas[ownerKey]; }
  function agendaLades() {
    return Object.entries(db.data.agendas || {}).filter(([, items]) => Array.isArray(items));
  }
  return { agendaWortel, agendaItems, agendaLees, agendaWeg, agendaLades };
};
