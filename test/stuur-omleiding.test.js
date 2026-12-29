'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { maakStuur, classificeer, parseSubs } = require('../server/kern/stuur');
const maakLus = require('../server/kern/stuur/lus');
const { taakBeeld } = require('../server/kern/stuur/taakbeeld');

async function luister(t, handler) {
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  return server.address().port;
}

test('echte HTTP: een omleiding krijgt nooit het akkoord, de sessie of de actie-body', async t => {
  const doorgestuurd = [], eerste = [];
  let status = 200, doel;
  const ontvang = (req, res) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      doorgestuurd.push({ pad: req.url, body, auth: req.headers.authorization });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
  };
  const anderePoort = await luister(t, ontvang);
  const poort = await luister(t, (req, res) => {
    if (req.url === '/api/niet-goedgekeurd') return ontvang(req, res);
    req.resume();
    req.on('end', () => {
      eerste.push(req.url);
      res.writeHead(status, { 'Content-Type': 'application/json', ...(doel ? { Location: doel } : {}) });
      res.end('{"ok":true,"tekst":"ONBETROUWBAAR-OMLEIDINGSANTWOORD"}');
    });
  });
  const stuur = maakStuur({ crypto, app: {} });
  const req = { session: { key: 'omleiding-testlid' }, socket: { localPort: poort }, get: () => 'Bearer synthetische-sessie' };
  const body = { titel: 'Alleen de goedgekeurde ontvanger', inhoud: { tekst: 'Synthetische privétekst' } };
  for (const pad of ['/api/kantoorpakket/mijn', '/api/kantoorpakket/maak']) {
    for (status of [301, 302, 303, 307, 308]) {
      for (doel of ['/api/niet-goedgekeurd', 'http://127.0.0.1:' + anderePoort + '/api/niet-goedgekeurd', undefined]) {
        const voor = eerste.length;
        let uit = await stuur.stuurRoep(req, pad, body, { wereld: 'member' });
        const id = uit.goedkeuring && uit.goedkeuring.id;
        if (id) uit = await stuur.stuurBevestig(req, id, 'member');
        assert.equal(doorgestuurd.length, 0, 'Een omleiding mag geen tweede ontvanger bereiken.');
        assert.equal(eerste.length, voor + 1, 'alleen het getoetste pad is aangeroepen');
        assert.equal(uit.status, 502);
        assert.equal(uit.onzeker, true, 'de eerste ontvanger kan al een effect hebben veroorzaakt');
        assert.equal(uit.antwoord, undefined, 'een redirect-body is geen geldig domeinantwoord');
        assert.doesNotMatch(JSON.stringify(uit), /ONBETROUWBAAR-OMLEIDINGSANTWOORD|niet-goedgekeurd/);
        if (id) {
          assert.equal(uit.bon.uitkomst.gelukt, false);
          assert.equal(uit.bon.uitkomst.onzeker, true);
          assert.equal((await stuur.stuurBevestig(req, id, 'member')).status, 404);
          assert.equal(eerste.length, voor + 1, 'het verbruikte akkoord mag niet opnieuw handelen');
        }
      }
    }
  }
  status = 200; doel = undefined;
  assert.equal((await stuur.stuurRoep(req, '/api/kantoorpakket/mijn', {}, { wereld: 'member' })).status, 200);
});

test('echte HTTP: een omgeleide mutatie stopt de modellus zonder tweede effectpoging', async t => {
  let pogingen = 0, modelcalls = 0;
  const poort = await luister(t, (req, res) => {
    req.resume();
    req.on('end', () => {
      pogingen++;
      res.writeHead(307, { 'Content-Type': 'application/json', Location: '/api/niet-goedgekeurd' });
      res.end('{"ok":true}');
    });
  });
  const { stuurRoep } = maakStuur({ crypto, app: {} });
  const pad = '/api/mediaos/volg';
  const lus = maakLus({ app: {}, classificeer, parseSubs, stuurRoep, stuurPaden: () => [pad],
    anthropic: { messages: { create: async () => {
      modelcalls++;
      return { stop_reason: 'tool_use', content: ['eerste', 'vervolg'].map(id => ({
        type: 'tool_use', id, name: 'doe',
        input: { pad, body: {}, zeker: true, begrepen: 'Volg mijn onderwerp' }
      })) };
    } } } });
  const uit = await lus({ session: { key: 'omleiding-luslid' }, socket: { localPort: poort }, get: () => '' },
    { vraag: 'Volg mijn onderwerp', wereld: 'member' });
  assert.equal(pogingen, 1, 'Een omgeleide mutatie mag geen vervolgverzoek veroorzaken.');
  assert.equal(modelcalls, 1);
  assert.equal(uit.onderbroken, true);
  assert.equal(uit.acties.length, 1);
  assert.equal(uit.acties[0].onzeker, true);
  assert.equal(taakBeeld({ acties: uit.acties }).uitgevoerd.length, 0);
});
