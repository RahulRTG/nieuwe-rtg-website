/* HET GEVOLGCONTRACT VAN DE AGENDA: toevoegen, bewaren, wijzigen, uitnodigen en antwoorden.

   WAT HIER TELT IS WAT EEN ANDER ERVAN MERKT. Een eigen afspraak is van jezelf. Horen er
   genodigden bij, dan verandert ook HUN agenda: een andere tijd zet hun ja terug op open.
   De toets staat in test/agenda-samen.test.js. */
'use strict';

const NOOIT = ['GELD_BEWEGEN', 'IDENTITEIT_WIJZIGEN', 'RECHT_VERLENEN', 'DERDENCODE_UITVOEREN', 'EXTERN_BEREIKEN', 'PLAFOND_WIJZIGEN', 'BULK_UITVOER'];
const METING = 'de idempotentieproef zag deze collectie veranderen';
const direct = (wat, collectie = 'agendas') => ({ soort: 'direct', graad: 'gemeten', collectie, wat, reden: METING });
const volgt = (soort, wat, reden) => ({ soort, graad: 'vermoed', wat, reden });
const binnen = volgt('buiten', 'er gaat niets naar buiten RTG; een export leest de agenda pas als iemand daarom vraagt',
  'kern/agenda-ics.js schrijft niets weg');
const weigert = (wat, reden) => volgt('mislukking', wat, reden);
const MERKT = volgt('afgeleid', 'zijn er genodigden, dan verandert hun kopie mee en krijgen zij bericht; een andere tijd zet hun antwoord terug op open',
  'kern/agenda-bewaren.js loopt de deelnemers langs, behalve wie de ander blokkeert');

const LID = { wat: 'een ingelogd lid, en een afspraak uit zijn eigen agenda', bron: 'auth + agendaLidSleutel(session.key)' };
const ZAAK = { wat: 'de leiding van de zaak, en een afspraak uit de agenda van die zaak', bron: 'supplierAuth + managerOnly' };
const GENODIGDE = volgt('mislukking', 'op een uitnodiging kan een genodigde de tijd niet wijzigen; hij zegt ja of nee',
  'kern/agenda-bewaren.js weigert een item met vanKey');

const TOEVOEGEN = { doet: ['SCHRIJVEN_EIGEN'], streefstand: 'de afspraak staat in de agenda',
  gevolgen: [direct('er komt een afspraak bij'),
    volgt('afgeleid', 'nog een keer toevoegen geeft een tweede afspraak, tenzij hij uit hetzelfde bericht komt', 'kern/agenda.js#voegToe vergelijkt alleen de bron'), binnen, weigert('zonder geldige datum komt er niets bij', 'kern/agenda.js#voegToe')] };
const WIJZIG = { doet: ['SCHRIJVEN_EIGEN', 'SCHRIJVEN_ANDERMANS'], streefstand: 'de afspraak heeft de nieuwe gegevens, of is afgevinkt',
  gevolgen: [direct('de afspraak krijgt de nieuwe gegevens'), MERKT,
    volgt('afgeleid', 'afvinken is alleen voor jezelf; een ander hoort daar niets van', 'kern/agenda.js#wijzig zet gedaan zonder bericht'),
    binnen, GENODIGDE] };

const HANDELINGEN = {
  '/api/agenda/toevoegen': { ...TOEVOEGEN, wie: LID },
  '/api/supplier/agenda/toevoegen': { ...TOEVOEGEN, wie: ZAAK },
  '/api/agenda/wijzig': { ...WIJZIG, wie: LID },
  '/api/supplier/agenda/wijzig': { ...WIJZIG, wie: ZAAK },
  '/api/agenda/bewaar': { wie: LID, doet: ['SCHRIJVEN_EIGEN', 'SCHRIJVEN_ANDERMANS'], streefstand: 'de afspraak staat in de agenda zoals hij is ingevuld',
    gevolgen: [direct('er komt een afspraak bij, of de bestaande krijgt de ingevulde gegevens'), MERKT, binnen, GENODIGDE,
      weigert('is de afspraak intussen elders gewijzigd, dan wordt er niets overschreven', 'de revisie wordt vergeleken voor het schrijven')] },
  '/api/agenda/uitnodig': { wie: LID, doet: ['SCHRIJVEN_EIGEN', 'SCHRIJVEN_ANDERMANS'],
    streefstand: 'de ander heeft de afspraak als open uitnodiging in zijn agenda',
    gevolgen: [direct('de ander staat bij de afspraak, en krijgt een eigen kopie met titel, tijd, plek en notitie'),
      direct('de ander krijgt een bewaard bericht', 'notifications'),
      volgt('afgeleid', 'de ander ziet de codenaam van wie uitnodigt, en niet de echte naam', 'kern/agenda-pro.js#naam'), binnen,
      weigert('een onbekende codenaam en iemand die de ander blokkeert krijgen hetzelfde antwoord; er verandert niets', 'kern/sociaal/blokkade.js')] },
  '/api/agenda/antwoord': { wie: LID, doet: ['SCHRIJVEN_EIGEN', 'SCHRIJVEN_ANDERMANS'],
    streefstand: 'de uitnodiging staat op ja of nee, ook bij de organisator',
    gevolgen: [direct('het antwoord komt op de uitnodiging en bij de afspraak van de organisator'),
      direct('de organisator krijgt een bewaard bericht', 'notifications'),
      volgt('afgeleid', 'wie nee zegt houdt de afspraak in zijn agenda tot hij hem weghaalt', 'kern/agenda-pro.js#antwoordUitnodiging zet alleen de stand'),
      binnen, weigert('een uitnodiging die er niet is, verandert niets', 'de uitnodiging wordt eerst gezocht')] }
};

const AGENDA = Object.fromEntries(Object.entries(HANDELINGEN).map(([pad, h]) => [pad, {
  capability: pad, classificatie: 'persoonsgegeven', streefstand: h.streefstand, veroorzaakt: h.doet, nooit: NOOIT,
  voorwaarden: [h.wie], gevolgen: h.gevolgen, onzeker: [],
  raakt: { objecten: h.doet.includes('SCHRIJVEN_ANDERMANS') ? ['eigen afspraak', 'afspraak van genodigden'] : ['eigen afspraak'] },
  herstel: { bron: 'HERSTELPROEF.json', reden: 'niet verklaard maar gemeten' },
  nagekeken: 'Claude, 2027-01-02: route en kern gelezen, de collecties komen uit IDEMPROEF.json; niet door een mens nagelezen' }]));

module.exports = { AGENDA };
