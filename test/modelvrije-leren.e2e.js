/* Echte modelvrije lijstkeuze, bewaren, overhoren, herladen, weigeren en
   herstel na verbindingsverlies. De leden- en gezinsdeur blijven gescheiden. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const {paneel}=require('./lib/foundation-kind-browser');
const pw = laadPlaywright();
test('modelvrij leren: lijsten en projectplan bewaren, openen en veilig opnieuw proberen',
  { skip: geenBrowser(pw), timeout: 90000 }, async () => {
    const srv = await startServer({ env: { RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', RTG_DEMO: '1', SMTP_URL: '' } });
    let browser;
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: {
        'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
      return { status: r.status, body: await r.json() };
    };
    try {
      const g = await api('foundation/gezin/maak', { gezinsnaam: 'Tafelproef', naam: 'Ouder', pin: '1234' });
      assert.equal(g.status, 200);
      const sess = { code: g.body.code, token: g.body.token, profiel: g.body.profiel };
      const ander = await api('foundation/gezin/maak', { gezinsnaam: 'Ander gezin', naam: 'Andere ouder', pin: '5678' });
      const leer = (actie, body = {}, s = sess) => api('rtf/leren/' + actie, { ...s, ...body });
      browser = await pw.chromium.launch(browserOpties(pw));
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      await ctx.addInitScript(s => {
        localStorage.setItem('rtf_sessie', JSON.stringify(s)); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1');
      }, sess);
      const page = await ctx.newPage(), fouten = letOpFouten(page, []);
      const url = srv.base + '/apps/foundation/overhoren.html';
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.locator('#mTafel').fill('2');
      const gemaakt = page.waitForResponse(r => r.url().endsWith('/lijst-ai'));
      await page.locator('#mAi').click();
      const antwoord = await gemaakt, d = await antwoord.json();
      assert.equal(antwoord.status(), 200); assert.equal(d.bron, 'tafelregel-v1');
      assert.equal(d.handmatig, false); assert.equal(d.ai, false);
      await paneel(page,'#lijsten','Jouw lijsten');
      await page.locator('[data-oefen="' + d.id + '"]').click();
      await page.locator('#vOverhoor').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#oTitel').textContent(), 'De tafel van 2');
      assert.match(await page.locator('#oVraag').textContent(), /^(10|[1-9]) x 2$/);
      await page.goto(url, { waitUntil: 'networkidle' });
      await paneel(page,'#lijsten','Jouw lijsten');
      await page.locator('[data-oefen="' + d.id + '"]').waitFor();
      const haal = await leer('lijst-haal', { id: d.id });
      assert.deepEqual(haal.body.lijst.paren.map(p => p.a), ['2','4','6','8','10','12','14','16','18','20']);
      assert.equal((await leer('lijst-haal', { id: d.id }, ander.body)).status, 404);
      assert.equal((await leer('lijst-weg', { id: d.id }, ander.body)).status, 404);
      assert.equal((await api('rtf/leren/lijst-ai', { onderwerp: 'tafel van 2', vast: true })).status, 403);
      const voor = (await leer('lijsten')).body.lijsten.length;
      assert.equal((await leer('lijst-ai', { onderwerp: 'tafel van 21', vast: true })).status, 422);
      assert.equal((await leer('lijsten')).body.lijsten.length, voor);
      await page.goto(url + '#deel-nieuwe-lijst', { waitUntil: 'networkidle' });
      // Een echte verbindingsfout, geen verzonnen succesantwoord.
      const breek = route => route.abort('failed');
      await page.route('**/api/rtf/leren/lijst-ai', breek);
      await page.locator('#mOnderwerp').selectOption('Franse woordjes');
      await page.locator('#mAi').click();
      await page.waitForFunction(() => document.querySelector('#mFout').textContent.length > 0 && !document.querySelector('#mAi').disabled);
      assert.equal(await page.locator('#mOnderwerp').inputValue(), 'Franse woordjes');
      await page.unroute('**/api/rtf/leren/lijst-ai', breek);
      await page.locator('#mAi').click();
      await paneel(page,'#lijsten','Jouw lijsten');
      await page.locator('#lijsten .nm').filter({ hasText: 'Franse woordjes' }).waitFor();
      assert.equal((await leer('lijsten')).body.lijsten.length, voor + 1);
      const lid = await api('login', { tier: 'rtg', pasApp: 'rtg' });
      const ml = await api('member/leren/lijst-ai', { onderwerp: 'tafel van 20', vast: true }, lid.body.token);
      assert.equal(ml.status, 200); assert.equal(ml.body.bron, 'tafelregel-v1');
      const mh = await api('member/leren/lijst-haal', { id: ml.body.id }, lid.body.token);
      assert.equal(mh.body.lijst.paren[9].a, '200');
      assert.equal((await api('member/leren/lijst-ai', { onderwerp: 'Frans hoofdstuk 3', vast: true }, lid.body.token)).status, 422);
      assert.equal((await api('member/leren/lijst-haal', { id: d.id }, lid.body.token)).status, 404);
      assert.equal((await leer('lijst-haal', { id: ml.body.id })).status, 404);
      const mp = await api('member/leren/project-maak', { titel: 'Vrije titel' }, lid.body.token);
      assert.equal(mp.status, 200);
      const mt = await api('member/leren/project-ai', { id: mp.body.id, sjabloon: 'bouwen' }, lid.body.token);
      assert.equal(mt.status, 200); assert.equal(mt.body.erbij, 6); assert.equal(mt.body.handmatig, false);
      assert.equal((await leer('project-ai', { id: mp.body.id, sjabloon: 'verslag' })).status, 404);
      await page.goto(srv.base + '/apps/foundation/projecten.html', { waitUntil: 'networkidle' });
      await page.locator('#nTitel').fill('Mijn eigen onderzoeksdoel');
      const projectAntwoord = page.waitForResponse(r => r.url().endsWith('/project-maak'));
      await page.locator('#nMaak').click();
      const project = await (await projectAntwoord).json();
      await page.locator('#pSjabloon').selectOption('verslag');
      const planAntwoord = page.waitForResponse(r => r.url().endsWith('/project-ai'));
      await page.locator('#pAi').click();
      const plan = await (await planAntwoord).json();
      assert.equal(plan.erbij, 6); assert.equal(plan.ai, false); assert.equal(plan.handmatig, false);
      const planVoor = (await leer('project-staat', { id: project.id })).body.project;
      assert.equal(planVoor.taken.length, 6);
      assert.equal((await leer('project-ai', { id: project.id, sjabloon: 'verslag' })).body.erbij, 0);
      assert.equal((await leer('project-ai', { id: project.id, sjabloon: 'onbekend' })).status, 422);
      assert.equal((await leer('project-ai', { id: project.id, sjabloon: 'bouwen' }, ander.body)).status, 404);
      await page.reload({ waitUntil: 'networkidle' });
      await paneel(page,'#projecten','Jullie projecten');
      await page.locator('[data-open="' + project.id + '"]').click();
      await page.locator('#pTaken').getByText('Maak een hoofdstukindeling (inleiding, drie vragen, slot)', { exact: true }).waitFor();
      assert.deepEqual((await leer('project-staat', { id: project.id })).body.project.taken, planVoor.taken);
      assert.deepEqual(fouten, []);
      await ctx.close();
    } finally { if (browser) await browser.close(); await stop(srv.child); }
  });
