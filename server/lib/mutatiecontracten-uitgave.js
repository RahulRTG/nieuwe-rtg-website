'use strict';
// De genoemde proeven zijn historisch bronbewijs; samenvoegen levert geen nieuwe kandidaatmeting.
const CONTRACTEN = {};
for (const pad of ['beoordeling', 'goedkeuring/intrekken']) CONTRACTEN['POST /api/bedrijf/uitgave/' + pad] = {
  mutatieId: 'bedrijf.uitgave.' + pad.replaceAll('/', '.'), herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: pad === 'beoordeling' ? 'NOT_APPLICABLE' : 'PROTECTED',
  nagekeken: 'Huidige geldrechten en persoonlijk schrijvend lid. Intrekking door de goedkeurder of financieel beheerder, bronversie, reden en bevestiging; duurzame actorbon. Geen intrekking na betaalstart.',
  bewijs: { op: '2026-12-16', gemeten: 'test/uitgave-bewaking.test.js en test/uitgave-beoordeling-http.test.js: duplicaten, actuele macht, intrekking, herhaling, herstarts en isolatie.' },
  afgetekend: { door: 'Codex: codecontrole en geautomatiseerde tests, geen productie-goedkeuring', op: '2026-12-16' }
};

for (const pad of ['beeld', 'zet']) CONTRACTEN['POST /api/bedrijf/contract/beheer/' + pad] = {
  mutatieId: 'bedrijf.contract.beheer.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: pad === 'beeld' ? 'NOT_APPLICABLE' : 'PROTECTED',
  nagekeken: 'Actuele contractrechten en persoonlijk schrijvend lid; IT-rechten voor licentiekoppelingen. Bronversie, eigenaar, gemiste deadline en duurzame actorbon. Geen wijziging van getekende voorwaarden of externe opzegging.',
  bewijs: { op: '2026-12-16', gemeten: 'test/contract-beheer.test.js en test/contract-beheer-http.test.js: broneigendom, versie, licentietoewijzingen, deadline, herhaling, herstarts en ingetrokken rechten.' },
  afgetekend: { door: 'Codex: codecontrole en geautomatiseerde tests, geen productie-goedkeuring', op: '2026-12-16' }
};

module.exports = { CONTRACTEN };
