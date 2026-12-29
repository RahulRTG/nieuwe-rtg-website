'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const functies = require('../server/functies');
const maak = require('../server/kern/incidentcontrole');
function wereld() {
  const db = { data: { techniek: { functies: { charter: { aan:true }, tickets: { aan:false } } } } };
  return { db, c:maak({ db, save() {}, functies }) };
}
test('T03: herstel weigert gewijzigde geraakte schakelaar zonder gedeeltelijk herstel', () => {
  const { db, c } = wereld();
  c.beperk({ ids:['charter', 'tickets'], reden:'Fictieve gerichte beperking' }, { id:1 });
  db.data.techniek.functies.tickets.perLand = { NL:false };
  const voor = structuredClone(db.data);
  assert.throws(() => c.herstel('Fictieve herstelcontrole voltooid', { id:1 }), e => e.status === 409);
  assert.deepEqual(db.data, voor);
});
test('T03: herhaalde beperking mag een conflict niet opnieuw als eigen stand vastleggen', () => {
  const { db, c } = wereld();
  c.beperk({ id:'charter', reden:'Fictieve gerichte beperking' }, { id:1 });
  db.data.techniek.functies.charter.perLand = { NL:false };
  assert.throws(() => c.beperk({ id:'charter', reden:'Fictieve herhaalde beperking' }, { id:1 }), e => e.status === 409);
  assert.throws(() => c.herstel('Fictieve herstelcontrole voltooid', { id:1 }), e => e.status === 409);
});
test('T03: gewijzigde onderhoudszekering blokkeert herstel na herstart', () => {
  const { db, c } = wereld();
  c.isoleer('Fictieve isolatie voor test', { id:1 });
  db.data.techniek.zekeringen.onderhoud.reden = 'Nieuwe handmatige beperking';
  const herstart = maak({ db:JSON.parse(JSON.stringify(db)), save() {}, functies });
  assert.throws(() => herstart.herstel('Fictieve herstelcontrole voltooid', { id:1 }), e => e.status === 409);
});
test('T21: oud actief dossier zonder verwachte stand wordt niet blind teruggezet', () => {
  const { db, c } = wereld();
  c.beperk({ id:'charter', reden:'Fictieve gerichte beperking' }, { id:1 });
  delete db.data.techniek.incidentcontrole.actief.herstel.functies.charter.verwacht;
  assert.throws(() => c.herstel('Fictieve herstelcontrole voltooid', { id:1 }), e => e.status === 409);
});
test('T03: onaangeraakte wijzigingen blijven behouden en normaal herstel blijft werken', () => {
  const { db, c } = wereld();
  c.beperk({ id:'charter', reden:'Fictieve gerichte beperking' }, { id:1 });
  db.data.techniek.functies.tickets.perLand = { NL:false };
  c.herstel('Fictieve herstelcontrole voltooid', { id:1 });
  assert.deepEqual(db.data.techniek.functies.charter, { aan:true });
  assert.deepEqual(db.data.techniek.functies.tickets, { aan:false, perLand:{ NL:false } });
});
test('T03: hercontrole na ontsluitpoort voorkomt overschrijven van een late wijziging', () => {
  const { db, c } = wereld();
  c.beperk({ id:'charter', reden:'Fictieve gerichte beperking' }, { id:1 });
  const herstart = maak({ db, save() {}, functies, ontsluitpoort() {
    db.data.techniek.functies.charter.perLand = { NL:false };
    return { toegestaan:true };
  } });
  assert.throws(() => herstart.herstel('Fictieve herstelcontrole voltooid', { id:1 }), e => e.status === 409);
  assert.equal(db.data.techniek.functies.charter.perLand.NL, false);
});

test('een bestaand conflict verbruikt geen ontsluitceremonie en herhaling verandert niets', () => {
  const { db, c } = wereld();
  c.beperk({ id:'charter', reden:'Fictieve gerichte beperking' }, { id:1 });
  delete db.data.techniek.functies.charter;
  let aanvragen = 0;
  const controle = maak({ db, save() { assert.fail('weigering slaat niets op'); }, functies,
    ontsluitpoort() { aanvragen++; } });
  const voor = structuredClone(db.data);
  for (let poging = 0; poging < 2; poging++) {
    assert.throws(() => controle.herstel('Fictieve herstelcontrole voltooid', { id:1 }, 'ceremonie'),
      e => e.status === 409);
    assert.deepEqual(db.data, voor);
  }
  assert.equal(aanvragen, 0);
});

test('oude actieve dossiers missen bewijs: herstel en uitbreiding weigeren zonder herschrijven', () => {
  for (const vorm of ['functie', 'onderhoud', 'herstel', 'functies', 'lijst', 'lege-regel', 'zekering']) {
    const { db, c } = wereld();
    c.isoleer('Fictieve isolatie voor test', { id:1 });
    const actief = db.data.techniek.incidentcontrole.actief;
    if (vorm === 'functie') delete actief.herstel.functies.charter.verwacht;
    if (vorm === 'onderhoud') delete actief.herstel.onderhoud.verwacht;
    if (vorm === 'herstel') delete actief.herstel;
    if (vorm === 'functies') delete actief.herstel.functies;
    if (vorm === 'lijst') actief.herstel.functies = [];
    if (vorm === 'lege-regel') actief.herstel.functies.charter = null;
    if (vorm === 'zekering') delete actief.herstel.onderhoud;
    let aanvragen = 0;
    const herstartDb = structuredClone(db);
    const herstart = maak({ db:herstartDb, save() { assert.fail('geen opslag bij weigering'); }, functies,
      ontsluitpoort() { aanvragen++; } });
    const voor = structuredClone(herstartDb.data);
    for (const handeling of [
      () => herstart.herstel('Beoordeling van een oud incident', { id:1 }, 'ceremonie'),
      () => herstart.beperk({ id:'charter', reden:'Herhaalde beperking oud incident' }, { id:1 }),
      () => herstart.isoleer('Herhaalde isolatie oud incident', { id:1 })
    ]) {
      assert.throws(handeling, e => e.status === 409, vorm);
      assert.deepEqual(herstartDb.data, voor, vorm);
    }
    assert.equal(aanvragen, 0, vorm);
  }
});

test('een gewijzigd incident tijdens autorisatie valt niet onder de eerdere beoordeling', () => {
  for (const wijzig of [
    t => { t.incidentcontrole.actief.id = 'later-incident'; },
    t => { t.incidentcontrole.actief.herstel.functies.charter.waarde.aan = false; },
    t => { t.incidentcontrole.revisie++; },
    t => { t.incidentcontrole.modus = 'isolatie'; },
    t => { t.incidentcontrole.actief = null; },
    t => { t.incidentcontrole = structuredClone(t.incidentcontrole); }
  ]) {
    const { db, c } = wereld();
    c.beperk({ id:'charter', reden:'Fictieve gerichte beperking' }, { id:1 });
    let na;
    const controle = maak({ db, save() { assert.fail('gewijzigd incident niet opslaan'); }, functies,
      ontsluitpoort() { wijzig(db.data.techniek); na = structuredClone(db.data); } });
    assert.throws(() => controle.herstel('Fictieve herstelcontrole voltooid', { id:1 }, 'ceremonie'),
      e => e.status === 409);
    assert.deepEqual(db.data, na);
  }
});

test('het vervangen van de techniekbron tijdens autorisatie herstelt geen losgekoppelde kopie', () => {
  const { db, c } = wereld();
  c.beperk({ id:'charter', reden:'Fictieve gerichte beperking' }, { id:1 });
  const oud = structuredClone(db.data);
  const controle = maak({ db, save() { assert.fail('vervangen bron niet opslaan'); }, functies,
    ontsluitpoort() { db.data.techniek = structuredClone(db.data.techniek); } });
  assert.throws(() => controle.herstel('Fictieve herstelcontrole voltooid', { id:1 }, 'ceremonie'),
    e => e.status === 409);
  assert.deepEqual(db.data, oud);
});

test('herhaalde eigen beperking behoudt de oorspronkelijke stand voor eenmalig herstel', () => {
  const { db, c } = wereld();
  const voor = structuredClone(db.data.techniek.functies);
  const invoer = { id:'charter', reden:'Fictieve herhaalde beperking' };
  c.beperk(invoer, { id:1 });
  const incident = db.data.techniek.incidentcontrole.actief.id;
  c.beperk(invoer, { id:1 });
  assert.equal(db.data.techniek.incidentcontrole.actief.id, incident);
  c.herstel('Fictieve herstelcontrole voltooid', { id:1 });
  assert.deepEqual(db.data.techniek.functies, voor);
  assert.equal(c.status().auditAantal, 3);
});

function metCeremonie() {
  const { db, c } = wereld();
  c.beperk({ id:'charter', reden:'Fictieve gerichte beperking' }, { id:1 });
  const isolatie = require('../server/kern/isolatie')({ db, save() {}, functies,
    huisStand:() => db.data.techniek.incidentcontrole.modus });
  const v = isolatie.vraagHuisOntsluiting({ van:'beperkt', naar:'normaal', door:'user-1',
    reden:'Beoordeeld herstel van de bron', tweedeMens:false, passkeyMogelijk:false });
  for (const soort of v.vereisten.filter(s => s !== 'reden'))
    isolatie.ontsluiting.stap(v.id, { soort, door:'user-1' });
  return { db, isolatie, id:v.id,
    c:maak({ db, save() {}, functies, ontsluitpoort:isolatie.huisCeremoniePoort }) };
}

test('ingetrokken ontsluitceremonie laat het incident en de schakelaars intact', () => {
  const { db, c, isolatie, id } = metCeremonie();
  isolatie.ontsluiting.afbreken(id, { door:'user-1', reden:'Hersteltoestemming ingetrokken' });
  const voor = structuredClone(db.data);
  assert.throws(() => c.herstel('Fictieve herstelcontrole voltooid', { id:1 }, id),
    e => e.status === 409 && /afgebroken/.test(e.message));
  assert.deepEqual(db.data, voor);
});

test('bevoegd herstel werkt eenmalig en een gebruikt bewijs herstelt geen nieuw incident', () => {
  const { db, c, isolatie, id } = metCeremonie();
  c.herstel('Fictieve herstelcontrole voltooid', { id:1 }, id);
  assert.equal(isolatie.ontsluiting.vind(id).status, 'voltooid');
  assert.deepEqual(db.data.techniek.functies.charter, { aan:true });
  const gesloten = structuredClone(db.data);
  assert.throws(() => c.herstel('Herhaald herstel na verloren antwoord', { id:1 }, id),
    e => e.status === 409);
  assert.deepEqual(db.data, gesloten);
  c.beperk({ id:'charter', reden:'Een nieuw afzonderlijk incident' }, { id:1 });
  const nieuw = structuredClone(db.data);
  assert.throws(() => c.herstel('Oud bewijs voor een nieuw incident', { id:1 }, id),
    e => e.status === 409 && /voltooid/.test(e.message));
  assert.deepEqual(db.data, nieuw);
});
