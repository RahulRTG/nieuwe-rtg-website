'use strict';
// De bestaande bewijsuitgever en echte leveranciersroute; geen productiegegevens.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const { laadBrowser } = require('./browser');
const { maakZegel } = require('../server/lib/zegel');
const pw = laadBrowser();
async function post(base, pad, body, token) {
  const r = await fetch(base + '/api/' + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
test('leveranciersroute accepteert uitsluitend een bewijs voor de ingelogde zaak', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-zegelpartner-'));
  let srv;
  try {
    srv = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '' } });
    const roster = (await post(srv.base, 'supplier/roster', { code: 'KIKUNOI' })).body;
    const staff = roster.staff.find(s => s.role !== 'manager') || roster.staff[0];
    const sessie = (await post(srv.base, 'supplier/login', { code: 'KIKUNOI', staffId: staff.id, pin: '5678' })).body.token;
    assert.ok(sessie);
    const zegel = maakZegel({ dataDir: dir });
    for (const partner of ['KIKUNOI', 'SAKURA', null]) {
      const token = zegel.zegel({ codenaam: 'synthetisch-lid', partner, claims: { lid: true }, geldigMin: 5 });
      // Een aangeleverde partner overschrijft nooit de ingelogde zaak.
      const uit = await post(srv.base, 'supplier/zegel/check', { token, partner }, sessie);
      assert.equal(uit.status, 200);
      assert.equal(uit.body.geldig, partner === 'KIKUNOI', String(partner));
      if (partner !== 'KIKUNOI') assert.deepEqual(uit.body, { geldig: false, reden: 'partner' });
    }
  } finally { if (srv) await stop(srv.child); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('offline scanner bindt de zaak, respecteert serverweigering en stopt na sessiewissel',
  { timeout: 60000 }, async () => {
    assert.equal(geenBrowser(pw), false, 'Deze proef vereist de ingerichte browser.');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-zegelbrowser-'));
    let srv, browser;
    try {
      srv = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '' } });
      const zegel = maakZegel({ dataDir: dir });
      const tokens = Object.fromEntries(['KIKUNOI', 'SAKURA'].map(partner => [partner,
        zegel.zegel({ codenaam: 'synthetisch-lid', partner, claims: { lid: true } })]));
      browser = await pw.chromium.launch(browserOpties());
      const page = await browser.newPage(), fouten = [];
      letOpFouten(page, fouten);
      await page.goto(srv.base + '/site/404.html');
      await page.addScriptTag({ url: '/shared/zegelcheck.js' });
      // Het bundeldeel eindigt midden in de volgende, hier ongebruikte functie.
      await page.route('**/zegel-scanner-proef.js', route => route.fulfill({ contentType: 'application/javascript',
        body: fs.readFileSync(path.join(__dirname, '../public/apps/leverancier/leverancier-78.js'), 'utf8') + '\n}' }));
      await page.addScriptTag({ url: '/zegel-scanner-proef.js' });
      const uit = await page.evaluate(async ({ tokens }) => {
        window.S = { code: 'KIKUNOI' };
        window.API = { token: 'sessie-een', call: async () => { throw Error('offline'); } };
        const resultaten = [];
        window.idResultaat = r => resultaten.push(r);
        await idCheckVerwerk(tokens.KIKUNOI);
        await idCheckVerwerk(tokens.SAKURA);
        API.call = async () => ({ geldig: false, reden: 'partner' });
        await idCheckVerwerk(tokens.KIKUNOI);
        API.call = async () => { API.token = 'sessie-twee'; return { geldig: true, claims: { lid: true } }; };
        await idCheckVerwerk(tokens.KIKUNOI);
        return resultaten;
      }, { tokens });
      assert.equal(uit[0].geldig, true, 'eigen zaak kan offline controleren');
      assert.deepEqual(uit[1], { geldig: false, reden: 'partner' }, 'vreemde zaak blijft offline dicht');
      assert.deepEqual(uit[2], { geldig: false, reden: 'partner' }, 'serverweigering overschrijft lokaal akkoord');
      assert.deepEqual(uit[3], { geldig: false, reden: 'sessie' }, 'oude aanvraag toont geen nieuwe sessie een bewijs');
      assert.deepEqual(fouten, []);
    } finally {
      if (browser) await browser.close();
      if (srv) await stop(srv.child);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
