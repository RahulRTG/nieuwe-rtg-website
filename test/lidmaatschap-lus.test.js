/* DE LUS VAN EEN LIDMAATSCHAP: het besluit, de termijnen, de verlenging en het bewijsstuk,
   langs de echte routes. Bij elke stap hoort de aanvrager het, en een tweede klik doet niets.
   Draai los: node --test test/lidmaatschap-lus.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { randomUUID } = require('node:crypto');
const { startServer, stopHard, kantoorAlsPersoon } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lidlus-'));
let srv, office, n = 0;
async function api(pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(srv.base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
async function lid() {
  const u = 'lus' + Date.now().toString(36) + (++n);
  const r = await api('/api/auth/register', { name: 'Lid ' + u, email: u + '@x.nl', phone: '061234' + String(1000 + n),
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.ok(r.body.token, JSON.stringify(r.body));
  return r.body.token;
}
async function vraagAan(token, extra) {
  const r = await api('/api/aanmelding/aanvraag', Object.assign({ idem: randomUUID(), pas: 'rtg', naam: 'Lid Lus', contact: 'lus@x.nl' }, extra), token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.ontvangst.aanvraagId;
}
const bel = async t => (await api('/api/notifications', {}, t)).body.notifications || [];
const met = async (t, titel) => (await bel(t)).filter(x => x.title === titel);

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  office = await kantoorAlsPersoon(srv.base, 'RTG-OFFICE');
  assert.ok(office);
});
test.after(async () => { await stopHard(srv.child); fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });

test('geaccepteerd: bericht, termijnen, aftekenen en een jaar erbij', async () => {
  const t = await lid(), id = await vraagAan(t);
  assert.equal((await api('/api/mijn/aanmelding', {}, t)).body.aanmeldingen[0].status, 'in behandeling');
  assert.equal((await api('/api/aanmelding/beslis', { id, besluit: 'geaccepteerd', notitie: 'interne notitie' }, office)).status, 200);
  assert.equal((await api('/api/aanmelding/beslis', { id, besluit: 'geaccepteerd' }, office)).status, 409);
  const b = await met(t, 'Aanmelding geaccepteerd');
  assert.equal(b.length, 1, 'een bericht, ook na een tweede klik');
  assert.doesNotMatch(JSON.stringify(b), /interne notitie/);

  let abo = (await api('/api/mijn/abonnement', {}, t)).body.abonnement;
  assert.equal(abo.termijnen.length, 12);
  assert.equal(abo.termijnen.filter(x => x.stand === 'open').length, 1, 'de eerste termijn staat open');
  const wacht = async () => ((await api('/api/aanmelding/betalingen', { aandacht: true }, office)).body.lidmaatschappen || []).find(l => l.aanmeldingId === id);
  assert.equal((await wacht()).termijnen.find(x => x.open).maand, 1, 'het kantoor ziet hem staan');
  assert.equal((await api('/api/aanmelding/termijn-voldaan', { id, maand: 1 }, office)).status, 200);
  assert.equal((await api('/api/aanmelding/termijn-voldaan', { id, maand: 1 }, office)).status, 409);
  assert.equal(await wacht(), undefined, 'en daarna niet meer');
  abo = (await api('/api/mijn/abonnement', {}, t)).body.abonnement;
  assert.equal(abo.termijnen[0].stand, 'voldaan');
  assert.ok(abo.termijnen[0].voldaanOp);

  const einde = (await api('/api/aanmelding/betalingen', { aanmeldingId: id }, office)).body.lidmaatschappen[0].contract.einde;
  assert.equal((await api('/api/aanmelding/verleng', { id, einde, euro: 0 }, office)).status, 400, 'nul euro is geen prijs');
  const v = await api('/api/aanmelding/verleng', { id, einde, euro: '' }, office);
  assert.equal(v.status, 200, JSON.stringify(v.body));
  assert.equal((await api('/api/aanmelding/verleng', { id, einde, euro: '' }, office)).status, 409, 'een tweede klik verlengt geen tweede jaar');
  const na = (await api('/api/mijn/abonnement', {}, t)).body.abonnement;
  assert.equal(na.termijnen.length, 24);
  assert.equal(na.maandBedrag, abo.maandBedrag, 'leeg is ongewijzigd');
  assert.equal((await met(t, 'Lidmaatschap verlengd')).length, 1);
});

test('afgewezen: de aanvrager hoort het, zonder de notitie van het kantoor', async () => {
  const t = await lid(), id = await vraagAan(t);
  const r = await api('/api/aanmelding/beslis', { id, besluit: 'afgewezen', notitie: 'geheim' }, office);
  assert.equal(r.body.bericht, true);
  const b = await met(t, 'Aanmelding niet doorgegaan');
  assert.equal(b.length, 1);
  assert.doesNotMatch(b[0].body, /geheim/);
  const mijn = (await api('/api/mijn/aanmelding', {}, t)).body.aanmeldingen;
  assert.equal(mijn[0].status, 'afgewezen');
  assert.doesNotMatch(JSON.stringify(mijn), /geheim|door/);
  const ander = await lid();
  assert.deepEqual((await api('/api/mijn/aanmelding', {}, ander)).body.aanmeldingen, [], 'een ander ziet niets');
});

test('bewijsstuk: ontbreekt, ingediend, niet goed met een reden, opnieuw, gezien', async () => {
  const t = await lid(), id = await vraagAan(t, { pas: 'business', bedrijf: { naam: 'Opvang De Lus', type: 'kinderopvang', plaats: 'Utrecht' } });
  const stand = async () => (await api('/api/mijn/aanmelding', {}, t)).body.aanmeldingen[0].bewijs;
  assert.equal((await stand()).stand, 'ontbreekt');
  const wacht = async () => (await api('/api/aanmelding/bewijs/open', {}, office)).body.open.filter(x => x.id === id).length;
  assert.equal(await wacht(), 0);
  assert.equal((await api('/api/aanmelding/bewijs', { id, soort: 'LRK', nummer: '1' }, t)).status, 200);
  assert.equal((await stand()).stand, 'ingediend');
  assert.equal(await wacht(), 1);
  assert.equal((await api('/api/aanmelding/bewijs/weiger', { id, reden: 'Nummer klopt niet' }, t)).status, 401, 'niet voor een lid');
  assert.equal((await api('/api/aanmelding/bewijs/weiger', { id, reden: '' }, office)).status, 400);
  assert.equal((await api('/api/aanmelding/bewijs/weiger', { id, reden: 'Nummer klopt niet' }, office)).status, 200);
  assert.equal((await api('/api/aanmelding/bewijs/weiger', { id, reden: 'Nummer klopt niet' }, office)).status, 409);
  assert.equal((await api('/api/aanmelding/bewijs/teken', { id }, office)).status, 409, 'een afgewezen stuk teken je niet alsnog af');
  assert.match((await met(t, 'Bewijsstuk niet goed'))[0].body, /Nummer klopt niet\. Dien het opnieuw in/);
  assert.equal((await stand()).stand, 'afgewezen');
  assert.equal((await api('/api/aanmelding/bewijs', { id, soort: 'LRK', nummer: '123456789' }, t)).status, 200);
  assert.equal((await api('/api/aanmelding/bewijs/teken', { id }, office)).status, 200);
  assert.equal((await api('/api/aanmelding/bewijs/teken', { id }, office)).status, 409);
  assert.equal((await stand()).stand, 'gezien');
  assert.equal((await met(t, 'Bewijsstuk gezien')).length, 1);
  assert.equal(await wacht(), 0);
});
