/* NA EEN GEGRONDE MELDING (besluit eigenaar, 30 december 2026): waarschuwen, het sociale deel
   tijdelijk dicht, of een voorstel tot beëindigen. Langs de echte routes, met bezwaar bij een
   ander mens, elke stap twee keer, en met de klok vooruit voor wat vanzelf voorbijgaat. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { wachtOpWaarde, maakBetaaldRtgTestaccount } = require('./helper');
const lusFixture = require('./lib/lus-fixture');

const REDEN = 'Dreigende taal in een reactie.';
let f, melder, derde;
test.before(async () => { f = await lusFixture('maatregel'); melder = await f.lid('De Melder');
  // een derde medewerker, voor het bezwaar tegen een besluit van twee
  const h = require('./helper'), mens = await f.lid('Derde Medewerker');
  await f.ok('/api/account/koppel', await h.kantoorKoppelBody(f.base, mens.token), mens.token);
  derde = (await f.ok('/api/account/start', { rol: 'kantoor' }, mens.token)).token;
  const id = (await f.ok('/api/office/balie/zoek', { codenaam: mens.codenaam }, f.een)).treffers[0].id;
  await f.ok('/api/office/balie/zetel', { key: 'user-' + id }, f.een); });
test.after(() => f && f.klaar());

const rij = async t => (await f.ok('/api/office/moderatie', {}, t)).wachtrij;
const beslis = (soort, id, besluit, t, maatregel, reden = REDEN) => f.post('/api/office/moderatie/beslis', { soort, id, besluit, reden, maatregel }, t);
const post = async (wie, titel) => (await f.ok('/api/notifications', {}, wie.token)).notifications.filter(n => n.title === titel);
const pulse = async (wie, tekst) => { const r = await f.ok('/api/member/pulse/post', { tekst }, wie.token); return r.post.id; };
async function gemeld(wie, tekst = 'Een lelijk bericht') {
  const id = await pulse(wie, tekst); await f.ok('/api/member/pulse/meld', { id, reden: 'dreigt' }, melder.token); return id;
}
// voorbij de poort? Pulse zelf remt snel achter elkaar plaatsen (429); dat is geen schorsing
const dichtVoor = async wie => !!(await f.post('/api/member/pulse/post', { tekst: 'Hallo' }, wie.token)).body.socialeRust;
const uitLink = n => n.link.split('#bezwaar=maatregel.')[1];

test('1. schorsen: alleen het sociale deel dicht, met reden, bericht en bezwaar bij een ander', async () => {
  const lid = await f.lid('Gemeld Lid'), id = await gemeld(lid);
  assert.equal((await beslis('pulse', id, 'terugzetten', f.een, { soort: 'schorsing', dagen: 7 })).status, 400, 'niet gegrond, dan geen maatregel');
  assert.equal((await beslis('pulse', id, 'weghalen', f.een, { soort: 'schorsing', dagen: 3650 })).status, 400, 'alleen de vaste looptijden');
  assert.equal((await beslis('pulse', id, 'weghalen', f.een, { soort: 'verbannen' })).status, 400);
  assert.equal((await beslis('pulse', id, 'weghalen', f.een, { soort: 'schorsing', dagen: 7 }, 'kort')).status, 400, 'een reden is verplicht');
  assert.ok([401, 403].includes((await beslis('pulse', id, 'weghalen', melder.token, { soort: 'schorsing', dagen: 7 })).status), 'een lid beslist niet');
  assert.ok((await rij(f.een)).some(x => x.id === id), 'na al die weigeringen staat de melding nog open');

  const [a, b] = await Promise.all([1, 2].map(() => beslis('pulse', id, 'weghalen', f.een, { soort: 'schorsing', dagen: 7 })));
  assert.deepEqual([a.status, b.status].sort(), [200, 409], 'een dubbele klik is een maatregel');
  const m = await post(lid, 'Het sociale deel is tijdelijk dicht'); assert.equal(m.length, 1);
  assert.ok((await post(melder, 'Je melding is bekeken')).every(n => !/dicht|schors|waarschuw/i.test(n.body)), 'de melder hoort niet wat');

  const dicht = await f.post('/api/member/pulse/post', { tekst: 'Nog een' }, lid.token);
  // ZAKT OP: lid-auth.js zonder sociaalDicht
  assert.equal(dicht.status, 403); assert.match(dicht.body.error, /dicht tot/); assert.ok(dicht.body.socialeRust.tot);
  for (const pad of ['/api/comm/begin', '/api/member/connect', '/api/genootschap/richt-op', '/api/salon/plaats', '/api/clips/maak'])
    assert.ok((await f.post(pad, {}, lid.token)).body.socialeRust, pad + ' is dicht');
  for (const [pad, body] of [['/api/member/pulse/feed', { soort: 'ontdek' }], ['/api/service/bel/mijn', {}], ['/api/veiligheid/kring', {}], ['/api/notifications', {}], ['/api/mijn/abonnement', {}], ['/api/comm/inbox', {}]])
    assert.equal((await f.post(pad, body, lid.token)).status, 200, pad + ' blijft open');
  assert.equal((await f.post('/api/member/pulse/post', { tekst: 'Ik mag gewoon' }, melder.token)).status, 200, 'een ander merkt niets');

  const mid = uitLink(m[0]), stand = async () => (await f.ok('/api/bezwaar/stand', { soort: 'maatregel', id: mid }, lid.token)).besluit;
  assert.deepEqual([(await stand()).reden, (await stand()).maatregel.soort, (await stand()).magBezwaar], [REDEN, 'schorsing', true]);
  assert.equal((await f.post('/api/bezwaar/stand', { soort: 'maatregel', id: mid }, melder.token)).status, 404, 'van een ander');
  assert.equal((await f.post('/api/bezwaar', { soort: 'maatregel', id: mid, tekst: 'Dat was een citaat uit een film.' }, melder.token)).status, 404);
  await f.ok('/api/bezwaar', { soort: 'maatregel', id: mid, tekst: 'Dat was een citaat uit een film.' }, lid.token);
  assert.equal((await f.post('/api/bezwaar', { soort: 'maatregel', id: mid, tekst: 'Dat was een citaat uit een film.' }, lid.token)).status, 409);
  assert.equal((await rij(f.een)).find(x => x.id === mid).nietVoorU, true);
  assert.equal((await beslis('maatregel', mid, 'terugzetten', f.een)).status, 403, 'niet dezelfde medewerker');
  assert.equal((await beslis('maatregel', mid, 'terugzetten', f.twee, null, 'Het was echt een citaat.')).status, 200);
  assert.notEqual((await beslis('maatregel', mid, 'terugzetten', f.twee, null, 'Het was echt een citaat.')).status, 200);
  assert.equal(await dichtVoor(lid), false, 'meteen weer open');
  assert.equal((await stand()).uitkomst.teruggezet, true);
});

test('2. waarschuwen bij een gemelde persoon; een gezinsprofiel kan niet, en de uitvoer toont het', async () => {
  const lid = await f.lid('Gewaarschuwd Lid');
  const key = (await f.ok('/api/office/balie/zoek', { codenaam: lid.codenaam }, f.een)).treffers[0].id;
  await f.ok('/api/member/report', { key: 'user-' + key, reden: 'Scheldt mij uit' }, melder.token);
  const r = (await rij(f.een)).find(x => x.soort === 'persoon' && x.codenaam === lid.codenaam);
  assert.deepEqual(r.maatregelen, []);
  assert.equal((await beslis('persoon', r.id, 'afgehandeld', f.een, { soort: 'waarschuwing', dagen: 30 })).status, 200);
  assert.equal((await post(lid, 'Een waarschuwing van RTG')).length, 1);
  assert.match((await post(melder, 'Je melding is bekeken'))[0].body, /iets aan gedaan/);
  assert.equal((await f.post('/api/member/pulse/post', { tekst: 'Mag nog' }, lid.token)).status, 200, 'een waarschuwing sluit niets');
  const uit = (await f.ok('/api/privacy/export', {}, lid.token)).maatregelen;
  assert.deepEqual([uit.length, uit[0].soort, uit[0].reden, 'door' in uit[0]], [1, 'waarschuwing', REDEN, false]);
  await f.ok('/api/member/report', { key: 'user-' + key, reden: 'Weer' }, melder.token);
  assert.equal((await rij(f.een)).find(x => x.soort === 'persoon' && x.codenaam === lid.codenaam).maatregelen[0].soort, 'waarschuwing', 'zichtbaar, en er gebeurt niets vanzelf');
  assert.equal((await f.post('/api/privacy/delete', {}, lid.token)).status, 200);
  const maat = require('../server/kern/moderatie-maatregel')({ db: { data: {} }, save() {}, pasVan: () => 'rtg' });
  assert.match(maat.plan({ wens: { soort: 'schorsing', dagen: 7 }, besluit: 'weghalen', door: 'user-1', reden: REDEN, lid: { key: 'rtf:ABC123:p1' } }).error, /gezin/);
  assert.equal(maat.plan({ wens: { soort: 'schorsing', dagen: 7 }, besluit: 'weghalen', door: 'user-1', reden: REDEN, lid: { key: 'user-1' } }).status, 403);
});

async function metContract(naam) {
  const lid = await f.lid(naam); maakBetaaldRtgTestaccount(f.map, lid.email);
  const a = await f.ok('/api/aanmelding/aanvraag', { idem: randomUUID(), pas: 'rtg', naam, contact: lid.email }, lid.token);
  await f.ok('/api/aanmelding/beslis', { id: a.ontvangst.aanvraagId, besluit: 'geaccepteerd' }, f.een);
  assert.ok((await f.ok('/api/mijn/abonnement', {}, lid.token)).abonnement);
  return lid;
}

test('3. beëindigen: twee mensen, veertien dagen, bezwaar houdt het tegen, en dan de gewone opzegging', async () => {
  const lid = await metContract('Opgezegd Lid'), ander = await metContract('Bezwaar Lid'), kort = await f.lid('Kort Dicht');
  const stel = async wie => { const id = await gemeld(wie);
    assert.equal((await beslis('pulse', id, 'weghalen', f.een, { soort: 'beeindigen' })).status, 200);
    return (await rij(f.een)).find(x => x.voorstel && x.codenaam === wie.codenaam); };
  const v = await stel(lid), w = await stel(ander);
  assert.equal(v.nietVoorU, true);
  assert.equal((await post(lid, 'RTG wil uw lidmaatschap beëindigen')).length, 0, 'een voorstel is nog geen besluit');
  assert.equal((await beslis('maatregel', v.id, 'bevestigen', f.een)).status, 403, 'niet dezelfde medewerker');
  assert.equal((await beslis('maatregel', v.id, 'bevestigen', f.twee, null, 'Ik zie hetzelfde.')).status, 200);
  assert.equal((await beslis('maatregel', v.id, 'bevestigen', f.twee, null, 'Ik zie hetzelfde.')).status, 409);
  assert.equal((await post(lid, 'RTG wil uw lidmaatschap beëindigen')).length, 1);
  assert.equal((await beslis('maatregel', w.id, 'bevestigen', f.twee, null, 'Ik zie hetzelfde.')).status, 200);
  await f.ok('/api/bezwaar', { soort: 'maatregel', id: w.id, tekst: 'Dit ging over iemand anders.' }, ander.token);
  for (const t of [f.een, f.twee]) assert.equal((await beslis('maatregel', w.id, 'terugzetten', t)).status, 403, 'geen van de eerste twee');
  await beslis('pulse', await gemeld(kort), 'weghalen', f.een, { soort: 'schorsing', dagen: 7 });

  await f.herstart({ RTG_KLOK: '+15d' });
  await wachtOpWaarde(async () => (await post(lid, 'Uw lidmaatschap is opgezegd')).length === 1, { ms: 15000, wat: 'de opzegging na veertien dagen' });
  assert.equal((await f.ok('/api/mijn/abonnement', {}, lid.token)).abonnement.opgezegd ?? true, true);
  assert.equal((await f.ok('/api/mijn/abonnement/opzegvoorbeeld', {}, lid.token)).alOpgezegd, true, 'langs de gewone opzegweg');
  assert.equal((await f.ok('/api/mijn/abonnement/opzegvoorbeeld', {}, ander.token)).alOpgezegd, false, 'bezwaar houdt het tegen');
  assert.equal((await f.post('/api/bezwaar', { soort: 'maatregel', id: v.id, tekst: 'Nu ben ik te laat ermee.' }, lid.token)).status, 409);
  assert.equal((await post(kort, 'Het sociale deel is weer open')).length, 1, 'vanzelf voorbij');
  assert.equal(await dichtVoor(kort), false);
  assert.equal((await beslis('maatregel', w.id, 'terugzetten', derde, null, 'Verwisseling van twee leden.')).status, 200, 'een derde medewerker beslist');
  assert.match((await post(ander, 'Lidmaatschap beëindigen'))[0].body, /U krijgt gelijk/);
});

test('4. een tweede medewerker kan nee zeggen, en een voorstel dat niemand oppakt vervalt', async () => {
  const nee = await metContract('Afgewezen Voorstel');
  await beslis('pulse', await gemeld(nee), 'weghalen', f.een, { soort: 'beeindigen' });
  const van = async () => (await rij(f.twee)).find(x => x.voorstel && x.codenaam === nee.codenaam);
  assert.equal((await beslis('maatregel', (await van()).id, 'afwijzen', f.twee, null, 'Een waarschuwing is genoeg.')).status, 200);
  assert.equal(await van(), undefined);
  assert.equal((await post(nee, 'RTG wil uw lidmaatschap beëindigen')).length, 0);

  // op de kern: dertig dagen zonder tweede medewerker, en een half jaar na afloop is het weg
  const db = { data: {} }, gezegd = [], m = require('../server/kern/moderatie-maatregel')({ db, save() {}, pasVan: () => 'rtg',
    notify: (k, n) => gezegd.push(n.title), opzeggen: async () => { throw new Error('mag hier niet'); } });
  const leg = wens => m.plan({ wens, besluit: 'weghalen', door: 'user-1', reden: REDEN, lid: { key: 'user-2', codenaam: 'X' } }).leg('pulse');
  const oud = (r, dagen) => { for (const v of ['at', 'tot']) if (r[v]) r[v] = new Date(Date.parse(r[v]) - dagen * 86400000).toISOString(); };
  const v = leg({ soort: 'beeindigen' }); oud(v, 31);
  assert.equal((await m.ronde()).gedaan, 1); assert.equal(v.besluit, 'vervallen'); assert.deepEqual(gezegd, []);
  assert.equal((await m.ronde()).gedaan, 0, 'twee keer draaien doet niets extra');
  const w = leg({ soort: 'waarschuwing', dagen: 30 }); assert.equal(m.actief('user-2').length, 1);
  oud(w, 31); assert.equal(m.actief('user-2').length, 0, 'vanzelf voorbij');
  oud(w, 190); oud(v, 190); await m.ronde(); assert.deepEqual(db.data.gedragsmaatregelen, []);
  const blijft = leg({ soort: 'dicht' }); m.tweede({ id: blijft.id, besluit: 'bevestigen', door: 'user-3', reden: REDEN }); oud(blijft, 900); await m.ronde();
  assert.deepEqual([m.actief('user-2').length, m.dossiers()[0].blijvend], [1, true], 'zonder einddatum: geldt na jaren nog, en is niet opgeruimd');
});

test('5. een gratis account: sociaal dicht zonder einddatum, of het account beëindigen; geld en rechten blijven', async () => {
  const stil = await f.lid('Blijvend Stil'), weg = await f.lid('Gratis Weg');
  const stel = async (wie, soort) => { assert.equal((await beslis('pulse', await gemeld(wie), 'weghalen', f.een, { soort })).status, 200);
    return (await rij(f.twee)).find(x => x.voorstel && x.codenaam === wie.codenaam); };
  const s = await stel(stil, 'dicht'), w = await stel(weg, 'beeindigen');
  assert.equal(await dichtVoor(stil), false, 'een voorstel doet nog niets');
  assert.deepEqual([s.wat, w.wat], ['dicht', 'account']);
  const wegId = (await f.ok('/api/office/balie/zoek', { codenaam: weg.codenaam }, f.een)).treffers[0].id;
  await f.ok('/api/member/report', { key: 'user-' + wegId, reden: 'Weer' }, melder.token);
  const nog = (await rij(f.een)).find(x => x.soort === 'persoon' && x.codenaam === weg.codenaam);
  assert.equal((await beslis('persoon', nog.id, 'afgehandeld', f.een, { soort: 'beeindigen' })).status, 409, 'een voorstel tegelijk');
  for (const x of [s, w]) { assert.equal((await beslis('maatregel', x.id, 'bevestigen', f.een)).status, 403);
    assert.equal((await beslis('maatregel', x.id, 'bevestigen', f.twee, null, 'Ik zie hetzelfde.')).status, 200); }
  const dicht = await f.post('/api/member/pulse/post', { tekst: 'Hallo' }, stil.token);
  assert.equal(dicht.status, 403); assert.doesNotMatch(dicht.body.error, /tot|null|NaN/); assert.equal(dicht.body.socialeRust.tot, null);
  assert.equal((await post(weg, 'RTG wil uw account beëindigen')).length, 1);
  assert.equal(await dichtVoor(weg), false, 'eerst veertien dagen voor bezwaar');

  await f.herstart({ RTG_KLOK: '+30d' });
  await wachtOpWaarde(async () => (await post(weg, 'Uw account is beëindigd')).length === 1, { ms: 15000, wat: 'het account dicht' });
  assert.equal(await dichtVoor(stil), true, 'geen einddatum');
  for (const pad of ['/api/member/pulse/post', '/api/member/pulse/feed', '/api/booking/request', '/api/order', '/api/mall/bestel', '/api/pay/oplaad', '/api/bank/krediet/aanvraag', '/api/comm/begin'])
    assert.ok((await f.post(pad, {}, weg.token)).body.accountGesloten, pad + ' is dicht');
  for (const pad of ['/api/state', '/api/notifications', '/api/pay/overzicht', '/api/orders/mine', '/api/bookings/mine', '/api/mall/bestellingen', '/api/facturen/mijn', '/api/privacy/export', '/api/veiligheid/kring', '/api/service/mijn', '/api/mijn/gegevens'])
    assert.equal((await f.post(pad, {}, weg.token)).status, 200, pad + ' blijft open');
  for (const pad of ['/api/pay/terug', '/api/mall/bestelling/annuleer', '/api/thuis/annuleer', '/api/ride/pay', '/api/service/open'])
    assert.ok(!(await f.post(pad, {}, weg.token)).body.accountGesloten, pad + ' gaat niet over de poort');

  // een blijvend besluit houdt zijn bezwaar, ook na veertien dagen, bij een derde medewerker
  const z = (await f.ok('/api/bezwaar/stand', { soort: 'maatregel', id: w.id }, weg.token)).besluit;
  assert.deepEqual([z.magBezwaar, z.maatregel.account], [true, true]);
  await f.ok('/api/bezwaar', { soort: 'maatregel', id: w.id, tekst: 'Mijn account was overgenomen.' }, weg.token);
  assert.equal((await beslis('maatregel', w.id, 'terugzetten', f.twee)).status, 403);
  assert.equal((await beslis('maatregel', w.id, 'terugzetten', derde, null, 'Het account was overgenomen.')).status, 200);
  assert.equal(await dichtVoor(weg), false, 'meteen weer open');
  assert.equal((await f.post('/api/privacy/delete', {}, stil.token)).status, 200, 'wissen kan altijd');
});
