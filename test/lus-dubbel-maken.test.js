'use strict';
/* EEN DUBBELTIK MAAKT ER EEN. Dertien "maak"-routes gaven bij twee gelijke oproepen
   zonder sleutel een tweede incident, post, voertuig of product; de schermen sturen
   geen sleutel mee. De verklaring staat in server/lib/idemsleutels-lusdubbel.js.
   Per route: twee gelijke oproepen geven hetzelfde ding terug, een andere inhoud
   geeft een nieuw.
   Draai: node --test test/lus-dubbel-maken.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop } = require('./helper');

let srv;
const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const inlog = async (code) => {
  const baas = (await post('/api/supplier/roster', { code })).body.staff.find(m => m.role === 'manager');
  return (await post('/api/supplier/login', { code, staffId: baas.id, pin: '1234' })).body.token;
};

test.before(async () => { srv = await startServer({ env: { SMTP_URL: '' } }); });
test.after(() => stop(srv));

const HUIS = { titel: 'Dubbelhuis', plaats: 'Haarlem', type: 'appartement', prijs: 120, maxGasten: 2 };
const ROUTES = [
  ['/api/kmar/incident', 'KMAR', 'incident', { zone: 'Terminal', soort: 'verdacht-gedrag', tekst: 'Koffer zonder eigenaar' }, { tekst: 'Tweede koffer' }],
  ['/api/supplier/hulp/melding/maak', 'GUARDIA', 'melding', { tekst: 'Vaartuig in nood', plek: 'Es Vedra', prio: 1 }, { tekst: 'Ander vaartuig' }],
  ['/api/supplier/beveiliging/pda/incident', 'AEGIS', 'incident', { soort: 'melding', tekst: 'Hek open' }, { tekst: 'Raam open' }],
  ['/api/supplier/beveiliging/post', 'AEGIS', 'post', { naam: 'Poort Dubbel', adres: 'Kade 1' }, { naam: 'Poort Zuid' }],
  ['/api/supplier/def/eenheid/maak', 'GARNIZOEN', 'eenheid', { naam: 'Alfa', soort: 'peloton', sterkte: 30 }, { naam: 'Bravo' }],
  ['/api/supplier/def/oefening/maak', 'GARNIZOEN', 'oefening', { naam: 'Nachtmars', wanneer: '2027-02-01' }, { naam: 'Dagmars' }],
  ['/api/supplier/groothandel/product', 'MERCABIZA', 'product', { naam: 'Dubbelolie', eenheid: 'doos', inkoopPrijs: 10 }, { naam: 'Dubbelazijn' }],
  ['/api/supplier/mob/voertuig', 'MKKX', 'asset', { categorie: 'taxi', naam: 'Wagen', registratie: 'AB-12-CD' }, { registratie: 'AB-12-CE' }],
  ['/api/supplier/retail/collectie', 'MAISON', 'collectie', { naam: 'Dubbel', seizoen: 'SS', jaar: 2027 }, { jaar: 2028 }],
  ['/api/supplier/thuis/huis', 'HOSHI', 'huis', { huis: HUIS }, { huis: { ...HUIS, titel: 'Ander huis' } }],
  ['/api/sport/moment/maak', 'FCRTG', 'moment', { tekst: 'Wij wonnen' }, { tekst: 'Wij wonnen weer' }],
  ['/api/sport/team/maak', 'FCRTG', 'team', { naam: 'Jeugd 1', categorie: 'jeugd' }, { naam: 'Jeugd 2' }],
  ['/api/sport/wedstrijd/maak', 'FCRTG', 'wedstrijd', { tegenstander: 'Rood-Wit', datum: '2027-03-01', tijd: '14:00' }, { tijd: '16:00' }]
];

for (const [pad, code, veld, lijf, anders] of ROUTES) {
  test(pad + ': twee gelijke oproepen geven er een', async () => {
    const tok = await inlog(code);
    const [a, b] = await Promise.all([post(pad, lijf, tok), post(pad, lijf, tok)]);
    assert.equal(a.status, 200, JSON.stringify(a.body).slice(0, 200));
    assert.equal(b.status, 200, JSON.stringify(b.body).slice(0, 200));
    assert.ok(a.body[veld].id, 'het gemaakte ding heeft een nummer');
    assert.equal(b.body[veld].id, a.body[veld].id, 'de tweede tik maakte een tweede');
    const c = await post(pad, { ...lijf, ...anders }, tok);
    assert.equal(c.status, 200, JSON.stringify(c.body).slice(0, 200));
    assert.notEqual(c.body[veld].id, a.body[veld].id, 'een andere inhoud is een nieuwe');
  });
}

test('dezelfde nieuwe afspraak twee keer bewaren geeft er een', async () => {
  const u = Date.now().toString().slice(-8);
  const lid = (await post('/api/auth/register', { name: 'Dubbel Tik', email: 'dt' + u + '@x.nl', phone: '068' + u.slice(1),
    password: 'geheim123', geboortedatum: '1986-05-05', tier: 'rtg', pasApp: 'rtg' })).body.token;
  const lijf = { titel: 'Tandarts', datum: '2027-02-03', tijd: '10:00' };
  const [a, b] = await Promise.all([post('/api/agenda/bewaar', lijf, lid), post('/api/agenda/bewaar', lijf, lid)]);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(b.body.id, a.body.id, 'de tweede tik maakte een tweede afspraak');
  assert.notEqual((await post('/api/agenda/bewaar', { ...lijf, tijd: '11:00' }, lid)).body.id, a.body.id);
});

test('dezelfde opdracht aan de boerderijassistent voert een keer uit', async () => {
  const tok = await inlog('CANFERRER');
  const dieren = async () => { const r = (await post('/api/supplier/boerderij/overzicht', {}, tok)).body; return JSON.stringify(r).match(/"aantal":4321\b/g) || []; };
  const vraag = { vraag: 'voeg 4321 schapen toe' };
  const [a] = await Promise.all([post('/api/supplier/boerderij/ai', vraag, tok), post('/api/supplier/boerderij/ai', vraag, tok)]);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal((await dieren()).length, 1);
});

test('een voertuig bijwerken voert altijd uit, ook als het hetzelfde lijkt', async () => {
  const tok = await inlog('MKKX');
  const { asset } = (await post('/api/supplier/mob/voertuig', { categorie: 'taxi', naam: 'Wissel' }, tok)).body;
  for (const naam of ['Een', 'Twee', 'Een'])
    assert.equal((await post('/api/supplier/mob/voertuig', { id: asset.id, naam }, tok)).body.asset.naam, naam);
});
