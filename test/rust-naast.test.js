/* ============================================================================
   WAT ER NAAST DE DATABASE OP SCHIJF STAAT, GAAT OOK DOOR DE KLUIS.

   test/rust.test.js doorzoekt de datamap op wat een lid invult. Deze toets doet
   hetzelfde voor wat het huis er zelf naast zet, en wat een back-upset jaren
   bewaart: het archief van afgeronde tickets, de kopie die een upgrade vooraf maakt,
   en in rtg.db de namen van het personeel en wie iemand bij zijn provider is. Alles
   gaat via de gewone deuren naar binnen, en dan wordt elk bestand in de datamap byte
   voor byte doorzocht: terwijl de server draait, met de -wal erbij, en nog eens als hij
   stilstaat. Daarna moet de app het nog gewoon kunnen lezen.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
     archiefregels.js voegToe zonder kluis.versleutel, en geen
       verzegel() voor de dagkopie (een van de twee: het andere vangt het)   toets 2
     export.csv zonder de melding uit leesAlles()                            toets 4
     zelfzorg/upgraden.js zonder kluis.versleutel                            toets 2
     een db.json die niet wordt omgezet (scripts/store-uit-json.js)          toets 5
     een personeelsnaam die niet wordt gezegeld (accounts/staff-naam.js)     toets 2, 6
     ... of eerst leesbaar in de INSERT staat, wat alleen de -wal verraadt   toets 2
     het SAML-subject zelf als zoekwaarde (sso/identiteiten.js)              toets 2
     een leesbare kolom, een leesbaar bestand of een tabel die README.md
       niet noemt                                                            toets 6, 7

   Draai: node --test test/rust-naast.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { startServer, stopNet, stopHard, maakBetaaldRtgTestaccount } = require('./helper');
const idp = require('./saml-idp');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-rust-naast-'));
const DATA = path.join(TMP, 'data');
/* De sleutels buiten de datamap, zoals het hoort: toets 5 zet een back-up terug.
   In process.env, zodat ook de hulpprocessen van ./helper.js ze hebben. */
for (const naam of ['RTG_ENC_KEY', 'RTG_VAULT_KEY', 'RTG_SECRET_KEY']) process.env[naam] = crypto.randomBytes(32).toString('hex');
const ONS = 'https://rtg.test';
const ENV = { SMTP_URL: '', RTG_DATA_DIR: DATA, APP_URL: ONS };
/* Afgeronde tickets gaan pas na een kwartaal het archief in. Deze regel zet voor
   een hele server de klok honderd dagen verder; server/archief.js leest Date.now. */
const LATER = path.join(TMP, 'later.js');
fs.writeFileSync(LATER, 'const nu = Date.now.bind(Date); Date.now = () => nu() + 100 * 86400000;\n');

const NAALD = {
  adres: 'Naaldenkade 41-XKCD, Ibiza',
  allergie: 'NAALD-ALLERGIE-CASHEW-5521',
  medewerker: 'Naald Zilvermeeuw-Vandaele',
  subject: 'naald.grutto@naast-klant.nl'
};

const api = (base, pad, body, token) => fetch(base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) });
async function json(base, pad, body, token) {
  const r = await api(base, pad, body, token);
  const uit = await r.json().catch(() => ({}));
  assert.equal(r.status, 200, pad + ': ' + JSON.stringify(uit));
  return uit;
}
function alleBestanden(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d =>
    d.isDirectory() ? alleBestanden(path.join(dir, d.name)) : [path.join(dir, d.name)]);
}
const leesbaarIn = naald => alleBestanden(DATA).filter(f => fs.readFileSync(f).includes(naald)).map(f => path.relative(DATA, f));
const eigenaar = async base => (await json(base, '/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).token;
const exporteer = async base => (await api(base, '/api/office/export.csv', {}, await eigenaar(base))).text();
/* De dagkopie loopt na de start door; pas met een verse .complete is hij af. */
async function dagkopieNa(moment) {
  for (let i = 0; i < 150; i++) {
    const af = alleBestanden(path.join(DATA, 'backups')).find(f => f.endsWith('.complete') && fs.statSync(f).mtimeMs > moment);
    if (af) return path.dirname(af);
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('de dagkopie kwam niet af');
}

/* Een klant met zijn eigen SAML-provider, waar het subject het e-mailadres is. */
const PROVIDER = 'https://idp.naast-klant.nl', IDP = idp.sleutelpaar('naast.test');
async function zetProvider(base) {
  const { token } = await json(base, '/api/techniek/inloggen', { login: 'roellie.i@gmail.com', wachtwoord: 'Imran' });
  await json(base, '/api/techniek/sso', { org: 'O-NAAST', naam: 'Naast', issuer: PROVIDER, clientId: 'c', domeinen: 'naast-klant.nl' }, token);
  await json(base, '/api/techniek/sso/saml', { org: 'O-NAAST', entityId: PROVIDER, ssoUrl: PROVIDER + '/sso', certificaat: IDP.cert }, token);
}
async function viaSaml(base, email = NAALD.subject) {
  const heen = await fetch(base + '/api/sso/saml/start?org=O-NAAST&terug=%2F', { redirect: 'manual' });
  const relay = new URL(heen.headers.get('location')).searchParams.get('RelayState');
  const { xml } = idp.geldig({ id: '_n-' + crypto.randomBytes(6).toString('hex'), issuer: PROVIDER, sub: NAALD.subject, email,
    acs: ONS + '/api/sso/saml/acs', publiek: ONS + '/saml/metadata', inResponseTo: relay, naam: 'Naald Grutto', key: IDP.key });
  const terug = await fetch(base + '/api/sso/saml/acs', { method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ SAMLResponse: Buffer.from(xml).toString('base64'), RelayState: relay }) });
  assert.equal(terug.status, 302, 'de assertie wordt aanvaard');
  const { state } = await json(base, '/api/sso/wissel', { sso: new URL(terug.headers.get('location'), base).searchParams.get('sso') });
  return state.user.id;
}

let srv, kopie, ref, later, upgradekopie, collega, samlLid, draaiend;
const alsCollega = base => json(base, '/api/supplier/login', { code: 'KIKUNOI', staffId: collega.staff.id, pin: collega.pin });
test.before(async () => {
  srv = await startServer({ env: ENV });
  const reg = await json(srv.base, '/api/auth/register', { name: 'Naast Lid', email: 'naast@rtg.test', phone: '0612345698',
    password: 'NaaldWachtwoord!42', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(DATA, 'naast@rtg.test');
  const { staff } = await json(srv.base, '/api/supplier/roster', { code: 'KIKUNOI' });
  const manager = (await json(srv.base, '/api/supplier/login', { code: 'KIKUNOI', staffId: staff.find(x => x.role === 'manager').id, pin: '1234' })).token;
  await zetProvider(srv.base);
  samlLid = await viaSaml(srv.base);
  collega = await json(srv.base, '/api/supplier/staff/add', { name: NAALD.medewerker, func: 'Bediening' }, manager);
  assert.equal(collega.staff.name, NAALD.medewerker);
  await alsCollega(srv.base);
  const { producten } = await json(srv.base, '/api/supplier/bezorg/product', { name: 'Paella om mee te nemen', price: 24 }, manager);
  await json(srv.base, '/api/supplier/bezorg/instellingen', { aan: true, ophalen: true, bezorgen: true }, manager);
  const bestel = async () => {
    const { order } = await json(srv.base, '/api/bezorg/bestel', { supplierCode: 'KIKUNOI', levering: 'bezorgen',
      adres: NAALD.adres, note: NAALD.allergie, items: [{ id: producten[0].id, qty: 1 }] }, reg.token);
    assert.equal(order.adres, NAALD.adres);
    assert.equal(order.allergyNote, NAALD.allergie);
    await json(srv.base, '/api/order/pay', { ref: order.ref }, reg.token);
    return order.ref;
  };
  ref = await bestel();
  await json(srv.base, '/api/supplier/bezorg/neem', { refs: [ref] }, manager);
  await json(srv.base, '/api/supplier/bezorg/inpak', { ref, bon: ref, tas: 'tas 1', items: [producten[0].id] }, manager);
  await json(srv.base, '/api/supplier/bezorg/pakcheck', { refs: [ref] }, manager);
  await json(srv.base, '/api/supplier/bezorg/status', { refs: [ref], status: 'onderweg' }, manager);
  await json(srv.base, '/api/supplier/bezorg/status', { refs: [ref], status: 'bezorgd' }, manager);
  const upgrade = await json(srv.base, '/api/office/zelfzorg/upgrade', { naam: 'Testmens' }, await eigenaar(srv.base));
  upgradekopie = /pre-upgrade-[^;)]+\.json/.exec(upgrade.acties[0].wat)[0];
  later = await bestel();
  // Nu ook al zoeken: na een nette stop heeft SQLite de -wal leeggemaakt.
  const kast = new DatabaseSync(path.join(DATA, 'rtg.db'), { readOnly: true });
  draaiend = { wal: fs.readFileSync(path.join(DATA, 'rtg.db-wal')),
    waarden: [kast.prepare('SELECT name AS w FROM supplier_staff WHERE id = ?').get(collega.staff.id).w,
      kast.prepare('SELECT subject AS w FROM sso_identiteiten WHERE user_id = ?').get(samlLid).w],
    lekt: Object.fromEntries(Object.entries(NAALD).map(([wat, naald]) => [wat, leesbaarIn(naald)])) };
  kast.close();
  await stopNet(srv.child);

  const herstart = Date.now();
  srv = await startServer({ env: { ...ENV, NODE_OPTIONS: '--require ' + LATER } });
  kopie = await dagkopieNa(herstart);
  await stopNet(srv.child);
});
test.after(async () => { if (srv) await stopHard(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('1. het ticket is er echt, in het archief en in de dagkopie (anders bewijst de rest niets)', () => {
  for (const dir of [DATA, kopie]) {
    const namen = fs.readdirSync(path.join(dir, 'archief'));
    assert.equal(namen.length, 1, 'een maandbestand: ' + namen.join(', '));
    assert.ok(fs.statSync(path.join(dir, 'archief', namen[0])).size > 200);
  }
  assert.ok(fs.statSync(path.join(DATA, 'backups', upgradekopie)).size > 10000, 'en de kopie van voor de upgrade ook');
  for (const waarde of draaiend.waarden)
    assert.ok(draaiend.wal.includes(waarde), 'de naam en het subject stonden in rtg.db-wal toen we daar zochten');
});

for (const [wat, naald] of Object.entries(NAALD)) {
  test('2. ' + wat + ' is nergens leesbaar in de datamap', () => {
    assert.deepEqual(draaiend.lekt[wat], [], 'terwijl de server draait');
    assert.deepEqual(leesbaarIn(naald), [], 'en als hij stilstaat');
  });
}

test('3. en de app leest het gewoon terug', async () => {
  srv = await startServer({ env: ENV });
  const csv = await exporteer(srv.base);
  assert.match(csv, /bestelling;.*1x Paella om mee te nemen;bezorgd;ja/, 'het gearchiveerde ticket staat in de boekhoud-export');
  assert.ok(!csv.includes('LET OP'));
  const { staff } = await json(srv.base, '/api/supplier/roster', { code: 'KIKUNOI' });
  assert.equal(staff.find(x => x.id === collega.staff.id).name, NAALD.medewerker, 'de personeelslijst toont de naam');
  assert.ok((await alsCollega(srv.base)).token, 'en inloggen werkt');
  assert.equal(await viaSaml(srv.base, 'nieuw.adres@naast-klant.nl'), samlLid, 'de provider komt op hetzelfde account uit, aan het subject herkend');
});

test('4. gaat er een regel niet open, dan zegt de export dat zelf', async () => {
  const map = path.join(DATA, 'archief');
  fs.appendFileSync(path.join(map, fs.readdirSync(map)[0]), 'RTGENC1:' + 'A'.repeat(120) + '\n');
  const csv = await exporteer(srv.base);
  assert.match(csv, /;LET OP;;;"orders-.*\.jsonl: 1 regel\(s\) gaan niet open/);
  assert.match(csv, /1x Paella om mee te nemen/, 'en de rest staat er gewoon in');
  await stopNet(srv.child);
});

test('5. de kopie van voor de upgrade is terug te zetten zoals PRODUCTION.md het zegt', async () => {
  const kast = async (naam, metKopie) => {
    const nieuw = path.join(TMP, naam);
    fs.cpSync(kopie, nieuw, { recursive: true });
    if (metKopie) {
      fs.rmSync(path.join(nieuw, 'store.db'));
      fs.copyFileSync(path.join(DATA, 'backups', upgradekopie), path.join(nieuw, 'db.json'));
      const om = require('node:child_process').spawnSync(process.execPath, ['scripts/store-uit-json.js'], { cwd: path.join(__dirname, '..'),
        encoding: 'utf8', env: { ...process.env, ...ENV, RTG_DATA_DIR: nieuw } });
      assert.equal(om.status, 0, om.stderr);
    }
    srv = await startServer({ env: { ...ENV, RTG_DATA_DIR: nieuw, RTG_STORE: 'sqlite' } });
    const tok = await eigenaar(srv.base);
    const staat = async q => (await json(srv.base, '/api/office/timeline', { q }, tok)).total === 1;
    const uit = { ervoor: await staat(ref), erna: await staat(later) };
    await stopNet(srv.child);
    return uit;
  };
  assert.equal((await kast('dag', false)).erna, true, 'de dagback-up kent de bestelling van na de upgrade');
  assert.deepEqual(await kast('voor-de-upgrade', true), { ervoor: true, erna: false }, 'met de kopie staat de kast er weer zoals ervoor');
});

/* DE LIJST IN README.md, "Wat leesbaar op schijf blijft". Dat er iets leesbaar blijft mag; dat niemand
   het weet niet, want zo viel het archief buiten de belofte. Zakt een van deze twee op iets nieuws:
   laat het door een kluis gaan, of zet het in README.md met de reden (en een kolom ook hier). */
const WORTEL = path.join(__dirname, '..');
const sectie = fs.readFileSync(path.join(WORTEL, 'README.md'), 'utf8').split('\n### Wat leesbaar op schijf blijft\n')[1].split('\n### ')[0];
const vormen = [...sectie.matchAll(/`([^`]+)`/g)].map(([, naam]) => new RegExp('^' +
  naam.split('*').map(deel => deel.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).join('.*') + (naam.endsWith('/') ? '' : '$')));
const genoemd = naam => vormen.some(vorm => vorm.test(naam));
const KOLOMMEN = {
  users: 'email_hash username password_hash tier codename phone_hash created_at verified',
  supplier_staff: 'supplier_code pin_hash role created_at func member_tier',
  sso_koppelingen: 'org naam issuer client_id domeinen created_at soort saml_entity_id saml_sso_url saml_cert',
  sso_identiteiten: 'org subject laatste_inlog created_at', saml_gebruikt: 'assertie_id org',
  ingetrokken_tokens: 'hash', intrekking_outbox: 'sleutel soort waarde', schema_versie: 'naam gedraaid_op',
  tx_ledger: 'soort ref klant zaak status at', kv: 'key', meta: 'k', audit_meta: 'naam', audit_rij: 'naam',
  economische_boekingen: 'sleutel afdruk aangemaakt'
};

test('6. wat er wel leesbaar in de datamap staat, staat ook in README.md', () => {
  const onbekend = new Set(), gezien = new Set();
  for (const f of alleBestanden(DATA).filter(f => !/-(wal|shm)$/.test(f))) {
    const naam = path.relative(DATA, f).replace(/^backups\/(?:\.weg-\d+-)?\d{4}-\d{2}-\d{2}\//, '');
    if (!f.endsWith('.db')) {
      const dicht = fs.readFileSync(f, 'latin1').split('\n').every(regel => !regel || regel.startsWith('RTGENC'));
      if (!dicht) (genoemd(naam) ? gezien : onbekend).add(naam);
      continue;
    }
    const kast = new DatabaseSync(f, { readOnly: true });
    for (const { tabel, kolom } of kast.prepare(`SELECT t.name AS tabel, k.name AS kolom FROM sqlite_master t, pragma_table_info(t.name) k
      WHERE t.type = 'table' AND t.name NOT LIKE 'sqlite_%'`).all()) {
      const { n } = kast.prepare(`SELECT COUNT(*) AS n FROM "${tabel}" WHERE typeof("${kolom}") IN ('text', 'blob') AND "${kolom}" <> ''
        AND "${kolom}" NOT GLOB 'RTGENC[0-9]:*' AND "${kolom}" NOT GLOB 'RTGV[0-9]:*'`).get();
      if (n) (genoemd(tabel) && (KOLOMMEN[tabel] || '').split(' ').includes(kolom) ? gezien : onbekend).add(tabel + '.' + kolom);
    }
    kast.close();
  }
  assert.deepEqual([...onbekend], []);
  for (const zeker of ['users.codename', 'users.password_hash', 'tx_ledger.klant', 'foundation.key', '.complete'])
    assert.ok(gezien.has(zeker), zeker + ' staat er echt leesbaar: ' + [...gezien].join(', '));
});

test('7. en elke tabel die de server kan maken, ook die alleen in PostgreSQL bestaat', () => {
  const tabellen = new Set(alleBestanden(path.join(WORTEL, 'server')).filter(f => f.endsWith('.js'))
    .flatMap(f => [...fs.readFileSync(f, 'utf8').matchAll(/CREATE TABLE IF NOT EXISTS (\w+)\s*\(/g)].map(m => m[1])));
  assert.ok(tabellen.has('member_dir') && tabellen.has('kv') && tabellen.size > 20, [...tabellen].join(', '));
  assert.deepEqual([...tabellen].filter(t => !genoemd(t)), []);
});
