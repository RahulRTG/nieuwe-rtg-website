'use strict';
// Expliciete toestemming voor de synthetische bron; bestaande HTTP-controles blijven gelden.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/fluister');

function omgeving() {
  // De synthetische bron is direct actueel; de echte PG-proef gebruikt gedeelde herlezing.
  const db = { async verversVerzoekCollectie() {}, data: { suppliers: [] }, writable: true };
  const modellen = [];
  let zorgLezingen = 0;
  const k = maak({ db, save() {}, schoon: (v, n) => String(v || '').slice(0, n),
    zorgVoor() { zorgLezingen++; return { allergenen: ['SYNTHETISCH-ZORGGEHEIM'] }; },
    anthropic: { messages: { async create(p) { modellen.push(structuredClone(p)); return { content: [{ text: 'Synthetisch modelantwoord.' }] }; } } },
    acties: {} });
  const zeg = q => metBroncontrole(() => true, () => k.fluisterZeg('user-17', 'Testlid', q, { key: 'user-17', tier: 'rtg' }));
  return { db, k, modellen, zeg, zorgLezingen: () => zorgLezingen };
}

test('dagplan leest geen gezondheidsprofiel en bewaart geen medische context', async () => {
  const x = omgeving();
  const r = await x.zeg('plan mijn dag');
  assert.equal(r.ok, true);
  assert.equal(x.zorgLezingen(), 0);
  assert.doesNotMatch(JSON.stringify({ r, geheugen: x.db.data.fluister }), /SYNTHETISCH-ZORGGEHEIM|reizen overal automatisch mee/);
  assert.equal(x.modellen.length, 0, 'dagplan blijft een bestaande regelhandeling');
});

test('volgende echte modelprojectie ontvangt geen gezondheid uit het dagplan', async t => {
  const oud = process.env.RTG_AI_UIT;
  process.env.RTG_AI_UIT = '0';
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  t.mock.method(require('../server/db'), 'ordersVanKlant', () => []);
  const x = omgeving();
  await x.zeg('plan mijn dag');
  const r = await x.zeg('Vertel iets over de kleuren van de zee');
  assert.equal(r.viaModel, true);
  assert.equal(x.modellen.length, 1, 'aanroep werkelijk onderschept; geen externe aanbieder');
  assert.ok(x.modellen[0].messages.some(m => m.content === 'plan mijn dag'));
  assert.doesNotMatch(JSON.stringify(x.modellen[0]), /SYNTHETISCH-ZORGGEHEIM/);
});

test('dagplan behoudt bestaande aanbodregels zonder medische bron nodig te hebben', async () => {
  const x = omgeving();
  x.db.data.suppliers.push({ type: 'restaurant', name: 'Synthetisch Restaurant', menu: [{ name: 'Dagmenu', price: 12 }] });
  const r = await x.zeg('plan mijn dag');
  assert.match(r.antwoord, /13:00 lunch bij Synthetisch Restaurant/);
  assert.match(r.antwoord, /20:00 diner bij Synthetisch Restaurant/);
  assert.equal(x.zorgLezingen(), 0);
});
