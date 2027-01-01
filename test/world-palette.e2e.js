/* Wereldkleuren op het werkelijk geschilderde scherm: een body-token alleen
   mist oude vlakken binnen een iframe en de kleur van zijn buitenste schil.
   Sinds de www-pariteit (#534) is de grond in elke wereld dezelfde ivoren
   kamer van de publieke website; de wereld zelf leeft in de signatuurkleur.
   Vergelijkt zelfstandige apps, desktopvensters en Pass-bladen op beide
   breedtes; controleert ook gebiedsnavigatie, terugkeer en de browserrand.
   Een donkere oude vlakkenlaag laat de grond zakken; een signatuur die aan de
   route hangt in plaats van aan het palet laat de ingebedde schil zakken;
   pathname zonder query verliest het reisgebied. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const h = require('./helper');
const pw = h.laadPlaywright(), skip = h.geenBrowser(pw);
const engines = h.testMotoren();
const paper = 'rgb(244, 239, 231)', commandGround = 'rgb(236, 230, 221)';
let srv, token;
async function post(route, body, auth) {
  const r = await fetch(srv.base + route, {method:'POST', headers:{'content-type':'application/json',
    ...(auth ? {Authorization:'Bearer '+auth} : {})}, body:JSON.stringify(body)});
  const data = await r.json(); assert.equal(r.status,200,JSON.stringify(data)); return data;
}
test.before(async () => {
  if (skip) return;
  srv = await h.startServer({env:{SMTP_URL:'',RTG_AI_UIT:'1',RTG_DEMO:'0'}});
  token = (await post('/api/auth/register',{name:'Wereldkleuren',email:'palet-'+Date.now()+'@example.test',
    password:'geheim12345',geboortedatum:'1980-01-01',tier:'rtg',pasApp:'rtg'})).token;
  const status = await post('/api/onboarding/status',{},token);
  await post('/api/onboarding/teken',{naam:'Wereldkleuren',akkoord:true,contractVersion:status.contract.versie},token);
});
test.after(async () => { if (srv) await h.stop(srv.child); });
// Alle gemeten schermen dragen nu het gedeelde DS. De route-identiteit
// blijft vast; het actieve palet en zijn geschilderde accent volgen de inhoud.
const dsAccent = {living:'#7F1634',work:'#16302A',travel:'#4A0F1F',foundation:'#14233A'}, dsInkt = 'rgb(12, 12, 11)';
async function palette(scope, world, card) { return dsPalette(scope,world,card); }
async function dsPalette(scope, world, card) {
  await scope.waitForFunction(world => document.documentElement.hasAttribute('data-ds') &&
    document.body.dataset.rtgPalette === world &&
    !!getComputedStyle(document.body).getPropertyValue('--ds-accent').trim(), world, {timeout:10000});
  const actual = await scope.evaluate(selector => {
    const body = getComputedStyle(document.body), el = selector && document.querySelector(selector);
    let painted=el;while(painted&&getComputedStyle(painted).backgroundColor==='rgba(0, 0, 0, 0)')painted=painted.parentElement;
    return {command:document.body.classList.contains('rtg-command'),body:body.backgroundColor, ink:body.color, accent:body.getPropertyValue('--ds-accent').trim(),
      card:painted && getComputedStyle(painted).backgroundColor, cardInk:el && getComputedStyle(el).color,
      ingebed:window.top !== window, edges:document.querySelectorAll('.ds-edge__balk').length,
      oud:document.querySelectorAll('.rtg-adaptive-bar').length, style:document.body.getAttribute('style')};
  }, card);
  assert.equal(actual.body, actual.command ? commandGround : paper, world+' ds paper '+JSON.stringify(actual));
  assert.equal(actual.ink, dsInkt, world+' ds text');
  assert.equal(actual.accent.toLowerCase(), dsAccent[world].toLowerCase(), world+' ds world accent');
  assert.ok(!/background|color/.test(actual.style || ''), world+' ds body carries no inline palette override');
  assert.equal(actual.oud, 0, world+' no legacy shell inside the ds screen');
  assert.equal(actual.edges, actual.ingebed ? 0 : 1, world+' exactly one Edge, owned by the outermost shell');
  if (card) { assert.ok(actual.card && actual.card !== 'rgba(0, 0, 0, 0)', world+' '+card+' surface is painted'); assert.ok(actual.cardInk, world+' '+card+' text is painted'); }
  await scope.waitForFunction(() => {
    if (document.readyState !== 'complete') return false;
    const n = performance.getEntriesByType('resource').filter(e => !/\/api\/stream/.test(e.name)).length;
    const v = window.__rtgPaletRust;
    if (!v || v.n !== n) { window.__rtgPaletRust = { n, sinds: performance.now() }; return false; }
    return performance.now() - v.sinds >= 300;
  }, null, { timeout: 15000 });
}
async function kleur(scope, route, world, card) { return dsPalette(scope, world, card); }
async function ready(page) { await h.wachtOpSchil(page); }
async function klaar(page, route) { await ready(page);await page.getByRole('button',{name:'Open Edge',exact:true}).waitFor(); }
async function activeFrame(page, selector) {
  const handle = await page.waitForSelector(selector);
  const frame = await handle.contentFrame(); await frame.waitForLoadState('load'); return frame;
}
async function home(page) {
  await page.evaluate(() => RTGCommand.sluitAlles());
  await page.waitForSelector('.ds-command-pane',{state:'detached'});
  await page.waitForFunction(() => document.body.getAttribute('data-rtg-palette') === 'living');
  await page.waitForSelector('.cmd-leeg'); await palette(page,'living');
}
for (const engine of engines) for (const width of [390,1440]) {
  test(engine+' '+width+': world colours survive embedding, navigation and returning home',{skip},async () => {
    const browser = await pw[engine].launch(engine === 'chromium' ? h.browserOpties(pw) : {});
    try {
      const ctx = await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
      await ctx.addInitScript(token => {localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');
        localStorage.setItem('rtg_member_token',token);},token);
      const page = await ctx.newPage();
      // Same genuine app, standalone and in the desktop app frame.
      for (const [route,world,card] of [['muziek','living','.speler'],['media','living','.media-belofte'],['werk','work','#inlog'],['reizen','travel','.ds-kaart']]) {
        await page.goto(srv.base+'/apps/'+route+'.html'); await klaar(page,route); await kleur(page,route,world,card);
        /* Een DS-scherm bezit geen legacy desktopframe. Open dezelfde app
           daarom vanuit de echte Pass-werktafel, die het venstercontract bezit. */
        await page.goto(srv.base+'/apps/app.html?pas=rtg'); await ready(page);
        assert.equal(await page.evaluate(route => RTGDesktopFrame.open('/apps/'+route+'.html',route),route),true);
        const frame = await activeFrame(page,'.wd-app-frame:not([hidden])'); await kleur(frame,route,world,card);
        await palette(page,world,'.wd-focus');
        assert.equal(await page.getAttribute('body','data-rtg-world'),'living','opening an app cannot change route identity');
        await page.evaluate(() => RTGDesktopFrame.collapse()); await palette(page,'living');
      }
      await page.goto(srv.base+'/apps/app.html?pas=rtg'); await ready(page);
      await page.waitForSelector('.cmd-leeg');
      // Het onthaal van Foundation is een fotohero (donker beeld, lichte tekst),
      // geen ivoren vlak; daar toetst deze proef alleen grond, inkt en signatuur.
      for (const [route,world,card] of [['werk','work','#inlog'],['reizen','travel','.ds-kaart'],['foundation/os-publiek','foundation',null],['muziek','living','.speler']]) {
        await page.evaluate(route => RTGCommand.open('/apps/'+route+'.html',route),route);
        const frame = await activeFrame(page,'.ds-command-pane.actief iframe');
        await page.waitForFunction(world => document.body.getAttribute('data-rtg-blad-wereld') === world,world);
        await kleur(frame,route,world,card); await palette(page,world);
        const out = path.join(__dirname,'../artifacts/world-palette'); fs.mkdirSync(out,{recursive:true});
        await page.screenshot({path:path.join(out,engine+'-'+width+'-'+world+'.png')});
        await page.waitForFunction(() => {
          // De browserrand volgt de werkelijk geschilderde papier- of filmgrond.
          // Vergelijk kleuren, niet hun rgb/hex-spelling.
          const c = document.createElement('canvas').getContext('2d');
          c.fillStyle = document.querySelector('meta[name="theme-color"]').content;
          const actual = c.fillStyle;
          c.fillStyle = getComputedStyle(document.body).backgroundColor;
          return actual === c.fillStyle;
        });
        await home(page);
      }
      await page.evaluate(() => RTGCommand.open('/apps/werkruimte.html?gebied=reizen','Reizen'));
      const frame = await activeFrame(page,'.ds-command-pane.actief iframe'); await palette(frame,'travel');
      await palette(page,'travel');
      // Navigate inside the existing frame: its src attribute stays unchanged.
      await frame.goto(srv.base+'/apps/werkruimte.html?gebied=foundation');
      await page.waitForFunction(() => document.body.getAttribute('data-rtg-blad-wereld') === 'foundation');
      await palette(frame,'foundation'); await palette(page,'foundation');
      await home(page);
    } finally { await browser.close(); }
  });
}
