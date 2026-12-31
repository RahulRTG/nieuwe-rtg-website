/* Vrijwilliger worden zonder code, het besluit van een mens, uren, stoppen, en wat er
   gebeurt als niemand reageert. Alles via de echte routes, elke stap twee keer. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vrijw-'));
const ENV = { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'VRIJW-KEURING', RTG_ENC_KEY: 'k'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64) };
let srv, land, stad, coord, project;
const post = async (pad, body, token) => {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const ok = async (pad, body, token) => { const r = await post(pad, body, token); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body).slice(0, 250)); return r.body; };
const o = (pad, body, token) => ok('/api/rtfos/' + pad, body, token || land);
let n = 0;
async function lid(naam, geboren) {
  const r = await ok('/api/auth/register', { name: naam, email: 'v' + (++n) + Date.now() + '@x.nl', phone: '06' + String(Date.now() + n).slice(-8), password: 'geheim123', geboortedatum: geboren || '1990-01-01', tier: 'guest' });
  return { token: r.token, codenaam: r.state.user.codename };
}
const post_ = async (l, titel) => (await ok('/api/notifications', {}, l.token)).notifications.filter(x => x.title.startsWith(titel));
const WAAROM = 'Ik wil graag helpen bij de huiswerkklas.';

test.before(async () => {
  srv = await h.startServer({ env: ENV });
  land = await h.kantoorAlsPersoon(srv.base);
  stad = (await o('stad/maak', { naam: 'Zwolle' })).stad.id;
  await o('stad/status', { id: stad, status: 'actief' });
  for (const vlag of ['volunteer_management', 'youth_programs', 'events', 'food_distribution']) await o('stad/module', { id: stad, vlag, aan: true });
  coord = await lid('Coordinator Zwolle');
  await ok('/api/account/koppel', await h.kantoorKoppelBody(srv.base, coord.token), coord.token);
  coord.kantoor = (await ok('/api/account/start', { rol: 'kantoor' }, coord.token)).token;
  await o('zetel', { stad, key: (await o('ik', {}, coord.kantoor)).key, naam: 'Coordinator', rol: 'projectleider' });
  project = (await o('project/maak', { stad, naam: 'Voedselronde', soort: 'voedsel', budget: 100, doelgroep: 'buurt' })).project;
});
test.after(() => { h.stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('1. aanmelden zonder code, een keer, op codenaam; een mens van de stad hoort het', async () => {
  const l = await lid('Echte Naam');
  const s = await o('vrijwilliger-mijn', {}, l.token);
  assert.deepEqual(s.steden.map(x => x.naam), ['Zwolle']); assert.deepEqual(s.dossiers, []);
  assert.equal((await post('/api/rtfos/vrijwilliger-mijn/aanmelden', { stad, waarom: 'kort' }, l.token)).status, 400);
  const jong = await lid('Te Jong', new Date(Date.now() - 17 * 365 * 86400000).toISOString().slice(0, 10));
  assert.equal((await post('/api/rtfos/vrijwilliger-mijn/aanmelden', { stad, waarom: WAAROM }, jong.token)).status, 403);
  const [a, b] = await Promise.all([1, 2].map(() => o('vrijwilliger-mijn/aanmelden', { stad, waarom: WAAROM, beschikbaar: ['za'] }, l.token)));
  assert.equal(a.dossier.id, b.dossier.id, 'dubbele klik is een aanmelding');
  const rij = (await o('vrijwilligers', { stad }, coord.kantoor)).vrijwilligers.filter(v => v.id === a.dossier.id);
  assert.equal(rij.length, 1); assert.equal(rij[0].naam, l.codenaam); assert.equal(rij[0].contact, '');
  assert.equal(rij[0].aanmelding.waarom, WAAROM);
  assert.ok(!JSON.stringify(rij).includes('Echte'));
  assert.equal((await post_(coord, 'Nieuwe aanmelding')).length, 1);

  // het losse statusveld kan er niet omheen; een ander lid evenmin
  assert.equal((await post('/api/rtfos/vrijwilliger/zet', { id: a.dossier.id, status: 'actief' }, coord.kantoor)).status, 409);
  assert.equal((await post('/api/rtfos/vrijwilliger/besluit', { id: a.dossier.id, besluit: 'aannemen' }, l.token)).status, 401);
  assert.equal((await post('/api/rtfos/vrijwilliger-mijn/stop', { id: a.dossier.id }, jong.token)).status, 404);

  // kennismaking, dan aannemen
  assert.equal((await post('/api/rtfos/vrijwilliger/besluit', { id: a.dossier.id, besluit: 'kennismaking' }, coord.kantoor)).status, 400, 'zonder tijd en plek geen uitnodiging');
  await o('vrijwilliger/besluit', { id: a.dossier.id, besluit: 'kennismaking', uitleg: 'Zaterdag 10 uur in het buurthuis.' }, coord.kantoor);
  assert.match((await post_(l, 'Uitnodiging'))[0].body, /Zaterdag 10 uur/);
  await o('vrijwilliger/besluit', { id: a.dossier.id, besluit: 'aannemen' }, coord.kantoor);
  assert.equal((await post('/api/rtfos/vrijwilliger/besluit', { id: a.dossier.id, besluit: 'aannemen' }, coord.kantoor)).status, 409);
  assert.equal((await post_(l, 'U bent vrijwilliger')).length, 1, 'een bericht');

  // werken: uren, een weigering met reden, een project en dan stoppen
  const id = a.dossier.id;
  await o('vrijwilliger/zet', { id, gedragscode: true }, coord.kantoor);
  // ZAKT OP: vrijwilligerleeftijd.js dat elke leeftijd van het account gelooft. "1990" typte dit lid zelf.
  assert.equal((await o('vrijwilligers', { stad }, coord.kantoor)).vrijwilligers.find(v => v.id === id).leeftijdOnbevestigd, true);
  assert.equal((await post('/api/rtfos/vrijwilliger/koppel', { id, projectId: project.id }, coord.kantoor)).status, 403, 'een zelf getypte leeftijd opent niets');
  await o('vrijwilliger/zet', { id, volwassen: true }, coord.kantoor);
  await o('vrijwilliger/koppel', { id, projectId: project.id }, coord.kantoor);
  // eigen gegevens: alleen de eigenaar, en nooit de velden die de afdeling zet
  const mijnZet = (body, token = l.token) => post('/api/rtfos/vrijwilliger-mijn/zet', body, token);
  assert.equal((await mijnZet({ id, talen: ['Frans'] }, jong.token)).status, 404, 'een ander lid komt er niet in');
  assert.equal((await mijnZet({ id, talen: ['Frans'] }, null)).status, 401);
  assert.equal((await mijnZet({ id, vogGeldigTot: '2030-01-01' })).status, 403, 'zijn VOG zet hij niet zelf');
  assert.equal((await mijnZet({ id, beschikbaar: ['nooit'] })).status, 400);
  for (let i = 0; i < 2; i++) {
    const z = await mijnZet({ id, talen: ['Frans'], beschikbaar: ['za', 'zo', 'za'], rijbewijs: true });
    assert.equal(z.status, 200); assert.deepEqual(z.body.vrijwilliger.beschikbaar, ['za', 'zo']);
  }
  const eigen = (await o('vrijwilliger-mijn', {}, l.token)).dossiers[0].werk;
  assert.deepEqual([eigen.talen, eigen.beschikbaar, eigen.rijbewijs, eigen.vogGeldigTot], [['Frans'], ['za', 'zo'], true, null], 'wat geweigerd is, staat er niet');
  assert.equal((await post('/api/rtfos/vrijwilliger-mijn/uren', { id, uren: 3 }, jong.token)).status, 404);
  assert.equal((await post('/api/rtfos/vrijwilliger-mijn/uren', { id, uren: 25 }, l.token)).status, 400);
  await Promise.all([1, 2].map(() => ok('/api/rtfos/vrijwilliger-mijn/uren', { id, uren: 3, datum: '2026-12-01' }, l.token)));
  let v = (await o('vrijwilligers', { stad }, coord.kantoor)).vrijwilligers.find(x => x.id === id);
  assert.equal(v.gemeldeUren.length, 1, 'dubbele klik is een melding');
  assert.equal((await post('/api/rtfos/vrijwilliger/uren-weiger', { id, meldingId: v.gemeldeUren[0].id }, coord.kantoor)).status, 400);
  await o('vrijwilliger/uren-weiger', { id, meldingId: v.gemeldeUren[0].id, reden: 'Die dag was er geen dienst.' }, coord.kantoor);
  assert.match((await post_(l, 'Uren niet'))[0].body, /geen dienst/);
  assert.equal((await o('vrijwilliger-mijn', {}, l.token)).dossiers[0].werk.geweigerd.length, 1);
  for (let i = 0; i < 2; i++) assert.equal((await o('vrijwilliger-mijn/stop', { id }, l.token)).dossier.status, 'gestopt');
  assert.equal((await post_(coord, 'Een vrijwilliger stopt')).length, 1, 'de coordinator hoort het een keer');
  v = (await o('vrijwilligers', { stad }, coord.kantoor)).vrijwilligers.find(x => x.id === id);
  assert.deepEqual(v.projecten, []);
  assert.equal((await o('vrijwilliger-mijn/aanmelden', { stad, waarom: WAAROM }, l.token)).al, undefined, 'en mag opnieuw');
});

test('2. afwijzen vraagt een reden en de aanmelder leest hem; intrekken kan ervoor', async () => {
  const l = await lid('Afgewezen Mens');
  const id = (await o('vrijwilliger-mijn/aanmelden', { stad, waarom: WAAROM }, l.token)).dossier.id;
  assert.equal((await post('/api/rtfos/vrijwilliger/besluit', { id, besluit: 'afwijzen' }, coord.kantoor)).status, 400);
  await o('vrijwilliger/besluit', { id, besluit: 'afwijzen', uitleg: 'Wij hebben nu genoeg mensen.' }, coord.kantoor);
  assert.match((await post_(l, 'Uw aanmelding bij RTF Zwolle'))[0].body, /genoeg mensen/);
  const d = (await o('vrijwilliger-mijn', {}, l.token)).dossiers[0];
  assert.equal(d.besluit.uitslag, 'afgewezen'); assert.equal(d.kanStoppen, false);
  const t = (await o('vrijwilliger-mijn/aanmelden', { stad, waarom: WAAROM }, l.token)).dossier.id;
  await o('vrijwilliger-mijn/stop', { id: t }, l.token);
  assert.equal((await post('/api/rtfos/vrijwilliger/besluit', { id: t, besluit: 'aannemen' }, coord.kantoor)).status, 409, 'ingetrokken is ingetrokken');
  assert.equal((await post_(coord, 'Aanmelding ingetrokken')).length, 1);
});

test('3. wie alleen een code heeft kan ook stoppen', async () => {
  const l = await lid('Code Mens');
  const v = (await o('vrijwilliger/maak', { volwassen: true, stad, naam: 'Saskia V.' })).vrijwilliger;
  await o('vrijwilliger/zet', { id: v.id, status: 'actief' });
  const code = (await o('vrijwilliger/code', { id: v.id })).code;
  const voor = (await post_(coord, 'Een vrijwilliger stopt')).length;
  assert.equal((await post('/api/rtfos/portaal/vrijwilliger/stop', { code: 'RTF-BESTAAT-NIET' }, l.token)).status, 404);
  assert.equal((await post('/api/rtfos/portaal/vrijwilliger/stop', { code })).status, 401, 'zonder account geen portaal');
  assert.equal((await post_(coord, 'Een vrijwilliger stopt')).length, voor, 'een mislukte poging meldt niets');
  for (let i = 0; i < 2; i++) await ok('/api/rtfos/portaal/vrijwilliger/stop', { code }, l.token);
  assert.equal((await post_(coord, 'Een vrijwilliger stopt')).length, voor + 1);
  assert.equal((await post('/api/rtfos/portaal/vrijwilliger', { code }, l.token)).status, 403);
});

test('4. niemand reageert: na 14 dagen een herinnering, na 60 dagen gesloten met bericht; een gewist account laat niets achter', async () => {
  const l = await lid('Wachtend Mens'), weg = await lid('Vertrekt Mens');
  await o('vrijwilliger-mijn/aanmelden', { stad, waarom: WAAROM }, l.token);
  const wegId = (await o('vrijwilliger-mijn/aanmelden', { stad, waarom: WAAROM }, weg.token)).dossier.id;
  await ok('/api/privacy/delete', {}, weg.token);
  assert.ok(!(await o('vrijwilligers', { stad })).vrijwilligers.some(v => v.id === wegId || v.naam === weg.codenaam));
  for (const [klok, titel, wie] of [['+15d', 'Een aanmelding wacht', () => coord], ['+61d', 'Uw aanmelding is gesloten', () => l]]) {
    await h.stopNet(srv.child);
    srv = await h.startServer({ env: { ...ENV, RTG_KLOK: klok } });
    let gezien = [];
    for (let i = 0; i < 20 && !gezien.length; i++) { gezien = await post_(wie(), titel); if (!gezien.length) await new Promise(r => setTimeout(r, 250)); }
    assert.ok(gezien.length >= 1, titel);
  }
  assert.equal((await o('vrijwilliger-mijn', {}, l.token)).dossiers[0].besluit.uitslag, 'verlopen');
});

test('een zelf getypte leeftijd beperkt meteen en opent niets; het document en het gezin tellen', () => {
  // ZAKT OP: vrijwilligerleeftijd.js zonder leeftijdGezienVanLid en zonder de leeftijd in het gezin
  const leeftijd = require('../server/kern/rtfos/vrijwilligerleeftijd');
  let jaren = 30, gezien = false, thuis = 16;
  const l = leeftijd({ S: () => ({ vrijwilligers: [], projecten: [], activiteiten: [] }), leeftijdVanLid: () => jaren, leeftijdGezienVanLid: () => gezien,
    gezinVoorJongere: () => ({ leeftijd: () => thuis }) });
  const los = { naam: 'Uil', account: 'user-1' }, metOuder = { ...los, ouder: { stand: 'gegeven' } };
  const stand = v => [l.isJongere(v), l.onbevestigd(v)];
  assert.deepEqual([stand(los), stand(metOuder)], [[false, true], [true, false]], 'wie met een ouder kwam, typt zich niet volwassen');
  thuis = 18; assert.deepEqual(stand(metOuder), [false, true], 'echt 18 geworden: een medewerker bevestigt');
  thuis = null; assert.deepEqual(stand(metOuder), [true, false], 'weten we het niet, dan blijft het beperkt');
  gezien = true; assert.deepEqual([stand(los), stand(metOuder)], [[false, false], [false, false]]);
  gezien = false; jaren = 17; assert.deepEqual(stand({ ...los, volwassenBevestigd: { door: 'x' } }), [true, false], 'zegt het lid zelf 17, dan geldt dat meteen');
});
