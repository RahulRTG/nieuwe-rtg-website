/* WIE ZIJN GEGEVENS LIET VERWIJDEREN KOMT NIET TERUG (AVG art. 17).

   De vergeetlaag haalt alles weg wat er op dat moment ligt. Daarna gaat het bij de zaken
   gewoon door: een bestelling die nog openstond krijgt een nieuwe stand, een tafel wordt
   bevestigd, een winkelmedewerker bewaart het dossier dat nog openstond op zijn scherm. Elk
   van die wegen schreef op de oude sleutel weer iets weg, en maakte zo een la voor iemand die
   er niet meer is. En wie ook in het kantoor van RTG werkte, zat daar gewoon nog binnen.

   Bram loopt dezelfde weg en wist niets: wat bij hem landt, hoort bij hem te landen.

   De opslag kiest de omgeving, dus deze toets draait ook op PostgreSQL.

   Draai: node --test test/vergeten-terugkomst.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, kantoorKoppelBody, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-terug-'));
const PG = process.env.DATABASE_URL || process.env.PG_URL || null;
const dag = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
let BASE, child, wilma, bram, keuken, winkel, artikel, vsku;

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  const tekst = await r.text();
  let uit; try { uit = JSON.parse(tekst); } catch (e) { uit = { rauw: tekst.slice(0, 200) }; }
  return { status: r.status, body: uit };
}
async function lukt(pad, body, token) {
  const r = await api(pad, body, token);
  assert.equal(r.status, 200, pad + ' landt: ' + JSON.stringify(r.body).slice(0, 240));
  return r.body;
}
async function nieuwLid(naam) {
  const email = naam + '@example.test';
  const r = await lukt('/api/auth/register', { name: naam + ' Proef', email, phone: '0612' + String(Date.now()).slice(-6),
    password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(TMP, email);
  return { token: r.token, sleutel: (await lukt('/api/member/connections', {}, r.token)).me };
}
async function baas(code) {
  const rooster = await lukt('/api/supplier/roster', { code });
  return (await lukt('/api/supplier/login', { code, staffId: rooster.staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
}
async function vraagPg(sql, waarden) {
  const { Pool } = require('../server/pgwire'), pool = new Pool({ connectionString: PG, max: 1 });
  try { return (await pool.query(sql, waarden)).rows; } finally { await pool.end(); }
}
/* Wat er in de opslag onder een naam ligt; pas te lezen als de server gestopt is. */
async function opslag(tak) {
  if (!PG) return JSON.parse(fs.readFileSync(path.join(TMP, 'db.json'), 'utf8'))[tak];
  const [rij] = await vraagPg('SELECT val FROM kv WHERE key=$1', [tak]);
  return rij && JSON.parse(require('../server/kluis').ontsleutel(rij.val));
}

test.before(async () => {
  const env = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, RTG_AI_UIT: '1', SMTP_URL: '' };
  Object.assign(env, PG ? { RTG_STORE: 'postgres', DATABASE_URL: PG, PG_URL: '', REDIS_URL: '' } : { RTG_STORE: 'json' });
  ({ base: BASE, child } = await startServer({ env }));
  wilma = await nieuwLid('wilma');
  bram = await nieuwLid('bram');
  keuken = await baas('KIKUNOI');
  winkel = await baas((await lukt('/api/suppliers', {}, bram.token)).suppliers.find((s) => s.type === 'retail').code);
  const kleding = (await lukt('/api/supplier/retail', {}, winkel)).retail.artikelen.find((a) => a.varianten.some((v) => v.voorraad > 2));
  [artikel, vsku] = [kleding.id, kleding.varianten.find((v) => v.voorraad > 2).vsku];
  const gerecht = (await lukt('/api/supplier/state', {}, keuken)).state.menu.find((m) => !m.alcohol && m.station !== 'bar');
  for (const [lid, tijd] of [[wilma, '19:15'], [bram, '18:15']]) {
    lid.order = (await lukt('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: gerecht.id, qty: 1 }], achteraf: true }, lid.token)).order.ref;
    lid.tafel = (await lukt('/api/reserveer', { supplierCode: 'KIKUNOI', datum: dag(5), tijd, personen: 2 }, lid.token)).reservering;
    await lukt('/api/supplier/retail/klant/notitie', { key: lid.sleutel, tekst: 'Houdt van linnen' }, winkel);
  }
  /* Wilma werkt ook in het kantoor van RTG. Een verse database heeft de twee lijsten van het
     kantoor nog niet, en een eerste lezing legt ze daar niet aan. */
  if (PG) for (const tak of ['kantoorUitnodigingen', 'boardroomToegang'])
    await vraagPg("WITH z AS (INSERT INTO kv(key, val, ver) VALUES($1, '[]', nextval('kv_ver_seq')) ON CONFLICT DO NOTHING RETURNING key) SELECT pg_notify('rtg_kv', key) FROM z", [tak]);
  await lukt('/api/account/koppel', await kantoorKoppelBody(BASE, wilma.token), wilma.token);
  wilma.kantoor = (await lukt('/api/account/start', { rol: 'kantoor' }, wilma.token)).token;
  assert.equal((await api('/api/office/state', {}, wilma.kantoor)).status, 200, 'voor het verwijderen zit zij binnen');
  await lukt('/api/privacy/delete', {}, wilma.token);
});
test.after(async () => { await stop(child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('1. haar plek in het kantoor van RTG gaat meteen dicht, op elk scherm dat nog openstond', async () => {
  for (const pad of ['/api/office/state', '/api/office/kamers', '/api/office/bureau'])
    assert.equal((await api(pad, {}, wilma.kantoor)).status, 401, pad);
});

test('2. de keuken en de tafel gaan gewoon door, ook als de gast geen account meer heeft', async () => {
  for (const lid of [wilma, bram]) {
    await lukt('/api/supplier/order/status', { ref: lid.order, status: 'in bereiding' }, keuken);
    assert.equal((await lukt('/api/supplier/reservering/beslis', { id: lid.tafel.id, action: 'bevestig' }, keuken)).reservering.status, 'bevestigd');
  }
});

test('3. een winkel bewaart niets nieuws bij een klant die er niet meer is, en verkoopt wel', async () => {
  const schrijf = (lid) => [
    ['/api/supplier/retail/klant/notitie', { key: lid.sleutel, tekst: 'Komt graag op zaterdag' }],
    ['/api/supplier/retail/klant/maten', { key: lid.sleutel, maten: { schoen: '41' } }],
    ['/api/supplier/retail/styling', { key: lid.sleutel, titel: 'Voorjaar', bericht: 'Linnen', artikelIds: [artikel] }],
    ['/api/supplier/retail/apart', { key: lid.sleutel, vsku }]
  ];
  for (const [pad, lijf] of schrijf(wilma)) {
    const r = await api(pad, lijf, winkel);
    assert.deepEqual([r.status, r.body.error], [404, 'Deze klant is er niet meer.'], pad);
  }
  for (const [pad, lijf] of schrijf(bram)) await lukt(pad, lijf, winkel);
  const kassa = await lukt('/api/supplier/retail/verkoop', { klantKey: wilma.sleutel, method: 'contant', regels: [{ vsku, aantal: 1 }] }, winkel);
  assert.ok(kassa.sale.total > 0, 'de verkoop zelf gaat door');
});

test('4. in de opslag is er geen nieuwe la voor haar gemaakt, en die van Bram is er wel', async () => {
  await stopNet(child);
  const bellen = await opslag('notifications');
  assert.equal(bellen[wilma.sleutel], undefined, 'geen melding onder haar oude sleutel');
  assert.ok(bellen[bram.sleutel].some((b) => b.body === 'Uw bestelling is nu: in bereiding.'), 'Bram hoorde het van zijn bestelling');
  assert.ok(bellen[bram.sleutel].some((b) => /reservering|tafel/i.test(b.title + b.body)), 'en van zijn tafel');
  const klanten = Object.values(await opslag('suppliers')).filter((s) => s.type === 'retail').map((s) => s.klanten || {});
  assert.ok(klanten.some((k) => k[bram.sleutel]) && klanten.every((k) => !k[wilma.sleutel]), 'geen klantdossier onder haar oude sleutel');
});
