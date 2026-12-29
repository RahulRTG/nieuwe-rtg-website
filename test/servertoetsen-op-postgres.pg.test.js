/* GEWONE SERVERTOETSEN, NOG EEN KEER OP POSTGRESQL.

   De servertoetsen draaien in CI op de lokale opslag; productie draait op PostgreSQL. Een ronde van alle 1145
   bestanden op PostgreSQL (28 december 2026) vond routes die alleen daar zakten, terwijl hun toets groen stond.
   De bestanden hieronder raakten elk zo'n plek, en doen dat samen in een minuut. Er staat hier dus geen
   nieuwe bewering: elk bestand draait zoals het is, op een eigen, lege database.

   Alle bestanden nog eens zo draaien kan met de hand; dat duurt ruim een uur en past niet in deze ronde. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const URL = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!URL, 'DATABASE_URL ontbreekt; hier gaat het juist om PostgreSQL');

const BESTANDEN = [
  ['agenda-pro', 'een eigen wijziging lezen na een tussentijdse vastlegging'],
  ['b2b2c-tenantgrens', 'een reisaanvraag via een partner'],
  ['bezorgpunt', 'de positie van een bezorger'],
  ['care', 'twee betalingen in een verzorgingspakket'],
  ['eigenaarschap', 'wie na een herstart de eigenaar is'],
  ['factuurcorrectie', 'een factuur corrigeren'],
  ['fonds', 'het eigen bewijs na een betaalde bijdrage'],
  ['gastbezorging', 'een bestelling die blijft staan als het tijdvak vol is'],
  ['gezinbewaren', 'een huisklok die opruimt terwijl anderen doorwerken'],
  ['gezinenleren', 'de leerstapel van een kind'],
  ['kantooruitnodiging-credential', 'een codenaam na een herstart'],
  ['payvooraf', 'een vastgezette borg innen'],
  ['rtmail-werk', 'een bericht openen in een gedeeld postvak'],
  ['smtp-in', 'binnenkomende mail'],
  ['tenant', 'een werkruimte onder contract'],
  ['zaakregie-workos-route', 'een zaak in Werk OS']
];
const TEGELIJK = 3;

function draai(naam, databaseUrl, tmp) {
  const env = { ...process.env, DATABASE_URL: databaseUrl, PG_URL: '', REDIS_URL: '', SMTP_URL: '', TMPDIR: tmp };
  delete env.NODE_TEST_CONTEXT; // anders denkt het kind dat het een deel van deze toets is
  return new Promise(klaar => {
    const kind = spawn(process.execPath, ['--test', '--test-reporter=tap', path.join(__dirname, naam + '.test.js')], { env });
    let uit = '';
    const stop = setTimeout(() => kind.kill('SIGKILL'), 150000);
    for (const s of [kind.stdout, kind.stderr]) s.on('data', d => { uit += d; });
    kind.on('close', code => { clearTimeout(stop); klaar({ code, uit }); });
  });
}
const telling = (uit, wat) => Number((new RegExp('^# ' + wat + ' (\\d+)$', 'm').exec(uit) || [])[1]);

test('servertoetsen op PostgreSQL', { concurrency: TEGELIJK }, async t => {
  await Promise.all(BESTANDEN.map(([naam, raakt]) => t.test(naam + ': ' + raakt, async () => {
    const iso = await require('./lib/living-world-pg-database')(URL);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-opg-'));
    try {
      const { code, uit } = await draai(naam, iso.url, tmp);
      const rood = uit.split('\n').filter(r => /^\s*not ok|^\s*error:/.test(r)).slice(0, 8).join('\n');
      assert.equal(code, 0, naam + ' zakt op PostgreSQL:\n' + (rood || uit.slice(-1500)));
      assert.ok(telling(uit, 'pass') > 0, naam + ' heeft niets gedraaid');
      assert.equal(telling(uit, 'skipped'), 0, naam + ' slaat iets over');
    } finally {
      await iso.close().catch(() => {}); // een server die nog aan het afsluiten is, houdt de database even vast
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  })));
});
