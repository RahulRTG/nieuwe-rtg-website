'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { letOpFouten,startServer, stopHard, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright(), url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = geenBrowser(pw) || require('./infra').vereist('pg', !!url, 'Productiecommandobalk vereist PostgreSQL');
const APP = 'https://rtg.voorbeeld.test';

// Volledige productieserver en bestaande pagina. Accountregistratie en eerste
// werkruimte worden via echte API's ingericht, niet via databasefixtures.
// De proxy geeft HTTPS aan zoals in de bestaande passkey-browserproeven.
// Passkeyregistratie en -inlog lopen daarna via de echte schermen. Dit is
// geen kwalificatie van een fysiek toestel, mailbezorging of echte TLS.
test('productiecommandobalk bevestigt en hervat een werkelijk gecommitteerde opdracht zonder duplicaat',
  { skip, timeout: 180000 }, async t => {
    const iso = await require('./lib/living-world-pg-database')(url);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-workcommand-productie-'));
    // Alleen configuratiefixtures: deze proef verstuurt geen media en bewijst
    // geen externe auditverankering. De privésleutel gaat niet naar de app.
    const pub = path.join(tmp, 'anker.pub');
    fs.writeFileSync(pub, require('node:crypto').generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }));
    const ankers = ['anker-a', 'anker-b'].map(n => path.join(tmp, n));
    ankers.forEach(p => fs.mkdirSync(p));
    let child, browser, sluit = false;
    const proxyFouten = [], uitvoeringen = [], serverFouten = [];
    t.after(async () => {
      sluit = true;
      if (browser) await browser.close();
      if (child) await stopHard(child);
      await iso.close();
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    });
    const env = {
      NODE_ENV: 'production', RTG_DEMO: '0', RTG_DATA_DIR: tmp, DATABASE_URL: iso.url,
      STUN_PUBLIC_HOST: 'stun.rahultravelgroup.com', STUN_URL: 'stun:stun.rahultravelgroup.com:3478',
      TURN_URL: 'turns:turn.rahultravelgroup.com:5349', TURN_SECRET: 'T9!relay-A7#tijdelijk-B4$geheim-C8%2026',
      APP_URL: APP + '/', SMTP_URL: 'smtp://rtg:test@mail.voorbeeld.test:587',
      RTG_ANKERPOST_URL: 'https://anker.voorbeeld.test/', ERR_WEBHOOK_URL: 'https://alarm.voorbeeld.test/rtg',
      RTG_ENC_KEY: 'k'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64),
      RTG_OWNER_EMAIL: 'eigenaar@echtdomein.nl',
      OFFICE_CODE: 'GEHEIME-CODE-123', OFFICE_TOTP_SECRET: 'JBSWY3DPEHPK3PXP',
      RTG_MEDIA_BACKEND: 's3', RTG_MEDIA_S3_ENDPOINT: 'https://media.voorbeeld.test',
      RTG_MEDIA_S3_BUCKET: 'rtg-test', RTG_MEDIA_S3_KEY: 'test-key', RTG_MEDIA_S3_SECRET: 'test-secret',
      RTG_AUDIT_ANKER_PUBLIC_KEY_FILE: pub, RTG_AUDIT_ANKER_DIRS: ankers.join(','),
      RTG_ISOLATIE_AFDWINGEN: '1', RTG_BETALEN_UIT: '1', RTG_AI_UIT: '1', RTG_HERSTEL_SMS_UIT_BEWUST: '1'
    };
    const keuring = require('../server/config').valideer({ ...process.env, ...env });
    assert.deepEqual(keuring.fouten, [], 'productieconfiguratie');
    const srv = await startServer({ env });
    child = srv.child;
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + pad, { method: 'POST', headers: {
        'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
      return { status: r.status, body: await r.json() };
    };
    const registratie = await api('/api/auth/register', { name: 'Werkproef', email: 'werkproef@voorbeeld.test',
      phone: '0612345678', password: 'Geheim123!', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    const token = registratie.body.token;
    assert.ok(token, JSON.stringify(registratie.body));
    assert.equal(registratie.body.state.user.tier, 'guest', 'een medewerker hoeft geen betaalde persoonlijke pas te kopen');
    const nieuw = await api('/api/bedrijf/werkruimte/maak', { naam: 'Browserproef', idem: 'browser-workspace-001' }, token);
    assert.equal(nieuw.status, 200, JSON.stringify(nieuw.body));
    const werkruimte = nieuw.body.werkruimte;
    assert.ok(werkruimte); assert.equal(nieuw.body.beheerToken, undefined);

    browser = await pw.chromium.launch(browserOpties(pw));
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    let verlies = true, gecommitteerd;
    await c.route(APP + '/**', async route => {
      const req = route.request(), u = new URL(req.url());
      try {
        const response = await route.fetch({ url: srv.base + u.pathname + u.search, maxRedirects: 0,
          headers: { ...req.headers(), 'x-forwarded-proto': 'https' } });
        if (u.pathname.startsWith('/api/') && response.status() >= 500)
          serverFouten.push({ pad: u.pathname, status: response.status(), body: await response.text() });
        if (u.pathname === '/api/experience/intent/execute') {
          uitvoeringen.push(req.postDataJSON());
          if (verlies) {
            verlies = false;
            gecommitteerd = { status: response.status(), body: await response.json() };
            return await route.abort('failed'); // server klaar, alleen antwoord verloren
          }
        }
        await route.fulfill({ response });
      } catch (e) {
        if (sluit && /has been closed|context disposed|Target closed/i.test(String(e))) return;
        proxyFouten.push(u.pathname + ': ' + String(e));
        await route.abort('failed').catch(() => {});
      }
    });
    await c.addInitScript(() => {
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    });
    const p = await c.newPage();
    const fouten = []; letOpFouten(p, fouten);
    const werksessie = await require('./lib/werkcommand-passkey-browser')({ context: c, page: p, origin: APP, token });
    const gestart = p.waitForResponse(r => new URL(r.url()).pathname === '/api/bedrijf/start');
    await p.goto(APP + '/apps/werk.html?werkruimte=' + werkruimte, { waitUntil: 'domcontentloaded' });
    const start = await gestart, startBody = await start.json();
    assert.equal(start.status(), 200, JSON.stringify(startBody));
    assert.equal(startBody.commandTransport, 'experience');
    await p.locator('#wCommandos [data-werkcommando="taak.maak"]').click();
    await p.locator('#wkRahulInput').fill('maak taak Browsercontrole');
    await p.locator('#wkRahulSend').click();
    const bevestig = p.locator('#wkRahulContext button', { hasText: 'Voer uit' });
    await bevestig.waitFor({ state: 'visible' });
    assert.equal(uitvoeringen.length, 0, 'preview voert niet uit');
    await bevestig.click();
    const hervat = p.locator('#wkRahulContext button', { hasText: 'Controleer en hervat' });
    await hervat.waitFor({ state: 'visible' });
    assert.equal(gecommitteerd.status, 200, JSON.stringify(gecommitteerd.body));
    assert.equal(gecommitteerd.body.ok, true);
    const herstart = p.waitForResponse(r => new URL(r.url()).pathname === '/api/bedrijf/start');
    await p.reload({ waitUntil: 'domcontentloaded' });
    assert.equal((await herstart).status(), 200);
    await p.waitForFunction(() => document.getElementById('wkRahulContext').textContent.includes('De uitkomst is nog onbekend'));
    assert.equal(uitvoeringen.length, 1, 'herladen voert niets automatisch uit');
    assert.equal(await p.locator('.wk-rahul').isVisible(), false, 'herstel opent de balk niet vanzelf');
    await p.locator('#wCommandos [data-werkcommando="taak.maak"]').click();
    await hervat.waitFor({ state: 'visible' });
    const herhaald = p.waitForResponse(r => new URL(r.url()).pathname === '/api/experience/intent/execute');
    await hervat.click();
    const herhaalAntwoord = await herhaald, herhaalBody = await herhaalAntwoord.json();
    assert.equal(herhaalAntwoord.status(), 200, JSON.stringify(herhaalBody));
    assert.equal(herhaalBody.replay, true, JSON.stringify(herhaalBody));
    await p.waitForFunction(() => document.getElementById('wkRahulContext').textContent.includes('Eerder uitgevoerd:'));
    assert.equal(await p.evaluate(() => sessionStorage.getItem('rtg.work.command.v1')), null);
    assert.equal(uitvoeringen.length, 2);
    assert.deepEqual(uitvoeringen[1], uitvoeringen[0]);
    assert.equal(uitvoeringen[0].werkruimte, werkruimte);
    assert.equal(uitvoeringen[0].lidToken, undefined);
    const bewijs = await api('/api/experience/evidence', { werkruimte }, werksessie);
    assert.equal(bewijs.status, 200, JSON.stringify(bewijs.body));
    assert.equal(bewijs.body.evidence.length, 1);
    assert.equal(bewijs.body.evidence[0].id, gecommitteerd.body.evidence.id);
    const taken = await api('/api/bedrijf/taken', { werkruimte }, werksessie);
    assert.equal(taken.status, 200);
    assert.equal(taken.body.taken.filter(x => x.titel === 'Browsercontrole').length, 1);
    await require('./lib/werkregels-broker-browser')({ page: p, api, werkruimte, token: werksessie });
    const ingetrokken = await api('/api/bedrijf/lid/rollen', { werkruimte,
      lidId: gecommitteerd.body.actiebon.lidId, rollen: [], reden: 'Toets actuele herhaalautorisatie' }, werksessie);
    assert.equal(ingetrokken.status, 200, JSON.stringify(ingetrokken.body));
    const geweigerd = await api('/api/experience/intent/execute', uitvoeringen[0], werksessie);
    assert.equal(geweigerd.status, 403, 'eerder succes mag actuele rechtenintrekking niet overstemmen');
    assert.equal(geweigerd.body.actiebon, undefined);
    assert.deepEqual(fouten, []); assert.deepEqual(proxyFouten, []); assert.deepEqual(serverFouten, []);
  });
