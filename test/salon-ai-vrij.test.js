/* De videoroute moet in de harde no-AI-stand een maker naar handmatige cues
   leiden, niet naar een 5xx. Dezelfde video moet daarna met eigen tijdregels
   gewoon geplaatst kunnen worden. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-salon-ai-vrij-'));
let srv;

async function verzoek(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: {
    'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
  }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1' } });
});

test.after(async () => {
  await stop(srv);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('een Salon-video krijgt zonder AI een handmatige ondertitelkaart en kan daarna geplaatst worden', async () => {
  const uniek = String(Date.now()).slice(-8);
  const lid = await verzoek('/api/auth/register', { name: 'Handmatige Salon', email: 'salon-' + uniek + '@voorbeeld.test',
    phone: '06' + uniek, password: 'geheim123', geboortedatum: '1990-03-03', tier: 'rtg' });
  assert.equal(lid.status, 200, JSON.stringify(lid.body));

  const videoBytes = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(128, 7)]);
  const upload = await fetch(srv.base + '/api/salon/media', { method: 'POST', headers: {
    Authorization: 'Bearer ' + lid.body.token, 'Content-Type': 'video/webm'
  }, body: videoBytes });
  const video = await upload.json();
  assert.equal(upload.status, 200, JSON.stringify(video));

  const automatisch = await verzoek('/api/salon/ondertitels', { uploadId: video.uploadId, duurS: 5 }, lid.body.token);
  assert.equal(automatisch.status, 409, JSON.stringify(automatisch.body));
  assert.equal(automatisch.body.ai, false, JSON.stringify(automatisch.body));
  assert.equal(automatisch.body.modus, 'handmatig', JSON.stringify(automatisch.body));
  assert.equal(automatisch.body.werkkaart.uitvoering, 'handmatig', JSON.stringify(automatisch.body));

  const handmatig = await verzoek('/api/salon/ondertitels', { uploadId: video.uploadId, duurS: 5,
    regels: [{ van: 0, tot: 4, tekst: 'Welkom in de handmatige videoroute.' }] }, lid.body.token);
  assert.equal(handmatig.status, 200, JSON.stringify(handmatig.body));
  assert.equal(handmatig.body.status, 'handmatig', JSON.stringify(handmatig.body));

  const plaats = await verzoek('/api/salon/plaats', { tekst: 'Video met eigen tijdregels.',
    media: [{ uploadId: video.uploadId, alt: 'Korte video met handmatige ondertiteling' }] }, lid.body.token);
  assert.equal(plaats.status, 200, JSON.stringify(plaats.body));
  assert.deepEqual(plaats.body.post.media[0].ondertitels,
    [{ van: 0, tot: 4, tekst: 'Welkom in de handmatige videoroute.' }]);
});

test('de Salon verbergt automatische ondertiteling in de harde stand en houdt de tijdregelbaan open', () => {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'public', 'apps', 'salon.html'), 'utf8');
  assert.match(bron, /aiVrijeWerkmodus/);
  assert.match(bron, /Automatisch uit: schrijf de tijdregels zelf/);
  assert.match(bron, /Schrijf tijdregels of kies geen gesproken tekst/);
  assert.match(bron, /m\.stil\|\|aiVrijeWerkmodus\(\)\?'disabled':''/);
});
