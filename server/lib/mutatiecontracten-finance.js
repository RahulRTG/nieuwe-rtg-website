/* Nagekeken contracten van de Finance- en de Support-afdeling van een zaak
   (MARKETING.md par. 6.5 en 6.4, server/kern/marketing/finance.js en
   support.js). Naast die van marketing, omdat alle afdelingen hun voorstellen
   op dezelfde balie leggen.

   Deze routes eisen actueel managergezag via supplierAuth; de zaak komt uit
   die gevalideerde context en nooit uit het lijf. Ze leggen alleen voorstellen op de balie en
   voeren niets uit: een herinnering wordt pas na goedkeuring een concept in
   RTMAIL, een afboeking pas na goedkeuring een factuur op betaald, een
   antwoord pas na goedkeuring een bericht in de gastchat. */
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
  },
  'POST /api/supplier/marketing/support/antwoorden': {
    mutatieId: 'supplier.marketing.support.antwoorden', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De Ticket Answerer legt per gastchat waarin de gast het laatste woord heeft een antwoordconcept op de balie. Een chat waarvoor al een antwoord wacht, wordt overgeslagen, dus een tweede verzoek maakt geen dubbel. Een akkoord bindt de gelezen concepttekst en volledige gesprekbron. De kanaaleigenaar controleert die bron puur voor het besluit en opnieuw voor verzending; pas een bevestigd bericht behandelt het voorstel. Ingetrokken deelname verbergt opgeslagen gastinhoud bij lezing.',
    bewijs: bewijs('Nog niet gemeten op de gezamenlijke kandidaat. Regressiebron: test/marketing-support.test.js, test/marketing-routes.test.js 10 en 11 en test/leverancier-marketing-ds.e2e.js; gesprekbinding, gelezen tekst, deelname en bevestigde verzending'),
    afgetekend: { door: 'Support-broncontract voorbereid; onafhankelijke review en runtime staan open', op: '2026-12-20' }
  }
};
module.exports = { CONTRACTEN };
