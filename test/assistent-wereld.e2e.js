/* DE ZAKELIJKE VRAAG GAAT NAAR DE ZAAK, DE PRIVEVRAAG NAAR HET LID, ook als hetzelfde toestel
   voor allebei is ingelogd. Voorheen koos elk zaakscherm dan de prive-assistent, met wat er
   op het zaakscherm stond erbij. Draai: node --test test/assistent-wereld.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const opzet = require('./aankoop-helper');
const session = require('../public/shared/rahul-tab/session');
const { laadPlaywright, browserOpties, geenBrowser, wachtOpWaarde } = require('./helper');

const APPS = path.join(__dirname, '..', 'public/apps');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let o, browser, zaak, lid;
test.before(async () => {
  if (skip) return;
  o = await opzet({ naam: 'assistent', env: { RTG_AI_UIT: '1' } });
  browser = await pw.chromium.launch(browserOpties(pw));
  zaak = await o.manager('MKKX'); lid = await o.inDienst(await o.lid('Nora Vermeer'), 'MKKX', 'Ibiza Executive Cars', zaak);
});
test.after(async () => { if (browser) await browser.close(); if (o) await o.dicht(); });

test('elk scherm dat alleen een zaakinlog leest, zegt dat het van de zaak is', () => {
  const mist = [];
  for (const h of fs.readdirSync(APPS).filter(x => x.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(APPS, h), 'utf8');
    const bron = [html, ...[...html.matchAll(/src="\/apps\/([^"?]+\.js)/g)].map(m => path.join(APPS, m[1])).filter(f => fs.existsSync(f)).map(f => fs.readFileSync(f, 'utf8'))].join('\n');
    if (!/getItem\('rtg_(sup|pda)_token'\)/.test(bron) || /getItem\('rtg_(member|office)_token'\)/.test(bron)) continue;
    if (h === 'scherm.html') continue; // het wandscherm in de zaak: daar vraagt niemand iets
    if (!/<body[^>]*data-rahul-wereld="(zaak|werkvloer)"/.test(html)) mist.push(h);
  }
  assert.deepEqual(mist, []);
});

test('zonder zaaksessie valt een zaakscherm niet terug op het lid', () => {
  const win = (wereld, t) => ({ document: { body: { getAttribute: () => wereld } }, localStorage: { getItem: k => t[k] || null } });
  const beide = { rtg_member_token: 'L', rtg_sup_token: 'S', rtg_pda_token: 'P' };
  assert.deepEqual(session.ingang(win('zaak', beide)), { wereld: 'supplier', pad: '/api/supplier/ai', auth: 'S' });
  assert.equal(session.ingang(win('werkvloer', beide)).auth, 'P');
  assert.equal(session.ingang(win('zaak', { rtg_member_token: 'L' })).auth, '');
  assert.equal(session.ingang(win(null, beide)).auth, 'L');
});

for (const [pad, verwacht] of [['/apps/leverancier.html', 'zaak'], ['/apps/zakelijk.html', 'zaak'], ['/apps/hotels.html', 'lid']])
  test('een vraag op ' + pad + ' gaat naar ' + (verwacht === 'zaak' ? 'de assistent van de zaak' : 'de eigen assistent'), { skip, timeout: 90000 }, async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
    await ctx.addInitScript(([l, z]) => { for (const [k, v] of [['rtg_member_token', l], ['rtg_sup_token', z], ['rtg_pda_token', z], ['rtg_lang', 'nl'], ['rtg_cookieinfo_v1', '1']]) localStorage.setItem(k, v); }, [lid.token, zaak]);
    const page = await ctx.newPage(), vragen = [];
    page.on('request', r => { const p = new URL(r.url()).pathname; if (['/api/fluister', '/api/supplier/ai'].includes(p)) vragen.push([p, r.headers().authorization]); });
    await page.goto(o.base + pad, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.RTGMetgezel && typeof window.RTGMetgezel.rahul === 'function' || document.querySelector('.ds-edge__balk [data-ds-edge="rahul"]'), null, { timeout: 30000 });
    await page.waitForLoadState('load');
    if (await page.evaluate(() => !!(window.RTGMetgezel && window.RTGMetgezel.rahul))) await page.evaluate(() => { window.RTGMetgezel.rahul('Hoeveel omzet hadden we vandaag?'); });
    else {
      await page.evaluate(() => window.RTGDs.edge.modus('rahul'));
      const veld = page.getByLabel('Vraag Rahul'); await veld.fill('Hoeveel omzet hadden we vandaag?'); await veld.press('Enter');
    }
    await wachtOpWaarde(() => vragen.length, { ms: 10000, wat: 'de vraag aan de assistent' });
    assert.deepEqual(vragen[0], verwacht === 'zaak' ? ['/api/supplier/ai', 'Bearer ' + zaak] : ['/api/fluister', 'Bearer ' + lid.token]);
    assert.equal(vragen.length, 1);
    await ctx.close();
  });
