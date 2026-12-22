/* ============================================================================
   HOE EEN SLEUTELWOORD BEWAARD WORDT (server/kern/sleutelwoorden-kluis.js).

   Er lag een kale scrypt-uitkomst op N=16384. Vier woorden uit een hoofd zijn te
   raden, dus wie de opslag had, kon ze thuis narekenen. Nu ligt er een zegel
   omheen met een sleutel die niet in de opslag staat, en bestaande rijen krijgen
   dat bij de start zonder dat het lid iets doet.

   De laatste twee toetsen starten de echte server op een datamap met een oude
   rij, op allebei de lokale opslagen, en lezen daarna de BYTES van elk bestand:
   "weg uit de opslag" is pas waar als het ook niet meer in de vrije ruimte van
   store.db staat.
   Draai los: node --test test/sleutelwoorden-kluis.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { startServer, stop } = require('./helper');
const { WOORDEN, maakProef, telScrypt, oudeRij, NU, TOEN } = require('./lib/sleutelwoorden-proef');
const { SCRYPT_N, SCRYPT_R, SCRYPT_P } = require('../server/accounts/wachtwoord');
const { afleidSleutel } = require('../server/accounts/kluis');

const LISA = 'lisa@x.nl';
const USERS = { [LISA]: { id: 1 } };
async function inlog(sw, login = LISA) {
  const s = sw.swStart(login);
  const o = await sw.swZeg(s.id, WOORDEN[s.posA] + ' en ' + WOORDEN[s.posB]);
  return sw.swZeg(s.id, WOORDEN[o.posSluit]);
}

test('een nieuwe rij draagt de kosten van het wachtwoord en precies dit zegel', async () => {
  const { sw, db, geheim } = maakProef({ users: USERS });
  await sw.swZet(1, WOORDEN);
  const rij = db.data.sleutelwoorden[1];
  assert.equal(rij.recept, 'sleutelwoorden-v1'); assert.match(rij.sleutel, /^s-[0-9a-f]{8}$/);
  const zouten = new Set();
  for (const [i, w] of rij.woorden.entries()) {
    assert.deepEqual([w.N, w.r, w.p], [SCRYPT_N, SCRYPT_R, SCRYPT_P]);
    const zout = Buffer.from(w.zout, 'base64'); zouten.add(w.zout); assert.equal(zout.length, 16);
    const kaal = crypto.scryptSync(WOORDEN[i], zout, 32, { N: w.N, r: w.r, p: w.p, maxmem: 2 ** 26 });
    assert.notEqual(w.hash, kaal.toString('base64'), 'de kale uitkomst staat er niet');
    assert.equal(w.hash, crypto.createHmac('sha256', afleidSleutel(geheim, 'sleutelwoorden-v1')).update(kaal).digest('base64'));
  }
  assert.equal(zouten.size, 4, 'elk woord zijn eigen zout');
  for (const w of WOORDEN) assert.ok(!JSON.stringify(db.data).includes(w), 'en nergens het woord zelf');
});

test('een oude rij krijgt haar zegel zonder het lid en opent daarna gewoon', async () => {
  const p = maakProef({ users: USERS }), rij = oudeRij();
  p.db.data.sleutelwoorden = { 1: JSON.parse(JSON.stringify(rij)) };
  assert.deepEqual((await telScrypt(async () => p.sw.swMigreer())).aantal, 0, 'er is geen woord en dus geen scrypt voor nodig');
  const na = p.db.data.sleutelwoorden[1];
  assert.equal(na.recept, 'sleutelwoorden-v1'); assert.equal(na.at, rij.at);
  for (const [i, w] of na.woorden.entries()) {
    assert.deepEqual([w.N, w.r, w.p], [16384, 8, 1], 'met de kosten waarmee hij echt gemaakt is');
    assert.equal(w.zout, rij.woorden[i].zout);
  }
  for (const w of rij.woorden) assert.ok(!JSON.stringify(p.db.data).includes(w.hash), 'de kale waarde is weg');
  assert.deepEqual(p.sw.swInfo(1), { gezet: true });
  assert.equal((await inlog(p.sw)).ok, true);
  const s = p.sw.swStart(LISA);
  const o = await p.sw.swZeg(s.id, 'tulpen en narcis');
  assert.equal((await p.sw.swZeg(s.id, WOORDEN[o.posSluit])).status, 401, 'en foute woorden openen hem niet');
  const voor = JSON.stringify(p.db.data);
  p.sw.swMigreer();
  assert.equal(JSON.stringify(p.db.data), voor); assert.equal(p.tel.commits, 1, 'een tweede start schrijft niets meer');
});

test('aan het rekenwerk is niet te zien wie een oude rij heeft', async () => {
  const p = maakProef({ users: { ...USERS, 'nieuw@x.nl': { id: 2 }, 'kaal@x.nl': { id: 3 } } });
  p.db.data.sleutelwoorden = { 1: oudeRij() }; p.sw.swMigreer();
  await p.sw.swZet(2, WOORDEN);
  const reeks = async (sw, login) => {
    const s = sw.swStart(login);
    const open = await telScrypt(() => sw.swZeg(s.id, 'tulpen en narcis'));
    return [open.reeks, (await telScrypt(() => sw.swZeg(s.id, 'violen'))).reeks];
  };
  // elk woord langs de kosten van nu en die van toen, bij iedereen in dezelfde volgorde
  const allebei = n => Array(n).fill([NU, TOEN]).flat();
  for (const login of ['spook@x.nl', LISA, 'nieuw@x.nl', 'kaal@x.nl']) assert.deepEqual(await reeks(p.sw, login), [allebei(4), allebei(1)], login);
  // een volgende start leest het weer uit de rijen, en een opslag zonder oude rij betaalt er niet voor
  const later = maakProef({ users: USERS, db: p.db, geheim: p.geheim }); later.sw.swMigreer();
  assert.deepEqual(await reeks(later.sw, 'spook@x.nl'), [allebei(4), allebei(1)]);
  delete p.db.data.sleutelwoorden[1];
  const schoon = maakProef({ users: USERS, db: p.db, geheim: p.geheim }); schoon.sw.swMigreer();
  assert.deepEqual(await reeks(schoon.sw, 'spook@x.nl'), [Array(4).fill(NU), [NU]]);
});

test('een oude rij die pas na de start binnenkomt opent ook, en de volgende start zegelt haar', async () => {
  const p = maakProef({ users: USERS });
  p.sw.swMigreer();
  p.db.data.sleutelwoorden = { 1: oudeRij() };   // een server van de vorige versie schrijft nog
  assert.equal((await inlog(p.sw)).ok, true);
  const uit = p.sw.swMigreer();
  assert.deepEqual(uit, { omhuld: 1, andereSleutel: 0, stuk: 0 });
});

test('met een andere serversleutel opent niets; het telt als niet ingesteld en is opnieuw te zetten', async () => {
  const een = maakProef({ users: USERS });
  await een.sw.swZet(1, WOORDEN);
  const twee = maakProef({ users: USERS, db: een.db });
  assert.deepEqual(twee.sw.swMigreer(), { omhuld: 0, andereSleutel: 1, stuk: 0 }, 'de start telt ze');
  assert.deepEqual(twee.sw.swInfo(1), { gezet: false });
  assert.equal((await inlog(twee.sw)).status, 401);
  await twee.sw.swZet(1, WOORDEN);
  assert.deepEqual(twee.sw.swInfo(1), { gezet: true });
  assert.equal((await inlog(twee.sw)).ok, true);
});

test('een beschadigde of verzonnen rij opent niets, kost niets extra en houdt de start niet tegen', async () => {
  const p = maakProef({ users: USERS });
  await p.sw.swZet(1, WOORDEN);
  const goed = p.db.data.sleutelwoorden[1];
  const zo = (f) => { const r = JSON.parse(JSON.stringify(goed)); f(r); return r; };
  const kapot = {
    'geen woorden': {}, 'drie woorden': zo(r => r.woorden.pop()), 'halve hash': zo(r => { r.woorden[0].hash = 'AAAA'; }),
    'onbekend recept': zo(r => { r.recept = 'sleutelwoorden-v9'; }),
    'onbetaalbare kosten': zo(r => { for (const w of r.woorden) w.N = 2 ** 30; }),
    'bijna geen kosten': zo(r => { for (const w of r.woorden) w.N = 2; })
  };
  for (const [naam, rij] of Object.entries(kapot)) {
    p.slot.map.clear();
    p.db.data.sleutelwoorden = { 1: rij, 3: oudeRij() };
    assert.deepEqual(p.sw.swMigreer(), { omhuld: 1, andereSleutel: 0, stuk: 1 }, naam + ': de rij ernaast wordt gewoon omhuld');
    assert.deepEqual(p.sw.swInfo(1), { gezet: false }, naam);
    const { uit, reeks } = await telScrypt(() => inlog(p.sw));
    assert.equal(uit.status, 401, naam);
    assert.deepEqual(reeks, Array(5).fill([NU, TOEN]).flat(), naam + ': gewogen als lokvink, op de kosten van de andere rijen');
  }
});

test('na het omhullen gaat de oude waarde ook uit de vrije ruimte, en als dat niet lukt staat het in het log', () => {
  const maakWoordkluis = require('../server/kern/sleutelwoorden-kluis');
  const p = maakProef();
  const ronde = (rijen, gelukt) => {
    const regels = []; let geveegd = 0;
    p.db.data.sleutelwoorden = rijen;
    maakWoordkluis({ crypto, accounts: p.accounts, bewerkCollectie: p.bewerkCollectie,
      veeg: () => { geveegd++; return gelukt; },
      log: { info: (...a) => regels.push(['info', ...a]), warn: (...a) => regels.push(['warn', ...a]) } }).migreer();
    return { geveegd, regels };
  };
  const goed = ronde({ 1: oudeRij(), 2: oudeRij() }, true);
  assert.equal(goed.geveegd, 1); assert.deepEqual(goed.regels.map(r => r[0]), ['info']);
  assert.deepEqual(goed.regels[0][2], { rijen: 2 }, 'een aantal, en niet van wie');
  assert.match(goed.regels[0][1], /reservekopieen/, 'wat er in de reservekopieen nog ligt, wordt gezegd');
  const mis = ronde({ 1: oudeRij() }, false);
  assert.match(mis.regels[1][1], /niet geveegd/); assert.equal(mis.regels[1][0], 'warn');
  assert.deepEqual(ronde(p.db.data.sleutelwoorden, true), { geveegd: 0, regels: [] }, 'zonder oude rij gebeurt er niets');
});

test('zonder zegelsleutel wordt er niets kaal bewaard', async () => {
  const p = maakProef({ users: USERS });
  p.accounts.sleutelVoor = () => null;
  await assert.rejects(p.sw.swZet(1, WOORDEN), /zegelsleutel ontbreekt/);
  assert.deepEqual(p.db.data.sleutelwoorden || {}, {});
  p.db.data.sleutelwoorden = { 1: oudeRij() };
  assert.throws(() => p.sw.swMigreer(), /zegelsleutel ontbreekt/, 'en de start gaat niet door met kale rijen');
  const { maakSleutelwoorden } = require('../server/kern/sleutelwoorden');
  assert.throws(() => maakSleutelwoorden({ db: { data: {} }, save() {}, crypto, slot: p.slot, accounts: { findByLogin() {} } }), /sleutelVoor/);
});

/* ---- de echte server op een datamap met een oude rij ---- */
const ORD = ['eerste', 'tweede', 'derde', 'vierde'];
for (const store of ['json', 'sqlite']) {
  test('de start zegelt een oude rij in ' + store + ': het lid logt in en de kale waarde staat in geen bestand meer', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-swkluis-'));
    const env = { RTG_DATA_DIR: dir, RTG_STORE: store, RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex'), SMTP_URL: '' };
    let srv;
    const api = async (pad, lijf, token) => {
      const r = await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(lijf || {}),
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    /* Zonder backups/: de kopie die de server bij het opkomen maakt, is er een van
       de stand van gisteren. Dat die de oude waarde nog draagt, zegt de melding. */
    const metWaarde = (rij) => fs.readdirSync(dir, { recursive: true }).filter((f) => {
      const p = path.join(dir, f);
      if (f.startsWith('backups') || !fs.statSync(p).isFile()) return false;
      const b = fs.readFileSync(p);
      return rij.woorden.some(w => b.includes(w.hash));
    });
    // de JSON-opslag schrijft achter het antwoord aan: wacht op wat er moet staan, niet op een vaste tijd
    const wachtOp = async (klopt) => { for (let i = 0; i < 80 && !klopt(); i++) await new Promise(k => setTimeout(k, 100)); };
    const inJson = () => { try { return !!JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')).sleutelwoorden; } catch (e) { return false; } };
    try {
      srv = await startServer({ env });
      const reg = await api('/api/auth/register', { name: 'Oude Rij', email: 'oud@rij.test', password: 'geheim123', geboortedatum: '1990-01-01' });
      assert.ok(reg.body.token);
      assert.equal((await api('/api/sleutelwoorden/zet', { woorden: WOORDEN }, reg.body.token)).status, 200);
      if (store === 'json') await wachtOp(inJson);
      await stop(srv.child); srv = null;

      /* De rij van dit lid terug naar hoe hij er vroeger lag, met de echte
         opslaglaag in een eigen proces. En met een verleden: er stonden meer oude
         rijen, die daarna weer weg zijn. Hun waarde ligt dan nog in de vrije
         ruimte van store.db, en daar komt geen rij-voor-rij-overgang bij. */
      const rij = oudeRij();
      const kind = spawnSync(process.execPath, ['-e', `
        const o = require(${JSON.stringify(path.join(__dirname, '../server/db'))}); o.load();
        const id = Object.keys(o.db.data.sleutelwoorden), rij = ${JSON.stringify(rij)};
        if (id.length !== 1) throw new Error('verwacht een rij, kreeg ' + id.length);
        for (let i = 0; i < 300; i++) o.db.data.sleutelwoorden['weg-' + i] = rij;
        o.save(); o.checkpointSqlite();
        o.db.data.sleutelwoorden = { [id[0]]: rij }; o.save(); o.flushBijAfsluiten(); process.exit(0);`],
      { env: { ...process.env, ...env }, encoding: 'utf8' });
      assert.equal(kind.status, 0, kind.stderr);
      assert.ok(metWaarde(rij).length, 'de oude waarde ligt er nu echt, anders bewijst de rest niets');

      srv = await startServer({ env });
      const start = await api('/api/aanmeld/start');
      const zeg = async (tekst) => (await api('/api/aanmeld/zeg', { id: start.body.id, tekst })).body;
      await zeg('inloggen'); await zeg('oud@rij.test');
      const pos = (t) => [...t.matchAll(/eerste|tweede|derde|vierde/g)].map(m => WOORDEN[ORD.indexOf(m[0])]);
      const open = await zeg(pos((await zeg('met mijn sleutelwoorden')).tekst).join(' en '));
      const klaar = await zeg(pos(open.tekst)[0]);
      assert.equal(klaar.ingelogd, true, 'het lid merkt niets van de overgang: ' + JSON.stringify(klaar).slice(0, 200));
      await wachtOp(() => !metWaarde(rij).length);
      await stop(srv.child); srv = null;
      assert.deepEqual(metWaarde(rij), [], 'de kale waarde staat in geen enkel bestand meer');
    } finally {
      if (srv) await stop(srv.child);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
