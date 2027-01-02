/* HET GEVOLGCONTRACT VAN DE EIGEN RTG REKENING: passen, sparen, storten, vaste betalingen
   en de salarisrun. De uitgaande SEPA staat in ./register-lid.js.

   DRIE DINGEN DIE EEN LID VOORAF MOET HOREN en die aan de knop niet te zien zijn: bevriezen
   van een pas raakt de rekening niet, "per maand" is hier elke dertig dagen, en een vaste
   betaling die vijf keer achter elkaar mislukt stopt vanzelf. */
'use strict';

const METING = 'de idempotentieproef zag deze collectie veranderen';
const direct = (collectie, wat) => ({ soort: 'direct', graad: 'gemeten', collectie, wat, reden: METING });
const volgt = (soort, wat, reden) => ({ soort, graad: 'vermoed', wat, reden });
const SLEUTEL = [direct('bankIdem', 'de sleutel wordt vastgelegd zodat een tweede tik niets dubbel doet'),
  direct('bankIdemAfdruk', 'de afdruk van de opdracht gaat mee, zodat dezelfde sleutel geen andere opdracht dekt')];
const GELD = [direct('bankSaldi', 'de saldi van beide kanten veranderen met hetzelfde bedrag'),
  direct('bankBoekingen', 'elke betaling krijgt een eigen regel op het afschrift')];
const binnen = volgt('buiten', 'er gaat niets naar buiten; dit blijft binnen RTG', 'het pad roept geen provider, mail of sms aan');
const weigert = (wat, reden) => volgt('mislukking', wat, reden);

const ZELF = { wat: 'een ingelogd lid, en een rekening of pas van dit lid zelf', bron: 'auth + kern/bank/eigendom.js#magBij' };
const MET_SLEUTEL = { wat: 'een idempotentiesleutel bij een geldhandeling', bron: 'lib/idem.js' };
const NOOIT = ['EXTERN_BEREIKEN', 'IDENTITEIT_WIJZIGEN', 'DERDENCODE_UITVOEREN', 'ONVERTROUWDE_BYTES'];

const contract = (naam, h) => ({ capability: '/api/bank/' + naam, classificatie: 'persoonsgegeven',
  streefstand: h.streefstand, veroorzaakt: h.doet,
  nooit: NOOIT.concat(['GELD_BEWEGEN', 'UITGAANDE_AANROEP'].filter(w => !h.doet.includes(w))),
  voorwaarden: h.doet.includes('GELD_BEWEGEN') ? [ZELF, MET_SLEUTEL] : [ZELF],
  gevolgen: h.gevolgen, onzeker: h.onzeker || [], raakt: { objecten: h.raakt },
  herstel: { bron: 'HERSTELPROEF.json', reden: 'niet verklaard maar gemeten' },
  nagekeken: 'Claude, 2027-01-02: route en kern gelezen, de collecties komen uit IDEMPROEF.json; niet door een mens nagelezen' });

const EIGEN = ['SCHRIJVEN_EIGEN'], MET_GELD = ['GELD_BEWEGEN', 'SCHRIJVEN_EIGEN'];
const HANDELINGEN = {
  'rekening/open': { doet: EIGEN, raakt: ['eigen rekening'],
    streefstand: 'het lid heeft er een rekening bij, met een eigen IBAN en saldo nul',
    gevolgen: [direct('bankRekeningen', 'er komt een rekening bij'), ...SLEUTEL,
      volgt('afgeleid', 'een betaalrekening krijgt meteen de standaardruimte om rood te staan; een spaarrekening niet',
        'kern/bank/rekeningen.js#open leest bankRoodStandaard alleen voor soort betaal'),
      binnen, weigert('bij twaalf rekeningen is het op en komt er niets bij', 'de grens staat voor het uitgeven van de IBAN')] },
  'pas/uitgeven': { doet: EIGEN, raakt: ['eigen pas', 'eigen rekening'],
    streefstand: 'er hangt een pas aan de rekening, met een daglimiet van 1.000 euro',
    gevolgen: [direct('bankPassen', 'er komt een pas bij op deze rekening'), ...SLEUTEL,
      volgt('afgeleid', 'wat met de pas wordt betaald, gaat van deze rekening af', 'kern/bank/passen.js#betaal boekt van p.iban'),
      binnen, weigert('zolang er geen pasuitgever is aangesloten, wordt dit geweigerd en komt er geen pas',
        'kern/bank/passen.js#uitgeven laat dit alleen in Magnaat Test toe')] },
  'pas/bevries': { doet: EIGEN, raakt: ['eigen pas'],
    streefstand: 'met de pas kan niet worden betaald, of juist weer wel',
    gevolgen: [direct('bankPassen', 'de pas wordt bevroren of ontdooid'),
      volgt('afgeleid', 'alleen deze pas ligt stil; overboekingen, vaste betalingen en andere passen op de rekening lopen door',
        'kern/bank/passen.js#bevries raakt de rekening niet aan'),
      binnen, weigert('een pas die niet van dit lid is, geeft 404 en verandert niet', 'de eigendomsvraag komt eerst')] },
  'pas/limiet': { doet: ['SCHRIJVEN_EIGEN', 'CONFIGUREREN'], raakt: ['eigen pas'],
    streefstand: 'de pas heeft deze daglimiet; nul betekent geen daglimiet',
    gevolgen: [direct('bankPassen', 'de daglimiet van de pas wordt vervangen'),
      volgt('afgeleid', 'de nieuwe limiet geldt vandaag al, en de uitgaven van vandaag tellen mee',
        'kern/bank/passen.js#betaal telt p.besteed van vandaag tegen de limiet van nu'),
      binnen, weigert('boven 50.000 euro wordt geweigerd en blijft de oude limiet staan', 'de grens staat voor het wegschrijven')] },
  'pas/sluit': { doet: EIGEN, raakt: ['eigen pas'],
    streefstand: 'de pas bestaat niet meer',
    gevolgen: [direct('bankPassen', 'de pas wordt verwijderd'),
      volgt('afgeleid', 'deze pas komt niet terug; een nieuwe krijgt een ander nummer. De rekening en haar saldo blijven',
        'kern/bank/passen.js#sluit verwijdert alleen de pas'),
      binnen, weigert('een onbekende pas geeft 404', 'de eigendomsvraag komt eerst')] },
  'pas/betaal': { doet: MET_GELD, raakt: ['eigen pas', 'eigen rekening'],
    streefstand: 'de betaling is van de rekening achter de pas afgeschreven',
    gevolgen: [...GELD, ...SLEUTEL, direct('bankPassen', 'het bedrag telt mee voor de daglimiet'),
      volgt('afgeleid', 'er is vandaag minder over onder de daglimiet', 'p.besteed telt op tot middernacht UTC'),
      volgt('buiten', 'er gaat geen opdracht naar een kaartnetwerk', 'de tegenrekening extern:kaartbetaling is een boekhoudregel'),
      weigert('bij een bevroren pas, een bereikte daglimiet of te weinig saldo wordt er niets afgeschreven',
        'al die controles komen voor de boeking')] },
  spaardoel: { doet: EIGEN, raakt: ['eigen spaarrekening'],
    streefstand: 'de spaarrekening heeft dit doelbedrag',
    gevolgen: [direct('bankRekeningen', 'het doelbedrag van de spaarrekening wordt vervangen'),
      volgt('afgeleid', 'er wordt niets gespaard of opzijgezet; alleen de voortgang rekent met het nieuwe doel',
        'kern/bank/sparen.js#spaardoelZet boekt niets'),
      binnen, weigert('op een betaalrekening wordt het geweigerd', 'een spaardoel hoort bij een spaarrekening')] },
  storten: { doet: ['GELD_BEWEGEN', 'SCHRIJVEN_EIGEN', 'UITGAANDE_AANROEP'], raakt: ['eigen rekening', 'kaartbetaling'],
    streefstand: 'het gestorte bedrag staat op de rekening, een keer',
    gevolgen: [...GELD, ...SLEUTEL,
      volgt('afgeleid', 'het geld is meteen te besteden zodra het is bijgeschreven', 'volgt uit het gestegen saldo'),
      { ...volgt('buiten', 'loopt het storten via de kaart, dan beslist de betaaldienst over de betaling',
        'kern/bank/stortwaarheid.js schrijft pas bij na de bevestiging'), uitkomsten: ['bevestigd', 'geweigerd', 'nog onderweg'] },
      weigert('wordt de betaling geweigerd of is zij nog onderweg, dan staat er nog niets op de rekening; een late bevestiging schrijft alsnog een keer bij',
        'de afhandeling bank-stort boekt op een vaste sleutel per betaling')],
    onzeker: [{ wat: 'hoe lang een kaartbetaling onderweg is', reden: 'dat hangt aan de betaaldienst; dit huis meet het niet' }] },
  'terugkerend/zet': { doet: EIGEN, raakt: ['vaste betaling', 'eigen rekening', 'rekening van de ontvanger'],
    streefstand: 'er staat een vaste betaling klaar die vanzelf loopt tot het lid haar stopt',
    gevolgen: [direct('bankTerugkerend', 'er komt een vaste betaling bij'), ...SLEUTEL,
      volgt('afgeleid', 'er gaat nu nog niets af; de eerste keer is over zeven dagen (per week) of dertig dagen (per maand), en daarna steeds zo',
        'kern/bank/incasso.js#INTERVAL: een maand is hier dertig dagen en geen kalendermaand'),
      binnen, weigert('lukt een termijn vijf keer achter elkaar niet, dan stopt de vaste betaling vanzelf',
        'kern/bank/incasso.js#boekTermijn zet actief uit bij vijf')] },
  'terugkerend/stop': { doet: EIGEN, raakt: ['vaste betaling'],
    streefstand: 'de vaste betaling loopt niet meer',
    gevolgen: [direct('bankTerugkerend', 'de vaste betaling gaat op inactief en blijft in de lijst staan'),
      volgt('afgeleid', 'wat al is afgeschreven komt niet terug; opnieuw beginnen is een nieuwe vaste betaling',
        'kern/bank/incasso.js#stop zet alleen actief uit en kent geen hervatten'),
      binnen, weigert('een onbekende vaste betaling geeft 404', 'de eigendomsvraag komt eerst')] },
  salaris: { doet: [...MET_GELD, 'SCHRIJVEN_ANDERMANS'], raakt: ['eigen rekening', 'rekeningen van de ontvangers'],
    streefstand: 'alle salarissen uit de opdracht zijn betaald, of geen een',
    gevolgen: [...GELD, ...SLEUTEL,
      volgt('afgeleid', 'er wordt betaald wat er in de opdracht staat; er wordt geen loonheffing berekend of ingehouden',
        'kern/bank/zakelijk.js#batch boekt de meegegeven bedragen; de loonadministratie is Payroll OS'),
      volgt('buiten', 'er gaat niets naar een andere bank; iedere ontvanger heeft een rekening bij RTG', 'elke tegenrekening moet een RTG Rekening zijn'),
      weigert('past een bedrag niet of klopt een rekening niet, dan wordt er niets betaald. Valt de boekhoudmotor halverwege weg, dan maakt dezelfde opdracht de rest af',
        'kern/bank/reeks.js: eerst de hele reeks toetsen, en elke post een eigen sleutel')] }
};

const BANK_EIGEN = Object.freeze(Object.fromEntries(Object.entries(HANDELINGEN).map(([n, h]) => ['/api/bank/' + n, contract(n, h)])));
module.exports = { BANK_EIGEN };
