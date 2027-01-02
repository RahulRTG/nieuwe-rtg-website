/* De ankerontvanger op de kleine server (scripts/turn/anker-init.js, vps.js --anker).
   Geen Hetzner: bewezen wordt wat de server krijgt. De bestanden uit de cloud-init
   worden hier UITGEPAKT en in een eigen proces gestart, en de app-kant belt er met
   haar echte interne TLS-beleid heen. Ontbreekt er een bestand in de lijst, of kan
   de ontvanger geen hybride groep, dan zakt dit. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { maakConfig } = require('../scripts/turn/maak-config');
const { bouwCloudInit, zonderGeheim } = require('../scripts/turn/cloudinit');
const { ankerDeel } = require('../scripts/turn/anker-init');
const { firewallRegels, controleer, kiesType } = require('../scripts/turn/vps');
const { maakOntvanger } = require('../scripts/ankerontvanger');
const { selfSigned } = require('../server/lib/x509');

const WORTEL = path.join(__dirname, '..');
const DOMEIN = 'anker.rahultravelgroup.com', TURN = 'turn.rahultravelgroup.com', IP = '8.8.4.4';
const SLEUTEL = crypto.randomBytes(32).toString('hex');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-turnanker-'));
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const bouw = anker => bouwCloudInit({ domein: TURN, email: 'beheer@rahultravelgroup.com', ip: IP,
  compose: fs.readFileSync(path.join(WORTEL, 'docker-compose.turn.yml'), 'utf8'),
  config: maakConfig({ realm: TURN, 'extern-ip': IP, geheim: crypto.randomBytes(32).toString('hex'),
    cert: '/etc/rtg-turn/tls/fullchain.pem', sleutel: '/etc/rtg-turn/tls/privkey.pem' }), anker });
const ingepakt = ci => [...ci.matchAll(/- path: (\S+)\n    permissions: "0644"\n    encoding: gz\+b64\n    content: (\S+)/g)]
  .map(m => ({ pad: m[1], inhoud: zlib.gunzipSync(Buffer.from(m[2], 'base64')) }));

function certificaat(naam) {
  const c = selfSigned({ names: ['localhost'], cn: naam });
  const cert = path.join(TMP, 'cert.pem'), sleutel = path.join(TMP, 'key.pem');
  fs.writeFileSync(cert, c.certPem); fs.writeFileSync(sleutel, c.keyPem, { mode: 0o600 });
  return { cert, sleutel };
}
const wachtRegel = async (kind, patroon) => {
  let tekst = '';
  for await (const stuk of kind.stdout) { tekst += stuk; if (patroon.test(tekst)) return tekst; }
  throw new Error('de ontvanger stopte: ' + tekst);
};

test('wat de server uitpakt start echt, en de app bereikt het met haar eigen TLS-beleid', { timeout: 30000 }, async () => {
  const uitgepakt = ingepakt(bouw({ domein: DOMEIN, sleutel: SLEUTEL }));
  assert.equal(uitgepakt.length, 5, 'vier bronbestanden en de compose-file');
  const doel = path.join(TMP, 'opt');
  for (const b of uitgepakt) {
    const p = path.join(doel, path.relative('/opt/rtg-anker', b.pad));
    fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b.inhoud);
  }
  const tls = certificaat('eerste'), map = path.join(TMP, 'boek');
  const env = { PATH: process.env.PATH, NODE_ENV: 'production', PORT: '0', RTG_ANKER_MAP: map,
    RTG_ANKERPOST_SLEUTEL: SLEUTEL, RTG_ANKER_TLS_CERT: tls.cert, RTG_ANKER_TLS_SLEUTEL: tls.sleutel };
  // poort 0 zegt niet welke poort het werd; het proces meldt hem hier zelf
  const start = "const http = require('https'), l = http.Server.prototype.listen; http.Server.prototype.listen = function (p, f) {" +
    "return l.call(this, 0, '127.0.0.1', () => { console.log('POORT ' + this.address().port); f(); }); };";
  const haakje = path.join(TMP, 'poort.js'); fs.writeFileSync(haakje, start);
  const kind = spawn(process.execPath, ['-r', haakje, 'scripts/ankerontvanger.js'], { cwd: doel, env, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const poort = Number(/POORT (\d+)/.exec(await wachtRegel(kind, /luistert/))[1]);
    const vraag = (sleutel) => {
      const r = spawnSync(process.execPath, ['-e', "require('./server/lib/haal').intern('https://localhost:" + poort + "/anker/laatste', " +
        "{ headers: { authorization: 'Bearer ' + process.env.K } }).then(a => console.log(a.status), e => console.log(e.code || e.message))"],
      { cwd: WORTEL, encoding: 'utf8', env: { ...process.env, K: sleutel, NODE_EXTRA_CA_CERTS: tls.cert } });
      return r.stdout.trim();
    };
    assert.equal(vraag(SLEUTEL), '404', 'bereikbaar, en er ligt nog niets');
    assert.equal(vraag('fout'), '401', 'zonder de juiste sleutel komt er niemand in');
  } finally { kind.kill('SIGKILL'); await once(kind, 'exit'); }
});

test('een vernieuwd certificaat wordt zonder herstart gelezen', async () => {
  const tls = certificaat('oud'), kijk = require('node:tls');
  const o = maakOntvanger({ map: path.join(TMP, 'b2'), sleutel: SLEUTEL, tls });
  o.server.listen(0, '127.0.0.1'); await once(o.server, 'listening');
  const naam = async () => {
    const s = kijk.connect({ port: o.server.address().port, host: '127.0.0.1', rejectUnauthorized: false });
    await once(s, 'secureConnect'); const cn = s.getPeerCertificate().subject.CN; s.destroy(); return cn;
  };
  try {
    assert.equal(await naam(), 'oud');
    certificaat('nieuw');
    assert.equal(await naam(), 'oud', 'pas na herladen');
    o.herlaad();
    assert.equal(await naam(), 'nieuw');
    // een klassieke beller komt er niet in, ook niet na het herladen
    const k = kijk.connect({ port: o.server.address().port, host: '127.0.0.1', rejectUnauthorized: false, ecdhCurve: 'X25519' });
    const uitslag = await new Promise(r => { k.once('secureConnect', () => r('verbonden')); k.once('error', () => r('geweigerd')); });
    k.destroy(); assert.equal(uitslag, 'geweigerd');
  } finally { o.server.close(); }
});

test('met eigen TLS start de ontvanger nooit zonder sterke sleutel', () => {
  const tls = certificaat('x');
  for (const sleutel of [null, '', 'kort', 'x'.repeat(31)])
    assert.throws(() => maakOntvanger({ map: path.join(TMP, 'b3'), sleutel, tls }), /RTG_ANKERPOST_SLEUTEL/);
});

test('de cloud-init: past bij Hetzner, alleen bijschrijven, en het anker komt voor TURN', () => {
  const ci = bouw({ domein: DOMEIN, sleutel: SLEUTEL });
  assert.ok(Buffer.byteLength(ci) < 32 * 1024, 'de user-data mag hooguit 32 KiB zijn');
  assert.match(ci, /path: \/etc\/rtg-anker\/env\n    permissions: "0600"/);
  assert.match(ci, /chattr \+a \/var\/lib\/rtg-anker\/ankers\.jsonl/);
  assert.match(ci, /kill -s SIGHUP anker/);
  const wacht = ci.indexOf('getent ahostsv4 ' + DOMEIN), cert = ci.indexOf('"' + DOMEIN + '"]'), op = ci.indexOf('docker-compose.anker.yml, up');
  assert.ok(wacht > 0 && cert > wacht && op > cert, 'eerst DNS, dan het certificaat, dan de start');
  assert.ok(ci.indexOf('getent ahostsv4 ' + TURN) > op, 'een ontbrekend TURN-record houdt het anker niet op');
  assert.equal(zonderGeheim(ci).includes(SLEUTEL), false);
  assert.equal(bouw().includes('rtg-anker'), false, 'zonder de vlag komt er niets bij');
  assert.throws(() => ankerDeel({ domein: 'app.rahultravelgroup.com', sleutel: SLEUTEL }), /anker\./);
  assert.throws(() => ankerDeel({ domein: DOMEIN, sleutel: 'kort' }), /64 hex/);
});

test('de firewall opent alleen met --anker een poort extra, en de twee geheimen staan apart', () => {
  const poorten = f => f.map(r => r.port);
  assert.equal(poorten(firewallRegels()).includes('8443'), false);
  assert.deepEqual(poorten(firewallRegels(null, DOMEIN)).filter(p => !poorten(firewallRegels()).includes(p)), ['8443']);
  const goed = { domein: TURN, email: 'a@b.nl', 'geheim-uit': '/root/a', anker: DOMEIN, 'anker-geheim-uit': '/root/b' };
  assert.deepEqual(controleer(goed), []);
  assert.ok(controleer({ ...goed, 'anker-geheim-uit': '/root/a' }).some(f => /twee bestanden/.test(f)));
  assert.ok(controleer({ ...goed, 'anker-geheim-uit': path.join(WORTEL, 'x') }).some(f => /repository/.test(f)));
  assert.ok(controleer({ ...goed, anker: 'rahultravelgroup.com' }).some(f => /anker\./.test(f)));
});

test('het servertype: het goedkoopste dat op deze locatie nog te bestellen is', () => {
  const t = (name, gross, extra) => ({ name, cores: 2, memory: 4, architecture: 'x86', deprecation: null,
    locations: [{ name: 'nbg1', deprecation: null }], prices: [{ location: 'nbg1', price_monthly: { gross } }], ...extra });
  const types = [t('duur', '9.50'), t('goed', '4.50'), t('oud', '1.00', { deprecation: { announced: 'x' } }),
    t('hieroud', '1.10', { locations: [{ name: 'nbg1', deprecation: { announced: 'x' } }] }),
    t('elders', '1.20', { locations: [{ name: 'fsn1', deprecation: null }] }),
    t('arm', '1.30', { architecture: 'arm' }), t('klein', '1.40', { memory: 2 })];
  assert.deepEqual(kiesType(types, 'nbg1'), { naam: 'goed', maand: 4.5 });
  assert.equal(kiesType(types, 'hel1'), null, 'niets geschikt is geen gok');
  assert.equal(kiesType(undefined, 'nbg1'), null);
});

/* Een mislukte ronde bij Hetzner laat een adres achter dat geld kost. Daarom hier de
   hele uitvoering tegen een nagemaakte API: eerst het type, dan pas iets aanmaken. */
function uitvoeren(types) {
  const map = fs.mkdtempSync(path.join(TMP, 'u-')), log = path.join(map, 'log.jsonl'), haak = path.join(map, 'haak.js');
  fs.writeFileSync(haak, 'const h = require(' + JSON.stringify(path.join(WORTEL, 'server/lib/haal')) + "), fs = require('fs');" +
    'h.extern = async (u, o) => { const pad = new URL(u).pathname; fs.appendFileSync(' + JSON.stringify(log) + ', JSON.stringify({ m: o.method, pad, lijf: o.body ? JSON.parse(o.body) : null }) + "\\n");' +
    'const d = pad.endsWith("/server_types") ? { server_types: ' + JSON.stringify(types) + ' } : pad.endsWith("/primary_ips") ? { primary_ip: { id: 7, ip: "8.8.4.4" } }' +
    ' : pad.endsWith("/firewalls") ? { firewall: { id: 8 } } : { server: { id: 9 } }; return { ok: true, status: 201, json: async () => d }; };');
  const r = spawnSync(process.execPath, ['-r', haak, 'scripts/turn/vps.js', '--domein=' + TURN, '--email=a@b.nl', '--geheim-uit=' + path.join(map, 't'),
    '--anker=' + DOMEIN, '--anker-geheim-uit=' + path.join(map, 'a'), '--uitvoeren'], { cwd: WORTEL, encoding: 'utf8', env: { ...process.env, HCLOUD_TOKEN: 'nep' } });
  return { r, map, verzoeken: fs.readFileSync(log, 'utf8').trim().split('\n').map(x => JSON.parse(x)) };
}
test('uitvoeren: locatie in plaats van het vervallen datacenter, en geen geheim op het scherm', () => {
  const { r, map, verzoeken } = uitvoeren([{ name: 'cxtoets', cores: 2, memory: 4, architecture: 'x86',
    prices: [{ location: 'nbg1', price_monthly: { gross: '4.50' } }] }]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(verzoeken.map(v => v.pad.split('/').pop()), ['server_types', 'primary_ips', 'firewalls', 'servers']);
  const [, adres, muur, server] = verzoeken.map(v => v.lijf);
  for (const l of [adres, server]) { assert.equal(l.location, 'nbg1'); assert.equal('datacenter' in l, false); }
  assert.equal(server.server_type, 'cxtoets');
  assert.ok(muur.rules.some(x => x.port === '8443'));
  for (const f of ['t', 'a']) {
    const geheim = fs.readFileSync(path.join(map, f), 'utf8').trim();
    assert.match(geheim, /^[0-9a-f]{64}$/); assert.equal(fs.statSync(path.join(map, f)).mode & 0o777, 0o600);
    assert.ok(server.user_data.includes(geheim)); assert.equal((r.stdout + r.stderr).includes(geheim), false);
  }
  assert.match(r.stdout, /4\.50 euro per maand/);
  assert.match(r.stdout, new RegExp('RTG_ANKERPOST_URL=https://' + DOMEIN.replace(/\./g, '\\.') + ':8443/'));
});
test('uitvoeren: is er geen geschikt type, dan is er niets aangemaakt', () => {
  const { r, verzoeken } = uitvoeren([]);
  assert.equal(r.status, 1); assert.match(r.stderr, /niets aangemaakt/);
  assert.deepEqual(verzoeken.map(v => v.m), ['GET']);
});
