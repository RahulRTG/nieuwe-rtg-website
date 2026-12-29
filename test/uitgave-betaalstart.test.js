'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const verzoek = require('../server/db/verzoekcontext');
function omgeving() {
  const routes = new Map(), u = { id: 'u1', iban: 'NL91ABNA0417164300', waardeCenten: 12000, omschrijving: 'Drukwerk', begunstigde: 'Drukker', door: { lidId: 'indiener' }, goedkeuringen: [{ id: 'k1', lidId: 'betaler', recht: 'geld.goedkeuren' }] };
  const g = { w: { code: 'W', entiteitId: 'E', uitgaven: { u1: u } }, l: { id: 'betaler', naam: 'Betaler' }, rechten: ['geld', 'werkruimte', 'geld.goedkeuren'] };
  const ruimtes = { W: g.w }; g.w.leden = { betaler: g.l };
  let vrij, calls = 0, vragen = 0, opgeslagen = null, gesloten = false, wijze = { wijze: 'entiteit' };
  let bank = new Promise(resolve => { vrij = resolve; });
  const entiteitBetaal = async () => { calls++; return bank; };
  const s = { app: { post: (pad, fn) => routes.set(pad, fn) }, crypto, dag: () => '2026-12-16', nu: () => '2026-12-16T12:00:00Z',
    schoon: s => s, log: () => {}, eigenVeld: (b, k) => Object.hasOwn(b, k) ? b[k] : null,
    werkPoort: (_req, res) => { if (!gesloten) return g; res.status(403).json({ error: 'Geen geldrecht', recht: 'geld' }); return null; },
    regelStand: () => ({ mag: true, ontbreekt: [] }), betaalwijze: () => wijze, werkruimtesKijk: () => ruimtes,
    save: () => { opgeslagen = structuredClone(u); }, praktijk: { wijzig: (_g, _soort, _b, doe) => doe() },
    kern: { bijeen: async (fn, o) => { assert.equal(o.duurzaam, true); return fn(); }, entiteitBetaal } };
  require('../server/bedrijf/entiteitbetaling')(s); require('../server/bedrijf/uitgave-beoordeling')(s, () => ({}));
  async function roep(pad, b = { id: 'u1' }, req = { body: b }) { let status = 200, body; const res = { set() {}, status(n) { status = n; return this; }, json(b) { body = b; return this; } };
    await routes.get('/api/bedrijf/' + pad)(req, res); return { status, body }; }
  return { roep, u, g, ruimtes, vrij: r => vrij(r), calls: () => calls, vragen: () => vragen, opgeslagen: () => opgeslagen, sluit: () => { gesloten = true; },
    /* Een volgende aanroep van de bank wacht op haar eigen antwoord. */
    opnieuw: () => { bank = new Promise(resolve => { vrij = resolve; }); },
    /* De eigenaar van de entiteit is weg (bedrijf/entiteitkoppeling.js). */
    vertrekt: () => { wijze = { wijze: 'extern', reden: 'De eigenaar is weg.' }; },
    /* De bank die vertelt wat er van een betaling werd: zij wacht op dezelfde
       uitkomst en betaalt niet (kern/bank/entiteit.js). */
    kentUitkomst: () => { entiteitBetaal.uitkomst = async () => { vragen++; return bank; }; } };
}
const tik = () => new Promise(resolve => setImmediate(resolve));
test('een gestarte bankbetaling is vastgelegd vóór de externe wachttijd en kan niet als ingetrokken worden voorgesteld', async () => {
  const x = omgeving(), betaling = x.roep('uitgave/betaal'); await new Promise(resolve => setImmediate(resolve));
  assert.equal(x.calls(), 1); assert.equal(x.opgeslagen().betaalGestart.entiteitId, 'E'); assert.equal(x.u.betaald, undefined);
  const gezien = await x.roep('uitgave/beoordeling');
  const intrek = await x.roep('uitgave/goedkeuring/intrekken', { id: 'u1', goedkeuringId: 'k1', versie: gezien.body.versie, reden: 'Te laat', akkoord: true });
  assert.equal(intrek.status, 409); assert.match(intrek.body.error, /al een betaling gestart/); assert.equal(x.u.goedkeuringen[0].vervallen, undefined);
  x.vrij({ ok: true, boeking: { id: 'bank-1' } }); const r = await betaling;
  assert.equal(r.status, 200); assert.equal(r.body.uitgave.betaald.kenmerk, 'bank-1');
  assert.deepEqual((await x.roep('uitgave/betaal')).body, r.body); assert.equal(x.calls(), 1);
  assert.equal((await x.roep('uitgave/betaal', { id: 'u1', poging: 2 })).status, 409);
  x.sluit(); assert.equal((await x.roep('uitgave/betaal')).status, 403, 'actuele macht staat vóór de betaalbon');
});
test('een onbekende bankuitkomst laat de betaalstart staan en geen betaalnotitie ontstaan', async () => {
  const x = omgeving(), betaling = x.roep('uitgave/betaal'); await new Promise(resolve => setImmediate(resolve));
  x.vrij({ error: 'Uitkomst onbekend', status: 502 }); assert.equal((await betaling).status, 502);
  assert.ok(x.u.betaalGestart); assert.equal(x.u.betaald, undefined);
  x.g.w.entiteitId = 'ANDER'; assert.equal((await x.roep('uitgave/betaal')).status, 409); assert.equal(x.calls(), 1);
});
test('een bankantwoord zonder opdracht of boeking wordt geen verzonnen betaalbewijs', async () => {
  const x = omgeving(), betaling = x.roep('uitgave/betaal'); await new Promise(resolve => setImmediate(resolve));
  x.vrij({ ok: true }); const r = await betaling;
  assert.equal(r.status, 502); assert.match(r.body.error, /geen herleidbare opdracht of boeking/);
  assert.ok(x.u.betaalGestart); assert.equal(x.u.betaald, undefined); assert.equal(x.u.betaalBon, undefined);
});

/* Vervalt het recht om van deze rekening te betalen terwijl de bank nog bezig is,
   dan wordt wat onderweg was afgemaakt. Wie intussen nog eens drukt, wacht op
   hetzelfde antwoord en biedt niets nieuws aan. */
test('vertrekt de eigenaar terwijl de bank bezig is, dan komt de betaling een keer op betaald', async () => {
  const x = omgeving(); x.kentUitkomst();
  const eerste = x.roep('uitgave/betaal'); await tik();
  x.vertrekt();
  const tweede = x.roep('uitgave/betaal'); await tik();
  assert.equal(x.u.betaald, undefined, 'zolang de bank niets zegt, staat er niets');
  x.vrij({ ok: true, boeking: { id: 'bank-1' } });
  const [a, b] = await Promise.all([eerste, tweede]);
  assert.deepEqual([a.status, b.status, x.calls(), x.vragen()], [200, 200, 1, 1], 'een opdracht aan de bank, en een vraag');
  assert.deepEqual([x.u.betaald.kenmerk, a.body.uitgave.betaald.kenmerk, b.body.uitgave.betaald.kenmerk], ['bank-1', 'bank-1', 'bank-1']);
  assert.equal(x.opgeslagen().betaald.kenmerk, 'bank-1');
});
test('kan de bank niet vertellen wat er van een betaling werd, dan blijft zij open en gaat er niets nieuws uit', async () => {
  const x = omgeving(), eerste = x.roep('uitgave/betaal'); await tik();
  x.vrij({ error: 'Uitkomst onbekend', status: 502 }); await eerste;
  x.vertrekt();
  const na = await x.roep('uitgave/betaal');
  assert.equal(na.status, 409); assert.ok(x.u.betaalGestart); assert.equal(x.calls(), 1);
});
/* Een nee van de bank gaat over die ene poging. Staat er nog een open waarvan
   niemand de uitkomst kent, dan blijft de betaling onbeslist. */
test('een duidelijke nee van de bank laat de betaalstart alleen vallen als er geen andere poging openstaat', async () => {
  const x = omgeving(), eerste = x.roep('uitgave/betaal'); await tik();
  x.vrij({ error: 'Onvoldoende saldo', status: 402 });
  assert.equal((await eerste).status, 402); assert.equal(x.u.betaalGestart, undefined, 'er is niets gebeurd');
  x.opnieuw(); const kwijt = x.roep('uitgave/betaal'); await tik();
  x.vrij({ error: 'Uitkomst onbekend', status: 502 }); await kwijt;
  x.opnieuw(); const daarna = x.roep('uitgave/betaal'); await tik();
  x.vrij({ error: 'Onvoldoende saldo', status: 402 });
  assert.equal((await daarna).status, 402); assert.ok(x.u.betaalGestart, 'de vorige poging kan nog zijn uitgevoerd');
});
/* Ook zonder PostgreSQL kan een ander de werkruimtes vervangen terwijl de bank bezig is
   (db/sqlite-poll.js, db/collectie-bewerken.js). Wat de bank deed hoort dan op de stand
   van nu, niet op een object dat niemand meer leest. */
test('wordt de werkruimte vervangen terwijl de bank bezig is, dan landt haar antwoord op de nieuwe', async () => {
  for (const [antwoord, status, klopt] of [
    [{ ok: true, boeking: { id: 'bank-1' } }, 200, (u) => u.betaald?.kenmerk === 'bank-1'],
    [{ error: 'Onvoldoende saldo', status: 402 }, 402, (u) => !u.betaalGestart]]) {
    const x = omgeving(), druk = x.roep('uitgave/betaal'); await tik();
    x.ruimtes.W = structuredClone(x.ruimtes.W);
    assert.ok(x.ruimtes.W.uitgaven.u1.betaalGestart, 'de start was al vastgelegd');
    x.vrij(antwoord);
    assert.equal((await druk).status, status); assert.ok(klopt(x.ruimtes.W.uitgaven.u1), String(status));
  }
});
/* akkoord telt alleen als eigen veld van de invoer bij het intrekken van een
   goedkeuring (bedrijf/uitgave-beoordeling.js). Een akkoord die ERBIJ hangt
   aan Object.prototype, als gewoon veld of als getter, trekt niets in: 400 en
   de goedkeuring staat er nog. Een eigen 'ja' geeft hetzelfde; een eigen true
   trekt haar wel in. */
test('een akkoord die ERBIJ hangt aan Object.prototype trekt geen goedkeuring in', async () => {
  for (const vorm of [{ value: true, writable: true, enumerable: true }, { get: () => true }]) {
    const x = omgeving(), b = { id: 'u1', goedkeuringId: 'k1', versie: (await x.roep('uitgave/beoordeling')).body.versie, reden: 'Te laat' };
    Object.defineProperty(Object.prototype, 'akkoord', { configurable: true, ...vorm });
    let r;
    try { r = await x.roep('uitgave/goedkeuring/intrekken', b); } finally { delete Object.prototype.akkoord; }
    const ja = await x.roep('uitgave/goedkeuring/intrekken', { ...b, akkoord: 'ja' });
    assert.deepEqual([r.status, ja.status, x.u.goedkeuringen[0].vervallen], [400, 400, undefined]);
    assert.equal((await x.roep('uitgave/goedkeuring/intrekken', { ...b, akkoord: true })).status, 200);
    assert.equal(x.u.goedkeuringen[0].vervallen.reden, 'Te laat');
  }
});
/* Een body die ERBIJ hangt aan Object.prototype, als gewoon veld of als
   getter, met een eigen akkoord: true, bij een verzoek zonder eigen body: de
   route uitgave/goedkeuring/intrekken (bedrijf/uitgave-beoordeling.js) trekt
   niets in (404) en de goedkeuring staat er nog. De poort vindt de uitgave
   dan nog wel via die body (req.body?.id); de invoer van de intrekking komt
   alleen uit een eigen body. Dezelfde body als eigen veld trekt haar wel in. */
test('een body die ERBIJ hangt aan Object.prototype trekt via de route geen goedkeuring in', async () => {
  for (const vorm of [v => ({ value: v, writable: true, enumerable: true }), v => ({ get: () => v })]) {
    const x = omgeving(), b = { id: 'u1', goedkeuringId: 'k1', versie: (await x.roep('uitgave/beoordeling')).body.versie, reden: 'Te laat', akkoord: true };
    Object.defineProperty(Object.prototype, 'body', { configurable: true, ...vorm(b) });
    let r;
    try { r = await x.roep('uitgave/goedkeuring/intrekken', undefined, {}); } finally { delete Object.prototype.body; }
    assert.deepEqual([r.status, x.u.goedkeuringen[0].vervallen], [404, undefined]);
    assert.equal((await x.roep('uitgave/goedkeuring/intrekken', b)).status, 200);
    assert.equal(x.u.goedkeuringen[0].vervallen.reden, 'Te laat');
  }
});

/* DEZELFDE ROUTE ZOALS ZIJ OP POSTGRESQL LOOPT (bedrijf/eerstvast.js): in een open verzoek,
   met een eigen transactie op een KOPIE van de werkruimtes. Na zo een transactie is het
   levende object vervangen. `tussendoor` is wat een andere server net daarvoor vastlegde.
   Met een echte database staat dit in test/entiteitbetaling.pg.test.js. */
function opPostgres() {
  const u = { id: 'u1', iban: 'NL91ABNA0417164300', waardeCenten: 12000, omschrijving: 'Drukwerk', begunstigde: 'Drukker', door: { lidId: 'indiener' } };
  const x = { ruimtes: { W: { code: 'W', entiteitId: 'E', uitgaven: { u1: u }, leden: { betaler: { id: 'betaler', naam: 'Betaler', status: 'actief' } } } },
    gebeurd: [], tussendoor: null, worp: null, dicht: [] };
  let route, vrij, bank;
  x.wachtOpBank = () => { bank = new Promise((r) => { vrij = r; }); }; x.wachtOpBank();
  x.bank = (r) => vrij(r); x.u = () => x.ruimtes.W.uitgaven.u1;
  const entiteitBetaal = async () => { x.gebeurd.push('bank'); return bank; };
  entiteitBetaal.uitkomst = async () => { x.gebeurd.push('vraag'); return bank; };
  require('../server/bedrijf/entiteitbetaling')({ app: { post: (_pad, fn) => { route = fn; } }, crypto, nu: () => '2026-12-16T12:00:00Z',
    log: () => { if (x.worp) throw x.worp; }, eigenVeld: (b, k) => Object.hasOwn(b, k) ? b[k] : null, mag: () => true, save() {},
    werkPoort: () => ({ w: x.ruimtes.W, l: x.ruimtes.W.leden.betaler }), werkruimtesKijk: () => x.ruimtes,
    regelStand: () => ({ mag: true, ontbreekt: [] }), betaalwijze: () => ({ wijze: x.wijze || 'entiteit' }),
    kern: { bijeen: async (fn) => { x.gebeurd.push('uitkomst'); return fn(); }, entiteitBetaal },
    bewerkCollectie: async (naam, werk, opties) => {
      assert.deepEqual([naam, opties], ['werkruimtes', { duurzaam: true }]);
      const kopie = structuredClone(x.ruimtes);
      if (x.tussendoor) { x.tussendoor(kopie.W); x.tussendoor = null; }
      try { werk(kopie); } catch (e) { x.gebeurd.push('worp in de transactie'); throw e; }
      x.ruimtes = kopie; x.gebeurd.push(kopie.W.uitgaven.u1?.betaalGestart ? 'start vast' : 'vast zonder start');
    } });
  x.roep = async (b = { id: 'u1' }) => {
    let status = 200, body; const req = { body: b };
    const res = { status(n) { status = n; return this; }, json(v) { body = v; return this; }, once: (_wat, fn) => x.dicht.push(fn) };
    await verzoek.voer(verzoek.nieuw(req), () => route(req, res));
    return { status, body, zin: req.bijOpslagfout };
  };
  return x;
}
test('op PostgreSQL staat de start vast voordat de bank wordt gebeld, en landt de uitkomst op de stand van dat moment', async () => {
  const x = opPostgres(), oud = x.u(), druk = x.roep(); await tik();
  assert.deepEqual(x.gebeurd, ['start vast', 'bank']);
  assert.notEqual(x.u(), oud, 'het levende object is vervangen');
  x.ruimtes = structuredClone(x.ruimtes);   // en nog eens, terwijl de bank bezig is
  x.bank({ ok: true, boeking: { id: 'bank-1' } });
  const r = await druk;
  assert.deepEqual([r.status, x.u().betaald.kenmerk, oud.betaald], [200, 'bank-1', undefined]);
  assert.match(r.zin, /gestart/, 'en botst de laatste vastlegging, dan staat er een eerlijke zin klaar');
});
test('op PostgreSQL wacht een tweede druk niet mee: de eerste kan nog worden teruggedraaid', async () => {
  const x = opPostgres(), eerste = x.roep(); await tik();
  const tweede = await x.roep();
  assert.equal(tweede.status, 409); assert.match(tweede.body.error, /op dit moment verwerkt/);
  assert.deepEqual(x.gebeurd, ['start vast', 'bank'], 'geen tweede start en geen tweede vraag');
  x.bank({ error: 'Uitkomst onbekend', status: 502 }); assert.equal((await eerste).status, 502);
  assert.equal((await x.roep()).status, 409, 'zolang het eerste antwoord nog niet de deur uit is');
  x.dicht.splice(0).forEach((fn) => fn()); await tik();
  x.wachtOpBank(); const daarna = x.roep(); await tik(); x.bank({ ok: true, boeking: { id: 'bank-2' } });
  assert.equal((await daarna).status, 200, 'daarna mag het weer');
});
test('op PostgreSQL verdwijnt een weigering met het verzoek; de nee van de bank wordt daarom apart vastgelegd', async () => {
  const x = opPostgres(), nee = x.roep(); await tik(); x.bank({ error: 'Onvoldoende saldo', status: 402 });
  assert.equal((await nee).status, 402);
  assert.deepEqual([x.gebeurd, x.u().betaalGestart], [['start vast', 'bank', 'vast zonder start'], undefined]);
  const y = opPostgres(), kwijt = y.roep(); await tik(); y.bank({ error: 'Uitkomst onbekend', status: 502 }); await kwijt;
  assert.deepEqual([y.gebeurd, y.u().betaalGestart.open], [['start vast', 'bank'], 1], 'onbekend is geen nee');
  y.dicht.splice(0).forEach((fn) => fn()); await tik();
  y.wijze = 'extern'; y.u().betaalGestart.laatst = '2026-12-16T11:00:00Z';
  y.wachtOpBank(); const vraag = y.roep(); await tik(); y.bank({ error: 'Geen uitkomst', status: 409, nietGeboekt: true });
  assert.match((await vraag).body.error, /er is niets betaald/);
  assert.deepEqual([y.gebeurd.slice(2), y.u().betaalGestart], [['vraag', 'vast zonder start'], undefined], 'ook dat een oude start niets werd');
});
test('op PostgreSQL telt de stand in de transactie, niet die aan de deur', async () => {
  for (const [wat, tussendoor, status, tekst] of [
    ['een andere server betaalde net', (w) => { w.uitgaven.u1.betaald = { at: 'net' }; }, 409, /al betaald/],
    ['zijn toegang is net ingetrokken', (w) => { w.leden.betaler.status = 'uit dienst'; }, 403, /niets betaald/],
    ['de uitgave is weg', (w) => { delete w.uitgaven.u1; }, 404, /kennen we niet/]]) {
    const x = opPostgres(); x.tussendoor = tussendoor;
    const r = await x.roep();
    assert.equal(r.status, status, wat); assert.match(r.body.error, tekst, wat);
    assert.ok(!x.gebeurd.includes('bank') && !x.gebeurd.includes('start vast'), wat);
    assert.equal(r.zin, undefined, 'er liep niets, dus ook geen zin over een gestarte betaling');
  }
});
test('een fout tijdens het vastleggen gaat pas buiten de transactie verder, want erin zet zij de opslag voor iedereen dicht', async () => {
  const x = opPostgres(); x.worp = new Error('kapot');
  await assert.rejects(x.roep(), /kapot/);
  assert.ok(!x.gebeurd.includes('worp in de transactie') && !x.gebeurd.includes('bank'));
});
/* Een start van voor 22 december 2026 telde zijn pogingen niet. Meestal had de bank
   hem gewoon geweigerd, en dan bleef die uitgave voor altijd vastzitten. */
test('een oude start zonder teller valt weg als de bank nu duidelijk nee zegt, maar niet als hij net begon', async () => {
  for (const [at, blijft] of [['2026-12-16T11:00:00Z', false], ['2026-12-16T11:55:00Z', true]]) {
    const x = omgeving(); x.u.betaalGestart = { entiteitId: 'E', door: 'betaler', at };
    const druk = x.roep('uitgave/betaal'); await tik(); x.vrij({ error: 'Onvoldoende saldo', status: 402 });
    assert.equal((await druk).status, 402); assert.equal(!!x.u.betaalGestart, blijft, at);
  }
});
test('botst de vastlegging na een start, dan zegt het antwoord dat er een betaling loopt', () => {
  const { foutAntwoord } = require('../server/db/opslagfout'), zin = 'Er loopt een betaling.';
  const geef = (code, req) => {
    const res = { headersSent: false, removeHeader() {}, setHeader() {} };
    return [JSON.parse(foutAntwoord(req, res, (t) => t, () => {}, verzoek.nieuw(req), Object.assign(new Error('x'), { code }))).error, res.statusCode];
  };
  const echt = console.error; console.error = () => {};
  try {
    for (const [code, status, gewoon] of [['PG_REQUEST_CONFLICT', 409, /probeer nogmaals/], ['PG_GEEN_COMMIT', 503, /probeer opnieuw/]]) {
      const [tekst, st] = geef(code, {});
      assert.equal(st, status); assert.match(tekst, gewoon);
      assert.deepEqual(geef(code, { bijOpslagfout: zin }), [zin, status]);
    }
    assert.match(geef('PG_AUDIT_KETEN_GEBROKEN', { bijOpslagfout: zin })[0], /auditspoor/, 'een gebroken spoor houdt zijn eigen antwoord');
  } finally { console.error = echt; }
});

// Echte databaseproxies: een concurrerende commit vervangt de levende wortel.
// De oude route schreef na de bankawait nog naar haar losgeraakte u/g-referenties.
for (const store of ['json', 'sqlite']) test(store + ': bankawait rondt af op de herlezen werkruimte en bewaart gelijktijdig werk', t => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-uitgave-commit-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, ['-e', `
    const assert=require('node:assert/strict'), crypto=require('node:crypto'),d=require('./server/db');d.load();
    const routes=new Map();let los,gestart;const wacht=new Promise(r=>gestart=r),bank=new Promise(r=>los=r);
    const s={app:{post:(p,f)=>routes.set(p,f)},db:d.db,werkruimtesKijk:()=>d.db.data.werkruimtes,save:d.save,crypto,nu:()=>new Date().toISOString(),
      eigenVeld:(o,k)=>Object.hasOwn(o,k)?o[k]:null,log:(w)=>{(w.journaal||=[]).push('betaal')},
      werkPoort:()=>({w:d.db.data.werkruimtes.W,l:d.db.data.werkruimtes.W.leden.L, rechten:['geld']}),
      regelStand:()=>({mag:true,ontbreekt:[]}),betaalwijze:()=>({wijze:'entiteit'}),
      kern:{bijeen:d.bijeen,entiteitBetaal:async()=>{gestart();return bank}}};
    require('./server/bedrijf/entiteitbetaling')(s);
    (async()=>{
      await d.bewerkCollectie({werkruimtes:'kaart'},v=>{v.werkruimtes.W={code:'W',entiteitId:'E',leden:{L:{id:'L',naam:'Pia'}},
        uitgaven:{U:{id:'U',iban:'NL91ABNA0417164300',waardeCenten:12000,begunstigde:'Drukker',omschrijving:'Drukwerk',door:{lidId:'ANDER'}}}}},{duurzaam:true});
      let body,status=200;const res={set(){},status(n){status=n;return this},json(b){body=b;return this}};
      const p=routes.get('/api/bedrijf/uitgave/betaal')({body:{id:'U',werkruimte:'W'}},res);await wacht;
      assert.ok(d.db.data.werkruimtes.W.uitgaven.U.betaalGestart);
      await d.bewerkCollectie({werkruimtes:'kaart'},v=>{v.werkruimtes.W.gelijktijdig='behouden'},{duurzaam:true});
      los({ok:true,boeking:{id:'BANK-U'}});await p;
      assert.equal(status,200);assert.equal(body.uitgave.betaald.kenmerk,'BANK-U');
      assert.equal(d.db.data.werkruimtes.W.gelijktijdig,'behouden');
      assert.equal(d.db.data.werkruimtes.W.uitgaven.U.betaald?.kenmerk,'BANK-U','antwoord mag niet alleen in een oude proxy bestaan');
      process.exit(0);
    })().catch(e=>{console.error(e);process.exit(1)});
  `], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 15000,
    env: { ...process.env, RTG_STORE: store, RTG_DATA_DIR: map, NODE_ENV: 'test',
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', RTG_SAVE_MS: '3600000' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
});

for (const store of (process.env.PG_URL ? ['sqlite', 'postgres'] : ['sqlite']))
for (const geval of ['behouden', 'rol', 'tenant', 'bron', 'goedkeuring', 'concern', 'sessie', 'pending', 'opslag', ...(store === 'postgres' ? ['sql-afronding'] : [])])
test(store + ': productiecommit met echte identiteit en Concern: ' + geval, async t => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const iso = store === 'postgres' ? await require('./lib/living-world-pg-database')(process.env.PG_URL) : null;
  if (iso) t.after(() => iso.close());
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-uitgave-identiteit-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, ['-e', `
    const assert=require('node:assert/strict'), crypto=require('node:crypto'),d=require('./server/db');d.load();
    const geval=${JSON.stringify(geval)}, routes=new Map(), context=require('./server/db/verzoekcontext');
    let los,gestart,calls=0,sessieOpen=true;const wacht=new Promise(r=>gestart=r),bank=new Promise(r=>los=r);
    const niet=()=>{throw Error('geen ongecontroleerde cache/save')}, vorm={tenants:'kaart',werkruimtes:'kaart',concern:'kaart'};
    const kern={bijeen:d.bijeen,accounts:{isActief:a=>a.actief===1,getUserById:id=>id===42?{actief:1}:null},entiteitRekening:()=>({iban:'NL91ABNA0417164300'}),
      tenant:{register:{vanWerkruimte:niet},contract:require('./server/kern/tenant/contract')({db:{get data(){return niet()}},save:niet})},
      entiteitBetaal:async()=>{calls++;gestart();return bank}};
    kern.concernWerk=require('./server/kern/concern')({db:d.db,save:niet,crypto,schoon:s=>s,findSupplier:()=>null,vandaag:()=> '2026-12-16'});
    process.env.NODE_ENV='production';
    const s={app:{post:(p,f)=>routes.set(p,f)},db:d.db,save:niet,crypto,kern,nu:()=>new Date().toISOString(),dag:()=> '2026-12-16',
      schoon:s=>s,rid:()=>crypto.randomUUID(),eigenVeld:(o,k)=>Object.hasOwn(o,k)?o[k]:null};
    Object.assign(s,require('./server/bedrijf/deuren')({kern,W:niet,eigenVeld:s.eigenVeld}));
    Object.assign(s,require('./server/bedrijf/rollen')(s));kern.bedrijf=s;
    Object.assign(s,require('./server/bedrijf/regels')(s));
    s.startBron=()=>{};Object.assign(s,require('./server/bedrijf/uitgave')(s));
    Object.assign(s,require('./server/bedrijf/entiteitkoppeling')(s));
    Object.assign(s,require('./server/bedrijf/tekengrens')(s));
    Object.assign(s,require('./server/bedrijf/samentekenen')(s));
    Object.assign(s,require('./server/bedrijf/regelpoort')(s));
    s.productieIdentiteit=require('./server/bedrijf/productie-identiteit')({productie:true});
    let commits=0;
    const opslag=async(v,fn,o)=>{commits++;if(geval==='opslag' && commits===1)throw Error('opslag faalt');return d.bewerkCollectie(v,fn,o)};
    s.uitgaveCommit=require('./server/bedrijf/experience-commit')(s,s.productieIdentiteit,opslag,null,
      (w,fn)=>kern.concernWerk.metBetaalBeleid(w,fn));
    require('./server/bedrijf/entiteitbetaling')(s);process.env.NODE_ENV='test';
    (async()=>{
      if(d.STORE==='postgres')await d.startPostgres();
      const leesPg=async()=>{const p=require('./server/pg').maakPg({url:process.env.DATABASE_URL,merge3:d.merge3,kluis:require('./server/kluis'),log:{warn(){}}});
        try{await p.schema();return await p.laadAlles()}finally{await p.sluit()}};
      await d.bewerkCollectie(vorm,v=>{
        v.tenants.T={org:'T',werkruimtes:['W'],contract:{pakket:'proef',apiPerUur:1}};
        v.concern.feiten=[{id:'F',entiteit:'E',soort:'bestuurder',sleutel:'Pia',waarde:'directeur',van:'2026-01-01',tot:null,extra:{extern:false,tekenlimiet:1000}}];
        v.concern.entiteiten={E:{id:'E',naam:'Pia BV',eigenaar:'user-42'}};
        v.werkruimtes.W={code:'W',entiteitId:'E',betaalwijze:'entiteit',betaalKeuze:{entiteit:'E',lid:'L',at:'2026-12-01T00:00:00Z'},tekenwijze:{wijze:'bestuur'},
          leden:{L:{id:'L',naam:'Pia',rtgKey:'user-42',rtgCodenaam:'Pia',status:'actief',rollen:[{id:'directie',at:'2026-11-01T00:00:00.000Z'}]}},
          uitgaven:{U:{id:'U',iban:'NL91ABNA0417164300',waardeCenten:12000,begunstigde:'Drukker',omschrijving:'Drukwerk',door:{lidId:'ANDER'},
            goedkeuringen:[{id:'K',lidId:'L',recht:'geld.goedkeuren',bijWaardeCenten:12000}]}}};
      },{duurzaam:true});
      const req={body:{id:'U',werkruimte:'W'},session:{key:'user-42',account:{actief:1}},documentAuthority:()=>sessieOpen};
      let body,status=200;const res={set(){},status(n){status=n;return this},json(b){body=b;return this}};
      if(geval==='pending'){
        const ctx=context.nieuw(req);
        await context.voer(ctx,async()=>{
          const data=context.dataVoor({tenants:{},werkruimtes:{},concern:{}});data.concern.pending='behouden';
          await assert.rejects(routes.get('/api/bedrijf/uitgave/betaal')(req,res),{code:'WERKCONTEXT_ONBEVESTIGD'});
          assert.equal(data.concern.pending,'behouden');assert.equal(calls,0);assert.equal(commits,0);
        });
      }else if(geval==='opslag'){
        await assert.rejects(routes.get('/api/bedrijf/uitgave/betaal')(req,res),/opslag faalt/);
        assert.equal(calls,0);assert.equal(d.db.data.werkruimtes.W.uitgaven.U.betaalGestart,undefined);
      }else{
        const ctx=context.nieuw(req);
        const p=d.STORE==='postgres' ? context.voer(ctx,()=>routes.get('/api/bedrijf/uitgave/betaal')(req,res)) : routes.get('/api/bedrijf/uitgave/betaal')(req,res);
        await Promise.race([wacht,p.then(()=>{throw Error('geen bankaanroep: '+JSON.stringify(body))})]);
        assert.ok(d.db.data.werkruimtes.W.uitgaven.U.betaalGestart);
        if(d.STORE==='postgres')assert.ok((await leesPg()).werkruimtes.W.uitgaven.U.betaalGestart,'start staat al in PostgreSQL vóór de bankuitkomst');
        await d.bewerkCollectie(vorm,v=>{
          v.werkruimtes.W.gelijktijdig='behouden';
          if(geval==='rol')v.werkruimtes.W.leden.L.rollen=[{id:'projectleider'}];
          if(geval==='tenant')v.tenants.T.actief=false;
          if(geval==='bron')v.werkruimtes.W.uitgaven.U.iban='NL20INGB0001234567';
          if(geval==='goedkeuring')v.werkruimtes.W.uitgaven.U.goedkeuringen[0].vervallen={reden:'ingetrokken'};
          if(geval==='concern')v.concern.feiten[0].extra.tekenlimiet=1;
        },{duurzaam:true});
        if(geval==='sessie')sessieOpen=false;
        if(geval==='sql-afronding'){
          const pool=new (require('./server/pgwire').Pool)({connectionString:process.env.DATABASE_URL,max:1});
          try{
            await pool.query("CREATE FUNCTION p10_weiger() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.key = 'werkruimtes' AND NEW.val LIKE '%betaalBon%' THEN RAISE EXCEPTION 'p10-afronding-geweigerd'; END IF; RETURN NEW; END $$");
            await pool.query('CREATE TRIGGER p10_weiger BEFORE INSERT OR UPDATE ON kv FOR EACH ROW EXECUTE FUNCTION p10_weiger()');
          }finally{await pool.end()}
        }
        los({ok:true,boeking:{id:'BANK-U'}});
        if(geval==='sql-afronding')await assert.rejects(p,/p10-afronding-geweigerd/);else await p;
        assert.equal(calls,1);assert.equal(d.db.data.werkruimtes.W.gelijktijdig,'behouden');
        assert.equal(d.db.data.tenants.T.contract.teller.n,1,'start en afronding zijn één verzoek');
        if(geval==='behouden'){
          assert.equal(status,200,JSON.stringify(body));assert.equal(d.db.data.werkruimtes.W.uitgaven.U.betaald.kenmerk,'BANK-U');
        }else{
          if(geval!=='sql-afronding')assert.ok([401,403,409].includes(status),JSON.stringify({status,body}));
          assert.equal(d.db.data.werkruimtes.W.uitgaven.U.betaald,undefined,'geen fictieve afronding met verouderde macht of bron');
        }
      }
      if(d.STORE==='postgres'){const vers=await leesPg();assert.deepEqual(vers.werkruimtes.W,JSON.parse(JSON.stringify(d.db.data.werkruimtes.W)),'verse PG-verbinding heeft dezelfde volledige werkruimte')}
      process.exit(0);
    })().catch(e=>{console.error(e);process.exit(1)});
  `], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 15000,
    env: { ...process.env, RTG_STORE: store, RTG_DATA_DIR: map, NODE_ENV: 'test',
      DATABASE_URL: iso?.url || '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', RTG_SAVE_MS: '3600000' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
});
