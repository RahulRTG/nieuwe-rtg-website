'use strict';
/* DE LUSWERELDEN LANGS DE ECHTE SERVER (scripts/lib/idemwereld-lus-*.js): elke keten
   levert de herhaalproef een vers object, zodat de eerste oproep werkelijk werk doet.
   Er staat hier geen oordeel per route vast behalve dat er gemeten is en dat de
   herhaling geen tweede keer werk deed.
   Draai: node --test test/idemwereld-lus.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, maakBetaaldRtgTestaccount, keurLidGoed } = require('./helper');
const { voorzieningVoor } = require('../scripts/lib/idemwereld');
const { draaiIdemproef } = require('../scripts/lib/idemproef');
const { zetActoren } = require('../scripts/lib/idemactoren');
const { WACHTWOORD } = require('../scripts/lib/proeftoestel');

const WERELDEN = ['rit', 'eten', 'markt', 'zaak', 'rtf', 'thuis', 'kantoor', 'concern', 'kring', 'stad', 'bureau', 'leren', 'media', 'gezin',
  'werkplek', 'stadwerk', 'tafel', 'samen', 'dossier', 'prive', 'mall', 'avond', 'huis', 'huisdagen',
  'klas', 'schoolbureau', 'schoolbalie'];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-idemlus-'));
const tokens = {};
let srv, wereld;

async function post(pad, lijf, token, koppen) {
  const r = await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(lijf || {}),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(koppen || {}) } });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
async function lid(naam, nr) {
  const email = 'idemlus' + nr + '@example.test';
  const r = await post('/api/auth/register', { name: naam, email, phone: '061234560' + nr, password: WACHTWOORD, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  maakBetaaldRtgTestaccount(TMP, email);
  return { token: r.data.token, email, codenaam: r.data.state.user.codename };
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DEMO: '1', RTG_DATA_DIR: TMP } });
  for (const code of ['KIKUNOI', 'MKKX', 'MERCABIZA', 'TERRAMAR']) {
    const baas = (await post('/api/supplier/roster', { code })).data.staff.find(s => s.role === 'manager');
    tokens['zaak:' + code] = (await post('/api/supplier/login', { code, staffId: baas.id, pin: '1234' })).data.token;
    assert.ok(tokens['zaak:' + code], code);
  }
  tokens['lid-lifestyle'] = (await post('/api/login', { tier: 'lifestyle' })).data.token;
  // een school bestaat pas na goedkeuring door een mens op kantoor
  const eigenaar = await post('/api/auth/login', { login: 'Rahul', password: 'Imran' });
  tokens.boardroom = (await post('/api/account/start', { rol: 'kantoor' }, eigenaar.data.token)).data.token;
  assert.ok(tokens.boardroom, 'een kantoorsessie');
  const mensen = [];
  for (const [i, n] of ['Klant', 'Ander', 'Werker'].entries()) mensen.push(await lid(n + ' Proef', i));
  // wie met RTG Pay betaalt heeft een gekeurd paspoort, ook hier
  await keurLidGoed(srv.base, mensen[0].token, mensen[0].codenaam, '1990-01-01');
  const uit = await zetActoren({ post, tokens, klant: mensen[0], ander: mensen[1], werker: mensen[2] });
  assert.deepEqual(uit.gemist.filter(m => !m.startsWith('proefburger')), []);
  wereld = { staf: uit.staf, kijk: (pad, tok) => fetch(srv.base + pad, { headers: { Authorization: 'Bearer ' + tok } }).then(r => r.json()) };
  Object.assign(tokens, { member: mensen[0].token, supplier: tokens['zaak:KIKUNOI'] });
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('elke voorziening hoort bij een schrijfroute die bestaat, en geen twee werelden claimen dezelfde', () => {
  const bekend = new Set(require('../IDEMPROEF.json').perRoute.map(r => r.pad));
  const bron = (map) => fs.readdirSync(map, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? bron(path.join(map, e.name)) : e.name.endsWith('.js') ? [fs.readFileSync(path.join(map, e.name), 'utf8')] : []);
  const routes = bron(path.join(__dirname, '..', 'server', 'routes')).join('\n');
  const gezien = new Map();
  for (const naam of WERELDEN) {
    const paden = Object.keys(require('../scripts/lib/idemwereld-lus-' + naam)(() => 'x'));
    assert.ok(paden.length > 3, naam);
    for (const pad of paden) {
      assert.equal(gezien.get(pad), undefined, pad + ' staat in twee werelden');
      gezien.set(pad, naam);
      assert.ok(bekend.has(pad) || routes.includes("'" + pad + "'"), pad + ' bestaat niet als route');
      assert.equal(typeof voorzieningVoor(pad), 'function', pad + ' is niet aangesloten');
    }
  }
});

for (const pad of [
  '/api/supplier/inkoop/annuleer', '/api/supplier/inkoop/keur', '/api/supplier/groothandel/keuring', '/api/supplier/inkoop/akkoord',
  '/api/supplier/handel/betalen', '/api/supplier/handel/erkennen', '/api/supplier/handel/betwisten',
  '/api/vracht/weiger', '/api/supplier/vracht/antwoord',
  '/api/supplier/contract/weiger', '/api/staff/klok/beoordeel',
  '/api/thuis/huis', '/api/thuis/betaal', '/api/reservering/betaal', '/api/thuis/host/annuleer', '/api/supplier/thuis/annuleer', '/api/supplier/reservering/annuleer',
  '/api/supplier/eten/weiger', '/api/gast/eten/annuleer',
  '/api/member/leren/sessie-antwoord', '/api/bestanden/herstel', '/api/muziek/uitgave/reageer', '/api/clips/knip',
  '/api/foundation/markt/deal/hier', '/api/rtf/kantoorpakket/terug', '/api/supplier/markt/deal/voorstel',
  '/api/supplier/horeca/pas/uit', '/api/supplier/horeca/rekening/verdeel', '/api/member/rtmail/antwoord', '/api/supplier/rtmail/sluimer',
  '/api/comm/wis', '/api/member/spel/naspelen', '/api/member/spel/praat-stuur',
  '/api/member/rechterhand/reis/item/weg', '/api/member/bureau/twin/beurt', '/api/mall/aanvraag/kies', '/api/supplier/event/checkin',
  '/api/foundation/gezin/klus/keur', '/api/foundation/gezin/uitnodiging/accepteer', '/api/foundation/gezin/ochtend/vink',
  '/api/foundation/school/toets/cijfer', '/api/foundation/school/overdracht/ophalen', '/api/foundation/school/rapport/stel-vast'
]) {
  test(pad + ': de keten staat en de herhaling doet het werk geen tweede keer', async () => {
    const uit = await draaiIdemproef({ post, tokenVoor: r => tokens[r] || null, lijfVoor: () => ({}), voorzieningVoor, wereld,
      routes: [{ methode: 'POST', pad, rol: /^\/api\/(foundation|rtf)\//.test(pad) ? null : pad.startsWith('/api/supplier/') || pad.startsWith('/api/staff/') ? 'supplier' : 'member' }] });
    const rij = uit.perRoute['POST ' + pad];
    assert.equal(rij.voorziening && rij.voorziening.stand, 'gelukt', JSON.stringify(rij.voorziening));
    assert.equal(rij.statussen[0], 200, rij.hindernis || rij.reden);
    assert.equal(rij.idempotentie, 'beschermd', rij.reden);
  });
}
