/* De bestaande Pages-bron wordt ook via de echte Node-voordeur bediend.
   Geen HTML-kopie: dezelfde lees-, herschrijf-, nonce- en HEAD-keten. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const web = require('../server/web');
const landing = require('../server/middleware/landing');
const { bureaublad, cspNonce, opPagina } = require('../server/middleware/voordeur');
const PUBLIC = path.join(__dirname, '..', 'public');
const ALIASES = ['/explore', '/explore/', '/explore/index.html'];

function request(server, url, method = 'GET', host = 'www.rahultravelgroup.test') {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port: server.address().port,
      path: url, method, headers: { host, 'accept-encoding': 'identity' } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end();
  });
}
async function start(nonce) {
  const app = web();
  bureaublad(app);
  app.use(cspNonce(PUBLIC, nonce));
  app.use(web.static(PUBLIC));
  const server = http.createServer(app);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return server;
}
const nonceOf = response => /'nonce-([^']+)'/.exec(response.headers['content-security-policy'] || '')?.[1];

test('Explore heeft één expliciete repositorybron en geen open bestandsresolver', () => {
  const source = path.resolve(PUBLIC, '..', 'explore', 'index.html');
  for (const alias of ALIASES) assert.deepEqual(landing.openbareBron(PUBLIC, alias), { bestand: source, pad: '/explore/' });
  assert.equal(landing.openbareBron(PUBLIC, '/').bestand, landing.bronbestand(PUBLIC));
  for (const url of ['/explore/../geheim.html', '/explore//', '/explorex', '/explore/private.html', '//explore', '/explore%2findex.html']) {
    assert.equal(landing.openbareBron(PUBLIC, url), null, url);
  }
  assert.equal(fs.existsSync(path.join(PUBLIC, 'explore', 'index.html')), false, 'geen tweede HTML-bron onder public');
});

test('Node herschrijft alleen de bekende basisadressen, niet een lookalike host', () => {
  const source = '<meta name="rtg-asset-base" content="../public"><meta name="rtg-app-base" content="https://app.rahultravelgroup.com/">' +
    '<link href="../public/site/explore.css"><script src="../public/site/explore.js"></script>' +
    '<a href="https://app.rahultravelgroup.com/apps/app.html">App</a>' +
    '<a href="https://appXrahultravelgroupXcom/apps/app.html">Andere host</a>';
  const actual = landing.voorNode(source);
  assert.match(actual, /name="rtg-asset-base" content="\/"/);
  assert.match(actual, /name="rtg-app-base" content="\/"/);
  assert.match(actual, /href="\/site\/explore\.css"/);
  assert.match(actual, /src="\/site\/explore\.js"/);
  assert.match(actual, /href="\/apps\/app\.html"/);
  assert.match(actual, /https:\/\/appXrahultravelgroupXcom\/apps\/app\.html/);
});

for (const enabled of [false, true]) test('Explore GET/HEAD via Node met nonce ' + (enabled ? 'aan' : 'uit'), async () => {
  const server = await start(enabled), observed = [];
  opPagina(url => observed.push(url));
  try {
    const source = fs.readFileSync(path.resolve(PUBLIC, '..', 'explore', 'index.html'), 'utf8');
    for (const url of ALIASES) {
      const get = await request(server, url), head = await request(server, url, 'HEAD');
      assert.equal(get.status, 200, url);
      assert.equal(head.status, 200, 'HEAD ' + url);
      assert.match(get.headers['content-type'], /text\/html/);
      assert.equal(head.body, '');
      assert.equal(Number(head.headers['content-length']), Buffer.byteLength(get.body));
      assert.match(get.body, /id="productkaart"/);
      assert.doesNotMatch(get.body, /(?:href|src)="\.\.\/public\//);
      for (const name of ['rtg-asset-base', 'rtg-app-base']) {
        assert.match(get.body, new RegExp('name="' + name + '" content="/"'));
      }
      if (enabled) {
        const nonce = nonceOf(get);
        assert.ok(nonce, 'dezelfde nonce-CSP als de app');
        assert.ok(nonceOf(head));
        assert.notEqual(nonceOf(head), nonce, 'ook HEAD krijgt een eigen nonce');
        assert.doesNotMatch(get.headers['content-security-policy'], /script-src[^;]*unsafe-inline/);
        const scripts = [...get.body.matchAll(/<script\b([^>]*)>/g)];
        assert.ok(scripts.length > 0);
        for (const script of scripts) assert.ok(script[1].includes('nonce="' + nonce + '"'), 'ieder script is gestempeld');
      } else {
        assert.equal(get.body, landing.voorNode(source), 'het antwoord is exact de ene canonieke bron met lokale URL’s');
        assert.equal(nonceOf(get), undefined);
      }
    }
    assert.deepEqual(observed, ALIASES.flatMap(url => [url, url]), 'journalen bewaren de werkelijk bediende URL');
    assert.equal((await request(server, '/explore', 'POST')).status, 404, 'POST is geen verkapt lees- of schrijfpad');
    const appRoot = await request(server, '/', 'GET', 'app.rahultravelgroup.test');
    assert.equal(appRoot.status, 200);
    assert.match(appRoot.body, /data-ios-home/);
    assert.doesNotMatch(appRoot.body, /data-page="rtg-landing"/);
    const publicRoot = await request(server, '/');
    assert.match(publicRoot.body, /data-page="rtg-landing"/, 'www blijft de bestaande landing');
    const appExplore = await request(server, '/explore/', 'GET', 'app.rahultravelgroup.test');
    assert.match(appExplore.body, /id="productkaart"/, 'de apphost kaapt alleen / en niet Explore');
  } finally { opPagina(null); await new Promise(resolve => server.close(resolve)); }
});
