'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/rampbeeld');

function fixture() {
  const db = { data: { suppliers: [
    { code: 'A', name: 'Eigen korps', type: 'politie' },
    { code: 'Z', name: 'Verbonden ziekenhuis', type: 'ziekenhuis' },
    { code: 'B', name: 'Afgeschermd korps', type: 'brandweer' },
    { code: 'X', name: 'Afgeschermd ziekenhuis', type: 'ziekenhuis' },
    { code: 'R', name: 'Restaurant', type: 'restaurant' }
  ], hulp: { keten: { links: [{ a: 'A', b: 'Z', status: 'akkoord' }] },
    eenheden: { A: [{ status: 'vrij' }, { status: 'onderweg' }], B: [{ status: 'vrij' }] },
    meldingen: [{ korps: 'A', status: 'open', tekst: 'Geen persoonsinhoud in feiten' }, { korps: 'B', status: 'open' }],
    bedden: { Z: { totaal: 10, bezet: 3 }, X: { totaal: 100, bezet: 0 } },
    seh: { Z: [{ status: 'wacht', naam: 'GEHEIME PATIENT' }] } } } };
  let modellen = 0, saves = 0;
  const { rampbeeld } = maak({ db, save: () => { saves++; }, findSupplier: code => db.data.suppliers.find(s => s.code === code),
    anthropic: { messages: { create: () => { modellen++; throw Error('Geen model toegestaan'); } } } });
  return { db, rampbeeld, aantallen: () => ({ modellen, saves }) };
}
test('ketenfeiten zijn in beide AI-standen modelvrij, geïsoleerd en zonder besluiten', async () => {
  const oud = process.env.RTG_AI_UIT;
  try {
    for (const stand of ['0', '1']) {
      process.env.RTG_AI_UIT = stand;
      const { db, rampbeeld, aantallen } = fixture(), voor = structuredClone(db.data);
      const r = await rampbeeld.coordinatorAi('A', undefined, 'ketenoverzicht');
      assert.equal(r.ai, false); assert.equal(r.handmatig, false); assert.equal(r.werkkaart, null);
      assert.deepEqual(r.tellingen, { eenhedenVrij: 1, eenhedenIngezet: 1, sehWachtend: 1, meldingenOpen: 1, beddenVerschil: 7 });
      assert.deepEqual(r.ziekenhuizen.map(z => z.code), ['Z']);
      assert.doesNotMatch(JSON.stringify(r), /Afgeschermd|GEHEIME|persoonsinhoud|dichtstbijzijnde/);
      assert.equal(r.voorstellen, undefined); assert.match(r.antwoord, /bevoegde mens/);
      assert.equal((await rampbeeld.coordinatorAi('R', undefined, 'ketenoverzicht')).status, 403);
      assert.equal((await rampbeeld.coordinatorAi('B', undefined, 'ketenoverzicht')).status, 409);
      assert.equal((await rampbeeld.coordinatorAi('A', 'Kies voor mij', 'ketenoverzicht')).status, 422);
      assert.equal((await rampbeeld.coordinatorAi('A', undefined, 'inzet')).status, 422);
      const kantoor = await rampbeeld.coordinatorAi(null, undefined, 'ketenoverzicht');
      assert.equal(kantoor.tellingen.beddenVerschil, 107);
      assert.deepEqual(db.data, voor); assert.deepEqual(aantallen(), { modellen: 0, saves: 0 });
    }
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});
test('ketenfeiten onderscheiden ontbrekende, tegenstrijdige en ongeldige beddenstanden en herstellen', async () => {
  const { db, rampbeeld } = fixture();
  const lees = () => rampbeeld.coordinatorAi('A', undefined, 'ketenoverzicht');
  delete db.data.hulp.bedden.Z;
  let r = await lees(); assert.equal(r.tellingen.beddenVerschil, null); assert.equal(r.ziekenhuizen[0].stand, 'onbekend');
  db.data.hulp.bedden.Z = { totaal: 2, bezet: 3 };
  r = await lees(); assert.equal(r.tellingen.beddenVerschil, null); assert.equal(r.ziekenhuizen[0].stand, 'bronconflict');
  db.data.hulp.bedden.Z = { totaal: '10', bezet: 3 }; assert.equal((await lees()).status, 422);
  db.data.hulp.bedden.Z = { totaal: 10, bezet: 3 }; assert.equal((await lees()).tellingen.beddenVerschil, 7);
  db.data.hulp.bedden.X = { totaal: 'ongeldig', bezet: -1 };
  assert.equal((await lees()).tellingen.beddenVerschil, 7, 'een niet-toegestane bron wordt niet gelezen');
});
