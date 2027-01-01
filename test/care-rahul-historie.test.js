'use strict';
// Expliciete toestemming voor de synthetische bron; bestaande HTTP-controles blijven gelden.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/fluister');

function omgeving(t, gesprek) {
  const oud = process.env.RTG_AI_UIT;
  process.env.RTG_AI_UIT = '0';
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  t.mock.method(require('../server/db'), 'ordersVanKlant', () => []);
  // De synthetische bron is direct actueel; de echte PG-proef gebruikt gedeelde herlezing.
  const db = { async verversVerzoekCollectie() {}, data: { suppliers: [], fluister: { 'user-17': { weetjes: [], focus: {}, gesprek } } }, writable: true };
  const modellen = [];
  const bouw = () => maak({ db, save() {}, schoon: (v, n) => String(v || '').slice(0, n), acties: {},
    anthropic: { messages: { async create(p) { modellen.push(structuredClone(p)); return { content: [{ text: 'Synthetisch antwoord.' }] }; } } } });
  let k = bouw();
  return { db, modellen, zeg: q => metBroncontrole(() => true, () => k.fluisterZeg('user-17', 'Testlid', q, { key: 'user-17', tier: 'rtg' })),
    herlaad() { db.data = JSON.parse(JSON.stringify(db.data)); k = bouw(); } };
}
const beurt = (u, a, extra = {}) => ({ u, a, at: '2026-01-01T10:00:00Z', ...extra });
const actueel = (u, a) => beurt(u, a, { contextGeneratie: 1 });
const vraag = 'Vertel iets over de kleuren van de zee';

test('historisch antwoord blijft bewaard maar gaat niet naar het model', async t => {
  const oud = beurt('plan mijn dag', 'SYNTHETISCH-HISTORISCH-GEHEIM');
  const x = omgeving(t, [structuredClone(oud)]);
  const r = await x.zeg(vraag);
  assert.equal(r.viaModel, true);
  assert.equal(x.modellen.length, 1);
  assert.doesNotMatch(JSON.stringify(x.modellen[0]), /SYNTHETISCH-HISTORISCH-GEHEIM|plan mijn dag/);
  assert.deepEqual(x.db.data.fluister['user-17'].gesprek[0], oud, 'geen wissen of achteraf goedkeuren');
});

test('de grens kijkt niet naar medische trefwoorden of een recente datum', async t => {
  const oud = beurt('Onschuldige vraag', 'OUD-ZONDER-ZORGWOORDEN', { at: new Date().toISOString() });
  const x = omgeving(t, [oud]);
  await x.zeg(vraag);
  assert.doesNotMatch(JSON.stringify(x.modellen[0]), /OUD-ZONDER-ZORGWOORDEN/);
});

test('onbekende generatie onderbreekt de geschiedenis; alleen recente aaneengesloten beurten gaan mee', async t => {
  const x = omgeving(t, [actueel('EERDER', 'EERDER-ANTWOORD'), beurt('GAT', 'ONBEKEND', { contextGeneratie: 2 }), actueel('RECENT', 'RECENT-ANTWOORD')]);
  await x.zeg(vraag);
  assert.deepEqual(x.modellen[0].messages, [
    { role: 'user', content: 'RECENT' }, { role: 'assistant', content: 'RECENT-ANTWOORD' }, { role: 'user', content: vraag }
  ]);
});

for (const generatie of [true, '1', null]) test('ongeldige contextgeneratie ' + JSON.stringify(generatie) + ' wordt niet vertrouwd', async t => {
  const x = omgeving(t, [beurt('ONGELDIG', 'ONGELDIG-ANTWOORD', { contextGeneratie: generatie })]);
  await x.zeg(vraag);
  assert.deepEqual(x.modellen[0].messages, [{ role: 'user', content: vraag }]);
});

test('beschadigde historische beurt sluit oude context af zonder de actuele vraag te blokkeren', async t => {
  const x = omgeving(t, [actueel('EERDER', 'EERDER-ANTWOORD'), null]);
  const r = await x.zeg(vraag);
  assert.equal(r.viaModel, true);
  assert.deepEqual(x.modellen[0].messages, [{ role: 'user', content: vraag }]);
});

test('nieuwe beurten behouden context na serialisatie zonder oude beurten op te waarderen', async t => {
  const oud = beurt('OUDE-VRAAG', 'OUDE-INHOUD');
  const x = omgeving(t, [structuredClone(oud)]);
  await x.zeg('plan mijn dag');
  const bewaard = x.db.data.fluister['user-17'].gesprek;
  assert.equal(bewaard[1].contextGeneratie, 1);
  assert.deepEqual(bewaard[0], oud);
  x.herlaad();
  await x.zeg(vraag);
  assert.ok(x.modellen[0].messages.some(m => m.content === 'plan mijn dag'));
  assert.doesNotMatch(JSON.stringify(x.modellen[0]), /OUDE-VRAAG|OUDE-INHOUD/);
});

test('gebruiker ziet dat opgeslagen oudere beurten niet naar het model gaan', async t => {
  const x = omgeving(t, [beurt('OUDE-VRAAG', 'OUDE-INHOUD')]);
  const r = await x.zeg('wat weet je over mij');
  assert.match(r.antwoord, /0.*model/);
  assert.equal(x.db.data.fluister['user-17'].gesprek.length, 1);
});

test('modelprojectie begrenst grote geschiedenis en verandert de bron niet', () => {
  const { voorModel } = require('../server/kern/fluister/gesprekscontext');
  const bron = Object.freeze(Array.from({ length: 8 }, (_, i) => Object.freeze(actueel('vraag-' + i, 'antwoord-' + i))));
  const voor = JSON.stringify(bron);
  const r = voorModel(bron);
  assert.equal(r.length, 10);
  assert.equal(r[0].content, 'vraag-3');
  r[0].content = 'gewijzigd';
  assert.equal(JSON.stringify(bron), voor);
});

test('overgeerfde of onvolledige records geven geen modelcontext', () => {
  const { voorModel } = require('../server/kern/fluister/gesprekscontext');
  const geerfd = Object.assign(Object.create({ contextGeneratie: 1 }), { u: 'vraag', a: 'antwoord' });
  for (const slecht of [geerfd, { contextGeneratie: 1, u: 'vraag', a: {} }, { contextGeneratie: 1, a: 'antwoord' }, [], false])
    assert.deepEqual(voorModel([actueel('eerder', 'eerder-antwoord'), slecht]), []);
  assert.deepEqual(voorModel(null), []);
});
