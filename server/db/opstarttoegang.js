/* Gerichte opslagtoegang voor de operationele opstartdiensten. Elke afnemer
   krijgt alleen zijn eigen collectiehandelingen; geen afnemer ontvangt de
   volledige database via deze deuren. De bestaande save en verzoektransactie
   blijven bij de aanroeper, zodat commit- en foutafhandeling gelijk blijven. */
'use strict';
module.exports = db => {
/* De teller van een zaak. Tellen legt hem aan; hem alleen BEKIJKEN (`kijk`)
   doet dat niet, want een vraag hoort de opslag niet te veranderen. */
const nulstand = () => ({ man: 0, vrouw: 0, onbekend: 0, updated: null });
const aanwezigheid = code => {
  const a = db.data.aanwezig = db.data.aanwezig || {};
  return a[code] = a[code] || nulstand();
};
aanwezigheid.kijk = code => (db.data.aanwezig || {})[code] || nulstand();
return Object.freeze({
  demopersoneel: Object.freeze({
    leveranciers: () => db.data.suppliers,
    netwerk: () => (db.data.supplierNet = db.data.supplierNet || { links: [], gesprek: {} })
  }),
  cluster: () => ({ writable: db.writable, leider: !!db.leider }),
  beschikbaar: () => !!db.data && typeof db.data === 'object',
  functiestaat: () => db.data && db.data.techniek && db.data.techniek.functies,
  meldingen: naam => db.data.notifications[naam],
  aanwezigheid,
  push: Object.freeze({
    voorPas: tier => (db.data.pushSubs[tier] = db.data.pushSubs[tier] || []),
    voorLid: uid => (db.data.pushSubsUser[uid] = db.data.pushSubsUser[uid] || [])
  })
});
};
