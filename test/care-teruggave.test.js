/* EEN BETAALDE ZORGAFSPRAAK ANNULEREN: het geld komt echt terug, een keer, bij
   wie betaalde (server/kern/care/annuleren.js).

   Tot 29 december 2026 hield de aanbieder het geld en zei niemand dat.
   Draai los: node --test test/care-teruggave.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakCare = require('../server/kern/care');

const UUR = 3600000;
function wereld({ terug, wachtBetaal } = {}) {
  const db = { data: { suppliers: [{ code: 'HOSHI', rooms: [{ price: 300 }] }] } }, geld = { terug: [], betaald: [] }, berichten = [];
  const care = maakCare({ db, demoAanbod: true, save() {}, crypto: require('node:crypto'), schoon: (v, n) => String(v == null ? '' : v).slice(0, n || 200),
    notify: (k, b) => berichten.push([k, b.title]), zorgVoor: () => null, zorgMee: () => null, metingVanBehandelaar: () => null,
    betaalZaak: async o => { if (wachtBetaal) await wachtBetaal(o); geld.betaald.push(o); return { ok: true, betaaldCenten: o.centen, boeking: 'B' }; },
    terugZaak: async o => { geld.terug.push(o); return terug ? terug(o) : { ok: true, terugCenten: o.centen }; } });
  const sess = { key: 'user-1', tier: 'rtg' };
  // de datum en tijd worden na het boeken gezet, zodat de termijn op het uur te kiezen is
  const boek = async (overUren, extra = {}) => {
    const datum = new Date(Date.now() + 5 * 24 * UUR).toISOString().slice(0, 10);
    const ref = care.careBoek(sess, 'Codenaam', { aanbiederId: 'zenith', behandelingId: 'zt1', datum, tijd: '10:00' }).boeking.ref;
    const bk = db.data.careBoekingen.find(x => x.ref === ref), T = require('../server/kern/tijdzone');
    const m = T.lokaal(T.HUIS_ZONE, new Date(Date.now() + overUren * UUR));
    bk.datum = m.datum; bk.tijd = String(Math.floor(m.minuten / 60)).padStart(2, '0') + ':' + String(m.minuten % 60).padStart(2, '0');
    Object.assign(bk, extra.boeking);
    if (extra.betaal !== false) assert.ok((await care.careBetaal(sess, ref)).ok);
    return ref;
  };
  return { care, db, geld, berichten, sess, boek, rij: ref => db.data.careBoekingen.find(x => x.ref === ref) };
}
const BAAS = { manager: true, name: 'Manager', role: 'manager' };

test('op tijd: alles terug, naar wie betaalde, en een dubbeltik geeft geen tweede betaling', async () => {
  const w = wereld(), ref = await w.boek(25);
  const [een, twee] = await Promise.all([w.care.careAnnuleer('user-1', ref), w.care.careAnnuleer('user-1', ref)]);
  assert.equal(een.teruggave.status, 'betaald'); assert.equal(twee.status, 409);
  assert.equal(w.geld.terug.length, 1);
  const t = w.geld.terug[0];
  assert.deepEqual([t.codenaam, t.supplierCode, t.centen, t.idem], ['Codenaam', 'ZENITH', 9500, 'careterug:' + ref]);
  assert.equal(w.care.careMijn('user-1').terug[0].status, 'betaald');
  assert.equal(w.care.careMijn('user-2').terug.length, 0);
});

test('te laat: niets terug, en dat staat er vooraf', async () => {
  const w = wereld(), ref = await w.boek(23);
  assert.equal(w.care.careMijn('user-1').boekingen[0].annuleer.opTijd, false);
  const r = await w.care.careAnnuleer('user-1', ref);
  assert.equal(r.teruggave.status, 'geen'); assert.match(r.teruggave.reden, /24 uur/);
  assert.equal(w.geld.terug.length, 0);
  assert.equal((await w.care.careTerugRonde()).open, 0);
});

test('de termijn is van de aanbieder en verschuift niet voor wie al boekte', async () => {
  const w = wereld(), oud = await w.boek(30);
  for (const fout of [-1, 169, 1.5, 'x', '', null]) assert.equal(w.care.careTermijnZet('ZENITH', fout).status, 400, String(fout));
  assert.equal(w.care.careTermijnZet('ZENITH', 48).annuleerUren, 48);
  assert.equal(w.care.careOverzicht('user-1').aanbieders.find(a => a.id === 'zenith').annuleerUren, 48);
  const nieuw = await w.boek(30);
  assert.equal((await w.care.careAnnuleer('user-1', oud)).teruggave.status, 'betaald');
  assert.equal((await w.care.careAnnuleer('user-1', nieuw)).teruggave.status, 'geen');
});

test('heeft de aanbieder te weinig saldo, dan staat het open en rondt de ronde het af', async () => {
  let saldo = false;
  const w = wereld({ terug: o => (saldo ? { ok: true, terugCenten: o.centen } : { status: 402, error: 'De zaak heeft te weinig saldo.' }) });
  const ref = await w.boek(48);
  assert.equal((await w.care.careAnnuleer('user-1', ref)).teruggave.status, 'open');
  assert.ok(!w.berichten.some(b => /Terugbetaald/.test(b[1])), 'niet gezegd voor het waar is');
  assert.match(w.care.careAgenda('ZENITH', null, BAAS).terug[0].fout, /saldo/);
  assert.deepEqual(await w.care.careTerugRonde(), { open: 1, betaald: 0 });
  saldo = true;
  assert.deepEqual(await w.care.careTerugRonde(), { open: 1, betaald: 1 });
  assert.deepEqual(await w.care.careTerugRonde(), { open: 0, betaald: 0 });
  assert.equal(new Set(w.geld.terug.map(t => t.idem)).size, 1);
  assert.equal(w.berichten.filter(b => /Terugbetaald/.test(b[1])).length, 1);
});

test('annuleert de aanbieder, dan krijgt het lid altijd alles terug; een vreemde zaak kan dat niet', async () => {
  const w = wereld(), ref = await w.boek(1);
  assert.equal((await w.care.careZaakTerug('CLARA', ref, BAAS)).status, 404);
  assert.equal((await w.care.careZaakTerug('ZENITH', ref, BAAS)).teruggave.status, 'betaald');
  assert.equal(w.rij(ref).status, 'geannuleerd');
  assert.equal((await w.care.careZaakTerug('ZENITH', ref, BAAS)).status, 409, 'geen tweede keer');
  const laat = await w.boek(2);
  await w.care.careAnnuleer('user-1', laat);
  assert.equal((await w.care.careZaakTerug('ZENITH', laat, BAAS)).teruggave.status, 'betaald', 'coulance na de termijn');
  assert.equal(w.geld.terug.length, 2);
  const leeg = await w.boek(40, { betaal: false });
  assert.equal((await w.care.careAnnuleer('user-1', leeg)).teruggave, null, 'nooit betaald, dus niets terug');
  assert.equal(w.geld.terug.length, 2);
});

test('een aanbieder sluit het annuleren niet af door een toekomstige afspraak af te ronden', async () => {
  const w = wereld(), ref = await w.boek(72);
  assert.equal(w.care.careAfronden('ZENITH', ref, BAAS).status, 409);
  assert.equal(w.care.careNietVerschenen('ZENITH', { ref }, BAAS).status, 400);
  assert.equal((await w.care.careAnnuleer('user-1', ref)).teruggave.status, 'betaald');
});

test('komt de betaling na de annulering binnen, dan gaat zij terug', async () => {
  let ref; const w = wereld({ wachtBetaal: async () => { if (ref) await w.care.careAnnuleer('user-1', ref); } });
  ref = await w.boek(2, { betaal: false });
  const r = await w.care.careBetaal(w.sess, ref);
  assert.equal(r.teruggave.status, 'betaald', JSON.stringify(r));
  assert.equal(w.geld.terug[0].centen, 9500);
});

test('een pakket: alleen het zorgdeel gaat terug, en niemand betaalt daarna nog het verblijf', async () => {
  const datum = new Date(Date.now() + 5 * 24 * UUR).toISOString().slice(0, 10);
  const pakket = w => w.care.carePakketBoek(w.sess, 'Codenaam', { pakketId: 'herstel', datum, tijd: '11:00' }).pakket;
  const w = wereld(), pb = pakket(w);
  assert.ok((await w.care.carePakketBetaal(w.sess, pb.ref)).ok);
  const v = w.db.data.carePakketBoekingen[0].verdeling;
  await w.care.careAnnuleer('user-1', pb.careRef);
  assert.deepEqual(w.geld.terug.map(t => [t.supplierCode, t.centen]), [['ZENITH', v.zorgCenten]]);

  let ref; const x = wereld({ wachtBetaal: async o => { if (/:zorg$/.test(o.idem)) await x.care.careAnnuleer('user-1', ref); } });
  const p2 = pakket(x); ref = p2.careRef;
  assert.equal((await x.care.carePakketBetaal(x.sess, p2.ref)).status, 409);
  assert.equal((await x.care.carePakketBetaal(x.sess, p2.ref)).status, 409);
  assert.deepEqual(x.geld.betaald.map(o => o.supplierCode), ['ZENITH'], 'het hotel is nooit betaald');
  assert.equal(x.geld.terug.length, 1);
});
