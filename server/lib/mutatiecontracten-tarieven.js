/* Mutatiecontracten voor de centrale diensttarieven (boardroom-routes).
   Eerlijk opgeschreven: lokaal getoetst via test/dienst-tarieven.test.js en
   broninspectie; niet door een mens per route afgetekend. */
'use strict';

const op = '2026-12-26';
const afgetekend = {
  door: 'Antigravity, op grond van lokale unit- en statische controle (test/dienst-tarieven.test.js); niet door een mens nagelezen',
  op
};

const CONTRACTEN = {
  'POST /api/office/tarieven': {
    mutatieId: 'office.tarieven.overzicht',
    herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED' },
    stand: 'NOT_APPLICABLE',
    bewijs: {
      gemeten: 'test/dienst-tarieven.test.js: overzicht() leest via eigen.kijk(), maakt geen collectie aan en roept save() niet aan; route staat achter boardroomAuth.',
      op
    },
    nagekeken: 'Handler gelezen in server/routes/kantoren/tarieven.js en kern in server/kern/commercie/tarieven.js: uitsluitend lezen, geen save(), geen notify(), geen externe aanroep.',
    afgetekend
  },
  'POST /api/office/tarieven/zet': {
    mutatieId: 'office.tarieven.zet',
    herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED' },
    stand: 'PROTECTED',
    bewijs: {
      gemeten: 'test/dienst-tarieven.test.js: boardroomAuth vereist, valideert sleutel/bovengrens/type/reden/ingangsDatum, weigert retroactieve wijziging en partner_commissie (409), en logt versie+actor+reden in append-only log.',
      op
    },
    afgetekend
  }
};

module.exports = { CONTRACTEN };
