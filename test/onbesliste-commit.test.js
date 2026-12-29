/* HET ANTWOORD OP DE VASTLEGGING RAAKT WEG (server/db/terugdraaien.js, `commitFout`).

   De database heeft het verzoek dan misschien wel vastgelegd. Een bestand waar die rij naar wijst, mag dan niet weg.
   Zegt de database zelf nee, dan is het nee, en gaat het bestand wel. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
process.env.RTG_VAULT_KEY = process.env.RTG_VAULT_KEY || crypto.randomBytes(32).toString('hex');
const { wachtOpWaarde } = require('./helper');
const { opzet, save, state } = require('./lib/verzoekdeur');
const { alsNietVast, alsZekerNiet, houdRij } = require('../server/db/terugdraaien');
const db = state.db;

async function wereld(t, begin, handler) {
  let stand, laadAlles;
  const w = await opzet(t, begin, (app, stap, o) => {
    ({ stand } = o); ({ laadAlles } = o.motor);
    app.post('/api/doe', async (req, res) => { const uit = (await handler(req.body, stap)) || {}; save(); res.status(uit.status || 200).json(uit); });
  });
  w.motor.laadAlles = laadAlles;   // het herstel leest echt opnieuw uit de database
  return { ...w, stand };
}
const map = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-onbeslist-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

for (const [hoe, code, blijft] of [['de lijn valt weg', 'ECONNRESET', true], ['de database gaat uit', '57P01', true],
  ['de verbinding breekt', '08006', true], ['de lijn is al dicht', 'EPIPE', true], ['de database zegt zelf nee', '40001', false]])
  for (const vroeg of [false, true])
    test(hoe + (vroeg ? ' bij een stap halverwege' : ' aan het eind') + ': wat niet over te doen is ' + (blijft ? 'blijft staan' : 'draait terug'), async t => {
      const log = [], uploads = new Map([['u', { src: 'foto' }]]);
      const w = await wereld(t, { boek: [], los: {} }, async (_b, stap) => {
        alsNietVast(() => log.push('volgt')); alsZekerNiet(() => log.push('weg'));
        houdRij(uploads, 'u', { volgt: true }); uploads.delete('u');
        db.data.boek.push({ id: 1 });
        if (vroeg) await stap('los', b => { b.x = 1; });
      });
      w.stand.antwoordWeg = code;
      assert.ok((await w.post('/api/doe')).status >= 500);
      assert.deepEqual(log, blijft ? ['volgt'] : ['weg', 'volgt']);
      assert.equal(uploads.has('u'), !blijft);
    });

test('een fout voor de COMMIT is zeker: dan gaat alles terug', async t => {
  const log = [], w = await wereld(t, { boek: [] }, () => { alsZekerNiet(() => log.push('weg')); db.data.boek.push({ id: 1 }); });
  w.stand.faal = sql => sql.startsWith('INSERT INTO kv');
  assert.ok((await w.post('/api/doe')).status >= 500);
  assert.deepEqual(log, ['weg']);
});

test('een mailbijlage waarvan de rij er wel staat, houdt haar bestand', async t => {
  const dir = map(t); let post;
  const w = await wereld(t, { mailBijlagen: { rijen: [] } }, () => {
    post = post || require('../server/kern/mailbijlage')({ db, save, crypto, dir, antivirus: { verwerk: () => ({ verdict: 'schoon' }) } });
    post.verwerk('bericht', [{ naam: 'factuur.pdf', soort: 'application/pdf', inhoud: Buffer.from('de factuur') }]);
  });
  const opSchijf = () => fs.readdirSync(path.join(dir, 'mailbijlagen')).length;
  w.stand.antwoordWeg = 'ECONNRESET';
  assert.ok((await w.post('/api/doe')).status >= 500);
  const [rij] = w.bewaard('mailBijlagen').rijen;
  assert.ok(fs.existsSync(path.join(dir, 'mailbijlagen', rij.ref)));
  assert.equal(opSchijf(), 1);
});

test('een bestand definitief uit de kluis: de opdracht ligt in dezelfde vastlegging, en een volgende ronde maakt haar af', async t => {
  const dir = map(t), bytes = require('../server/kern/bestanden-bytes')({ dir, crypto }), ref = bytes.schrijfBytes(Buffer.from('paspoort'));
  const oud = bytes.schrijfBytes(Buffer.from('vorige versie'));
  let kluis, rest;
  const w = await wereld(t, { vergeetRest: [], bestanden: { 'lid:l': { mappen: [], items: [{ id: 'b', naam: 'p.pdf', ref, bytes: 1, weg: true, wegOp: new Date().toISOString(), versies: [{ ref: oud, bytes: 1 }] }] } } }, async ({ veeg }, stap) => {
    if (veeg) { await rest.hervat(); return {}; }
    if (!kluis) {
      kluis = require('../server/kern/bestanden').maakBestanden({ db, save, crypto, schoon: x => String(x || ''), keyVanCodenaam: () => null, codenaamVan: k => k,
        sseToCustomer() {}, dir, antivirus: { verwerk: () => ({ verdict: 'schoon' }) }, bijeen: f => f(), inBundel: () => false });
      rest = require('../server/kern/vergeten/rest')({ db, inSlot: doe => stap({ vergeetRest: 'lijst' }, doe), weg: { kluis: naam => bytes.wisBytes(naam) } });
      kluis.koppelRest(rest);
    }
    return kluis.bestandenWis('l', 'b');
  });
  w.stand.antwoordWeg = 'ECONNRESET';
  assert.ok((await w.post('/api/doe')).status >= 500);
  assert.equal(w.bewaard('bestanden')['lid:l'].items.length, 0, 'de rij is weg');
  assert.deepEqual(w.bewaard('vergeetRest').map(o => o.stukken.map(s => [s.soort, s.wat])), [[['kluis', ref], ['kluis', oud]]]);
  assert.ok(bytes.leesBytes(ref), 'de bytes staan er nog');
  await wachtOpWaarde(async () => (await w.post('/api/doe', { veeg: true })).status === 200);   // de opslag is hersteld, en de bewaarveger komt langs
  assert.deepEqual([bytes.leesBytes(ref), bytes.leesBytes(oud), w.bewaard('vergeetRest')], [null, null, []]);
});

test('een bestand uit de kluis zonder storing: bytes en opdracht zijn allebei weg', async t => {
  const dir = map(t), bytes = require('../server/kern/bestanden-bytes')({ dir, crypto }), refs = [1, 2].map(i => bytes.schrijfBytes(Buffer.from('b' + i)));
  let kluis;
  const items = refs.map((ref, i) => ({ id: 'b' + i, naam: 'p' + i, ref, bytes: 1, weg: true, wegOp: new Date().toISOString(), versies: [] }));
  const w = await wereld(t, { vergeetRest: [], bestanden: { 'lid:l': { mappen: [], items } } }, async (_b, stap) => {
    kluis = require('../server/kern/bestanden').maakBestanden({ db, save, crypto, schoon: x => String(x || ''), keyVanCodenaam: () => null, codenaamVan: k => k,
      sseToCustomer() {}, dir, antivirus: { verwerk: () => ({ verdict: 'schoon' }) }, bijeen: f => f(), inBundel: () => false });
    kluis.koppelRest(require('../server/kern/vergeten/rest')({ db, inSlot: doe => stap({ vergeetRest: 'lijst' }, doe), weg: { kluis: naam => bytes.wisBytes(naam) } }));
    return kluis.bestandenLeegPrullenbak ? kluis.bestandenLeegPrullenbak('l') : kluis.bestandenPrullenbakLeeg('l');
  });
  assert.equal((await w.post('/api/doe')).status, 200);
  await wachtOpWaarde(() => w.bewaard('vergeetRest').length === 0);
  assert.deepEqual(refs.map(bytes.leesBytes), [null, null]);
});
