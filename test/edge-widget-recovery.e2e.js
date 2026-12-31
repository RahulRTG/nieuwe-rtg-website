'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, startBrowser, geenBrowser, letOpFouten } = require('./helper');
const { edgeKeuze } = require('./edge-weergave-helper');
const pw = laadPlaywright();
test('gedeeld widgetherstel via Edge op LivingOS, TravelOS en WorkOS', { skip: geenBrowser(pw), timeout: 90000 }, async t => {
  const srv = await startServer({ env: { RTG_AI_UIT: '1' } }); let browser;
  async function post(path, body, token) {
    const r = await fetch(srv.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    const j = await r.json(); assert.equal(r.status, 200, JSON.stringify(j)); return j;
  }
  try {
    browser = await startBrowser(pw);
    const member = await post('/api/auth/register', { name: 'Widget herstel', email: 'herstel-' + Date.now() + '@e.test', phone: '0612345678', password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' });
    await post('/api/notities/bewaar', { soort: 'lijst', titel: 'Eigen gegevens', items: [{ t: 'Eigen taak behouden', af: false }] }, member.token);
    for (const [route, theme] of [['rtg', 'licht'], ['reizen', 'bordeaux'], ['kantoor', 'donker']]) await t.test(route, async () => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      try {
        await ctx.addInitScript(({ token, theme }) => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg.ds.weergave', theme); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, { token: member.token, theme });
        const p = await ctx.newPage(), errors = letOpFouten(p, []); p.setDefaultTimeout(10000);
        await p.goto(srv.base + '/apps/' + route + '.html');
        await p.getByRole('button', { name: 'Open Edge', exact: true }).click();
        await edgeKeuze(p, 'Edge stand', 'werkruimte');
        await p.getByRole('button', { name: 'Toon Widgets', exact: true }).click();
        const widget = p.locator('.ds-edgewerk__widgets [data-widget="notities"] .wd-widget-content');
        await widget.locator('input[type="checkbox"]').waitFor();
        const fetched = await widget.locator('time').getAttribute('datetime');
        await p.route('**/api/notities/mijn', r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"test-uitval"}' }));
        await p.evaluate(() => { document.activeElement.blur(); document.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'notities' } })); });
        await p.waitForFunction(() => document.querySelector('.ds-edgewerk__widgets [data-widget="notities"] [data-state="stale"]'));
        assert.match(await widget.innerText(), /Eigen taak behouden/);
        assert.match(await widget.getByRole('status').innerText(), /laatst opgehaalde/);
        assert.equal(await widget.locator('time').getAttribute('datetime'), fetched, 'een mislukte lezing vernieuwt de ophaaltijd niet');
        await p.unroute('**/api/notities/mijn');
        await widget.getByRole('button', { name: 'Probeer opnieuw' }).click();
        await p.waitForFunction(() => document.querySelector('.ds-edgewerk__widgets [data-widget="notities"] [data-state="ready"]'));
        assert.equal(await widget.getByRole('status').count(), 0);
        // De eigenaar commit wel, maar de bevestiging bereikt de browser niet.
        let mutations=0;
        await p.route('**/api/notities/vink',async r=>{mutations++;await r.fetch();await r.abort();});
        const task=widget.locator('input[type="checkbox"]').first(),desired=!(await task.isChecked());
        await task.click();
        await widget.getByRole('button',{name:'Controleer taakstand',exact:true}).waitFor();
        // Opslagruis mag een onbekende schrijfuitkomst niet als herhaalbaar behandelen.
        await p.evaluate(() => window.dispatchEvent(new StorageEvent('storage',{key:'app_session_settings'})));
        assert.equal(await widget.getByRole('button',{name:'Controleer taakstand',exact:true}).count(),1);
        await widget.getByRole('button',{name:'Controleer taakstand',exact:true}).click();
        await p.waitForFunction(value=>document.querySelector('.ds-edgewerk__widgets [data-widget="notities"] input[type="checkbox"]').checked===value,desired);
        assert.equal(mutations,1,'herstel leest de eigenaar en herhaalt geen mutatie');
        await p.unroute('**/api/notities/vink');
        await p.route('**/api/notities/vink', r => r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"geen toegang"}' }));
        await widget.locator('input[type="checkbox"]').first().click();
        await p.waitForFunction(() => document.querySelector('.ds-edgewerk__widgets [data-widget="notities"] [data-state="locked"]'));
        assert.doesNotMatch(await widget.innerText(), /Eigen taak behouden/);
        assert.equal(await widget.locator('input[type="checkbox"]').count(), 0, 'actieweigering wist zonder extra bronlezing');
        assert.equal(await widget.getByRole('alert').count(), 0, 'late actiecallback plaatst geen waarschuwing terug');
        await p.unroute('**/api/notities/vink');
        await p.evaluate(() => document.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'notities' } })));
        await widget.locator('input[type="checkbox"]').waitFor();
        await p.route('**/api/notities/mijn', r => r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"geen toegang"}' }));
        await p.evaluate(() => { document.activeElement.blur(); document.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'notities' } })); });
        await p.waitForFunction(() => document.querySelector('.ds-edgewerk__widgets [data-widget="notities"] [data-state="locked"]'));
        assert.equal(await widget.locator('input[type="checkbox"]').count(), 0);
        assert.doesNotMatch(await widget.innerText(), /Eigen taak behouden/);
        assert.equal(await widget.locator('time').count(), 0);
        assert.equal(await p.locator('.ds-edge').count(), 1);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        assert.deepEqual(errors, []);
      } finally { await ctx.close(); }
    });
    const saved = await post('/api/notities/mijn', {}, member.token);
    assert.equal(saved.eigen.find(n => n.titel === 'Eigen gegevens').items[0].af, true, 'drie bewuste wijzigingen zijn opgeslagen; inspectie voegt geen mutatie toe');
  } finally { if (browser) await browser.close(); await stop(srv); }
});

test('RTMail in Edge toont echte post zonder leesmutatie en opent de oorspronkelijke app', { skip: geenBrowser(pw), timeout: 90000 }, async () => {
  const srv = await startServer({ env: { RTG_AI_UIT: '1' } }); let browser;
  async function post(path, body, token) {
    const r = await fetch(srv.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    const j = await r.json(); assert.equal(r.status, 200, JSON.stringify(j)); return j;
  }
  try {
    const member = await post('/api/auth/register', { name: 'Mailwidget', email: 'mailwidget-' + Date.now() + '@e.test', phone: '0612345678', password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' });
    const before = await post('/api/member/rtmail/vak', { map: 'in', limit: 3 }, member.token);
    assert.ok(before.berichten.length); assert.ok(before.berichten.some(m => !m.gelezen));
    browser = await startBrowser(pw);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await ctx.addInitScript(token => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, member.token);
    const p = await ctx.newPage(), requests = [], errors = letOpFouten(p, []); p.setDefaultTimeout(15000);
    p.on('request', r => { if (r.url().includes('/api/member/rtmail/')) requests.push(new URL(r.url()).pathname); });
    await p.goto(srv.base + '/apps/kantoor.html');
    await p.getByRole('button', { name: 'Open Edge', exact: true }).click();
    await edgeKeuze(p, 'Edge stand', 'werkruimte');
    await p.getByRole('button', { name: 'Toon Widgets', exact: true }).click();
    await p.getByRole('button', { name: 'Wijzig widgets', exact: true }).click();
    await p.locator('[data-widget-keuze="rtmail"]').check();
    await p.getByRole('button', { name: 'Wijzig widgets', exact: true }).click();
    const widget = p.locator('.ds-edgewerk__widgets [data-widget="rtmail"]');
    await widget.locator('[data-state="ready"]').waitFor();
    assert.match(await widget.innerText(), /Ongelezen/);
    assert.ok((await widget.innerText()).includes(before.berichten[0].onderwerp));
    assert.ok(requests.includes('/api/member/rtmail/vak'));
    assert.equal(requests.some(r => /\/(lees|stuur|verplaats)$/.test(r)), false);
    const after = await post('/api/member/rtmail/vak', { map: 'in', limit: 3 }, member.token);
    assert.deepEqual(after.berichten, before.berichten, 'een preview verandert geen berichttoestand');
    await widget.getByRole('button', { name: 'Open uw postvak', exact: true }).click();
    await p.locator('iframe[src*="/apps/rtmail.html"]').waitFor();
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []); await ctx.close();
  } finally { if (browser) await browser.close(); await stop(srv); }
});
