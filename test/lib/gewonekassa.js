/* DE GEWONE KASSA VAN DEZELFDE ZAAK (server/routes/supplier/kassa/), op de wereld van ./winkelkassa.js: de losse verkoop
   en het uitchecken van een kamer of tafel, met de tweede kans van de server ervoor (server/db/herkans.js). Voor
   test/kassabon-betaalcode.test.js.

   Echt zijn de routes, de bon (kern/kassa/betaalbon.js), de herhalingslaag, de keukenvoorraad en alles wat ./winkelkassa.js
   al echt heeft. Gekeken wordt naar wat er in de DATABASE staat. */
'use strict';
const crypto = require('node:crypto');
const winkelkassa = require('./winkelkassa');
const { save } = require('./verzoekdeur');
const herkans = require('../../server/db/herkans');

const zaak = () => ({ rooms: [{ name: 'Kamer 4' }], tables: [{ name: 'Tafel 1', status: 'bezet' }] });

module.exports = async function gewonekassa(t, { posten = [], ogen = {}, tweedeKans = true } = {}) {
  const logboek = [], klompjes = [];
  let kern, kassabon;
  const post = (id, room, total, extra) => ({ id, room, total, method: /^Tafel/.test(room) ? 'tafel' : 'kamer', at: new Date().toISOString(), ...extra });
  const w = await winkelkassa(t, { bonnen: posten.map(p => post(...p)), ogen, zaak: zaak(),
    eerst: app => { if (tweedeKans) app.use(herkans.terugpunt); },
    daarna: ({ app, kern: basis, kas, db, vind, facturatie, supplierAuth }) => {
      kern = Object.assign(basis, { app, db, save, crypto, facturatie, supplierAuth, findSupplier: vind, sseToSupplier() {},
        POS_METHODS: ['contant', 'rtgpay', 'kamer', 'tafel'], codebewijsZaak: {}, pickupCode: () => crypto.randomBytes(2).toString('hex'),
        logActivity: (code, door, tekst) => logboek.push(tekst),
        keuken: { boekVerkoopAf: (s, items) => { for (const i of items) s.voorraad = (s.voorraad || 0) - i.qty; save(); } } });
      kern.pay.verzoekMaak = async v => { klompjes.push(v.idem); return { ok: true, perPersoon: Math.floor(v.totaalCenten / (v.aan.length + 1)) }; };
      const herhaling = require('../../server/kern/kassa/herhaling')({ db, save });
      require('../../server/routes/supplier/kassa/verkoop')(kern, herhaling);
      require('../../server/routes/supplier/kassa/afrekenen')(kern, herhaling);
      kassabon = require('../../server/kern/kassa/betaalbon')(kern);
      app.post('/api/vooraf', async (q, r) => { const u = await kas.vooraf.kasVooraf({ supplierCode: 'MODE', ...q.body }); r.status(u.error ? u.status : 200).json(u); });
    } });
  const rij = () => Object.values(w.bewaard('payKasToegang'));
  // de factuur komt net na de vastlegging van de bon (kern/lidacties/factuur.js)
  const facturen_klaar = async () => { await new Promise(r => setTimeout(r, 5)); await Promise.allSettled(w.facturering); };
  t.after(facturen_klaar);   // anders loopt de laatste nog als de volgende toets zijn eigen wereld neerzet
  return { ...w, kern, logboek, klompjes,
    verkoop: body => w.post('/api/supplier/pos/sale', { method: 'rtgpay', total: 3.5, items: [{ name: 'Koffie', qty: 1, price: 3.5 }], ...body }),
    uitchecken: body => w.post('/api/supplier/pos/checkout', { method: 'rtgpay', room: 'Kamer 4', ...body }),
    vooraf: body => w.post('/api/vooraf', { maxCenten: 5000, ...body }),
    vastgezet: () => (w.bewaard('waardeReserves') || []).map(r => [r.rek, r.centen, r.status]),
    kassaronde: async () => { await kassabon.ronde(); await facturen_klaar(); },
    facturen_klaar,
    // de bonnen van de gewone kassa: wat iemand betaalde, met zijn betaler
    kassabonnen: () => w.bonnen().filter(b => b.method === 'rtgpay' || b.method === 'contant'),
    open: () => w.bonnen().filter(b => (b.method === 'kamer' || b.method === 'tafel') && !b.settled).map(b => b.id),
    // betalingen die nog op hun bon wachten
    zonderBon: () => rij().filter(r => r.claim && r.claim.stuk).length,
    codes: () => rij().map(r => r.stand).sort(),
    zaak: () => w.bewaard('suppliers')[0] };
};
