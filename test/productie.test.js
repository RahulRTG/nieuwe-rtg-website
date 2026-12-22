/* Tests voor de productie-hardening: config-validatie, duurzame opslag,
   betaal-naad (idempotentie + webhook-verificatie) en de logger.
   Draai: node --test test/productie.test.js
   NB: STRIPE_WEBHOOK_SECRET wordt hier gezet vóór het laden van betaal.js,
   omdat die de secret bij het inladen leest. */
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'test-webhook-secret';
process.env.NODE_ENV = 'test';
process.env.RTG_DEMO = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const config = require('../server/config');
const betaal = require('../server/betaal');
const { schrijfDuurzaam } = require('../server/db');
const { middleware, foutMiddleware } = require('../server/log');

/* ---------- config-validatie ---------- */

test('config: onveilige productie geeft blokkerende fouten', () => {
  const r = config.valideer({ NODE_ENV: 'production', RTG_DEMO: '1', DEMO_PASS: 'Imran' });
  assert.ok(r.productie);
  assert.ok(r.fouten.length >= 3, 'demo aan, geen enc-key en standaard-wachtwoord moeten falen');
  assert.ok(r.fouten.some(f => /RTG_DEMO/.test(f)));
  assert.ok(r.fouten.some(f => /RTG_ENC_KEY/.test(f)));
});

test('config: veilige productie is foutloos', () => {
  /* Sinds het auditboek hoort bij PostgreSQL-productie een extern anker: twee
     bestemmingen en een publieke ankersleutel (server/config/productie-auditboek.js).
     De sleutel wordt hier gemaakt; alleen de aanwezigheid van een PEM wordt gekeurd. */
  const map = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'rtg-prod-'));
  const pubBestand = require('node:path').join(map, 'audit-anker.pub');
  require('node:fs').writeFileSync(pubBestand, require('node:crypto').generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }));
  const r = config.valideer({ NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64),
    APP_URL: 'https://x', DATABASE_URL: 'postgresql://postgres/rtg', RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64),
    /* STRIPE_WEBHOOK_SECRET hoort hier sinds de poortwacht-ronde bij: een
       betaalsleutel zonder webhook-secret is gevaarlijker dan geen van beide,
       want dan komt de "is er betaald"-melding onondertekend binnen en kan wie
       het adres kent zelf "betaald" roepen. Een veilige productie heeft ze dus
       allebei -- deze opsomming is precies dat: hoe veilig eruitziet. */
    /* HIER STOND SENTRY_DSN, en dat maakte van deze toets een bevestiging van
       een fictie. Die variabele wordt door niets gelezen: er is geen
       Sentry-koppeling (zero dependencies) en server/foutmelder.js doet het werk
       op ERR_WEBHOOK_URL. Een "veilige productie" die SENTRY_DSN zet en
       ERR_WEBHOOK_URL niet, heeft in werkelijkheid GEEN externe alarmering --
       en deze toets zei dat dat foutloos was. */
    REDIS_URL: 'r', RTG_ANKERPOST_URL: 'https://anker.voorbeeld.test/', RTG_ANKERPOST_SLEUTEL: 'anker-sleutel', ERR_WEBHOOK_URL: 'https://haak.voorbeeld.test/rtg', SMTP_URL: 'm',
    MAIL_PROVIDER_DKIM: '1', OPENAI_API_KEY: 'test-ai-key',
    STRIPE_SECRET_KEY: 'sk_live_k', STRIPE_WEBHOOK_SECRET: 'whsec_k',
    RTG_MOTOR_GELD: 'motor', RTG_MOTOR_GELD_URL: 'http://motor:3100',
    RTG_MOTOR_TOKEN: 'test-motor-token-met-voldoende-lengte',
    RTG_MOTOR_STATE_KEY_FILE: '/run/secrets/rtg-motor-state-key',
    RTG_MOTOR_EXPECT_GENESIS: 'g-0123456789abcdef0123456789abcdef',
    RTF_IBAN: 'NL11FOUND0000000001', RTG_MEDIA_BACKEND: 's3',
    RTG_MEDIA_S3_BUCKET: 'rtg-productie-media',
    RTG_MEDIA_S3_KEY: 'AKIA0123456789PRODUCTIE', RTG_MEDIA_S3_SECRET: 'm'.repeat(40),
    STUN_PUBLIC_HOST: 'stun.rahultravelgroup.com', STUN_URL: 'stun:stun.rahultravelgroup.com:3478',
    TURN_URL: 'turns:turn.rahultravelgroup.com:5349', TURN_SECRET: 'T9!relay-A7#tijdelijk-B4$geheim-C8%2026',
    RTG_HERSTEL_SMS_UIT_BEWUST: '1', STRIPE_UITGAAND_UIT_BEWUST: '1',
    RTG_ISOLATIE_AFDWINGEN: '1',
    RTG_AUDIT_ANKER_DIRS: '/srv/anker-a,/srv/anker-b', RTG_AUDIT_ANKER_PUBLIC_KEY_FILE: pubBestand,
    RTG_OWNER_EMAIL: 'eigenaar@echtdomein.nl' });
  assert.equal(r.fouten.length, 0, JSON.stringify(r.fouten));
  assert.equal(r.waarschuwingen.length, 0, 'geen enkele waarschuwing: ' + JSON.stringify(r.waarschuwingen));
});

test('config: persoonlijke isolatie wordt in productie werkelijk afgedwongen', () => {
  const basis = { NODE_ENV: 'production' };
  const schaduw = config.valideer(basis);
  assert.ok(schaduw.fouten.some(f => /RTG_ISOLATIE_AFDWINGEN=1/.test(f)),
    'een productieproces in schaduwstand moet weigeren te starten');
  const actief = config.valideer({ ...basis, RTG_ISOLATIE_AFDWINGEN: '1' });
  assert.ok(!actief.fouten.some(f => /RTG_ISOLATIE_AFDWINGEN/.test(f)),
    'de expliciete handhavingsstand voldoet aan deze productiepoort');
});

test('config: enterprise RTG-PIN vereist een gedeelde Redis-rem', () => {
  const basis = { NODE_ENV: 'production', RTG_PIN_ENTERPRISE: '1', RTG_ENC_KEY: 'a'.repeat(64),
    RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64), RTG_OWNER_EMAIL: 'eigenaar@echt.nl' };
  const zonder = config.valideer(basis);
  assert.ok(zonder.fouten.some(f => /RTG_PIN_ENTERPRISE.*REDIS_URL/.test(f)),
    'enterprise mag niet stil terugvallen op losse tellers per instance');
  const met = config.valideer({ ...basis, REDIS_URL: 'redis://cache' });
  assert.ok(!met.fouten.some(f => /RTG_PIN_ENTERPRISE.*REDIS_URL/.test(f)));
});

test('config: herstel-SMS moet echt bestaan of bewust fail-closed staan', () => {
  const basis = { NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64),
    RTG_SECRET_KEY: 's'.repeat(64), RTG_OWNER_EMAIL: 'eigenaar@echtdomein.nl', SMTP_URL: 'smtp://x',
    STRIPE_DEMO_BEWUST: '1' };
  const stil = config.valideer(basis);
  assert.ok(stil.fouten.some(f => /SMS-provider/.test(f)), 'zonder tweede kanaal hoort productie niet stil te starten');
  const bewust = config.valideer({ ...basis, RTG_HERSTEL_SMS_UIT_BEWUST: '1' });
  assert.ok(!bewust.fouten.some(f => /SMS-provider/.test(f)), 'de bewuste fail-closed stand is toegestaan');
});

/* Kantoorcode en -TOTP zijn sinds 4 oktober 2026 geen productie-eis meer: in
   productie opent de code niets (B10) en koppelen vraagt een eigen passkey
   (B24). Ontbreken, te kort of gezet: geen fout en geen waarschuwing. */
test('config: productie start zonder OFFICE_CODE en OFFICE_TOTP_SECRET (B10/B24)', () => {
  const basis = { NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64),
    RTG_SECRET_KEY: 's'.repeat(64), RTG_OWNER_EMAIL: 'eigenaar@echtdomein.nl', SMTP_URL: 'smtp://x',
    RTG_HERSTEL_SMS_UIT_BEWUST: '1', STRIPE_DEMO_BEWUST: '1' };
  for (const extra of [{}, { OFFICE_CODE: 'kort', OFFICE_TOTP_SECRET: 'JBSWY3DP' },
    { OFFICE_CODE: 'KANTOORCODE12', OFFICE_TOTP_SECRET: 'JBSWY3DPEHPK3PXP' }]) {
    const r = config.valideer({ ...basis, ...extra });
    assert.ok(!r.fouten.concat(r.waarschuwingen).some(f => /OFFICE_/.test(f)), JSON.stringify(extra));
  }
});

test('config: een ongebruikte SMTP_HOST doet zich niet voor als werkende mailroute', () => {
  const basis = { NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64),
    RTG_SECRET_KEY: 's'.repeat(64), RTG_OWNER_EMAIL: 'eigenaar@echtdomein.nl',
    STRIPE_DEMO_BEWUST: '1', RTG_HERSTEL_SMS_UIT_BEWUST: '1' };
  const schijn = config.valideer({ ...basis, SMTP_HOST: 'smtp.example.test' });
  assert.ok(schijn.fouten.some(f => /SMTP_HOST.*niet.*gelezen/.test(f)),
    'een instelling die mail.js niet leest mag productie niet groen maken');
  const echt = config.valideer({ ...basis, SMTP_URL: 'smtps://smtp.example.test:465' });
  assert.ok(!echt.fouten.some(f => /mailroute|mailprovider/.test(f)),
    'de route die mail.js werkelijk gebruikt wordt wel herkend');
});

/* De twee kanten van de dode variabele, apart vastgelegd. Zonder deze toets kan
   iemand SENTRY_DSN in de keuring terugzetten zonder dat er iets klaagt, en dan
   staat de val er weer: een beheerder die de checklist volgt zet hem, vinkt af,
   en gaat live zonder alarmering. */
test('config: de alarmering wijst naar de variabele die het werk doet', () => {
  const zonder = config.valideer({ NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64),
    RTG_OWNER_EMAIL: 'eigenaar@echtdomein.nl' });
  assert.ok(zonder.fouten.some(f => /ERR_WEBHOOK_URL/.test(f)),
    'publieke productie zonder externe alarmering moet blokkeren: ' + JSON.stringify(zonder.fouten));
  assert.ok(!zonder.waarschuwingen.some(w => /^SENTRY_DSN niet gezet/.test(w)) &&
    !zonder.fouten.some(f => /^SENTRY_DSN niet gezet/.test(f)),
    'en stuurt niemand meer naar SENTRY_DSN');

  // wie hem tOch zet, hoort te horen dat het niets doet
  const misleid = config.valideer({ NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64),
    RTG_OWNER_EMAIL: 'eigenaar@echtdomein.nl', SENTRY_DSN: 'https://sleutel@sentry.example/1' });
  assert.ok(misleid.waarschuwingen.some(w => /SENTRY_DSN.*door niets gelezen/.test(w)),
    'SENTRY_DSN zetten levert een waarschuwing dat hij niets doet: ' + JSON.stringify(misleid.waarschuwingen));

  const lokaal = config.valideer({ NODE_ENV: 'production', RTG_PRIVATE_BETA: '1',
    APP_URL: 'http://127.0.0.1:3000' });
  assert.ok(!lokaal.fouten.some(f => /ERR_WEBHOOK_URL/.test(f)) &&
    lokaal.waarschuwingen.some(w => /ERR_WEBHOOK_URL/.test(w)),
  'een afgeschermde lokale beta mag zonder extern alarm proefdraaien, maar meldt dat luid');
});

test('config: het voorbeeld-eigenaarsadres blokkeert de productiestart', () => {
  // met het voorbeeldadres zou iedereen die het registreert eigenaar van de
  // technische pagina worden; ontbreken of default = harde fout
  const zonder = config.valideer({ NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64) });
  assert.ok(zonder.fouten.some(f => /RTG_OWNER_EMAIL/.test(f)));
  const standaard = config.valideer({ NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64), RTG_OWNER_EMAIL: 'rahul@rtg.example' });
  assert.ok(standaard.fouten.some(f => /RTG_OWNER_EMAIL/.test(f)));
  const ongeldig = config.valideer({ NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64), RTG_OWNER_EMAIL: 'geen-adres' });
  assert.ok(ongeldig.fouten.some(f => /RTG_OWNER_EMAIL.*geldig e-mailadres/.test(f)));
});

test('config: VUL-IN-plaatshouders blokkeren ook een directe productiestart', () => {
  const basis = { NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64),
    RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64),
    RTG_HERSTEL_SMS_UIT_BEWUST: '1', STRIPE_DEMO_BEWUST: '1' };
  for (const [naam, waarde] of [
    ['RTG_OWNER_EMAIL', 'VUL-IN@JOUW-DOMEIN.NL'],
    ['APP_URL', 'https://VUL-IN.NL'],
    ['DATABASE_URL', 'postgresql://VUL-IN'],
    ['REDIS_URL', 'redis://VUL-IN'],
    ['SMTP_URL', 'smtps://VUL-IN']
  ]) {
    const r = config.valideer({ ...basis, RTG_OWNER_EMAIL: 'eigenaar@echt.nl', SMTP_URL: 'smtps://echt', [naam]: waarde });
    assert.ok(r.fouten.some(f => f.includes(naam) && /VUL-IN/.test(f)), naam + ' moet hard falen');
  }
});

test('config: de kluissleutels MOETEN uit de omgeving komen in productie', () => {
  /* Zonder RTG_VAULT_KEY/RTG_SECRET_KEY zet server/accounts ze als bestand in
     de datamap -- naast rtg.db. Wie de map steelt, heeft dan de database en de
     sleutel om hem te ontcijferen, en zijn de codenamen weer namen. Dat moet de
     start blokkeren, niet waarschuwen. */
  const basis = { NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64), RTG_OWNER_EMAIL: 'e@x.nl' };
  const leeg = config.valideer(basis);
  assert.ok(leeg.fouten.some(f => /^RTG_VAULT_KEY ontbreekt/.test(f)));
  assert.ok(leeg.fouten.some(f => /^RTG_SECRET_KEY ontbreekt/.test(f)));

  // een te korte sleutel is net zo goed geen sleutel
  const kort = config.valideer({ ...basis, RTG_VAULT_KEY: 'kort', RTG_SECRET_KEY: 's'.repeat(64) });
  assert.ok(kort.fouten.some(f => /RTG_VAULT_KEY is te kort/.test(f)));
  assert.ok(!kort.fouten.some(f => /RTG_SECRET_KEY/.test(f)));

  // en met beide sleutels zwijgt de keuring erover -- ook geen waarschuwing meer
  const goed = config.valideer({ ...basis, RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64) });
  assert.ok(!goed.fouten.some(f => /RTG_VAULT_KEY|RTG_SECRET_KEY/.test(f)));
  assert.ok(!goed.waarschuwingen.some(w => /RTG_VAULT_KEY|RTG_SECRET_KEY/.test(w)));

  // buiten productie blokkeert het niets: lokaal werken blijft werken
  const lokaal = config.valideer({ NODE_ENV: 'development' });
  assert.equal(lokaal.fouten.length, 0);
});

test('config: plaintext-override kan de productiesleutel niet omzeilen', () => {
  const r = config.valideer({ NODE_ENV: 'production', RTG_ALLOW_PLAINTEXT: '1', RTG_ENC_KEY: '' });
  assert.ok(r.fouten.some(f => /RTG_ENC_KEY ontbreekt/.test(f)),
    'ook een expliciete override mag onversleutelde productie niet openen');
});

/* De kopie op RTG_BACKUP_DIR verlaat de machine zonder envelop. Dat mag, maar wie hem
   aanzet hoort dat te lezen, met de weg erbij die wel verzegelt. Daarom ook de echte
   start: een melding die alleen valideer() kent, ziet geen beheerder. */
test('config: een tweede back-upkopie zonder envelop staat in het startlog', () => {
  const over = regel => /^RTG_BACKUP_DIR/.test(regel);
  assert.ok(!config.valideer({ NODE_ENV: 'production' }).waarschuwingen.some(over), 'zonder tweede kopie valt er niets te melden');
  const r = config.valideer({ NODE_ENV: 'production', RTG_BACKUP_DIR: '/mnt/backup/rtg' });
  assert.match(r.waarschuwingen.find(over) || '', /geen envelop.*back-upcontainer.*hybride envelop/);
  assert.ok(!r.fouten.some(over), 'op een schijf die zelf versleuteld is mag het, dus geen blokkade');

  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-tweede-kopie-'));
  const start = spawnSync(process.execPath, ['server/server.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 60000,
    env: { PATH: process.env.PATH, HOME: map, NODE_ENV: 'production', RTG_DATA_DIR: map, RTG_BACKUP_DIR: path.join(map, 'tweede') } });
  fs.rmSync(map, { recursive: true, force: true });
  assert.match(start.stdout + start.stderr, /\[config\] RTG_BACKUP_DIR: .*geen envelop/);
});

test('config: productie vereist een vast adres voor gevoelige links', () => {
  const zonder = config.valideer({ NODE_ENV: 'production' });
  assert.ok(zonder.fouten.some(f => /APP_URL ontbreekt.*Host-header/.test(f)),
    'de inkomende Host-kop mag nooit de basis van een herstel- of uitnodigingslink zijn');
  const met = config.valideer({ NODE_ENV: 'production', APP_URL: 'https://app.rtg.example' });
  assert.ok(!met.fouten.some(f => /APP_URL ontbreekt/.test(f)));
  const http = config.valideer({ NODE_ENV: 'production', APP_URL: 'http://app.rtg.example' });
  assert.ok(http.fouten.some(f => /APP_URL.*https/.test(f)), 'publieke productie staat nooit een http-basis toe');
  const vervuild = config.valideer({ NODE_ENV: 'production', APP_URL: 'https://app.rtg.example/herstel?door=host' });
  assert.ok(vervuild.fouten.some(f => /domeinroot/.test(f)), 'het vaste adres bevat geen pad of query');
});

test('config: buiten productie nooit blokkeren', () => {
  const r = config.valideer({ NODE_ENV: 'development', RTG_DEMO: '1' });
  assert.equal(r.fouten.length, 0);
});

test('config: Magnaat Test wordt in productie hard geweigerd', () => {
  const r = config.valideer({ NODE_ENV: 'production', RTG_MAGNAAT_TEST: '1' });
  assert.ok(r.fouten.some(f => /RTG_MAGNAAT_TEST/.test(f)));
});

test('config: ongeldige PORT wordt afgekeurd', () => {
  const r = config.valideer({ NODE_ENV: 'development', PORT: '99999' });
  assert.ok(r.fouten.some(f => /PORT/.test(f)));
});

/* ---------- duurzame opslag ---------- */

test('db.schrijfDuurzaam: schrijft atomisch, laat geen .tmp achter, met 0600', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-dur-'));
  const f = path.join(dir, 'data.json');
  schrijfDuurzaam(f, JSON.stringify({ a: 1 }), 0o600);
  assert.equal(fs.readFileSync(f, 'utf8'), '{"a":1}');
  assert.equal(fs.existsSync(f + '.tmp'), false);
  if (process.platform !== 'win32') assert.equal(fs.statSync(f).mode & 0o777, 0o600);
  // overschrijven vervangt de inhoud volledig
  schrijfDuurzaam(f, JSON.stringify({ b: 2 }), 0o600);
  assert.equal(fs.readFileSync(f, 'utf8'), '{"b":2}');
  fs.rmSync(dir, { recursive: true, force: true });
});

/* ---------- betaal-naad ---------- */

test('betaal: Magnaat Test-provider bevestigt synthetisch en is idempotent', async () => {
  const a = await betaal.maakBetaling({ bedrag: 1500, referentie: 'inv-9', idempotentieSleutel: 'sleutel-A' });
  assert.equal(a.aanbieder, 'magnaat-test');
  assert.equal(a.status, 'betaald');
  const b = await betaal.maakBetaling({ bedrag: 1500, referentie: 'inv-9', idempotentieSleutel: 'sleutel-A' });
  assert.equal(b.id, a.id, 'zelfde idempotentiesleutel geeft dezelfde betaling');
  assert.equal(b.herhaald, true);
});

test('betaal: zonder echte provider en buiten Magnaat geeft de rail nooit fictief succes', () => {
  const proef = spawnSync(process.execPath, ['-e',
    "const b=require('./server/betaal'); b.maakBetaling({bedrag:100}).then(()=>process.exit(9)).catch(e=>{if(e.code!=='BETAALRAIL_UIT')process.exit(8)})"], {
    cwd: path.join(__dirname, '..'), encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'development', RTG_DEMO: '', RTG_MAGNAAT_TEST: '', STRIPE_DEMO_BEWUST: '1', STRIPE_SECRET_KEY: '' }
  });
  assert.equal(proef.status, 0, proef.stderr || proef.stdout);
});

test('betaal: bedrag moet positief zijn', async () => {
  await assert.rejects(() => betaal.maakBetaling({ bedrag: 0 }));
  await assert.rejects(() => betaal.maakBetaling({ bedrag: -5 }));
  await assert.rejects(() => betaal.maakBetaling({ bedrag: 'tien' }));
});

test('betaal: webhook accepteert geldige en weigert ongeldige handtekening', () => {
  const body = Buffer.from(JSON.stringify({ type: 'payment_intent.succeeded', id: 'evt_1' }));
  const sig = betaal.tekenDemo(body);
  const evt = betaal.verifieerWebhook(body, sig);
  assert.equal(evt.type, 'payment_intent.succeeded');
  assert.throws(() => betaal.verifieerWebhook(body, 'onzin'), /handtekening/i);
  assert.throws(() => betaal.verifieerWebhook(body, sig.slice(0, -2) + '00'), /handtekening/i);
});

/* ---------- logger-middleware ---------- */

test('log.middleware: zet een X-Request-Id op het antwoord', () => {
  const headers = {};
  const req = { headers: {}, method: 'GET', path: '/x' };
  const res = { set: (k, v) => { headers[k] = v; }, on: () => {} };
  middleware()(req, res, () => {});
  assert.ok(req.id, 'req.id gezet');
  assert.equal(headers['X-Request-Id'], req.id);
});

test('log.middleware: een X-Request-Id van de client wordt extern, nooit de correlatie (B1a)', () => {
  const headers = {};
  const req = { headers: { 'x-request-id': 'ZELFGEKOZEN-correlatie' }, method: 'GET', path: '/x' };
  const res = { set: (k, v) => { headers[k] = v; }, on: () => {} };
  middleware()(req, res, () => {});
  assert.notEqual(req.id, 'ZELFGEKOZEN-correlatie');
  assert.equal(headers['X-Request-Id'], req.id);
  assert.equal(req.externeId, 'ZELFGEKOZEN-correlatie');
});

test('log.foutMiddleware: geeft nette 500 met id, lekt geen details', () => {
  let code = 0, payload = null;
  const req = { id: 'abc', path: '/kapot' };
  const res = { headersSent: false, status(c) { code = c; return this; }, json(o) { payload = o; return this; } };
  foutMiddleware()(new Error('interne details'), req, res, () => {});
  assert.equal(code, 500);
  assert.equal(payload.id, 'abc');
  assert.ok(!/interne details/.test(JSON.stringify(payload)), 'interne foutmelding mag niet lekken');
});
