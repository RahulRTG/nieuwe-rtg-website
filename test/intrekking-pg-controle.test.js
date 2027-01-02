'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const signaal = require('../server/kern/intreksignaal');

test('gerichte PG-intrekking sluit token en sid, niet andere credentials', async () => {
  signaal._wis();
  try {
    const token = 'ingetrokken-token', sid = 'abcdefghijkl';
    const hash = signaal.vingerVanToken(token);
    let gevraagd;
    signaal.koppelOutbox({ lijst: () => [], voltooi() {}, gedeeld: async sleutels => {
      gevraagd = sleutels;
      return [
        { soort: 'token', waarde: hash, verloopt: Date.now() + 60000 },
        { soort: 'sessie', waarde: sid, verloopt: Date.now() + 60000 }
      ];
    } });
    await signaal.controleerGedeeld(token, sid);
    assert.deepEqual(gevraagd, ['token:' + hash, 'sessie:' + sid]);
    assert.equal(signaal.tokenIngetrokken(token), true);
    assert.equal(signaal.sessieIngetrokken(sid), true);
    assert.equal(signaal.tokenIngetrokken('andere-geldige-sessie'), false);
  } finally { signaal._wis(); }
});

test('ontbrekende of falende PG-intrekkingsbron is geen geslaagde controle', async () => {
  signaal._wis();
  try {
    await assert.rejects(signaal.controleerGedeeld('token'), { code: 'INTREKOPSLAG_ONZEKER' });
    signaal.koppelOutbox({ lijst: () => [], voltooi() {}, gedeeld: async () => { throw new Error('database weg'); } });
    await assert.rejects(signaal.controleerGedeeld('token'), /database weg/);
  } finally { signaal._wis(); }
});

test('een interne vinger leest dezelfde gedeelde intrekking zonder het token', async () => {
  signaal._wis();
  try {
    const fingerprint = signaal.vingerVanToken('synthetisch-brontoken'), sid = 'abcdefghijkl';
    let queries = 0;
    signaal.koppelOutbox({ lijst: () => [], voltooi() {}, gedeeld: async keys => {
      queries++;
      assert.deepEqual(keys, ['token:' + fingerprint, 'sessie:' + sid]);
      return [{ soort: 'token', waarde: fingerprint, verloopt: Date.now() + 60000 }];
    } });
    await signaal.controleerVingerGedeeld(fingerprint, sid);
    assert.equal(signaal.vingerIngetrokken(fingerprint), true);
    assert.equal(signaal.tokenIngetrokken('synthetisch-brontoken'), true);
    await signaal.controleerVingerGedeeld(fingerprint, sid);
    assert.equal(queries, 2, 'iedere controle leest de bron opnieuw');
    await assert.rejects(signaal.controleerVingerGedeeld('geen-vinger', sid), { code: 'INTREKOPSLAG_ONZEKER' });
    assert.equal(queries, 2);
  } finally { signaal._wis(); }
});

test('gerichte opslaglezing is geparametriseerd en verwijdert geen outboxregels', async () => {
  const queries = [];
  const opslag = require('../server/pgaccounts-intrekking')({ query: async (sql, waarden) => {
    queries.push({ sql, waarden });
    return { rows: [{ soort: 'token', waarde: 'vinger', verloopt: '42' }] };
  } });
  const rows = await opslag.lijst(20, ['token:vinger']);
  assert.equal(queries.length, 1);
  assert.match(queries[0].sql, /sleutel IN \(\$1\) AND verloopt >= \$2/);
  assert.deepEqual(queries[0].waarden, ['token:vinger', 20]);
  assert.equal(rows[0].verloopt, 42);
});

for (const soort of ['token', 'sessie'])
test('actuele bron leest Redis na voltooide PG-outbox zonder notificatie: ' + soort, async () => {
  const oud = process.env.REDIS_URL;
  process.env.REDIS_URL = 'redis://synthetische-bron'; signaal._wis();
  const vinger = signaal.vingerVanToken('bronproef'), sid = 'abcdefghijkl';
  let opgeslagen = null, lezingen = 0;
  const bus = { soort: 'redis', gereed: () => true, publish() {}, subscribe() {},
    herhaal: async () => [], bewaar: async () => true,
    onStand(fn) { fn({ soort: 'redis', gereed: true }); },
    async lees(sleutels) {
      lezingen++;
      assert.deepEqual(sleutels, [signaal.PREFIX + 'token:' + vinger, signaal.PREFIX + 'sessie:' + sid]);
      return sleutels.map(k => opgeslagen && k.endsWith(opgeslagen.soort + ':' + opgeslagen.waarde) ? opgeslagen : null);
    }
  };
  signaal.koppelOutbox({ lijst: () => [], voltooi() {}, gedeeld: async () => [] });
  try {
    assert.equal(signaal.koppelBus(bus), true); await new Promise(r => setImmediate(r));
    assert.equal(signaal.stand().gereed, true);
    await signaal.controleerVingerGedeeld(vinger, sid);
    opgeslagen = { versie: 1, soort, waarde: soort === 'token' ? vinger : sid, verloopt: Date.now() + 60000 };
    assert.equal(signaal.vingerIngetrokken(vinger), false);
    assert.equal(signaal.sessieIngetrokken(sid), false);
    await signaal.controleerVingerGedeeld(vinger, sid);
    assert.equal(soort === 'token' ? signaal.vingerIngetrokken(vinger) : signaal.sessieIngetrokken(sid), true);
    assert.equal(lezingen, 2, 'geen positieve cache tussen aanvragen');
  } finally { signaal._wis(); if (oud === undefined) delete process.env.REDIS_URL; else process.env.REDIS_URL = oud; }
});

for (const fout of ['ontbreekt', 'storing', 'kort', 'vreemde-sleutel', 'vervangen'])
test('actuele Redis-intrekkingsbron weigert ' + fout, async () => {
  const oud = process.env.REDIS_URL;
  process.env.REDIS_URL = 'redis://synthetische-bron'; signaal._wis();
  const vinger = signaal.vingerVanToken('bronproef'), sid = 'abcdefghijkl';
  const bus = { soort: 'redis', gereed: () => true, publish() {}, subscribe() {}, herhaal: async () => [],
    bewaar: async () => true, onStand(fn) { fn({ soort: 'redis', gereed: true }); },
    async lees() {
      if (fout === 'storing') throw new Error('proefstoring');
      if (fout === 'kort') return [];
      if (fout === 'vreemde-sleutel') return [{ versie: 1, soort: 'token',
        waarde: signaal.vingerVanToken('ander'), verloopt: Date.now() + 60000 }, null];
      if (fout === 'vervangen') signaal._wis();
      return [null, null];
    }
  };
  if (fout === 'ontbreekt') delete bus.lees;
  signaal.koppelOutbox({ lijst: () => [], voltooi() {}, gedeeld: async () => [] });
  try {
    assert.equal(signaal.koppelBus(bus), true); await new Promise(r => setImmediate(r));
    assert.equal(signaal.stand().gereed, true);
    await assert.rejects(signaal.controleerVingerGedeeld(vinger, sid), { code: 'INTREKOPSLAG_ONZEKER' });
  } finally { signaal._wis(); if (oud === undefined) delete process.env.REDIS_URL; else process.env.REDIS_URL = oud; }
});

for (const [vorm, rows] of [['null', null], ['leeg object', [{}]], ['verkeerde sleutel', [{ soort: 'token', waarde: 'a'.repeat(64), verloopt: Date.now() + 60000 }]]])
test('misvormde of verkeerde gerichte PG-rij is geen geldig leeg antwoord: ' + vorm, async () => {
  signaal._wis();
  signaal.koppelOutbox({ lijst: () => [], voltooi() {}, gedeeld: async () => rows });
  try { await assert.rejects(signaal.controleerVingerGedeeld('b'.repeat(64)), { code: 'INTREKOPSLAG_ONZEKER' }); }
  finally { signaal._wis(); }
});

test('vervanging van de PG-bron tijdens lezen maakt het oude antwoord ongeldig', async () => {
  signaal._wis();
  const gestart = Promise.withResolvers(), vrij = Promise.withResolvers();
  signaal.koppelOutbox({ lijst: () => [], voltooi() {}, gedeeld: async () => {
    gestart.resolve(); await vrij.promise; return [];
  } });
  const bezig = signaal.controleerVingerGedeeld('b'.repeat(64));
  const geweigerd = assert.rejects(bezig, { code: 'INTREKOPSLAG_ONZEKER' });
  await gestart.promise;
  signaal.koppelOutbox({ lijst: () => [], voltooi() {}, gedeeld: async () => [] });
  vrij.resolve();
  try { await geweigerd; } finally { signaal._wis(); }
});
