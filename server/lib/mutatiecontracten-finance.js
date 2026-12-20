/* Nagekeken contracten van de Finance-afdeling van een zaak (MARKETING.md
   par. 6.5, server/kern/marketing/finance.js). Naast die van marketing, omdat
   beide afdelingen hun voorstellen op dezelfde balie leggen.

   Beide routes eisen een supplier-token van een manager; de zaak komt uit dat
   token en nooit uit het lijf. Ze leggen alleen voorstellen op de balie en
   voeren niets uit: een herinnering wordt pas na goedkeuring een concept in
   RTMAIL, een afboeking pas na goedkeuring een factuur op betaald. */
'use strict';
const AUTH = { klasse: 'AUTHENTICATED' };
const AF = { door: 'Claude, finance-agents, balie en uitgang gelezen en beproefd', op: '2026-12-20' };
const bewijs = (wat) => ({ gemeten: wat, op: '2026-12-20' });

const CONTRACTEN = {
  'POST /api/supplier/marketing/finance/herinneringen': {
    mutatieId: 'supplier.marketing.finance.herinneringen', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De Invoice Chaser legt per vervallen factuur een herinnering op de balie. Een tweede verzoek maakt geen dubbel: de motor slaat een factuur over waarvoor al een herinnering wacht of binnen veertien dagen is goedgekeurd. Een teruggespeeld antwoord zou een telling melden die niet meer klopt.',
    bewijs: bewijs('test/marketing-finance.test.js 1 en 2: alleen vervallen facturen, geen tweede voorstel, niets uitgevoerd tot goedkeuring'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/finance/koppelen': {
    mutatieId: 'supplier.marketing.finance.koppelen', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De Payment Matcher legt per eenduidige koppeling een afboeking op de balie. Een boeking en een factuur die al in een voorstel staan, worden overgeslagen, dus een tweede verzoek maakt geen dubbel. De factuur verandert pas bij goedkeuring. De zuivere kanaalcontrole herleest vóór het besluit en de uitvoering de gebonden factuur en bankboeking en toetst de eenduidige match opnieuw; ontbrekende of gewijzigde onderbouwing geeft 409 zonder akkoord.',
    bewijs: bewijs('test/marketing-finance.test.js 5 en 6: alleen eenduidige koppelingen, een boeking maar een keer, niets afgeboekt tot goedkeuring'),
    afgetekend: AF
  }
};
module.exports = { CONTRACTEN };
