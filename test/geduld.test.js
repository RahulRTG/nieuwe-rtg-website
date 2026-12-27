/* GEDULD BIJ EEN OPSLAG DIE EVEN DICHT IS (kern/mobiliteit/geduld.js). Wat hier bewezen wordt:
   - is de opslag even dicht, dan doet dezelfde stap het daarna alsnog, met dezelfde vraag;
   - elke andere fout komt meteen door, en een antwoord dat nee zegt ook;
   - blijft hij weg, dan wacht alles bij elkaar drie seconden, en daarna niemand meer;
   - een volgende storing krijgt weer geduld, ook als de vorige nooit goed eindigde;
   - lukt er een stap, dan is de storing voorbij: tien korte storingen vlak na elkaar zijn
     er tien, en niet een lange.
   De klok is hier van de proef. Op een echte database: test/reis-tegelijk.pg.test.js.
   Draai los: node --test test/geduld.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const PAD = require.resolve('../server/kern/mobiliteit/geduld');
const dicht = () => Object.assign(new Error('de opslag is dicht'), { code: 'PG_ONGEZOND' });

/* Een verse kern op een klok die alleen verder gaat als er gewacht wordt. */
function wereld(t) {
  let nu = 5000; t.mock.method(performance, 'now', () => nu);
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { nu += ms; queueMicrotask(fn); });
  delete require.cache[PAD]; const geduldig = require(PAD);
  /* Een stap die zo vaak dicht is, en onthoudt wat hem werd gevraagd. */
  const stap = (keer, uit = 'klaar') => { const vragen = []; return { vragen, doe: geduldig(async (...wat) => { vragen.push(wat); if (keer-- > 0) throw dicht(); if (uit instanceof Error) throw uit; return uit; }) }; };
  return { geduldig, stap, tijd: () => nu, vooruit: ms => { nu += ms; } };
}

test('even dicht: dezelfde stap doet het daarna alsnog, met dezelfde vraag', async t => {
  const w = wereld(t), s = w.stap(2), begin = w.tijd(); assert.equal(await s.doe('a', { b: 1 }), 'klaar');
  assert.deepEqual([s.vragen, w.tijd() - begin], [Array(3).fill(['a', { b: 1 }]), 200]);
});

test('elke andere fout komt meteen door, en een antwoord dat nee zegt ook', async t => {
  const w = wereld(t), begin = w.tijd(), nee = { status: 503, error: 'nee' }, n = w.stap(0, nee); assert.equal(await n.doe(), nee); assert.equal(n.vragen.length, 1);
  for (const fout of [new Error('iets anders'), Object.assign(new Error('botst'), { code: 'PG_REQUEST_CONFLICT' })]) { const s = w.stap(0, fout); await assert.rejects(s.doe(), e => e === fout); assert.equal(s.vragen.length, 1); }
  await assert.rejects(w.geduldig(async () => { throw undefined; })(), e => e === undefined); assert.equal(w.tijd(), begin, 'en er is niet gewacht');
});

test('blijft hij weg, dan wacht alles bij elkaar drie seconden; daarna wacht niemand meer', async t => {
  const w = wereld(t), begin = w.tijd(), s = w.stap(999); await assert.rejects(s.doe(), { code: 'PG_ONGEZOND' }); assert.equal(w.tijd() - begin, 3000);
  const later = w.tijd(); for (let i = 0; i < 5; i++) { const n = w.stap(999); await assert.rejects(n.doe(), { code: 'PG_ONGEZOND' }); assert.equal(n.vragen.length, 1, 'elke volgende stap geeft meteen de fout'); }
  assert.equal(w.tijd(), later);
});

test('een volgende storing krijgt weer geduld, en twee stappen om elkaar heen wachten niet dubbel', async t => {
  const w = wereld(t); await assert.rejects(w.stap(999).doe()); w.vooruit(1001);
  assert.equal(await w.stap(3).doe(), 'klaar', 'de vorige storing eindigde nooit, en toch is er weer geduld'); w.vooruit(1001);
  const begin = w.tijd(), binnen = w.stap(999); await assert.rejects(w.geduldig(binnen.doe)(), { code: 'PG_ONGEZOND' }); assert.equal(w.tijd() - begin, 3000);
});

test('tien korte storingen vlak na elkaar worden allemaal uitgewacht, want ertussen lukte er een stap', async t => {
  const w = wereld(t), begin = w.tijd(); for (let i = 0; i < 10; i++) { assert.equal(await w.stap(4).doe(), 'klaar', 'storing ' + (i + 1)); w.vooruit(200); }
  assert.equal(w.tijd() - begin, 10 * (400 + 200));
});
