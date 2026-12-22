/* DE GOKPROEF: is uit het handelingsspoor te raden wat iemand heeft ingetikt?

   Tot 22 december 2026 wel. Elke geslaagde schrijfactie liet een SHA-256 van
   haar lijf na, zonder sleutel, ook een inlog. Wie een back-up in handen kreeg,
   of het kantoorscherm las, kon een woordenlijst narekenen tot er een klopte --
   zonder de remmen van de inlog en zonder scrypt.

   DE GOKKER HIER kent de broncode, heeft een kopie van de opslag en de
   antwoorden van het kantoorscherm en de AVG-export, en een woordenlijst waar
   het echte geheim in staat. Wat hij niet heeft is RTG_SECRET_KEY. Hij rekent
   op twee manieren: rechtstreeks (een hash van een gok staat in de regel) en
   via de keten (de hash van een regel klopt als je de gok invult).

   Hij wordt EERST op een regel van het oude soort gezet. Vindt hij het
   wachtwoord daar niet, dan bewijst de rest van dit bestand niets.

   Draai los: node --test test/handelingsspoor-gokproef.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { spawnSync } = require('node:child_process');
const { startServer, stopNet } = require('./helper');
const keten = require('../server/lib/keten');
const { DOEL, MERK } = require('../server/lib/handelingwie');
const { afleidSleutel } = require('../server/accounts/kluis');

const WORTEL = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gokproef-'));
const GEHEIM = crypto.randomBytes(32).toString('hex');         // RTG_SECRET_KEY
const ENV = { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_STORE: 'sqlite', RTG_ENC_KEY: '', RTG_SECRET_KEY: GEHEIM,
  RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex'), OFFICE_CODE: 'KANTOOR-GOKPROEF-7' };
const MAIL = 'gokproef@example.test', WACHTWOORD = 'zomer2026', NIEUW = 'winter2027', PIN = '4821';
const WOORDEN = ['geheim123', 'welkom01', 'qwerty', '0000', '1234', '9999', WACHTWOORD, NIEUW, PIN, 'KANTOOR-GOKPROEF-7', 'Imran'];

let srv = null;
test.after(async () => { if (srv) await stopNet(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });
const api = async (pad, body, token) => {
  const r = await fetch(srv.base + pad, { method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

/* ---- de gokker ---- */
const gesorteerd = l => JSON.stringify(Object.fromEntries(Object.keys(l).sort().map(k => [k, l[k]])));
const oudeAfdruk = lijf => crypto.createHash('sha256').update(gesorteerd(lijf)).digest('hex').slice(0, 16);
/* Wat er zonder sleutel uit een gok te rekenen is: elke gangbare hash, en een
   HMAC onder alles wat in de broncode staat, over elke schrijfwijze. */
function rekensels(lijf) {
  const uit = [];
  for (const tekst of [gesorteerd(lijf), JSON.stringify(lijf), ...Object.values(lijf).map(String)]) {
    for (const a of ['sha256', 'sha512', 'sha1', 'md5', 'sha3-256']) uit.push(crypto.createHash(a).update(tekst).digest('hex'));
    for (const s of ['', DOEL, 'rtg-doel:' + DOEL, MERK, 'handelingLog']) uit.push(crypto.createHmac('sha256', s).update(tekst).digest('hex'));
  }
  return uit;
}
const rechtstreeks = (regel, lijf) => {
  const tekst = JSON.stringify(regel);
  return rekensels(lijf).some(h => tekst.includes(h.slice(0, 12)));
};
/* Alle hashes die de gokker ergens zag, als mogelijke eigen en vorige hash. */
function viaKeten(regel, lijf, gezien) {
  const { hash, ...rest } = regel, hashes = [...gezien, null];
  for (const h of rekensels(lijf)) for (const afdruk of [h.slice(0, 16), MERK + h.slice(0, 32)])
    for (const vorige of hashes) if (gezien.has(keten.hashVan({ ...rest, afdruk, vorige }))) return true;
  return false;
}
const hashesIn = x => new Set(JSON.stringify(x).match(/\b[0-9a-f]{32}\b/g) || []);
/* Alle woorden bij deze regel; terug komen de woorden die KLOPPEN. */
const raad = (regel, vorm, gezien) => WOORDEN.filter(w => rechtstreeks(regel, vorm(w)) || viaKeten(regel, vorm(w), gezien));

const spoorOpSchijf = () => {
  const c = new DatabaseSync(path.join(TMP, 'store.db'), { readOnly: true });
  try { return c.prepare("SELECT waarde FROM audit_rij WHERE naam='handelingLog' ORDER BY nr").all().map(r => r.waarde); }
  finally { c.close(); }
};

const inlog = w => ({ login: MAIL, password: w, pasApp: 'rtg' });
let lid, sleutelVanLid;

test('de gokker werkt: op een regel van het oude soort vindt hij het wachtwoord, langs beide wegen', () => {
  const rij = [];
  keten.noteerIn(rij, { at: 'nu', wie: 'anoniem', methode: 'POST', pad: '/api/auth/login', status: 200, afdruk: '' }, 50);
  keten.noteerIn(rij, { at: 'nu', wie: 'anoniem', methode: 'POST', pad: '/api/auth/login', status: 200, afdruk: oudeAfdruk(inlog(WACHTWOORD)) }, 50);
  assert.deepEqual(raad(rij[0], inlog, new Set()), [WACHTWOORD], 'rechtstreeks');
  const { afdruk, ...zonder } = rij[0];
  assert.deepEqual(raad(zonder, inlog, hashesIn(rij.map(r => r.hash))), [WACHTWOORD], 'alleen via de hash van de regel');
});

test('een echte server: inlog, registratie, pincode, zaak- en kantoorinlog zijn uit de opslag niet te raden', { timeout: 120000 }, async () => {
  srv = await startServer({ env: ENV });
  const reg = { name: 'Gok Proef', email: MAIL, phone: '0612345678', password: WACHTWOORD, geboortedatum: '1990-05-05', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' };
  /* Elke deur met het lijf dat er echt heen gaat, en hoe een gok eruitziet. */
  const deuren = [
    ['/api/auth/register', reg, w => ({ ...reg, password: w })],
    ['/api/auth/login', inlog(WACHTWOORD), inlog],
    ['/api/auth/login/', inlog(WACHTWOORD), inlog],
    ['/api/pin/zet', { pin: PIN }, w => ({ pin: w })],
    ['/api/pin/check', { pin: PIN }, w => ({ pin: w })],
    ['/api/foundation/gezin/maak', { gezinsnaam: 'Gok', naam: 'Ouder', pin: PIN, bevoegdGezin: true, privacyAkkoord: true },
      w => ({ gezinsnaam: 'Gok', naam: 'Ouder', pin: w, bevoegdGezin: true, privacyAkkoord: true })],
    ['/api/supplier/login', { username: 'rahul', password: 'Imran' }, w => ({ username: 'rahul', password: w })],
    ['/api/office/login', { code: ENV.OFFICE_CODE }, w => ({ code: w })],
    ['/api/auth/password', { huidig: WACHTWOORD, nieuw: NIEUW }, w => ({ huidig: w, nieuw: NIEUW })]
  ];
  for (const [pad, lijf] of deuren) {
    const r = await api(pad, lijf, lid);
    assert.equal(r.status, 200, pad + ': ' + JSON.stringify(r.body));
    if (pad === '/api/auth/register') lid = r.body.token;
  }
  /* De wijziging hierboven trok de sessie van daarvoor in. */
  lid = (await api('/api/auth/login', inlog(NIEUW))).body.token;
  sleutelVanLid = 'user-' + (await api('/api/auth/me', {}, lid)).body.user.id;

  /* De tegenproef: een gewone handeling houdt haar afdruk, en die is alleen met
     de sleutel na te rekenen. */
  const gewoon = { naam: 'Gokconcern' };
  for (const idem of ['gok-1', 'gok-2']) assert.equal((await api('/api/concern/nieuw', { ...gewoon, idem }, lid)).status, 200);
  await stopNet(srv.child); srv = null;

  const spoor = spoorOpSchijf().map(w => JSON.parse(w)), gezien = hashesIn(spoor);
  assert.equal(keten.verifieer(spoor.slice().reverse()).ok, true);
  for (const [pad, , vorm] of deuren) {
    const regels = spoor.filter(r => r.pad === pad);
    assert.ok(regels.length, pad + ' staat in het spoor: een inlog verdwijnt er niet uit');
    for (const regel of regels) {
      assert.deepEqual(raad(regel, vorm, gezien), [], pad + ' is te raden: ' + JSON.stringify(regel));
      assert.equal(regel.afdruk, '', pad + ' draagt een afdruk');
    }
  }
  const [a, b] = spoor.filter(r => r.pad === '/api/concern/nieuw');
  const verwacht = 'v2:' + crypto.createHmac('sha256', afleidSleutel(Buffer.from(GEHEIM, 'hex'), DOEL)).update(JSON.stringify(gewoon)).digest('hex').slice(0, 32);
  assert.equal(a.afdruk, verwacht, 'de afdruk hoort onder de doelsleutel te staan');
  assert.equal(b.afdruk, verwacht, 'twee keer hetzelfde verzoek is herkenbaar');
  assert.equal(rechtstreeks(a, gewoon) || viaKeten(a, gewoon, gezien), false, 'zelfs wie het hele lijf goed gokt, kan het niet controleren');
  assert.ok(!spoor.some(r => JSON.stringify(r).includes(WACHTWOORD)), 'en er staat nergens een wachtwoord zelf');
});

test('na de overgang: oude regels blijven staan, en geen antwoord geeft er een houvast op', { timeout: 120000 }, async () => {
  /* Twee regels zoals de vorige versie ze schreef, in een eigen proces op
     dezelfde opslag: een inlog van dit lid, twee keer achter elkaar. */
  const oud = { wie: sleutelVanLid, methode: 'POST', pad: '/api/auth/login', status: 200, afdruk: oudeAfdruk(inlog(WACHTWOORD)) };
  const kind = spawnSync(process.execPath, ['-e', `const { db, load, save } = require('./server/db'); load();
    const spoor = require('./server/lib/handelingsspoor')({ db, save });
    for (let i = 0; i < 2; i++) spoor.noteer(${JSON.stringify(oud)}); save();`],
  { cwd: WORTEL, env: { ...process.env, ...ENV }, encoding: 'utf8', timeout: 60000 });
  assert.equal(kind.status, 0, kind.stderr);
  const voor = spoorOpSchijf(), oudeRegels = voor.filter(w => w.includes(oud.afdruk));
  assert.equal(oudeRegels.length, 2);
  assert.deepEqual(raad(JSON.parse(oudeRegels[1]), inlog, new Set()), [WACHTWOORD], 'in de opslag zijn ze nog te raden: dat staat in VERWERKINGSREGISTER.md');

  srv = await startServer({ env: ENV });
  lid = (await api('/api/auth/login', inlog(NIEUW))).body.token;
  const kantoor = (await api('/api/office/login', { code: ENV.OFFICE_CODE })).body.token;
  assert.ok(lid && kantoor, 'beide ingelogd');
  const scherm = await api('/api/office/handelingen', { max: 1000 }, kantoor);
  const smal = await api('/api/office/handelingen', { max: 3, over: sleutelVanLid }, kantoor);
  const uitvoer = await api('/api/privacy/export', {}, lid);
  assert.deepEqual([scherm.status, smal.status, uitvoer.status], [200, 200, 200]);

  /* Alles wat de gokker over de antwoorden heen aan hashes kan verzamelen. */
  const antwoorden = [scherm.body, smal.body, uitvoer.body.handelingen], gezien = hashesIn(antwoorden);
  assert.ok(gezien.size > 0, 'de hash van een nieuwe regel gaat wel mee');
  for (const antwoord of antwoorden) {
    assert.equal(antwoord.keten.ok, true, 'de keten loopt door over de overgang heen');
    const vanToen = antwoord.regels.filter(r => r.pad === '/api/auth/login' && r.wie === sleutelVanLid);
    assert.equal(vanToen.length, 2, 'de oude regels zelf blijven zichtbaar');
    for (const r of antwoord.regels) {
      assert.equal('afdruk' in r || 'vorige' in r, false, JSON.stringify(r));
      assert.deepEqual(raad(r, inlog, gezien), [], 'te raden uit het antwoord: ' + JSON.stringify(r));
    }
  }
  await stopNet(srv.child); srv = null;
  const na = spoorOpSchijf();
  assert.deepEqual(na.slice(0, voor.length), voor, 'geen byte van de oude regels is veranderd');
  assert.equal(keten.verifieer(na.map(w => JSON.parse(w)).reverse()).ok, true);
});
