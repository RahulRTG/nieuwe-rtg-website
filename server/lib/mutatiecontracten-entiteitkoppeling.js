/* Mutatiecontracten voor wat er gebeurt met een werkruimte die aan een entiteit hangt:
   betalen van haar rekening (server/bedrijf/entiteitbetaling.js), en het losmaken door
   haar eigenaar vanuit zijn concern (server/routes/concern/werkruimte.js). Een eigen
   bestand omdat ./mutatiecontracten-werkbetaling.js, waar de andere kant van dezelfde
   koppeling staat, tegen de bestandsgrens zit; zelfde vorm, zelfde velden. */
'use strict';

const AF = { door: 'Claude Code, handler met de hand nagelezen en tegen een server gemeten', op: '2026-12-22' };

const CONTRACTEN = {
  'POST /api/bedrijf/uitgave/betaal': {
    mutatieId: 'bedrijf.uitgave.betaal', herkomst: 'mens', semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: 'PROTECTED',
    bewijs: { gemeten: 'test/entiteitrekening.test.js toets 3-4: een tweede druk geeft 409 en het saldo blijft gelijk. ' +
      'test/entiteitbetaling.pg.test.js toets 1-4, op PostgreSQL: na een botsing, een vertrek of een gestopte server ' +
      'krijgt de bank nooit een tweede opdracht en gaat het geld een keer van de rekening', op: '2026-12-22' },
    nagekeken: 'met de hand, 2026-12-22: bedrijf/entiteitbetaling.js legt de start vast voordat de bank wordt gebeld ' +
      '(bedrijf/eerstvast.js), weigert zodra u.betaald staat, en entiteitBetaal geeft altijd de uitgave als sleutel mee',
    afgetekend: AF
  },
  'POST /api/concern/entiteit/werkruimte/los': {
    mutatieId: 'concern.entiteit.werkruimte.los', herkomst: 'mens', semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'entiteit' }, stand: 'PROTECTED',
    bewijs: { gemeten: 'test/entiteitbetaling-vertrek.test.js toets 3: los is een toestand; een tweede keer geeft 404 en ' +
      'zet geen tweede journaalregel. Een toestandscontrole en geen duplicaatlaag', op: '2026-12-22' },
    nagekeken: 'met de hand, 2026-12-22: bedrijf/entiteitkoppeling.js entiteitLosVanBuiten() weigert zodra w.entiteitId ' +
      'niet (meer) deze entiteit is, en wist anders de koppeling, het meelezen, de betaalwijze en de tekenwijze, plus een journaalregel',
    afgetekend: AF
  }
};

module.exports = { CONTRACTEN };
