/* ============================================================================
   LEESBARE TEKST IN DE LEDENAPP, op elk tabblad.

   De kaart "Ergens heen?" had een vaste donkere achtergrond terwijl de tekst met
   het lichte thema meekleurde: titel en knoppen stonden er wel, maar niemand kon
   ze zien. Een schermtest die op tekst zoekt merkt dat niet, want de tekst staat
   er. Deze proef rekent per zichtbaar stuk tekst het contrast uit met wat er
   echt achter staat, ook als dat een kleurverloop is.

   De ondergrens is 2,8 en niet de 4,5 van WCAG AA: dit vangt onzichtbaar, en
   test/a11y.e2e.js gaat over de norm. Tekst op een foto of een doorzichtig
   kleurverloop kan deze meting niet eerlijk rekenen en slaat zij over.

   Draai los: node --test test/leesbaar-ledenapp.e2e.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, maakBetaaldRtgTestaccount, pasAppAdres, wachtOpNetstilte } = require('./helper');

const pw = laadPlaywright(), skip = geenBrowser(pw), GRENS = 2.8;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lees-'));
let srv, browser, lid;
const goed = async (p, b, t) => {
  const r = await fetch(srv.base + p, { method: 'POST', body: JSON.stringify(b),
    headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: 'Bearer ' + t } : {}) });
  const body = await r.json(); assert.equal(r.status, 200, p + ' ' + JSON.stringify(body).slice(0, 200)); return body;
};

test.before(async () => {
  srv = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const login = 'lees@example.test', password = 'geheim12345';
  await goed('/api/auth/register', { name: 'Lees Proef', email: login, phone: '0612345701', password, geboortedatum: '1990-01-01', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(TMP, login);
  lid = (await goed('/api/auth/login', { login, password, pasApp: 'rtg' })).token;
  if (!skip) browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

// draait in de pagina: elk stuk tekst onder de grens, met het element waar het in staat
function meet(grens) {
  const kleur = c => {
    const m = (c.match(/[\d.]+/g) || []).map(Number), f = /^color\(srgb/.test(c) ? 255 : 1;
    return m.length < 3 ? null : [m[0] * f, m[1] * f, m[2] * f, m[3] === undefined ? 1 : m[3]];
  };
  const licht = c => { const f = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const over = (boven, onder) => onder.map((v, i) => v * (1 - boven[3]) + boven[i] * boven[3]);
  const uit = [], loop = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let bekeken = 0;
  while (loop.nextNode()) {
    const tekst = loop.currentNode.nodeValue.trim(), el = loop.currentNode.parentElement;
    if (tekst.length < 2 || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const vak = el.getBoundingClientRect(), stijl = getComputedStyle(el), inkt = kleur(stijl.color);
    if (vak.width < 4 || vak.height < 4 || !inkt || inkt[3] === 0 || stijl.backgroundClip === 'text') continue;
    const lagen = []; let dicht = false, onzeker = false;
    for (let x = el; x && !dicht && !onzeker; x = x.parentElement) {
      const s = getComputedStyle(x);
      if (s.backgroundImage !== 'none') {
        const stops = (s.backgroundImage.match(/(rgba?|color)\([^)]*\)/g) || []).map(kleur);
        if (!stops.length || /url\(/.test(s.backgroundImage) || !stops.every(q => q && q[3] === 1)) { onzeker = x !== document.body && x !== document.documentElement; if (onzeker) break; }
        else { lagen.push([0, 1, 2, 3].map(i => stops.reduce((a, q) => a + q[i], 0) / stops.length)); dicht = true; break; }
      }
      const vlak = kleur(s.backgroundColor);
      if (vlak && vlak[3] > 0) { lagen.push(vlak); dicht = vlak[3] === 1; }
    }
    if (onzeker || !dicht) continue;
    bekeken++;
    const grond = lagen.reverse().reduce((g, q) => over(q, g), [255, 255, 255]), a = licht(over(inkt, grond)), b = licht(grond);
    const verhouding = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (verhouding < grens) uit.push(verhouding.toFixed(2) + ' "' + tekst.slice(0, 40) + '" in ' + el.tagName.toLowerCase() + '.' + String(el.className).trim().replace(/\s+/g, '.') + ' (' + stijl.color + ' op ' + grond.map(Math.round) + ')');
  }
  return { bekeken, uit: [...new Set(uit)] };
}

test('op geen enkel tabblad staat tekst die niemand kan zien', { skip, timeout: 240000 }, async t => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(k => { localStorage.setItem('rtg_member_token', k); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid);
  const page = await ctx.newPage(), fout = new Set(), TABS = ['terplaatse', 'home', 'reizen', 'betalen', 'bestellen', 'ai', 'salon', 'zorg', 'assets', 'gezin'];
  await page.goto(await pasAppAdres(srv.base, lid) + '#tab=terplaatse', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#gate', { state: 'hidden', timeout: 30000 });
  await page.evaluate(() => { const g = document.getElementById('onbGate'); if (g) g.remove(); });
  await page.locator('.live-start').first().waitFor({ timeout: 30000 });
  // TEGENPROEF: zet de oude donkere kaart terug en de meting ziet hem
  const kaart = page.locator('.live-start').first(), zet = v => kaart.evaluate((el, w) => { el.style.background = w; }, v);
  await kaart.locator('.lh').first().waitFor();
  await wachtOpNetstilte(page);
  await zet('linear-gradient(150deg,#1a1413,#151312)');
  const oud = await page.evaluate(meet, GRENS);
  assert.ok(oud.uit.some(x => x.includes('Ergens heen?')), 'de onzichtbare titel wordt gevonden: ' + oud.uit.join(' | '));
  await zet('');

  let bekeken = 0;
  for (const tab of TABS) {
    await page.evaluate(naam => { location.hash = 'tab=' + naam; const k = document.querySelector('[data-tab="' + naam + '"]'); if (k) k.click(); }, tab);
    await wachtOpNetstilte(page);
    const r = await page.evaluate(meet, GRENS);
    bekeken += r.bekeken; r.uit.forEach(x => fout.add(tab + ': ' + x));
  }
  assert.ok(bekeken > 200, 'er is echt gekeken: ' + bekeken + ' stukken tekst');
  assert.deepEqual([...fout], []);

  t.diagnostic(bekeken + ' stukken tekst bekeken op ' + TABS.length + ' tabbladen');
  await ctx.close();
});
