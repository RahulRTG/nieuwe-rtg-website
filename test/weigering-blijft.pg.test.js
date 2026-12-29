/* WAT BIJ EEN WEIGERING HOORT, BLIJFT STAAN -- op een echte PostgreSQL, langs de echte deur.

   Een verzoek dat met een weigering eindigt bewaart op PostgreSQL niets, en dat hoort zo: half werk mag
   niet blijven staan. Maar sommige regels horen juist bij de weigering. Een foute inlog in het
   inlogspoor, een foute code die telt voor het slot, een betaling die op de bank wacht. Op SQLite en JSON
   staat zoiets zodra het is opgeslagen, dus daar zegt een groene toets er niets over. Hier wel: na elke
   weigering wordt de database zelf gelezen.

   De regels per onderdeel: test/blijvend.test.js, test/herstelcode.test.js, test/betaalwaarheid-vast.test.js en
   test/vroege-commit.test.js. Deze toets hoort bij de verplichte PostgreSQL-lijst (scripts/lib/pg-toetslijst.js).
   Draai: DATABASE_URL=postgres://... node --test test/weigering-blijft.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopNet, maakBetaaldRtgTestaccount } = require('./helper');
const { Pool } = require('../server/pgwire');

const BRON = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!BRON, 'DATABASE_URL ontbreekt; wat na een weigering blijft staan is een vraag aan PostgreSQL');

let iso, srv, pool, anne, bram;
async function vraag(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(body || {}),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
async function lukt(pad, body, token) {
  const r = await vraag(pad, body, token);
  assert.equal(r.status, 200, pad + ' gaf ' + r.status + ': ' + JSON.stringify(r.body).slice(0, 300));
  return r.body;
}
/* Wat er werkelijk in de database staat; geen route en geen geheugen ertussen. */
async function bewaard(sleutel) {
  const { rows: [rij] } = await pool.query('SELECT val, weg FROM kv WHERE key = $1', [sleutel]);
  return rij && !rij.weg ? JSON.parse(rij.val) : undefined;
}
const MAP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-weigering-'));
async function lid(naam) {
  const email = naam.toLowerCase() + '@voorbeeld.test';
  const { token } = await lukt('/api/auth/register', { name: naam, email, phone: '0612345678',
    password: 'VeiligWachtwoord123!', geboortedatum: '1990-01-01', tier: 'rtg' });
  maakBetaaldRtgTestaccount(MAP, email);
  return token;
}

test.before(async () => {
  iso = await require('./lib/living-world-pg-database')(BRON);
  pool = new Pool({ connectionString: iso.url, max: 2 });
  srv = await startServer({ env: { DATABASE_URL: iso.url, PG_URL: '', RTG_DATA_DIR: MAP, SMTP_URL: '', RTG_SIMULATIEBANK: '1' } });
  anne = await lid('Anne'); bram = await lid('Bram');
});
test.after(async () => {
  try { if (srv) await stopNet(srv.child); }
  finally { if (pool) await pool.end(); if (iso) await iso.close(); fs.rmSync(MAP, { recursive: true, force: true }); }
});

test('foute inlogs die tegelijk komen staan allemaal in het inlogspoor', async () => {
  const fout = async () => ((await bewaard('securityLog')) || []).filter(r => !r.ok).length;
  const ervoor = await fout();
  const uit = await Promise.all([1, 2, 3, 4].map(n => vraag('/api/auth/login', { login: 'anne@voorbeeld.test', password: 'fout-' + n })));
  assert.deepEqual(uit.map(r => r.status), [401, 401, 401, 401]);
  assert.equal(await fout() - ervoor, 4);
  assert.equal(require('../server/lib/keten').verifieer(await bewaard('securityLog')).ok, true, 'en de keten sluit');
});

test('vijf foute telefooncodes tegelijk sluiten het herstel, ook voor wie daarna de goede weet', async () => {
  const f = await lukt('/api/auth/forgot', { email: 'bram@voorbeeld.test' });
  const token = new URL(f.devResetUrl).searchParams.get('reset');
  const fout = f.devCode === '111111' ? '222222' : '111111';
  const uit = await Promise.all([1, 2, 3, 4, 5].map(() => vraag('/api/auth/reset', { token, code: fout, password: 'NieuwGeheim123!' })));
  assert.deepEqual(uit.map(r => r.status), [403, 403, 403, 403, 403]);
  assert.equal(uit.filter(r => /Te veel/.test(r.body.error)).length, 1, 'precies de vijfde sluit');
  assert.equal((await vraag('/api/auth/reset', { token, code: f.devCode, password: 'NieuwGeheim123!' })).status, 400);
  await lukt('/api/auth/login', { login: 'bram@voorbeeld.test', password: 'VeiligWachtwoord123!' });
});

test('een geweigerde poging op het herstelnummer staat op naam in het spoor van dat lid', async () => {
  const r = await vraag('/api/mijn/herstelkanaal/telefoon', { huidig: 'fout', telefoon: '0687654321' }, anne);
  assert.equal(r.status, 403);
  const regel = ((await bewaard('handelingLog')) || []).find(x => x.wat === 'herstelkanaal-geweigerd');
  assert.ok(regel, 'de regel staat er'); assert.equal(regel.reden, 'wachtwoord');
  assert.ok(!JSON.stringify(regel).includes('0687654321'), 'zonder het nummer');
});

test('een kaartbetaling die op de bank wacht of geweigerd wordt, blijft bij RTG bekend', async () => {
  // het demolid mag betalen; een lid dat zich zojuist heeft aangemeld is daarvoor nog niet gekeurd
  const { token, state: { user: { codename: naam } } } = await lukt('/api/login', { tier: 'rtg' });
  const bank = require('../server/betaal/synthetisch')({ crypto, env: { RTG_SIMULATIEBANK: '1' } });
  const idVan = idem => 'BW-' + crypto.createHash('sha256').update('pay:' + naam + '|pay-oplaad:' + naam + ':' + idem).digest('hex').slice(0, 20).toUpperCase();
  for (const [scenario, stand] of [['traag', 'WACHT_OP_KLANT'], ['geweigerd', 'GEWEIGERD']]) {
    let idem = 0;
    while (bank.scenarioVan({ idempotentieSleutel: 'waarheid:' + idVan('proef-' + idem) }) !== scenario) idem++;
    const r = await vraag('/api/pay/oplaad', { centen: 2500, idem: 'proef-' + idem }, token);
    assert.equal(r.status, 402, JSON.stringify(r.body));
    const rij = ((await bewaard('betaalWaarheid')) || {})[idVan('proef-' + idem)];
    assert.ok(rij, scenario + ': de betaling staat er'); assert.equal(rij.status, stand);
    assert.ok(rij.providerId, 'met het nummer waarmee de bank haar straks bevestigt');
    assert.ok(rij.gebeurtenissen.some(g => g.soort === 'PROVIDER_START'));
  }
});

test('mag een lid iets niet, dan merkt een ander daar niets van: de opslag blijft open', async () => {
  const intent = async (token, naam, parameters) => {
    const { currentContext } = await lukt('/api/experience/bootstrap', { world: 'travel' }, token);
    const { preview } = await lukt('/api/experience/intent/preview', { intent: 'living-world.' + naam, world: 'travel', contextId: currentContext.id, parameters }, token);
    return () => vraag('/api/experience/intent/execute', { previewId: preview.id, idempotencyKey: 'w-' + crypto.randomUUID(), confirmed: true }, token);
  };
  const doe = async (...a) => { const r = await (await intent(...a))(); assert.equal(r.status, 200, a[1] + ': ' + JSON.stringify(r.body)); return r.body; };
  const plek = await doe(anne, 'place.create', { title: 'IJmuiden', area: 'Noord-Holland', description: 'De haven' });
  await doe(anne, 'place.publish', { id: plek.id, revision: plek.revision });
  const plan = await doe(anne, 'blueprint.create', { placeId: plek.id, title: 'De kust', summary: 'Een gezamenlijke wandeling.',
    activity: 'Wandelen', requirements: [], steps: [{ kind: 'crew', text: 'Spreek samen af' }], remixAllowed: true });
  const open = await doe(anne, 'blueprint.publish', { id: plan.id, revision: plan.revision });
  const meedoen = await intent(bram, 'plan.create', { id: plan.id, revision: open.revision, consentImpact: true });
  await doe(anne, 'blueprint.withdraw', { id: plan.id, revision: open.revision, reason: 'Even gestopt' });
  assert.equal((await meedoen()).status, 403);
  const erna = await Promise.all(Array.from({ length: 8 }, () => vraag('/api/state', {}, anne)));
  assert.deepEqual([...new Set(erna.map(r => r.status))], [200]);
});
