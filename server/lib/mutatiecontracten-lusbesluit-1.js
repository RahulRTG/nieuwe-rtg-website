/* ============================================================================
   MUTATIECONTRACTEN -- HET LUSBESLUIT, DEEL 1: DE VORM EN DE VERZAMELING.

   Routes die al maanden meeliepen zonder dat iemand had opgeschreven wat een
   tweede, gelijke oproep betekent. Zie de kop van ./mutatiecontracten.js.

   ELKE REGEL IS GELEZEN. De tekst per route hieronder in 1a t/m 1e komt uit de
   handler en de kern erachter, niet uit de naam van de route. De hulpjes hier
   dragen alleen de vorm en de zin over de meting.

   WAT DE METING ZEGT. De idemproef van 30 december 2026 deed twee dingen. MET
   een sleutel ving de platformlaag (server/middleware/idempotentie.js) de
   herhaling op; dat geldt voor al deze routes en zegt niets over de handler
   zelf. ZONDER sleutel, de kale dubbeltik, keek hij naar de gemeten collecties
   en telde hij schrijfpogingen via save(), mail en sms. Bestanden, aanroepen
   naar buiten en de versleutelde ledenstaat (member_state) ziet hij niet. Waar
   een uitspraak op lezen rust en niet op meten, staat dat erbij.
   ========================================================================== */
'use strict';

const OP = '2026-12-30';
const AFGETEKEND = { door: 'Claude, op grond van de route en de kern erachter; niet door een mens nagelezen', op: OP };

const AUTH = { klasse: 'AUTHENTICATED' };
const authLet = (tekst) => ({ klasse: 'AUTHENTICATED', let: tekst });
const object = (objectVeld, uitleg) => ({ klasse: 'OBJECT_SCOPED', objectVeld, uitleg });

const KAAL = 'Idemproef van 30-12-2026, kale dubbeltik: ';

/* Leest alleen: de meting is lijn een, het nalezen lijn twee. */
const leest = (mutatieId, toegang, gelezen) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang, stand: 'NOT_APPLICABLE',
  nagekeken: 'Claude, ' + OP + ': ' + gelezen,
  bewijs: { gemeten: KAAL + 'beide oproepen gaven 200, lieten niets na in de gemeten collecties en ' +
    'deden geen schrijfpoging via save(), geen mail en geen sms.', op: OP },
  afgetekend: AFGETEKEND
});

const beschermd = (mutatieId, klasse, toegang, gemeten, gelezen) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse }, toegang, stand: 'PROTECTED',
  nagekeken: 'Claude, ' + OP + ': ' + gelezen,
  bewijs: { gemeten: KAAL + gemeten, op: OP },
  afgetekend: AFGETEKEND
});

const tweede = (mutatieId, toegang, waarom, gemeten) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse: 'nietHerhaalbaar' }, toegang,
  stand: 'INTENTIONALLY_NON_IDEMPOTENT', waarom,
  bewijs: { gemeten: KAAL + gemeten, op: OP },
  afgetekend: AFGETEKEND
});

module.exports = { AUTH, authLet, object, leest, beschermd, tweede };
module.exports.CONTRACTEN = Object.assign({},
  require('./mutatiecontracten-lusbesluit-1a').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-1b').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-1c').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-1d').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-1e').CONTRACTEN);
