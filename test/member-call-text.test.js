/* Meelezen over het echte ledenprotocol: geen browser of nep-route. Dezelfde
   poort als bellen, maar gesprekstekst hoort niet in een herhaalbuffer/dossier. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, stroomAdres, wachtOpWaarde } = require('./helper');

async function post(base, route, body, token) {
  const r = await fetch(base + route, { method: 'POST', headers: {
    'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
  }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}

async function luister(base, token, since) {
  const controller = new AbortController();
  const r = await fetch(await stroomAdres(base, '/api/stream', token,
    { extra: since ? '&since=' + since : '' }), { signal: controller.signal });
  assert.equal(r.status, 200, 'de echte persoonlijke stroom is open');
  const events = [], wachtenden = [];
  const reader = r.body.getReader();
  const lezen = (async () => {
    const dec = new TextDecoder(); let buffer = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += dec.decode(value, { stream: true });
        let grens;
        while ((grens = buffer.indexOf('\n\n')) >= 0) {
          const frame = buffer.slice(0, grens); buffer = buffer.slice(grens + 2);
          const event = frame.match(/^event: (.*)$/m)?.[1];
          const data = frame.match(/^data: (.*)$/m)?.[1];
          if (!event || !data) continue;
          const item = { event, data: JSON.parse(data), id: frame.match(/^id: (.*)$/m)?.[1] };
          events.push(item);
          for (const w of wachtenden.slice()) if (w.past(item)) w.klaar(item);
        }
      }
    } catch (e) { if (!controller.signal.aborted) throw e; }
  })();
  function wacht(past) {
    const al = events.find(past); if (al) return Promise.resolve(al);
    return new Promise((resolve, reject) => {
      const w = { past, klaar(item) { clearTimeout(timer); wachtenden.splice(wachtenden.indexOf(w), 1); resolve(item); } };
      const timer = setTimeout(() => { wachtenden.splice(wachtenden.indexOf(w), 1); reject(new Error('SSE-event niet ontvangen')); }, 5000);
      wachtenden.push(w);
    });
  }
  const uit = { events, wacht, async sluit() { controller.abort(); await lezen; } };
  await wacht(e => e.event === 'hello');
  return uit;
}

function bestanden(map) {
  return fs.readdirSync(map, { withFileTypes: true }).flatMap(e => {
    const p = path.join(map, e.name); return e.isDirectory() ? bestanden(p) : [p];
  });
}
function bevat(map, tekst) {
  return bestanden(map).filter(p => fs.readFileSync(p).includes(tekst));
}

test('Meelezen: echte poort, aflevering, vluchtigheid en bestaande belsignalen', async t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-call-tekst-'));
  let srv; const streams = [];
  try {
    srv = await startServer({ env: { RTG_DATA_DIR: map, RTG_DEMO: '1', SMTP_URL: '' } });
    const login = async tier => {
      const r = await post(srv.base, '/api/login', { tier, pasApp: tier });
      assert.ok(r.body.token, 'demo-inlog ' + tier); return r.body.token;
    };
    const A = await login('rtg'), B = await login('business'), C = await login('lifestyle'), gast = await login('guest');
    assert.equal((await post(srv.base, '/api/member/connect', { key: 'business' }, A)).status, 200);
    assert.equal((await post(srv.base, '/api/member/connect/respond', { key: 'rtg', action: 'accept' }, B)).status, 200);
    const verbindingen = await post(srv.base, '/api/member/connections', {}, A);
    const naam = verbindingen.body.codename;
    const a = await luister(srv.base, A), b = await luister(srv.base, B);
    streams.push(a, b);
    const send = (body, token = A) => post(srv.base, '/api/member/call', { toKey: 'business', ...body }, token);
    const marker = 'VluchtigeMeeleesRegel-' + Date.now();

    await t.test('tekst gaat in beide richtingen met serveridentiteit en zonder replay-id', async () => {
      const r = await send({ kind: 'tekst', from: 'vervalst', codename: 'vervalst',
        payload: { r: '  ' + marker + '\n volgende  ', vreemd: 'geen metadata meesturen' } });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const ontvangen = await b.wacht(e => e.data.kind === 'tekst');
      assert.deepEqual(ontvangen.data, { kind: 'tekst', from: 'rtg', codename: naam,
        video: false, payload: { r: marker + ' volgende' } });
      assert.equal(ontvangen.id, undefined);
      assert.equal((await send({ toKey: 'rtg', kind: 'tekst', payload: { r: 'terug' } }, B)).status, 200);
      assert.equal((await a.wacht(e => e.data.kind === 'tekst')).data.from, 'business');
    });

    await t.test('alleen een niet-lege string tot 400 tekens; SDP en ICE behouden hun protocolruimte', async () => {
      const fout = [undefined, null, [], {}, { r: '' }, { r: ' \n ' }, { r: 1 },
        { r: [] }, { r: {} }, { r: 'x'.repeat(401) }];
      for (const payload of fout) assert.equal((await send({ kind: 'tekst', payload })).status, 400, JSON.stringify(payload));
      assert.equal((await send({ kind: 'verzonnen', payload: {} })).status, 400);
      assert.equal((await send({ kind: 'tekst', payload: { r: 'x'.repeat(400) } })).status, 200);
      assert.equal((await b.wacht(e => e.data.payload?.r === 'x'.repeat(400))).id, undefined);
      for (const kind of ['offer', 'answer', 'ice']) {
        const payload = { type: kind, sdp: 'protocol-'.repeat(200) };
        assert.equal((await send({ kind, payload })).status, 200);
        const e = await b.wacht(e => e.data.kind === kind);
        assert.deepEqual(e.data.payload, payload); assert.ok(e.id, 'normale signalen behouden replay');
      }
      assert.equal(b.events.filter(e => e.data.kind === 'tekst').length, 2, 'geen afgewezen regels afgeleverd');
    });

    await t.test('herverbinden herhaalt wel gewone signalen, nooit online of offline gesprekstekst', async () => {
      await send({ kind: 'ring', payload: { punt: 'voor' } });
      const grens = await b.wacht(e => e.data.kind === 'ring');
      assert.equal((await send({ kind: 'tekst', payload: { r: marker + '-online' } })).status, 200);
      await b.wacht(e => e.data.payload?.r === marker + '-online');
      await b.sluit();
      assert.equal((await send({ kind: 'tekst', payload: { r: marker + '-offline' } })).status, 200);
      await send({ kind: 'ring', payload: { punt: 'na' } });
      const hersteld = await luister(srv.base, B, grens.id); streams.push(hersteld);
      await hersteld.wacht(e => e.data.payload?.punt === 'na');
      assert.equal(hersteld.events.some(e => e.data.kind === 'tekst'), false);
    });

    await t.test('geen gesprekstekst opgeslagen; gewone chat is positieve opslagcontrole', async () => {
      assert.equal((await send({ toKey: 'rtg', kind: 'tekst', payload: { r: marker + '-opslag' } }, B)).status, 200);
      await a.wacht(e => e.data.payload?.r === marker + '-opslag');
      const g = await post(srv.base, '/api/comm/begin', { met: 'business' }, A);
      assert.equal(g.status, 200); const id = g.body.gesprek.id;
      const bewaard = 'GewoneChatControle-' + Date.now();
      assert.equal((await post(srv.base, '/api/comm/stuur', { id, tekst: bewaard }, A)).status, 200);
      await wachtOpWaarde(() => bevat(map, bewaard).length > 0,
        { wat: 'gewone chat werkelijk op schijf (positieve controle)', ms: 10000 });
      assert.deepEqual(bevat(map, marker), [], 'meeleestekst komt in geen runtimebestand terecht');
      const gesprek = await post(srv.base, '/api/comm/gesprek', { id }, B);
      assert.deepEqual(gesprek.body.gesprek.berichten.map(b => b.tekst), [bewaard]);
    });

    await t.test('geen token, anonieme gast, vreemde en blokkade blijven gesloten, ook in de tegenrichting', async () => {
      const body = { kind: 'tekst', payload: { r: 'niet afleveren' } };
      assert.equal((await send(body, '')).status, 401);
      assert.equal((await send(body, gast)).status, 403);
      assert.equal((await send(body, C)).status, 403);
      assert.equal((await send({ ...body, toKey: 'bestaat-niet' })).status, 403);
      assert.equal((await post(srv.base, '/api/member/block', { key: 'rtg' }, B)).status, 200);
      assert.equal((await send(body)).status, 403);
      assert.equal((await send({ ...body, toKey: 'rtg' }, B)).status, 403);
    });
  } finally {
    await Promise.all(streams.map(s => s.sluit()));
    if (srv) await stop(srv);
    fs.rmSync(map, { recursive: true, force: true });
  }
});
