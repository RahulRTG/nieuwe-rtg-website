/* Gedeelde opzet voor de lustoetsen van RTG Eten: een zaak met een zone, sloten
   en een recept, en leden die kunnen bestellen. Geen toets op zichzelf. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stopNet } = require('./helper');

module.exports = async function etenLusOpzet({ env = {}, naam = 'lus' } = {}) {
  const TMP = fs.mkdtempSync(path.join(process.env.RTG_TOETSMAP || os.tmpdir(), 'rtg-eten-' + naam + '-'));
  let srv = await startServer({ env: Object.assign({ SMTP_URL: '', RTG_DATA_DIR: TMP }, env) });
  const o = { base: srv.base, TMP, teller: 0 };
  const post = o.post = (pad, body, token) => fetch(o.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  o.herstart = async (meer) => {
    await stopNet(srv.child);
    srv = await startServer({ env: Object.assign({ SMTP_URL: '', RTG_DATA_DIR: TMP }, env, meer) });
    o.base = srv.base;
    await o.inloggen();
  };
  o.dicht = async () => { await stopNet(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} };

  o.inloggen = async () => {
    const roster = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).body;
    const man = roster.staff.find(x => x.role === 'manager'), mens = roster.staff.find(x => x.role !== 'manager');
    o.MGR = (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).body.token;
    const m = await post('/api/supplier/login', { code: 'KIKUNOI', staffId: mens.id, pin: '5678' });
    o.MENS = m.body.token; assert.ok(o.MENS, 'een medewerker logt in');
    assert.ok(o.MGR, 'de zaak logt in');
  };
  // zakt de opzet zelf, dan heeft de toets nog geen `o` om te sluiten: ruim de server hier op
  try { await bouwOp(); } catch (e) { await o.dicht(); throw e; }
  return o;

  async function bouwOp() {
    await o.inloggen();
    await post('/api/supplier/horeca/bezorg/zone', { open: true, zones: [
      { id: 'z1', naam: 'Centrum', postcodes: ['1011'], kosten: 3.5, minimum: 1, gratisVanaf: 400, minuten: 30 }] }, o.MGR);
    await post('/api/supplier/horeca/bezorg/sloten', { sloten: { '18:00': 60, '19:00': 60 } }, o.MGR);

    o.lid = async (voornaam) => {
      const u = String(Date.now()).slice(-7) + String(++o.teller).padStart(3, '0');
      const reg = await post('/api/auth/register', { name: voornaam || 'Lusgast', email: 'el' + u + '@voorbeeld.nl', phone: '06' + u.slice(-8),
        password: 'geheim123', geboortedatum: '1990-05-05', tier: 'rtg', pasApp: 'rtg' });
      assert.equal(reg.status, 200, JSON.stringify(reg.body).slice(0, 200));
      const token = reg.body.token, start = await post('/api/gegevens/start', { soort: 'bezorging' }, token);
      if (start.body && start.body.id) await post('/api/gegevens/zeg', { id: start.body.id, tekst: 'Damstraat 1, 1011AB Amsterdam' }, token);
      return token;
    };
    const eerste = await o.lid('Kaartlezer');
    const kaart = (await post('/api/gast/bezorg/kaart', { zaak: 'KIKUNOI' }, eerste)).body.kaart;
    o.item = kaart.filter(k => !k.alcohol && !k.uitverkocht).sort((a, b) => a.centen - b.centen)[0];
    // een ingredient met een recept, zodat de voorraad iets te vertellen heeft
    o.artikel = (await post('/api/supplier/voorraad/zet', { naam: 'Lusrijst', aantal: 100, min: 1, eenheid: 'kg', kostprijs: 2 }, o.MGR)).body.item;
    await post('/api/supplier/keuken/recept', { menuItemId: o.item.id, regels: [{ artikelId: o.artikel.id, hoeveelheid: 1 }] }, o.MGR);

    o.voorraad = async () => (await post('/api/supplier/keuken', {}, o.MGR)).body.artikelen.find(a => a.id === o.artikel.id).aantal;
    o.slot = async (tijd) => (await post('/api/supplier/horeca/bezorg/sloten', {}, o.MGR)).body.sloten.find(s => s.tijd === tijd).gebruiktMinuten;
    o.bestel = async (token, meer) => {
      const kanaal = (meer && meer.kanaal) || 'bezorging', idem = 'el-' + (++o.teller) + '-' + Date.now();
      const r = await post(kanaal === 'afhaal' ? '/api/gast/afhaal/bestel' : '/api/gast/bezorg/bestel', Object.assign({ zaak: 'KIKUNOI',
        postcode: '1011AB', adres: 'Damstraat 1', idem, items: [{ itemId: o.item.id, aantal: 2 }] }, meer), token);
      assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
      return r.body.rekening.rekeningId;
    };
    o.betaalOnline = async (token, rekeningId) => {
      const r = await post('/api/gast/bezorg/betaling/start', { zaak: 'KIKUNOI', rekeningId, idem: 'bet-' + rekeningId, aanbieder: 'magnaat-test' }, token);
      assert.equal(r.body.betaling && r.body.betaling.status, 'BEVESTIGD', JSON.stringify(r.body).slice(0, 300));
    };
    o.mijn = async (token, rekeningId) => (await post('/api/gast/bezorg/mijn', {}, token)).body.bestellingen.find(b => b.rekeningId === rekeningId);
    o.rek = async (rekeningId) => (await post('/api/supplier/horeca/rekening', { rekeningId }, o.MGR)).body.rekening;
    o.order = async (rekeningId) => (await post('/api/supplier/eten/werkblad', { rol: 'management' }, o.MGR)).body.orders.find(x => x.rekeningId === rekeningId);
    o.stand = (rekeningId, status) => post('/api/supplier/eten/status', { rekeningId, status }, o.MGR);
    o.gastPost = async (token) => (await post('/api/notifications', {}, token)).body.notifications || [];
    o.zaakPost = async () => { const s = (await post('/api/supplier/state', {}, o.MGR)).body; return s.notifications || (s.state && s.state.notifications) || []; };
  }
};
