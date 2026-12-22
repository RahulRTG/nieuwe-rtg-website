/* RTG_SECRET_KEY VERVANGEN: WAT ER DAARNA DICHT MOET, OPEN MOET, EN WAT HET MOET ZEGGEN.

   Een draaiende server krijgt een andere sleutel op dezelfde datamap. Alles hieronder
   loopt via echte verzoeken op een echte server en een echte SQLite-opslag.

   Wat hier niet mag sneuvelen:
   1. het stille codewoord zegt dat het niet meer werkt. De afdruk hangt aan de sleutel,
      dus na de wissel slaat de zin geen alarm; het scherm bleef "ingesteld" zeggen en
      een lid merkt dat pas op het moment dat het erop aankomt.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
   - in codewoord.js `vervallen` altijd false -> toets 1 ZAKT (RAAK)

   Draai: node --test test/sessiesleutel.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stopNet } = require('./helper');

const sleutel = () => crypto.randomBytes(32).toString('hex');
const [S1, S2, KLUIS, OPSLAG] = [sleutel(), sleutel(), sleutel(), sleutel()];
const MAP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sessiesleutel-'));
const omgeving = geheim => ({ RTG_DATA_DIR: MAP, RTG_SECRET_KEY: geheim, RTG_VAULT_KEY: KLUIS, RTG_ENC_KEY: OPSLAG, RTG_ENC_RING: '',
  RTG_BEARER_RING: '', RTG_STORE: 'sqlite', DATABASE_URL: '', PG_URL: '', REDIS_URL: '', SMTP_URL: '', RTG_DEMO: '0', RTG_ENV_FILE: '' });

let srv = null;
async function herstart(geheim) {
  if (srv) await stopNet(srv.child);
  srv = null;
  srv = await startServer({ env: omgeving(geheim) });
}
async function vraag(pad, lijf, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', signal: AbortSignal.timeout(15000), body: JSON.stringify(lijf || {}),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const WACHTWOORD = 'geheim123';
let teller = 0;
async function lid() {
  const email = 'sleutel' + (teller += 1) + '@voorbeeld.test';
  const r = await vraag('/api/auth/register', { name: 'Sleutel Lid', email, phone: '061234500' + teller,
    password: WACHTWOORD, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { email, token: r.body.token };
}
const inloggen = async wie => (await vraag('/api/auth/login', { email: wie.email, password: WACHTWOORD })).body.token;

test.after(async () => {
  if (srv) await stopNet(srv.child);
  try { fs.rmSync(MAP, { recursive: true, force: true }); } catch (e) { /* opruimen mag de uitslag niet maken */ }
});

test('1. het stille codewoord zegt na een andere sleutel dat het niet meer werkt', async () => {
  await herstart(S1);
  const ik = await lid(), zin = 'staat de blauwe fiets binnen';
  assert.equal((await vraag('/api/veiligheid/kring/mail', { adres: 'zus@voorbeeld.test' }, ik.token)).status, 200);
  assert.equal((await vraag('/api/veiligheid/codewoord/zet', { zin }, ik.token)).status, 200);

  await herstart(S1);
  const zelfde = (await vraag('/api/veiligheid/codewoord', {}, ik.token)).body.stand;
  assert.equal(zelfde.ingesteld, true, 'een gewone herstart verandert niets');
  assert.equal((await vraag('/api/veiligheid/codewoord/proef', { tekst: zin }, ik.token)).body.raak, true);

  await herstart(S2);
  assert.equal((await vraag('/api/veiligheid/codewoord', {}, ik.token)).status, 401, 'het oude lid-token is met de sleutel vervallen');
  const token = await inloggen(ik);
  const { stand } = (await vraag('/api/veiligheid/codewoord', {}, token)).body;
  assert.equal(stand.ingesteld, false, 'een zin die niets meer herkent mag niet als ingesteld op het scherm staan');
  assert.equal(stand.vervallen, true);
  assert.equal(stand.aan, false);
  assert.equal((await vraag('/api/veiligheid', {}, token)).body.codewoord.vervallen, true, 'ook het voorblad zegt het');
  assert.equal((await vraag('/api/veiligheid/codewoord/schakel', { aan: true }, token)).status, 404, 'een vervallen zin is niet aan te zetten');
  assert.equal((await vraag('/api/veiligheid/codewoord/proef', { tekst: zin }, token)).status, 404);

  assert.equal((await vraag('/api/veiligheid/codewoord/zet', { zin }, token)).status, 200);
  assert.equal((await vraag('/api/veiligheid/codewoord', {}, token)).body.stand.ingesteld, true);
  assert.equal((await vraag('/api/veiligheid/codewoord/proef', { tekst: zin }, token)).body.raak, true, 'opnieuw ingesteld werkt hij weer');
});
