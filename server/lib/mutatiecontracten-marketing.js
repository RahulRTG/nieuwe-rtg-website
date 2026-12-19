/* Nagekeken contracten van het marketingteam van een zaak (MARKETING.md,
   server/routes/supplier/marketing.js, motor in server/kern/marketing/).

   Alle zes routes eisen een supplier-token van een manager; de zaak komt uit
   dat token en nooit uit het lijf. Twee lezers schrijven niets (kijk() in de
   motor schept ook geen lege collectie). De drie schrijvers bewaken zichzelf
   met de stand: het dossier met het versienummer dat de schrijver zag, een
   besluit op de balie met de status van het voorstel. Een voorstel indienen is
   met opzet niet herhaalbaar: elk voorstel is een nieuw voorstel, en een
   agent doet niets anders dan een voorstel indienen. */
'use strict';
const AUTH = { klasse: 'AUTHENTICATED' };
const AF = { door: 'Claude, motor en routes gelezen en beproefd', op: '2026-12-18' };
const bewijs = (wat) => ({ gemeten: wat, op: '2026-12-18' });

const CONTRACTEN = {
  'POST /api/supplier/marketing/dossier': {
    mutatieId: 'supplier.marketing.dossier.lezen', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs('test/marketing-kern.test.js 2: lezen schept merkdossiers noch marketingbalie'),
    nagekeken: 'Claude, 2026-12-18: de handler roept alleen lees() of lijst() aan; die lezen met kijk() uit merkdossiers, marketingbalie en marketingjournaal, roepen geen save() aan en raken geen bestand, bericht of externe dienst. supplierAuth zet de zaak uit het token.',
    afgetekend: AF
  },
  'POST /api/supplier/marketing/dossier/zet': {
    mutatieId: 'supplier.marketing.dossier.zetten', herkomst: 'mens',
    semantiek: { klasse: 'hooguitEens' }, toegang: AUTH, stand: 'PROTECTED',
    bewijs: bewijs('test/marketing-kern.test.js 4 en test/marketing-routes.test.js 2: dezelfde versie een tweede keer geeft 409 en schrijft niets'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/balie': {
    mutatieId: 'supplier.marketing.balie.lezen', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs('test/marketing-kern.test.js 2: lezen schept merkdossiers noch marketingbalie'),
    nagekeken: 'Claude, 2026-12-18: de handler roept alleen lees() of lijst() aan; die lezen met kijk() uit merkdossiers, marketingbalie en marketingjournaal, roepen geen save() aan en raken geen bestand, bericht of externe dienst. supplierAuth zet de zaak uit het token.',
    afgetekend: AF
  },
  'POST /api/supplier/marketing/balie/voorstel': {
    mutatieId: 'supplier.marketing.balie.voorstel', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Elk voorstel is een nieuw voorstel. Een dubbel voorstel gaat nergens heen: niets verlaat de balie zonder goedkeuring van de manager, die het tweede afwijst.',
    bewijs: bewijs('test/marketing-kern.test.js 7: een voorstel verandert niets buiten marketingbalie'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/balie/beslis': {
    mutatieId: 'supplier.marketing.balie.beslissen', herkomst: 'mens',
    semantiek: { klasse: 'hooguitEens' }, toegang: AUTH, stand: 'PROTECTED',
    bewijs: bewijs('test/marketing-kern.test.js 11 en test/marketing-routes.test.js 4: een afgehandeld voorstel opnieuw beslissen geeft 409'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/agent': {
    mutatieId: 'supplier.marketing.agent.schrijven', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Een agent dient alleen een voorstel in op de balie; elk verzoek is een nieuw voorstel. Een dubbel voorstel gaat nergens heen: niets verlaat de balie zonder goedkeuring van de manager, die het tweede afwijst.',
    bewijs: bewijs('test/marketing-kern.test.js 16: een geweigerde agent schept geen marketingbalie; test/marketing-routes.test.js 5'),
    afgetekend: AF
  }
};
module.exports = { CONTRACTEN };
