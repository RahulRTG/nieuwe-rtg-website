/* HET ACCOUNT EN DE IDENTITEITSMAP (kern/vergeten/account.js en opzet/vergeetrest.js).

   Een paspoortscan die niet weg wil, mag nooit stil als gewist gelden. Sinds de wissing in een
   PostgreSQL-commit landt, gaan de scans daarna: zij staan in een opdracht die blijft staan en
   opnieuw gaat tot het echt gelukt is (kern/vergeten/rest.js, test/vergeten-rest.test.js). Hier
   staat dat de scans altijd in die opdracht komen, en dat de weg zelf strikt is. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { maakIdentiteitsmap } = require('../server/identiteitsmap');
const maakAccount = require('../server/kern/vergeten/account');
const maakRest = require('../server/kern/vergeten/rest');

function wereld(t, map) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wisgrens-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const weg = [], gezin = [], db = { data: {} }, id = maakIdentiteitsmap(map ? map(dir) : dir);
  const accounts = { deleteUser: (n) => weg.push(n), wisDoetMee: () => false };
  const rest = maakRest({ db, inSlot: async (werk) => werk(db.data),
    // dezelfde weg als opzet/vergeetrest.js
    weg: { scans(n) { id.wisGepland(n, id.planWissen(n)); if (id.heeftNog(n)) throw new Error('er staat nog een identiteitsbewijs'); }, account: (n) => accounts.deleteUser(n) } });
  const api = maakAccount({ kern: { rtf: { vergeetAccount: (n) => gezin.push(n) } }, accounts });
  const wis = async () => {
    const teWissen = new Set(); api.wisAccount({ account: { id: 7 } }, teWissen);
    const fout = console.error; console.error = () => {};
    try { await rest.maakAf(rest.leg(teWissen)); } finally { console.error = fout; }
  };
  return { dir, weg, gezin, db, rest, accounts, api, wis };
}
const open = (w) => (w.db.data.vergeetRest || []).length;

test('de opdracht noemt altijd de scans; het account alleen als het niet met de commit meegaat', (t) => {
  const w = wereld(t), teWissen = new Set();
  w.api.wisAccount({ account: { id: 7 } }, teWissen);
  assert.deepEqual([...teWissen], [{ soort: 'scans', wat: 7 }, { soort: 'account', wat: 7 }]);
  assert.deepEqual([w.weg, w.gezin], [[], [7]], 'voor de commit bestaat het account nog');
  w.accounts.wisDoetMee = () => true; teWissen.clear();
  w.api.wisAccount({ account: { id: 7 } }, teWissen);
  assert.deepEqual([[...teWissen], w.weg], [[{ soort: 'scans', wat: 7 }], [7]]);
  teWissen.clear(); w.api.wisAccount({}, teWissen); assert.equal(teWissen.size, 0);
});
test('een onleesbare identiteitsmap telt nooit als gewist: de opdracht blijft staan', async (t) => {
  const w = wereld(t, (dir) => { const p = path.join(dir, 'geen-map'); fs.writeFileSync(p, 'synthetisch'); return p; });
  await w.wis();
  assert.equal(open(w), 1);
  assert.deepEqual(w.db.data.vergeetRest[0].stukken[0], { soort: 'scans', wat: 7 });
});
test('niet-wisbare identiteitsbytes houden de opdracht open; na herstel gaan ze alsnog, en een ander account blijft', async (t) => {
  const w = wereld(t), p = path.join(w.dir, '7-selfie-1.jpg'), ander = path.join(w.dir, '70-1.jpg');
  fs.mkdirSync(p); fs.writeFileSync(ander, 'ander synthetisch account');
  await w.wis();
  assert.equal(open(w), 1); assert.equal(fs.existsSync(p), true);
  fs.rmdirSync(p); fs.writeFileSync(p, 'synthetische selfie');
  assert.equal(await w.rest.hervat(), 1);
  assert.deepEqual([open(w), fs.existsSync(p), fs.existsSync(ander)], [0, false, true]);
});
test('een ontbrekende identiteitsmap blokkeert een geldige accountwissing niet', async (t) => {
  const w = wereld(t, (dir) => path.join(dir, 'ontbreekt'));
  await w.wis();
  assert.deepEqual([w.weg, open(w)], [[7], 0]);
});
