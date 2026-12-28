/* ============================================================================
   HET INLOGSPOOR VAN DE SLEUTELWOORDEN -- de tweede helft van N24 uit de V1-audit.

   DE FOUT: elke deur schreef zijn pogingen in het inlogspoor (logInlog), behalve
   het gesprek met Rahul. Wie daar op iemands sleutelwoorden gokte, was achteraf
   nergens te zien.

   Wat hier vaststaat, op de echte server en gelezen uit de opslag: elke opening
   geeft een regel, goed of fout, en die zegt niet welke van de twee; de afloop
   staat in de regel erna. Ook wie na de eerste twee woorden ophangt staat er dus
   in. Schreef alleen een foute opening, dan was de goede op PostgreSQL te herkennen
   aan de duur van het antwoord (de kop van test/sleutelwoorden.pg.test.js). En er staat nooit een woord in, en nooit wat er als naam is
   ingetikt.
   Draai los: node --test test/sleutelwoorden-spoor.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop } = require('./helper');
const { totpCode } = require('../server/kern/totp');
const { WOORDEN, gevraagd } = require('./lib/sleutelwoorden-proef');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-swspoor-'));
const LID = 'spoor-lid@voorbeeld.test', TWEE = 'spoor-twee@voorbeeld.test', SPOOK = 'spoor-spook@voorbeeld.test';
let srv, netwerk = 0;
const lid = {};   // inlognaam -> { id, token }

async function api(pad, lijf, token, ip) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (ip) headers['X-Forwarded-For'] = ip;
  const r = await fetch(srv.base + pad, { method: 'POST', headers, body: JSON.stringify(lijf || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

/* Uit de bron gelezen, zoals test/inlogspoor.test.js: het gaat om wat er LIGT.
   RTG_STORE=json maakt dat leesbaar zonder tweede opslaglezer. */
const spoor = () => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')).securityLog.filter(r => /^sleutelwoorden/.test(r.kanaal));
  } catch (e) { return []; }
};
/* De regels die `werk` erbij schrijft. Eerst wachten tot het er `aantal` zijn, en
   dan nog even door: een regel te veel is net zo fout als een te weinig. */
async function erbij(aantal, werk) {
  const voor = spoor().length;
  await werk();
  for (let i = 0; i < 80 && spoor().length < voor + aantal; i++) await new Promise(k => setTimeout(k, 100));
  await new Promise(k => setTimeout(k, 700));
  const nieuw = spoor();
  return nieuw.slice(0, nieuw.length - voor);   // nieuwste eerst
}

const wat = uit => uit.map(r => [r.kanaal, r.ok, r.wie]);
const O = 'sleutelwoorden-opening', S = 'sleutelwoorden';

/* Een gesprek tot en met de opening, elk op zijn eigen adres (de route remt per
   adres). Geeft wat Rahul daarna zegt en een `zeg` om door te praten. */
async function opening(login, goed) {
  const ip = '198.51.100.' + (++netwerk);
  const { id } = (await api('/api/aanmeld/start', {}, null, ip)).body;
  const zeg = async tekst => (await api('/api/aanmeld/zeg', { id, tekst }, null, ip));
  await zeg('inloggen'); await zeg(login);
  const p = gevraagd((await zeg('met mijn sleutelwoorden')).body.tekst);
  assert.equal(p.length, 2, 'Rahul vraagt twee woorden');
  const na = await zeg(goed ? WOORDEN[p[0]] + ' en ' + WOORDEN[p[1]] : 'tulpen en narcis');
  return { ip, zeg, tekst: na.body.tekst, slot: WOORDEN[gevraagd(na.body.tekst)[0]] };
}

test.before(async () => {
  srv = await startServer({ env: { RTG_DATA_DIR: dir, RTG_STORE: 'json', SMTP_URL: '', RTG_OWNER_EMAIL: '' } });
  for (const email of [LID, TWEE]) {
    const reg = await api('/api/auth/register', { name: 'Spoor Toets', email, password: 'geheim123', geboortedatum: '1990-01-01' });
    assert.ok(reg.body.token, JSON.stringify(reg.body).slice(0, 160));
    lid[email] = { token: reg.body.token };
    assert.equal((await api('/api/sleutelwoorden/zet', { woorden: WOORDEN }, reg.body.token)).status, 200);
  }
  // het account-id zoals de gewone deur het opschrijft; daar moeten deze regels naast te leggen zijn
  for (const email of [LID, TWEE]) {
    await api('/api/auth/login', { login: email, password: 'fout-wachtwoord' });
    let r = null;
    for (let i = 0; i < 80 && !r; i++) {
      try {
        const al = Object.values(lid).map(x => x.id);
        r = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')).securityLog.find(x => x.kanaal === 'account' && !x.ok && x.wie && !al.includes(x.wie));
      } catch (e) {}
      if (!r) await new Promise(k => setTimeout(k, 100));
    }
    assert.ok(r, 'de gewone deur laat een regel na voor ' + email);
    lid[email].id = r.wie;
  }
});
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(dir, { recursive: true, force: true }); });

test('een foute opening staat in het spoor, ook als de gokker daarna ophangt', async () => {
  let o;
  const uit = await erbij(1, async () => { o = await opening(LID, false); });
  assert.equal(uit.length, 1);
  assert.deepEqual([uit[0].ok, uit[0].wie, uit[0].ip], [false, lid[LID].id, o.ip]);
  assert.ok(uit[0].hash && uit[0].vorige, 'in dezelfde keten als de andere deuren');
  assert.deepEqual(wat(await erbij(1, () => o.zeg('violen'))), [[S, false, lid[LID].id]], 'en de afloop is een eigen regel');
});

test('aan de regels is niet te zien of de opening klopte: goed en fout schrijven hetzelfde', async () => {
  const per = [];
  for (const goed of [true, false]) {
    let o;
    const open = wat(await erbij(1, async () => { o = await opening(LID, goed); }));
    per.push([open, wat(await erbij(1, () => o.zeg('violen')))]);
  }
  assert.deepEqual(per[0], [[[O, false, lid[LID].id]], [[S, false, lid[LID].id]]]);
  assert.deepEqual(per[1], per[0]);
});

test('een geslaagde inlog staat er ook in', async () => {
  let klaar;
  const uit = await erbij(2, async () => { const o = await opening(LID, true); klaar = await o.zeg(o.slot); });
  assert.ok(klaar.body.token);
  assert.deepEqual(wat(uit), [[S, true, lid[LID].id], [O, false, lid[LID].id]]);
});

test('met de tweede factor aan staat er dat de sleutelwoorden klopten, zoals bij het wachtwoord', async () => {
  const begin = await api('/api/mijn/tweefactor/begin', { huidig: 'geheim123' }, lid[TWEE].token);
  const aan = await api('/api/mijn/tweefactor/bevestig', { code: totpCode(begin.body.geheim, Date.now(), 30) }, lid[TWEE].token);
  assert.equal(aan.status, 200);
  let klaar;
  const uit = await erbij(2, async () => { const o = await opening(TWEE, true); klaar = await o.zeg(o.slot); });
  assert.ok(klaar.body.bewijs); assert.equal(klaar.body.token, undefined);
  assert.deepEqual(wat(uit), [[S, true, lid[TWEE].id], [O, false, lid[TWEE].id]]);
});

test('een onbekende naam geeft dezelfde regels, zonder die naam', async () => {
  let o;
  const uit = await erbij(2, async () => { o = await opening(SPOOK, false); await o.zeg('violen'); });
  assert.deepEqual(wat(uit), [[S, false, null], [O, false, null]]);
  assert.ok(uit.every(r => r.ip === o.ip));
});

test('er staat nergens in het spoor een woord, en nergens wat er als naam is ingetikt', () => {
  const alles = JSON.stringify(spoor());
  assert.ok(spoor().length >= 5);
  for (const w of [...WOORDEN, 'tulpen', 'narcis', 'violen', LID, TWEE, SPOOK]) assert.ok(!alles.includes(w), w);
  assert.deepEqual([...new Set(spoor().flatMap(r => Object.keys(r)))].sort(), ['at', 'hash', 'id', 'ip', 'kanaal', 'nr', 'ok', 'vorige', 'wie']);
  for (const r of spoor()) assert.match(r.id, /^[0-9a-f]+$/, 'een willekeurig nummer van de regel, geen verwijzing naar iemand');
});

/* Twee weigeringen NA goede woorden: uit dienst gemeld, en een account dat er
   niet meer is. De route en het inlogspoor zijn hier echt, de accounttabel niet:
   hoe een organisatie iemand uit dienst meldt, staat in aanmeldgesprek-tweede. */
test('goede woorden op een gesloten of verdwenen account geven een geweigerde regel', async () => {
  const { maakInlogspoor } = require('../server/kern/identiteit/inlogherkomst');
  for (const [user, status] of [[{ id: 7 }, 403], [null, 401]]) {
    const db = { data: {} }, routes = {};
    const { logInlog } = maakInlogspoor({ db, save: { sleutels() {} }, schoon: (t, n) => t == null ? '' : String(t).slice(0, n) });
    require('../server/routes/aanmeldgesprek')({ app: { post: (pad, f) => { routes[pad] = f; } }, logInlog, stateFor() {},
      intakeStart() {}, intakeZeg: async () => ({ inlog: { userId: 7 }, tekst: 'Welkom terug.' }), tweefactor: { inlogPoort: () => null },
      accounts: { getUserById: () => user, isActief: () => false } });
    const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    await routes['/api/aanmeld/zeg']({ ip: '203.0.113.9', body: { id: 'x', tekst: 'y' } }, res);
    assert.equal(res.code, status); assert.equal(res.body.token, undefined);
    assert.deepEqual(db.data.securityLog.map(r => [r.kanaal, r.ok, r.wie]), [['sleutelwoorden', false, '7']]);
  }
});

test('zonder inlogspoor start de route niet', () => {
  const routes = [];
  const kern = { app: { post: pad => routes.push(pad) }, intakeStart() {}, intakeZeg() {}, accounts: {}, stateFor() {},
    tweefactor: { inlogPoort() {} } };
  assert.throws(() => require('../server/routes/aanmeldgesprek')(kern), /logInlog/);
  assert.deepEqual(routes, []);
});
