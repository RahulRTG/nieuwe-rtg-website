/* TWEE NIEUWE BEDIENINGEN IN EEN ECHTE BROWSER: de meldingen van leden op de Ledenbalie
   (public/apps/kantoren-moderatie.js) en "Ik ben weer beter" op de personeels-PDA.

   De kern van beide is elders getoetst (moderatie.test.js, festival-verzuim.test.js). Dit bewijst
   dat een mens er ook bij kan: een functie zonder werkende knop was precies het gat.

   ZAKT OP: haal in kantoren.html de regel RTGModeratie(...).laad weg, of in personeel-14.js de
   luisteraar op beterBtn. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, letOpFouten, kantoorAlsPersoon, browserOpties, geenBrowser, laadPlaywright } = require('./helper');
const { haalSessies } = require('../scripts/lib/proefsessies');
const pw = laadPlaywright();

test('een medewerker zet een gemeld bericht terug, en meldt zich weer beter', { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gatendicht-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-GAT-1' } });
  let browser;
  const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  let teller = 0;
  const lid = async () => {
    const u = String(Date.now()).slice(-7) + (teller++);
    const r = await post('/api/auth/register', { name: 'Lid ' + u, email: 'g' + u + '@x.nl', phone: '06' + u, password: 'geheim123', geboortedatum: '1990-01-01', pasApp: 'rtg' });
    assert.ok(r.body.token, JSON.stringify(r.body));
    return r.body.token;
  };
  const open = async (opslag, pad) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript((o) => { try { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); } catch (e) {} }, { rtg_cookieinfo_v1: '1', ...opslag });
    const page = await ctx.newPage(), fouten = [];
    letOpFouten(page, fouten);
    await page.goto(srv.base + pad, { waitUntil: 'domcontentloaded' });
    return { page, fouten };
  };
  const beeld = async (page, naam) => { if (process.env.RTG_BEELD) await page.screenshot({ path: path.join(process.env.RTG_BEELD, naam) }); };

  try {
    const schrijver = await lid();
    const pulse = await post('/api/member/pulse/post', { tekst: 'Zonsopgang boven het meer' }, schrijver);
    const pid = pulse.body.post && pulse.body.post.id;
    assert.ok(pid, JSON.stringify(pulse.body).slice(0, 300));
    const zien = async () => (await post('/api/member/pulse/feed', { soort: 'ontdek' }, await lid())).body.feed.some(x => x.id === pid);
    assert.equal(await zien(), true, 'vooraf ziet een ander lid het bericht');
    for (let i = 0; i < 3; i++) assert.equal((await post('/api/member/pulse/meld', { id: pid, reden: 'spam' }, await lid())).status, 200);
    assert.equal(await zien(), false, 'na drie meldingen is het bericht verborgen');

    browser = await pw.chromium.launch(browserOpties());
    const kantoor = await kantoorAlsPersoon(srv.base);
    const k = await open({ rtg_office_token: kantoor }, '/apps/kantoren.html?kamer=balie');
    const veld = k.page.locator('#balModeratie input[aria-label="Reden van uw besluit"]');
    await veld.waitFor({ state: 'visible', timeout: 20000 });
    assert.match(await k.page.locator('#balModeratie').innerText(), /Zonsopgang boven het meer[\s\S]*spam/);
    await veld.scrollIntoViewIfNeeded();
    await beeld(k.page, 'moderatie.png');
    const breedte = await k.page.evaluate(() => { const r = document.querySelector('#balModeratie').getBoundingClientRect(); return [Math.round(r.right), innerWidth]; });
    assert.ok(breedte[0] <= breedte[1], 'past op een telefoon: ' + breedte);
    await veld.fill('Gewone foto, niets mis mee.');
    await k.page.locator('#balModeratie button', { hasText: 'Terugzetten' }).click();
    await k.page.locator('#balModeratie', { hasText: 'geen meldingen van leden open' }).waitFor({ timeout: 10000 });
    assert.equal(await zien(), true, 'het bericht staat er weer voor iedereen');
    assert.deepEqual(k.fouten, []);

    const pda = (await haalSessies(srv.base, ['personeel'])).sessies.personeel.waarde;
    const m = await open({ rtg_pda_token: pda, rtg_pda_code: 'TRANSIT' }, '/apps/personeel.html');
    const ziek = m.page.locator('#ziekBtn');
    await ziek.waitFor({ state: 'attached', timeout: 20000 });
    /* Rechtstreeks op de knop in de pagina: de Team Room ligt als voorzijde over deze laag en de kaart
       klapt na elke hertekening dicht. Of de knop er is en doet wat hij zegt, staat daar los van. */
    await m.page.evaluate(() => window.RTGTeamRoomBrug.open('hulp'));
    const tik = async (id, tekst) => {
      await m.page.locator('#' + id, tekst ? { hasText: tekst } : {}).waitFor({ state: 'attached', timeout: 15000 });
      await m.page.evaluate((x) => document.getElementById(x).click(), id);
    };
    await tik('ziekBtn');                                   // de eerste tik vraagt om bevestiging
    await tik('ziekBtn', /nogmaals|again/i);
    await tik('beterBtn', /beter|better/i);
    await m.page.locator('#ziekBtn').waitFor({ state: 'attached', timeout: 15000 });
    const verlof = (await post('/api/staff/mine', {}, pda)).body.verlof;
    assert.deepEqual([verlof[0].soort, verlof[0].status, !!verlof[0].tot], ['ziek', 'hersteld', true]);
    assert.deepEqual(m.fouten, []);
  } finally {
    if (browser) await browser.close().catch(() => {});
    stop(srv.child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* opruimen mag falen */ }
  }
});
