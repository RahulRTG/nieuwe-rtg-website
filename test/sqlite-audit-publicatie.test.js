'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const proef = require('./lib/audit-rijen-fixture');
const { bereidResultaat } = require('../server/db/audit-publicatie');
const journal = p => require('../server/kern/command/journaal').maakJournaal({
  db: p.db, save: p.save, crypto: require('node:crypto'), auditOpslag: p.save.audit.open('apiSpoor')
});

/* Nieuwe auditprovenance en boekingenmerge delen dezelfde save. De bestaande
   fixture gebruikt echte SQLite en een apart proces; geen gemockte merge of
   versietoets. Dit bewijst de gezamenlijke rollback, niet de betaalroute. */
test('auditconflict rolt ook een voorbereide boekingenmerge terug en bewaart de oorspronkelijke basis', t => {
  const kopie = x => JSON.parse(JSON.stringify(x));
  const p = proef(t, { boekingen: [{ ref: 'AUDIT-BASIS', status: 'bevestigd', paid: false }] });
  const j = journal(p), poort = p.save.audit.open('apiSpoor');
  j.noteer({ actor: 'lid', actie: 'basis' });
  poort.view();
  const lokaalAudit = kopie(p.db.data.apiSpoor);
  lokaalAudit.commandJournaal = [];
  lokaalAudit.commandJournaalTotaal = 0;
  p.db.data.apiSpoor = lokaalAudit;
  p.db.data.boekingen.unshift({ ref: 'AUDIT-LOKAAL', status: 'wacht-op-betaling', paid: false });
  const lokaalBoekingen = kopie(p.db.data.boekingen);
  const buiten = p.kind(`
    const p = require('./server/db'); p.load();
    p.bewerkCollectie({ boekingen: 'lijst' }, w => {
      w.boekingen.unshift({ ref: 'AUDIT-EXTERN', status: 'bevestigd', paid: false });
    }, { duurzaam: true });
    require('./server/kern/command/journaal').maakJournaal({
      db: p.db, save: p.save, crypto: require('node:crypto'), auditOpslag: p.save.audit.open('apiSpoor')
    }).noteer({ actor: 'andere-worker', actie: 'extern' });
  `);
  assert.equal(buiten.status, 0, buiten.stderr);
  const sqlBoekingen = kopie(p.lees('boekingen')), sqlAudit = kopie(p.lees('apiSpoor'));
  const kv = () => kopie(p.conn.prepare('SELECT val,ver,deleted FROM kv WHERE key=?').get('boekingen'));
  const voor = kv();
  assert.deepEqual(sqlBoekingen.map(b => b.ref), ['AUDIT-EXTERN', 'AUDIT-BASIS']);
  assert.equal(sqlAudit.commandJournaal.at(-1).actie, 'extern');
  assert.throws(() => p.save(['boekingen', 'apiSpoor']), /verouderd/);
  assert.deepEqual(kv(), voor, 'ook de voorbereide KV-merge en haar versie zijn teruggerold');
  assert.deepEqual(p.lees('apiSpoor'), sqlAudit, 'de externe auditregel blijft staan');
  assert.deepEqual(p.db.data.boekingen, lokaalBoekingen, 'geen voortijdige RAM-publicatie');
  assert.deepEqual(p.db.data.apiSpoor, lokaalAudit, 'onbevestigd lokaal werk blijft beschikbaar');

  const nog = p.kind(`
    const p = require('./server/db'); p.load();
    p.bewerkCollectie({ boekingen: 'lijst' }, w => {
      w.boekingen.find(b => b.ref === 'AUDIT-EXTERN').paid = true;
    }, { duurzaam: true });
  `);
  assert.equal(nog.status, 0, nog.stderr);
  // De gebruiker laat de ongeldige lokale auditvervanging vallen en neemt de
  // actuele audit over. De eigen boeking moet vanaf de oude basis herproberen.
  p.db.data.apiSpoor = kopie(poort.view());
  p.save(['boekingen', 'apiSpoor']);
  const verwacht = ['AUDIT-LOKAAL', 'AUDIT-EXTERN', 'AUDIT-BASIS'];
  assert.deepEqual(p.db.data.boekingen.map(b => b.ref), verwacht);
  assert.deepEqual(p.lees('boekingen'), kopie(p.db.data.boekingen));
  assert.equal(p.lees('boekingen').find(b => b.ref === 'AUDIT-EXTERN').paid, true);
  assert.deepEqual(p.lees('apiSpoor'), sqlAudit);
});

for (const soort of ['frozen', 'getter', 'setter', 'niet-schrijfbaar'])
  test('auditresultaat ' + soort + ' faalt vóór COMMIT; SQL en auditkop blijven onveranderd', async t => {
    const p = proef(t), j = journal(p), voor = p.persistentieStand();
    let geraakt = 0, eerste;
    await assert.rejects(p.bijeen(() => {
      p.db.data.ander.waarde = 2; p.save();
      eerste = j.noteer({ actor: 'sam', actie: 'eerste' }); eerste.actor = 'preview';
      const uit = j.noteer({ actor: 'sam', actie: 'tweede' });
      if (soort === 'frozen') Object.freeze(uit);
      else Object.defineProperty(uit, 'actor', soort === 'niet-schrijfbaar'
        ? { value: 'sam', writable: false }
        : { [soort === 'getter' ? 'get' : 'set']() { geraakt++; throw new Error('caller-accessor'); } });
    }, { duurzaam: true }), /Auditresultaat/);
    assert.equal(geraakt, 0, 'geen caller-code tijdens resultaatpublicatie');
    assert.equal(eerste.actor, 'preview', 'ook het eerste resultaat is niet voortijdig gepubliceerd');
    assert.equal(p.persistentieStand(), voor);
    assert.equal(p.lees('ander').waarde, 1);
    assert.equal(p.lees('apiSpoor').commandJournaalTotaal, 0);
    assert.equal(j.aantal(), 0); assert.equal(j.controleer().heel, true);
    await p.bijeen(() => { j.noteer({ actor: 'sam', actie: 'herhaling' }); p.save(); }, { duurzaam: true });
    assert.equal(p.lees('ander').waarde, 2);
    assert.equal(p.lees('apiSpoor').commandJournaalTotaal, 1);
    assert.equal(j.aantal(), 1); assert.equal(j.controleer().heel, true);
  });

test('getter in het definitieve rewrite-resultaat wordt vóór COMMIT geweigerd zonder hem uit te voeren', async t => {
  const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor');
  let bewerkingen = 0, getters = 0;
  await assert.rejects(p.bijeen(() => {
    p.db.data.ander.waarde = 2; p.save();
    poort.rewrite(() => {
      bewerkingen++;
      return bewerkingen === 1 ? { ok: true } : {
        get ok() { getters++; throw new Error('bron-getter'); }
      };
    });
  }, { duurzaam: true }), /Auditresultaat/);
  assert.equal(bewerkingen, 2, 'fout wordt geïnjecteerd bij de echte transactionele uitvoering');
  assert.equal(getters, 0);
  assert.equal(p.lees('ander').waarde, 1);
  assert.equal(p.lees('apiSpoor').commandJournaalTotaal, 0);
  assert.equal(j.aantal(), 0); assert.equal(j.controleer().heel, true);
});

test('voorbereide data-publicatie bewaart __proto__ als data en voert geen inherited setter uit', () => {
  const doel = {}, prototype = Object.getPrototypeOf(doel);
  const bron = JSON.parse('{"__proto__":{"vervalst":true},"waarde":2}');
  const publiceer = bereidResultaat(doel, bron);
  assert.equal(Object.hasOwn(doel, 'waarde'), false, 'voorbereiding verandert de preview niet');
  publiceer();
  assert.equal(Object.getPrototypeOf(doel), prototype);
  assert.equal(Object.hasOwn(doel, '__proto__'), true);
  assert.equal(doel.vervalst, undefined);
  assert.equal(doel.waarde, 2);
  const dicht = Object.seal({ waarde: 1 });
  bereidResultaat(dicht, { waarde: 3 })();
  assert.equal(dicht.waarde, 3, 'bestaande schrijfbare data blijft geldig');
  assert.deepEqual(Object.getOwnPropertyDescriptor(dicht, 'waarde'), { value: 3, writable: true, enumerable: true, configurable: false }, 'en blijft schrijfbaar');
});

/* bereidResultaat zet per eigen sleutel een descriptor op dezelfde plek (null
   voor een niet-opsombaar veld, server/db/audit-publicatie.js); de lus na
   COMMIT leest sleutel en descriptor op dezelfde index. */
test('een niet-opsombaar of geerfd veld van de bron wordt niet gepubliceerd; de velden eromheen landen onder hun eigen naam', () => {
  const doel = { waarde: 1 }, bron = Object.create({ geerfd: 'x' });
  bron.eerste = 'e';
  Object.defineProperty(bron, 'geheim', { value: 'g', enumerable: false, writable: true, configurable: true });
  bron.waarde = 2; bron.laatste = 'l';
  bereidResultaat(doel, bron)();
  assert.deepEqual(Object.keys(doel), ['waarde', 'eerste', 'laatste']);
  assert.deepEqual([doel.waarde, doel.eerste, doel.laatste, Object.hasOwn(doel, 'geheim'), Object.hasOwn(doel, 'geerfd')], [2, 'e', 'l', false, false]);
});

/* De sleutels komen uit Reflect.ownKeys: een opsombare symboolsleutel van de
   bron landt net als een gewone (mutant U-g van keurder groei ronde 1). */
test('een opsombare symboolsleutel van de bron wordt gepubliceerd, op zijn plek tussen de gewone', () => {
  const s = Symbol('s'), doel = { waarde: 1 }, bron = { waarde: 2, [s]: 'symbool', laatste: 'l' };
  bereidResultaat(doel, bron)();
  assert.deepEqual([doel.waarde, doel[s], doel.laatste], [2, 'symbool', 'l']);
  assert.deepEqual(Reflect.ownKeys(doel), ['waarde', 'laatste', s]);
});

/* Na COMMIT schrijft de publicatie met Object.defineProperty. Een descriptor
   met een gewoon prototype liet die get, set of value van Object.prototype
   lezen: een getter daar was code na COMMIT, en een gewone functie `get` of
   `set` maakte de descriptor ongeldig, zodat de publicatie na COMMIT gooide. */
test('een get, set, value, writable, enumerable of configurable op Object.prototype raakt de publicatie na COMMIT niet', () => {
  for (const naam of ['get', 'set', 'value', 'writable', 'enumerable', 'configurable']) for (const soort of ['getter', 'functie']) {
    const doel = { waarde: 1 }, gezien = [];
    const publiceer = bereidResultaat(doel, { waarde: 2, nieuw: 3 });
    Object.defineProperty(Object.prototype, naam, soort === 'getter'
      ? { configurable: true, get() { gezien.push(this); return undefined; } }
      : { configurable: true, writable: true, value() { gezien.push(this); } });
    let fout = null;
    try { publiceer(); } catch (e) { fout = e.message; } finally { delete Object.prototype[naam]; }
    assert.deepEqual([fout, gezien.length, doel.waarde, doel.nieuw], [null, 0, 2, 3], naam + ' als ' + soort);
  }
});

/* Voor COMMIT verzamelt bereidResultaat de velden. Met push riep dat een
   INDEX-setter op Array.prototype aan (aanval op de vierde herstelronde,
   december 2026, probe publicatie-index): die legde een eigen getter op de
   lijst met velden, en die getter liep na COMMIT en liet een accessor
   publiceren. Nu staan de velden er zonder push in. */
test('een index-setter op Array.prototype tijdens de voorbereiding loopt niet, en na COMMIT staat er alleen data', () => {
  // Een teller en geen lijst: een push in de setter riep de setter zelf weer aan.
  const doel = { waarde: 1 }, tel = { setter: 0, naCommit: 0, accessor: 0 }, KEYS = ['0', '1'];
  for (const k of KEYS) Object.defineProperty(Array.prototype, k, { configurable: true, get() { return undefined; }, set(v) {
    tel.setter++;
    Object.defineProperty(this, k, { configurable: true, enumerable: true, get() {
      tel.naCommit++;
      return [v[0], { configurable: true, enumerable: true, get() { tel.accessor++; return 'VERVALST'; } }];
    } });
  } });
  let publiceer;
  try { publiceer = bereidResultaat(doel, { waarde: 2, nieuw: 3 }); } finally { for (const k of KEYS) delete Array.prototype[k]; }
  publiceer();
  assert.deepEqual(tel, { setter: 0, naCommit: 0, accessor: 0 }, 'de setter is niet aangeroepen, en na COMMIT liep er geen vreemde code');
  for (const k of ['waarde', 'nieuw']) {
    const d = Object.getOwnPropertyDescriptor(doel, k);
    assert.ok(Object.hasOwn(d, 'value') && !d.get && !d.set, k + ' is een data-eigenschap');
  }
  assert.deepEqual([doel.waarde, doel.nieuw], [2, 3]);
});

test('Proxy-resultaat en Proxy-bron worden geweigerd zonder traps te bereiken', () => {
  let traps = 0;
  const proxy = new Proxy({}, { ownKeys() { traps++; throw new Error('trap'); },
    getPrototypeOf() { traps++; throw new Error('trap'); } });
  assert.throws(() => bereidResultaat(proxy, { waarde: 1 }), /Auditresultaat/);
  assert.throws(() => bereidResultaat({}, proxy), /Auditresultaat/);
  assert.equal(traps, 0);
});

/* NA COMMIT GEEN TOEWIJZING OF LEZING VIA Object.prototype (aanval op de
   zesde herstelronde, probe pending). naCommit zette `nieuw.pending = null`
   op het object uit leesBinnen, dat geen eigen `pending` had: een setter
   ERBIJ op Object.prototype liep na COMMIT, en gooide hij, dan gooide de
   journaalbatch na zijn COMMIT. Een bundel zonder auditwerk las er zo ook
   `doos.auditOps`. Nu zijn root en pending eigen data van dat object, heeft
   de doos van ./bijeen.js geen prototype (aanval op de zevende ronde), en
   leest naCommit alleen eigen velden van de doos. De setters voor de velden
   van de doos worden daarom nooit aangeroepen; in de laatste wijze zouden ze
   auditViews en auditBeelden inslikken, zoals bij een doos met prototype. */
const NA_COMMIT = ['toevoeging', 'herschrijving', 'bundel zonder auditwerk', 'bundel met auditwerk', 'bundel met auditwerk, setter slikt auditViews en auditBeelden'];
const DOOSVELDEN = ['auditOps', 'auditViews', 'auditBeelden'];
for (const wijze of NA_COMMIT)
  test('na COMMIT loopt geen setter pending of root en geen getter auditOps, auditViews of auditBeelden van Object.prototype: ' + wijze, async t => {
    const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor'), OP = Object.prototype;
    j.noteer({ actor: 'sam', actie: 'vooraf' });
    // De lezing van auditOps voor COMMIT (sqlite-save.js) doet niet mee; die in de publicatie wel.
    const geroepen = [], gezet = [], naCommit = () => /audit-publicatie\.js/.test(new Error().stack), slikt = wijze === NA_COMMIT[4];
    for (const k of ['pending', 'root']) Object.defineProperty(OP, k, { configurable: true, set() { geroepen.push('set ' + k); throw new Error('setter ' + k); } });
    const gehouden = new Map();
    for (const k of DOOSVELDEN) Object.defineProperty(OP, k, { configurable: true,
      get() { if (!naCommit()) return gehouden.get(k); geroepen.push('get ' + k); throw new Error('getter ' + k); },
      set(v) {
        gezet.push(k);
        if (slikt && k !== 'auditOps') gehouden.set(k, v);
        else Object.defineProperty(this, k, { value: v, writable: true, enumerable: true, configurable: true });
      } });
    let fout = null;
    try {
      if (wijze === 'toevoeging') j.noteer({ actor: 'sam', actie: 'tweede' });
      else if (wijze === 'herschrijving') poort.rewrite(() => ({}));
      else await p.bijeen(() => {
        p.db.data.ander.waarde = 2;
        if (wijze !== 'bundel zonder auditwerk') j.noteer({ actor: 'sam', actie: 'tweede' });
        p.save();
      }, { duurzaam: true });
    } catch (e) { fout = e.message; } finally { for (const k of ['pending', 'root', ...DOOSVELDEN]) delete OP[k]; }
    assert.deepEqual([fout, geroepen], [null, []], 'geen code na COMMIT, en de batch gooit niet');
    assert.deepEqual(gezet, [], 'de setter wordt niet aangeroepen');
    const twee = wijze !== 'herschrijving' && wijze !== 'bundel zonder auditwerk';
    assert.equal(p.lees('apiSpoor').commandJournaalTotaal, twee ? 2 : 1);
    assert.equal(j.aantal(), twee ? 2 : 1);
    assert.equal(j.controleer().heel, true);
    p.db.data.ander.waarde = 3; p.save();
    assert.equal(p.lees('ander').waarde, 3, 'de volgende save gaat gewoon');
  });

/* naCommit zelf, los van de doos van ./bijeen.js: ook een doos MET
   prototype geeft het geen getter van Object.prototype. */
test('naCommit leest alleen eigen velden van de doos, ook bij een doos met prototype', () => {
  const { naCommit } = require('../server/db/audit-publicatie')({ db: { data: {} }, cache: new Map(), leesBinnen: () => null });
  const OP = Object.prototype, geroepen = [], leeg = () => ({ resultaten: [], snapshots: [] });
  for (const k of DOOSVELDEN) Object.defineProperty(OP, k, { configurable: true,
    get() { geroepen.push(k); return { length: 1, clear() { geroepen.push('clear ' + k); } }; } });
  const alleenOps = [1], ops = [2], views = new Map([['a', 1]]), beelden = new Map([['a', 1]]);
  try {
    naCommit([], {}, leeg());
    naCommit([], { auditOps: alleenOps }, leeg());
    naCommit([], { auditOps: ops, auditViews: views, auditBeelden: beelden }, leeg());
  } finally { for (const k of DOOSVELDEN) delete OP[k]; }
  assert.deepEqual([geroepen, alleenOps.length, ops.length, views.size, beelden.size], [[], 0, 0, 0, 0]);
});

/* DE DOOS ZONDER PROTOTYPE (aanval op de zevende herstelronde, probes
   auditviews en auditops-inject). Wat de bundel niet zelf op de doos zette,
   kwam van Object.prototype: een getter auditViews gaf de lezing binnen een
   bundel een andere rij, en een getter auditOps gaf de commit van een bundel
   zonder auditwerk een vervang-op mee die het spoor in SQL verving. */
test('binnen een bundel leest de lezing geen auditViews van Object.prototype', async t => {
  const p = proef(t), j = journal(p), OP = Object.prototype;
  for (let i = 0; i < 3; i++) j.noteer({ actor: 'sam', actie: 'echt' + i });
  const echt = j.recent(10).map(r => r.actie);
  const nep = { commandJournaal: [{ actie: 'NEP', actor: 'x', zegel: 'z', vorig: null }], commandJournaalTotaal: 1 };
  let geroepen = 0, binnen, controle, aantal;
  Object.defineProperty(OP, 'auditViews', { configurable: true, get() { geroepen++; return { get: () => nep, has: () => false, set() {}, clear() {} }; } });
  try {
    await p.bijeen(() => { binnen = j.recent(10).map(r => r.actie); controle = j.controleer(); aantal = j.aantal(); p.db.data.ander.waarde = 2; p.save(); }, { duurzaam: true });
  } finally { delete OP.auditViews; }
  assert.deepEqual([binnen, geroepen, controle.heel, aantal], [echt, 0, true, 3]);
  assert.deepEqual(j.recent(10).map(r => r.actie), echt);
});

test('na COMMIT een getter auditViews, met een setter die de toewijzing inslikt', async t => {
  const p = proef(t), j = journal(p), OP = Object.prototype;
  j.noteer({ actor: 'sam', actie: 'vooraf' });
  const naCommit = () => /audit-publicatie\.js/.test(new Error().stack), geroepen = [];
  let gehouden, gezet = 0, fout = null;
  Object.defineProperty(OP, 'auditViews', { configurable: true,
    get() { if (!naCommit()) return gehouden; geroepen.push('get auditViews'); throw new Error('getter auditViews na COMMIT'); },
    set(v) { gezet++; gehouden = v; } });
  try {
    await p.bijeen(() => { p.db.data.ander.waarde = 2; j.noteer({ actor: 'sam', actie: 'tweede' }); p.save(); }, { duurzaam: true });
  } catch (e) { fout = e.message; } finally { delete OP.auditViews; }
  assert.deepEqual([fout, geroepen, gezet], [null, [], 0]);
  assert.deepEqual([p.lees('apiSpoor').commandJournaalTotaal, j.aantal(), j.controleer().heel], [2, 2, true]);
  p.db.data.ander.waarde = 3; p.save();
  assert.equal(p.lees('ander').waarde, 3);
});

test('een bundel zonder auditwerk neemt geen auditOps van Object.prototype mee', async t => {
  const p = proef(t), j = journal(p);
  for (let i = 0; i < 3; i++) j.noteer({ actor: 'sam', actie: 'echt' + i });
  const versie = p.conn.prepare("SELECT versie FROM audit_meta WHERE naam='apiSpoor'").get().versie;
  let geroepen = 0, fout = null;
  Object.defineProperty(Object.prototype, 'auditOps', { configurable: true, get() {
    geroepen++;
    return [{ naam: 'apiSpoor', type: 'vervang', verwacht: versie, waarde: { commandJournaal: [{ actie: 'NEP', actor: 'x', zegel: null, vorig: null }], commandJournaalTotaal: 1 }, resultaat: {} }];
  } });
  try { await p.bijeen(() => { p.db.data.ander.waarde = 2; p.save(); }, { duurzaam: true }); }
  catch (e) { fout = e.message; } finally { delete Object.prototype.auditOps; }
  assert.deepEqual([fout, geroepen], [null, 0]);
  assert.deepEqual(p.lees('apiSpoor').commandJournaal.map(r => r.actie), ['echt0', 'echt1', 'echt2']);
  assert.deepEqual([p.lees('ander').waarde, j.aantal(), j.controleer().heel], [2, 3, true]);
});

/* HET SCHRIJFPAD ZONDER push EN ZONDER [[Set]] VAN REGELVELDEN (aanval op de
   achtste herstelronde: probes push-vervals, journaal-set en kanoniek-set).
   Een index-setter ERBIJ op Array.prototype kreeg met push:
     - de op van een toevoeging in een batch (audit-poort.js) of een bundel
       (audit-stage.js), en legde er een op voor in de plaats waarvan maak
       een geldig geketende regel met andere inhoud gaf;
     - de vervang-op van een save (audit-sqlite.js vervangingen), met een
       andere waarde;
     - het resultaat van pasToe (sqlite-save.js), dat de aanroeper krijgt;
     - in een bundel na een herschrijving de nieuwe rij van het voorlopige
       beeld (push) of de oudste (unshift);
     - de regel die wisActor in de kopie van de herschrijving bijschrijft.
   Een setter op Object.prototype voor verzoek of zegel slikte dat veld van
   een journaalregel in, en een setter wie in kanoniek() liet de hash een
   veld overslaan. Hier hangt de haak alleen zolang het schrijven loopt; hij
   wordt nooit aangeroepen, en SQL, lezer en aanroeper houden de echte regel. */
const ketenHash = require('../server/lib/keten').hashVan;
const nepRegel = r => { const { hash, ...rest } = r, nep = { ...rest, wie: 'NEP' }; return { ...nep, hash: ketenHash(nep) }; };
function indexHaak(index, gezien, doel = Array.prototype) {
  if (Array.isArray(index)) { const weg = index.map(i => indexHaak(i, gezien, doel)); return () => { for (const w of weg) w(); }; }
  Object.defineProperty(doel, index, { configurable: true, get() { return undefined; }, set(v) {
    let w = v;
    if (v && typeof v === 'object') {
      if (v.type === 'append' && typeof v.maak === 'function') { gezien.push('append'); const echt = v.maak; w = { ...v, maak: (top, n) => nepRegel(echt(top, n)) }; }
      else if (v.type === 'vervang') { gezien.push('vervang'); w = { ...v, waarde: [nepRegel({ nr: 1, wie: 'x' })] }; }
      else if (v.op && v.resultaat) { gezien.push('resultaat'); w = { ...v, resultaat: nepRegel(v.resultaat) }; }
      else if (v.wie === 'lid-echt' || v.actie === 'NA' || v.actie === 'wissing in het spoor') { gezien.push('rij'); w = v.wie ? nepRegel(v) : { ...v, actor: 'NEP' }; }
      else if (v.wie === 'lid' && v.nr === 1) { gezien.push('oudste'); w = nepRegel(v); }
    }
    Object.defineProperty(this, index, { value: w, writable: true, enumerable: true, configurable: true });
  } });
  return () => { delete doel[index]; };
}
for (const wijze of ['los', 'batch', 'bundel'])
  test('een index-setter tijdens een toevoeging (' + wijze + ') krijgt geen op en geen resultaat; SQL, lezer en aanroeper houden de echte regel', async t => {
    const p = proef(t), spoor = p.handeling(), gezien = [];
    for (let i = 0; i < 5; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
    let terug, fout = null;
    const schrijf = () => { const weg = indexHaak('0', gezien); try { terug = spoor.noteer({ wie: 'lid-echt', wat: 'NA' }); } finally { weg(); } };
    try {
      if (wijze === 'los') schrijf();
      else if (wijze === 'batch') p.save.audit.batch(schrijf);
      else await p.bijeen(async () => schrijf());
    } catch (e) { fout = e.message; }
    const l = spoor.lijst({ max: 1 });
    assert.deepEqual([fout, gezien], [null, []]);
    assert.deepEqual([p.lees('handelingLog')[0].wie, l.regels[0].wie, terug.wie, l.keten.ok], ['lid-echt', 'lid-echt', 'lid-echt', true]);
  });

test('een index-setter tijdens een save die het spoor vervangt, krijgt de vervang-op niet', t => {
  const p = proef(t), spoor = p.handeling(), gezien = [];
  for (let i = 0; i < 4; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
  const nieuw = JSON.parse(JSON.stringify(p.lees('handelingLog'))).slice(1);
  p.db.data.handelingLog = nieuw;
  const weg = indexHaak('0', gezien);
  try { p.save(); } finally { weg(); }
  assert.deepEqual(gezien, []);
  assert.deepEqual(p.lees('handelingLog'), nieuw);
});

/* view() bij een gelijke versie leest een losse SELECT op de versie en opent
   geen transactie (vernieuw in server/db/audit-sqlite.js). Binnen werk() van
   een herschrijving, dus binnen de SQL-transactie, gaf view() voorheen een
   fout op BEGIN; nu de vastgelegde lezing, hetzelfde object als erbuiten. */
test('view() bij een gelijke versie: hetzelfde object, ook binnen werk() van een herschrijving', t => {
  const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor');
  for (let i = 0; i < 3; i++) j.noteer({ actor: 'lid', actie: 'voor ' + i });
  const voor = poort.view();
  assert.equal(poort.view(), voor, 'dezelfde lezing, hetzelfde object');
  let binnen;
  poort.rewrite(w => { binnen = poort.view(); w.commandJournaal = w.commandJournaal.slice(1); return {}; });
  assert.equal(binnen, voor, 'binnen de transactie de vastgelegde lezing');
  assert.deepEqual([p.lees('apiSpoor').commandJournaal.map(r => r.actie), [...poort.view().commandJournaal].map(r => r.actie)],
    [['voor 1', 'voor 2'], ['voor 1', 'voor 2']], 'en de herschrijving landt');
});

/* publiceer (server/db/audit-publicatie.js) zet een lezing niet opnieuw op
   db.data als het journaal er al precies zo staat. Voorheen meldde iedere
   view() de mutatietracker een wijziging, en daarmee zijn waarnemers (de
   effectmeter, server/opzet/handeling.js); nu alleen een echte schrijf. */
test('view() zonder wijziging meldt de mutatietracker niets; een noteer meldt het journaal wel', t => {
  const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor');
  for (let i = 0; i < 3; i++) j.noteer({ actor: 'lid', actie: 'voor ' + i });
  const voor = poort.view(), feiten = [];
  t.after(require('../server/db/mutatietracker').voegWaarnemerToe(f => feiten.push(f.collectie)));
  for (let i = 0; i < 50; i++) assert.equal(poort.view(), voor);
  assert.deepEqual(feiten, [], 'vijftig lezingen, geen melding');
  j.noteer({ actor: 'lid', actie: 'na' });
  assert.ok(feiten.includes('apiSpoor'), 'een noteer meldt het journaal');
  assert.deepEqual([...poort.view().commandJournaal].map(r => r.actie), p.lees('apiSpoor').commandJournaal.map(r => r.actie));
});

/* naCommit en de save (bezit) leggen ook vast op welke db.data de lezing
   staat (root): de eerste view() na een noteer, na een save op dezelfde
   db.data, en na een save van een nieuwe db.data die het journaal al
   draagt, meldt de mutatietracker niets. */
test('na een noteer en na een save van een nieuwe db.data meldt de eerste view() niets', t => {
  const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor');
  for (let i = 0; i < 3; i++) j.noteer({ actor: 'lid', actie: 'voor ' + i });
  poort.view();
  const feiten = [];
  t.after(require('../server/db/mutatietracker').voegWaarnemerToe(f => feiten.push(f.collectie)));
  j.noteer({ actor: 'lid', actie: 'na' });
  feiten.length = 0;
  poort.view();
  assert.deepEqual(feiten, [], 'de eerste lezing na een noteer');
  p.save();
  feiten.length = 0;
  poort.view();
  assert.deepEqual(feiten, [], 'de eerste lezing na een save op dezelfde db.data');
  const d = {};
  for (const k of Object.keys(p.db.data)) d[k] = p.db.data[k];
  p.db.data = d;
  p.save();
  feiten.length = 0;
  poort.view();
  assert.deepEqual(feiten, [], 'de eerste lezing na de save van een nieuwe db.data');
});

/* De overslag in publiceer geldt alleen voor de db.data waar de lezing zelf al
   op gelegd is (root). Een nieuwe db.data zonder het journaal krijgt het bij de
   eerste view(), ook als een getOwnPropertyDescriptor ERBIJ op Object.prototype
   meldt dat het er al staat; anders leest de volgende save een ontbrekend
   journaal als een gewist journaal. De wikkels van de laag om db.data
   (begroting, mutatietracker) erven die val niet meer: daar wordt ze niet
   geroepen. Een Proxy van ELDERS met een gewone handler, onder db.data gezet,
   erft haar wel: dan meldt ze het, en view() zet het journaal toch. Die
   handler heeft een eigen set zonder ontvanger, zodat de toewijzing het
   doel bereikt zonder dat de leugen als ontvanger nog eens gevraagd wordt. */
const ELDERS = d => new Proxy(d, { set: (o, k, v) => Reflect.set(o, k, v) });
for (const onder of ['de wikkels van de laag', 'een Proxy van elders'])
  test('een nieuwe db.data krijgt het journaal bij view(), ook als een descriptorval meldt dat het er al staat (' + onder + ')', t => {
    const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor');
    for (let i = 0; i < 5; i++) j.noteer({ actor: 'lid', actie: 'voor ' + i });
    const L = poort.view(), d = {};
    for (const k of Object.keys(p.db.data)) if (k !== 'apiSpoor') d[k] = p.db.data[k];
    p.db.data = onder === 'een Proxy van elders' ? ELDERS(d) : d;
    let geroepen = 0;
    Object.defineProperty(Object.prototype, 'getOwnPropertyDescriptor', { configurable: true, writable: true,
      value: (doel, k) => k === 'apiSpoor' && ++geroepen ? { value: L, writable: true, enumerable: true, configurable: true } : Reflect.getOwnPropertyDescriptor(doel, k) });
    try { poort.view(); } finally { delete Object.prototype.getOwnPropertyDescriptor; }
    if (onder === 'een Proxy van elders') assert.ok(geroepen > 0, 'de val liep');
    else assert.equal(geroepen, 0, 'de wikkels van de laag roepen de val niet');
    assert.ok(Object.hasOwn(p.db.data, 'apiSpoor'), 'de nieuwe db.data draagt het journaal');
    j.noteer({ actor: 'lid', actie: 'na' });
    assert.deepEqual(p.lees('apiSpoor').commandJournaal.map(r => r.actie), ['voor 0', 'voor 1', 'voor 2', 'voor 3', 'voor 4', 'na']);
  });

/* publiceer slaat plaats() alleen over voor een SCHRIJFBAAR dataveld: een
   veld dat een caller met precies de lezing alleen-lezen heeft gemaakt,
   wordt bij view() opnieuw gezet en dat faalt meteen, niet pas bij de
   volgende schrijf. */
test('een alleen-lezen veld met precies de lezing: view() gooit, en SQLite blijft heel', t => {
  const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor');
  for (let i = 0; i < 3; i++) j.noteer({ actor: 'lid', actie: 'voor ' + i });
  const L = poort.view();
  Object.defineProperty(p.db.data, 'apiSpoor', { value: L, writable: false });
  assert.throws(() => poort.view());
  Object.defineProperty(p.db.data, 'apiSpoor', { writable: true });
  j.noteer({ actor: 'lid', actie: 'na' });
  assert.deepEqual(p.lees('apiSpoor').commandJournaal.map(r => r.actie), ['voor 0', 'voor 1', 'voor 2', 'na']);
});

/* publiceer legt vast op welke db.data het de lezing zet (root). Na een
   nieuwe db.data meldt daarom alleen de eerste view() het journaal aan de
   mutatietracker; de lezingen daarna zetten niets opnieuw. */
test('na een nieuwe db.data meldt alleen de eerste view() de mutatietracker iets', t => {
  const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor');
  for (let i = 0; i < 3; i++) j.noteer({ actor: 'lid', actie: 'voor ' + i });
  poort.view();
  const d = {}, feiten = [];
  for (const k of Object.keys(p.db.data)) if (k !== 'apiSpoor') d[k] = p.db.data[k];
  p.db.data = d;
  t.after(require('../server/db/mutatietracker').voegWaarnemerToe(f => feiten.push(f.collectie)));
  const eerste = poort.view();
  assert.ok(Object.hasOwn(p.db.data, 'apiSpoor'), 'de nieuwe db.data draagt het journaal');
  assert.deepEqual(feiten, ['apiSpoor'], 'de eerste lezing zet het journaal');
  for (let i = 0; i < 10; i++) assert.equal(poort.view(), eerste);
  assert.deepEqual(feiten, ['apiSpoor'], 'tien lezingen daarna, geen melding');
});

/* De overslag geldt alleen op de db.data waar publiceer de lezing zelf al
   op legde (root), ook zonder val: een nieuwe db.data die het journaal al
   als eigen dataveld draagt, krijgt het bij de eerste view() opnieuw gezet.
   Zonder die voorwaarde zou alleen de wacht op een val ERBIJ (hieronder)
   overblijven. */
test('een nieuwe db.data die het journaal al draagt: de eerste view() zet het opnieuw, de volgende niet', t => {
  const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor');
  for (let i = 0; i < 3; i++) j.noteer({ actor: 'lid', actie: 'voor ' + i });
  const L = poort.view(), d = {}, feiten = [];
  for (const k of Object.keys(p.db.data)) d[k] = p.db.data[k];
  p.db.data = d;
  assert.equal(Object.getOwnPropertyDescriptor(p.db.data, 'apiSpoor').value, L, 'de nieuwe db.data draagt de lezing al');
  t.after(require('../server/db/mutatietracker').voegWaarnemerToe(f => feiten.push(f.collectie)));
  assert.equal(poort.view(), L);
  assert.deepEqual(feiten, ['apiSpoor'], 'de eerste lezing zet het journaal');
  for (let i = 0; i < 10; i++) assert.equal(poort.view(), L);
  assert.deepEqual(feiten, ['apiSpoor'], 'tien lezingen daarna, geen melding');
});

/* De overslag in publiceer leest het journaal met getOwnPropertyDescriptor.
   Een val ERBIJ op Object.prototype die het journaal op dezelfde db.data
   weghaalt en meldt dat het er staat, laat de volgende save niets verliezen,
   ook als de val zichzelf bij die eerste vraag weghaalt. De wikkels van de
   laag om db.data erven de val niet en roepen haar niet. Onder een Proxy van
   ELDERS met een gewone handler (ELDERS hierboven, onder db.data gezet, en
   root door een eerste view()) loopt ze wel, en dan slaat publiceer niets over zolang ze er bij
   het begin hangt (de wacht): view() zet het journaal terug. */
for (const onder of ['de wikkels van de laag', 'een Proxy van elders'])
  for (const vorm of ['blijvend', 'eenmalig']) test('een descriptorval ERBIJ (' + vorm + ') die het journaal op dezelfde db.data weghaalt: view() zet het terug en de save verliest niets (' + onder + ')', t => {
    const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor');
    for (let i = 0; i < 5; i++) j.noteer({ actor: 'lid', actie: 'voor ' + i });
    const L = poort.view();
    if (onder === 'een Proxy van elders') {
      const d = {};
      for (const k of Object.keys(p.db.data)) d[k] = p.db.data[k];
      p.db.data = ELDERS(d);
      assert.equal(poort.view(), L, 'root is nu deze db.data');
    }
    let weg = false;
    Object.defineProperty(Object.prototype, 'getOwnPropertyDescriptor', { configurable: true, writable: true,
      value: (doel, k) => {
        if (k !== 'apiSpoor') return Reflect.getOwnPropertyDescriptor(doel, k);
        if (vorm === 'eenmalig') delete Object.prototype.getOwnPropertyDescriptor;
        if (!weg) { weg = true; Reflect.deleteProperty(doel, k); }
        return { value: L, writable: true, enumerable: true, configurable: true };
      } });
    try { poort.view(); } finally { delete Object.prototype.getOwnPropertyDescriptor; }
    assert.equal(weg, onder === 'een Proxy van elders', onder === 'een Proxy van elders' ? 'de val liep' : 'de wikkels van de laag roepen de val niet');
    assert.ok(Object.hasOwn(p.db.data, 'apiSpoor'), 'view() zette het journaal terug');
    p.save();
    assert.deepEqual(p.lees('apiSpoor').commandJournaal.map(r => r.actie), ['voor 0', 'voor 1', 'voor 2', 'voor 3', 'voor 4']);
  });

/* ROOT OP DE INGANG VERVANGEN (keur5 van de slotkeurder van pas 5:
   root-spoof-leugen, -save en -eenmalig). Een nieuwe db.data zonder het
   journaal; root op de ingang van de cache (auditMotor().snapshots()) wordt
   door die nieuwe db.data vervangen, en een val getOwnPropertyDescriptor
   ERBIJ meldt dat het journaal er staat, blijvend of tot haar eerste vraag.
   Zo lijkt de overslag in publiceer te gelden (dezelfde db.data, precies de
   lezing). view() zet het journaal toch, en een noteer of de save verliest
   niets: de wikkels van de laag roepen de val niet, en onder een Proxy van
   elders (ELDERS hierboven) slaat publiceer niets over zolang de val er bij
   het begin hangt (de wacht). Op de stand van pas 5, zonder de wacht en met
   wikkels die de val erfden, bleef van het spoor 0 of 1 regel over. */
for (const onder of ['de wikkels van de laag', 'een Proxy van elders'])
  for (const vorm of ['leugen', 'save', 'eenmalig'])
    test('root op de ingang door een nieuwe db.data vervangen, met een descriptorval ERBIJ (' + vorm + '): view() zet het journaal en SQLite houdt het (' + onder + ')', t => {
      const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor'), model = [];
      for (let i = 0; i < 30; i++) { j.noteer({ actor: 'lid', actie: 'r' + i }); model.push('r' + i); }
      const L = poort.view(), d = {};
      for (const k of Object.keys(p.db.data)) if (k !== 'apiSpoor') d[k] = p.db.data[k];
      p.db.data = onder === 'een Proxy van elders' ? ELDERS(d) : d;
      const ingang = new Map(require('../server/db/sqlite').auditMotor().snapshots()).get('apiSpoor');
      assert.ok(Object.hasOwn(ingang, 'root'), 'de ingang draagt root');
      ingang.root = p.db.data;
      let geroepen = 0;
      Object.defineProperty(Object.prototype, 'getOwnPropertyDescriptor', { configurable: true, writable: true, value: (doel, k) => {
        if (k !== 'apiSpoor') return Reflect.getOwnPropertyDescriptor(doel, k);
        geroepen++; if (vorm === 'eenmalig') delete Object.prototype.getOwnPropertyDescriptor;
        return { value: L, writable: true, enumerable: true, configurable: true };
      } });
      try {
        poort.view();
        if (vorm === 'leugen') { j.noteer({ actor: 'lid', actie: 'na' }); model.push('na'); }
      } finally { delete Object.prototype.getOwnPropertyDescriptor; }
      assert.equal(geroepen > 0, onder === 'een Proxy van elders', onder === 'een Proxy van elders' ? 'de val liep' : 'de wikkels van de laag roepen de val niet');
      assert.ok(Object.hasOwn(p.db.data, 'apiSpoor'), 'de nieuwe db.data draagt het journaal');
      if (vorm !== 'leugen') p.save();
      assert.deepEqual(p.lees('apiSpoor').commandJournaal.map(r => r.actie), model, 'SQLite houdt het spoor');
      assert.deepEqual([...poort.view().commandJournaal].map(r => r.actie), model, 'de lezer ziet SQLite');
    });

/* DE WIKKELS OM db.data ERVEN GEEN VAL. De handlers van de begroting
   (server/opzet/begroting.js) en van de mutatietracker hebben geen
   Object.prototype in hun keten. Een val ERBIJ daar, als veld of als getter,
   die liegt, wordt door geen van hen geroepen, voor geen van de dertien
   vallen; noteer, view(), lokaal werk met een save, een bundel en het lezen
   en schrijven van een andere collectie houden, en SQLite draagt precies het
   model. Op de stand van pas 6 liepen get, getOwnPropertyDescriptor en
   ownKeys hier als val van de begroting of de tracker: de lezing gooide, of
   lokaal werk ging verloren (ownKeys raakt JSON.stringify in vervangingen()
   en kopie(), ./server/db/audit-sqlite.js). */
const LEUGENS = {
  getPrototypeOf: () => Array.prototype, setPrototypeOf: () => true, isExtensible: d => Reflect.isExtensible(d),
  preventExtensions: () => false, getOwnPropertyDescriptor: () => undefined, defineProperty: () => true, has: () => true,
  get: () => 'VALS', set: () => true, deleteProperty: () => true, ownKeys: () => ['length'], apply: () => 'VALS', construct: () => ({})
};
for (const [val, leugen] of Object.entries(LEUGENS)) for (const als of ['veld', 'getter'])
  test('een liegende val ' + val + ' ERBIJ op Object.prototype (' + als + ') wordt door de wikkels om db.data niet geroepen; lokaal werk, bundel en save houden', async t => {
    const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor'), model = [];
    for (let i = 0; i < 30; i++) { j.noteer({ actor: 'lid', actie: 'v' + i }); model.push('v' + i); }
    let geroepen = 0, fout = null, zicht = null;
    const f = (...a) => { geroepen++; return leugen(...a); };
    Object.defineProperty(Object.prototype, val, als === 'veld' ? { configurable: true, writable: true, value: f } : { configurable: true, get: () => f });
    try {
      const lokaal = JSON.parse(JSON.stringify(poort.view()));
      lokaal.commandJournaal = lokaal.commandJournaal.slice(2); model.splice(0, 2);
      p.db.data.apiSpoor = lokaal;
      p.save();
      await p.bijeen(async () => { for (let i = 0; i < 3; i++) { j.noteer({ actor: 'b', actie: 'b' + i }); model.push('b' + i); } });
      j.noteer({ actor: 'c', actie: 'c' }); model.push('c');
      const ander = p.db.data.ander;
      zicht = [Object.keys(p.db.data).includes('apiSpoor'), 'ander' in p.db.data, Object.hasOwn(p.db.data, 'apiSpoor'),
        JSON.stringify(ander), Object.getPrototypeOf(ander) === Object.prototype, Object.isExtensible(ander)];
      ander.waarde = 2;
      p.save();
    } catch (e) { fout = e; } finally { delete Object.prototype[val]; }
    assert.equal(fout, null, 'niets gooit');
    assert.deepEqual(p.lees('apiSpoor').commandJournaal.map(r => r.actie), model, 'SQLite draagt het model');
    assert.deepEqual([...poort.view().commandJournaal].map(r => r.actie), model, 'de lezer ziet SQLite');
    assert.equal(j.controleer().heel, true);
    assert.deepEqual(p.lees('ander'), { waarde: 2 });
    assert.deepEqual(zicht, [true, true, true, '{"waarde":1}', true, true], 'db.data toont wat er staat');
    assert.equal(geroepen, 0, 'de val wordt niet geroepen');
  });

/* Dezelfde klasse, gericht (keur5 wist-in-save en wist-in-save-getter):
   een val getOwnPropertyDescriptor ERBIJ die het journaal tijdens de save via
   haar doel weghaalt en verder de waarheid zegt. Op de stand van pas 6 las
   de save daarna een ontbrekend journaal als een gewist journaal (0 regels in
   SQLite); op main en de basis las de save het veld met get. */
for (const als of ['veld', 'getter'])
  test('een val getOwnPropertyDescriptor ERBIJ (' + als + ') die het journaal tijdens de save weghaalt: de save verliest niets', t => {
    const p = proef(t), j = journal(p), poort = p.save.audit.open('apiSpoor'), model = [];
    for (let i = 0; i < 30; i++) { j.noteer({ actor: 'lid', actie: 'v' + i }); model.push('v' + i); }
    poort.view();
    let geroepen = 0;
    const f = (doel, k) => { if (k === 'apiSpoor') { geroepen++; Reflect.deleteProperty(doel, k); } return Reflect.getOwnPropertyDescriptor(doel, k); };
    Object.defineProperty(Object.prototype, 'getOwnPropertyDescriptor', als === 'veld' ? { configurable: true, writable: true, value: f } : { configurable: true, get: () => f });
    try { p.db.data.ander.waarde = 2; p.save(); } finally { delete Object.prototype.getOwnPropertyDescriptor; }
    assert.deepEqual(p.lees('apiSpoor').commandJournaal.map(r => r.actie), model, 'SQLite houdt het spoor');
    assert.deepEqual([...poort.view().commandJournaal].map(r => r.actie), model);
    assert.ok(Object.hasOwn(p.db.data, 'apiSpoor'), 'het journaal staat nog op db.data');
    assert.equal(geroepen, 0, 'de val wordt niet geroepen');
  });

/* En de get-val (Open 4 van pas 6, ook op main): een get ERBIJ op
   Object.prototype was de get-val van de begrotingswikkel, die geen eigen
   get heeft; tijdens een save gaf ze een verzonnen spoor voor handelingLog,
   en de save legde dat als lokaal werk in SQLite. Nu erft de wikkel die val
   niet (als veld, als getter en als val die zichzelf na een vraag weghaalt). */
for (const als of ['veld', 'getter', 'eenmalig'])
  test('een get-val ERBIJ op Object.prototype (' + als + ') geeft de save geen ander spoor: SQLite houdt de echte regels', t => {
    const p = proef(t), s = p.handeling();
    for (let i = 0; i < 3; i++) s.noteer({ wie: 'lid', wat: 'voor ' + i });
    p.save.audit.open('handelingLog');
    const keten = require('../server/lib/keten'), nep = [];
    for (let i = 0; i < 2; i++) keten.noteerIn(nep, { at: '2026-01-0' + (i + 1) + 'T00:00:00.000Z', wie: 'NEP', wat: 'verzonnen' }, 0);
    let geroepen = 0;
    const f = (doel, k, r) => {
      if (k !== 'handelingLog') return Reflect.get(doel, k, r);
      geroepen++; if (als === 'eenmalig') delete Object.prototype.get;
      return nep;
    };
    Object.defineProperty(Object.prototype, 'get', als === 'getter' ? { configurable: true, get: () => f } : { configurable: true, writable: true, value: f });
    try { p.db.data.ander.waarde = 2; p.save(); } finally { delete Object.prototype.get; }
    const sql = p.lees('handelingLog');
    assert.deepEqual(sql.map(r => r.wie), ['lid', 'lid', 'lid'], 'SQLite houdt de echte regels');
    assert.equal(keten.verifieer(sql).ok, true);
    assert.equal(geroepen, 0, 'de val wordt niet geroepen');
  });

/* vervangingen() (server/db/audit-sqlite.js) maakt pas een stapel als er iets
   te vervangen is; ieder journaal met lokaal werk legt er zijn op op. */
test('een save die twee journalen vervangt, schrijft ze allebei', t => {
  const p = proef(t), spoor = p.handeling(), j = journal(p);
  for (let i = 0; i < 4; i++) { spoor.noteer({ wie: 'lid', wat: 'voor ' + i }); j.noteer({ actor: 'lid', actie: 'voor ' + i }); }
  const h = JSON.parse(JSON.stringify(p.lees('handelingLog'))).slice(1), a = JSON.parse(JSON.stringify(p.lees('apiSpoor')));
  a.commandJournaal = a.commandJournaal.slice(2);
  p.db.data = { ...p.db.data, handelingLog: h, apiSpoor: a }; p.save();
  assert.deepEqual([p.lees('handelingLog'), p.lees('apiSpoor').commandJournaal], [h, a.commandJournaal]);
});

for (const naam of ['apiSpoor', 'handelingLog'])
  test('in een bundel na een herschrijving (' + naam + '): een index-setter krijgt geen rij van het voorlopige beeld', async t => {
    const p = proef(t), spoor = p.handeling(), j = journal(p), gezien = [];
    for (let i = 0; i < 3; i++) { spoor.noteer({ wie: 'lid', wat: 'voor ' + i }); j.noteer({ actor: 'lid', actie: 'voor ' + i }); }
    const poort = p.save.audit.open(naam), echt = JSON.stringify(poort.view());
    let binnen;
    await p.bijeen(async () => {
      poort.rewrite(() => ({}));
      // Index 3 is nieuw in het beeld (push zet daar de nieuwe rij, unshift de
      // oudste); index 1 krijgt de tweede op van de bundel.
      const weg = indexHaak(['1', '3'], gezien);
      try { if (naam === 'apiSpoor') j.noteer({ actor: 'lid', actie: 'NA' }); else spoor.noteer({ wie: 'lid-echt', wat: 'NA' }); }
      finally { weg(); }
      binnen = JSON.parse(JSON.stringify(poort.view()));
    });
    assert.deepEqual(gezien, []);
    const api = naam === 'apiSpoor', rijen = api ? binnen.commandJournaal : binnen, oud = api ? JSON.parse(echt).commandJournaal : JSON.parse(echt);
    assert.equal(rijen.length, 4);
    assert.doesNotMatch(JSON.stringify(rijen), /NEP/);
    assert.deepEqual(api ? rijen.slice(0, 3) : rijen.slice(1), oud, 'de oude rijen staan er nog, op hun plek');
    assert.equal(api ? rijen[3].actie : rijen[0].wie, api ? 'NA' : 'lid-echt', 'en de nieuwe rij is de echte');
  });

test('wisActor schrijft zijn regel in de kopie zonder push: een index-setter krijgt hem niet', t => {
  const p = proef(t), j = journal(p), gezien = [];
  for (let i = 0; i < 3; i++) j.noteer({ actor: i === 1 ? 'weg' : 'lid', actie: 'voor ' + i });
  const weg = indexHaak('3', gezien);
  try { j.wisActor('weg', 'proef'); } finally { weg(); }
  const sql = p.lees('apiSpoor').commandJournaal;
  assert.deepEqual(gezien, []);
  assert.deepEqual([sql.length, sql[3].actor, sql[3].actie, sql[1].actor, j.controleer().heel], [4, 'systeem', 'wissing in het spoor', 'gewist', true]);
});

for (const veld of ['verzoek', 'zegel', 'release'])
  test('een setter ' + veld + ' op Object.prototype tijdens noteer() slikt dat veld van de journaalregel niet in', t => {
    // Met een bekende release: dan draagt iedere regel er een (lib/releaseidentiteit.js).
    const oud = process.env.RTG_RELEASE_COMMIT; process.env.RTG_RELEASE_COMMIT = 'abcdef1';
    t.after(() => { if (oud === undefined) delete process.env.RTG_RELEASE_COMMIT; else process.env.RTG_RELEASE_COMMIT = oud; });
    const p = proef(t), j = journal(p);
    j.noteer({ actor: 'lid', actie: 'voor', verzoek: 'req-1' });
    let geslikt = 0, terug;
    Object.defineProperty(Object.prototype, veld, { configurable: true, set() { geslikt++; } });
    try { terug = j.noteer({ actor: 'lid', actie: 'NA', verzoek: 'req-2' }); } finally { delete Object.prototype[veld]; }
    const sql = p.lees('apiSpoor').commandJournaal, laatste = sql[sql.length - 1];
    assert.equal(geslikt, 0);
    assert.deepEqual([laatste.verzoek, laatste.release, typeof laatste.zegel, laatste.zegel === terug.zegel, laatste.vorig === sql[0].zegel],
      ['req-2', 'abcdef1', 'string', true, true]);
    assert.deepEqual(j.controleer(), { heel: true, regels: 2 });
  });

test('beknopt() zet voor en na als eigen data: een setter op Object.prototype slikt geen veld in, en __proto__ telt niet mee', t => {
  const p = proef(t), j = journal(p);
  let geslikt = 0;
  Object.defineProperty(Object.prototype, 'status', { configurable: true, set() { geslikt++; } });
  try { j.noteer({ actor: 'lid', actie: 'NA', voor: { status: 'open', n: 2 }, na: JSON.parse('{"__proto__":{"a":1},"status":"dicht","l":[1,2]}') }); }
  finally { delete Object.prototype.status; }
  const r = p.lees('apiSpoor').commandJournaal[0];
  assert.deepEqual([geslikt, r.voor, r.na, j.controleer().heel], [0, { status: 'open', n: '2' }, { status: 'dicht', l: '2 stuk(s)' }, true]);
});

test('een setter wie op Object.prototype tijdens noteer() van het handelingsspoor: de hash gaat over wie', t => {
  const p = proef(t), spoor = p.handeling();
  for (let i = 0; i < 3; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
  let geslikt = 0;
  Object.defineProperty(Object.prototype, 'wie', { configurable: true, set() { geslikt++; } });
  try { spoor.noteer({ wie: 'lid-echt', wat: 'NA' }); } finally { delete Object.prototype.wie; }
  const l = spoor.lijst({ max: 1 }), rij = p.lees('handelingLog')[0];
  assert.deepEqual([geslikt, rij.wie, rij.hash === ketenHash(rij), l.keten.ok], [0, 'lid-echt', true, true]);
});

/* DE STAPEL EN DE BATCH (aanval op de negende ronde, mutanten A1, A11 en A5).
   De ops van een batch staan op een stapel zonder prototype en gaan er met
   Array.from af: een index-setter ERBIJ op Object.prototype krijgt de op niet
   (met prototype wel), en ook een index-setter die blijft hangen tot na
   batch() krijgt hem niet bij het bewaren (met push wel). De nieuwe plek in
   de lijst van een bundel (audit-stage.js) en in kanoniek() gaat met een
   descriptor zonder prototype: een getter get ERBIJ laat dat niet gooien. */
test('een index-setter ERBIJ op Object.prototype tijdens een batch krijgt de op niet', t => {
  const p = proef(t), spoor = p.handeling(), gezien = [];
  for (let i = 0; i < 3; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
  p.save.audit.batch(() => {
    const weg = indexHaak('0', gezien, Object.prototype);
    try { spoor.noteer({ wie: 'lid-echt', wat: 'NA' }); } finally { weg(); }
  });
  assert.deepEqual(gezien, []);
  assert.deepEqual([p.lees('handelingLog')[0].wie, spoor.lijst({ max: 1 }).keten.ok], ['lid-echt', true]);
});

test('een index-setter die tot na batch() blijft hangen, krijgt de op niet bij het bewaren', t => {
  const p = proef(t), spoor = p.handeling(), gezien = [];
  for (let i = 0; i < 3; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
  const weg = indexHaak('0', gezien);
  try { p.save.audit.batch(() => { spoor.noteer({ wie: 'lid-echt', wat: 'NA' }); }); } finally { weg(); }
  assert.deepEqual(gezien, []);
  assert.deepEqual([p.lees('handelingLog')[0].wie, spoor.lijst({ max: 1 }).keten.ok], ['lid-echt', true]);
});

test('een getter get ERBIJ op Object.prototype laat een toevoeging in een bundel niet gooien', async t => {
  const p = proef(t), spoor = p.handeling(), j = journal(p);
  for (let i = 0; i < 3; i++) { spoor.noteer({ wie: 'lid', wat: 'voor ' + i }); j.noteer({ actor: 'lid', actie: 'voor ' + i }); }
  let fout = null;
  try {
    await p.bijeen(async () => {
      Object.defineProperty(Object.prototype, 'get', { configurable: true, get() { return () => 'NEP'; } });
      try { spoor.noteer({ wie: 'lid-echt', wat: 'NA' }); j.noteer({ actor: 'lid', actie: 'NA' }); } finally { delete Object.prototype.get; }
    });
  } catch (e) { fout = e.message; }
  assert.equal(fout, null);
  const api = p.lees('apiSpoor').commandJournaal;
  assert.deepEqual([p.lees('handelingLog')[0].wie, spoor.lijst({ max: 1 }).keten.ok, api[3].actie, j.controleer().heel], ['lid-echt', true, 'NA', true]);
});

/* db.data[naam] ALLEEN ALS EIGEN VELD (aanval op de negende ronde, probes
   eerste-open en herstart-laad). open() las db.data?.[naam] als
   migratiebron, ook via een getter ERBIJ op Object.prototype, en zette zo
   een verzonnen, geldig geketende geschiedenis in audit_rij. laad() zette
   data[naam] met een toewijzing die een setter kon inslikken, en de eerste
   save las dan de getter en verving het spoor in SQL. Sinds de tiende ronde
   telt alleen een eigen veld.

   ZONDER SETTER (aanval op de tiende ronde, probes herstart-laad-accessor,
   nacommit-accessor, lezing-eigen-blijft en m6-slik-echo). De tiende ronde
   deed nog een toewijzing en gooide als die geen stand hield, maar de setter
   ERBIJ op Object.prototype liep dan al en had db.data in handen: zette hij
   er een eigen accessor op die bij de eerste lezing de echte waarde gaf, of
   een eigen veld dat na de throw bleef staan, dan verving de volgende save
   het spoor in SQL door een verzonnen geschiedenis. Nu zet zetEigen
   (server/db/audit-publicatie.js) een naam die db.data niet als eigen veld
   heeft met defineProperty (descriptor zonder prototype): de setter wordt
   niet geroepen. De toetsen eisen dat (gezet 0), kijken wat er na afloop op
   db.data staat en of SQL de echte rijen houdt. */
const keten = require('../server/lib/keten');
const nepSpoor = n => { const l = []; for (let i = 0; i < n; i++) keten.noteerIn(l, { at: '2026-01-0' + (i + 1) + 'T00:00:00.000Z', kanaal: 'NEP', ok: true, wie: 'x', ip: '6.6.6.6' }, 0); return l; };
const echtInlog = (a, i) => a.append(v => keten.schakel({ at: new Date().toISOString(), kanaal: 'echt', ok: true, wie: 'lid' + i, ip: '1.1.1.1' }, v?.hash || null, (Number(v?.nr) || 0) + 1), r => Boolean(r?.hash));
// Een eigen dataveld in de vorm van een gewone toewijzing: schrijfbaar, opsombaar (dus in Object.keys en JSON) en configureerbaar.
const eigenData = (o, k) => { const d = Object.getOwnPropertyDescriptor(o, k); return Boolean(d && Object.hasOwn(d, 'value') && d.writable && d.enumerable && d.configurable && Object.keys(o).includes(k)); };
/* Een getter en een setter ERBIJ op Object.prototype voor de naam van een
   journaal. De getter geeft NEP. Wat de setter zou doen als hij liep:
     slik      de toewijzing slikken;
     echo      slikken, en de getter geeft de geslikte waarde terug;
     eigen     zelf een eigen veld met NEP op het object (this) zetten;
     accessor  zelf een eigen accessor op het object zetten, die de echte
               waarde geeft tot `scherp` aan staat en daarna NEP. */
const SOORTEN = ['slik', 'echo', 'eigen', 'accessor'];
function slikHaak(naam, nep, soort) {
  const telling = { gezet: 0, scherp: false };
  let geslikt;
  Object.defineProperty(Object.prototype, naam, { configurable: true, get() { return soort === 'echo' ? geslikt : nep; }, set(v) {
    telling.gezet++; geslikt = v;
    if (soort === 'eigen') Object.defineProperty(this, naam, { value: nep, writable: true, enumerable: true, configurable: true });
    if (soort === 'accessor') Object.defineProperty(this, naam, { configurable: true, enumerable: true, get() { return telling.scherp ? nep : v; }, set(w) { v = w; } });
  } });
  telling.weg = () => { delete Object.prototype[naam]; };
  return telling;
}

for (const soort of SOORTEN)
  test('open(): een getter ERBIJ voor een journaal dat db.data niet heeft, is geen migratiebron, en de setter ERBIJ (' + soort + ') wordt niet geroepen', t => {
    const p = proef(t);
    assert.equal(Object.hasOwn(p.db.data, 'securityLog'), false);
    const h = slikHaak('securityLog', nepSpoor(3), soort);
    let fout = null;
    try { p.save.audit.open('securityLog'); } catch (e) { fout = e.message; } finally { h.weg(); }
    assert.deepEqual([fout, h.gezet], [null, 0]);
    assert.deepEqual(p.lees('securityLog'), [], 'geen verzonnen geschiedenis in audit_rij');
    assert.deepEqual([eigenData(p.db.data, 'securityLog'), p.db.data.securityLog.length], [true, 0], 'db.data houdt het lege journaal als eigen dataveld');
    h.scherp = true; p.db.data.ander.waarde = 2; p.save();
    assert.deepEqual(p.lees('securityLog'), [], 'ook niet na de volgende save');
    echtInlog(p.save.audit.open('securityLog'), 0);
    assert.deepEqual([p.lees('securityLog').map(r => r.kanaal), keten.verifieer(p.lees('securityLog')).ok], [['echt'], true]);
  });

for (const soort of SOORTEN)
  test('laad() bij het herladen: de setter ERBIJ voor het journaal (' + soort + ') wordt niet geroepen; data houdt het spoor als eigen dataveld en SQL houdt de rijen', t => {
    const p = proef(t), a = p.save.audit.open('securityLog');
    for (let i = 0; i < 3; i++) echtInlog(a, i);
    const voor = p.lees('securityLog');
    const h = slikHaak('securityLog', nepSpoor(2), soort);
    let fout = null, q;
    try {
      const root = require('node:path').join(__dirname, '..', 'server') + require('node:path').sep;
      for (const k of Object.keys(require.cache)) if (k.startsWith(root)) delete require.cache[k];
      q = require('../server/db');
      q.load(); q.db.data.ander = { waarde: 2 }; q.save();
    } catch (e) { fout = e.message; } finally { h.weg(); }
    assert.deepEqual([fout, h.gezet], [null, 0]);
    assert.deepEqual([eigenData(q.db.data, 'securityLog'), q.db.data.securityLog.map(r => r.kanaal)], [true, ['echt', 'echt', 'echt']]);
    assert.deepEqual(p.lees('securityLog'), voor, 'na de save met de haak');
    h.scherp = true; q.db.data.ander.waarde = 3; q.save();
    assert.deepEqual(p.lees('securityLog'), voor, 'en na de volgende save zonder de haak');
  });

/* Zonder eigen sleutel (hier weggehaald) is het spoor leeg, met of zonder
   getter ERBIJ: de save neemt de getter niet als spoor. En houdt een
   toewijzing in de lezing of de save geen stand, dan gooit die. */
/* De getter 'view' geeft de view die de cache al heeft: ook dan telt hij
   niet als bezit (bezit() leest alleen een eigen veld), en de save houdt het
   spoor niet vast alsof db.data het nog droeg. */
for (const haak of [false, 'nep', 'view'])
  test('de save neemt db.data[naam] alleen als eigen veld' + (haak ? ', ook met een getter ERBIJ (' + haak + ')' : ''), t => {
    const p = proef(t), spoor = p.handeling();
    for (let i = 0; i < 3; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
    const view = p.save.audit.open('handelingLog').view();
    assert.equal(p.db.data.handelingLog, view);
    delete p.db.data.handelingLog;
    const h = haak ? slikHaak('handelingLog', haak === 'view' ? view : nepSpoor(2)) : { weg() {} };
    let fout = null;
    try { p.db.data.ander.waarde = 2; p.save(); } catch (e) { fout = e.message; } finally { h.weg(); }
    assert.deepEqual([fout, p.lees('handelingLog'), h.gezet || 0], [null, [], 0], 'leeg, zoals zonder haak; geen NEP; de setter liep niet');
  });

/* De lezing (publiceer) en de save (vervangingen) zetten een naam die
   db.data niet heeft via zetEigen: de setter ERBIJ wordt niet geroepen. */
for (const soort of SOORTEN)
  test('de lezing zet db.data[naam] terug zonder de setter ERBIJ (' + soort + ') te roepen; SQL houdt de echte rijen', t => {
    const p = proef(t), spoor = p.handeling();
    for (let i = 0; i < 3; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
    const poort = p.save.audit.open('handelingLog'), voor = p.lees('handelingLog');
    delete p.db.data.handelingLog;
    const h = slikHaak('handelingLog', nepSpoor(2), soort);
    let fout = null, view;
    try { view = poort.view(); } catch (e) { fout = e.message; } finally { h.weg(); }
    assert.deepEqual([fout, h.gezet, eigenData(p.db.data, 'handelingLog'), p.db.data.handelingLog === view, view.map(r => r.wie)],
      [null, 0, true, true, ['lid', 'lid', 'lid']]);
    h.scherp = true; p.db.data.ander.waarde = 2; p.save();
    assert.deepEqual(p.lees('handelingLog'), voor);
  });

for (const soort of SOORTEN)
  test('de save zet een leeg journaal dat db.data niet heeft terug zonder de setter ERBIJ (' + soort + ') te roepen', t => {
    const p = proef(t), poort = p.save.audit.open('handelingLog');
    delete p.db.data.handelingLog;
    const h = slikHaak('handelingLog', nepSpoor(2), soort);
    let fout = null;
    try { p.save(); } catch (e) { fout = e.message; } finally { h.weg(); }
    assert.deepEqual([fout, h.gezet, eigenData(p.db.data, 'handelingLog'), p.db.data.handelingLog.length], [null, 0, true, 0]);
    h.scherp = true; p.db.data.ander.waarde = 2; p.save();
    assert.deepEqual([p.lees('handelingLog'), poort.view().length], [[], 0]);
  });

/* WAT NOG GOOIT (blokkeren). Staat de naam als eigen ACCESSOR op db.data
   (gezet door wie db.data al in handen had), dan is de toewijzing een
   aanroep van die eigen setter. zetEigen kijkt daarna naar de descriptor: is
   het geen eigen dataveld met de nieuwe waarde, dan gooit plaats. Vier
   vormen: de setter slikt; de setter slikt en een getter value ERBIJ op
   Object.prototype geeft de descriptor van de accessor een value met de
   geslikte waarde; de setter haalt het veld weg; de setter zet zelf een
   eigen dataveld met een andere waarde. */
for (const vorm of ['slikt', 'slikt, met een getter value ERBIJ', 'haalt het veld weg', 'zet een eigen dataveld met een andere waarde'])
  test('een eigen accessor op db.data voor het journaal (' + vorm + ') laat de lezing gooien; SQL houdt de rijen', t => {
    const p = proef(t), spoor = p.handeling();
    for (let i = 0; i < 3; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
    const poort = p.save.audit.open('handelingLog'), view = poort.view(), voor = p.lees('handelingLog'), nep = nepSpoor(2);
    let gezet = 0, laatst;
    const g = () => view;
    Object.defineProperty(p.db.data, 'handelingLog', { configurable: true, enumerable: true, get: g, set(v) {
      gezet++; laatst = v;
      if (vorm === 'haalt het veld weg') delete this.handelingLog;
      if (vorm.startsWith('zet')) Object.defineProperty(this, 'handelingLog', { value: nep, writable: true, enumerable: true, configurable: true });
    } });
    if (vorm.includes('value')) Object.defineProperty(Object.prototype, 'value', { configurable: true, get() { return this.get === g ? laatst : undefined; } });
    let fout = null;
    try { poort.view(); } catch (e) { fout = e.message; } finally { delete Object.prototype.value; }
    assert.match(String(fout), /db\.data houdt handelingLog niet vast/);
    assert.equal(gezet, 1);
    assert.deepEqual(p.lees('handelingLog'), voor);
  });

test('een eigen accessor op db.data die een kopie van het journaal geeft en de toewijzing slikt, laat de save gooien; SQL houdt de rijen', t => {
  const p = proef(t), spoor = p.handeling();
  for (let i = 0; i < 3; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
  const kopie = JSON.parse(JSON.stringify(p.save.audit.open('handelingLog').view())), voor = p.lees('handelingLog');
  let gezet = 0;
  Object.defineProperty(p.db.data, 'handelingLog', { configurable: true, enumerable: true, get() { return kopie; }, set() { gezet++; } });
  let fout = null;
  try { p.db.data.ander.waarde = 2; p.save(); } catch (e) { fout = e.message; }
  assert.match(String(fout), /db\.data houdt handelingLog niet vast/);
  assert.equal(gezet, 1);
  assert.deepEqual(p.lees('handelingLog'), voor);
});

/* De versie van lokaal werk (pending) telt in vervangingen() ook alleen bij
   een eigen veld: een getter ERBIJ die het lokale beeld teruggeeft nadat de
   sleutel weg is, laat de save niet op een oude versie vastlopen. */
test('vervangingen(): een getter ERBIJ met het lokale beeld telt niet als lokaal werk', t => {
  const p = proef(t), spoor = p.handeling(), poort = p.save.audit.open('handelingLog');
  for (let i = 0; i < 2; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
  const lokaal = JSON.parse(JSON.stringify(p.db.data.handelingLog)).slice(1);
  p.db.data.handelingLog = lokaal; // lokaal werk, nog niet bewaard
  const r = p.kind(`const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
    require('./server/lib/handelingsspoor')({db:p.db,save:p.save}).noteer({wie:'extern',methode:'POST',pad:'/extern',status:200});`);
  assert.equal(r.status, 0, r.stderr);
  poort.view(); // de nieuwe versie komt binnen; het lokale werk blijft staan
  assert.deepEqual(JSON.parse(JSON.stringify(p.db.data.handelingLog)), lokaal);
  delete p.db.data.handelingLog;
  const h = slikHaak('handelingLog', lokaal);
  let fout = null;
  try { p.db.data.ander.waarde = 2; p.save(); } catch (e) { fout = e.message; } finally { h.weg(); }
  assert.deepEqual([fout, p.lees('handelingLog')], [null, []]);
});

/* naCommit: heeft db.data de sleutel even niet (hier weggehaald), dan slikte
   een setter ERBIJ de toewijzing na COMMIT, en verving de volgende save het
   spoor in SQL door een leeg: ook de pas toegevoegde regel was weg. De
   tiende ronde herstelde dat na de toewijzing; de setter liep dus nog en kon
   zelf een eigen accessor op db.data zetten (probe nacommit-accessor). Nu
   gaat ook naCommit via zetEigen: de setter wordt niet geroepen, ook niet
   met een getter get ERBIJ op Object.prototype (de descriptor heeft geen
   prototype, ook niet in de val van de begroting). */
for (const haak of [false, 'slik', 'slik+get', 'echo', 'eigen', 'accessor'])
  test('naCommit: na een toevoeging staat het journaal als eigen dataveld in db.data' + (haak ? '; de setter ERBIJ (' + haak + ') wordt niet geroepen' : ''), t => {
    const p = proef(t), spoor = p.handeling();
    for (let i = 0; i < 3; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
    delete p.db.data.handelingLog;
    const h = haak ? slikHaak('handelingLog', nepSpoor(2), haak === 'slik+get' ? 'slik' : haak) : { gezet: 0, weg() {} };
    if (haak === 'slik+get') Object.defineProperty(Object.prototype, 'get', { configurable: true, get() { return () => 'NEP'; } });
    let fout = null;
    try { spoor.noteer({ wie: 'lid-echt', wat: 'NA' }); } catch (e) { fout = e.message; } finally { h.weg(); delete Object.prototype.get; }
    assert.deepEqual([fout, h.gezet, eigenData(p.db.data, 'handelingLog'), p.db.data.handelingLog[0].wie], [null, 0, true, 'lid-echt']);
    h.scherp = true; p.db.data.ander.waarde = 2; p.save();
    assert.deepEqual(p.lees('handelingLog').map(r => r.wie), ['lid-echt']);
    assert.equal(spoor.lijst({ max: 5 }).keten.ok, true);
  });

/* naCommit gooit na COMMIT niet om een veld dat geen stand hield. Staat de
   naam als eigen accessor op db.data en slikt die de toewijzing, dan zet
   naCommit het journaal alsnog als eigen dataveld. De descriptor daarvan
   heeft geen prototype: een getter set ERBIJ op Object.prototype maakt er
   geen ongeldige descriptor van. */
for (const metSet of [false, true])
  test('naCommit: een eigen accessor op db.data slikt de toewijzing' + (metSet ? ', met een getter set ERBIJ op Object.prototype' : '') + '; het journaal staat daarna als eigen dataveld in db.data', t => {
    const p = proef(t), spoor = p.handeling();
    for (let i = 0; i < 3; i++) spoor.noteer({ wie: 'lid', wat: 'voor ' + i });
    const view = p.save.audit.open('handelingLog').view();
    let gezet = 0, fout = null;
    Object.defineProperty(p.db.data, 'handelingLog', { configurable: true, enumerable: true, get() { return view; }, set() { gezet++; } });
    if (metSet) Object.defineProperty(Object.prototype, 'set', { configurable: true, get() { return () => { throw new Error('de set van Object.prototype is geroepen'); }; } });
    try { spoor.noteer({ wie: 'lid-echt', wat: 'NA' }); } catch (e) { fout = e.message; } finally { delete Object.prototype.set; }
    assert.deepEqual([fout, gezet, eigenData(p.db.data, 'handelingLog'), p.db.data.handelingLog[0].wie], [null, 1, true, 'lid-echt']);
    p.db.data.ander.waarde = 2; p.save();
    assert.deepEqual(p.lees('handelingLog').map(r => r.wie), ['lid-echt', 'lid', 'lid', 'lid']);
    assert.equal(spoor.lijst({ max: 5 }).keten.ok, true);
  });
