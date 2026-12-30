/* Gedeelde opzet voor de toetsen van zakelijk kopen: een server, leden met een echt
   dienstverband en de managers van de zaken. Geen toets op zichzelf. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stopNet, elevateTier } = require('./helper');

module.exports = async function aankoopOpzet({ env = {}, naam = 'aankoop' } = {}) {
  const TMP = fs.mkdtempSync(path.join(process.env.RTG_TOETSMAP || os.tmpdir(), 'rtg-' + naam + '-'));
  const start = meer => startServer({ env: Object.assign({ SMTP_URL: '', RTG_DATA_DIR: TMP }, env, meer) });
  let srv = await start({}), teller = 0;
  const o = { base: srv.base, TMP };
  const post = o.post = (pad, body, token) => fetch(o.base + '/api/' + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  o.herstart = async meer => { await stopNet(srv.child); srv = await start(meer); o.base = srv.base; };
  o.dicht = async () => { await stopNet(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} };

  o.manager = async code => {
    const m = (await post('supplier/roster', { code })).body.staff.find(x => x.role === 'manager');
    const t = (await post('supplier/login', { code, staffId: m.id, pin: '1234' })).body.token;
    assert.ok(t, 'de manager van ' + code + ' logt in');
    return t;
  };
  o.inlog = async mail => (await post('auth/login', { login: mail, password: 'geheim123', pasApp: 'lifestyle' })).body.token;
  o.lid = async voornaam => {
    const u = String(Date.now()).slice(-7) + String(++teller).padStart(3, '0'), mail = 'ak' + u + '@voorbeeld.nl';
    const reg = await post('auth/register', { name: voornaam, email: mail, phone: '06' + u.slice(-8), password: 'geheim123', geboortedatum: '1990-05-05', tier: 'guest', pasApp: 'rtg' });
    assert.equal(reg.status, 200, JSON.stringify(reg.body).slice(0, 200));
    await elevateTier(o.base, reg.body.token, 'lifestyle');
    const token = await o.inlog(mail);
    for (const soort of ['reservering', 'bezorging']) {
      const g = await post('gegevens/start', { soort }, token);
      if (g.body && g.body.id) await post('gegevens/zeg', { id: g.body.id, tekst: 'Damstraat 1, 1011AB Amsterdam' }, token);
    }
    return { token, mail, naam: voornaam };
  };
  // in dienst met zijn eigen RTG-account; geeft ook zijn personeelssessie terug
  o.inDienst = async (lid, code, bedrijf, baas, role = 'staff') => {
    const inv = await post('supplier/staff/invite', { name: lid.naam, role, func: 'Verkoop' }, baas);
    assert.ok(inv.body.invite, JSON.stringify(inv.body).slice(0, 200));
    const j = await post('supplier/staff/join', { bedrijf, kassacode: inv.body.invite.kassacode, login: lid.mail, password: 'geheim123', pin: '4321' });
    assert.equal(j.status, 200, JSON.stringify(j.body).slice(0, 200));
    lid.staffId = j.body.staffId;
    lid.werk = (await post('supplier/login', { code, staffId: j.body.staffId, pin: '4321' })).body.token;
    return lid;
  };
  o.lidPost = async token => ((await post('notifications', {}, token)).body.notifications || []).map(n => n.body);
  o.zaakPost = async token => ((await post('supplier/notifications', {}, token)).body.notifications || []).map(n => n.title + ': ' + n.body);
  /* De verkoper laat dit bedrijf op rekening kopen (besluit van 30 december 2026): eerst de
     vraag van de medewerker, dan het ja van de verkoper. */
  o.opRekening = async (lid, org, zaak, verkoper) => {
    const v = await post('aankoop/toestemming', { org, zaak }, lid.token);
    assert.equal(v.status, 200, JSON.stringify(v.body));
    const j = await post('supplier/aankoop/rekening', { org, ja: true }, verkoper);
    assert.equal(j.body.stand, 'ja', JSON.stringify(j.body));
  };
  o.overzicht = async token => { const r = await post('supplier/aankoop/overzicht', {}, token); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  return o;
};
