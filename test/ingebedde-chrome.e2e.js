/* Een ingebed scherm gebruikt de systeemschil van zijn ouder. Dezelfde dertien
   routes worden in een echt kader en los geopend; vier routes ook via embed=1.
   Native DS publiceert data-ds-ingebed en bouwt in een kader geen eigen Edge.
   De kop blijft waar van toepassing in de DOM, maar is verborgen. Los moet
   de Edge werkelijk bedienbaar zijn: afwezige chrome alleen is geen bewijs.
   Eigen bediening blijft bereikbaar, waaronder de RTMail-navigatie en de
   Rendez-vous-tabs die juist in een kader de lokale navigatie dragen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, elevateTier, keurLidGoed, wachtTot } = require('./helper');

const pw = laadPlaywright();

/* De negen oorspronkelijke sociale/postroutes staan inmiddels op native DS.
   Appspecifieke koppen zijn inhoud; alleen de gedeelde DS-kop is platformchrome. */
const SCHERMEN = [
  { pad: '/apps/comm.html', weg: ['.ds-kop'] },
  { pad: '/apps/sociaal.html', weg: [] },
  { pad: '/apps/vonk.html', weg: [] },
  { pad: '/apps/cercle.html', weg: [] },
  { pad: '/apps/meet.html', weg: ['.ds-kop'] },
  { pad: '/apps/entourage.html', weg: [] },
  { pad: '/apps/sociaal-prive.html', weg: [] },
  { pad: '/apps/rendezvous.html', weg: [], blijft: ['#tabs.dating-tabs'] },
  { pad: '/apps/rtmail.html', weg: [], blijft: ['.rtm-nav'], inhoud: '.rtm-binnen' }
];

/* De operatieschermen op het Design System: wat in een kader weg hoort, en
   wat zonder kader zichtbaar hoort te staan (de besturingsproef). */
const DS_OPERATIE = ['/apps/luchthaven.html', '/apps/ovcontrol.html', '/apps/ovdienst.html', '/apps/ovroutes.html'];
const DS_CHROME = ['.ds-kop', '.ds-edge__mond', '[data-ds-opsnav]'];

/* Een gastheer die zelf niets doet. app.html leek logisch en is het niet: die
   pagina leidt zelf door, en dan verdwijnt de uitvoeringscontext onder de
   meting vandaan. */
const GASTHEER = '/site/404.html';
const KADER = 'rtg-embedproef';
const INHOUD_STANDAARD = 'main, #inhoud, .salon-werkveld, .comm, .private-world';

/* --------------------------------------------------------------- het kader --
   Een ECHT iframe, want alleen `self !== top` maakt de embed-stand die de
   werktafel en de vensters maken; `?embed=1` is de tweede weg en wordt
   hieronder apart beproefd. */
function zetKader(gegeven) {
  const oud = document.getElementById(gegeven.id);
  if (oud) oud.remove();
  const f = document.createElement('iframe');
  f.id = gegeven.id;
  f.title = 'Proefkader ingebedde chrome';
  f.style.cssText = 'position:fixed;inset:0;width:1280px;height:860px;border:0';
  f.addEventListener('load', () => f.setAttribute('data-geladen', '1'), { once: true });
  f.src = gegeven.url;
  document.body.appendChild(f);
}

/* De toestand waarop gewacht wordt. Zie de kop: de balken moeten GEBOUWD zijn
   voordat "niet zichtbaar" iets bewijst. */
function kaderKlaar(gegeven) {
  const f = document.getElementById(gegeven.id);
  if (!f || f.getAttribute('data-geladen') !== '1') return false;
  let d;
  try { d = f.contentDocument; } catch (e) { return false; }
  if (!d || !d.body || d.readyState !== 'complete') return false;
  if (!d.documentElement.hasAttribute('data-ds-ingebed') || d.body.dataset.dsReady !== 'true') return false;
  if (!d.querySelector(gegeven.inhoud)) return false;
  if (!gegeven.weg.every(s => !!d.querySelector(s))) return false;
  return gegeven.blijft.every(s => {
    const el = d.querySelector(s);
    return el && el.getClientRects().length > 0 && f.contentWindow.getComputedStyle(el).visibility !== 'hidden';
  });
}

function meetKader(gegeven) {
  const f = document.getElementById(gegeven.id);
  const d = f.contentDocument, w = f.contentWindow;
  const zichtbaar = (el) => {
    const s = w.getComputedStyle(el), r = el.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) !== 0 &&
      r.width > 0 && r.height > 0;
  };
  const lijst = (selectors) => {
    const uit = [];
    selectors.forEach(sel => d.querySelectorAll(sel).forEach(el => { if (zichtbaar(el)) uit.push(sel); }));
    return uit;
  };
  const gemarkeerd = [];
  d.querySelectorAll('[data-rtg-platform-chrome]').forEach(el => {
    if (zichtbaar(el)) gemarkeerd.push(el.getAttribute('data-rtg-platform-chrome'));
  });
  const hoofd = d.querySelector(gegeven.inhoud);
  return {
    pad: w.location.pathname,
    eigenEdge: d.querySelectorAll('.rtg-edge-chrome,.ds-edge').length,
    gemarkeerdZichtbaar: gemarkeerd,
    wegZichtbaar: lijst(gegeven.weg),
    blijftZichtbaar: lijst(gegeven.blijft),
    padTop: w.getComputedStyle(d.body).paddingTop,
    hoofdZichtbaar: !!(hoofd && zichtbaar(hoofd))
  };
}

/* --------------------------------------------------------- zonder het kader */
function paginaKlaar(gegeven) {
  if (document.readyState !== 'complete' || !document.body || document.body.dataset.dsReady !== 'true') return false;
  if (gegeven.embed !== document.documentElement.hasAttribute('data-ds-ingebed')) return false;
  if (!gegeven.weg.concat(gegeven.blijft).every(s => !!document.querySelector(s))) return false;
  if (gegeven.embed) return true;
  const zichtbaar = el => {
    const st = getComputedStyle(el), r = el.getBoundingClientRect();
    return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  };
  return [...document.querySelectorAll('.ds-edge__mond,.ds-edge__balk')].some(zichtbaar) &&
    gegeven.weg.every(s => zichtbaar(document.querySelector(s)));
}

function meetPagina(gegeven) {
  const zichtbaar = (el) => {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) !== 0 &&
      r.width > 0 && r.height > 0;
  };
  const lijst = (selectors) => {
    const uit = [];
    selectors.forEach(sel => document.querySelectorAll(sel).forEach(el => { if (zichtbaar(el)) uit.push(sel); }));
    return uit;
  };
  const gemarkeerd = [];
  document.querySelectorAll('[data-rtg-platform-chrome]').forEach(el => {
    if (zichtbaar(el)) gemarkeerd.push(el.getAttribute('data-rtg-platform-chrome'));
  });
  return {
    embed: document.documentElement.hasAttribute('data-ds-ingebed'),
    eigenEdge: document.querySelectorAll('.ds-edge').length,
    oudeEdge: document.querySelectorAll('.rtg-edge-chrome').length,
    gemarkeerdZichtbaar: gemarkeerd,
    wegZichtbaar: lijst(gegeven.weg),
    wegAanwezig: gegeven.weg.filter(sel => !!document.querySelector(sel)),
    blijftZichtbaar: lijst(gegeven.blijft)
  };
}

test('ingebedde schermen tonen geen tweede platformbediening, en zonder kader wel',
  { skip: geenBrowser(pw) }, async (t) => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-embedchrome-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const api = async (pad, body, token) => (await fetch(base + pad, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body || {})
    })).json();
    const stempel = Date.now();
    const lid = await api('/api/auth/register', { name: 'Kaderproef', email: 'kader' + stempel + '@v.test',
      phone: '06' + String(stempel).slice(-8), password: 'geheim123', geboortedatum: '1990-02-02', tier: 'rtg' });
    const kantoor = (await api('/api/office/login', { code: 'RTG-OFFICE' })).token;
    await keurLidGoed(base, lid.token, lid.state.user.codename, '1990-02-02');
    /* Business ziet alle vier de werelden; een smallere pas zou schermen
       overslaan en dat leest als een geslaagde proef. */
    await elevateTier(base, lid.token, 'business', kantoor);

    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    await context.addInitScript((sleutel) => {
      try { localStorage.setItem('rtg_member_token', sleutel); } catch (e) {}
      try { localStorage.setItem('rtg_cookieinfo_v1', '1'); } catch (e) {}
    }, lid.token);
    const page = await context.newPage();
    page.on('dialog', d => d.dismiss().catch(() => {}));

    for (const scherm of SCHERMEN) {
      const opdracht = { id: KADER, weg: scherm.weg, blijft: scherm.blijft || [],
        inhoud: scherm.inhoud || INHOUD_STANDAARD };
      await t.test(scherm.pad, async () => {
        await page.goto(base + GASTHEER, { waitUntil: 'domcontentloaded' });
        await page.evaluate(zetKader, { id: KADER, url: base + scherm.pad });
        await wachtTot(page, kaderKlaar, opdracht,
          { wat: 'het kader van ' + scherm.pad + ' met zijn eigen chrome gebouwd' });
        const m = await page.evaluate(meetKader, opdracht);
        assert.equal(m.pad, scherm.pad, scherm.pad + ': het kader landde op ' + m.pad);
        assert.equal(m.eigenEdge, 0, scherm.pad + ': het kind bouwt een tweede Edge-casco');
        assert.deepEqual(m.gemarkeerdZichtbaar, [],
          scherm.pad + ': platformchrome staat er nog: ' + m.gemarkeerdZichtbaar.join(', '));
        assert.deepEqual(m.wegZichtbaar, [],
          scherm.pad + ': tweede bediening zichtbaar: ' + m.wegZichtbaar.join(', '));
        /* De ruimte gaat met de balk mee; een gat is net zo goed een spoor. */
        assert.equal(m.padTop, '0px', scherm.pad + ': het kind reserveert nog ruimte voor een balk die weg is');
        assert.equal(m.hoofdZichtbaar, true, scherm.pad + ': na het weghalen staat er geen inhoud meer');
        if (scherm.blijft) {
          assert.deepEqual(m.blijftZichtbaar.slice().sort(), scherm.blijft.slice().sort(),
            scherm.pad + ': schermeigen bediening is meegesneuveld; de ouder vervangt die niet');
        }

        /* DE BESTURINGSPROEF. Zonder kader hoort dezelfde balk er gewoon te
           staan; anders bewaakt deze toets een verwijdering. De wacht eist
           hier ZICHTBAAR en niet alleen aanwezig -- dat is de hele bewering. */
        await page.goto(base + scherm.pad, { waitUntil: 'domcontentloaded' });
        await wachtTot(page, paginaKlaar, { weg: scherm.weg, blijft: scherm.blijft || [], embed: false },
          { wat: scherm.pad + ' zonder kader met zijn eigen bediening in beeld' });
        const open = await page.evaluate(meetPagina, { weg: scherm.weg, blijft: scherm.blijft || [] });
        assert.equal(open.embed, false, scherm.pad + ': een gewoon geopende pagina noemt zichzelf ingebed');
        assert.equal(open.eigenEdge, 1, scherm.pad + ': los precies één huidige Edge');
        assert.equal(open.oudeEdge, 0, scherm.pad + ': geen tweede legacy-Edge');
        assert.deepEqual(open.wegAanwezig.slice().sort(), scherm.weg.slice().sort(),
          scherm.pad + ': de gedeelde kop moet los nog bestaan');
        assert.deepEqual(open.wegZichtbaar.slice().sort(), scherm.weg.slice().sort(),
          scherm.pad + ': de gedeelde kop moet los zichtbaar zijn');
      });
    }

    for (const pad of DS_OPERATIE) {
      await t.test(pad + ' (Design System)', async () => {
        await page.goto(base + GASTHEER, { waitUntil: 'domcontentloaded' });
        await page.evaluate(zetKader, { id: KADER, url: base + pad });
        await wachtTot(page, (g) => {
          const f = document.getElementById(g.id);
          let d; try { d = f && f.contentDocument; } catch (e) { return false; }
          return !!(f && f.getAttribute('data-geladen') === '1' && d && d.readyState === 'complete' &&
            d.documentElement.hasAttribute('data-ds-ingebed') && d.querySelector('[data-ds-opsnav]') && d.querySelector('main'));
        }, { id: KADER }, { wat: 'het kader van ' + pad + ' in de ingebedde stand' });
        const kader = await page.evaluate((g) => {
          const f = document.getElementById(g.id), d = f.contentDocument, w = f.contentWindow;
          const zichtbaar = el => { const s = w.getComputedStyle(el), r = el.getBoundingClientRect();
            return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
          const main = d.querySelector('main');
          return { zichtbaar: g.chrome.filter(sel => [...d.querySelectorAll(sel)].some(zichtbaar)), hoofd: zichtbaar(main) };
        }, { id: KADER, chrome: DS_CHROME });
        assert.deepEqual(kader.zichtbaar, [], pad + ': tweede bediening zichtbaar in een kader: ' + kader.zichtbaar.join(', '));
        assert.equal(kader.hoofd, true, pad + ': na het weghalen staat er geen inhoud meer');

        /* DE BESTURINGSPROEF: zonder kader staan ze er wel. */
        await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
        await wachtTot(page, (chrome) => chrome.every(sel => {
          const el = document.querySelector(sel);
          return el && el.getClientRects().length > 0;
        }), DS_CHROME, { wat: pad + ' zonder kader met kop, Edge en operatienavigatie in beeld' });
      });
    }

    /* `?embed=1` is de tweede ingang naar dezelfde stand (reizen-veilig.js zet
       hem op zijn kaders) en moet hetzelfde doen als een echt iframe. */
    await t.test('?embed=1 doet hetzelfde als een echt kader', async () => {
      for (const scherm of SCHERMEN.slice(0, 4)) {
        await page.goto(base + scherm.pad + '?embed=1', { waitUntil: 'domcontentloaded' });
        await wachtTot(page, paginaKlaar, { weg: scherm.weg, blijft: [], embed: true },
          { wat: scherm.pad + '?embed=1 met zijn eigen chrome gebouwd' });
        const m = await page.evaluate(meetPagina, { weg: scherm.weg, blijft: [] });
        assert.equal(m.embed, true, scherm.pad + '?embed=1: de embed-stand wordt niet gezet');
        assert.equal(m.eigenEdge + m.oudeEdge, 0, scherm.pad + '?embed=1: geen eigen systeemschil');
        assert.deepEqual(m.gemarkeerdZichtbaar, [],
          scherm.pad + '?embed=1: platformchrome staat er nog: ' + m.gemarkeerdZichtbaar.join(', '));
        assert.deepEqual(m.wegZichtbaar, [],
          scherm.pad + '?embed=1: tweede bediening zichtbaar: ' + m.wegZichtbaar.join(', '));
      }
    });
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});
