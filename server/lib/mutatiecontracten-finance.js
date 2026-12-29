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
  },
  'POST /api/supplier/marketing/pipeline/opvolgen': {
    mutatieId: 'supplier.marketing.pipeline.opvolgen', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De Follow-up Writer legt per offerte die tien dagen of langer bij de klant ligt een opvolgconcept op de balie. Een offerte waarvoor al een voorstel wacht of die binnen veertien dagen is opgevolgd, wordt overgeslagen, dus een tweede verzoek maakt geen dubbel. Pas na goedkeuring staat er een concept in RTMAIL, en de uitgang kijkt dan opnieuw of de offerte nog bij de klant ligt.',
    bewijs: bewijs('test/marketing-pipeline.test.js 1 en 2, test/marketing-routes.test.js 13: geen dubbel, niets klaargezet tot goedkeuring, daarna een concept aan de klant'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/pipeline/voorbereiding': {
    mutatieId: 'supplier.marketing.pipeline.voorbereiding', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs('test/marketing-pipeline.test.js 4: lezen schrijft niets; test/marketing-routes.test.js 13'),
    nagekeken: 'Claude, 2026-12-20: de handler roept alleen pipeline.belvoorbereiding() aan; die leest via zaakKanalen het klantenboek, de offertes en de open facturen van de zaak uit het token, roept geen save() aan en schrijft niets.',
    afgetekend: AF
  },
  'POST /api/supplier/marketing/finance/factuur': {
    mutatieId: 'supplier.marketing.finance.factuur', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De Invoice Writer zet de opdracht van de manager om in een factuurplan op de balie. Twee keer dezelfde opdracht kan twee bedoelde facturen zijn, dus er wordt niet ontdubbeld; er wordt ook niets geboekt. Pas goedkeuren boekt, duurzaam, precies de regels die dan op de balie staan.',
    bewijs: bewijs('test/marketing-finance.test.js 10, test/facturatie.test.js 4: een voorstel boekt niets, goedkeuren boekt wat er na aanpassing staat'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/delivery/kickoff': {
    mutatieId: 'supplier.marketing.delivery.kickoff', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De Kickoff Writer legt per lopende klus zonder kickoff een bericht op de balie. Een klus waarvoor er al een wacht of is goedgekeurd, wordt overgeslagen, dus een tweede verzoek maakt geen dubbel. Pas na goedkeuring staat er een concept in RTMAIL, en de uitgang kijkt dan opnieuw of de klus nog loopt.',
    bewijs: bewijs('test/marketing-delivery.test.js 1 en 2, test/marketing-routes.test.js 14: geen dubbel, niets klaargezet tot goedkeuring'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/delivery/updates': {
    mutatieId: 'supplier.marketing.delivery.updates', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De Weekly Update legt een week na een goedgekeurde kickoff, en daarna hooguit eens per week, een stand op de balie. Zolang er een update wacht of de laatste minder dan een week oud is, wordt de klus overgeslagen, dus een tweede verzoek maakt geen dubbel.',
    bewijs: bewijs('test/marketing-delivery.test.js 3, test/marketing-routes.test.js 14: pas na een week, hooguit eens per week, niets klaargezet tot goedkeuring'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/support/helpdocs': {
    mutatieId: 'supplier.marketing.support.helpdocs', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Help Docs legt een pagina met veelgestelde vragen op de balie uit wat de zaak al beantwoordde. Wacht er al zo een, dan komt er geen tweede. Op de site komt pas iets na goedkeuring, als concept dat de leiding zelf publiceert.',
    bewijs: bewijs('test/marketing-support.test.js 12: pas vanaf twee beantwoorde vragen, geen tweede zolang er een wacht, niets op de site tot goedkeuring'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/teampost': {
    mutatieId: 'supplier.marketing.teampost.lezen', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs('test/marketing-routes.test.js 16: lezen toont de eigen teams en de koppeling, en schrijft niets; test/marketing-teampost-vertrek.test.js 1: een vervallen koppeling zegt waarom en noemt niemand'),
    nagekeken: 'Claude, 2026-12-22: de handler leest marketing.teampost.stand() en zaakKanalen.eigenTeams() voor het ledenaccount uit de sessie; geen save(), geen schrijfactie.',
    afgetekend: AF
  },
  'POST /api/supplier/marketing/teampost/zet': {
    mutatieId: 'supplier.marketing.teampost.zetten', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'PROTECTED',
    bewijs: bewijs('test/marketing-routes.test.js 16: een team koppelen of ontkoppelen is een eindstand; tweemaal hetzelfde team laat dezelfde koppeling achter, een vreemd team geeft 403; test/marketing-teampost-vertrek.test.js 3: wie geen beheerder van de zaak op eigen naam is ook'),
    afgetekend: AF
  }
};
module.exports = { CONTRACTEN };
