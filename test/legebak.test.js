/* EEN LEGE BAK IS GEEN WIJZIGING (server/db/legebak.js) -- en al het andere wel.

   De responsepoort van PostgreSQL weigert een geslaagd antwoord dat iets
   veranderde zonder save(). Deze regel maakt daar een uitzondering op, en een
   uitzondering op zo'n poort hoort klein te blijven. Dit bestand houdt dus vooral
   vast wat er NIET doorheen mag: een stand, een vlag, een weggehaalde regel.

   Zonder database: de poort zelf draait hier echt, alleen de motor erachter is
   nagespeeld. Met een database: test/verse-database.pg.test.js.
   Draai los: node --test test/legebak.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const web = require('../server/web');
const state = require('../server/db/state');
const context = require('../server/db/verzoekcontext');
const maakGrens = require('../server/db/postgres-verzoeken');
const { isLegeBak } = require('../server/db/legebak');

const NIETS = Symbol('de sleutel bestaat niet');
const w = (basis, na) => ({ sleutel: 'x', basisBestaat: basis !== NIETS, basisJson: basis === NIETS ? null : JSON.stringify(basis),
  waardeBestaat: na !== NIETS, waardeJson: na === NIETS ? null : JSON.stringify(na) });

test('leegte toevoegen telt niet mee, ook niet diep in een bestaande bak', () => {
  for (const [wat, basis, na] of [
    ['een lege lijst', NIETS, []],
    ['een lege kaart', NIETS, {}],
    ['een kaart met lege vakken', NIETS, { rijen: [], perLid: {}, laatst: null, diep: { a: [], b: {} } }],
    ['een leeg vak erbij', { rijen: [1], stand: 'aan' }, { rijen: [1], stand: 'aan', nieuw: {} }],
    ['een leeg vak in een rij van een lijst', [{ id: 'a' }, { id: 'b' }], [{ id: 'a', log: [] }, { id: 'b' }]],
    ['de sleutels in een andere volgorde', { a: 1, b: 2 }, { b: 2, a: 1, c: [] }]
  ]) assert.equal(isLegeBak(w(basis, na)), true, wat);
});

test('elke stand, elke vlag en alles wat verdwijnt blijft een wijziging', () => {
  for (const [wat, basis, na] of [
    ['een vlag die uit staat', NIETS, { aan: false }],
    ['een vlag die aan staat', NIETS, { aan: true }],
    ['een teller op nul', NIETS, { som: 0 }],
    ['een lege tekst', NIETS, { naam: '' }],
    ['een lijst met een lege kaart erin', NIETS, [{}]],
    ['een lijst met null erin', NIETS, [null]],
    ['een getal in de lijst', NIETS, [0]],
    ['een vak met een stand erbij', { rijen: [] }, { rijen: [], stand: 'dicht' }],
    ['een andere waarde', { stand: 'aan' }, { stand: 'uit' }],
    ['een waarde die leeg wordt', { stand: 'aan' }, { stand: null }],
    ['een kaart die leeg wordt', { a: { b: 1 } }, { a: {} }],
    ['een lijst die leeg wordt', { rijen: [1] }, { rijen: [] }],
    ['een regel minder', [1, 2], [1]],
    ['een lege regel erbij', [1], [1, null]],
    ['een andere volgorde', [1, 2], [2, 1]],
    ['een sleutel die verdwijnt', { a: 1, b: [] }, { a: 1 }],
    ['een lijst die een kaart wordt', [], {}],
    ['null dat een lijst wordt', { a: null }, { a: [] }],
    ['de hele bak weg', { a: [] }, NIETS]
  ]) assert.equal(isLegeBak(w(basis, na)), false, wat);
});

async function opPoort(t, werk) {
  const commits = [];
  const motor = { pool: { query: async () => ({ rows: [] }) }, laadAlles: async () => ({}), openstaandeWijzigingen: () => [],
    commitVerzoek: async (data, wijzigingen) => {
      commits.push(wijzigingen.map(x => x.sleutel));
      for (const x of wijzigingen) data[x.sleutel] = JSON.parse(x.waardeJson);
      return { geschreven: wijzigingen.length };
    } };
  const grens = maakGrens({ store: 'postgres', db: state.db, state, motor: () => motor, slot: fn => fn(), basisKlaar: () => true });
  grens.gestart();
  const app = web(); app.use(grens.middleware());
  werk(app);
  const srv = await new Promise((ja, nee) => { const s = app.listen(0, '127.0.0.1', () => ja(s)); s.on('error', nee); });
  t.after(async () => { grens.stop(); srv.closeAllConnections(); await new Promise(r => srv.close(r)); });
  const vraag = async (methode, pad) => {
    const r = await fetch('http://127.0.0.1:' + srv.address().port + pad, { method: methode, signal: AbortSignal.timeout(5000) });
    return { status: r.status, tekst: await r.text() };
  };
  return { commits, vraag };
}

test('de poort: een lezer mag een lege bak klaarleggen, en die wordt nergens bewaard', async t => {
  state.setRuweData({ bestaand: { rijen: [1] } });
  const { commits, vraag } = await opPoort(t, app => {
    app.post('/api/lezer', (_req, res) => {
      const d = state.db.data;
      if (!d.nieuweBak) d.nieuweBak = { rijen: [], perLid: {} };
      if (!d.bestaand.log) d.bestaand.log = [];
      res.json({ ok: true, rijen: d.nieuweBak.rijen.length });
    });
  });
  for (const keer of ['de eerste', 'en de tweede']) {
    const r = await vraag('POST', '/api/lezer');
    assert.equal(r.status, 200, keer + ' keer: ' + r.tekst);
  }
  assert.deepEqual(commits, [], 'er is niets om te bewaren');
  assert.deepEqual(state.getRuweData(), { bestaand: { rijen: [1] } }, 'en de gedeelde stand is niet geraakt');
});

test('de poort: een ingerichte standaard zonder save() strandt nog steeds', async t => {
  state.setRuweData({ bestaand: { rijen: [1] } });
  const { commits, vraag } = await opPoort(t, app => {
    app.post('/api/stand', (_req, res) => { state.db.data.nieuweBak = { rijen: [], aan: false }; res.json({ ok: true }); });
    app.post('/api/weg', (_req, res) => { state.db.data.bestaand.rijen.length = 0; res.json({ ok: true }); });
    // een lege bak dekt een echte wijziging in een ANDERE collectie niet af
    app.post('/api/beide', (_req, res) => { state.db.data.leeg = []; state.db.data.bestaand.rijen.push(2); res.json({ ok: true }); });
  });
  for (const pad of ['/api/stand', '/api/weg', '/api/beide']) {
    const r = await vraag('POST', pad);
    assert.equal(r.status, 500, pad); assert.match(r.tekst, /opslagbevestiging/);
  }
  assert.deepEqual(commits, []);
  assert.deepEqual(state.getRuweData(), { bestaand: { rijen: [1] } });
});

test('de poort: wie wel bewaart, bewaart ook zijn lege bak', async t => {
  state.setRuweData({});
  const { commits, vraag } = await opPoort(t, app => {
    app.post('/api/schrijver', (_req, res) => {
      state.db.data.leegVak = []; state.db.data.echt = [{ id: 'a' }]; context.noteerSave(); res.json({ ok: true });
    });
  });
  assert.equal((await vraag('POST', '/api/schrijver')).status, 200);
  assert.deepEqual(commits, [['echt', 'leegVak']]);
  assert.deepEqual(state.getRuweData(), { echt: [{ id: 'a' }], leegVak: [] });
});

test('de poort: een livestroom opent ook als de lezer een lege bak klaarlegt', async t => {
  state.setRuweData({});
  const { vraag } = await opPoort(t, app => {
    const stroom = zet => (_req, res) => { zet(); res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.write('data: hallo\n\n'); res.end(); };
    app.get('/api/stroom', stroom(() => { state.db.data.stroomBak = {}; }));
    app.get('/api/stroom-stand', stroom(() => { state.db.data.stroomBak = { aan: true }; }));
  });
  const goed = await vraag('GET', '/api/stroom');
  assert.equal(goed.status, 200); assert.match(goed.tekst, /hallo/);
  assert.equal((await vraag('GET', '/api/stroom-stand')).status, 500, 'een stand zonder save() opent geen stroom');
});

/* EEN LEGE LIJST IS EEN LIJST. De collectiestap neemt voor een bak die nog
   nergens staat een kaart. Een eigenaar met een lijst zet die vlak ervoor neer,
   maar binnen een verzoek staat zij dan in de werkkopie en niet in de gedeelde
   stand. De bewerker kreeg een kaart, gooide, en de schrijfpoort ging dicht voor
   iedereen. Alleen de databaseverbinding is hier nagespeeld. */
function collectiestap() {
  const rijen = new Map(); let versie = 0;
  const client = { release() {}, async query(sql, args) {
    if (sql.startsWith('SELECT val')) return { rows: rijen.has(args[0]) ? [rijen.get(args[0])] : [] };
    if (sql.includes('nextval')) return { rows: [{ v: ++versie }] };
    if (sql.startsWith('INSERT INTO kv')) rijen.set(args[0], { val: args[1], ver: args[2], weg: false });
    return { rows: [] };
  } };
  const maps = Object.fromEntries(['toegepast', 'laatsteJson', 'laatsteGrootte', 'laatsteLengte', 'laatsteCheck'].map(k => [k, new Map()]));
  const ctxPg = { pool: { connect: async () => client }, uitStore: x => x, naarStore: x => x, ...maps };
  const pg = require('../server/pg/collectietransactie')(ctxPg, require('../server/pg/verzoektransactie')(ctxPg).schrijver);
  const stap = require('../server/db/collectie-postgres')({ store: 'postgres', db: state.db, motor: () => pg, klaar: () => true });
  const inVerzoek = async werk => {
    const ctx = context.nieuw();
    try { return await context.voer(ctx, werk); } finally { context.sluit(ctx); }
  };
  // een weggehaalde collectie laat een regel achter met `weg` erop
  const grafsteen = k => rijen.set(k, { val: 'null', ver: ++versie, weg: true });
  return { stap, inVerzoek, grafsteen, bewaard: k => (rijen.has(k) ? JSON.parse(rijen.get(k).val) : undefined) };
}
const erbij = id => bak => { if (!Array.isArray(bak)) throw new Error('hoort een lijst te zijn'); bak.push({ id }); return bak.length; };

test('de collectiestap: de eerste regel van een lijst landt, ook als de bak alleen in het verzoek staat', async () => {
  state.setRuweData({});
  const { stap, inVerzoek, bewaard } = collectiestap();
  const eerste = await inVerzoek(() => { state.db.data.kamers = []; return stap('kamers', erbij('a')); });
  assert.equal(eerste, 1); assert.deepEqual(bewaard('kamers'), [{ id: 'a' }]);
  const tweede = await inVerzoek(() => stap('kamers', erbij('b')));
  assert.equal(tweede, 2, 'en de tweede bouwt daarop voort');
  assert.deepEqual(state.getRuweData().kamers, [{ id: 'a' }, { id: 'b' }]);
});

test('de collectiestap: een kaart blijft een kaart, en een geweigerde stap laat niets in de gedeelde stand achter', async () => {
  state.setRuweData({ bestaand: [{ id: 'oud' }] });
  const { stap, inVerzoek, bewaard } = collectiestap();
  // wat het verzoek zelf klaarlegde is pas een gedeelde stand als de stap iets vastlegt (test/vroege-commit.test.js)
  await assert.rejects(inVerzoek(() => { state.db.data.gevuld = [{ id: 'niet bevestigd' }]; return stap('gevuld', () => { throw new Error('nee'); }); }), /nee/);
  assert.equal(await inVerzoek(() => { state.db.data.gevuld = []; return stap('gevuld', bak => bak.length); }), 0);
  assert.equal('gevuld' in state.getRuweData(), false); assert.equal(bewaard('gevuld'), undefined);
  await inVerzoek(() => stap('kaart', bak => { assert.equal(Array.isArray(bak), false); bak.a = 1; }));
  assert.deepEqual(bewaard('kaart'), { a: 1 });
  assert.equal(await inVerzoek(() => stap('bestaand', erbij('nieuw'))), 2);
  assert.deepEqual(bewaard('bestaand'), [{ id: 'oud' }, { id: 'nieuw' }]);
});

test('de collectiestap: na een grafsteen begint een lijst weer als lijst en een kaart als kaart', async () => {
  state.setRuweData({ kamers: [], kaart: {} });
  const { stap, inVerzoek, grafsteen, bewaard } = collectiestap();
  grafsteen('kamers'); grafsteen('kaart');
  assert.equal(await inVerzoek(() => stap('kamers', erbij('a'))), 1);
  assert.deepEqual(bewaard('kamers'), [{ id: 'a' }]);
  await inVerzoek(() => stap('kaart', bak => { assert.equal(Array.isArray(bak), false); bak.a = 1; }));
  assert.deepEqual(bewaard('kaart'), { a: 1 });
});
