/* DE BRUG TUSSEN EEN ONDERNEMING EN EEN WERKRUIMTE, langs de echte deuren.

   Op 22 december 2026 liet een proef met twee losse accounts zien dat een code
   volstond: lid B zette de werkruimtecode van organisatie A in
   `/api/onderneming/werkruimte`, kreeg de koppeling, en las daarna via
   `/api/onderneming/contracten` de titel en de wederpartij van A's contracten.
   De eigendomscontrole van de routes bewaakt de ONDERNEMING; de werkruimte aan
   de andere kant bewaakte niemand. test/onderneming-contracten.test.js legt de
   regel in de kern vast; deze toets loopt dezelfde weg als de proef, met een
   echte server, echte accounts en de echte Werk OS-routes.

   VIER BEWERINGEN:
   1. Een vreemde kan de werkruimte van een ander niet koppelen en leest niets.
   2. De weigering is geen orakel: een bestaande code van een ander en een code
      die niet bestaat geven hetzelfde antwoord.
   3. De rechtmatige weg werkt: wie in de werkruimte een gekoppeld lid is met de
      rol jurist of directie, koppelt en leest zijn eigen contracten.
   4. Het recht is van nu: gaat de rol weg, dan leest dezelfde koppeling niets
      meer, en er gaat niets uit de werkruimte mee in de weigering.

   Draai los: node --test test/onderneming-werkruimtebrug.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer } = require('./helper');

const TITEL = 'GEHEIM-CONTRACT-ZETA', WEDERPARTIJ = 'Vertrouwelijke Wederpartij NV';
const lekt = (x) => JSON.stringify(x).includes(TITEL) || JSON.stringify(x).includes(WEDERPARTIJ);
const dag = (v) => new Date(Date.now() + v * 86400000).toISOString().slice(0, 10);

test('de werkruimte van een ander is via de onderneming niet te koppelen en niet te lezen', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkruimtebrug-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const post = async (pad, body, token) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = await fetch(base + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  let n = 0;
  const account = async (naam) => {
    const t = Date.now() + (++n);
    const r = await post('/api/auth/register', { name: naam, email: 'brug' + t + '@e.test', phone: '06' + String(t).slice(-8),
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
    assert.ok(r.body.token, 'registratie: ' + JSON.stringify(r.body).slice(0, 200));
    const o = await post('/api/onderneming/nieuw', { naam: naam + ' BV' }, r.body.token);
    assert.equal(o.status, 200, JSON.stringify(o.body).slice(0, 200));
    return { token: r.body.token, id: o.body.onderneming.id };
  };
  try {
    /* Organisatie A: een werkruimte met een juriste en een contract. */
    const w = (await post('/api/bedrijf/werkruimte/maak', { naam: 'Geheim BV', land: 'NL' })).body;
    const W = w.werkruimte, BEHEER = w.beheerToken;
    assert.ok(W && BEHEER, JSON.stringify(w).slice(0, 200));
    const julia = (await post('/api/bedrijf/lid/aanmeld', { werkruimte: W, naam: 'Julia' })).body;
    await post('/api/bedrijf/lid/besluit', { werkruimte: W, beheerToken: BEHEER, lidId: julia.lidId, akkoord: true });
    const rol = (rollen) => post('/api/bedrijf/lid/rollen', { werkruimte: W, beheerToken: BEHEER, lidId: julia.lidId, rollen,
      reden: 'toets van de werkruimtebrug' });
    assert.equal((await rol(['jurist'])).status, 200);
    const contract = await post('/api/bedrijf/contract/zet', { werkruimte: W, lidToken: julia.lidToken, titel: TITEL,
      wederpartij: WEDERPARTIJ, soort: 'leverancier', eindigt: dag(100), opzegtermijnDagen: 90, stilzwijgend: true, waarde: 24000 });
    assert.equal(contract.status, 200, JSON.stringify(contract.body).slice(0, 200));

    /* 1 en 2. De vreemde: een eigen account, een eigen onderneming, en de code van A. */
    const vreemde = await account('Vreemde');
    const koppelVreemd = await post('/api/onderneming/werkruimte', { id: vreemde.id, code: W }, vreemde.token);
    const koppelNergens = await post('/api/onderneming/werkruimte', { id: vreemde.id, code: 'WZZZZZ' }, vreemde.token);
    assert.equal(koppelVreemd.status, 404, 'de werkruimte van een ander hoort niet te koppelen: ' + JSON.stringify(koppelVreemd.body));
    assert.deepEqual(koppelVreemd, koppelNergens, 'bestaat-niet en niet-van-u moeten hetzelfde antwoord geven');
    const leesVreemd = await post('/api/onderneming/contracten', { id: vreemde.id }, vreemde.token);
    assert.equal(leesVreemd.status, 200);
    assert.equal(leesVreemd.body.contracten.stand, 'geen-werkruimte', 'er is niets gekoppeld');
    assert.equal(lekt(leesVreemd.body), false, 'de vreemde leest niets van A');
    const dagbeeld = await post('/api/onderneming/dagbeeld', { id: vreemde.id }, vreemde.token);
    assert.equal(lekt(dagbeeld.body), false, 'ook het dagbeeld draagt niets van A');

    /* 3. De rechtmatige weg: Julia koppelt haar RTG-account aan haar lidmaatschap. */
    const eigen = await account('Julia');
    const voorKoppelen = await post('/api/onderneming/werkruimte', { id: eigen.id, code: W }, eigen.token);
    assert.deepEqual(voorKoppelen, koppelNergens, 'zolang het account niet aan het lid hangt, is ook zij een vreemde');
    const lidKoppel = await post('/api/bedrijf/lid/koppel', { werkruimte: W, lidToken: julia.lidToken }, eigen.token);
    assert.equal(lidKoppel.status, 200, JSON.stringify(lidKoppel.body).slice(0, 200));
    const koppelEigen = await post('/api/onderneming/werkruimte', { id: eigen.id, code: W }, eigen.token);
    assert.equal(koppelEigen.status, 200, JSON.stringify(koppelEigen.body));
    assert.equal(koppelEigen.body.werkruimte, W);
    const leesEigen = await post('/api/onderneming/contracten', { id: eigen.id }, eigen.token);
    assert.equal(leesEigen.body.contracten.stand, 'gekoppeld');
    assert.equal(lekt(leesEigen.body), true, 'de juriste leest haar eigen contracten');
    assert.equal(leesEigen.body.contracten.contracten[0].titel, TITEL);

    /* De vreemde krijgt nog steeds niets, ook nu er een rechtmatige koppeling bestaat. */
    assert.deepEqual(await post('/api/onderneming/werkruimte', { id: vreemde.id, code: W }, vreemde.token), koppelNergens);

    /* 4. Het recht is van nu. De rol gaat weg; de koppeling blijft als aantekening staan. */
    assert.equal((await rol(['medewerker'])).status, 200);
    const naIntrekken = await post('/api/onderneming/contracten', { id: eigen.id }, eigen.token);
    assert.equal(naIntrekken.status, 200);
    assert.equal(naIntrekken.body.contracten.stand, 'geen-toegang');
    assert.equal(naIntrekken.body.contracten.aantal, null);
    assert.equal(lekt(naIntrekken.body), false, 'zonder het recht gaat er niets uit de werkruimte mee');
    assert.equal(lekt((await post('/api/onderneming/dagbeeld', { id: eigen.id }, eigen.token)).body), false);
    /* En terug: met de rol terug leest dezelfde koppeling weer. */
    assert.equal((await rol(['directie'])).status, 200);
    assert.equal((await post('/api/onderneming/contracten', { id: eigen.id }, eigen.token)).body.contracten.stand, 'gekoppeld');
  } finally {
    try { child.kill('SIGKILL'); } catch (e) {}
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
