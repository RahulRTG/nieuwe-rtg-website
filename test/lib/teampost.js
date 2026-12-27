/* TWEE ZAKEN MET ECHTE POST ERTUSSEN, en een beheerder die haar eigen RTMAIL-team aan
   de zaak kan koppelen. Voor de toetsen over wat er met dat team gebeurt als zij weggaat.

   HOSHI schrijft het team aan, KIKUNOI leest en antwoordt. `manager` is de beheerder van
   KIKUNOI die blijft: hij logt in met een pincode en heeft zelf geen teams. */
'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, maakBetaaldRtgTestaccount } = require('../helper');

const M = '/api/supplier/marketing/';
const kort = (r) => r.status + ' ' + JSON.stringify(r.body).slice(0, 300);

async function wereld() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-teampost-'));
  const srv = await startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', DEMO_SUPPLIER: 'KIKUNOI' } });
  const w = { base: srv.base, sluit: async () => { await stopHard(srv.child); fs.rmSync(tmp, { recursive: true, force: true }); } };
  w.api = async (pad, body, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  w.goed = async (pad, body, token) => { const r = await w.api(pad, body, token); assert.equal(r.status, 200, pad + ' ' + kort(r)); return r.body; };
  /* Een lid met een pas; `team` richt een eigen RTMAIL-team voor hem op. */
  w.lid = async (naam) => {
    const email = 'tp-' + crypto.randomUUID() + '@example.test';
    const { token } = await w.goed('/api/auth/register', { name: naam, email, phone: '0612345678', password: 'Geheim123!',
      geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    maakBetaaldRtgTestaccount(tmp, email);
    return { naam, token, team: async (teamnaam) => (await w.goed('/api/member/rtmail/team/maak', { naam: teamnaam }, token)).team };
  };
  /* Datzelfde lid, nu ook beheerder van KIKUNOI met haar eigen account (`werk`). */
  w.beheerder = async (naam) => {
    const l = await w.lid(naam);
    const { staff, pin } = await w.goed('/api/supplier/staff/add', { name: naam, role: 'manager', func: 'Leiding' }, w.manager);
    await w.goed('/api/account/koppel', { soort: 'personeel', code: 'KIKUNOI', staffId: staff.id, pin }, l.token);
    const werk = (await w.goed('/api/account/start', { rol: 'personeel', code: 'KIKUNOI', staffId: staff.id }, l.token)).token;
    return { ...l, werk, staffId: staff.id };
  };
  w.vertrekt = (wie) => w.goed('/api/supplier/staff/remove', { staffId: wie.staffId }, w.manager);
  w.koppel = (team, wie) => w.api(M + 'teampost/zet', { team: team && team.id }, wie);
  w.stand = (wie = w.manager) => w.goed(M + 'teampost', {}, wie);
  w.schrijf = (team, onderwerp, tekst) => w.goed('/api/supplier/rtmail/stuur', { naar: team.adres, onderwerp, tekst }, w.hoshi);
  /* Support aan het werk: hoeveel nieuwe voorstellen kwamen er uit het teampostvak? */
  w.vraag = async (wie = w.manager) => (await w.goed(M + 'support/antwoorden', {}, wie)).perKanaal.teampost;
  w.balie = async () => (await w.goed(M + 'balie', {}, w.manager)).voorstellen;
  /* De sleutel van een voorstel draagt het nummer van zijn team, en noemt niemand. */
  w.uitTeam = async (team) => (await w.balie()).filter((v) => v.uitgang === 'teampost' && v.gastlijn.key.startsWith('team:' + team.id + ':'));
  w.beslis = (id, actie, extra) => w.api(M + 'balie/beslis', { id, actie, ...extra }, w.manager);
  /* Wat HOSHI vanaf dit teamadres terugkreeg. */
  w.ontvangen = async (team) => ((await w.goed('/api/supplier/rtmail/inbox', {}, w.hoshi)).berichten || []).filter((m) => m.van === team.adres);
  try {
    for (const [wie, code] of [['manager', 'KIKUNOI'], ['hoshi', 'HOSHI']]) {
      const { staff } = await w.goed('/api/supplier/roster', { code });
      w[wie] = (await w.goed('/api/supplier/login', { code, staffId: staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
    }
    await w.goed(M + 'dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Gasten.', uitgangen: ['website'] }, w.manager);
    return w;
  } catch (e) { await w.sluit(); throw e; }
}

module.exports = { wereld, kort, M };
