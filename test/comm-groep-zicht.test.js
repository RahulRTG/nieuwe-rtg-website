/* ============================================================================
   BLOKKEREN IN EEN GROEP, EN LEZEN IN JE EIGEN TAAL (communicatie-app).

   Besluit van de eigenaar, 22 december 2026:
     - in een groep VERBERGT een blokkade en weigert ze niet: wie jij blokkeert
       lees je niet meer (en hij jou niet), de rest van de groep leest alles en
       niemand wordt het zwijgen opgelegd;
     - /api/comm/gesprek vertaalt berichten van de ander naar de vaste taal van
       het lid, net als de vriendenchat; zonder gekozen taal gaat er geen tekst
       naar de vertaler.

   MUTATIE GEZIEN ZAKKEN: in server/kern/comm/tonen.js het filter in
   `zichtbaar` uitgezet; de groepstoets zakte.

   Draai los: node --test test/comm-groep-zicht.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-commgroep-'));
let srv, B, a, b, c, gid;
async function api(pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(B + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
let n = 0;
async function registreer() {
  const u = Date.now().toString(36) + (n++);
  const r = await api('/api/auth/register', { name: 'Poort Lid', email: 'poort' + u + '@x.nl',
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 160));
  const con = await api('/api/member/connections', {}, r.body.token);
  return { token: r.body.token, key: con.body.me };
}


test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_EXTERNE_AI_UIT: '1' } });
  B = srv.base;
  a = await registreer(); b = await registreer(); c = await registreer();
  for (const x of [b, c]) {
    assert.equal((await api('/api/member/connect', { key: x.key }, a.token)).status, 200);
    assert.equal((await api('/api/member/connect/respond', { key: a.key, action: 'accept' }, x.token)).status, 200);
  }
  const g = await api('/api/comm/begin', { met: [b.key, c.key] }, a.token);
  assert.equal(g.status, 200, JSON.stringify(g.body).slice(0, 160));
  gid = g.body.gesprek.id;
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

const teksten = async (wie) => {
  const r = await api('/api/comm/gesprek', { id: gid }, wie.token);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 160));
  return r.body.gesprek.berichten.map((m) => m.tekst);
};

test('in een groep verbergt een blokkade, en legt ze niemand het zwijgen op', async () => {
  assert.equal((await api('/api/comm/stuur', { id: gid, tekst: 'van c, voor de blokkade' }, c.token)).status, 200);
  assert.ok((await teksten(b)).includes('van c, voor de blokkade'));

  assert.equal((await api('/api/member/block', { key: c.key }, b.token)).status, 200);

  /* c schrijft gewoon door: de groep is niet van b */
  assert.equal((await api('/api/comm/stuur', { id: gid, tekst: 'van c, na de blokkade' }, c.token)).status, 200);
  assert.equal((await api('/api/comm/stuur', { id: gid, tekst: 'van b, na de blokkade' }, b.token)).status, 200);
  assert.equal((await api('/api/comm/stuur', { id: gid, tekst: 'van a' }, a.token)).status, 200);

  const vanB = await teksten(b), vanC = await teksten(c), vanA = await teksten(a);
  assert.deepEqual(vanB, ['van b, na de blokkade', 'van a'], 'b leest c niet meer, ook het oude bericht niet');
  assert.ok(!vanC.includes('van b, na de blokkade') && vanC.includes('van c, na de blokkade') && vanC.includes('van a'));
  assert.equal(vanA.length, 4, 'wie niemand blokkeert leest alles');

  /* ook de voorvertoning in de inbox lekt het verborgen bericht niet */
  assert.equal((await api('/api/comm/stuur', { id: gid, tekst: 'laatste van c' }, c.token)).status, 200);
  const inbox = await api('/api/comm/inbox', {}, b.token);
  const rij = inbox.body.gesprekken.find((x) => x.id === gid);
  assert.equal(rij.laatste, 'van a');
});

test('de vertaalstap: alleen met een gekozen taal, alleen van de ander, alleen tussen leden', async () => {
  const vertaler = require('../server/translate');
  const echt = vertaler.translate; const gezien = [];
  vertaler.translate = async (tekst, naar) => { gezien.push(tekst); return { text: '[' + naar + '] ' + tekst, translated: true, from: 'nl' }; };
  try {
    const kern = { db: { data: { memberTaal: { K1: 'en' } } } };
    const inTaal = require('../server/routes/member/comm-taal')(kern);
    const g = { soort: 'personal', berichten: [
      { id: 1, vanMij: true, tekst: 'van mij' }, { id: 2, vanMij: false, tekst: 'van jou' }, { id: 3, vanMij: false, tekst: null }] };
    const uit = await inTaal('K1', g);
    assert.equal(uit.berichten[0].tekst, 'van mij');
    assert.equal(uit.berichten[1].tekst, '[en] van jou');
    assert.equal(uit.berichten[1].vertaaldUit, 'nl');
    assert.deepEqual(gezien, ['van jou']);
    assert.equal(await inTaal('K2', g), g, 'zonder gekozen taal gaat er niets naar de vertaler');
    const rit = { soort: 'rit', berichten: [{ id: 1, vanMij: false, tekst: 'x' }] };
    assert.equal(await inTaal('K1', rit), rit);
    assert.deepEqual(gezien, ['van jou']);
    vertaler.translate = async () => { throw new Error('stuk'); };
    assert.equal((await inTaal('K1', g)).berichten[1].tekst, 'van jou', 'een mislukte vertaling laat de brontekst staan');
  } finally { vertaler.translate = echt; }
});

test('zoeken telt verborgen groepsberichten niet mee en bewaart de overige lezers', async () => {
  const tekst = 'Groepsgeheim afspraak op 2030-01-02 om 14:00.';
  assert.equal((await api('/api/comm/stuur', { id: gid, tekst }, c.token)).status, 200);
  const verborgen = await api('/api/comm/zoek', { vraag: 'Groepsgeheim' }, b.token);
  assert.equal(verborgen.status, 200);
  assert.equal(verborgen.body.totaal, 0);
  assert.deepEqual(verborgen.body.treffers, []);
  const zichtbaar = await api('/api/comm/zoek', { vraag: 'Groepsgeheim' }, a.token);
  assert.equal(zichtbaar.body.totaal, 1);
});

for (const taak of ['samenvat', 'concept', 'afspraken']) {
  test('Rahul leest dezelfde groepsgrens bij ' + taak, async () => {
    // Elke proef heeft een eigen bericht en hangt niet af van een eerdere uitslag.
    assert.equal((await api('/api/comm/stuur', { id: gid,
      tekst: 'Groepsgeheim afspraak op 2030-01-02 om 14:00.' }, c.token)).status, 200);
    const r = await api('/api/comm/ai', { id: gid, taak }, b.token);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(!JSON.stringify(r.body).includes('Groepsgeheim'), JSON.stringify(r.body));
    const eigen = await api('/api/comm/ai', { id: gid, taak }, c.token);
    assert.equal(eigen.status, 200);
    assert.ok(JSON.stringify(eigen.body).includes('Groepsgeheim'), 'de afzender houdt zijn eigen tekst');
  });
}
