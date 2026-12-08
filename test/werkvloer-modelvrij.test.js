'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard } = require('./helper');
test('werkvloercockpits geven in beide AI-standen uitsluitend vaste registratiefeiten', async () => {
  const oud = process.env.RTG_AI_UIT;
  try {
    for (const stand of ['0', '1']) {
      process.env.RTG_AI_UIT = stand;
      let modellen = 0;
      const anthropic = { messages: { create: () => { modellen++; throw Error('Geen model'); } } };
      const c = { datum: '2030-05-07', vluchtenVandaag: 2, controlesVandaag: 1, inOnderzoek: 3, incidentenOpen: 4, patrouillesVandaag: 5,
        signalen: [{ tekst: 'PRIVE INHOUD' }], vluchten: [{ nummer: 'PRIVE VLUCHT' }] };
      const kmar = require('../server/kern/marechaussee-ai')({ anthropic, schoon: String, cockpit: () => c });
      const data = { security: [{ open: true, wachtMinuten: 4 }, { open: false }], boekingen: [{ status: 'ingecheckt', key: 'PRIVE' }],
        koffers: [{ status: 'vermist' }, { status: 'opgehaald' }], charters: [], vips: [], lounge: [] };
      const vluchten = [{ datum: c.datum, status: 'vertrokken', nummer: 'PRIVE VLUCHT' }];
      const lucht = require('../server/kern/luchthaven/cockpit')({ anthropic, schoon: String, vandaag: () => c.datum,
        L: () => data, seed: () => {}, vluchten: () => vluchten }).luchtAI;
      const voor = structuredClone({ c, data, vluchten });
      for (const ai of [kmar, lucht]) {
        const r = await ai(undefined, 'cockpitoverzicht');
        assert.equal(r.ai, false); assert.equal(r.handmatig, false); assert.equal(r.werkkaart, null); assert.equal(r.datum, c.datum);
        assert.doesNotMatch(JSON.stringify(r), /PRIVE/); assert.match(r.antwoord, /niets gewijzigd/);
        assert.match(r.antwoord, /Oefengegevens/);
        assert.equal((await ai('Beoordeel een reiziger', 'cockpitoverzicht')).status, 422);
        assert.equal((await ai('', 'beslis')).status, 422);
      }
      const a = await lucht('', 'cockpitoverzicht'); assert.equal(a.tellingen.koffersInSysteem, 1); assert.equal(a.tellingen.dichteFilters, 1);
      const b = await kmar('', 'cockpitoverzicht'); assert.equal(b.tellingen.inOnderzoek, 3);
      assert.deepEqual({ c, data, vluchten }, voor); assert.equal(modellen, 0);
      c.incidentenOpen = -1; assert.equal((await kmar('', 'cockpitoverzicht')).status, 422);
      c.incidentenOpen = 0; assert.equal((await kmar('', 'cockpitoverzicht')).tellingen.incidentenOpen, 0);
    }
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});
test('werkvloerfeiten blijven achter eigen personeelspoort en lezen gewijzigde bronnen opnieuw', async () => {
  const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '' } });
  try {
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
      return { status: r.status, ...await r.json() };
    };
    const tokens = {};
    for (const code of ['LUCHT', 'KMAR']) {
      const roster = await api('supplier/roster', { code });
      const manager = roster.staff.find(x => x.role === 'manager');
      tokens[code] = (await api('supplier/login', { code, staffId: manager.id, pin: '1234' })).token;
      assert.ok(tokens[code]);
    }
    for (const [prefix, code, ander] of [['lucht', 'LUCHT', 'KMAR'], ['kmar', 'KMAR', 'LUCHT']]) {
      const b = { opdracht: 'cockpitoverzicht' };
      assert.equal((await api(prefix + '/ai', b)).status, 401);
      assert.equal((await api(prefix + '/ai', b, tokens[ander])).status, 403);
      const voor = await api(prefix + '/cockpit', {}, tokens[code]);
      const r = await api(prefix + '/ai', b, tokens[code]); assert.equal(r.status, 200); assert.equal(r.handmatig, false);
      for (const [k, n] of Object.entries(r.tellingen)) assert.equal(n, voor[k]);
      assert.equal((await api(prefix + '/ai', { ...b, vraag: 'Vrije vraag' }, tokens[code])).status, 422);
      assert.deepEqual(await api(prefix + '/cockpit', {}, tokens[code]), voor);
    }
    const c = await api('kmar/cockpit', {}, tokens.KMAR);
    assert.equal((await api('kmar/patrouille', { zone: c.zones[0], bevinding: 'Toetsregistratie' }, tokens.KMAR)).status, 200);
    assert.equal((await api('kmar/ai', { opdracht: 'cockpitoverzicht' }, tokens.KMAR)).tellingen.patrouillesVandaag, c.patrouillesVandaag + 1);
    const bord = await api('lucht/bord', {}, tokens.LUCHT), filter = bord.security[0];
    const luchtVoor = await api('lucht/cockpit', {}, tokens.LUCHT);
    assert.equal((await api('lucht/security/zet', { id: filter.id, open: !filter.open }, tokens.LUCHT)).status, 200);
    const luchtNa = await api('lucht/ai', { opdracht: 'cockpitoverzicht' }, tokens.LUCHT);
    assert.equal(luchtNa.tellingen.dichteFilters, luchtVoor.dichteFilters + (filter.open ? 1 : -1));
  } finally { await stopHard(srv.child); }
});
