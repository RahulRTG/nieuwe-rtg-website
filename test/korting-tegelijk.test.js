/* VEEL GASTEN MET DEZELFDE KORTINGSCODE TEGELIJK (server/pg/verzoekkorting.js en server/kern/eten/kortingscode.js).

   Zij tellen allemaal in een rij. Dat mag geen "laad opnieuw" geven zolang er genoeg over is, en bij het laatste
   gebruik krijgt er precies een hem. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opzet, save, state } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');
const { voegKortingSamen } = require('../server/pg/verzoekkorting');

const COL = 'etenKortingGebruik', K = 'Z|KERST';
async function wereld(t, grenzen, begin = { [COL]: {}, bestellingen: [] }) {
  const korting = { code: 'KERST', geldigTot: '2999-01-01', maxGebruik: 100, perLid: 1, ...grenzen };
  let k, rondes = 0, wachten = 0, door = [];
  // allemaal hebben zij de stand gezien voordat de eerste vastlegt
  const samenOp = n => (++wachten < n ? new Promise(r => door.push(r)) : door.forEach(r => r()));
  const w = await opzet(t, begin, (app, stap) => {
    k = require('../server/kern/eten/kortingscode')({ db: state.db, crypto, bewerkCollectie: stap });
    app.use(herkans.terugpunt);
    app.post('/api/bestel', async (req, res) => {
      rondes++;
      const { lid, rek, n } = req.body, c = await k.claim({ zaak: 'Z', korting, lidKey: lid, rekeningId: rek });
      if (!c.ok) return res.status(409).json({ reden: c.reden });
      if (wachten < n) await samenOp(n);
      state.db.data.bestellingen.push({ id: rek }); save(); res.json({ ok: true });
    });
    app.post('/api/terug', async (req, res) => { await k.laat({ zaak: 'Z', code: 'KERST', rekeningId: req.body.rek }); res.json({ ok: true }); });
  });
  w.motor.traag = 5;
  const samen = lijst => Promise.all(lijst.map(([lid, rek]) => w.post('/api/bestel', { lid, rek, n: lijst.length })));
  return { ...w, samen, rij: () => w.bewaard(COL)[K], rondes: () => rondes };
}

test('twintig gasten tegelijk: allemaal korting, geen nieuwe ronde, en de telling klopt', async t => {
  const w = await wereld(t, {});
  const uit = await w.samen(Array.from({ length: 20 }, (_, i) => ['lid' + i, 'rek' + i]));
  assert.deepEqual(uit.map(r => r.status), Array(20).fill(200));
  assert.equal(w.rondes(), 20, 'niemand hoefde opnieuw');
  assert.equal(w.rij().gebruik, 20);
  assert.deepEqual([Object.keys(w.rij().rekeningen).length, Object.values(w.rij().perLid).join('')], [20, '1'.repeat(20)]);
  await Promise.all([0, 1, 2].map(i => w.post('/api/terug', { rek: 'rek' + i })));
  assert.deepEqual([w.rij().gebruik, Object.keys(w.rij().rekeningen).length], [17, 17], 'drie tegelijk teruggegeven');
});

test('het laatste gebruik gaat naar precies een gast, en de ander hoort dat de code op is', async t => {
  const w = await wereld(t, { maxGebruik: 3 });
  const uit = await w.samen(['a', 'b', 'c', 'd', 'e'].map(l => [l, 'r-' + l]));
  assert.equal(uit.filter(r => r.status === 200).length, 3);
  assert.deepEqual(uit.filter(r => r.status !== 200).map(r => r.body.reden), ['op', 'op']);
  assert.deepEqual([w.rij().gebruik, w.bewaard('bestellingen').length], [3, 3]);
});

test('een lid dat tegelijk twee keer bestelt, krijgt hem een keer', async t => {
  const w = await wereld(t, {});
  const uit = await w.samen([['lid', 'r1'], ['lid', 'r2']]);
  assert.deepEqual(uit.map(r => r.body.reden || 'ok').sort(), ['ok', 'per-lid']);
  assert.equal(w.rij().gebruik, 1);
});

const rij = (gebruik, perLid, rekeningen, extra) => ({ [K]: { gebruik, perLid, rekeningen, ...extra } });
test('dezelfde rekening aan twee kanten is een botsing, en een vreemde rij gaat langs de strenge weg', () => {
  const leeg = rij(0, {}, {}), een = rij(1, { a: 1 }, { r: { lid: 'a', at: '1' } }), ander = rij(1, { b: 1 }, { r: { lid: 'b', at: '2' } });
  assert.throws(() => voegKortingSamen(leeg, een, ander), { code: 'PG_REQUEST_CONFLICT' });
  assert.throws(() => voegKortingSamen(een, leeg, rij(1, { a: 1 }, { r: { lid: 'a', at: '9' } })), { code: 'PG_REQUEST_CONFLICT' });
  assert.throws(() => voegKortingSamen(leeg, een, { [K]: null }), { code: 'PG_REQUEST_CONFLICT' });
  assert.deepEqual(voegKortingSamen(een, een, leeg), rij(0, { a: 0 }, {}), 'wat de ander teruggaf, blijft terug');
  assert.deepEqual(voegKortingSamen({}, { 'Y|X': een[K] }, leeg), { ...leeg, 'Y|X': een[K] }, 'een andere code staat los');
  const naam = JSON.parse('{"__proto__":{"lid":"a","at":"1"}}');
  const uit = voegKortingSamen(leeg, rij(1, { a: 1 }, naam), ander)[K];
  assert.deepEqual(Object.keys(uit.rekeningen).sort(), ['__proto__', 'r']);
  assert.deepEqual([uit.gebruik, uit.perLid], [2, { a: 1, b: 1 }]);
});
