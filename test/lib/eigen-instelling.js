/* Een server die van één SYNTHETISCHE instelling is, met haar eigen provider op een intern
   adres en een certificaat van een eigen CA. Geen bestaande bank. */
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), assert = require('node:assert/strict');
const { startServer, stopHard } = require('../helper');
const { zwaarApi } = require('../zwaarpasskey');
const { startOidcIdp } = require('../oidc-idp');
const ONS = 'https://werk.instelling.test';

module.exports = async ({ env = {} } = {}) => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-instelling-')), rsa = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const idp = await startOidcIdp({ map, klanten: { proefbank: { paar: rsa(), alg: 'RS256', groepen: ['Financien'] }, vreemd: { paar: rsa(), alg: 'RS256' } } });
  const basis = { SMTP_URL: '', RTG_DATA_DIR: path.join(map, 'data'), APP_URL: ONS, ...idp.env };
  let srv = await startServer({ env: basis });
  const api = async (pad, body, token, methode = 'POST') => {
    const r = await fetch(srv.base + pad, { method: methode, redirect: 'manual', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: methode === 'GET' ? undefined : JSON.stringify(body || {}) });
    const tekst = await r.text(); let b = {}; try { b = JSON.parse(tekst); } catch (e) {} return { status: r.status, body: b, tekst, naar: r.headers.get('location') };
  };
  const goed = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, a[0] + ': ' + r.tekst.slice(0, 300)); return r.body; };
  const sluit = async () => { await stopHard(srv.child); idp.stop(); fs.rmSync(map, { recursive: true, force: true }); };
  try {
    // de inrichting door de eigenaar, daarna start dezelfde installatie als die van de instelling
    const tech = (await goed('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).token;
    const zw = await zwaarApi(api, ONS, tech, 'Imran');
    for (const org of ['proefbank', 'vreemd']) { const r = await zw('/api/techniek/sso', { org, naam: org === 'proefbank' ? 'Synthetische Proefbank' : 'Vreemd', issuer: idp.issuer(org), clientId: 'c-' + org, clientSecret: 'geheim-' + org, domeinen: [org + '.test'], actief: true }, tech); assert.equal(r.status, 200, r.tekst); }
    const w = await goed('/api/bedrijf/werkruimte/maak', { naam: 'Proefbank', idem: crypto.randomUUID() });
    await goed('/api/techniek/tenant', { org: 'proefbank', naam: 'Synthetische Proefbank' }, tech);
    await goed('/api/techniek/tenant/bind', { org: 'proefbank', soort: 'werkruimte', code: w.werkruimte }, tech);
    await goed('/api/tenant/groep', { werkruimte: w.werkruimte, beheerToken: w.beheerToken, groep: 'Financien', rol: 'financieel' });
    const lid = { email: 'lid@buiten.test', password: 'Lang-genoeg-wachtwoord-1!' };
    await goed('/api/auth/register', { ...lid, name: 'Lid Buiten', tier: 'guest', akkoord: true, geboortedatum: '1990-01-01' }).catch(() => {});
    const herstart = async extra => { await stopHard(srv.child); srv = await startServer({ env: { ...basis, RTG_EIGEN_INSTELLING: 'proefbank', RTG_BETALEN_UIT: '1', ...env, ...extra } }); };
    await herstart();
    const terug = async org => {
      const heen = await api('/api/sso/start?org=' + org, null, null, 'GET'); if (heen.status !== 302) return heen;
      const { code, state } = idp.gebruikerZegtJa(heen.naar);
      return api('/api/sso/terug?code=' + code + '&state=' + encodeURIComponent(state), null, null, 'GET');
    };
    return { api, goed, sluit, idp, terug, herstart, lid, werkruimte: w.werkruimte, get base() { return srv.base; } };
  } catch (e) { await sluit(); throw e; }
};
