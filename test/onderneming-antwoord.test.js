/* Rahul over de onderneming en het personeelsbudget: alleen gemeten cijfers, alleen op een
   vraag, en alleen voor wie de onderneming heeft. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { ondernemingAntwoord, onderwerpVan } = require('../server/kern/onderneming/antwoord');
const maakBudget = require('../server/kern/onderneming/personeelsbudget');

const beeld = (o) => Object.assign({ naam: 'Mijn restaurant',
  cijfers: [{ id: 'omzet', gemeten: true, waarde: 64820, vorige: { waarde: 59797, procent: 8.4 } }],
  debiteuren: { aantal: 7, bedrag: 8440, vervallenAantal: 1, vervallenBedrag: 1250.5, posten: [{ nummer: '2026-081', totaal: 1250.5, dagenOver: 12 }, { nummer: '2026-099', totaal: 9, dagenOver: -2 }] },
  ploeg: { gemeten: true, team: 14, ingepland: 12, open: 2 },
  personeelsbudget: { gemeten: true, budget: 25000, gebruikt: 21480, procent: 85.9, over: 3520, grondslag: 'Berekend.' },
  voorraad: { laag: 3, delen: [{ laag: 3, laagRijen: [{ naam: 'Zalm' }, { naam: 'Rijst' }, { naam: 'Nori' }] }] } }, o);
const zeg = (q, b = beeld()) => ondernemingAntwoord(q, () => b);

test('de stand noemt elk gemeten cijfer, in gewone taal', () => {
  assert.equal(zeg('Hoe staat mijn bedrijf ervoor?'), 'Mijn restaurant. Uw omzet deze maand is € 64.820, 8,4% hoger dan in dezelfde dagen van vorige maand (€ 59.797). ' +
    'Er staan 7 facturen open, samen € 8.440; 1 is te laat, samen € 1.250,50. ' +
    'Van uw personeelsbudget van € 25.000 is € 21.480 gebruikt, 85,9%. ' +
    'Vandaag zijn 12 van 14 medewerkers ingepland; 2 diensten staan open door afwezigheid. ' +
    '3 producten zitten onder het bestelpunt, waaronder Zalm, Rijst, Nori.');
});

test('een vraag naar een onderwerp krijgt dat onderwerp, met wat te laat is', () => {
  const a = zeg('Laat me de verlopen facturen zien');
  assert.match(a, /2026-081, € 1\.250,50, 12 dagen/);
  assert.doesNotMatch(a, /omzet|2026-099/);
  assert.match(zeg('Hoeveel van mijn personeelsbudget is op?', beeld({ personeelsbudget: { gemeten: true, budget: 20000, gebruikt: 21480, procent: 107.4, over: -1480, grondslag: 'Berekend.' } })), /€ 1\.480 te veel/);
});

test('wat niet gemeten is wordt geen getal; gevraagd zegt hij waarom', () => {
  const leeg = beeld({ debiteuren: null, voorraad: null, ploeg: { gemeten: false, reden: 'Voor vandaag is geen rooster vastgesteld.' },
    personeelsbudget: { gemeten: false, budget: null, reden: 'Deze maand zijn nog geen uren geklokt.' } });
  assert.doesNotMatch(zeg('Hoe staat mijn zaak ervoor?', leeg), /rooster|geklokt|voorraad/);
  assert.match(zeg('Hoe is de bezetting?', leeg), /geen rooster vastgesteld/);
  assert.match(zeg('Wat zijn mijn loonkosten?', leeg), /geen uren geklokt/);
});

test('een opdracht, een andere vraag of een lid zonder onderneming krijgt dit antwoord niet', () => {
  for (const q of ['Maak een factuur voor mijn bedrijf', 'Hoe maak ik een factuur voor mijn bedrijf?', 'Hoe kan ik mijn bedrijf verkopen?',
    'Zet mijn omzet op nul', 'Hoe is het weer?', 'Wat is mijn saldo?', 'Hoe is mijn rooster?']) assert.equal(onderwerpVan(q), null, q);
  let gelezen = 0;
  ondernemingAntwoord('Wat is mijn saldo?', () => { gelezen++; return beeld(); });
  assert.equal(gelezen, 0, 'zonder aanleiding wordt er niets opgehaald');
  assert.equal(ondernemingAntwoord('Welke openstaande facturen zijn er?', () => null), null);
  assert.match(ondernemingAntwoord('Hoe staat mijn bedrijf ervoor?', () => null), /nog geen onderneming/);
});

test('het budget is een eigen keuze; gebruikt komt uit de klokuren', () => {
  let bewaard = 0; const o = {};
  const kosten = { uren: 100, uurloon: 16, uurloonGezet: false, totaal: 2000 };
  const m = maakBudget({ save: () => bewaard++, zaakVan: () => ({ code: 'Z' }), personeelskosten: () => kosten });
  assert.equal(m.personeelsbudget(o).procent, null);
  for (const fout of ['', null, 'veel', -1, true, 1e12]) assert.equal(m.personeelsbudgetZet(o, fout).status, 400);
  assert.equal(bewaard, 0);
  assert.ok(m.personeelsbudgetZet(o, 2500).ok);
  const p = m.personeelsbudget(o);
  assert.deepEqual([p.gebruikt, p.procent, p.over], [2000, 80, 500]);
  assert.match(p.grondslag, /voorbeeld van Magnaat Test/);
  kosten.uurloon = null;
  const zonder = m.personeelsbudget(o);
  assert.equal(zonder.gemeten, false); assert.equal(zonder.gebruikt, undefined, 'geen verzonnen of nul-bedrag');
  assert.match(zonder.reden, /nog geen uurloon.*100 uren/);
  kosten.uurloon = 16;
  kosten.uren = 0;
  assert.deepEqual(m.personeelsbudget(o), { gemeten: false, budget: 2500, reden: 'Deze maand zijn nog geen uren geklokt.' });
  m.personeelsbudgetZet(o, 0);
  assert.equal(o.personeelsbudget, undefined);
  assert.equal(maakBudget({ save() {}, zaakVan: () => null }).personeelsbudget(o), null);
});
