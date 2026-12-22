/* ============================================================================
   HET NUMMER VAN HET GESPREK AAN DE POORT IS EEN SLEUTEL.

   Er is daar nog geen account, dus geen token en geen cookie die een beurt aan
   een gesprek bindt: wie het nummer noemt, praat verder. Bij de laatste vraag
   krijgt hij de naam, het e-mailadres en de geboortedatum terug die een ander
   heeft ingetikt, en is het gesprek van die ander weg.

   DE FOUT: het nummer was 'ag' + de klok + zes tekens uit Math.random. De klok
   is op een paar milliseconden te raden. De generator van V8 is terug te rekenen
   uit een handvol uitkomsten, en die krijgt iedereen die zelf een paar gesprekken
   begint.

   DE AANVAL HIERONDER gaat tegen een echte server waarin Math.random vastligt.
   Dat is de stand van een aanvaller die klaar is met terugrekenen: hij kent de
   uitkomst waar het nummer van het slachtoffer uit komt. Alleen de klok moet hij
   nog aflopen.

   Draai los: node --test test/aanmeldgesprek-nummer.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');

const BEKEND = 0.3711;                                  // wat de aanvaller van de generator weet
let srv, dir, adres = 0;

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-agnr-'));
  const vast = path.join(dir, 'vast.js');
  fs.writeFileSync(vast, 'Math.random = () => ' + BEKEND + ';\n');
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: path.join(dir, 'data'), NODE_OPTIONS: '-r ' + vast } });
});
test.after(() => { if (srv) stop(srv.child); fs.rmSync(dir, { recursive: true, force: true }); });

// elk gesprek en elke dertig pogingen een eigen adres: de rem van 40 berichten
// per minuut per adres is hier niet het onderwerp
const nieuwAdres = () => { adres++; return '10.44.' + (adres >> 8) + '.' + (adres & 255); };
async function api(pad, body, ip) {
  const r = await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(body || {}),
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip } });
  return { status: r.status, body: await r.json() };
}
async function begin() {
  const ip = nieuwAdres(), van = Date.now();
  const s = await api('/api/aanmeld/start', {}, ip);
  assert.equal(s.status, 200, JSON.stringify(s.body).slice(0, 160));
  return { id: s.body.id, van, tot: Date.now(), zeg: async (tekst) => (await api('/api/aanmeld/zeg', { id: s.body.id, tekst }, ip)).body };
}

test('wie de klok en de generator kent, komt niet in andermans gesprek', async () => {
  const vera = await begin();
  await vera.zeg('Eerste keer hier! Ik kom uit Rotterdam.');
  await vera.zeg('Gaat goed hoor.');
  await vera.zeg('Ik heet Vera Proefpersoon');
  await vera.zeg('vera@voorbeeld.test');
  const vraag = await vera.zeg('14-03-1992');
  assert.match(vraag.tekst, /wachtwoord/i, 'opzet: Vera staat bij de laatste vraag');

  const staart = BEKEND.toString(36).slice(2, 8);
  let pogingen = 0, ip = null;
  for (let t = vera.van; t <= vera.tot; t++, pogingen++) {
    if (pogingen % 30 === 0) ip = nieuwAdres();
    const r = await api('/api/aanmeld/zeg', { id: 'ag' + t.toString(36) + staart, tekst: 'vanDeAanvaller1' }, ip);
    assert.equal(r.status, 404, 'de aanvaller las mee: ' + JSON.stringify(r.body).slice(0, 200));
  }
  assert.ok(pogingen > 0, 'opzet: er is echt geprobeerd');

  const uit = await vera.zeg('veraGeheim123');
  assert.equal(uit.klaar, true, 'Vera maakt haar eigen gesprek gewoon af');
  assert.deepEqual([uit.velden.name, uit.velden.email, uit.velden.password], ['Vera Proefpersoon', 'vera@voorbeeld.test', 'veraGeheim123']);
});

test('het nummer is zestien willekeurige bytes, en niets ervan is de klok', async () => {
  const nummers = [];
  for (let i = 0; i < 6; i++) nummers.push((await begin()).id);
  for (const n of nummers) {
    assert.match(n, /^[A-Za-z0-9_-]{22}$/, 'base64url zonder voorvoegsel: ' + n);
    assert.equal(Buffer.from(n, 'base64url').length, 16);
  }
  // kort na elkaar begonnen: een klok erin zou een gedeeld begin of eind geven
  assert.equal(new Set(nummers.map(n => n.slice(0, 5))).size, nummers.length, 'geen gedeeld begin: ' + nummers.join(' '));
  assert.equal(new Set(nummers.map(n => n.slice(-6))).size, nummers.length, 'geen gedeeld eind: ' + nummers.join(' '));
});

/* Dezelfde generator koos ook welke drie sleutelwoorden een inlog vraagt. Wie een
   keer heeft meegekeken, kent drie woorden; weet hij vooruit welke opstelling
   komt, dan wacht hij op die van toen. Een onbekend account krijgt hier dezelfde
   uitdaging als een bekend (de lokvink), dus daar is het aan te zien. */
test('welke sleutelwoorden er gevraagd worden, volgt niet uit de generator', async () => {
  const gezien = new Set();
  for (let i = 0; i < 12; i++) {
    const g = await begin();
    await g.zeg('Ik wil inloggen.');
    await g.zeg('onbekend@voorbeeld.test');
    const r = await g.zeg('doe het maar met mijn sleutelwoorden');
    const posities = [...String(r.tekst).matchAll(/\b(eerste|tweede|derde|vierde)\b/gi)].map(m => m[1].toLowerCase());
    assert.equal(posities.length, 2, 'opzet: er worden twee posities gevraagd: ' + r.tekst);
    gezien.add(posities.join('+'));
  }
  assert.ok(gezien.size > 1, 'twaalf inlogs vroegen allemaal hetzelfde: ' + [...gezien].join(' '));
});
