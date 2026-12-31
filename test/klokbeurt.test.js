/* EEN HUISKLOK LEGT ZIJN EIGEN BEURT VAST (server/lib/klokbeurt.js).

   Op PostgreSQL hoort elke wijziging bij een verzoek. Een klok heeft er geen, en zijn save()
   zette de opslag voor iedereen even dicht: met alle klokken versneld kreeg een gewoon lid op
   28 december 2026 bij 562 verzoeken 299 keer een 503 en 123 keer "laad opnieuw". Sindsdien is
   een beurt een eigen vastlegging, en daarmee kan een beurt ook BOTSEN en opnieuw lopen.

   Hier staan twee vragen: doet het bouwsteentje wat het zegt, en kan een tweede poging op de
   plekken die iets naar buiten doen geen kwaad (het archief, de vaste betalingen, een deur, een
   webhook, een mail). De commit is een double; de echte keten staat in de PostgreSQL-lijst. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const context = require('../server/db/verzoekcontext');
const { koppel, voer } = require('../server/db/achtergrondverzoek');
const { klokbeurt, nooitStil } = require('../server/lib/klokbeurt');
const { wachtOpWaarde } = require('./helper');

const conflict = () => Object.assign(new Error('botsing'), { code: 'PG_REQUEST_CONFLICT' });
/* Een opslag met een double als commit: `fouten` zijn de uitkomsten van de eerstvolgende commits. */
function opslag(fouten = []) {
  const spoor = [];
  koppel({ actief: () => true, commits: { teCommitten: c => c.opslaan,
    async commit() { const f = fouten.shift(); spoor.push(f ? 'mislukt' : 'vast'); if (f) throw f; } } });
  return spoor;
}
test.afterEach(() => koppel(null));
async function hoor(fn) {
  const oud = console.warn, regels = [];
  console.warn = (...a) => regels.push(a.join(' '));
  try { await fn(); } finally { console.warn = oud; }
  return regels;
}

test('een beurt heeft een eigen vastlegging, los van het verzoek waarin de klok ooit is gezet', async () => {
  const spoor = opslag(), verzoek = context.nieuw(null), klaar = [];
  await context.voer(verzoek, () => klokbeurt('proef', () => {
    assert.notEqual(context.huidige(), verzoek, 'niet in de context van dat verzoek');
    assert.equal(context.noteerSave(), true, 'deze save() heeft een eigenaar');
    return 7;
  }, { klaar: uit => { klaar.push(uit); spoor.push('klaar'); } }));
  assert.deepEqual(spoor, ['vast', 'klaar'], 'pas na de vastlegging is er iets te melden');
  assert.deepEqual(klaar, [7]);
  assert.equal(verzoek.opslaan, false, 'en het verzoek zelf heeft niets te bewaren gekregen');
  context.sluit(verzoek);
});

test('is er niets te doen, dan begint er geen beurt', async () => {
  const spoor = opslag();
  let keren = 0;
  await klokbeurt('proef', () => { keren++; }, { als: () => false });
  assert.equal(keren, 0);
  await klokbeurt('proef', () => { keren++; context.noteerSave(); }, { als: () => true });
  assert.equal(keren, 1); assert.deepEqual(spoor, ['vast']);
});

test('een botsing krijgt een tweede poging; blijft het mis, dan zegt de klok dat en valt hij niet om', async () => {
  let spoor = opslag([conflict()]), keren = 0, klaar = 0;
  await klokbeurt('proef', () => { keren++; context.noteerSave(); }, { klaar: () => klaar++ });
  assert.deepEqual([keren, klaar], [2, 1], 'twee keer gerekend, een keer gemeld');
  assert.deepEqual(spoor, ['mislukt', 'vast']);

  opslag([conflict(), conflict()]);
  const gemeld = [];
  assert.deepEqual(await hoor(() => klokbeurt('proef', () => context.noteerSave(), { klaar: () => klaar++, fout: e => gemeld.push(e.code) })), []);
  assert.deepEqual(gemeld, ['PG_REQUEST_CONFLICT']); assert.equal(klaar, 1, 'niets te melden over een beurt die er niet staat');

  opslag([new Error('schijf vol')]);
  assert.match((await hoor(() => klokbeurt('proef', () => context.noteerSave())))[0], /\[proef\].*niet vastgelegd.*schijf vol/);
});

test('schreef een andere server net hetzelfde, dan rekent de tweede poging met de stand van die server', async t => {
  const { metPoort, db } = require('./lib/verzoekopslag');
  const o = metPoort(t, { plank: { voorraad: 5 } }), gezien = [];
  const koop = p => { p.voorraad -= 1; };
  await klokbeurt('proef', () => {
    gezien.push(db.data.plank.voorraad);
    koop(db.data.plank); context.noteerSave();
    if (gezien.length === 1) o.ander('plank', koop);   // de melding daarvan is hier nog niet aangekomen
  });
  assert.deepEqual([gezien, o.bewaard('plank').voorraad], [[5, 4], 3], 'op de oude stand botste de tweede poging net zo hard');
});

test('een foutafhandeling die zelf omvalt, sleept het proces niet mee', async () => {
  const regels = await hoor(() => nooitStil('proef', () => { throw new Error('eerste'); }, { fout: () => { throw new Error('tweede'); } }));
  assert.equal(regels.length, 1); assert.match(regels[0], /eerste/, 'de oorzaak staat in het log, niet het struikelen erover');
});

test('het archief: botst het vastleggen, dan staat een bestelling toch maar een keer op schijf', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-archiefbeurt-'));
  try {
    const lang = new Date(Date.now() - 900 * 86400000).toISOString();
    const db = { writable: true, data: { orders: [{ ref: 'A1', status: 'opgehaald', at: lang },
      { ref: 'A2', status: 'bezorgd', at: lang }, { ref: 'B1', status: 'nieuw', at: lang }] } };
    const begin = JSON.stringify(db.data.orders);
    const archief = require('../server/archief')({ db, save() { context.noteerSave(); }, DATA_DIR: map });
    opslag([conflict()]);
    // de context van een botsende beurt gaat weg: de levende lijst staat er bij de tweede poging weer zoals hij was
    let poging = 0;
    await klokbeurt('archief', () => { if (poging++) db.data.orders = JSON.parse(begin); return archief.archiveerNu(); });
    assert.equal(poging, 2);
    const regels = fs.readdirSync(path.join(map, 'archief')).filter(f => f.startsWith('orders-'))
      .flatMap(f => fs.readFileSync(path.join(map, 'archief', f), 'utf8').trim().split('\n')).map(r => JSON.parse(r).ref);
    assert.deepEqual(regels.sort(), ['A1', 'A2'], 'geen dubbele bon in het maandbestand');
    assert.deepEqual(db.data.orders.map(o => o.ref), ['B1']);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* EEN STAP DIE NIET VASTKOMT: op PostgreSQL gaat zijn werkkopie weg. `terugdraaien` doet dat hier
   na, want de double hierboven heeft alleen een commit en geen kopie. */
function terugdraaien(data, mislukt) {
  return async fn => {
    const begin = JSON.stringify(data);
    const uit = await fn();
    if (!mislukt()) return uit;
    for (const k of Object.keys(data)) delete data[k];
    Object.assign(data, JSON.parse(begin));
    return undefined;
  };
}

test('de vaste betalingen: een termijn die niet vastkomt, houdt de andere niet op en komt terug', async () => {
  const dag = 86400000, nu = 100 * dag, data = { bankTerugkerend: [
    { id: 'A', vanIban: 'V1', naarIban: 'N', centen: 100, interval: 'week', actief: true, volgendeAt: nu - 8 * dag },
    { id: 'B', vanIban: 'V2', naarIban: 'N', centen: 200, interval: 'week', actief: true, volgendeAt: nu - dag }] };
  const geboekt = [];
  const { bankIncassoRonde } = require('../server/kern/bank/incasso')({ db: { data }, save() {}, crypto: require('crypto'),
    schoon: s => s, nu: () => nu, d: () => data, rekMeta: () => ({}), metIdem: async (s, a, fn) => fn(),
    boekAsync: async o => { geboekt.push(o.van); return { ok: true }; } });
  let keer = 0;
  const uit = await bankIncassoRonde({ stap: terugdraaien(data, () => ++keer === 1) });
  // A is een week achter en heeft twee termijnen staan: de eerste komt niet vast, dan is A klaar voor deze ronde
  assert.deepEqual(geboekt, ['V1', 'V2']);
  assert.deepEqual([uit.uitgevoerd, uit.bedragCenten], [1, 200], 'wat er niet staat, telt de ronde ook niet mee');
  assert.equal(data.bankTerugkerend.find(t => t.id === 'A').volgendeAt, nu - 8 * dag, 'A is nog steeds aan de beurt');
  geboekt.length = 0;
  await bankIncassoRonde();
  assert.deepEqual(geboekt, ['V1', 'V1'], 'en de volgende ronde haalt precies de twee van A in, niet nog eens die van B');
});

test('de betaalopdrachten: ieder een eigen stap, en wat intussen anders beslist is gaat niet alsnog weg', async () => {
  const data = {}, rail = [];
  const op = require('../server/kern/betaalopdracht')({ d: () => data, save() {}, crypto: require('crypto'), nu: () => 5000,
    maxPogingen: 3, backoffMs: [1], log: { warn() {} },
    railInzenden: async o => { rail.push(o.bron); return { id: 'R' + rail.length, status: 'ingepland' }; } });
  op.registreerTeruggang('sepa-uit', async () => ({ ok: true, boeking: { id: 'T' } }));
  for (const bron of ['een', 'twee', 'drie']) op.maak({ soort: 'sepa-uit', centen: 100, bron, bestemming: 'NL91ABNA0417164300', ledgerRef: 'L-' + bron, oms: 'x' });
  const drie = data.betaalOpdrachten.find(o => o.bron === 'drie').id;
  let keer = 0;
  await op.ronde({ stap: async fn => {
    // de eerste stap loopt; tijdens die stap trekt iemand opdracht drie in
    const uit = await fn();
    if (++keer === 1) data.betaalOpdrachten = data.betaalOpdrachten.map(o => o.id === drie ? { ...o, status: 'TERUGGEBOEKT' } : { ...o });
    return uit;
  } });
  assert.equal(rail.length, 2); assert.ok(!rail.includes('drie'), 'de ronde kijkt per opdracht opnieuw hoe hij ervoor staat');
});

test('de slimme deur: het slot blijft proberen tot hij dicht is, en meldt het pas dan', async () => {
  const deuren = [{ id: 'd1', locked: true }], seinen = [];
  const zaak = { code: 'HUIS', doors: deuren };
  opslag([new Error('schijf vol')]);
  const oud = console.warn, echt = global.setTimeout; console.warn = () => {};
  // de herhaling komt na drie seconden; hier meteen
  global.setTimeout = (fn, ms, ...r) => echt(fn, Math.min(ms, 5), ...r);
  try {
    const open = require('../server/kern/leverancier/slimdeur')({ save() { context.noteerSave(); }, DOOR_RELOCK_MS: 1,
      findSupplier: c => c === 'HUIS' ? zaak : null, sseToSupplier: (code, soort, w) => seinen.push([code, w.scope, deuren[0].locked]) });
    // de double heeft geen werkkopie: na de mislukte poging staat de deur hier met de hand weer open
    let poging = 0;
    const kern = zaak.doors;
    Object.defineProperty(zaak, 'doors', { get() { if (++poging === 2) kern[0].locked = false; return kern; } });
    open(zaak, kern[0], 'gast');
    assert.equal(kern[0].locked, false); assert.equal(kern[0].lastBy, 'gast');
    await wachtOpWaarde(() => seinen.length === 2, { wat: 'het tweede sein' });
  } finally { console.warn = oud; global.setTimeout = echt; }
  assert.deepEqual(seinen, [['HUIS', 'doors', false], ['HUIS', 'doors', true]], 'een keer open en een keer dicht, niet voor de mislukte poging');
});

test('een sessie opzoeken buiten een verzoek: vernieuwen en verlopen krijgen een eigen beurt', async () => {
  // vlak voor elk live bericht kijkt de server of de ontvanger nog is ingelogd; daar loopt geen verzoek van hem
  const { maakSessies, tokenHash } = require('../server/kern/sessies');
  const db = { data: { sessions: {} } }, h = tokenHash('tok'), spoor = opslag();
  let zonderEigenaar = 0;
  const s = maakSessies({ db, crypto: require('crypto'), save() { if (!context.noteerSave()) zonderEigenaar++; } });
  const zet = uur => { db.data.sessions[h] = { tier: 'kantoor', at: new Date(Date.now() - uur * 3600000).toISOString() }; s.herbouwSessions(); };
  const vers = () => Date.now() - Date.parse((db.data.sessions[h] || {}).at) < 60000;
  zet(2);
  assert.ok(Array.from({ length: 10 }, () => s.sessionFor('tok')).every(Boolean), 'tien berichten tegelijk: de sessie leeft');
  await wachtOpWaarde(() => spoor.length, { wat: 'de vastlegging' });
  assert.deepEqual([spoor, vers(), zonderEigenaar], [['vast'], true, 0], 'een keer vernieuwd, met een eigenaar');

  zet(2); delete db.data.sessions[h];
  assert.ok(s.sessionFor('tok')); await new Promise(setImmediate);
  assert.deepEqual([db.data.sessions, spoor.length], [{}, 1], 'intussen uitgelogd op een andere server: vernieuwen zet hem niet terug');

  zet(2);
  const verzoek = context.nieuw(null);
  context.voer(verzoek, () => assert.ok(s.sessionFor('tok')));
  assert.deepEqual([verzoek.opslaan, spoor.length, vers()], [true, 1, true], 'in een verzoek gaat het met dat verzoek mee');
  context.sluit(verzoek);

  zet(31 * 24);
  assert.equal(s.sessionFor('tok'), null);
  await wachtOpWaarde(() => spoor.length === 2, { wat: 'het opruimen' });
  assert.deepEqual([db.data.sessions, zonderEigenaar], [{}, 0], 'verlopen: weg, met een eigenaar');
});

test('post van buiten: een bericht aan drie ontvangers is een vastlegging, en "aangenomen" komt pas daarna', async () => {
  const { neemVoorAllen } = require('../server/smtp-in-data');
  const spoor = opslag(), kreeg = [];
  const aanname = { neemAan: async b => { kreeg.push(b.envelopeNaar); context.noteerSave(); return { ok: true, naar: b.envelopeNaar }; } };
  const uit = await neemVoorAllen(aanname, ['a@rtg', 'b@rtg', 'c@rtg'], { ruw: 'hoi' });
  assert.deepEqual(uit.map(r => r.naar), ['a@rtg', 'b@rtg', 'c@rtg']); assert.deepEqual(spoor, ['vast']);
  // komt het niet vast, dan geen "aangenomen": de fout gaat naar het gesprek, en dat zegt 451
  opslag([new Error('klem')]);
  await assert.rejects(neemVoorAllen(aanname, ['a@rtg'], { ruw: 'hoi' }), /klem/);
});

test('de meldingenronde: ieder lid met iets nieuws een eigen vastlegging, en de rest geen', async () => {
  const spoor = opslag([null, conflict(), conflict()]), gepusht = [];
  const ronde = require('../server/kern/fluister/pushronde')({ leden: () => new Set(['a', 'b', 'c', 'd']),
    maakSeintjesIndex: () => ({}), nieuweVoor: k => k === 'd' ? [] : ['iets'],
    fluisterPush: k => { gepusht.push(k); context.noteerSave(); return { gepusht: 1 }; } });
  const regels = await hoor(async () => assert.deepEqual(await ronde(), { ok: true, gepusht: 2 }));
  assert.deepEqual(gepusht, ['a', 'b', 'b', 'c'], 'b botst twee keer; c komt er gewoon na, d heeft niets');
  assert.deepEqual(spoor, ['vast', 'mislukt', 'mislukt', 'vast']); assert.match(regels[0], /\[fluister\]/);
});

test('de meldingenronde: wie Rahul gebruikt doet mee, en wie zijn paspoort bijna verloopt ook', async () => {
  opslag();
  const { dagenTot, vandaag, plusDagen } = require('../server/kern/fluister/datumtaal'), gekregen = [];
  const paspoort = dagen => ({ paspoort: { vervaldatum: plusDagen(dagen) } });
  const fluister = { gebruikt: { weetjes: [], focus: {} } };
  const db = { data: { fluister, onboarding: { profielen: { gebruikt: paspoort(20), verloopt: paspoort(100), later: paspoort(400), leeg: {} } } } };
  const van = k => fluister[k] || (fluister[k] = { weetjes: [], focus: {} });
  const { fluisterPushAlle } = require('../server/kern/fluister/seintjes')({ db, save() { context.noteerSave(); }, nu: () => 'nu', van, kijk: k => fluister[k] || { weetjes: [], focus: {} },
    dagenTot, vandaag, datumUit: () => null, wanneer: () => '', notify: (k, m) => gekregen.push(k + ': ' + m.body.split(' (')[0]) });
  assert.deepEqual(await fluisterPushAlle(), { ok: true, gepusht: 2 });
  assert.deepEqual(gekregen, ['gebruikt: Je paspoort verloopt deze maand', 'verloopt: Je paspoort verloopt over ~6 maanden']);
  assert.deepEqual(Object.keys(fluister), ['gebruikt', 'verloopt'], 'wie niets te melden heeft krijgt geen profiel');
  assert.deepEqual(await fluisterPushAlle(), { ok: true, gepusht: 0 }, 'elk bericht gaat een keer uit');
});

test('de tafels: de ronde wacht op het geld, en een lezer krijgt er een eigen beurt voor na zijn vastlegging', async () => {
  const spoor = [], rij = id => ({ id, supplierCode: 'Z', customerKey: 'k', customerCodename: 'VOS', status: 'geannuleerd', datum: '2026-03-02', tijd: '20:00',
    aanbetaling: { centen: 2000, betaaldAt: '2026-03-01T10:00:00.000Z', codenaam: 'VOS', terug: { centen: 2000, reden: 'proef' } } });
  const data = { reserveringen: [rij('A')] }, eigenaren = [];
  const pay = { ontvangstZaak: () => null, kasZonderBon: () => [], terugZaak: async a => {
    const c = context.huidige(); await new Promise(setImmediate);
    eigenaren.push(c); spoor.push('terug ' + a.ref); return { ok: true, terugCenten: a.centen }; } };
  const deps = { db: { data }, save() { context.noteerSave(); }, findSupplier: () => ({ code: 'Z', settings: {}, tables: [] }), payVan: () => pay, codenaamVan: () => 'VOS',
    ...Object.fromEntries(['notify', 'notifySupplier', 'sseToCustomer', 'sseToSupplier', 'sseToOffice', 'id', 'nu', 'vandaag'].map(k => [k, () => 'x'])) };
  const { tafelHerstel, mijnReserveringen } = require('../server/kern/ervaring/tafels')(deps);
  koppel({ actief: () => true, commits: { teCommitten: c => c.opslaan, async commit() { spoor.push('vast'); } } });

  await tafelHerstel.einde.tafelronde();
  assert.deepEqual(spoor, ['terug A', 'vast'], 'de vastlegging komt na het geld en niet ervoor');
  assert.ok(data.reserveringen[0].aanbetaling.terug.at);

  spoor.length = 0; data.reserveringen.push(rij('B'));
  const verzoek = context.nieuw(null);
  await context.voer(verzoek, async () => {
    mijnReserveringen('k');
    await new Promise(setImmediate); await new Promise(setImmediate);
    assert.deepEqual(spoor, [], 'zolang het verzoek loopt beweegt er geen geld');
    context.draaiNaCommit(verzoek);
  });
  context.sluit(verzoek);
  await wachtOpWaarde(() => spoor.includes('vast'), { wat: 'de beurt na het verzoek' });
  assert.deepEqual(spoor, ['terug B', 'vast']);
  assert.ok(eigenaren.every(c => c && c !== verzoek), 'elke boeking heeft een eigen eigenaar');
});
