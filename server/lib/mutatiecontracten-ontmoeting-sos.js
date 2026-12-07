/* Het handmatige SOS-bericht is een eigen, modelvrije gebeurtenis voor de
   meldkamer. Een geslaagde verzending voegt een getimestampte regel toe aan
   een al open SOS; hij vervangt nooit een bestaande regel of de SOS zelf. */
'use strict';

const AF = {
  door: 'Codex, route en gerichte SOS-regressietoets gelezen',
  op: '2026-11-14'
};

const CONTRACTEN = {
  'POST /api/ontmoeten/noodtekst': {
    mutatieId: 'ontmoeten.noodtekst',
    herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: {
      klasse: 'OBJECT_SCOPED',
      objectVeld: 'dateId',
      uitleg: 'auth levert het ingelogde lid; dateVoor() accepteert alleen een afspraak waaraan dat lid deelneemt.'
    },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Elke bewuste verzending is een afzonderlijke, bewaarde statusregel voor RTG-kantoor. ' +
      'De client blokkeert dubbelklikken tijdens de vlucht en leegt het veld na succes; een later opnieuw verstuurde ' +
      'regel mag dus niet stil een eerdere noodmelding overschrijven.',
    bewijs: {
      gemeten: 'test/ontmoeting.test.js toets 7: twee bewuste identieke zendingen krijgen verschillende tekstId’s en blijven als twee regels bij dezelfde open SOS zichtbaar voor kantoor.',
      op: '2026-11-14'
    },
    afgetekend: AF
  }
};

module.exports = { CONTRACTEN };
