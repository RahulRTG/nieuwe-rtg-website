/* Notities & Taken: het bord, samen werken op codenaam, en de herinnering
   die een gekoppelde agenda-afspraak wordt (een wekkerlaag, niet drie).
   Draai los: node --test test/notities.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');

let srv, base, lidA, lidB, codeB;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-notities-'));

function api(pad, body, token) {
  return fetch(base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}
let seq = 0;
async function lid() {
  const u = (Date.now() + (++seq)).toString().slice(-8);
  const reg = await api('/api/auth/register', { name: 'Bordlid ' + seq, email: 'nt' + u + '@x.nl',
    phone: '06' + u, password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' });
  const st = await api('/api/state', {}, reg.body.token);
  return { token: reg.body.token, codenaam: st.body.state.user.codename };
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  const a = await lid(); const b = await lid();
  lidA = a.token; lidB = b.token; codeB = b.codenaam;
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('1. notitie en lijst op het bord: bewaren, vastpinnen, archief is de la', async () => {
  const n = await api('/api/notities/bewaar', { soort: 'notitie', titel: 'Idee', tekst: 'Het strandhuis in mei.' }, lidA);
  assert.equal(n.status, 200);
  const l = await api('/api/notities/bewaar', { soort: 'lijst', titel: 'Inpakken',
    items: [{ t: 'Paspoort' }, { t: 'Lader' }, { t: '' }] }, lidA);
  assert.equal(l.status, 200);
  await api('/api/notities/bewaar', { id: n.body.id, vast: true }, lidA);
  let m = await api('/api/notities/mijn', {}, lidA);
  assert.equal(m.body.eigen[0].titel, 'Idee', 'vastgepind staat bovenaan');
  assert.equal(m.body.eigen[1].items.length, 2, 'lege punten worden geen punten');

  // archiveren haalt niets weg; het staat in de la
  await api('/api/notities/bewaar', { id: n.body.id, archief: true }, lidA);
  m = await api('/api/notities/mijn', {}, lidA);
  const idee = m.body.eigen.find(x => x.id === n.body.id);
  assert.equal(idee.archief, true);
  assert.equal(idee.tekst, 'Het strandhuis in mei.', 'de inhoud is er nog');
});

test('2. delen op codenaam is samen werken: B vinkt af en vult aan, A ziet het', async () => {
  const l = await api('/api/notities/bewaar', { soort: 'lijst', titel: 'Boodschappen',
    items: [{ t: 'Citroenen' }, { t: 'IJs' }] }, lidA);
  const id = l.body.id;
  const d = await api('/api/notities/deel', { id, codenaam: codeB }, lidA);
  assert.equal(d.status, 200);

  const mb = await api('/api/notities/mijn', {}, lidB);
  const gedeeld = mb.body.gedeeld.find(x => x.id === id);
  assert.ok(gedeeld, 'B ziet de lijst');
  assert.ok(!/Bordlid/.test(JSON.stringify(mb.body)), 'nergens een echte naam');

  assert.equal((await api('/api/notities/vink', { id, index: 0, af: true }, lidB)).status, 200);
  await api('/api/notities/bewaar', { id, titel: 'Boodschappen',
    items: [{ t: 'Citroenen', af: true }, { t: 'IJs' }, { t: 'Basilicum' }] }, lidB);
  const ma = await api('/api/notities/mijn', {}, lidA);
  const bijA = ma.body.eigen.find(x => x.id === id);
  assert.equal(bijA.items[0].af, true, 'het vinkje van B staat bij A');
  assert.equal(bijA.items.length, 3, 'het punt van B staat bij A');

  // vastpinnen blijft van de eigenaar: B mag dat niet zetten
  await api('/api/notities/bewaar', { id, vast: true }, lidB);
  const ma2 = await api('/api/notities/mijn', {}, lidA);
  assert.equal(ma2.body.eigen.find(x => x.id === id).vast, false, 'het bord blijft van de eigenaar');

  // B haalt zichzelf eraf; A houdt de lijst gewoon
  await api('/api/notities/weg', { id }, lidB);
  const mb2 = await api('/api/notities/mijn', {}, lidB);
  assert.ok(!mb2.body.gedeeld.find(x => x.id === id));
  assert.ok((await api('/api/notities/mijn', {}, lidA)).body.eigen.find(x => x.id === id));
});

test('3. een datum en tijd wordt een gekoppelde agenda-afspraak; weghalen ruimt hem op', async () => {
  const n = await api('/api/notities/bewaar', { soort: 'notitie', titel: 'Wijn ophalen',
    tekst: 'Bij de kelder.', herinnerOp: '2026-12-05', herinnerTijd: '11:00' }, lidA);
  let ag = await api('/api/agenda/bereik', { van: '2026-12-01', tot: '2026-12-31' }, lidA);
  const af = ag.body.items.find(x => x.titel === 'Wijn ophalen');
  assert.ok(af, 'de afspraak staat in de agenda');
  assert.equal(af.tijd, '11:00');
  assert.equal(af.herinner, 0, 'het seintje komt van de agenda-laag');

  // de datum verzetten verzet de afspraak (geen tweede exemplaar)
  await api('/api/notities/bewaar', { id: n.body.id, herinnerOp: '2026-12-06', herinnerTijd: '09:30' }, lidA);
  ag = await api('/api/agenda/bereik', { van: '2026-12-01', tot: '2026-12-31' }, lidA);
  const alle = ag.body.items.filter(x => x.titel === 'Wijn ophalen');
  assert.equal(alle.length, 1, 'verzetten is verzetten, niet verdubbelen');
  assert.equal(alle[0].datum, '2026-12-06');

  // de notitie weggooien neemt de afspraak mee
  await api('/api/notities/weg', { id: n.body.id }, lidA);
  ag = await api('/api/agenda/bereik', { van: '2026-12-01', tot: '2026-12-31' }, lidA);
  assert.ok(!ag.body.items.find(x => x.titel === 'Wijn ophalen'), 'geen wees-afspraak achtergelaten');
});


test('4. twee editors bewaren niet stil over dezelfde revisie heen', async () => {
  const n = await api('/api/notities/bewaar', { titel: 'Gedeelde bron', tekst: 'Begin' }, lidA);
  const id = n.body.id, revisie = n.body.revisie;
  assert.equal(revisie, 1);
  const uit = await Promise.all(['Eerste', 'Tweede'].map(tekst => api('/api/notities/bewaar', { id, revisie, tekst }, lidA)));
  assert.deepEqual(uit.map(r=>r.status).sort(), [200,409]);
  const bron = (await api('/api/notities/mijn', {}, lidA)).body.eigen.find(n=>n.id===id);
  assert.equal(bron.revisie, 2);
  assert.equal(bron.tekst, uit[0].status===200?'Eerste':'Tweede');
  assert.equal((await api('/api/notities/bewaar', { id, revisie: '2', tekst:'Geen' }, lidA)).status,409);
  assert.equal((await api('/api/notities/bewaar', { id, revisie:2, tekst:'Vervolg' }, lidA)).status,200);
});

test('5. een nieuw vinkje en ingetrokken deeltoegang blokkeren een oude editor', async () => {
  const n = await api('/api/notities/bewaar', { soort:'lijst', titel:'Reislijst', items:[{t:'Paspoort',af:false}] }, lidA);
  const id=n.body.id, revisie=n.body.revisie;
  await api('/api/notities/deel',{id,codenaam:codeB},lidA);
  assert.equal((await api('/api/notities/vink',{id,index:0,af:true},lidB)).status,200);
  assert.equal((await api('/api/notities/bewaar',{id,revisie,items:[{t:'Paspoort',af:false}]},lidA)).status,409);
  await api('/api/notities/deel',{id,codenaam:codeB,aan:false},lidA);
  assert.equal((await api('/api/notities/bewaar',{id,revisie:2,titel:'Niet meer bevoegd'},lidB)).status,404);
  const bron=(await api('/api/notities/mijn',{},lidA)).body.eigen.find(n=>n.id===id);
  assert.equal(bron.items[0].af,true); assert.equal(bron.titel,'Reislijst');
});

test('6. een vinkje uit een oude lijst raakt na herschikking nooit de nieuwe taak op die positie', async () => {
  const n = (await api('/api/notities/bewaar', { soort: 'lijst', titel: 'Volgorde', items: [{ t: 'Paspoort' }, { t: 'Lader' }] }, lidA)).body;
  await api('/api/notities/bewaar', { id: n.id, revisie: n.revisie, items: [{ t: 'Lader' }, { t: 'Paspoort' }] }, lidA);
  assert.equal((await api('/api/notities/vink', { id: n.id, index: 0, af: true, revisie: n.revisie }, lidA)).status, 409);
  const lees = async () => (await api('/api/notities/mijn', {}, lidA)).body.eigen.find(x => x.id === n.id);
  assert.deepEqual((await lees()).items, [{ t: 'Lader', af: false }, { t: 'Paspoort', af: false }]);
  for (const revisie of [null, '2', -1, 2.5]) assert.equal((await api('/api/notities/vink', { id: n.id, index: 0, revisie }, lidA)).status, 409);
  const uit = await Promise.all([0, 1].map(index => api('/api/notities/vink', { id: n.id, index, af: true, revisie: 2 }, lidA)));
  assert.deepEqual(uit.map(x => x.status).sort(), [200, 409]);
  assert.equal(uit.find(x => x.status === 200).body.revisie, 3);
  assert.equal((await lees()).items.filter(x => x.af).length, 1);
  await api('/api/notities/deel', { id: n.id, codenaam: codeB }, lidA);
  assert.equal((await api('/api/notities/vink', { id: n.id, index: 0, af: false, revisie: 3 }, lidB)).status, 200);
  await api('/api/notities/deel', { id: n.id, codenaam: codeB, aan: false }, lidA);
  assert.equal((await api('/api/notities/vink', { id: n.id, index: 0, revisie: 4 }, lidB)).status, 404);
});

test('7. wachten op opslag herleest toegang en bewaart de eigen bevestigingsrevisie', async () => {
  const maak = require('../server/kern/notities-vink');
  const n = { revisie: 1, items: [{ t: 'Paspoort', af: false }] };
  let toegang = true, release, begin;
  const gestart = new Promise(resolve => { begin = resolve; });
  const vink = maak({ vind: () => toegang ? { n } : {}, nu: () => 'nu', vastleggen: async fn => {
    begin(); await new Promise(resolve => { release = resolve; }); fn(); return null;
  } });
  const wacht = vink('a', 'nt12345678', 0, true, 1);
  await gestart; toegang = false; release();
  assert.equal((await wacht).status, 404); assert.equal(n.items[0].af, false); assert.equal(n.revisie, 1);
  toegang = true;
  const direct = maak({ vind: () => ({ n }), nu: () => 'nu', vastleggen: async fn => { fn(); n.revisie++; return null; } });
  assert.equal((await direct('a', 'nt12345678', 0, true, 1)).revisie, 2);
  assert.equal(n.revisie, 3);
});
