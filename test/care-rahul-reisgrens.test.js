'use strict';
// Expliciete toestemming voor de synthetische bron; bestaande HTTP-controles blijven gelden.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/fluister');

function omgeving(t, storing = false) {
  const oud = process.env.RTG_AI_UIT;
  process.env.RTG_AI_UIT = '0';
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  t.mock.method(require('../server/db'), 'ordersVanKlant', () => []);
  // De synthetische bron is direct actueel; de echte PG-proef gebruikt gedeelde herlezing.
  const db = { async verversVerzoekCollectie() {}, data: { suppliers: [{ code: 'TEST', type: 'restaurant', name: 'Testzaak' }] },
    writable: true, capsVan: () => [] };
  const modellen = [], reserveringen = [];
  let zorgLezingen = 0;
  const k = maak({ db, save() {}, schoon: (v, n) => String(v || '').slice(0, n), acties: {},
    zorgVoor() { zorgLezingen++; if (storing) throw new Error('Synthetische bronstoring'); return { allergenen: ['SYNTHETISCH-GEHEIM'] }; },
    reserveerTafel(sess, naam, body) { reserveringen.push({ sess, naam, body }); return { reservering: { id: 'TEST-1' } }; },
    anthropic: { messages: { async create(p) { modellen.push(structuredClone(p)); return { content: [{ text: 'Synthetisch modelantwoord.' }] }; } } } });
  const zeg = q => metBroncontrole(() => true, () => k.fluisterZeg('user-17', 'Testlid', q, { key: 'user-17', tier: 'rtg' }));
  return { db, zeg, modellen, reserveringen, zorgLezingen: () => zorgLezingen };
}
const gezondheid = /allergenen|SYNTHETISCH-GEHEIM|reizen overal automatisch mee/i;
const routes = [
  { naam: 'reistips', async voer(x) { return x.zeg('wat heb ik nodig'); }, aantal: 0, verwacht: /Wat ik voor u zou klaarzetten/ },
  { naam: 'bevestigd reisvoorstel', async voer(x) {
    const voorstel = await x.zeg('plan mijn weekend');
    assert.equal(voorstel.voorstel, true);
    assert.equal(x.reserveringen.length, 0, 'geen uitvoering voor vrijwillige bevestiging');
    return x.zeg('ja');
  }, aantal: 1, verwacht: /diner bij Testzaak/ }
];
for (const route of routes) {
  test(route.naam + ': antwoord en geheugen dragen geen gezondheidsindicatie', async t => {
    const x = omgeving(t);
    const r = await route.voer(x);
    assert.equal(r.ok, true);
    assert.match(r.antwoord, route.verwacht);
    assert.equal(x.reserveringen.length, route.aantal);
    assert.doesNotMatch(JSON.stringify({ r, geheugen: x.db.data.fluister }), gezondheid);
    assert.equal(x.zorgLezingen(), 0);
  });
  test(route.naam + ': volgende modelvraag ontvangt geen automatische gezondheidscontext', async t => {
    const x = omgeving(t);
    await route.voer(x);
    const r = await x.zeg('Vertel iets over de kleuren van de zee');
    assert.equal(r.viaModel, true);
    assert.equal(x.modellen.length, 1);
    assert.ok(x.modellen[0].messages.some(m => route.verwacht.test(m.content)));
    assert.doesNotMatch(JSON.stringify(x.modellen[0]), gezondheid);
  });
  test(route.naam + ': storing gezondheidsbron raakt de algemene handeling niet', async t => {
    const x = omgeving(t, true);
    const r = await route.voer(x);
    assert.equal(r.ok, true);
    assert.match(r.antwoord, route.verwacht);
    assert.equal(x.reserveringen.length, route.aantal);
    assert.equal(x.zorgLezingen(), 0);
  });
}
