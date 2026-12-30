'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { maakStuur } = require('../server/kern/stuur');
const { maakBon, routeUitkomst } = require('../server/kern/stuur/bon');
const { taakBeeld } = require('../server/kern/stuur/taakbeeld');
const { uitStuur } = require('../server/kern/stuur/staving');
const maakLusstap = require('../server/kern/stuur/lusstap');

test('een 2xx-antwoord met domeinfout is geen geslaagde routeuitkomst of effectbewijs', () => {
  for (const uit of [{ status: 200, antwoord: { error: 'Geweigerd' } },
    { status: 200, antwoord: { ok: false } }, { status: 200, onzeker: true },
    { status: 200, error: 'Opslag niet bevestigd' }, { status: 302 }, {}]) {
    assert.equal(routeUitkomst(uit).gelukt, false, 'Een domeinfout mag geen succes opleveren.');
    assert.equal(maakBon({ ...uit, staat: null }).uitkomst.gelukt, false);
    assert.equal(uitStuur({ name: 'doe' }, uit).graad, 'vermoed');
  }
  assert.equal(routeUitkomst({ status: 200, antwoord: { ok: true, geverifieerd: true } }).geverifieerd, false,
    'een antwoord mag zichzelf niet tot onafhankelijk bewijs promoveren');
});

test('de lus en het taakbeeld behouden domeinfouten en onzekere uitkomsten', async () => {
  const pad = '/api/kantoorpakket/mijn';
  for (const uit of [{ status: 200, antwoord: { error: 'Mislukt' } },
    { status: 502, onzeker: true, error: 'Antwoord verloren' }]) {
    const acties = [], marks = [];
    const stap = maakLusstap({ stuurRoep: async () => uit,
      vuil: { meldToolantwoord() {} }, spoor: { mark: (...a) => marks.push(a) } });
    await stap.voerUit({}, { name: 'doe', input: { pad, body: {}, zeker: true, begrepen: 'Lees mijn documenten' } },
      { wereld: 'member', paden: () => [pad], acties });
    assert.equal(marks.find(a => a[0] === 'EXECUTED')[1], 'NOT_RUN');
    const beeld = taakBeeld({ acties });
    assert.equal(beeld.uitgevoerd.length, 0);
    assert.equal(beeld.gelezen.length, 0);
    assert.equal(beeld.onbevestigd.length, uit.onzeker ? 1 : 0);
  }
});

test('echte HTTP: corrupt antwoord en verloren response geven onzekerheid zonder herhaalactie', async t => {
  let mode = 'json', effecten = 0;
  const server = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      effecten++;
      if (mode === 'verloren') return req.socket.destroy();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(mode === 'json' ? '{"ok":true}' : mode);
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const stuur = maakStuur({ crypto, app: {} });
  const req = { session: { key: 'ontvangst-testlid' }, socket: { localPort: server.address().port }, get: () => '' };
  for (const inhoud of ['{kapot', 'null', '[]', 'true', 'verloren']) {
    mode = inhoud;
    const voorstel = await stuur.stuurRoep(req, '/api/kantoorpakket/maak', { titel: 'Test' }, { wereld: 'member' });
    assert.equal(voorstel.status, 428);
    const voor = effecten;
    const uit = await stuur.stuurBevestig(req, voorstel.goedkeuring.id, 'member');
    assert.equal(uit.status, 502);
    assert.equal(uit.onzeker, true);
    assert.equal(uit.bon.uitkomst.gelukt, false);
    assert.equal(uit.bon.uitkomst.onzeker, true);
    assert.doesNotMatch(uit.error, /kwam niet aan|niets uitgevoerd/);
    assert.match(uit.error, /controleer de bron/i);
    assert.equal(effecten, voor + 1);
    assert.equal((await stuur.stuurBevestig(req, voorstel.goedkeuring.id, 'member')).status, 404);
    assert.equal(effecten, voor + 1, 'geen tweede effect via dezelfde goedkeuring');
  }
});


test('echte HTTP: de modellus stopt na effect met verloren of corrupt antwoord', async t => {
  const maakLus = require('../server/kern/stuur/lus');
  const { classificeer, parseSubs } = require('../server/kern/stuur/classificatie');
  let mode = 'verloren', effecten = 0;
  const server = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      effecten++;
      if (mode === 'verloren') return req.socket.destroy();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{kapot');
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const { stuurRoep } = maakStuur({ crypto, app: {} });
  const pad = '/api/mediaos/volg';
  const req = { session: { key: 'lus-ontvangst-testlid' }, socket: { localPort: server.address().port }, get: () => '' };
  for (mode of ['verloren', 'corrupt']) {
    let modelcalls = 0;
    const lus = maakLus({ app: {}, classificeer, parseSubs, stuurRoep,
      stuurPaden: () => [pad], anthropic: { messages: { create: async () => {
        modelcalls++;
        return { stop_reason: 'tool_use', content: ['eerste', 'dubbel'].map(id => ({
          type: 'tool_use', id, name: 'doe',
          input: { pad, body: { onderwerp: 'test' }, zeker: true, begrepen: 'Volg mijn onderwerp' }
        })) };
      } } } });
    const voor = effecten;
    const uit = await lus(req, { vraag: 'Volg mijn onderwerp', wereld: 'member' });
    assert.equal(effecten, voor + 1, 'de HTTP-ontvanger krijgt precies één effectpoging');
    assert.equal(modelcalls, 1);
    assert.equal(uit.onderbroken, true);
    assert.equal(uit.acties.length, 1);
    assert.equal(uit.acties[0].onzeker, true);
    assert.equal(taakBeeld({ acties: uit.acties }).uitgevoerd.length, 0);
    assert.equal(taakBeeld({ acties: uit.acties }).onbevestigd.length, 1);
  }
});


test('echte HTTP: bevestiging verstuurt het oorspronkelijke voorstel ondanks gewijzigde weergave', async t => {
  const ontvangen = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      ontvangen.push({ pad: req.url, body: JSON.parse(body) });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const stuur = maakStuur({ crypto, app: {} });
  const req = { session: { key: 'voorstel-testlid' }, socket: { localPort: server.address().port }, get: () => '' };
  const pad = '/api/kantoorpakket/maak';
  const body = { titel: 'Vast voorstel', inhoud: { tekst: 'Oorspronkelijk' } };
  const uit = await stuur.stuurRoep(req, pad, body, { wereld: 'member' });
  assert.equal(uit.status, 428);
  assert.equal(ontvangen.length, 0, 'klaarzetten voert niets uit');
  body.inhoud.tekst = 'Nieuwe invoer';
  uit.goedkeuring.body.inhoud.tekst = 'Andere opdracht';
  uit.goedkeuring.pad = '/api/kantoorpakket/deel';
  assert.equal((await stuur.stuurBevestig(req, uit.goedkeuring.id, 'member')).status, 200);
  assert.deepEqual(ontvangen, [{ pad, body: { titel: 'Vast voorstel', inhoud: { tekst: 'Oorspronkelijk' } } }]);
  assert.equal((await stuur.stuurBevestig(req, uit.goedkeuring.id, 'member')).status, 404);
  assert.equal(ontvangen.length, 1);
});


test('echte HTTP: aanvaard voor verwerking is geen voltooiing en stopt volgende schrijfacties', async t => {
  const maakLus = require('../server/kern/stuur/lus');
  const { classificeer, parseSubs } = require('../server/kern/stuur/classificatie');
  const { eindtekst } = require('../server/kern/stuur/taakbeeld');
  let effecten = 0;
  const server = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      effecten++;
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end('{"ok":true,"taak":"nog-in-verwerking"}');
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const stuur = maakStuur({ crypto, app: {} });
  const req = { session: { key: 'verwerking-testlid' }, socket: { localPort: server.address().port }, get: () => '' };
  const voorstel = await stuur.stuurRoep(req, '/api/kantoorpakket/maak', { titel: 'Test' }, { wereld: 'member' });
  const bevestigd = await stuur.stuurBevestig(req, voorstel.goedkeuring.id, 'member');
  assert.equal(bevestigd.status, 202);
  assert.equal(bevestigd.bon.uitkomst.gelukt, false, 'Aanvaard voor verwerking mag geen voltooiing opleveren.');
  assert.equal(bevestigd.bon.uitkomst.inBehandeling, true);
  assert.equal(bevestigd.bon.uitkomst.onzeker, false, 'ontvangst is bekend, voltooiing niet');
  assert.equal((await stuur.stuurBevestig(req, voorstel.goedkeuring.id, 'member')).status, 404);
  assert.equal(effecten, 1, 'aanvaarding maakt het gebruikte akkoord niet opnieuw bruikbaar');
  const pad = '/api/mediaos/volg';
  let modelcalls = 0;
  const lus = maakLus({ app: {}, classificeer, parseSubs, stuurRoep: stuur.stuurRoep,
    stuurPaden: () => [pad], anthropic: { messages: { create: async () => {
      modelcalls++;
      return { stop_reason: 'tool_use', content: ['eerste', 'vervolg'].map(id => ({
        type: 'tool_use', id, name: 'doe',
        input: { pad, body: {}, zeker: true, begrepen: 'Volg mijn onderwerp' }
      })) };
    } } } });
  const uit = await lus(req, { vraag: 'Volg mijn onderwerp', wereld: 'member' });
  assert.equal(effecten, 2, 'geen vervolgmutatie zolang de eerste nog wordt verwerkt');
  assert.equal(modelcalls, 1);
  assert.equal(uit.onderbroken, true);
  assert.equal(uit.acties[0].inBehandeling, true);
  const beeld = taakBeeld({ acties: uit.acties });
  assert.equal(beeld.uitgevoerd.length, 0);
  assert.equal(beeld.onbevestigd.length, 1);
  assert.equal(beeld.geweigerd.length, 0, 'in behandeling is geen weigering');
  assert.match(eindtekst('Alles geregeld.', uit.acties), /niet.*bevestigd/i);
  assert.equal(uitStuur({ name: 'doe' }, bevestigd).graad, 'vermoed');
});


test('aanvaarde lezingen blijven onbevestigd zonder andere lezingen te stoppen', async () => {
  const maakLus = require('../server/kern/stuur/lus');
  const { classificeer, parseSubs } = require('../server/kern/stuur/classificatie');
  const pad = '/api/kantoorpakket/mijn';
  let calls = 0, rondes = 0;
  const lus = maakLus({ app: {}, classificeer, parseSubs, stuurPaden: () => [pad],
    stuurRoep: async () => { calls++; return { status: 202, antwoord: { ok: true } }; },
    anthropic: { messages: { create: async () => ++rondes === 1
      ? { stop_reason: 'tool_use', content: ['a', 'b'].map(id => ({ type: 'tool_use', id, name: 'doe',
        input: { pad, body: {}, zeker: true, begrepen: 'Lees mijn documenten' } })) }
      : { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Alles geregeld.' }] } } } });
  const uit = await lus({}, { wereld: 'member', vraag: 'Lees mijn documenten' });
  assert.equal(calls, 2);
  assert.equal(uit.onderbroken, undefined);
  assert.equal(uit.acties.length, 2);
  assert.ok(uit.acties.every(a => a.inBehandeling && !a.mislukt));
  assert.match(uit.tekst, /niet.*bevestigd/i);
  assert.equal(taakBeeld({ acties: uit.acties }).gelezen.length, 0);
  const fout = { status: 202, antwoord: { error: 'Geweigerd', ok: false } };
  assert.equal(routeUitkomst(fout).gelukt, false);
  assert.equal(routeUitkomst(fout).inBehandeling, false, 'een expliciete domeinfout is geen wachtende verwerking');
  const beeld = taakBeeld({ acties: [{ pad, status: 202, mislukt: true }] });
  assert.deepEqual(beeld.geweigerd, [pad]);
  assert.equal(beeld.onbevestigd.length, 0);
});

test('echte HTTP: een actie vraagt een JSON-object voordat een voorstel of aanroep ontstaat', async t => {
  const ontvangen = [];
  const server = http.createServer((req, res) => {
    let tekst = '';
    req.on('data', chunk => { tekst += chunk; });
    req.on('end', () => {
      ontvangen.push(JSON.parse(tekst));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const stuur = maakStuur({ crypto, app: {} });
  const req = { session: { key: 'invoervorm-testlid' }, socket: { localPort: server.address().port }, get: () => '' };
  const kring = {}; kring.zelf = kring;
  const ongeldigeBodies = [[], [{}], '', 'tekst', 0, 1, false, true, () => {}, Symbol('geen-json'),
    1n, kring, { toJSON: () => [] }, { toJSON: () => null }, { toJSON: () => undefined }];
  for (const pad of ['/api/kantoorpakket/mijn', '/api/mediaos/volg', '/api/kantoorpakket/maak']) {
    for (const body of ongeldigeBodies) {
      const uit = await stuur.stuurRoep(req, pad, body, { wereld: 'member' });
      assert.equal(uit.status, 400, 'Een actie-body buiten het objectcontract moet worden geweigerd.');
      assert.equal(uit.goedkeuring, undefined);
      assert.equal(uit.onzeker, undefined, 'geweigerde invoer heeft geen onzeker extern effect');
    }
  }
  assert.equal(ontvangen.length, 0, 'ongeldige invoer mag de domeinontvanger niet bereiken');
  for (const body of [undefined, null, {}, { zoek: 'test', filters: ['eigen'], extra: { actief: true } }]) {
    const uit = await stuur.stuurRoep(req, '/api/kantoorpakket/mijn', body, { wereld: 'member' });
    assert.equal(uit.status, 200);
    assert.deepEqual(ontvangen.at(-1), body == null ? {} : body);
  }
  assert.equal((await stuur.stuurRoep(req, '/api/kantoorpakket/maak', { titel: 'Geldig' },
    { wereld: 'member' })).status, 428, 'geldige objecten blijven menselijke goedkeuring vragen');
});
