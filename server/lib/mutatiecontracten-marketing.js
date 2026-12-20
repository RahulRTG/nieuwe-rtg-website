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
const AF2 = { door: 'Claude, draaiboeken en aanmelding gelezen en beproefd', op: '2026-12-20' };
const bewijs2 = (wat) => ({ gemeten: wat, op: '2026-12-20' });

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
  },
  'POST /api/supplier/marketing/draaiboek': {
    mutatieId: 'supplier.marketing.draaiboek.tellen', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs2('test/marketing-draaiboeken-routes.test.js 2: de zaak ziet een aantal en nooit namen'),
    nagekeken: 'Claude, 2026-12-20: de handler roept lijst() of tel() aan; die lezen met kijk() uit zaakpost en het klantenboek (alleen codenaam, aantal, laatste), roepen geen save() aan en raken geen bericht of externe dienst. supplierAuth zet de zaak uit het token.',
    afgetekend: AF2
  },
  'POST /api/supplier/marketing/draaiboek/start': {
    mutatieId: 'supplier.marketing.draaiboek.starten', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Starten dient alleen een voorstel in op de balie; elk verzoek is een nieuw voorstel. Een dubbel gaat nergens heen: niets verlaat de balie zonder goedkeuring van de manager, die het tweede afwijst.',
    bewijs: bewijs2('test/marketing-draaiboeken.test.js 5 en test/marketing-draaiboeken-routes.test.js 3: starten verstuurt niets'),
    afgetekend: AF2
  },
  'POST /api/supplier/marketing/hergebruik': {
    mutatieId: 'supplier.marketing.hergebruiken', herkomst: 'mens',
    semantiek: { klasse: 'hooguitEens' }, toegang: AUTH, stand: 'PROTECTED',
    bewijs: bewijs2('test/marketing-repurposer.test.js 4 en test/marketing-routes.test.js 7: een tweede keer legt voor een uitgang met een open of goedgekeurd afgeleid voorstel niets nieuws neer'),
    afgetekend: AF2
  },
  'POST /api/supplier/marketing/vindbaarheid': {
    mutatieId: 'supplier.marketing.vindbaarheid.lezen', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs2('test/marketing-vindbaar-routes.test.js 2 en 3: lezen geeft site, tellingen en suggesties'),
    nagekeken: 'Claude, 2026-12-20: de handler roept alleen vindbaar.lees() aan; die leest de site, de tellingen en de lege zoekwoorden via zaakKanalen.vindbaarheid() en leegZoekwoorden(), roept geen save() aan en schrijft niets. supplierAuth zet de zaak uit het token.',
    afgetekend: AF2
  },
  'POST /api/supplier/marketing/vindbaarheid/voorstel': {
    mutatieId: 'supplier.marketing.vindbaarheid.voorstel', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De SEO Writer dient alleen een voorstel in op de balie; elk verzoek is een nieuw voorstel. Een dubbel gaat nergens heen: niets verlaat de balie zonder goedkeuring van de manager, die het tweede afwijst.',
    bewijs: bewijs2('test/marketing-vindbaar.test.js 1 en test/marketing-vindbaar-routes.test.js 3: tot goedkeuring staat er niets op de site'),
    afgetekend: AF2
  },
  /* De zoekroute van de RTG-browser is van routes/webbrowser.js, maar telt sinds
     de vindbaarheid (MARKETING.md par. 3.5) wat er gebeurt: welke sites
     verschenen, of dat een zoekopdracht niets opleverde. Daarom staat haar
     contract hier, naast de afdeling die die tellingen leest. */
  'POST /api/browser/zoek': {
    mutatieId: 'browser.zoek', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: AUTH, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Zoeken verandert niets aan een site of een lid; het verhoogt alleen een telling per site per dag, of een huisbrede telling van een zoekwoord zonder resultaat. Een herhaalde zoekopdracht is een tweede zoekopdracht en telt dus twee keer; er wordt geen zoeker bewaard om dat te voorkomen, en dat is de bedoeling.',
    bewijs: bewijs2('test/webvindbaar.test.js 4 en 5: twee keer zoeken telt twee keer, zonder zoeker; een zin of adres wordt niet bewaard'),
    afgetekend: AF2
  },
  'POST /api/supplier/marketing/analyse': {
    mutatieId: 'supplier.marketing.analyse.lezen', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs2('test/marketing-analyse.test.js 4: lezen schrijft niets; test/marketing-routes.test.js 8'),
    nagekeken: 'Claude, 2026-12-20: de handler roept alleen analyse.lees() aan; die leest de balie met kijk() en de Salon-tellingen via zaakKanalen.salonCijfers(), roept geen save() aan en schrijft niets. supplierAuth zet de zaak uit het token.',
    afgetekend: AF2
  },
  'POST /api/member/zaakpost': {
    mutatieId: 'member.zaakpost.lezen', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'NOT_APPLICABLE',
    bewijs: bewijs2('test/marketing-draaiboeken-routes.test.js 1: het lid leest de eigen aanmeldingen'),
    nagekeken: 'Claude, 2026-12-20: de handler roept alleen aanmeldingenVan() aan; die leest met kijk() uit zaakpost en roept geen save() aan. De codenaam komt uit de sessie, nooit uit het lijf.',
    afgetekend: AF2
  },
  'POST /api/member/zaakpost/zet': {
    mutatieId: 'member.zaakpost.zetten', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: AUTH, stand: 'PROTECTED',
    bewijs: bewijs2('test/marketing-draaiboeken.test.js 1: aan of uit zetten is een eindstand; tweemaal dezelfde keuze laat dezelfde stand achter'),
    afgetekend: AF2
  }
};
module.exports = { CONTRACTEN };
