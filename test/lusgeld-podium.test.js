/* EEN KAARTJE VAN RTG PODIUM WAARVAN HET ANTWOORD OP DE BETALING WEGVIEL, en wie er door te
   blokkeren geld terugkrijgt (nalezen van 31 december 2026). De echte kern van het Podium, met
   een nagemaakte RTG Pay die net als de echte per sleutel een keer boekt.

   Draai los: node --test test/lusgeld-podium.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const klok = require('../server/lib/klok');
const UUR = 3600000, over = u => new Date(klok.nu() + u * UUR).toISOString();

function wereld() {
  const h = { mis: null, geld: { m: 0, k: 0 }, bon: {}, post: [], sleutels: [] };
  const db = { data: { blocks: [], podiumKanalen: [{ id: 'P', key: 'user-1', naam: 'Zaal', zone: 'evenement', status: 'goedgekeurd', kaartCenten: 500, evenement: { id: 'e1', titel: 'Avond', start: over(48), stand: 'gepland', terugUur: null } }] } };
  const pay = { rekLid: c => c, saldoVan: () => h.saldo ?? 9999,
    ontvangstStuur: a => (h.bon[a.van + a.idem] === a.centen + a.aanCodenaam && !h.stil ? { ok: true } : null),
    stuur: async a => { h.sleutels.push(a.idem);
      if (h.mis === 'nee') return { status: 402, error: 'Te weinig saldo.' };
      if (h.saldo < a.centen && a.van === 'm') return { status: 402, error: 'x' };
      if (!h.bon[a.van + a.idem]) { h.bon[a.van + a.idem] = a.centen + a.aanCodenaam; h.geld[a.van] -= a.centen; h.geld[a.aanCodenaam] += a.centen; }
      else if (h.bon[a.van + a.idem] !== a.centen + a.aanCodenaam) return { status: 409, error: 'Al gebruikt.' };
      if (h.mis === 'weg') throw new Error('verbinding weg');
      return { ok: true, saldo: 1 }; } };
  const lid = { id: 1, verified: 'verified' }, vind = () => lid;
  const P = require('../server/kern/podium').maakPodium({ db, save() {}, crypto: require('crypto'), codenaamVan: k => (k === 'user-1' ? 'm' : 'k'), keyVanCodenaam: async () => null, leeftijdVan: () => 40,
    accounts: { getById: vind, byId: vind, userById: vind, getUserById: vind, getMemberState: () => ({ geboren: '1980-01-01' }) }, sseToCustomer() {}, sseToOffice() {}, notify: (k, n) => h.post.push([k, n.body]), nieuwWerk() {}, pay, schoon: x => String(x || ''), findSupplier: () => null });
  const k = () => db.data.podiumKanalen[0];
  return Object.assign(h, { db, k, P, koop: (idem = 'a', key = 'user-2') => P.podiumToegang.kaartje(key, 'P', idem), later: async () => P.podiumEvenement.naloop(), mijn: () => P.podiumKanalen('user-2', 'evenement').kaartjes,
    oud() { for (const p of k().kaartPogingen || []) p.at = over(-1); } });
}
/* De betaling lukt, het antwoord valt weg en het bewijs is er nog niet. */
async function kwijt(h, idem = 'a') { h.mis = 'weg'; h.stil = true; const r = await h.koop(idem).catch(() => ({ status: 500 })); h.mis = null; h.stil = false; h.oud(); return r; }

test('betaald en het antwoord weg: de koper leest dat het niet zeker is, en krijgt vanzelf zijn kaartje', async () => {
  const h = wereld(), r = await kwijt(h); assert.equal(r.status, 503); assert.doesNotMatch(r.error, /niets/);
  h.stil = true; await h.later();
  assert.deepEqual(h.mijn().map(x => x.stand), ['onzeker']); assert.match(h.mijn()[0].waarom, /niet bevestigd/);
  h.stil = false; await h.later(); await h.later();
  assert.deepEqual([h.mijn().length, h.mijn()[0].stand, h.k().verdiend, h.geld.k], [1, 'geldig', 500, -500]);
  assert.equal((await h.koop('b')).status, 409, 'hij heeft al een kaartje'); assert.equal(h.geld.k, -500);
});

test('nog een tik met dezelfde sleutel geeft hetzelfde kaartje, ook na een andere prijs', async () => {
  const h = wereld(); await kwijt(h); h.k().kaartCenten = 700; for (const p of h.k().kaartPogingen) p.at = over(0);
  assert.equal((await h.koop('a')).ok, true); assert.equal((await h.koop('a')).ok, true);
  assert.deepEqual([h.k().kaartVerkoop.length, h.k().kaartVerkoop[0].centen, h.geld.k, h.k().kaartPogingen], [1, 500, -500, undefined]);
});

test('de maker annuleert terwijl een betaling zonder antwoord openstaat: ook die koper krijgt zijn geld, een keer', async () => {
  const h = wereld(); await kwijt(h); assert.equal((await h.P.podiumEvenement.afgelasten('user-1')).ok, true); assert.equal(h.geld.k, 0);
  const laat = wereld(); await kwijt(laat); assert.deepEqual(laat.P.podiumEvenement.onzeker('user-2'), []); laat.stil = true; await laat.P.podiumEvenement.afgelasten('user-1'); assert.equal(laat.geld.k, -500);
  laat.stil = false; await laat.later(); await laat.later(); assert.equal(laat.geld.k, 0); assert.equal(laat.mijn()[0].stand, 'terug');
  const weg = wereld(); await kwijt(weg); await weg.P.podiumEvenement.weggaan('user-1'); assert.equal(weg.geld.k, 0, 'ook als de maker zijn account wist');
});

test('twee keer betaald, of pas na de uitzending gevonden: het geld gaat terug en het eerste kaartje blijft', async () => {
  const h = wereld(); await kwijt(h); h.stil = true; assert.equal((await h.koop('b')).ok, true); h.stil = false; await h.later();
  assert.deepEqual([h.geld.k, h.k().verdiend, h.mijn().map(x => x.stand).sort()], [-500, 500, ['geldig', 'terug']]); assert.ok(h.k().kaartjes['user-2']);
  const na = wereld(); await kwijt(na); na.k().evenement.uitgezonden = true; await na.later(); assert.equal(na.geld.k, 0);
  const krap = wereld(); await kwijt(krap); krap.k().evenement.uitgezonden = true; krap.saldo = 0; await krap.later();
  assert.equal(krap.mijn()[0].kanTerug, true, 'heeft de maker te weinig, dan blijft het geld openstaan'); assert.equal(krap.k().kaartjes, undefined);
});

test('RTG Pay zegt nee: er blijft niets openstaan, en de sleutel van een ander kanaal is geen bewijs', async () => {
  const h = wereld(); h.mis = 'nee'; assert.equal((await h.koop()).status, 402); assert.deepEqual([h.k().kaartPogingen, h.mijn()], [undefined, []]);
  h.mis = null; h.bon['kpodiumkaart:x'] = '900ander'; assert.equal((await h.koop('x')).status, 409); assert.equal(h.mijn().length, 0);
});

test('een blokkade geeft alleen geld terug als de maker haar zette', async () => {
  const h = wereld(); await h.koop(); h.db.data.blocks.push({ door: 'user-2', doel: 'user-1' });
  assert.equal(h.mijn()[0]?.kanTerug, false); assert.equal((await h.P.podiumEvenement.kaartjeTerug('user-2', h.k().kaartVerkoop[0].id)).status, 409);
  h.db.data.blocks = [{ door: 'user-1', doel: 'user-2' }]; assert.equal((await h.P.podiumEvenement.kaartjeTerug('user-2', h.k().kaartVerkoop[0].id)).ok, true); assert.equal(h.geld.k, 0);
});
