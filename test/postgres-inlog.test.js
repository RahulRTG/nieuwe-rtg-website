'use strict';
/* WIE KIEST HOE ER WORDT INGELOGD? Niet de server. Echte sockets tegen een server die
   zich als PostgreSQL gedraagt en vraagt wat hem uitkomt (./lib/pg-inlog.js). Dat het
   met een echte PostgreSQL werkt, blijkt als een *.pg.test.js er een heeft. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Pool, Client } = require('../server/pgwire');
const { keurOpslag } = require('../server/config/productie-opslag');
const { valseDatabase, WACHTWOORD } = require('./lib/pg-inlog');
const { inKind } = require('./lib/tls-kind').vertrouwen(['localhost']);

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-pginlog-'));
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const huis = require('../server/lib/ca').maakCA({ dataDir: TMP, naam: 'RTG PostgreSQL Test CA' });
const CA = path.join(TMP, 'pg-ca.pem');
fs.writeFileSync(CA, huis.caCertPem);
const blad = huis.geefUitServer({ names: ['127.0.0.1'] });
const TLS = { cert: blad.chainPem, key: blad.keyPem };
const DER = new crypto.X509Certificate(blad.certPem).raw;
const PLUS = ['SCRAM-SHA-256-PLUS', 'SCRAM-SHA-256'];

/* Verbindt een keer. Geeft terug of het lukte (of de fout), wat de client na zijn
   startbericht stuurde, en of de lijn na een weigering dicht is. */
async function log(werk, { extra = '', tls, productie } = {}) {
  const db = await valseDatabase(werk, tls && TLS), oud = process.env.NODE_ENV;
  const c = new Client({ connectionString: 'postgresql://rtg:' + WACHTWOORD + '@127.0.0.1:' + db.poort + '/rtg?' +
    (tls ? 'sslmode=verify-full&sslrootcert=' + encodeURIComponent(CA) : '') + extra });
  c.on('error', () => {});
  if (productie) process.env.NODE_ENV = 'production';
  try {
    const fout = await Promise.race([c.connect().then(() => null, e => e.message),
      new Promise(r => setTimeout(r, 4000, 'de login bleef hangen').unref())]);
    // de valse server hangt zelf nooit op; alleen PostgreSQL's eigen weigering doet dat, en dan een tel later
    for (let i = 0; fout && !c.sock.destroyed && i < 50; i++) await new Promise(r => setTimeout(r, 10));
    if (fout) assert.ok(c.sock.destroyed, 'een geweigerde login laat de lijn open: ' + fout);
    return { fout, gehoord: Buffer.concat(db.gehoord).toString('latin1') };
  } finally {
    if (oud === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oud;
    c.einde(); await db.sluit();
  }
}
const overal = async (werk, reden, opties) => {
  for (const productie of [false, true]) {
    const r = await log(werk, { ...opties, productie });
    assert.match(String(r.fout), reden, productie ? 'productie' : 'ontwikkeling');
    assert.ok(!r.gehoord.includes(WACHTWOORD) && !/md5[0-9a-f]{32}/.test(r.gehoord), 'er is een wachtwoord verstuurd');
  }
};
const vraag = (stap, zout) => async s => { await s.lees(); s.stuur(stap, zout); await s.lees(); s.stuur('goed'); s.gereed(); };
const laatBinnen = async s => { await s.lees(); s.stuur('goed'); s.gereed(); };

test('een server die SCRAM doet en zich bewijst, komt erdoor; over TLS gebonden aan zijn certificaat', async () => {
  for (const [opties, verwacht] of [[{}, { naam: 'SCRAM-SHA-256', kop: 'n' }], [{ tls: true }, { naam: 'SCRAM-SHA-256-PLUS', kop: 'p=tls-server-end-point' }],
    [{ tls: true, extra: '&channel_binding=require' }, { naam: 'SCRAM-SHA-256-PLUS', kop: 'p=tls-server-end-point' }],
    [{ tls: true, extra: '&channel_binding=disable' }, { naam: 'SCRAM-SHA-256', kop: 'n' }]]) {
    let gezien;
    const r = await log(async s => { await s.lees(); gezien = await s.scram({ biedt: opties.tls ? PLUS : undefined, cert: DER }); }, { ...opties, productie: true });
    assert.deepEqual([r.fout, gezien], [null, { ...verwacht, goed: true }], JSON.stringify(opties));
  }
});

test('een server die het wachtwoord in klare tekst of als md5 vraagt, krijgt niets', async () => {
  await overal(vraag('klaretekst'), /vraagt password; toegestaan is scram-sha-256/);
  await overal(vraag('md5', 'zout'), /vraagt md5; toegestaan is scram-sha-256/);
  await overal(vraag('klaretekst'), /vraagt password/, { tls: true });
});

test('wie het in de connection string noemt, krijgt het, en niets anders', async () => {
  const goed = await log(vraag('klaretekst'), { extra: 'require_auth=password', productie: true });
  assert.deepEqual([goed.fout, goed.gehoord], [null, WACHTWOORD + '\0']);
  const md5 = t => crypto.createHash('md5').update(t).digest('hex');
  const oud = await log(vraag('md5', 'zout'), { extra: 'require_auth=md5,scram-sha-256', productie: true });
  assert.deepEqual([oud.fout, oud.gehoord], [null, 'md5' + md5(md5(WACHTWOORD + 'rtg') + 'zout') + '\0']);
  await overal(vraag('klaretekst'), /vraagt password; toegestaan is md5/, { extra: 'require_auth=md5' });
});

test('een wachtwoord in klare tekst gaat nooit onversleuteld naar een andere machine, ook niet op verzoek', async () => {
  const db = await valseDatabase(vraag('klaretekst'));
  try {
    const { uit } = await inKind(async ({ poort, ww }) => {
      const c = new (require('./server/pgwire').Client)({ connectionString: 'postgresql://rtg:' + ww + '@db.toetsbedrijf.nl:' + poort + '/rtg?require_auth=password' });
      c.on('error', () => {});
      return c.connect().then(() => null, e => e.message);
    }, { poort: db.poort, ww: WACHTWOORD });
    assert.match(String(uit), /klare tekst over een onversleutelde lijn/);
    assert.deepEqual(db.gehoord, []);
  } finally { await db.sluit(); }
});

test('een database die iedereen binnenlaat mag buiten productie, en in productie alleen als iemand dat opschrijft', async () => {
  assert.equal((await log(laatBinnen)).fout, null);
  assert.match(String((await log(laatBinnen, { productie: true })).fout), /vraagt geen login; toegestaan is scram-sha-256/);
  assert.equal((await log(laatBinnen, { productie: true, extra: 'require_auth=none' })).fout, null);
  assert.match(String((await log(laatBinnen, { extra: 'require_auth=scram-sha-256' })).fout), /vraagt geen login/);
});

test('zonder bewijs van de server is er geen login, waar hij ook afslaat', async () => {
  const na = werk => async s => { await s.lees(); await werk(s); };
  await overal(na(s => s.scram({ zonderBewijs: true })), /zonder te bewijzen dat hij het wachtwoord kent/);
  await overal(na(s => s.scram({ valsBewijs: true })), /serverhandtekening klopt niet/);
  await overal(na(async s => { s.stuur('sasl', 'SCRAM-SHA-256\0\0'); await s.lees(); s.stuur('goed'); s.gereed(); }), /zonder te bewijzen/);
  await overal(na(async s => { s.stuur('sasl', 'SCRAM-SHA-256\0\0'); await s.lees(); s.stuur('eind', ''); s.stuur('goed'); s.gereed(); }), /misplaatste loginstap 12/);
  await overal(na(async s => { s.stuur('vervolg', 'r=x,s=eA==,i=4096'); s.gereed(); }), /misplaatste loginstap 11/);
  await overal(na(async s => { s.gereed(); }), /gereed zonder login/);
  await overal(na(async s => { s.stuur('sasl', 'SCRAM-SHA-1\0\0'); }), /biedt geen SCRAM-SHA-256 aan/);
});

test('de server kiest niet zelf hoeveel SCRAM-rondes er gerekend worden', { timeout: 20000 }, async () => {
  const rondes = i => async s => {
    await s.lees(); s.stuur('sasl', 'SCRAM-SHA-256\0\0');
    const nonce = String(await s.lees()).split('r=')[1];
    s.stuur('vervolg', 'r=' + nonce + 'srv,s=' + Buffer.from('zout').toString('base64') + ',i=' + i);
  };
  for (const i of ['1', '4095', '1000001', '20000000', '', '4096x', '5e4', '-5000']) {
    const r = await log(rondes(i));
    assert.match(String(r.fout), /ongeldig aantal SCRAM-rondes; toegestaan is 4096 tot en met 1000000/, 'i=' + i);
    assert.ok(!r.gehoord.includes(',p='), 'er is een bewijs verstuurd bij i=' + i);
  }
  // de grenzen zelf horen erbij
  const { start, vervolg } = require('../server/pgwire/scram'), s = start();
  for (const i of [4096, 1000000])
    assert.match(String(vervolg({ ...s, password: 'x', serverFirst: 'r=' + s.nonce + 'srv,s=eA==,i=' + i }).clientFinal), /,p=/);
});

test('na de login begint niemand er opnieuw over', { timeout: 10000 }, async () => {
  const db = await valseDatabase(async s => { await s.lees(); await s.scram(); await s.lees(); s.stuur('klaretekst'); });
  const c = new Client({ connectionString: 'postgresql://rtg:' + WACHTWOORD + '@127.0.0.1:' + db.poort + '/rtg?require_auth=scram-sha-256,password' });
  c.on('error', () => {});
  try {
    await c.connect();
    await assert.rejects(c.query('select 1'), /begint opnieuw over de login/);
    assert.ok(!Buffer.concat(db.gehoord).includes(WACHTWOORD));
  } finally { c.einde(); await db.sluit(); }
});

test('wie het aanbod van channel binding onderweg weghaalt, wordt door de server gezien', async () => {
  let gezien;
  const gestript = async s => { await s.lees(); gezien = await s.scram({ biedt: ['SCRAM-SHA-256'], kan: PLUS }); };
  assert.match(String((await log(gestript, { tls: true })).fout), /channel binding negotiation error/);
  assert.deepEqual(gezien, { naam: 'SCRAM-SHA-256', kop: 'y' });
  // een server die het echt niet kan, blijft bereikbaar
  const kanNiet = async s => { await s.lees(); gezien = await s.scram(); };
  assert.equal((await log(kanNiet, { tls: true, productie: true })).fout, null);
  assert.deepEqual(gezien, { naam: 'SCRAM-SHA-256', kop: 'y', goed: true });
});

test('channel_binding=require laat niets anders door', async () => {
  const extra = '&channel_binding=require', kaal = async s => { await s.lees(); await s.scram(); };
  await overal(kaal, /biedt SCRAM-SHA-256-PLUS niet aan/, { tls: true, extra });
  await overal(kaal, /geen TLS met een certificaat/, { extra });
  assert.match(String((await log(laatBinnen, { tls: true, extra })).fout), /channel_binding=require, maar de server vraagt geen login/);
  await overal(vraag('md5', 'zout'), /channel_binding=require, maar de server vraagt md5/, { tls: true, extra: extra + '&require_auth=md5' });
});

test('een onbekende waarde is een fout, en een versoepeling staat in het opstartlog', () => {
  const url = staart => 'postgresql://rtg@127.0.0.1/rtg?' + staart;
  for (const [staart, reden] of [['require_auth=gss', /require_auth="gss" kan deze driver niet/], ['require_auth=!md5', /require_auth="!md5"/],
    ['channel_binding=ja', /channel_binding="ja" bestaat niet/]]) {
    const fouten = [];
    assert.throws(() => new Pool({ connectionString: url(staart) }), reden);
    keurOpslag({ DATABASE_URL: url(staart) }, fouten, []);
    assert.ok(fouten.some(f => reden.test(f)), fouten.join('; '));
  }
  const meld = staart => { const w = []; keurOpslag({ DATABASE_URL: url(staart) }, [], w); return w.filter(x => /require_auth/.test(x)); };
  assert.deepEqual(meld('require_auth=scram-sha-256'), []);
  assert.match(meld('require_auth=scram-sha-256,md5')[0], /require_auth laat md5 toe/);
});
