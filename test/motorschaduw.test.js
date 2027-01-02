/* De spiegel naar de Rust-motor: wat de motor niet aannam blijft staan, wat hij afkeurt telt
   als verloren, en een motor die zwijgt houdt de rij niet vast. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const http = require('node:http');
const { wachtOpWaarde } = require('./helper');
const wachtOp = (f, wat) => wachtOpWaarde(f, { wat });

test('500 blijft staan, 400 telt als verloren, daarna loopt de rij weer leeg', async () => {
  const gekregen = []; let antwoord = 500, vragen = 0;
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', d => { b += d; }); req.on('end', () => {
    if (req.url.endsWith('/status')) return res.end(JSON.stringify({ som: 0, klopt: true }));
    vragen++; if (antwoord === 200) gekregen.push(...JSON.parse(b).boekingen.map(x => x.centen));
    res.statusCode = antwoord; res.end('{}'); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const oud = process.env.RTG_MOTOR_SHADOW;
  process.env.RTG_MOTOR_SHADOW = 'http://127.0.0.1:' + srv.address().port;
  try {
    const s = require('../server/kern/pay/schaduw')();
    s.spiegel({ van: 'a', naar: 'b', centen: 1 });
    await wachtOp(() => vragen >= 2, 'een geweigerde batch hoort opnieuw te worden aangeboden');
    assert.equal((await s.stand(0)).wacht, 1);
    antwoord = 200; await wachtOp(() => gekregen.length === 1, 'de batch komt alsnog aan');
    antwoord = 400; const voor = vragen; s.spiegel({ van: 'a', naar: 'b', centen: 2 });
    await wachtOp(() => vragen > voor, 'de tweede batch');
    await wachtOp(async () => (await s.stand(0)).verloren === 1, 'de afgekeurde batch telt als verloren');
    const stand = await s.stand(0);
    assert.deepEqual([stand.wacht, stand.verloren, gekregen], [0, 1, [1]]);
  } finally { if (oud === undefined) delete process.env.RTG_MOTOR_SHADOW; else process.env.RTG_MOTOR_SHADOW = oud; srv.closeAllConnections(); srv.close(); }
});
