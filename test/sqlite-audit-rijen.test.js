'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const proef = require('./lib/audit-rijen-fixture');
const deur = require('./lib/projectie-deur');
const keten = require('../server/lib/keten');
const regel = pad => ({ wie: 'persoon', methode: 'POST', pad, status: 200 });
const journaal = p => require('../server/kern/command/journaal').maakJournaal({ db: p.db, save: p.save, crypto: require('node:crypto'), auditOpslag: p.save.audit.open('apiSpoor') });

test('migratie bewaart hashloze regels, volgorde, teller en onbekende metadata; nieuwe append gebruikt de geketende kop', t => {
  const oud = keten.schakel({ at: '2026-09-01', pad: '/oud' }, null, 7);
  /* Hashloze regels van VOOR de keten staan ONDER de oudste geketende regel
     (nieuwste-eerst); een hashloze regel daarboven is sinds audit P1-2 een
     breuk en geen erfenis (lib/keten.js). */
  const bron = [oud, { at: '2026-08-31', pad: '/legacy' }];
  const p = proef(t, { handelingLog: bron, apiSpoor: { eigenMeta: { behoud: true }, commandJournaalTotaal: 91 } });
  const h = p.handeling(), j = journaal(p);
  assert.deepEqual(p.lees('handelingLog'), bron);
  const r = h.noteer(regel('/nieuw'));
  assert.equal(r.nr, 8); assert.equal(r.vorige, oud.hash);
  assert.equal(h.ketenstand().zonderKeten, 1); assert.equal(h.ketenstand().ok, true);
  j.noteer({ actor: 'a', actie: 'een' });
  assert.equal(p.lees('apiSpoor').commandJournaalTotaal, 92);
  assert.deepEqual(p.lees('apiSpoor').eigenMeta, { behoud: true });
  assert.equal(p.conn.prepare("SELECT COUNT(*) n FROM kv WHERE key IN ('handelingLog','apiSpoor')").get().n, 0);
});

test('auditprojectie weigert directe mutatie; vervanging met gelijke lengte blijft een echte opslagactie', t => {
  const p = proef(t), h = p.handeling(); h.noteer(regel('/een'));
  const l = p.db.data.handelingLog;
  assert.throws(() => { l[0].pad = '/vervalst'; }, /alleen leesbaar/);
  assert.throws(() => { delete l[0].wie; }, /alleen leesbaar/);
  assert.throws(() => l.splice(0, 1), /alleen leesbaar/);
  const versie = () => p.conn.prepare("SELECT versie FROM audit_meta WHERE naam='handelingLog'").get().versie;
  const v = versie(); p.db.data.handelingLog = [...l]; p.save();
  assert.equal(versie(), v, 'retentierapport met identieke nieuwe array herschrijft niet');
  p.db.data = { ...p.db.data, handelingLog: [{ at: '2026-01-01', pad: '/vervangen' }] }; p.save();
  assert.equal(p.lees('handelingLog')[0].pad, '/vervangen');
  p.db.data.handelingLog = []; p.save();
  assert.deepEqual(p.lees('handelingLog'), []);
  const terug = p.kind("const d=require('./server/db/sqlite').loadSqlite(); console.log(JSON.stringify(d.handelingLog));");
  assert.equal(terug.status, 0, terug.stderr); assert.deepEqual(JSON.parse(terug.stdout), []);
});

test('bundel publiceert pas na commit; ids en tijden blijven stabiel bij opnieuw bepalen van de ketenkop', async t => {
  const p = proef(t), h = p.handeling(), j = journaal(p); let resultaat;
  await p.bijeen(async () => {
    h.noteer(regel('/een')); resultaat = j.noteer({ actor: 'a', actie: 'een' });
    assert.equal(j.aantal(), 1); assert.equal(h.lijst().totaal, 1);
    assert.equal(p.lees('apiSpoor').commandJournaalTotaal, 0); assert.equal(p.lees('handelingLog').length, 0);
    assert.equal(p.db.data.handelingLog.length, 0, 'de gedeelde projectie bevat geen ongecommitteerde preview');
    p.db.data.ander.waarde = 2; p.save();
  }, { duurzaam: true });
  assert.deepEqual(p.lees('apiSpoor').commandJournaal[0], resultaat);
  assert.equal(p.lees('apiSpoor').commandJournaalTotaal, 1); assert.equal(p.lees('handelingLog').length, 1);
  assert.equal(p.lees('ander').waarde, 2); assert.equal(j.controleer().heel, true);
});

// De snelle toevoeging in de bundel wikkelt de voorlopige lezing (audit-stage.js, LOS GEWIKKELD). Bij handelingLog
// is die lezing de lijst zelf, al gewikkeld; bij apiSpoor een nieuw object om de lijst, dat alleen deze wikkel dicht houdt.
test('binnen een bundel is de voorlopige lezing alleen leesbaar, ook die van een journaal als object (apiSpoor)', async t => {
  const p = proef(t, { apiSpoor: { eigenMeta: 'blijft' } }), a = p.save.audit.open('apiSpoor'), hl = p.save.audit.open('handelingLog');
  a.append(() => ({ actie: 'voor' })); hl.append(() => ({ pad: '/voor' }));
  await p.bijeen(async () => {
    a.append(() => ({ actie: 'een' })); hl.append(() => ({ pad: '/een' }));
    const va = a.view(), vh = hl.view();
    assert.equal(va.commandJournaalTotaal, 2, 'de voorlopige lezing draagt de nieuwe regel'); assert.equal(vh.length, 2);
    for (const [v, wat] of [[va, 'apiSpoor'], [va.commandJournaal, 'de lijst van apiSpoor'], [vh, 'handelingLog']]) {
      assert.throws(() => { v.erbij = 1; }, /alleen leesbaar/, wat + ': een veld erbij');
      assert.throws(() => Object.defineProperty(v, 'erbij', { value: 1 }), /alleen leesbaar/, wat + ': defineProperty');
      assert.equal(Object.hasOwn(v, 'erbij'), false, wat);
    }
    assert.throws(() => { va.commandJournaalTotaal = 99; }, /alleen leesbaar/);
    assert.throws(() => { va.eigenMeta = 'anders'; }, /alleen leesbaar/);
  });
  const na = p.lees('apiSpoor');
  assert.equal(na.commandJournaalTotaal, 2); assert.equal(na.eigenMeta, 'blijft'); assert.equal(Object.hasOwn(na, 'erbij'), false);
  assert.deepEqual(p.lees('handelingLog').map(r => r.pad).sort(), ['/een', '/voor']);
});

test('commitfout laat rijopslag en leesprojectie ongemoeid; een nieuwe poging legt precies één effect vast', t => {
  const p = proef(t), h = p.handeling();
  const proto = DatabaseSync.prototype, exec = proto.exec; let fail = true;
  const fout = t.mock.method(proto, 'exec', function(sql) { if (sql === 'COMMIT' && fail) { fail = false; throw new Error('commitfout'); } return exec.call(this, sql); });
  assert.throws(() => h.noteer(regel('/een')), /commitfout/);
  assert.equal(p.lees('handelingLog').length, 0); assert.equal(p.db.data.handelingLog.length, 0);
  fout.mock.restore(); h.noteer(regel('/een'));
  assert.equal(p.lees('handelingLog').length, 1); assert.equal(h.ketenstand().ok, true);
});

test('actorwissing herschrijft atomair, behoudt metadata en teller, en laat geen actor in live SQL/KV achter', async t => {
  const p = proef(t, { apiSpoor: { eigenMeta: 'blijft' } }), j = journaal(p);
  j.noteer({ actor: 'te-wissen', actie: 'een' }); j.noteer({ actor: 'andere', actie: 'twee' });
  let resultaat;
  await p.bijeen(() => {
    resultaat = j.wisActor('te-wissen');
    assert.equal(p.lees('apiSpoor').commandJournaal[0].actor, 'te-wissen');
  });
  assert.equal(resultaat.geraakt, 1); assert.equal(j.controleer().heel, true);
  const v = p.lees('apiSpoor'); assert.equal(v.eigenMeta, 'blijft'); assert.equal(v.commandJournaalTotaal, 3);
  assert.equal(v.commandJournaal[0].actor, 'gewist'); assert.equal(v.commandJournaal.at(-1).actie, 'wissing in het spoor');
  assert.ok(!JSON.stringify(p.conn.prepare('SELECT * FROM audit_rij').all()).includes('te-wissen'));
  assert.ok(!JSON.stringify(p.conn.prepare('SELECT * FROM kv').all()).includes('te-wissen'));
});

test('losse schrijvers bouwen op dezelfde SQL-kop; een lopende bundel verliest de externe regel niet', async t => {
  const p = proef(t), h = p.handeling(), j = journaal(p); let preview;
  await p.bijeen(() => {
    h.noteer(regel('/lokaal')); preview = j.noteer({ actor: 'lokaal', actie: 'lokaal' });
    const r = p.kind(`const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
      require('./server/lib/handelingsspoor')({db:p.db,save:p.save}).noteer({wie:'extern',methode:'POST',pad:'/extern',status:200});
      require('./server/kern/command/journaal').maakJournaal({db:p.db,save:p.save,crypto:require('crypto'),auditOpslag:p.save.audit.open('apiSpoor')}).noteer({actor:'extern',actie:'extern'});`);
    assert.equal(r.status, 0, r.stderr);
  });
  assert.equal(h.ketenstand().ok, true); assert.equal(j.controleer().heel, true);
  assert.deepEqual(p.lees('handelingLog').map(r => r.pad), ['/lokaal', '/extern']);
  const a = p.lees('apiSpoor'); assert.equal(a.commandJournaalTotaal, 2);
  assert.deepEqual(a.commandJournaal.map(r => r.actor), ['extern', 'lokaal']);
  assert.deepEqual(a.commandJournaal[1], preview);
});

test('SQL-tampering wordt na herstart als ketenbreuk gevonden', t => {
  const p = proef(t), h = p.handeling(); h.noteer(regel('/een')); h.noteer(regel('/twee'));
  const row = p.conn.prepare("SELECT nr,waarde FROM audit_rij WHERE naam='handelingLog' ORDER BY nr LIMIT 1").get();
  const val = JSON.parse(row.waarde); val.pad = '/vervalst';
  p.conn.prepare("UPDATE audit_rij SET waarde=? WHERE naam='handelingLog' AND nr=?").run(JSON.stringify(val), row.nr);
  const r = p.kind("const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();console.log(JSON.stringify(require('./server/lib/handelingsspoor')({db:p.db,save:p.save}).ketenstand()));");
  assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).ok, false);
});

test('rijen en metadata gebruiken bestaande versleuteling; oude schrijvers worden geweigerd', t => {
  const p = proef(t, { apiSpoor: { geheim: 'metadata' } }, require('node:crypto').randomBytes(32).toString('hex'));
  const h = p.handeling(), j = journaal(p); h.noteer(regel('/een')); j.noteer({ actor: 'a', actie: 'een' });
  for (const r of p.conn.prepare('SELECT waarde FROM audit_rij').all()) assert.match(r.waarde, /^RTGENC1:/);
  for (const r of p.conn.prepare('SELECT extra FROM audit_meta').all()) assert.match(r.extra, /^RTGENC1:/);
  assert.equal(p.lees('apiSpoor').geheim, 'metadata');
  assert.throws(() => p.conn.prepare('INSERT INTO kv(key,val,ver) VALUES(?,?,?)').run('apiSpoor', '{}', 99), /stop oude schrijvers/);
});

test('offline rollback materialiseert voor oude reader en herimport behoudt wijzigingen van de oude release', t => {
  const p = proef(t), h = p.handeling(), j = journaal(p); h.noteer(regel('/een')); j.noteer({ actor: 'a', actie: 'een' });
  const voor = { h: p.lees('handelingLog'), a: p.lees('apiSpoor') };
  const r = p.kind(`const {DatabaseSync}=require('node:sqlite');const k=new DatabaseSync(process.env.RTG_DATA_DIR+'/store.db');
    console.log(JSON.stringify(require('./server/db/audit-compat').materialiseer(k,require('./server/kluis'))));k.close();`);
  assert.equal(r.status, 0, r.stderr); assert.deepEqual(JSON.parse(r.stdout), { collecties: 2, regels: 2 });
  const old = p.kind(`const {DatabaseSync}=require('node:sqlite');const k=new DatabaseSync(process.env.RTG_DATA_DIR+'/store.db');
    const a=JSON.parse(k.prepare("SELECT val FROM kv WHERE key='apiSpoor'").get().val);
    const h=JSON.parse(k.prepare("SELECT val FROM kv WHERE key='handelingLog'").get().val);
    console.log(JSON.stringify({a,h}));a.oudeRelease='bewaard';k.prepare("UPDATE kv SET val=?,ver=ver+1 WHERE key='apiSpoor'").run(JSON.stringify(a));k.close();`);
  assert.equal(old.status, 0, old.stderr); assert.deepEqual(JSON.parse(old.stdout), voor);
  const nieuw = p.kind("const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();p.save.audit.open('apiSpoor');console.log(JSON.stringify(p.db.data.apiSpoor));");
  assert.equal(nieuw.status, 0, nieuw.stderr); assert.equal(JSON.parse(nieuw.stdout).oudeRelease, 'bewaard');
  assert.deepEqual(JSON.parse(nieuw.stdout).commandJournaal, voor.a.commandJournaal);
});

/* DE KETENCONTROLE OVER DE RIJOPSLAG ONTHOUDT WAT NIET KAN VERANDEREN
   (server/kern/command/journaal-lezing.js, controleer en rekenVoor).

   Het API-spoor rekende bij iedere vraag alle 5000 regels na: 33 tot 63 ms op
   de lus in de storm van 16 december 2026. Nu wordt een regel in een
   onveranderlijke pagina een keer nagerekend. De toetsen hieronder houden de
   CONTROLE vast en niet de snelheid alleen: elk oordeel wordt naast `naslag`
   gelegd, de controle zoals zij er stond, regel voor regel. En wel twee keer
   (`naast`): over de lijst die de LEZER krijgt, want dat is wat de oude
   controle las en wat recent() en de route uitdelen, en over wat er werkelijk
   in SQLite staat (p.lees leest de tabel zelf en niet de projectie). Alleen
   naast SQL leggen zegt niets over een projectie die iets anders uitdeelt dan
   er staat, en precies daar zat de fout die de eerste versie doorliet. */
const ZEGEL = v => require('node:crypto').createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 32);
function naslag(rijen) {
  let vorig = rijen.length ? rijen[0].vorig : null;
  for (const r of rijen) {
    const { zegel, ...zonder } = r;
    if (zonder.vorig !== vorig) return { heel: false, bij: r.id, waarom: 'de verwijzing naar de vorige regel klopt niet' };
    if (ZEGEL(zonder) !== zegel) return { heel: false, bij: r.id, waarom: 'de regel is gewijzigd na het noteren' };
    vorig = zegel;
  }
  return { heel: true, regels: rijen.length };
}
const lezer = p => p.save.audit.open('apiSpoor').view().commandJournaal;
function naast(p, j, wat) {
  const uit = j.controleer();
  assert.deepEqual(uit, naslag(lezer(p)), wat + ': het oordeel van de oude controle over de lijst van de lezer');
  if (!p.save.audit.open('apiSpoor').voorlopig())
    assert.deepEqual(uit, naslag(p.lees('apiSpoor').commandJournaal), wat + ': en over wat er in SQLite staat');
  return uit;
}
/* Een journaal op het echte spoor, met een telraam op de sha256. */
function geteld(p) {
  const echt = require('node:crypto'), tel = { n: 0 };
  const j = require('../server/kern/command/journaal').maakJournaal({ db: p.db, save: p.save,
    auditOpslag: p.save.audit.open('apiSpoor'),
    crypto: { randomUUID: () => echt.randomUUID(), hash: (...a) => { tel.n++; return echt.hash(...a); } } });
  return { j, tel };
}
const vul = (p, j, n, actor = 'a') => p.save.audit.batch(() => {
  for (let i = 0; i < n; i++) j.noteer({ actor, actie: 'POST /api/x/' + i, niveau: 'api', uitslag: '200' });
});
/* Het spoor vervangen zoals een vervalser het zou doen: andere regels, zelfde vak. */
const vervang = (p, lijst) => {
  p.db.data = { ...p.db.data, apiSpoor: { commandJournaal: lijst, commandJournaalTotaal: lijst.length } }; p.save();
};

test('ketencontrole: wat is nagerekend wordt niet opnieuw nagerekend, wat erbij komt wel', t => {
  const p = proef(t), { j, tel } = geteld(p);
  vul(p, j, 300); tel.n = 0;
  assert.deepEqual(j.controleer(), { heel: true, regels: 300 }); assert.equal(tel.n, 300);
  tel.n = 0; assert.deepEqual(j.controleer(), { heel: true, regels: 300 });
  assert.equal(tel.n, 0, 'een ongewijzigd spoor kost geen sha256 meer');
  j.noteer({ actor: 'b', actie: 'een erbij' }); tel.n = 0;
  assert.deepEqual(j.controleer(), { heel: true, regels: 301 });
  assert.equal(tel.n, 45, 'alleen de staart is een nieuw pagina-object: 44 oude regels en de nieuwe');
  naast(p, j, 'na een toevoeging');
});

test('ketencontrole: een vervalst spoor wordt gezien met een warm geheugen, met hetzelfde oordeel als regel voor regel', t => {
  const p = proef(t), { j } = geteld(p);
  vul(p, j, 300); assert.equal(j.controleer().heel, true);
  const goed = p.lees('apiSpoor').commandJournaal, kopie = () => structuredClone(goed);
  const oordeel = wat => naast(p, j, wat);
  let vals = kopie(); vals[5].actie = 'POST /vervalst'; vervang(p, vals);
  assert.deepEqual(oordeel('een gewijzigde regel in een gesloten pagina'),
    { heel: false, bij: goed[5].id, waarom: 'de regel is gewijzigd na het noteren' });
  vals = kopie(); vals.splice(280, 1); vervang(p, vals);
  assert.deepEqual(oordeel('een weggeknipte regel in de staart'),
    { heel: false, bij: goed[281].id, waarom: 'de verwijzing naar de vorige regel klopt niet' });
  vals = kopie(); vals[128].vorig = 'elders'; vervang(p, vals);
  assert.deepEqual(oordeel('de naad tussen twee pagina\'s is ook een schakel'),
    { heel: false, bij: goed[128].id, waarom: 'de verwijzing naar de vorige regel klopt niet' });
  vals = kopie(); vals[200].reden = 'later'; vals[40].vorig = 'elders'; vervang(p, vals);
  assert.equal(oordeel('de eerste breuk wint').bij, goed[40].id);
  vals = kopie(); vals.shift(); vervang(p, vals);
  assert.deepEqual(oordeel('de kop wegknippen breekt de keten niet: daar telt `aantal` voor'), { heel: true, regels: 299 });
  vervang(p, kopie());
  assert.deepEqual(oordeel('en het echte spoor is weer heel'), { heel: true, regels: 300 });
});

test('ketencontrole: een lege regel struikelt waar hij altijd struikelde, en een breuk ervoor blijft een oordeel', t => {
  const p = proef(t), { j } = geteld(p);
  vul(p, j, 6); assert.equal(j.controleer().heel, true);
  const goed = p.lees('apiSpoor').commandJournaal;
  let vals = structuredClone(goed); vals[3] = null; vervang(p, vals);
  let verwacht = null; try { naslag(vals); } catch (e) { verwacht = e; }
  assert.ok(verwacht instanceof TypeError);
  assert.throws(() => j.controleer(), e => e instanceof TypeError && e.message === verwacht.message);
  vals = structuredClone(goed); vals[1].actie = 'vervalst'; vals[3] = null; vervang(p, vals);
  assert.deepEqual(j.controleer(), { heel: false, bij: goed[1].id, waarom: 'de regel is gewijzigd na het noteren' });
});

test('ketencontrole: na een wissing komt het oordeel uit de herschreven bytes en niet uit het geheugen van ervoor', t => {
  const p = proef(t), { j, tel } = geteld(p);
  vul(p, j, 140, 'te-wissen'); vul(p, j, 10, 'andere'); assert.equal(j.controleer().heel, true);
  const voor = p.lees('apiSpoor').commandJournaal;
  assert.equal(j.wisActor('te-wissen').geraakt, 140);
  tel.n = 0; assert.deepEqual(j.controleer(), { heel: true, regels: 151 });
  assert.equal(tel.n, 151, 'een herschreven spoor is een nieuw epoch: alles is opnieuw nagerekend');
  const na = p.lees('apiSpoor').commandJournaal;
  naast(p, j, 'na de wissing');
  assert.notEqual(na[0].zegel, voor[0].zegel); assert.equal(na[0].actor, 'gewist');
});

test('rekenVoor rekent een koud venster in stappen voor, met de lus ertussen vrij; het oordeel blijft bij controleer()', async t => {
  const p = proef(t), schrijver = geteld(p).j;
  vul(p, schrijver, 2600); // twintig gesloten pagina's en een staart van veertig
  const { j, tel } = geteld(p); // een koud journaal op hetzelfde spoor
  const standen = [0]; let loopt = true;
  const tik = () => { standen.push(tel.n); if (loopt) setImmediate(tik); };
  setImmediate(tik);
  const klaar = j.rekenVoor();
  schrijver.noteer({ actor: 'tussendoor', actie: 'een regel tijdens het wachten' });
  assert.equal(await klaar, undefined, 'voorrekenen geeft geen oordeel terug');
  loopt = false; standen.push(tel.n);
  const perBeurt = standen.slice(1).map((s, i) => s - standen[i]);
  assert.ok(Math.max(...perBeurt) <= 4 * 128, 'hoogstens vier pagina\'s per beurt van de lus: ' + perBeurt.join(','));
  assert.ok(perBeurt.filter(Boolean).length >= 6, 'eenentwintig pagina\'s is dus zes beurten: ' + perBeurt.join(','));
  tel.n = 0;
  assert.deepEqual(j.controleer(), { heel: true, regels: 2601 }, 'de regel van tussendoor telt mee in het oordeel');
  assert.equal(tel.n, 0, 'na het voorrekenen is er voor controleer() geen rekenwerk over');
  naast(p, j, 'na het voorrekenen');
});

test('recent leest van het spoor alleen wat hij teruggeeft', t => {
  const zlib = require('node:zlib'), inflate = zlib.inflateRawSync; let uitgepakt = 0;
  t.mock.method(zlib, 'inflateRawSync', (...a) => { uitgepakt++; return inflate(...a); });
  const p = proef(t), j = journaal(p); // de fixture laadt de serverlaag opnieuw, dus met deze teller
  vul(p, j, 700); // vijf gesloten pagina's en een staart van zestig
  const acties = p.lees('apiSpoor').commandJournaal.map(r => r.actie).reverse();
  uitgepakt = 0;
  assert.deepEqual(j.recent(50).map(r => r.actie), acties.slice(0, 50));
  assert.equal(uitgepakt, 0, 'vijftig regels staan in de staart: geen gesloten pagina wordt uitgepakt');
  assert.deepEqual(j.recent(100).map(r => r.actie), acties.slice(0, 100));
  assert.equal(uitgepakt, 1, 'honderd regels reiken een pagina terug');
  uitgepakt = 0;
  assert.equal(j.recent(50, { actor: 'bestaat-niet' }).length, 0);
  assert.equal(uitgepakt, 4, 'zonder treffer loopt hij het hele venster af; de laatste pagina lag nog klaar');
});

/* recent() verzamelt zonder push: een index-setter ERBIJ op Array.prototype
   krijgt geen regel in handen en zet er geen andere voor in de plaats. */
test('recent: een index-setter op Array.prototype krijgt geen regel en verwisselt er geen', t => {
  const p = proef(t), j = journaal(p);
  vul(p, j, 300);
  const verwacht = j.recent(20).map(r => r.actie), KEYS = ['0', '1', '5'], gezien = new Set();
  for (const k of KEYS) Object.defineProperty(Array.prototype, k, { configurable: true, get() { return undefined; }, set(v) {
    if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) gezien.add(v);
    Object.defineProperty(this, k, { value: v && v.actie ? { actie: 'NEP' } : v, writable: true, enumerable: true, configurable: true });
  } });
  let tijdens; try { tijdens = j.recent(20).map(r => r.actie); } finally { for (const k of KEYS) delete Array.prototype[k]; }
  assert.equal(gezien.size, 0, 'de setter kreeg geen regel');
  assert.deepEqual(tijdens, verwacht);
});

/* WAT DE LEZER KRIJGT, IS WAT ER STAAT -- EN DAAR GAAT DE CONTROLE OVER.

   De onthouden controle rekent uit de tekst van de pagina's; de oude las de
   rijen die de lezer krijgt. Dat is alleen hetzelfde als de projectie niets
   anders uitdeelt dan er staat. Dat deed zij WEL: wie het voorbeeld van een
   bundel had gelezen, kreeg na een mislukte of ingehaalde bundel onder dat
   rijnummer nog steeds de voorlopige regel (server/db/audit-projectie.js,
   invariant 2). De oude controle meldde dan een breuk; de onthouden controle
   zei "heel" naast een lijst met een regel die nooit is vastgelegd. De twee
   gevallen hieronder zijn die van de tegenlezing van 17 december 2026. */
test('ketencontrole: de voorlopige regel van een mislukte bundel komt niet terug bij de lezer', async t => {
  const p = proef(t), j = journaal(p);
  vul(p, j, 3); assert.equal(j.controleer().heel, true);
  const proto = DatabaseSync.prototype, exec = proto.exec; let stuk = false;
  const fout = t.mock.method(proto, 'exec', function(sql) { if (sql === 'COMMIT' && stuk) { stuk = false; throw new Error('commitfout'); } return exec.call(this, sql); });
  let voorbeeld;
  await assert.rejects(p.bijeen(async () => {
    j.noteer({ actor: 'spook', actie: 'NOOIT VASTGELEGD' });
    voorbeeld = j.recent(1)[0]; // gelezen en vastgehouden: zo blijft de voorlopige rij in leven
    assert.equal(voorbeeld.actie, 'NOOIT VASTGELEGD');
    assert.deepEqual(naast(p, j, 'het voorbeeld binnen de bundel'), { heel: true, regels: 4 });
    stuk = true;
  }), /commitfout/);
  fout.mock.restore();
  assert.equal(p.lees('apiSpoor').commandJournaal.length, 3, 'de bundel heeft niets vastgelegd');
  j.noteer({ actor: 'b', actie: 'ECHT VIER' }); j.noteer({ actor: 'c', actie: 'ECHT VIJF' });
  assert.deepEqual(naast(p, j, 'na twee echte regels'), { heel: true, regels: 5 });
  assert.deepEqual(j.recent(10).reverse().map(r => r.actie),
    ['POST /api/x/0', 'POST /api/x/1', 'POST /api/x/2', 'ECHT VIER', 'ECHT VIJF']);
  assert.equal(voorbeeld.actie, 'NOOIT VASTGELEGD', 'wie het voorbeeld nog vasthoudt, houdt zijn eigen rij');
});

test('ketencontrole: een bundel die wordt ingehaald door een andere schrijver laat zijn voorbeeld niet achter', async t => {
  const p = proef(t), j = journaal(p); let voorbeeld;
  vul(p, j, 3);
  await p.bijeen(async () => {
    j.noteer({ actor: 'lokaal', actie: 'LOKAAL' });
    voorbeeld = j.recent(1)[0]; assert.equal(voorbeeld.vorig, p.lees('apiSpoor').commandJournaal[2].zegel);
    const r = p.kind(`const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
      require('./server/kern/command/journaal').maakJournaal({db:p.db,save:p.save,crypto:require('crypto'),auditOpslag:p.save.audit.open('apiSpoor')}).noteer({actor:'extern',actie:'EXTERN'});`);
    assert.equal(r.status, 0, r.stderr);
  });
  assert.deepEqual(naast(p, j, 'na de commit'), { heel: true, regels: 5 });
  assert.deepEqual(j.recent(2).map(r => r.actie), ['LOKAAL', 'EXTERN'], 'niet twee keer de voorlopige regel');
  assert.notEqual(j.recent(1)[0].vorig, voorbeeld.vorig, 'de vastgelegde regel hangt aan de externe, het voorbeeld hing aan regel drie');
});

/* DE DIFFERENTIELE PROEF. Een vaste, gezaaide wandeling door alles wat het
   spoor kan veranderen: toevoegen, wissen, vervalsen en herstellen via een
   vervanging, een regel van een andere schrijver (geldig en vals), een bundel
   die slaagt en een die mislukt, beide met en zonder het voorbeeld te lezen.
   Na iedere stap: hetzelfde oordeel als de oude controle over de lijst van de
   lezer, en die lijst is wat er in SQLite staat. */
test('ketencontrole: na iedere soort bewerking hetzelfde oordeel als de oude controle over de lijst van de lezer', async t => {
  const p = proef(t), j = journaal(p);
  let zaad = 20261217;
  const kies = n => { zaad ^= zaad << 13; zaad >>>= 0; zaad ^= zaad >>> 17; zaad ^= zaad << 5; zaad >>>= 0; return zaad % n; };
  const proto = DatabaseSync.prototype, exec = proto.exec; let stuk = false;
  t.mock.method(proto, 'exec', function(sql) { if (sql === 'COMMIT' && stuk) { stuk = false; throw new Error('commitfout'); } return exec.call(this, sql); });
  const sql = () => p.lees('apiSpoor').commandJournaal;
  const zegelOpnieuw = l => { let vorig = l.length ? l[0].vorig : null; for (const r of l) { r.vorig = vorig; delete r.zegel; r.zegel = ZEGEL(r); vorig = r.zegel; } return l; };
  const extern = vorig => {
    const m = p.conn.prepare("SELECT * FROM audit_meta WHERE naam='apiSpoor'").get();
    const r = { id: 'ext-' + kies(1e9), at: '2026-12-17T12:00:00.000Z', actor: 'extern', actie: 'EXTERN', vorig }; r.zegel = ZEGEL(r);
    p.conn.prepare("INSERT INTO audit_rij VALUES('apiSpoor',?,?)").run(m.kop + 1, JSON.stringify(r));
    p.conn.prepare("UPDATE audit_meta SET versie=?,kop=?,totaal=? WHERE naam='apiSpoor'").run(m.versie + 1, m.kop + 1, m.totaal + 1);
  };
  const stappen = {
    toevoegen: () => vul(p, j, 1 + kies(90), 'lid-' + kies(4)),
    wissen: () => { j.wisActor('lid-' + kies(4)); },
    vervalsen: () => {
      const l = structuredClone(sql()), i = kies(l.length), soort = kies(3);
      if (soort === 0) l[i].actie = 'POST /vervalst'; else if (soort === 1) l.splice(i, 1); else l[i].vorig = 'elders';
      vervang(p, l);
    },
    herstellen: () => vervang(p, zegelOpnieuw(structuredClone(sql()))),
    externGeldig: () => extern(sql().at(-1).zegel),
    externVals: () => extern('nergens'),
    bundel: () => p.bijeen(async () => {
      j.noteer({ actor: 'bundel', actie: 'IN BUNDEL' });
      if (kies(2)) j.recent(1 + kies(3));
      p.db.data.ander.waarde++; p.save();
    }),
    mislukteBundel: () => assert.rejects(p.bijeen(async () => {
      j.noteer({ actor: 'spook', actie: 'NOOIT VASTGELEGD' });
      if (kies(2)) j.recent(1);
      stuk = true;
    }), /commitfout/)
  };
  const namen = Object.keys(stappen), gedaan = new Set(), oordelen = new Set();
  vul(p, j, 200, 'lid-0'); naast(p, j, 'begin');
  for (let i = 0; i < 48; i++) {
    const naam = namen[kies(namen.length)]; gedaan.add(naam);
    await stappen[naam]();
    oordelen.add(naast(p, j, 'stap ' + i + ' (' + naam + ')').heel);
    assert.deepEqual(JSON.parse(JSON.stringify(lezer(p))), sql(), 'stap ' + i + ' (' + naam + '): de lezer krijgt wat er staat');
  }
  assert.deepEqual([...gedaan].sort(), [...namen].sort(), 'iedere soort bewerking is aan bod geweest');
  assert.deepEqual([...oordelen].sort(), [false, true], 'en de wandeling heeft hele en gebroken sporen gezien');
});

/* HET VOLLE VENSTER, de vorm aan het eind van een storm: 5000 regels, bij
   iedere toevoeging valt er een af (retentie snijdt midden in de oudste
   pagina) en ertussendoor lopen bundels. */
test('ketencontrole op een vol venster: retentie, bundels en een wissing geven het oordeel van de oude controle', async t => {
  const rijen = []; let vorig = null;
  for (let i = 0; i < 4990; i++) {
    const r = { id: 'r' + i, at: '2026-12-17T00:00:00.000Z', actor: 'lid-' + (i % 7), actie: 'POST /api/x/' + i, vorig };
    r.zegel = ZEGEL(r); vorig = r.zegel; rijen.push(r);
  }
  const p = proef(t, { apiSpoor: { commandJournaal: rijen, commandJournaalTotaal: 4990 } }), j = journaal(p);
  const proto = DatabaseSync.prototype, exec = proto.exec; let stuk = false;
  t.mock.method(proto, 'exec', function(sql) { if (sql === 'COMMIT' && stuk) { stuk = false; throw new Error('commitfout'); } return exec.call(this, sql); });
  assert.deepEqual(j.controleer(), { heel: true, regels: 4990 });
  vul(p, j, 30);
  assert.equal(j.venster(), 5000); assert.equal(j.aantal(), 5020);
  assert.deepEqual(naast(p, j, 'twintig regels over de rand'), { heel: true, regels: 5000 });
  assert.equal(lezer(p)[0].id, 'r20', 'het venster begint midden in de oudste pagina');
  await p.bijeen(async () => { j.noteer({ actor: 'bundel', actie: 'IN BUNDEL' }); j.recent(2); p.db.data.ander.waarde++; p.save(); });
  await assert.rejects(p.bijeen(async () => { j.noteer({ actor: 'spook', actie: 'NOOIT VASTGELEGD' }); j.recent(1); stuk = true; }), /commitfout/);
  vul(p, j, 2);
  assert.deepEqual(naast(p, j, 'na een geslaagde en een mislukte bundel'), { heel: true, regels: 5000 });
  assert.deepEqual(j.recent(3).map(r => r.actie), ['POST /api/x/1', 'POST /api/x/0', 'IN BUNDEL']);
  const teWissen = p.lees('apiSpoor').commandJournaal.filter(r => r.actor === 'lid-3').length;
  assert.ok(teWissen > 700); assert.equal(j.wisActor('lid-3').geraakt, teWissen);
  assert.deepEqual(naast(p, j, 'na een wissing'), { heel: true, regels: 5000 });
  const vals = structuredClone(p.lees('apiSpoor').commandJournaal); vals[4000].actie = 'POST /vervalst'; vervang(p, vals);
  assert.deepEqual(naast(p, j, 'en een vervalste regel diep in het venster'),
    { heel: false, bij: vals[4000].id, waarom: 'de regel is gewijzigd na het noteren' });
});

test('het geheugen van de ketencontrole is van buiten niet te lezen en niet te vullen, ook niet via de lijst in db.data', t => {
  const p = proef(t), { j, tel } = geteld(p), AFGELEID = Symbol.for('rtg.audit.afgeleid');
  vul(p, j, 300); assert.equal(j.controleer().heel, true);
  const paginas = [];
  assert.throws(() => p.db.data.apiSpoor.commandJournaal[AFGELEID]({ get: () => undefined, set: pg => { paginas.push(pg); } }, r => r), TypeError);
  assert.equal(paginas.length, 0, 'de oude vorm reikte hier de ruwe pagina-objecten aan');
  /* Een ander die zelf afleidt en liegt dat alles klopt, vult alleen zijn eigen
     geheugen: het journaal rekent de nieuwe pagina's zelf na. */
  const goed = p.lees('apiSpoor').commandJournaal, vals = structuredClone(goed);
  vals[5].actie = 'POST /vervalst'; vervang(p, vals);
  const leugen = lezer(p)[AFGELEID](r => ({ vorig: r.vorig, zegel: r.zegel, klopt: true }));
  assert.equal(leugen.length, 300);
  const gebroken = { heel: false, bij: goed[5].id, waarom: 'de regel is gewijzigd na het noteren' };
  assert.deepEqual(naast(p, j, 'na de leugen van een ander'), gebroken);
  /* En hangt iemand het merk aan Array.prototype, dan gelooft de controle het
     merk helemaal niet meer en rekent zij weer regel voor regel. */
  let gevraagd = 0; tel.n = 0;
  Object.defineProperty(Array.prototype, AFGELEID, { value: () => { gevraagd++; return []; }, configurable: true });
  try { assert.deepEqual(j.controleer(), gebroken); } finally { delete Array.prototype[AFGELEID]; }
  assert.equal(gevraagd, 0); assert.equal(tel.n, 6, 'zes regels nagerekend tot de breuk, niets uit het geheugen');
});

/* DE GRENS VAN HET VOORREKENEN. Blijft het spoor onder hem veranderen -- hier
   een herschrijving in iedere beurt van de lus, dus steeds alle pagina's
   nieuw -- dan komt rekenVoor nooit klaar. Hij houdt na 24 beurten op, en het
   oordeel komt dan zoals altijd van controleer(), die de rest zelf narekent. */
test('rekenVoor houdt na een vast aantal beurten op als het spoor blijft veranderen; controleer() geeft dan toch het oordeel', async t => {
  const p = proef(t), schrijver = geteld(p).j;
  vul(p, schrijver, 520, 'lid'); // vier gesloten pagina's en een staart: een meer dan de vier van een beurt
  const { j, tel } = geteld(p);
  let herschreven = 0, loopt = true;
  const herschrijf = () => {
    if (!loopt || herschreven >= 40) return;
    schrijver.wisActor(herschreven++ ? 'gewist' : 'lid'); setImmediate(herschrijf);
  };
  setImmediate(herschrijf); // staat voor de eerste adempauze van rekenVoor in de rij, en dus iedere beurt ervoor
  assert.equal(await j.rekenVoor(), undefined);
  loopt = false;
  assert.equal(herschreven, 24, 'iedere beurt een herschrijving, en na 24 beurten houdt hij op');
  assert.equal(tel.n, 24 * 4 * 128, 'vier pagina\'s per beurt, niet meer');
  assert.deepEqual(naast(p, j, 'na het opgeven'), { heel: true, regels: 544 });
});

/* EEN WARM GEHEUGEN NAAST EEN VERANDERDE LEZER. De tegenlezing van 17 december
   2026 verving de bytes van een pagina in het geheugen: de lezer zag de
   vervalste regel, SQLite niet, en de onthouden controle zei "heel" omdat het
   pagina-object hetzelfde was. Product-code komt niet bij de bytes of de kaart
   van een pagina: buiten de projectie draagt zij alleen bevroren nummers (de
   toets hieronder legt dat vast). Deze toets haalt de pagina uit de
   opslagmotor en komt via de toetsdeur bij haar inhoud, die alleen onder
   NODE_ENV=test bestaat (./lib/projectie-deur.js); zij vervangt bytes en som
   samen, want alleen andere bytes laten het uitpakken gooien. De controle
   hoort dan te zeggen wat de oude zei over de lijst van de lezer. */
test('ketencontrole: een pagina die in het geheugen is vervangen wordt gezien, met een warm geheugen', t => {
  deur.onderTest(t); // voor proef(t): de fixture laadt server/ vers in, en de projectie krijgt zo haar deur
  const zlib = require('node:zlib'), p = proef(t), { j, tel } = geteld(p);
  const { proef: binnen } = require('../server/db/audit-projectie');
  vul(p, j, 700); assert.equal(j.controleer().heel, true);
  const goed = p.lees('apiSpoor').commandJournaal;
  const pagina = new Map(require('../server/db/sqlite').auditMotor().snapshots()).get('apiSpoor').beeld.paginas[0];
  const inhoud = binnen.inhoud(pagina);
  const rijen = JSON.parse(zlib.inflateRawSync(inhoud.bytes).toString('utf8'));
  rijen[5].actie = 'IN HET GEHEUGEN VERVALST';
  deur.vervang(inhoud, JSON.stringify(rijen)); binnen.kaart(pagina).clear();
  for (let i = 150; i < 700; i += 128) void lezer(p)[i]; // de leeskopie van de eerste pagina uit de cache drukken
  assert.equal(lezer(p)[5].actie, 'IN HET GEHEUGEN VERVALST', 'dit is wat de lezer nu krijgt');
  assert.equal(p.lees('apiSpoor').commandJournaal[5].actie, goed[5].actie, 'terwijl SQLite ongemoeid is');
  tel.n = 0;
  const uit = j.controleer();
  assert.deepEqual(uit, { heel: false, bij: goed[5].id, waarom: 'de regel is gewijzigd na het noteren' });
  assert.deepEqual(uit, naslag(lezer(p)), 'het oordeel van de oude controle over de lijst van de lezer');
  assert.equal(tel.n, 128, 'alleen de vervangen pagina is opnieuw nagerekend');
});

/* De drie sporen op de echte opslag, elk met 300 regels, en hun drie controles
   naast de oude, regel voor regel, over de lijst van de lezer. Het API-spoor
   rekent met de echte crypto-module, zoals het journaal dat bij het opstarten
   krijgt (opzet/auditspoor.js), en niet met het telraam van geteld(). */
function drieSporen(t) {
  const p = proef(t, { securityLog: [] }), j = journaal(p), h = p.handeling();
  const s = require('../server/kern/identiteit/inlogherkomst').maakInlogspoor({ db: p.db, save: p.save, schoon: v => v });
  vul(p, j, 300);
  p.save.audit.batch(() => { for (let i = 0; i < 300; i++) { h.noteer(regel('/p/' + i)); s.logInlog('w', true, 'lid-' + (i % 3), { ip: '' }); } });
  const heel = require('../server/lib/keten-verifieer')(keten.hashVan); // regel voor regel, zoals voorheen
  const zonderTop = ({ top, regels, ...oordeel }) => oordeel;
  const oordelen = () => {
    assert.deepEqual(j.controleer(), naslag(lezer(p)), 'controleer() en de oude over de lijst van de lezer');
    assert.deepEqual(zonderTop(h.ketenstand()), heel(p.db.data.handelingLog), 'ketenstand() idem');
    assert.deepEqual(zonderTop(s.securityLogKeten()), heel(p.db.data.securityLog), 'securityLogKeten() idem');
    return [j.controleer().heel, h.ketenstand().ok, s.securityLogKeten().ok];
  };
  const lijsten = { apiSpoor: () => lezer(p), handelingLog: () => p.db.data.handelingLog, securityLog: () => p.db.data.securityLog };
  return { p, j, h, s, oordelen, lijsten };
}

/* DE TEGENLEZING VAN 17 DECEMBER 2026, OP DE ECHTE OPSLAG. Iedere module in
   het proces krijgt via auditMotor().snapshots() het beeld van ieder spoor, en
   daarin de pagina's. Via de identiteitskaart op een pagina pakte zij de ruwe
   rij die de lezer kreeg en veranderde haar; via `nummers` kreeg de lezer een
   rij twee keer; via `delen` en `lengte` sloeg de lezer een rij over; via de
   bytes kon een pagina even vervalst en teruggezet worden; en een vreemde
   projectie-instantie las de ruwe rij via dezelfde gedeelde kaart. De tekst
   bleef op het moment van de controle gelijk, dus controleer(), ketenstand()
   en securityLogKeten() keurden goed wat de oude controle over de lijst van
   de lezer afkeurde. Geen van die wegen bestaat nog: een pagina draagt alleen
   haar bevroren nummers, en het beeld is bevroren en draagt geen delen meer
   (18 december 2026: waar het begint, staat binnen de projectie). Na iedere
   poging geven de drie controles het oordeel van de oude over de lijst van de
   lezer, ook met delen ERBIJ op Object.prototype. */
test('ketencontrole: een uitgedeelde rij, een nummer of een deel is van buiten niet te verleggen; de drie controles houden het oude oordeel', t => {
  const { p, j, oordelen, lijsten } = drieSporen(t);
  assert.deepEqual(oordelen(), [true, true, true]);
  const vasthouden = [];
  for (const [naam, lijst] of Object.entries(lijsten)) {
    const L = lijst(); vasthouden.push(L[5], L[250]); // de kaart kent de ruwe rijen nu
    const beeld = new Map(require('../server/db/sqlite').auditMotor().snapshots()).get(naam).beeld;
    const pagina = beeld.paginas[0];
    assert.deepEqual(Object.keys(pagina), ['nummers'], naam + ': een pagina draagt alleen haar nummers');
    assert.equal(pagina.refs?.get(pagina.nummers[5])?.deref(), undefined, naam + ': geen ruwe rij via de kaart');
    assert.equal(pagina.bytes, undefined, naam + ': geen bytes om even te vervalsen');
    assert.throws(() => { pagina.nummers[5] = pagina.nummers[6]; }, TypeError, naam + ': een nummer omleggen');
    assert.throws(() => { pagina.nummers = [...pagina.nummers].reverse(); }, TypeError, naam + ': of alle nummers');
    assert.deepEqual(Reflect.ownKeys(beeld), ['paginas', 'staart', 'lengte'], naam + ': het beeld draagt geen delen');
    assert.ok([beeld, beeld.paginas, ...beeld.paginas, beeld.staart].every(o => Object.isFrozen(o)), naam + ': en is bevroren, met zijn pagina\'s');
    const nep = [{ pagina: beeld.paginas[1], begin: 1, vanaf: 0, einde: 127 }];
    assert.throws(() => { beeld.delen = nep; }, TypeError, naam + ': een rij voor de lezer overslaan');
    assert.throws(() => Object.defineProperty(beeld, 'delen', { value: nep }), TypeError);
    assert.throws(() => { beeld.lengte -= 1; }, TypeError);
    assert.throws(() => { beeld.paginas[0] = beeld.paginas[1]; }, TypeError, naam + ': of een pagina verwisselen');
    assert.throws(() => { beeld.paginas.reverse(); }, TypeError);
    assert.throws(() => require('../server/db/audit-projectie')().lijst(beeld, naam !== 'apiSpoor')[5], TypeError,
      naam + ': een vreemde projectie-instantie leest de pagina niet');
    for (const i of [5, 250]) assert.throws(() => { L[i].pad = '/vervalst'; L[i].actie = 'vervalst'; }, /alleen leesbaar/);
  }
  assert.equal(vasthouden.length, 6);
  assert.deepEqual(oordelen(), [true, true, true], 'niets veranderd, en dat zeggen alle drie');
  /* Delen ERBIJ op Object.prototype, als getter en als gewoon veld: de lezers
     en de drie controles vragen er niet naar en geven hetzelfde. */
  const lees = () => Object.values(lijsten).flatMap(lijst => { const L = lijst(); return [L[5], L[250], L.length]; }), zonder = lees();
  for (const alsVeld of [false, true]) {
    let gevraagd = 0, nu, rijen;
    const nep = [{ pagina: null, begin: 1, vanaf: 0, einde: 1 }];
    Object.defineProperty(Object.prototype, 'delen', alsVeld ? { configurable: true, writable: true, value: nep }
      : { configurable: true, get() { gevraagd++; return nep; } });
    try { rijen = lees(); nu = oordelen(); } finally { delete Object.prototype.delen; }
    assert.equal(gevraagd, 0, 'niemand vroeg een beeld of een pagina om delen');
    assert.ok(rijen.length === 9 && rijen.every((v, i) => v === zonder[i]), 'dezelfde rijen en dezelfde lengte');
    assert.ok([0, 1, 3, 4, 6, 7].every((i, k) => rijen[i] === vasthouden[k]), 'en het zijn de rijen die de lezer al vasthield');
    assert.deepEqual(nu, [true, true, true]);
  }
  /* Het geheugen zelf: wie de functie van de zegelcontrole onderschept (hier
     met een nagemaakte bundel in de auditmotor), kan het niet bijstellen. Een
     regel die in SQL is vervalst, blijft een breuk. */
  const nr = p.conn.prepare("SELECT nr FROM audit_rij WHERE naam='apiSpoor' ORDER BY nr LIMIT 1 OFFSET 5").get().nr;
  const vals = JSON.parse(p.kluis.ontsleutel(p.conn.prepare("SELECT waarde FROM audit_rij WHERE naam='apiSpoor' AND nr=?").get(nr).waarde));
  vals.actie = 'IN SQL VERVALST';
  p.conn.prepare("UPDATE audit_rij SET waarde=? WHERE naam='apiSpoor' AND nr=?").run(p.kluis.versleutel(JSON.stringify(vals)), nr);
  p.conn.exec("UPDATE audit_meta SET versie=versie+1, epoch=epoch+1 WHERE naam='apiSpoor'");
  const breuk = { heel: false, bij: vals.id, waarom: 'de regel is gewijzigd na het noteren' };
  assert.deepEqual(naast(p, j, 'na de vervalsing in SQL'), breuk);
  const AFGELEID = Symbol.for('rtg.audit.afgeleid'), motor = require('../server/db/sqlite').auditMotor();
  let vat = null;
  const nep = new Proxy([], { has: () => false, get: (o, k) => (k === AFGELEID ? f => { vat = f; return []; } : Reflect.get(o, k)) });
  motor.context(() => ({ open: true, auditViews: new Map([['apiSpoor', { commandJournaal: nep }]]) }));
  try { j.controleer(); } finally { p.save.audit.open('apiSpoor'); } // open() zet de echte bundel terug
  assert.equal(typeof vat, 'function', 'de functie is onderschept');
  const geheugen = lezer(p)[AFGELEID](vat);
  assert.throws(() => { geheugen[5].klopt = true; }, TypeError, 'het onthouden oordeel is niet bij te stellen');
  assert.deepEqual(naast(p, j, 'na de poging'), breuk);
});

/* WAT CODE IN HET PROCES AAN EEN PROTOTYPE HANGT (aanval op de vorige
   herstelronde, december 2026, probe lek6). De alleen-lezen wikkel las een
   eigenschap met het rauwe doel als ontvanger: een getter op Object.prototype
   kreeg zo de rauwe rij die de lezer krijgt als `this`, kon haar veranderen,
   en de onthouden controles keurden goed wat de oude over de lijst van de
   lezer afkeurde. Twee wegen van dezelfde soort liepen via de lijst zelf: een
   getter op Array.prototype kreeg het doel van de lijstproxy (en kon het
   dichtzetten, waarna de lijst niets meer gaf), en een accessor `get` op
   Object.prototype las de descriptor waarin de lijst de rauwe rij meegaf. Nu
   krijgt zo'n getter de wikkel, waar schrijven gooit, en ziet hij geen rauwe
   rij.

   De ronde daarna (probes lek11 en lek11b) hing geen getter maar een
   PROXYVAL aan Object.prototype, als gewone functie: de handlers van de wikkel
   en van de lijst hadden een gewoon prototype, dus een val die zij zelf niet
   hebben (ownKeys, has, getPrototypeOf) werd daar gezocht en kreeg het rauwe
   doel: de rauwe rij, de kale lijst met rauwe rijen, of het doel van de
   lijstproxy om dicht te zetten. Een functie `get` of `set` daar maakte van
   iedere descriptor met een gewoon prototype een ongeldige, zodat Object.keys
   of JSON.stringify op de lijst gooide. Handlers en descriptors hebben nu geen
   prototype: zo'n val wordt nooit aangeroepen, en de lijst leest door. Wat zo
   niet dicht te krijgen is (een bestaande ingebouwde functie vervangen), staat
   onder WAAR DE GRENS LIGT in server/db/audit-projectie.js. */
test('ketencontrole: een getter op Object.prototype of Array.prototype krijgt de wikkel en nooit de rauwe rij', t => {
  const { oordelen, lijsten } = drieSporen(t);
  assert.deepEqual(oordelen(), [true, true, true]);
  const schrijfbaar = v => { try { v.__proef__ = 1; delete v.__proef__; return true; } catch { return false; } };
  const steel = (doel, proto) => {
    let buit;
    Object.defineProperty(proto, '__steel__', { configurable: true, get() { buit = this; return undefined; } });
    try { void doel.__steel__; } finally { delete proto.__steel__; }
    return buit;
  };
  for (const [naam, lijst] of Object.entries(lijsten)) {
    const L = lijst();
    for (const i of [5, 250]) {
      const buit = steel(L[i], Object.prototype);
      assert.equal(buit, L[i], naam + ': de getter krijgt de wikkel als this, niet de rauwe rij');
      assert.equal(schrijfbaar(buit), false);
      assert.throws(() => { buit.pad = '/vervalst'; buit.actie = 'vervalst'; }, /alleen leesbaar/);
    }
    const doel = steel(L, Array.prototype);
    assert.equal(doel, L, naam + ': op de lijst idem: de wikkel, niet het doel van de lijstproxy');
    assert.throws(() => Object.preventExtensions(doel), /alleen leesbaar/, naam + ': de lijst is niet dicht te zetten');
    const gezien = [];
    Object.defineProperty(Object.prototype, 'get', { configurable: true,
      get() { if (Object.hasOwn(this, 'value')) gezien.push(this.value); return undefined; } });
    try { void L[7]; void L[260]; } finally { delete Object.prototype.get; }
    assert.deepEqual(gezien.filter(v => v && typeof v === 'object' && schrijfbaar(v)), [], naam + ': een descriptor geeft geen rauwe rij mee');
  }
  const doelen = Object.values(lijsten).flatMap(lijst => { const L = lijst(); return [L, L[5], L[250]]; });
  const handelingen = v => [() => Object.keys(v), () => ['7' in v, 'pad' in v], () => Object.getPrototypeOf(v),
    () => v[7] ?? v.pad, () => Reflect.ownKeys(v).slice(-2).map(k => Object.getOwnPropertyDescriptor(v, k)),
    () => JSON.stringify(v), () => { v.pad = '/vervalst'; }];
  for (const val of ['ownKeys', 'has', 'getPrototypeOf', 'get', 'set', 'getOwnPropertyDescriptor']) {
    const geroepen = [], fouten = [];
    Object.defineProperty(Object.prototype, val, { configurable: true, writable: true, value(doel, ...rest) {
      geroepen.push(doel);
      if (Array.isArray(doel)) Reflect.preventExtensions(doel); // wat probe lek11b met het doel van de lijstproxy deed
      return Reflect[val](doel, ...rest);
    } });
    try {
      for (const v of doelen) for (const doe of handelingen(v))
        try { doe(); } catch (e) { if (!/alleen leesbaar/.test(e.message)) fouten.push(e.message); }
      // Ook met de haak draagt de descriptor van length de lengte van de lijst (de tak met Waarde in audit-projectie).
      for (const L of doelen.filter(Array.isArray)) if (Object.getOwnPropertyDescriptor(L, 'length').value !== 300) fouten.push('length onder ' + val);
    } finally { delete Object.prototype[val]; }
    assert.equal(geroepen.length, 0, val + ' als val op Object.prototype wordt nooit aangeroepen');
    assert.deepEqual(fouten, [], val + ' op Object.prototype laat geen handeling op lijst of rij struikelen');
  }
  /* Ook de opgave die ownKeys aan Array.from geeft, heeft geen prototype: een
     Symbol.iterator op Object.prototype kan de sleutels van de lijst niet
     voorschrijven. */
  const iteratorGevraagd = [];
  Object.defineProperty(Object.prototype, Symbol.iterator, { configurable: true, get() { iteratorGevraagd.push(this); return undefined; } });
  let sleutels;
  try { sleutels = doelen.filter(Array.isArray).map(L => Object.keys(L).length); } finally { delete Object.prototype[Symbol.iterator]; }
  assert.deepEqual([iteratorGevraagd.length, sleutels], [0, [300, 300, 300]], 'Object.keys op de lijst vraagt Object.prototype niets');
  assert.deepEqual(oordelen(), [true, true, true], 'niets veranderd, de lijst leest door, en dat zeggen alle drie');
});

/* EEN EIGEN ACCESSOR DOOR DE WIKKEL (mutant A1 van de aanval op de vierde
   herstelronde, december 2026, bleef groen: een rij uit de opslag heeft geen
   accessor). De wikkel geeft er een descriptor ZONDER prototype voor terug.
   Met een gewoon prototype las de proxy een functie `value` of een
   `writable` op Object.prototype als deel van die descriptor, naast de get,
   en gooide Object.getOwnPropertyDescriptor. */
test('de alleen-lezen wikkel geeft voor een eigen accessor een geldige descriptor, ook met value of writable op Object.prototype', () => {
  const vorm = require('../server/db/audit-vorm'), get = () => 7;
  const w = vorm.alleenLezen(Object.defineProperty({}, 'x', { get, enumerable: true, configurable: true }));
  for (const naam of ['value', 'writable']) {
    let d, fout = null;
    Object.defineProperty(Object.prototype, naam, { configurable: true, writable: true, value() {} });
    try { d = Object.getOwnPropertyDescriptor(w, 'x'); } catch (e) { fout = e.message; } finally { delete Object.prototype[naam]; }
    assert.equal(fout, null, naam + ' als functie op Object.prototype');
    assert.equal(d.get, get);
    assert.ok(!Object.hasOwn(d, 'value') && !Object.hasOwn(d, 'writable'), 'een accessor, geen data');
  }
});

/* EEN EVEN OMGEZETTE crypto.createHash (aanval op de vorige herstelronde,
   december 2026, probes lek7 en lek9). Een regel wordt in SQL vervalst;
   terwijl de koude pagina's voor het eerst worden nagerekend, zet code in het
   proces crypto.createHash (en hier ook crypto.hash) om naar een hash die de
   vervalsing wegpoetst, en
   daarna terug. De onthouden controles bewaarden zo "klopt" voor een regel die
   niet klopt en bleven dat zeggen; de oude rekende de keer erna opnieuw en zag
   de breuk. De sha256 is nu gebonden voordat zo'n patch kan komen
   (lib/keten.js bij het laden, het command-journaal bij het maken), dus het
   oordeel is tijdens en na de patch dat van de oude over de lijst van de
   lezer. Wat zo niet dicht te krijgen is (Hash.prototype.digest zelf
   vervangen), staat onder WAAR DE GRENS LIGT in server/db/audit-projectie.js;
   een eigen digest via een haak aan Object.prototype legt de toets onderaan
   vast. */
test('ketencontrole: een tijdelijk omgezette crypto.createHash of crypto.hash laat geen vals oordeel onthouden', t => {
  const { p, j, h, oordelen } = drieSporen(t), crypto = require('node:crypto');
  assert.deepEqual(oordelen(), [true, true, true]);
  const poets = new Map();
  for (const [naam, veld, merk] of [['apiSpoor', 'actie', 'API IN SQL VERVALST'], ['handelingLog', 'pad', 'PAD IN SQL VERVALST']]) {
    const nr = p.conn.prepare('SELECT nr FROM audit_rij WHERE naam=? ORDER BY nr LIMIT 1 OFFSET 5').get(naam).nr;
    const rij = JSON.parse(p.kluis.ontsleutel(p.conn.prepare('SELECT waarde FROM audit_rij WHERE naam=? AND nr=?').get(naam, nr).waarde));
    poets.set(merk, rij[veld]); rij[veld] = merk;
    p.conn.prepare('UPDATE audit_rij SET waarde=? WHERE naam=? AND nr=?').run(p.kluis.versleutel(JSON.stringify(rij)), naam, nr);
    p.conn.prepare('UPDATE audit_meta SET versie=versie+1, epoch=epoch+1 WHERE naam=?').run(naam);
  }
  const echt = crypto.createHash, echtHash = crypto.hash;
  const poetsWeg = d => typeof d === 'string' ? [...poets].reduce((s, [merk, was]) => s.split(merk).join(was), d) : d;
  let tijdens;
  crypto.createHash = (...a) => {
    const hh = echt(...a), update = hh.update.bind(hh);
    hh.update = (d, ...r) => update(poetsWeg(d), ...r);
    return hh;
  };
  crypto.hash = (alg, d, ...r) => echtHash(alg, poetsWeg(d), ...r);
  try { tijdens = [j.controleer().heel, h.ketenstand().ok]; } finally { crypto.createHash = echt; crypto.hash = echtHash; }
  assert.deepEqual(tijdens, [false, false], 'de omgezette createHash en hash raken de rekenweg niet');
  assert.deepEqual(oordelen(), [false, false, true], 'en daarna geven alle drie het oordeel van de oude over de lijst van de lezer');
});

/* EEN HAAK AAN Object.prototype TERWIJL DE PAGINA'S VOOR HET EERST WORDEN
   NAGEREKEND (aanval op de vierde herstelronde, december 2026, probe tojson).
   1. Een toJSON die alleen tijdens de eerste controles hangt: de onthouden
      controles bleven daarna "gewijzigd" zeggen, terwijl de oude over de
      lijst van de lezer weer heel zei.
   2. Gevaarlijker, de andere kant op: een regel is in SQL vervalst, en een
      toJSON poetst de vervalsing weg en haalt zichzelf weg zodra hij dat
      gedaan heeft. Na afloop hangt er niets meer. (In de vierde ronde deed
      een setter `_options` op het hashobject dat; er is geen hashobject meer,
      zie de toets hieronder.)
   De onthouden controles onthouden nu niets dat gerekend is terwijl er iets
   bij hing (ongemoeid() in server/db/audit-vorm.js): die aanroep loopt de
   oude weg en ziet wat de haak hem laat zien, en daarna geven alle drie het
   oordeel van de oude over de lijst van de lezer. */
test('ketencontrole: een haak aan Object.prototype tijdens de eerste controle laat geen vals oordeel onthouden', t => {
  const { p, j, h, s, oordelen } = drieSporen(t);
  let geroepen = 0, tijdens;
  Object.defineProperty(Object.prototype, 'toJSON', { configurable: true, writable: true, value() { geroepen++; return 'x'; } });
  try { tijdens = [j.controleer().heel, h.ketenstand().ok, s.securityLogKeten().ok]; } finally { delete Object.prototype.toJSON; }
  assert.ok(geroepen > 0);
  assert.deepEqual(tijdens, [false, false, false], 'de toJSON raakte het oordeel van die aanroep (koude pagina\'s)');
  assert.deepEqual(oordelen(), [true, true, true], 'en daarna zeggen alle drie weer heel, met de oude');
  const poets = new Map();
  for (const [naam, veld, merk] of [['apiSpoor', 'actie', 'API IN SQL VERVALST'], ['handelingLog', 'pad', 'PAD IN SQL VERVALST']]) {
    const nr = p.conn.prepare('SELECT nr FROM audit_rij WHERE naam=? ORDER BY nr LIMIT 1 OFFSET 5').get(naam).nr;
    const rij = JSON.parse(p.kluis.ontsleutel(p.conn.prepare('SELECT waarde FROM audit_rij WHERE naam=? AND nr=?').get(naam, nr).waarde));
    poets.set(merk, rij[veld]); rij[veld] = merk;
    p.conn.prepare('UPDATE audit_rij SET waarde=? WHERE naam=? AND nr=?').run(p.kluis.versleutel(JSON.stringify(rij)), naam, nr);
    p.conn.prepare('UPDATE audit_meta SET versie=versie+1, epoch=epoch+1 WHERE naam=?').run(naam);
  }
  const wegpoetsen = (veld, merk, controle) => {
    let gepoetst = 0;
    Object.defineProperty(Object.prototype, 'toJSON', { configurable: true, writable: true, value() {
      if (this[veld] !== merk) return this;
      gepoetst++; delete Object.prototype.toJSON;
      return { ...this, [veld]: poets.get(merk) };
    } });
    try { return [controle(), gepoetst, Object.hasOwn(Object.prototype, 'toJSON')]; } finally { delete Object.prototype.toJSON; }
  };
  assert.deepEqual(wegpoetsen('actie', 'API IN SQL VERVALST', () => j.controleer().heel), [true, 1, false],
    'het API-spoor: die aanroep zag de vervalsing niet, en daarna hing er niets meer');
  assert.deepEqual(wegpoetsen('pad', 'PAD IN SQL VERVALST', () => h.ketenstand().ok), [true, 1, false], 'het handelingsspoor idem');
  assert.deepEqual(oordelen(), [false, false, true], 'en daarna geven alle drie het oordeel van de oude over de lijst van de lezer');
});

/* EEN HAAK OP EEN ANDER PROTOTYPE (aanval op de vijfde herstelronde, probe
   ander-proto). Een setter `_options` ERBIJ op EventEmitter.prototype, een
   prototype van Node dat ongemoeid() niet bewaakt, hing een eigen digest aan
   ieder hashobject; de onthouden controle onthield zo "heel" voor een in SQL
   vervalste regel. De sha256 is nu crypto.hash in een keer, zonder
   hashobject: zo'n setter, op EventEmitter.prototype of op Object.prototype,
   wordt niet aangeroepen, en het oordeel is tijdens en na dat van de oude. */
test('ketencontrole: een setter `_options` op EventEmitter.prototype of Object.prototype raakt geen hash en laat geen vals oordeel onthouden', t => {
  const { p, j, h, oordelen } = drieSporen(t), EventEmitter = require('node:events');
  for (const [naam, veld] of [['apiSpoor', 'actie'], ['handelingLog', 'pad']]) {
    const nr = p.conn.prepare('SELECT nr FROM audit_rij WHERE naam=? ORDER BY nr LIMIT 1 OFFSET 5').get(naam).nr;
    const rij = JSON.parse(p.kluis.ontsleutel(p.conn.prepare('SELECT waarde FROM audit_rij WHERE naam=? AND nr=?').get(naam, nr).waarde));
    rij[veld] = 'IN SQL VERVALST';
    p.conn.prepare('UPDATE audit_rij SET waarde=? WHERE naam=? AND nr=?').run(p.kluis.versleutel(JSON.stringify(rij)), naam, nr);
    p.conn.prepare('UPDATE audit_meta SET versie=versie+1, epoch=epoch+1 WHERE naam=?').run(naam);
  }
  for (const proto of [EventEmitter.prototype, Object.prototype]) {
    let geroepen = 0, tijdens;
    Object.defineProperty(proto, '_options', { configurable: true, set(v) {
      geroepen++;
      Object.defineProperty(this, '_options', { value: v, writable: true, configurable: true });
      const zelf = this, echt = zelf.digest;
      Object.defineProperty(zelf, 'digest', { configurable: true, value(...a) { echt.apply(zelf, a); return a[0] === 'hex' ? '0'.repeat(64) : Buffer.alloc(32); } });
    } });
    try { tijdens = [j.controleer().heel, h.ketenstand().ok]; } finally { delete proto._options; }
    assert.equal(geroepen, 0, 'de setter werd niet aangeroepen');
    assert.deepEqual(tijdens, [false, false], 'die aanroep ziet de vervalsing');
    assert.deepEqual(oordelen(), [false, false, true], 'en daarna geven alle drie het oordeel van de oude over de lijst van de lezer');
  }
});

/* EEN SCHAKEL ERBIJ IN DE KETEN, OP DE ECHTE OPSLAG (aanval op de zesde
   herstelronde, probe protolink-echt). Een regel is in SQL vervalst
   (voor.lijst [5] wordt [555]); een tussenobject met toJSON, als
   [[Prototype]] van Array.prototype, geeft voor [555] de echte lijst terug.
   Geen sleutel erbij op een bewaakt prototype, wel een andere ouder:
   ongemoeid() is onwaar, en daarna geeft de onthouden controle het oordeel
   van de oude over de lijst van de lezer. */
test('ketencontrole: een schakel met toJSON onder Array.prototype tijdens de eerste controle laat geen vals oordeel onthouden', t => {
  const p = proef(t), j = journaal(p), vorm = require('../server/db/audit-vorm'), OP = Object.prototype;
  p.save.audit.batch(() => { for (let i = 0; i < 300; i++) j.noteer({ actor: 'lid-' + (i % 3), actie: 'POST /api/x/' + i, niveau: 'api', uitslag: '200', voor: { lijst: [i] } }); });
  const nr = p.conn.prepare("SELECT nr FROM audit_rij WHERE naam='apiSpoor' ORDER BY nr LIMIT 1 OFFSET 5").get().nr;
  const rij = JSON.parse(p.kluis.ontsleutel(p.conn.prepare("SELECT waarde FROM audit_rij WHERE naam='apiSpoor' AND nr=?").get(nr).waarde));
  const echt = rij.voor.lijst.slice(); rij.voor = { lijst: [555] };
  p.conn.prepare("UPDATE audit_rij SET waarde=? WHERE naam='apiSpoor' AND nr=?").run(p.kluis.versleutel(JSON.stringify(rij)), nr);
  p.conn.prepare("UPDATE audit_meta SET versie=versie+1, epoch=epoch+1 WHERE naam='apiSpoor'").run();
  let geroepen = 0, nu;
  const tussen = Object.create(OP, { toJSON: { configurable: true, get() {
    geroepen++; return function () { return this.length === 1 && this[0] === 555 ? echt : this; };
  } } });
  Object.setPrototypeOf(Array.prototype, tussen);
  try { nu = vorm.ongemoeid(); j.controleer(); } finally { Object.setPrototypeOf(Array.prototype, OP); }
  assert.equal(nu, false, 'de schakel wordt gezien');
  assert.ok(geroepen > 0, 'en hij deed mee in die aanroep');
  assert.deepEqual(lezer(p)[5].voor, { lijst: [555] }, 'de lezer ziet de vervalsing');
  const oud = naslag(lezer(p));
  assert.equal(oud.heel, false);
  assert.deepEqual(j.controleer(), oud, 'het onthouden oordeel is dat van de oude over de lijst van de lezer');
  assert.deepEqual(j.controleer(), oud, 'ook warm');
});

/* EEN U+FFFD IN EEN GESLOTEN PAGINA, OP DE ECHTE OPSLAG (aanval op de vijfde
   herstelronde, probe surrogaat-echt). vers() nam som en parse over
   `'' + buffer`; een Symbol.toPrimitive ERBIJ op Object.prototype, een lezing
   lang, gaf daar een eenzaam surrogaat voor in de plaats. Dat hasht in UTF-8
   als U+FFFD: dezelfde som, een andere rij. De tekst komt nu uit een
   TextDecoder: de lezer krijgt de echte rij of een fout, nooit het surrogaat. */
test('een Symbol.toPrimitive op Object.prototype geeft bij een U+FFFD in de pagina de echte rij of een fout, nooit een andere', t => {
  const p = proef(t), j = journaal(p);
  p.save.audit.batch(() => { for (let i = 0; i < 300; i++) j.noteer({ actor: 'lid-1', actie: i === 5 ? 'GET /api/x/\uFFFD' : 'POST /api/x/' + i, niveau: 'api', uitslag: '200' }); });
  const OP = Object.prototype; // pagina 0 is nog niet gelezen: de lezing hieronder pakt haar uit
  let r5;
  Object.defineProperty(OP, Symbol.toPrimitive, { configurable: true, value(hint) {
    if (this instanceof Uint8Array) return Buffer.prototype.toString.call(this, 'utf8').replace('GET /api/x/\uFFFD', 'GET /api/x/\uD800');
    const v = this.valueOf(); return v !== this ? v : OP.toString.call(this);
  } });
  try { try { r5 = lezer(p)[5].actie; } catch (e) { r5 = e; } } finally { delete OP[Symbol.toPrimitive]; }
  assert.ok(r5 instanceof Error || r5 === 'GET /api/x/\uFFFD', 'de echte rij of een fout: ' + escape(String(r5)));
  assert.equal(lezer(p)[5].actie, 'GET /api/x/\uFFFD', 'en daarna ook');
  assert.deepEqual(j.controleer(), naslag(lezer(p)));
});

/* EEN INDEX-SETTER OP Array.prototype BIJ EEN WARME CONTROLE (open punt van
   de vijfde herstelronde, probe open-claims wijze b). afgeleid() verzamelde
   de onthouden uitkomsten met push; een setter kreeg ze zo in handen en kon
   het oordeel van die aanroep verwisselen. */
test('ketencontrole: een index-setter op Array.prototype krijgt bij een warme controle niets en verwisselt niets', t => {
  const p = proef(t), j = journaal(p);
  vul(p, j, 300);
  assert.equal(j.controleer().heel, true);
  const KEYS = ['0', '1', '5', '200'], gezien = new Set(); // geen array: haar push zou de setter zelf roepen
  for (const k of KEYS) Object.defineProperty(Array.prototype, k, { configurable: true, get() { return undefined; }, set(v) {
    gezien.add(v);
    Object.defineProperty(this, k, { value: v && typeof v === 'object' && 'klopt' in v ? Object.freeze({ ...v, klopt: false }) : v, writable: true, enumerable: true, configurable: true });
  } });
  let tijdens; try { tijdens = j.controleer(); } finally { for (const k of KEYS) delete Array.prototype[k]; }
  assert.equal([...gezien].filter(v => v && typeof v === 'object' && 'klopt' in v).length, 0, 'de setter kreeg geen onthouden uitkomst');
  assert.deepEqual(tijdens, naslag(lezer(p)));
  assert.deepEqual(j.controleer(), naslag(lezer(p)));
});

/* HET BEELD HOORT BIJ DE LEZING (risico 3 van de rechter, 18 december 2026).
   auditMotor().snapshots() geeft de levende ingang van de cache, met het beeld
   en de metarij erop. leesBinnen bouwde verder op dat beeld en vanaf de kop
   van die metarij: een nagemaakt beeld of een van een andere instantie liet
   ieder volgend noteer gooien tot een herstart, en een echt beeld van een
   ander journaal of van eerder, of een kop die verder stond, legde andere
   rijen onder de lezer dan er in SQLite staan. Nu bouwt leesBinnen alleen op
   het beeld waaruit de lezing op de ingang zelf gemaakt is, met epoch en kop
   van toen, en alleen als die lezing van dit journaal en dit epoch is (de
   herkomst in server/db/audit-stukken.js); het beeld, het epoch en de kop
   op de ingang leest het daarvoor niet. */
/* De lezing op de ingang ligt vast (server/db/audit-ingang.js): een
   toewijzing in strikte code en Object.defineProperty gooien, Reflect.set
   en Reflect.defineProperty geven false, een toewijzing in slordige code
   doet niets, en de ingang houdt haar lezing. */
function vervangLezing(ing, w) {
  const echt = ing.waarde;
  assert.throws(() => { ing.waarde = w; }, TypeError, 'de lezing op de ingang ligt vast');
  assert.throws(() => Object.defineProperty(ing, 'waarde', { configurable: true, get: () => w }), TypeError, 'ook geen accessor');
  assert.throws(() => Object.defineProperty(ing, 'waarde', { value: w }), TypeError, 'ook geen andere waarde');
  assert.equal(Reflect.set(ing, 'waarde', w), false, 'Reflect.set geeft false');
  assert.equal(Reflect.defineProperty(ing, 'waarde', { value: w }), false, 'Reflect.defineProperty geeft false');
  assert.equal(Reflect.defineProperty(ing, 'waarde', { configurable: true, get: () => w }), false, 'ook voor een accessor');
  new Function('o', 'w', 'o.waarde = w;')(ing, w); // slordige code: geen fout, en geen effect
  assert.equal(ing.waarde, echt, 'de ingang houdt haar lezing');
  return echt;
}
test('het beeld hoort bij de lezing: een vervangen beeld of kop op de ingang laat het journaal niet gooien, en de lezer ziet wat er in SQLite staat', t => {
  const p = proef(t), j = journaal(p), h = p.handeling();
  vul(p, j, 300); p.save.audit.batch(() => { for (let i = 0; i < 140; i++) h.noteer(regel('/h/' + i)); });
  const ingang = naam => new Map(require('../server/db/sqlite').auditMotor().snapshots()).get(naam);
  const ouder = ingang('apiSpoor').beeld; vul(p, j, 3);
  const echt = ingang('apiSpoor').beeld, ander = ingang('handelingLog').beeld;
  const pogingen = {
    'een kopie': () => Object.freeze({ ...echt }),
    'een erfgenaam': () => Object.create(echt),
    'de staart als pagina': () => Object.freeze({ ...echt, paginas: Object.freeze([...echt.paginas, echt.staart]), staart: null }),
    'een pagina dubbel': () => Object.freeze({ ...echt, paginas: Object.freeze([echt.paginas[0], ...echt.paginas]) }),
    'een beeld van een andere instantie': () => require('../server/db/audit-projectie')().volgende(null, [{ nr: 1, tekst: '{}' }], 1),
    'het echte beeld van een ander journaal': () => ander,
    'een ouder echt beeld van dit journaal': () => ouder
  };
  let n = 303;
  const zelfde = wat => {
    assert.deepEqual([...lezer(p)], p.lees('apiSpoor').commandJournaal, wat + ': de lezer ziet SQLite');
    assert.deepEqual(naast(p, j, wat), { heel: true, regels: n });
  };
  for (const [wat, nep] of Object.entries(pogingen)) {
    assert.equal(ingang('apiSpoor'), ingang('apiSpoor'), wat + ': dit is de levende ingang');
    ingang('apiSpoor').beeld = nep();
    j.noteer({ actor: 'b', actie: wat, niveau: 'api', uitslag: '200' }); n++;
    zelfde(wat);
    ingang('apiSpoor').beeld = nep();
    vul(p, j, 2, 'c'); n += 2; // een bundel
    zelfde(wat + ', in een bundel');
  }
  // Een kop op de ingang die verder staat: leesBinnen las vanaf die kop en sloeg de nieuwe rij over.
  const i = ingang('apiSpoor'); i.meta = { ...i.meta, kop: i.meta.kop + 5 };
  j.noteer({ actor: 'b', actie: 'kop', niveau: 'api', uitslag: '200' }); n++;
  zelfde('een kop die verder staat');
  /* De lezing van een ANDER journaal op de ingang, en op db.data (zodat de
     save geen lokaal werk ziet en niets vervangt): de herkomst van die lezing
     hoort bij handelingLog, in hetzelfde epoch. leesBinnen neemt haar niet. */
  const meta = naam => p.conn.prepare('SELECT epoch FROM audit_meta WHERE naam=?').get(naam).epoch;
  assert.equal(meta('apiSpoor'), meta('handelingLog'), 'hetzelfde epoch');
  p.db.data.apiSpoor = vervangLezing(ingang('apiSpoor'), ingang('handelingLog').waarde);
  j.noteer({ actor: 'b', actie: 'ander journaal', niveau: 'api', uitslag: '200' }); n++;
  zelfde('de lezing van een ander journaal');
  vul(p, j, 2, 'd'); n += 2;
  zelfde('de lezing van een ander journaal, daarna een bundel');
  assert.deepEqual(p.lees('handelingLog').map(r => r.pad), [...p.db.data.handelingLog].map(r => r.pad), 'het andere journaal is ongemoeid');
});

/* Twee journalen van DEZELFDE vorm (securityLog en handelingLog, beide een
   lijst, nieuwste eerst), en het journaal dat de vreemde lezing krijgt staat
   verder: zonder de naam in de herkomst bouwde leesBinnen stil verder op het
   beeld van handelingLog, zonder te gooien, en bleef de lezer van
   securityLog die rijen tonen. */
test('de lezing van een ander journaal van dezelfde vorm op de ingang: de lezer ziet na de eerste schrijf weer SQLite', t => {
  const p = proef(t, { securityLog: [] }), sl = p.save.audit.open('securityLog'), hl = p.save.audit.open('handelingLog');
  p.save.audit.batch(() => { for (let i = 0; i < 300; i++) hl.append(() => ({ bron: 'hl', i })); });
  let n = 0;
  p.save.audit.batch(() => { for (let i = 0; i < 500; i++) sl.append(() => ({ bron: 'sl', i: n++ })); });
  const ingang = naam => new Map(require('../server/db/sqlite').auditMotor().snapshots()).get(naam);
  p.db.data.securityLog = vervangLezing(ingang('securityLog'), ingang('handelingLog').waarde);
  const zelfde = wat => assert.deepEqual([...sl.view()].map(r => r.bron + r.i), p.lees('securityLog').map(r => r.bron + r.i), wat);
  sl.append(() => ({ bron: 'sl', i: n++ })); zelfde('na een noteer');
  p.save.audit.batch(() => { for (let i = 0; i < 3; i++) sl.append(() => ({ bron: 'sl', i: n++ })); }); zelfde('na een bundel');
  assert.equal(p.lees('securityLog').length, 504);
});

/* Hetzelfde, maar de eerste schrijf na de vervanging is een audit.batch
   (buiten bijeen: een transactie, zonder voorlopige lezing). Daarna staat
   in SQLite precies wat er geschreven is en ziet de lezer weer SQLite. De
   bundel van bijeen: 'een vervangen lezing of versie op de ingang'. */
test('de lezing van een ander journaal op de ingang, en dan eerst een bundel: na de commit ziet de lezer SQLite', t => {
  const p = proef(t, { securityLog: [] }), sl = p.save.audit.open('securityLog'), hl = p.save.audit.open('handelingLog');
  p.save.audit.batch(() => { for (let i = 0; i < 300; i++) hl.append(() => ({ bron: 'hl', i })); });
  let n = 0;
  p.save.audit.batch(() => { for (let i = 0; i < 500; i++) sl.append(() => ({ bron: 'sl', i: n++ })); });
  const ingang = naam => new Map(require('../server/db/sqlite').auditMotor().snapshots()).get(naam);
  p.db.data.securityLog = vervangLezing(ingang('securityLog'), ingang('handelingLog').waarde);
  p.save.audit.batch(() => { for (let i = 0; i < 3; i++) sl.append(() => ({ bron: 'sl', i: n++ })); });
  const sql = p.lees('securityLog').map(r => r.bron + r.i);
  assert.deepEqual(sql, Array.from({ length: 503 }, (_, i) => 'sl' + (502 - i)), 'SQLite draagt precies wat er geschreven is');
  assert.deepEqual([...sl.view()].map(r => r.bron + r.i), sql, 'de lezer ziet na de commit SQLite');
  assert.deepEqual(p.lees('handelingLog').length, 300, 'het andere journaal is ongemoeid');
});

/* Een vervangen LEZING of VERSIE op de ingang (bij een gelijke versie gaf de
   opslag de ingang zelf terug). De lezing van een ander journaal (op
   dezelfde versie: de naam in de herkomst telt), een nagemaakte kopie
   (zonder herkomst: de metarij telt niet), een oudere lezing van dit
   journaal, een lezing uit een ouder epoch, of een accessor die eerst de
   echte lezing geeft en daarna die van een ander journaal (vast() leest de
   lezing een keer): view() toont SQLite meteen, zonder schrijf, en binnen
   een bundel bouwt de voorlopige lezing op SQLite verder (view() toont
   SQLite plus de nieuwe regels; probe ingang-bundel van de keurder van de
   bouw). Een metarij met een versie vooruit (vervangen of op haar plaats
   verhoogd): na de eerste schrijf ziet de lezer SQLite, en niet eenmaal de
   lezing van voor die schrijf. Op pas 6 toonde view() binnen de bundel de
   regels van de vervangen lezing; op pas 3, ontwerp A, main en de basis
   toonde view() de vervangen lezing tot de eerste schrijf. */
const VERVANGEN = {
  'de lezing van een ander journaal': (ing, w) => vervangLezing(ing, w.ander),
  'een nagemaakte lezing zonder herkomst': (ing, w) => vervangLezing(ing, [...w.ander]),
  'een oudere lezing van dit journaal': (ing, w) => vervangLezing(ing, w.oud),
  'een lezing uit een ouder epoch': (ing, w) => vervangLezing(ing, w.ouderEpoch),
  'een accessor die eerst de echte lezing geeft': (ing, w) => {
    let n = 0;
    const echt = Object.getOwnPropertyDescriptor(ing, 'waarde').value;
    assert.throws(() => Object.defineProperty(ing, 'waarde', { configurable: true, enumerable: true, get: () => (n++ ? w.ander : echt), set() {} }), TypeError);
    return ing.waarde;
  },
  /* De tweede lezing echt, de andere vreemd: zo kwam vast() in leesBinnen
     langs en lazen vernieuw en de bundel de vreemde lezing. Het gedrag telt
     (gooit de poging niet, dan moet de rest van de toets het vangen); db.data
     blijft ongemoeid, dus eerst een schrijf. */
  'een accessor die eerst een vreemde lezing geeft': (ing, w) => {
    let n = 0;
    const echt = Object.getOwnPropertyDescriptor(ing, 'waarde').value;
    try { Object.defineProperty(ing, 'waarde', { configurable: true, enumerable: true, get: () => (n++ === 1 ? echt : w.ander), set() {} }); }
    catch (e) { assert.ok(e instanceof TypeError); }
    return null;
  },
  /* Een lezing die leesBinnen in een open transactie maakte die daarna
     terugdraaide: dit journaal en epoch, een kop vooruit, en na een echte
     schrijf dezelfde versie. Zonder vaste lezing op de ingang toonde view()
     de teruggedraaide regel (slotkeurder van pas 7, ingang-terug). */
  'een lezing uit een teruggedraaide bundel': (ing, w) => vervangLezing(ing, w.terug),
  'een metarij met een versie vooruit': ing => { ing.meta = { ...ing.meta, versie: ing.meta.versie + 1 }; return null; },
  'een versie vooruit op haar plaats': ing => { ing.meta.versie++; return null; }
};
for (const [wat, vervang] of Object.entries(VERVANGEN))
  test('een vervangen lezing of versie op de ingang (' + wat + '): view() toont SQLite, ook binnen een bundel en na een schrijf', async t => {
    const ingang = naam => new Map(require('../server/db/sqlite').auditMotor().snapshots()).get(naam);
    const p = proef(t, { securityLog: [] }), sl = p.save.audit.open('securityLog'), hl = p.save.audit.open('handelingLog');
    p.save.audit.batch(() => { for (let i = 0; i < 300; i++) hl.append(() => ({ bron: 'hl', i })); });
    let n = 0;
    p.save.audit.batch(() => { for (let i = 0; i < 200; i++) sl.append(() => ({ bron: 'sl', i: n++ })); });
    const w = { ouderEpoch: sl.view() };
    sl.rewrite(l => { l.pop(); return {}; });
    p.save.audit.batch(() => { for (let i = 0; i < 200; i++) sl.append(() => ({ bron: 'sl', i: n++ })); });
    w.oud = sl.view();
    p.save.audit.batch(() => { for (let i = 0; i < 5; i++) sl.append(() => ({ bron: 'sl', i: n++ })); });
    sl.view();
    if (wat === 'een lezing uit een teruggedraaide bundel') {
      const spook = l => l && Array.from(l, r => r && r.bron).includes('spook');
      await p.bijeen(async () => {
        sl.append(() => ({ bron: 'spook', i: 1 }));
        sl.append(() => {
          const s = ingang('securityLog').waarde;
          if (spook(s)) { w.terug = s; throw new Error('terug'); }
          return { bron: 'spook', i: 2 };
        });
      }).catch(e => assert.equal(e.message, 'terug'));
      assert.ok(spook(w.terug), 'de teruggedraaide lezing is gevangen');
      assert.ok(!p.lees('securityLog').some(r => r.bron === 'spook'), 'SQLite draagt de bundel niet');
    }
    const versie = naam => p.conn.prepare('SELECT versie FROM audit_meta WHERE naam=?').get(naam).versie;
    for (let k = 0; k < 1000 && versie('handelingLog') < versie('securityLog'); k++) hl.append(() => ({ bron: 'hl', i: 'x' }));
    assert.equal(versie('handelingLog'), versie('securityLog'), 'het andere journaal staat op dezelfde versie');
    w.ander = hl.view(); const hlN = p.lees('handelingLog').length;
    const sqlRijen = () => p.lees('securityLog').map(r => r.bron + r.i), lezer = () => [...sl.view()].map(r => r && r.bron + r.i);
    const zet = () => { const nep = vervang(ingang('securityLog'), w); if (nep) p.db.data.securityLog = nep; return nep; };
    if (zet()) assert.deepEqual(lezer(), sqlRijen(), wat + ': view() toont SQLite, zonder schrijf');
    else {
      sl.append(() => ({ bron: 'sl', i: n++ }));
      assert.deepEqual(lezer(), sqlRijen(), wat + ': na de eerste schrijf');
    }
    const voor = sqlRijen();
    zet();
    let tijdens = null;
    const nieuw = [n, n + 1, n + 2]; n += 3; // de bundel roept een bewerker vaker aan: vaste nummers
    await p.bijeen(async () => {
      for (const i of nieuw) sl.append(() => ({ bron: 'sl', i }));
      tijdens = lezer();
    });
    assert.deepEqual(tijdens, [...nieuw.map(i => 'sl' + i).reverse(), ...voor], wat + ': binnen de bundel SQLite plus de nieuwe regels');
    assert.deepEqual(sqlRijen(), tijdens, wat + ': SQLite draagt precies wat er geschreven is');
    assert.deepEqual(lezer(), sqlRijen(), wat + ': na de commit');
    assert.equal(p.lees('handelingLog').length, hlN, wat + ': het andere journaal is ongemoeid');
  });

/* EEN VERVANGEN VERSIE OP DE INGANG EN DE SAVE (slotkeurder van pas 8,
   meta-spoof). Een andere versie op de metarij van de ingang laat de lezer
   SQLite zien (hierboven), en ze laat ook de verouderd-controle van de
   save niet slagen: zoals op main en de basis geeft de volgende lezing een
   verse ingang met de versie uit SQLite (vast(): ook de versie op de
   metarij moet kloppen), en een save met lokaal werk na een schrijver van
   buiten gooit 'verouderd' terwijl SQLite de externe regel houdt. Op pas 7
   en 8 bleef de vervangen versie op de ingang staan, sloeg de save de
   controle over en verdween de externe regel (versie vooruit), of weigerde
   de save gewoon lokaal werk (versie terug). De vierde vorm haalt de
   metarij van de ingang weg en hangt een getter meta ERBIJ op
   Object.prototype die alleen voor deze ingang een versie vooruit geeft
   (ingang-velden proto-meta); een toewijzing elders landt als eigen veld.
   De vijfde zet een accessor op de versie die eerst de echte versie geeft
   en daarna een vooruit, met een view() ertussen (meta-spoof accessor
   view extern); zonder die view() ertussen wint hij nog, zoals op main en
   de basis (open). */
const VERSIE = {
  'een metarij met een versie vooruit': ing => { ing.meta = { ...ing.meta, versie: ing.meta.versie + 1 }; },
  'een versie vooruit op haar plaats': ing => { ing.meta.versie++; },
  'een versie terug op haar plaats': ing => { ing.meta.versie--; },
  'een getter meta ERBIJ op Object.prototype': (ing, t) => {
    const nep = { ...ing.meta, versie: ing.meta.versie + 1 };
    assert.ok(delete ing.meta, 'de metarij is van de ingang af');
    Object.defineProperty(Object.prototype, 'meta', { configurable: true, get() { return this === ing ? nep : undefined; },
      set(v) { Object.defineProperty(this, 'meta', { value: v, writable: true, enumerable: true, configurable: true }); } });
    t.after(() => { delete Object.prototype.meta; });
    assert.equal(ing.meta, nep, 'de ingang leest de getter');
  },
  'een accessor op de versie die eerst de echte geeft, met een view() ertussen': (ing, t, poort) => {
    const echt = ing.meta.versie;
    let n = 0;
    ing.meta = { ...ing.meta, get versie() { return n++ ? echt + 1 : echt; } };
    poort.view();
  },
  /* vernieuw las de versie in vast() en bij een verschil leesBinnen nog
     eens: wie de eerste keer vooruit en de tweede keer de echte geeft, hield
     de ingang in de cache (slotkeurder van pas 9, meta-wissel VTV). */
  'een accessor op de versie die eerst vooruit, dan de echte en dan weer vooruit geeft': ing => {
    const echt = ing.meta.versie;
    let n = 0;
    ing.meta = { ...ing.meta, get versie() { return ++n === 2 ? echt : echt + 1; } };
  },
  /* Hetzelfde met een view() ertussen: de echte, een vooruit, de echte en
     dan weer een vooruit (meta-wissel TVTV met twee view()). */
  'een accessor op de versie die de echte, een vooruit, de echte en weer een vooruit geeft, met een view() ertussen': (ing, t, poort) => {
    const echt = ing.meta.versie;
    let n = 0;
    ing.meta = { ...ing.meta, get versie() { return 'TVTV'[Math.min(n++, 3)] === 'T' ? echt : echt + 1; } };
    poort.view();
  }
};
for (const [wat, zet] of Object.entries(VERSIE))
  test('een vervangen lezing of versie op de ingang en de save (' + wat + '): de volgende lezing draagt de versie uit SQLite, en lokaal werk na een schrijver van buiten verliest de externe regel niet', t => {
    const ingang = () => new Map(require('../server/db/sqlite').auditMotor().snapshots()).get('apiSpoor');
    const p = proef(t), j = journaal(p), poort = p.save.audit.open('apiSpoor');
    for (let i = 0; i < 30; i++) j.noteer({ actor: 'lid', actie: 'r' + i });
    poort.view();
    const meta = () => p.conn.prepare('SELECT * FROM audit_meta WHERE naam=?').get('apiSpoor');
    zet(ingang(), t, poort);
    const lokaal = JSON.parse(JSON.stringify(poort.view()));
    assert.equal(ingang().meta.versie, meta().versie, wat + ': de ingang draagt weer de versie uit SQLite');
    lokaal.commandJournaal.shift();
    p.db.data.apiSpoor = lokaal;
    const m = meta(), laatste = p.conn.prepare('SELECT waarde FROM audit_rij WHERE naam=? AND nr=?').get('apiSpoor', m.kop);
    p.conn.exec('BEGIN IMMEDIATE'); // een schrijver van buiten: een regel en een versie erbij
    p.conn.prepare('INSERT INTO audit_rij VALUES(?,?,?)').run('apiSpoor', m.kop + 1, laatste.waarde);
    p.conn.prepare('UPDATE audit_meta SET versie=versie+1, kop=kop+1, totaal=totaal+1 WHERE naam=?').run('apiSpoor');
    p.conn.exec('COMMIT');
    assert.throws(() => p.save(), /verouderd/, wat + ': de save gooit');
    assert.equal(p.lees('apiSpoor').commandJournaal.length, 31, wat + ': SQLite houdt de externe regel');
  });

/* EEN METARIJ DIE VAN BUITEN UIT SQL VERDWIJNT (slotkeurder van pas 9,
   mutant K02: vast() zonder controle op de metarij). Ligt de ingang in de
   cache terwijl een schrijver van buiten de metarij wist, dan gooit view()
   geen TypeError: auditMotor().view geeft undefined (geen journaal) en
   poort.view() migreert het journaal opnieuw uit db.data, zoals op main en
   de basis. De migratie begint weer bij versie 1 en epoch 1, en een lezing
   uit het vorige leven kan hetzelfde epoch dragen; daarom laat open() na
   een migratie de oude ingang los. Op main, de basis en pas 9 bleef zij
   staan: met lokaal werk op db.data (de oudste regel eraf) toonde de lezer
   daarna nog de oude regels terwijl SQLite het lokale werk droeg, en
   gooiden noteer en save 'verouderd'. */
for (const lokaal of [false, true])
  test('een metarij die van buiten verdwijnt (' + (lokaal ? 'met' : 'zonder') + ' lokaal werk): view() gooit niet en migreert opnieuw uit db.data; de lezer ziet SQLite, noteer en save slagen', t => {
    const p = proef(t), j = journaal(p), poort = p.save.audit.open('apiSpoor');
    for (let i = 0; i < 30; i++) j.noteer({ actor: 'lid', actie: 'r' + i });
    poort.view();
    if (lokaal) { const l = JSON.parse(JSON.stringify(poort.view())); l.commandJournaal.shift(); p.db.data.apiSpoor = l; }
    const acties = w => w.commandJournaal.map(r => r.actie), verwacht = acties(p.db.data.apiSpoor);
    assert.equal(verwacht.length, lokaal ? 29 : 30);
    p.conn.prepare('DELETE FROM audit_meta WHERE naam=?').run('apiSpoor'); // een schrijver van buiten
    assert.equal(require('../server/db/sqlite').auditMotor().view('apiSpoor'), undefined, 'zonder metarij geen journaal, en geen TypeError');
    assert.deepEqual(acties(poort.view()), verwacht, 'de lezer ziet de nieuwe migratie');
    assert.deepEqual(acties(p.lees('apiSpoor')), verwacht, 'SQLite draagt db.data');
    assert.deepEqual([p.conn.prepare('SELECT versie, epoch FROM audit_meta WHERE naam=?').get('apiSpoor')].map(m => [m.versie, m.epoch]), [[1, 1]]);
    j.noteer({ actor: 'lid', actie: 'na' });
    p.db.data.ander = { waarde: 2 }; p.save();
    assert.deepEqual(acties(p.lees('apiSpoor')), [...verwacht, 'na'], 'noteer en save na de migratie');
    assert.deepEqual(acties(poort.view()), acties(p.lees('apiSpoor')), 'de lezer ziet SQLite');
  });

/* LOKAAL WERK EN EEN SCHRIJVER VAN BUITEN VOOR DE view() (slotkeurder van
   pas 11, stap-reeks VT:levs). Een accessor op de versie van de metarij van
   de ingang die eerst een vooruit en daarna de echte geeft. Op main en de
   basis leest leesBinnen die versie bij elke view(): de vooruit (gelijk aan
   SQLite na de schrijver; de lezer toont daar dan nog de oude regels) en
   daarna, voor de pending van het lokale werk, de echte, en de save gooit
   'verouderd'. vast() las haar alleen als de versie uit de herkomst gelijk
   was aan SQLite; na de schrijver dus niet, zodat de pending de vooruit
   kreeg, de save de controle oversloeg en de externe regel verdween. vast()
   leest de versie op de metarij nu eerst en precies een keer, zoals
   leesBinnen op main en de basis; de lezer ziet hier wel SQLite. */
test('een accessor op de versie die eerst vooruit en dan de echte geeft, met lokaal werk en een schrijver van buiten voor de view(): de save gooit en SQLite houdt de externe regel', t => {
  const ingang = () => new Map(require('../server/db/sqlite').auditMotor().snapshots()).get('apiSpoor');
  const p = proef(t), j = journaal(p), poort = p.save.audit.open('apiSpoor');
  for (let i = 0; i < 30; i++) j.noteer({ actor: 'lid', actie: 'r' + i });
  poort.view();
  const ing = ingang(), echt = ing.meta.versie;
  let n = 0;
  ing.meta = { ...ing.meta, get versie() { return n++ ? echt : echt + 1; } };
  const lokaal = JSON.parse(JSON.stringify(p.db.data.apiSpoor));
  lokaal.commandJournaal.shift();
  p.db.data.apiSpoor = lokaal;
  const m = p.conn.prepare('SELECT * FROM audit_meta WHERE naam=?').get('apiSpoor');
  const laatste = p.conn.prepare('SELECT waarde FROM audit_rij WHERE naam=? AND nr=?').get('apiSpoor', m.kop);
  p.conn.exec('BEGIN IMMEDIATE'); // een schrijver van buiten: een regel en een versie erbij
  p.conn.prepare('INSERT INTO audit_rij VALUES(?,?,?)').run('apiSpoor', m.kop + 1, laatste.waarde);
  p.conn.prepare('UPDATE audit_meta SET versie=versie+1, kop=kop+1, totaal=totaal+1 WHERE naam=?').run('apiSpoor');
  p.conn.exec('COMMIT');
  assert.equal(poort.view().commandJournaal.length, 31, 'de lezer ziet de externe regel');
  assert.throws(() => p.save(), /verouderd/, 'de save gooit');
  assert.equal(p.lees('apiSpoor').commandJournaal.length, 31, 'SQLite houdt de externe regel');
});

/* DE VERSIE EEN KEER EN ALS EERSTE (hersteller van pas 12). Mutanten op
   vast() die de versie op de metarij van de ingang twee keer lezen (P03:
   twee keer voor de herkomst; P13: eerst en na de herkomst nog eens)
   overleefden de toets hierboven en alle twaalf toetsbestanden, en
   verloren op pas 12 de externe regel waar main en de basis houden. Hier
   geeft een accessor op die versie per lezing een letter uit een patroon
   (T de echte versie van bij het zetten, V een vooruit; de laatste letter
   herhaalt), als veld op de ingang of als getter meta ERBIJ op
   Object.prototype, en dan volgen stappen: l lokaal werk op db.data (de
   oudste regel eraf), e een schrijver van buiten (een regel en een versie
   erbij), v poort.view(), p auditMotor().poll() en s de save. Elke rij
   komt uit de stap-reeks van de slotkeurder van pas 11, waar main, de
   basis en pas 3 er de externe regel houden. Met de vast() van pas 11 (de
   versie pas na de herkomst) verloren op pas 12 alle rijen behalve TTV de
   externe regel; met P03 VTV, VTVT en TTV; met P13 TTV. Sinds pas 13 komt
   wat de save verwacht uit de herkomst (de toets hieronder) en zakken deze
   rijen met die drie niet meer. */
const VOLGORDE = [['VT', 'leps'], ['VTV', 'levs'], ['VTVT', 'leps'], ['TTV', 'vels'], ['TVT', 'velvs'],
  ['VT', 'levs', 'getter meta ERBIJ']];
for (const [patroon, stappen, erbij] of VOLGORDE)
  test('de versie op de metarij een keer en als eerste gelezen (' + [patroon, stappen, erbij].filter(Boolean).join(', ') + '): de save gooit, SQLite houdt de externe regel en elke view() toont SQLite', t => {
    const motor = () => require('../server/db/sqlite').auditMotor();
    const p = proef(t), j = journaal(p), poort = p.save.audit.open('apiSpoor');
    for (let i = 0; i < 30; i++) j.noteer({ actor: 'lid', actie: 'r' + i });
    poort.view();
    const ing = new Map(motor().snapshots()).get('apiSpoor'), echt = ing.meta.versie;
    let n = 0;
    const meta = Object.defineProperty({ ...ing.meta }, 'versie', { enumerable: true,
      get: () => patroon[Math.min(n++, patroon.length - 1)] === 'T' ? echt : echt + 1 });
    if (!erbij) ing.meta = meta;
    else {
      assert.ok(delete ing.meta, 'de metarij is van de ingang af');
      Object.defineProperty(Object.prototype, 'meta', { configurable: true, get() { return this === ing ? meta : undefined; },
        set(v) { Object.defineProperty(this, 'meta', { value: v, writable: true, enumerable: true, configurable: true }); } });
      t.after(() => { delete Object.prototype.meta; });
    }
    const acties = w => Array.from(w.commandJournaal, r => r.actie);
    for (const s of stappen) {
      if (s === 'l') { const l = JSON.parse(JSON.stringify(p.db.data.apiSpoor)); l.commandJournaal.shift(); p.db.data.apiSpoor = l; }
      else if (s === 'e') {
        const m = p.conn.prepare('SELECT * FROM audit_meta WHERE naam=?').get('apiSpoor');
        const laatste = p.conn.prepare('SELECT waarde FROM audit_rij WHERE naam=? AND nr=?').get('apiSpoor', m.kop);
        p.conn.exec('BEGIN IMMEDIATE');
        p.conn.prepare('INSERT INTO audit_rij VALUES(?,?,?)').run('apiSpoor', m.kop + 1, laatste.waarde);
        p.conn.prepare('UPDATE audit_meta SET versie=versie+1, kop=kop+1, totaal=totaal+1 WHERE naam=?').run('apiSpoor');
        p.conn.exec('COMMIT');
      } else if (s === 'v') assert.deepEqual(acties(poort.view()), acties(p.lees('apiSpoor')), 'view() toont SQLite');
      else if (s === 'p') motor().poll();
      else assert.throws(() => p.save(), /verouderd/, 'de save gooit');
    }
    assert.equal(p.lees('apiSpoor').commandJournaal.length, 31, 'SQLite houdt de externe regel');
  });

/* DE VERSIE DIE DE SAVE VERWACHT KOMT NIET VAN DE METARIJ (slotkeurder van
   pas 12). Hier geeft een accessor op de metarij zelf per lezing een NIEUWE
   metarij met een letter uit een patroon als versie (T de echte versie van
   bij het zetten, V een vooruit; de laatste letter herhaalt), als eigen
   accessor op de ingang of als getter meta ERBIJ op Object.prototype, en
   dan volgen de stappen van de toets hierboven. Op pas 12 las vast() de
   metarij een keer en publiceer voor de pending van het lokale werk nog
   eens; main en de basis lezen haar bij een verschil in leesBinnen drie
   keer (versie, epoch en kop) en dan in publiceer. Zo gaf TVT en VVT de
   pending op pas 12 de vooruit, sloeg de save de verouderd-controle over
   en verdween de externe regel, waar main, de basis en pas 3 'verouderd'
   gooiden; met TTV en VTV verloren juist main, de basis en pas 3 hem. Met
   V en lokaal werk na de schrijver, zonder view() ertussen (les, els),
   nam vervangingen() de versie zonder pending van de metarij en verloren
   pas 12, main, de basis en pas 3 de regel alle vier. Sinds het herstel
   komen de versie van een nieuwe pending en wat de save verwacht uit de
   herkomst van de vaste lezing (verwacht in
   ../server/db/audit-publicatie.js): alle rijen houden. */
const METARIJ = [['TVT', 'elps'], ['TVT', 'levs'], ['VVT', 'lpes'], ['VVT', 'lves'], ['TTV', 'elps'], ['VTV', 'lpes'],
  ['V', 'les'], ['V', 'els'], ['TVT', 'levs', 'ERBIJ'], ['VVT', 'lves', 'ERBIJ'], ['V', 'les', 'ERBIJ']];
for (const [patroon, stappen, erbij] of METARIJ)
  test('de versie die de save verwacht komt niet van de metarij (' + [patroon, stappen, erbij && 'getter meta ERBIJ'].filter(Boolean).join(', ') + '): de save gooit, SQLite houdt de externe regel en elke view() toont SQLite', t => {
    const motor = () => require('../server/db/sqlite').auditMotor();
    const p = proef(t), j = journaal(p), poort = p.save.audit.open('apiSpoor');
    for (let i = 0; i < 30; i++) j.noteer({ actor: 'lid', actie: 'r' + i });
    poort.view();
    const ing = new Map(motor().snapshots()).get('apiSpoor'), { versie: echt, ...rest } = ing.meta;
    let n = 0;
    const meta = () => ({ ...rest, versie: patroon[Math.min(n++, patroon.length - 1)] === 'T' ? echt : echt + 1 });
    const zet = (doel, v) => Object.defineProperty(doel, 'meta', { value: v, writable: true, enumerable: true, configurable: true });
    assert.ok(delete ing.meta, 'de metarij is van de ingang af');
    if (!erbij) Object.defineProperty(ing, 'meta', { configurable: true, enumerable: true, get: meta, set(v) { zet(ing, v); } });
    else {
      Object.defineProperty(Object.prototype, 'meta', { configurable: true, get() { return this === ing ? meta() : undefined; }, set(v) { zet(this, v); } });
      t.after(() => { delete Object.prototype.meta; });
    }
    assert.notEqual(ing.meta, ing.meta, 'elke lezing een nieuwe metarij');
    n = 0;
    const acties = w => Array.from(w.commandJournaal, r => r.actie);
    for (const s of stappen) {
      if (s === 'l') { const l = JSON.parse(JSON.stringify(p.db.data.apiSpoor)); l.commandJournaal.shift(); p.db.data.apiSpoor = l; }
      else if (s === 'e') {
        const m = p.conn.prepare('SELECT * FROM audit_meta WHERE naam=?').get('apiSpoor');
        const laatste = p.conn.prepare('SELECT waarde FROM audit_rij WHERE naam=? AND nr=?').get('apiSpoor', m.kop);
        p.conn.exec('BEGIN IMMEDIATE');
        p.conn.prepare('INSERT INTO audit_rij VALUES(?,?,?)').run('apiSpoor', m.kop + 1, laatste.waarde);
        p.conn.prepare('UPDATE audit_meta SET versie=versie+1, kop=kop+1, totaal=totaal+1 WHERE naam=?').run('apiSpoor');
        p.conn.exec('COMMIT');
      } else if (s === 'v') assert.deepEqual(acties(poort.view()), acties(p.lees('apiSpoor')), 'view() toont SQLite');
      else if (s === 'p') motor().poll();
      else assert.throws(() => p.save(), /verouderd/, 'de save gooit');
    }
    assert.equal(p.lees('apiSpoor').commandJournaal.length, 31, 'SQLite houdt de externe regel');
  });

/* EEN ACCESSOR OP DE VERSIE DIE EERST DE ECHTE GEEFT (meta-wissel van de
   slotkeurder van pas 9; hersteller van pas 13). Een accessor op de versie
   van de metarij van de ingang, als veld of in de metarij die een getter
   meta ERBIJ op Object.prototype voor deze ingang geeft, met per lezing een
   letter uit een patroon (T de echte versie, V een vooruit; de laatste
   letter herhaalt). Dan zo vaak view() als de rij zegt (minstens een: uit
   die lezing komt het lokale werk), lokaal werk op db.data (de oudste regel
   eraf), een schrijver van buiten en de save. Tot en met pas 12, en op main
   en de basis, kwam wat de save verwacht of de versie van de pending van
   die metarij: in deze twaalf varianten sloeg de save daar de
   verouderd-controle over en verdween de externe regel. Sinds pas 13 komen
   beide uit de herkomst van de vaste lezing (de toets hierboven). */
const WISSEL = [['TV', 0], ['TV', 1], ['TVV', 0], ['TVV', 1], ['TVTV', 0], ['TVTV', 1], ['TTV', 2],
  ['TV', 0, 'ERBIJ'], ['TV', 1, 'ERBIJ'], ['TVTV', 0, 'ERBIJ'], ['TVTV', 1, 'ERBIJ'], ['TTV', 2, 'ERBIJ']];
for (const [patroon, views, erbij] of WISSEL)
  test('een accessor op de versie die eerst de echte geeft (' + [patroon, views + ' view()', erbij && 'getter meta ERBIJ'].filter(Boolean).join(', ') + '): de save gooit en SQLite houdt de externe regel', t => {
    const p = proef(t), j = journaal(p), poort = p.save.audit.open('apiSpoor');
    for (let i = 0; i < 30; i++) j.noteer({ actor: 'lid', actie: 'r' + i });
    poort.view();
    const ing = new Map(require('../server/db/sqlite').auditMotor().snapshots()).get('apiSpoor'), echt = ing.meta.versie;
    let n = 0;
    const meta = Object.defineProperty({ ...ing.meta }, 'versie', { enumerable: true,
      get: () => patroon[Math.min(n++, patroon.length - 1)] === 'T' ? echt : echt + 1 });
    if (!erbij) ing.meta = meta;
    else {
      assert.ok(delete ing.meta, 'de metarij is van de ingang af');
      Object.defineProperty(Object.prototype, 'meta', { configurable: true, get() { return this === ing ? meta : undefined; },
        set(v) { Object.defineProperty(this, 'meta', { value: v, writable: true, enumerable: true, configurable: true }); } });
      t.after(() => { delete Object.prototype.meta; });
    }
    let lezing;
    for (let i = 0; i < Math.max(views, 1); i++) lezing = poort.view();
    const lokaal = JSON.parse(JSON.stringify(lezing));
    lokaal.commandJournaal.shift();
    p.db.data.apiSpoor = lokaal;
    const m = p.conn.prepare('SELECT * FROM audit_meta WHERE naam=?').get('apiSpoor');
    const laatste = p.conn.prepare('SELECT waarde FROM audit_rij WHERE naam=? AND nr=?').get('apiSpoor', m.kop);
    p.conn.exec('BEGIN IMMEDIATE'); // een schrijver van buiten: een regel en een versie erbij
    p.conn.prepare('INSERT INTO audit_rij VALUES(?,?,?)').run('apiSpoor', m.kop + 1, laatste.waarde);
    p.conn.prepare('UPDATE audit_meta SET versie=versie+1, kop=kop+1, totaal=totaal+1 WHERE naam=?').run('apiSpoor');
    p.conn.exec('COMMIT');
    assert.throws(() => p.save(), /verouderd/, 'de save gooit');
    assert.equal(p.lees('apiSpoor').commandJournaal.length, 31, 'SQLite houdt de externe regel');
  });

/* GEEN TWEEDE VAST() NA EEN MISSER (slotkeurder van pas 13, mutant R17,
   dezelfde als N01 van pas 10). Mist vast() in vernieuw, dan leest
   leesBinnen(naam, 1) zonder vast() opnieuw te vragen. Sinds wat de save
   verwacht uit de herkomst komt, houdt de toets 'vooruit, dan de echte'
   ook met een tweede vast(); hier telt een accessor op de versie van de
   metarij van de ingang haar lezingen. */
test('na een misser in vernieuw leest view() de versie op de metarij een keer: leesBinnen vraagt vast() niet opnieuw', t => {
  const p = proef(t), j = journaal(p), poort = p.save.audit.open('apiSpoor');
  for (let i = 0; i < 30; i++) j.noteer({ actor: 'lid', actie: 'r' + i });
  poort.view();
  const ing = new Map(require('../server/db/sqlite').auditMotor().snapshots()).get('apiSpoor'), echt = ing.meta.versie;
  let n = 0;
  ing.meta = Object.defineProperty({ ...ing.meta }, 'versie', { enumerable: true, get: () => (n++, echt + 1) });
  const acties = w => Array.from(w.commandJournaal, r => r.actie);
  assert.deepEqual(acties(poort.view()), acties(p.lees('apiSpoor')), 'view() toont SQLite');
  assert.equal(n, 1, 'de versie een keer gelezen');
});

/* DE PENDING BLIJFT BIJ HETZELFDE LOKALE WERK (slotkeurder van pas 13,
   mutant R10). Na lokaal werk en een schrijver van buiten krijgt de
   pending bij de eerste view() de versie van de lezing waar het werk uit
   kwam; een tweede view(), nu bij een gelijke versie, laat die pending
   staan. Gaf publiceer daar een nieuwe pending met de versie van de nieuwe
   lezing, dan sloeg de save de verouderd-controle over en verdween de
   externe regel. Op main, de basis en pas 3 gooit de save hier ook. */
for (const stappen of ['levvs', 'elvvs'])
  test('lokaal werk, een schrijver van buiten en twee view() (' + stappen + '): de save gooit en SQLite houdt de externe regel', t => {
    const p = proef(t), j = journaal(p), poort = p.save.audit.open('apiSpoor');
    for (let i = 0; i < 30; i++) j.noteer({ actor: 'lid', actie: 'r' + i });
    poort.view();
    const acties = w => Array.from(w.commandJournaal, r => r.actie);
    for (const s of stappen) {
      if (s === 'l') { const l = JSON.parse(JSON.stringify(p.db.data.apiSpoor)); l.commandJournaal.shift(); p.db.data.apiSpoor = l; }
      else if (s === 'e') {
        const m = p.conn.prepare('SELECT * FROM audit_meta WHERE naam=?').get('apiSpoor');
        const laatste = p.conn.prepare('SELECT waarde FROM audit_rij WHERE naam=? AND nr=?').get('apiSpoor', m.kop);
        p.conn.exec('BEGIN IMMEDIATE');
        p.conn.prepare('INSERT INTO audit_rij VALUES(?,?,?)').run('apiSpoor', m.kop + 1, laatste.waarde);
        p.conn.prepare('UPDATE audit_meta SET versie=versie+1, kop=kop+1, totaal=totaal+1 WHERE naam=?').run('apiSpoor');
        p.conn.exec('COMMIT');
      } else if (s === 'v') assert.deepEqual(acties(poort.view()), acties(p.lees('apiSpoor')), 'view() toont SQLite');
      else assert.throws(() => p.save(), /verouderd/, 'de save gooit');
    }
    assert.equal(p.lees('apiSpoor').commandJournaal.length, 31, 'SQLite houdt de externe regel');
  });

/* EEN NAAM ERBIJ IS GEEN AUDITJOURNAAL (slotkeurder van pas 12, mutant
   Q17: eis met `naam in vormen` in plaats van hasOwn). eis() in
   ../server/db/audit-vorm.js kent alleen de eigen namen van vormen: een
   naam ERBIJ op Object.prototype, of een die daar al stond, gooit
   'Onbekend auditjournaal.', in de poort en in de opslag, en SQLite krijgt
   er geen metarij van. Dezelfde wacht staat op main en de basis. */
test('een naam ERBIJ op Object.prototype is geen auditjournaal: eis en open gooien en SQLite krijgt geen metarij', t => {
  const p = proef(t), vorm = require('../server/db/audit-vorm');
  Object.defineProperty(Object.prototype, 'nepSpoor', { configurable: true, writable: true, value: { omgekeerd: false, max: 5 } });
  t.after(() => { delete Object.prototype.nepSpoor; });
  for (const naam of ['nepSpoor', 'toString', 'constructor', '__proto__'])
    assert.throws(() => vorm.eis(naam), /Onbekend auditjournaal/, naam);
  assert.throws(() => p.save.audit.open('nepSpoor'), /Onbekend auditjournaal/, 'de poort');
  assert.throws(() => require('../server/db/sqlite').auditMotor().open('nepSpoor'), /Onbekend auditjournaal/, 'de opslag');
  assert.equal(p.conn.prepare('SELECT COUNT(*) AS n FROM audit_meta WHERE naam=?').get('nepSpoor').n, 0, 'geen metarij');
});

/* DE WARME view() LEEST ALLEEN DE VERSIE (slotkeurder van pas 9, mutant
   K15: de snelle weg met een extra leesBinnen). Bij een gelijke versie leest
   view() uit SQLite precies een ding: de versie van de metarij (q.versie),
   zonder BEGIN en COMMIT eromheen. Gemeten door de methoden van StatementSync
   en DatabaseSync voor de duur van twee view() te omwikkelen (alleen een
   meetinstrument; daarna terug). Op main en de basis leest de warme view()
   de hele metarij twee keer, de tweede keer tussen BEGIN en COMMIT. */
test('de warme view() leest uit SQLite alleen de versie van de metarij, zonder BEGIN', t => {
  const { StatementSync } = require('node:sqlite');
  const p = proef(t), h = p.handeling(), poort = p.save.audit.open('handelingLog');
  for (let i = 0; i < 300; i++) h.noteer(regel('/r' + i));
  const eerst = poort.view();
  const gelezen = [], weg = [];
  const omwikkel = (proto, naam, wat) => {
    const echt = proto[naam];
    proto[naam] = function (...a) { gelezen.push(wat(this, a)); return echt.apply(this, a); };
    weg.push(() => { proto[naam] = echt; });
  };
  for (const naam of ['get', 'all', 'iterate', 'run']) omwikkel(StatementSync.prototype, naam, s => naam + ' ' + s.sourceSQL);
  omwikkel(DatabaseSync.prototype, 'exec', (d, a) => 'exec ' + a[0]);
  omwikkel(DatabaseSync.prototype, 'prepare', (d, a) => 'prepare ' + a[0]);
  let twee;
  try { twee = [poort.view(), poort.view()]; } finally { for (const f of weg) f(); }
  assert.equal(twee[0], eerst); assert.equal(twee[1], eerst);
  assert.deepEqual(gelezen, Array(2).fill('get SELECT versie FROM audit_meta WHERE naam=?'));
});

/* EEN LEZING NEEMT GEEN SCHRIJFSLOT. Bij een andere versie leest vernieuw
   binnen een gewone BEGIN (een snapshot) en niet binnen BEGIN IMMEDIATE,
   net als op main en de basis: houdt een ander proces het schrijfslot vast,
   dan leest view() toch de vastgelegde stand. Met BEGIN IMMEDIATE wachtte
   view() de busy_timeout (5 s) en gooide dan 'database is locked'. */
test('view() leest bij een andere versie ook terwijl een ander proces het schrijfslot houdt', t => {
  const p = proef(t), j = journaal(p), poort = p.save.audit.open('apiSpoor');
  for (let i = 0; i < 5; i++) j.noteer({ actor: 'lid', actie: 'r' + i });
  poort.view();
  const m = p.conn.prepare('SELECT * FROM audit_meta WHERE naam=?').get('apiSpoor');
  const laatste = p.conn.prepare('SELECT waarde FROM audit_rij WHERE naam=? AND nr=?').get('apiSpoor', m.kop);
  p.conn.exec('BEGIN IMMEDIATE'); // een schrijver van buiten: een regel en een versie erbij
  p.conn.prepare('INSERT INTO audit_rij VALUES(?,?,?)').run('apiSpoor', m.kop + 1, laatste.waarde);
  p.conn.prepare('UPDATE audit_meta SET versie=versie+1, kop=kop+1, totaal=totaal+1 WHERE naam=?').run('apiSpoor');
  p.conn.exec('COMMIT');
  p.conn.exec('BEGIN IMMEDIATE'); // en houdt daarna het schrijfslot
  try {
    p.conn.prepare('UPDATE audit_meta SET versie=versie+1 WHERE naam=?').run('apiSpoor');
    assert.equal(poort.view().commandJournaal.length, 6, 'de vastgelegde stand, met de regel van buiten');
  } finally { p.conn.exec('ROLLBACK'); }
});
