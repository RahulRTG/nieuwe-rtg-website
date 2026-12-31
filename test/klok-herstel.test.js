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
  assert.equal((await api('/api/staff/klok/beoordeel', { id: open.id, besluit: 'goed', gezien: uit }, mgr)).status, 200);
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

const rijen = async (t = mgr) => (await api('/api/staff/klok/overzicht', {}, t)).body;
/* Een dienst van een paar uur terug kan alleen via de bestaande deuren: inklokken en dan een eindtijd
   doorgeven. Die is een seconde lang; meer hoeft hier niet. */
async function doorgegeven(wie) {
  assert.equal((await api('/api/staff/clock', { action: 'in' }, wie.tok)).status, 200);
  const id = (await mijn(wie.tok)).herstel.find(e => e.stand === 'open').id;
  await eenSeconde();
  const uit = new Date().toISOString();
  assert.equal((await api('/api/staff/klok/voorstel', { id, uit }, wie.tok)).status, 200);
  return { id, uit };
}
const keur = (body, t = mgr) => api('/api/staff/klok/beoordeel', body, t);

test('een afgewezen dienst loopt niet dood: de manager stelt hem alsnog vast, een keer', async () => {
  const { id, uit } = await doorgegeven(a), reden = 'Het rooster zegt het zo.';
  assert.equal((await keur({ id, besluit: 'afwijzen', gezien: uit, reden: 'Dit klopt niet.' })).status, 200);
  const rij = (await rijen()).rows.find(r => r.id === a.id);
  assert.deepEqual([rij.teKeuren, rij.afgewezen.map(e => [e.id, e.reden])], [[], [[id, 'Dit klopt niet.']]], 'hij blijft in beeld');
  assert.equal((await keur({ id, besluit: 'afwijzen', reden: 'nog eens' })).status, 409);
  assert.equal((await keur({ id, besluit: 'anders', uit })).status, 400, 'met een reden, die de medewerker leest');
  assert.equal((await keur({ id, besluit: 'anders', uit: new Date(Date.now() + 3600000).toISOString(), reden })).status, 400, 'niet in de toekomst');
  assert.equal((await keur({ id, besluit: 'anders', uit, gezien: uit, reden })).status, 200);
  assert.equal((await keur({ id, besluit: 'anders', uit, gezien: uit, reden })).status, 409);
  assert.deepEqual((await rijen()).rows.find(r => r.id === a.id).afgewezen, []);
  assert.equal((await mijn(a.tok)).herstel.length, 0);
});

test('de manager keurt alleen goed wat hij zag', async () => {
  const { id, uit } = await doorgegeven(a);
  await eenSeconde();
  const later = new Date().toISOString();
  assert.equal((await api('/api/staff/klok/voorstel', { id, uit: later }, a.tok)).status, 200, 'de medewerker past het intussen aan');
  for (const besluit of ['goed', 'afwijzen', 'anders']) {
    const r = await keur({ id, besluit, gezien: uit, uit, reden: 'zoals ik het zag' });
    assert.deepEqual([r.status, r.body.code], [409, 'EINDTIJD_GEWIJZIGD'], besluit);
  }
  assert.equal((await keur({ id, besluit: 'goed' })).status, 409, 'zonder te zeggen wat hij zag ook niet');
  assert.equal((await rijen()).rows.find(r => r.id === a.id).teKeuren[0].out, later, 'er is niets besloten');
  assert.equal((await keur({ id, besluit: 'goed', gezien: later })).status, 200);
});

test('wie uit dienst is houdt zijn laatste uren: de manager ziet ze en beslist', async () => {
  const add = async name => { const n = (await api('/api/supplier/staff/add', { name }, mgr)).body;
    return { id: n.staff.id, tok: (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: n.staff.id, pin: n.pin })).body.token }; };
  const c = await add('Cato'), d = await add('Dirk'), { id, uit } = await doorgegeven(c);
  assert.equal((await api('/api/staff/clock', { action: 'in' }, d.tok)).status, 200);
  await eenSeconde();
  for (const x of [c, d]) assert.equal((await api('/api/supplier/staff/remove', { staffId: x.id }, mgr)).status, 200);
  const weg = async wie => (await rijen()).uitDienst.find(r => r.id === wie.id);
  assert.deepEqual([(await weg(c)).name, (await weg(c)).teKeuren.map(e => e.id)], ['Cato', [id]]);
  assert.equal((await keur({ id, besluit: 'goed', gezien: uit })).status, 200);
  assert.equal(await weg(c), undefined, 'niets meer open');
  // en een dienst die nog openstond, sluit de manager zelf
  const open = (await weg(d)).openDienst;
  assert.equal((await api('/api/staff/klok/correctie', { staffId: d.id, klokId: open.id, uit: new Date().toISOString() }, mgr)).status, 200);
  assert.equal(await weg(d), undefined);
  assert.equal((await api('/api/staff/klok/correctie', { staffId: d.id, in: new Date(Date.now() - 7200000).toISOString(), uit: new Date(Date.now() - 3600000).toISOString() }, mgr)).status, 404, 'nieuwe uren voor wie weg is niet');
});

test('eigen uren: langs een andere manager, en de enige manager zet het erbij voor wie zijn loon tekent', async () => {
  const uur = n => new Date(Date.now() + n * 3600000).toISOString();
  const ik = (await rijen()).rows.find(r => r.role === 'manager'), correctie = (body, t = mgr) => api('/api/staff/klok/correctie', { staffId: ik.id, ...body }, t);
  assert.equal((await api('/api/staff/klok/correctie', { staffId: b.id, in: uur(-1), uit: uur(5) }, mgr)).status, 400, 'geen eindtijd in de toekomst, voor niemand');
  assert.equal((await correctie({ in: uur(-1), uit: uur(5) })).status, 400);

  // een tweede manager erbij: dan stelt niemand zijn eigen uren vast
  const n = (await api('/api/supplier/staff/add', { name: 'Mira', role: 'manager' }, mgr)).body;
  const mira = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: n.staff.id, pin: n.pin })).body.token;
  assert.equal((await correctie({ in: uur(-50), uit: uur(-46) })).status, 403);
  assert.equal((await rijen()).rows.find(r => r.id === ik.id).doorAnder, true, 'het scherm weet het vooraf');
  const { id, uit } = await doorgegeven({ tok: mgr });
  assert.equal((await keur({ id, besluit: 'goed', gezien: uit })).status, 403);
  assert.equal((await keur({ id, besluit: 'goed', gezien: uit }, mira)).status, 200);
  assert.equal((await correctie({ in: uur(-50), uit: uur(-46) }, mira)).status, 200, 'de andere manager boekt het wel');

  // weer alleen: hij zet zijn uren zelf, en dat staat erbij
  assert.equal((await api('/api/supplier/staff/remove', { staffId: n.staff.id }, mgr)).status, 200);
  assert.equal((await correctie({ in: uur(-60), uit: uur(-56) })).status, 200);
  const { maakUren } = require('../server/kern/payroll/uren');
  const klok = [{ id: 'x', staffId: 1, name: 'M', in: '2026-03-02T09:00:00.000Z', out: '2026-03-02T17:00:00.000Z', correctie: 'M', eigen: true }];
  const m = maakUren({ opslag: { vreemd: { klokVan: () => klok } } }).meet('Z', '2026-03');
  assert.deepEqual([m.feiten[0].uren, m.bevindingen.map(x => [x.soort, x.ernst])], [8, [['eigen_uren_vastgesteld', 'midden']]], 'de uren tellen en wie tekent leest het');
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
