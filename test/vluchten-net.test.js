'use strict';
/* Valt een antwoord weg, dan vraagt het scherm Vluchten het zelf nog eens. De echte
   helper draait hier tegen een nagemaakte verbinding. Wat hier bewezen wordt:
   - boeken, wijzigen en aanvragen gaan met precies hetzelfde verzoek opnieuw, en
     hooguit twee keer; daarna staat er dat we het niet weten, en het scherm hoort dat
     ook (`onbekend`), zodat het nooit "mislukt" zegt;
   - een weigering is een antwoord, en die herhalen we nooit;
   - alles zonder sleutel gaat een keer weg, behalve als de opslag zelf zegt dat hij
     niets vastlegde;
   - elk pad dat we herhalen kent de server ook echt als "beslist zelf over een
     herhaling", en elk scherm stuurt daar een sleutel mee.
   test/vluchten-ds.e2e.js bewijst hetzelfde in een browser tegen een echte server. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const lees = f => fs.readFileSync(path.join(__dirname, '../public/apps', f), 'utf8'), BRON = lees('vluchten-net.js');
const paden = naam => [...BRON.match(new RegExp('const ' + naam + ' = \\[([^\\]]*)\\]'))[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const MET_SLEUTEL = paden('MET_SLEUTEL'), KIJKT_ZELF = paden('KIJKT_ZELF');

/* De verbinding geeft deze antwoorden, op volgorde; wat er te veel wordt gevraagd valt op. */
function net(antwoorden, poort) {
  const vragen = [], pauzes = [], doos = { TypeError, RTGGegevensPoort: poort, async fetch(pad, o) {
    vragen.push([pad, o.body, o.headers.Authorization]); const a = antwoorden.shift(); assert.ok(a, 'een vraag te veel'); if (a.val) throw a.val;
    return { status: a.status, ok: a.status < 300, headers: { get: k => (a.kop || {})[k] || null }, json: async () => { if (a.lijf === undefined) throw new SyntaxError('geen JSON'); return a.lijf; } }; } };
  doos.window = doos; vm.runInNewContext(BRON, doos);
  return { api: doos.RTGVluchtNet({ token: 'lid', wacht: async ms => { pauzes.push(ms); } }), vragen, pauzes };
}
const weg = { val: new TypeError('Failed to fetch') }, goed = { status: 200, lijf: { ok: true } }, DRUK = { 'Retry-After': '2' };
const hapert = { 'de verbinding viel weg': weg, 'een tussenlaag zonder antwoord': { status: 502 }, 'een half antwoord': { status: 200 },
  'de opslag botste': { status: 409, lijf: { error: 'x', reden: 'opslag-botsing' } }, 'de opslag was weg': { status: 503, kop: DRUK, lijf: { error: 'x', reden: 'opslag-weg' } },
  'de server ging net stand-by': { status: 503, kop: DRUK, lijf: { error: 'x', code: 'STANDBY_TIJDENS_VERZOEK' } } };

test('hapert het antwoord op een boeking of wijziging, dan gaat precies hetzelfde verzoek nog eens weg', async () => {
  assert.deepEqual(MET_SLEUTEL, ['/api/member/vluchten/order/maak', '/api/member/vluchten/order/wijzig', '/api/member/vluchten/charter', '/api/mob/heelreis/boek']);
  for (const pad of MET_SLEUTEL) for (const [naam, a] of Object.entries(hapert)) {
    const n = net([a, goed]); assert.equal((await n.api(pad, { idem: 'k1', aantal: 2 })).ok, true, pad + ': ' + naam);
    assert.deepEqual(n.vragen, Array(2).fill([pad, '{"idem":"k1","aantal":2}', 'Bearer lid']), naam);
    assert.deepEqual(n.pauzes, [a.status === 503 ? 2000 : 500], naam);
  }
});

test('blijft het haperen, dan houdt het na drie keer op en zeggen we dat we het niet weten', async () => {
  for (const [naam, a] of Object.entries(hapert)) {
    const n = net([a, a, a]); await assert.rejects(n.api(MET_SLEUTEL[0], { idem: 'k1' }), e => /kwam niet goed door\. Kijk eerst of het gelukt is/.test(e.message) && e.onbekend === true, naam);
    assert.equal(n.vragen.length, 3, naam); assert.deepEqual(n.pauzes, a.status === 503 ? [2000, 2000] : [500, 2000]);
  }
});

test('een weigering is een antwoord: die komt een keer, en letterlijk', async () => {
  for (const status of [400, 403, 404, 409, 500, 503]) for (const pad of [...MET_SLEUTEL, ...KIJKT_ZELF]) {
    const n = net([{ status, lijf: { error: 'Op die vlucht is geen plaats meer.' } }]);
    await assert.rejects(n.api(pad, { idem: 'k1' }), e => e.message === 'Op die vlucht is geen plaats meer.' && !e.onbekend); assert.equal(n.vragen.length, 1, status + ' ' + pad);
  }
});

test('zonder sleutel gaat een vraag een keer weg; loslaten en bijwerken alleen nog eens als de opslag niets vastlegde', async () => {
  const pad = '/api/member/vluchten/incheck';
  for (const [naam, a] of Object.entries(hapert)) {
    const n = net([a]); await assert.rejects(n.api(pad, { id: 'b1' }), naam); assert.equal(n.vragen.length, 1, 'inchecken: ' + naam);
    for (const zelf of KIJKT_ZELF) {
      const opslag = !!(a.lijf && a.lijf.reden), z = net(opslag ? [a, goed] : [a]);
      if (opslag) assert.equal((await z.api(zelf, { id: 'h1' })).ok, true); else await assert.rejects(z.api(zelf, { id: 'h1' }));
      assert.equal(z.vragen.length, opslag ? 2 : 1, zelf + ': ' + naam);
    }
  }
  for (const a of [weg, { status: 200 }]) await assert.rejects(net([a]).api(pad), e => e.message === 'Er kwam geen antwoord. Controleer uw verbinding.' && e.onbekend === true);
  await assert.rejects(net([{ status: 502 }]).api(pad), e => e.message === 'Er ging iets mis.' && !e.onbekend);
});

test('een fout van onszelf blijft die fout, en de vraag om een gegeven komt ook na een herhaling', async () => {
  const eigen = new RangeError('eigen fout'), n = net([{ val: eigen }]); await assert.rejects(n.api(MET_SLEUTEL[0]), e => e === eigen); assert.equal(n.vragen.length, 1);
  const gezien = [], poort = { vang: (d, status, opnieuw) => { gezien.push(status); return status === 428 ? opnieuw() : null; } };
  const p = net([weg, { status: 428, lijf: { nodig: ['paspoort'] } }, goed], poort); assert.equal((await p.api(MET_SLEUTEL[0], { idem: 'k1' })).ok, true); assert.deepEqual([gezien, p.vragen.length], [[428], 3]);
});

test('wat we herhalen, herkent de server zelf; en elk scherm stuurt er een sleutel bij', () => {
  const { EIGEN } = require('../server/middleware/idempotentie-eigen'), schermen = fs.readdirSync(path.join(__dirname, '../public/apps')).filter(f => /^vluchten-.*\.js$/.test(f) && f !== 'vluchten-net.js').map(lees).join('\n');
  for (const pad of MET_SLEUTEL) {
    assert.ok(EIGEN.includes(pad), pad + ' beslist op de server zelf over een herhaling');
    const roep = schermen.split("api('" + pad + "'").slice(1); assert.ok(roep.length, pad + ' wordt gevraagd'); for (const r of roep) assert.match(r.slice(0, 260), /\bidem\b/, pad);
  }
});
