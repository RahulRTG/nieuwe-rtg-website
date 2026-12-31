'use strict';
/* De keuze van deur, lijf en mens in de herhaalproef: scripts/lib/idemdeur.js,
   idemlus.js, idemactoren.js en de velden `ladders` en `als` van idemproef.js.
   Zonder server; het bewijs langs de echte routes staat in idemwereld-lus.test.js.
   Draai: node --test test/idemdeur.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const { zetGenresleutels, maakDeur, wereldLijf } = require('../scripts/lib/idemdeur');
const { zetActoren } = require('../scripts/lib/idemactoren');
const { draaiIdemproef } = require('../scripts/lib/idemproef');

test('een genresessie gaat onder haar eigen rolnaam in de bos en opent alleen haar eigen domein', () => {
  const tokens = { supplier: 'demo', member: 'lid' };
  assert.deepEqual(zetGenresleutels(tokens, { tokens: { PORTELL: 'haven', AMICS: null } }), ['zaak:PORTELL']);
  assert.equal(tokens.supplier, 'demo', 'de gewone zaaksessie blijft wie zij was');
  const deur = maakDeur({ tokens, voorvoegselVan: () => null, werelden: {} });
  assert.equal(deur.rolVoor({ pad: '/api/supplier/marina/iets', rol: 'supplier' }), 'zaak:PORTELL');
  assert.equal(deur.rolVoor({ pad: '/api/supplier/petcare/iets', rol: 'supplier' }), 'supplier', 'zonder sessie geen verfijning');
  assert.equal(deur.rolVoor({ pad: '/api/supplier/marina/iets', rol: 'member' }), 'member', 'een lid wordt nooit een zaak');
});

test('de voorvoegselregel gaat voor, en `alleenRol` houdt hem bij zijn eigen rol', () => {
  const deur = maakDeur({ tokens: {}, werelden: {}, voorvoegselVan: () => ({ rol: 'boardroom', alleenRol: 'office', lijf: { a: 1, b: undefined } }) });
  assert.equal(deur.rolVoor({ pad: '/api/x', rol: 'office' }), 'boardroom');
  assert.equal(deur.rolVoor({ pad: '/api/x', rol: 'member' }), 'member');
  assert.deepEqual(deur.lijfVoor('/api/x'), { a: 1 });
});

test('een wereld die niet staat, geeft geen velden', () => {
  assert.deepEqual(wereldLijf('/api/festival/x', { festival: { klaar: false, extra: { festival: 'f' } } }), {});
  assert.deepEqual(wereldLijf('/api/festival/x', { festival: { klaar: true, extra: { festival: 'f', editie: 'e' } } }), { festival: 'f', editie: 'e' });
});

const actoren = (antwoorden) => {
  const tokens = { 'zaak:KIKUNOI': 'baas' };
  const post = async (pad) => ({ status: 200, data: antwoorden[pad] || {} });
  return zetActoren({ post, tokens, klant: { token: 'k' }, werker: { token: 'w', email: 'w@example.test' } }).then(uit => ({ tokens, uit }));
};

test('een medewerker komt alleen in de bos als hij echt is ingelogd, en anders staat er waarom niet', async () => {
  const goed = await actoren({ '/api/supplier/staff/invite': { invite: { kassacode: 'K1' } },
    '/api/supplier/staff/join': { staffId: 7 }, '/api/supplier/login': { token: 'dienst' } });
  assert.equal(goed.tokens['werker:KIKUNOI'], 'dienst');
  assert.deepEqual(goed.uit.staf, { KIKUNOI: 7 });
  assert.ok(goed.uit.gemist.some(m => m.startsWith('werker:MKKX: geen beheerderssessie')));
  const fout = await actoren({ '/api/supplier/staff/invite': { error: 'vol' } });
  assert.equal(fout.tokens['werker:KIKUNOI'], undefined);
  assert.ok(fout.uit.gemist.some(m => /werker:KIKUNOI: uitnodigen gaf 200: vol/.test(m)));
});

/* Een route die alleen voor `mag` bestaat en elke herhaling met dezelfde sleutel kent. */
function proef(mag, extra) {
  const gezien = [], kas = new Map();
  let n = 0;
  const post = async (pad, lijf, token) => {
    gezien.push({ token, lijf });
    if (token !== mag) return { status: 403, data: { error: 'Alleen met een persoonlijke login.' } };
    if (lijf.idem && kas.has(lijf.idem)) return { status: 200, data: { ...kas.get(lijf.idem), herhaald: true } };
    const data = { ok: true, n: ++n };
    if (lijf.idem) kas.set(lijf.idem, data);
    return { status: 200, data };
  };
  const bos = { supplier: 'demo', mens: 'mens', member: 'lid' };
  return draaiIdemproef({ post, tokenVoor: r => bos[r], lijfVoor: () => ({}), routes: [{ methode: 'POST', pad: '/api/supplier/x', rol: 'supplier' }], ...extra })
    .then(uit => ({ rij: uit.perRoute['POST /api/supplier/x'], gezien }));
}

test('een ladder per rol: na 403 klopt de volgende trede aan, en het register zegt wie', async () => {
  const zonder = await proef('mens');
  assert.equal(zonder.rij.idempotentie, 'ongemeten');
  const met = await proef('mens', { ladders: { supplier: ['supplier', 'mens'] } });
  assert.equal(met.rij.idempotentie, 'beschermd');
  assert.equal(met.rij.viaPas, 'mens');
  assert.deepEqual(met.gezien.map(g => g.token), ['demo', 'mens', 'mens', 'mens'], 'geen ijkoproep vooraf: die verbruikt eenmalig werk');
  const eigen = await proef('demo', { ladders: { supplier: ['supplier', 'mens'] } });
  assert.deepEqual(eigen.gezien.map(g => g.token), ['demo', 'demo', 'demo'], 'wie binnenkomt, klimt niet');
});

test('`als` in een voorziening kiest de mens; een onbekende naam is een mislukte voorziening', async () => {
  const goed = await proef('mens', { voorzieningVoor: () => async () => ({ als: 'mens', ref: 'R1' }) });
  assert.equal(goed.rij.idempotentie, 'beschermd');
  assert.equal(goed.rij.viaPas, 'mens');
  assert.ok(goed.gezien.every(g => !('als' in g.lijf)), 'de rolnaam reist nooit mee naar de server');
  const onbekend = await proef('mens', { voorzieningVoor: () => async () => ({ als: 'niemand', ref: 'R1' }) });
  assert.equal(onbekend.rij.voorziening.stand, 'mislukt');
  assert.match(onbekend.rij.voorziening.reden, /geen sessie voor de rol niemand/);
  assert.equal(onbekend.rij.idempotentie, 'ongemeten');
});

test('een keten: een breuk noemt de schakel, een minutenrem wacht een keer, en `eens` bouwt een keer', async () => {
  process.env.RTG_LUSWACHT = '1';
  delete require.cache[require.resolve('../scripts/lib/idemlus')];
  const { keten, eens, moet } = require('../scripts/lib/idemlus');
  const maak = keten(() => 'vers');
  const ctx = (post) => ({ post, tokenVoor: r => (r === 'mens' ? 't' : null), rol: 'mens', w: {} });
  const breuk = await maak(async ({ doe }) => doe('mens', '/api/a'))(ctx(async () => ({ status: 409, data: { error: 'te laat' } })));
  assert.deepEqual(breuk, { fout: '/api/a gaf 409: te laat' });
  assert.match((await maak(async ({ doe }) => doe('wie', '/api/a'))(ctx(async () => null))).fout, /geen sessie voor de rol wie/);
  assert.match((await maak(async () => ({ id: moet(null, 'het huis') }))(ctx(async () => null))).fout, /ontbreekt: het huis/);
  let n = 0;
  const rem = await maak(async ({ doe }) => doe('mens', '/api/a'))(ctx(async () => (++n === 1 ? { status: 429, data: { error: 'rustig' } } : { status: 200, data: { id: 5 } })));
  assert.deepEqual([rem.id, n], [5, 2]);
  const w = {}; let gebouwd = 0;
  for (let i = 0; i < 3; i++) await eens(w, 'zone', async () => ++gebouwd);
  assert.equal(gebouwd, 1);
  await assert.rejects(maak(async () => { throw new TypeError('kapot'); })(ctx(async () => null)), /kapot/, 'een programmeerfout wordt geen "ongemeten"');
});
