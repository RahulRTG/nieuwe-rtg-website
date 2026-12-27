'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./ondernemen'), B = require('../../server/bedrijf/overdracht-bron');
module.exports = async (extraEnv = {}) => {
  const f = await fixture(extraEnv), c = f.eigenaar.context, vandaag = new Date().toISOString().slice(0, 10), tot = B.dagNa(vandaag, 27);
  try {
    const vervanger = await f.lid('Vervanger', ['projectleider', 'verkoop']);
    const projectId = await f.maakWerk('Overdrachtsklant');
    const gepland = await f.doe('stap', { projectId, versie: 3, stap: 'plannen', datum: vandaag, wie: 'Ondernemer', locatie: 'Haarlem' });
    assert.equal(gepland.status, 200, JSON.stringify(gepland.body));
    const taken = (await f.api('/api/bedrijf/taken', { ...c, projectId })).body.taken;
    const taakId = taken[0].id; assert.equal(taken[0].wieId, f.eigenaar.id, 'planning schrijft een exact persoons-id');
    const kennis = await f.api('/api/bedrijf/kennis/schrijf', { ...c, titel: 'Workshop overnemen', tekst: 'Controleer de afspraak en loop samen de ruimte door.',
      soort: 'procedure', geldigTot: B.dagNa(vandaag, 365) });
    assert.equal(kennis.status, 200); const artikelId = kennis.body.artikel.id;
    const beeld = async (context = c, b = {}) => f.api('/api/bedrijf/overdracht/beeld', { ...context, ...b });
    const rij = async (context = c) => {
      const r = await beeld(context); assert.equal(r.status, 200, JSON.stringify(r.body));
      return [...r.body.taken, ...r.body.overdrachten].find(t => t.id === taakId);
    };
    const invoer = async (handeling, context = c) => {
      const t = await rij(context);
      return { ...context, handeling, taakId, bron: t.bron, versie: t.versie, overdrachtId: t.overdracht?.id,
        ...(t.overdracht?.bevestigingen?.[handeling] ? { confirmationDigest: t.overdracht.bevestigingen[handeling] } : {}),
        van: vandaag, tot, naarId: vervanger.id, artikelId, toelichting: 'Samen de procedure doorgelopen en de ruimte gecontroleerd.',
        capaciteit: true, getest: true, akkoord: true, idem: crypto.randomUUID() };
    };
    const schrijf = b => f.api('/api/bedrijf/overdracht/wijzig', b);
    return { ...f, get base() { return f.base; }, vervanger, projectId, taakId, artikelId, vandaag, tot, overdrachtBeeld: beeld, rij, invoer, schrijf };
  } catch (e) { await f.sluit(); throw e; }
};
