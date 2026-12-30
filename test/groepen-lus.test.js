/* Groepen, vrienden en bellen, langs de echte routes: een uitnodiging niet aannemen, eruit
   gezet worden en dat horen, een stoel die vrijkomt, een chatgroep verlaten, een vriendschap
   stil beeindigen en een gemiste oproep terugvinden.
   Draai los: node --test test/groepen-lus.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper');
const lusFixture = require('./lib/lus-fixture');

let f, baas, lid, ander;
const nieuw = async naam => { const l = await f.lid(naam); h.maakBetaaldRtgTestaccount(f.map, l.email);
  l.key = 'user-' + (await f.ok('/api/office/balie/zoek', { codenaam: l.codenaam }, f.een)).treffers[0].id; return l; };
const vriend = async (a, b) => { await f.ok('/api/member/connect', { key: b.key }, a.token); await f.ok('/api/member/connect/respond', { key: a.key, action: 'accept' }, b.token); };
const hoort = async (wie, re) => (await f.ok('/api/notifications', {}, wie.token)).notifications.filter(n => re.test(n.title + ': ' + n.body));
const over = d => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

test.before(async () => { f = await lusFixture('groepen'); baas = await nieuw('Baas'); lid = await nieuw('Lid'); ander = await nieuw('Ander'); });
test.after(() => f && f.klaar());

test('een uitnodiging niet aannemen: de beheerder hoort het een keer', async () => {
  const groep = (await f.ok('/api/genootschap/richt-op', { naam: 'Zeilkring', soort: 'geheim' }, baas.token)).groep.id;
  await f.ok('/api/genootschap/nodig-uit', { groep, wie: lid.codenaam }, baas.token);
  await f.ok('/api/genootschap/nodig-uit', { groep, wie: lid.codenaam }, baas.token);
  assert.equal((await hoort(lid, /uitgenodigd.*Zeilkring/)).length, 1, 'twee keer uitnodigen is een bericht');
  await f.ok('/api/genootschap/weiger', { groep }, lid.token);
  assert.equal((await f.post('/api/genootschap/weiger', { groep }, lid.token)).status, 404);
  assert.equal((await hoort(baas, /neemt de uitnodiging niet aan: Zeilkring/)).length, 1);
  assert.equal((await f.ok('/api/genootschap/mijn', {}, lid.token)).uitnodigingen.length, 0);
  assert.equal((await f.post('/api/genootschap/binnen', { groep }, lid.token)).status, 400);
  await f.ok('/api/member/block', { key: baas.key }, lid.token);
  assert.equal((await f.post('/api/genootschap/nodig-uit', { groep, wie: lid.codenaam }, baas.token)).status, 400, 'wie blokkeert wordt niet uitgenodigd');
  await f.ok('/api/member/unblock', { key: baas.key }, lid.token);
});

test('wie eruit gaat hoort het en laat zijn stoel vrij; de enige beheerder draagt eerst over', async () => {
  const groep = (await f.ok('/api/genootschap/richt-op', { naam: 'Tafelronde', soort: 'openbaar' }, baas.token)).groep.id;
  for (const l of [lid, ander]) await f.ok('/api/genootschap/binnen', { groep }, l.token);
  const id = (await f.ok('/api/genootschap/roep-bijeen', { groep, wat: 'Diner', datum: over(5), plaatsen: 1 }, baas.token)).bijeenkomst.id;
  const ja = wie => f.post('/api/genootschap/antwoord', { groep, id, antwoord: 'ja' }, wie.token);
  assert.equal((await ja(lid)).status, 200); assert.equal((await ja(ander)).status, 400, 'vol');
  await f.ok('/api/genootschap/eruit', { groep, wie: lid.codenaam }, baas.token);
  assert.equal((await hoort(lid, /beëindigd: Tafelronde/)).length, 1);
  assert.equal((await ja(ander)).status, 200, 'de stoel is vrij');
  await f.ok('/api/genootschap/vertrek', { groep }, ander.token);
  assert.equal((await f.ok('/api/genootschap/agenda', { groep }, baas.token)).komt[0].ja, 0);

  await f.ok('/api/genootschap/binnen', { groep }, ander.token);
  assert.equal((await f.post('/api/genootschap/vertrek', { groep }, baas.token)).status, 400);
  await f.ok('/api/genootschap/rol', { groep, wie: ander.codenaam, rol: 'beheerder' }, baas.token);
  assert.equal((await hoort(ander, /nu beheerder: Tafelronde/)).length, 1);
  await f.ok('/api/genootschap/vertrek', { groep }, baas.token);
});

test('een chatgroep verlaten; de laatste ruimt hem op', async () => {
  await vriend(baas, lid); await vriend(baas, ander);
  const id = (await f.ok('/api/comm/begin', { met: [lid.key, ander.key], titel: 'Weekend' }, baas.token)).gesprek.id;
  await f.ok('/api/comm/stuur', { id, tekst: 'Wie rijdt er?' }, lid.token);
  await f.ok('/api/comm/verlaat', { id }, lid.token);
  assert.equal((await f.post('/api/comm/verlaat', { id }, lid.token)).status, 400);
  assert.equal((await f.post('/api/comm/gesprek', { id }, lid.token)).status, 400);
  const g = (await f.ok('/api/comm/gesprek', { id }, baas.token)).gesprek;
  assert.equal(g.aantal, 2); assert.equal(g.berichten[0].tekst, 'Wie rijdt er?');
  const duo = (await f.ok('/api/comm/begin', { met: lid.key }, baas.token)).gesprek;
  assert.equal(duo.verlaatbaar, false); assert.equal((await f.post('/api/comm/verlaat', { id: duo.id }, baas.token)).status, 400);
  for (const l of [baas, ander]) await f.ok('/api/comm/verlaat', { id }, l.token);
  assert.equal((await f.post('/api/comm/gesprek', { id }, ander.token)).status, 400);
});

test('een gemiste oproep staat er later nog; opnemen of weigeren niet', async () => {
  const bel = (van, naar, kind) => f.ok('/api/member/call', { toKey: naar.key, kind }, van.token);
  await bel(baas, ander, 'ring'); await bel(ander, baas, 'accept'); await bel(baas, ander, 'hangup');
  await bel(baas, ander, 'ring'); await bel(ander, baas, 'decline'); await bel(baas, ander, 'hangup');
  assert.equal((await hoort(ander, /Gemiste oproep/)).length, 0);
  await bel(baas, ander, 'ring'); await bel(baas, ander, 'hangup'); await bel(baas, ander, 'hangup');
  await bel(baas, ander, 'ring'); await bel(baas, ander, 'hangup');
  const n = await hoort(ander, /Gemiste oproep/);
  assert.equal(n.length, 1, 'kort na elkaar is het een melding');
  assert.ok(n[0].body.includes(baas.codenaam)); assert.match(n[0].link, /^\/apps\/comm\.html\?met=/);
  await bel(lid, baas, 'ring'); await bel(baas, lid, 'busy');
  assert.equal((await hoort(baas, /Gemiste oproep/)).length, 1, 'in gesprek is ook gemist');
});

test('de beller sloot zijn app: bij het lezen blijkt de oproep gemist', () => {
  const c = { a: 'x', b: 'y', bel: { van: 'x', at: new Date(Date.now() - 30000).toISOString() } };
  const g = require('../server/kern/sociaal/gemist')({ opslag: { lijst: () => [c] }, save() {}, connectieTussen: () => c, codenaamVan: k => k });
  assert.equal(g.gemisteOproepen('y').length, 0, 'gaat nog over');
  c.bel.at = new Date(Date.now() - 180000).toISOString();
  assert.equal(g.gemisteOproepen('x').length, 0);
  assert.equal(g.gemisteOproepen('y').length, 1); assert.equal(g.gemisteOproepen('y').length, 0);
});

test('een vriendschap eindigt stil en zonder blokkade', async () => {
  const voor = (await f.ok('/api/notifications', {}, lid.token)).notifications.length;
  await f.ok('/api/member/connect/beeindig', { key: lid.key }, baas.token);
  assert.equal((await f.post('/api/member/connect/beeindig', { key: lid.key }, baas.token)).status, 404);
  assert.equal((await f.ok('/api/notifications', {}, lid.token)).notifications.length, voor);
  const c = await f.ok('/api/member/connections', {}, baas.token);
  assert.ok(!c.connections.some(x => x.key === lid.key)); assert.equal(c.blokkades.length, 0);
  assert.equal((await f.post('/api/member/call', { toKey: baas.key, kind: 'ring' }, lid.token)).status, 403);
  await vriend(lid, baas);
});
