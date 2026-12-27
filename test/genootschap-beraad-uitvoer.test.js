/* Eigen genootschap-uitvoer op de echte groeps- en beraadbronnen: eigen inbreng
   en besluitcontext gaan mee, verborgen stemmen en andermans inbreng niet.
   De HTTP-toets bewijst daarnaast de montage en de actuele sessiegrens. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer } = require('./helper');
const { merk } = require('./lib/merk-proef');

const goed = r => { assert.equal(r.ok, true, JSON.stringify(r)); return r; };

function wereld({ aantal = 3, gevoelig = false } = {}) {
  const db = { data: {} }, sess = k => ({ key: 'sleutel-' + k });
  const codenaamVan = k => 'Codenaam-' + k.replace('sleutel-', '');
  const keyVanCodenaam = c => ({ key: c.replace('Codenaam-', 'sleutel-') });
  const genootschap = require('../server/kern/genootschap')({ db, save() {}, codenaamVan, keyVanCodenaam });
  const beheer = require('../server/kern/genootschap/beheer')({ save() {}, codenaamVan, keyVanCodenaam, genootschap });
  const groep = goed(genootschap.richtOp(sess('a'), { naam: 'De eigen kring', soort: 'openbaar' })).groep.id;
  const leden = 'abcdef'.slice(0, aantal).split('');
  for (const k of leden.slice(1)) goed(genootschap.tredBinnen(sess(k), groep));
  goed(genootschap.pasAan(sess('a'), groep, { soort: 'geheim' }));
  let klok = Date.parse('2026-12-01T10:00:00Z');
  const beraad = require('../server/kern/beraad')({ db, save() {}, codenaamVan, genootschap, merk, nu: () => klok++ });
  const uitvoer = require('../server/kern/genootschap/uitvoer')({ genootschap, codenaamVan, beraadUitvoer: beraad.eigenUitvoer });
  const id = goed(beraad.open(sess('a'), { drager: { soort: 'genootschap', id: groep },
    vraag: 'Wanneer zingen we samen?', gevoelig, quorum: 1 })).beraad.id;
  return { db, sess, genootschap, beheer, groep, leden, beraad, uitvoer, id };
}

function stemming(w) {
  goed(w.beraad.voorstel(w.sess('b'), w.id, { tekst: 'We zingen op zaterdag 4 juli.' }));
  goed(w.beraad.naarStemmen(w.sess('a'), w.id));
  for (const k of w.leden) goed(w.beraad.stem(w.sess(k), w.id, k === 'b' ? 'tegen' : 'voor'));
}

test('eigen ingetrokken inbreng, bezwaar en open punt gaan mee zonder andermans tekst of identiteit', () => {
  const w = wereld();
  const eigen = goed(w.beraad.inbreng(w.sess('b'), w.id, { tekst: 'Ik zing de tweede stem.' }));
  goed(w.beraad.inbreng(w.sess('b'), w.id, { intrek: eigen.id }));
  goed(w.beraad.inbreng(w.sess('b'), w.id, { soort: 'bezwaar', tekst: 'Niet op zondag.' }));
  goed(w.beraad.inbreng(w.sess('b'), w.id, { soort: 'open-punt', tekst: 'Is de zaal toegankelijk?' }));
  const ander = goed(w.beraad.inbreng(w.sess('c'), w.id, { tekst: 'Andermans ingetrokken woorden.' }));
  goed(w.beraad.inbreng(w.sess('c'), w.id, { intrek: ander.id }));
  goed(w.beraad.inbreng(w.sess('a'), w.id, { tekst: 'Andermans zichtbare inbreng.' }));
  stemming(w);
  const andereGroep = goed(w.genootschap.richtOp(w.sess('b'), { naam: 'De andere kring', soort: 'geheim' })).groep.id;
  goed(w.beraad.open(w.sess('b'), { drager: { soort: 'genootschap', id: andereGroep }, vraag: 'Een andere geheime vraag?' }));
  const voor = JSON.stringify(w.db.data);
  const uit = goed(w.uitvoer.mijn(w.sess('b'), w.groep));
  assert.equal(uit.beraden.length, 1);
  const r = uit.beraden[0].rondes[0];
  assert.equal(r.inbreng[0].tekst, 'Ik zing de tweede stem.');
  assert.ok(r.inbreng[0].ingetrokken);
  assert.equal(r.bezwaren[0].tekst, 'Niet op zondag.');
  assert.equal(r.openPunten[0].tekst, 'Is de zaal toegankelijk?');
  assert.equal(r.voorstel.vanMij, true);
  assert.equal(r.mijnStem, 'tegen');
  assert.equal(r.uitslag, null, 'geen tussenstand tijdens het stemmen');
  assert.doesNotMatch(JSON.stringify(uit), /Andermans|andere geheime vraag|Codenaam-a|Codenaam-c|sleutel-|vanKey|"stemmen":\{/);
  assert.equal(JSON.stringify(w.db.data), voor, 'export verandert geen brongegevens');
  r.inbreng[0].tekst = 'Aangepast in de uitvoer';
  assert.equal(JSON.stringify(w.db.data), voor, 'export draagt geen schrijfverwijzing naar brongegevens');
  const beheerder = goed(w.uitvoer.mijn(w.sess('a'), w.groep));
  assert.equal(beheerder.beraden[0].doorMijGeopend, true);
  assert.doesNotMatch(JSON.stringify(beheerder.beraden), /Ik zing de tweede stem|Andermans ingetrokken woorden|Codenaam-b/);
});

for (const [naam, aantal, gevoelig, reden] of [
  ['kleine groep', 3, false, 'te-kleine-groep'],
  ['gevoelig beraad', 6, true, 'gevoelig'],
  ['gewone uitslag', 6, false, null]
]) test('besluituitvoer bewaart de zichtgrens bij ' + naam, () => {
  const w = wereld({ aantal, gevoelig });
  stemming(w);
  goed(w.beraad.sluit(w.sess('a'), w.id, {}));
  const uit = goed(w.uitvoer.mijn(w.sess('b'), w.groep)).beraden[0].rondes[0];
  const bron = goed(w.beraad.lees(w.sess('b'), w.id)).beraad.rondes[0];
  assert.deepEqual(uit.uitslag, bron.uitslag);
  assert.equal(uit.eindstand.stand, 'aangenomen');
  assert.equal(uit.voorstel.tekst, 'We zingen op zaterdag 4 juli.');
  assert.equal(uit.mijnStem, null, 'de eigen stem is bij het sluiten gewist');
  if (reden) {
    assert.equal(uit.uitslag.reden, reden);
    assert.equal('uitgebracht' in uit.uitslag, false);
  } else {
    assert.equal(uit.uitslag.getoond, true);
    assert.equal(uit.uitslag.uitgebracht, 6);
  }
  assert.doesNotMatch(JSON.stringify(uit), /sleutel-|Codenaam-|"door"|"stemmen":/);
});

test('heropenen behoudt de eigen historische ronde en slaat onbetrokken beraden over', () => {
  const w = wereld();
  stemming(w);
  goed(w.beraad.sluit(w.sess('a'), w.id, {}));
  const eerste = goed(w.uitvoer.mijn(w.sess('b'), w.groep)).beraden[0].rondes[0];
  goed(w.beraad.heropen(w.sess('a'), w.id, { reden: 'De zaal blijkt die dag niet beschikbaar.' }));
  goed(w.beraad.inbreng(w.sess('b'), w.id, { tekst: 'Dan een andere dag.' }));
  goed(w.beraad.open(w.sess('a'), { drager: { soort: 'genootschap', id: w.groep }, vraag: 'Een andere vraag zonder mijn inbreng?' }));
  const uit = goed(w.uitvoer.mijn(w.sess('b'), w.groep));
  assert.equal(uit.beraden.length, 1);
  assert.equal(uit.beraden[0].rondes.length, 2);
  assert.deepEqual(uit.beraden[0].rondes[0], eerste);
  assert.equal(uit.beraden[0].rondes[1].inbreng[0].tekst, 'Dan een andere dag.');
});

test('uitnodiging, vertrek en verwijderd lid geven geen exportrecht; bestaande terugkoppeling blijft', async () => {
  const w = wereld();
  stemming(w);
  goed(w.beraad.sluit(w.sess('a'), w.id, {}));
  goed(await w.genootschap.nodigUit(w.sess('a'), w.groep, 'Codenaam-z'));
  const niet = w.beraad.eigenUitvoer(w.sess('z'), w.groep);
  assert.equal(niet.status, 404);
  assert.deepEqual(niet, w.beraad.eigenUitvoer(w.sess('z'), 'onbekend'));
  assert.ok(w.uitvoer.mijn(w.sess('z'), w.groep).error);
  goed(w.genootschap.vertrek(w.sess('b'), w.groep));
  goed(await w.beheer.zetUit(w.sess('a'), w.groep, 'Codenaam-c'));
  for (const k of ['b', 'c']) {
    assert.ok(w.uitvoer.mijn(w.sess(k), w.groep).error);
    assert.equal(w.beraad.eigenUitvoer(w.sess(k), w.groep).status, 404);
    assert.equal(w.beraad.lees(w.sess(k), w.id).status, 404);
    assert.equal(w.beraad.mijn(w.sess(k)).terugkoppeling[0].eindstand, 'aangenomen');
  }
});

test('een ontbrekende beraadbron levert geen onvolledige succesvolle export', () => {
  const w = wereld();
  const fout = { status: 503, error: 'Beraad niet beschikbaar.' };
  const uitvoer = require('../server/kern/genootschap/uitvoer')({ genootschap: w.genootschap,
    codenaamVan: () => 'Eigen codenaam', beraadUitvoer: () => fout });
  assert.deepEqual(uitvoer.mijn(w.sess('b'), w.groep), fout);
});

test('HTTP eigen uitvoer gebruikt het beraad en de actuele sessie, ook na vertrek', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-beraad-uitvoer-'));
  let child;
  try {
    const gestart = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '' } });
    child = gestart.child;
    const post = async (pad, body, token) => {
      const r = await fetch(gestart.base + '/api' + pad, { method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify(body || {}) });
      return { status: r.status, body: await r.json() };
    };
    const aan = async n => {
      const r = await post('/auth/register', { name: 'Proeflid ' + n, email: 'uitvoer' + n + '@v.test',
        phone: '061234560' + n, password: 'geheim123', geboortedatum: '1990-06-06', tier: 'rtg' });
      assert.ok(r.body.token, JSON.stringify(r));
      return r.body.token;
    };
    const a = await aan(1), b = await aan(2), buiten = await aan(3);
    const groep = goed((await post('/genootschap/richt-op', { naam: 'De uitvoerkring', soort: 'openbaar' }, a)).body).groep.id;
    goed((await post('/genootschap/binnen', { groep }, b)).body);
    const id = goed((await post('/beraad/open', { drager: { soort: 'genootschap', id: groep }, vraag: 'Wanneer zingen we?' }, a)).body).beraad.id;
    goed((await post('/beraad/inbreng', { beraad: id, tekst: 'Ik zing de tweede stem.' }, b)).body);
    goed((await post('/beraad/inbreng', { beraad: id, tekst: 'Dit schreef de ander.' }, a)).body);
    goed((await post('/beraad/voorstel', { beraad: id, tekst: 'Samen op zaterdag 4 juli.' }, a)).body);
    goed((await post('/beraad/naar-stemmen', { beraad: id }, a)).body);
    goed((await post('/beraad/stem', { beraad: id, keuze: 'voor' }, b)).body);
    goed((await post('/beraad/sluit', { beraad: id }, a)).body);
    const uit = await post('/genootschap/mijn-uitvoer', { groep, key: 'andermans-sleutel' }, b);
    assert.equal(uit.status, 200);
    const ronde = goed(uit.body).beraden[0].rondes[0];
    assert.equal(ronde.inbreng[0].tekst, 'Ik zing de tweede stem.');
    assert.equal(ronde.voorstel.tekst, 'Samen op zaterdag 4 juli.');
    assert.equal(ronde.eindstand.stand, 'aangenomen');
    assert.equal(ronde.uitslag.reden, 'te-kleine-groep');
    assert.doesNotMatch(JSON.stringify(uit.body), /Dit schreef de ander|andermans-sleutel/);
    assert.equal((await post('/genootschap/mijn-uitvoer', { groep })).status, 401);
    assert.ok((await post('/genootschap/mijn-uitvoer', { groep }, buiten)).body.error);
    goed((await post('/genootschap/vertrek', { groep }, b)).body);
    assert.ok((await post('/genootschap/mijn-uitvoer', { groep }, b)).body.error);
    assert.equal((await post('/beraad/mijn', {}, b)).body.terugkoppeling[0].eindstand, 'aangenomen');
  } finally {
    if (child) child.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
