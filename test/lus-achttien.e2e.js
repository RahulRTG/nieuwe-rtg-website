/* 18 geworden, op een telefoon van 390 breed: de ouder maakt de link met de knop, de
   jongvolwassene opent hem, vinkt het dagboek uit en komt in het eigen profiel. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();
const { gezinAanAccount } = require('./gezinaccount');

const jarig = j => { const d = new Date(Date.now() + 4 * 86400000); return (d.getUTCFullYear() - j) + d.toISOString().slice(4, 10); };
test('de overgang gaat via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-achttien-e2e-'));
  const ENV = { RTG_ENC_KEY: 'k'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64),
    SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_DEMO: '1', RTF_GEZIN_ACCOUNTPLICHT: '1' };
  let srv, browser;
  const post = async (pad, body, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    const d = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(d).slice(0, 200)); return d;
  };
  try {
    srv = await h.startServer({ env: ENV });
    const g = await gezinAanAccount(srv.base, { kind: { naam: 'Noor', geboortedatum: jarig(18) } });
    await post('/api/rtf/welzijn/toestemming', { code: g.code, token: g.kind.token, aan: true });
    await post('/api/rtf/welzijn/stemming', { code: g.code, token: g.kind.token, gevoel: 'blij' });
    await post('/api/rtf/leerling/inschrijf', { code: g.code, token: g.kind.token, fase: 'havo' });
    await h.stopNet(srv.child);
    srv = await h.startServer({ env: { ...ENV, RTG_KLOK: '+5d' } });
    const r = await post('/api/auth/register', { name: 'Jong Lid', email: 'jong18@voorbeeld.nl', password: 'geheim12345', geboortedatum: jarig(18), tier: 'guest' });
    await h.keurLidGoed(srv.base, r.token, r.state.user.codename, jarig(18));

    browser = await h.startBrowser(pw);
    const open = async (adres, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(adres, { waitUntil: 'domcontentloaded' });
      return { page, fouten };
    };
    const past = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
    const o = await open(srv.base + '/apps/foundation/index.html#mijn-gezin', g.ouder.token);
    await o.page.getByText('U opent dit profiel niet meer.').waitFor();
    assert.equal(await o.page.locator('#aProfielen').getByRole('button', { name: /^Noor/ }).count(), 0, 'geen knop om te openen');
    await o.page.getByRole('button', { name: 'Eigen ingang voor Noor' }).click();
    const veld = o.page.getByLabel('Link voor Noor'); await veld.waitFor();
    const link = await veld.inputValue();
    await past(o.page); assert.deepEqual(o.fouten, []);

    const j = await open(link, r.token);
    await j.page.getByText('U bent 18, Noor.').waitFor();
    assert.ok(!j.page.url().includes('ingang='), 'het geheim is uit het adres');
    await j.page.getByLabel('Mijn gevoelsdagboek en steunverslag').uncheck();
    await j.page.getByLabel('Mijn leerdossier', { exact: false }).uncheck();
    if (process.env.RTG_BEELD) await j.page.screenshot({ path: process.env.RTG_BEELD + '/leerdossier.png' });
    await past(j.page);
    await j.page.locator('#aIDoe').click();
    // het scherm herlaadt na de keuze; een vraag die daar middenin valt, stellen we opnieuw
    const s = await h.wachtOpWaarde(() => j.page.evaluate(() => { const x = window.Sessie && window.Sessie.huidig();
      return x && { code: x.code, token: x.token, naam: x.profiel.naam }; }).catch(() => null), { ms: 20000, wat: 'de eigen sessie' });
    assert.equal(s.naam, 'Noor');
    const dag = await post('/api/rtf/welzijn/dagboek', { code: s.code, token: s.token });
    assert.equal(dag.stemmingen.length, 0, 'wat uitgevinkt is, is gewist');
    assert.equal((await post('/api/rtf/leerling/paspoort', { code: s.code, token: s.token })).fase, null, 'ook het leerdossier');
    assert.deepEqual(j.fouten, []);
    await o.page.reload(); await o.page.evaluate(() => { location.hash = '#mijn-gezin'; }); await o.page.reload();
    await o.page.getByText('Noor heeft een eigen ingang.').waitFor();
  } finally { if (browser) await browser.close(); if (srv) h.stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});
