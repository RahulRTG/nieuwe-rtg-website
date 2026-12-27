/* Het factuurplan (server/kern/facturatie/plan.js, MARKETING.md par. 6.6a):
   gewone taal wordt vier leesbare regels, en precies die regels worden na
   goedkeuren geboekt. Wat niet te lezen is, wordt geweigerd, niet geraden.
   Draai: node --test test/facturatie-plan.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../server/kern/facturatie/plan');

test('1. een opdracht wordt een plan; zonder bedrag of koper niet', () => {
  assert.deepEqual(P.uitOpdracht('maak een factuur voor Gouden Vos, 3 uur consult a 80 euro'),
    { ok: true, plan: { koper: 'Gouden Vos', omschrijving: 'consult', aantal: 3, stuk: 80 } });
  assert.deepEqual(P.uitOpdracht('Stuur een factuur voor Stille Reiger, ontwerp € 1250,50').plan,
    { koper: 'Stille Reiger', omschrijving: 'ontwerp', aantal: 1, stuk: 1250.5 });
  assert.match(P.uitOpdracht('maak een factuur voor Gouden Vos, consult').error, /bedrag/);
  assert.match(P.uitOpdracht('maak een factuur, consult a 80 euro').error, /Voor wie/);
  assert.equal(P.isMaak('Schrijf een rekening'), true);
  assert.equal(P.isMaak('hoeveel heb ik gefactureerd?'), false);
});

test('2. heen en terug: de tekst op de balie geeft hetzelfde plan, ook na een aanpassing', () => {
  const plan = { koper: 'Gouden Vos', omschrijving: 'consult', aantal: 3, stuk: 80 };
  const t = P.tekst(plan);
  assert.equal(t, 'Factuur voor: Gouden Vos\nOmschrijving: consult\nAantal: 3\nPrijs per stuk inclusief btw: 80,00\nTotaal inclusief btw: 240,00');
  assert.deepEqual(P.uitTekst(t), { ok: true, plan });
  assert.deepEqual(P.uitTekst(t.replace('Aantal: 3', 'Aantal: 4').replace('80,00', '€ 75,50')).plan, { ...plan, aantal: 4, stuk: 75.5 });
});

test('3. wat niet te lezen is, wordt geweigerd', () => {
  const t = P.tekst({ koper: 'Gouden Vos', omschrijving: 'consult', aantal: 3, stuk: 80 });
  assert.match(P.uitTekst(t.replace('Factuur voor: Gouden Vos\n', '')).error, /Factuur voor/);
  assert.match(P.uitTekst(t.replace('Aantal: 3', 'Aantal: drie')).error, /aantal/);
  assert.match(P.uitTekst(t.replace('Aantal: 3', 'Aantal: 2.5')).error, /aantal/);
  assert.match(P.uitTekst(t.replace('80,00', 'gratis')).error, /prijs/);
  assert.match(P.uitTekst(t.replace('80,00', '-5')).error, /prijs/);
  assert.match(P.uitTekst('').error, /niets geboekt/);
});

test('4. een bedrag wordt gelezen zoals een mens het schrijft, en niet geraden', () => {
  const stuk = (zin) => { const r = P.uitOpdracht('maak een factuur voor Gouden Vos, 2 uur consult ' + zin); return r.plan ? r.plan.stuk : r.error; };
  assert.equal(stuk('a 1.200 euro'), 1200, 'een punt met drie cijfers is een duizendtal');
  assert.equal(stuk('a 12.500 euro'), 12500);
  assert.equal(stuk('a 1.200,50 euro'), 1200.5);
  assert.equal(stuk('€ 1200'), 1200);
  for (const zin of ['a 1 200 euro', 'a 1,200 euro', 'a 1 250,50 euro', '€ 1 200']) assert.match(String(stuk(zin)), /Ik lees geen bedrag/, zin);
  /* en op de kaart, waar de manager het bedrag zelf aanpast */
  const kaart = (v) => P.uitTekst('Factuur voor: A\nOmschrijving: b\nAantal: 1\nPrijs per stuk inclusief btw: ' + v);
  assert.equal(kaart('1.200').plan.stuk, 1200);
  assert.equal(kaart('€ 1.200,50').plan.stuk, 1200.5);
  assert.match(kaart('1,200').error, /niet te lezen/);
});

test('5. de prijs is inclusief btw; wie over een prijs zonder btw praat, hoort dat', () => {
  const op = (zin) => P.uitOpdracht('maak een factuur voor Gouden Vos, consult a 80 euro' + zin);
  for (const zin of [' ex btw', ' excl. btw', ' exclusief btw', ' + btw', ' plus btw', ' zonder btw']) {
    assert.match(String(op(zin).error), /inclusief btw/, zin);
  }
  assert.deepEqual(op(' inclusief btw').plan, { koper: 'Gouden Vos', omschrijving: 'consult', aantal: 1, stuk: 80 });
  /* Een voorstel van voor 22 december zei "Totaal zonder btw" en werd inclusief geboekt. */
  const oud = 'Factuur voor: A\nOmschrijving: b\nAantal: 3\nPrijs per stuk: 80,00\nTotaal zonder btw: 240,00';
  assert.match(P.uitTekst(oud).error, /"Totaal zonder btw: 240,00".*inclusief btw.*niets geboekt/);
  assert.deepEqual(P.uitTekst(oud.replace('\nTotaal zonder btw: 240,00', '')).plan, { koper: 'A', omschrijving: 'b', aantal: 3, stuk: 80 });
});

test('6. wat op de kaart staat is wat er geboekt wordt, tot op de cent', () => {
  const facturen = [];
  const { boek } = require('../server/kern/facturatie').maakFacturatie({ db: { data: { facturen, suppliers: [{ code: 'Z', name: 'Zaak', type: 'wellness' }] } }, save() {}, crypto: require('node:crypto'),
    findSupplier: () => ({ code: 'Z', name: 'Zaak', type: 'wellness' }), schoon: (v, n) => String(v || '').slice(0, n) });
  for (const [aantal, stuk] of [[3, 80], [7, 33.33], [1, 1250.5]]) {
    const kaart = P.tekst({ koper: 'Gouden Vos', omschrijving: 'consult', aantal, stuk });
    const plan = P.uitTekst(kaart).plan;
    const f = boek({ soort: 'dienst', verkoperCode: 'Z', koper: { naam: plan.koper }, regels: [{ omschrijving: plan.omschrijving, aantal: plan.aantal, stuk: plan.stuk }], methode: 'factuur' }).factuur;
    assert.match(kaart, new RegExp('Totaal inclusief btw: ' + f.totaal.toFixed(2).replace('.', ',') + '$'));
    assert.ok(f.btwBedrag > 0 && f.subtotaal < f.totaal, 'de btw zit erin en komt er niet bij');
    assert.equal(f.betaald, false, 'op factuur is nog niet betaald');
    assert.match(String(f.vervaldatum), /^\d{4}-\d{2}-\d{2}$/);
  }
});
