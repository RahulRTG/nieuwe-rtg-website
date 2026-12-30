/* EEN BLOKKADE GELDT OVERAL (server/kern/sociaal/blokkade.js).

   Blokkeren werkte in de vriendenlaag en nergens anders: De Salon, Pulse, Clips,
   het zakelijke prikbord en het Genootschap lazen de lijst niet. Per onderdeel
   dezelfde drie vragen: ziet de blokkeerder de ander nog, ziet de geblokkeerde
   de blokkeerder nog, en komt alles terug als de blokkade wordt opgeheven.

   Alles in-proces tegen de echte modules, met een gedeelde db zoals in het
   huis: een blokkade is een regel in db.data.blocks en verder niets.

   ZAKT OP: haal de blokkade-regel uit een van de vijf modules weg en de toets
   van dat onderdeel zakt. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

const schoon = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200);
const A = 'k-anna', B = 'k-bram', C = 'k-cato';
const blok = (db, aan) => { db.data.blocks = aan ? [{ door: A, doel: B, at: '2026-12-29T10:00:00.000Z' }] : []; };

test('de regel zelf: beide richtingen, nooit jezelf, en meteen', () => {
  const db = { data: {} };
  const b = require('../server/kern/sociaal/blokkade')({ db });
  assert.equal(b.tussen(A, B), false, 'zonder lijst is er geen blokkade');
  blok(db, true);
  assert.equal(b.tussen(A, B), true);
  assert.equal(b.tussen(B, A), true, 'ook de geblokkeerde ziet de blokkeerder niet');
  assert.equal(b.tussen(A, C), false);
  assert.equal(b.tussen(A, A), false);
  assert.equal(b.tussen(null, B), false, 'een bezoeker zonder sleutel is niemand');
  blok(db, false);
  assert.equal(b.tussen(A, B), false, 'opheffen werkt net zo direct');
});

test('De Salon: geen posts en geen reacties van elkaar, ook niet als vrienden', () => {
  const db = { data: { salon: {}, posts: [] } };
  const zicht = require('../server/kern/salon/zichtbaarheid')({ db, findSupplier: () => null, zijnVrienden: () => true });
  const post = { id: 1, authorKey: A, author: 'Anna', publiek: 'vrienden', text: 'Uitzicht.',
    comments: [{ id: 1, key: B, who: 'Bram', text: 'Mooi!', at: '2026-12-29T09:00:00.000Z' }, { id: 2, key: C, who: 'Cato', text: 'Prachtig.', at: '2026-12-29T09:01:00.000Z' }] };
  db.data.posts.push(post);
  assert.equal(zicht.magLezen({ key: B, tier: 'rtg' }, post), true, 'als vriend ziet Bram de post');
  blok(db, true);
  assert.equal(zicht.magLezen({ key: B, tier: 'rtg' }, post), false, 'na de blokkade niet meer');
  assert.equal(zicht.magLezen({ key: C, tier: 'rtg' }, post), true, 'een ander merkt er niets van');
  assert.equal(zicht.magLezen({ key: A, tier: 'rtg' }, post), true, 'je eigen post blijft van jou');
  const reacties = require('../server/kern/salon/reacties')({ db, save() {}, liveCodename: () => 'x', codenaamVan: k => k,
    zijnVrienden: () => true, notify: null, salon: { S: () => ({ verborgen: {} }), postMet: () => post, magLezen: zicht.magLezen } });
  const gezien = reacties.reacties({ key: A, tier: 'rtg' }, 1);
  assert.deepEqual(gezien.reacties.map(r => r.id), [2], 'Anna ziet de reactie van Bram niet meer onder haar eigen post');
  assert.equal(reacties.reacties({ key: B, tier: 'rtg' }, 1).status, 404, 'en Bram komt er niet meer bij');
  blok(db, false);
  assert.equal(reacties.reacties({ key: A, tier: 'rtg' }, 1).reacties.length, 2);
});

test('Pulse: niet in de feed, geen reactie, niet volgen, geen profiel', () => {
  const db = { data: {} };
  const pulse = require('../server/kern/pulse')({ db, save() {}, crypto, liveCodename: () => 'x', notify: null, codenaamVan: k => k });
  const p = Object.assign({}, pulse, pulse.pulse || {});
  const postA = p.pulsePost(A, 'Anna', 'Goedemorgen vanaf het strand #ibiza');
  assert.equal(postA.status, 200, JSON.stringify(postA));
  assert.equal(p.pulsePost(B, 'Bram', 'Koffie in de haven #ibiza').status, 200);
  assert.equal(p.pulseReactie(C, 'Cato', postA.post.id, 'Fijne dag!').status, 200);
  assert.equal(p.pulseReactie(B, 'Bram', postA.post.id, 'Hoi').status, 200);
  const zietVan = (wie) => p.pulseFeed(wie, 'ontdek').feed.map(x => x.codenaam).sort();
  assert.deepEqual(zietVan(B), ['Anna', 'Bram']);
  blok(db, true);
  assert.deepEqual(zietVan(B), ['Bram'], 'de geblokkeerde ziet de blokkeerder niet meer');
  assert.deepEqual(zietVan(A), ['Anna'], 'en andersom ook niet');
  assert.deepEqual(zietVan(C), ['Anna', 'Bram'], 'een ander ziet ze allebei');
  assert.deepEqual(p.pulseFeed(A, 'ontdek').feed[0].reacties.map(r => r.codenaam), ['Cato'], 'de reactie van Bram staat er voor Anna niet meer');
  assert.equal(p.pulseReactie(B, 'Bram', postA.post.id, 'Hallo?').status, 404, 'reageren kan niet meer');
  assert.equal(p.pulseLike(B, postA.post.id).status, 404);
  assert.equal(p.pulseVolg(B, A).status, 400, 'volgen ook niet');
  assert.equal(p.pulseProfiel(B, A).status, 404, 'en het profiel is dicht');
  blok(db, false);
  assert.deepEqual(zietVan(B), ['Anna', 'Bram']);
});

test('Clips: niet in de selectie, niet bij de maker, geen reactie, niet volgen', () => {
  const db = { data: {} };
  const { maakClips } = require('../server/kern/clips');
  const clips = maakClips({ db, save() {}, crypto, schoon, codenaamVan: k => k, sseToCustomer() {}, sseToOffice() {}, eigenTrack: () => null, nieuwWerk: null });
  const a = clips.clipsMaak(A, { titel: 'Zonsondergang', duurS: 12 });
  assert.equal(a.status, 200, JSON.stringify(a));
  assert.equal(clips.clipsMaak(C, { titel: 'Markt', duurS: 8 }).status, 200);
  const titels = wie => clips.clipsFeed(wie).clips.map(c => c.titel).sort();
  assert.deepEqual(titels(B), ['Markt', 'Zonsondergang']);
  blok(db, true);
  assert.deepEqual(titels(B), ['Markt'], 'de clip van de blokkeerder is weg uit de selectie van de geblokkeerde');
  assert.deepEqual(clips.clipsVan(A, B), [], 'ook langs de makerpagina');
  assert.equal(clips.clipsVan(A, C).length, 1);
  assert.equal(clips.clipsReactie(B, a.id, 'Hoi').status, 404);
  assert.equal(clips.clipsVolg(B, a.id).status, 404);
  blok(db, false);
  assert.deepEqual(titels(B), ['Markt', 'Zonsondergang']);
});

test('het Genootschap: je blijft allebei lid, maar ziet elkaars berichten niet; de beheerder ziet alles', () => {
  const db = { data: {} };
  const staat = { groepen: [{ id: 7, naam: 'De Leesclub', leden: [{ key: C, rol: 'beheerder' }, { key: A, rol: 'lid' }, { key: B, rol: 'lid' }] }], prikbord: {}, bijeenkomst: {} };
  const genootschap = { S: () => staat, groepMet: id => staat.groepen.find(g => String(g.id) === String(id)) || null,
    isLid: (gr, key) => gr.leden.some(l => l.key === key), isBeheer: (gr, key) => gr.leden.some(l => l.key === key && l.rol === 'beheerder'),
    publiek: gr => ({ id: gr.id, naam: gr.naam }) };
  const bord = require('../server/kern/genootschap/prikbord')({ db, save() {}, codenaamVan: k => k, liveCodename: () => null, notify: null, genootschap });
  assert.ok(bord.plaats({ key: A }, 7, { tekst: 'Wie leest er mee in januari?' }).ok);
  assert.ok(bord.plaats({ key: C }, 7, { tekst: 'Welkom allemaal.' }).ok);
  const idA = staat.prikbord[7].find(b => b.vanKey === A).id, idC = staat.prikbord[7].find(b => b.vanKey === C).id;
  assert.ok(bord.reageer({ key: B }, 7, idC, 'Dank!').ok);
  const van = wie => bord.lees({ key: wie }, 7).berichten.map(b => b.van).sort();
  assert.deepEqual(van(B), [A, C].sort());
  blok(db, true);
  assert.deepEqual(van(B), [C], 'Bram ziet het bericht van Anna niet meer');
  assert.deepEqual(van(C), [A, C].sort(), 'de beheerder ziet alles');
  assert.deepEqual(bord.lees({ key: A }, 7).berichten.find(b => b.id === idC).reacties, [], 'Anna ziet de reactie van Bram niet');
  assert.equal(bord.lees({ key: C }, 7).berichten.find(b => b.id === idC).reacties.length, 1);
  assert.ok(bord.reageer({ key: B }, 7, idA, 'Ik!').error, 'en reageren op haar bericht kan niet');
  blok(db, false);
  assert.deepEqual(van(B), [A, C].sort());
});

test('het zakelijke prikbord: niet in de feed, geen like, geen reactie', async () => {
  const db = { data: {} };
  const z = { profielen: { [A]: { key: A, naam: 'Anna' }, [B]: { key: B, naam: 'Bram' } }, kansen: [{ id: 'k1', key: A, naam: 'Anna', soort: 'opdracht', titel: 'Fotograaf gezocht', open: true, at: '2026-12-29T09:00:00.000Z',
      reacties: [{ naam: 'Bram', key: B, tekst: 'Ik kan', at: '2026-12-29T09:05:00.000Z' }] }],
    posts: [{ id: 'p1', key: A, naam: 'Anna', kop: '', tekst: 'Wij zoeken een partner.', at: '2026-12-29T09:00:00.000Z', likes: [],
      reacties: [{ naam: 'Bram', key: B, tekst: 'Interessant', at: '2026-12-29T09:05:00.000Z' }] }] };
  const routes = new Map();
  const door = (req, res, next) => next && next();
  require('../server/routes/zakelijk/prikbord')({ app: { post: (pad, ...h) => routes.set(pad, h[h.length - 1]) }, auth: door, pro: door,
    crypto, db, save() {}, schoon, talen: { taalVan: () => 'nl' }, Z: () => z, nu: () => '2026-12-29T10:00:00.000Z', rid: () => 'r' + crypto.randomBytes(3).toString('hex'),
    mijnProfiel: req => z.profielen[req.session.key] || null, sseToCustomer() {}, sociaalNetwerk: {}, werkNetwerk: { openVacatures: () => [] } });
  const roep = (pad, key, body) => new Promise(klaar => { const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { klaar({ status: this.code, body: b }); } };
    routes.get(pad)({ session: { key }, body: body || {} }, res); });
  assert.equal((await roep('/api/zakelijk/feed', B)).body.posts.length, 1);
  blok(db, true);
  assert.equal((await roep('/api/zakelijk/feed', B)).body.posts.length, 0, 'Bram ziet de post van Anna niet meer');
  assert.deepEqual((await roep('/api/zakelijk/feed', A)).body.posts[0].reacties, [], 'Anna ziet zijn reactie niet meer');
  assert.equal((await roep('/api/zakelijk/feed', C)).body.posts[0].reacties.length, 1);
  assert.equal((await roep('/api/zakelijk/like', B, { id: 'p1' })).status, 404);
  assert.equal((await roep('/api/zakelijk/reactie', B, { id: 'p1', tekst: 'Hallo?' })).status, 404);
  // en het kansenbord ernaast
  assert.deepEqual((await roep('/api/zakelijk/kansen', B)).body.kansen, [], 'ook haar kans ziet hij niet meer');
  const haar = (await roep('/api/zakelijk/kansen', A)).body.kansen[0];
  assert.deepEqual([haar.reacties, haar.reactiesTotaal], [[], 0]);
  assert.equal((await roep('/api/zakelijk/kans/reageer', B, { id: 'k1', tekst: 'Nog steeds' })).status, 404);
  blok(db, false);
  assert.equal((await roep('/api/zakelijk/kansen', B)).body.kansen[0].reacties.length, 1);
  assert.equal((await roep('/api/zakelijk/like', B, { id: 'p1' })).status, 200);
});
