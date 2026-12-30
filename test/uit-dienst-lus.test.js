/* UIT DIENST LOOPT AAN TWEE KANTEN, EN GEEN VAN BEIDE GAAT VANZELF.

   Het dienstverband eindigt bij de werkgever (RTG Concern), de toegang bij de zaak.
   Voor deze toets zag wie de ene deur sloot niets van de andere: iemand uit dienst kon
   gewoon blijven inloggen, en wie uit het team ging hield een doorlopend dienstverband.
   En wie weg was, kon zijn eigen loonstroken niet meer lezen.

   Draai los: node --test test/uit-dienst-lus.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper');
const { account, wordBeheerder, haalWeg, WACHTWOORD } = require('./lib/beheerders');
const { wachtOpWaarde } = require('./helper');
const ZAAK = 'KIKUNOI';

test('beide richtingen: het verschil is zichtbaar, elke stap is een eigen knop, en de medewerker hoort het', { timeout: 240000 }, async () => {
  const f = await fixture({ DEMO_SUPPLIER: ZAAK });
  try {
    const v = await verkoper(f);
    const ves = (await f.api('/api/concern/vestiging/nieuw', { entiteit: v.entiteit, naam: 'Hoofdvestiging', plaats: 'Kyoto' }, v.token)).body.vestiging.id;
    assert.equal((await f.api('/api/concern/vestiging/zaak', { vestiging: ves, code: ZAAK }, v.token)).status, 200);
    const stand = async () => { const r = await f.api('/api/concern/toegang', { entiteit: v.entiteit }, v.token); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
    const bel = async (t) => (await f.api('/api/notifications', {}, t)).body.notifications.map(n => n.title + ' ' + n.body);
    const anna = await account(f, 'Anna Kras'), bram = await account(f, 'Bram Vos');
    await wordBeheerder(f, v.supplier, anna, 'staff'); await wordBeheerder(f, v.supplier, bram, 'staff');
    assert.deepEqual(await stand().then(s => [s.nogToegang.length, s.nogDienst.length]), [0, 0], 'wie gewoon werkt, staat nergens');

    /* ---- heen: het dienstverband eindigt, de toegang staat nog open ---- */
    const baan = (await f.api('/api/concern/mijnwerk', {}, anna.token)).body.werkplekken[0].employment;
    const persoon = (await f.api('/api/concern/mensen', { entiteit: v.entiteit }, v.token)).body.mensen.find(m => m.id === baan).persoon;
    const doe = () => f.api('/api/concern/uitdienst/doe', { entiteit: v.entiteit, persoon }, v.token);
    assert.equal((await doe()).body.beeindigd, 1);
    assert.ok((await bel(anna.token)).some(t => /Uw dienstverband eindigt/.test(t)), 'zij hoort het zelf');
    assert.equal((await stand()).nogToegang.length, 0, 'vandaag is haar laatste werkdag');
    await f.herstart({ RTG_KLOK: '+2d' });
    v.token = (await f.api('/api/auth/login', { login: v.login, password: WACHTWOORD })).body.token;
    v.supplier = (await f.api('/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
    // de uurronde draait ook bij het starten: de eigenaar hoort het een keer, zonder naam, en er sluit niets
    const bericht = async () => (await bel(v.token)).filter(t => /Uit dienst, maar nog toegang/.test(t));
    await wachtOpWaarde(async () => (await bericht()).length, { ms: 10000, stap: 100, wat: 'het bericht van de uurronde' });
    assert.equal((await bericht()).length, 1); assert.doesNotMatch((await bericht())[0], /Anna/);
    await f.herstart({ RTG_KLOK: '+3d' });
    v.token = (await f.api('/api/auth/login', { login: v.login, password: WACHTWOORD })).body.token;
    v.supplier = (await f.api('/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
    // de ronde draait vlak na de start: al die tijd blijft het er een
    for (const tot = Date.now() + 1500; Date.now() < tot;) {
      assert.equal((await bericht()).length, 1, 'een tweede ronde meldt het niet nog eens');
      await new Promise(r => setTimeout(r, 100));
    }
    const open = (await stand()).nogToegang;
    assert.deepEqual(open.map(x => [x.naam, x.code, x.zelf]), [['Anna Kras', ZAAK, false]], 'uit dienst, en de deur staat nog open');
    const dicht = () => f.api('/api/concern/toegang/intrek', { entiteit: v.entiteit, code: ZAAK, staffId: open[0].staffId }, v.token);
    const eerste = await dicht();
    assert.equal(eerste.status, 200, JSON.stringify(eerste.body));
    assert.equal(eerste.body.nogToegang.length, 0);
    assert.equal((await f.api('/api/concern/toegang/intrek', { entiteit: v.entiteit, code: ZAAK, staffId: open[0].staffId, x: 1 }, v.token)).status, 409);
    const rooster = (await f.api('/api/supplier/roster', { code: ZAAK })).body.staff.map(x => x.name);
    assert.ok(!rooster.includes('Anna Kras') && rooster.includes('Bram Vos'), 'alleen zij, en niemand anders');
    anna.token = (await f.api('/api/auth/login', { login: anna.login, password: WACHTWOORD })).body.token;
    bram.token = (await f.api('/api/auth/login', { login: bram.login, password: WACHTWOORD })).body.token;
    assert.equal((await bel(anna.token)).filter(t => /U werkt niet meer bij/.test(t)).length, 1);

    /* ---- terug: uit het team, het dienstverband loopt nog ---- */
    await haalWeg(f, ZAAK, v.supplier, 'Bram Vos');
    const s = await stand();
    assert.deepEqual(s.nogDienst.map(x => x.naam), ['Bram Vos']);
    assert.ok((await bel(v.token)).some(t => /Dienstverband loopt nog/.test(t) && !/Bram/.test(t)), 'de werkgever hoort het, zonder naam');
    assert.ok((await bel(bram.token)).some(t => /U werkt niet meer bij/.test(t)));
    const klaar = await f.api('/api/concern/mens/uitdienst', { employment: s.nogDienst[0].employment }, v.token);
    assert.equal(klaar.status, 200);
    assert.equal((await stand()).nogDienst.length, 0, 'daarna loopt het weer gelijk');
    assert.equal((await f.api('/api/concern/toegang', { entiteit: v.entiteit }, bram.token)).status, 404, 'een ander leest dit niet');
  } finally { await f.sluit(); }
});
