/* EEN INSTALLATIE VAN ÉÉN INSTELLING, op een echte server met een echte provider op een intern
   adres (server/config/eigen-instelling.js). Draai los: node --test test/eigen-instelling.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), dns = require('node:dns');
const E = require('../server/config/eigen-instelling'), poort = require('../server/middleware/eigen-instelling');
const { binnenRoutefamilie } = require('../server/middleware/foundation-productiepoort');
const opzet = require('./lib/eigen-instelling');
let f; test.before(async () => { f = await opzet(); }); test.after(() => f && f.sluit());

test('een medewerker komt met de identiteit van de bank in Werk OS, met de rol uit zijn groep', async () => {
  const deur = (await f.api('/api/sso/instelling', null, null, 'GET')).body;
  assert.deepEqual(deur, { eigen: true, naam: 'Synthetische Proefbank', start: '/api/sso/start?org=proefbank' });
  const r = await f.terug('proefbank'); assert.equal(r.status, 302, r.tekst);
  const u = new URL(r.naar, f.base); assert.equal(u.pathname, '/apps/werk.html', 'niet de ledenapp');
  const { token } = await f.goed('/api/sso/wissel', { sso: u.searchParams.get('sso') });
  const mijn = await f.goed('/api/bedrijf/mijn', {}, token);
  assert.deepEqual(mijn.werkruimtes.map(w => w.werkruimte), [f.werkruimte]);
  assert.equal((await f.api('/api/auth/resend', {}, token)).body.code, 'BUITEN_EIGEN_INSTELLING', 'ook ingelogd geen ledenwereld');
});
test('een andere organisatie, een lid en een nieuwe registratie komen er niet in', async () => {
  assert.equal((await f.terug('vreemd')).status, 401);
  const lid = await f.api('/api/auth/login', { login: f.lid.email, password: f.lid.password });
  assert.notEqual(lid.status, 200); assert.ok(!lid.body.token);
  assert.equal((await f.api('/api/auth/register', { email: 'n@b.test', password: 'Lang-genoeg-1!' })).body.code, 'BUITEN_EIGEN_INSTELLING');
  assert.ok((await f.goed('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).token, 'het noodaccount van de eigenaar werkt');
});
test('van alle routes van het huis staat alleen de lijst open', async () => {
  const paden = [...new Set(require('../ROUTEBRON.json').perRoute.map(r => r.route.split(' ')).filter(([, p]) => p.startsWith('/api/')).map(([m, p]) => m + ' ' + p.replace(/:(\w+)\??/g, 'x').replace(/\*/g, 'x')))];
  const dicht = paden.filter(r => !poort.API.some(x => binnenRoutefamilie(r.split(' ')[1], x)));
  assert.ok(dicht.length > 1000, 'er is iets te toetsen: ' + dicht.length);
  // een geldroute stuit eerder op de verplichte betaalstop; ook dan gebeurt er niets
  const lek = []; const rij = [...dicht];
  await Promise.all(Array.from({ length: 24 }, async () => { for (let r; (r = rij.pop());) { const [m, p] = r.split(' ');
    const a = await f.api(p, {}, null, m); if (!['BUITEN_EIGEN_INSTELLING', 'betalingen-uit'].includes(a.body.code)) lek.push(r + ' ' + a.status); } }));
  assert.deepEqual(lek, []);
  assert.equal((await f.api('/api/ready', null, null, 'GET')).status, 200, 'de gezondheidsvraag van de container');
  for (const p of ['/', '/apps/app.html', '/apps/pay.html', '/site/passen/rtg-pass.html', '/apps/'])
    assert.equal((await f.api(p, null, null, 'GET')).naar, '/apps/werk.html', p);
  assert.equal((await f.api('/apps/werk.html', null, null, 'GET')).status, 200);
});
test('zonder de host op de lijst blijft een provider op het eigen netwerk dicht', async () => {
  await f.herstart({ RTG_SSO_INTERN_HOSTS: '' }); const r = await f.api('/api/sso/start?org=proefbank', null, null, 'GET');
  assert.equal(r.status, 502); await f.herstart();
});
test('het opgezochte adres telt, en het metadata-adres blijft altijd dicht', async () => {
  const H = require('../server/sso/haal'), echt = dns.lookup, was = process.env[E.HOSTS];
  const zoek = (adres) => new Promise(k => { dns.lookup = (n, o, cb) => cb(null, [].concat(adres).map(a => ({ address: a, family: a.includes(':') ? 6 : 4 }))); H.zoekOp('idp.bank.test', {}, (fout, a) => k(fout ? 'dicht' : a)); });
  try {
    delete process.env[E.HOSTS];
    for (const a of ['10.0.0.5', '127.0.0.1', '100.64.0.1', '::1', 'fd00::1', '::ffff:10.0.0.1', '169.254.169.254', ['93.184.216.34', '10.0.0.5']]) assert.equal(await zoek(a), 'dicht', String(a));
    assert.equal(await zoek('93.184.216.34'), '93.184.216.34');
    process.env[E.HOSTS] = 'idp.bank.test, 169.254.169.254';
    assert.equal(await zoek('10.0.0.5'), '10.0.0.5'); assert.equal(await zoek('169.254.169.254'), 'dicht');
    assert.throws(() => H.keurUrl('https://169.254.169.254/')); assert.throws(() => H.keurUrl('https://10.0.0.9/'));
  } finally { dns.lookup = echt; if (was === undefined) delete process.env[E.HOSTS]; else process.env[E.HOSTS] = was; }
});
test('een verkeerde instelling breekt de start af in plaats van open te vallen', () => {
  const k = env => { const h = []; E.keur(env, h); return h.length; };
  assert.equal(k({}), 0); assert.equal(k({ RTG_EIGEN_INSTELLING: 'proefbank', RTG_BETALEN_UIT: '1' }), 0);
  assert.equal(k({ RTG_EIGEN_INSTELLING: 'proefbank' }), 1); assert.equal(k({ RTG_EIGEN_INSTELLING: 'proef bank', RTG_BETALEN_UIT: '1' }), 1);
  assert.equal(k({ RTG_SSO_INTERN_HOSTS: 'https://idp.bank' }), 1); assert.equal(k({ RTG_SSO_INTERN_HOSTS: '*.bank' }), 1);
});
test('productie op een intern adres kan zonder belinfrastructuur, en verder blijven alle eisen staan', () => {
  const keur = env => { const h = []; require('../server/config/productie').keur({ NODE_ENV: 'production', APP_URL: 'https://werk.bank.intern', RTG_BETALEN_UIT: '1', ...env }, h, []); return h; };
  const met = keur({ RTG_EIGEN_INSTELLING: 'proefbank' }), zonder = keur({});
  assert.deepEqual(zonder.filter(x => !met.includes(x)).map(x => /TURN|STUN/.test(x)), [true, true]);
  assert.ok(met.some(x => /RTG_VAULT_KEY/.test(x)) && met.some(x => /ERR_WEBHOOK_URL/.test(x)));
});
