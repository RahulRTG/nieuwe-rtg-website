/* Expliciete routerhandelingen: geen gedeelde kern, late binding behouden,
   bronfouten hoorbaar en de echte drie route-ingangen aangesloten.
   Bron: server/routes/klok.js, server/routes/vertaal.js, server/routes/boeken.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const contract = require('../server/opzet/routecontract');
const { maakDoorkijk } = require('../server/opzet/domeingrens');

test('alleen benoemde functies; geen algemene interface, prototype of schrijfrecht op bedrading', () => {
  const bron = { db: { data: { geheim: true } }, save() {}, klok: { klokLijst() { return []; }, klokVeeg() {} } };
  const c = contract(bron, 'klok', ['klok.klokLijst']);
  assert.deepEqual(Object.keys(c), ['klok']);
  assert.deepEqual(Object.keys(c.klok), ['klokLijst']);
  assert.equal(c.db, undefined);
  assert.equal(c.save, undefined);
  assert.equal(c.klok.klokVeeg, undefined);
  assert.equal(Object.getPrototypeOf(c), null);
  assert.equal(Object.getPrototypeOf(c.klok), null);
  assert.equal(Object.isFrozen(c), true);
  assert.equal(Object.isFrozen(c.klok), true);
  assert.equal(Reflect.set(c.klok, 'klokVeeg', () => {}), false);
  assert.equal(Reflect.deleteProperty(c.klok, 'klokLijst'), false);
  assert.throws(() => Object.defineProperty(c, 'db', { value: bron.db }), TypeError);
  assert.equal(Object.isFrozen(bron), false, 'de bron blijft van de samensteller');
});

test('late binding volgt vervanging van eigenaar en functie, met diens this', async () => {
  const bron = {};
  const c = contract(bron, 'proef', ['motor.lees']);
  assert.throws(() => c.motor.lees(), { code: 'ROUTE_CONTRACT_ONBESCHIKBAAR' });
  bron.motor = { stand: 1, lees(x) { return this.stand + x; } };
  assert.equal(c.motor.lees(2), 3);
  bron.motor = { stand: 5, async lees(x) { return this.stand + x; } };
  assert.equal(await c.motor.lees(2), 7);
  const fout = new Error('domein faalt');
  bron.motor.lees = () => { throw fout; };
  assert.throws(() => c.motor.lees(), e => e === fout);
  bron.motor.lees = async () => { throw fout; };
  await assert.rejects(c.motor.lees(), e => e === fout);
  delete bron.motor.lees;
  assert.throws(() => c.motor.lees(), { code: 'ROUTE_CONTRACT_ONBESCHIKBAAR' });
});

test('ongeldige en overlappende contracten worden geweigerd', () => {
  for (const paden of [[], ['x', 'x'], ['x', 'x.y'], ['x.y', 'x'], [''], ['x..y'],
    ['__proto__.x'], ['x.constructor'], ['prototype'], [null], ['x/y']])
    assert.throws(() => contract({}, 'proef', paden), TypeError);
  assert.throws(() => contract(null, 'proef', ['x']), TypeError);
  assert.throws(() => contract({}, '', ['x']), TypeError);
  const c = contract({ x: Object.create({ lees() {} }) }, 'proef', ['x.lees']);
  assert.throws(() => c.x.lees(), { code: 'ROUTE_CONTRACT_ONBESCHIKBAAR' });
  assert.throws(() => contract({ x: {} }, 'proef', ['x']).x(), { code: 'ROUTE_CONTRACT_ONBESCHIKBAAR' });
});

test('de bestaande domeindoorkijk blijft de buitenste beperking', () => {
  const bron = { klok: { lees: () => 'ja' }, geheim: { lees: () => 'nee' } };
  const c = contract(maakDoorkijk(bron, 'klok', ['klok']), 'klok', ['klok.lees', 'geheim.lees']);
  assert.equal(c.klok.lees(), 'ja');
  assert.throws(() => c.geheim.lees(), { code: 'ROUTE_CONTRACT_ONBESCHIKBAAR' });
});

test('routermetingen blijven de echte bewaker herkennen, inclusief middleware-arity', () => {
  const app = require('../server/web')();
  const bron = { app, auth: function auth(req, res, next) { next(); },
    klok: { klokLijst() {}, klokWekker() {}, klokTimer() {} } };
  const c = contract(bron, 'klok', ['app.post', 'auth', 'klok.klokLijst', 'klok.klokWekker', 'klok.klokTimer'], ['app.post', 'auth']);
  require('../server/routes/klok')(c);
  const lagen = app._routes().filter(r => r.pad === '/api/klok/mijn');
  assert.equal(lagen[0].laagNaam, 'auth', 'de bewaker mag niet onzichtbaar worden voor de routeproeven');
  assert.equal(c.auth.length, 3);
  bron.auth = function gewijzigd(req, res, next) { next(); };
  assert.equal(c.auth.name, 'gewijzigd', 'ook de beschrijving blijft brongebonden');
});

/* De echte samensteller wordt gelezen; alleen de andere routers worden niet
   gestart. Zo bewijst de proef de aansluiting, niet een tweede handgeschreven
   lijst die groen blijft wanneer de productieroute terug naar kern gaat. */
function monteer(bron) {
  const ontvangen = {}, routes = new Map();
  bron.app = { post(pad, ...handlers) { assert.equal(this, bron.app); routes.set(pad, handlers); } };
  bron.experience = { personalOS: {} };
  const root = path.join(__dirname, '..', 'server', 'opzet');
  const module = { exports: {} };
  const gekozen = new Set(['klok', 'vertaal', 'boeken']);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'routes-dwars.js'), 'utf8'), {
    module, require(naam) {
      if (naam === './routecontract') return contract;
      const soort = naam.replace('../routes/', '');
      if (gekozen.has(soort)) return ctx => {
        ontvangen[soort] = ctx;
        require(path.resolve(root, naam))(ctx);
      };
      return () => {};
    }
  }, { filename: 'routes-dwars.js' });
  module.exports(() => bron);
  return { ontvangen, routes };
}

function antwoord() {
  return { statusCode: 200, status(n) { this.statusCode = n; return this; }, json(body) { this.body = body; return this; } };
}

test('de drie echte routers ontvangen gesloten handelingen en behouden sessie, gastweigering en bronuitkomsten', async () => {
  const gezien = [];
  const bron = { db: { geheim: true }, save() {}, auth(req, res, next) { next(); },
    klok: { klokLijst: key => ({ key }), klokWekker: (key, b) => ({ key, ...b }),
      klokTimer: (key, b) => { gezien.push([key, b]); return { id: 'timer' }; }, klokVeeg() {} },
    boeken: { boekenBieb: () => [], boekenBoek: id => ({ id }), boekenVoortgang: key => ({ key }),
      boekenLees: (key, b) => ({ key, ...b }), intern() {} },
    i18n: { translate: async () => ({ text: 'hello', translated: true, from: 'nl', handmatig: false }), intern() {} } };
  const { ontvangen, routes } = monteer(bron);
  for (const ctx of Object.values(ontvangen)) {
    assert.equal(ctx.db, undefined);
    assert.equal(ctx.save, undefined);
    assert.equal(ctx.kern, undefined);
    assert.equal(Object.isFrozen(ctx), true);
    assert.deepEqual(Object.keys(ctx.app), ['post']);
  }
  assert.equal(ontvangen.klok.klok.klokVeeg, undefined);
  assert.equal(ontvangen.boeken.boeken.intern, undefined);
  assert.equal(ontvangen.vertaal.i18n.intern, undefined);
  assert.equal(routes.size, 9);
  const call = async (pad, session, body = {}) => {
    const res = antwoord(), req = { session, body };
    const handlers = routes.get(pad);
    let toegelaten = false;
    handlers[0](req, res, () => { toegelaten = true; });
    if (toegelaten) await handlers[1](req, res);
    return res;
  };
  assert.equal((await call('/api/klok/timer', { tier: 'guest' }, { duurS: 10 })).statusCode, 403);
  assert.equal(gezien.length, 0);
  assert.deepEqual((await call('/api/klok/timer', { key: 'lid-A', tier: 'rtg' }, { duurS: 10 })).body, { id: 'timer' });
  assert.deepEqual(gezien, [['lid-A', { duurS: 10 }]]);
  assert.deepEqual((await call('/api/boeken/lees', { key: 'lid-B' }, { id: 'boek' })).body, { key: 'lid-B', id: 'boek' });
  assert.equal((await call('/api/vertaal', {}, { tekst: 'hallo' })).body.tekst, 'hello');
  bron.i18n.translate = async () => { throw new Error('offline'); };
  assert.equal((await call('/api/vertaal', {}, { tekst: 'hallo' })).statusCode, 502);
  bron.auth = (req, res) => res.status(401).json({ error: 'geen sessie' });
  assert.equal((await call('/api/klok/timer', { key: 'lid-A' }, { duurS: 10 })).statusCode, 401);
  assert.equal(gezien.length, 1, 'actuele auth weigert voor de domeinmutatie');
});

test('resultaten ontsnappen niet via objecten, services, getters of gedeeld geheugen', async () => {
  const data = { voortgang: { boek: { plek: 0.3 } }, dagen: [1, 2] };
  const bron = { lees: () => data, async later() { return data; }, app: { post() { return this; } } };
  const c = contract(bron, 'proef', ['lees', 'later', 'app.post'], ['app.post']);
  for (const kopie of [c.lees(), await c.later()]) {
    kopie.voortgang.boek.plek = 1;
    kopie.dagen.push(6);
    assert.equal(data.voortgang.boek.plek, 0.3);
    assert.deepEqual(data.dagen, [1, 2]);
  }
  assert.equal(c.app.post(), undefined, 'de app-chain mag de registratiegrens niet verlaten');
  let getterGeraakt = false;
  const cyclus = {}; cyclus.zelf = cyclus;
  for (const resultaat of [{ service() {} }, { get db() { getterGeraakt = true; return data; } },
    new Map(), new SharedArrayBuffer(8), new Date(), cyclus, Object.create({ service() {} })]) {
    bron.lees = () => resultaat;
    assert.throws(() => c.lees(), TypeError);
  }
  assert.equal(getterGeraakt, false);
  bron.later = async () => ({ service() {} });
  await assert.rejects(c.later(), TypeError);
  assert.throws(() => contract(bron, 'proef', ['lees'], ['db']), TypeError);
});

/* Referentieproef: dezelfde routers en domeinen, identieke tijd/ids/invoer,
   eenmaal met de oude brede context en eenmaal via de echte samensteller. */
function referentie(begrensd) {
  const db = { data: { anderDomein: { geheim: 'blijft hier' } } };
  let saves = 0, volgnummer = 0;
  const bron = { db, save() { saves++; }, auth(req, res, next) {
    if (!req.session) return res.status(401).json({ error: 'geen sessie' });
    next();
  } };
  bron.klok = require('../server/kern/klok').maakKlok({ db, save: bron.save,
    crypto: { randomBytes: () => Buffer.from(String(++volgnummer).padStart(5, '0')) },
    schoon: (s, n) => s.slice(0, n), sseToCustomer() {} });
  bron.boeken = require('../server/kern/boeken').maakBoeken({ db, save: bron.save });
  bron.i18n = { async translate(tekst, naar, van) {
    if (tekst === 'offline') throw new Error('offline');
    return { text: tekst, translated: false, from: van || 'nl', ai: false,
      modus: 'woordenboek', bron: 'lokaal', handmatig: true, werkkaart: { naar } };
  } };
  let routes, ontvangen;
  if (begrensd) ({ routes, ontvangen } = monteer(bron));
  else {
    routes = new Map();
    bron.app = { post(pad, ...handlers) { routes.set(pad, handlers); return this; } };
    for (const naam of ['klok', 'vertaal', 'boeken']) require('../server/routes/' + naam)(bron);
  }
  return { bron, ontvangen, routes, saves: () => saves, async roep(pad, body = {}, session = { key: 'A', tier: 'rtg' }) {
    const req = { body, session }, res = antwoord();
    const [auth, handler] = routes.get(pad);
    let door = false;
    await auth(req, res, () => { door = true; });
    if (door) await handler(req, res);
    return { status: res.statusCode, body: JSON.parse(JSON.stringify(res.body)) };
  } };
}

test('referentierouters behouden alle negen HTTP-uitkomsten en opslaggedrag bij vaste invoer', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-30T12:00:00Z') });
  const oud = referentie(false), nieuw = referentie(true);
  assert.deepEqual([...nieuw.routes.keys()], [...oud.routes.keys()]);
  const gevallen = [
    ['/api/klok/mijn'], ['/api/klok/wekker', { tijd: '07:00', dagen: [1, 3], label: 'opstaan' }],
    ['/api/klok/wekker', { tijd: '29:00' }], ['/api/klok/timer', { duurS: 15 }],
    ['/api/klok/timer', { duurS: 1 }], ['/api/klok/mijn'],
    ['/api/boeken/bieb'], ['/api/boeken/boek', { id: 'haas' }],
    ['/api/boeken/boek', { id: 'onbekend' }], ['/api/boeken/lees', { boek: 'haas', plek: 0.42 }],
    ['/api/boeken/lees', { boek: 'haas', plek: 2 }], ['/api/boeken/voortgang'],
    ['/api/vertaal/talen'], ['/api/vertaal', { tekst: 'hallo', naar: 'en' }],
    ['/api/vertaal', { tekst: 'offline' }], ['/api/vertaal', { tekst: '' }],
    ['/api/klok/timer', { duurS: 10 }, { tier: 'guest' }],
    ['/api/boeken/lees', { boek: 'haas', plek: 1 }, null],
    ['/api/klok/mijn', {}, { key: 'B', tier: 'rtg' }],
    ['/api/boeken/voortgang', {}, { key: 'B', tier: 'rtg' }]
  ];
  for (const args of gevallen) {
    assert.deepEqual(await nieuw.roep(...args), await oud.roep(...args), args[0]);
    assert.deepEqual(nieuw.bron.db.data, oud.bron.db.data, 'opslag: ' + args[0]);
    assert.equal(nieuw.saves(), oud.saves(), 'save-aantal: ' + args[0]);
  }
  assert.deepEqual(nieuw.bron.db.data.anderDomein, { geheim: 'blijft hier' });
  assert.deepEqual((await nieuw.roep('/api/klok/mijn', {}, { key: 'B' })).body.wekkers, []);
  assert.deepEqual((await nieuw.roep('/api/boeken/voortgang', {}, { key: 'B' })).body.voortgang, {});
  const wekker = nieuw.ontvangen.klok.klok.klokLijst('A');
  wekker.wekkers[0].dagen.push(6);
  wekker.wekkers.length = 0;
  assert.equal(nieuw.bron.klok.klokLijst('A').wekkers.length, 1);
  assert.deepEqual(nieuw.bron.klok.klokLijst('A').wekkers[0].dagen, [1, 3]);
  const voortgang = nieuw.ontvangen.boeken.boeken.boekenVoortgang('A');
  voortgang.voortgang.haas.plek = 1;
  assert.equal(nieuw.bron.boeken.boekenVoortgang('A').voortgang.haas.plek, 0.42);
});

test('optionele gepaarde routermeting rapporteert overhead zonder een nieuwe prestatienorm te verzinnen',
  { skip: !process.env.RTG_ROUTE_PERF }, async t => {
    const oud = referentie(false), nieuw = referentie(true);
    for (const r of [oud, nieuw]) {
      for (let i = 0; i < 20; i++) await r.roep('/api/klok/wekker', { tijd: '07:00' });
      for (let i = 0; i < 200; i++) await r.roep('/api/boeken/lees', { boek: 'kluis:' + i, plek: 0.4 });
    }
    const paden = ['/api/klok/mijn', '/api/boeken/voortgang', '/api/boeken/bieb', '/api/vertaal'];
    async function ronde(r) {
      const start = process.hrtime.bigint();
      for (let i = 0; i < 100; i++) await r.roep(paden[i % paden.length], { tekst: 'hallo' });
      return Number(process.hrtime.bigint() - start) / 1e6 / 100;
    }
    for (let i = 0; i < 10; i++) { await ronde(oud); await ronde(nieuw); }
    const voor = [], na = [];
    for (let i = 0; i < 60; i++) {
      if (i % 2) { na.push(await ronde(nieuw)); voor.push(await ronde(oud)); }
      else { voor.push(await ronde(oud)); na.push(await ronde(nieuw)); }
    }
    const percentiel = (a, q) => [...a].sort((a, b) => a - b)[Math.ceil(a.length * q) - 1];
    t.diagnostic(JSON.stringify({ node: process.version, eenheid: 'ms per routeraanroep, 100 per batch',
      samples: 60, voor: { p50: percentiel(voor, .5), p95: percentiel(voor, .95) },
      na: { p50: percentiel(na, .5), p95: percentiel(na, .95) },
      grens: 'Lokale routerproef met vertaalfixture; geen HTTP-, externe AI-, browser- of platformkwalificatie.' }));
  });
