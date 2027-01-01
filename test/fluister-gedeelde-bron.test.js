'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { bindGedeeld } = require('../server/kern/fluister/gesprekscontext');
const profiel = () => ({ weetjes: [{ tekst: 'PRIVE' }], gesprek: [{ u: 'vraag', a: 'antwoord' }], focus: { reizen: 2 }, wisOntvangst: 'eerste' });
for (const veld of ['weetjes', 'gesprek', 'focus', 'wisOntvangst', 'profiel']) {
  test('gedeelde geheugenwijziging sluit blijvend: ' + veld, async () => {
    let huidig = profiel(), lezingen = 0;
    const oud = structuredClone(huidig);
    const c = bindGedeeld({ lees: () => huidig, ververs: async () => { lezingen++; } });
    assert.equal(await c.actueel(), true);
    if (veld === 'profiel') huidig = undefined;
    else huidig[veld] = veld === 'wisOntvangst' ? 'gewist' : veld === 'focus' ? {} : [];
    assert.equal(await c.actueel(), false);
    huidig = oud;
    assert.equal(await c.actueel(), false, 'oude inhoud heropent de aanroep niet');
    assert.equal(lezingen, 2);
  });
}
for (const fout of ['ontbreekt', 'storing']) test('onzekere gedeelde bron weigert: ' + fout, async () => {
  let herstel = false;
  const c = bindGedeeld({ lees: profiel, ...(fout === 'ontbreekt' ? {} : { ververs: async () => { if (!herstel) throw Error('offline'); } }) });
  assert.equal(await c.actueel(), false); herstel = true;
  assert.equal(await c.actueel(), false);
});
test('andere profielvelden en nieuwe identieke objecten zijn geen geheugenintrekking', async () => {
  let huidig = profiel();
  const c = bindGedeeld({ lees: () => huidig, ververs: async () => {} });
  huidig = { ...structuredClone(huidig), wacht: { opdracht: 'handmatig' }, spar: ['eigen idee'] };
  assert.equal(await c.actueel(), true);
});
test('nieuw leeg profiel mag binnen dezelfde beurt worden aangemaakt', async () => {
  let huidig;
  const c = bindGedeeld({ lees: () => huidig, ververs: async () => {} });
  huidig = { weetjes: [], gesprek: [], focus: {}, at: 'nu' };
  assert.equal(await c.actueel(), true);
});
test('verwijdering van een bestaand leeg profiel blijft een bronwijziging', async () => {
  let huidig = { weetjes: [], gesprek: [], focus: {} };
  const c = bindGedeeld({ lees: () => huidig, ververs: async () => {} });
  huidig = undefined;
  assert.equal(await c.actueel(), false);
});
