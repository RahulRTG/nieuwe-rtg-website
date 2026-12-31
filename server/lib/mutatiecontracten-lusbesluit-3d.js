/* Lusbesluit 3d: STAPPEN DIE MAAR EEN KEER KUNNEN, routes die op een SLEUTEL
   leunen, en routes waar een tweede oproep MET OPZET een tweede handeling is.
   Zie ./mutatiecontracten-lusbesluit-3.js voor de vorm. */
'use strict';

const { LID, ZAAK, CHEF, met, eens, sleutel, opnieuw, DICHT } = require('./mutatiecontracten-lusbesluit-3');
const PARTIJ = met(LID, 'de kern laat alleen de gast, de host en de medebeheerder van deze boeking door');
const GAST = met(LID, 'de kern vindt de boeking alleen voor de gast zelf; een ander krijgt 404');
const HOST = met(LID, 'de kern laat alleen de host of medebeheerder van het huis beslissen');
const KAAL = 'met dezelfde sleutel een keer uitgevoerd; ZONDER sleutel ONBESCHERMD: elke gelijke oproep deed het werk opnieuw';

const CONTRACTEN = {
  'POST /api/supplier/handel/intrekken': eens('handel.intrekken', CHEF, DICHT,
    'magStap() in de handelsketen laat intrekken alleen toe vanuit een open aanvraag; ingetrokken is een eindstand'),
  'POST /api/supplier/handel/plannen': eens('handel.plannen', ZAAK, DICHT,
    'magStap() laat plannen alleen toe vanuit gegund; daarna staat de stand op gepland en past de stap niet meer'),
  'POST /api/supplier/handel/leveren': eens('handel.leveren', ZAAK, DICHT,
    'magStap() laat leveren toe vanuit gegund of gepland; daarna wacht de levering op keuring en meldt een tweede oproep niets aan de koper'),
  'POST /api/supplier/inkoop/annuleer': eens('inkoop.annuleer', ZAAK, DICHT,
    'annuleren kan alleen zolang de bestelling op aangevraagd of wacht-akkoord staat, dus voorraad en budget komen een keer terug'),
  'POST /api/supplier/mob/toewijzen': eens('mob.toewijzen', ZAAK, DICHT,
    'het statuspad van de opdracht kent toewijzen niet meer als zij al geaccepteerd is; de reiziger krijgt een melding'),
  'POST /api/supplier/reservering/beslis': eens('reservering.beslis', ZAAK, DICHT,
    'de handler weigert als de reservering niet meer op aangevraagd staat; ook een tegengesteld tweede besluit valt daarop'),
  'POST /api/thuis/beslis': eens('thuis.beslis', HOST, DICHT,
    'beslis() in kern/thuis/verblijf.js beslist alleen over een aanvraag die nog openstaat'),
  'POST /api/supplier/thuis/beslis': eens('supplier.thuis.beslis', CHEF, DICHT,
    'dezelfde beslis() met de zaak als host; bij een weigering schrijft de route ook geen logregel'),
  'POST /api/thuis/checkin': eens('thuis.checkin', GAST, DICHT,
    'kern/thuis/checkindag.js eist de stand bevestigd en een dag binnen het verblijf; na het inchecken klopt de stand niet meer'),
  'POST /api/thuis/checkuit': eens('thuis.checkuit', PARTIJ, DICHT,
    'checkuit() eist de stand ingecheckt en zet haar op uitgecheckt, dus wat aan het uitchecken hangt gebeurt een keer'),
  'POST /api/supplier/thuis/checkuit': eens('supplier.thuis.checkuit', CHEF,
    DICHT + ', op een wijziging in `rtgai` na, een collectie die deze route niet aanraakt',
    'dezelfde checkuit() met de zaak als host'),
  'POST /api/thuis/review': eens('thuis.review', PARTIJ, DICHT,
    'review() in kern/thuis/extra.js zoekt eerst of deze kant van deze boeking al een review gaf en weigert dan'),
  'POST /api/supplier/thuis/review': eens('supplier.thuis.review', CHEF, DICHT,
    'dezelfde review() met de zaak als host: een review per kant per boeking'),
  'POST /api/thuis/boek': eens('thuis.boek', met(LID, 'de gast boekt voor zichzelf'), DICHT,
    'de eerste boeking bezet de periode, dus een gelijke tweede loopt op de kalender vast. Stuurt het scherm `idem` mee, dan geeft de kern dezelfde aanvraag terug in plaats van een weigering; dat laatste is niet gemeten'),
  'POST /api/thuis/annuleer': eens('thuis.annuleer', GAST,
    'de eerste oproep annuleerde en boekte het geld terug; de oproep met een verse sleutel en beide kale oproepen gaven 200 zonder tweede geldboeking, de kale met `herhaald: true` van de kern zelf',
    'is er niet via RTG betaald, dan geeft een tweede annulering 409 in plaats van dat antwoord; ook dan verandert er niets'),

  'POST /api/supplier/inkoop/bestel': sleutel('inkoop.bestel', ZAAK,
    KAAL + ' (een tweede bestelling bij de groothandel)',
    'twee gelijke bestellingen kunnen allebei bedoeld zijn; het verschil zit in `idem`, dat het inkoopscherm meestuurt en dat de orderlaag op de bestelling zelf terugzoekt'),
  'POST /api/supplier/pay/budget': sleutel('pay.budget', CHEF,
    KAAL + ' (een tweede geldboeking)',
    'twee keer hetzelfde bedrag toekennen kan bedoeld zijn; metIdem in de betaalkern boekt per sleutel een keer. Er is geen scherm gevonden dat deze route aanroept, dus een aanroeper moet de sleutel zelf meesturen'),
  'POST /api/supplier/pay/tegoed/zet': sleutel('pay.tegoed.zet', CHEF,
    KAAL + ' (een tweede tegoedbon met geldboeking)',
    'twee gelijke tegoedbonnen kunnen bedoeld zijn; metIdem in de betaalkern boekt per sleutel een keer. Het zaakscherm stuurt `idem` mee en zet de knop op slot'),
  'POST /api/thuis/huis': sleutel('thuis.huis', met(LID, 'een bestaand huis wijzigt alleen de host of beheerder'),
    KAAL + ' (een tweede huis; beproefd zonder huis-id)',
    'een host mag twee gelijke huizen hebben, dus de naam is geen sleutel. huisZet() in kern/thuis/aanbod.js geeft bij dezelfde `idem` het eerder gemaakte huis terug, en het scherm stuurt die mee; met een huis-id is het bijwerken'),

  'POST /api/thuis/bericht': opnieuw('thuis.bericht', PARTIJ,
    'Elk bericht is een bericht: wie twee keer hetzelfde zegt, heeft het twee keer gezegd, en stil weglaten zou een gesprek vervalsen.', KAAL,
    'bericht() in kern/thuis/extra.js voegt een regel toe aan de boeking en meldt haar aan de ander. Geen geld en geen standwijziging'),
  'POST /api/supplier/thuis/bericht': opnieuw('supplier.thuis.bericht', ZAAK,
    'Elk bericht van de zaak aan de gast is een eigen bericht, ook als de tekst gelijk is aan het vorige.', KAAL,
    'dezelfde bericht() met de zaak als host; geen geld en geen standwijziging'),
  'POST /api/supplier/retail/klant/notitie': opnieuw('retail.klant.notitie', met(ZAAK, 'de handler laat alleen een retailzaak door'),
    'Een klantnotitie is hier een gedateerde regel in een lijst, geen veld. Dezelfde opmerking bij een volgend bezoek is een nieuwe regel.', KAAL,
    'voegKlantnotitie() in kern/retail/klant.js zet de notitie met tijd en medewerker in de lijst van de klant en houdt de laatste veertig'),
  'POST /api/supplier/vak/ai': opnieuw('vak.ai', met(ZAAK, 'de kern laat alleen een dienstverlenende zaak door'),
    'Een vraag opnieuw stellen is een nieuwe vraag met een nieuw antwoord; het log telt hoe vaak de hulp is gebruikt.',
    'met een verse sleutel veranderde er niets in de gemeten collecties; ZONDER sleutel ONBESCHERMD, door een regel per vraag in het activiteitenlog',
    'het antwoord wordt niet bewaard en er wordt niets in de agenda gezet'),
  'POST /api/supplier/petcare/ronde': opnieuw('petcare.ronde', met(ZAAK, 'de handler eist de vaardigheid `petcare` van de zaak'),
    'Een uitlaatronde heeft plaats voor zes honden; met meer honden zijn er twee rondes op dezelfde tijd nodig. De tijd is dus geen sleutel.', KAAL,
    'een dubbele tik laat wel een lege ronde achter; er hangt geen dier, geld of bericht aan tot iemand haar vult'),
  'POST /api/supplier/handel/offreren': opnieuw('handel.offreren', CHEF,
    'Opnieuw offreren is een herziening: de koper hoort te weten dat het aanbod opnieuw is uitgebracht, ook bij hetzelfde bedrag.',
    'ZONDER sleutel ONBESCHERMD: elke gelijke oproep wijzigde de offerte en de meldingen van de koper opnieuw',
    'er ontstaat nooit een tweede offerte van dezelfde leverancier: de bestaande wordt bijgewerkt. Wat zich herhaalt is de melding en de regel in het verloop')
};

module.exports = { CONTRACTEN };
