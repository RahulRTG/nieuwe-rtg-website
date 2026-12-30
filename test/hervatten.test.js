/* Hervatten na lange tijd: wie weg was, begint niet opnieuw en loopt niet vast.

   - vooraan staat de voorkennis van het eerstvolgende doel, niet een berg;
   - het nieuwe doel wacht tot die is opgehaald, en komt daarna vanzelf;
   - er vervalt geen bewijs, en er staat nergens hoe lang iemand weg was;
   - een vernieuwde officiele eis staat erbij zonder het oude bewijs af te keuren;
   - wie een nieuwe fase kiest zonder bewijs eronder, krijgt de onderste steen.
   Draai los: node --test test/hervatten.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakOnderwijs } = require('../server/kern/onderwijs');
const { maakLeerstof, DOELEN, PER_FASE } = require('../server/kern/leerstof');
const { maakDag } = require('../server/kern/leerstof-dag');
const { nieuweUitgave } = require('../server/kern/leerstof-hervat');

const JAREN = '2019-03-01T09:00:00.000Z';
function wereld(fase) {
  const db = { data: {} }, save = () => {};
  const onderwijs = maakOnderwijs({ db, save });
  const leerstof = maakLeerstof({ db, save, onderwijs });
  onderwijs.inschrijf('k', { fase });
  return { db, onderwijs, leerstof, pas: db.data.onderwijs['lid:k'], plan: () => leerstof.leerstofDag('k') };
}
const oud = (w, ids) => { for (const id of ids) w.pas.doelen[id] = { fase: 'po-g4', op: JAREN, laatste: JAREN,
  bewijs: [{ soort: 'oefening', at: JAREN, detail: '5 van 5 goed', door: null }], herhaal: { stap: 2, volgende: '2019-04-01T00:00:00.000Z' } }; };
/* Alles tot en met groep 5 lang geleden behaald. */
const groepTot = (n) => Object.values(DOELEN).filter(d => d.groep != null && d.groep <= n).map(d => d.id);
function haalOp(w, id) {
  assert.equal(w.leerstof.leerstofHerhaalStart('k', { doel: id }).ok, true);
  let r;
  do r = w.leerstof.leerstofOefenAntwoord('k', { antwoord: w.db.data.leerstofSessies['lid:k'].vragen.find((v, i) => i === w.db.data.leerstofSessies['lid:k'].ix).a }); while (!r.klaar);
  return r;
}

test('na jaren staat vooraan wat het volgende doel nodig heeft, en het nieuwe doel wacht', () => {
  const w = wereld('po-g6'); oud(w, groepTot(5));
  const p = w.plan();
  assert.ok(p.stukken.length >= 1 && p.stukken.length <= 5);
  const eerst = p.stukken.filter(x => /nodig voor/.test(x.waarom));
  assert.ok(eerst.length >= 1, 'de voorkennis van het volgende doel staat niet vooraan');
  assert.equal(p.stukken[0], eerst[0]);
  for (const s of p.stukken.filter(x => x.soort === 'verder'))
    for (const v of DOELEN[s.doel].vereist || []) assert.ok(!w.pas.doelen[v], s.doel + ' leunt op iets dat eerst opgehaald moet worden');
  assert.match(p.uitleg, /telt nog/);
  assert.doesNotMatch(JSON.stringify(p), /2019|\d+ (dagen|maanden|jaar)|achterstand|te laat/i, 'het plan zegt hoe lang iemand weg was');
});

test('na het ophalen komt het nieuwe doel vrij, en er is geen bewijs verdwenen', () => {
  const w = wereld('po-g6'); oud(w, groepTot(5));
  const voor = Object.keys(w.pas.doelen).length;
  let rondes = 0;
  while (!w.plan().stukken.some(x => x.soort === 'verder') && rondes++ < 30) {
    const s = w.plan().stukken[0];
    assert.equal(s.soort, 'herhalen');
    assert.equal(haalOp(w, s.doel).gelukt, true);
  }
  assert.ok(w.plan().stukken.some(x => x.soort === 'verder'), 'er komt nooit een nieuw doel vrij');
  assert.equal(Object.keys(w.pas.doelen).length, voor);
  assert.doesNotMatch(w.plan().uitleg, /weer bent/, 'na het eerste ophalen is iemand gewoon bezig');
});

test('wie gewoon bezig is, merkt hier niets van', () => {
  const w = wereld('po-g6'); oud(w, groepTot(5));
  const net = new Date().toISOString();
  for (const r of Object.values(w.pas.doelen)) { r.op = net; r.laatste = net; r.herhaal = { stap: 0, volgende: '2999-01-01T00:00:00.000Z' }; }
  const p = w.plan();
  assert.ok(p.stukken.length >= 1);
  assert.ok(p.stukken.every(x => x.soort === 'verder'));
  assert.doesNotMatch(p.uitleg, /weer bent/);
});

test('een fase zonder bewijs eronder geeft de onderste steen in plaats van niets', () => {
  const D = { a: { id: 'a', naam: 'Onderste', vak: 'rekenen', gen: {}, vereist: [] },
    b: { id: 'b', naam: 'Midden', vak: 'rekenen', gen: {}, vereist: ['a'] }, c: { id: 'c', naam: 'Bovenste', vak: 'rekenen', gen: {}, vereist: ['b'] } };
  const onderwijs = { mijn: () => ({ fase: { id: 'havo', naam: 'Havo' }, doelen: {} }), herhalingen: () => ({ open: [] }) };
  const p = maakDag({ onderwijs, DOELEN: D, PER_GROEP: {}, PER_FASE: { havo: ['c'] } }).dagplan('k');
  assert.deepEqual(p.stukken.map(x => x.doel), ['a']);
  assert.match(p.stukken[0].waarom, /onder Bovenste/);
  // en echt: elke fase met leerdoelen heeft op dag een iets te doen
  for (const f of Object.keys(PER_FASE)) if (PER_FASE[f].some(id => DOELEN[id].gen))
    assert.ok(wereld(f).plan().stukken.length >= 1, f + ' begint met een leeg plan');
});

test('een vernieuwde eis staat erbij; zonder grondslag zeggen we niets', () => {
  const zoek = () => ({ uitgave: 'nieuw' });
  const met = (g) => [{ at: JAREN, grondslag: g }];
  assert.equal(nieuweUitgave(met({ uitgave: 'oud' }), 'x', zoek), 'nieuw');
  assert.equal(nieuweUitgave(met({ uitgave: 'nieuw' }), 'x', zoek), null);
  assert.equal(nieuweUitgave(met({ uitgave: 'oud', ook: [{ uitgave: 'nieuw' }] }), 'x', zoek), null);
  assert.equal(nieuweUitgave([{ at: JAREN }], 'x', zoek), null);
  assert.equal(nieuweUitgave(met({ uitgave: 'oud' }), 'x', () => null), null);

  // door de machine heen: rekenen getoetst tegen de reeks van 2006, nu geldt die van 2026
  const w = wereld('po-g6'); oud(w, groepTot(5));
  const id = w.plan().stukken.map(x => x.doel).find(d => require('../server/kern/leerstof-officieel').eisGrondslag([d]));
  assert.ok(id, 'geen van de voorgestelde doelen heeft een officiele eis');
  w.pas.doelen[id].bewijs.push({ soort: 'toets', at: JAREN, door: 'school', grondslag: { uitgave: 'een-eerdere-uitgave', eisen: ['1'] } });
  const s = w.plan().stukken.find(x => x.doel === id);
  assert.match(s.waarom, /vernieuwd.*blijft staan/);
});
