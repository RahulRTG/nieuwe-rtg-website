/* EEN TERUGKOOP BOVEN DE 5.000 EURO, VAN BEGIN TOT EIND.

   Besluit eigenaar, 29 december 2026: RTG boekt zelf terug, veilig en
   misbruikbestendig. Op een echte server, met echte passkeyceremonies: de
   gedeelde code komt er niet in, drie verschillende mensen zijn nodig, en het
   geld landt een keer, op de RTG Rekening van het lid.

   De bedenktijd duurt veertien dagen; het ticket staat daarom al in de opslag
   voordat de server start. Draai los: node --test test/assets-terugkoop.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, stopNet, kantoorKoppelBody, keurLidGoed, kantoorAlsPersoon, maakBetaaldRtgTestaccount, laadPlaywright, geenBrowser } = require('./helper');
const { kantoorPasskey } = require('./kantoorpasskey');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-terugkoop-'));
const ENV = { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'TERUGKOOP-1', RTG_STORE: 'json' };
let srv, pk;
const api = (pad, body, token) => fetch(srv.base + '/api/' + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const ok = (r, wat) => { assert.equal(r.status, 200, wat + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const telefoon = () => '06' + String(10000000 + Math.floor(Math.random() * 8e7));

async function nieuw(naam) {
  const email = naam + Date.now() + '@voorbeeld.test';
  const r = ok(await api('auth/register', { name: 'Proef ' + naam, email, phone: telefoon(), password: 'Geheim123!', geboortedatum: '1990-01-01', pasApp: 'rtg' }), 'account');
  return { email, token: r.token, codenaam: r.state.user.codename };
}
async function medewerker(naam) {
  const m = await nieuw(naam);
  ok(await api('account/koppel', await kantoorKoppelBody(srv.base, m.token), m.token), 'kantoorrol');
  m.kantoor = ok(await api('account/start', { rol: 'kantoor' }, m.token), 'kantoor').token;
  m.sleutel = await pk.zet(m.token, 'Geheim123!');
  m.vinger = (loket, body) => pk.ceremonie(m.sleutel, '/api/office/' + loket, body, m.kantoor);
  return m;
}
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('drie mensen, een betaling, op de rekening van het lid', async () => {
  srv = await startServer({ env: ENV });
  const lid = await nieuw('lid');
  maakBetaaldRtgTestaccount(TMP, lid.email);
  await keurLidGoed(srv.base, lid.token, lid.codenaam, '1990-01-01');
  const villa = ok(await api('assets', {}, lid.token), 'aanbod').assets.find(a => a.soort === 'villa');
  const waarde = villa.ticketWaarde;
  assert.ok(waarde > 5000, 'boven wat RTG Pay per keer boekt');
  await stopNet(srv.child);
  const bestand = path.join(TMP, 'db.json');
  const data = JSON.parse(fs.readFileSync(bestand, 'utf8'));
  const { DatabaseSync } = require('node:sqlite');
  const kluis = new DatabaseSync(path.join(TMP, 'rtg.db'));
  const key = 'user-' + kluis.prepare('SELECT max(id) AS id FROM users').get().id; kluis.close();
  for (const id of ['t1', 't2']) data.assetTickets.push({ id, assetId: villa.id, assetNaam: villa.naam, smaak: 'asset', status: 'actief', key,
    codenaam: lid.codenaam, tier: 'rtg', prijs: waarde, vervaltOp: '2036-01-01', at: '2026-01-01T00:00:00.000Z', akkoord: '2026-01-01T00:00:00.000Z',
    betalingId: null, overname: { slot: 'proef-' + id, centen: waarde * 100, feeCenten: 0 } });
  fs.writeFileSync(bestand, JSON.stringify(data));
  srv = await startServer({ env: ENV });
  pk = kantoorPasskey(srv.base);
  const uit = ok(await api('asset/uitstap', { ticketId: 't1' }, lid.token), 'uitstappen');
  assert.equal(uit.soort, 'terugkoop-aangevraagd');
  const verzoekId = uit.verzoek.id, vraag = { verzoekId, besluit: 'uitbetalen' };

  const gedeeld = ok(await api('office/login', { code: ENV.OFFICE_CODE }), 'gedeelde code').token;
  for (const pad of ['/api/office/asset/terugkoop', '/api/office/asset/terugkoop/opties', '/api/office/asset/terugkoop/risico',
    '/api/office/asset/terugkoop/risico/opties', '/api/office/asset/terugkoop/risico/open', '/api/office/asset/waarde'])
    assert.equal((await api(pad.slice(5), vraag, gedeeld)).status, 403, 'de gedeelde code: ' + pad);

  const [a, b, c] = [await medewerker('a'), await medewerker('b'), await medewerker('c')];
  const zonder = await api('office/asset/terugkoop', vraag, a.kantoor);
  assert.equal(zonder.status, 409, JSON.stringify(zonder.body)); assert.match(zonder.body.error, /RTG Rekening/, 'eerst een rekening');
  ok(await api('office/bank/leden', { aan: true, naam: 'RTG' }, await kantoorAlsPersoon(srv.base)), 'ledenbank');
  ok(await api('bank/akkoord', {}, lid.token), 'rekening');
  const saldo = async () => ok(await api('bank/overzicht', {}, lid.token), 'bank').rekeningen.reduce((s, r) => s + r.saldoCenten, 0);
  const voor = await saldo();

  assert.equal((await api('office/asset/terugkoop', vraag, a.kantoor)).status, 401, 'zonder passkey');
  const een = ok(await api('office/asset/terugkoop', { ...vraag, ...await a.vinger('asset/terugkoop/opties', vraag) }, a.kantoor), 'aanvraag');
  assert.equal(een.wachtOpRisico, true);
  const voornemen = een.voornemen.id, reden = 'Taxatie en betaling nagekeken, klopt.';
  assert.deepEqual(ok(await api('office/asset/terugkoop/risico/open', {}, b.kantoor), 'risicolijst').open, [{ voornemen, verzoekId, centen: waarde * 100 }]);
  const zelfRisico = await api('office/asset/terugkoop/risico', { voornemen, reden, ...await a.vinger('asset/terugkoop/risico/opties', { voornemen }) }, a.kantoor);
  assert.equal(zelfRisico.status, 403, 'de aanvrager neemt niet zelf het risico');
  const twee = ok(await api('office/asset/terugkoop/risico', { voornemen, reden, ...await b.vinger('asset/terugkoop/risico/opties', { voornemen }) }, b.kantoor), 'risico');
  const id = twee.aanvraag.id;
  const teken = async m => api('office/bank/handtekening/bevestig', { id, ...await m.vinger('bank/handtekening/opties', { id }) }, m.kantoor);
  assert.equal((await teken(a)).status, 403, 'de aanvrager tekent niet');
  assert.ok((await teken(b)).status >= 400, 'wie het risico nam, tekent niet ook');
  assert.equal(await saldo(), voor, 'er bewoog nog niets');

  /* Weigering van b mag de weg niet voorgoed sluiten of iets boeken; c rondt af. */
  let slot = await teken(c);
  if (slot.status !== 200) assert.fail('de derde mens kon niet afronden: ' + JSON.stringify(slot.body).slice(0, 400));
  assert.equal(await saldo() - voor, waarde * 100, 'precies het bedrag, op de rekening');
  assert.ok((await teken(c).catch(() => ({ status: 409 }))).status >= 400, 'een tweede keer tekenen');
  assert.equal(await saldo() - voor, waarde * 100, 'een keer');
  const pos = ok(await api('asset/mijn', {}, lid.token), 'posities').posities.find(p => p.assetId === villa.id);
  assert.equal(pos.tickets, 1);

  // het tweede ticket: afwijzen met een reden, en het lid houdt het
  const v2 = ok(await api('asset/uitstap', { ticketId: 't2' }, lid.token), 'tweede').verzoek.id;
  assert.equal((await api('office/asset/terugkoop', { verzoekId: v2, besluit: 'afgewezen', reden: 'kort' }, a.kantoor)).status, 400);
  ok(await api('office/asset/terugkoop', { verzoekId: v2, besluit: 'afgewezen', reden: 'Op verzoek van het lid zelf.' }, a.kantoor), 'afwijzen');
  assert.equal(ok(await api('asset/mijn', {}, lid.token), 'posities').posities[0].asset, 1);
});
