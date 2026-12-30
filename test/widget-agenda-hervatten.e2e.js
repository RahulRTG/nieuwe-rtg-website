/* Afspraakwidgets hervatten actuele bronrecords, geen kopie van een kalenderdatum. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();
test('Agenda-widget hervat afzonderlijke bronnen, basisdatum en uitnodiging met actuele toegang', { skip: h.geenBrowser(pw) }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-agenda-resume-')); let srv, browser;
  try {
    srv = await h.startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1' } });
    async function api(pad, body, token) {
      const r = await fetch(srv.base + pad, { method: 'POST', headers: {
        'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '')
      }, body: JSON.stringify(body || {}) });
      assert.equal(r.status, 200); return r.json();
    }
    async function member(n) { return api('/api/auth/register', { name: 'Hervatproef ' + n,
      email: 'agenda' + n + '@voorbeeld.test', phone: '061234567' + n, password: 'geheim123',
      geboortedatum: '1980-01-01', tier: 'rtg' }); }
    const user = await member(1), other = await member(2), token = user.token;
    const today = new Date(), datum = today.toISOString().slice(0, 10);
    const basis = new Date(today.getTime() - 7 * 864e5).toISOString().slice(0, 10);
    const a = await api('/api/agenda/bewaar', { titel: 'Amsterdam reeks', datum: basis,
      tijd: '09:00', herhaal: 'week', notitie: 'Privé agenda-inhoud' }, token);
    const b = await api('/api/agenda/bewaar', { titel: 'Rotterdam afspraak', datum, tijd: '10:00' }, token);
    browser = await h.startBrowser(pw);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    await ctx.addInitScript(t => {
      if (!localStorage.getItem('rtg_member_token')) localStorage.setItem('rtg_member_token', t);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, token);
    const page = await ctx.newPage(), errors = h.letOpFouten(page, []);
    await page.goto(srv.base + '/apps/wonen.html');
    await page.locator('.wd-favorites [data-resume-appointment]').first().waitFor();
    const boundary = await page.evaluate(() => {
      function count(app, item) {
        const root = document.createElement('div');
        const surface = RTGWidgetSurfaces({ id: app, icon: 'calendar' }, root,
          { compact: true, state: {}, open: function(){}, offset: function(){}, days: () => 0 });
        surface.render({ items: [item], ecosysteem: [] });
        return root.querySelectorAll('[data-resume-appointment]').length;
      }
      return { family: count('foundation-agenda', { id: 'ag12345678', datum: '2026-12-29' }),
        booking: count('agenda', { id: 'ag12345678', bron: 'boeking', datum: '2026-12-29' }) };
    });
    assert.deepEqual(boundary, { family: 0, booking: 0 });
    const resume = id => page.locator('.wd-favorites [data-resume-appointment="' + id + '"]');
    await resume(a.id).click();
    const first = page.frameLocator('iframe[data-widget-instance="widget-1"]');
    await first.locator('#afScrim.open').waitFor();
    assert.equal(await first.locator('#afDatum').inputValue(), basis, 'de widgetoccurrence verschuift de reeks niet');
    assert.equal(await first.locator('#afNotitie').inputValue(), 'Privé agenda-inhoud');
    await first.locator('#afNotitie').fill('Mijn onbewaarde vervolg');
    await page.locator('.wd-focus-head').getByRole('button', { name: 'Terug naar uw overzicht' }).click();
    await resume(b.id).click();
    const second = page.frameLocator('iframe[data-widget-instance="widget-2"]');
    await second.locator('#afScrim.open').waitFor();
    assert.equal(await second.locator('#afTitel').inputValue(), 'Rotterdam afspraak');
    await page.waitForFunction(id => RTGEdgeRahulzicht.lees(window)?.context?.verwijzingen?.[0]?.id === id, b.id);
    assert.doesNotMatch(JSON.stringify(await page.evaluate(() => RTGEdgeRahulzicht.lees(window).context)), /Privé agenda-inhoud|Mijn onbewaarde/);
    await page.locator('nav[data-widget-instances] [data-widget-instance="widget-1"]').click();
    assert.equal(await first.locator('#afNotitie').inputValue(), 'Mijn onbewaarde vervolg');
    // De widgetingang naar hetzelfde nog geopende werkstuk behoudt de invoer.
    await page.locator('.wd-focus-head').getByRole('button', { name: 'Terug naar uw overzicht' }).click();
    await resume(a.id).click();
    assert.equal(await page.locator('iframe[data-widget-instance]').count(), 2);
    assert.equal(await first.locator('#afNotitie').inputValue(), 'Mijn onbewaarde vervolg');
    await first.locator('#afDicht').click();
    // Een verplaatste bron wordt via id gevonden, niet via de oude widgetdatum.
    await api('/api/agenda/bewaar', { id: a.id, titel: 'Amsterdam verplaatst', datum, tijd: '11:00' }, token);
    await page.locator('.wd-focus-head').getByRole('button', { name: 'Terug naar uw overzicht' }).click();
    await resume(a.id).click(); await first.locator('#afScrim.open').waitFor();
    assert.equal(await first.locator('#afTitel').inputValue(), 'Amsterdam verplaatst');
    assert.equal(await first.locator('#afDatum').inputValue(), datum);
    const direct = await ctx.newPage(); h.letOpFouten(direct, errors);
    await direct.goto(srv.base + '/apps/agenda.html?afspraak=' + b.id);
    await direct.locator('#afScrim.open').waitFor();
    await direct.locator('#afTitel').fill('Rotterdam bewaard'); await direct.locator('#afBewaar').click();
    await direct.locator('#afScrim.open').waitFor({ state: 'hidden' });
    await page.locator('nav[data-widget-instances] [data-widget-instance="widget-2"]').click();
    await second.locator('#afTitel').fill('Mijn oudere alternatief');
    await second.locator('#afBewaar').click();
    await second.locator('#melding').getByText(/elders gewijzigd/).waitFor();
    assert.equal(await second.locator('#afScrim.open').count(), 1);
    assert.equal(await second.locator('#afTitel').inputValue(), 'Mijn oudere alternatief');
    assert.equal((await api('/api/agenda/bereik', { van: datum, tot: datum }, token)).items.find(x => x.id === b.id).titel, 'Rotterdam bewaard');
    await direct.reload(); await direct.locator('#afScrim.open').waitFor();
    assert.equal(await direct.locator('#afTitel').inputValue(), 'Rotterdam bewaard');
    assert.equal(await direct.evaluate(() => RTGAdaptief.context().object.id), b.id);
    // Verder typen tijdens bewaren behoudt de invoer én de zojuist bevestigde revisie.
    await direct.evaluate(() => {
      const fetcher = window.fetch; window.__ready = false;
      window.fetch = function(url, options) {
        const result = fetcher.call(this, url, options);
        if (!String(url).endsWith('/api/agenda/bewaar')) return result;
        window.fetch = fetcher;
        return result.then(reply => new Promise(resolve => {
          window.__release = () => resolve(reply); window.__ready = true;
        }));
      };
    });
    await direct.locator('#afTitel').fill('Eerste vervolg'); await direct.locator('#afBewaar').click();
    await direct.waitForFunction(() => window.__ready);
    await direct.locator('#afTitel').fill('Doorgetypt vervolg'); await direct.evaluate(() => window.__release());
    await direct.locator('#melding').getByText(/nieuwe wijzigingen staan nog open/).waitFor();
    assert.equal(await direct.locator('#afTitel').inputValue(), 'Doorgetypt vervolg');
    await direct.locator('#afBewaar').click(); await direct.locator('#afScrim.open').waitFor({ state: 'hidden' });
    await direct.reload(); await direct.locator('#afScrim.open').waitFor();
    assert.equal(await direct.locator('#afTitel').inputValue(), 'Doorgetypt vervolg');
    await direct.locator('#afDicht').click();
    assert.equal(await direct.evaluate(() => RTGAdaptief.context().object), null);
    // Een trage bronlezing mag een nieuwere paneelkeuze niet terugdraaien.
    await direct.evaluate(id => {
      const fetcher = window.fetch; window.__ready = false;
      window.fetch = function(url, options) {
        const result = fetcher.call(this, url, options);
        if (!String(url).endsWith('/api/agenda/mijn-lijst')) return result;
        window.fetch = fetcher;
        return result.then(reply => new Promise(resolve => {
          window.__release = () => resolve(reply); window.__ready = true;
        }));
      };
      window.__resume = RTGAgenda.hervat(id);
    }, b.id);
    await direct.waitForFunction(() => window.__ready);
    await h.edgeBediening(direct, 'Nieuwe afspraak');
    await direct.locator('#afScrim.open').waitFor(); await direct.locator('#afDicht').click();
    assert.equal(await direct.evaluate(async () => { window.__release(); return window.__resume; }), false);
    assert.equal(await direct.locator('#afScrim.open').count(), 0);
    await api('/api/agenda/verwijder', { id: b.id }, token); await direct.reload();
    await direct.waitForFunction(() => document.querySelector('#melding').textContent.includes('niet beschikbaar'));
    assert.equal(await direct.locator('#afScrim.open').count(), 0);
    // De uitnodigingskopie blijft alleen te beantwoorden, niet te bewerken.
    const code = (await api('/api/state', {}, user.token)).state.user.codename;
    const invite = await api('/api/agenda/bewaar', { titel: 'Uitgenodigd overleg', datum }, other.token);
    await api('/api/agenda/uitnodig', { id: invite.id, codenaam: code }, other.token);
    const copy = (await api('/api/agenda/mijn-lijst', {}, token)).items.find(x => x.titel === 'Uitgenodigd overleg');
    await direct.goto(srv.base + '/apps/agenda.html?afspraak=' + copy.id);
    await direct.locator('#afScrim.open').waitFor();
    assert.equal(await direct.locator('#afTitel').isDisabled(), true);
    assert.equal(await direct.locator('#afJa').isVisible(), true);
    await direct.evaluate(t => localStorage.setItem('rtg_member_token', t), other.token);
    const stale = await direct.evaluate(() => RTGAgenda.api('bewaar', { titel: 'Oude sessie', datum: '2027-01-01' }));
    assert.equal(stale.status, 401);
    await direct.reload();
    await direct.waitForFunction(() => document.querySelector('#melding').textContent.includes('niet beschikbaar'));
    assert.equal(await direct.locator('#afScrim.open').count(), 0);
    assert.equal(await direct.evaluate(() => RTGAdaptief.context().object), null);
    assert.deepEqual(errors, []); await ctx.close();
  } finally {
    if (browser) await browser.close(); if (srv) await h.stop(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
