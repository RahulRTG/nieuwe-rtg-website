/* Lusbesluit 3c: routes die een WAARDE ZETTEN of iets weghalen. Twee keer
   hetzelfde zetten geeft dezelfde stand. Waar de proef `onbeschermd` zei, komt
   dat door een tijdstempel of een logregel, en dat staat er per route bij.
   Zie ./mutatiecontracten-lusbesluit-3.js voor de vorm. */
'use strict';

const { LID, ZAAK, CHEF, met, gelijk } = require('./mutatiecontracten-lusbesluit-3');
const REDACTIE = met(ZAAK, 'de handler eist de vaardigheid `redactie` van de zaak (eisRedactie)');
const ZET = 'de eerste oproep schreef; de oproep met een verse sleutel en beide kale oproepen gaven 200 zonder verschil in de gemeten collecties. ' +
  'Er werd kaal wel opnieuw bewaard';
const STEMPEL = 'zonder sleutel telt de proef deze route als ONBESCHERMD: elke gelijke oproep wijzigde de rij opnieuw, zonder dat er een rij bijkwam';

const CONTRACTEN = {
  'POST /api/supplier/mob/cdt/dienstverlener': gelijk('mob.cdt.dienstverlener', CHEF, STEMPEL,
    'er is een record per zaak dat in zijn geheel wordt overschreven (routes/mobiliteit/vervoerbewijs.js en de cdt-kern); bij gelijke invoer verschilt alleen het tijdstempel `vastgelegd`'),
  'POST /api/supplier/payroll/openvoorwerk': gelijk('payroll.openvoorwerk', met(ZAAK, 'de handler eist een persoonlijke login (actor.staffId) en zet alleen de eigen schakelaar'), STEMPEL,
    'zetOpenVoorWerk() zet of verwijdert een sleutel per zaak en medewerker; bij gelijke invoer verschilt alleen het tijdstempel `at`. De route schrijft met opzet geen regel in het zaaklog'),
  'POST /api/supplier/redactie/artikel/verwijder': gelijk('redactie.artikel.verwijder', REDACTIE, ZET,
    'het artikel wordt met een filter uit de lijst gehaald; is het al weg, dan verandert het filter niets'),
  'POST /api/supplier/redactie/rubriek/verwijder': gelijk('redactie.rubriek.verwijder', REDACTIE, ZET,
    'de rubriek wordt op naam uit de lijst gefilterd; een tweede keer valt er niets te filteren'),
  'POST /api/supplier/redactie/rubriek/bewaar': gelijk('redactie.rubriek.bewaar', REDACTIE, ZET,
    'de rubriek komt er alleen bij als de naam er nog niet in staat (includes), dus twee keer bewaren geeft een rubriek'),
  'POST /api/supplier/redactie/huisstijl': gelijk('redactie.huisstijl', REDACTIE, ZET,
    'de velden van de huisstijl worden overschreven met de gekeurde invoer'),
  'POST /api/supplier/redactie/site/bewaar': gelijk('redactie.site.bewaar', REDACTIE,
    'alle oproepen gaven 200 zonder verschil in de gemeten collecties; er werd kaal wel opnieuw bewaard. Het proeflijf droeg geen blokken',
    'de site wordt in haar geheel vervangen door wat er is meegestuurd, dus een tweede oproep voegt geen blokken toe; een blok zonder eigen id krijgt dan wel een nieuw id'),
  'POST /api/supplier/retail/klant/maten': gelijk('retail.klant.maten', met(ZAAK, 'de handler laat alleen een retailzaak door'), ZET,
    'de opgegeven maten worden per soort op het klantprofiel van deze winkel gezet; dezelfde maten geven hetzelfde profiel'),
  'POST /api/supplier/vak/capaciteit': gelijk('vak.capaciteit', met(ZAAK, 'de handler laat alleen een vakzaak door, en daarvan alleen de eigenaar'),
    'de eerste oproep schreef; de oproep met een verse sleutel en beide kale oproepen gaven 200 en veranderden niets',
    'de capaciteit is een getal op de zaak dat wordt overschreven'),
  'POST /api/supplier/vak/uren-zet': gelijk('vak.uren.zet', met(ZAAK, 'de handler laat alleen een vakzaak door, en daarvan alleen de eigenaar'),
    'met een verse sleutel veranderde er niets meer. Zonder sleutel telt de proef deze route als ONBESCHERMD, omdat elke oproep een regel in het activiteitenlog van de zaak zette; de openingstijden zelf veranderden niet',
    'urenZet() vervangt de openingstijden door de gekeurde invoer. De tweede logregel zegt dat iemand de tijden nogmaals bewaarde; er hangt geen boeking of bericht aan'),
  'POST /api/supplier/vak/klantnotitie': gelijk('vak.klantnotitie', met(ZAAK, 'de handler laat alleen een vakzaak door'), ZET,
    'klantNotitie() in kern/klantenboek.js bewaart een notitie per codenaam: tekst vervangt haar, een lege tekst wist haar'),
  'POST /api/thuis/blokkeer': gelijk('thuis.blokkeer', met(LID, 'de kern laat alleen de host of beheerder van het huis door'),
    ZET + '. Een wijziging in `rtgai` viel in de ronde die de platformlaag zelf beantwoordde',
    'blokkeer() in kern/thuis/aanbod.js haalt eerst elke overlappende blokkade weg en zet er dan een in; vrijgeven is een filter'),
  'POST /api/supplier/thuis/blokkeer': gelijk('supplier.thuis.blokkeer', CHEF, ZET,
    'dezelfde blokkeer() als aan de ledenkant, met de zaak als host: overlappende blokkades gaan eruit voor de nieuwe erin komt'),
  'POST /api/vonk/profiel': gelijk('vonk.profiel', { klasse: 'CAPABILITY_GATED', bevoegdheid: 'connection.profile.manage', deur: 'auth' }, ZET,
    'vonkProfielZet() overschrijft de velden van het eigen profiel met de gekeurde invoer, achter de poort voor volwassen, gekeurde leden')
};

module.exports = { CONTRACTEN };
