/* DE TELLERS VAN DE VIRUSSCANNER BOTSEN NIET (server/pg/verzoekscanner.js).

   Elke foto telt mee op het techniekscherm. Bewaarden twee mensen tegelijk iets met een foto, dan raakten ze hetzelfde
   getal en kreeg de tweede "laad opnieuw", voor een teller die hij nooit ziet. Nu telt van elk verzoek mee wat het erbij
   telde. De eerste twee toetsen draaien de echte scanner op de echte verzoekgrens (./lib/verzoekdeur.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { opzet, save, state, duurt } = require('./lib/verzoekdeur');
const { voegBijzonderSamen } = require('../server/pg/verzoekbijzonder');
const herkans = require('../server/db/herkans');
const { LAATSTE } = require('../server/kern/antivirus/melden');

const beeld = (kop, n) => 'data:image/png;base64,' + Buffer.concat([Buffer.from(kop), Buffer.alloc(200, n)]).toString('base64');
const png = n => beeld([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], n);
const vals = n => beeld([0xff, 0xd8, 0xff, 0xe0], n);   // een jpeg die zegt een png te zijn: verdacht

async function huis(t) {
  const w = await opzet(t, { fotos: {} }, app => {
    app.use(herkans.terugpunt);
    app.use(require('../server/middleware/malwarescan')({ antivirus: require('../server/kern/antivirus')({ db: state.db, save }) }));
    app.post('/api/foto', async (req, res) => { state.db.data.fotos[req.body.wie] = req.body.beelden.length; save(); await duurt(5); res.json({ ok: true }); });
  });
  w.motor.traag = 10;
  await w.post('/api/foto', { wie: 'eerst', beelden: [png(9)] });
  return w;
}
const samen = async (w, a, b) => {
  const voor = herkans.stand().gegeven;
  const uit = await Promise.all([w.post('/api/foto', { wie: 'anna', beelden: a }), w.post('/api/foto', { wie: 'bram', beelden: b })]);
  return { status: uit.map(r => r.status), rondes: herkans.stand().gegeven - voor };
};

test('twee mensen bewaren tegelijk een foto: allebei meteen goed, en elke foto telt', async t => {
  for (const [b, totaal] of [[[png(2)], 3], [[png(2), png(3)], 4]]) {
    const w = await huis(t);
    assert.deepEqual(await samen(w, [png(1)], b), { status: [200, 200], rondes: 0 });
    const av = w.bewaard('av');
    assert.deepEqual([av.totaal, av.schoon, av.verdacht || 0, av.besmet || 0], [totaal, totaal, 0, 0]);
    assert.deepEqual(w.bewaard('fotos'), { eerst: 1, anna: 1, bram: b.length });
  }
});

test('twee verdachte beelden tegelijk: allebei geteld, en allebei op het bord', async t => {
  const w = await huis(t), uit = await samen(w, [vals(1)], [vals(2)]);
  assert.equal(uit.rondes, 0);
  const av = w.bewaard('av');
  assert.deepEqual([av.totaal, av.schoon, av.verdacht], [3, 1, 2]);
  assert.equal(new Set(av.laatste.map(r => r.sha256)).size, 2);
});

const rij = (naam, extra) => ({ at: '2026-12-29T10:00:00.000Z', naam, verdict: 'verdacht', redenen: [], sha256: naam, bron: '', ...extra });
const stand = (n, laatste = [], extra) => ({ totaal: n, besmet: 0, verdacht: laatste.length, schoon: n - laatste.length, laatste, versie: 1, ...extra });
const voeg = (b, o, h) => voegBijzonderSamen('av', b, o, h);

test('evenveel erbij is twee keer erbij, en de invoer blijft zoals hij was', () => {
  const b = stand(4), o = stand(6), h = stand(6), voor = JSON.stringify([b, o, h]);
  assert.deepEqual(voeg(b, o, h), stand(8));
  assert.equal(JSON.stringify([b, o, h]), voor);
});

test('de laatste treffers: van ons vooraan, die van de ander erbij, een oude niet dubbel, en niet meer dan het bord houdt', () => {
  const oud = rij('oud'), b = stand(1, [oud]);
  const uit = voeg(b, stand(2, [rij('ons'), oud]), stand(2, [rij('hun'), oud]));
  assert.deepEqual(uit.laatste.map(r => r.naam), ['ons', 'hun', 'oud']);
  // dezelfde regel twee keer is twee treffers
  assert.equal(voeg(b, stand(2, [oud, oud]), b).laatste.length, 2);
  const vol = Array.from({ length: LAATSTE }, (_, i) => rij('v' + i));
  const kort = voeg(stand(50, vol), stand(51, [rij('ons'), ...vol.slice(0, -1)]), stand(51, [rij('hun'), ...vol.slice(0, -1)])).laatste;
  assert.equal(kort.length, LAATSTE);
  assert.deepEqual(kort.slice(0, 3).map(r => r.naam), ['ons', 'hun', 'v0']);
});

test('elke soort telt op, ook besmet', () => {
  const soort = (besmet, verdacht, schoon) => ({ ...stand(besmet + verdacht + schoon), besmet, verdacht, schoon });
  assert.deepEqual(voeg(soort(1, 1, 1), soort(3, 1, 2), soort(2, 4, 1)), soort(4, 4, 2));
});

test('een bord dat nog niet bestond, begint bij nul', () => {
  assert.deepEqual(voeg(undefined, stand(1), stand(2)), stand(3));
});

test('de versie van de definities telt niet op: een wijziging blijft staan, twee verschillende botsen', () => {
  assert.equal(voeg(stand(1), stand(1, [], { versie: 2 }), stand(2)).versie, 2);
  assert.throws(() => voeg(stand(1), stand(1, [], { versie: 2 }), stand(1, [], { versie: 3 })), { code: 'PG_REQUEST_CONFLICT' });
});
