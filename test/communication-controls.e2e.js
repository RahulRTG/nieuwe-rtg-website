'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {startServer, stop, laadPlaywright, browserOpties, geenBrowser} = require('./helper');
const pw = laadPlaywright({eigenDriver: false}), skip = geenBrowser(pw);
let srv, browser, token, naam;
async function api(url, body, auth = token) {
  const r = await fetch(srv.base + url, {method: 'POST', headers: {'Content-Type': 'application/json', ...(auth ? {Authorization: 'Bearer ' + auth} : {})}, body: JSON.stringify(body)});
  const d = await r.json(); assert.ok(r.ok, d.error); return d;
}
test.before(async () => {
  if (skip) return;
  srv = await startServer({env: {RTG_DEMO: '1', RTG_AI_UIT: '1'}});
  token = (await api('/api/login', {tier: 'rtg', pasApp: 'rtg'})).token;
  const peer = (await api('/api/login', {tier: 'business', pasApp: 'business'})).token;
  await api('/api/member/connect', {key: 'business'});
  await api('/api/member/connect/respond', {key: 'rtg', action: 'accept'}, peer);
  const gesprek = (await api('/api/comm/begin', {met: 'business'})).gesprek;
  naam = gesprek.deelnemers[0];
  await api('/api/comm/stuur', {id: gesprek.id, tekst: 'Alleen lokale testdata.'}, peer);
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
async function open(route) {
  const ctx = await browser.newContext({viewport: {width: 1440, height: 1000}, reducedMotion: 'reduce', serviceWorkers: 'block'});
  await ctx.addInitScript(token => {
    localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    // Echte browser-MediaStreams, zonder camera, microfoon of een contact te openen.
    window.testStreams = []; window.testMediaRequests = [];
    navigator.mediaDevices.getUserMedia = async constraints => {
      window.testMediaRequests.push(constraints);
      const audio = new AudioContext(), destination = audio.createMediaStreamDestination();
      const tracks = destination.stream.getAudioTracks();
      if (constraints.video) { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 8; tracks.push(...canvas.captureStream().getVideoTracks()); }
      const stream = new MediaStream(tracks); window.testStreams.push(stream);
      stream.getTracks().forEach(track => track.addEventListener('ended', () => audio.close()));
      return stream;
    };
  }, token);
  const signals = [];
  // Deze toets begint ná de intake; de poort zelf blijft in zijn eigen toetsen.
  await ctx.route('**/api/onboarding/status', route => route.fulfill({status: 200, contentType: 'application/json', body: '{"klaar":true}'}));
  // Niets bereikt de signaleringsbackend of een andere deelnemer.
  await ctx.route('**/api/member/call', async route => { signals.push(route.request().postDataJSON()); await route.fulfill({status: 200, contentType: 'application/json', body: '{}'}); });
  const page = await ctx.newPage(); page.setDefaultTimeout(20000); await page.goto(srv.base + route);
  return {ctx, page, signals};
}

test('Comm in de persistente Command-Edge gebruikt de ouder voor audio/video en blijft hetzelfde document', {skip}, async () => {
  const {ctx, page, signals} = await open('/apps/app.html');
  try {
    await page.waitForFunction(() => window.RTGSocial?.ok() && window.RTGCommand?.actief());
    await page.evaluate(() => RTGCommand.openInEdge('/apps/comm.html', 'Berichten'));
    assert.equal(await page.evaluate(() => RTGCommand.setEdgeExpanded(true).expanded), true);
    const frame = page.frameLocator('iframe[src="/apps/comm.html"]');
    await frame.locator('.gsp').filter({hasText: naam}).first().click();
    const surface = await page.locator('.ds-command-edge-pane').boundingBox();
    const bank = await page.locator('#rtgDynamicWorkspace').boundingBox();
    assert.ok(surface.x >= bank.x + bank.width - 1 && surface.x + surface.width <= 1441 &&
      surface.y >= 0 && surface.y + surface.height <= 1001, 'berichten blijven naast de zijrail en binnen het venster');
    assert.equal(await page.locator('.ds-command-main').getAttribute('data-rtg-screen-root'), null,
      'de legacy schermgrammatica knipt geen DS-werkblad af');
    await frame.locator('#veld').fill('Mijn concept blijft in deze iframe.');
    await frame.locator('#veld').evaluate(el => { window.testCommDocument = document; });
    const layout = await frame.locator('.comm').evaluate(el => ({
      display: getComputedStyle(el).display, viewport: [innerWidth, innerHeight],
      knoppen: ['belBtn', 'vidBtn', 'veld', 'stuur'].map(id => ({id, ...document.getElementById(id).getBoundingClientRect().toJSON()}))
    }));
    assert.equal(layout.display, 'grid', 'de taak bewaart haar eigen raster in de Edge');
    for (const knop of layout.knoppen) {
      assert.ok(knop.width > 0 && knop.height > 0 && knop.left >= 0 && knop.top >= 0 &&
        knop.right <= layout.viewport[0] && knop.bottom <= layout.viewport[1], knop.id + ' blijft binnen het iframe');
    }
    for (const video of [false, true]) {
      await frame.locator(video ? '#vidBtn' : '#belBtn').click();
      await page.waitForFunction(() => document.querySelector('#callScreen').classList.contains('open'));
      assert.equal(signals.filter(s => s.kind === 'ring').at(-1).video, video);
      await page.locator('#csMute').click();
      assert.equal(await page.evaluate(()=>testStreams.at(-1).getAudioTracks()[0].enabled),false);
      await page.locator('#csMute').click();
      if(video){
        await page.locator('#csCam').click();
        assert.equal(await page.evaluate(()=>testStreams.at(-1).getVideoTracks()[0].enabled),false);
        await page.locator('#csCam').click();
      }
      await page.screenshot({path:'.review/platform-afbouw/call-active.png'});
      assert.equal(await page.evaluate(() => testMediaRequests.at(-1).video !== false), video);
      assert.equal(await frame.locator('#veld').evaluate(() => window.testCommDocument === document), true);
      assert.equal(await frame.locator('#veld').inputValue(), 'Mijn concept blijft in deze iframe.');
      assert.equal(await page.locator('iframe[src*="app.html"]').count(), 0);
      await page.locator('.ds-edge-call-minimize').click();
      assert.ok(await page.evaluate(() => testStreams.at(-1).getTracks().every(t => t.readyState === 'live')));
      for (const width of [390,1440]) {
        await page.setViewportSize({width,height:1000});
        const restore=page.getByRole('button',{name:'Toon gesprek',exact:true});
        const box=await restore.boundingBox();
        assert.ok(box && box.width>=44 && box.height>=44 && box.x>=0 && box.x+box.width<=width,'gesprek blijft bereikbaar op '+width);
        await page.screenshot({path:'.review/platform-afbouw/call-minimized-'+width+'.png'});
      }
      await page.getByRole('button', {name: 'Toon gesprek', exact: true}).click();
      assert.equal(await page.locator('#callScreen').evaluate(el => el.classList.contains('open')), true);
      await page.locator('#csWeg').click();
      assert.ok(await page.evaluate(() => testStreams.at(-1).getTracks().every(t => t.readyState === 'ended')));
    }
  } finally { await ctx.close(); }
});

test('een late verzendbevestiging wist nieuw geschreven tekst niet en dubbel submit verstuurt eenmaal', {skip}, async () => {
  const {ctx, page} = await open('/apps/comm.html');
  try {
    await page.locator('.gsp').filter({hasText: naam}).first().click();
    await page.locator('#veld').fill('Eerste bericht');
    let release, count = 0;
    const gate = new Promise(resolve => { release = resolve; });
    await ctx.route('**/api/comm/stuur', async route => { count++; await gate; await route.fulfill({status: 200, contentType: 'application/json', body: '{}'}); });
    await page.locator('#invoerrij').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
    await page.waitForFunction(() => document.querySelector('#stuur').disabled);
    await page.locator('#veld').fill('Nieuwe tekst tijdens verzenden');
    release();
    await page.waitForFunction(() => !document.querySelector('#stuur').disabled);
    assert.equal(count, 1);
    assert.equal(await page.locator('#veld').inputValue(), 'Nieuwe tekst tijdens verzenden');
  } finally { await ctx.close(); }
});

test('ingebedde Comm bewaart haar eigen raster en bediening op desktop, tablet en telefoon', {skip}, async () => {
  const {ctx, page} = await open('/apps/comm.html?embed=1');
  try {
    await page.locator('.gsp').filter({hasText: naam}).first().click();
    for (const width of [1440, 834, 390]) {
      await page.setViewportSize({width, height: 620});
      const layout = await page.locator('.comm').evaluate(el => ({
        display: getComputedStyle(el).display,
        editorial: document.body.dataset.rtgEditorialV4,
        embedded: document.documentElement.classList.contains('ds-ingebed'),
        extraHeaders: document.querySelectorAll('.rtg-v4-header,.rtg-v4-section-masthead,.rtg-v4-photo-lead').length,
        controls: ['belBtn', 'vidBtn', 'veld', 'stuur'].map(id => ({id, ...document.getElementById(id).getBoundingClientRect().toJSON()}))
      }));
      assert.equal(layout.display, 'grid');
      assert.equal(layout.editorial, undefined); assert.equal(layout.embedded, true);
      assert.equal(layout.extraHeaders, 0, 'geen tweede kop of decoratief rasterkind');
      for (const control of layout.controls) assert.ok(control.width > 0 && control.height > 0 &&
        control.left >= 0 && control.right <= width && control.top >= 0 && control.bottom <= 620,
      control.id + ' binnen ' + width + '×620: ' + JSON.stringify(control));
    }
  } finally { await ctx.close(); }
});
