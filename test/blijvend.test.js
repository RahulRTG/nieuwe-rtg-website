/* WAT EEN WEIGERING NALAAT -- server/db/blijvend.js, op de echte verzoekgrens van PostgreSQL
   (server/db/postgres-verzoeken.js) met een nagebootste motor. De routes die het gebruiken
   (inlogspoor, veiligheidsbord, foute telefooncodes) staan op een echte PostgreSQL in
   test/weigering-blijft.pg.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { opzet, save, state, context } = require('./lib/verzoekdeur');
const { blijvend, aanHetEind, werkStaat } = require('../server/db/blijvend');

test('slaagt het verzoek, dan ligt alles in EEN vastlegging vast en draait elke vorm een keer', async t => {
  let gedraaid = [];
  const p = await opzet(t, { werk: [], spoor: [], bord: [] }, app => app.post('/api/goed', (_q, r) => {
    state.db.data.werk.push({ id: 'w' }); save();
    blijvend(() => { gedraaid.push('blijvend'); state.db.data.spoor.push({ id: 's' }); save(); });
    aanHetEind(() => { gedraaid.push('eind'); state.db.data.bord.push({ id: 'b' }); save(); });
    gedraaid.push('antwoord');
    r.json({ ok: true });
  }));
  assert.equal((await p.post('/api/goed')).status, 200);
  assert.deepEqual(gedraaid, ['blijvend', 'antwoord', 'eind'], 'nu, en aan het eind; allebei een keer');
  assert.deepEqual(p.motor.commits, [['bord', 'spoor', 'werk']], 'er hoort EEN vastlegging te zijn');
  assert.deepEqual(p.data(), { werk: [{ id: 'w' }], spoor: [{ id: 's' }], bord: [{ id: 'b' }] });
});

for (const status of [401, 403, 409, 422, 500]) {
  test('een weigering met ' + status + ': het werk gaat terug, wat erbij hoort staat er als het antwoord er is', async t => {
    let bordkeer = 0;
    const p = await opzet(t, { werk: [], spoor: [], bord: [] }, app => app.post('/api/fout', (_q, r) => {
      state.db.data.werk.push({ id: 'half' }); save();
      blijvend(() => { state.db.data.spoor.unshift({ id: 's' }); save(); });
      aanHetEind(() => { bordkeer++; state.db.data.bord.push({ id: 'b' }); save(); });
      r.status(status).json({ error: 'nee' });
    }));
    const uit = await p.post('/api/fout');
    assert.equal(uit.status, status); assert.equal(uit.body.error, 'nee');
    // meteen gelezen, zonder te wachten: het lag vast VOOR het antwoord wegging
    assert.deepEqual(p.bewaard('spoor'), [{ id: 's' }], 'de spoorregel hoort er een keer te staan');
    assert.deepEqual(p.bewaard('bord'), [{ id: 'b' }]);
    assert.equal(bordkeer, 1, 'wat aan het eind hoort, gaat niet twee keer de deur uit');
    assert.deepEqual(p.data().werk, [], 'half werk hoort niet te blijven staan');
    assert.deepEqual(p.motor.commits, [['bord', 'spoor']]);
  });
}

test('een weigering die niets nalaat, legt ook niets vast', async t => {
  const p = await opzet(t, { werk: [] }, app => app.post('/api/kaal', (_q, r) => {
    state.db.data.werk.push({ id: 'half' }); save(); r.status(404).json({ error: 'weg' });
  }));
  assert.equal((await p.post('/api/kaal')).status, 404);
  assert.deepEqual(p.motor.commits, []);
  assert.deepEqual(p.data().werk, []);
});

test('weigeringen die tegelijk komen delen een vastlegging, en er gaat geen regel verloren', async t => {
  const p = await opzet(t, { spoor: [] }, app => app.post('/api/fout', (q, r) => {
    const id = q.body.id;
    blijvend(() => { state.db.data.spoor.push({ id }); save(); });
    r.status(401).json({ error: 'nee' });
  }));
  p.motor.traag = 25;
  const N = 24;
  const uit = await Promise.all(Array.from({ length: N }, (_, i) => p.post('/api/fout', { id: 'r' + i })));
  assert.ok(uit.every(u => u.status === 401), uit.map(u => u.status).join());
  assert.deepEqual(p.bewaard('spoor').map(x => x.id).sort(), Array.from({ length: N }, (_, i) => 'r' + i).sort());
  assert.ok(p.motor.commits.length < N / 2, 'er waren ' + p.motor.commits.length + ' vastleggingen voor ' + N + ' weigeringen');
});

test('blijft een gedeelde vastlegging botsen met een andere server, dan krijgt elke weigering haar eigen', async t => {
  t.mock.method(console, 'error', () => {});
  const p = await opzet(t, { spoor: [] }, app => app.post('/api/fout', (q, r) => {
    const id = q.body.id;
    blijvend(() => { state.db.data.spoor.push({ id }); save(); });
    r.status(401).json({ error: 'nee' });
  }));
  const N = 12, regels = w => JSON.parse(w.find(x => x.sleutel === 'spoor').waardeJson);
  p.motor.traag = 10; p.motor.code = 'PG_REQUEST_CONFLICT';
  // Wie met meer dan een regel tegelijk komt, treft steeds een andere server; en r5 botst altijd.
  p.motor.faal = w => { const nieuw = regels(w).slice(p.bewaard('spoor').length); return nieuw.length > 1 || nieuw[0].id === 'r5'; };
  await Promise.all(Array.from({ length: N }, (_, i) => p.post('/api/fout', { id: 'r' + i })));
  assert.deepEqual(p.bewaard('spoor').map(x => x.id).sort(), Array.from({ length: N }, (_, i) => 'r' + i).filter(id => id !== 'r5').sort());
});

test('een melding die tijdens het afronden een tweede klaarzet, laat die niet liggen', async t => {
  const routes = app => {
    const keten = () => aanHetEind(() => { state.db.data.bord.push({ id: 'een' }); save();
      aanHetEind(() => { state.db.data.bord.push({ id: 'twee' }); save(); }); });
    app.post('/api/goed', (_q, r) => { keten(); r.json({ ok: true }); });
    app.post('/api/fout', (_q, r) => { keten(); r.status(403).json({ error: 'nee' }); });
  };
  const p = await opzet(t, { bord: [] }, routes);
  assert.equal((await p.post('/api/goed')).status, 200);
  assert.deepEqual(p.bewaard('bord').map(x => x.id), ['een', 'twee']);
  assert.equal((await p.post('/api/fout')).status, 403);
  assert.deepEqual(p.bewaard('bord').map(x => x.id), ['een', 'twee', 'een', 'twee']);
});

test('faalt een onderdeel of de vastlegging, dan gaat de weigering zelf gewoon door en staat het in het log', async t => {
  const regels = []; t.mock.method(console, 'error', (...a) => regels.push(a.join(' ')));
  const p = await opzet(t, { spoor: [] }, app => app.post('/api/fout', (q, r) => {
    let keer = 0;
    blijvend(() => { if (keer++ && q.body.stuk) throw new Error('proef: dit onderdeel faalt'); });
    blijvend(() => { state.db.data.spoor.push({ id: 'goed' }); save(); });
    r.status(403).json({ error: 'nee' });
  }));
  assert.equal((await p.post('/api/fout', { stuk: true })).status, 403);
  assert.deepEqual(p.bewaard('spoor'), [{ id: 'goed' }], 'een stuk onderdeel hoort het andere niet mee te nemen');
  assert.match(regels.join('\n'), /\[weigering\].*dit onderdeel faalt/);
  regels.length = 0;
  p.motor.faal = () => true;
  const uit = await p.post('/api/fout');
  assert.equal(uit.status, 403, 'de weigering hoort haar eigen antwoord te houden');
  assert.equal(uit.body.error, 'nee');
  assert.match(regels.join('\n'), /\[weigering\].*de database weigert/);
});

test('botst of faalt de vastlegging van het verzoek zelf, dan is er niets gebeurd en blijft er niets staan', async t => {
  t.mock.method(console, 'error', () => {});
  const p = await opzet(t, { werk: [], spoor: [] }, app => app.post('/api/goed', (_q, r) => {
    state.db.data.werk.push({ id: 'w' }); save();
    blijvend(() => { state.db.data.spoor.push({ id: 's' }); save(); });
    r.json({ ok: true });
  }));
  p.motor.code = 'PG_REQUEST_CONFLICT';
  p.motor.faal = w => w.some(x => x.sleutel === 'werk');
  assert.equal((await p.post('/api/goed')).status, 409);
  assert.deepEqual(p.data(), { werk: [], spoor: [] });
  assert.deepEqual(p.motor.commits, []);
});

test('werkStaat: een 409 die zegt dat het werk staat, bewaart dat werk ook', async t => {
  let gevolg = 0;
  const p = await opzet(t, { bestelling: [], spoor: [] }, app => app.post('/api/vol', (q, r) => {
    state.db.data.bestelling.push({ id: q.body.id }); save();
    context.haakNaCommit(() => { gevolg++; });
    blijvend(() => { state.db.data.spoor.push({ id: q.body.id }); save(); });
    if (q.body.staat) werkStaat();
    r.status(409).json({ code: 'vol', staat: !!q.body.staat });
  }));
  assert.equal((await p.post('/api/vol', { id: 'a', staat: true })).status, 409);
  assert.deepEqual(p.data(), { bestelling: [{ id: 'a' }], spoor: [{ id: 'a' }] });
  assert.deepEqual(p.motor.commits, [['bestelling', 'spoor']], 'een vastlegging, en niets twee keer');
  assert.equal(gevolg, 1, 'het werk staat, dus zijn gevolg gaat ook door');
  assert.equal((await p.post('/api/vol', { id: 'b' })).status, 409);
  assert.deepEqual(p.bewaard('bestelling'), [{ id: 'a' }], 'zonder die verklaring gaat het werk terug');
  assert.deepEqual(p.bewaard('spoor'), [{ id: 'a' }, { id: 'b' }]);
  assert.equal(gevolg, 1);
});

test('buiten een verzoek, en dus ook op de andere opslagen, draait elke vorm meteen en een keer', () => {
  const gedraaid = [];
  assert.equal(blijvend(() => { gedraaid.push('a'); return 7; }), 7, 'de uitkomst van fn hoort terug te komen');
  assert.equal(aanHetEind(() => { gedraaid.push('b'); return 8; }), 8);
  assert.doesNotThrow(() => werkStaat());
  assert.deepEqual(gedraaid, ['a', 'b']);
});
