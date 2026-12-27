/* Regressietest N38: de zaakdoos-journaalhaak staat NA jsonGzip(), zodat
   gecomprimeerde antwoorden >= 1024 bytes in de lokale doosmodus in het
   naspeeljournaal komen. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { jsonGzip } = require('../server/middleware/compressie');
const maakDoosJournaal = require('../server/opzet/doosjournaal');

function maakServer(registreer, payload) {
  const lagen = [];
  const app = { use: (fn) => lagen.push(fn) };
  registreer(app);
  const srv = http.createServer((req, res) => {
    req.method = req.method || 'POST';
    req.path = String(req.url || '/').split('?')[0];
    req.body = { tafel: 7 };
    req.get = (k) => req.headers[String(k).toLowerCase()];
    res.status = (c) => { res.statusCode = c; return res; };
    res.set = (k, v) => { res.setHeader(k, v); return res; };
    res.send = (b) => { res.end(Buffer.isBuffer(b) ? b : String(b)); return res; };
    res.json = (d) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(d)); return res; };
    let i = 0;
    const next = () => {
      const fn = lagen[i++];
      if (fn) fn(req, res, next);
      else res.json(payload);
    };
    next();
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, port: srv.address().port })));
}

test('N38: groot gzip-antwoord (>=1024 B) komt wél in het zaakdoos-journaal', async () => {
  const regels = [];
  const zaakdoos = {
    actief: true,
    modusVan: () => 'lokaal',
    journaalPadOk: (p) => p === '/api/supplier/order/status',
    schrijfJournaal: (pad, body, data) => regels.push({ pad, body, len: JSON.stringify(data).length })
  };
  const groot = { ok: true, vul: 'x'.repeat(2000) };
  const { srv, port } = await maakServer((app) => {
    app.use(jsonGzip());
    maakDoosJournaal({ app, zaakdoos });
  }, groot);
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/supplier/order/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'accept-encoding': 'gzip' },
      body: '{}'
    });
    assert.equal(r.status, 200);
    assert.equal(regels.length, 1, 'groot gzip-antwoord moet in het journaal staan');
    assert.equal(regels[0].pad, '/api/supplier/order/status');
  } finally {
    srv.close();
  }
});

test('N38: poortwachters.js mount doosjournaal ná jsonGzip()', () => {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'server', 'opzet', 'poortwachters.js'), 'utf8');
  const iGzip = bron.indexOf('app.use(jsonGzip())');
  const iDoos = bron.indexOf("require('./doosjournaal')");
  assert.ok(iGzip > 0, 'jsonGzip moet in poortwachters.js staan');
  assert.ok(iDoos > iGzip, 'doosjournaal moet NA jsonGzip() gemount worden');
});
