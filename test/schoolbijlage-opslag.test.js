/* Een foto bij schoolwerk raakt nooit zoek, ook niet op PostgreSQL. Daar bewaart een verzoek pas aan het eind; gaat het
   dan niet door, dan stond er een bestand waar niemand van wist. De verwijzing ligt daarom vast voordat het bestand er
   is, en de veeg vindt het terug. De module en de opslaglaag zijn echt; de klas, de scanner en de mediaopslag zijn
   nagespeeld (./lib/verzoekopslag.js). Draai los: node --test test/schoolbijlage-opslag.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { opslag, db } = require('./lib/verzoekopslag');
const context = require('../server/db/verzoekcontext');
const state = require('../server/db/state');
const { nuVast } = require('../server/db/blijvend');
const { eigenVeld } = require('../server/kern/util');

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function school(extra = {}) {
  const o = opslag({ foundation: { scholen: {}, klassen: { K1: { code: 'K1', opdrachten: [{ id: 'o1', titel: 'Vulkaan', status: 'open', magBijlagen: true }] } },
    gezinnen: { G1: { profielen: { p1: { naam: 'Aya' } } } } } });
  const bestanden = new Map(), routes = {}, nu = () => new Date().toISOString(); let nr = 0;
  const media = { reserveerPrive: () => 'prive-' + (++nr) + '.png', wisPrive: async ref => { bestanden.delete(ref); },
    schrijfPrive: async (ref, bytes) => { bestanden.set(ref, bytes); if (extra.na) await extra.na(o); } };
  const f = () => db.data.foundation, brug = { opslag: { media, scan: async () => null }, veeg: null, vast: () => nuVast(o.stap, { foundation: 'kaart' }) };
  require('../server/school/opdracht-bijlage')({ router: { post: (pad, fn) => { routes[pad] = fn; } }, save: () => context.noteerSave(), rid: () => 'b' + (++nr), nu, eigenVeld,
    klasVan: () => null, klasLeerling: () => ({ k: f().klassen.K1, l: { sleutel: 'G1:p1' } }), K: () => f().klassen, S: () => f().scholen, G: () => f().gezinnen, bijlageBrug: brug },
  { opdrachtVan: k => ({ o: k.opdrachten[0] }) });
  const kies = () => o.verzoek(async () => {
    const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.lijf = b; return this; } };
    await routes['/school/opdracht/bijlage/kies']({ body: { dataUrl: 'data:image/png;base64,' + PNG } }, res);
    return res;
  }, { geweigerd: r => r.code !== 200 });
  const rijen = () => Object.values(o.bewaard('foundation').klassen.K1.opdrachten[0].bijlagen || {});
  return { o, brug, bestanden, kies, rijen };
}

test('een gekozen foto staat klaar, met zijn verwijzing', async () => {
  const s = school(), r = await s.kies();
  assert.equal(r.code, 200, r.lijf && r.lijf.error);
  assert.deepEqual(s.rijen().map(b => [b.klaar, s.bestanden.has(b.ref)]), [[true, true]]);
});

test('gaat het verzoek aan het eind niet door, dan weet de veeg toch welk bestand er staat', async () => {
  // terwijl het bestand geschreven wordt, verandert een andere server dezelfde rij
  const s = school({ na: o => o.ander('foundation', f => { for (const b of Object.values(f.klassen.K1.opdrachten[0].bijlagen)) b.klaar = 'elders'; }) });
  await assert.rejects(s.kies(), e => e.code === 'PG_REQUEST_CONFLICT');
  assert.equal(s.bestanden.size, 1, 'het bestand was al geschreven');
  assert.deepEqual(s.rijen().map(b => s.bestanden.has(b.ref)), [true], 'en de verwijzing staat vast');
  await s.o.motor.haalNieuwer(state.getRuweData());
  await s.o.verzoek(() => { delete db.data.foundation.gezinnen.G1; context.noteerSave(); });
  assert.equal(await s.o.verzoek(() => s.brug.veeg()), 1);
  assert.equal(s.bestanden.size, 0, 'met het gezin is ook dit bestand weg');
});
