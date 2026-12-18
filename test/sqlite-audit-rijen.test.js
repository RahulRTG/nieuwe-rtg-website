'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const proef = require('./lib/audit-rijen-fixture');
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
  // elke collectie samengesteld (server/db/kv-lezer.js), ook de leden die in kv_deel staan
  assert.ok(!JSON.stringify(require('../server/db/kv-lezer').kvTeksten(p.conn, p.kluis)).includes('te-wissen'));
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
    crypto: { randomUUID: () => echt.randomUUID(), createHash: (...a) => { tel.n++; return echt.createHash(...a); } } });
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
   pagina-object hetzelfde was. Product-code komt niet meer bij een pagina; de
   toets haalt haar hier rechtstreeks uit de opslagmotor. De controle hoort dan
   te zeggen wat de oude zei over de lijst van de lezer. */
test('ketencontrole: een pagina die in het geheugen is vervangen wordt gezien, met een warm geheugen', t => {
  const zlib = require('node:zlib'), p = proef(t), { j, tel } = geteld(p);
  vul(p, j, 700); assert.equal(j.controleer().heel, true);
  const goed = p.lees('apiSpoor').commandJournaal;
  const pagina = new Map(require('../server/db/sqlite').auditMotor().snapshots()).get('apiSpoor').beeld.paginas[0];
  const rijen = JSON.parse(zlib.inflateRawSync(pagina.bytes).toString('utf8'));
  rijen[5].actie = 'IN HET GEHEUGEN VERVALST';
  pagina.bytes = zlib.deflateRawSync(JSON.stringify(rijen)); pagina.refs.clear();
  for (let i = 150; i < 700; i += 128) void lezer(p)[i]; // de leeskopie van de eerste pagina uit de cache drukken
  assert.equal(lezer(p)[5].actie, 'IN HET GEHEUGEN VERVALST', 'dit is wat de lezer nu krijgt');
  assert.equal(p.lees('apiSpoor').commandJournaal[5].actie, goed[5].actie, 'terwijl SQLite ongemoeid is');
  tel.n = 0;
  const uit = j.controleer();
  assert.deepEqual(uit, { heel: false, bij: goed[5].id, waarom: 'de regel is gewijzigd na het noteren' });
  assert.deepEqual(uit, naslag(lezer(p)), 'het oordeel van de oude controle over de lijst van de lezer');
  assert.equal(tel.n, 128, 'alleen de vervangen pagina is opnieuw nagerekend');
});
