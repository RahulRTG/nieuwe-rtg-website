/* Werkelijke knoppen, download en bestandskeuze van Mijn sessies. Een herstel-
   bestand herstelt alleen de naamsleutel, nooit sessies of naamtoestemmingen. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const { startServer, stop, browserOpties, geenBrowser } = require('./helper');
const pw = require('./browser').laadBrowser();

test('sessiescherm: downloaden, verkeerde code weigeren en herstellen op een nieuw toestel',
  { skip: geenBrowser(pw), timeout: 90000 }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-naamherstel-scherm-'));
    let srv, browser;
    try {
      srv = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '' } });
      const email = randomUUID() + '@test.nl', password = 'geheim12345';
      const post = async (pad, body, token) => {
        const r = await fetch(srv.base + '/api' + pad, { method: 'POST', headers: {
          'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
        }, body: JSON.stringify(body || {}) });
        return { status: r.status, body: await r.json() };
      };
      const reg = await post('/auth/register', { name: 'Herstellid', email, password,
        phone: '0612345678', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
      assert.equal(reg.status, 200); assert.ok(reg.body.token);
      browser = await pw.chromium.launch(browserOpties());
      const verzoeken = [];
      async function scherm(token) {
        const ctx = await browser.newContext({ acceptDownloads: true });
        await ctx.addInitScript(t => {
          localStorage.setItem('rtg_member_token', t);
          localStorage.setItem('rtg_lang', 'nl');
          localStorage.setItem('rtg_cookieinfo_v1', '1');
        }, token);
        const p = await ctx.newPage();
        p.on('request', r => { if (r.method() === 'POST') verzoeken.push(r.postData() || ''); });
        await p.goto(srv.base + '/apps/mijn-sessies.html');
        await p.locator('article.sessie.hier').waitFor();
        return p;
      }
      const a = await scherm(reg.body.token);
      let code;
      const dialoog = async d => {
        if (d.message().startsWith('Hoe wilt')) await d.accept('Oorspronkelijk toestel');
        else { code = d.defaultValue(); await d.accept(code); }
      };
      a.on('dialog', dialoog);
      const download = a.waitForEvent('download');
      const binding = a.waitForResponse(r => r.url().endsWith('/api/mijn/toestel/bind'));
      await a.getByRole('button', { name: 'Bevestig dit toestel', exact: true }).click();
      const bestand = await download, eerste = await binding;
      assert.equal(eerste.status(), 200); assert.equal((await eerste.json()).ok, true);
      assert.match(code, /^[A-Za-z0-9_-]{43}$/);
      const backup = path.join(dir, 'herstel.json'); await bestand.saveAs(backup);
      assert.equal(bestand.suggestedFilename(), 'rtg-naamherstel.json');
      assert.equal(fs.readFileSync(backup, 'utf8').includes(code), false);
      const stand = await post('/mijn/sessies', {}, reg.body.token), scope = stand.body.naamScope;
      const publieke = await a.evaluate(async key => (await RTGToestel.naamSleutel(key)).publieke, scope);
      const login = await post('/auth/login', { email, password, pasApp: 'rtg' });
      assert.equal(login.status, 200); assert.notEqual(login.body.token, reg.body.token);
      const b = await scherm(login.body.token);
      async function openMet(p, herstelcode) {
        const keuze = p.waitForEvent('filechooser');
        p.once('dialog', d => d.accept(herstelcode));
        await p.getByRole('button', { name: 'Naamherstelbestand openen', exact: true }).click();
        await (await keuze).setFiles(backup);
      }
      await openMet(b, 'A'.repeat(43));
      await b.waitForFunction(() => document.querySelector('#melding').textContent.startsWith('Naamherstel niet uitgevoerd'));
      assert.equal(await b.evaluate(key => RTGToestel.naamSleutel(key), scope), null);
      await openMet(b, code);
      await b.waitForFunction(() => document.querySelector('#melding').textContent.startsWith('Naamherstel gelukt'));
      assert.deepEqual(await b.evaluate(async key => (await RTGToestel.naamSleutel(key)).publieke, scope), publieke);
      const ongebonden = (await post('/mijn/sessies', {}, login.body.token)).body;
      assert.equal(ongebonden.sessies.find(s => s.sid === ongebonden.huidige).stand.toestel.aanwezig, false);
      // Pas de aparte bevestigingshandeling bindt de nieuwe sessie.
      b.once('dialog', d => d.accept('Hersteld toestel'));
      const nieuw = b.waitForResponse(r => r.url().endsWith('/api/mijn/toestel/bind'));
      await b.getByRole('button', { name: 'Bevestig dit toestel', exact: true }).click();
      assert.equal((await nieuw).status(), 200);
      const gebonden = (await post('/mijn/sessies', {}, login.body.token)).body;
      assert.equal(gebonden.sessies.find(s => s.sid === gebonden.huidige).stand.toestel.aanwezig, true);
      const privaat = await b.evaluate(async key => {
        const k = await RTGToestel.naamSleutel(key);
        return { exporteerbaar: k.privateKey.extractable, code: k.herstelcode || null };
      }, scope);
      assert.deepEqual(privaat, { exporteerbaar: false, code: null });
      assert.equal(verzoeken.some(s => s.includes(code)), false, 'herstelcode verlaat de browser niet');
      // Een open tabblad mag na accountwissel niet met zijn oude token binden.
      const ander = await post('/auth/register', { name: 'Ander lid', email: randomUUID() + '@test.nl', password,
        phone: '0612345679', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
      assert.ok(ander.body.token);
      const vers = await post('/auth/login', { email, password, pasApp: 'rtg' });
      const c = await scherm(vers.body.token);
      const acties = [];
      c.on('request', r => { if (/\/api\/mijn\/toestel\//.test(r.url())) acties.push(r.url()); });
      await c.evaluate(t => localStorage.setItem('rtg_member_token', t), ander.body.token);
      c.on('dialog', d => d.message().startsWith('Hoe wilt') ? d.accept('Verkeerd account') : d.dismiss());
      await c.getByRole('button', { name: 'Bevestig dit toestel', exact: true }).click();
      // De melding is gewone zichtbare tekst op de pagina; zonder tekst heeft zij geen hoogte.
      await c.locator('#melding', { hasText: /\S/ }).waitFor({ state: 'visible', timeout: 5000 });
      assert.deepEqual(acties, [], 'accountwissel stopt vóór een oude token of sleutel wordt gebruikt');
      assert.match(await c.locator('#melding').innerText(), /andere sessie/);
      const d = await scherm(ander.body.token);
      await openMet(d, code);
      await d.waitForFunction(() => document.querySelector('#melding').textContent.startsWith('Naamherstel niet uitgevoerd'));
      const andereScope = (await post('/mijn/sessies', {}, ander.body.token)).body.naamScope;
      assert.equal(await d.evaluate(key => RTGToestel.naamSleutel(key), andereScope), null,
        'een herstelbestand van het andere account wordt niet opgeslagen');

      a.off('dialog', dialoog);
    } finally {
      if (browser) await browser.close();
      if (srv) await stop(srv);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
