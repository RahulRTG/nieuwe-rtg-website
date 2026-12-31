/* DE LOONRUN HELEMAAL ROND: het kantoor opent, de manager kan terugsturen of
   tekenen, het kantoor maakt definitief, de medewerker hoort het, en een correctie
   betaalt en boekt alleen het verschil. Tegen een draaiende server. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, kantoorAlsPersoon } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-loonrun-'));
const ZAAK = 'MERIDIAAN', MANAGER = 99, PERIODE = '2026-03';
let srv, kantoor, mgr, wer, run;
const api = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const goed = async (...x) => { const r = await api(...x); assert.equal(r.status, 200, x[0] + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const titels = async (tok, t) => ((await api('/api/supplier/notifications', {}, tok)).body.notifications || []).filter(n => n.title === t).length;
const contract = (loon, vanaf) => goed('/api/office/payroll/contract', { code: ZAAK, staffId: wer.id, vanaf, soort: 'vast', uurloonCenten: loon, urenPerWeek: 32 }, kantoor);
async function tekenAlles(id) {
  const bev = (await goed('/api/office/payroll/run/een', { runId: id }, kantoor)).bevindingen;
  for (const b of bev.filter(x => x.ernst === 'hoog' && x.status === 'open'))
    await goed('/api/office/payroll/run/verklaar', { runId: id, soort: b.soort, staffId: b.staffId, verklaring: 'nagelopen in de toets, dit is in orde' }, kantoor);
  await goed('/api/supplier/payroll/keur', { runId: id }, mgr);
  await goed('/api/office/payroll/run/keur', { runId: id }, kantoor);
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-LUS-1' } });
  kantoor = await kantoorAlsPersoon(srv.base);
  mgr = (await api('/api/supplier/login', { code: ZAAK, staffId: MANAGER, pin: '1234' })).body.token;
  const n = await goed('/api/supplier/staff/add', { name: 'Zora' }, mgr);
  wer = { id: n.staff.id, tok: (await api('/api/supplier/login', { code: ZAAK, staffId: n.staff.id, pin: n.pin })).body.token };
  const p = (await goed('/api/office/payroll/regels', { land: 'NL' }, kantoor)).pakketten.find(x => x.geldigVan <= PERIODE + '-15' && x.geldigTot >= PERIODE + '-15');
  await goed('/api/office/payroll/regels/keur', { land: 'NL', versie: p.versie, ondanks: true, reden: 'toets: het pakket van de periode' }, kantoor);
  await contract(1800, '2026-01-01');
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('klopt de run niet, dan stuurt de manager hem terug en kan de maand opnieuw', async () => {
  const eerst = (await goed('/api/office/payroll/run/open', { code: ZAAK, periode: PERIODE }, kantoor)).run;
  assert.equal(await titels(mgr, 'Loonrun nakijken'), 1, 'de manager is aan zet en hoort dat');
  assert.equal(await titels(wer.tok, 'Loonrun nakijken'), 0, 'loon is niet van het team');
  assert.equal((await api('/api/supplier/payroll/terug', { runId: eerst.id, reden: 'nee' }, wer.tok)).status, 403);
  assert.equal((await api('/api/supplier/payroll/terug', { runId: eerst.id }, mgr)).status, 400, 'een reden hoort erbij');
  await goed('/api/supplier/payroll/terug', { runId: eerst.id, reden: 'Er mist een dienst.' }, mgr);
  assert.equal((await api('/api/supplier/payroll/terug', { runId: eerst.id, reden: 'Er mist een dienst.', x: 1 }, mgr)).status, 409);
  assert.equal((await api('/api/supplier/payroll/keur', { runId: eerst.id }, mgr)).status, 409, 'een vervallen run teken je niet');
  const rij = (await goed('/api/office/payroll/run/lijst', { code: ZAAK }, kantoor)).runs[0];
  assert.equal(rij.vervallen.reden, 'Er mist een dienst.', 'het kantoor leest waarom');
  run = (await goed('/api/office/payroll/run/open', { code: ZAAK, periode: PERIODE }, kantoor)).run;
});

test('vier ogen maken hem definitief; de medewerker hoort het, een keer', async () => {
  await tekenAlles(run.id);
  assert.equal(await titels(wer.tok, 'Uw loonstrook staat klaar'), 0, 'niet voor hij definitief is');
  await goed('/api/office/payroll/run/definitief', { runId: run.id }, kantoor);
  await goed('/api/office/payroll/run/definitief', { runId: run.id, x: 1 }, kantoor);
  assert.equal(await titels(wer.tok, 'Uw loonstrook staat klaar'), 1);
  assert.equal(await titels(mgr, 'Loonrun definitief'), 1);
  assert.equal((await api('/api/office/payroll/run/vervallen', { runId: run.id, reden: 'toch niet' }, kantoor)).status, 409, 'definitief blijft definitief');
});

test('een correctie stelt de server zelf samen, en betaalt en boekt alleen het verschil', async () => {
  const rek = { [wer.id]: 'NL91ABNA0417164300' };
  const oud = (await goed('/api/office/payroll/betaalbestand', { runId: run.id, rekeningen: rek }, kantoor)).bestand;
  await contract(2000, '2026-02-01');
  const c = (await goed('/api/office/payroll/run/corrigeer', { runId: run.id, reden: 'de opslag van februari ontbrak' }, kantoor)).run;
  assert.ok(c.totaalVerschilCenten > 0);
  assert.equal((await api('/api/office/payroll/run/corrigeer', { runId: run.id, reden: 'dubbele klik' }, kantoor)).status, 409, 'geen tweede correctie ernaast');
  assert.equal(await titels(mgr, 'Loon: correctie nakijken'), 1);
  await tekenAlles(c.id);
  await goed('/api/office/payroll/run/definitief', { runId: c.id }, kantoor);
  const nieuw = (await goed('/api/office/payroll/betaalbestand', { runId: c.id, rekeningen: rek }, kantoor)).bestand;
  assert.equal(nieuw.totaalCenten, c.totaalVerschilCenten, 'het verschil, en niet het hele loon nog een keer');
  assert.ok(nieuw.totaalCenten < oud.totaalCenten / 2);
  const j = await goed('/api/office/payroll/journaal', { runId: c.id }, kantoor);
  assert.equal(j.somDebet, j.somCredit);
  assert.equal(j.regels.find(r => r.rekening === '1600').creditCenten, c.totaalVerschilCenten, 'de boeking zegt hetzelfde');
  // de correctieaangifte vervangt de oude in haar geheel en sluit daarop aan
  await goed('/api/office/payroll/aangifte', { runId: run.id }, kantoor);
  const a = (await goed('/api/office/payroll/aangifte', { runId: c.id }, kantoor)).aangifte;
  assert.notEqual((await goed('/api/office/payroll/aangifte/aansluiting', { id: a.id }, kantoor)).klopt, false);
  assert.equal((await api('/api/office/payroll/run/corrigeer', { runId: run.id, reden: 'nog een keer' }, kantoor)).status, 409, 'corrigeer dan de correctie');
});

test('uit dienst sluit de zaak en niet de eigen loonstroken', async () => {
  const login = 'loon-oud@example.test', password = 'Test-werkgever-123!';
  // een eigen nummer: met dat van de demo-eigenaar is Lien voor de kluis dezelfde mens als het kantoor dat tekent
  const lid = (await goed('/api/auth/register', { name: 'Lien Oud', email: login, password, phone: '0612345679',
    geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
  const u = await goed('/api/supplier/staff/invite', { name: 'Lien Oud', role: 'staff', func: 'Balie' }, mgr);
  await goed('/api/supplier/staff/join', { bedrijf: u.bedrijf, kassacode: u.invite.kassacode, login, password });
  const lien = (await goed('/api/supplier/roster', { code: ZAAK })).staff.find(x => x.name === 'Lien Oud');
  await goed('/api/office/payroll/contract', { code: ZAAK, staffId: lien.id, vanaf: '2026-01-01', soort: 'vast', uurloonCenten: 1700, urenPerWeek: 32 }, kantoor);
  const r = (await goed('/api/office/payroll/run/open', { code: ZAAK, periode: '2026-04' }, kantoor)).run;
  await tekenAlles(r.id);
  await goed('/api/office/payroll/run/definitief', { runId: r.id }, kantoor);
  const stroken = async () => (await goed('/api/member/loonstroken', {}, lid)).stroken.length;
  assert.equal(await stroken(), 1);
  await goed('/api/supplier/staff/remove', { staffId: lien.id }, mgr);
  assert.equal(await stroken(), 1, 'weg bij de zaak, en zijn loonstrook leest hij nog');
  assert.equal((await api('/api/member/dossier', { runId: r.id }, lid)).status, 200);
  assert.equal((await api('/api/supplier/roster', { code: ZAAK })).body.staff.some(x => x.id === lien.id), false);
});
