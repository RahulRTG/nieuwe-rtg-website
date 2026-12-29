/* ============================================================================
   MUTATIECONTRACT -- DE STAND VAN DE BELEIDSMOTOR (AUTHORITY.md fase 1).

   Deel van server/lib/mutatiecontracten.js; zie de kop daar voor de vorm. Een
   eigen bestand, want ./mutatiecontracten-leest.js zat aan de 10 kB-grens. De
   vorm is die van POST /api/office/mensdeur daar: de stand van een
   schaduwmeting, en de meting zelf schrijft via een andere ingang (res.finish).
   ========================================================================== */
'use strict';

const AF = { door: 'Claude Code, handler met de hand nagelezen en tegen een server gemeten', op: '2026-09-23' };

const CONTRACTEN = {
  'POST /api/office/beleidsmotor': {
    mutatieId: 'office.beleidsmotor',
    herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED' },
    stand: 'NOT_APPLICABLE',
    bewijs: { gemeten: 'tegen een draaiende server (test/beleidsmotor.test.js toets 2 en 4): 403 op een ' +
      'gedeelde kantoorsessie, 401 zonder sessie, 200 voor de eigenaar; twee keer lezen geeft dezelfde vorm', op: '2026-09-23' },
    nagekeken: 'met de hand, 2026-09-23: server/routes/office/beleidsmotor.js roept alleen ' +
      'kern.beleidsmotor.stand() aan, en die leest via eigen.kijk() plus een projectie van de RAM-buffer -- ' +
      'geen save(), geen toewijzing. De tellers zelf lopen via bewaak()/meelezer() op res.finish; ' +
      'ook dit verzoek telt daar mee als een waarneming van de boardroomdeur, en dat is die andere ingang',
    afgetekend: { door: 'Claude Code, handler met de hand nagelezen en tegen een server gemeten', op: '2026-09-23' }
  },
  'POST /api/office/beleidsmotor/waarom': {
    mutatieId: 'office.beleidsmotor.waarom',
    herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED' },
    stand: 'NOT_APPLICABLE',
    bewijs: { gemeten: 'tegen een draaiende server (test/beleidsmotor.test.js toets 8): 401 zonder sessie, 403 voor ' +
      'de gedeelde code, en per sessie op naam het besluit over zichzelf; twee keer vragen geeft hetzelfde', op: '2026-09-23' },
    nagekeken: 'met de hand, 2026-09-23: de handler roept alleen beleidsmotor.waarom(req) aan, en die leest de ' +
      'feiten van het token en rekent met regels.kan() -- geen save(), geen toewijzing. De poort ervoor ' +
      '(kluisAuth, gewikkeld) telt via res.finish mee in de schaduw; dat is de andere ingang',
    afgetekend: { door: 'Claude Code, handler met de hand nagelezen en tegen een server gemeten', op: '2026-09-23' }
  },
  'POST /api/office/beleidsmotor/review': {
    mutatieId: 'office.beleidsmotor.review',
    herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED' },
    stand: 'NOT_APPLICABLE',
    bewijs: { gemeten: 'tegen een draaiende server (test/beleidsmotor-review.test.js): 403 voor de gedeelde code, ' +
      '400 zonder reden, twee keer vragen geeft dezelfde houders, en onder schrijf-verloren geen lijst', op: '2026-09-23' },
    nagekeken: 'met de hand, 2026-09-23: de handler schrijft alleen een regel in het inzagejournaal ' +
      '(noteerVast, bewust een per inzage) en roept daarna beleidsmotor.review() aan, die de drie zetelbronnen ' +
      'leest -- geen save(), geen toewijzing',
    afgetekend: { door: 'Claude Code, handler met de hand nagelezen en tegen een server gemeten', op: '2026-09-23' }
  },
  /* De kantooruitnodiging (AUTHORITY.md fase 2) woont hier mee: dezelfde laag,
     de kantoordeur op naam. */
  /* Tot 11 oktober 2026 INTENTIONALLY_NON_IDEMPOTENT: een tweede oproep is een tweede
     uitnodiging, en dat blijft zo ZONDER sleutel. Maar een retry met DEZELFDE sleutel
     trok ook de uitnodiging in die de eigenaar net had doorgegeven. Besluit van de
     eigenaar: idempotent maken, in de vorm van foundation/gezinscode.js geef(). */
  'POST /api/office/kantoor/uitnodiging': {
    mutatieId: 'office.kantoor.uitnodiging',
    herkomst: 'mens',
    semantiek: { klasse: 'sleutelVereist' },
    toegang: { klasse: 'AUTHENTICATED' },
    stand: 'PROTECTED',
    bewijs: { gemeten: 'tegen een draaiende server (test/kantooruitnodiging-idem.test.js): dezelfde sleutel twee ' +
      'keer geeft 409 met herhaald, zonder kale code, en er staat een open uitnodiging; een verse sleutel maakt wel ' +
      'een nieuwe en trekt de vorige in; dezelfde sleutel voor een andere mens is geen herhaling', op: '2026-10-11' },
    nagekeken: 'Claude, 2026-10-11: maak() bindt uitgever, ontvanger en idem-hash in dezelfde collectietransactie ' +
      'als de uitgifte, en vergelijkt alleen met de laatste uitnodiging voor die ontvanger; de herhaling toont de ' +
      'code niet opnieuw (hij bestaat alleen als hash) en de generieke antwoordcaches blijven uitgesloten ' +
      '(lib/eenmalig-geheim-routes.js).',
    afgetekend: { door: 'Claude, uitnodiging.js en de route gelezen en de herhaling op een echte server beproefd', op: '2026-10-11' }
  },
  'POST /api/office/kantoor/uitnodigingen': {
    mutatieId: 'office.kantoor.uitnodigingen',
    herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED' },
    stand: 'NOT_APPLICABLE',
    bewijs: { gemeten: 'tegen een draaiende server (test/kantooruitnodiging.test.js): het overzicht met de ' +
      'koppelwegen, zonder hash', op: '2026-09-23' },
    nagekeken: 'met de hand, 2026-09-23: de handler roept alleen overzicht() aan, die leest via eigen.bak/kijk ' +
      'en schrijft niets',
    afgetekend: { door: 'Claude Code, handler met de hand nagelezen en tegen een server gemeten', op: '2026-09-23' }
  },
  /* Fase 8: de simulator. De sleutel per zaakdoos staat sinds B12 in ./mutatiecontracten-zaakdoos.js. */
  'POST /api/office/beleidsmotor/simulatie': {
    mutatieId: 'office.beleidsmotor.simulatie', herkomst: 'mens', semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED' }, stand: 'NOT_APPLICABLE',
    bewijs: { gemeten: 'tegen een draaiende server (test/beleidsmotor-review.test.js): de simulatie verandert niets aan ' +
      'de review erna, en onder schrijf-verloren geen antwoord', op: '2026-09-23' },
    nagekeken: 'met de hand, 2026-09-23: alleen een journaalregel (bewust een per vraag) en een rekensom in review.simuleer()',
    afgetekend: AF
  },
  /* De uitgave in het Werk OS (AUTHORITY.md par. 5e, vervolg). */
  'POST /api/bedrijf/uitgave/maak': {
    mutatieId: 'bedrijf.uitgave.maak', herkomst: 'mens', semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Zonder domeinsleutel is een tweede oproep een tweede uitgave. De optionele idem wordt aan actor en inhoud gebonden; opdrachtkoppelingen eisen die sleutel. Dezelfde factuur/rekening wordt geweigerd.',
    bewijs: { gemeten: 'Historische bronproeven: lokaal (2026-12-16) test/ondernemen-http.test.js en test/uitgave-beoordeling-http.test.js voor actuele rechten, dubbele factuur, exacte projectkoppeling en herstart; PR763 (2026-12-12) test/bedrijfuitgave.test.js en test/ondernemen-http.test.js voor herhaling, rechtenintrekking, functiescheiding en harde herstart. De gezamenlijke kandidaat is nog niet runtime-gemeten.', op: '2026-12-16' },
    nagekeken: 'uitgave-indienen bindt de optionele sleutel aan actor en inhoud en controleert actuele rechten vóór herhaling; de duurzame requestcommit bewaart uitgave en domeinbon samen. Alle drie generieke antwoordcaches zijn uitgesloten.',
    afgetekend: { door: 'Codex: bronintegratie van lokale en PR763-contracten; geen nieuwe productmeting of productie-goedkeuring', op: '2026-12-20' }
  },
  'POST /api/bedrijf/uitgaven': {
    mutatieId: 'bedrijf.uitgaven', herkomst: 'mens', semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: 'NOT_APPLICABLE',
    bewijs: { gemeten: 'test/bedrijfuitgave.test.js: de lijst met de berekende stand', op: '2026-09-23' },
    nagekeken: 'met de hand, 2026-09-23: de handler roept alleen toon() aan en schrijft niets; werkPoort met geld vraagt geen reden en logt dus niets',
    afgetekend: AF
  },
  'POST /api/bedrijf/uitgave/betaald': {
    mutatieId: 'bedrijf.uitgave.betaald', herkomst: 'mens', semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: 'PROTECTED',
    bewijs: { gemeten: 'test/bedrijfuitgave.test.js toets 5-6: een tweede notitie geeft 409 en laat de eerste staan. ' +
      'Een toestandscontrole en geen duplicaatlaag', op: '2026-09-23' },
    nagekeken: 'met de hand, 2026-09-23: de route weigert zodra u.betaald staat',
    afgetekend: AF
  },
  'POST /api/bedrijf/lid/tekengrens': {
    mutatieId: 'bedrijf.lid.tekengrens', herkomst: 'mens', semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: 'PROTECTED',
    bewijs: { gemeten: 'test/bedrijfuitgave.test.js toets 4: zetten en weghalen, en dezelfde waarde twee keer geeft dezelfde grens', op: '2026-09-23' },
    nagekeken: 'met de hand, 2026-09-23: de route zet l.tekengrensCenten op een waarde; een herhaling zet dezelfde waarde (en een journaalregel)',
    afgetekend: AF
  },
};

module.exports = { CONTRACTEN };
