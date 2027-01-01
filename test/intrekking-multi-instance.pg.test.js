/* Echte twee-instanceproef voor intrekking. De stream hangt op instance B;
   instance A trekt de credential in. Alleen het Redis-signaal kan B ruim voor
   de 25-seconden-heartbeat eventgedreven sluiten.

   Los: REDIS_URL=redis://127.0.0.1:6379 node --test test/intrekking-multi-instance.pg.test.js */
'use strict';

// De ontvanger heeft een gezonde verbinding, maar verwerkt bewust geen Pub/Sub.
// De gerichte hercontrole moet daardoor zelf de huidige autoriteit lezen.
if (process.env.RTG_INTREK_READ_WORKER === '1') {
  const { Pool } = require('../server/pgwire');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const opslag = require('../server/pgaccounts-intrekking')(pool);
  const signaal = require('../server/kern/intreksignaal');
  const bus = require('../server/bus').maakBus();
  signaal.koppelOutbox({ lijst: () => [], voltooi() {},
    gedeeld: keys => opslag.lijst(Date.now(), keys), gedeeldVoltooi: opslag.voltooi });
  signaal.koppelBus({ ...bus, subscribe() {} });
  process.on('message', async m => {
    try {
      if (m.op === 'sluit') {
        await pool.end(); process.send({ nummer: m.nummer, ok: true }, () => process.exit(0)); return;
      }
      if (m.op === 'lees') await signaal.controleerVingerGedeeld(m.vinger, m.sid);
      process.send({ nummer: m.nummer, ok: true, gereed: signaal.stand().gereed,
        token: signaal.vingerIngetrokken(m.vinger), sessie: signaal.sessieIngetrokken(m.sid) });
    } catch (e) { process.send({ nummer: m.nummer, fout: e.code || e.message }); }
  });
  return;
}

const test = require('node:test');
const { verplicht } = require('./infra');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, stroomAdres } = require('./helper');

verplicht('redis', !!process.env.REDIS_URL, 'vereist een echte REDIS_URL voor twee losse processen');
const OWNER = 'intrekking-eigenaar@x.nl';
const MAP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-intrekking-cluster-'));
const MAP_A = path.join(MAP, 'a');
const MAP_B = path.join(MAP, 'b');
fs.mkdirSync(MAP_A); fs.mkdirSync(MAP_B);

async function post(base, pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(base + pad, { method: 'POST', headers, body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(5000) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

async function login(base) {
  const r = await post(base, '/api/techniek/inloggen', { login: OWNER, wachtwoord: 'Imran' });
  assert.ok(r.body.token, JSON.stringify(r.body).slice(0, 200));
  return r.body.token;
}

async function leesBinnen(reader, ac, ms) {
  let timer;
  try {
    return await Promise.race([
      reader.read(),
      new Promise((_, reject) => { timer = setTimeout(() => {
        ac.abort(); reject(new Error('timeout op eerste SSE-frame'));
      }, ms); })
    ]);
  } finally { clearTimeout(timer); }
}

async function openStream(base, token) {
  for (let poging = 0; poging < 80; poging++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 5000);
    let res;
    try {
      res = await fetch(await stroomAdres(base, '/api/stream', token), { signal: ac.signal });
    } finally { clearTimeout(timer); }
    if (res.status === 503) {
      ac.abort();
      await new Promise(r => setTimeout(r, 50));
      continue;                         // Redis-bus is nog aan het verbinden
    }
    assert.equal(res.status, 200);
    const reader = res.body.getReader();
    let tekst = '';
    for (let i = 0; i < 5 && !tekst.includes('event: hello'); i++) {
      const deel = await leesBinnen(reader, ac, 5000);
      if (deel.done) break;
      tekst += Buffer.from(deel.value).toString();
    }
    assert.match(tekst, /event: hello/);
    return { ac, reader };
  }
  throw new Error('de Redis-intrekkingsleiding werd niet gereed');
}

async function sluitBinnen(reader, ms) {
  let timer;
  const einde = (async () => {
    for (;;) {
      const deel = await reader.read();
      if (deel.done) return true;
    }
  })();
  const grens = new Promise(resolve => { timer = setTimeout(() => resolve(false), ms); });
  return Promise.race([einde, grens]).finally(() => clearTimeout(timer));
}

test('intrekking op A sluit een bestaande persoonlijke SSE op B via Redis',
  { timeout: 180000 }, async () => {
    const env = { SMTP_URL: '', RTG_OWNER_EMAIL: OWNER,
      RTG_SECRET_KEY: 's'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64),
      RTG_ISOLATIE_AFDWINGEN: '1' };
    const A = await startServer({ env: { ...env, RTG_DATA_DIR: MAP_A, RTG_SERVER: 'intrek-A' } });
    let B = await startServer({ env: { ...env, RTG_DATA_DIR: MAP_B, RTG_SERVER: 'intrek-B' } });
    let stroom;
    try {
      const token = await login(A.base);
      const klaar = await fetch(B.base + '/api/ready', { signal: AbortSignal.timeout(5000) }).then(r => r.json());
      assert.equal(klaar.redisGereed, true, 'readiness bewijst de leiding, niet alleen REDIS_URL');
      assert.equal(klaar.intrekking.soort, 'redis');
      stroom = await openStream(B.base, token);
      const uit = await post(A.base, '/api/logout', {}, token);
      assert.equal(uit.status, 200, JSON.stringify(uit.body));
      assert.equal(await sluitBinnen(stroom.reader, 5000), true,
        'B bleef open; dit zou pas bij de 25s-heartbeat sluiten en is dus geen directe Redis-intrekking');

      const na = await post(B.base, '/api/state', {}, token);
      assert.equal(na.status, 401,
        'B weigert ook met een eigen lokale accountsdatabase: dit antwoord komt uit het Redis-intrekkingssignaal');

      /* Een herstart heeft het Pub/Sub-bericht gemist en wist de RAM-cache.
         Alleen de Redis-sleutel met TTL kan dit nog bewijzen. */
      stop(B.child); B = null;
      const herstart = await startServer({ env: { ...env, RTG_DATA_DIR: MAP_B, RTG_SERVER: 'intrek-B2' } });
      B = herstart;
      const naHerstart = await post(B.base, '/api/state', {}, token);
      assert.equal(naHerstart.status, 401,
        'een herstart proces leest de duurzame intrekking terug vóór readiness');
    } finally {
      if (stroom) try { stroom.ac.abort(); } catch (e) {}
      stop(A.child); if (B) stop(B.child);
    }
  });

test.after(() => {
  try { fs.rmSync(MAP, { recursive: true, force: true }); } catch (e) {}
});

test('actuele intrekking leest echte Redis na voltooide PG-outbox, ook zonder Pub/Sub-aflevering',
  { timeout: 30000, skip: !(process.env.DATABASE_URL || process.env.PG_URL) }, async t => {
    const iso = await require('./lib/living-world-pg-database')(process.env.DATABASE_URL || process.env.PG_URL);
    const { Pool } = require('../server/pgwire');
    const pool = new Pool({ connectionString: iso.url, max: 1 });
    const opslag = require('../server/pgaccounts-intrekking')(pool);
    const redis = require('../server/redis').createClient({ url: process.env.REDIS_URL });
    redis.on('error', () => {});
    let child;
    try {
      await opslag.schema(); await redis.connect();
      child = require('node:child_process').fork(__filename, [], { env: {
        ...process.env, DATABASE_URL: iso.url, RTG_INTREK_READ_WORKER: '1'
      }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      child.stderr.on('data', () => {});
      let nummer = 0;
      const wachtend = new Map();
      child.on('message', m => {
        const p = wachtend.get(m.nummer); if (!p) return;
        wachtend.delete(m.nummer); m.fout ? p.reject(new Error(m.fout)) : p.resolve(m);
      });
      child.on('exit', code => { for (const p of wachtend.values()) p.reject(new Error('werkproces gesloten: ' + code)); wachtend.clear(); });
      const call = (op, data = {}) => new Promise((resolve, reject) => {
        const id = ++nummer; wachtend.set(id, { resolve, reject });
        child.send({ nummer: id, op, ...data }, e => { if (e) { wachtend.delete(id); reject(e); } });
      });
      let gereed = false;
      for (let i = 0; i < 100; i++) {
        if ((await call('stand')).gereed) { gereed = true; break; }
        await new Promise(r => setTimeout(r, 25));
      }
      assert.equal(gereed, true, 'de echte Redis-leiding moet gezond zijn');
      for (const soort of ['token', 'sessie']) await t.test(soort, async () => {
        const crypto = require('node:crypto');
        const vinger = crypto.randomBytes(32).toString('hex'), sid = crypto.randomBytes(9).toString('base64url');
        const schoon = await call('lees', { vinger, sid });
        assert.equal(schoon.token, false); assert.equal(schoon.sessie, false);
        const waarde = soort === 'token' ? vinger : sid, sleutel = soort + ':' + waarde;
        const verloopt = Date.now() + 60000;
        await opslag.bewaar({ sleutel, soort, waarde, verloopt });
        await require('../server/bus-bewaren')(redis, 'rtg:intrekking:v1', 'rtg:intrekking:v1:' + sleutel,
          { versie: 1, bron: 'onafhankelijke-schrijver', soort, waarde, verloopt }, 60000);
        await opslag.voltooi([sleutel]);
        assert.deepEqual(await opslag.lijst(Date.now(), [sleutel]), [], 'de PG-outbox is werkelijk voltooid');
        const lokaal = await call('stand', { vinger, sid });
        assert.equal(lokaal.token, false); assert.equal(lokaal.sessie, false, 'geen snelle notificatie verwerkt');
        const actueel = await call('lees', { vinger, sid });
        assert.equal(actueel[soort], true, 'gerichte lezing ziet de actuele intrekking');
      });
      for (const inhoud of ['onleesbaar-proefrecord', 'null']) await t.test('ongeldig Redis-record is geen afwezige intrekking: ' + inhoud, async () => {
        const vinger = require('node:crypto').randomBytes(32).toString('hex');
        await redis.set('rtg:intrekking:v1:token:' + vinger, inhoud);
        await assert.rejects(call('lees', { vinger, sid: 'abcdefghijkl' }), /INTREKOPSLAG_ONZEKER/);
        await redis.del('rtg:intrekking:v1:token:' + vinger);
      });
      await call('sluit');
    } finally {
      if (child && child.exitCode === null) child.kill('SIGKILL');
      if (child && child.exitCode === null) await new Promise(r => child.once('exit', r));
      await redis.quit(); await pool.end(); await iso.close();
    }
  });

for (const redisAan of [true, false])
test('technische AI op B en leden-AI herlezen logout op A vóór antwoord en terugval zonder snelle notificatie, Redis=' + redisAan,
  { timeout: 90000 }, async () => {
    const http = require('node:http');
    let pauze = null, A, B;
    const model = http.createServer((req, res) => {
      req.resume(); req.on('end', () => {
        const p = pauze;
        const klaar = () => {
          res.statusCode = p?.storing ? 400 : 200;
          res.end(p?.storing ? '{}' : JSON.stringify({ choices: [{ message: {
            content: 'PRIVE-CLUSTER-ANTWOORD'
          }, finish_reason: 'stop' }] }));
        };
        if (p) { p.klaar = klaar; p.gestart.resolve(); } else klaar();
      });
    });
    await new Promise(r => model.listen(0, '127.0.0.1', r));
    const spoor = path.join(MAP, 'ai-hercontrole-' + redisAan + '.log'), wrapper = path.join(MAP, 'ai-zonder-notificatie-' + redisAan + '.cjs');
    fs.writeFileSync(wrapper, [
      'const busModule = require(' + JSON.stringify(require.resolve('../server/bus')) + ');',
      'const maak = busModule.maakBus;',
      'busModule.maakBus = (...args) => { const bus = maak(...args); return { ...bus, subscribe(k, fn) { if (k !== "rtg:intrekking:v1") return bus.subscribe(k, fn); } }; };',
      'const accounts = require(' + JSON.stringify(require.resolve('../server/accounts')) + ');',
      'const controleer = accounts.controleerSessiereferentie;',
      'accounts.controleerSessiereferentie = async ref => { const voor = accounts.sessiereferentieActueel(ref); const na = await controleer(ref); require("node:fs").appendFileSync(' + JSON.stringify(spoor) + ', JSON.stringify({voor,na}) + "\\n"); return na; };',
      'require(' + JSON.stringify(require.resolve('../server/server')) + ');'
    ].join('\n'));
    const env = { SMTP_URL: '', REDIS_URL: redisAan ? process.env.REDIS_URL : '', RTG_OWNER_EMAIL: OWNER, RTG_SECRET_KEY: 's'.repeat(64),
      RTG_VAULT_KEY: 'v'.repeat(64), RTG_AI_UIT: '0', RTG_EXTERNE_AI_UIT: '1',
      LOCAL_AI_URL: 'http://127.0.0.1:' + model.address().port, LOCAL_AI_MODEL: 'synthetic-fixture' };
    try {
      A = await startServer({ env: { ...env, RTG_DATA_DIR: path.join(MAP, 'ai-a-' + redisAan) } });
      B = await startServer({ script: wrapper, env: { ...env, RTG_DATA_DIR: path.join(MAP, 'ai-b-' + redisAan) } });
      for (const [pad, body] of [
        ['/api/techniek/functie/ai', { vraag: 'Maak een synthetisch voorstel.' }],
        ['/api/ai', { messages: [{ role: 'user', content: 'Geef een synthetisch antwoord.' }] }],
        ['/api/translate', { text: 'Vertaal deze besloten synthetische afspraak.', from: 'nl', to: 'ja' }],
        ['/api/office/kamer/ai', { id: 'hr', q: 'Geef een synthetisch kameradvies.' }],
        ['/api/office/boardroom/ai', { q: 'Geef een synthetisch kantooradvies.' }]
      ]) for (const storing of [false, true]) {
        const token = await login(A.base);
        const goed = await post(B.base, pad, body, token);
        assert.equal(goed.status, 200, pad);
        if (pad.startsWith('/api/office/')) assert.equal(goed.body.ok, true);
        else assert.equal(goed.body.bron || goed.body.source, pad === '/api/translate' ? 'model' : 'ai');
        assert.match(JSON.stringify(goed.body), /PRIVE-CLUSTER-ANTWOORD/);
        pauze = { storing, gestart: Promise.withResolvers(), klaar: null };
        const bezig = post(B.base, pad, body, token);
        assert.equal(await Promise.race([pauze.gestart.promise.then(() => 'model'), bezig.then(() => 'antwoord')]), 'model');
        assert.equal((await post(A.base, '/api/logout', {}, token)).status, 200);
        pauze.klaar(); pauze = null;
        const geweigerd = await bezig;
        assert.equal(geweigerd.status, 403, 'intrekking sluit modelantwoord en ingebouwde terugval');
        assert.doesNotMatch(JSON.stringify(geweigerd.body), /PRIVE-CLUSTER-ANTWOORD/);
      }
      const lezingen = fs.readFileSync(spoor, 'utf8').trim().split('\n').map(r => JSON.parse(r));
      assert.equal(lezingen.filter(r => r.voor === true && r.na === false).length, 10,
        'alle tien aanvragen hadden een achterlopende lokale cache en zijn door de echte gedeelde bron geweigerd');
    } finally {
      if (pauze?.klaar) pauze.klaar();
      if (A) await stop(A.child); if (B) await stop(B.child);
      model.closeAllConnections(); await new Promise(r => model.close(r));
    }
  });

for (const redisAan of [true, false]) test('werksessies stoppen na logout op andere server zonder snelle notificatie, Redis=' + redisAan,
  { timeout: 90000 }, async () => {
    const http = require('node:http'); let A, B, pauze;
    const pool = new (require('../server/pgwire').Pool)({ connectionString: process.env.DATABASE_URL || process.env.PG_URL, max: 1 });
    const model = http.createServer((req, res) => {
      req.resume(); req.on('end', () => {
        const p = pauze;
        const klaar = () => { res.statusCode = p?.storing ? 400 : 200;
          res.end(p?.storing ? '{}' : JSON.stringify({ choices: [{ message: { content: p ? 'PRIVE-LAAT-ADVIES' : 'PRIVE-WERK-ADVIES' }, finish_reason: 'stop' }] })); };
        if (p) { p.klaar = klaar; p.gestart.resolve(); } else klaar();
      });
    });
    await new Promise(r => model.listen(0, '127.0.0.1', r));
    const spoor = path.join(MAP, 'werk-hercontrole-' + redisAan + '.log');
    const wrapper = path.join(MAP, 'werk-zonder-notificatie-' + redisAan + '.cjs');
    fs.writeFileSync(wrapper, [
      'const busModule = require(' + JSON.stringify(require.resolve('../server/bus')) + '); const maak = busModule.maakBus;',
      'busModule.maakBus = (...args) => { const bus = maak(...args); return { ...bus, subscribe(k, fn) { if (!["rtg:intrekking:v1","rtg:sessies:v1"].includes(k)) return bus.subscribe(k, fn); } }; };',
      'const signaal = require(' + JSON.stringify(require.resolve('../server/kern/intreksignaal')) + '); const controleer = signaal.controleerGedeeld;',
      'signaal.controleerGedeeld = async (token, sid) => { const voor = signaal.tokenIngetrokken(token); await controleer(token, sid); const na = signaal.tokenIngetrokken(token); require("node:fs").appendFileSync(' + JSON.stringify(spoor) + ', JSON.stringify({voor,na}) + "\\n"); };',
      'require(' + JSON.stringify(require.resolve('../server/server')) + ');'
    ].join('\n'));
    const env = { SMTP_URL: '', REDIS_URL: redisAan ? process.env.REDIS_URL : '',
      RTG_DEMO: '1', OFFICE_CODE: 'WERKSESSIE-PROEF', RTG_OWNER_EMAIL: OWNER, RTG_SECRET_KEY: 's'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64),
      RTG_AI_UIT: '0', RTG_EXTERNE_AI_UIT: '1', LOCAL_AI_URL: 'http://127.0.0.1:' + model.address().port, LOCAL_AI_MODEL: 'synthetic-fixture' };
    try {
      A = await startServer({ env: { ...env, RTG_DATA_DIR: path.join(MAP, 'werk-a-' + redisAan) } });
      // Drie sessies per stand: twee zijn reserve, zie de pogingenlus hieronder.
      const POGINGEN = 3, kantoortokens = [], zaaktokens = [];
      for (let i = 0; i < 2 * POGINGEN; i++) {
        const r = await post(A.base, '/api/office/login', { code: env.OFFICE_CODE });
        assert.equal(r.status, 200); assert.ok(r.body.token); kantoortokens.push(r.body.token);
      }
      const team = await post(A.base, '/api/supplier/roster', { code: 'KIKUNOI' });
      const staffId = team.body.staff.find(x => x.role === 'manager').id;
      for (let i = 0; i < 6 * POGINGEN + 1; i++) {
        const r = await post(A.base, '/api/supplier/login', { code: 'KIKUNOI', staffId, pin: '1234' });
        assert.equal(r.status, 200); assert.ok(r.body.token); zaaktokens.push(r.body.token);
      }
      const beheer = zaaktokens.pop();
      const dossier = await post(A.base, '/api/supplier/marketing/dossier', {}, beheer);
      assert.equal((await post(A.base, '/api/supplier/marketing/dossier/zet',
        { versie: dossier.body.versie, voice: { aanspreekvorm: 'u' }, uitgangen: ['salon', 'website'] }, beheer)).status, 200);
      const opgeslagenModelteksten = async () => {
        const r = await post(A.base, '/api/supplier/marketing/balie', {}, beheer);
        assert.equal(r.status, 200); return r.body.voorstellen.filter(v => /PRIVE-(WERK|LAAT)-ADVIES/.test(String(v.concept || ''))).length;
      };
      // Vergelijk de duurzame kaart, niet de mogelijk achterlopende leeskopie op A.
      const gerecht = async () => {
        const { rows } = await pool.query("SELECT val FROM kv WHERE key = 'suppliers' AND NOT weg");
        assert.equal(rows.length, 1);
        const zaken = JSON.parse(require('../server/kluis').ontsleutel(rows[0].val));
        const kaart = zaken.find(z => z.code === 'KIKUNOI')?.menu;
        assert.ok(Array.isArray(kaart) && kaart.length); return kaart[0];
      };
      const itemId = (await gerecht()).id;
      // B leest de bestaande records uit PostgreSQL bij opstarten, vóór logout.
      B = await startServer({ script: wrapper, env: { ...env, RTG_DATA_DIR: path.join(MAP, 'werk-b-' + redisAan) } });
      for (let i = 0; i < 8; i++) {
        const pad = i < 2 ? '/api/office/kamer/ai' : i < 4 ? '/api/supplier/marketing/agent'
          : i < 6 ? '/api/supplier/menu/recipe' : '/api/supplier/menu/kennis';
        const body = i < 2 ? { id: 'hr', q: 'Geef een synthetisch werkadvies.' }
          : i < 4 ? { agent: 'post', onderwerp: 'Synthetische werksessie ' + i, kern: 'Een besloten synthetische proeftekst.' }
          : { itemId, soort: 'recept', opnieuw: true };
        /* De gewone databasesync (LISTEN of poll) kan de afmelding eerder op B brengen dan de
           hercontrole. Ook dan moet B weigeren en niets bewaren, maar het bewijst de gedeelde
           bron niet: doe die stand dan over met een verse sessie. */
        let doorGedeeldeBron = false;
        for (let poging = 0; poging < POGINGEN && !doorGedeeldeBron; poging++) {
          const token = (i < 2 ? kantoortokens : zaaktokens).pop();
          const goed = await post(B.base, pad, body, token);
          assert.equal(goed.status, 200); assert.match(JSON.stringify(goed.body), /PRIVE-WERK-ADVIES/);
          const opgeslagenVoor = i >= 2 && i < 4 ? await opgeslagenModelteksten() : null;
          const gerechtVoor = i >= 4 ? await gerecht() : null;
          if (gerechtVoor) assert.match(JSON.stringify(gerechtVoor), /PRIVE-WERK-ADVIES/,
            'het positieve modelantwoord staat vast voordat de intrekkingsproef begint');
          const lezingenVoor = fs.readFileSync(spoor, 'utf8').trim().split('\n').length;
          pauze = { storing: i % 2 === 1, gestart: Promise.withResolvers(), klaar: null };
          const bezig = post(B.base, pad, { ...body, onderwerp: 'Lopende werksessie ' + i }, token);
          assert.equal(await Promise.race([pauze.gestart.promise.then(() => 'model'), bezig.then(() => 'antwoord')]), 'model');
          const uit = await fetch(A.base + '/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'rtg-meld-af': token }, body: '{}' });
          assert.equal(uit.status, 200); await uit.json();
          pauze.klaar(); pauze = null;
          const geweigerd = await bezig; assert.equal(geweigerd.status, 403, pad);
          if (i >= 2 && i < 4) assert.equal(await opgeslagenModelteksten(), opgeslagenVoor, 'geen laat modelantwoord in de gedeelde marketingopslag');
          if (i >= 4) assert.deepEqual(await gerecht(), gerechtVoor, 'intrekking schrijft geen recept of kennis over de bestaande kaart');
          assert.doesNotMatch(JSON.stringify(geweigerd.body), /PRIVE-(WERK|LAAT)-ADVIES/);
          const nieuw = fs.readFileSync(spoor, 'utf8').trim().split('\n').slice(lezingenVoor).map(r => JSON.parse(r));
          doorGedeeldeBron = nieuw.some(r => r.voor === false && r.na === true);
        }
        assert.ok(doorGedeeldeBron, 'stand ' + i + ': lokaal nog open en gesloten door de echte gedeelde bron');
      }
    } finally {
      if (pauze?.klaar) pauze.klaar(); if (A) await stop(A.child); if (B) await stop(B.child);
      model.closeAllConnections(); await new Promise(r => model.close(r));
      await pool.end();
    }
  });

for (const redisAan of [true, false]) test('kluisinzage herleest logout op andere server vóór ontsleuteling, Redis=' + redisAan,
  { timeout: 60000 }, async () => {
    let A, B;
    const map = path.join(MAP, 'kluis-' + redisAan); fs.mkdirSync(map);
    const fasePad = path.join(map, 'fase'), binnen = path.join(map, 'binnen'), vrij = path.join(map, 'vrij');
    const spoor = path.join(map, 'bron.log'), wrapper = path.join(map, 'server.cjs');
    fs.writeFileSync(wrapper, [
      'const fs = require("node:fs");',
      'const pauze = async fase => { if (!fs.existsSync(' + JSON.stringify(fasePad) + ') || fs.readFileSync(' + JSON.stringify(fasePad) + ', "utf8") !== fase) return; fs.writeFileSync(' + JSON.stringify(binnen) + ', fase); await require(' + JSON.stringify(path.join(__dirname, 'helper.js')) + ').wachtOpWaarde(() => fs.existsSync(' + JSON.stringify(vrij) + '), { ms:4000, stap:10, wat:"proefbarriere" }); };',
      'const busModule = require(' + JSON.stringify(require.resolve('../server/bus')) + '); const maak = busModule.maakBus;',
      'busModule.maakBus = (...args) => { const bus = maak(...args); return { ...bus, subscribe(k, fn) { if (!["rtg:intrekking:v1","rtg:sessies:v1"].includes(k)) return bus.subscribe(k, fn); } }; };',
      'const accounts = require(' + JSON.stringify(require.resolve('../server/accounts')) + '); const controleer = accounts.controleerSessiereferentie;',
      'accounts.controleerSessiereferentie = async ref => { const voor = accounts.sessiereferentieActueel(ref); const na = await controleer(ref); fs.appendFileSync(' + JSON.stringify(spoor) + ', JSON.stringify({voor,na})+"\\n"); return na; };',
      'const pad = ' + JSON.stringify(require.resolve('../server/kern/afdelingen/inzage')) + '; const maakInzage = require(pad);',
      'require.cache[pad].exports = ctx => maakInzage({...ctx, keyVanCodenaam: async c => { const tref = await ctx.keyVanCodenaam(c); await pauze("zoeken"); return tref; }});',
      'const log = require(' + JSON.stringify(require.resolve('../server/inzagelog')) + '); const noteer = log.noteerVast;',
      'log.noteerVast = async (...args) => { const r = await noteer(...args); await pauze("journaal"); return r; };',
      'require(' + JSON.stringify(require.resolve('../server/server')) + ');'
    ].join('\n'));
    const env = { SMTP_URL: '', REDIS_URL: redisAan ? process.env.REDIS_URL : '', RTG_OWNER_EMAIL: OWNER,
      RTG_SECRET_KEY: 's'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64) };
    try {
      A = await startServer({ env: { ...env, RTG_DATA_DIR: path.join(map, 'a') } });
      const beheer = await login(A.base);
      assert.equal((await post(A.base, '/api/command/recht/nood', { recht: 'kluis-inzage',
        reden: 'Synthetische inzageproef voor actuele sessiecontrole.' }, beheer)).status, 200);
      const lid = await post(A.base, '/api/auth/register', { name: 'PRIVE-KLUISNAAM',
        email: 'kluis-cluster-' + redisAan + '-' + Date.now() + '@example.test', phone: '0612345678',
        password: 'geheim123', geboortedatum: '1991-03-03', geslacht: 'm', tier: 'rtg', pasApp: 'rtg' });
      assert.equal(lid.status, 200, JSON.stringify(lid.body));
      const staat = await post(A.base, '/api/state', {}, lid.body.token);
      const vraag = { kamer: 'klantenservice', codenaam: staat.body.state.user.codename };
      B = await startServer({ script: wrapper, env: { ...env, RTG_DATA_DIR: path.join(map, 'b') } });
      for (const fase of ['zoeken', 'journaal']) {
        const token = await login(A.base);
        const goed = await post(B.base, '/api/office/inzage', vraag, token);
        assert.equal(goed.status, 200, JSON.stringify(goed.body)); assert.equal(goed.body.inzage.naam, 'PRIVE-KLUISNAAM');
        fs.writeFileSync(fasePad, fase);
        const bezig = post(B.base, '/api/office/inzage', vraag, token);
        for (let n=0; n<200 && !fs.existsSync(binnen); n++) await new Promise(r=>setTimeout(r,10));
        assert.equal(fs.existsSync(binnen), true, 'de gevraagde wachtgrens is bereikt');
        assert.equal((await post(A.base, '/api/logout', {}, token)).status, 200);
        fs.writeFileSync(vrij, 'vrij');
        const uit = await bezig;
        assert.equal(uit.status, 403, fase); assert.equal(uit.body.inzage, undefined);
        assert.doesNotMatch(JSON.stringify(uit.body), /PRIVE-KLUISNAAM|kluis-cluster/);
        for (const p of [fasePad, binnen, vrij]) fs.rmSync(p);
      }
      const lezingen = fs.readFileSync(spoor, 'utf8').trim().split('\n').map(s=>JSON.parse(s));
      assert.equal(lezingen.filter(r=>r.voor === true && r.na === false).length, 2,
        'beide lokale caches waren nog geldig vóór de gedeelde herlezing');
    } finally {
      fs.writeFileSync(vrij, 'vrij');
      if (A) await stop(A.child); if (B) await stop(B.child);
    }
  });

for (const redisAan of [true, false]) test('gegevensuitvoer herleest logout na persoonlijke bronwacht, Redis=' + redisAan,
  { timeout: 60000 }, async () => {
    let A, B;
    const map = path.join(MAP, 'uitvoer-' + redisAan); fs.mkdirSync(map);
    const fasePad = path.join(map, 'fase'), binnen = path.join(map, 'binnen'), vrij = path.join(map, 'vrij');
    const spoor = path.join(map, 'bron.log'), wrapper = path.join(map, 'server.cjs');
    fs.writeFileSync(wrapper, [
      'const fs = require("node:fs");',
      'const pauze = async fase => { if (!fs.existsSync(' + JSON.stringify(fasePad) + ') || fs.readFileSync(' + JSON.stringify(fasePad) + ', "utf8") !== fase) return; fs.writeFileSync(' + JSON.stringify(binnen) + ', fase); await require(' + JSON.stringify(path.join(__dirname, 'helper.js')) + ').wachtOpWaarde(() => fs.existsSync(' + JSON.stringify(vrij) + '), { ms:4000, stap:10, wat:"proefbarriere" }); };',
      'const busModule = require(' + JSON.stringify(require.resolve('../server/bus')) + '); const maak = busModule.maakBus;',
      'busModule.maakBus = (...args) => { const bus = maak(...args); return { ...bus, subscribe(k, fn) { if (!["rtg:intrekking:v1","rtg:sessies:v1"].includes(k)) return bus.subscribe(k, fn); } }; };',
      'const accounts = require(' + JSON.stringify(require.resolve('../server/accounts')) + '); const controleer = accounts.controleerSessiereferentie;',
      'accounts.controleerSessiereferentie = async ref => { const voor = accounts.sessiereferentieActueel(ref); const na = await controleer(ref); fs.appendFileSync(' + JSON.stringify(spoor) + ', JSON.stringify({voor,na})+"\\n"); return na; };',
      'const pad = ' + JSON.stringify(require.resolve('../server/kern/identiteit/identiteitsuitvoer')) + '; const maakUitvoer = require(pad);',
      'require.cache[pad].exports = ({kern}) => { const origineel = kern.naamlaag.kaartVoor; kern.naamlaag.kaartVoor = async (...args) => { const data = origineel(...args); await pauze("bron"); return data; }; const uitvoer = maakUitvoer({kern}); return async (...args) => { const data = await uitvoer(...args); await pauze("uitlevering"); return data; }; };',
      'require(' + JSON.stringify(require.resolve('../server/server')) + ');'
    ].join('\n'));
    const env = { SMTP_URL: '', REDIS_URL: redisAan ? process.env.REDIS_URL : '', RTG_OWNER_EMAIL: OWNER,
      RTG_SECRET_KEY: 's'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64) };
    try {
      A = await startServer({ env: { ...env, RTG_DATA_DIR: path.join(map, 'a') } });
      const beheer = await login(A.base);
      assert.ok(beheer);
      B = await startServer({ script: wrapper, env: { ...env, RTG_DATA_DIR: path.join(map, 'b') } });
      for (const fase of ['bron', 'uitlevering']) {
        const token = await login(A.base);
        const goed = await post(B.base, '/api/privacy/export', {}, token);
        assert.equal(goed.status, 200, JSON.stringify(goed.body));
        assert.ok(goed.body.identiteit.bronnen.eigenNamen.beschikbaar, 'de echte uitvoer is eerst toegankelijk');
        fs.writeFileSync(fasePad, fase);
        const bezig = post(B.base, '/api/privacy/export', {}, token);
        for (let n=0; n<200 && !fs.existsSync(binnen); n++) await new Promise(r=>setTimeout(r,10));
        assert.equal(fs.existsSync(binnen), true, 'de persoonlijke wachtgrens is bereikt');
        assert.equal((await post(A.base, '/api/logout', {}, token)).status, 200);
        fs.writeFileSync(vrij, 'vrij');
        const uit = await bezig;
        assert.equal(uit.status, 401, fase);
        assert.equal(uit.body.identiteit, undefined, 'geen persoonlijke brondata in het antwoord');
        for (const p of [fasePad, binnen, vrij]) fs.rmSync(p);
      }
      const lezingen = fs.readFileSync(spoor, 'utf8').trim().split('\n').map(s=>JSON.parse(s));
      assert.equal(lezingen.filter(r=>r.voor === true && r.na === false).length, 2,
        'beide lokale caches waren geldig totdat de gedeelde herlezing intrekking vond');
    } finally {
      fs.writeFileSync(vrij, 'vrij');
      if (A) await stop(A.child); if (B) await stop(B.child);
    }
  });
