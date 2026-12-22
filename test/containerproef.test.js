'use strict';
/* De containerproef start de echte server in de Node uit de Dockerfile, met de
   werkmap als /app. Het echte image heeft geen enkel pakket (npm ci --omit=dev
   op nul afhankelijkheden), de werkmap wel: sinds de containerjob npm ci draait
   ook in de keten. Zonder afdekking kwam een server die playwright-core nodig
   had in de proef gewoon op, en in het image niet.

   Hier draait het echte script tegen een nep-docker. Die houdt bij of de map is
   afgedekt en voert de vraag van de proef ook werkelijk uit, met of zonder
   pakketten. Wat docker zelf met --tmpfs doet, bewijst de proef in de keten. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const ROOT = path.join(__dirname, '..');
const NEP = `#!${process.execPath}
const fs = require('fs'), a = process.argv.slice(2), { MAP, DEKT, STUK } = process.env;
fs.appendFileSync(MAP + '/log', JSON.stringify(a) + '\\n');
if (a.join(' ').startsWith(STUK)) process.exit(125);
if (a[0] === 'run' && a[1] === '-d' && a[a.indexOf('--tmpfs') + 1] === '/app/node_modules') fs.writeFileSync(MAP + '/afgedekt', '');
if (a[0] === 'exec') {
  const leeg = DEKT === 'ja' && fs.existsSync(MAP + '/afgedekt');
  const r = require('child_process').spawnSync(process.execPath, a.slice(3), { cwd: MAP + (leeg ? '/leeg' : '/werk'), stdio: 'inherit' });
  process.exit(r.status);
}
`;

async function draai({ pakketten = true, dekt = 'ja', stuk = 'niets' } = {}) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-containerproef-'));
  const gezond = http.createServer((q, s) => s.end('ok')).listen(0, '127.0.0.1');
  try {
    await once(gezond, 'listening');
    const werk = path.join(map, 'werk');
    for (const m of ['bin', 'leeg', 'werk/scripts']) fs.mkdirSync(path.join(map, m), { recursive: true });
    for (const f of ['scripts/containerproef.js', 'Dockerfile', 'package.json', 'package-lock.json']) fs.copyFileSync(path.join(ROOT, f), path.join(werk, f));
    if (pakketten) for (const naam of ['playwright', 'playwright-core']) {
      fs.mkdirSync(path.join(werk, 'node_modules', naam), { recursive: true });
      fs.writeFileSync(path.join(werk, 'node_modules', naam, 'index.js'), '');
    }
    fs.writeFileSync(path.join(map, 'bin/docker'), NEP, { mode: 0o755 });
    const kind = spawn(process.execPath, [path.join(werk, 'scripts/containerproef.js')], { env: {
      PATH: path.join(map, 'bin') + path.delimiter + process.env.PATH, HOME: map, MAP: map, DEKT: dekt, STUK: stuk,
      CONTAINERPROEF_POORT: String(gezond.address().port) } });
    let uit = '';
    for (const s of [kind.stdout, kind.stderr]) s.on('data', d => { uit += d; });
    const [code] = await once(kind, 'close');
    const opdrachten = fs.readFileSync(path.join(map, 'log'), 'utf8').trim().split('\n').map(r => JSON.parse(r));
    return { code, uit, opdrachten, start: opdrachten.find(o => o[0] === 'run' && o[1] === '-d') };
  } finally {
    gezond.close();
    fs.rmSync(map, { recursive: true, force: true });
  }
}
const ruimtOp = r => assert.deepEqual(r.opdrachten.at(-1), ['rm', '-f', r.start[r.start.indexOf('--name') + 1]],
  'de proef laat zijn container staan');

test('de containerproef dekt node_modules van de werkmap af, zodat de server draait zoals in het image', async () => {
  const r = await draai();
  assert.equal(r.code, 0, r.uit);
  const af = r.start.indexOf('--tmpfs'), image = r.start.findIndex(x => x.startsWith('node:'));
  assert.equal(r.start[af + 1], '/app/node_modules', 'de container ziet de pakketten van de werkmap: ' + r.start.join(' '));
  assert.ok(af > 0 && af < image, 'de afdekking staat achter het image en is dan een argument van de server');
  ruimtOp(r);
});

test('is een dev-pakket in de container toch te laden, dan zakt de proef en ruimt hij zijn container op', async () => {
  const r = await draai({ dekt: 'nee' });
  assert.equal(r.code, 1, r.uit);
  assert.match(r.uit, /playwright, playwright-core/, 'de melding noemt de pakketten niet');
  ruimtOp(r);
});

test('zonder node_modules in de werkmap valt er niets af te dekken, en laat docker daar geen map achter', async () => {
  const r = await draai({ pakketten: false });
  assert.equal(r.code, 0, r.uit);
  assert.ok(!r.start.includes('--tmpfs'), 'docker maakt het koppelpunt dan aan in de werkmap, als root');
});

test('start de container niet of is de vraag niet te stellen, dan zakt de proef ook en ruimt hij op', async () => {
  for (const stuk of ['run -d', 'exec']) {
    const r = await draai({ stuk });
    assert.equal(r.code, 1, stuk + ': ' + r.uit);
    ruimtOp(r);
  }
});
