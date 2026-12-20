/* Nagekeken contracten van de Finance- en de Support-afdeling van een zaak
   (MARKETING.md par. 6.5 en 6.4, server/kern/marketing/finance.js en
   support.js). Naast die van marketing, omdat alle afdelingen hun voorstellen
   op dezelfde balie leggen.

   Beide routes eisen een supplier-token van een manager; de zaak komt uit dat
   token en nooit uit het lijf. Ze leggen alleen voorstellen op de balie en
   voeren niets uit: een herinnering wordt pas na goedkeuring een concept in
   RTMAIL, een afboeking pas na goedkeuring een factuur op betaald, een
   antwoord pas na goedkeuring een bericht in de gastchat.

   De marketingcontracten komen via dit bestand mee, zodat het verzamelbestand
   mutatiecontracten.js (vlak onder de grens) er maar een regel voor draagt. */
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
    waarom: 'De Payment Matcher legt per eenduidige koppeling een afboeking op de balie. Een boeking en een factuur die al in een voorstel staan, worden overgeslagen, dus een tweede verzoek maakt geen dubbel. De factuur verandert pas bij goedkeuring, en de uitgang kijkt dan opnieuw of hij nog open staat.',
    bewijs: bewijs('test/marketing-finance.test.js 5 en 6: alleen eenduidige koppelingen, een boeking maar een keer, niets afgeboekt tot goedkeuring'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/support/antwoorden': {
    mutatieId: 'supplier.marketing.support.antwoorden', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De Ticket Answerer legt per gastchat, draad in het zaakpostvak of open Werk OS-ticket waarin de ander het laatste woord heeft een antwoordconcept op de balie. Een gesprek waarvoor al een antwoord wacht, wordt overgeslagen, dus een tweede verzoek maakt geen dubbel. Er gaat pas iets naar de gast bij goedkeuring, en de uitgang kijkt dan opnieuw of er intussen al is geantwoord.',
    bewijs: bewijs('test/marketing-support.test.js 1, 6, 7, 9 en 10, test/marketing-routes.test.js 11 en 12: geen dubbel, niets verstuurd tot goedkeuring, daarna precies dat antwoord langs het kanaal van de vraag'),
    afgetekend: AF
  }
};
module.exports = Object.assign({}, require('./mutatiecontracten-marketing').CONTRACTEN, CONTRACTEN);
