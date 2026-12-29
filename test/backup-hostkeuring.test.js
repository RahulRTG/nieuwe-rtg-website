/* SLEUTELS OP DE VERKEERDE PLEK ZIJN GEEN SLEUTELS MEER.

   De hybride envelop leunt op drie scheidingen: de back-upserver kan zijn eigen
   back-ups niet openen, geen enkele beheerder kan het alleen, en wie controleert
   vertrouwt alleen de papieren kaart. Alle drie kunnen goed in elkaar zitten en
   toch weg zijn, omdat iemand de hele uitvoer van de sleutelceremonie naar de
   server heeft gekopieerd. Dat is geen aanval maar de gewoonste vergissing die er
   is, en geen handtekening ziet hem.

   scripts/docker/controle.js --publiek (live:check, live:golive, live:deploy)
   houdt daarom een uitrol tegen zolang de sleutels verkeerd liggen.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
   - klassiek een waarschuwing gemaakt in plaats van een fout
     -> "1. een uitrol vraagt de hybride envelop" ZAKT (RAAK)
   - de toets "ligt bij de back-ups" alleen in een richting gedaan
     -> "2. sleutels liggen niet bij de back-ups" ZAKT (RAAK)
   - de wortel naast de sleutelmap niet meer gezocht
     -> "3. wat hier niet hoort" ZAKT (RAAK)
   - nodig >= 2 vervangen door nodig >= 1
     -> "4. geen enkele beheerder kan het alleen" ZAKT (RAAK)

   - de vergelijking van de houder-ID's in een pakket weggehaald
     -> "4. geen enkele beheerder kan het alleen" ZAKT (RAAK)

   Draai los: node --test test/backup-hostkeuring.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { keurBackupsleutels } = require('../scripts/lib/backup-hostkeuring');
const { maakBackupsleutels } = require('./lib/backupsleutels-fixture');

function plek(t, opties) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-hostkeur-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const m of ['backups', 'offsite', 'geheim']) fs.mkdirSync(path.join(root, m));
  const s = maakBackupsleutels(path.join(root, 'geheim'), opties);
  const keur = (meer = {}, opslag = [path.join(root, 'backups'), path.join(root, 'offsite')]) => keurBackupsleutels({ ...s.live, ...meer }, { root, opslag });
  return { root, keur, ...s };
}
const fout = (uit, patroon) => assert.ok(uit.fouten.some(f => patroon.test(f)), 'verwacht ' + patroon + ' in:\n' + uit.fouten.join('\n'));

test('1. een uitrol vraagt de hybride envelop, met alles wat daarbij hoort', t => {
  const p = plek(t);
  assert.deepEqual(p.keur().fouten, []);
  fout(p.keur({ RTG_BACKUP_ENVELOP: 'klassiek' }), /noodmaatregel na een rollback/);
  for (const anders of ['geen', 'Hybride', 'rsa']) fout(p.keur({ RTG_BACKUP_ENVELOP: anders }), /moet hybride zijn/);
  const leeg = keurBackupsleutels({}, { root: p.root });
  for (const naam of ['RTG_BACKUP_KEYS_HOST_DIR', 'RTG_BACKUP_SIGN_HOST_DIR', 'RTG_BACKUP_ROOT_IDS']) fout(leeg, new RegExp(naam + ' ontbreekt'));
  fout(p.keur({ RTG_BACKUP_KEYS_HOST_DIR: 'geheim/sleutelmap' }), /naam van een volume/);
  assert.deepEqual(p.keur({ RTG_BACKUP_KEYS_HOST_DIR: './geheim/sleutelmap', RTG_BACKUP_SIGN_HOST_DIR: './geheim/teken' }).fouten, [], 'een pad vanaf de projectmap mag');
  fout(p.keur({ RTG_BACKUP_SIGN_HOST_DIR: '/bestaat/niet' }), /geen leesbare map/);
  fs.rmSync(path.join(p.sleutelmap, 'sleutelregister.sig.slhdsa256s'));
  fout(p.keur(), /mist sleutelregister\.sig\.slhdsa256s/);
});

test('2. sleutels liggen niet bij de back-ups, in geen van beide richtingen en ook niet via een koppeling', t => {
  const p = plek(t);
  const binnen = maakBackupsleutels(path.join(p.root, 'backups', 'mee'));
  fout(p.keur(binnen.live), /RTG_BACKUP_KEYS_HOST_DIR ligt bij de back-ups/);
  fout(p.keur(binnen.live), /RTG_BACKUP_SIGN_HOST_DIR ligt bij de back-ups/);
  fs.mkdirSync(path.join(p.sleutelmap, 'opslag'));
  fout(p.keur({}, [path.join(p.sleutelmap, 'opslag')]), /ligt bij de back-ups/);
  fs.symlinkSync(binnen.sleutelmap, path.join(p.root, 'elders'));
  fout(p.keur({ RTG_BACKUP_KEYS_HOST_DIR: path.join(p.root, 'elders'), RTG_BACKUP_ROOT_IDS: binnen.live.RTG_BACKUP_ROOT_IDS }), /ligt bij de back-ups/);
});

test('3. wat hier niet hoort: de wortel, een houdersleutel, een open map of een andere wortel dan die op de kaart', t => {
  const p = plek(t), ceremonie = path.join(p.root, 'geheim');
  fs.mkdirSync(path.join(ceremonie, 'wortel'));
  fs.writeFileSync(path.join(ceremonie, 'wortel', 'wortel.slhdsa256s.prive.pem'), 'x');
  fout(p.keur(), /hier nooit hoort: .*wortel\.slhdsa256s\.prive\.pem/);
  fs.rmSync(path.join(ceremonie, 'wortel'), { recursive: true });
  fs.mkdirSync(path.join(ceremonie, 'houders', 'anna'), { recursive: true });
  fs.writeFileSync(path.join(ceremonie, 'houders', 'anna', 'houder.kem.prive.pem'), 'x');
  fout(p.keur(), /hier nooit hoort: .*houder\.kem\.prive\.pem/);
  fs.rmSync(path.join(ceremonie, 'houders'), { recursive: true });
  assert.deepEqual(p.keur().fouten, []);

  fout(p.keur({ RTG_BACKUP_ROOT_IDS: 'a'.repeat(64) + ':' + 'b'.repeat(64) }), /niet die van RTG_BACKUP_ROOT_IDS/);
  const [ed, slh] = p.live.RTG_BACKUP_ROOT_IDS.split(':');
  fout(p.keur({ RTG_BACKUP_ROOT_IDS: slh + ':' + ed }), /niet die van RTG_BACKUP_ROOT_IDS/);
  fout(p.keur({ RTG_BACKUP_ROOT_IDS: ed }), /niet de vorm/);

  fs.writeFileSync(path.join(p.sleutelmap, 'per-ongeluk.pem'), ['-----BEGIN', 'PRIVATE KEY-----\n'].join(' '));
  fout(p.keur(), /bevat een privésleutel/);
  fs.rmSync(path.join(p.sleutelmap, 'per-ongeluk.pem'));
  if (process.platform !== 'win32') {
    fs.chmodSync(path.join(p.teken, 'teken.mldsa87.prive.pem'), 0o440);
    fout(p.keur(), /te breed toegankelijk \(440\)/);
    fs.chmodSync(path.join(p.teken, 'teken.mldsa87.prive.pem'), 0o400);
    fs.chmodSync(p.teken, 0o755);
    fout(p.keur(), /te breed toegankelijk \(755\)/);
    fs.chmodSync(p.teken, 0o700);
  }
  fs.writeFileSync(path.join(p.teken, 'teken.oud.pem'), 'x');
  fout(p.keur(), /meer dan de twee ondertekensleutels/);
});

test('4. geen enkele beheerder kan het alleen, en een ingetrokken sleutel komt niet terug', t => {
  fout(plek(t, { nodig: 1, aantal: 3 }).keur(), /een persoon alleen elke back-up lezen/);
  const alle = plek(t, { nodig: 3, aantal: 3 }).keur();
  assert.deepEqual(alle.fouten, []);
  assert.ok(alle.waarschuwingen.some(w => /alle 3 houders/.test(w)));
  // Twee van drie is een van twee als een persoon er twee keer in staat.
  const d = plek(t), pakket = path.join(d.sleutelmap, 'pakketten', 'c'.repeat(64), 'pakket'), kaal = fs.readFileSync(pakket, 'utf8');
  const houders = (...ids) => { fs.writeFileSync(pakket, kaal + ids.map(([k, q], i) => 'houder=' + (i + 1) + ' h' + i + ' ' + k.repeat(64) + ' ' + q.repeat(64) + '\n').join('')); return d.keur(); };
  assert.deepEqual(houders('ab', 'cd', 'ef').fouten, []);
  for (const dubbel of ['ab', 'af', 'fb']) fout(houders('ab', 'cd', dubbel), /dezelfde houdersleutel meer dan eens/);
  const p = plek(t, { volgnummer: 4 });
  assert.deepEqual(p.keur({ RTG_BACKUP_REGISTER_MIN: '4' }).fouten, []);
  fout(p.keur({ RTG_BACKUP_REGISTER_MIN: '5' }), /ouder dan het minimum 5/);
  fout(p.keur({ RTG_BACKUP_REGISTER_MIN: 'vier' }), /moet een getal zijn/);
  fs.rmSync(path.join(p.sleutelmap, 'pakketten'), { recursive: true });
  fout(p.keur(), /niemand een back-up ooit openen/);
});
