/* VERGETEN UIT TE KLOKKEN, EN DE BERICHTEN AAN DE MEDEWERKER ZELF.
   De lus van routes/staff/klok-herstel.js helemaal rond: doorgeven, nakijken,
   afwijzen, opnieuw, goedkeuren -- met de dubbele klik erbij -- en daarnaast het
   verlofbesluit en de roosterwijziging. Bericht komt in de bel van de zaak en is
   alleen voor de betrokkene te lezen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, wachtOpWaarde } = require('./helper');
// een dienst duurt minstens een seconde; de server weigert een eindtijd op het begin
const eenSeconde = (sinds = Date.now()) => wachtOpWaarde(() => Date.now() - sinds > 1000, { wat: 'een dienst van een seconde' });

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-klokherstel-'));
let srv, mgr, a, b;
const api = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const bel = async (tok) => (await api('/api/supplier/notifications', {}, tok)).body.notifications || [];
const titels = async (tok, t) => (await bel(tok)).filter(n => n.title === t).length;
const mijn = async (tok) => (await api('/api/staff/mine', {}, tok)).body;

test.before(async () => {
  srv = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '', RTG_DEMO: '1' } });
  const rooster = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body.staff;
  const m = rooster.find(x => x.role === 'manager');
  mgr = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: m.id, pin: '1234' })).body.token;
  const nieuw = async (name) => {
    const n = (await api('/api/supplier/staff/add', { name }, mgr)).body;
    return { id: n.staff.id, tok: (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: n.staff.id, pin: n.pin })).body.token };
  };
  a = await nieuw('Zora'); b = await nieuw('Abel');
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('de medewerker geeft zijn eindtijd door, de manager kijkt na, en ieder hoort het zijne', async () => {
  assert.equal((await api('/api/staff/clock', { action: 'in' }, a.tok)).status, 200);
  const open = (await mijn(a.tok)).herstel.find(e => e.stand === 'open');
  assert.ok(open, 'de open dienst staat bij de medewerker');
  await eenSeconde();
  const uit = new Date().toISOString();

  assert.equal((await api('/api/staff/klok/voorstel', { id: open.id, uit }, b.tok)).status, 404, 'een collega geeft niets door over een ander');
  assert.equal((await api('/api/staff/klok/voorstel', { id: open.id, uit: new Date(Date.now() + 3600000).toISOString() }, a.tok)).status, 400, 'geen eindtijd in de toekomst');
  assert.equal((await api('/api/staff/klok/voorstel', { id: open.id, uit }, a.tok)).status, 200);
  assert.equal((await api('/api/staff/klok/voorstel', { id: open.id, uit }, a.tok)).body.herhaald, true, 'de dubbele klik doet niets');
  assert.equal(await titels(mgr, 'Uren nakijken'), 1, 'de manager is een keer gevraagd');
  assert.equal(await titels(b.tok, 'Uren nakijken'), 0, 'een collega ziet dat niet');

  const rij = (await api('/api/staff/klok/overzicht', {}, mgr)).body.rows.find(r => r.id === a.id);
  assert.deepEqual(rij.teKeuren.map(e => e.id), [open.id]);
  assert.equal((await api('/api/staff/klok/beoordeel', { id: open.id, besluit: 'goed' }, a.tok)).status, 403, 'niet door de medewerker zelf');
  assert.equal((await api('/api/staff/klok/beoordeel', { id: open.id, besluit: 'afwijzen' }, mgr)).status, 400, 'afwijzen vraagt een reden');
  assert.equal((await api('/api/staff/klok/beoordeel', { id: open.id, besluit: 'afwijzen', reden: 'Je ging eerder weg.' }, mgr)).status, 200);
  assert.equal((await api('/api/staff/klok/beoordeel', { id: open.id, besluit: 'goed' }, mgr)).status, 409, 'een besluit is een besluit');
  assert.equal(await titels(a.tok, 'Uw uren zijn afgekeurd'), 1);
  assert.equal(await titels(b.tok, 'Uw uren zijn afgekeurd'), 0, 'een collega leest dat niet');
  assert.equal(await titels(mgr, 'Uw uren zijn afgekeurd'), 0, 'en het staat niet in de bel van de manager');

  // de weg terug: opnieuw doorgeven, en dan goed
  const her = (await mijn(a.tok)).herstel.find(e => e.id === open.id);
  assert.equal(her.stand, 'afgewezen'); assert.match(her.reden, /eerder weg/);
  assert.equal((await api('/api/staff/klok/voorstel', { id: open.id, uit }, a.tok)).status, 200, 'na een afwijzing mag het opnieuw');
  assert.equal((await api('/api/staff/klok/beoordeel', { id: open.id, besluit: 'goed' }, mgr)).status, 200);
  assert.equal(await titels(a.tok, 'Uw uren zijn goedgekeurd'), 1);
  assert.equal((await mijn(a.tok)).herstel.length, 0, 'er staat niets meer open');
});

test('de manager sluit een open dienst af of boekt bij; twee keer klikken boekt niet dubbel', async () => {
  await api('/api/staff/clock', { action: 'in' }, b.tok);
  await eenSeconde();
  const rij = (await api('/api/staff/klok/overzicht', {}, mgr)).body.rows.find(r => r.id === b.id);
  assert.ok(rij.openDienst);
  assert.equal((await api('/api/staff/klok/correctie', { staffId: a.id, klokId: rij.openDienst.id, uit: new Date().toISOString() }, mgr)).status, 404, 'niet op naam van een ander');
  assert.equal((await api('/api/staff/klok/correctie', { staffId: b.id, klokId: rij.openDienst.id, uit: new Date().toISOString() }, mgr)).status, 200);
  const na = (await api('/api/staff/klok/overzicht', {}, mgr)).body.rows.find(r => r.id === b.id);
  assert.equal(na.binnen, false, 'de open dienst zelf is dicht; er kwam geen tweede naast');

  const inn = new Date(Date.now() - 30 * 3600000).toISOString(), uit = new Date(Date.now() - 27 * 3600000).toISOString();
  assert.equal((await api('/api/staff/klok/correctie', { staffId: b.id, in: inn, uit }, mgr)).status, 200);
  assert.equal((await api('/api/staff/klok/correctie', { staffId: b.id, in: inn, uit, x: 1 }, mgr)).status, 409, 'overlap wordt geweigerd');
  assert.equal(await titels(b.tok, 'Uw uren zijn aangevuld'), 2);
});

test('verlofbesluit en rooster: een bewaard bericht aan wie het aangaat, een keer', async () => {
  const dag = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  assert.equal((await api('/api/staff/leave/request', { soort: 'verlof', van: dag(20), tot: dag(22) }, a.tok)).status, 200);
  const v = (await api('/api/supplier/state', {}, mgr)).body.state.verlof.find(x => x.staffId === a.id);
  assert.ok(v, 'de manager ziet de aanvraag');
  assert.equal((await api('/api/supplier/leave/decide', { id: v.id, action: 'goedkeuren' }, mgr)).status, 200);
  assert.equal(await titels(a.tok, 'Verlof goedgekeurd'), 1);
  assert.equal(await titels(b.tok, 'Verlof goedgekeurd'), 0);
  assert.equal(await titels(mgr, 'Verlof goedgekeurd'), 0);

  // gelezen is van de lezer zelf, en alleen wat hij aanwees
  const n = (await bel(a.tok)).filter(x => x.persoonlijk);
  const een = n.find(x => x.title === 'Verlof goedgekeurd');
  assert.equal((await api('/api/supplier/notifications/read', { ids: [een.id] }, a.tok)).status, 200);
  const na = (await bel(a.tok)).filter(x => x.persoonlijk);
  assert.equal(na.find(x => x.id === een.id).read, true);
  assert.ok(na.some(x => !x.read), 'de andere berichten staan nog open');
});

test('een vastgesteld rooster: ieder zijn eigen diensten, en nog eens vaststellen meldt niets', async () => {
  const stel = async () => {
    assert.equal((await api('/api/supplier/rooster/voorstel', { x: Math.random() }, mgr)).status, 200);
    assert.equal((await api('/api/supplier/rooster/beslis', { actie: 'vaststellen', x: Math.random() }, mgr)).status, 200);
  };
  const over = async (tok) => (await bel(tok)).filter(n => /^Uw rooster/.test(n.title)).length;
  await stel();
  assert.equal(await over(a.tok), 1);
  assert.equal(await over(b.tok), 1);
  await stel();
  assert.equal(await over(a.tok), 1, 'er veranderde niets, dus ook geen bericht');
});
