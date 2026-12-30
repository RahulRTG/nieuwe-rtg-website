const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer } = require('./helper');
const { registreerGratis } = require('../scripts/lib/gratisaccount');

const maakKern = (begin = {}) => {
  const db = { data: { horeca: begin } };
  let klok = Date.parse('2026-09-05T10:00:00.000Z');
  let saves = 0;
  const leeg = () => ({ rekeningen: {}, bonnen: {}, instel: {}, wachtrij: [] });
  const H = (code) => {
    db.data.horeca[code] = db.data.horeca[code] || leeg();
    return db.data.horeca[code];
  };
  const horeca = { H, Hlees: (code) => db.data.horeca[code] || leeg(), nu: () => new Date(klok).toISOString(),
    id: n => crypto.randomBytes(n).toString('hex'), eenOpen() {} };
  const save = () => { saves += 1; };
  const plekcode = require('../server/kern/gast/plekcode')({ db, crypto, horeca, save });
  const sessie = require('../server/kern/gast/sessie')({ db, crypto, horeca, save,
    schoon: (s, n) => String(s || '').slice(0, n) });
  return { db, plekcode, sessie, zetKlok: (waarde) => { klok = Date.parse(waarde); }, saves: () => saves };
};

test('plekcodes zijn hash-only, tijdbegrensd, intrekbaar en roteerbaar', () => {
  const k = maakKern();
  const eerste = k.plekcode.geefUit('ZAAK', 'Tafel 8', { door: { staffId: 'm1' } });
  assert.match(eerste.token, /^[a-f0-9]{32}$/);
  assert.equal(eerste.purpose, 'gast-horeca-plek');
  assert.deepEqual(eerste.scope, { zaakcode: 'ZAAK', plek: 'Tafel 8', soort: 'tafel' });
  assert.equal(eerste.issuer.id, 'm1');
  assert.ok(Date.parse(eerste.expiresAt) > Date.parse(eerste.issuedAt));

  const bewaard = k.db.data.horeca.ZAAK.instel.qr['Tafel 8'];
  assert.equal(bewaard.token, undefined, 'het bearer-geheim staat nooit in de opslag');
  assert.equal(bewaard.hash, k.plekcode.afdruk(eerste.token));
  assert.equal(k.plekcode.vind(eerste.token).plek, 'Tafel 8');
  assert.equal(bewaard.useCount, 1);

  const opnieuw = k.plekcode.geefUit('ZAAK', 'Tafel 8', { door: { staffId: 'm1' } });
  assert.equal(opnieuw.token, null, 'een bestaand bearer-geheim wordt niet opnieuw prijsgegeven');
  assert.equal(opnieuw.herdrukbaar, false);

  const ingetrokken = k.plekcode.trekIn('ZAAK', 'Tafel 8', { door: { staffId: 'm2' }, reden: 'sticker kwijt' });
  assert.ok(ingetrokken.revokedAt);
  assert.equal(k.plekcode.vind(eerste.token), null);

  const tweede = k.plekcode.geefUit('ZAAK', 'Tafel 8', { vernieuw: true, door: { staffId: 'm2' } });
  assert.notEqual(tweede.token, eerste.token);
  assert.equal(k.plekcode.vind(eerste.token), null);
  assert.equal(k.plekcode.vind(tweede.token).plek, 'Tafel 8');
  assert.equal(k.db.data.horeca.ZAAK.instel.qrHistorie.length, 1);

  k.zetKlok('2027-09-07T10:00:00.000Z');
  assert.equal(k.plekcode.vind(tweede.token), null, 'na de maximale geldigheidsduur is de code server-side nutteloos');
});

test('legacy plekcodes verliezen bij het laden hun leesbare geheim zonder de sticker te breken', () => {
  const token = '1234567890abcdef12';
  const rij = { token, hash: crypto.createHash('sha256').update(token).digest('hex'), soort: 'tafel', at: '2026-09-05T09:00:00.000Z' };
  const k = maakKern({ OUD: { rekeningen: {}, bonnen: {}, instel: { qr: { L1: rij } }, wachtrij: [] } });
  assert.equal(rij.token, undefined);
  assert.equal(rij.issuer.id, 'legacy');
  assert.equal(k.plekcode.vind(token).plek, 'L1');
  assert.ok(k.saves() >= 2, 'migratie en gebruik worden duurzaam opgeslagen');
});

test('Diner-accountloos: alleen expliciete uitgifte opent de diner-tafelcontext en oude codes worden niet gepromoveerd', () => {
  const k = maakKern();
  const oud = k.plekcode.geefUit('ZAAK', 'Oud', { door: { staffId: 'm1' } });
  assert.equal(oud.scope.gastToegang, undefined);
  const voor = JSON.stringify(k.db.data), saves = k.saves();
  const promotie = k.plekcode.geefUit('ZAAK', 'Oud', { gastToegang: 'diner-tafel', door: { staffId: 'm1' } });
  assert.equal(promotie.status, 409, 'een bestaande sticker krijgt geen andere toegangsrechten door opnieuw opvragen');
  assert.equal(JSON.stringify(k.db.data), voor);
  assert.equal(k.saves(), saves);

  const nieuw = k.plekcode.geefUit('ZAAK', 'Oud', {
    gastToegang: 'diner-tafel', vernieuw: true, door: { staffId: 'm1' }
  });
  assert.match(nieuw.token, /^[a-f0-9]{32}$/);
  assert.notEqual(nieuw.token, oud.token);
  assert.equal(nieuw.scope.gastToegang, 'diner-tafel');
  assert.equal(k.plekcode.vind(oud.token), null);
  assert.equal(k.plekcode.vind(nieuw.token).gastToegang, 'diner-tafel');
  const herladen = maakKern(JSON.parse(JSON.stringify(k.db.data.horeca)));
  assert.equal(herladen.plekcode.vind(nieuw.token).gastToegang, 'diner-tafel',
    'laden of normaliseren wist de expliciet uitgegeven grens niet');
});

test('Diner-accountloos: kamer en bestaande clubtafel krijgen geen diner-tafelcredential', () => {
  const k = maakKern({ ZAAK: { rekeningen: {}, bonnen: {}, instel: {}, wachtrij: [],
    club: { tafels: { VIP: { tafel: 'VIP', rekeningId: null } } } } });
  for (const [plek, soort] of [['308', 'kamer'], ['VIP', 'tafel']]) {
    const voor = JSON.stringify(k.db.data), saves = k.saves();
    const uit = k.plekcode.geefUit('ZAAK', plek, { soort, gastToegang: 'diner-tafel', door: { staffId: 'm1' } });
    assert.ok([400, 409].includes(uit.status), plek + ': de Diner-uitzondering opent geen kamer of clubtafel');
    assert.equal(uit.token, undefined);
    assert.equal(JSON.stringify(k.db.data), voor, 'geweigerd uitgeven schept geen credential');
    assert.equal(k.saves(), saves);
  }
});

test('Diner-accountloos: een geweigerde oude of kamer-QR verbruikt en schrijft niets', () => {
  const k = maakKern();
  for (const soort of ['tafel', 'kamer']) {
    const qr = k.plekcode.geefUit('ZAAK', soort, { soort });
    const rij = k.db.data.horeca.ZAAK.instel.qr[soort];
    rij.maxUses = 1;
    const voor = JSON.stringify(k.db.data), saves = k.saves();
    const uit = k.sessie.zaakBijToken(qr.token, { account: false });
    assert.equal(uit.status, 401);
    assert.equal(JSON.stringify(k.db.data), voor, 'ook lastUsedAt en useCount blijven gelijk');
    assert.equal(k.saves(), saves, 'weigeren schrijft geen snapshot');
    assert.equal(k.sessie.zaakBijToken(qr.token, { account: true }).soort, soort);
    assert.equal(rij.useCount, 1, 'het ene toegestane gebruik blijft beschikbaar voor het account');
  }
});

test('Diner-accountloos: pure controles met echte Hlees repareren geen onvolledige horecabron', () => {
  for (const ontbreekt of ['rekeningen', 'instel', 'wachtrij']) {
    const k = maakKern(), qr = k.plekcode.geefUit('ZAAK', 'Diner', { gastToegang: 'diner-tafel' });
    const bewijs = k.plekcode.vind(qr.token, { account: false, verbruik: false });
    delete k.db.data.horeca.ZAAK[ontbreekt];
    const voor = JSON.stringify(k.db.data); let saves = 0;
    const horeca = require('../server/kern/horeca')({ db: k.db, crypto });
    const code = require('../server/kern/gast/plekcode')({ db: k.db, crypto, horeca, save: () => { saves++; } });
    assert.equal(code.vind(qr.token, { account: false, verbruik: false }), null);
    assert.equal(code.dinerGeldig('ZAAK', 'Diner', bewijs), false);
    assert.throws(() => code.geefUit('ZAAK', 'Diner', { gastToegang: 'diner-tafel' }), /onvolledig/);
    assert.equal(JSON.stringify(k.db.data), voor, ontbreekt + ' blijft ontbreken');
    assert.equal(saves, 0);
  }
});

test('Diner-accountloos: folio-voorcontrole met echte eigenaar schept niets en boek behoudt de bronrij', () => {
  const db = { data: { horeca: { HOTEL: { rekeningen: {}, instel: {}, wachtrij: [] } } } };
  let saves = 0;
  const horeca = require('../server/kern/horeca')({ db, crypto });
  const folio = require('../server/kern/horeca/foliolaag')({ horeca, save: () => { saves++; },
    schoon: (s, n) => String(s || '').slice(0, n) });
  const voor = JSON.stringify(db.data);
  for (const code of ['ONBEKEND', 'HOTEL']) {
    assert.equal(folio.folioVan(code, '101'), null);
    assert.equal(folio.boek(code, '101', { soort: 'restaurant', centen: 500 }).status, 404);
    assert.equal(JSON.stringify(db.data), voor, 'geen zaak of folios aanmaken bij een geweigerde boeking');
    assert.equal(saves, 0);
  }
  const rij = { id: 'f1', kamer: '101', status: 'open', regels: [], betalingen: [] };
  db.data.horeca.HOTEL.folios = { f1: rij };
  assert.equal(folio.folioVan('HOTEL', '101'), rij, 'de leesfunctie behoudt de echte boekingsbron');
  const uit = folio.boek('HOTEL', '101', { soort: 'restaurant', centen: 500, omschrijving: 'Diner' });
  assert.equal(uit.ok, true); assert.equal(saves, 1);
  assert.equal(rij.regels.length, 1); assert.equal(rij.regels[0], uit.regel);
  assert.equal(uit.folio.totaal, 500); assert.equal(uit.folio.openstaand, 500);
});

test('Diner-accountloos: vertrouwd leeftijdsfeit blijft bij een account en wordt niet aan een anonieme gast toegekend', () => {
  const k = maakKern(), qr = k.plekcode.geefUit('ZAAK', 'Diner', { gastToegang: 'diner-tafel' });
  const plekbewijs = k.plekcode.vind(qr.token, { account: true, verbruik: false });
  const feiten = { soort: 'tafel', plekbewijs, codenaam: 'Accountgast', lid: true,
    leeftijd: 18, leeftijdGeverifieerd: true };
  const account = k.sessie.schuifAan('ZAAK', 'Diner', { ...feiten, account: 'Accountgast' });
  assert.ok(account.sleutel); assert.equal(account.deelnemer.account, 'Accountgast');
  assert.equal(account.deelnemer.handle, 'Accountgast'); assert.equal(account.deelnemer.lid, true);
  assert.equal(account.deelnemer.leeftijd, 18); assert.equal(account.deelnemer.leeftijdGeverifieerd, true);
  const anoniem = k.sessie.schuifAan('ZAAK', 'Diner', feiten);
  assert.ok(anoniem.sleutel); assert.equal(anoniem.deelnemer.account, null);
  assert.equal(anoniem.deelnemer.handle, 'Gast ' + anoniem.deelnemer.nr);
  assert.equal(anoniem.deelnemer.lid, false); assert.equal(anoniem.deelnemer.leeftijdGeverifieerd, false);
});

test('Diner-accountloos: iedere bestaande sessie en betaald-bewijs herleest de exacte QR en rekeningcontext', () => {
  const wijzigingen = {
    rotatie: (k) => k.plekcode.geefUit('ZAAK', 'Diner', { vernieuw: true }),
    intrekking: (k) => k.plekcode.trekIn('ZAAK', 'Diner'),
    verval: (k, r) => { r.expiresAt = '2026-09-05T09:00:00.000Z'; },
    ontbrekendVerval: (k, r) => { delete r.expiresAt; },
    doel: (k, r) => { r.purpose = 'ander-doel'; },
    scope: (k, r) => { r.scope.plek = 'Andere tafel'; },
    soort: (k, r) => { r.soort = 'kamer'; },
    rekening: (k, r, aan) => { aan.rekening.kanaal = 'roomservice'; },
    club: (k) => { k.db.data.horeca.ZAAK.club = { tafels: { Diner: { tafel: 'Diner' } } }; }
  };
  for (const status of ['open', 'betaald']) for (const [naam, wijzig] of Object.entries(wijzigingen)) {
    const k = maakKern(), qr = k.plekcode.geefUit('ZAAK', 'Diner', { gastToegang: 'diner-tafel' });
    const bewijs = k.sessie.zaakBijToken(qr.token, { account: false });
    const voor = JSON.stringify(k.db.data), saves = k.saves();
    assert.equal(k.sessie.schuifAan('ZAAK', 'Diner', { soort: 'kamer', plekbewijs: bewijs,
      folioVan: () => ({}) }).status, 401, 'geen kamerrekening aanmaken vóór scopeweigering');
    assert.equal(JSON.stringify(k.db.data), voor); assert.equal(k.saves(), saves);
    const aan = k.sessie.schuifAan('ZAAK', 'Diner', { soort: 'tafel', plekbewijs: bewijs });
    assert.ok(aan.sleutel);
    aan.rekening.status = status;
    assert.ok(k.sessie.herken(aan.sleutel, { betaalbewijs: true }));
    wijzig(k, k.db.data.horeca.ZAAK.instel.qr.Diner, aan);
    assert.equal(k.sessie.herken(aan.sleutel, { betaalbewijs: true }), null, status + ': ' + naam);
    const herladen = maakKern(JSON.parse(JSON.stringify(k.db.data.horeca)));
    assert.equal(herladen.sessie.herken(aan.sleutel, { betaalbewijs: true }), null,
      'herstart herstelt geen ingetrokken of beschadigde Diner-toegang: ' + naam);
  }
});

test('Diner-accountloos: HTTP-instap herhaalt dezelfde nonce zonder tweede deelnemer of gebruik, ook bij maxUses één', async t => {
  // Echte gast-router en transportpoort; de opslagfixture stelt alleen het
  // bestaande gebruiksbudget in. Accountauth wordt hier niet nagebootst als succes.
  const k = maakKern(), web = require('../server/web'), app = web();
  k.zetKlok(new Date().toISOString());
  let saves = 0;
  app.use(web.json()); app.use(require('../server/lib/idem-poort')());
  app.use(require('../server/lib/dubbeltik').maakDubbeltik().middleware());
  require('../server/routes/gast')({ app, db: k.db, crypto, save: () => { saves++; },
    schoon: (s, n) => String(s || '').slice(0, n), findSupplier: () => ({ name: 'Diner', menu: [] }),
    // De volledige router monteert ook bezorgen. Deze proef voert geen
    // betaling uit; alleen die ongebruikte afhandeling wordt geregistreerd.
    rtgEten: { betaling: { registreerAfhandeling: (soort, afhandeling) => {
      assert.equal(soort, 'horeca-bestelling'); assert.equal(typeof afhandeling, 'function');
    } } },
    tooManyTries: () => false, noteFailedTry() {}, auth: (q, r) => r.status(401).json({ error: 'Geen account.' }) });
  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const post = (body, nonce) => fetch('http://127.0.0.1:' + server.address().port + '/api/gast/aanschuiven', {
    method: 'POST', headers: { 'Content-Type': 'application/json',
      ...(nonce !== undefined ? { 'Idempotency-Key': nonce } : {}) }, body: JSON.stringify(body)
  }).then(async r => ({ status: r.status, body: await r.json() }));
  const gevallen = [['Hex', 'header', crypto.randomBytes(16).toString('hex')], ['UUID', 'header', crypto.randomUUID()],
    ...['idem', 'idempotentieSleutel', 'idempotencyKey'].map(veld => [veld, veld, crypto.randomUUID()])];
  for (const [tafel, veld, nonce] of gevallen) {
    const qr = k.plekcode.geefUit('ZAAK', tafel, { gastToegang: 'diner-tafel' });
    const rij = k.db.data.horeca.ZAAK.instel.qr[tafel]; rij.maxUses = 1;
    const probeer = (sleutel, extra = {}) => post({ token: qr.token,
      ...(veld === 'header' ? {} : { [veld]: sleutel }), ...extra }, veld === 'header' ? sleutel : undefined);
    const voor = JSON.stringify(k.db.data), writes = saves;
    for (const zwak of ['', 'kort', '00000000-0000-1000-8000-000000000000']) {
      assert.equal((await probeer(zwak)).status, 400);
      assert.equal(JSON.stringify(k.db.data), voor); assert.equal(saves, writes);
    }
    const eerste = await probeer(nonce);
    assert.equal(eerste.status, 200, JSON.stringify(eerste.body));
    assert.ok(eerste.body.sleutel); assert.equal(rij.useCount, 1);
    const na = JSON.stringify(k.db.data), geschreven = saves;
    const her = await probeer(nonce);
    assert.equal(her.status, 200); assert.deepEqual(her.body, { ...eerste.body, herhaald: true });
    assert.equal(JSON.stringify(k.db.data), na); assert.equal(saves, geschreven);
    assert.equal((await probeer(nonce, { leeftijd: 25 })).status, veld === 'header' ? 409 : 404,
      'headerconflict blijft 409; een ander bodyverzoek blijft doorgelaten naar het uitgeputte QR-budget');
    assert.equal((await probeer(crypto.randomUUID())).status, 404,
      'een nieuwe opdracht houdt het uitgeputte gebruiksbudget');
    assert.equal(JSON.stringify(k.db.data), na); assert.equal(saves, geschreven);
    k.plekcode.trekIn('ZAAK', tafel);
    const ingetrokken = await probeer(nonce);
    assert.equal(ingetrokken.status, 404); assert.equal(ingetrokken.body.sleutel, undefined);
  }
});

test('de leveranciersdeur trekt in en roteert zonder de oude code te laten herleven', async (t) => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gast-qr-'));
  const { child, base } = await startServer({ env: { RTG_DATA_DIR: map, SMTP_URL: '' } });
  t.after(() => {
    try { child.kill('SIGKILL'); } catch (e) {}
    try { fs.rmSync(map, { recursive: true, force: true }); } catch (e) {}
  });
  const post = (pad, body, token) => fetch(base + pad, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {})
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  // de gast scant met een gratis account (eigenaarsbesluit 19 oktober 2026): de QR is een extra sleutel
  const klant = await registreerGratis(base);
  assert.ok(klant, 'een gratis account voor de gast');
  const roster = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const manager = roster.staff.find((x) => x.role === 'manager') || roster.staff[0];
  const medewerker = roster.staff.find((x) => x.role !== 'manager');
  if (medewerker) {
    const gewoneLogin = await post('/api/supplier/login', { code: 'KIKUNOI', staffId: medewerker.id, pin: '5678' });
    assert.ok(gewoneLogin.body.token);
    assert.equal((await post('/api/supplier/horeca/gast/qr', { tafel: 'NIET-MAG' }, gewoneLogin.body.token)).status, 403,
      'een gewone medewerker kan de bearer-deur niet vervangen');
  }
  const login = await post('/api/supplier/login', { code: 'KIKUNOI', staffId: manager.id, pin: '1234' });
  const auth = login.body.token;
  assert.ok(auth);

  const een = await post('/api/supplier/horeca/gast/qr', { tafel: 'L88' }, auth);
  assert.equal(een.status, 200);
  assert.ok(een.body.token && een.body.lifecycle.expiresAt);
  assert.equal((await post('/api/gast/tafel', { token: een.body.token }, klant.token)).status, 200);

  const zelfde = await post('/api/supplier/horeca/gast/qr', { tafel: 'L88' }, auth);
  assert.equal(zelfde.status, 200);
  assert.equal(zelfde.body.token, null);
  assert.equal(zelfde.body.pad, null);

  const intrek = await post('/api/supplier/horeca/gast/qr', { tafel: 'L88', intrek: true, reden: 'verloren' }, auth);
  assert.equal(intrek.status, 200);
  assert.ok(intrek.body.revokedAt);
  assert.equal((await post('/api/gast/tafel', { token: een.body.token }, klant.token)).status, 404);

  const twee = await post('/api/supplier/horeca/gast/qr', { tafel: 'L88', vernieuw: true }, auth);
  assert.equal(twee.status, 200);
  assert.notEqual(twee.body.token, een.body.token);
  assert.equal((await post('/api/gast/tafel', { token: twee.body.token }, klant.token)).status, 200);
});
