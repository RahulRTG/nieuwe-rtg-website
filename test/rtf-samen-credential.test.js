'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const sessie = (letter, gezin = 'GEZIN-A') => ({
  handle: 'rtf:' + gezin + ':' + letter,
  codenaam: 'Profiel ' + letter,
  g: { code: gezin }
});

function bouw(begin = {}, vrienden = new Set()) {
  const db = { data: { samenRtfKamers: JSON.parse(JSON.stringify(begin)) } };
  let rij = Promise.resolve();
  const bewerkCollectie = (naam, werk) => {
    assert.equal(naam, 'samenRtfKamers');
    const beurt = rij.then(() => {
      const kopie = JSON.parse(JSON.stringify(db.data.samenRtfKamers));
      const r = werk(kopie);
      db.data.samenRtfKamers = kopie;
      return r;
    });
    rij = beurt.then(() => undefined, () => undefined);
    return beurt;
  };
  const zijnVrienden = (a, b) => vrienden.has([a, b].sort().join('|'));
  const samen = require('../server/kern/samenrtf')({ db, save() {},
    bewerkCollectie, crypto, schoon: (v, n) => String(v || '').trim().slice(0, n),
    zijnVrienden }).samenRtf;
  return { db, samen, vrienden };
}

test('Foundation Samen geeft 128 bits eenmaal uit en bewaart alleen lifecycle-hash', async () => {
  const { db, samen } = bouw();
  const a = sessie('ouder');
  const uit = await samen.maak(a, 'rtf-samen-maak-0001');
  assert.match(uit.deelcode, /^RTFSAMEN\.[A-F0-9]{32}$/);
  assert.match(uit.kamer.id, /^rsk[a-f0-9]{32}$/);
  assert.equal(uit.kamer.code, undefined);
  assert.equal(uit.eenmalig, true);
  const opslag = JSON.stringify(db.data.samenRtfKamers);
  assert.equal(opslag.includes(uit.deelcode), false);
  assert.equal(opslag.includes('"gastheerGezin"'), false);
  assert.equal(opslag.includes('"gezin"'), false);
  assert.match(opslag, /"code_hash":"[a-f0-9]{64}"/);
  const t = Object.values(db.data.samenRtfKamers)[0].toegang;
  assert.equal(t.doel, 'foundationos-samen-kamer');
  assert.deepEqual(t.scope, ['rtf.samen.join']);
  assert.equal(t.max_gebruik, 11);

  const retry = await samen.maak(a, 'rtf-samen-maak-0001');
  assert.equal(retry.status, 409);
  assert.equal(retry.deelcode, undefined);
  assert.equal(Object.keys(db.data.samenRtfKamers).length, 1);
});

test('gezinspoort en teller claimen gelijktijdig precies elf plaatsen', async () => {
  const { db, samen } = bouw();
  const host = sessie('host');
  const uit = await samen.maak(host, 'rtf-samen-race-0001');
  const kandidaten = 'BCDEFGHIJKLM'.split('').map(x => sessie(x));
  const race = await Promise.all(kandidaten.map(s =>
    samen.doeMee(s, uit.deelcode)));
  assert.equal(race.filter(r => r.status === 200).length, 11);
  assert.equal(race.filter(r => r.status === 404).length, 1);
  const k = db.data.samenRtfKamers[uit.kamer.id];
  assert.equal(k.leden.length, 12);
  assert.equal(k.toegang.gebruik, 11);
  const winnaar = kandidaten.find(s => k.leden.some(l => l.handle === s.handle));
  const retry = await samen.doeMee(winnaar, uit.deelcode);
  assert.equal(retry.status, 200, 'een verloren succesantwoord kan veilig worden herhaald');
  assert.equal(retry.al, true);
  assert.equal(k.toegang.gebruik, 11);
});

test('vreemd gezin ziet geen codebestaan en ingetrokken vriendschap verliest toegang', async () => {
  const vrienden = new Set();
  const { samen } = bouw({}, vrienden);
  const host = sessie('host'), vreemd = sessie('vreemd', 'GEZIN-B');
  const uit = await samen.maak(host, 'rtf-samen-vriend-0001');
  assert.equal((await samen.doeMee(vreemd, uit.deelcode)).status, 404);
  vrienden.add([host.handle, vreemd.handle].sort().join('|'));
  const mee = await samen.doeMee(vreemd, uit.deelcode);
  assert.equal(mee.status, 200);
  vrienden.clear();
  assert.equal((await samen.staat(vreemd, uit.kamer.id)).status, 404,
    'de oude kamerlidmaatschap omzeilt een ingetrokken vriendschap niet');
  assert.equal((await samen.chat(vreemd, uit.kamer.id, 'mag niet',
    'rtf-samen-vreemd-chat')).status, 404);
});

test('rotatie, sluiting en veilige paden werken uitsluitend op kamer-id', async () => {
  const { db, samen } = bouw();
  const host = sessie('host'), kind = sessie('kind');
  const uit = await samen.maak(host, 'rtf-samen-pad-0001');
  await samen.doeMee(kind, uit.deelcode);
  assert.equal((await samen.zet(host, uit.kamer.id,
    '/apps/foundation/leren.html?token=geheim', 'Leren',
    'rtf-samen-zet-fout')).status, 400);
  assert.equal((await samen.zet(host, uit.kamer.id,
    '/apps/foundation/leren.html', 'Leren', 'rtf-samen-zet-0001')).status, 200);
  const zetRetry = await samen.zet(host, uit.kamer.id,
    '/apps/foundation/leren.html', 'Leren', 'rtf-samen-zet-0001');
  assert.equal(zetRetry.herhaald, true);
  assert.equal((await samen.zet(host, uit.kamer.id,
    '/apps/foundation/leren.html', 'Anders', 'rtf-samen-zet-0001')).status, 409,
    'dezelfde idem-sleutel kan niet aan andere inhoud worden gehangen');
  const chat = await samen.chat(kind, uit.kamer.id, 'Een bericht',
    'rtf-samen-chat-0001');
  assert.equal(chat.status, 200);
  const chatRetry = await samen.chat(kind, uit.kamer.id, 'Een bericht',
    'rtf-samen-chat-0001');
  assert.equal(chatRetry.herhaald, true);
  assert.equal(db.data.samenRtfKamers[uit.kamer.id].chat.length, 1);
  const nieuw = await samen.roteer(host, uit.kamer.id, 'rtf-samen-code-0001');
  assert.match(nieuw.deelcode, /^RTFSAMEN\.[A-F0-9]{32}$/);
  assert.notEqual(nieuw.deelcode, uit.deelcode);
  assert.equal((await samen.doeMee(sessie('laat'), uit.deelcode)).status, 404);
  const retry = await samen.roteer(host, uit.kamer.id, 'rtf-samen-code-0001');
  assert.equal(retry.status, 409);
  assert.equal(retry.deelcode, undefined);
  assert.equal((await samen.sluit(kind, uit.kamer.id)).status, 403);
  assert.equal((await samen.sluit(host, uit.kamer.id)).status, 200);
  assert.ok(db.data.samenRtfKamers[uit.kamer.id].toegang.ingetrokken_at);
  assert.equal((await samen.staat(kind, uit.kamer.id)).status, 404);
  assert.equal((await samen.doeMee(sessie('nieuw'), nieuw.deelcode)).status, 404);
});

test('zwakke legacykamers worden hash-only gemigreerd en hard gesloten', async () => {
  const oud = { ABC234: { code: 'ABC234', gastheer: 'rtf:GEZIN-A:oud',
    gastheerGezin: 'GEZIN-A', gastheerNaam: 'Oud', leden: [
      { handle: 'rtf:GEZIN-A:oud', gezin: 'GEZIN-A', codenaam: 'Oud' }
    ], chat: [], at: Date.now() } };
  const { db, samen } = bouw(oud);
  await samen.ruimOp();
  const tekst = JSON.stringify(db.data.samenRtfKamers);
  assert.equal(tekst.includes('ABC234'), false);
  assert.equal(tekst.includes('"gastheerGezin"'), false);
  assert.match(tekst, /"code_hash":"[a-f0-9]{64}"/);
  const k = Object.values(db.data.samenRtfKamers)[0];
  assert.match(k.id, /^rsk[a-f0-9]{32}$/);
  assert.ok(k.gesloten_at);
  assert.equal((await samen.doeMee(sessie('kind'), 'ABC234')).status, 404);
});

test('Foundation-browser bewaart alleen kamer-id en deelt nooit querycredentials', () => {
  const root = path.join(__dirname, '..');
  const bron = require('../scripts/bundel').bundel('apps/foundation/samen.js').toString('utf8');
  assert.match(bron, /localStorage\.setItem\(KAMERKEY, id\)/);
  assert.doesNotMatch(bron, /localStorage\.setItem\([^\n]*(?:deel)?[cC]ode/);
  assert.doesNotMatch(bron, /kamer\.code|k\.code|kamercode/);
  assert.doesNotMatch(bron, /location\.pathname\s*\+\s*location\.search/);
  assert.match(bron, /api\('mee', \{ deelcode: c \}\)/);
  const geheim = require('../server/lib/eenmalig-geheim-routes');
  for (const route of ['/api/rtf/samen/maak', '/api/rtf/samen/code'])
    assert.equal(geheim.isEenmalig('POST', route), true);
});

test('startup bindt Samen, boarding, WerkOS, sleutelwoorden, stemmen en partnercodes aan de migratiepoort', () => {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'server', 'server.js'), 'utf8');
  const bronnen = fs.readFileSync(path.join(__dirname, '..', 'server', 'opzet', 'toegangsmigratie-bronnen.js'), 'utf8');
  assert.match(bron, /\.\.\.require\('\.\/opzet\/toegangsmigratie-bronnen'\)\(\{ kernVan: \(\) => kern, salonVan: \(\) => salonClaimcode,/);
  assert.match(bronnen, /samen: \(\) => kernVan\(\)\.samenRtf\.migreerAlles\(\)/);
  assert.match(bronnen, /boarding: \(\) => kernVan\(\)\.lucht\.migreerBoardingPasses\(\)/);
  assert.match(bronnen, /werk: \(\) => kernVan\(\)\.bedrijf\.migreerSleutels\(bewerkCollectie\)/);
  assert.match(bronnen, /woorden: \(\) => kernVan\(\)\.swMigreer\(\)/);
  assert.match(bronnen, /stemmen: \(\) => require\('\.\/stemgeheim-overgang'\)\(\{[^}]*\}\)\(\)/);
  assert.match(bronnen, /partner: \(\) => kernVan\(\)\.partnerOudeCodes\.migreerOudeCodes\(\)/);
  assert.match(bron, /startPostgres:\s*startPostgresMetToegang/);
  assert.match(bron, /require\('\.\/opzet\/clusterbesturing'\)\(\{[^\n]*load, migreerLokaleToegang, initRealtime/);
  const cluster = fs.readFileSync(path.join(__dirname, '..', 'server', 'opzet', 'clusterbesturing.js'), 'utf8');
  assert.match(cluster, /load\(\); migreerLokaleToegang\(\); initRealtime\(\)/);
});

/* Gedragsbewijs van de echte coördinator: oude bronproeven keken alleen naar
   drie losse vlaggen. Die werden al groen vóór de WerkOS/partnercommits. */
const maakToegangsmigraties = require('../server/opzet/toegangsmigraties');
const migratieNamen = ['salon', 'samen', 'boarding', 'werk', 'woorden', 'stemmen', 'partner'];
function migratieProef(store = 'sqlite', afwijkend = {}) {
  const spoor = [];
  const staat = { motor: true, accounts: true };
  const opties = {
    store, motorKlaar: () => staat.motor, accountsKlaar: () => staat.accounts,
    startPostgres: async voorGereed => { await voorGereed(); spoor.push('duurzaam'); return true; }
  };
  for (const naam of migratieNamen) opties[naam] = () => { spoor.push(naam); };
  return { spoor, staat, poort: maakToegangsmigraties({ ...opties, ...afwijkend }) };
}

test('lokale toegang opent pas na zeven commits en volgt beide opslagmotoren', () => {
  const { poort, spoor, staat } = migratieProef();
  assert.equal(poort.opslagKlaar(), false);
  poort.migreerLokaleToegang();
  assert.deepEqual(spoor, migratieNamen);
  assert.equal(poort.opslagKlaar(), true);
  staat.motor = false;
  assert.equal(poort.opslagKlaar(), false);
  staat.motor = true; staat.accounts = false;
  assert.equal(poort.opslagKlaar(), false);
});

for (const naam of migratieNamen) {
  test('migratiefout sluit verkeer, ook bij hervatting: ' + naam, () => {
    let faal = false;
    const { poort } = migratieProef('sqlite', { [naam]: () => {
      if (faal) throw new Error('commit ' + naam);
    } });
    poort.migreerLokaleToegang();
    assert.equal(poort.opslagKlaar(), true);
    faal = true;
    assert.throws(() => poort.migreerLokaleToegang(), /commit/);
    assert.equal(poort.opslagKlaar(), false);
  });
  test('lokale migratie weigert iedere asynchrone commit: ' + naam, () => {
    const { poort } = migratieProef('sqlite', { [naam]: () => ({ then() {} }) });
    assert.throws(() => poort.migreerLokaleToegang(), /niet synchroon/);
    assert.equal(poort.opslagKlaar(), false);
  });
  test('PostgreSQL-migratiefout houdt verkeer dicht: ' + naam, async () => {
    const { poort } = migratieProef('postgres', { [naam]: async () => { throw new Error('commit'); } });
    await assert.rejects(poort.startPostgresMetToegang(), /commit/);
    assert.equal(poort.opslagKlaar(), false);
  });
}

test('PostgreSQL wacht op de laatste migratie, voorGereed en duurzame opslag', async () => {
  let vrijPartner, vrijCallback, vrijOpslag;
  const partnerWacht = new Promise(r => { vrijPartner = r; });
  const callbackWacht = new Promise(r => { vrijCallback = r; });
  const opslagWacht = new Promise(r => { vrijOpslag = r; });
  const { poort, spoor } = migratieProef('postgres', {
    partner: () => partnerWacht,
    startPostgres: async voorGereed => { await voorGereed(); await opslagWacht; return true; }
  });
  poort.migreerLokaleToegang(); // een lokale aanroep opent PostgreSQL nooit
  assert.equal(poort.opslagKlaar(), false);
  const start = poort.startPostgresMetToegang(() => callbackWacht);
  await new Promise(setImmediate);
  assert.deepEqual(spoor, migratieNamen.slice(0, -1));
  assert.equal(poort.opslagKlaar(), false);
  vrijPartner(); await new Promise(setImmediate);
  assert.equal(poort.opslagKlaar(), false);
  vrijCallback(); await new Promise(setImmediate);
  assert.equal(poort.opslagKlaar(), false);
  vrijOpslag();
  assert.equal(await start, true);
  assert.equal(poort.opslagKlaar(), true);
});

test('afgewezen PostgreSQL-start en falende voorGereed leveren geen gereedheid', async () => {
  const { poort } = migratieProef('postgres', { startPostgres: async () => false });
  assert.equal(await poort.startPostgresMetToegang(), false);
  assert.equal(poort.opslagKlaar(), false);
  const tweede = migratieProef('postgres').poort;
  await assert.rejects(tweede.startPostgresMetToegang(() => { throw new Error('accountcommit'); }), /accountcommit/);
  assert.equal(tweede.opslagKlaar(), false);
});

/* VERNIEUWEN (kern/bearercode-keten.js): de gastheer geeft op naam een verse
   deelcode uit met een eigen termijn en een verse teller. Wie al meedeed blijft
   lid; de oude code laat niemand meer binnen. */
test('een nieuwe deelcode is een vernieuwing: volgnummer, geschiedenis, eigen termijn', async () => {
  const { db, samen } = bouw();
  const host = sessie('host'), kind = sessie('kind');
  const uit = await samen.maak(host, 'rtf-samen-vernieuw-0001');
  await samen.doeMee(kind, uit.deelcode);
  const oud = db.data.samenRtfKamers[uit.kamer.id].toegang;
  const nieuw = await samen.roteer(host, uit.kamer.id, 'rtf-samen-vernieuw-0002');
  const k = db.data.samenRtfKamers[uit.kamer.id], t = k.toegang;
  assert.equal(t.rotatie, oud.rotatie + 1);
  assert.equal(t.geschiedenis.at(-1).soort, 'vernieuwd');
  assert.equal(t.geschiedenis.at(-1).door, 'Profiel host');
  assert.equal(t.geschiedenis.at(-1).einde_was, oud.expires_at);
  assert.equal(Date.parse(t.expires_at) - Date.parse(t.issued_at), 6 * 3600000);
  assert.ok(Date.parse(t.expires_at) >= Date.parse(oud.expires_at), 'een vernieuwing eindigt nooit eerder');
  assert.equal(t.gebruik, 0, 'de teller begint opnieuw');
  assert.ok(k.leden.some(l => l.handle === kind.handle), 'wie al meedeed blijft lid');
  assert.equal((await samen.doeMee(sessie('laat'), uit.deelcode)).status, 404);
  assert.equal((await samen.doeMee(sessie('later'), nieuw.deelcode)).status, 200);
});
