'use strict';
/* HET LOG EN DE GC-DUMP VAN EEN BEPROEVING STAAN NAAST DE DATAMAP, NIET ERIN.

   De server weigert een datamap waar al iets in staat terwijl store.db
   ontbreekt (server/db/sqlite-bron.js: een gebruikte map zonder store is geen
   verse installatie). De Beproeving en tot-crash openden hun serverlog voor de
   start in precies die map, en kwamen daardoor nooit meer op: de weekronde zou
   na negentig seconden zakken op "de wegwerpserver kwam niet op", zonder een
   enkele route te hebben gemeten. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { proefmap } = require('../scripts/lib/wegwerpserver');

const WORTEL = path.join(__dirname, '..');
function bronstand(datamap) {
  const r = spawnSync(process.execPath, ['-e',
    "try { console.log(JSON.stringify(require('./server/db/sqlite-bron').onderzoek())); } catch (e) { console.log(JSON.stringify({ fout: e.message })); }"],
  { cwd: WORTEL, encoding: 'utf8', env: { ...process.env, RTG_DATA_DIR: datamap, DATABASE_URL: '', PG_URL: '' } });
  return JSON.parse(r.stdout.trim().split('\n').pop());
}

test('een geopend serverlog en een GC-dump maken de datamap niet gebruikt', () => {
  const m = proefmap('proefmaptoets');
  try {
    fs.closeSync(fs.openSync(m.log, 'a'));
    fs.writeFileSync(m.gc, '{}');
    assert.deepEqual(bronstand(m.datamap), { vers: true });
    /* De ijking: hetzelfde log in de datamap weigert de server wel. */
    fs.mkdirSync(m.datamap, { recursive: true });
    fs.writeFileSync(path.join(m.datamap, 'server.log'), '');
    assert.match(bronstand(m.datamap).fout, /Store ontbreekt naast bestaande opslaginhoud/);
  } finally { fs.rmSync(m.wortel, { recursive: true, force: true }); }
});

test('de Beproeving en tot-crash halen hun map, log en GC-dump uit proefmap', () => {
  for (const naam of ['beproeving.js', 'tot-crash.js']) {
    const bron = fs.readFileSync(path.join(WORTEL, 'scripts', naam), 'utf8');
    assert.match(bron, /= proefmap\('/, naam);
    assert.doesNotMatch(bron, /path\.join\([^)]*'(?:server\.log|gc\.json)'\)/, naam + ' legt zijn log of dump zelf neer');
  }
});
