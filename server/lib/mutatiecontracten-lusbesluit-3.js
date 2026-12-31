/* ============================================================================
   MUTATIECONTRACTEN -- LUSBESLUIT 3: wat een tweede gelijke oproep betekent.

   Dit bestand draagt de VORM en voegt -3a t/m -3d samen; de besluiten staan
   daar, per route een eigen zin na het lezen van de handler en de kern erachter.
   Er is niets uit een routenaam afgeleid.

   TWEE METINGEN, EN ZE BEWIJZEN NIET HETZELFDE. De herhaalproef stuurt eerst
   drie oproepen MET sleutel: a, b met dezelfde sleutel, c met een verse. Dat b
   niets doet, bewijst alleen de platformlaag (server/middleware/idempotentie.js).
   Wat de route ZELF doet, blijkt uit c en uit de twee kale oproepen erna. Elke
   zin hieronder leunt op die laatste twee, en zegt erbij wat alleen gelezen is.

   MANAGERPOORT EN VAARDIGHEID STAAN IN DE HANDLER (managerOnly, `cap`), niet in
   de routeregel. Ze heten daarom hier AUTHENTICATED met een `let` die de tweede
   controle noemt.
   ========================================================================== */
'use strict';

const OP = '2026-12-30';
const AFGETEKEND = { door: 'Claude, op grond van de route en de kern erachter; niet door een mens nagelezen', op: OP };
const LID = { klasse: 'AUTHENTICATED', deur: 'auth' };
const ZAAK = { klasse: 'AUTHENTICATED', deur: 'supplierAuth' };
const met = (deur, let_) => ({ ...deur, let: let_ });
const CHEF = met(ZAAK, 'de handler laat alleen de manager door (managerOnly)');
const vorm = (klasse, stand) => (mutatieId, toegang, gemeten, gelezen) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse }, toegang, stand,
  bewijs: { gemeten: 'herhaalproef: ' + gemeten, op: OP },
  nagekeken: 'gelezen, niet gemeten: ' + gelezen, afgetekend: AFGETEKEND });

/* De route leest. */
const leest = vorm('idempotent', 'NOT_APPLICABLE');
/* De route kan schrijven, maar de tweede keer staat het er al. */
const gelijk = vorm('idempotent', 'PROTECTED');
/* De stand van het object laat de stap maar een keer toe. */
const eens = vorm('hooguitEens', 'PROTECTED');
/* Een tweede oproep is een tweede handeling, tenzij hij dezelfde sleutel draagt. */
const sleutel = vorm('sleutelVereist', 'PROTECTED');
/* Een tweede oproep is met opzet een tweede handeling. */
const opnieuw = (mutatieId, toegang, waarom, gemeten, gelezen) => ({
  ...vorm('nietHerhaalbaar', 'INTENTIONALLY_NON_IDEMPOTENT')(mutatieId, toegang, gemeten, gelezen), waarom });

/* Uitkomsten die bij meer routes letterlijk gelijk waren. */
const STIL = 'alle oproepen, met sleutel en kaal, gaven 200 en geen ervan liet iets na in de gemeten collecties';
const DICHT = 'de eerste oproep deed het werk; de oproep met een verse sleutel en beide kale oproepen gaven 409 en veranderden niets';

module.exports = { OP, AFGETEKEND, LID, ZAAK, CHEF, met, leest, gelijk, eens, sleutel, opnieuw, STIL, DICHT };
module.exports.CONTRACTEN = Object.assign({},
  require('./mutatiecontracten-lusbesluit-3a').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-3b').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-3c').CONTRACTEN,
  require('./mutatiecontracten-lusbesluit-3d').CONTRACTEN);
