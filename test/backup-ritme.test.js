/* HOOGUIT VIER UUR KWIJT (besluit van de eigenaar, 27 december 2026).

   De app legt elke drie kwartier een kopie klaar en de sidecar maakt er elke drie
   uur een versleutelde set van. Zo vaak kan het alleen als een ronde goedkoop is
   zonder dat de back-up er slechter van wordt. Daarover gaan deze toetsen:

   1. de twee ritmes samen blijven onder de afspraak;
   2. binnen een dag wordt een ongewijzigd bestand niet opnieuw gekopieerd, een
      gewijzigd bestand wel, en elke dag staat los van de vorige;
   3. de vorige versie blijft staan terwijl de sidecar hem inpakt;
   4. een dag wordt pas uitgedund als de set die blijft echt heel is;
   5. alles narekenen gebeurt een keer per dag, en na een vondst opnieuw.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
   - het ritme van de app op anderhalf uur -> 1 ZAKT (RAAK)
   - de wijzigingstijd niet vergelijken, kopieren in plaats van koppelen, of
     koppelen aan het levende bestand -> 2 ZAKT (RAAK)
   - de vervangen versie meteen wissen, of een afgebroken wissel niet
     terugzetten -> 3 ZAKT (RAAK)
   - uitdunnen zonder de blijvende set na te rekenen, of ook in de laatste twee
     dagen -> 4 ZAKT (RAAK)
   - elke ronde alles narekenen, of na een vondst niet opnieuw -> 5 ZAKT (RAAK)
   - het begin van de app-ronde niet lezen -> 6 ZAKT (RAAK)

   Draai los: node --test test/backup-ritme.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const klok = require('../server/lib/klok');
const maakBackup = require('../server/opzet/backup');

const root = path.join(__dirname, '..');
const tekst = p => fs.readFileSync(path.join(root, p), 'utf8');
const SIDECAR = tekst('scripts/docker/backup.sh');
const UUR = 3600;

function wereld(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ritme-'));
  const oud = process.env.RTG_BACKUP_DIR;
  delete process.env.RTG_BACKUP_DIR;
  t.after(() => { if (oud === undefined) delete process.env.RTG_BACKUP_DIR; else process.env.RTG_BACKUP_DIR = oud;
    fs.rmSync(dir, { recursive: true, force: true }); });
  const zet = (rel, inhoud) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), inhoud); };
  zet('db.json', '{"a":1}'); zet('uploads/diep/scan', 'paspoort'); zet('media/foto', 'beeld'); zet('journaal/regels', 'een');
  // De echte klok, met een verschuiving die de toets zelf zet.
  let later = 0;
  const nu = klok.nu, datum = klok.datum;
  t.mock.method(klok, 'nu', () => nu() + later); t.mock.method(klok, 'datum', () => new Date(datum().getTime() + later));
  const { backupData } = maakBackup({ fs, path, DATA_DIR: dir, db: { leider: true }, accounts: { checkpoint() {} }, checkpointSqlite() {}, checkpointGrootboek() {} });
  const dagNu = () => klok.datum().toISOString().slice(0, 10);
  const in_ = (rel, dag = dagNu(), basis = path.join(dir, 'backups')) => path.join(basis, dag, rel);
  return { dir, zet, in_, dagNu, backupData, ronde: async () => assert.equal(await backupData(), true), later: ms => { later += ms; },
    // begin op een vast uur van de dag, zodat een ronde later niet over middernacht valt
    ochtend: () => { later += 86400000 - ((nu() + later) % 86400000) + 6 * UUR * 1000; } };
}
const ino = p => fs.statSync(p).ino;

test('1. de twee ritmes samen blijven onder vier uur, en alle plekken noemen hetzelfde ritme', () => {
  const interval = Number(/RTG_BACKUP_INTERVAL:=(\d+)\}/.exec(SIDECAR)[1]);
  assert.ok(interval + maakBackup.RITME_MS / 1000 < 4 * UUR, 'een set met de oudste kopie erin is ouder dan afgesproken');
  assert.ok(interval + UUR <= 4 * UUR, 'het alarm gaat pas na de afspraak');
  assert.ok(tekst('docker-compose.yml').includes('RTG_BACKUP_INTERVAL: ${RTG_BACKUP_INTERVAL:-' + interval + '}'));
  assert.match(tekst('deploy/live.env.example'), new RegExp('^RTG_BACKUP_INTERVAL=' + interval + '$', 'm'));
  assert.match(tekst('server/opzet/start.js'), /setInterval\(backupData, maakBackup\.RITME_MS\)/);
});

test('2. binnen een dag kopieert een ronde alleen het verschil, en elke dag staat los van de vorige', async t => {
  const w = wereld(t), tweede = path.join(w.dir, 'tweede-schijf');
  process.env.RTG_BACKUP_DIR = tweede;
  w.ochtend(); await w.ronde();
  const eerst = ['uploads/diep/scan', 'media/foto', 'journaal/regels'].map(f => ino(w.in_(f)));
  const eerstTweede = ino(w.in_('uploads/diep/scan', w.dagNu(), tweede));
  assert.notEqual(eerst[0], ino(path.join(w.dir, 'uploads/diep/scan')), 'nooit een koppeling naar het levende bestand');

  w.zet('media/foto', 'ander'); // even groot, later geschreven
  fs.utimesSync(path.join(w.dir, 'media/foto'), new Date(), new Date(Date.now() + 5000));
  w.zet('uploads/diep/nieuw', 'erbij'); w.zet('uploads/tijdelijk', 'x');
  w.later(45 * 60000); await w.ronde();
  assert.equal(ino(w.in_('uploads/diep/scan')), eerst[0], 'een ongewijzigd bestand wordt niet opnieuw geschreven');
  assert.equal(ino(w.in_('uploads/diep/scan', w.dagNu(), tweede)), eerstTweede, 'ook niet op de tweede schijf');
  assert.equal(fs.readFileSync(w.in_('media/foto'), 'utf8'), 'ander');
  assert.equal(fs.readFileSync(w.in_('media/foto', w.dagNu(), tweede), 'utf8'), 'ander');
  assert.equal(fs.readFileSync(w.in_('uploads/diep/nieuw'), 'utf8'), 'erbij');
  assert.notEqual(ino(w.in_('journaal/regels')), eerst[2], 'wat als geheel bij elkaar hoort, gaat elke ronde opnieuw mee');

  fs.rmSync(path.join(w.dir, 'uploads/tijdelijk'));
  w.later(45 * 60000); await w.ronde();
  assert.equal(fs.existsSync(w.in_('uploads/tijdelijk')), false, 'wat gewist is, staat niet meer in de nieuwste kopie');

  const vandaag = w.dagNu(), scan = ino(w.in_('uploads/diep/scan'));
  w.later(86400000); await w.ronde();
  assert.notEqual(ino(w.in_('uploads/diep/scan')), scan, 'een nieuwe dag is een eigen kopie');
  assert.equal(fs.readFileSync(w.in_('uploads/diep/scan', vandaag), 'utf8'), 'paspoort');
});

test('3. de vorige versie blijft twee uur staan voor wie hem net inpakt, en daarna niet', async t => {
  const w = wereld(t);
  w.ochtend(); await w.ronde();
  const vorige = () => fs.readdirSync(path.join(w.dir, 'backups')).filter(n => n.startsWith('.weg-'));
  w.zet('db.json', '{"a":2}');
  w.later(45 * 60000); await w.ronde();
  assert.equal(vorige().length, 1);
  assert.equal(fs.readFileSync(path.join(w.dir, 'backups', vorige()[0], 'db.json'), 'utf8'), '{"a":1}');
  // BAK-01 telt vanaf het begin van de ronde, en niet of de dag van vandaag is.
  const { lees } = require('../server/backupstand');
  assert.equal(lees(w.dir).vers, true);
  w.later(4 * UUR * 1000 + 1000);
  assert.deepEqual([lees(w.dir).ouderdom, lees(w.dir).vers], [0, false]);
  await w.ronde();
  assert.equal(vorige().length, 1, 'alleen de zojuist vervangen versie staat er nog');
  assert.equal(fs.readFileSync(path.join(w.dir, 'backups', vorige()[0], 'db.json'), 'utf8'), '{"a":2}');

  // Loopt de schijf vol, dan maakt de ronde eerst zelf ruimte.
  const vol = t.mock.method(fs, 'copyFileSync', () => { throw Object.assign(new Error('vol'), { code: 'ENOSPC' }); });
  const stil = t.mock.method(console, 'warn', () => {});
  w.later(3 * UUR * 1000);
  assert.equal(await w.backupData(), false);
  assert.equal(vorige().length, 0);
  vol.mock.restore();
  await w.ronde();

  // Een afgebroken wissel: de dag ligt opzij en er is geen nieuwe. Hij komt terug, ook als de ronde mislukt.
  fs.rmSync(path.join(w.dir, 'backups', vorige()[0]), { recursive: true });
  fs.renameSync(w.in_('.'), path.join(w.dir, 'backups', '.weg-' + klok.nu() + '-' + w.dagNu()));
  fs.writeFileSync(path.join(w.dir, 'rtg.db'), 'geen database');
  const { backupData } = maakBackup({ fs, path, DATA_DIR: w.dir, db: { leider: true }, accounts: { checkpoint() {} }, checkpointSqlite() {}, checkpointGrootboek() {} });
  assert.equal(await backupData(), false);
  assert.equal(stil.mock.callCount(), 2);
  assert.equal(fs.readFileSync(w.in_('db.json'), 'utf8'), '{"a":2}');

  // Hetzelfde vlak voor middernacht: de ronde van de volgende dag ziet gisteren ook nog.
  fs.rmSync(path.join(w.dir, 'rtg.db'));
  const gisteren = w.dagNu();
  fs.renameSync(w.in_('.'), path.join(w.dir, 'backups', '.weg-' + klok.nu() + '-' + gisteren));
  w.later(86400000); await w.ronde();
  assert.equal(fs.readFileSync(w.in_('db.json', gisteren), 'utf8'), '{"a":2}');
});

/* De echte functies uit de sidecar, met de echte bibliotheek eronder. */
const functie = naam => { const m = SIDECAR.match(new RegExp('^' + naam + '\\(\\) \\{\\n[\\s\\S]*?\\n\\}', 'm')); assert.ok(m, 'backup.sh heeft de functie ' + naam); return m[0]; };
const stempel = seconden => new Date(Date.now() - seconden * 1000).toISOString().replace(/[-:]|\.\d+/g, '');
function sidecar(t, namen, script) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sidecar-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  for (const m of ['postgres', 'app', 'geld', 'sleutels', 'werk']) fs.mkdirSync(path.join(map, m));
  // De paden zijn die van de container; hier wijzen ze naar de proefmap.
  const code = namen.map(functie).join('\n').replace(/\/app-data|(?<!\/app-data)\/backups/g, p => (p === '/backups' ? map : map + p));
  const draai = (extra = '') => {
    const r = spawnSync('sh', ['-c', `set -eu
. "$0"
ENVELOP_WERK="${map}/werk"; RTG_BACKUP_RETENTION_DAYS=30; RTG_BACKUP_VERIFY=volledig; RTG_BACKUP_OFFSITE_DIR=''; stempel=-
${code}
${extra}
${script}`, path.join(root, 'scripts/docker/backup-envelop.sh')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r;
  };
  return { map, draai };
}

test('4. ouder dan twee dagen blijft per dag de laatste set die heel en volledig is', t => {
  const w = sidecar(t, ['stempels', 'verwijder_set', 'opschonen', 'set_heel', 'set_dekt'], 'opschonen');
  const dag = n => stempel(n * 86400).slice(0, 8);
  const set = (s, heel = true) => {
    const inhoud = 'dump ' + s, som = require('node:crypto').createHash('sha256').update(heel ? inhoud : 'iets anders').digest('hex');
    fs.writeFileSync(path.join(w.map, 'postgres', s + '.dump'), inhoud);
    fs.writeFileSync(path.join(w.map, s + '.sha256'), som + '  postgres/' + s + '.dump\n');
  };
  const uren = ['T010000Z', 'T130000Z', 'T220000Z'];
  for (const n of [0, 1, 5, 6, 40]) for (const u of uren) set(dag(n) + u, !(n === 6 && u === 'T220000Z'));
  // De laatste ronde van dag 8 kon niet bij de bestanden van de app.
  for (const u of uren) set(dag(8) + u);
  for (const u of uren.slice(0, 2)) fs.writeFileSync(path.join(w.map, 'app', dag(8) + u + '.tar.gz'), 'app');
  const r = w.draai();
  const over = n => fs.readdirSync(path.join(w.map, 'postgres')).filter(f => f.startsWith(dag(n))).map(f => f.slice(8, -5));
  assert.deepEqual([over(0), over(1)], [uren, uren], 'van de laatste dagen blijft elke set');
  assert.deepEqual(over(5), ['T220000Z']);
  assert.deepEqual(over(6), uren.slice(1), 'is de laatste stuk, dan blijft ook de laatste goede');
  assert.match(r.stderr, new RegExp(dag(6) + 'T220000Z klopt niet; daarom blijft ook ' + dag(6) + 'T130000Z'));
  assert.deepEqual(over(8), uren.slice(1), 'een set zonder de bestanden van de app verdringt geen volledige');
  assert.deepEqual(over(40), [], 'buiten de bewaartermijn gaat alles');
  w.draai();
  assert.deepEqual(over(5), ['T220000Z'], 'een tweede keer haalt niets meer weg');
});

test('5. alles narekenen gebeurt een keer per dag, en na een vondst opnieuw', t => {
  const w = sidecar(t, ['stempels', 'verifieer_alles'], 'if verifieer_alles; then echo goed; else echo fout; fi; echo "$VA_CONTROLE"');
  const oud = '20261201T010000Z', nieuw = '20261227T010000Z';
  for (const s of [oud, nieuw]) fs.writeFileSync(path.join(w.map, s + '.manifest'), 'x');
  // Alleen de cryptografie zelf is hier vervangen: wat er gevraagd wordt is de vraag.
  const nep = (stuk = '') => `stempel=${nieuw}
envelop_controleer_set() { echo "$2 $3"; ENVELOP_REDEN=stuk; [ "$2 $3" != "${stuk}" ]; }
envelop_controleer_keten() { echo keten; }`;
  const vraag = stuk => w.draai(nep(stuk)).stdout.trim().split('\n');
  const groot = [oud + ' volledig', nieuw + ' volledig', 'keten'];
  assert.deepEqual(vraag(oud + ' volledig'), [...groot, 'fout', 'volledig'], 'een beschadigde oude set');
  assert.deepEqual(vraag(oud + ' volledig'), [...groot, 'fout', 'volledig'], 'wordt niet vanzelf groen');
  assert.deepEqual(vraag(), [...groot, 'goed', 'volledig']);
  assert.deepEqual(vraag(), [oud + ' licht', nieuw + ' volledig', 'goed', 'nieuwste-volledig'], 'daarna alleen de nieuwste');
  assert.deepEqual(vraag(oud + ' licht'), [oud + ' licht', nieuw + ' volledig', 'fout', 'nieuwste-volledig'], 'ook een kleine ronde meldt wat ze ziet');
  assert.deepEqual(vraag(), [...groot, 'goed', 'volledig'], 'en dan is de volgende weer een grote');
  fs.writeFileSync(path.join(w.map, 'werk', 'groot.dag'), '20200101\n');
  assert.deepEqual(vraag(), [...groot, 'goed', 'volledig'], 'een nieuwe dag begint met een grote');
});

test('7. een ronde begint drie uur na het begin van de vorige, hoe lang die ook duurde', t => {
  const w = sidecar(t, ['wachttijd'], 'RTG_BACKUP_INTERVAL=10800; wachttijd 1000 1000; wachttijd 1000 5800; wachttijd 1000 99999; wachttijd 1000 10');
  assert.deepEqual(w.draai().stdout.trim().split('\n'), ['10800', '6000', '60', '10800']);
});

test('8. buiten de deur wordt van een uitgedunde dag alleen de laatste set byte voor byte nagerekend', t => {
  const w = sidecar(t, ['stempels', 'verifieer_alles'], 'verifieer_alles');
  const off = path.join(w.map, 'off'), dag = stempel(5 * 86400).slice(0, 8), hier = stempel(3600);
  for (const s of [dag + 'T010000Z', dag + 'T130000Z', dag + 'T220000Z', hier]) {
    fs.mkdirSync(path.join(off, s), { recursive: true });
    for (const f of ['.complete', s + '.manifest']) fs.writeFileSync(path.join(off, s, f), 'x');
  }
  for (const s of [dag + 'T130000Z', hier]) for (const e of ['.manifest', '.sha256']) fs.writeFileSync(path.join(w.map, s + e), 'x');
  const r = w.draai(`RTG_BACKUP_OFFSITE_DIR=${off}
envelop_controleer_set() { case "$1" in *off*) echo "$2 $3" ;; esac; }
envelop_controleer_keten() { :; }`);
  assert.deepEqual(r.stdout.trim().split('\n'), [dag + 'T010000Z licht', dag + 'T130000Z volledig', dag + 'T220000Z volledig', hier + ' volledig']);
});

test('6. de stand noemt van wanneer de bestanden van de app zijn', t => {
  const w = sidecar(t, ['zoek_appdag'], 'zoek_appdag; echo "$(basename "${app_bron:--}") $(cat "$ENVELOP_WERK/app.van")"');
  const lees = () => w.draai().stdout.trim();
  assert.equal(lees(), '- -', 'nog niets aangeleverd');
  const zet = (dag, marker) => { const d = path.join(w.map, 'app-data', 'backups', dag); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, '.complete'), marker); };
  zet('2026-12-26', '{"dag":"2026-12-26","klaar":"2026-12-26T23:10:11.123Z"}\n');
  assert.equal(lees(), '2026-12-26 20261226T231011Z', 'een oudere app noemt alleen het einde');
  zet('2026-12-27', '{"dag":"2026-12-27","begin":"2026-12-27T13:05:09.001Z","klaar":"2026-12-27T13:09:00.000Z"}\n');
  zet('.weg-1798376000000-2026-12-27', '{"begin":"2026-12-27T12:20:00.000Z"}\n');
  zet('.2026-12-27-1-1798376000000', '{"begin":"2026-12-27T13:50:00.000Z"}\n');
  assert.equal(lees(), '2026-12-27 20261227T130509Z', 'de dagmap, en niet een vervangen of tijdelijke versie');
});
