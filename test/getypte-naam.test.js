/* Een codenaam wordt getypt, en de ledengids let niet op hoofdletters. Een rekening, een
   betaalverzoek en een gedeeld bestand hangen wel aan de precieze naam: wie "bosuil" typte,
   stuurde zijn geld naar een rekening van niemand. Hier staat de echte Pay-kern ernaast. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');

const LEDEN = { 'vos 1a': { key: 'k-vos', codename: 'Vos 1A' }, 'bosuil 2b': { key: 'k-uil', codename: 'Bosuil 2B' } };
const keyVanCodenaam = async c => LEDEN[String(c).trim().toLowerCase()] || null;
const schoon = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200);
function pay(data = {}) {
  const db = { data: { paySaldi: { 'lid:Vos 1A': 5000, 'extern:oplaad': -5000 }, ...data } }, save = () => {};
  const betaalOpdrachten = require('../server/kern/betaalopdracht')({ d: () => db.data, save, crypto, nu: Date.now, log: { warn() {} },
    railInzenden: async () => ({ id: 'rail-1', status: 'ingepland' }) });
  const { pay: p } = require('../server/kern/pay')({ db, save, bijeen: w => w(), vrijgave: require('../scripts/lib/proefvrijgave').proefVrijgave(), crypto, schoon, betaal: { AANBIEDER: 'simulatie' }, keyVanCodenaam,
    sseToCustomer() {}, betaalOpdrachten, payBoekingenVoegToe: require('../server/kern/pay/loshistorie')(db) });
  return { db, p };
}

test('geld sturen komt aan, hoe de naam ook is getypt, en nooit op een rekening van niemand', async () => {
  const { db, p } = pay();
  const r = await p.stuur({ van: 'Vos 1A', aanCodenaam: 'bosuil 2b', centen: 1000, idem: 'a' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(db.data.paySaldi['lid:Bosuil 2B'], 1000);
  assert.equal(db.data.paySaldi['lid:bosuil 2b'], undefined);
  assert.equal((await p.stuur({ van: 'Vos 1A', aanCodenaam: 'vos 1a', centen: 100, idem: 'b' })).status, 400, 'aan jezelf, in kleine letters');
  assert.ok((await p.stuur({ van: 'Vos 1A', aanCodenaam: 'bosuil 2b', centen: 1000, idem: 'a' })).ok);
  assert.equal(db.data.paySaldi['lid:Bosuil 2B'], 1000, 'een herhaling boekt niet nog eens');
});

test('een betaalverzoek komt bij het lid, en twee schrijfwijzen zijn een mens', async () => {
  const { p } = pay();
  const r = await p.verzoekMaak({ van: 'Vos 1A', aan: ['bosuil 2b', 'BOSUIL 2B'], perCenten: 300, idem: 'a' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(r.verzoeken.map(v => v.aan), ['Bosuil 2B']);
});

test('tegoed op naam gaat naar het lid uit de gids', async () => {
  const { p } = pay();
  const r = await p.tegoedKoop({ codenaam: 'Vos 1A', centen: 500, aanCodenaam: 'bosuil 2b', idem: 'a' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.tegoed.aan, 'Bosuil 2B');
});

test('een blokkade houdt een betaalverzoek tegen en verklapt zichzelf niet', async () => {
  const { p } = pay({ blocks: [{ door: 'k-uil', doel: 'k-vos' }] });
  const vraag = aan => p.verzoekMaak({ van: 'Vos 1A', aan: [aan], perCenten: 300 });
  const geblokkeerd = await vraag('Bosuil 2B'), onbekend = await vraag('Niemand');
  assert.equal(geblokkeerd.status, 404);
  assert.equal(geblokkeerd.error.replace('Bosuil 2B', 'X'), onbekend.error.replace('Niemand', 'X'));
});

test('tussen leden met een blokkade komt geld aan, maar geen tekst', async () => {
  for (const blocks of [[], [{ door: 'k-uil', doel: 'k-vos' }], [{ door: 'k-vos', doel: 'k-uil' }]]) {
    const { db, p } = pay({ blocks });
    const r = await p.stuur({ van: 'Vos 1A', aanCodenaam: 'bosuil 2b', centen: 1000, oms: 'vervelende tekst', idem: 'a' });
    const t = await p.tegoedKoop({ codenaam: 'Vos 1A', centen: 500, aanCodenaam: 'Bosuil 2B', oms: 'vervelende tekst', idem: 'b' });
    const podium = await p.stuur({ van: 'Vos 1A', aanCodenaam: 'Bosuil 2B', centen: 100, oms: 'Podium · kaartje', soort: 'podium', idem: 'c' });
    for (const x of [r, t, podium]) assert.ok(x.ok, JSON.stringify(x));
    assert.equal(db.data.paySaldi['lid:Bosuil 2B'], 1100, 'het geld komt altijd aan');
    const bijUil = JSON.stringify([p.overzicht('Bosuil 2B'), t.tegoed]);
    assert.equal(bijUil.includes('vervelende tekst'), !blocks.length);
    assert.ok(bijUil.includes('Podium · kaartje'), 'wat RTG zelf schrijft blijft staan');
  }
});

test('een gedeeld bestand opent ook als de naam klein is getypt, en de ander hoort het', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), seintjes = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-getypt-'));
  try {
    const db = { data: {} }, naam = k => (Object.values(LEDEN).find(x => x.key === k) || {}).codename;
    const k = require('../server/kern/bestanden').maakBestanden({ db, save() {}, bijeen: w => w(), crypto, schoon, keyVanCodenaam, codenaamVan: naam,
      sseToCustomer: (key, soort) => seintjes.push([key, soort]), dir });
    const op = await k.bestandenUpload('k-vos', { naam: 'brief.txt', dataUrl: 'data:text/plain;base64,aGFsbG8=' });
    const id = (op.bestand || op.item || op).id;
    assert.ok(id, JSON.stringify(op));
    assert.deepEqual((await k.bestandenDeel('k-vos', id, 'bosuil 2b', true)).gedeeldMet, ['Bosuil 2B']);
    assert.ok(!k.bestandenHaal('k-uil', id).error);
    assert.deepEqual(seintjes, [['k-uil', 'bestanden']]);
    assert.equal((await k.bestandenDeel('k-vos', id, 'vos 1a', true)).status, 400);
    assert.deepEqual((await k.bestandenDeel('k-vos', id, 'bosuil 2b', false)).gedeeldMet, []);
    assert.ok(k.bestandenHaal('k-uil', id).error, 'ingetrokken');
    db.data.blocks = [{ door: 'k-uil', doel: 'k-vos' }];
    assert.equal((await k.bestandenDeel('k-vos', id, 'Bosuil 2B', true)).status, 404);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
