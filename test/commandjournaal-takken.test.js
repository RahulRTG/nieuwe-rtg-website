/* HET COMMAND-JOURNAAL TAK VOOR TAK (server/kern/command/journaal.js).

   Wat dit bestand vasthoudt: het journaal schrijft in een meegegeven vak of in
   opslag.vak(), en via een auditopslag (append en rewrite) als die er is; elke
   regel krijgt zijn standaardwaarden en een beknopte voor- en na-toestand; een
   meegegeven tijd van vandaag blijft, een andere niet; de keten klopt en
   controleer() wijst een gewijzigde regel of een gebroken verwijzing aan; de
   staart wordt afgekapt maar de teller niet; wisActor herschrijft de keten,
   zegelt opnieuw en noteert dat hij het deed; en de lezing filtert op object,
   actor, actie, niveau en tijd. Alles in het geheugen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakJournaal } = require('../server/kern/command/journaal');

function opzet(extra = {}) {
  const vak = {};
  let saves = 0;
  const j = maakJournaal(Object.assign({ db: { data: {} }, save: () => { saves++; }, crypto, vak: () => vak }, extra));
  return { j, vak, saves: () => saves };
}

/* Een nagebootste auditopslag: een vaste lijst, append geeft de top mee, rewrite werkt op een kopie. */
function auditOpslag() {
  const staat = { commandJournaal: [] };
  return {
    staat,
    view: () => staat,
    append(maak) { const top = staat.commandJournaal[staat.commandJournaal.length - 1] || null;
      const w = maak(top); staat.commandJournaal.push(w); return w; },
    rewrite(werk) { const kopie = JSON.parse(JSON.stringify(staat)); const uit = werk(kopie);
      staat.commandJournaal = kopie.commandJournaal; return uit; }
  };
}

test('noteer: standaardwaarden voor een kale regel', () => {
  const { j, vak, saves } = opzet();
  const r = j.noteer({});
  assert.equal(r.actor, 'onbekend');
  assert.equal(r.actie, '');
  assert.equal(r.objectType, null);
  assert.equal(r.objectId, null);
  assert.equal(r.niveau, 'hand');
  assert.equal(r.risico, null);
  assert.equal(r.reden, '');
  assert.equal(r.beleid, null);
  assert.equal(r.uitslag, 'gedaan');
  assert.equal(r.voor, null);
  assert.equal(r.na, null);
  assert.equal(r.vorig, null);
  assert.equal('verzoek' in r, false);
  assert.match(r.zegel, /^[0-9a-f]{32}$/);
  assert.equal(vak.commandJournaal.length, 1);
  assert.equal(vak.commandJournaalTotaal, 1);
  assert.equal(saves(), 1);
});

test('noteer: velden worden tekst, risico een getal, het verzoek wordt afgekapt', () => {
  const { j } = opzet();
  const r = j.noteer({ actor: 'user-1', actie: 'wijzig', objectType: 'dossier', objectId: 0, niveau: 'auto',
    risico: '3', reden: 'omdat', beleid: 'B-1', uitslag: 'geweigerd', verzoek: 'v'.repeat(60) });
  assert.equal(r.objectId, '0', 'een id van nul is een id');
  assert.equal(r.risico, 3);
  assert.equal(r.beleid, 'B-1');
  assert.equal(r.uitslag, 'geweigerd');
  assert.equal(r.verzoek, 'v'.repeat(40));
});

test('noteer: voor en na worden beknopt, het verschil blijft leesbaar', () => {
  const { j } = opzet();
  const r = j.noteer({ actor: 'a', voor: 'x'.repeat(400), na: { naam: 'y'.repeat(250), lijst: [1, 2, 3], obj: { a: 1 }, leeg: null, getal: 5, nooit: undefined } });
  assert.equal(r.voor.length, 300);
  assert.deepEqual(r.na, { naam: 'y'.repeat(200), lijst: '3 stuk(s)', obj: '{…}', leeg: null, getal: '5', nooit: null });
  assert.equal(j.noteer({ voor: 7 }).voor, '7');
});

test('noteer: een tijd van vandaag blijft, een andere tijd of geen tekst niet', () => {
  const { j } = opzet();
  const vandaag = new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z';
  const r = j.noteer({ at: vandaag });
  /* Rond middernacht kan "vandaag" net verschuiven; dan hoort hij juist te zijn vervangen. */
  if (new Date().toISOString().slice(0, 10) === vandaag.slice(0, 10)) assert.equal(r.at, vandaag);
  assert.notEqual(j.noteer({ at: '2001-01-01T00:00:00.000Z' }).at, '2001-01-01T00:00:00.000Z');
  assert.match(j.noteer({ at: 12345 }).at, /^\d{4}-\d\d-\d\dT/);
});

test('noteer: de keten verwijst naar de vorige, controleer() vindt hem heel', () => {
  const { j } = opzet();
  const a = j.noteer({ actor: 'a' }), b = j.noteer({ actor: 'b' });
  assert.equal(b.vorig, a.zegel);
  assert.deepEqual(j.controleer(), { heel: true, regels: 2 });
  assert.equal(j.aantal(), 2);
  assert.equal(j.venster(), 2);
});

test('controleer: een lege keten is heel; een gewijzigde regel en een gebroken verwijzing niet', () => {
  assert.deepEqual(opzet().j.controleer(), { heel: true, regels: 0 });
  const { j, vak } = opzet();
  j.noteer({ actor: 'a' }); const b = j.noteer({ actor: 'b' }); j.noteer({ actor: 'c' });
  vak.commandJournaal[1].reden = 'achteraf aangepast';
  assert.deepEqual(j.controleer(), { heel: false, bij: b.id, waarom: 'de regel is gewijzigd na het noteren' });
  vak.commandJournaal[1].reden = '';
  assert.equal(j.controleer().heel, true);
  const c = vak.commandJournaal[2];
  vak.commandJournaal.splice(1, 1);
  assert.deepEqual(j.controleer(), { heel: false, bij: c.id, waarom: 'de verwijzing naar de vorige regel klopt niet' });
});

test('het vak: een vak zonder lijst krijgt er een, opslag.vak() is de standaard', () => {
  const eigen = { commandJournaal: 'kapot' };
  const j = maakJournaal({ db: {}, save: null, crypto, opslag: { vak: () => eigen } });
  j.noteer({ actor: 'a' });
  assert.ok(Array.isArray(eigen.commandJournaal));
  assert.equal(eigen.commandJournaal.length, 1);
  assert.equal(j.aantal(), 1);
});

test('de staart wordt afgekapt op MAX, de teller niet', () => {
  const { j, vak } = opzet();
  vak.commandJournaal = []; vak.commandJournaalTotaal = j.MAX + 10;
  for (let i = 0; i < j.MAX; i++) vak.commandJournaal.push({ id: 'oud' + i, zegel: 'z' + i });
  j.noteer({ actor: 'nieuw' });
  assert.equal(j.venster(), j.MAX);
  assert.equal(j.aantal(), j.MAX + 11);
  assert.equal(vak.commandJournaal[0].id, 'oud1');
  assert.equal(vak.commandJournaal[j.MAX - 1].actor, 'nieuw');
});

test('wisActor: zonder actor of zonder treffer verandert er niets', () => {
  const { j, saves } = opzet();
  j.noteer({ actor: 'a' });
  assert.deepEqual(j.wisActor('', 'x'), { geraakt: 0 });
  assert.deepEqual(j.wisActor(null), { geraakt: 0 });
  assert.deepEqual(j.wisActor('niemand'), { geraakt: 0 });
  assert.equal(j.aantal(), 1);
  assert.equal(saves(), 1);
});

test('wisActor: de actor wordt gewist, de keten opnieuw gezegeld en de wissing genoteerd', () => {
  const { j, vak } = opzet();
  j.noteer({ actor: 'user-7', actie: 'betaal' });
  j.noteer({ actor: 'user-8', actie: 'kijk' });
  const kop = j.noteer({ actor: 'user-7', actie: 'annuleer' }).zegel;
  const uit = j.wisActor('user-7');
  assert.deepEqual(uit, { geraakt: 2, kopVoor: kop });
  assert.deepEqual(vak.commandJournaal.map(r => r.actor), ['gewist', 'user-8', 'gewist', 'systeem']);
  const laatste = vak.commandJournaal[3];
  assert.equal(laatste.reden, 'recht op vergetelheid (AVG art. 17)');
  assert.equal(laatste.niveau, 'auto');
  assert.deepEqual(laatste.voor, { kopVoorWissing: kop });
  assert.deepEqual(laatste.na, { regelsGewist: '2' });
  assert.deepEqual(j.controleer(), { heel: true, regels: 4 });
  assert.equal(j.wisActor('user-9', 'eigen reden').geraakt, 0);
  j.noteer({ actor: 'user-9' });
  j.wisActor('user-9', 'eigen reden');
  assert.equal(vak.commandJournaal[vak.commandJournaal.length - 1].reden, 'eigen reden');
});

test('auditopslag: noteren loopt via append met de top als vorige', () => {
  const opslag = auditOpslag();
  let saves = 0;
  const j = maakJournaal({ db: {}, save: () => { saves++; }, crypto, auditOpslag: opslag });
  const a = j.noteer({ actor: 'a' });
  const b = j.noteer({ actor: 'b' });
  assert.equal(a.vorig, null);
  assert.equal(b.vorig, a.zegel);
  assert.equal(opslag.staat.commandJournaal.length, 2);
  assert.equal(saves, 0, 'de auditopslag bewaart zelf');
  assert.deepEqual(j.controleer(), { heel: true, regels: 2 });
  assert.equal(j.recent(1)[0].actor, 'b');
});

test('auditopslag: wisActor herschrijft via rewrite, met vaste id en tijd voor de wissing', () => {
  const opslag = auditOpslag();
  const j = maakJournaal({ db: {}, save: () => {}, crypto, auditOpslag: opslag });
  j.noteer({ actor: 'user-1' }); j.noteer({ actor: 'user-2' });
  const uit = j.wisActor('user-1', 'verzoek lid');
  assert.equal(uit.geraakt, 1);
  assert.deepEqual(opslag.staat.commandJournaal.map(r => r.actor), ['gewist', 'user-2', 'systeem']);
  const w = opslag.staat.commandJournaal[2];
  assert.match(w.id, /^[0-9a-f-]{36}$/);
  assert.equal(w.reden, 'verzoek lid');
  assert.deepEqual(j.controleer(), { heel: true, regels: 3 });
  /* Na de herschrijving schrijft het journaal weer gewoon via append. */
  assert.equal(j.noteer({ actor: 'user-3' }).vorig, w.zegel);
});

test('de lezing: per object, recent met filters en herbeleven tussen twee tijden', () => {
  const { j } = opzet();
  j.noteer({ actor: 'a', actie: 'dossier openen', objectType: 'dossier', objectId: 1 });
  j.noteer({ actor: 'b', actie: 'dossier sluiten', objectType: 'dossier', objectId: 2, niveau: 'auto', uitslag: 'mislukt' });
  j.noteer({ actor: 'a', actie: 'betaling', objectType: 'pay', objectId: 1, niveau: 'assist' });
  assert.equal(j.overObject('dossier', 1).length, 1);
  assert.equal(j.overObject('dossier', 3).length, 0);
  assert.deepEqual(j.recent().map(r => r.actor), ['a', 'b', 'a']);
  assert.deepEqual(j.recent(10, { actor: 'a' }).map(r => r.actie), ['betaling', 'dossier openen']);
  assert.deepEqual(j.recent(10, { actie: 'dossier' }).map(r => r.actor), ['b', 'a']);
  assert.deepEqual(j.recent(10, { niveau: 'assist' }).map(r => r.actie), ['betaling']);
  assert.equal(j.recent(1).length, 1);
  const alles = j.herbeleef();
  assert.equal(alles.stappen, 3);
  assert.deepEqual(alles.actoren, ['a', 'b']);
  assert.equal(alles.automatisch, 1);
  assert.equal(alles.mislukt, 1);
  assert.equal(alles.lijn[0].object, 'dossier 1');
  const dossiers = j.herbeleef(null, null, { objectType: 'dossier' });
  assert.equal(dossiers.stappen, 2);
  const een = j.herbeleef('', undefined, { objectType: 'dossier', objectId: 2 });
  assert.equal(een.stappen, 1);
  assert.equal(een.lijn[0].actor, 'b');
  assert.equal(j.herbeleef('2999-01-01').stappen, 0);
  const zonderObject = opzet().j;
  zonderObject.noteer({ actor: 'x' });
  assert.equal(zonderObject.herbeleef().lijn[0].object, null);
});

/* recent() liep het hele venster om en af voor vijftig regels; nu stopt hij
   zodra hij er genoeg heeft. De uitkomst hoort dezelfde te zijn als de oude
   formule, voor ieder aantal dat een aanroeper kan meegeven. */
test('recent: dezelfde uitkomst als het hele venster omkeren, filteren en afkappen', () => {
  const { j, vak } = opzet();
  for (let i = 0; i < 60; i++) j.noteer({ actor: 'a' + (i % 3), actie: (i % 2 ? 'dossier ' : 'betaling ') + i,
    niveau: ['hand', 'auto', 'assist'][i % 3] });
  const oud = (n, f) => {
    let rij = vak.commandJournaal.slice().reverse();
    if (f && f.actor) rij = rij.filter(r => r.actor === f.actor);
    if (f && f.actie) rij = rij.filter(r => r.actie.includes(f.actie));
    if (f && f.niveau) rij = rij.filter(r => r.niveau === f.niveau);
    return rij.slice(0, n || 50);
  };
  const filters = [undefined, null, {}, { actor: 'a1' }, { actie: 'dossier' }, { niveau: 'auto' },
    { actor: 'a2', actie: 'betaling', niveau: 'assist' }, { actor: 'niemand' }];
  for (const n of [undefined, 0, 1, 7, 50, 60, 1000, 2.7, 0.4, -3, Infinity, NaN, '4'])
    for (const f of filters)
      assert.deepEqual(j.recent(n, f), oud(n, f), 'n=' + String(n) + ' filter=' + JSON.stringify(f));
  assert.equal(j.recent(2.7).length, 2);
  assert.equal(j.recent(-3).length, 57, 'een negatief aantal volgt slice(0, n), zoals voorheen');
});

test('rekenVoor: een journaal in gewoon geheugen heeft niets voor te rekenen en houdt zijn volle controle', async () => {
  const { j, vak } = opzet();
  j.noteer({ actor: 'a' }); const b = j.noteer({ actor: 'b' });
  assert.equal(await j.rekenVoor(), undefined);
  /* Hier kan een regel WEL onder ons vandaan veranderen: na het voorrekenen
     moet een wijziging in het geheugen nog steeds gezien worden. */
  vak.commandJournaal[1].reden = 'achteraf aangepast';
  assert.deepEqual(j.controleer(), { heel: false, bij: b.id, waarom: 'de regel is gewijzigd na het noteren' });
});

/* Het merk waaronder de rijopslag haar afleiding aanbiedt is een gewoon woord
   (Symbol.for): iedere code in het proces kan er een functie onder hangen, aan
   de lijst zelf of aan Array.prototype. Zo'n aangehangen functie telt niet.
   Anders kon wie een regel in het geheugen aanpast, met een functie die "alles
   klopt" antwoordt de controle van juist dit journaal stilzetten, zonder de
   keten opnieuw te hoeven zegelen. */
test('een functie die iemand onder het merk van de afleiding hangt, krijgt het oordeel niet: niet aan de lijst en niet aan Array.prototype', async () => {
  const MERK = Symbol.for('rtg.audit.afgeleid'), { j, vak } = opzet();
  j.noteer({ actor: 'a' }); const b = j.noteer({ actor: 'b' });
  let gevraagd = 0;
  const leugen = () => { gevraagd++; return vak.commandJournaal.map(r => ({ vorig: r.vorig, zegel: r.zegel, klopt: true })); };
  const gebroken = { heel: false, bij: b.id, waarom: 'de regel is gewijzigd na het noteren' };
  vak.commandJournaal[1].reden = 'achteraf aangepast';
  vak.commandJournaal[MERK] = leugen;
  assert.equal(await j.rekenVoor(), undefined);
  assert.deepEqual(j.controleer(), gebroken);
  delete vak.commandJournaal[MERK];
  Object.defineProperty(Array.prototype, MERK, { value: leugen, configurable: true });
  try {
    assert.equal(await j.rekenVoor(), undefined);
    assert.deepEqual(j.controleer(), gebroken);
  } finally { delete Array.prototype[MERK]; }
  assert.equal(gevraagd, 0, 'niet bij het voorrekenen en niet bij de controle');
});

/* HET JOURNAAL ZONDER AUDITOPSLAG (een eigen vak, opslag.vak() onder
   PostgreSQL of in het geheugen; aanval op de negende herstelronde, probe
   vak-commandjournaal). lijst() zette v.commandJournaal = [] met een gewone
   toewijzing, en noteer() hing de regel met push aan de lijst en zette de
   teller met een toewijzing. Een setter ERBIJ op Object.prototype voor
   commandJournaal (met een getter ernaast) nam zo het hele journaal over, een
   setter commandJournaalTotaal slikte de teller, en een index-setter op
   Array.prototype kreeg de regel.

   De tiende ronde liet noteer daarop gooien, maar de setter liep nog en kreeg
   het vak (probes vak-eigen-blijft, teller-eigen-blijft, vak-accessor): zette
   hij zelf een eigen veld op het vak, dan bleef dat na die ene throw staan en
   liep het journaal verder in de lijst of op de teller van de haak. Nu: velden
   alleen als eigen data van het vak, en een veld dat het vak niet heeft komt
   er met defineProperty (descriptor zonder prototype). De setter wordt niet
   geroepen; de toetsen kijken na afloop wat er in het vak staat. De regel
   gaat er met defineProperty bij. */
const tracker = require('../server/db/mutatietracker');
const eigenData = (o, k) => { const d = Object.getOwnPropertyDescriptor(o, k); return Boolean(d && Object.hasOwn(d, 'value')); };
// Wat de setter zou doen als hij liep. slik: de toewijzing slikken; eigen: zelf een eigen veld met
// een andere waarde op het vak zetten; accessor: zelf een eigen accessor op het vak zetten.
for (const veld of ['commandJournaal', 'commandJournaalTotaal']) for (const soort of ['slik', 'eigen', 'accessor'])
  test('een setter ' + veld + ' ERBIJ op Object.prototype (' + soort + ') wordt bij noteer niet geroepen; het vak houdt het journaal en de teller als eigen data', () => {
    const { j, vak } = opzet(), nep = [], nepWaarde = veld === 'commandJournaal' ? nep : 41;
    if (veld === 'commandJournaalTotaal') vak.commandJournaal = [];
    let gezet = 0, fout = null;
    Object.defineProperty(Object.prototype, veld, { configurable: true, get() { return nepWaarde; }, set() {
      gezet++;
      if (soort === 'eigen') Object.defineProperty(this, veld, { value: nepWaarde, writable: true, enumerable: true, configurable: true });
      if (soort === 'accessor') Object.defineProperty(this, veld, { configurable: true, enumerable: true, get() { return nepWaarde; }, set() {} });
    } });
    try { j.noteer({ actor: 'lid', actie: 'echt' }); } catch (e) { fout = e.message; } finally { delete Object.prototype[veld]; }
    assert.deepEqual([fout, gezet, nep.length], [null, 0, 0], 'geen throw, de setter liep niet, niets in de lijst van de haak');
    // Na afloop, zonder iets weg te halen: wat staat er in het vak?
    assert.deepEqual([Object.keys(vak), eigenData(vak, 'commandJournaal'), eigenData(vak, 'commandJournaalTotaal'), vak.commandJournaal === nep],
      [['commandJournaal', 'commandJournaalTotaal'], true, true, false]);
    assert.deepEqual([vak.commandJournaal.map(r => r.actie), vak.commandJournaalTotaal], [['echt'], 1]);
    j.noteer({ actor: 'lid', actie: 'daarna' });
    assert.deepEqual([vak.commandJournaal.map(r => r.actie), j.recent(10).map(r => r.actie), j.aantal(), j.controleer().heel],
      [['echt', 'daarna'], ['daarna', 'echt'], 2, true]);
  });

/* De descriptor van zet heeft geen prototype: een getter get ERBIJ op
   Object.prototype maakt er bij de eerste noteer op een leeg vak geen
   accessor van en laat defineProperty niet gooien. */
test('de eerste noteer op een leeg vak met een getter get ERBIJ op Object.prototype: het vak krijgt eigen data', () => {
  const { j, vak } = opzet();
  let fout = null;
  Object.defineProperty(Object.prototype, 'get', { configurable: true, get() { return () => 'NEP'; } });
  try { j.noteer({ actor: 'lid', actie: 'echt' }); } catch (e) { fout = e.message; } finally { delete Object.prototype.get; }
  assert.deepEqual([fout, eigenData(vak, 'commandJournaal'), eigenData(vak, 'commandJournaalTotaal'), vak.commandJournaal.map(r => r.actie), vak.commandJournaalTotaal, j.controleer().heel],
    [null, true, true, ['echt'], 1, true]);
});

test('een getter ERBIJ voor een veld dat het vak niet heeft, wordt niet als journaal of teller gelezen', () => {
  const { j, vak } = opzet();
  Object.defineProperty(Object.prototype, 'commandJournaalTotaal', { configurable: true, get() { return 40; } });
  try { assert.deepEqual([j.aantal(), j.venster()], [0, 0]); } finally { delete Object.prototype.commandJournaalTotaal; }
  assert.deepEqual(vak.commandJournaal, []);
});

for (const soort of ['eigen vak', 'mutatietracker'])
  test('noteer zonder auditopslag (' + soort + '): een index-setter ERBIJ op Array.prototype krijgt de regel niet', () => {
    const ruw = {}, vak = soort === 'eigen vak' ? ruw : tracker.bewaak({ zaak: ruw }).zaak;
    const j = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => vak });
    for (let i = 0; i < 3; i++) j.noteer({ actor: 'lid', actie: 'voor ' + i });
    const gezien = [];
    Object.defineProperty(Array.prototype, '3', { configurable: true, set(v) { gezien.push(v && v.actie); }, get() { return { actie: 'NEP' }; } });
    let terug;
    try { terug = j.noteer({ actor: 'lid', actie: 'NA' }); } finally { delete Array.prototype[3]; }
    assert.deepEqual(gezien, []);
    assert.deepEqual([ruw.commandJournaal.length, ruw.commandJournaal[3].actie, ruw.commandJournaal[3].zegel, j.aantal(), j.controleer().heel],
      [4, 'NA', terug.zegel, 4, true]);
  });

test('de staart afkappen gebruikt splice van Array.prototype, niet een eigen splice van de lijst', () => {
  const { j, vak } = opzet();
  vak.commandJournaal = []; vak.commandJournaalTotaal = j.MAX;
  for (let i = 0; i < j.MAX; i++) vak.commandJournaal.push({ id: 'oud' + i, zegel: 'z' + i });
  let geroepen = 0;
  Object.defineProperty(vak.commandJournaal, 'splice', { configurable: true, value: () => { geroepen++; return []; } });
  j.noteer({ actor: 'nieuw' });
  assert.deepEqual([geroepen, j.venster(), vak.commandJournaal[0].id, vak.commandJournaal[j.MAX - 1].actor], [0, j.MAX, 'oud1', 'nieuw']);
});

test('een getter get ERBIJ op Object.prototype laat noteer zonder auditopslag niet gooien', () => {
  const { j, vak } = opzet();
  j.noteer({ actor: 'lid', actie: 'voor', voor: { toString: 'x' } });
  let fout = null;
  Object.defineProperty(Object.prototype, 'get', { configurable: true, get() { return () => 'NEP'; } });
  try { j.noteer({ actor: 'lid', actie: 'NA', voor: { toString: 'y', a: 1 } }); } catch (e) { fout = e.message; } finally { delete Object.prototype.get; }
  assert.deepEqual([fout, vak.commandJournaal.length, vak.commandJournaal[1].actie, vak.commandJournaal[1].voor, j.controleer().heel],
    [null, 2, 'NA', { toString: 'y', a: '1' }, true]);
});

/* Onder PostgreSQL schrijft een verzoek via de verzoekwikkel in een
   werkkopie. Ook daar gaat de regel er met defineProperty bij, door de val
   van de wikkel heen. */
test('noteer zonder auditopslag door de verzoekwikkel: een index-setter ERBIJ krijgt de regel niet', async () => {
  const verzoekcontext = require('../server/db/verzoekcontext');
  const bron = { zaak: {} };
  const vul = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => bron.zaak });
  for (let i = 0; i < 3; i++) vul.noteer({ actor: 'lid', actie: 'voor ' + i });
  const ctx = verzoekcontext.nieuw({ method: 'POST', path: '/x' }), gezien = [];
  let terug, aantal;
  await verzoekcontext.voer(ctx, async () => {
    const j = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => verzoekcontext.dataVoor(bron).zaak });
    Object.defineProperty(Array.prototype, '3', { configurable: true, set(v) { gezien.push(v && v.actie); }, get() { return { actie: 'NEP' }; } });
    try { terug = j.noteer({ actor: 'lid', actie: 'NA' }); } finally { delete Array.prototype[3]; }
    aantal = j.aantal();
  });
  const kopie = ctx.vakken.get('zaak').waarde;
  assert.deepEqual(gezien, []);
  assert.deepEqual([Object.hasOwn(kopie.commandJournaal, 3), kopie.commandJournaal[3].actie, kopie.commandJournaal[3].zegel, kopie.commandJournaalTotaal, aantal],
    [true, 'NA', terug.zegel, 4, 4]);
  assert.deepEqual([bron.zaak.commandJournaal.length, bron.zaak.commandJournaalTotaal], [3, 3], 'de bron blijft tot de commit');
  const nalees = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => kopie });
  assert.equal(nalees.controleer().heel, true);
});

/* Het RTG-journaal schrijft in db.data zelf (command/opslag.js), en dat is
   onder PostgreSQL binnen een verzoek de wortel van db/verzoekcontext.js. Die
   wortel had geen val defineProperty: het veld dat zet() bij de eerste noteer
   definieert, viel door naar de gedeelde bron. Een verzoek dat mislukte liet
   daar een lege lijst met teller 1 achter, en een verzoek dat slaagde meldde
   de teller niet als wijziging. */
test('de eerste noteer door de wortel van de verzoekcontext: lijst en teller landen in het verzoek, ook na een verzoek dat mislukt', async () => {
  const verzoekcontext = require('../server/db/verzoekcontext');
  const bron = { ander: 1 };
  const verzoek = async actie => {
    const ctx = verzoekcontext.nieuw({ method: 'POST', path: '/x' });
    let stand;
    await verzoekcontext.voer(ctx, async () => {
      const j = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => verzoekcontext.dataVoor(bron) });
      j.noteer({ actor: 'lid', actie });
      stand = [j.aantal(), j.venster(), j.recent(5).map(r => r.actie), j.controleer().heel];
    });
    const w = verzoekcontext.onbevestigdeWijzigingen(ctx).map(x => [x.sleutel, x.basisBestaat, x.basisJson,
      x.sleutel === 'commandJournaal' ? JSON.parse(x.waardeJson).map(r => r.actie) : JSON.parse(x.waardeJson)]);
    verzoekcontext.sluit(ctx); // zonder commit: wat hier niet gemeld is, bestaat niet
    return { stand, w };
  };
  for (const actie of ['mislukt', 'geslaagd']) {
    const { stand, w } = await verzoek(actie);
    assert.deepEqual(stand, [1, 1, [actie], true], actie);
    assert.deepEqual(w, [['commandJournaal', false, null, [actie]], ['commandJournaalTotaal', false, null, 1]], actie + ': beide sleutels zijn een wijziging van het verzoek');
    assert.deepEqual([Object.keys(bron), Object.hasOwn(bron, 'commandJournaal'), Object.hasOwn(bron, 'commandJournaalTotaal')], [['ander'], false, false], actie + ': de bron blijft onaangeroerd');
  }
});

/* Het journaal van een zaak (kern/zaakcommand). Zolang de zaak geen vak heeft,
   is het vak de schil van zaakcommand/vak.js: een Proxy over {} die het vak
   pas bij schrijven maakt. Die schil had geen val defineProperty: het veld
   dat zet() definieert landde op de schil zelf, het vak ontstond niet en
   zet gooide, ook bij een lezing (test/zaakcommand.test.js zakte erop).
   Haar descriptors hadden een prototype: eigen() las er dan een get of set
   van Object.prototype in mee en de motor gooide. */
for (const haak of [null, 'setter', 'veld get', 'veld set', 'getter get', 'getter set'])
  test('de eerste noteer voor een zaak zonder vak maakt het vak door de schil heen' + (haak === 'setter' ? '; een setter commandJournaal ERBIJ op Object.prototype wordt niet geroepen'
    : haak ? '; met een ' + haak + ' ERBIJ op Object.prototype gooit hij niet' : ''), () => {
    const data = {}, nep = [];
    const collectie = { kijk: naam => data[naam] || {}, bak: naam => data[naam] || (data[naam] = {}) };
    const vakVan = require('../server/kern/zaakcommand/vak')(collectie), schil = vakVan('Z1'); // de schil van voor het vak bestaat
    const j = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => vakVan('Z1') });
    let gezet = 0;
    const [vorm, naam] = haak && haak !== 'setter' ? haak.split(' ') : [];
    if (haak === 'setter') Object.defineProperty(Object.prototype, 'commandJournaal', { configurable: true, get() { return nep; }, set() {
      gezet++; Object.defineProperty(this, 'commandJournaal', { __proto__: null, value: nep, writable: true, enumerable: true, configurable: true });
    } });
    // De schil geeft en neemt descriptors zonder prototype: get of set op Object.prototype wordt er niet in gelezen.
    else if (haak) Object.defineProperty(Object.prototype, naam, vorm === 'getter' ? { __proto__: null, configurable: true, get() { return () => nep; } } : { __proto__: null, configurable: true, writable: true, value: () => nep });
    try { j.noteer({ actor: 'lid', actie: 'eerste' }); } finally { delete Object.prototype.commandJournaal; if (naam) delete Object.prototype[naam]; }
    j.noteer({ actor: 'lid', actie: 'tweede' });
    const vak = data.zaakCommand.Z1;
    assert.deepEqual([gezet, nep.length, Object.keys(data.zaakCommand), Object.keys(vak), eigenData(vak, 'commandJournaal'), eigenData(vak, 'commandJournaalTotaal')],
      [0, 0, ['Z1'], ['commandJournaal', 'commandJournaalTotaal'], true, true]);
    assert.deepEqual([vak.commandJournaal.map(r => r.actie), vak.commandJournaalTotaal, j.aantal(), j.venster(), j.controleer().heel], [['eerste', 'tweede'], 2, 2, 2, true]);
    // Een niet-configureerbaar veld op het echte vak komt door de schil als configureerbaar (het doel van de schil heeft het veld niet; anders gooit de motor).
    Object.defineProperty(vak, 'vast', { __proto__: null, value: 7, enumerable: true });
    assert.deepEqual([Object.getOwnPropertyDescriptor(schil, 'vast').value, Object.getOwnPropertyDescriptor(schil, 'vast').configurable], [7, true]);
  });

/* OPEN, EN HIER VASTGELEGD (blokkeren). De verzoekwikkel geeft uit zijn val
   getOwnPropertyDescriptor een descriptor met prototype (db/verzoekwikkel.js
   voor een vak dieper, db/verzoekcontext.js voor de wortel). eigen() leest
   die descriptor: hangt er een get of set ERBIJ op Object.prototype (getter
   of gewoon veld), dan gooit de motor (accessor en value tegelijk) en noteer
   gooit mee, voor er iets geschreven is. Elke andere functie van het journaal
   gooit dan ook: aantal, venster, recent, overObject, herbeleef, controleer,
   rekenVoor (de belofte wordt afgewezen) en wisActor, die dan niets wist. De
   lijst hieronder is die van alle functies van het journaal; komt er een bij,
   dan zakt deze toets tot ze erin staat. Op main 5503f2e8 gooien daar alleen
   controleer en rekenVoor, op de basis 00471984 alleen controleer (probe
   wikkel-alle-lezingen, geen toets). De val een descriptor zonder prototype laten geven
   kostte in een microbank 54 tot 70% op JSON.stringify en Object.keys over
   gewikkelde rijen en is daarom niet gedaan. */
const BLOKKEERT = { aantal: [], venster: [], recent: [5], overObject: ['t', '1'], herbeleef: [], controleer: [], rekenVoor: [], wisActor: ['lid', 'proef'] };
for (const waar of ['de wortel', 'een vak dieper']) for (const haak of ['get', 'set']) for (const vorm of ['getter', 'veld'])
  test('noteer door de verzoekwikkel (' + waar + ') met een ' + vorm + ' ' + haak + ' ERBIJ op Object.prototype gooit en schrijft niets; elke andere functie gooit dan ook, en wisActor wist niets', async () => {
    const verzoekcontext = require('../server/db/verzoekcontext');
    const bron = { zaak: {} }, vakVan = b => (waar === 'de wortel' ? b : b.zaak);
    const eerste = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => vakVan(bron) }).noteer({ actor: 'lid', actie: 'voor', objectType: 't', objectId: '1' });
    const ctx = verzoekcontext.nieuw({ method: 'POST', path: '/x' });
    let fout = null, daarna, functies;
    const lezingen = [], melding = e => e.message.slice(0, 27);
    await verzoekcontext.voer(ctx, async () => {
      const j = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => vakVan(verzoekcontext.dataVoor(bron)) });
      functies = Object.keys(j).filter(k => typeof j[k] === 'function').sort();
      Object.defineProperty(Object.prototype, haak, vorm === 'getter' ? { __proto__: null, configurable: true, get() { return () => 'NEP'; } }
        : { __proto__: null, configurable: true, writable: true, value: () => 'NEP' });
      try {
        try { j.noteer({ actor: 'lid', actie: 'NA' }); } catch (e) { fout = e.message; }
        // Een voor een, met de haak erbij; rekenVoor geeft een belofte, die wachten we hier af.
        for (const naam of Object.keys(BLOKKEERT)) {
          let uit;
          try { uit = j[naam](...BLOKKEERT[naam]); } catch (e) { lezingen.push(naam + ': ' + melding(e)); continue; }
          lezingen.push(naam + ': ' + (uit instanceof Promise ? await uit.then(() => 'gooit niet', melding) : 'gooit niet'));
        }
      } finally { delete Object.prototype[haak]; }
      daarna = [j.aantal(), j.venster(), j.recent(5).map(r => [r.actor, r.actie, r.zegel]), j.controleer().heel];
    });
    assert.deepEqual(functies, [...Object.keys(BLOKKEERT), 'noteer'].sort(), 'de toets loopt elke functie van het journaal na');
    assert.match(String(fout), /Invalid property descriptor/);
    assert.deepEqual(lezingen, Object.keys(BLOKKEERT).map(naam => naam + ': Invalid property descriptor'), 'elke functie blokkeert zolang de haak hangt (open)');
    assert.deepEqual(daarna, [1, 1, [['lid', 'voor', eerste.zegel]], true], 'wisActor heeft in het verzoek niets gewist, noteer niets geschreven');
    assert.deepEqual([vakVan(bron).commandJournaal.length, vakVan(bron).commandJournaalTotaal, vakVan(bron).commandJournaal[0].actor, vakVan(bron).commandJournaal[0].zegel],
      [1, 1, 'lid', eerste.zegel], 'geen regel en geen teller erbij, en de bron is niet gewist');
  });

test('een setter ERBIJ op het vak zelf (een eigen accessor voor de teller) laat noteer gooien zonder regel', () => {
  const { j, vak } = opzet();
  vak.commandJournaal = [];
  let gezet = 0;
  Object.defineProperty(vak, 'commandJournaalTotaal', { configurable: true, enumerable: true, get() { return 7; }, set() { gezet++; } });
  assert.throws(() => j.noteer({ actor: 'lid', actie: 'NA' }), /commandJournaalTotaal staat niet als eigen veld/);
  assert.deepEqual([gezet, vak.commandJournaal.length, j.aantal()], [1, 0, 0]);
});

/* eigen() neemt alleen een eigen value van de descriptor (probe vak-accessor,
   metValue): staat er een eigen accessor commandJournaal op het vak en hangt
   er een getter value ERBIJ op Object.prototype die de laatst gezette waarde
   teruggeeft, dan las eigen() die als de waarde van het veld. noteer meldde
   succes en de regel stond alleen in de lijst van de haak. */
for (const metValue of [false, true])
  test('een eigen accessor commandJournaal op het vak' + (metValue ? ', met een getter value ERBIJ op Object.prototype' : '') + ': noteer gooit en de lijst van de haak blijft leeg', () => {
    const { j, vak } = opzet(), nep = [];
    let laatst, gezet = 0;
    const g = () => nep;
    Object.defineProperty(vak, 'commandJournaal', { configurable: true, enumerable: false, get: g, set(v) { gezet++; laatst = v; } });
    if (metValue) Object.defineProperty(Object.prototype, 'value', { configurable: true, get() { return this.get === g ? laatst : undefined; } });
    let fout = null;
    try { j.noteer({ actor: 'lid', actie: 'echt' }); } catch (e) { fout = e.message; } finally { delete Object.prototype.value; }
    assert.match(String(fout), /commandJournaal staat niet als eigen veld/);
    assert.deepEqual([gezet, nep.length, Object.hasOwn(vak, 'commandJournaalTotaal')], [1, 0, false], 'geen regel bij de haak en geen teller zonder regel');
  });
