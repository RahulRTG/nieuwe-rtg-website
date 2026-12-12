/* De dossiergrens beschermt de gedeelde kern tegen naamoverschrijving en
   bewaart gevoelige waarden nooit in klaartekst als versleutelen mislukt. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const koppel = require('../server/opzet/rechterhand-dossier');

function opzet(t, cipher = crypto) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-dossiergrens-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const db = { data: {} }, opgeslagen = [];
  const logger = { middleware() {} }, kern = { logboek: logger };
  koppel(kern, { db, save() { opgeslagen.push(JSON.stringify(db.data)); }, crypto: cipher, DATA_DIR: dir });
  return { kern, db, opgeslagen, logger };
}

test('dossierfuncties overschrijven geen gedeelde kernnamen en hebben een gesloten interface', t => {
  const { kern, logger } = opzet(t);
  assert.equal(kern.logboek === logger, true, 'het dossier mag de verzoeklogger niet overschrijven');
  assert.deepEqual(Object.keys(kern).sort(), ['logboek', 'rechterhandDossier']);
  assert.equal(typeof kern.rechterhandDossier.logboek, 'function');
  assert.equal(typeof kern.rechterhandDossier.entourage, 'function');
  assert.ok(Object.isFrozen(kern.rechterhandDossier));
  assert.throws(() => { kern.rechterhandDossier.reisZet = () => {}; }, TypeError);
  const grens = require('../server/opzet/domeingrens').maakVoor(kern);
  assert.equal(grens('member').rechterhandDossier, kern.rechterhandDossier);
  assert.throws(() => grens('supplier').rechterhandDossier, /domeingrens/);
  assert.equal(grens('member').reisZet, undefined, 'de oude globale schrijffunctie bestaat niet meer');
});

test('een encryptiefout bewaart geen onversleuteld nalatenschapsdocument', t => {
  const cipher = { ...crypto, createCipheriv() { throw new Error('proef: encryptie niet beschikbaar'); } };
  const { kern, db, opgeslagen } = opzet(t, cipher);
  const geheim = 'uitsluitend voor mijn executeur: blauwe kluis';
  assert.throws(() => kern.rechterhandDossier.nlDoc('user-1', { titel: 'Testament', waar: geheim }), /encryptie|versleutel/i);
  assert.equal(JSON.stringify(db.data).includes(geheim), false);
  assert.deepEqual(opgeslagen, [], 'geen geslaagde opslag na een encryptiefout');
});

test('een encryptiefout laat een bestaande wens volledig ongewijzigd', t => {
  const cipher = { ...crypto };
  const { kern, opgeslagen } = opzet(t, cipher);
  const dossier = kern.rechterhandDossier;
  dossier.nlWens('user-1', { titel: 'Bestaand', tekst: 'De oorspronkelijke wens' });
  const voor = dossier.nalatenschap('user-1').wensen[0];
  const aantal = opgeslagen.length;
  cipher.createCipheriv = () => { throw new Error('proef: encryptie niet beschikbaar'); };
  assert.throws(() => dossier.nlWens('user-1', { id: voor.id, titel: 'Gewijzigd', tekst: 'Nieuwe inhoud' }), /versleutel/i);
  assert.deepEqual(dossier.nalatenschap('user-1').wensen[0], voor, 'ook de titel blijft intact bij encryptiefalen');
  assert.equal(opgeslagen.length, aantal);
});
