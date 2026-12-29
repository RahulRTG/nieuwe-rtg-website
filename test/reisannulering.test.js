/* Een betaald reisonderdeel annuleren en het geld terugkrijgen (PRIJZEN.md par. 9.3.4).
   Eerst de regels, daarna de echte server met Pay. Fictieve bedrijven.
   Draai los: node --test test/reisannulering.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { reisstatus, toetsVoorstel, leverancierBesluit } = require('../server/kern/reisbureau-ketenannulering');
const { verschuldigd } = require('../server/kern/reisbureau-ketenscenario');
const { huis } = require('./lib/commissiehuis');
const { startServer, stop } = require('./helper');
const { maakReisketenFixture, goed } = require('./lib/reisketen-fixture');
const { afspraak, ronde, verkoopReis } = require('./lib/reiscommissie-keten');

const NU = '2026-12-01T10:00:00.000Z';
const rij = (status, extra) => ({ id: 'a', status, verschuldigdCenten: 9000, ...extra });

test('de stand van de reis volgt uit de onderdelen die doorgaan', () => {
  for (const [staten, uit] of [[['geannuleerd', 'geannuleerd'], 'geannuleerd'], [['geannuleerd', 'geleverd'], 'geleverd'],
    [['geannuleerd', 'bevestigd', 'geleverd'], 'bevestigd'], [['geweigerd', 'bevestigd'], 'herstel-vereist'],
    [['bevestigd', 'aangevraagd'], 'gedeeltelijk-bevestigd'], [['geannuleerd', 'geweigerd'], 'herstel-vereist']])
    assert.equal(reisstatus(staten.map(s => rij(s))), uit, staten.join());
});

test('de leverancier houdt recht op zijn hele bedrag tot hij zelf minder aanvaardt', () => {
  const p = rij('geannuleerd', { annulering: { stand: 'voorgesteld', verminderingCenten: 4000 } });
  assert.equal(verschuldigd(p), 9000);
  assert.equal(leverancierBesluit(p, 'aanvaard-vermindering'), undefined);
  assert.equal(verschuldigd(p), 5000);
  assert.equal(leverancierBesluit(p, 'houd-bedrag').status, 409, 'een besluit is een besluit');
  const q = rij('geannuleerd', { annulering: { stand: 'voorgesteld', verminderingCenten: 4000 } });
  leverancierBesluit(q, 'houd-bedrag'); assert.equal(verschuldigd(q), 9000);
  assert.equal(verschuldigd(rij('geannuleerd', { annulering: { stand: 'vervallen', verminderingCenten: 0 } })), 0);
  assert.equal(leverancierBesluit(rij('bevestigd'), 'houd-bedrag').status, 409);
});

test('een voorstel mag niet over geleverde of al geannuleerde onderdelen gaan, en voor betaling alleen over alles', () => {
  const a = (status, betaald, meer = []) => ({ keten: { leveringen: [rij(status), ...meer], betaling: betaald ? { status: 'betaald' } : null } });
  const v = { onderdelen: ['a'] }, som = c => ({ terugAanReizigerCenten: c });
  assert.equal(toetsVoorstel(a('bevestigd', true), v, som(5), NU).uitvoerbaar.geldigTot, '2026-12-08T10:00:00.000Z');
  assert.equal(toetsVoorstel(a('geleverd', true), v, som(5), NU).status, 409);
  assert.equal(toetsVoorstel(a('geannuleerd', true), v, som(5), NU).status, 409);
  assert.equal(toetsVoorstel(a('bevestigd', false), v, som(5), NU).status, 400);
  assert.equal(toetsVoorstel(a('bevestigd', false, [rij('bevestigd', { id: 'b' })]), v, som(0), NU).status, 409);
  assert.equal(toetsVoorstel(a('geweigerd', false), v, som(0), NU).ok, true);
});

test('over een geannuleerd onderdeel rekent RTG geen commissie', async () => {
  const deel = (id, eigen) => ({ id, supplierCode: 'HOTEL', centen: 50000, verschuldigdCenten: 50000 - eigen, btwGebied: 'buiten-eu' });
  const w = huis({ pas: 'gratis' }), a = w.reis({ onderdelen: [deel('a', 10000), deel('b', 6000)] });
  a.keten.leveringen = [{ id: 'a', status: 'geannuleerd' }, { id: 'b', status: 'geleverd' }];
  const heel = w.reis({ onderdelen: [deel('a', 10000)], status: 'geannuleerd' }); heel.keten.leveringen = [{ id: 'a', status: 'geannuleerd' }];
  await w.rek.verrekenCommissie();
  const c = w.rek.reisCommissie('Z', a.ref);
  assert.deepEqual([c.verkoopCenten, c.eigenDeelCenten, c.commissieCenten], [50000, 6000, 900]);
  assert.equal(w.boek.length, 1);
  assert.equal(w.rek.reisCommissie('Z', heel.ref), null);
});

test('echte server: annuleren, terugbetalen, herstart en commissie', async t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-reisannulering-'));
  const env = { RTG_DATA_DIR: map, SMTP_URL: '', OFFICE_CODE: 'RTG-OFFICE', RTG_COMMERCIE_RONDE_MS: '3600000' };
  const MP = '/api/reisbureau/keten', SP = '/api/supplier/reisbureau/keten', OP = '/api/office/reisbureau/keten', DP = '/api/supplier/reisbureau/opdracht/besluit';
  let srv = await startServer({ env }), n = 0;
  try {
    const x = await maakReisketenFixture(() => srv.base, { datamap: map, betaaldeReizigers: ['81', '82'] });
    await afspraak(x);
    const lees = async ref => goed(await x.api(MP, { ref }, x.reiziger.token), 'lezen').reizen[0];
    const bureau = async ref => goed(await x.api(SP, { ref }, x.bureau.token), 'bureau').reizen[0];
    const lidSaldo = async () => goed(await x.api('/api/pay/overzicht', {}, x.reiziger.token), 'saldo').saldo;
    const zaakSaldo = async () => goed(await x.api('/api/supplier/pay/overzicht', {}, x.bureau.token), 'zaaksaldo').saldo;
    const begin = async rtg => goed(await x.api(MP + '/start', { titel: 'Week Ibiza', bestemming: 'Ibiza', ...(rtg ? {} : { supplierCode: x.bureau.code }), idem: 'annulering-start-' + (++n) }, x.reiziger.token), 'start').reis;
    const vraag = async (ref, onderdelen) => { const r = await lees(ref);
      return goed(await x.api(MP + '/nazorg', { ref, versie: r.versie, idem: 'annulering-vraag-' + (++n), offerteHash: r.offerte.hash, soort: 'annulering',
        onderdelen, toelichting: 'Ik wil dit onderdeel graag annuleren.' }, x.reiziger.token), 'vraag').reis.nazorg.at(-1).id; };
    const voorstel = async (ref, nazorgId, regels, { pad = SP, token = x.bureau.token, extra = { uitvoerenNaAkkoord: true } } = {}) => { const r = await lees(ref);
      return x.api(pad + '/nazorg/antwoord', { ref, versie: r.versie, idem: 'annulering-voorstel-' + (++n), nazorgId, soort: 'voorstel', bronRef: 'PROEF',
        toelichting: 'Dit is ons annuleringsvoorstel.', berekening: { ...extra, regels: regels.map(([id, terug, minder]) => ({ id, terugAanReizigerCenten: terug, verminderingLeverancierCenten: minder })) } }, token); };
    const jaBody = async (ref, nazorgId, terugCenten) => ({ ref, versie: (await lees(ref)).versie, nazorgId, terugCenten, idem: 'annulering-ja-' + (++n) });
    const besluit = async (ref, id, zaak, wat) => x.api(DP, { ref, versie: (await lees(ref)).versie, onderdeel: id, besluit: wat, bewijsRef: 'PROEF', idem: 'annulering-besluit-' + (++n) }, zaak.token);
    const betaalde = async () => { const s = await begin(); await verkoopReis(x, s, { levering: false }); return s.ref; };

    let ref, id, ja;
    await t.test('de reiziger krijgt precies het aanvaarde bedrag, een keer', async () => {
      ref = await betaalde(); id = await vraag(ref, ['transfer', 'fiets']);
      const [lid0, zaak0] = [await lidSaldo(), await zaakSaldo()];
      goed(await voorstel(ref, id, [['transfer', 10000, 8000], ['fiets', 15000, 9000]]), 'voorstel');
      assert.equal(await lidSaldo(), lid0, 'een voorstel verplaatst geen geld');
      assert.equal((await lees(ref)).nazorg[0].antwoord.uitvoerbaar.vervangen, false);
      ja = await jaBody(ref, id, 25000);
      assert.equal((await x.api(MP + '/nazorg/akkoord', { ...ja, terugCenten: 25001 }, x.reiziger.token)).status, 409);
      assert.equal((await x.api(MP + '/nazorg/akkoord', ja, x.anderLid.token)).status, 404);
      assert.equal((await x.api(MP + '/nazorg/akkoord', ja)).status, 401);
      const na = goed(await x.api(MP + '/nazorg/akkoord', ja, x.reiziger.token), 'akkoord').reis;
      assert.deepEqual([na.nazorg[0].teruggave.status, na.nazorg[0].teruggave.centen, na.status], ['terugbetaald', 25000, 'bevestigd']);
      assert.equal(/vermindering|sleutel|boekingRef|"van"/.test(JSON.stringify(na.nazorg)), false, 'het lid ziet de afspraken met de leverancier niet');
      assert.deepEqual([await lidSaldo(), await zaakSaldo()], [lid0 + 25000, zaak0 - 25000]);
      assert.equal(goed(await x.api(MP + '/nazorg/akkoord', ja, x.reiziger.token), 'herhaling').herhaald, true);
      assert.equal((await x.api(MP + '/nazorg/akkoord', { ...ja, versie: na.versie, idem: 'annulering-nogeens' }, x.reiziger.token)).status, 409);
      goed(await x.api(SP + '/teruggave', { ref, nazorgId: id }, x.bureau.token), 'opnieuw proberen');
      assert.equal(await lidSaldo(), lid0 + 25000, 'herhalen betaalt niet nog eens');
    });

    await t.test('de leverancier beslist over zijn eigen vergoeding en levert niet meer', async () => {
      const opdracht = async z => goed(await x.api('/api/supplier/reisbureau/opdrachten', {}, z.token), 'opdrachten').reizen.find(r => r.ref === ref).opdrachten[0];
      assert.deepEqual([(await opdracht(x.fiets)).status, (await opdracht(x.fiets)).verschuldigdCenten], ['geannuleerd', 17000]);
      assert.equal((await besluit(ref, 'fiets', x.fiets, 'lever')).status, 409);
      goed(await besluit(ref, 'fiets', x.fiets, 'aanvaard-vermindering'), 'lager');
      goed(await besluit(ref, 'transfer', x.transfer, 'houd-bedrag'), 'heel');
      assert.deepEqual([(await opdracht(x.fiets)).verschuldigdCenten, (await opdracht(x.transfer)).verschuldigdCenten], [8000, 8000]);
      const r = await bureau(ref);
      const af = goed(await x.api(SP + '/afrekening', { ref, versie: r.versie, offerteHash: r.offerte.hash }, x.bureau.token), 'afrekening').afrekening;
      assert.deepEqual([af.verkoopCenten, af.leveranciersCenten, af.terugbetaaldCenten, af.terugTeBetalenCenten, af.verkopersVerschilCenten], [80000, 61000, 25000, 0, -6000]);
      assert.equal(af.betaling.status, 'bevestigd');
    });

    await t.test('na een herstart staat alles er nog; commissie alleen over het geleverde deel', async () => {
      const saldo = await lidSaldo();
      await stop(srv.child); srv = await startServer({ env });
      assert.equal(goed(await x.api(MP + '/nazorg/akkoord', ja, x.reiziger.token), 'na herstart').herhaald, true);
      assert.equal(await lidSaldo(), saldo);
      assert.equal((await ronde(x)).centen, 0);
      goed(await besluit(ref, 'hotel', x.hotel, 'lever'), 'levering');
      assert.equal((await lees(ref)).status, 'geleverd');
      /* 50 euro eigen deel op het hotel binnen de EU: 5000 / 1,21 = 4132, daarvan 15% = 620 plus 130 btw */
      assert.equal((await ronde(x)).centen, 750);
      const laat = await vraag(ref, ['hotel']);
      assert.equal((await voorstel(ref, laat, [['hotel', 100, 0]])).status, 409, 'geleverd is geleverd');
      assert.equal((await x.api(MP + '/nazorg', { ref, versie: (await lees(ref)).versie, idem: 'annulering-dubbel', offerteHash: (await lees(ref)).offerte.hash, soort: 'annulering',
        onderdelen: ['fiets'], toelichting: 'Dit onderdeel nog een keer annuleren.' }, x.reiziger.token)).status, 409);
    });

    await t.test('te weinig tegoed: de annulering staat, het geld volgt zodra het kan', async () => {
      ref = await betaalde(); id = await vraag(ref, ['hotel', 'transfer', 'fiets']);
      goed(await voorstel(ref, id, [['hotel', 50000, 0], ['transfer', 10000, 0], ['fiets', 20000, 0]]), 'voorstel');
      const lid0 = await lidSaldo(), zaak = await zaakSaldo();
      /* Het bureau heeft zijn tegoed intussen uitgegeven. */
      goed(await x.api('/api/supplier/pay/budget', { aan: x.anderLid.codenaam, centen: zaak - 1000, vervaltOp: Date.now() + 30 * 86400000, oms: 'Proefbudget', idem: 'annulering-leeg' }, x.bureau.token), 'tegoed uitgeven');
      const na = goed(await x.api(MP + '/nazorg/akkoord', await jaBody(ref, id, 80000), x.reiziger.token), 'akkoord').reis;
      assert.deepEqual([na.status, na.nazorg[0].teruggave.status, await lidSaldo()], ['geannuleerd', 'open', lid0]);
      assert.equal('wacht' in na.nazorg[0].teruggave, false, 'het tegoed van het bureau gaat het lid niets aan');
      assert.equal((await bureau(ref)).nazorg[0].teruggave.wacht, 'tegoed');
      assert.equal((await x.api(SP + '/teruggave', { ref, nazorgId: id }, x.bureau.token)).status, 402);
      assert.equal((await x.api(SP + '/teruggave', { ref, nazorgId: id }, x.anderBureau.token)).status, 404);
      await betaalde();
      const uit = goed(await x.api('/api/office/commercie/ronde', {}, goed(await x.api('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' }), 'boardroom').token), 'ronde').uitslag;
      assert.deepEqual(uit.reisteruggaven, { open: 1, gelukt: 1 });
      assert.equal((await lees(ref)).nazorg[0].teruggave.status, 'terugbetaald');
    });

    await t.test('een vrijblijvend antwoord of een vervangen voorstel is niet uit te voeren', async () => {
      ref = await betaalde(); id = await vraag(ref, ['fiets']);
      goed(await voorstel(ref, id, [['fiets', 100, 0]], { extra: {} }), 'zonder uitvoering');
      assert.equal((await x.api(MP + '/nazorg/akkoord', await jaBody(ref, id, 100), x.reiziger.token)).status, 409);
      const twee = await vraag(ref, ['fiets']); goed(await voorstel(ref, twee, [['fiets', 200, 0]]), 'tweede');
      await vraag(ref, ['fiets']);
      assert.equal((await x.api(MP + '/nazorg/akkoord', await jaBody(ref, twee, 200), x.reiziger.token)).status, 409);
      assert.equal((await lees(ref)).nazorg[1].antwoord.uitvoerbaar.vervangen, true);
    });

    await t.test('een reis van RTG zelf: het geld wacht op een mens van het kantoor', async () => {
      const office = await require('./helper').kantoorAlsPersoon(srv.base);
      const s = await begin(true); ref = s.ref;
      await verkoopReis(x, s, { levering: false, pad: OP, token: office });
      const lid0 = await lidSaldo(); id = await vraag(ref, ['fiets']);
      goed(await voorstel(ref, id, [['fiets', 20000, 0]], { pad: OP, token: office }), 'voorstel');
      const na = goed(await x.api(MP + '/nazorg/akkoord', await jaBody(ref, id, 20000), x.reiziger.token), 'akkoord').reis;
      assert.deepEqual([na.nazorg[0].teruggave.status, await lidSaldo()], ['kantoor', lid0]);
      const open = goed(await x.api('/api/office/reisbureau/teruggaven', {}, office), 'rechten').open.filter(r => r.ref === ref);
      assert.deepEqual(open.map(r => [r.centen, r.codenaam, r.bron]), [[20000, x.reiziger.codenaam, id]]);
      goed(await x.api('/api/office/reisbureau/teruggave', { id: open[0].id, besluit: 'afgewezen', reden: 'Proef: dit is al contant geregeld.' }, office), 'afwijzen');
      const eind = (await lees(ref)).nazorg[0];
      assert.deepEqual([eind.teruggave.status, eind.teruggave.reden, eind.financieleUitvoering], ['afgewezen', 'Proef: dit is al contant geregeld.', 'afgewezen']);
    });
  } finally { await stop(srv && srv.child); fs.rmSync(map, { recursive: true, force: true }); }
});
