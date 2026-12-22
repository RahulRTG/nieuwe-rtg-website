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
  assert.equal(t, 'Factuur voor: Gouden Vos\nOmschrijving: consult\nAantal: 3\nPrijs per stuk: 80,00\nTotaal zonder btw: 240,00');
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
