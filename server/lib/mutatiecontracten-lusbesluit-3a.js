/* Lusbesluit 3a: routes die ALLEEN LEZEN. Zie ./mutatiecontracten-lusbesluit-3.js
   voor de vorm en voor wat de herhaalproef wel en niet bewijst. */
'use strict';

const { LID, ZAAK, met, leest, STIL } = require('./mutatiecontracten-lusbesluit-3');
const REDACTIE = met(ZAAK, 'de handler eist de vaardigheid `redactie` van de zaak (eisRedactie)');
const RETAIL = met(ZAAK, 'de handler laat alleen een retailzaak door');
const VAK = met(ZAAK, 'alleen een dienstverlenende zaak: het bord toetst dat in de kern, de uren in de handler');
const WERKRUIMTE = { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' };

const CONTRACTEN = {
  'POST /api/supplier/keten/status': leest('keten.status', ZAAK,
    STIL + '; een enkele wijziging in `rtgai` viel in de ronde die de platformlaag zelf beantwoordde en komt dus niet van deze route',
    'status() in kern/ketenchat.js bouwt links, kanalen en kandidaten op uit kijk(), dat niets aanlegt; bak() en save() staan alleen in de schrijvende functies ernaast'),
  'POST /api/supplier/redactie/artikelen': leest('redactie.artikelen', REDACTIE, STIL,
    'de route in routes/journalistiek.js haalt de artikelen van de eigen redactie op via toon(), dat een ontbrekende redactie toont zonder haar aan te leggen'),
  'POST /api/supplier/redactie/staat': leest('redactie.staat', REDACTIE, STIL,
    'huisstijl, rubrieken en site komen uit toon(); er is geen toewijzing aan de opslag en geen save()'),
  'POST /api/supplier/redactie/assist': leest('redactie.assist', REDACTIE, STIL,
    'de schrijfhulp geeft een voorstel terug en bewaart het niet; overnemen gaat via de aparte bewaarroute. Staat er een model aan, dan is een tweede vraag wel een tweede rekenbeurt buiten de gemeten opslag'),
  'POST /api/supplier/retail': leest('retail.staat', RETAIL,
    'alle oproepen gaven 200; alleen bij de allereerste veranderde de sessierij (inloggen), daarna met verse sleutel en kaal niets',
    'retailState() in kern/retail/vloerbeeld.js telt en toont artikelen, voorraad en verkoop; geen toewijzing, geen save()'),
  'POST /api/supplier/retail/zoek': leest('retail.zoek', RETAIL, STIL,
    'voorraadZoek() in kern/retail/vloer.js filtert de eigen artikelen op de zoekterm en geeft kopieen terug'),
  'POST /api/supplier/vak/bord': leest('vak.bord', VAK, STIL,
    'bord() in kern/vakwerk/index.js filtert de boekingen van de eigen zaak en rekent de dagtotalen; geen save()'),
  'POST /api/supplier/vak/uren': leest('vak.uren', VAK, STIL,
    'uren() in kern/vakwerk/agenda.js geeft de openingstijden terug, of de standaard als er geen staan, zonder die standaard te bewaren'),
  'POST /api/supplier/mob/plekken': leest('mob.plekken', ZAAK, STIL,
    'de plekkenlijst in kern/mobiliteit/plekken.js bouwt zaken en haltes op uit opslag.vreemd en leest favorieten met opslag.lees(), dat niets aanlegt'),
  'POST /api/tenant/export': leest('tenant.export', met(WERKRUIMTE, 'alleen met het beheer-token van die werkruimte (beheerVan)'),
    'zonder tenant: ' + STIL,
    'uitgang.exporteer() kopieert de werkruimte en rekent de controlesom; de route zet geenQuotum, dus ook met een tenant telt de opvraag niet mee'),
  'POST /api/tenant/status': leest('tenant.status', met(WERKRUIMTE, 'met het beheer-token, of als lid met het recht `werkruimte` (routes/tenant/poort.js)'),
    'zonder tenant: ' + STIL + '. De proef raakte dus alleen de korte tak "geen tenant"',
    'met een tenant stelt bewijs.stand() contract, verbruik en beweringen samen uit het register; de route zet geenQuotum en schrijft niet'),
  'POST /api/tenant/groepen': leest('tenant.groepen', met(WERKRUIMTE, 'alleen met het beheer-token (beheerVan). Bij een tenant telt die deur elke oproep mee in het contractquotum (bedrijf/deuren.js); dat is verbruik en geen inhoud'),
    'zonder tenant: ' + STIL,
    'de route filtert t.groepen op de eigen werkruimte en leest het merk; het enige wat bij een tenant oploopt is de verbruiksteller van de deur'),
  'POST /api/webauthn/lijst': leest('webauthn.lijst', met(LID, 'de handler eist een eigen account; een sessie zonder account krijgt een weigering'), STIL,
    'webauthnLijst() leest via kijkLijsten() en spoorLees() in kern/webauthn-beheer.js; beide kijken zonder een lege lijst aan te leggen')
};

module.exports = { CONTRACTEN };
