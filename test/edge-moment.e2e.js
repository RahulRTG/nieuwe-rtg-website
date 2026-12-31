'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const { edgeKeuze, sluitEdge } = require('./edge-weergave-helper');
const pw = laadPlaywright(), skip = geenBrowser(pw); let srv, browser;
test.before(async () => { if (skip) return; srv = await startServer({ env: { RTG_AI_UIT: '1' } }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv); });
async function post(path, body, token) {
 const r = await fetch(srv.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
 const data = await r.json(); assert.ok(r.ok, JSON.stringify(data)); return data;
}
for (const theme of ['licht', 'donker', 'bordeaux']) test('Edge moment: echte taakstatus, rust en herstel · ' + theme, { skip, timeout: 90000 }, async () => {
 const reg = await post('/api/auth/register', { name: 'Edge moment', email: 'moment-' + theme + Date.now() + '@e.test', phone: '0612345678', password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' });
 await post('/api/notities/bewaar', { soort: 'lijst', titel: 'Voor vertrek', items: [{ t: 'Reisdocumenten controleren', af: false }] }, reg.token);
 const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
 await ctx.addInitScript(({token,theme}) => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg.ds.weergave', theme); localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_lang', 'nl'); }, { token: reg.token, theme });
 const p = await ctx.newPage(); p.setDefaultTimeout(15000); const errors = letOpFouten(p, []);
 const dir = process.env.EDGE_MOMENT_BEELDEN;
 async function beeld(name) { if (dir) { fs.mkdirSync(dir, { recursive: true }); await p.screenshot({path: dir + '/' + theme + '-' + name + '.png'}); } }
 async function widgets() { await p.getByRole('button', {name:'Open Edge',exact:true}).click(); await edgeKeuze(p, 'Edge stand', 'werkruimte'); await p.getByRole('button', {name:'Toon Widgets',exact:true}).click(); }
 try {
  await p.goto(srv.base + '/apps/agenda.html'); await p.locator('.ds-edge__ontvouw').waitFor(); await p.evaluate(() => document.fonts.ready); await beeld('rust');
  assert.equal(await p.locator('.ds-edge__moment').isVisible(), false);
  await widgets();
  const task = p.locator('.ds-edgewerk__widgets').getByRole('checkbox', {name:'Reisdocumenten controleren'});
  // Een echte serverbevestiging blijft standaard stil.
  await task.click(); await p.waitForFunction(() => document.querySelector('.ds-edgewerk__activiteit li[data-state="completed"]'));
  assert.equal(await task.evaluate(e => e === document.activeElement), true, 'taakverversing behoudt toetsenbordfocus');
  await sluitEdge(p); assert.equal(await p.locator('.ds-edge__moment').isVisible(), false);
  await widgets();
  await p.route('**/api/notities/vink', r => r.fulfill({ status:503, contentType:'application/json', body:'{"ok":false,"error":"test-uitval"}' }));
  await task.click(); await p.waitForFunction(() => document.querySelector('.ds-edgewerk__activiteit li[data-state="unknown"]'));
  await sluitEdge(p); await p.locator('.ds-edge__momentbericht').waitFor();
  assert.equal(await p.locator('.ds-edge__momentbericht').innerText(), 'Uitkomst nog onbekend');
  for (const width of [320,390,1440]) {
   await p.setViewportSize({width,height:844});
   assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
   const b = await p.locator('.ds-edge__ingang').boundingBox(); assert.ok(b.x >= 0 && b.x+b.width <= width+1 && b.y+b.height <= 844);
   assert.ok((await p.locator('.ds-edge__momentdicht').boundingBox()).height >= 44);
   const mark = await p.locator('.ds-edge__ontvouw').evaluate(e => {
    const img=e.querySelector('img'); return {opacity:getComputedStyle(e).opacity,display:getComputedStyle(e).display,width:img && img.getBoundingClientRect().width,complete:img && img.complete,naturalWidth:img && img.naturalWidth,src:img && img.currentSrc};
   });
   assert.equal(await p.locator('.ds-edge__ontvouw img').getAttribute('data-personal-image-registered'), null, 'beeldmerk is geen vervangbare foto');
   assert.equal(mark.opacity, '1'); assert.ok(mark.width > 0 && mark.complete && mark.naturalWidth > 0, JSON.stringify(mark));
   await p.locator('.ds-edge__ontvouw img').evaluate(async e => { await e.decode(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
   await beeld('moment-' + width);
  }
  await p.setViewportSize({width:390,height:844});
  await p.locator('.ds-edge__momentbericht').focus();
  await p.waitForTimeout(10200); assert.equal(await p.locator('.ds-edge__moment').isVisible(), true, 'geen verdwijnen onder toetsenbordfocus');
  await p.keyboard.press('Enter');
  await p.locator('.ds-edgewerk__activiteit[open] li[data-state="unknown"]').waitFor();
  assert.equal(await p.locator('.ds-edgewerk__activiteit summary').evaluate(e => e === document.activeElement), true);
  assert.equal(await p.locator('.ds-edgewerk').getAttribute('data-mobiel-vlak'), 'gesprek'); await beeld('activiteit');
  await sluitEdge(p); assert.equal(await p.locator('.ds-edge__moment').isVisible(), false, 'bekeken melding keert niet terug');
  await p.unroute('**/api/notities/vink'); await p.reload(); await widgets(); await edgeKeuze(p, 'Edge meldingen', 'alles');
  await task.click(); await p.waitForFunction(() => document.querySelector('.ds-edgewerk__activiteit li').dataset.state === 'completed');
  await sluitEdge(p); await p.locator('.ds-edge__momentbericht').waitFor();
  assert.equal(await p.locator('.ds-edge__momentbericht').innerText(), 'Taak opgeslagen');
  if (theme === 'bordeaux') {
   await p.mouse.move(0,0); await p.waitForTimeout(10200);
   assert.equal(await p.locator('.ds-edge__moment').isVisible(), false, 'tijdelijke melding keert terug naar stille lippen');
   assert.ok(await p.locator('.ds-edgewerk__activiteit li[data-state="completed"]').count() > 0, 'activiteit blijft bewaard');
   await widgets(); await task.click(); await p.waitForFunction(() => document.querySelector('.ds-edgewerk__activiteit li').dataset.state === 'completed');
   await sluitEdge(p); await p.locator('.ds-edge__momentbericht').waitFor();
  }
  await p.getByRole('button', {name:'Melding sluiten',exact:true}).click();
  assert.equal(await p.locator('.ds-edge__ontvouw').evaluate(e => e === document.activeElement), true);
  await widgets(); await edgeKeuze(p, 'Edge meldingen', 'stil'); await task.click();
  await p.waitForFunction(() => document.querySelector('.ds-edgewerk__activiteit li').dataset.state === 'completed');
  await sluitEdge(p); assert.equal(await p.locator('.ds-edge__moment').isVisible(), false);
  await p.reload(); await widgets(); assert.equal(await p.getByLabel('Edge meldingen', {exact:true}).inputValue(), 'stil'); await edgeKeuze(p, 'Edge meldingen', 'alles');
  // Nog openstaande resultaten mogen niet terugkeren na een sessiewissel.
  await p.evaluate(() => {
   window.__momentLate = new Promise(resolve => { window.__momentResolve = resolve; });
   window.__momentRun = RTGDs.edgeActiviteit.run(() => window.__momentLate, 'desktop.task.check', {af:true});
   RTGDs.edgeActiviteit.wis(); window.__momentResolve({ok:true});
  });
  await p.evaluate(() => window.__momentRun); await sluitEdge(p);
  assert.equal(await p.locator('.ds-edge__moment').isVisible(), false);
  assert.equal(await p.locator('.ds-edgewerk__activiteit li[data-state]').count(), 0);
  assert.deepEqual(errors, []);
 } finally { await ctx.close(); }
});
