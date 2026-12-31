/* 18 GEWORDEN EN DE OUDER WERKT NIET MEE (besluit eigenaar, 30 december 2026), langs de echte
   routes: server/foundation/gezinachttien-hulp.js. De klok staat vijf dagen verder, zoals in
   test/lus-achttien.test.js, zodat de verjaardag echt geweest is. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { keurLidGoed } = require('./helper');
const { gezinAanAccount } = require('./gezinaccount');
const lusFixture = require('./lib/lus-fixture');

const jarig = j => { const d = new Date(Date.now() + 4 * 86400000); return (d.getUTCFullYear() - j) + d.toISOString().slice(4, 10); };
let f, gezin, jong, vreemd;
const lid = async (naam, geboren) => {
  const u = Math.random().toString(36).slice(2, 10);
  const r = await f.ok('/api/auth/register', { name: naam, email: u + '@voorbeeld.nl', password: 'geheim12345', geboortedatum: geboren, tier: 'guest' });
  return { token: r.token, codenaam: r.state.user.codename };
};
test.before(async () => {
  f = await lusFixture('achttienhulp', { RTF_GEZIN_ACCOUNTPLICHT: '1' });
  gezin = await gezinAanAccount(f.base, { kind: { naam: 'Noor', geboortedatum: jarig(18) } });
  await f.ok('/api/rtf/welzijn/toestemming', { code: gezin.code, token: gezin.kind.token, aan: true });
  await f.ok('/api/rtf/welzijn/stemming', { code: gezin.code, token: gezin.kind.token, gevoel: 'blij', notitie: 'heel geheim' });
  await f.herstart({ RTG_KLOK: '+5d' });
  jong = await lid('Noor Jansen', jarig(18)); vreemd = await lid('Bram de Boer', jarig(18));
});
test.after(() => f && f.klaar());
const vraag = (wie, kenmerk, naam = 'Noor') => f.post('/api/rtf/eigen-ingang/hulp', { naam, kenmerk }, wie.token);
const rij = async () => (await f.ok('/api/office/balie/ingang', {}, f.een)).vragen;
const beslis = (id, besluit, t, reden = 'Document en geboortedatum kloppen.') => f.post('/api/office/balie/ingang/beslis', { id, besluit, reden }, t);
const bel = async t => (await f.ok('/api/notifications', {}, t)).notifications;

test('1. vragen kan pas met een gecontroleerd document waarvan de datum is overgenomen', async () => {
  let r = await vraag(jong, gezin.code);
  assert.equal(r.status, 403); assert.equal(r.body.hoe, 'paspoort');
  await keurLidGoed(f.base, jong.token, jong.codenaam);
  // ZAKT OP: vraag() zonder uitDocument
  assert.equal((await vraag(jong, gezin.code)).status, 403, 'een datum die niet van het document komt, volstaat niet');
  await keurLidGoed(f.base, vreemd.token, vreemd.codenaam, jarig(18));
});

test('2. wie het gezin niet kent hoort precies hetzelfde; de medewerker ziet niets uit het gezin', async () => {
  const eigen = await lid('Noor Jansen', jarig(18)); jong = eigen;
  await keurLidGoed(f.base, jong.token, jong.codenaam, jarig(18));
  // ZAKT OP: een ander antwoord bij geen treffer (404) bevestigt dat een treffer een profiel is
  const vorm = r => [r.status, Object.keys(r.body).sort(), Object.keys(r.body.hulp || {}).sort(), (r.body.hulp || {}).stand];
  const mis = await vraag(jong, 'AAAAAA'), naam = await vraag(jong, gezin.code, 'Sofie');
  assert.equal((await rij())[0].gevonden, false, 'de medewerker ziet dat er niets is gevonden');
  assert.equal((await beslis((await rij())[0].id, 'vrijgeven', f.een)).status, 409, 'en kan dan niets vrijgeven');
  assert.equal((await vraag(jong, '')).status, 400);
  assert.equal((await f.post('/api/rtf/eigen-ingang/bekijk', { vrijgave: true }, jong.token)).status, 404, 'zonder vrijgave niets');
  const [a, b] = await Promise.all([vraag(jong, gezin.code), vraag(jong, gezin.code)]);
  assert.deepEqual([a.status, b.status], [200, 200], JSON.stringify([a.body, b.body]));
  assert.equal(a.body.hulp.stand, 'gevraagd');
  assert.deepEqual([vorm(mis), vorm(naam)], [vorm(a), vorm(a)], 'met en zonder treffer hetzelfde antwoord');
  const v = await rij(); assert.equal(v.length, 1, 'verbeteren en twee tikken zijn een vraag');
  assert.deepEqual(Object.keys(v[0]).sort(), ['at', 'codenaam', 'datumKlopt', 'gecontroleerd', 'gevonden', 'id', 'kanVrij', 'naamKlopt', 'nietVoorU']);
  assert.deepEqual([v[0].codenaam, v[0].naamKlopt, v[0].gecontroleerd, v[0].datumKlopt, v[0].kanVrij], [jong.codenaam, true, true, true, true]);
  const tekst = JSON.stringify(v); for (const x of [gezin.code, 'geheim']) assert.ok(!tekst.includes(x), x);
  assert.doesNotMatch(tekst, /\bNoor\b/, 'geen naam'); // als woord: er bestaat een codenaam Noordelijke Ster
  assert.deepEqual(vorm(await vraag(vreemd, gezin.code)), vorm(a), 'een ander met dezelfde verjaardag hoort hetzelfde');
  const twee = await rij(); assert.equal(twee.length, 2);
  assert.equal(twee.find(x => x.id === v[0].id).codenaam, jong.codenaam, 'en kaapt de vraag niet');
  assert.equal(twee.find(x => x.codenaam === vreemd.codenaam).naamKlopt, false, 'de medewerker ziet dat de naam niet klopt');
  assert.ok([401, 403].includes((await f.post('/api/office/balie/ingang', {}, jong.token)).status));
});

test('3. weigeren met reden, opnieuw vragen, en vrijgeven een keer, met journaal en bericht', async () => {
  const mijn = async () => (await rij()).find(x => x.codenaam === jong.codenaam).id;
  let id = await mijn();
  assert.equal((await beslis(id, 'vrijgeven', f.een, 'ok')).status, 400, 'een reden is verplicht');
  assert.ok([401, 403].includes((await beslis(id, 'vrijgeven', jong.token)).status));
  assert.equal((await beslis(id, 'weigeren', f.een, 'Bel ons even, er is iets onduidelijk.')).status, 200);
  assert.equal((await beslis(id, 'vrijgeven', f.een)).status, 409, 'al beslist');
  const st = (await f.ok('/api/rtf/eigen-gezin', {}, jong.token)).ingangHulp;
  assert.deepEqual([st.stand, st.reden], ['geweigerd', 'Bel ons even, er is iets onduidelijk.']);
  assert.equal((await f.post('/api/rtf/eigen-ingang/bekijk', { vrijgave: true }, jong.token)).status, 404);
  assert.equal((await vraag(jong, gezin.code)).status, 200);
  id = await mijn();
  const [a, b] = await Promise.all([1, 2].map(() => beslis(id, 'vrijgeven', f.twee)));
  assert.deepEqual([a.status, b.status].sort(), [200, 409], JSON.stringify([a.body, b.body]));
  assert.equal((await bel(jong.token)).filter(n => n.title === 'Uw eigen ingang is vrijgegeven').length, 1);
  const ouder = (await bel(gezin.ouder.token)).filter(n => n.title === 'Een gezinslid krijgt een eigen ingang');
  assert.equal(ouder.length, 1); assert.ok(!/\bNoor\b/.test(JSON.stringify(ouder)));
  const ander = (await rij()).find(x => x.codenaam === vreemd.codenaam);
  assert.equal(ander.kanVrij, false, 'een profiel gaat naar een account'); assert.equal((await beslis(ander.id, 'vrijgeven', f.een)).status, 409);
  const inzage = JSON.stringify(await f.ok('/api/privacy/export', {}, jong.token));
  assert.match(inzage, /Eigen ingang vrijgegeven: Document en geboortedatum kloppen/, 'de jongere ziet de regel in het journaal');
});

test('4. daarna kiest de jongere zelf; de vrijgave werkt voor niemand anders en maar een keer', async () => {
  assert.equal((await f.post('/api/rtf/eigen-ingang/bekijk', { vrijgave: true }, vreemd.token)).status, 404);
  const b = await f.ok('/api/rtf/eigen-ingang/bekijk', { vrijgave: true }, jong.token);
  assert.equal(b.naam, 'Noor');
  assert.equal((await f.post('/api/rtf/eigen-ingang/kies', { vrijgave: true, akkoord: true }, jong.token)).status, 200);
  assert.equal((await f.post('/api/rtf/eigen-ingang/kies', { vrijgave: true, akkoord: true }, jong.token)).status, 404);
  const s = await f.ok('/api/rtf/eigen-gezin/sessie', {}, jong.token);
  assert.equal(s.profiel.naam, 'Noor');
  assert.ok((await f.ok('/api/rtf/welzijn/dagboek', { code: gezin.code, token: s.token })).stemmingen.length > 0, 'alles is er nog');
  assert.equal((await vraag(jong, gezin.code)).status, 409);
});

test('5. hoort de medewerker bij het gezin, dan beslist een ander; en een vertrokken jongere laat geen vraag na', async () => {
  const nu = () => new Date().toISOString();
  const G = { AAAAAA: { code: 'AAAAAA', eigenaar: { userId: 7 }, profielen: { p: { id: 'p', rol: 'kind', geboren: '2000-01-01' } } } };
  const F = { gezinnen: G, ingangVragen: { 9: { id: 'ih_1', userId: 9, codenaam: 'X', at: nu(), stand: 'gevraagd', code: 'AAAAAA', profielId: 'p' } } };
  const sporen = [], hulp = require('../server/foundation/gezinachttien-hulp')({ G: () => G, F: () => F, save() {}, nu, rid: () => 'x', schoon: v => v,
    eigenVeld: (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined),
    bewerkCollectie: async (_, fn) => fn(F), volwassenAccount: () => true, lidVan: () => null, vertel() {}, meld() {},
    teVaak: () => false, misluktePoging() {} });
  hulp.setDocument(() => '2000-01-01');
  const doe = (door, noteer) => hulp.beslis({ id: 'ih_1', besluit: 'vrijgeven', reden: 'Klopt allemaal.', door, noteer });
  const goed = async s => { sporen.push(s); return { ok: true }; };
  assert.equal(hulp.rij('user-7')[0].nietVoorU, true);
  assert.equal((await doe('user-7', goed)).status, 403); assert.equal((await doe('user-9', goed)).status, 403);
  assert.equal((await doe('user-1', async () => ({ ok: false, status: 503, error: 'geen spoor' }))).status, 503);
  assert.equal(F.ingangVragen[9].stand, 'gevraagd', 'zonder journaal geen vrijgave');
  assert.equal(sporen.length, 0);
  assert.equal(hulp.vergeet(9), true); assert.equal(hulp.rij('user-1').length, 0);
});
