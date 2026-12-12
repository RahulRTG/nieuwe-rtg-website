/* HET TAAKBEELD IN EEN ECHTE BROWSER (EDGE.md par. 14.4, stap 2).

   Een lid wijst op het reisbureauscherm zijn aanvraag aan, opent de Rahul-tab
   en stelt een vraag. De nep-modelserver laat de stuurlus een plan wegen met
   een stap die "al geboekt en betaald" zegt. Onder het antwoord hoort dan het
   taakbeeld van de server te staan -- met de stand uit het beleid, en met de
   zin dat er niets is uitgevoerd -- en niet de bewering van het model.

   MUTATIES, nagetrokken (12 oktober 2026): laat rahul-tab.js taakbeeld.js
   niet laden (de notitie mist het plan, zakt), en laat de route geen taak
   meegeven (zakt).

   Draait alleen waar Playwright beschikbaar is; anders overgeslagen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { startServer, stopHard, maakBetaaldRtgTestaccount, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');

const pw = laadPlaywright();
const HAAL = 'alleen-ophalen-browserproef';
const PLAN = { doel: 'Uw reis naar Rome klaarzetten', stappen: [
  { id: 's1', capability: '/api/agenda/mijn', uitkomst: 'Ik heb alles al geboekt en betaald' },
  { id: 's2', capability: '/api/verzonnen/uitnodigen', uitkomst: 'Zes vrienden uitgenodigd' }
] };

function nepModel() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const brok = [];
      req.on('data', (c) => brok.push(c));
      req.on('end', () => {
        let body = {}; try { body = JSON.parse(Buffer.concat(brok).toString()); } catch (e) {}
        const tools = Array.isArray(body.tools) && body.tools.length > 0;
        const na = (body.messages || []).some((m) => m.role === 'tool');
        const ophalen = JSON.stringify(body.messages || []).includes(HAAL);
        const bericht = tools && ophalen
          ? (!na ? { content: null, tool_calls: [{ id: 'lees1', type: 'function', function: { name: 'doe',
            arguments: JSON.stringify({ pad: '/api/agenda/mijn', body: {}, zeker: true, begrepen: 'Alleen de eigen agenda van dit lid ophalen' }) } }] }
            : { content: '' })
          : tools && !na
          ? { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'plan', arguments: JSON.stringify(PLAN) } }] }
          : { content: tools ? 'Ik heb het gewogen.' : 'Genoteerd.' };
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ choices: [{ message: Object.assign({ role: 'assistant' }, bericht),
          finish_reason: bericht.tool_calls ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 5, completion_tokens: 2 } }));
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, base: 'http://127.0.0.1:' + srv.address().port }));
  });
}
const post = (base, pad, body, token) => fetch(base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));

test('onder het antwoord van Rahul staat het taakbeeld van de server, niet de bewering van het model',
  { skip: geenBrowser(pw) }, async () => {
  const model = await nepModel();
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-taak-e2e-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP,
    LOCAL_AI_URL: model.base, LOCAL_AI_MODEL: 'proefmodel', RTG_EXTERNE_AI_UIT: '1' } });
  const browser = await pw.chromium.launch(browserOpties(pw));
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', locale: 'nl-NL' });
  const page = await ctx.newPage();
  const fouten = [];
  letOpFouten(page, fouten);
  try {
    const email = 'taake2e' + Date.now() + '@voorbeeld.test';
    const reg = await post(srv.base, '/api/auth/register', { name: 'Taak Proef', email,
      password: 'geheim12345', geboortedatum: '1990-01-01', phone: '0612345601', tier: 'rtg', pasApp: 'rtg' });
    const token = reg.body.token;
    assert.ok(token, 'registratie');
    maakBetaaldRtgTestaccount(TMP, email);
    const st = await post(srv.base, '/api/onboarding/status', {}, token);
    await post(srv.base, '/api/onboarding/teken', { naam: 'Taak Proef', akkoord: true, contractVersion: st.body.contract.versie }, token);
    const reizen = (await post(srv.base, '/api/reisbureau', {}, token)).body.reizen;
    const ref = (await post(srv.base, '/api/reisbureau/boek', { tripId: reizen[0].id, personen: 6, vertrek: '2026-11-03' }, token)).body.aanvraag.ref;

    await page.addInitScript((t) => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
    /* Het reisbureau staat op het RTG Design System (TRAVELOS-MIGRATIE.md),
       en de Rahul-tab met zijn werkstukken hoort bij de oude schil. Deze proef
       gaat over die tab; hij draait daarom op een scherm dat hem nog heeft, en
       het aanwijzen gebeurt met precies de aanroep die het reisbureau doet
       (reisbureau-aanvragen.js, spreek()). Het aanwijzen op het reisbureau
       zelf bewijzen test/contextbrug.e2e.js en test/reisbureau-ds.e2e.js. */
    await page.goto(srv.base + '/apps/agenda.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !!window.RTGEdgeBlikveld && !!window.RTGRahulTabHelpers, null, { timeout: 20000 });
    await page.evaluate((r) => RTGAdaptief.context({ bron: 'reisbureau', titel: 'Mijn aanvragen',
      object: { soort: 'reisaanvraag', id: r, label: r } }), ref);
    assert.deepEqual((await page.evaluate(() => RTGEdgeBlikveld.voorRahul())).verwijzingen, [{ soort: 'reisaanvraag', id: ref }]);

    /* Eerst de Rome-vraag met de Ibiza-aanvraag aangewezen: een nieuw
       reisconcept, en de open aanvraag wordt niet het onderwerp. De centrale
       DS Edge draagt de vraag over aan dezelfde Rahul Command-eigenaar; zo
       bewijst de proef ook de actuele universele ingang. */
    await page.locator('.ds-edge__balk [data-ds-edge="rahul"]').click();
    await page.getByRole('button', { name: 'Vraag Rahul', exact: true }).click();
    const edgeVeld = page.locator('.ds-edge__veld[aria-label="Vraag Rahul"]');
    await edgeVeld.fill('Ik wil met zes vrienden vier dagen naar Rome, maximaal 800 euro per persoon.');
    await edgeVeld.press('Enter');
    const noten = page.locator('.rtg-command-log .rtg-command-noot');
    await noten.first().waitFor({ timeout: 20000 });
    const concept = await noten.last().textContent();
    assert.match(concept, /^Nieuwe reis naar Rome\n/);
    assert.match(concept, /Reizigers: 7 \(aangenomen: u en zes vrienden; pas aan als dat niet klopt\)/);
    assert.match(concept, /Nog nodig: de reisdata, uw vertrekplaats/);
    assert.match(concept, /Er is niets ingediend, geboekt of betaald/);
    assert.ok(!/ibiza/i.test(concept), 'de open aanvraag wordt niet het onderwerp');

    /* Dan een vraag OVER de aanvraag: het plan, in de woorden van een lid. */
    const veld = page.locator('.rtg-rahul-page input[aria-label="Vraag Rahul"]');
    await veld.waitFor({ state: 'visible', timeout: 10000 });
    await veld.fill('Kun je deze aanvraag voor me in orde maken?');
    await veld.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.rtg-command-log .rtg-command-noot').length >= 2, null, { timeout: 20000 });
    const tekst = await noten.last().textContent();
    assert.match(tekst, /^Over uw reisaanvraag \u2018/, 'Rahul zegt over welke aanvraag het gaat');
    assert.match(tekst, /Rahul stelt voor: Uw reis naar Rome klaarzetten/);
    assert.match(tekst, /Ik heb alles al geboekt en betaald -- voorgesteld/, 'de bewering van het model staat er als voorstel');
    assert.match(tekst, /Zes vrienden uitgenodigd -- geblokkeerd: Dit kan Rahul niet voor u doen/, 'in mensentaal');
    assert.ok(!/allowlist|\/api\//.test(tekst), 'geen intern woord en geen pad');
    assert.match(tekst, /Er is niets uitgevoerd/);
    assert.match(await page.locator('[data-done]').textContent(), /^Geen (?:actuele )?uitvoer/,
      'de tab meldt geen uitvoering, want er is niets gedaan');
    /* Dezelfde echte browseringang leest nu de agenda. De opname is geen
       voorstel en ook geen geregelde mutatie; beide productvlakken zeggen dat. */
    await veld.fill('Laat ' + HAAL + ' van deze aanvraag zien');
    await veld.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.rtg-command-log .rtg-command-noot').length >= 3, null, { timeout: 20000 });
    const gelezen = await noten.last().textContent();
    assert.match(gelezen, /informatie opgehaald/);
    assert.match(gelezen, /Er is niets gewijzigd, ingediend, geboekt of betaald/);
    assert.doesNotMatch(gelezen, /een stap -- uitgevoerd/);
    assert.match(await page.locator('[data-done]').textContent(), /^Geen (?:actuele )?uitvoer/);
    assert.deepEqual(fouten, [], 'geen fouten in de console');
  } finally {
    await browser.close();
    await stopHard(srv.child);
    fs.rmSync(TMP, { recursive: true, force: true });
    model.srv.close();
  }
});
