/* Kwalificatie met echte server, browser, documentopslag en eSpeak NG.
   Vereist de klassieke motor op PATH (of RTG_ESPEAK_NG_BIN). Geen nep-audio. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
test('modelvrije proeven: budget, brief bewaren/heropenen, hoorbare WAV en leesrechten',
  { skip: geenBrowser(pw), timeout: 120000 }, async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-modelvrije-browser-'));
    const srv = await startServer({ env: { RTG_DATA_DIR: dataDir, RTG_AI_UIT: '1', SMTP_URL: '',
      ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', LOCAL_AI_URL: '', LOCAL_AI_BASE_URL: '' } });
    let browser;
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + pad, { method: 'POST', headers: {
        'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
      }, body: JSON.stringify(body || {}) });
      return { status: r.status, body: await r.json() };
    };
    async function registreer(nr) {
      const u = String(Date.now()).slice(-8) + nr;
      const r = await api('/api/auth/register', { name: 'Proeflid', email: 'mv' + u + '@example.test',
        phone: '061234567' + nr, password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
      assert.equal(r.status, 200); assert.ok(r.body.token);
      if (nr === 1) {
        assert.equal((await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Geen betaald recht' }, r.body.token)).status,403);
      }
      require('./helper').maakBetaaldRtgTestaccount(dataDir, 'mv' + u + '@example.test');
      return r.body.token;
    }
    try {
      const token = await registreer(1), ander = await registreer(2);
      const a = await api('/api/reisbureau/advies', { wens: 'zon', voorwaarden: { personen: 2, budget: 0.01 } }, token);
      assert.equal(a.status, 200); assert.equal(a.body.reis, null); assert.equal(a.body.geboekt, false);
      const gemaakt = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Modelvrije brief' }, token);
      assert.equal(gemaakt.status, 200); const id = gemaakt.body.id;
      browser = await pw.chromium.launch(browserOpties(pw));
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      await ctx.addInitScript(t => {
        localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
        window.__modelSpraak = 0;
        window.speechSynthesis.speak = () => { window.__modelSpraak++; throw new Error('Geen browserspraak'); };
      }, token);
      const page = await ctx.newPage();
      const fouten = []; letOpFouten(page, fouten);
      await page.goto(srv.base + '/apps/reisbureau.html', { waitUntil: 'networkidle' });
      await page.locator('#adviesPersonen').fill('3');
      await page.locator('#adviesBudget').fill('0.01');
      const adviesAntwoord = page.waitForResponse(r => r.url().endsWith('/api/reisbureau/advies') && r.request().method() === 'POST');
      await page.locator('#adviesGo').click();
      const antwoordLaagBudget = await adviesAntwoord;
      assert.equal(antwoordLaagBudget.status(), 200);
      const laagBudget = await antwoordLaagBudget.json();
      assert.equal(laagBudget.reis, null); assert.equal(laagBudget.geboekt, false);
      assert.match(laagBudget.reden, /Geen reis.*catalogusvoorwaarden/);
      assert.ok(laagBudget.nietGetoetst.includes('beschikbaarheid'));
      await page.waitForFunction(reden => document.getElementById('adviesUit').textContent.includes(reden), laagBudget.reden);
      assert.equal(await page.locator('#adviesOpen').count(), 0);
      await page.locator('#adviesBudget').fill('10000000');
      await page.locator('#adviesGo').click();
      await page.locator('#adviesOpen').click();
      assert.equal(await page.locator('#rAantal').textContent(), '3', 'reizigers gaan mee naar de aanvraagcontrole');
      assert.equal((await api('/api/reisbureau/mijn', {}, token)).body.aanvragen.length, 0, 'advies boekt niets');
      await page.goto(srv.base + '/apps/office.html', { waitUntil: 'networkidle' });
      await page.evaluate(id => window.RTGOffice.openen(id), id);
      await page.evaluate(() => window.RTGDocs.diep());
      await page.locator('#officeMeer > summary').click();
      await page.locator('#regelHulpBtn').click();
      await page.locator('#aiOpdracht').selectOption('brief');
      for (const [veld, tekst] of Object.entries({ briefOntvanger: 'Team Reizen', briefOnderwerp: 'Onze reis',
        briefFeiten: 'Wij reizen met twee personen.', briefVervolg: 'Wilt u de beschikbaarheid controleren?', briefAfzender: 'Proeflid' }))
        await page.locator('#' + veld).fill(tekst);
      await page.locator('#aiVraagBtn').click();
      await page.waitForFunction(() => document.getElementById('aiUit').value.startsWith('Betreft:'));
      assert.match(await page.locator('#aiHerkomst').textContent(), /niet onafhankelijk gecontroleerd/);
      await page.locator('#aiToepas').click();
      await page.waitForFunction(() => document.getElementById('tekst').textContent.includes('Wij reizen met twee personen.'));
      // Voorlezen bewaart eerst de werkelijke editorinhoud, via dezelfde autosave.
      await page.locator('#officeMeer > summary').click();
      await page.locator('#regelHulpBtn').click();
      await page.locator('#aiOpdracht').selectOption('voorlezen');
      const antwoord = page.waitForResponse(r => r.url().endsWith('/api/kantoorpakket/ai') &&
        r.request().postDataJSON().opdracht === 'voorlezen');
      await page.locator('#aiVraagBtn').click();
      const wav = await (await antwoord).json();
      assert.equal(wav.bron, 'espeak-ng-formant');
      await page.waitForFunction(() => document.getElementById('regelAudio').readyState >= 2);
      const audio = await page.evaluate(async b64 => {
        const ctx = new AudioContext();
        const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        const buf = await ctx.decodeAudioData(bytes.buffer);
        const signaal = buf.getChannelData(0);
        const piek = signaal.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
        const uit = { duur: buf.duration, piek }; await ctx.close(); return uit;
      }, wav.audio);
      assert.ok(audio.duur > 1); assert.ok(audio.piek > 0.01, 'echte spraakgolf, geen stil bestand');
      const bewaard = await api('/api/kantoorpakket/open', { id }, token);
      assert.match(bewaard.body.inhoud.tekst, /Wilt u de beschikbaarheid controleren/);
      await page.reload({ waitUntil: 'networkidle' });
      await page.evaluate(id => window.RTGOffice.openen(id), id);
      assert.match(await page.locator('#tekst').textContent(), /Wij reizen met twee personen/);
      assert.equal(await page.evaluate(() => window.__modelSpraak), 0);
      assert.equal((await api('/api/kantoorpakket/ai', { id, opdracht: 'voorlezen' }, ander)).status, 403);
      const st = await api('/api/state', {}, ander);
      assert.equal((await api('/api/kantoorpakket/deel', { id, codenaam: st.body.state.user.codename, rechten: 'lezen' }, token)).status, 200);
      const lezen = await api('/api/kantoorpakket/ai', { id, opdracht: 'voorlezen' }, ander);
      assert.equal(lezen.status, 200); assert.equal(lezen.body.bron, 'espeak-ng-formant');
      assert.equal((await api('/api/kantoorpakket/ai', { id, opdracht: 'brief', vraag: {} }, ander)).status, 403);
      assert.equal((await api('/api/kantoorpakket/beheer', { id, classificatie: 'strikt' }, token)).status, 409,
        'eerst de deling intrekken, niet de classificatiegrens omzeilen');
      assert.equal((await api('/api/kantoorpakket/deel', { id, codenaam: st.body.state.user.codename, aan: false }, token)).status, 200);
      assert.equal((await api('/api/kantoorpakket/beheer', { id, classificatie: 'strikt' }, token)).status, 200);
      assert.equal((await api('/api/kantoorpakket/ai', { id, opdracht: 'voorlezen' }, ander)).status, 403);
      const strikt = await api('/api/kantoorpakket/ai', { id, opdracht: 'voorlezen' }, token);
      assert.equal(strikt.status, 200); assert.equal(strikt.body.classificatie, 'strikt');
      const lang = 'Dit is een langere tekst zonder model. '.repeat(45);
      assert.equal((await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst: lang } }, token)).status, 200);
      const eerste = await api('/api/kantoorpakket/ai', { id, opdracht: 'voorlezen', vraag: { start: 0 } }, token);
      assert.ok(eerste.body.volgende > 0);
      const tweede = await api('/api/kantoorpakket/ai', { id, opdracht: 'voorlezen', vraag: { start: eerste.body.volgende } }, token);
      assert.equal(tweede.body.volgende, null);
      assert.equal(eerste.body.transcript.replace(/^Classificatie: Strikt\. /, '') +
        tweede.body.transcript.replace(/^Classificatie: Strikt\. /, ''), lang, 'geen tekst verloren tussen delen');
      assert.equal((await api('/api/kantoorpakket/ai', { id, opdracht: 'voorlezen', vraag: { start: -1 } }, token)).status, 400);
      assert.equal((await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst: '<p>Hallo!</p><p>Bedankt!</p>' } }, token)).status, 200);
      await page.reload({ waitUntil: 'networkidle' });
      await page.evaluate(id => window.RTGOffice.openen(id), id);
      await page.evaluate(() => window.RTGDocs.diep());
      await page.locator('#officeMeer > summary').click();
      await page.locator('#regelHulpBtn').click();
      await page.locator('#aiOpdracht').selectOption('vaste-vertaling');
      assert.match(await page.locator('#aiHerkomst').textContent(), /Onbekende tekst wordt niet vertaald/);
      await page.locator('#aiVraagBtn').click();
      await page.waitForFunction(() => document.getElementById('aiUit').value === 'Hello!\nThanks!');
      assert.equal((await api('/api/kantoorpakket/open', { id }, token)).body.inhoud.tekst,
        '<p>Hallo!</p><p>Bedankt!</p>', 'het vertaalvoorstel schrijft niet stil');
      await page.locator('#aiToepas').click();
      // Voorlezen bewaart via de bestaande route, zonder een aparte testmutatie.
      await page.locator('#officeMeer > summary').click();
      await page.locator('#regelHulpBtn').click();
      await page.locator('#aiOpdracht').selectOption('voorlezen');
      const opgeslagen = page.waitForResponse(r => r.url().endsWith('/api/kantoorpakket/ai') &&
        r.request().postDataJSON().opdracht === 'voorlezen');
      await page.locator('#aiVraagBtn').click();
      await opgeslagen;
      await page.reload({ waitUntil: 'networkidle' });
      await page.evaluate(id => window.RTGOffice.openen(id), id);
      assert.match(await page.locator('#tekst').textContent(), /Hello!Thanks!/);
      assert.deepEqual(fouten, []);
      await ctx.close();
    } finally { if (browser) await browser.close(); await stop(srv.child); fs.rmSync(dataDir,{recursive:true,force:true}); }
  });
