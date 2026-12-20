/* ============================================================================
   DE BEURT (server/lib/beurt.js): hooguit een verzoek begint per lusronde.

   Wat hier vastligt, en waar het op zakt:
    1. de oudste eerst, elke start in een eigen lusronde, met een timer en een
       vreemde setImmediate ertussen; een ronde start er precies een, en een
       lege rij laat niets gepland staan. De besturingsproef ernaast: dezelfde
       zes over een socket naar node:http zonder beurt beginnen in dezelfde
       ronde, dus het instrument ziet stapeling.
    2. de context: elk verzoek de winkels van zijn eigen 'request'-event, en
       de rij zelf in de nulcontext (geen handeling, geen winkel; invariant I4).
    3. een echte server via app.listen: twaalf tegelijk, elk antwoord komt,
       elk met een eigen effectteller en handeling en de winkels van listen().
    4-6. een client die weg is voordat hij aan de beurt is, start niet: per
       motor de eigen plek, zijn wacht telt mee, en de teller van open
       verzoeken blijft kloppen.
    7. de body komt heel aan na een wacht, op node:http en op http2.
    8. de eigen motor: pipelining in volgorde, elk verzoek met een eigen
       effectteller en in de context van de socket (niet van het vorige
       verzoek, en ook zo ingepland), en een body die binnenkomt terwijl het
       verzoek wacht, gaat niet verloren.
    9. een gooi uit de app: dezelfde uitkomst als zonder beurt, en de rij
       loopt door.
   10. het plafond: daarboven start de oudste meteen, in zijn eigen context;
       gooit die, dan blijft de verbinding die het plafond raakte heel (het
       volgende gepijplijnde en keep-alive-verzoek krijgen hun antwoord) en
       komt de gooi in de nulcontext bij uncaughtException aan.
   11. een vers proces begint op nul, met niets gepland.
   12. /api/metrics toont de stand van de beurt.

   Elke wacht hier heeft een grens (binnen()): een rij die vastloopt laat een
   toets zakken met een reden, in plaats van hem tot de tijdslimiet te laten
   hangen.

   Draai los: node --test test/beurt.test.js
   ========================================================================== */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const http2 = require('node:http2');
const net = require('node:net');
const path = require('node:path');
const { once, EventEmitter } = require('node:events');
const { spawnSync } = require('node:child_process');
const { AsyncLocalStorage } = require('node:async_hooks');
const { performance } = require('node:perf_hooks');
const { metBeurt, beurtStand, LATER, PLAFOND } = require('../server/lib/beurt');
const web = require('../server/web');
const handeling = require('../server/opzet/handeling');
const effectmeter = require('../server/effectmeter');
const meting = require('../server/meting');

const T = { timeout: 30000 };
/* Elke wacht heeft een grens: een beurt die vastloopt hoort een toets te laten
   ZAKKEN, met een reden, en niet tot de tijdslimiet te laten hangen. */
function binnen(belofte, wat, ms = 5000) {
  let klok;
  const op = new Promise((ja, nee) => { klok = setTimeout(() => nee(new Error(wat + ': niet binnen ' + ms + ' ms')), ms); });
  return Promise.race([belofte, op]).finally(() => clearTimeout(klok));
}
const bezig = (ms) => { const eind = performance.now() + ms; while (performance.now() < eind); };
/* Een nagemaakt verzoek: precies de velden die de beurt leest, plus wat de
   handelingsmiddleware nodig heeft. */
function nep(naam) {
  const res = new EventEmitter();
  res.destroyed = false;
  return { req: { naam, id: 'beurt-' + naam, path: '/' + naam, method: 'GET', destroyed: false }, res };
}
/* Wacht tot de rij leeg is en er niets meer gepland staat. */
const leeg = () => binnen(new Promise((ja) => {
  const kijk = () => { const s = beurtStand(); if (s.wachtend === 0 && !s.gepland) ja(); else setImmediate(kijk); };
  setImmediate(kijk);
}), 'de rij liep niet leeg');
/* Zet n verzoeken voor in de rij die elk ms bezig zijn: zo wacht wat daarna
   binnenkomt echt een aantal lusrondes. */
function blokkeer(n, ms) {
  const ingang = metBeurt(() => bezig(ms));
  for (let i = 0; i < n; i++) { const v = nep('blok' + i); ingang(v.req, v.res); }
}
/* De rondes van de rij tellen, langs de globale setImmediate. */
function telRondes(bij) {
  const echt = global.setImmediate;
  global.setImmediate = function (fn, ...a) {
    if (fn && fn.name === 'aanDeBeurt') return echt.call(this, function () { bij(); return fn.apply(this, arguments); }, ...a);
    return echt.call(this, fn, ...a);
  };
  return () => { global.setImmediate = echt; };
}
function vraag(poort, pad, opties = {}) {
  return binnen(new Promise((ja, nee) => {
    const r = http.request({ host: '127.0.0.1', port: poort, path: pad, method: opties.method || 'GET', agent: false,
      headers: opties.headers || {} }, (a) => {
      const delen = []; a.on('data', c => delen.push(c));
      a.on('end', () => ja({ status: a.statusCode, lijf: Buffer.concat(delen).toString() }));
    });
    r.on('error', nee);
    r.end(opties.lijf);
  }), 'geen antwoord op ' + pad);
}
/* app.listen met een motor uit de omgeving, zoals test/standbypoort-antwoord.test.js. */
async function luister(app, motor) {
  const vorige = motor ? process.env[motor] : undefined;
  if (motor) process.env[motor] = '1';
  let srv;
  try { srv = app.listen(0, '127.0.0.1'); }
  finally { if (motor) { if (vorige === undefined) delete process.env[motor]; else process.env[motor] = vorige; } }
  await once(srv, 'listening');
  return srv;
}

test('1. de oudste eerst, elke start in een eigen lusronde, en een timer en een vreemde setImmediate komen ertussen', T, async () => {
  let rondes = 0, tikken = 0, stop = false, beurten = 0, srv = null;
  const tik = () => { rondes++; if (!stop) setImmediate(tik); };
  setImmediate(tik);
  const klok = setInterval(() => { tikken++; }, 1);
  const starts = [], samen = [], N = 6;
  const ingang = metBeurt((req) => { starts.push({ naam: req.naam, ronde: rondes, tik: tikken }); bezig(2); });
  try {
    const terug = telRondes(() => { beurten++; });
    try {
      for (let i = 0; i < N; i++) {
        const v = nep(i);
        assert.equal(ingang(v.req, v.res), LATER, 'de beurt zegt de motor dat de app later begint');
      }
      assert.equal(starts.length, 0, 'niets begint in de aanroep zelf');
      assert.equal(beurtStand().wachtend, N);
      await leeg();
      /* Nog drie lusrondes: plant de rij na de laatste start toch een lege
         ronde, dan loopt die hierin en telt telRondes hem mee. */
      for (let i = 0; i < 3; i++) await new Promise(r => setImmediate(r));
    } finally { terug(); }

    /* De besturingsproef: dezelfde zes, maar over een socket naar node:http
       ZONDER beurt, met dezelfde handler en hetzelfde instrument. */
    srv = http.createServer((req, res) => { samen.push({ ronde: rondes, tik: tikken }); bezig(2); res.end(); });
    srv.listen(0, '127.0.0.1');
    await once(srv, 'listening');
    const sok = net.connect(srv.address().port, '127.0.0.1');
    await once(sok, 'connect');
    let t = '';
    const allemaal = new Promise((ja) => sok.on('data', (c) => { t += c; if ((t.match(/HTTP\/1\.1 200/g) || []).length >= N) ja(); }));
    sok.write('GET / HTTP/1.1\r\nHost: x\r\n\r\n'.repeat(N));
    await binnen(allemaal, 'node:http beantwoordde de besturingsproef niet');
    sok.destroy();
  } finally { stop = true; clearInterval(klok); if (srv) srv.close(); }
  assert.deepEqual(starts.map(s => s.naam), [0, 1, 2, 3, 4, 5], 'de oudste eerst');
  for (let i = 1; i < N; i++) {
    assert.ok(starts[i].ronde > starts[i - 1].ronde, 'start ' + i + ' viel in dezelfde lusronde als de vorige');
    assert.ok(starts[i].tik > starts[i - 1].tik, 'tussen start ' + (i - 1) + ' en ' + i + ' kwam de timer niet aan de beurt');
  }
  assert.equal(beurten, N, 'precies een ronde per verzoek: geen lege ronde erachteraan, en een lege rij plant niets');
  assert.equal(beurtStand().gepland, false);
  assert.equal(samen.length, N);
  assert.equal(new Set(samen.map(s => s.ronde + '/' + s.tik)).size, 1,
    'zonder beurt hoorden de zes in een lusronde te beginnen; ziet het instrument dat niet, dan zegt de proef hierboven niets');
});

test('2. elk verzoek krijgt de winkels van zijn eigen request-event, en de rij zelf draait in de nulcontext', T, async () => {
  const als = new AsyncLocalStorage();
  const mw = handeling.middleware({ data: () => null, log: () => {} });
  const gezien = [], rondes = [];
  const ingang = metBeurt((req, res) => mw(req, res, () => {
    gezien.push({ naam: req.naam, winkel: als.getStore(), eigen: handeling.huidige() === req.handeling });
    res.emit('finish');
  }));
  const terug = telRondes(() => { rondes.push({ winkel: als.getStore(), handeling: handeling.huidige() }); });
  try {
    als.run('A', () => { const v = nep('a'); ingang(v.req, v.res); });
    { const v = nep('b'); ingang(v.req, v.res); }
    als.run('C', () => { const v = nep('c'); ingang(v.req, v.res); });
    await leeg();
  } finally { terug(); }
  assert.deepEqual(gezien, [
    { naam: 'a', winkel: 'A', eigen: true },
    { naam: 'b', winkel: undefined, eigen: true },
    { naam: 'c', winkel: 'C', eigen: true }
  ], 'geen verzoek in de context van een ander of van de rij');
  assert.equal(rondes.length, 3);
  for (const r of rondes) {
    assert.equal(r.winkel, undefined, 'de rij erfde de winkel van een verzoek');
    assert.equal(r.handeling, null, 'de rij erfde een handeling (I4)');
  }
});

test('3. een echte server: twaalf tegelijk, elk antwoord komt, met een eigen teller en handeling en de winkels van listen()', T, async () => {
  const als = new AsyncLocalStorage();
  const app = web();
  app.use((req, res, next) => effectmeter.perVerzoek(() => next()));
  app.use(handeling.middleware({ data: () => null, log: () => {} }));
  const tellers = new Set(), handelingen = new Set(), winkels = new Set();
  app.get('/v/:n', (req, res) => {
    tellers.add(effectmeter.huidig()); handelingen.add(handeling.huidige()); winkels.add(als.getStore());
    res.json({ n: req.params.n });
  });
  const voor = beurtStand().gestart, N = 12;
  const srv = await als.run('opstart', () => luister(app));
  try {
    const uit = await Promise.all(Array.from({ length: N }, (_, i) => vraag(srv.address().port, '/v/' + i)));
    assert.deepEqual(uit.map(u => JSON.parse(u.lijf).n), Array.from({ length: N }, (_, i) => String(i)));
  } finally { srv.close(); }
  assert.equal(beurtStand().gestart - voor, N, 'app.listen gaat langs de beurt');
  assert.equal(tellers.size, N, 'twee verzoeken deelden een effectteller');
  assert.equal(handelingen.size, N, 'twee verzoeken deelden een handeling');
  assert.ok(![...tellers].includes(undefined) && ![...handelingen].includes(null));
  assert.deepEqual([...winkels], ['opstart'], 'de app ziet de winkels van listen()');
});

test('4. een client die weg is voordat hij aan de beurt is, start niet: per motor de eigen plek', T, async () => {
  const vormen = [
    ['node:http, req', { destroyed: true }, { destroyed: false }, false],
    ['node:http, res', { destroyed: false }, { destroyed: true }, false],
    ['http2, stream', { destroyed: false }, { stream: { destroyed: true } }, false],
    ['eigen motor, socket', { socket: { destroyed: true } }, {}, false],
    ['node:http, levend', { destroyed: false, socket: { destroyed: false } }, { destroyed: false }, true],
    ['http2, levend', { destroyed: false }, { stream: { destroyed: false } }, true],
    ['eigen motor, levend', { socket: { destroyed: false } }, {}, true]
  ];
  const gestart = [];
  const ingang = metBeurt((req) => { gestart.push(req.naam); });
  const voor = beurtStand().overgeslagen, somVoor = beurtStand().wachtSomMs, WACHT = 5;
  for (const [naam, req, res] of vormen) ingang(Object.assign({ naam }, req), res);
  bezig(WACHT);   // elk van de zeven wacht nu minstens WACHT ms
  await leeg();
  assert.deepEqual(gestart, vormen.filter(v => v[3]).map(v => v[0]));
  assert.equal(beurtStand().overgeslagen - voor, 4);
  /* De wacht telt ook voor wie wordt overgeslagen (de HELP van de metriek zegt
     "tot start of overslaan"): de drie levende alleen komen niet aan 7 x 5 ms. */
  assert.ok(beurtStand().wachtSomMs - somVoor >= vormen.length * WACHT, 'de wacht van een overgeslagen verzoek telde niet mee');
});

test('5. een verzoek dat sluit terwijl het wacht, laat de teller van open verzoeken niet hangen', T, async () => {
  const mw = meting.middleware();
  let gestart = 0;
  const ingang = metBeurt((req, res) => mw(req, res, () => { gestart++; res.emit('finish'); }));
  const open = meting.samenvatting().open;
  const a = nep('a'), b = nep('b');
  ingang(a.req, a.res); ingang(b.req, b.res);
  /* Wat node:http doet als de client ophangt: vernietigd, en 'close' is al geweest. */
  b.req.destroyed = true; b.res.destroyed = true; b.res.emit('close');
  await leeg();
  assert.equal(gestart, 1, 'alleen het levende verzoek');
  assert.equal(meting.samenvatting().open, open, 'een gestart dood verzoek telt voor altijd als open');
});

test('6. een echte client die ophangt terwijl hij wacht, op node:http en http2: niet gestart, en niets blijft open', T, async () => {
  for (const motor of [null, 'RTG_EIGEN_HTTP2']) {
    const app = web();
    app.use(meting.middleware());
    let gestart = 0;
    app.get('/weg', (req, res) => { gestart++; res.json({}); });
    const srv = await luister(app, motor);
    const poort = srv.address().port;
    await leeg();
    const open = meting.samenvatting().open, voor = beurtStand().overgeslagen;
    /* Een gewone luisteraar en geen events.once: die hangt een 'error'-
       luisteraar aan het verzoek, en dan meldt node de afbreking als fout. */
    const aangekomen = new Promise(ja => srv.once(motor ? 'stream' : 'request', ja));
    let sessie = null;
    try {
      blokkeer(40, 3);
      if (motor) {
        sessie = http2.connect('http://127.0.0.1:' + poort);
        const r = sessie.request({ ':path': '/weg' });
        r.on('error', () => {});
        r.on('ready', () => r.close(http2.constants.NGHTTP2_CANCEL));
      } else {
        const sok = net.connect(poort, '127.0.0.1', () => sok.end('GET /weg HTTP/1.1\r\nHost: x\r\n\r\n'));
        sok.on('error', () => {});
      }
      const eerste = await binnen(aangekomen, 'het verzoek kwam niet binnen');
      if (!eerste.destroyed) await binnen(new Promise(ja => eerste.once('close', ja)), 'de client ging niet weg');
      assert.ok(beurtStand().wachtend > 0, (motor || 'node:http') + ': het verzoek moet nog wachten als de client weg is, anders toetst dit niets');
      await leeg();
    } finally { if (sessie) sessie.close(); srv.close(); }
    assert.equal(gestart, 0, (motor || 'node:http') + ': een verzoek zonder client werd gestart');
    assert.equal(beurtStand().overgeslagen - voor, 1, motor || 'node:http');
    assert.equal(meting.samenvatting().open, open, motor || 'node:http');
  }
});

test('7. de body komt heel aan na een wacht, op node:http en http2', T, async () => {
  const lang = 'x'.repeat(50000);
  for (const motor of [null, 'RTG_EIGEN_HTTP2']) {
    const app = web();
    app.use(web.json({ limit: '1mb' }));
    app.post('/echo', (req, res) => res.json({ lengte: String(req.body.tekst).length }));
    const srv = await luister(app, motor);
    const poort = srv.address().port;
    await leeg();
    const voor = beurtStand().gestart;
    try {
      blokkeer(10, 2);
      let lengte;
      if (motor) {
        const sessie = http2.connect('http://127.0.0.1:' + poort);
        const r = sessie.request({ ':path': '/echo', ':method': 'POST', 'content-type': 'application/json' });
        r.end(JSON.stringify({ tekst: lang }));
        let t = ''; r.setEncoding('utf8'); r.on('data', c => { t += c; });
        try { await binnen(once(r, 'end'), 'geen antwoord over http2'); } finally { sessie.close(); }
        lengte = JSON.parse(t).lengte;
      } else {
        const u = await vraag(poort, '/echo', { method: 'POST', headers: { 'content-type': 'application/json' }, lijf: JSON.stringify({ tekst: lang }) });
        lengte = JSON.parse(u.lijf).lengte;
      }
      assert.equal(lengte, lang.length, motor || 'node:http');
      assert.equal(beurtStand().gestart - voor, 11, (motor || 'node:http') + ': het verzoek ging langs de beurt');
    } finally { srv.close(); }
  }
});

test('8. de eigen motor: pipelining in volgorde en in de context van de socket, en een body die binnenkomt terwijl het verzoek wacht', T, async () => {
  const als = new AsyncLocalStorage();
  const app = web();
  app.use(web.json());
  const tellers = [];
  const winkels = [];
  app.use((req, res, next) => effectmeter.perVerzoek((t) => { tellers.push(t); winkels.push(als.getStore()); next(); }));
  app.post('/echo', (req, res) => res.json({ tekst: req.body.tekst }));
  app.get('/hoi', (req, res) => res.json({ tekst: 'hoi' }));
  const srv = await als.run('listen', () => luister(app, 'RTG_EIGEN_HTTP'));
  const poort = srv.address().port;
  const post = (tekst) => { const l = JSON.stringify({ tekst }); return 'POST /echo HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: ' + Buffer.byteLength(l) + '\r\n\r\n' + l; };
  const lees = (sok, n) => new Promise((ja) => {
    let t = '';
    const klaar = () => ja((t.match(/\{"tekst":"[^"]*"\}/g) || []).map(s => JSON.parse(s).tekst));
    sok.on('data', (c) => { t += c; if ((t.match(/\{"tekst":/g) || []).length >= n) klaar(); });
    sok.on('close', klaar);
    setTimeout(() => { sok.destroy(); }, 5000).unref();
  });
  /* Waar de motor het volgende verzoek op de verbinding inplant: in de
     nulcontext, niet in die van het vorige verzoek. Precies dit telt de I4-
     peiling (scripts/lib/contextdoorgifte-peil.js) als een timer die in een
     verzoek werd gezet, maar die rijdt de eigen motor niet. */
  const plannen = [];
  const echt = global.setImmediate;
  global.setImmediate = function (fn, ...a) {
    if (/ganaarVolgende/.test(new Error().stack)) plannen.push({ teller: effectmeter.huidig(), winkel: als.getStore() });
    return echt.call(this, fn, ...a);
  };
  try {
    const sok = net.connect(poort, '127.0.0.1');
    await once(sok, 'connect');
    const antwoorden = lees(sok, 3);
    sok.write(post('een') + 'GET /hoi HTTP/1.1\r\nHost: x\r\n\r\n' + post('drie'));
    assert.deepEqual(await antwoorden, ['een', 'hoi', 'drie'], 'drie verzoeken op een verbinding, in volgorde');
    global.setImmediate = echt;
    assert.equal(new Set(tellers).size, 3, 'het volgende verzoek op de verbinding begon in de context van het vorige');
    assert.ok(plannen.length > 0, 'de motor plande geen volgend verzoek in, dan toetst dit niets');
    for (const p of plannen) assert.deepEqual(p, { teller: null, winkel: undefined }, 'het volgende verzoek werd ingepland in de context van het vorige (I4)');
    /* listen() draait in een winkel en de socket niet (node maakt hem buiten
       JS aan): het eerste verzoek ziet de winkel dus niet, en de volgende
       horen precies dat ook te zien, niet de context van de verbinding. */
    assert.equal(winkels.length, 3);
    assert.equal(new Set(winkels).size, 1, 'een gepijplijnd verzoek kreeg een andere context dan het eerste op die socket');
    sok.destroy();

    const deel = net.connect(poort, '127.0.0.1');
    await once(deel, 'connect');
    const antwoord = lees(deel, 1);
    const ruw = post('in twee stukken');
    const knip = ruw.length - 8;
    blokkeer(30, 2);
    const binnenTot = () => { const s = beurtStand(); return s.wachtend + s.gestart + s.overgeslagen; };
    const voor = binnenTot();
    deel.write(ruw.slice(0, knip));
    // Wacht tot de motor het verzoek (de kop) aan de rij gaf; de rij is FIFO.
    for (let i = 0; i < 5000 && binnenTot() !== voor + 1; i++) await new Promise(r => setTimeout(r, 1));
    assert.equal(binnenTot(), voor + 1, 'de motor gaf het verzoek niet aan de rij');
    assert.ok(beurtStand().wachtend > 0, 'het verzoek moet nog wachten als de rest binnenkomt, anders toetst dit niets');
    deel.write(ruw.slice(knip));
    assert.deepEqual(await antwoord, ['in twee stukken'], 'wat binnenkwam terwijl het verzoek wachtte, ging verloren');
    deel.destroy();
  } finally { global.setImmediate = echt; srv.close(); }
});

/* In een eigen proces: een uncaughtException in deze runner telt als een
   gezakte toets, en juist die gooi is hier de uitkomst. */
const GOOI = `
const http = require('http');
const { metBeurt } = require(process.env.BEURT_PAD);
const fouten = [];
process.on('uncaughtException', (e) => fouten.push(e.message));
const beurt = process.env.BEURT_VORM === 'beurt';
const app = (req, res) => { if (req.url === '/gooi') throw new Error('gooi'); res.end('ok ' + req.url); };
const srv = http.createServer(beurt ? metBeurt(app) : app);
srv.listen(0, '127.0.0.1', async () => {
  const haal = (pad) => new Promise((ja) => {
    const r = http.get({ host: '127.0.0.1', port: srv.address().port, path: pad, agent: false }, (a) => {
      let t = ''; a.on('data', c => { t += c; }); a.on('end', () => ja(t)); });
    r.setTimeout(500, () => { r.destroy(); ja('geen antwoord'); });
    r.on('error', () => ja('geen antwoord'));
  });
  const gooi = await haal('/gooi');
  const daarna = await Promise.all([haal('/a'), haal('/b')]);
  let rij = null;
  if (beurt) {
    rij = [];
    const ingang = metBeurt((req) => { if (req.url === '/gooi') throw new Error('gooi in de rij'); rij.push(req.url); });
    for (const url of ['/gooi', '/x', '/y']) ingang({ url, destroyed: false }, { destroyed: false });
    for (let i = 0; i < 400 && (rij.length < 2 || fouten.length < 2); i++) await new Promise(r => setTimeout(r, 5));
  }
  process.stdout.write(JSON.stringify({ gooi, daarna, fouten, rij }));
  process.exit(0);
});`;

test('9. een gooi uit de app: dezelfde uitkomst als zonder beurt, en de rij erachter loopt door', T, () => {
  const draai = (vorm) => {
    const r = spawnSync(process.execPath, ['-e', GOOI], { encoding: 'utf8', timeout: 20000,
      env: Object.assign({}, process.env, { BEURT_VORM: vorm, BEURT_PAD: path.join(__dirname, '..', 'server', 'lib', 'beurt.js') }) });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const zonder = draai('direct'), met = draai('beurt');
  assert.deepEqual(zonder, { gooi: 'geen antwoord', daarna: ['ok /a', 'ok /b'], fouten: ['gooi'], rij: null }, 'de besturingsproef');
  assert.deepEqual(met, { gooi: 'geen antwoord', daarna: ['ok /a', 'ok /b'], fouten: ['gooi', 'gooi in de rij'], rij: ['/x', '/y'] });
});

/* Ook in een eigen proces, om dezelfde reden. Bij het eerste echte verzoek
   staan er PLAFOND nepverzoeken voor, waarvan het oudste gooit: dat verzoek
   brengt de rij dus boven het plafond, en de gooi valt in ZIJN 'request'-
   event. Op dezelfde verbinding volgen twee gepijplijnde verzoeken, en na drie
   antwoorden een vierde. Alleen als bron: het draait als `node -e`. */
function plafondGooi() {
  const http = require('http');
  const net = require('net');
  const { AsyncLocalStorage } = require('async_hooks');
  const { metBeurt, PLAFOND } = require(process.env.BEURT_PAD);
  const als = new AsyncLocalStorage();
  const fouten = [];
  process.on('uncaughtException', (e) => fouten.push({ bericht: e.message, winkel: als.getStore() || null }));
  const ingang = metBeurt((req, res) => res.end(req.url));
  let eerste = true;
  const srv = http.createServer((req, res) => {
    if (eerste) {
      eerste = false;
      const vul = metBeurt((r) => { if (r.gooi) throw new Error('gooi van de oudste'); });
      for (let i = 0; i < PLAFOND; i++) vul({ gooi: i === 0, destroyed: false }, { destroyed: false });
    }
    return ingang(req, res);
  });
  als.run('listen', () => srv.listen(0, '127.0.0.1', () => {
    const vraag = (n) => 'GET /v/' + n + ' HTTP/1.1\r\nHost: x\r\n\r\n';
    const s = net.connect(srv.address().port, '127.0.0.1', () => s.write(vraag(1) + vraag(2) + vraag(3)));
    let t = '', dicht = false, vierde = false;
    const klaar = () => {
      process.stdout.write(JSON.stringify({ antwoorden: t.match(/\/v\/\d/g) || [], status: t.match(/HTTP\/1\.1 \d+/g) || [], dicht, fouten }));
      process.exit(0);
    };
    s.on('data', (c) => {
      t += c;
      const n = (t.match(/\/v\/\d/g) || []).length;
      if (n >= 3 && !vierde) { vierde = true; s.write(vraag(4)); }
      if (n >= 4) klaar();
    });
    s.on('error', () => {});
    s.on('close', () => { dicht = true; klaar(); });
    setTimeout(klaar, 3000);
  }));
}

test('10. boven het plafond start de oudste meteen, in volgorde en in zijn eigen context, en zijn gooi raakt de verbinding van een ander niet', T, async () => {
  assert.equal(PLAFOND, 64, 'het plafond is een besluit (zie de kop van lib/beurt.js); wie het verzet, zet het hier ook');
  const als = new AsyncLocalStorage();
  const gestart = [];
  const ingang = metBeurt((req) => { gestart.push([req.naam, als.getStore()]); });
  const voor = beurtStand().doorgestart, N = PLAFOND + 3;
  for (let i = 0; i < N; i++) als.run('v' + i, () => { const v = nep(i); ingang(v.req, v.res); });
  assert.deepEqual(gestart, [[0, 'v0'], [1, 'v1'], [2, 'v2']], 'de drie oudsten, elk in zijn eigen context');
  assert.equal(beurtStand().doorgestart - voor, 3);
  assert.equal(beurtStand().wachtend, PLAFOND);
  assert.equal(beurtStand().maxWachtend, PLAFOND, 'er wachten nooit meer dan PLAFOND');
  await leeg();
  assert.deepEqual(gestart, Array.from({ length: N }, (_, i) => [i, 'v' + i]));

  const r = spawnSync(process.execPath, ['-e', '(' + plafondGooi.toString() + ')()'], { encoding: 'utf8', timeout: 20000,
    env: Object.assign({}, process.env, { BEURT_PAD: path.join(__dirname, '..', 'server', 'lib', 'beurt.js') }) });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), {
    antwoorden: ['/v/1', '/v/2', '/v/3', '/v/4'],
    status: ['HTTP/1.1 200', 'HTTP/1.1 200', 'HTTP/1.1 200', 'HTTP/1.1 200'],
    dicht: false,
    fouten: [{ bericht: 'gooi van de oudste', winkel: null }]
  }, 'de gooi van het oudste verzoek rolde de parser van de verbinding af die het plafond raakte, of kwam niet in de nulcontext aan');
});

test('11. een vers proces begint op nul, met niets gepland', T, () => {
  const r = spawnSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(require(process.argv[1]).beurtStand()))',
    path.join(__dirname, '..', 'server', 'lib', 'beurt.js')], { encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { wachtend: 0, gepland: false, gestart: 0, overgeslagen: 0, doorgestart: 0,
    maxWachtend: 0, wachtSomMs: 0, wachtMaxMs: 0 });
});

test('12. /api/metrics toont de stand van de beurt', T, async () => {
  blokkeer(3, 1);
  await leeg();
  const s = beurtStand(), tekst = meting.tekst();
  const regel = (naam) => { const m = tekst.match(new RegExp('^' + naam.replace(/[{}]/g, '\\$&') + ' (\\S+)$', 'm')); return m && m[1]; };
  assert.equal(regel('rtg_beurt_wachtrij{soort="nu"}'), String(s.wachtend));
  assert.equal(regel('rtg_beurt_wachtrij{soort="max"}'), String(s.maxWachtend));
  for (const k of ['gestart', 'overgeslagen', 'doorgestart']) assert.equal(regel('rtg_beurt_totaal{soort="' + k + '"}'), String(s[k]), k);
  assert.ok(s.wachtSomMs > 0 && s.wachtMaxMs > 0);
  assert.equal(regel('rtg_beurt_wacht_seconden_totaal'), (s.wachtSomMs / 1000).toFixed(6));
  assert.equal(regel('rtg_beurt_wacht_langste_seconden'), (s.wachtMaxMs / 1000).toFixed(6));
  assert.match(tekst, /# TYPE rtg_beurt_totaal counter/);
});
