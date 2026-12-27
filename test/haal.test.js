'use strict';
/* DE FETCH DIE HET TLS-BELEID KENT (server/lib/haal.js), tegen echte TLS-servers.

   Twee dingen staan hier vast. Een eigen lijn valt niet stil terug op een klassieke
   sleuteluitwisseling en gaat niet in platte tekst over een net. En wie van fetch
   overstapt merkt aan het antwoord niets: dezelfde vraag gaat naast elkaar door
   allebei, en de uitkomst moet gelijk zijn. */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const https = require('node:https');
const zlib = require('node:zlib');
const { luister, sluit } = require('./lib/handdruk');

const HUIS = 'huis.bel.example', BUUR = 'buur.bel.example', OPENBAAR = 'openbaar.toetsbedrijf.nl';
const { ec, inKind } = require('./lib/tls-kind').vertrouwen([HUIS, BUUR, OPENBAAR, 'motor', 'localhost']);

/* Een overkant die teruggeeft wat hij kreeg, en alles doet wat een webserver ons kan aandoen. */
async function metServer(werk, opties, mod = https) {
  const server = mod.createServer({ ...ec, ...opties }, (q, a) => {
    const u = new URL(q.url, 'https://x'), brokken = [];
    q.on('data', b => brokken.push(b)); q.on('error', () => {});
    q.on('end', () => {
      const stuur = (code, koppen) => { a.writeHead(code, koppen); a.end(); };
      const pakIn = { gzip: zlib.gzipSync, br: zlib.brotliCompressSync, deflate: zlib.deflateSync }[u.pathname.slice(1)];
      if (pakIn) { a.setHeader('content-encoding', u.pathname.slice(1)); return a.end(pakIn(Buffer.from('ingepakt '.repeat(50)))); }
      if (u.pathname === '/door') return stuur(302, { location: u.searchParams.get('naar') });
      if (u.pathname === '/rond') return stuur(307, { location: '/rond' });
      if (u.pathname === '/leeg') return stuur(204);
      if (u.pathname === '/traag') return setTimeout(() => a.end('laat'), 4600);
      if (u.pathname === '/zwijg') return undefined;
      if (u.pathname === '/stroom') { a.write('een'); return setTimeout(() => a.end('twee'), 700); }
      if (u.pathname === '/breekt') { a.writeHead(200, { 'content-length': '100' }); a.write('half'); return setTimeout(() => a.destroy(), 60); }
      a.statusCode = Number(u.searchParams.get('code')) || 200;
      a.setHeader('x-dubbel', ['a', 'b']);
      const k = q.headers;
      a.end(JSON.stringify({ methode: q.method, pad: q.url, lijf: Buffer.concat(brokken).toString('latin1'), soort: k['content-type'],
        lengte: k['content-length'], sleutel: k.authorization, eigen: k['x-eigen'], accept: k.accept, wie: k['user-agent'],
        pak: k.range && k['accept-encoding'] }));      // de volle lijst verschilt per Node: fetch op 26 vraagt ook zstd
    });
  });
  let lijnen = 0;
  server.on(mod === https ? 'secureConnection' : 'connection', () => lijnen++);
  server.on('tlsClientError', () => {});
  const poort = await luister(server);
  try { return await werk(poort, () => lijnen); } finally { await sluit(server); }
}
const poging = `async (p) => { try { const r = await p(); return { status: r.status, tekst: await r.text() }; }
  catch (e) { return { code: e.code || e.name, tekst: e.message }; } }`;

test('een eigen lijn: hybride of geen verbinding, en dat staat er in gewone woorden bij', async () => {
  const roep = `async ({ poort, namen }) => {
    const haal = require('./server/lib/haal'), poging = ${poging}, uit = {};
    for (const n of namen) uit[n] = await poging(() => haal.intern('https://' + n + ':' + poort + '/echo', { headers: { authorization: 'Bearer geheim' } }));
    return uit;
  }`;
  await metServer(async poort => {
    const { uit, regels } = await inKind(roep, { poort, namen: [HUIS] });
    assert.equal(uit[HUIS].status, 200);
    assert.equal(JSON.parse(uit[HUIS].tekst).sleutel, 'Bearer geheim');
    assert.deepEqual(regels, []);
  }, { minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' });

  for (const kan of [{ ecdhCurve: 'X25519' }, { maxVersion: 'TLSv1.2' }]) await metServer(async poort => {
    const dicht = await inKind(roep, { poort, namen: [HUIS] });
    assert.equal(dicht.uit[HUIS].code, 'RTG_TLS_GEEN_HYBRIDE');
    assert.match(dicht.uit[HUIS].tekst, /huis\.bel\.example:\d+ spreekt geen TLS 1\.3 met een hybride groep.*RTG_TLS_INTERN_VOORKEUR/);
    // de uitzondering geldt voor de genoemde host en voor geen ander, en zij is hoorbaar
    const los = await inKind(roep, { poort, namen: [HUIS, BUUR] }, { RTG_TLS_INTERN_VOORKEUR: HUIS });
    assert.equal(los.uit[HUIS].status, kan.maxVersion ? undefined : 200, 'TLS 1.2 blijft ook met de uitzondering dicht');
    assert.equal(los.uit[BUUR].code, 'RTG_TLS_GEEN_HYBRIDE');
    assert.equal(los.regels.filter(r => /RTG_TLS_INTERN_VOORKEUR: huis\.bel\.example mag terugvallen/.test(r)).length, 1);
    if (!kan.maxVersion) assert.equal(los.regels.filter(r => /huis\.bel\.example koos TLSv1\.3 met een klassieke/.test(r)).length, 1);
  }, kan);
});

test('een verkeerd certificaat is geen geval van "kan geen hybride"', async () => {
  await metServer(async poort => {
    const { uit } = await inKind(`async poort => (${poging})(() => require('./server/lib/haal').intern('https://vreemd.bel.example:' + poort + '/echo'))`, poort);
    assert.equal(uit.code, 'ERR_TLS_CERT_ALTNAME_INVALID');
  });
});

test('een eigen lijn gaat niet in platte tekst over een net', async () => {
  await metServer(async poort => {
    const { uit } = await inKind(`async ({ poort, H, O }) => {
      const haal = require('./server/lib/haal'), poging = ${poging}, vraag = (wie, host, o) => poging(() => haal[wie]('http://' + host + ':' + poort + '/echo', o));
      return { zelf: await vraag('intern', '127.0.0.1'), net: await vraag('intern', H), gezegd: await vraag('intern', H, { plat: true }),
        motor: await vraag('eigenNet', 'motor'), lan: await vraag('eigenNet', 'huis.local'), buiten: await vraag('eigenNet', O),
        omweg: await vraag('eigenNet', O, { plat: true }), derde: await vraag('extern', O),
        bestand: await poging(() => haal.extern('file:///etc/hostname')) };
    }`, { poort, H: HUIS, O: OPENBAAR });
    for (const k of ['zelf', 'gezegd', 'motor', 'lan', 'derde']) assert.equal(uit[k].status, 200, k + ': ' + uit[k].tekst);
    for (const k of ['net', 'buiten', 'omweg', 'bestand']) assert.equal(uit[k].code, 'RTG_TLS_ONVERSLEUTELD', k);
  }, {}, http);
  // en over https is een buur gewoon een eigen lijn
  await metServer(async poort => {
    const { uit } = await inKind(`async poort => (${poging})(() => require('./server/lib/haal').eigenNet('https://motor:' + poort + '/echo'))`, poort);
    assert.equal(uit.code, 'RTG_TLS_GEEN_HYBRIDE');
  }, { ecdhCurve: 'X25519' });
});

test('dezelfde vraag geeft hetzelfde antwoord als fetch', async () => {
  await metServer(async poort => {
    const { uit } = await inKind(async ({ basis }) => {
      const { extern } = require('./server/lib/haal');
      const vragen = { kaal: ['/echo?a=1'], fout: ['/echo?code=500'], nietdaar: ['/echo?code=404'], leeg: ['/leeg'], hoofd: ['/echo', { method: 'HEAD' }],
        json: ['/echo', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer x' }, body: '{"é":1}' }],
        tekst: ['/echo', { method: 'PUT', body: 'los' }], velden: ['/echo', { method: 'POST', body: new URLSearchParams({ a: 'b c' }) }],
        bytes: ['/echo', { method: 'POST', body: Buffer.from([1, 2, 255]) }], legepost: ['/echo', { method: 'POST', body: '' }],
        gzip: ['/gzip'], br: ['/br'], deflate: ['/deflate'], door: ['/door?naar=/echo'], zelf: ['/door?naar=/echo', { redirect: 'manual' }] };
      const kijk = async r => ({ ok: r.ok, status: r.status, tekst: await r.text(),
        koppen: [...r.headers].filter(([k]) => !['date', 'connection', 'keep-alive', 'content-encoding', 'content-length', 'transfer-encoding'].includes(k)) });
      const uit = {};
      for (const [naam, [pad, o]] of Object.entries(vragen)) uit[naam] = [await kijk(await extern(basis + pad, o)), await kijk(await fetch(basis + pad, o))];
      return uit;
    }, { basis: 'https://' + HUIS + ':' + poort });
    for (const [naam, [van, vanFetch]] of Object.entries(uit)) assert.deepEqual(van, vanFetch, naam);
    assert.equal(uit.gzip[0].tekst, 'ingepakt '.repeat(50), 'uitgepakt en niet twee keer hetzelfde verkeerde antwoord');
    assert.equal(uit.zelf[0].status, 302);
    assert.equal(uit.door[0].status, 200);
    assert.equal(JSON.parse(uit.json[0].tekst).lijf, Buffer.from('{"é":1}').toString('latin1'));
  });
});

test('een formulier met een bestand komt als formulier aan, en een deel van een bestand komt kaal', async () => {
  await metServer(async poort => {
    const { uit } = await inKind(async basis => {
      const { extern } = require('./server/lib/haal'), f = new FormData();
      f.set('model', 'klein'); f.set('file', new Blob([Buffer.from('geluid')]), 'opname.webm');
      return { form: await (await extern(basis, { method: 'POST', body: f })).json(), deel: await (await extern(basis, { headers: { range: 'bytes=0-9' } })).json() };
    }, 'https://' + HUIS + ':' + poort + '/echo');
    const { form, deel } = uit;
    const terug = await new Response(Buffer.from(form.lijf, 'latin1'), { headers: { 'content-type': form.soort } }).formData();
    assert.equal(terug.get('model'), 'klein');
    assert.equal(terug.get('file').name, 'opname.webm');
    assert.equal(await terug.get('file').text(), 'geluid');
    assert.equal(form.lengte, String(form.lijf.length));
    assert.equal(deel.pak, 'identity');
  });
});

test('een omleiding: nooit voor een eigen lijn, nooit naar platte tekst, en de sleutel blijft thuis', async () => {
  await metServer(async (poort) => {
    const { uit } = await inKind(`async ({ poort, H, B }) => {
      const haal = require('./server/lib/haal'), poging = ${poging}, koppen = { authorization: 'Bearer x', 'x-eigen': 'y' };
      const thuis = 'https://' + H + ':' + poort, naar = doel => thuis + '/door?naar=' + encodeURIComponent(doel);
      return { intern: await poging(() => haal.intern(naar('/echo'), { headers: koppen, redirect: 'follow' })),
        zelfde: await poging(() => haal.extern(naar('/echo'), { headers: koppen })),
        ander: await poging(() => haal.extern(naar('https://' + B + ':' + poort + '/echo'), { headers: koppen })),
        plat: await poging(() => haal.extern(naar('http://' + H + ':' + poort + '/echo'))),
        rond: await poging(() => haal.extern(thuis + '/rond')),
        nooit: await poging(() => haal.extern(naar('/echo'), { redirect: 'error' })),
        post: await poging(() => haal.extern(naar('/echo'), { method: 'POST', body: 'x' })) };
    }`, { poort, H: HUIS, B: BUUR });
    assert.equal(uit.intern.status, 302);
    assert.equal(uit.post.status, 302, 'een schrijvend verzoek gaat niet stil ergens anders heen');
    const zelfde = JSON.parse(uit.zelfde.tekst), ander = JSON.parse(uit.ander.tekst);
    assert.deepEqual([zelfde.sleutel, zelfde.eigen], ['Bearer x', 'y']);
    assert.deepEqual([ander.sleutel, ander.eigen, ander.accept, ander.pad], [undefined, undefined, '*/*', '/echo']);
    for (const k of ['plat', 'rond', 'nooit']) assert.equal(uit[k].code, 'RTG_OMLEIDING', k);
    assert.match(uit.plat.tekst, /onversleuteld/);
    assert.match(uit.rond.tekst, /blijft doorsturen/);
  });
});

test('het antwoord stroomt, traag mag, en wie afbreekt of afgebroken wordt hoort dat', async () => {
  await metServer(async poort => {
    const { uit } = await inKind(`async basis => {
      const { extern } = require('./server/lib/haal'), poging = ${poging};
      const begin = Date.now(), r = await extern(basis + '/stroom'), lezer = r.body.getReader();
      const eerste = Buffer.from((await lezer.read()).value).toString(), na = Date.now() - begin;
      const rest = Buffer.from((await lezer.read()).value).toString();
      const stop = new AbortController(); setTimeout(() => stop.abort(), 150);
      const [traag, weg, laat, half, vooraf, dicht] = await Promise.all([
        poging(() => extern(basis + '/traag')),
        poging(() => extern(basis + '/stroom', { signal: stop.signal })),
        poging(() => extern(basis + '/zwijg', { signal: AbortSignal.timeout(200) })),
        poging(() => extern(basis + '/breekt')),
        poging(() => extern(basis + '/echo', { signal: AbortSignal.abort() })),
        poging(() => extern('https://127.0.0.1:1/'))]);
      return { eerste, rest, na, traag, weg, laat, half, vooraf, dicht };
    }`, 'https://' + HUIS + ':' + poort);
    assert.deepEqual([uit.eerste, uit.rest], ['een', 'twee']);
    assert.ok(uit.na < 600, 'het eerste stuk kwam pas na ' + uit.na + ' ms');
    assert.equal(uit.traag.tekst, 'laat', 'een antwoord dat langer op zich laat wachten dan de agent stille lijnen houdt');
    assert.equal(uit.weg.code, 'ABORT_ERR');
    assert.equal(uit.laat.code, 23, 'TimeoutError, net als bij fetch');
    assert.equal(uit.half.status, undefined, 'een half antwoord telt niet als heel');
    assert.ok(uit.vooraf.code);
    assert.equal(uit.dicht.code, 'ECONNREFUSED');
    assert.ok(uit.dicht.tekst);
  });
});

test('een lijn wordt hergebruikt, ook als niemand het antwoord leest', async () => {
  await metServer(async (poort, lijnen) => {
    await inKind(async basis => {
      const { intern } = require('./server/lib/haal');
      for (let i = 0; i < 5; i++) { await intern(basis); await new Promise(r => setTimeout(r, 40)); }
    }, 'https://' + HUIS + ':' + poort + '/echo');
    assert.equal(lijnen(), 1);
  });
});
