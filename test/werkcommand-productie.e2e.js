'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard } = require('./helper');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'Werk OS-productiepoort vereist PostgreSQL');
const APP = 'https://rtg.voorbeeld.test';

// Volledige productieserver op PostgreSQL. Het account wordt via de echte
// API ingericht, niet via databasefixtures. Dit is geen kwalificatie van
// mailbezorging of echte TLS.
test('productie zonder Werk OS-vrijgave: de drie deuren en de commandobalk zijn dicht',
  { skip, timeout: 180000 }, async t => {
    const iso = await require('./lib/living-world-pg-database')(url);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-workcommand-productie-'));
    // Alleen configuratiefixtures: deze proef verstuurt geen media en bewijst
    // geen externe auditverankering. De privésleutel gaat niet naar de app.
    const pub = path.join(tmp, 'anker.pub');
    fs.writeFileSync(pub, require('node:crypto').generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }));
    const ankers = ['anker-a', 'anker-b'].map(n => path.join(tmp, n));
    ankers.forEach(p => fs.mkdirSync(p));
    let child;
    t.after(async () => {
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
    /* Werk OS is in productie dicht tot zijn eigen vrijgave (MARKETING.md par.
       6.8, besluit van 21 december 2026). Deze proef bewijst dat op een echte
       productieserver met PostgreSQL: alle drie de deuren en de Werk OS-kant
       van de commandobalk weigeren, ook voor een ingelogd account. Het eerdere
       scenario (passkey, bevestigen, verloren antwoord, hervatten zonder
       duplicaat) kan pas weer in productie draaien na een echte vrijgave; tot
       dan dragen experience-workos-http.pg.test.js en werkcommand-broker.test.js
       dat bewijs buiten productie, en staat dit scenario in de git-historie. */
    for (const pad of ['/api/bedrijf/werkruimte/maak', '/api/bedrijf/start', '/api/bedrijf/taken',
      '/api/bedrijf/ondernemen/factuur/maak', '/api/werk-gast/beeld', '/api/werk-leverancier/beeld']) {
      const r = await api(pad, { naam: 'Browserproef', idem: 'browser-workspace-001' }, token);
      assert.equal(r.status, 503, pad + ' ' + JSON.stringify(r.body));
      assert.equal(r.body.code, 'functie-niet-beschikbaar', pad);
    }
    // Een veilige uitgang blijft bereikbaar: de poort houdt niemand vast.
    const intrek = await api('/api/bedrijf/sleutel/intrek', {}, token);
    assert.notEqual(intrek.body.code, 'functie-niet-beschikbaar', 'sleutel intrekken blijft mogelijk');
    // De commandobalk voert geen Werk OS-opdracht uit buiten de poort om.
    const opdracht = await api('/api/experience/intent/execute', { intent: 'workos.command.execute',
      werkruimte: 'W-onbekend', idem: 'werkproef-0001' }, token);
    assert.notEqual(opdracht.status, 200, JSON.stringify(opdracht.body));
    assert.notEqual(opdracht.body.ok, true);
  });
