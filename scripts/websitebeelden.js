#!/usr/bin/env node
'use strict';

/* De www toont geen nagetekende productkaarten. Dit gereedschap start een
   wegwerpomgeving, opent de echte app en legt drie rollen vast. Testgegevens
   blijven in de tijdelijke datamap en worden na afloop verwijderd. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { start } = require('./lib/wegwerpserver');
const { startChromium } = require('./lib/scherm');
const { haalSessies, opslagVoor, rondLidAf } = require('./lib/proefsessies');
const { schermBronHash, PLATFORM } = require('./websitewaarheid');
const { bereidSchermbronVoor } = require('./build');

const ROOT = path.join(__dirname, '..');
const DOEL = path.join(ROOT, 'public/images/start/app-schermen');

async function post(basis, pad, body) {
  const antwoord = await fetch(basis + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body) });
  const data = await antwoord.json().catch(() => ({}));
  if (!antwoord.ok) throw new Error(pad + ' gaf ' + antwoord.status + ': ' + JSON.stringify(data).slice(0, 180));
  return data;
}

async function werkSessie(basis) {
  const ruimte = await post(basis, '/api/bedrijf/werkruimte/maak', { naam: 'Voorbeeldorganisatie', land: 'NL' });
  const lid = await post(basis, '/api/bedrijf/lid/aanmeld', { werkruimte: ruimte.werkruimte, naam: 'Samira' });
  await post(basis, '/api/bedrijf/lid/besluit', { werkruimte: ruimte.werkruimte,
    beheerToken: ruimte.beheerToken, lidId: lid.lidId, akkoord: true });
  await post(basis, '/api/bedrijf/lid/rollen', { werkruimte: ruimte.werkruimte,
    beheerToken: ruimte.beheerToken, lidId: lid.lidId, rollen: ['projectleider'] });
  await post(basis, '/api/bedrijf/project/maak', { werkruimte: ruimte.werkruimte, lidToken: lid.lidToken,
    naam: 'Nieuwe locatie Utrecht', werkvorm: 'stadsuitrol' });
  return { werkruimte: ruimte.werkruimte, lidToken: lid.lidToken };
}

async function main() {
  // Eerst exact de bouwbytes maken die de volgende build zal controleren.
  // Een opname van alleen de invoerbron verouderde door de bouwstempel erna.
  await bereidSchermbronVoor();
  fs.mkdirSync(DOEL, { recursive: true });
  const registerPad = path.join(DOEL, 'HERKOMST.json');
  let vorig = { screens: [] };
  try { vorig = JSON.parse(fs.readFileSync(registerPad, 'utf8')); } catch (e) {}
  const server = await start({ naam: 'websitebeelden', env: { RTG_DEMO: '1', NODE_ENV: 'test' } });
  let browser;
  try {
    const rollen = await haalSessies(server.basis, ['zaak']);
    if (rollen.overgeslagen.length) throw new Error('app-sessie ontbreekt: ' + JSON.stringify(rollen.overgeslagen));
    const opslag = opslagVoor(rollen.sessies);
    const eigenaar = await post(server.basis, '/api/auth/login', {
      login: 'roellie.i@gmail.com', password: process.env.DEMO_PASS || 'Imran'
    });
    if (!eigenaar.token) throw new Error('de bestaande demosessie leverde geen lid-token op');
    await rondLidAf(server.basis, eigenaar.token, 'Rahul Imran');
    opslag.rtg_member_token = eigenaar.token;
    opslag.rtg_werk_sessie = JSON.stringify(await werkSessie(server.basis));
    opslag.rtg_lang = 'nl';

    const gestart = await startChromium({ headless: true });
    if (!gestart) throw new Error('geen Chromium beschikbaar om echte app-schermen vast te leggen');
    browser = gestart.browser;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1,
      serviceWorkers: 'block', colorScheme: 'light', reducedMotion: 'reduce' });
    await context.addInitScript((waarden) => {
      Object.keys(waarden).forEach((sleutel) => localStorage.setItem(sleutel, waarden[sleutel]));
    }, opslag);
    const page = await context.newPage();
    const wachten = { organisatie: '#inhoud:not([hidden])', partner: '#app.active', gebruiker: '#app.active' };
    const screens = [], beelden = [];
    let vastgelegd = 0, hergebruikt = 0;
    for (const scherm of PLATFORM) {
      const sourceHash = schermBronHash(scherm.route);
      const eerder = (vorig.screens || []).find((item) => item.id === scherm.id && item.route === scherm.route);
      const bestand = path.join(DOEL, scherm.id + '.png');
      const imageHash = fs.existsSync(bestand)
        ? crypto.createHash('sha256').update(fs.readFileSync(bestand)).digest('hex') : null;
      /* Een ongewijzigde bron met exact hetzelfde vastgelegde beeld is nog
         geldig. Opnieuw fotograferen voegde tijdgevoelige pixels toe aan twee
         niet-geraakte schermen en maakte zo iedere ledenappwijziging tot drie
         visuele diffs. Bij enige twijfel (bron, bestand of hash) valt deze
         vergelijking dicht en wordt het echte scherm opnieuw vastgelegd. */
      if (eerder && eerder.sourceHash === sourceHash && eerder.imageHash === imageHash) {
        screens.push(eerder); hergebruikt++; continue;
      }
      await page.goto(server.basis + scherm.route, { waitUntil: 'domcontentloaded', timeout: 45000 });
      try { await page.waitForSelector(wachten[scherm.id], { state: 'visible', timeout: 25000 }); }
      catch (fout) {
        const diagnose = await page.locator(wachten[scherm.id].split(':')[0]).evaluate((node) => {
          const stijl = getComputedStyle(node), vak = node.getBoundingClientRect();
          const ouders=[]; for(let ouder=node.parentElement;ouder;ouder=ouder.parentElement){const s=getComputedStyle(ouder),r=ouder.getBoundingClientRect();ouders.push({tag:ouder.tagName,id:ouder.id,cls:ouder.className,display:s.display,breedte:r.width,hoogte:r.height});}
          return { display:stijl.display, visibility:stijl.visibility, opacity:stijl.opacity,
            breedte:vak.width, hoogte:vak.height, bodyClass:document.body.className,
            bodyData:Object.assign({}, document.body.dataset),ouders:ouders };
        }).catch(() => null);
        throw new Error(fout.message + '\nDiagnose: ' + JSON.stringify(diagnose));
      }
      await page.waitForTimeout(2200);
      if (scherm.id === 'gebruiker') {
        /* #app.active bewijst alleen de sessieschil. Leg de normale Home vast,
           zonder Escape, menuklik of kunstmatige DOM-/stijlwijziging. Een
           hogere levende shellwas bedekte eerder de hit-testbare werkvloer;
           de echte screenshotpixelregressie staat in command-schilderlaag.e2e. */
        const wereld = page.locator('#rtgCommand[data-stand="open"] .cmd-startwereld').first();
        await wereld.waitFor({ state: 'visible', timeout: 25000 });
        await page.waitForFunction(() => {
          const beeld = document.querySelector('.cmd-startwereld .cmd-wereldbeeld'), shell = document.querySelector('#shell');
          return beeld && beeld.complete && beeld.naturalWidth > 0 && shell &&
            getComputedStyle(shell, '::before').content === 'none';
        });
        const bruikbaar = await wereld.evaluate(el => {
          const r = el.getBoundingClientRect(), boven = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!boven && (boven === el || el.contains(boven));
        });
        if (!bruikbaar) throw new Error('het echte RTG-beginscherm is afgedekt; geen websitebeeld vastgelegd');
      }
      await page.evaluate(() => document.fonts.ready);
      const buffer = await page.screenshot({ fullPage: false });
      beelden.push({ bestand, buffer });
      screens.push({ id: scherm.id, route: scherm.route, file: scherm.id + '.png',
        weergave: scherm.id === 'gebruiker' ? 'Standaard Home, zonder extra bediening' : 'Bestaande ingelogde werkplek met proefgegevens',
        sourceHash, imageHash: crypto.createHash('sha256').update(buffer).digest('hex') });
      vastgelegd++;
    }
    // Ook een bronwijziging tijdens opname of hergebruik maakt de reeks ongeldig.
    for (const scherm of screens) {
      if (schermBronHash(scherm.route) !== scherm.sourceHash) {
        throw new Error('schermbron gewijzigd tijdens beeldopname: ' + scherm.route);
      }
    }
    // Een mislukte derde opname mag de twee eerdere beelden niet vervangen.
    for (const beeld of beelden) fs.writeFileSync(beeld.bestand, beeld.buffer);
    fs.writeFileSync(path.join(DOEL, 'HERKOMST.json'), JSON.stringify({
      kind: 'Schermafbeeldingen uit de echte RTG-app in een lokale wegwerpomgeving',
      browser: { versie: browser.version(), infrastructuur: gestart.waarmee },
      viewport: { width: 390, height: 844 }, screens
    }, null, 2) + '\n');
    console.log('[websitebeelden] ' + vastgelegd + ' echt(e) appscherm(en) bijgewerkt, ' + hergebruikt +
      ' ongewijzigd hergebruikt via ' + gestart.waarmee);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.klaar();
  }
}

module.exports = { main };
if (require.main === module) {
  main().catch((fout) => { console.error('[websitebeelden] ' + fout.message); process.exitCode = 1; });
}
