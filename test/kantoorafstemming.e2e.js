/* EEN ONBEKENDE UITBETALING AFSTEMMEN OP HET KANTOORSCHERM: de een neemt het afschrift
   over, een ander tekent, elk in een eigen browser met een eigen passkey. De regels zelf
   staan in ./afstemmingsketen.test.js. Draai los: node --test test/kantoorafstemming.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, stopNet, kantoorKoppelBody, maakBetaaldRtgTestaccount, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-afstemscherm-'));
const ENV = { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'AFSTEM-SCHERM', RTG_STORE: 'json' };
let srv, browser;
const api = (pad, body, token) => fetch(srv.base + '/api/' + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const ok = (r, wat) => { assert.equal(r.status, 200, wat + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };

async function nieuw(naam) {
  const email = naam + Date.now() + '@voorbeeld.test';
  const r = ok(await api('auth/register', { name: 'Proef ' + naam, email, phone: '06' + String(10000000 + Math.floor(Math.random() * 8e7)),
    password: 'Geheim123!', geboortedatum: '1990-01-01', pasApp: 'rtg' }), 'account');
  return { email, token: r.token };
}
async function medewerker(naam) {
  const m = await nieuw(naam);
  ok(await api('account/koppel', await kantoorKoppelBody(srv.base, m.token), m.token), 'kantoorrol');
  m.kantoor = ok(await api('account/start', { rol: 'kantoor' }, m.token), 'kantoor').token;
  return m;
}
test.after(async () => { if (browser) await browser.close(); stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('overnemen van het afschrift en tekenen door een ander, op het scherm', { skip: geenBrowser(pw), timeout: 150000 }, async () => {
  srv = await startServer({ env: ENV });
  const gedeeld = ok(await api('office/login', { code: ENV.OFFICE_CODE }), 'kantoor').token;
  ok(await api('office/bank/leden', { aan: true, naam: 'RTG' }, gedeeld), 'ledenbank');
  const lid = await nieuw('lid');
  maakBetaaldRtgTestaccount(TMP, lid.email);
  const iban = ok(await api('bank/akkoord', {}, lid.token), 'rekening').rekening.iban;
  ok(await api('bank/storten', { iban, centen: 10000, idem: 's' }, lid.token), 'storten');
  const ids = [];
  for (let i = 0; i < 10; i++) ids.push(ok(await api('bank/sepa', { iban, centen: 500 + i, naarIban: 'NL91ABNA0417164300',
    begunstigde: 'Ontvanger', idem: 'uit' + i }, lid.token), 'sepa').opdrachtId);
  // de rail zwijgt over de twee OUDSTE: die staan niet bij de acht nieuwste op de lijst
  await stopNet(srv.child);
  const bestand = path.join(TMP, 'db.json'), data = JSON.parse(fs.readFileSync(bestand, 'utf8'));
  for (const o of data.betaalOpdrachten) if (o.id === ids[0] || o.id === ids[1]) Object.assign(o, { status: 'ONBEKEND', misschienVerstuurd: true, volgendeAt: null });
  const uitgevoerd = data.betaalOpdrachten.find(o => o.id === ids[1]);
  fs.writeFileSync(bestand, JSON.stringify(data));
  srv = await startServer({ env: ENV });
  srv.base = srv.base.replace('127.0.0.1', 'localhost');
  const saldo = async () => ok(await api('bank/rekening', { iban }, lid.token), 'saldo').rekening.saldoCenten;
  const stand = async id => ok(await api('office/bank/opdrachten', { limit: 50 }, gedeeld), 'lijst').opdrachten.find(o => o.id === id).status;
  const voor = await saldo();

  browser = await pw.chromium.launch(browserOpties(pw));
  const fouten = [];
  async function plek(m) {   // een eigen browser met een eigen passkey
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([l, k]) => { localStorage.setItem('rtg_member_token', l); localStorage.setItem('rtg_office_token', k);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [m.token, m.kantoor]);
    const page = await ctx.newPage(); letOpFouten(page, fouten); page.setDefaultTimeout(20000);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal',
      hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await page.goto(srv.base + '/apps/passkeys.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#bNaam').fill('Virtuele vinger');
    await page.locator('#bMaak').click();
    await page.locator('#rtgHbWw').fill('Geheim123!');
    await page.getByRole('button', { name: 'Bevestig', exact: true }).click();
    await page.locator('#sleutels', { hasText: 'Virtuele vinger' }).waitFor();
    await page.goto(srv.base + '/apps/kantoren.html?kamer=bank', { waitUntil: 'domcontentloaded' });
    await page.locator('#bankAfstem [data-afst]').first().waitFor();
    return page;
  }
  const [a, b] = [await medewerker('a'), await medewerker('b')];
  const pa = await plek(a), rij = id => pa.locator('#bankAfstem [data-afst="' + id + '"]');
  assert.equal(await pa.locator('#bankAfstem [data-afst]').count(), 2, 'ook de oudste twee staan er');
  if (process.env.AFSTEM_BEELD) await pa.locator('#bankAfstem').screenshot({ path: process.env.AFSTEM_BEELD });

  // leeg versturen gaat niet weg, en zegt wat er mist
  await rij(ids[0]).locator('[data-afstem]').click();
  assert.match(await pa.locator('#melding').textContent(), /Kies eerst of de bank/);

  // 1. niet uitgevoerd: klaarzetten beweegt niets, de tweede handtekening wel
  const klaar = async id => Promise.all([pa.waitForResponse(r => /opdrachten\/afstemming$/.test(r.url()) && r.status() === 200), rij(id).locator('[data-afstem]').click()]);
  await rij(ids[0]).locator('[data-veld=uitspraak]').selectOption('niet-uitgevoerd');
  await rij(ids[0]).locator('[data-veld=bron]').fill('afschrift 12, regel 4');
  await klaar(ids[0]);
  assert.equal(await saldo(), voor, 'er bewoog nog niets');
  const pb = await plek(b);
  const teken = async () => Promise.all([pb.waitForResponse(r => /handtekening\/bevestig$/.test(r.url()) && r.status() === 200), pb.locator('#bankTweedeHand [data-tekenen]').first().click()]);
  await teken();
  assert.equal(await saldo(), voor + 500, 'het geld kwam precies een keer terug');
  assert.equal(await stand(ids[0]), 'TERUGGEBOEKT');

  // 2. wel uitgevoerd, overgenomen uit een afschriftbestand van de bank
  const camt = '<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt><Id>1</Id><Acct><Id><IBAN>NL91ABNA0417164300</IBAN></Id></Acct>' +
    [['OPBD', '100.00'], ['CLBD', '94.99']].map(([c, n]) => '<Bal><Tp><CdOrPrtry><Cd>' + c + '</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">' + n + '</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2027-01-10</Dt></Dt></Bal>').join('') +
    '<Ntry><Amt Ccy="EUR">5.01</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2027-01-10</Dt></BookgDt><NtryDtls><TxDtls><Refs><EndToEndId>' + uitgevoerd.ledgerRef + '</EndToEndId></Refs></TxDtls></NtryDtls></Ntry></Stmt></BkToCstmrStmt></Document>';
  await pa.reload({ waitUntil: 'domcontentloaded' });
  await rij(ids[1]).waitFor();
  await pa.locator('#bankAfMaand').fill('2027-01');
  await pa.locator('#bankAfBestand').setInputFiles({ name: 'januari.xml', mimeType: 'text/xml', buffer: Buffer.from(camt) });
  await pa.locator('#bankAfBtn').click();
  await pa.locator('[data-neem="' + ids[1] + '"]').click();
  assert.equal(await rij(ids[1]).locator('[data-veld=bedrag]').inputValue(), '5,01');
  assert.equal(await stand(ids[1]), 'ONBEKEND', 'overnemen vult in en verstuurt niets');
  await klaar(ids[1]);
  await pb.reload({ waitUntil: 'domcontentloaded' });
  await pb.locator('#bankTweedeHand [data-tekenen]').first().waitFor();
  const tussen = await saldo();
  await teken();
  assert.equal(await stand(ids[1]), 'AFGEWIKKELD');
  assert.equal(await saldo(), tussen, 'een bevestigde betaling geeft niets terug');
  assert.deepEqual(fouten, [], 'geen scriptfouten');
});
