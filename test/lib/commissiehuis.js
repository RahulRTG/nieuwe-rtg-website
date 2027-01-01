/* Een zaak met verkopen, een afspraak en een nagebootst grootboek; voor
   test/verkoopcommissie.test.js en test/commissiefactuur.test.js. De facturen
   komen uit de echte factuurmotor, met een commit die alles of niets bewaart. */
'use strict';
const m = require('../../server/kern/commercie/commissiematrix');
const { maakVerkoopafspraak } = require('../../server/kern/commercie/verkoopafspraak');
const { maakVerrekening } = require('../../server/kern/commercie/verrekening');
const { maakCommissierekening } = require('../../server/kern/commercie/commissierekening');

const T0 = Date.parse('2026-11-20T10:00:00Z');
function huis({ pas = 'business', herkomst = 'vastgelegd', land = 'NL', akkoord = true, saldo = 1e9 } = {}) {
  const db = { data: { orders: [], rides: [], boekingen: [], reisAanvragen: [], verblijven: [], suppliers: [{ code: 'Z', type: 'restaurant' }] } };
  const w = { db, klok: T0, abo: { pas, herkomst }, saldo: { 'partner:Z': saldo, 'rtg:commissie': 0 }, boek: [], stuk: false, rekeningen: [], facturen: {} };
  const nu = () => w.klok;
  w.afspraak = maakVerkoopafspraak({ db, save() {}, nu, zaakAbonnement: { van: () => w.abo } });
  const reizen = require('../../server/kern/commercie/reisverkopen')({ afspraken: w.afspraak,
    aanvragen: require('../../server/kern/reisbureau-opslag')({ db }).ketenrijen });
  const { huisverkopenVia } = require('../../server/kern/commercie/huisverkopen')({ verblijven: () => db.data.verblijven,
    rekeningen: () => w.rekeningen, factuurVan: id => w.facturen[id] });
  const verkopen = c => [...maakVerrekening({ db, save() {} }).verkopenVia(c), ...reizen.reisverkopenVia(c), ...huisverkopenVia(c)];
  const doe = async b => {
    const al = w.boek.find(x => x.economischeSleutel === b.economischeSleutel);
    if (al) return { ok: true, boeking: al, herhaald: true };
    if (w.saldo[b.van] < b.centen) return { status: 402, error: 'Onvoldoende saldo.' };
    w.saldo[b.van] -= b.centen; w.saldo[b.naar] += b.centen;
    const rij = { ...b, id: 'b' + w.boek.length }; w.boek.push(rij);
    if (w.stuk) throw new Error('antwoord kwijt');
    return { ok: true, boeking: rij };
  };
  w.rek = maakCommissierekening({ verkopen, save() {}, afspraken: w.afspraak, nu, rekPartner: c => 'partner:' + c,
    zaakMet: () => db.data.suppliers[0], btwTarief: (z, s, r) => (r && r.tarief) ?? 21, boekAsync: doe,
    boekBekend: async b => { const al = w.boek.find(x => x.economischeSleutel === b.economischeSleutel);
      return al ? { ok: true, boeking: al } : { status: 404, onbekend: true }; } });
  const facturatie = require('../../server/kern/facturatie').maakFacturatie({ db, save() {}, crypto: require('crypto'),
    findSupplier: () => null, factuur: require('../../server/kern/factuur'),
    bewerkCollectie: async (vorm, fn) => {
      const kopie = {}, bestaat = {};
      for (const k of Object.keys(vorm)) { bestaat[k] = db.data[k] !== undefined; kopie[k] = structuredClone(db.data[k] ?? (vorm[k] === 'teller' ? 0 : [])); }
      const r = fn(kopie, { bestaat });
      if (w.factuurStuk) throw new Error('commit mislukt');
      Object.assign(db.data, kopie);
      if (w.factuurAntwoordKwijt) throw new Error('antwoord kwijt');
      return r;
    } });
  w.facturatie = facturatie; w.seinen = [];
  Object.assign(w.rek, require('../../server/kern/commercie/commissiefactuur').maakCommissiefactuur({ facturatie: () => facturatie,
    verkopen, afspraken: w.afspraak, nu, seinZaak: (...x) => w.seinen.push(x) }));
  if (akkoord) w.akkoord = w.afspraak.aanvaardAfspraak('Z', { versie: m.VERSIE, land, door: 'Manager' });
  let n = 0;
  w.bestel = (extra = {}) => { const o = { ref: 'O' + (++n), supplierCode: 'Z', customerKey: 'k', customerTier: 'rtg',
    items: [{ name: 'x', qty: 1, price: 121 }], total: 121, paid: true, status: 'geserveerd',
    at: new Date(w.klok).toISOString(), ...extra }; db.data.orders.push(o); return o; };
  /* Een reis die bureau Z via RTG verkoopt: 1.000 euro, waarvan 900 naar de leverancier. */
  w.reis = ({ onderdelen = [{ id: 'a', supplierCode: 'HOTEL', centen: 100000, verschuldigdCenten: 90000, btwGebied: 'buiten-eu' }],
    pas = 'rtg', status = 'geleverd', betaald = true, verkoper = 'Z' } = {}) => {
    const at = new Date(w.klok).toISOString(), a = { ref: 'R' + (++n), titel: 'Proefreis', at, status, customerKey: 'k',
      keten: { verkoper: { supplierCode: verkoper }, akkoord: { offerteHash: 'h', at, koperPas: pas },
        offerte: { hash: 'h', onderdelen, totaalCenten: onderdelen.reduce((s, p) => s + p.centen, 0) },
        betaling: betaald ? { status: 'betaald', at } : null } };
    db.data.reisAanvragen.push(a); return a; };
  return w;
}

module.exports = { huis, T0 };
