/* Een draaiende server met een RTF-stad, een coördinator op naam en losse leden, plus een
   browser op 390 breed. Voor de schermtoetsen van de Foundation-lussen. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('../helper');

module.exports = async function rtflus(naam, { rol = 'stadsbestuur', vlaggen = [], env } = {}) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-rtflus-' + naam + '-'));
  const ENV = { SMTP_URL: '', RTG_DATA_DIR: map, OFFICE_CODE: 'RTFLUS-KEURING', RTG_ENC_KEY: 'k'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64), ...env };
  const f = { srv: await h.startServer({ env: ENV }), map };
  let browser = null, n = 0;
  f.klaar = async () => { if (browser) await browser.close(); await h.stop(f.srv.child); fs.rmSync(map, { recursive: true, force: true }); };
  f.herstart = async extra => { await h.stopNet(f.srv.child); f.srv = await h.startServer({ env: { ...ENV, ...extra } }); };
  f.post = async (pad, body, token) => {
    const r = await fetch(f.srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  f.ok = async (pad, body, token) => { const r = await f.post(pad, body, token); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body).slice(0, 250)); return r.body; };
  f.o = (pad, body, token) => f.ok('/api/rtfos/' + pad, body, token || f.land);
  f.lid = async (naamLid, { tier = 'guest', geboren = '1990-01-01' } = {}) => {
    const email = 'rtflus' + (++n) + Date.now() + '@x.nl';
    const r = await f.ok('/api/auth/register', { name: naamLid, email, phone: '06' + String(Date.now() + 7919 * n).slice(-8), password: 'geheim123', geboortedatum: geboren, tier });
    return { token: r.token, codenaam: r.state.user.codename, email };
  };
  f.berichten = async (l, titel) => (await f.ok('/api/notifications', {}, l.token)).notifications.filter(x => x.title.startsWith(titel));
  f.open = async (pw, pad, sleutel, token) => {
    browser = browser || await h.startBrowser(pw);
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await c.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
    const page = await c.newPage(), fouten = h.letOpFouten(page, []);
    await page.goto(f.srv.base + pad, { waitUntil: 'domcontentloaded' });
    return { page, klaar: async () => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391, pad + ' past op 390');
      assert.deepEqual(fouten, []); await c.close(); } };
  };
  try {
    f.land = await h.kantoorAlsPersoon(f.srv.base);
    f.stad = (await f.o('stad/maak', { naam: 'Zwolle' })).stad.id;
    await f.o('stad/status', { id: f.stad, status: 'actief' });
    for (const vlag of vlaggen) await f.o('stad/module', { id: f.stad, vlag, aan: true });
    f.coord = await f.lid('Coordinator Zwolle');
    await f.ok('/api/account/koppel', await h.kantoorKoppelBody(f.srv.base, f.coord.token), f.coord.token);
    f.coord.kantoor = (await f.ok('/api/account/start', { rol: 'kantoor' }, f.coord.token)).token;
    f.coord.key = (await f.o('ik', {}, f.coord.kantoor)).key;
    await f.o('zetel', { stad: f.stad, key: f.coord.key, naam: 'Coordinator', rol });
    return f;
  } catch (e) { await f.klaar(); throw e; }
};
