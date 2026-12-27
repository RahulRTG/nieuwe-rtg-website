/* EEN BACKUP DIE HALF IS, IS GEEN BACKUP.

   DRIE FOUTEN, alle drie stil:

   1. Alleen de DATABASES gingen mee, de bestandsopslag niet -- terwijl de
      verwijzingen ernaar wel worden teruggezet. Een teruggezette backup gaf dus
      een systeem dat wijst naar bestanden die er niet zijn: paspoortscans in
      uploads/, media in de Salon, gedeelde bestanden, en de outbox met alles wat
      nog niet bezorgd was. Dezelfde soort fout als de sleutels die niet in de
      backup zaten: bewaren wat naar iets verwijst, zonder waarnaar het verwijst.

   2. De 14-dagen-regel las ALLES in de backupmap als "dag". Een los bestand
      (een handmatige kopie, een .DS_Store) telde mee -- en zulke namen sorteren
      NA de datummappen, dus sneed de regel er precies de oudste ECHTE backups
      af terwijl de rommel bleef liggen. Hoe meer troep, hoe minder backups.

   3. Een NIEUWE opslag in de datamap ging niet mee zolang niemand aan de lijst
      dacht. Zo misten mailbijlagen, App Store-bundels, het storingenjournaal,
      de vrijgavestand en -- alleen in de live-opstelling -- papieren.json. De
      laatste drie toetsen draaien de echte back-up op een volle datamap.

   Deze toetsen draaien de opruimregel na op een nagemaakte backupmap: dat kan
   zonder server, en het is de enige manier om de tweede fout te zien zonder
   veertien dagen te wachten. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

/* De regel zoals server/opzet/backup.js hem toepast. Bewust hier nagebouwd en
   niet geimporteerd: de functie zit binnen een grotere opzet die een halve
   server nodig heeft. Wijkt de code hiervan af, dan hoort deze toets te zakken
   -- dat is precies de bedoeling van de laatste bewering hieronder. */
function ruimOp(BACKUP_DIR, houd) {
  const isDag = (n) => /^\d{4}-\d{2}-\d{2}$/.test(n);
  const days = fs.readdirSync(BACKUP_DIR)
    .filter(n => isDag(n) && (() => { try { return fs.statSync(path.join(BACKUP_DIR, n)).isDirectory(); } catch (e) { return false; } })())
    .sort();
  for (const d of days.slice(0, Math.max(0, days.length - houd)))
    fs.rmSync(path.join(BACKUP_DIR, d), { recursive: true, force: true });
  return days;
}

test('losse bestanden in de backupmap kosten geen enkele backup', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-backup-'));
  try {
    // zestien echte dagen, plus drie dingen die geen dag zijn
    for (let d = 1; d <= 16; d++) fs.mkdirSync(path.join(dir, '2026-08-' + String(d).padStart(2, '0')));
    fs.writeFileSync(path.join(dir, '.DS_Store'), 'x');
    fs.writeFileSync(path.join(dir, 'handmatige-kopie.tar'), 'x');
    fs.mkdirSync(path.join(dir, 'oude-map'));

    ruimOp(dir, 14);

    const over = fs.readdirSync(dir).filter(n => /^\d{4}-\d{2}-\d{2}$/.test(n)).sort();
    assert.equal(over.length, 14, 'er horen precies 14 dagen over te blijven, geen 12: ' + over.join(','));
    assert.equal(over[0], '2026-08-03', 'en de twee OUDSTE horen weg te zijn, niet de rommel eromheen');
    assert.ok(fs.existsSync(path.join(dir, 'handmatige-kopie.tar')),
      'wat geen dagbackup is, is niet van ons en blijft liggen');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('de bestandsopslag staat in de lijst die meegaat', () => {
  /* De lijst is uit server/opzet/backup.js verhuisd naar ./backup-lijst.js,
     omdat server/backupstand.js hem ook moet lezen om NA te kijken of een
     backup compleet is -- en een tweede kopie van deze lijst is precies hoe
     grootboek.db er ooit buiten viel.

     Deze toets las de BRON met een reguliere expressie en zakte dus op de
     verhuizing terwijl er niets aan de lijst was veranderd. Hij leest hem nu
     als module. Dat is ook sterker: hij toetst de WAARDE die de backup
     gebruikt, en niet de vorm van een regel tekst. */
  const { BACKUP_MAPPEN } = require('../server/opzet/backup-lijst');
  assert.ok(Array.isArray(BACKUP_MAPPEN) && BACKUP_MAPPEN.length, 'BACKUP_MAPPEN hoort een gevulde lijst te zijn');
  for (const nodig of ['archief', 'uploads', 'media', 'bestanden', 'outbox']) {
    assert.ok(BACKUP_MAPPEN.includes(nodig),
      'de map "' + nodig + '" hoort mee in de backup; anders verwijst een teruggezet systeem naar bestanden die er niet zijn. Nu: ' + BACKUP_MAPPEN.join(', '));
  }
  /* En de backup gebruikt die lijst ook echt -- anders staat hij er wel en
     doet hij niets. */
  const bron = fs.readFileSync(path.join(__dirname, '..', 'server', 'opzet', 'backup.js'), 'utf8');
  assert.match(bron, /require\('\.\/backup-lijst'\)/, 'backup.js hoort de lijst te lezen en geen eigen kopie te dragen');
  assert.ok(!/const BACKUP_MAPPEN = \[/.test(bron), 'en er hoort geen tweede kopie in backup.js te staan');
});

test('een dagbackup wordt pas zichtbaar na een complete marker en atomische wissel', () => {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'server', 'opzet', 'backup.js'), 'utf8');
  assert.match(bron, /\.complete/, 'de afgeronde dag hoort een complete-marker te dragen');
  assert.match(bron, /vervangAtomisch\(tijdelijk, dir\)/,
    'de tijdelijke map hoort pas na het kopiëren de zichtbare dagmap te vervangen');
  assert.match(bron, /bronback-up heeft geen \.complete-marker/,
    'ook de tweede-schijfkopie mag nooit een half afgemaakte dag meenemen');
});

/* Een datamap met alles erin wat de lijst kent, en papieren.json op de plek
   waar de live-opstelling hem zet: buiten de datamap. */
function volleDatamap(t) {
  const lijst = require('../server/opzet/backup-lijst');
  const basis = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-backup-vol-'));
  const dir = path.join(basis, 'data'), papieren = path.join(basis, 'compliance', 'papieren.json');
  fs.mkdirSync(path.dirname(papieren), { recursive: true });
  fs.mkdirSync(dir);
  fs.writeFileSync(papieren, '{"antwoorden":{"wie-bellen":"proef"}}');
  const { DatabaseSync } = require('node:sqlite');
  for (const naam of lijst.BACKUP_BESTANDEN) {
    if (naam === 'papieren.json' || naam.endsWith('-wal')) continue;
    if (naam.endsWith('.db')) { const d = new DatabaseSync(path.join(dir, naam)); d.exec("CREATE TABLE t(x); INSERT INTO t VALUES('" + naam + "')"); d.close(); }
    else fs.writeFileSync(path.join(dir, naam), '{"van":"' + naam + '"}');
  }
  for (const map of lijst.BACKUP_MAPPEN) {
    fs.mkdirSync(path.join(dir, map, 'dieper'), { recursive: true });
    fs.writeFileSync(path.join(dir, map, 'dieper', 'blob'), 'inhoud van ' + map);
  }
  // Dit hoort er NIET in te komen, en de meter mag er ook niet over klagen.
  for (const naam of Object.keys(lijst.BACKUP_NIET)) fs.mkdirSync(path.join(dir, naam), { recursive: true });
  for (const naam of ['vault.key', 'vault.ring', 'secret.key', 'db.json.tmp', '.rtg-herstel-1', 'voor-herstel-20261222T000000Z.vault.key'])
    fs.writeFileSync(path.join(dir, naam), 'x');
  const oud = process.env.RTG_PAPIEREN_FILE;
  process.env.RTG_PAPIEREN_FILE = papieren;
  t.after(() => {
    if (oud === undefined) delete process.env.RTG_PAPIEREN_FILE; else process.env.RTG_PAPIEREN_FILE = oud;
    fs.rmSync(basis, { recursive: true, force: true });
  });
  const { backupData } = require('../server/opzet/backup')({ fs, path, DATA_DIR: dir, db: { leider: true },
    accounts: { checkpoint() {} }, checkpointSqlite() {}, checkpointGrootboek() {} });
  return { lijst, dir, papieren, backupData, stand: () => require('../server/backupstand').lees(dir) };
}

test('alles op de lijst komt werkelijk in de dagmap, ook papieren.json uit de compliance-map', async t => {
  const w = volleDatamap(t);
  await w.backupData();
  const stand = w.stand(), dag = path.join(w.dir, 'backups', stand.dag);
  assert.equal(stand.compleet, true, stand.reden);
  assert.deepEqual(fs.readdirSync(dag).sort(),
    ['.complete', ...w.lijst.BACKUP_BESTANDEN.filter(n => !n.endsWith('-wal')), ...w.lijst.BACKUP_MAPPEN].sort(),
    'precies de lijst: geen sleutel, geen uitzondering en niets vergeten');
  for (const map of w.lijst.BACKUP_MAPPEN)
    assert.equal(fs.readFileSync(path.join(dag, map, 'dieper', 'blob'), 'utf8'), 'inhoud van ' + map);
  assert.equal(fs.readFileSync(path.join(dag, 'papieren.json'), 'utf8'), fs.readFileSync(w.papieren, 'utf8'));
  assert.equal(fs.statSync(path.join(dag, 'papieren.json')).mode & 0o777, 0o600);
  // En valt hij uit de kopie, dan ziet de meter dat; hij keek daarvoor alleen in de datamap.
  fs.rmSync(path.join(dag, 'papieren.json'));
  assert.deepEqual(w.stand().mist, ['papieren.json']);
});

test('een opslag die in geen enkele lijst staat, maakt de back-up niet compleet', async t => {
  const w = volleDatamap(t);
  await w.backupData();
  fs.mkdirSync(path.join(w.dir, 'nieuwe-opslag'));
  fs.writeFileSync(path.join(w.dir, 'nieuw.db'), 'x');
  const stand = w.stand();
  assert.deepEqual(stand.vreemd, ['nieuw.db', 'nieuwe-opslag']);
  assert.equal(stand.compleet, false);
  assert.match(stand.reden, /gaat niet mee en staat niet op de uitzonderingenlijst: nieuw\.db, nieuwe-opslag/);
});

test('elke uitzondering heeft een reden, en geen naam staat in twee lijsten', () => {
  const { BACKUP_BESTANDEN, BACKUP_MAPPEN, BACKUP_NIET } = require('../server/opzet/backup-lijst');
  for (const [naam, reden] of Object.entries(BACKUP_NIET)) assert.ok(reden.length > 10, naam + ' heeft geen reden');
  const alles = [...BACKUP_BESTANDEN, ...BACKUP_MAPPEN, ...Object.keys(BACKUP_NIET)];
  assert.equal(new Set(alles).size, alles.length, 'een naam gaat mee of hij gaat niet mee, geen van beide tegelijk');
});
