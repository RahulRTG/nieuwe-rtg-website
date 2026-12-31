/* Lusbesluit 3b: routes die lezen maar bij de EERSTE keer iets kunnen aanleggen
   of verhuizen, en die daarna niets meer doen. Ze heten daarom niet "leest".
   Zie ./mutatiecontracten-lusbesluit-3.js voor de vorm. */
'use strict';

const { LID, ZAAK, CHEF, met, gelijk, STIL } = require('./mutatiecontracten-lusbesluit-3');
const vak = cap => met(ZAAK, 'de handler eist de vaardigheid `' + cap + '` van de zaak');
const ONTMOET = bevoegdheid => ({ klasse: 'CAPABILITY_GATED', bevoegdheid, deur: 'auth' });
const EENMAAL = 'de eerste oproep legde de zaakrij aan; de oproep met een verse sleutel en beide kale oproepen gaven 200 en veranderden niets';
const zaakrij = wat => 'zaakVan() in kern/inrichting.js legt de rij alleen aan als zij ontbreekt en bewaart alleen dan; ' + wat;
const bakje = wat => 'opslag.bak() in kern/mobiliteit/opslag.js maakt alleen een ontbrekende collectie leeg aan, zonder save(); ' + wat;

const CONTRACTEN = {
  'POST /api/supplier/marina': gelijk('marina.staat', vak('marina'), EENMAAL,
    zaakrij('het beeld van ligplaatsen en aankomsten wordt daarna alleen gelezen')),
  'POST /api/supplier/petcare': gelijk('petcare.staat', vak('petcare'), EENMAAL,
    zaakrij('verblijven, rondes en trimafspraken worden daarna alleen gelezen')),
  'POST /api/supplier/polis': gelijk('polis.staat', vak('polis'), EENMAAL,
    zaakrij('polissen en schades worden daarna alleen gelezen')),
  'POST /api/supplier/weddings': gelijk('weddings.staat', vak('weddings'), EENMAAL,
    zaakrij('de bruiloften en hun draaiboek worden daarna alleen gelezen')),
  'POST /api/supplier/opvang': gelijk('opvang.staat', vak('opvang'),
    'alle oproepen gaven 200; alleen bij de eerste veranderde de sessierij, daarna niets. De opvangrij bestond al, dus het aanleggen zelf is hier niet gemeten',
    zaakrij('groepen en kinderen worden daarna alleen gelezen')),
  'POST /api/supplier/zorgpolis': gelijk('zorgpolis.staat', vak('polis'), STIL,
    'de dekkingen komen uit een leesfunctie, maar de eigen pakketten lopen via de poliskern, en die kan de polisrij eenmalig aanleggen als zij ontbreekt'),
  'POST /api/supplier/hulp/overzicht': gelijk('hulp.overzicht', met(ZAAK, 'de handler laat alleen een hulpdienst door'), STIL,
    'het overzicht filtert meldingen, eenheden en bijstand; bak() in de hulpdienstkern kan een ontbrekend leeg vak in het geheugen zetten, zonder save()'),
  'POST /api/supplier/zorg/overzicht': gelijk('zorg.overzicht', met(ZAAK, 'de kern laat alleen een zaak uit de zorgketen door'),
    'de eerste oproep legde lege zorgvakken aan in `hulp`; de oproep met een verse sleutel en beide kale oproepen gaven 200 en veranderden niets',
    'de vakken worden alleen gemaakt als zij ontbreken; opnames, consulten en bedden worden daarna gelezen'),
  'POST /api/supplier/horeca/bezorg/check': gelijk('horeca.bezorg.check', ZAAK, STIL,
    'de check rekent uit of een adres binnen het bezorggebied valt en wat het kost; er ontstaat geen rit. Hooguit komt er een ontbrekende lege bezorgla in het geheugen'),

  'POST /api/supplier/mob/vloot': gelijk('mob.vloot', ZAAK, STIL,
    bakje('de vlootlijst toetst daarna per voertuig de papieren en toont dat')),
  'POST /api/supplier/mob/dispatch': gelijk('mob.dispatch', ZAAK, STIL,
    bakje('het planbord filtert daarna de open en eigen opdrachten')),
  'POST /api/supplier/mob/pendel': gelijk('mob.pendel', ZAAK, STIL,
    bakje('de pendeldiensten van de zaak worden daarna gelezen')),
  'POST /api/supplier/mob/cdt': gelijk('mob.cdt', ZAAK, STIL,
    bakje('diensten en regime van de zaak worden daarna gelezen en getoetst')),
  'POST /api/supplier/mob/zakelijk': gelijk('mob.zakelijk', CHEF,
    'alle oproepen gaven 200; het enige spoor was een wijziging in `rtgai` bij een van de twee kale oproepen, een collectie die deze route niet aanraakt',
    bakje('ritten die op naam van het bedrijf staan worden daarna gefilterd en opgeteld')),
  'POST /api/supplier/mob/wegingen': gelijk('mob.wegingen', CHEF,
    'alleen zonder `gewichten` beproefd (lezen): ' + STIL,
    'met `gewichten` worden de gewichten van de zaak per naam overschreven (Object.assign), dus dezelfde waarden twee keer geven dezelfde stand. Die schrijfkant is niet gemeten'),
  'POST /api/supplier/mob/beleid': gelijk('mob.beleid', met(ZAAK, 'lezen mag elke medewerker; met `zet` laat de handler alleen de manager door'),
    'alleen zonder `zet` beproefd (lezen): ' + STIL,
    'met `zet` wordt het reisbeleid per veld overschreven; een tweede gelijke oproep verandert alleen het tijdstempel. Die schrijfkant is niet gemeten'),
  'POST /api/supplier/mob/akkoord': gelijk('mob.akkoord', CHEF,
    'alleen zonder `ref` beproefd (de wachtlijst lezen): alle oproepen gaven 200 en na de eerste (sessierij) veranderde er niets',
    'met `ref` beslist zakelijkBesluit() alleen zolang de goedkeuring op `wacht` staat en geeft daarna 409, dus een besluit valt een keer. Die besliskant is niet gemeten'),

  'POST /api/vakbewijs': gelijk('vakbewijs.eigen', met(LID, 'de handler eist een echt account en toont alleen het eigen dossier'), STIL,
    'bak() verhuist oude rijen hooguit een keer naar de kluis (kern/vakbewijs-verhuis.js bewaart alleen als er iets verplaatst is); daarna is het lezen'),
  'POST /api/vonk/selectie': gelijk('vonk.selectie', ONTMOET('connection.discover'), STIL,
    'de dagselectie hangt aan de kijker en de datum en komt dus dezelfde dag gelijk terug; d() legt een ontbrekend vonkvak aan en migreert oude profielen eenmalig'),
  'POST /api/vonk/mijn': gelijk('vonk.mijn', ONTMOET('connection.match.read'), STIL,
    'mijn() in kern/vonk/match.js filtert de eigen matches en zet ze om naar een projectie, zonder gelezen-vlag; alleen d() kan eenmalig aanleggen of migreren'),
  'POST /api/supplier/vak/pro': gelijk('vak.pro', met(ZAAK, 'de handler laat alleen een vakzaak door'),
    STIL + '. Er stond geen vaste afspraak klaar, dus het inplannen zelf is niet gemeten',
    'ritmeTick() in kern/vakwerk/ritmes.js plant de volgende vaste afspraak alleen als er nog geen komende boeking met de noot van dat ritme staat; een tweede oproep vindt haar en slaat over')
};

module.exports = { CONTRACTEN };
