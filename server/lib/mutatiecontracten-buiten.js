/* Mutatiecontracten voor Outreach en Research van het marketingteam per zaak
   (server/routes/supplier/marketing-buiten.js, MARKETING.md par. 6.1 en 6.3).
   Ingeladen via ./mutatiecontracten-finance.js, net als dat bestand via
   ./mutatiecontracten-marketing.js. */
'use strict';

const AUTH = { klasse: 'AUTHENTICATED' };
const AF = { door: 'Claude, outreach- en researchagents, balie en uitgang gelezen en beproefd', op: '2026-12-20' };
const bewijs = (wat) => ({ gemeten: wat, op: '2026-12-20' });

const CONTRACTEN = {
  'POST /api/supplier/marketing/outreach/openers': {
    mutatieId: 'supplier.marketing.outreach.openers', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De Opener Writer legt per open Mall-aanvraag binnen vak en werkgebied waarop de zaak nog niet reageerde een reactieconcept op de balie. Een aanvraag waarvoor al een voorstel wacht, wordt overgeslagen, dus een tweede verzoek maakt geen dubbel. Bij de aanvraag komt pas iets na goedkeuring, en de uitgang kijkt dan opnieuw of de aanvraag nog open staat.',
    bewijs: bewijs('test/marketing-outreach.test.js 1 en 2, test/marketing-routes.test.js 17: geen dubbel, niets gereageerd tot goedkeuring, daarna precies die reactie bij de aanvraag'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/research/markt': {
    mutatieId: 'supplier.marketing.research.markt', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs('test/marketing-outreach.test.js 3, test/marketing-routes.test.js 17: lezen schrijft niets'),
    nagekeken: 'Claude, 2026-12-20: de handler roept research.markt() aan; die leest via zaakKanalen.markt de kansverkenning van kern/onderneming/kans.js voor genre en plaats van de zaak uit het token. Geen save(), geen schrijfactie.',
    afgetekend: AF
  },
  'POST /api/supplier/marketing/research/briefs': {
    mutatieId: 'supplier.marketing.research.briefs', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs('test/marketing-outreach.test.js 4, test/marketing-routes.test.js 17: lezen schrijft niets'),
    nagekeken: 'Claude, 2026-12-20: de handler roept research.briefs() aan; die leest de ingeplande klussen van de komende zeven dagen en per klant de lezing van pipeline.belvoorbereiding. Geen save(), geen schrijfactie.',
    afgetekend: AF
  },
  'POST /api/supplier/marketing/analyse/mailkliks': {
    mutatieId: 'supplier.marketing.analyse.mailkliks', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs('test/marketing-kliks.test.js 4, test/marketing-draaiboeken-routes.test.js 6: lezen schrijft niets'),
    nagekeken: 'Claude, 2026-12-20: de handler roept zaakKanalen.mailKliks() aan; die leest met kijk() de kliktelling per mail van de zaak uit het token. Geen save(), geen schrijfactie.',
    afgetekend: AF
  },
  'POST /api/member/rtmail/klik': {
    mutatieId: 'member.rtmail.klik', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Een klikmelding telt een klik op een link in een mail van een zaak; twee keer klikken is twee kliks, net als twee keer zoeken in de RTG-browser. Er wordt geteld per mail en per link, nooit wie klikte. Alleen een bericht in het eigen postvak, van een zaak, met een link die echt in dat bericht staat, telt.',
    bewijs: bewijs('test/marketing-kliks.test.js 1 en 2, test/marketing-draaiboeken-routes.test.js 6: een klik telt per mail, een vreemde link of andermans bericht telt niet'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/analyse/campagnes': {
    mutatieId: 'supplier.marketing.analyse.campagnes', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs('test/marketing-campagnes.test.js 4, test/marketing-campagnes-routes.test.js 1: lezen schrijft niets'),
    nagekeken: 'Claude, 2026-12-20: de handler roept campagneLijst() aan; die leest met kijk() de campagnes van de zaak uit het token, en waarVoor() leest alleen de zaak. Geen save(), geen schrijfactie.',
    afgetekend: AF
  },
  'POST /api/supplier/marketing/analyse/campagnes/maak': {
    mutatieId: 'supplier.marketing.analyse.campagnes.maak', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Elke aanvraag maakt een nieuwe campagne met een eigen code, zodat twee stukken met dezelfde naam apart geteld worden. Het aantal is begrensd op vijftig per zaak.',
    bewijs: bewijs('test/marketing-campagnes.test.js 1 en 5, test/marketing-campagnes-routes.test.js 1: elke campagne krijgt een eigen code; boven de grens weigert hij'),
    afgetekend: AF
  },
  /* De rest van het team (server/routes/supplier/marketing-studio.js). */
  'POST /api/supplier/marketing/planning': lees('planning', 'test/marketing-studio-routes.test.js 3',
    'planOverzicht() leest de balie, de geplande PR-campagnes en het publicatiemoment van de site van de zaak uit het token. Geen save().'),
  'POST /api/supplier/marketing/research/trends': lees('research.trends', 'test/marketing-studio.test.js Trend Spotter, test/marketing-studio-routes.test.js 4',
    'trendLezing() telt hashtags in openbare Salon-posts per aantal leden. Geen save(), geen namen in de uitkomst.'),
  'POST /api/supplier/marketing/research/publiek': lees('research.publiek', 'test/marketing-studio.test.js Audience Researcher, test/marketing-studio-routes.test.js 4',
    'publiekLezing() telt klantenboek, volgers en aanmeldingen van de zaak uit het token. Geen save(), geen codenamen in de uitkomst.'),
  'POST /api/supplier/marketing/beeld': lees('beeld', 'test/marketing-beeld.test.js, test/marketing-studio-routes.test.js 3',
    'kern/marketing/beeld.js keuze() leest de foto\'s van de zaak en de openbare Salon-posts van zaken. Geen save().'),
  'POST /api/supplier/marketing/salon/reacties': {
    mutatieId: 'supplier.marketing.salon.reacties', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De Comment & DM-agent legt per Salon-reactie zonder antwoord van de zaak een concept op de balie. Een reactie waarvoor al een voorstel wacht of waarop de zaak al antwoordde, wordt overgeslagen, dus een tweede verzoek maakt geen dubbel. Onder de reactie komt pas iets na goedkeuring.',
    bewijs: bewijs('test/marketing-studio.test.js Comment & DM, test/marketing-studio-routes.test.js 2: geen dubbel, niets geplaatst tot goedkeuring, daarna precies dat antwoord onder de reactie'),
    afgetekend: AF
  },
  'POST /api/supplier/marketing/leadmagnet': {
    mutatieId: 'supplier.marketing.leadmagnet', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Elke aanvraag legt een nieuw voorstel met een aanmeldlink op de balie, zoals een agent dat doet. Er gaat niets naar buiten tot goedkeuring, en de balie is begrensd.',
    bewijs: bewijs('test/marketing-studio.test.js Lead Magnet, test/marketing-studio-routes.test.js 5: een voorstel met de link, niemand aangemeld'),
    afgetekend: AF
  }
};
function lees(id, toets, wat) {
  return { mutatieId: 'supplier.marketing.' + id, herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang: AUTH,
    stand: 'NOT_APPLICABLE', bewijs: bewijs(toets + ': lezen schrijft niets'), nagekeken: 'Claude, 2026-12-20: ' + wat, afgetekend: AF };
}
module.exports = { CONTRACTEN };
