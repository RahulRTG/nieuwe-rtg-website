/* MELDEN EN BEZWAAR BIJ INHOUD, langs de echte routes: Clips, Theater en Podium staan in
   dezelfde wachtrij als De Salon en Pulse, de melder hoort de uitkomst, en de maker maakt
   een keer bezwaar dat een ANDERE medewerker bekijkt. Vonk en de termijn gaan op de kern. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { maakBetaaldRtgTestaccount } = require('./helper');
const lusFixture = require('./lib/lus-fixture');

const REDEN = 'Reclame voor een derde partij.';
let f, maker, melder;
test.before(async () => { f = await lusFixture('moderatie'); maker = await f.lid('De Maker'); melder = await f.lid('De Melder');
  for (const l of [maker, melder]) maakBetaaldRtgTestaccount(f.map, l.email); }); // Clips hoort bij een pas
test.after(() => f && f.klaar());

const rij = async t => (await f.ok('/api/office/moderatie', {}, t)).wachtrij;
const beslis = (soort, id, besluit, reden, t) => f.post('/api/office/moderatie/beslis', { soort, id, besluit, reden }, t);
const post = async (wie, titel) => (await f.ok('/api/notifications', {}, wie.token)).notifications.filter(n => n.title === titel);
const clip = async titel => (await f.ok('/api/clips/maak', { titel, duurS: 12 }, maker.token)).id;
const clips = async () => (await f.ok('/api/clips/feed', {}, maker.token)).mijn.map(c => c.id);

test('een clip: melden, weghalen, bezwaar, en een ander zet hem terug', async () => {
  const id = await clip('Avond aan zee');
  await f.ok('/api/clips/reactie', { id, tekst: 'Mooi licht' }, melder.token);
  await f.ok('/api/clips/meld', { id, reden: 'Reclame' }, melder.token);
  let r = (await rij(f.een)).filter(x => x.id === id);
  // ZAKT OP: moderatie.js zonder ./moderatie-media.js
  assert.deepEqual([r.length, r[0].soort, r[0].codenaam, r[0].redenen[0]], [1, 'clip', maker.codenaam, 'Reclame']);
  assert.ok(!JSON.stringify(r).includes(melder.codenaam), 'wie meldde staat er niet');
  assert.equal((await f.post('/api/bezwaar', { soort: 'clip', id, tekst: 'Er is nog geen besluit.' }, maker.token)).status, 404);

  assert.equal((await beslis('clip', id, 'weghalen', 'kort', f.een)).status, 400);
  assert.equal((await beslis('clip', id, 'weghalen', REDEN, f.een)).status, 200);
  assert.equal((await beslis('clip', id, 'weghalen', REDEN, f.een)).status, 409, 'een tweede tik beslist niet nog eens');
  assert.ok(!(await clips()).includes(id), 'de clip is weg');
  assert.equal((await post(melder, 'Uw melding is bekeken')).length, 1, 'de melder hoort het');
  const m = (await post(maker, 'RTG Clips'))[0];
  assert.equal(m.link, '/apps/clips.html#bezwaar=clip.' + id);
  const kantoorlijst = JSON.stringify(await f.ok('/api/office/clips', {}, f.een));
  assert.ok(!kantoorlijst.includes('dossier') && !kantoorlijst.includes('"key"'), 'de oude lijst lekt het dossier niet');

  const stand = await f.ok('/api/bezwaar/stand', { soort: 'clip', id }, maker.token);
  assert.deepEqual([stand.besluit.reden, stand.besluit.magBezwaar], [REDEN, true]);
  assert.deepEqual(await f.ok('/api/bezwaar/stand', { soort: 'clip', id }, maker.token), stand, 'lezen verandert niets');
  assert.equal((await f.post('/api/bezwaar/stand', { soort: 'clip', id }, melder.token)).status, 404, 'het besluit is van de maker');
  assert.equal((await f.post('/api/bezwaar', { soort: 'clip', id, tekst: 'nee' }, maker.token)).status, 400);
  assert.equal((await f.post('/api/bezwaar', { soort: 'clip', id, tekst: 'Het is mijn eigen terras.' }, maker.token)).status, 200);
  assert.equal((await f.post('/api/bezwaar', { soort: 'clip', id, tekst: 'Het is mijn eigen terras.' }, maker.token)).status, 409, 'een keer');

  r = (await rij(f.een)).find(x => x.id === id);
  assert.deepEqual([r.bezwaar.eersteReden, r.nietVoorU], [REDEN, true]);
  assert.equal((await rij(f.twee)).find(x => x.id === id).nietVoorU, false);
  // ZAKT OP: bezwaar.beslis() zonder de vergelijking met d.door
  assert.equal((await beslis('clip', id, 'terugzetten', 'Bij nader inzien toch goed.', f.een)).status, 403);
  assert.equal((await beslis('clip', id, 'terugzetten', 'Het is zijn eigen terras.', f.twee)).status, 200);
  assert.ok((await clips()).includes(id), 'de clip staat er weer');
  assert.equal((await f.ok('/api/clips/reacties', { id }, maker.token)).reacties.length, 1, 'met de reacties');
  assert.match((await post(maker, 'RTG Clips'))[0].body, /U krijgt gelijk/);
  assert.equal((await f.ok('/api/bezwaar/stand', { soort: 'clip', id }, maker.token)).besluit.uitkomst.teruggezet, true);
  assert.ok(!(await rij(f.twee)).some(x => x.id === id));
});

test('laten staan: de clip blijft, alleen de melder hoort het', async () => {
  const id = await clip('Ontbijt');
  await f.ok('/api/clips/meld', { id, reden: 'Saai' }, melder.token);
  const voor = (await post(maker, 'RTG Clips')).length;
  assert.equal((await beslis('clip', id, 'terugzetten', 'Een ontbijt mag gewoon.', f.een)).status, 200);
  assert.ok((await clips()).includes(id));
  assert.match((await post(melder, 'Uw melding is bekeken'))[0].body, /blijft staan/);
  assert.equal((await post(maker, 'RTG Clips')).length, voor);
});

test('Pulse: de schrijver kan ook daar een keer bezwaar maken', async () => {
  const id = (await f.ok('/api/member/pulse/post', { tekst: 'Wie gaat er mee wandelen?' }, maker.token));
  const pid = id.id || (id.post && id.post.id) || (id.bericht && id.bericht.id);
  await f.ok('/api/member/pulse/meld', { id: pid, reden: 'spam' }, melder.token);
  assert.equal((await beslis('pulse', pid, 'weghalen', REDEN, f.een)).status, 200);
  assert.equal((await post(melder, 'Je melding is bekeken')).length, 1);
  await f.ok('/api/bezwaar', { soort: 'pulse', id: pid, tekst: 'Het was gewoon een vraag.' }, maker.token);
  assert.equal((await beslis('pulse', pid, 'weghalen', 'Toch reclame, zie de link.', f.een)).status, 403);
  assert.equal((await beslis('pulse', pid, 'weghalen', 'Toch reclame, zie de link.', f.twee)).status, 200);
  const s = (await f.ok('/api/bezwaar/stand', { soort: 'pulse', id: pid }, maker.token)).besluit;
  assert.deepEqual([s.uitkomst.teruggezet, s.uitkomst.reden, s.magBezwaar], [false, 'Toch reclame, zie de link.', false]);
});

test('wissen neemt ook mee wat was weggehaald', async () => {
  const id = await clip('Heel herkenbare titel');
  await f.ok('/api/clips/meld', { id, reden: 'Reclame' }, melder.token);
  assert.equal((await beslis('clip', id, 'weghalen', REDEN, f.een)).status, 200);
  await f.ok('/api/bezwaar', { soort: 'clip', id, tekst: 'Laat mijn clip toch staan.' }, maker.token);
  assert.equal((await f.post('/api/privacy/delete', {}, maker.token)).status, 200);
  // ZAKT OP: clips-vergeten.js die alleen naar de lijst met clips kijkt
  assert.ok(!(await rij(f.twee)).some(x => x.id === id));
  assert.equal((await f.post('/api/office/moderatie/beslis', { soort: 'clip', id, besluit: 'terugzetten', reden: 'Terug naar niemand.' }, f.twee)).status, 409);
});

/* ---- op de kern: wat via een route een geverifieerd paspoort of een bestand vraagt ---- */
function kern() {
  const db = { data: {} }, post = [], tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rtg-lusmod-'));
  const naam = k => 'CN-' + k, gemeen = { db, save() {}, crypto: require('node:crypto'), schoon: (v, n) => String(v || '').slice(0, n), codenaamVan: naam,
    notify: (k, n) => post.push([k, n]), sseToOffice() {}, sseToCustomer() {}, accounts: {}, findSupplier: () => null, leeftijdVan: () => 40 };
  const mod = require('../server/kern/moderatie')({ db, save() {}, notify: (k, n) => post.push([k, n]), salonPosts: () => [],
    keyVanCodenaam: async c => (String(c).startsWith('CN-') ? { key: c.slice(3) } : null) });
  return { db, post, tmp, mod, gemeen, klaar: () => fs.rmSync(tmp, { recursive: true, force: true }) };
}

test('een video in het Theater: het bestand blijft tot het besluit vaststaat', async () => {
  const t = kern();
  try {
    const th = require('../server/kern/theater').maakTheater({ ...t.gemeen, mediaDir: t.tmp });
    t.db.data.theaterKanalen = [{ id: 'k1', key: 'user-1', naam: 'Kanaal', status: 'goedgekeurd', volgers: [] }];
    const bestand = path.join(t.tmp, 'v1.mp4');
    const zet = () => { fs.writeFileSync(bestand, 'beeld'); t.db.data.theaterVideos = [{ id: 'v1', key: 'user-1', kanaalId: 'k1', titel: 'De haven', klaar: true, ext: 'mp4', bytes: 5 }]; };
    zet();
    th.theaterMeld('user-2', 'v1', 'geweld');
    assert.equal((await t.mod.beslis({ soort: 'video', id: 'v1', besluit: 'weghalen', reden: REDEN, door: 'a' })).status, 200);
    assert.deepEqual([t.db.data.theaterVideos.length, fs.existsSync(bestand)], [0, true]);
    assert.ok(!JSON.stringify(th.theaterOfficeLijst()).includes('dossier'));
    assert.equal(t.mod.bezwaarMaak('user-1', { soort: 'video', id: 'v1', tekst: 'Er is geen geweld te zien.' }).status, 200);
    assert.equal((await t.mod.beslis({ soort: 'video', id: 'v1', besluit: 'terugzetten', reden: 'Er is niets te zien.', door: 'b' })).status, 200);
    assert.equal(t.db.data.theaterVideos[0].titel, 'De haven');

    th.theaterMeld('user-2', 'v1', 'nog eens');
    await t.mod.beslis({ soort: 'video', id: 'v1', besluit: 'weghalen', reden: REDEN, door: 'a' });
    t.mod.bezwaarMaak('user-1', { soort: 'video', id: 'v1', tekst: 'Er is echt geen geweld.' });
    assert.equal((await t.mod.beslis({ soort: 'video', id: 'v1', besluit: 'weghalen', reden: 'Er is wel iets te zien.', door: 'b' })).status, 200);
    assert.equal(fs.existsSync(bestand), false, 'pas nu is het bestand weg');

    // en wissen: het bestand van een weggehaalde video gaat mee
    zet(); th.theaterMeld('user-2', 'v1', 'derde keer');
    await t.mod.beslis({ soort: 'video', id: 'v1', besluit: 'weghalen', reden: REDEN, door: 'a' });
    const teWissen = new Set();
    require('../server/kern/theater/vergeten')({ db: t.db })('user-1', 'CN-user-1', teWissen);
    assert.deepEqual([...teWissen], [{ soort: 'theater', wat: 'v1.mp4' }]);
    assert.ok(!JSON.stringify(t.db.data).includes('De haven'));
  } finally { t.klaar(); }
});

test('een kanaal op het Podium gaat dicht en weer open, met de zone erbij', async () => {
  const t = kern();
  try {
    const p = require('../server/kern/podium').maakPodium({ ...t.gemeen, keyVanCodenaam: null });
    t.db.data.podiumKanalen = [{ id: 'k1', key: 'user-1', naam: 'Late avond', zone: 'beperkt', status: 'goedgekeurd', live: { sinds: 'x' }, kijkers: {}, boom: {}, genodigd: [], geblokkeerd: [] }];
    t.db.data.podiumMeldingen = [{ id: 'm1', kanaalId: 'k1', kanaal: 'Late avond', van: 'CN-user-2', reden: 'ongepast', at: '2026-12-01T10:00:00.000Z' }];
    t.db.data.podiumChat = {};
    assert.match(t.mod.wachtrij('a').wachtrij[0].naam, /^RTG Podium . /);
    await t.mod.beslis({ soort: 'kanaal', id: 'k1', besluit: 'weghalen', reden: REDEN, door: 'a' });
    assert.deepEqual([t.db.data.podiumKanalen[0].status, t.db.data.podiumKanalen[0].live], ['geweigerd', null]);
    assert.ok(!JSON.stringify(p.podiumOfficeLijst('')).includes('dossier'));
    t.mod.bezwaarMaak('user-1', { soort: 'kanaal', id: 'k1', tekst: 'Alles is binnen de regels.' });
    await t.mod.beslis({ soort: 'kanaal', id: 'k1', besluit: 'terugzetten', reden: 'Binnen de regels van de zone.', door: 'b' });
    assert.equal(t.db.data.podiumKanalen[0].status, 'goedgekeurd');
    require('../server/kern/podium/vergeten')({ opslag: require('../server/kern/eigencollectie')({ db: t.db, domein: 'kern/podium',
      bezit: { podiumKanalen: 'lijst', podiumChat: 'kaart', podiumMeldingen: 'lijst' } }) })('user-1', 'CN-user-1');
    for (const w of ['user-1', 'Late avond', 'binnen de regels.']) assert.ok(!JSON.stringify(t.db.data).includes(w), w);
  } finally { t.klaar(); }
});

test('Vonk: een melding over een lid komt in de rij, een teruggave niet', async () => {
  const t = kern();
  try {
    t.db.data.vonk = { profielen: {}, likes: [], matches: [], meldingen: [
      { id: 'm1', van: 'CN-user-2', over: 'CN-user-1', reden: 'Dreigt', at: '2026-12-01T10:00:00.000Z', status: 'open' },
      { id: 'g1', soort: 'teruggave', van: 'RTG Vonk', over: 'CN-user-3', reden: 'Teruggave loopt vast', at: '2026-12-01T10:00:00.000Z', status: 'open' }] };
    require('../server/kern/vonk/moderatie')({ db: t.db, gelezen: () => t.db.data.vonk });
    const r = t.mod.wachtrij('a').wachtrij;
    assert.deepEqual(r.map(x => [x.soort, x.id, x.persoon, x.codenaam]), [['vonk', 'm1', true, 'CN-user-1']]);
    assert.equal((await t.mod.beslis({ soort: 'vonk', id: 'm1', besluit: 'weghalen', reden: REDEN, door: 'a' })).status, 400);
    assert.equal((await t.mod.beslis({ soort: 'vonk', id: 'm1', besluit: 'afgehandeld', reden: 'Lid gesproken en gewaarschuwd.', door: 'a' })).status, 200);
    assert.deepEqual(t.post.map(([k, n]) => [k, n.title]), [['user-2', 'Uw melding is bekeken']], 'de gemelde krijgt hier niets te horen');
    assert.equal(t.db.data.vonk.meldingen[0].status, 'opgelost');
    assert.equal(t.mod.wachtrij('a').open, 0);
  } finally { t.klaar(); }
});

test('na de termijn kan bezwaar niet meer, en bij het volgende besluit is het weggehaalde echt weg', async () => {
  const t = kern();
  try {
    const c = require('../server/kern/clips').maakClips(t.gemeen);
    const id = c.clipsMaak('user-1', { titel: 'Oud', duurS: 5 }).id, nieuw = c.clipsMaak('user-1', { titel: 'Nieuw', duurS: 5 }).id;
    c.clipsMeld('user-2', id, 'x'); c.clipsMeld('user-2', nieuw, 'x');
    await t.mod.beslis({ soort: 'clip', id, besluit: 'weghalen', reden: REDEN, door: 'a' });
    const d = t.db.data.clipsMeldingen.find(m => m.clipId === id).dossier;
    d.at = new Date(Date.now() - 184 * 86400000).toISOString();
    assert.equal(t.mod.bezwaarStand('user-1', { soort: 'clip', id }).besluit.magBezwaar, false);
    assert.equal(t.mod.bezwaarMaak('user-1', { soort: 'clip', id, tekst: 'Ik had vakantie, sorry.' }).status, 409);
    assert.ok(d.weg);
    await t.mod.beslis({ soort: 'clip', id: nieuw, besluit: 'terugzetten', reden: 'Niets mis mee, blijft staan.', door: 'a' });
    assert.equal(d.weg, undefined);
  } finally { t.klaar(); }
});
