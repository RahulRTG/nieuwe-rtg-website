/* DE ENIGE MANAGER STAAT ZELF IN DE LOONRUN (eigenaarsbesluit 30 december 2026).

   Niemand tekent zijn eigen loon. De eigenaar, een aangewezen accountant of RTG tekent
   dan voor de zaak; RTG tegen het tarief uit het register, vooraf bevestigd en op een
   factuur. Wie met een code tekent, is door RTG gekeurd en aantoonbaar een ander mens dan
   de manager (rand van 30 december 2026): daarom keurt deze toets zijn accounts. Tegen een draaiende server, langs de echte routes. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, kantoorAlsPersoon, kantoorKoppelBody, keurLidGoed } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-loonvervang-'));
const ZAAK = 'MERIDIAAN', WACHT = 'Test-werkgever-123!';
let srv, kantoor, kantoor2, collegaLid, baas, baasLid, acc, demo;
const api = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const goed = async (...x) => { const r = await api(...x); assert.equal(r.status, 200, x[0] + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const titels = async (t, tok) => ((await api('/api/supplier/notifications', {}, tok || baas)).body.notifications || []).filter(n => n.title === t).length;
const lid = async (naam, mail, tel) => (await goed('/api/auth/register', { name: naam, email: mail, password: WACHT, phone: tel,
  geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
const keur = async (tok, datum) => keurLidGoed(srv.base, tok, (await goed('/api/state', {}, tok)).state.user.codename, datum);
const bel = async (tok, titel) => ((await goed('/api/notifications', {}, tok)).notifications || []).filter(n => n.title === titel);
const contract = (staffId) => goed('/api/office/payroll/contract', { code: ZAAK, staffId, vanaf: '2026-01-01', soort: 'vast', uurloonCenten: 2500, urenPerWeek: 32 }, kantoor);
const open = async (periode) => (await goed('/api/office/payroll/run/open', { code: ZAAK, periode }, kantoor)).run.id;
const stand = async (runId) => (await goed('/api/supplier/payroll/bevindingen', { runId }, baas)).tekenen;
const facturen = async () => { return (await goed('/api/supplier/facturen/mijn', {}, baas)).gekocht.filter(f => /^loonrun /.test(f.ref || '')); };

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-LUS-1' } });
  kantoor = await kantoorAlsPersoon(srv.base);
  demo = (await goed('/api/supplier/login', { code: ZAAK, staffId: 99, pin: '1234' })).token;
  // een tweede mens op kantoor: de administrateur is een ander dan wie voor de zaak tekent
  const collega = await lid('Kees Kantoor', 'kees-kantoor@example.test', '0612345671');
  await goed('/api/account/koppel', await kantoorKoppelBody(srv.base, collega), collega);
  kantoor2 = (await goed('/api/account/start', { rol: 'kantoor' }, collega)).token;
  acc = await lid('Ans Rekening', 'ans-rekening@example.test', '0612345672');
  collegaLid = collega;
  const p = (await goed('/api/office/payroll/regels', { land: 'NL' }, kantoor)).pakketten.find(x => x.geldigVan <= '2026-03-15' && x.geldigTot >= '2026-03-15');
  await goed('/api/office/payroll/regels/keur', { land: 'NL', versie: p.versie, ondanks: true, reden: 'toets: het pakket van de periode' }, kantoor);
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('zolang een andere manager vrij is, tekent die en komt er geen vervanger', async () => {
  baasLid = await lid('Bo Baas', 'bo-baas@example.test', '0612345673');
  const n = await goed('/api/supplier/staff/add', { name: 'Bo Baas', role: 'manager', func: 'Directie' }, demo);
  await contract(n.staff.id);
  const r = await open('2026-02');
  // nog zonder eigen RTG-account aan de werkplek
  const pin = (await goed('/api/supplier/login', { code: ZAAK, staffId: n.staff.id, pin: n.pin })).token;
  assert.equal((await api('/api/supplier/payroll/keur', { runId: r }, pin)).status, 403, 'zijn eigen loon tekent hij niet');
  const t = (await goed('/api/supplier/payroll/bevindingen', { runId: r }, pin)).tekenen;
  assert.deepEqual([t.zelfInRun, t.nodig, t.prijs], [true, false, null]);
  assert.equal((await api('/api/supplier/payroll/vervanger', { runId: r, soort: 'accountant' }, pin)).status, 409);
  await goed('/api/supplier/payroll/terug', { runId: r, reden: 'toets: opnieuw' }, demo);
  // vanaf hier is hij de enige manager; zonder bekend account komt er geen code
  await goed('/api/supplier/staff/remove', { staffId: 99 }, pin);
  const r2 = await open('2026-02');
  const zonder = await api('/api/supplier/payroll/vervanger', { runId: r2, soort: 'eigenaar' }, pin);
  assert.deepEqual([zonder.status, zonder.body.code], [409, 'ACCOUNT_ONTBREEKT']);
  await goed('/api/supplier/payroll/terug', { runId: r2, reden: 'toets: opnieuw' }, pin);
  await goed('/api/account/koppel', { soort: 'personeel', code: ZAAK, staffId: n.staff.id, pin: n.pin }, baasLid);
  baas = (await goed('/api/account/start', { rol: 'personeel', code: ZAAK, staffId: n.staff.id }, baasLid)).token;
});

test('een code komt er pas als de manager is gekeurd, en een tweede account tekent niet', async () => {
  const r = await open('2026-01'), vraag = () => api('/api/supplier/payroll/vervanger', { runId: r, soort: 'accountant' }, baas);
  const ongekeurd = await vraag();
  assert.deepEqual([ongekeurd.status, ongekeurd.body.code], [409, 'KEURING_ONTBREEKT']);
  await keur(baasLid, '1985-01-01');
  const { code } = (await vraag()).body;
  const deur = async (pad, tok) => { const x = await api(pad, { code }, tok); return [x.status, x.body.code]; };
  assert.deepEqual(await deur('/api/member/loonrun/open', acc), [403, 'KEURING_ONTBREEKT'], 'niet zonder keuring');
  assert.deepEqual(await deur('/api/member/loonrun/teken', acc), [403, 'KEURING_ONTBREEKT']);
  // dezelfde manager met een tweede account, ander adres en ander nummer: het document verraadt hem
  const tweede = await lid('B. Baas', 'tweede-baas@example.test', '0612345674');
  await keur(tweede, '1985-01-01');
  assert.deepEqual(await deur('/api/member/loonrun/open', tweede), [403, 'ANDER_MENS_ONBEWEZEN']);
  assert.deepEqual(await deur('/api/member/loonrun/teken', tweede), [403, 'ANDER_MENS_ONBEWEZEN']);
  assert.equal((await goed('/api/office/payroll/run/een', { runId: r }, kantoor)).run.goedkeuringen.length, 0, 'er is niets getekend');
  await keur(acc, '1979-05-05');
  assert.equal((await api('/api/member/loonrun/open', { code }, acc)).status, 200, 'gekeurd en een ander mens');
  await goed('/api/supplier/payroll/terug', { runId: r, reden: 'toets: opnieuw' }, baas);
});

test('de aangewezen accountant leest en tekent alleen deze run, een keer', async () => {
  const r = await open('2026-03');
  assert.equal(await titels('Loonrun nakijken') > 0, true);
  assert.equal((await stand(r)).nodig, true);
  const oud = (await goed('/api/supplier/payroll/vervanger', { runId: r, soort: 'eigenaar' }, baas)).code;
  const { code } = await goed('/api/supplier/payroll/vervanger', { runId: r, soort: 'accountant' }, baas);
  assert.equal((await api('/api/member/loonrun/open', { code: oud }, acc)).status, 404, 'een nieuwe code maakt de vorige ongeldig');
  assert.equal((await api('/api/member/loonrun/open', { code: 'LOON.0000' }, acc)).status, 404);
  assert.equal((await api('/api/member/loonrun/open', { code })).status, 401, 'niet zonder account');
  assert.equal((await api('/api/member/loonrun/open', { code }, baasLid)).status, 403, 'de manager zelf niet, ook niet met de code');
  assert.equal((await api('/api/member/loonrun/teken', { code }, baasLid)).status, 403);
  const beeld = (await goed('/api/member/loonrun/open', { code }, acc)).run;
  assert.deepEqual([beeld.periode, beeld.als, beeld.stroken.length > 0], ['2026-03', 'accountant', true]);
  assert.deepEqual((await goed('/api/member/loonrun/open', { code }, acc)).run, beeld, 'lezen verandert niets');
  const samen = (await Promise.all([1, 2].map(x => api('/api/member/loonrun/teken', { code, x }, acc)))).map(x => x.status).sort();
  assert.deepEqual(samen, [200, 404], 'twee tegelijk: een tekent');
  assert.equal((await api('/api/member/loonrun/teken', { code }, acc)).status, 404, 'de tweede klik tekent niets');
  assert.equal(await titels('Loonrun getekend'), 1);
  const run = (await goed('/api/office/payroll/run/een', { runId: r }, kantoor)).run;
  const h = run.goedkeuringen[0];
  assert.deepEqual([h.rol, h.namens], ['manager', 'accountant']);
  assert.doesNotMatch(JSON.stringify(run), /Ans|ans-rekening/, 'de codenaam en niet de naam');
  assert.equal(JSON.stringify(run).includes('code_hash'), false, 'de afdruk van de code gaat de deur niet uit');
  const bev = (await goed('/api/office/payroll/run/een', { runId: r }, kantoor)).bevindingen;
  for (const b of bev.filter(x => x.ernst === 'hoog' && x.status === 'open'))
    await goed('/api/office/payroll/run/verklaar', { runId: r, soort: b.soort, staffId: b.staffId, verklaring: 'nagelopen in de toets' }, kantoor);
  await goed('/api/office/payroll/run/keur', { runId: r }, kantoor);
  assert.equal((await goed('/api/office/payroll/run/definitief', { runId: r }, kantoor)).stand, 'definitief', 'de run loopt niet meer vast');
  assert.equal((await facturen()).length, 0, 'een eigen accountant kost bij RTG niets');
});

test('klopt er iets niet, dan stuurt de eigenaar terug; intrekken sluit de code', async () => {
  const r = await open('2026-04');
  const { code } = await goed('/api/supplier/payroll/vervanger', { runId: r, soort: 'eigenaar' }, baas);
  assert.equal((await api('/api/member/loonrun/teken', { code, terug: true }, acc)).status, 400, 'een reden hoort erbij');
  await goed('/api/supplier/payroll/vervanger', { runId: r, intrekken: true }, baas);
  assert.equal((await api('/api/member/loonrun/open', { code }, acc)).status, 404);
  const tweede = (await goed('/api/supplier/payroll/vervanger', { runId: r, soort: 'eigenaar' }, baas)).code;
  await goed('/api/member/loonrun/teken', { code: tweede, terug: true, reden: 'Er mist een dienst.' }, acc);
  assert.equal(await titels('Loonrun teruggestuurd'), 1);
  assert.equal((await goed('/api/office/payroll/run/een', { runId: r }, kantoor)).run.vervallen.reden, 'Er mist een dienst.');
});

test('RTG tekent alleen na akkoord op het getoonde bedrag, op naam, en stuurt een factuur', async () => {
  const r = await open('2026-04'), t = await stand(r);
  assert.deepEqual(t.prijs, { centen: 500, btwCenten: 105, totaalCenten: 605, btwPct: 21 });
  assert.equal((await api('/api/office/payroll/run/namens', { runId: r }, kantoor)).status, 409, 'niet ongevraagd');
  const mis = await api('/api/supplier/payroll/vervanger', { runId: r, soort: 'rtg', akkoordCenten: 500 }, baas);
  assert.deepEqual([mis.status, mis.body.code], [409, 'TARIEF_GEWIJZIGD']);
  await goed('/api/supplier/payroll/vervanger', { runId: r, soort: 'rtg', akkoordCenten: 605 }, baas);
  assert.equal((await goed('/api/supplier/payroll/vervanger', { runId: r, soort: 'rtg', akkoordCenten: 605, x: 1 }, baas)).herhaald, true);
  assert.equal((await facturen()).length, 0, 'vragen kost nog niets');
  const post = await bel(collegaLid, 'Loonrun wacht op uw handtekening');
  assert.equal(post.length, 1, 'het kantoor heeft een bericht dat blijft staan, ook na de tweede klik');
  assert.match(post[0].body, /vraagt RTG om de loonrun van 2026-04 te tekenen/);
  assert.equal((await bel(acc, 'Loonrun wacht op uw handtekening')).length, 0, 'alleen het kantoor');
  assert.equal((await goed('/api/office/payroll/run/lijst', { code: ZAAK }, kantoor)).runs.find(x => x.id === r).vervanger.soort, 'rtg');
  const uit = await goed('/api/office/payroll/run/namens', { runId: r }, kantoor);
  assert.ok(uit.factuur.nummer);
  assert.equal((await api('/api/office/payroll/run/namens', { runId: r, x: 1 }, kantoor)).status, 409);
  const f = await facturen();
  assert.deepEqual([f.length, f[0].totaal, f[0].betaald], [1, 6.05, false]);
  assert.equal(await titels('Loonrun getekend door RTG'), 1);
  assert.equal((await api('/api/office/payroll/run/keur', { runId: r }, kantoor)).status, 403, 'de administrateur is een ander mens');
  await goed('/api/office/payroll/run/keur', { runId: r }, kantoor2);
});

test('een vreemde zaak komt er niet bij', async () => {
  const r = await open('2026-05');
  const vreemd = (await goed('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(s => s.role === 'manager');
  const tok = vreemd && (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: vreemd.id, pin: '1234' })).body.token;
  assert.ok(tok, 'een andere zaak is ingelogd');
  assert.equal((await api('/api/supplier/payroll/vervanger', { runId: r, soort: 'accountant' }, tok)).status, 404);
  assert.equal((await api('/api/member/loonrun/open', { code: r }, acc)).status, 404, 'het runnummer is geen code');
});
