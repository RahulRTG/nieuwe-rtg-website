/* Een mailing en een nieuwsbrief van voor 22 december 2026 (MARKETING.md par. 3.3). Toen
   bewaarde de zaak het echte aantal nog, ook als het er drie waren: in de uitkomst op de
   balie, in de verwijzing ernaast en in het logboek. Er is niets omgeschreven; de regel
   van server/kern/kleinaantal.js geldt bij het LEZEN, op elke route waar de zaak die
   zinnen te zien krijgt. Daarom hier een server die op zulke gegevens opstart.
   Draai: node --test test/marketing-oude-mailing-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-oude-mailing-'));
const BAK = path.join(TMP, 'db.json');
const ENV = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, RTG_STORE: 'json', RTG_AI_UIT: '1', SMTP_URL: '' };
const GISTEREN = new Date(Date.now() - 86400000).toISOString();
let srv, manager, kok;

async function goed(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {}) });
  const uit = await r.json();
  assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit).slice(0, 300));
  return uit;
}
/* Zoals de balie en de nieuwsbrief het toen vastlegden. */
const oud = (id, uitkomst, bezorgd) => ({ id, soort: 'mail', uitgang: 'rtmail', concept: 'Onderwerp: Winterkaart\n\nDe kaart staat klaar.', moment: GISTEREN,
  bron: { agent: 'Draaiboek Nieuwsbrief', dossierversie: 1 }, status: 'goedgekeurd', op: GISTEREN, door: 'Mateo', treffers: [], uitgevoerd: true,
  regel: { draaiboek: 'nieuwsbrief' }, besluit: { door: 'Mateo', op: GISTEREN }, uitgangReden: null, uitkomst, verwijzing: { soort: 'zaakpost', bezorgd } });

test.before(async () => {
  srv = await startServer({ env: ENV });
  await stopNet(srv.child);
  const d = JSON.parse(fs.readFileSync(BAK, 'utf8'));
  d.marketingbalie = { KIKUNOI: [oud('drie', 'verstuurd via RTMAIL aan 3 aangemelde klanten', 3), oud('een', 'verstuurd via RTMAIL aan 1 aangemelde klant', 1),
    oud('twaalf', 'verstuurd via RTMAIL aan 12 aangemelde klanten', 12)] };
  d.supplierActivity = { KIKUNOI: [4, 9].map((n) => ({ who: 'Mateo', text: 'verstuurde een nieuwsbrief aan ' + n + ' aangemelde(n)', at: GISTEREN })) };
  fs.writeFileSync(BAK, JSON.stringify(d));
  srv = await startServer({ env: ENV });
  const { staff } = await goed('/api/supplier/roster', { code: 'KIKUNOI' });
  const inlog = async (baas, pin) => (await goed('/api/supplier/login', { code: 'KIKUNOI', pin, staffId: staff.find((x) => (x.role === 'manager') === baas).id })).token;
  manager = await inlog(true, '1234');
  kok = await inlog(false, '5678');
});
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('1. de balie: geen echt klein getal in de uitkomst of de verwijzing, een groot getal blijft', async () => {
  const b = await goed('/api/supplier/marketing/balie', {}, manager);
  const zie = Object.fromEntries(b.voorstellen.map((v) => [v.id, [v.uitkomst, v.verwijzing.bezorgd]]));
  assert.deepEqual(zie, {
    drie: ['verstuurd via RTMAIL aan minder dan 5 aangemelde klanten', null],
    een: ['verstuurd via RTMAIL aan minder dan 5 aangemelde klanten', null],
    twaalf: ['verstuurd via RTMAIL aan 12 aangemelde klanten', 12]
  });
  assert.ok(JSON.stringify(b.ochtend).includes('minder dan 5 aangemelde klanten'), 'de ochtend leest dezelfde balie');
});

test('2. het logboek: de regel van de nieuwsbrief, voor de manager en voor een medewerker', async () => {
  const nieuw = ['verstuurde een nieuwsbrief aan minder dan 5 aangemelden', 'verstuurde een nieuwsbrief aan 9 aangemelde(n)'];
  const regels = (lijst) => lijst.filter((r) => /nieuwsbrief/.test(r.text)).map((r) => r.text);
  for (const [wie, token] of [['manager', manager], ['medewerker', kok]]) {
    assert.deepEqual(regels((await goed('/api/supplier/state', {}, token)).state.activity), nieuw, wie);
  }
  assert.deepEqual(regels((await goed('/api/supplier/activity', {}, manager)).activity), nieuw);
});

test('3. geen enkele lezing noemt nog 1 tot en met 4, en de opslag is niet omgeschreven', async () => {
  const alles = {};
  for (const pad of ['balie', 'analyse', 'planning', 'analyse/mailkliks']) alles[pad] = await goed('/api/supplier/marketing/' + pad, {}, manager);
  alles.state = await goed('/api/supplier/state', {}, manager);
  const lijf = JSON.stringify(alles);
  assert.equal(/aan [1-4] aangemelde|"bezorgd":[1-4]\b/.test(lijf), false, (/.{60}aan [1-4] aangemelde.{20}|.{60}"bezorgd":[1-4]\b/.exec(lijf) || [''])[0]);
  await stopNet(srv.child);
  const d = JSON.parse(fs.readFileSync(BAK, 'utf8'));
  srv = null;
  assert.deepEqual(d.marketingbalie.KIKUNOI.map((v) => v.verwijzing.bezorgd), [3, 1, 12]);
  assert.ok(d.supplierActivity.KIKUNOI.some((r) => r.text === 'verstuurde een nieuwsbrief aan 4 aangemelde(n)'));
});
