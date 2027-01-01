/* Wat de eigenaar op 1 januari 2027 eiste, met echte PostgreSQL en echte processen:
   een crash tussen de definitieve boeking en de bank, een bank die betaalde zonder
   dat wij het antwoord kregen, en drie serverinstances die tegelijk dezelfde rij
   afwerken. De bank telt ELKE aanroep; hij ontdubbelt dus niets weg. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { spawn } = require('node:child_process');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'De instanceproef vereist een eigen PostgreSQL-proefdatabase');

test('crash voor de bank, crash na de bank, en drie instances tegelijk: elke uitbetaling precies een keer', { skip, timeout: 60000 }, async () => {
  const iso = await require('./lib/living-world-pg-database')(url);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-instanties-'));
  const aanroepen = [], kinderen = new Set();
  /* De bank houdt de eerste opdrachten van de gezamenlijke ronde vast tot een tweede
     instance zich meldt. Zo werken er aantoonbaar meer tegelijk, zonder gok op tijd. */
  let samen = null;
  const samenkomst = pid => {
    if (!samen) return null;
    samen.pids.add(pid);
    if (samen.pids.size > 1) samen.open();
    return samen.klaar;
  };
  const bank = http.createServer(async (req, res) => {
    let s = ''; for await (const x of req) s += x;
    const b = JSON.parse(s), eerder = aanroepen.findIndex(a => a.sleutel === b.sleutel);
    let uit = { bekend: eerder >= 0, id: 'BANK-' + eerder, status: 'processing' };
    if (req.url === '/inzending') { aanroepen.push(b); uit = { id: 'BANK-' + (aanroepen.length - 1), status: 'processing' }; await samenkomst(b.pid); }
    res.end(JSON.stringify(uit));
  });
  await new Promise(k => bank.listen(0, '127.0.0.1', k));
  const env = { ...process.env, RTG_STORE: 'postgres', DATABASE_URL: iso.url, PG_URL: '', RTG_DATA_DIR: dir, NODE_ENV: 'test',
    NODE_NO_WARNINGS: '1', REDIS_URL: '', RTG_ENC_KEY: '', PROEF_BANK: 'http://127.0.0.1:' + bank.address().port };
  delete env.RTG_MOTOR_GELD; delete env.RTG_MOTOR_GELD_URL;
  const kind = (args, extra = {}) => {
    const c = spawn(process.execPath, [path.join(__dirname, 'lib/uitbetaalinstanties-pgkind.js'), ...args], { env: { ...env, ...extra }, stdio: ['pipe', 'pipe', 'pipe'] });
    kinderen.add(c);
    const k = { c, out: '', err: '' };
    c.stdout.on('data', x => { k.out += x; }); c.stderr.on('data', x => { k.err += x; });
    k.af = new Promise(r => c.on('exit', (code, signal) => { kinderen.delete(c); r({ code, signal }); }));
    k.json = () => k.out.split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l));
    return k;
  };
  try {
    const begin = kind(['begin']); assert.equal((await begin.af).code, 0, begin.out + begin.err);
    const een = kind(['dood-voor-rail', 'Z0']); assert.equal((await een.af).signal, 'SIGKILL', een.out + een.err);
    assert.equal(aanroepen.length, 0, 'gestorven voordat de bank iets hoorde');
    const twee = kind(['dood-na-rail', 'Z1']); assert.equal((await twee.af).signal, 'SIGKILL', twee.out + twee.err);
    assert.equal(aanroepen.length, 1, 'de bank nam hem aan, RTG weet dat niet');

    // zes minuten later: de beurt van het gestorven proces is verlopen
    const rondes = [1, 2, 3].map(() => kind(['ronde'], { PROEF_VOORUIT_MS: '360000' }));
    for (const k of rondes) while (!k.json().length) { assert.equal(k.c.exitCode, null, k.err); await new Promise(r => setTimeout(r, 20)); }
    samen = { pids: new Set() }; samen.klaar = new Promise(r => { samen.open = r; });
    for (const k of rondes) k.c.stdin.write('nu\n');
    for (const k of rondes) assert.equal((await k.af).code, 0, k.out + k.err);

    const perSleutel = {}; for (const a of aanroepen) perSleutel[a.sleutel] = (perSleutel[a.sleutel] || 0) + 1;
    assert.equal(Object.keys(perSleutel).length, 10, 'alle tien zijn bij de bank');
    assert.deepEqual([...new Set(Object.values(perSleutel))], [1], 'en geen enkele twee keer: ' + JSON.stringify(perSleutel));
    assert.ok(new Set(aanroepen.slice(1).map(a => a.pid)).size > 1, 'er werkte werkelijk meer dan een instance');

    const lezer = kind(['ronde'], { PROEF_VOORUIT_MS: '360000' });
    while (!lezer.json().length) await new Promise(r => setTimeout(r, 20));
    lezer.c.stdin.write('nu\n'); await lezer.af;
    const eind = lezer.json()[1];
    assert.equal(eind.rijen.length, 10);
    for (const r of eind.rijen) assert.ok(r.status === 'INGEDIEND' && r.ref, JSON.stringify(r));
    assert.equal(eind.saldi['partner:Z0'], 0); assert.equal(eind.saldi['partner:Z1'], 0);
    assert.equal(eind.saldi['extern:uitbetaald'], 2000);
    for (const k of rondes) assert.equal(k.json()[1].gezond, true, 'de schrijfpoort bleef open');
  } finally {
    for (const c of kinderen) c.kill('SIGKILL');
    bank.close(); await iso.close(); fs.rmSync(dir, { recursive: true, force: true });
  }
});
