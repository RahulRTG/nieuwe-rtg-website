/* BANKINGOS OP HET SCHERM: het kantoor biedt aan, drie medewerkers van een synthetische bank
   tekenen, meten, controleren en keuren goed, en het kantoor factureert precies dat deel.
   Draai los: node --test test/bankingosscherm.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { camt } = require('./lib/bankbestanden');
const { letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const opzet = require('./lib/bankingos');
const pw = laadPlaywright();

test('van aanbod tot factuur en terug, met de knoppen', { skip: geenBrowser(pw), timeout: 180000 }, async () => {
  const f = await opzet(); let browser; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-boscherm-'));
  try {
    const a = await f.instelling('O-HANDELSBANK', 'Synthetische Handelsbank');
    browser = await pw.chromium.launch(browserOpties(pw)); const fouten = [];
    const kantoorCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
    await kantoorCtx.addInitScript(t => { localStorage.setItem('rtg_office_token', t); localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, f.eigenaar);
    const k = await kantoorCtx.newPage(); letOpFouten(k, fouten);
    await k.goto(f.base + '/apps/kantoren.html?kamer=bank', { waitUntil: 'domcontentloaded' });
    await k.click('#bankingosKamer summary');
    const V = opzet.VOORWAARDEN, vul = (n, w) => k.fill('[data-bo-voorstel] [name="' + n + '"]', String(w));
    await vul('werkruimte', a.code); await vul('pct', 15); await vul('van', '2027-01'); await vul('tot', '2028-12');
    for (const n of ['naam', 'scope', 'rechtsgebied', 'verificatie', 'correctie', 'geschillen', 'beeindiging', 'exit']) await vul(n, V[n]);
    for (const n of ['naam', 'adres', 'plaats', 'btwNummer']) await vul('koper.' + n, V.koper[n]);
    await k.click('[data-bo-voorstel] button'); await k.waitForSelector('text=Wacht op de handtekening', { timeout: 15000 });

    async function als(wie, breed) {
      const ctx = await browser.newContext({ viewport: { width: breed || 1280, height: 900 }, serviceWorkers: 'block' });
      await ctx.addInitScript(s => { localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, wie);
      const p = await ctx.newPage(); letOpFouten(p, fouten);
      p.open2 = async () => { await p.goto(f.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.RTGWerkModules && RTGWerkModules.MODULES.besparing);
        await p.evaluate(() => { const v = document.getElementById('vModules'); if (v) v.hidden = false; const k = document.getElementById('mKeuze'); k.value = 'besparing'; k.dispatchEvent(new Event('change')); }); await p.waitForSelector('#mLijst section', { timeout: 15000 }); };
      /* Een handeling is pas klaar als het scherm de nieuwe stand heeft getekend: tot dan
         staan de oude knoppen er nog. */
      const getekend = async (doe) => { await p.evaluate(() => { document.getElementById('mLijst').firstElementChild.dataset.oud = '1'; }); await doe();
        await p.waitForFunction(() => { const l = document.getElementById('mLijst'); return l.querySelector('section') && !l.querySelector('[data-oud]'); }, null, { timeout: 15000 }); };
      p.vorm = async (soort, velden, bestanden = {}) => {
        const s = '#mLijst form[data-bo="' + soort + '"]';
        await p.evaluate(q => { for (let d = document.querySelector(q); d; d = d.parentElement) if (d.tagName === 'DETAILS') d.open = true; }, s);
        for (const [n, w] of Object.entries(velden)) { const el = p.locator(s + ' ' + n).first(); if (await el.evaluate(x => x.tagName) === 'SELECT') await el.selectOption(w); else await el.fill(String(w)); }
        for (const [n, w] of Object.entries(bestanden)) await p.setInputFiles(s + ' [name="' + n + '"]', w);
        await getekend(async () => { const klaar = p.waitForResponse(r => r.url().endsWith('/bankingos/doe')); await p.click(s + ' > button[type="submit"]');
          const r = await (await klaar).json(); assert.ok(r.ok, soort + ': ' + r.error); });
      };
      p.knop = async (tekst, antwoord = {}) => {
        await p.evaluate(() => document.querySelectorAll('#mLijst details').forEach(d => { d.open = true; }));
        await getekend(async () => { const klaar = p.waitForResponse(r => r.url().endsWith('/bankingos/doe')); await p.locator('#mLijst button', { hasText: tekst }).first().click();
        for (const [n, w] of Object.entries(antwoord)) await p.fill('[data-bo-vraagvorm] [name="' + n + '"]', w);
        if (Object.keys(antwoord).length) await p.click('[data-bo-vraagvorm] button');
        const r = await (await klaar).json(); assert.ok(r.ok, tekst + ': ' + r.error); });
      };
      await p.open2(); return p;
    }
    const directie = await als(a.directie); await directie.knop('Akkoord met deze voorwaarden');
    const meter = await als(a.meter);
    await meter.vorm('project', { '[name="naam"]': 'Afstemming', '[name="onderdeel"]': 'Operatie', '[name="van"]': '2027-01', '[name="tot"]': '2028-12' });
    await meter.vorm('nulmeting', { '[name="van"]': '2026-01', '[name="tot"]': '2026-12', '[name="volume"]': 24, '[name="volumeEenheid"]': 'betalingen', '[name="methodiek"]': 'Kosten per maand',
      '[data-bo-groep="post"] [name="naam"]': 'Afstempakket', '[data-bo-groep="post"] [name="bedrag"]': '120000', '[name="kostenbron"]': 'kp 410', '[data-bo-groep="post"] [name="bron"]': 'Jaarrekening 2026',
      '[data-bo-groep="grens"] [name="naam"]': 'Foutpercentage', '[data-bo-groep="grens"] [name="waarde"]': '2' });
    await directie.open2(); await directie.knop('Nulmeting goedkeuren'); await meter.open2();
    const csv = (n, r) => { const p = path.join(tmp, n); fs.writeFileSync(p, 'referentie;bedrag;valuta;datum\n' + r.join('\n')); return p; };
    await meter.vorm('afstemming', { '[name="maand"]': '2027-01', '[name="bronIntern"]': 'grootboek', '[name="bronExtern"]': 'afschrift' },
      { intern: csv('i.csv', ['A;1.000,00;EUR;2027-01-10', 'B;2,00;EUR;2027-01-10']), extern: (() => { const p = path.join(tmp, 'bank.xml'); fs.writeFileSync(p, camt({ regels: [{ ref: 'A', c: 100000 }, { ref: 'B', c: 250 }] })); return p; })() });
    assert.match(await meter.textContent('#mLijst'), /camt\.053\.001\.02 · 2 regel\(s\) · begin- en eindsaldo sluiten/);
    await meter.knop('Opgelost', { reden: 'Kosten van de externe bank' });
    await meter.vorm('periode', { '[name="van"]': '2027-01', '[name="tot"]': '2027-01', '[data-bo-groep="werkelijk"] [name="bedrag"]': '2000', '[data-bo-groep="werkelijk"] [name="bron"]': 'Factuur 2027-001', '[data-bo-groep="kwaliteit"] [name="waarde"]': '1' });
    const controleur = await als(a.controleur, 390); await controleur.knop('Klopt', { reden: 'Naast het grootboek gelegd' });
    assert.ok(await controleur.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'op een telefoon loopt niets buiten beeld');
    await directie.open2(); await directie.knop('Goedkeuren');

    await k.reload({ waitUntil: 'domcontentloaded' }); await k.waitForSelector('[data-bo-reken]', { timeout: 20000 });
    assert.match(await k.innerText('[data-bo-reken]'), /Factureer.*1\.200,00/);
    await k.click('[data-bo-reken]'); await k.waitForFunction(() => !document.querySelector('[data-bo-reken]') && /zonder btw/.test(document.getElementById('bankingosKamer').textContent), null, { timeout: 15000 });
    for (const [p, doel] of [[k, '#bankingosKamer'], [directie, '#mLijst']]) {
      if (p === directie) await directie.open2();
      const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click(doel + ' [data-bo-pdf]')]);
      assert.match(d.suggestedFilename(), /\d.*\.pdf$/); const pdf = path.join(tmp, 'factuur.pdf'); await d.saveAs(pdf); assert.match(fs.readFileSync(pdf, 'latin1'), /^%PDF/);
    }
    await directie.open2(); const tekst = await directie.innerText('#mLijst');
    assert.match(tekst, /6\.800,00/); assert.match(tekst, /Er staat niets meer te verrekenen/);
    if (process.env.BANKINGOS_BEELD) { await (await k.$('#bankingosKamer')).screenshot({ path: process.env.BANKINGOS_BEELD + '/kantoor.png' }); await directie.evaluate(() => document.querySelectorAll('#mLijst details.ds-on-opdracht').forEach(d => { d.open = true; }));
      await (await directie.$('#mLijst')).screenshot({ path: process.env.BANKINGOS_BEELD + '/bank.png' }); await controleur.screenshot({ path: process.env.BANKINGOS_BEELD + '/telefoon.png' }); }
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await f.sluit(); fs.rmSync(tmp, { recursive: true, force: true }); }
});
