'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/bedrijf/handeling-commit');
function response() {
  return { verzonden: false, status(code) { this.code = code; return this; },
    json(body) { this.body = body; this.verzonden = true; return this; },
    on(name) { this.gebeurtenis = name; return this; } };
}
test('antwoord wacht op commit en echte response-events behouden hun ontvanger', async () => {
  const res = response();
  const route = maak({ bijeen: async (fn, o) => { fn(); assert.equal(res.verzonden, false); assert.equal(o.duurzaam, true); } })(
    (req, r) => { r.on('finish'); r.status(201).json({ ok: true }); });
  await route({}, res, e => { throw e; });
  assert.equal(res.code, 201); assert.equal(res.gebeurtenis, 'finish'); assert.equal(res.body.ok, true);
});
test('mislukte commit herstelt eigen velden, niet een ondertussen gewijzigd ander veld', async () => {
  const w = { regels: {}, ander: 1 }, res = response(); let fout;
  const route = maak({ bijeen: async fn => { fn(); w.ander = 3; throw new Error('opslag faalt'); } })(
    (req, r, onthoud) => { onthoud(w); w.regels.a = 1; w.bonnen = [1]; w.ander = 2; r.json({ ok: true }); });
  await route({}, res, e => { fout = e; });
  assert.match(fout.message, /opslag/); assert.equal(res.verzonden, false);
  assert.deepEqual(w, { regels: {}, ander: 3 });
});
test('schrijverfout herstelt RAM voordat de opslagbundel haar finally uitvoert', async () => {
  const w = { regels: {} }, res = response(); let fout;
  const route = maak({ bijeen: async fn => { try { fn(); } finally { assert.deepEqual(w, { regels: {} }); } } })(
    (req, r, onthoud) => { onthoud(w); w.regels.a = 1; throw new Error('schrijver faalt'); });
  await route({}, res, e => { fout = e; });
  assert.match(fout.message, /schrijver/); assert.equal(res.verzonden, false);
});
test('zichtbare snapshot zonder directorybevestiging behoudt effect en bon, maar geeft geen succes', async () => {
  const w = { taken: {}, handelplannen: { p: {} }, actiebonnen: [] }, res = response(); let fout;
  const onzeker = Object.assign(new Error('directorybevestiging ontbreekt'), {
    code: 'SNAPSHOT_ONBEVESTIGD', snapshotZichtbaar: true });
  const route = maak({ bijeen: async fn => { fn(); throw onzeker; } })(
    (req, r, onthoud) => {
      onthoud(w); w.taken.t = { id: 't' }; delete w.handelplannen.p;
      w.actiebonnen.push({ id: 'b', planId: 'p' }); r.json({ ok: true });
    });
  await route({}, res, e => { fout = e; });
  assert.equal(fout, onzeker); assert.equal(res.verzonden, false);
  assert.deepEqual(w, { taken: { t: { id: 't' } }, handelplannen: {}, actiebonnen: [{ id: 'b', planId: 'p' }] });
});
for (const soort of ['geen antwoord', 'promise teruggegeven']) {
  test(soort + ': afwijzing herstelt voor de finally-commit', async () => {
    const w = { taken: {} }, res = response(); let fout, opgeslagen;
    const route = maak({ bijeen: async fn => {
      try { return fn(); }
      finally { opgeslagen = JSON.parse(JSON.stringify(w)); }
    } })((req, r, onthoud) => {
      onthoud(w); w.taken.nieuw = { titel: 'Mag niet worden vastgelegd' };
      if (soort === 'promise teruggegeven') { r.json({ ok: true }); return Promise.resolve(); }
    });
    await route({}, res, e => { fout = e; });
    assert.match(fout.message, soort === 'geen antwoord' ? /geen antwoord/ : /synchroon/);
    assert.equal(res.verzonden, false);
    assert.deepEqual(w, { taken: {} });
    assert.deepEqual(opgeslagen, { taken: {} }, 'ook de opslag ziet uitsluitend herstelde staat');
  });
}
