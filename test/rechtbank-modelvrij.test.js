'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/overheid/rechtbank-ai');
test('modelvrije rolcontrole controleert alleen expliciete planningsvelden in beide AI-standen', async () => {
  const oud = process.env.RTG_AI_UIT;
  try {
    for (const stand of ['0', '1']) {
      process.env.RTG_AI_UIT = stand;
      let modellen = 0, gelezen = 0;
      const rol = { datum: '2030-05-07', zalen: ['A'], rol: [
        { ref: 'R1', titel: 'GEHEIME ZAAK', eiser: 'GEHEIME PARTIJ', zitting: { tijd: '10:00', zaal: 'A', klaargezet: true } },
        { ref: 'R2', zitting: { tijd: '10:00', zaal: 'A', klaargezet: false } },
        { ref: 'R3', zitting: { tijd: '99:99', zaal: 'VERVALLEN' } }
      ] }, voor = structuredClone(rol);
      const ai = maak({ rbRol: datum => { assert.equal(datum, rol.datum); gelezen++; return rol; },
        rbCockpit: () => { throw Error('Geen algemene cockpit nodig'); }, schoon: String,
        anthropic: { messages: { create: () => { modellen++; throw Error('Geen model'); } } } });
      const r = await ai(undefined, 'rolcontrole', rol.datum);
      assert.equal(r.ai, false); assert.equal(r.handmatig, false); assert.equal(r.werkkaart, null);
      assert.deepEqual(r.tellingen, { zittingen: 3, klaarzettenNietBevestigd: 2, metControlepunt: 3 });
      assert.match(r.regels[0].controles.join(' '), /hetzelfde tijdstip/);
      assert.match(r.regels[2].controles.join(' '), /Ongeldig geregistreerd tijdstip/);
      assert.match(r.regels[2].controles.join(' '), /Zaal niet in het zaalregister/);
      assert.doesNotMatch(JSON.stringify(r), /GEHEIME/); assert.match(r.antwoord, /rechter beslist/);
      assert.match(r.antwoord, /Zonder zittingsduur/); assert.deepEqual(rol, voor);
      assert.equal(modellen, 0); assert.equal(gelezen, 1);
      for (const datum of ['', null, {}, '2030-02-30', '2030-13-01', 'morgen'])
        assert.equal((await ai('', 'rolcontrole', datum)).status, 422);
      assert.equal((await ai('Beoordeel mij', 'rolcontrole', rol.datum)).status, 422);
      assert.equal((await ai('', 'uitspraak', rol.datum)).status, 422);
      assert.equal(gelezen, 1, 'foute invoer leest geen dossier');
      rol.rol = [];
      const leeg = await ai('', 'rolcontrole', rol.datum); assert.equal(leeg.tellingen.zittingen, 0);
      assert.match(leeg.antwoord, /geen garantie/);
    }
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});


for (const domein of ['kantoor', 'rechtbank']) {
  test(domein + ': ingetrokken modelgezag geeft geen handmatig cockpitantwoord', async () => {
    const oud = process.env.RTG_AI_UIT; process.env.RTG_AI_UIT = '0';
    try {
      let ingetrokken = false;
      const fout = Object.assign(new Error('niet uitleveren'), { code: 'AI_BEVOEGDHEID_INGETROKKEN', status: 403 });
      const cockpit = () => ({ perStatus: {}, signalen: [{ tekst: 'PRIVE-COCKPIT', soort: 'intern' }] });
      const ai = require('../server/kern/overheid/' + (domein === 'kantoor' ? 'kantoor-ai' : 'rechtbank-ai'))({
        bdCockpit: cockpit, rbCockpit: cockpit, schoon: String,
        anthropic: { messages: { create: async () => { throw ingetrokken ? fout : new Error('model onbereikbaar'); } } }
      });
      const handmatig = await ai('overzicht');
      assert.equal(handmatig.handmatig, true); assert.match(handmatig.antwoord, /PRIVE-COCKPIT/);
      ingetrokken = true;
      await assert.rejects(ai('overzicht'), e => e === fout);
    } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
  });
}

test('overheidsadviesroutes leveren bij ingetrokken modelgezag 403 zonder cockpit', async () => {
  const routes = new Map(), app = new Proxy({}, { get: () => (pad, ...handlers) => routes.set(pad, handlers.at(-1)) });
  const fout = Object.assign(new Error('PRIVE-COCKPIT'), { code: 'AI_BEVOEGDHEID_INGETROKKEN', status: 403 });
  require('../server/routes/overheid')({ app, supplierAuth(){}, overheid: {
    bdAI: async () => { throw fout; }, rbAI: async () => { throw fout; }
  } });
  for (const pad of ['/api/overheid/bd/ai', '/api/overheid/rb/ai']) {
    let status = 200, antwoord;
    await routes.get(pad)({ body: { vraag: 'overzicht' } }, { status(n){ status=n; return this; }, json(r){ antwoord=r; } });
    assert.equal(status, 403, pad);
    assert.doesNotMatch(JSON.stringify(antwoord), /PRIVE-COCKPIT/);
  }
});
