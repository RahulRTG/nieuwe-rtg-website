/* Twee echte Chromium-profielen, werkelijke server en dezelfde UI-module als
   de contactenlijst. Geen mockencryptie of nagebouwde serverautorisatie. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, browserOpties, geenBrowser } = require('./helper');
const { laadBrowser } = require('./browser');
const pw = laadBrowser();
test('browser: contact deelt E2E, herstel bewaart geen code en intrekking blijft gesloten',
  { skip: geenBrowser(pw), timeout: 90000 }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-naam-browser-'));
    let srv, browser;
    try {
      srv = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '', RTG_BEZITSBEWIJS: 'schaduw' } });
      browser = await pw.chromium.launch(browserOpties());
      const uitgaand = [];
      async function pagina() {
        const ctx = await browser.newContext(), p = await ctx.newPage();
        p.on('request', r => { if (r.method() === 'POST') uitgaand.push(r.postData() || ''); });
        await p.goto(srv.base + '/site/404.html');
        for (const script of ['toestelsleutel', 'naamdeling', 'naamdeling-ui']) await p.addScriptTag({ url: '/shared/' + script + '.js' });
        await p.evaluate(() => {
          window.meldingen = [];
          window.apiNaamTest = async (pad, body = {}) => {
            const r = await fetch('/api' + pad, { method: 'POST', headers: {
              'Content-Type': 'application/json', Authorization: 'Bearer ' + window.tokenNaamTest
            }, body: JSON.stringify(body) });
            const d = await r.json(); if (!r.ok) throw new Error(d.error || String(r.status)); return d;
          };
          window.bindNaamTest = async () => {
            const sessie = await apiNaamTest('/mijn/sessies');
            const k = await RTGToestel.naamSleutel(sessie.naamScope, () => RTGNaamdeling.maak(sessie.naamScope));
            window.paarNaamTest = k;
            const u = await apiNaamTest('/mijn/toestel/uitdaging');
            const b = await RTGToestel.bewijs(u.nonce, k.publieke);
            await apiNaamTest('/mijn/toestel/bind', { ...b, naam: 'Browserproef' });
            return { key: sessie.naamScope, herstel: k.herstel, herstelcode: k.herstelcode, publieke: k.publieke };
          };
          window.toonNaamTest = async ander => {
            document.body.textContent = '';
            const root = document.createElement('main'), rij = document.createElement('div'), b = document.createElement('b');
            b.dataset.dm = ander; b.textContent = 'Codenaam'; rij.append(b); root.append(rij); document.body.append(root);
            const token = window.tokenNaamTest;
            await RTGNaamUI.toon(root, [{ key: ander, codename: 'Codenaam' }], apiNaamTest, tekst => meldingen.push(tekst), () => token === window.tokenNaamTest);
          };
        });
        return p;
      }
      async function nieuw(p) {
        return p.evaluate(async () => {
          const r = await apiNaamTest('/auth/register', { name: 'Browserlid', email: crypto.randomUUID() + '@test.nl',
            phone: '0612345678', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
          window.tokenNaamTest = r.token;
          return { ...await bindNaamTest(), token: r.token };
        });
      }
      const pa = await pagina(), pb = await pagina(), a = await nieuw(pa), b = await nieuw(pb);
      await pa.evaluate(key => apiNaamTest('/member/connect', { key }), b.key);
      await pb.evaluate(key => apiNaamTest('/member/connect/respond', { key, action: 'accept' }), a.key);
      // Zelfs een expliciete schaduwstand mag deze naamroute niet openen.
      const zonder = await fetch(srv.base + '/api/member/naam/delen/bereid', { method: 'POST',
        headers: { Authorization: 'Bearer ' + a.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ naar: b.key }) });
      assert.equal(zonder.status, 401);
      await pa.evaluate(key => toonNaamTest(key), b.key);
      pa.once('dialog', d => d.accept('Uitsluitend op toestellen'));
      await pa.getByRole('button', { name: 'Deel mijn naam', exact: true }).click();
      await pa.waitForFunction(() => meldingen.some(x => x.startsWith('Naam versleuteld gedeeld')));
      await pb.evaluate(key => toonNaamTest(key), a.key);
      assert.match(await pb.locator('main').innerText(), /Uitsluitend op toestellen/);
      assert.equal(uitgaand.some(x => x.includes('Uitsluitend op toestellen')), false, 'geen leesbare naam over HTTP');
      const opgeslagen = await pb.evaluate(async () => {
        const sessie = await apiNaamTest('/mijn/sessies'), k = await RTGToestel.naamSleutel(sessie.naamScope);
        let exporteerbaar = true;
        try { await crypto.subtle.exportKey('jwk', k.privateKey); } catch (_) { exporteerbaar = false; }
        return { herstelcode: k.herstelcode || null, exporteerbaar, herstel: k.herstel };
      });
      assert.equal(opgeslagen.herstelcode, null); assert.equal(opgeslagen.exporteerbaar, false);
      assert.equal(JSON.stringify(opgeslagen).includes(b.herstelcode), false);
      const accountWissel = await pb.evaluate(async key => {
        const origineel = RTGNaamdeling.ontsleutel, token = window.tokenNaamTest;
        RTGNaamdeling.ontsleutel = async (...args) => { const naam = await origineel(...args); window.tokenNaamTest = 'andere-sessie'; return naam; };
        try { await toonNaamTest(key); return document.querySelectorAll('[data-naam-prive]').length; }
        finally { RTGNaamdeling.ontsleutel = origineel; window.tokenNaamTest = token; }
      }, a.key);
      assert.equal(accountWissel, 0, 'geen oude naam in een ondertussen gewijzigde accountcontext');
      const abort = await pb.evaluate(async () => {
        const origineel = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (...args) {
          const r = origineel.apply(this, args); r.addEventListener('success', () => this.transaction.abort()); return r;
        };
        let geweigerd = false;
        try { await RTGToestel.naamSleutel('ander-account', () => RTGNaamdeling.maak('ander-account')); }
        catch (_) { geweigerd = true; }
        finally { IDBObjectStore.prototype.put = origineel; }
        return geweigerd && await RTGToestel.naamSleutel('ander-account') === null;
      });
      assert.equal(abort, true, 'geen naamsleutel na afgebroken opslagcommit');
      const pc = await pagina();
      const hersteld = await pc.evaluate(async b => {
        window.tokenNaamTest = b.token;
        const k = await RTGNaamdeling.openHerstel(b.key, b.herstel, b.herstelcode);
        const s = await RTGToestel.naamSleutel(b.key, () => k);
        let verkeerdeCode = false;
        try { await RTGNaamdeling.openHerstel(b.key, b.herstel, 'A'.repeat(43)); } catch (_) { verkeerdeCode = true; }
        return { publieke: s.publieke, verkeerdeCode };
      }, b);
      assert.deepEqual(hersteld.publieke, b.publieke); assert.equal(hersteld.verkeerdeCode, true);
      // Herstel heeft geen binding of servertoestemming geschapen.
      const rij = await pa.evaluate(async () => (await apiNaamTest('/toestemming')).toestemmingen.find(x => x.laag === 'sociale-naam'));
      assert.ok(rij);
      await pa.evaluate(token => localStorage.setItem('rtg_member_token', token), a.token);
      await pa.goto(srv.base + '/apps/mijn-relaties.html#soort');
      const knop = '[data-intrek="sociale-naam|' + rij.id + '"]';
      await pa.locator(knop).waitFor();
      /* Eerst uitgeladen: een antwoord dat na de wissel binnenkomt wist het scherm al
         voor de klik, en dan is er geen oude knop meer om te bedienen. */
      await pa.waitForLoadState('networkidle');
      const oudeActies = [];
      const luister = r => { if (r.url().endsWith('/api/toestemming/intrek')) oudeActies.push(r.url()); };
      pa.on('request', luister);
      await pa.evaluate(t => localStorage.setItem('rtg_member_token', t), b.token);
      await pa.locator(knop).click();
      await pa.waitForFunction(() => document.getElementById('melding').textContent.length > 0);
      assert.deepEqual(oudeActies, [], 'accountwissel stopt de oude intrekknop voor HTTP');
      assert.match(await pa.locator('#melding').innerText(), /andere sessie/);
      assert.equal(await pa.locator('[data-intrek]').count(), 0);
      pa.off('request', luister);
      await pa.evaluate(t => localStorage.setItem('rtg_member_token', t), a.token);
      await pa.reload();
      const antwoord = pa.waitForResponse(r => r.url().endsWith('/api/toestemming/intrek') && r.request().method() === 'POST');
      await pa.locator('[data-intrek="sociale-naam|' + rij.id + '"]').click();
      assert.equal((await antwoord).status(), 200);
      await pa.waitForFunction(() => document.getElementById('melding').textContent === 'Ingetrokken.');
      await pb.evaluate(key => toonNaamTest(key), a.key);
      assert.doesNotMatch(await pb.locator('main').innerText(), /Uitsluitend op toestellen/);
      assert.deepEqual(await pb.evaluate(async () => (await apiNaamTest('/member/naam/delen/lees')).namen), []);
      // De herstelde sleutel kan een lokaal bewaarde oude envelope openen;
      // intrekking en toegang tot de server worden daarmee niet hersteld.
      const andere = await pb.evaluate(async () => RTGToestel.naamSleutel('ander-account'));
      assert.equal(andere, null);
    } finally { if (browser) await browser.close(); if (srv) await stop(srv); fs.rmSync(dir, { recursive: true, force: true }); }
  });
