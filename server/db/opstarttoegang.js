/* Gerichte opslagtoegang voor de operationele opstartdiensten. Elke afnemer
   krijgt alleen zijn eigen collectiehandelingen; geen afnemer ontvangt de
   volledige database via deze deuren. De bestaande save en verzoektransactie
   blijven bij de aanroeper, zodat commit- en foutafhandeling gelijk blijven. */
'use strict';
module.exports = db => Object.freeze({
  demopersoneel: Object.freeze({
    leveranciers: () => db.data.suppliers,
    netwerk: () => (db.data.supplierNet = db.data.supplierNet || { links: [], gesprek: {} })
  }),
  cluster: () => ({ writable: db.writable, leider: !!db.leider }),
  beschikbaar: () => !!db.data && typeof db.data === 'object',
  functiestaat: () => db.data && db.data.techniek && db.data.techniek.functies,
  meldingen: naam => db.data.notifications[naam],
  aanwezigheid: code => {
    const a = db.data.aanwezig = db.data.aanwezig || {};
    return a[code] = a[code] || { man: 0, vrouw: 0, onbekend: 0, updated: null };
  },
  push: Object.freeze({
    voorPas: tier => (db.data.pushSubs[tier] = db.data.pushSubs[tier] || []),
    voorLid: uid => (db.data.pushSubsUser[uid] = db.data.pushSubsUser[uid] || [])
  })
});
