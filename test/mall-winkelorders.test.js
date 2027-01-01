/* DE HELE LUS VAN EEN MALL-BESTELLING (kern/mall/winkelorders.js): van plaatsen tot
   afronden, met de terugweg, de dubbele tik en het einde als niemand reageert.
   Alles langs de echte routes; het verloop door de server met een latere klok te
   herstarten op dezelfde datamap. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-winkelorders-'));
const env = { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-WO-1' };
let srv, lid, ander, boer, office;
const api = async (pad, body, token) => {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const meldingen = async token => ((await api('/api/privacy/export', {}, token)).body.notifications || []).map(n => n.body);
const mijn = async token => (await api('/api/mall/bestellingen', {}, token)).body.bestellingen;
const product = async () => (await api('/api/mall/land', { code: 'CANFERRER' }, lid)).body.producten.sort((a, b) => b.voorraad - a.voorraad)[0];
const boerwerk = async () => (await api('/api/supplier/boerderij/bestellingen', {}, boer)).body;

async function inloggen() {
  const maak = async (naam, tel) => {
    const login = { login: naam + '@example.test', password: 'geheim12345', pasApp: 'rtg' };
    let t = (await api('/api/auth/login', login)).body.token;
    if (!t) { t = (await api('/api/auth/register', { name: 'Echte ' + naam, email: login.login, phone: tel, password: login.password, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).body.token; maakBetaaldRtgTestaccount(TMP, login.login); }
    return t;
  };
  lid = await maak('koper', '0612345611'); ander = await maak('buur', '0612345612');
  office = (await api('/api/office/login', { code: 'KANTOOR-WO-1' })).body.token;
  const wie = ((await api('/api/supplier/roster', { code: 'CANFERRER' })).body.staff || []).find(x => x.role === 'manager');
  boer = (await api('/api/supplier/login', { code: 'CANFERRER', staffId: wie.id, pin: '1234' })).body.token;
}
test.before(async () => { srv = await startServer({ env }); await inloggen(); assert.ok(lid && ander && office && boer, JSON.stringify({ lid: !!lid, ander: !!ander, office: !!office, boer: !!boer }));
  const r = await api('/api/supplier/boerderij/product', { naam: 'Olijfolie', eenheid: 'fles', voorraad: 10, prijs: 12 }, boer); assert.equal(r.status, 200, r.body.error); });
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('boerderij: plaatsen, aannemen, klaarzetten en afronden; de koper ziet en hoort elke stap', async () => {
  const p = await product(), body = { code: 'CANFERRER', productId: p.id, aantal: 2, totaal: 24, note: 'Graag vrijdag', sleutel: 'tik-1', naam: 'Echte koper', email: 'koper@example.test' };
  const [a, b] = await Promise.all([api('/api/mall/land-bestel', body, lid), api('/api/mall/land-bestel', body, lid)]);
  assert.equal(a.status, 200, a.body.error); assert.equal(b.status, 200);
  assert.equal(a.body.bestelling.id, b.body.bestelling.id, 'een dubbele tik is dezelfde bestelling');
  assert.equal((await product()).voorraad, p.voorraad - 2, 'en neemt de voorraad een keer');

  const open = (await boerwerk()).open;
  assert.equal(open.length, 1);
  assert.deepEqual(open[0].acties, ['aanvaard', 'weiger']);
  assert.doesNotMatch(JSON.stringify(open), /Echte|example\.test|user-/, 'geen naam, e-mail of lidsleutel bij de boer');
  assert.doesNotMatch(JSON.stringify(await mijn(lid)), /Echte|example\.test/);

  const id = open[0].id, stap = (actie, reden) => api('/api/supplier/boerderij/bestelling', { id, actie, reden }, boer);
  assert.equal((await stap('afrond')).status, 409, 'afronden kan niet overslaan');
  for (const [actie, status] of [['aanvaard', 'aanvaard'], ['klaar', 'klaar'], ['afrond', 'afgerond']]) {
    assert.equal((await stap(actie)).status, 200);
    assert.equal((await stap(actie)).status, 200, 'dezelfde stap nog eens is geen fout en geen tweede stap');
    const r = (await mijn(lid)).find(x => x.id === id);
    assert.equal(r.status, status); assert.equal(r.betaald, true, 'vooraf betaald via RTG Pay (besluit 30 december 2026)');
  }
  assert.equal((await mijn(lid)).find(x => x.id === id).stand, 'klaar');
  assert.equal((await mijn(lid)).find(x => x.id === id).bedrag, 24, 'twee flessen van twaalf euro');
  const post = await meldingen(lid);
  for (const woord of [/is aangenomen/, /staat klaar/, /is afgerond/]) assert.equal(post.filter(t => woord.test(t)).length, 1, String(woord) + ' precies een keer');
  assert.equal((await api('/api/mall/bestelling/annuleer', { id }, lid)).status, 409);
});

test('de terugweg: annuleren en weigeren geven de voorraad een keer terug', async () => {
  const p = await product(), plaats = sleutel => api('/api/mall/land-bestel', { code: 'CANFERRER', productId: p.id, aantal: 1, totaal: 12, sleutel }, lid);
  const id = (await plaats('t2')).body.bestelling.id;
  assert.equal((await api('/api/mall/bestelling/annuleer', { id }, ander)).status, 404, 'niet van een ander');
  await api('/api/supplier/boerderij/bestelling', { id, actie: 'aanvaard' }, boer);
  await Promise.all([1, 2].map(() => api('/api/mall/bestelling/annuleer', { id }, lid)));
  assert.equal((await product()).voorraad, p.voorraad);
  assert.equal((await mijn(lid)).find(x => x.id === id).stand, 'afgezegd');

  const id2 = (await plaats('t3')).body.bestelling.id;
  assert.equal((await api('/api/supplier/boerderij/bestelling', { id: id2, actie: 'weiger' }, boer)).status, 400, 'weigeren vraagt een reden');
  assert.equal((await api('/api/supplier/boerderij/bestelling', { id: id2, actie: 'weiger', reden: 'De oogst viel tegen' }, boer)).status, 200);
  assert.equal((await product()).voorraad, p.voorraad);
  assert.equal((await mijn(lid)).find(x => x.id === id2).reden, 'De oogst viel tegen');
  assert.ok((await meldingen(lid)).some(t => /gaat niet door: De oogst viel tegen\. .*12,00 staat weer op uw RTG Pay/.test(t)));
  const id3 = (await plaats('t4')).body.bestelling.id;
  await api('/api/supplier/boerderij/bestelling', { id: id3, actie: 'aanvaard' }, boer);
  await api('/api/supplier/boerderij/bestelling', { id: id3, actie: 'klaar' }, boer);
  assert.equal((await api('/api/mall/bestelling/annuleer', { id: id3 }, lid)).status, 409, 'wat klaarstaat annuleert de koper niet meer');
});

test('eigen merk: het kantoor handelt af, de boer ziet het niet', async () => {
  const pda = { slug: 'rtg-pda', aantal: 1, sleutel: 'e1' }, totaal = (await api('/api/mall/bestel', pda, lid)).body.totaal;
  const id = (await api('/api/mall/bestel', { ...pda, totaal }, lid)).body.bestelling.id;
  assert.equal((await api('/api/office/mall/bestellingen', {}, lid)).status, 401);
  const k = await api('/api/office/mall/bestellingen', {}, office);
  assert.equal(k.status, 200, k.body.error);
  assert.deepEqual(k.body.open.map(o => o.id), [id]);
  assert.ok(Array.isArray(k.body.onbeantwoord));
  assert.equal((await api('/api/supplier/boerderij/bestelling', { id, actie: 'aanvaard' }, boer)).status, 404);
  for (const actie of ['aanvaard', 'klaar', 'afrond']) assert.equal((await api('/api/office/mall/bestelling', { id, actie }, office)).status, 200);
  assert.equal((await mijn(lid)).find(x => x.id === id).status, 'afgerond');
});

test('gegevensuitvoer en account wissen nemen de bestelling mee', async () => {
  const p = await product();
  const id = (await api('/api/mall/land-bestel', { code: 'CANFERRER', productId: p.id, aantal: 1, totaal: 12, note: 'Bij de buren afgeven', sleutel: 'w1' }, ander)).body.bestelling.id;
  assert.ok((await api('/api/privacy/export', {}, ander)).body.mallBestellingen.some(o => o.id === id));
  const weg = await api('/api/privacy/delete', { password: 'geheim12345', wachtwoord: 'geheim12345', bevestig: 'VERWIJDER', confirm: true, geldGezien: true }, ander);
  assert.equal(weg.status, 200, JSON.stringify(weg.body));
  const rij = (await boerwerk()).open.find(o => o.id === id);
  assert.ok(rij, 'de zaak houdt haar boek'); assert.equal(rij.note, ''); assert.match(rij.codenaam, /verwijderd/);
});

test('niemand reageert: na twee weken vervalt de bestelling, komt de voorraad vrij en hoort de koper het', async () => {
  const p = await product();
  const id = (await api('/api/mall/land-bestel', { code: 'CANFERRER', productId: p.id, aantal: 1, totaal: 12, sleutel: 'v1' }, lid)).body.bestelling.id;
  await stop(srv.child);
  srv = await startServer({ env: { ...env, RTG_KLOK: '+15d' } }); await inloggen();
  const r = (await mijn(lid)).find(x => x.id === id);
  assert.equal(r.status, 'vervallen'); assert.equal(r.stand, 'afgezegd');
  assert.equal((await product()).voorraad, p.voorraad);
  assert.equal((await meldingen(lid)).filter(t => /reageerde niet op uw bestelling/.test(t)).length, 1);
  assert.equal((await api('/api/supplier/boerderij/bestelling', { id, actie: 'aanvaard' }, boer)).status, 409);
});
