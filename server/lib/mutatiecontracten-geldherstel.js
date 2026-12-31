/* Nagekeken contracten van Geldherstel op het kantoor (29 december 2026): de
   ceremonies en leesroutes achter public/apps/kantoor-geld.html, en Rahul op het
   kantoor. De handelingen zelf (factuurcorrectie, asset/fees, terugboeking) hadden
   hun contract al. */
'use strict';
const AF = { door: 'Claude Code, routes en toetsen gelezen en beproefd; niet door een mens nagelezen', op: '2026-12-29' };
const CONTRACTEN = {
  'POST /api/office/pay/factuurcorrectie/opties': {
    mutatieId: 'zwaar.opties.factuurcorrectie', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'kluisAuth' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'een verse uitdaging per aanroep: een herhaalde challenge is een herbruikbare challenge',
    bewijs: { gemeten: 'test/factuurcorrectie.test.js toets 5 en 13 tegen een echte server: de passkey is aan dit lid en deze factuur gebonden, en het lid zelf krijgt 403', op: '2026-12-29' },
    afgetekend: AF
  },
  'POST /api/office/asset/fees/opties': {
    mutatieId: 'zwaar.opties.assetfees', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'kluisAuth' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'een verse uitdaging per aanroep: een herhaalde challenge is een herbruikbare challenge',
    bewijs: { gemeten: 'test/assets.test.js tegen een echte server: de gedeelde code 403, en zonder passkey wordt er niet geind', op: '2026-12-29' },
    afgetekend: AF
  },
  'POST /api/office/pay/factuurcorrectie/zoek': {
    mutatieId: 'pay.factuurcorrectie.zoek', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'kluisAuth' },
    stand: 'NOT_APPLICABLE',
    nagekeken: 'routes/kantoren/factuurcorrectie.js gelezen: leest de facturen van een lid en kopieert ze; de enige schrijfactie is de regel in het auditlog dat iemand keek',
    bewijs: { gemeten: 'test/factuurcorrectie.test.js toets 12 tegen een echte server: de gedeelde code 403, een onbekende codenaam 404, en geen naam of mailadres in het antwoord', op: '2026-12-29' },
    afgetekend: AF
  },
  'POST /api/office/pay/rtgfactuur/open': {
    mutatieId: 'pay.rtgfactuur.open', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'kluisAuth' },
    stand: 'NOT_APPLICABLE',
    nagekeken: 'kern/facturatie/kantoorontvangst.js gelezen: rtgFacturen() filtert de facturen van RTG aan zaken en kopieert velden; geen save() en geen toewijzing',
    bewijs: { gemeten: 'test/rtgfactuur.test.js tegen een echte server: de gedeelde code en een zaak krijgen 403 of 401, en twee keer lezen geeft hetzelfde', op: '2026-12-30' },
    afgetekend: { ...AF, op: '2026-12-30' }
  },
  'POST /api/office/pay/rtgfactuur': {
    mutatieId: 'pay.rtgfactuur.boek', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'kluisAuth' },
    stand: 'PROTECTED',
    bewijs: { gemeten: 'test/rtgfactuur.test.js tegen een echte server: twee tegelijk geven een afboeking, een auditregel en een bericht; de tweede zegt herhaald', op: '2026-12-30' },
    afgetekend: { ...AF, op: '2026-12-30' }
  },
  'POST /api/office/rahul': {
    mutatieId: 'office.rahul', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'naamAuth' },
    stand: 'NOT_APPLICABLE',
    nagekeken: 'routes/kantoren/rahul.js gelezen: antwoordt uit een vaste lijst en drie tellingen, en langs het stuur alleen met de wereld office, waarvan KLEIN en VOORSTEL leeg zijn; geen save() en geen toewijzing',
    bewijs: { gemeten: 'test/kantoorrahul.test.js tegen een echte server: de gedeelde code 403, en een opdracht levert geen handeling en geen voorstel op', op: '2026-12-29' },
    afgetekend: AF
  }
};
module.exports = { CONTRACTEN };
