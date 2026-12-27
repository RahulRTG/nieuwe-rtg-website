/* Geladen boekingen blijven beschikbaar boven de bestaande kap: een kopie in
   archief/ wordt door de agenda en herhaalpaden niet gelezen. Geen bestaande
   eindstatus bewijst veilige uitzetbaarheid. Dit is verliespreventie, geen
   opgelost schaalprobleem of herstel van eerder uitgezette rijen.

   De bestaande archief-, aanvul- en schijffoutbewijzen blijven bij dezelfde
   tx-eigenaar beproefd via directBetalingen, waarvan het kapcontract ongewijzigd
   blijft. Beide caps staan alleen in dit toetsproces op 5.
   Draai los: node --test test/txkap.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA = process.env.RTG_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-txkap-'));
process.env.TX_BOEKINGEN_CAP = '5';
process.env.TX_DIRECTBETALINGEN_CAP = '5';
const { db } = require('../server/db');
/* Rechtstreeks uit server/db/tx -- zie test/txindex.test.js voor het waarom. */
const { boekingMetRef, boekingenVoegToe, directBetalingMetRef, directBetalingenVoegToe } = require('../server/db/tx');

const BESTAND = path.join(DATA, 'archief', 'boekingen-afgekapt.jsonl');
const maakB = i => ({ ref: 'RTG-C-' + i, supplierCode: 'PONTO', customerKey: 'user-1',
  bedrag: 100 + i, status: 'bevestigd', at: new Date().toISOString() });
const BETALINGBESTAND = path.join(DATA, 'archief', 'directBetalingen-afgekapt.jsonl');
const maakD = i => ({ ref: 'RTG-D-' + i, key: 'user-2', bedrag: 100 + i, at: new Date().toISOString() });
const gelezen = () => fs.readFileSync(BETALINGBESTAND, 'utf8').trim().split('\n').map(r => JSON.parse(r));

test('1. tot de grens blijft alles staan en wordt er niets weggeschreven', () => {
  db.data = { orders: [], boekingen: [] };
  for (let i = 0; i < 5; i++) boekingenVoegToe(maakB(i));
  assert.equal(db.data.boekingen.length, 5);
  assert.ok(boekingMetRef('RTG-C-0'), 'de oudste staat er gewoon nog');
  assert.equal(fs.existsSync(BESTAND), false, 'er is nog niets afgekapt');
});

test('2. boven de boekingenkap blijft ook de oudste bevestigde boeking geladen', () => {
  boekingenVoegToe(maakB(5));
  assert.equal(db.data.boekingen.length, 6, 'verliespreventie kan de bestaande kap overschrijden');
  assert.equal(boekingMetRef('RTG-C-0').bedrag, 100, 'de oudste blijft via de echte index beschikbaar');
  assert.equal(fs.existsSync(BESTAND), false, 'een ongelezen archiefkopie vervangt de boeking niet');
});

test('3. verdere toevoegingen verdringen geen eerdere geladen boekingen', () => {
  for (let i = 6; i < 9; i++) boekingenVoegToe(maakB(i));
  assert.equal(db.data.boekingen.length, 9);
  for (let i = 0; i < 9; i++) assert.equal(boekingMetRef('RTG-C-' + i).bedrag, 100 + i);
  assert.equal(fs.existsSync(BESTAND), false);
});

test('4. onbekende en afgeronde boekingen krijgen geen onbewezen archiefvrijgave', () => {
  db.data = { orders: [], boekingen: [] };
  const statussen = [undefined, 'afgerond', 'geweigerd', 'wacht-op-betaling', 'lopend', 'bevestigd'];
  for (const [i, status] of statussen.entries()) boekingenVoegToe({ ...maakB(i), status });
  assert.equal(db.data.boekingen.length, statussen.length);
  for (const [i, status] of statussen.entries()) assert.equal(boekingMetRef('RTG-C-' + i).status, status);
});

test('5. andere collectie archiveert de complete staart en vult volgende afkappingen aan', () => {
  db.data = { orders: [], boekingen: [], directBetalingen: [] };
  for (let i = 0; i < 5; i++) directBetalingenVoegToe(maakD(i));
  assert.equal(fs.existsSync(BETALINGBESTAND), false);
  directBetalingenVoegToe(maakD(5));
  assert.equal(db.data.directBetalingen.length, 5);
  assert.equal(directBetalingMetRef('RTG-D-0'), undefined);
  const regels = gelezen();
  assert.equal(regels.length, 1);
  assert.equal(regels[0].ref, 'RTG-D-0');
  assert.equal(regels[0].bedrag, 100, 'de hele rij, niet alleen de ref');
  for (let i = 6; i < 9; i++) directBetalingenVoegToe(maakD(i));
  assert.deepEqual(gelezen().map(x => x.ref), ['RTG-D-0', 'RTG-D-1', 'RTG-D-2', 'RTG-D-3']);
  assert.equal(db.data.directBetalingen.length, 5);
});

test('6. echte archiefschrijffout laat de af te kappen andere collectie volledig staan', () => {
  db.data = { orders: [], boekingen: [], directBetalingen: [] };
  const map = path.join(DATA, 'archief');
  fs.rmSync(map, { recursive: true, force: true });
  fs.writeFileSync(map, 'geen map');   // een BESTAND op de plek van de map: mkdir en open falen allebei
  try {
    for (let i = 0; i < 8; i++) directBetalingenVoegToe(maakD(i));
    assert.equal(db.data.directBetalingen.length, 8, 'geen kap zonder geslaagd archief');
    assert.equal(directBetalingMetRef('RTG-D-0').bedrag, 100, 'de oudste staat er nog gewoon');
  } finally {
    fs.rmSync(map, { force: true });
  }
});

test.after(() => { try { fs.rmSync(DATA, { recursive: true, force: true }); } catch (e) {} });
