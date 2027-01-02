/* MELDEN WAT EEN ANDER DEELDE, langs de echte routes: een nummer in RTG Sound, een uitgave en een
   reactie in de Zaal, en het prikbord van een genootschap. Zij komen in dezelfde wachtrij als De
   Salon, en de maker maakt een keer bezwaar dat een ANDERE medewerker bekijkt. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakBetaaldRtgTestaccount } = require('./helper');
const lusFixture = require('./lib/lus-fixture');

const REDEN = 'Dit is het werk van een ander.', BEZWAAR = 'Het is echt van mijzelf.';
let f, maker, melder, derde;
test.before(async () => { f = await lusFixture('inhoudmelding');
  [maker, melder, derde] = [await f.lid('De Maker'), await f.lid('De Melder'), await f.lid('De Derde')];
  for (const l of [maker, melder, derde]) maakBetaaldRtgTestaccount(f.map, l.email); });
test.after(() => f && f.klaar());

const rij = async t => (await f.ok('/api/office/moderatie', {}, t)).wachtrij;
const beslis = (soort, id, besluit, t, reden = REDEN) => f.post('/api/office/moderatie/beslis', { soort, id, besluit, reden }, t);
const post = async (wie, titel) => (await f.ok('/api/notifications', {}, wie.token)).notifications.filter(n => n.title === titel);

/* Weghalen, bezwaar door de maker, en een ander zet het terug. `staat` zegt of het er is. */
async function heleLus(soort, id, staat, tekst) {
  const r = (await rij(f.een)).filter(x => x.soort === soort && x.id === id);
  assert.deepEqual([r.length, r[0].codenaam, r[0].tekst.includes(tekst), r[0].redenen], [1, maker.codenaam, true, ['Gestolen werk']]);
  assert.ok(!JSON.stringify(r).includes(melder.codenaam) && !/user-\d/.test(JSON.stringify(r)), 'de medewerker ziet niet wie meldde, en geen sleutel');
  const had = (await post(melder, 'Uw melding is bekeken')).length;
  assert.equal((await beslis(soort, id, 'weghalen', f.een)).status, 200);
  assert.equal(await staat(), false, 'het is weg');
  assert.equal((await post(melder, 'Uw melding is bekeken')).length, had + 1, 'de melder hoort de uitkomst');
  assert.equal((await f.post('/api/bezwaar', { soort, id, tekst: BEZWAAR }, melder.token)).status, 404, 'bezwaar is van de maker');
  await f.ok('/api/bezwaar', { soort, id, tekst: BEZWAAR }, maker.token);
  assert.equal((await beslis(soort, id, 'terugzetten', f.een)).status, 403, 'niet wie het eerst besloot');
  assert.equal((await beslis(soort, id, 'terugzetten', f.twee)).status, 200);
  assert.equal(await staat(), true, 'het staat er weer');
}

const wav = () => { const b = Buffer.alloc(44 + 800); b.write('RIFF', 0); b.writeUInt32LE(36 + 800, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34);
  b.write('data', 36); b.writeUInt32LE(800, 40); return b; };
async function nummer(titel) {
  const r = await fetch(f.base + '/api/muziek/bestand', { method: 'POST', body: wav(), headers: { Authorization: 'Bearer ' + maker.token, 'Content-Type': 'audio/wav',
    'Idempotency-Key': 'inhoudmelding-' + titel.replace(/\W/g, '') + '-0001', 'X-RTG-Bestandsnaam': 'a.wav', 'X-RTG-Titel': encodeURIComponent(titel), 'X-RTG-Eigenwerk': 'ja' } });
  const d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); return d.nummer.id;
}
const inFeed = async id => (await f.ok('/api/muziek/feed', {}, melder.token)).nummers.some(n => n.id === id);

test('RTG Sound: melden, weghalen, bezwaar en terug, met de luisterkaart dicht', async () => {
  const id = await nummer('Avond aan zee');
  const kaart = (await f.ok('/api/muziek/bestand-ticket', { id }, melder.token)).src;
  assert.equal((await f.post('/api/muziek/meld', { id, reden: '' }, melder.token)).status, 400);
  assert.equal((await f.post('/api/muziek/meld', { id, reden: 'x' }, maker.token)).status, 400, 'niet je eigen nummer');
  assert.equal((await f.post('/api/muziek/meld', { id: 'bestaatniet', reden: 'x' }, melder.token)).status, 404);
  for (let i = 0; i < 2; i++) await f.ok('/api/muziek/meld', { id, reden: 'Gestolen werk' }, melder.token); // twee keer tikken is een melding
  await heleLus('nummer', id, async () => {
    const er = await inFeed(id);
    if (!er) assert.equal((await fetch(f.base + kaart)).status, 404, 'een eerder geopende luisterkaart speelt niet door');
    return er;
  }, 'Avond aan zee');
  const src = (await f.ok('/api/muziek/bestand-ticket', { id }, melder.token)).src;
  assert.equal((await fetch(f.base + src)).status, 200, 'het bestand is bewaard gebleven');
});

test('de Zaal: een uitgave komt terug met haar reacties, en een reactie apart', async () => {
  const stuk = (await f.ok('/api/muziek/maak', { naam: 'Nachttrein' }, maker.token)).track.id;
  await f.ok('/api/muziek/bewaar', { id: stuk, klaar: true }, maker.token);
  const id = (await f.ok('/api/muziek/uitgeven', { id: stuk }, maker.token)).uitgave.id;
  const rid = (await f.ok('/api/muziek/uitgave/reageer', { id, tekst: 'Dank jullie wel' }, maker.token)).reactie.id;
  const reacties = async wie => (await f.ok('/api/muziek/uitgave/reacties', { id }, wie.token)).reacties;
  assert.ok(!/user-\d|"key"/.test(JSON.stringify(await reacties(melder))), 'de sleutel van de schrijver gaat niet naar buiten');
  assert.deepEqual([(await reacties(maker))[0].vanMij, (await reacties(melder))[0].vanMij], [true, undefined]);
  await f.ok('/api/muziek/uitgave/meld', { id, reactie: rid, reden: 'Gestolen werk' }, melder.token);
  await heleLus('uitgavereactie', id + '-' + rid, async () => (await reacties(melder)).some(r => r.id === rid), 'Dank jullie wel');
  await f.ok('/api/muziek/uitgave/meld', { id, reden: 'Gestolen werk' }, melder.token);
  await heleLus('uitgave', id, async () => (await f.ok('/api/muziek/zaal', {}, melder.token)).uitgaven.some(u => u.id === id), 'Nachttrein');
  assert.equal((await reacties(melder)).length, 1, 'met de reactie eronder');
});

test('het prikbord: alleen een lid van de groep meldt, en een blokkade verraadt niets', async () => {
  const groep = (await f.ok('/api/genootschap/richt-op', { naam: 'De Zeilers', soort: 'openbaar' }, maker.token)).groep.id;
  await f.ok('/api/genootschap/binnen', { groep }, melder.token);
  await f.ok('/api/genootschap/prik', { groep, tekst: 'Zaterdag varen we uit.' }, maker.token);
  const bord = async () => (await f.ok('/api/genootschap/prikbord', { groep }, melder.token)).berichten;
  const id = (await bord())[0].id;
  await f.ok('/api/genootschap/reageer', { groep, id, tekst: 'Neem een trui mee.' }, maker.token);
  const rid = (await bord())[0].reacties[0].id, meld = (lijf, wie) => f.post('/api/genootschap/meld', { groep, id, reden: 'Gestolen werk', ...lijf }, wie.token);
  // ZAKT OP: prikbord.meld zonder de poort
  const buiten = await meld({}, derde), onbekend = await meld({ id: 1 }, melder);
  assert.ok(buiten.status >= 400 && onbekend.status >= 400);
  assert.equal((await meld({ reactieId: rid }, melder)).status, 200);
  const r = (await rij(f.een)).find(x => x.soort === 'prikbord');
  assert.ok(!JSON.stringify(r).includes('De Zeilers'), 'de medewerker ziet niet van welk genootschap het is');
  await heleLus('prikbord', [groep, id, rid].join('-'), async () => (await bord())[0].reacties.some(x => x.id === rid), 'Neem een trui mee');
  assert.equal((await meld({}, melder)).status, 200);
  await heleLus('prikbord', [groep, id].join('-'), async () => (await bord()).some(x => x.id === id), 'Zaterdag varen');
});

test('een gezinslid meldt via de gezinsdeur en leest de uitkomst op zijn eigen bord', async () => {
  const groep = (await f.ok('/api/genootschap/richt-op', { naam: 'De Tuinders', soort: 'openbaar' }, maker.token)).groep.id;
  await f.ok('/api/genootschap/prik', { groep, tekst: 'Zaadjes te koop.' }, maker.token);
  const lijf = { gezinsnaam: 'Familie Meld', naam: 'Ouder', pin: '1234', bevoegdGezin: true, privacyAkkoord: true, geboortedatum: '1985-03-03' };
  const fam = await f.ok('/api/foundation/gezin/maak', lijf), wie = { code: fam.code, token: fam.token };
  const profiel = async rol => { const m = await f.ok('/api/foundation/gezin/profiel/maak', { ...wie, naam: 'Een ' + rol, rol });
    return { code: fam.code, token: (await f.ok('/api/foundation/gezin/profiel/kies', { ...wie, profielId: m.profiel.id })).token }; };
  const kind = await profiel('kind'), partner = await profiel('ouder');
  const meld = (w, extra) => f.post('/api/rtf/genootschap/meld', { ...w, groep, id, reden: 'Gestolen werk', ...extra });
  let id = 1;
  assert.ok((await meld(wie)).status >= 400, 'nog geen lid van de groep');
  await f.ok('/api/rtf/genootschap/binnen', { ...wie, groep });
  id = (await f.ok('/api/rtf/genootschap/prikbord', { ...wie, groep })).berichten[0].id;
  assert.equal((await meld(kind)).status, 403);
  assert.equal((await meld(wie, { reden: '' })).status, 400);
  for (let i = 0; i < 2; i++) assert.equal((await meld(wie)).status, 200);
  const r = (await rij(f.een)).filter(x => x.soort === 'prikbord' && x.id === groep + '-' + id);
  assert.deepEqual([r.length, r[0].melders, /rtf:/.test(JSON.stringify(r)) || JSON.stringify(r).includes(fam.code)], [1, 1, false]);
  assert.equal((await beslis('prikbord', r[0].id, 'weghalen', f.een)).status, 200);
  const bord = async w => (await (await fetch(f.base + '/api/foundation/gezin/' + w.code + '/berichten', { headers: { Authorization: 'Bearer ' + w.token } })).json()).berichten
    .filter(b => /melding is bekeken/.test(b.tekst));
  // ZAKT OP: routes/kantoren/moderatie.js met alleen kern.notify
  assert.match((await bord(wie))[0].tekst, /Het is weggehaald/);
  assert.equal((await bord(partner)).length, 0, 'een ander gezinslid leest niet dat hij meldde');
});

test('een genootschap dat ophoudt neemt zijn open meldingen mee, en niet die van een ander', async () => {
  const maakGroep = async naam => { const groep = (await f.ok('/api/genootschap/richt-op', { naam, soort: 'openbaar' }, maker.token)).groep.id;
    await f.ok('/api/genootschap/binnen', { groep }, melder.token);
    for (const tekst of ['Eerste bericht', 'Tweede bericht']) await f.ok('/api/genootschap/prik', { groep, tekst }, maker.token);
    const ids = (await f.ok('/api/genootschap/prikbord', { groep }, melder.token)).berichten.map(b => b.id);
    for (const id of ids) await f.ok('/api/genootschap/meld', { groep, id, reden: 'Gestolen werk' }, melder.token);
    return { groep, ids }; };
  const weg = await maakGroep('De Opheffers'), blijft = await maakGroep('De Blijvers');
  assert.equal((await beslis('prikbord', weg.groep + '-' + weg.ids[0], 'weghalen', f.een)).status, 200);
  for (const w of [melder, maker]) await f.ok('/api/genootschap/vertrek', { groep: weg.groep }, w.token);
  // ZAKT OP: uittreden.js zonder plekWeg
  const ids = (await rij(f.een)).filter(x => x.soort === 'prikbord').map(x => x.id);
  assert.equal(ids.filter(i => i.startsWith(weg.groep + '-')).length, 0);
  assert.equal(ids.filter(i => i.startsWith(blijft.groep + '-')).length, 2);
});

test('wissen neemt ook mee wat was weggehaald, en laat niet staan wie meldde', async () => {
  const id = await nummer('Heel herkenbare titel');
  await f.ok('/api/muziek/meld', { id, reden: 'Gestolen werk' }, melder.token);
  assert.equal((await beslis('nummer', id, 'weghalen', f.een)).status, 200);
  await f.ok('/api/bezwaar', { soort: 'nummer', id, tekst: BEZWAAR }, maker.token);
  assert.equal((await f.post('/api/privacy/delete', {}, maker.token)).status, 200);
  // ZAKT OP: vergeten/eigenladen.js zonder inhoudMeldingen
  assert.ok(!(await rij(f.twee)).some(x => x.id === id));
});
