'use strict';
/* NAAR BUITEN: elke plek die zelf TLS spreekt, belt onder het profiel `extern` van
   server/lib/tls-beleid.js. De bellers staan in ./lib/tls-bellers.js en bellen echte
   servers; de toets kijkt wie er doorkomt en wie het meldt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EXTERN, naam } = require('./lib/tls-bellers');
const { overkant } = require('./lib/tls-overkant');
const { NOEMT_GROEP } = require('./lib/handdruk');
const { ec, rsa, inKind } = require('./lib/tls-kind').vertrouwen(Object.keys(EXTERN).map(naam).concat('relay.toetsbedrijf.nl'));

async function belAlle(tlsOpties, env) {
  const o = await overkant(tlsOpties);
  try {
    const { uit, regels } = await inKind(poorten => require('./test/lib/tls-bellers').belAlle(poorten), o.poorten, env);
    for (const k of Object.keys(uit)) uit[k].gemeld = regels.filter(r => r.includes('[tls] ' + naam(k) + ' ')).length;
    return uit;
  } finally { await o.sluit(); }
}

test('tegen een overkant die alleen hybride wil, komt iedereen door en is er niets te melden', async () => {
  const uit = await belAlle({ ...ec, minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' });
  for (const [k, r] of Object.entries(uit)) assert.deepEqual([k, r.ok, r.tekst, r.gemeld], [k, true, undefined, 0]);
  // de post zegt zelf wat er is afgesproken, en niet wat er werd aangeboden
  for (const k of ['smtps', 'starttls', 'mx']) assert.deepEqual(uit[k].tls,
    { protocol: 'TLSv1.3', groep: NOEMT_GROEP ? 'X25519MLKEM768' : null, hybride: NOEMT_GROEP ? true : null }, k);
});

test('een derde partij die het nog niet kan blijft bereikbaar, en elke beller meldt dat een keer', async () => {
  for (const [opties, protocol] of [[{ minVersion: 'TLSv1.3', ecdhCurve: 'X25519' }, 'TLSv1.3'],
    [{ maxVersion: 'TLSv1.2', ecdhCurve: 'prime256v1', ciphers: 'ECDHE-ECDSA-AES128-GCM-SHA256' }, 'TLSv1.2']]) {
    const uit = await belAlle({ ...ec, ...opties });
    for (const [k, r] of Object.entries(uit)) assert.deepEqual([k, r.ok, r.tekst, r.gemeld], [k, true, undefined, 1], protocol);
    for (const k of ['smtps', 'starttls', 'mx']) assert.deepEqual([uit[k].tls.protocol, uit[k].tls.hybride], [protocol, false], k);
  }
});

test('zonder ECDHE of zonder AEAD komt er geen verbinding, bij geen enkele beller', async () => {
  /* Dit onderscheidt het beleid van de standaard van Node: die neemt beide aan. */
  for (const [cert, ciphers] of [[rsa, 'AES256-GCM-SHA384'], [ec, 'ECDHE-ECDSA-AES256-SHA384']]) {
    const uit = await belAlle({ ...cert, maxVersion: 'TLSv1.2', ciphers });
    for (const [k, r] of Object.entries(uit)) assert.equal(r.ok, false, k + ' nam ' + ciphers + ' aan');
  }
});

test('de instelling bereikt elke beller: klassiek is klassiek, en een onbekende waarde belt niet', async () => {
  const hybride = { ...ec, minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' };
  for (const [k, r] of Object.entries(await belAlle(hybride, { RTG_TLS_BELEID: 'klassiek' }))) assert.equal(r.ok, false, k);
  for (const [k, r] of Object.entries(await belAlle(hybride, { RTG_TLS_BELEID: 'streng' })))
    assert.deepEqual([k, r.ok, r.code || 'RTG_TLS_BELEID'], [k, false, 'RTG_TLS_BELEID'], r.tekst);
});

test('de eigenaarsclaim belt de eigen voordeur ook onder het beleid', async () => {
  // hij gaat naar deze machine zelf maar keurt het certificaat tegen het domein, dus haal.js past hier niet
  const claim = async tlsOpties => {
    const o = await overkant(tlsOpties);
    try {
      return (await inKind(({ poort, domein }) => require('./scripts/eigenaar-claim')
        .plaatselijkeRegistratie({ poort, domein, body: {} }).then(r => r.status, e => e.code), { poort: o.poorten.web, domein: naam('http') })).uit;
    } finally { await o.sluit(); }
  };
  assert.equal(await claim({ ...ec, minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' }), 200);
  assert.equal(await claim({ ...ec, minVersion: 'TLSv1.3', ecdhCurve: 'X25519' }), 200, 'ook een server onder RTG_TLS_BELEID=klassiek');
  assert.notEqual(await claim({ ...ec, maxVersion: 'TLSv1.2', ciphers: 'ECDHE-ECDSA-AES256-SHA384' }), 200, 'maar niet zonder AEAD');
});

test('post naar een smarthost gaat niet in platte tekst over een net, en in productie nergens heen dan de eigen machine', async () => {
  const draai = async (extra, env) => {
    const o = await overkant(ec, extra);
    try {
      return (await inKind(async poort => {
        const stuur = host => require('./server/smtp').createTransport('smtp://' + host + ':' + poort, { timeout: 1500 })
          .sendMail({ from: 'a@b.nl', to: 'c@d.nl', subject: 'x', text: 'x' }).then(r => 'weg ' + JSON.stringify(r.tls), e => e.message);
        return [await stuur('relay.toetsbedrijf.nl'), await stuur('127.0.0.1'), await stuur('relay.local'), await stuur('u:p@relay.local')];
      }, o.poorten.smtp, env)).uit;
    } finally { await o.sluit(); }
  };
  const [buiten, eigen, net] = await draai({ plat: true });
  assert.match(buiten, /relay\.toetsbedrijf\.nl biedt geen TLS aan/);
  assert.equal(eigen, 'weg null', 'naar een relay op deze machine mag het wel');
  assert.equal(net, 'weg null', 'en buiten productie naar een mailvanger op het eigen netwerk');
  const echt = await draai({ plat: true }, { NODE_ENV: 'production' });
  for (const i of [0, 2, 3]) assert.match(echt[i], /biedt geen TLS aan; naar een andere machine gaat geen post in platte tekst/, 'met en zonder inlog');
  assert.equal(echt[1], 'weg null', 'een relay op deze machine blijft mogen');
  assert.match((await draai({}, { NODE_ENV: 'production' }))[0], /^weg \{"protocol":"TLSv1\.3"/, 'met STARTTLS gaat het gewoon weg');
  // en een mailserver die na de handdruk zwijgt kost een bericht, niet het proces
  const [stil] = await draai({ zwijgt: true });
  assert.match(stil, /tijd verstreken/);
});

test('een bericht dat daarop stukloopt, blijft staan in de outbox', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-outbox-'));
  const o = await overkant(ec, { plat: true });
  try {
    const { uit, regels } = await inKind(async map => {
      const fs = require('node:fs'), uitbak = map + '/outbox';
      require('./server/mail').send('lid@voorbeeld.nl', 'Herstel', 'de link');
      const lees = () => fs.existsSync(uitbak) ? fs.readdirSync(uitbak).map(f => fs.readFileSync(uitbak + '/' + f, 'utf8')) : [];
      for (let i = 0; i < 200 && !lees().some(b => b.includes('de link')); i++) await new Promise(r => setTimeout(r, 20));
      return lees();
    }, map, { NODE_ENV: 'production', RTG_DATA_DIR: map, SMTP_URL: 'smtp://relay.toetsbedrijf.nl:' + o.poorten.smtp });
    assert.equal(uit.length, 1);
    assert.match(uit[0], /Subject: Herstel\n\nde link/);
    assert.ok(regels.some(r => /verzenden mislukt, naar outbox:.*biedt geen TLS aan/.test(r)), regels.join('\n'));
  } finally { await o.sluit(); fs.rmSync(map, { recursive: true, force: true }); }
});
