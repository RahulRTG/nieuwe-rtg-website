/* Een oude widget of bordkaart mag na herschikking nooit de andere taak raken. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();
test('widget en Notities-bord binden afvinken aan hun gelezen lijst; verversen herstelt de bediening', { skip: h.geenBrowser(pw) }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-task-revision-')); let srv, browser;
  try {
    srv = await h.startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1' } });
    async function api(pad, body, token) {
      const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: {
        'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') }, body: JSON.stringify(body || {}) });
      const b = await r.json(); assert.equal(r.status, 200, JSON.stringify(b)); return b;
    }
    const user = await api('auth/register', { name: 'Taakproef', email: 'taak@voorbeeld.test', phone: '0612345678',
      password: 'geheim123', geboortedatum: '1980-01-01', tier: 'rtg' });
    const token = user.token;
    const list = await api('notities/bewaar', { titel: 'Inpakken', soort: 'lijst', items: [{ t: 'Paspoort' }, { t: 'Lader' }] }, token);
    const lees = async () => (await api('notities/mijn', {}, token)).eigen.find(n => n.id === list.id);
    browser = await h.startBrowser(pw);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
    const page = await ctx.newPage(), errors = h.letOpFouten(page, []);
    await page.goto(srv.base + '/apps/wonen.html');
    const checkbox = page.locator('.wd-favorites [data-task-id="' + list.id + '"][data-task-index="0"]');
    await checkbox.waitFor();
    const direct = await ctx.newPage(); h.letOpFouten(direct, errors);
    await direct.goto(srv.base + '/apps/notities.html');
    const board = direct.locator('[data-vink="' + list.id + ':0:1"]'); await board.waitFor();
    await api('notities/bewaar', { id: list.id, revisie: 1, items: [{ t: 'Lader' }, { t: 'Paspoort' }] }, token);
    const reply = page.waitForResponse(r => r.url().endsWith('/api/notities/vink'));
    await checkbox.click(); const response = await reply;
    assert.equal(response.status(), 409); assert.equal(response.request().postDataJSON().revisie, 1);
    await page.locator('.wd-favorites [role="alert"]').getByText(/niet bevestigd/).waitFor();
    assert.equal(await checkbox.isChecked(), false);
    const boardReply = direct.waitForResponse(r => r.url().endsWith('/api/notities/vink'));
    await board.click(); assert.equal((await boardReply).status(), 409);
    await direct.locator('#melding').getByText(/elders gewijzigd/).waitFor(); assert.equal(await board.isChecked(), false);
    assert.deepEqual((await lees()).items, [{ t: 'Lader', af: false }, { t: 'Paspoort', af: false }]);
    await page.locator('.wd-favorites').getByRole('button', { name: 'Probeer opnieuw', exact: true }).click();
    await page.locator('.wd-favorites .wd-task').first().getByText('Lader', { exact: true }).waitFor();
    const freshReply = page.waitForResponse(r => r.url().endsWith('/api/notities/vink'));
    await checkbox.click(); const fresh = await freshReply;
    assert.equal(fresh.status(), 200); assert.equal(fresh.request().postDataJSON().revisie, 2);
    assert.equal((await lees()).items[0].af, true); assert.equal((await lees()).items[1].af, false);
    await direct.reload();
    const current = direct.locator('[data-vink="' + list.id + ':1:3"]'); await current.waitFor();
    const currentReply = direct.waitForResponse(r => r.url().endsWith('/api/notities/vink'));
    await current.click(); assert.equal((await currentReply).status(), 200);
    assert.equal((await lees()).items[1].af, true);
    assert.deepEqual(errors, []); await ctx.close();
  } finally { if (browser) await browser.close(); if (srv) await h.stop(srv.child); fs.rmSync(tmp, { recursive: true, force: true }); }
});
