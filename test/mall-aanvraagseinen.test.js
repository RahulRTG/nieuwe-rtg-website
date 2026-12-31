/* WIE AAN ZET IS HOORT HET (kern/mall/aanvraagseinen.js), en een geweigerde offerte
   maakt een bouwaanvraag weer los. Langs de echte routes; het verloop door de server
   met een latere klok te herstarten. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-aanvraagsein-'));
const env = { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-AS-1' };
let srv, lid, office; const zaak = {};
const api = async (pad, body, token) => {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const goed = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, a[0] + ' ' + JSON.stringify(r.body).slice(0, 200)); return r.body; };
const lidpost = async re => ((await goed('/api/privacy/export', {}, lid)).notifications || []).filter(n => re.test(n.title + ' ' + n.body)).length;
const zaakpost = async (code, re) => ((await goed('/api/supplier/state', {}, zaak[code])).state.notifications || []).filter(n => re.test(n.title + ' ' + n.body)).length;
const mijn = async id => (await goed('/api/mall/aanvragen/mijn', {}, lid)).aanvragen.find(a => a.id === id);

async function inloggen() {
  const login = { login: 'vraag@example.test', password: 'geheim12345', pasApp: 'rtg' };
  lid = (await api('/api/auth/login', login)).body.token;
  if (!lid) { lid = (await goed('/api/auth/register', { name: 'Vraag Lid', email: login.login, phone: '0612345631', password: login.password, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token; maakBetaaldRtgTestaccount(TMP, login.login); }
  for (const code of ['SERENA', BOUW]) {
    const wie = (await goed('/api/supplier/roster', { code })).staff.find(x => x.role === 'manager');
    zaak[code] = (await goed('/api/supplier/login', { code, staffId: wie.id, pin: '1234' })).token;
  }
  office = (await goed('/api/office/login', { code: 'KANTOOR-AS-1' })).token;
}
const BOUW = 'CASTELL';
test.before(async () => { srv = await startServer({ env }); await inloggen(); });
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('vraag, reactie, keuze, behandeling en antwoord: elke stap een opgeslagen melding, een keer', async () => {
  const vraag = { wat: 'Gezichtsbehandeling vrijdag', verdieping: 'beauty', plek: 'Ibiza', sleutel: 's1' };
  let a = (await goed('/api/mall/aanvraag', vraag, lid)).aanvraag;
  assert.equal((await goed('/api/mall/aanvraag', vraag, lid)).aanvraag.id, a.id);
  assert.equal(await zaakpost('SERENA', /zet een vraag uit in uw vak/), 1, 'de passende zaak hoort de vraag, ook na een dubbele tik een keer');
  assert.equal(await zaakpost(BOUW, /vraag uit in uw vak/), 0, 'een zaak buiten het vak niet');
  assert.ok((await goed('/api/office/mall/bestellingen', {}, office)).onbeantwoord.some(x => x.id === a.id && x.passendeZaken >= 1), 'het kantoor ziet haar zolang niemand reageert');

  assert.equal(await zaakpost('SERENA', /Gezichtsbehandeling/), 0, 'de eigen woorden van het lid staan niet in de melding');
  a = (await goed('/api/supplier/mall/aanvraag/reageer', { id: a.id, versie: a.versie, tekst: 'Kan om 14 uur', prijs: 90 }, zaak.SERENA)).aanvraag;
  assert.equal(await lidpost(/Reactie op uw aanvraag/), 1);
  assert.ok(!(await goed('/api/office/mall/bestellingen', {}, office)).onbeantwoord.some(x => x.id === a.id));
  const kies = { id: a.id, versie: a.versie, code: 'SERENA' };
  a = (await goed('/api/mall/aanvraag/kies', kies, lid)).aanvraag; await goed('/api/mall/aanvraag/kies', kies, lid);
  assert.equal(await zaakpost('SERENA', /U bent gekozen/), 1);
  a = (await goed('/api/supplier/mall/aanvraag/behandel', { id: a.id, versie: a.versie, actie: 'aanvaard' }, zaak.SERENA)).aanvraag;
  await goed('/api/supplier/mall/aanvraag/behandel', { id: a.id, versie: a.versie, actie: 'afronden', tekst: 'U bent welkom om 14 uur.' }, zaak.SERENA);
  assert.equal(await lidpost(/in behandeling/), 1);
  assert.equal(await lidpost(/Er staat een antwoord bij/), 1);
});

test('een geweigerde offerte zet de bouwaanvraag weer open, en een nieuwe offerte kan daarna', async () => {
  const tot = async () => {
    let a = (await mijn(id));
    a = (await goed('/api/supplier/mall/aanvraag/reageer', { id, versie: a.versie, tekst: 'Wij doen dit graag', prijs: 900 }, zaak[BOUW])).aanvraag;
    a = (await goed('/api/mall/aanvraag/kies', { id, versie: a.versie, code: BOUW }, lid)).aanvraag;
    await goed('/api/supplier/mall/aanvraag/behandel', { id, versie: a.versie, actie: 'aanvaard' }, zaak[BOUW]);
    return (await mijn(id)).offerte.id;
  };
  const id = (await goed('/api/mall/aanvraag', { wat: 'Badkamer opknappen', verdieping: 'diensten', genre: 'bouw', plek: 'Ibiza' }, lid)).aanvraag.id;
  const een = await tot();
  await goed('/api/supplier/vak/offerte/weiger', { id: een }, zaak[BOUW]);
  let a = await mijn(id);
  assert.equal(a.status, 'open'); assert.ok(!a.offerte, 'zij hangt nergens meer aan');
  assert.equal(await lidpost(/staat weer open/), 1);
  const twee = await tot();
  assert.notEqual(twee, een);
  await goed('/api/vak/offerte/intrek', { id: twee }, lid);
  assert.equal((await mijn(id)).status, 'open', 'ook na intrekken door het lid');
});

test('een onbeantwoorde vraag: een bericht vooraf en een bij het verlopen, niet elk uur opnieuw', async () => {
  for (const a of (await goed('/api/mall/aanvragen/mijn', {}, lid)).aanvragen.filter(x => x.status === 'open')) await goed('/api/mall/aanvraag/sluit', { id: a.id, versie: a.versie }, lid);
  await goed('/api/mall/aanvraag', { wat: 'Massage aan huis', verdieping: 'beauty', plek: 'Ibiza' }, lid);
  const naar = async klok => { await stop(srv.child); srv = await startServer({ env: { ...env, RTG_KLOK: klok } }); await inloggen(); };
  await naar('+28d');
  assert.equal(await lidpost(/loopt bijna af/), 1);
  await naar('+28d');
  assert.equal(await lidpost(/loopt bijna af/), 1, 'een tweede ronde meldt niet opnieuw');
  await naar('+31d');
  assert.equal(await lidpost(/Uw aanvraag is verlopen/), 1);
});
