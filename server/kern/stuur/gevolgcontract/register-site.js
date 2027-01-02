/* HET GEVOLGCONTRACT VAN DE WEBSITES: wat een lid of een zaak met zijn site doet.

   Dertien paden. Twaalf daarvan zijn zes handelingen aan twee deuren: die van het lid
   (/api/site) en die van de zaak (/api/supplier/site). Zij roepen dezelfde kern aan
   (kern/webmaker*.js), dus de gevolgen staan hier een keer; alleen wie het mag verschilt,
   en dat staat bij de voorwaarden. Het dertiende pad zet een medewerker op de bedrijfssite.

   HET VERSCHIL DAT TELT is wat een bezoeker ervan merkt. Bewaren en herstellen raken alleen
   het concept; publiceren, live zetten en offline halen veranderen wat er openbaar staat;
   plannen doet dat later, en dan met wat er OP DAT MOMENT klaarstaat. */
'use strict';

const NOOIT = ['GELD_BEWEGEN', 'IDENTITEIT_WIJZIGEN', 'RECHT_VERLENEN', 'DERDENCODE_UITVOEREN',
  'UITGAANDE_AANROEP', 'PLAFOND_WIJZIGEN', 'BULK_UITVOER'];
const METING = 'de idempotentieproef zag deze collectie veranderen';
const direct = wat => ({ soort: 'direct', graad: 'gemeten', collectie: 'ledenSites', wat, reden: METING });
const volgt = (soort, wat, reden) => ({ soort, graad: 'vermoed', wat, reden });
const nietsNaarBuiten = volgt('buiten', 'bezoekers zien hier niets van; zij zien de laatst gepubliceerde stand',
  'kern/webmaker.js#publiek toont d.live; alleen een site die nog nooit is bevroren toont zijn concept');
const weigert = reden => volgt('mislukking', 'een weigering komt voordat er iets verandert', reden);

const HANDELINGEN = {
  bewaar: { leiding: false, veroorzaakt: ['SCHRIJVEN_EIGEN'], klasse: 'intern',
    streefstand: 'het concept van de eigen site is bewaard, en de vorige stand ligt in de versies',
    gevolgen: [direct('het concept krijgt de nieuwe inhoud, of er komt een nieuwe site bij'),
      volgt('afgeleid', 'de vorige stand schuift in de versies, waarvan er tien bewaard blijven; de oudste valt eraf',
        'kern/webmaker-versies.js#leg houdt er MAX = 10'),
      nietsNaarBuiten, weigert('kern/webmaker.js#bewaar toetst het aantal sites voor hij iets wegschrijft')] },
  herstel: { leiding: false, veroorzaakt: ['SCHRIJVEN_EIGEN'], klasse: 'intern',
    streefstand: 'het concept is weer de gekozen oude versie, en de stand van zojuist ligt in de versies',
    gevolgen: [direct('het ontwerp van het concept wordt vervangen door de gekozen versie'),
      volgt('afgeleid', 'het adres en of de site online is, gaan niet mee terug',
        'kern/webmaker-versies.js#herstel zet alleen het ontwerp; zo haalt terugkijken nooit een site uit de lucht'),
      nietsNaarBuiten, weigert('een versie die niet bestaat geeft 404 voor er iets is weggelegd')] },
  publiceer: { leiding: true, veroorzaakt: ['SCHRIJVEN_EIGEN', 'EXTERN_BEREIKEN'], klasse: 'openbaar',
    streefstand: 'de site staat online op het gekozen adres, met het concept van nu',
    gevolgen: [direct('de site krijgt dit adres, gaat online, en het concept van nu wordt de openbare stand'),
      volgt('afgeleid', 'kiest u een ander adres, dan komt het oude vrij en kan een ander het nemen',
        'kern/webmaker-publiceren.js#publiceer bewaart een adres per site en zet geen doorverwijzing'),
      volgt('buiten', 'bezoekers kunnen de site openen op dit adres', 'kern/webmaker-blader.js toont elke site die online is'),
      weigert('een te kort of bezet adres wordt geweigerd voor het wordt gezet')] },
  live: { leiding: true, veroorzaakt: ['SCHRIJVEN_EIGEN', 'EXTERN_BEREIKEN'], klasse: 'openbaar',
    streefstand: 'bezoekers zien het concept van nu',
    gevolgen: [direct('het concept van nu wordt de openbare stand'),
      volgt('afgeleid', 'een gepland moment blijft staan en publiceert dan opnieuw wat er klaarstaat',
        'kern/webmaker-publiceren.js#zetLive raakt d.plan niet aan'),
      volgt('buiten', 'bezoekers zien vanaf nu de nieuwe inhoud; de vorige openbare stand is voor hen weg',
        'kern/webmaker.js#publiek toont d.live'),
      weigert('een site die niet online staat wordt geweigerd')] },
  offline: { leiding: true, veroorzaakt: ['SCHRIJVEN_EIGEN', 'EXTERN_BEREIKEN'], klasse: 'openbaar',
    streefstand: 'de site is voor bezoekers niet meer te openen; ontwerp en adres blijven bewaard',
    gevolgen: [direct('de site staat niet meer online'),
      volgt('afgeleid', 'het adres blijft van deze site, en een gepland moment gaat weer gelden zodra zij terug online komt',
        'kern/webmaker-publiceren.js#offline zet alleen online uit; adres en plan blijven staan'),
      volgt('buiten', 'wie het adres opent, vindt de site niet meer', 'kern/webmaker-blader.js toont alleen wat online is'),
      weigert('een onbekende site geeft 404')] },
  plan: { leiding: true, veroorzaakt: ['SCHRIJVEN_EIGEN', 'CONFIGUREREN'], klasse: 'intern',
    streefstand: 'de site publiceert zichzelf op het gekozen moment, of de planning is ingetrokken',
    gevolgen: [direct('het moment wordt bij de site gezet, of weggehaald als het leeg is'),
      volgt('afgeleid', 'op dat moment gaat naar buiten wat er DAN klaarstaat, ook wat u na het plannen nog wijzigt',
        'kern/webmaker-plan.js#rijp bevriest het concept van dat moment'),
      volgt('buiten', 'bezoekers merken er nu niets van, en op het gekozen moment wel', 'de veger en de bezoekkant kijken allebei naar d.plan'),
      weigert('een site die niet online staat en een moment in het verleden worden geweigerd')] }
};

const DEUREN = {
  '/api/site/': { soort: 'lid', wie: () => ({ wat: 'een ingelogd lid, en een eigen site', bron: 'auth + kern/webmaker.js#haal' }) },
  '/api/supplier/site/': { soort: 'zaak', wie: leiding => (leiding
    ? { wat: 'de leiding van de zaak, en een site van deze zaak', bron: 'managerOnly in routes/zaakweb.js' }
    : { wat: 'een ingelogde medewerker, en een site van deze zaak', bron: 'supplierAuth in routes/zaakweb.js' }) }
};

const contract = (pad, h, voorwaarden, objecten) => ({ capability: pad, classificatie: h.klasse, streefstand: h.streefstand,
  veroorzaakt: h.veroorzaakt, nooit: NOOIT.concat(h.veroorzaakt.includes('EXTERN_BEREIKEN') ? [] : ['EXTERN_BEREIKEN']),
  voorwaarden, gevolgen: h.gevolgen, onzeker: [], raakt: { objecten },
  herstel: { bron: 'HERSTELPROEF.json', reden: 'niet verklaard maar gemeten' },
  nagekeken: 'Claude, 2027-01-02: routes en kern gelezen, de collectie komt uit IDEMPROEF.json; niet door een mens nagelezen' });

const SITE = {};
for (const [voor, deur] of Object.entries(DEUREN)) for (const [naam, h] of Object.entries(HANDELINGEN))
  SITE[voor + naam] = contract(voor + naam, h, [deur.wie(h.leiding)], ['website van ' + (deur.soort === 'lid' ? 'het lid' : 'de zaak')]);

SITE['/api/supplier/site/team/zet'] = contract('/api/supplier/site/team/zet', {
  klasse: 'persoonsgegeven', veroorzaakt: ['SCHRIJVEN_EIGEN', 'EXTERN_BEREIKEN'],
  streefstand: 'deze medewerker staat wel of niet meer op de bedrijfssite',
  gevolgen: [
    { soort: 'direct', graad: 'gemeten', collectie: 'siteTeam', wat: 'de keuze voor deze medewerker wordt vastgelegd', reden: METING },
    volgt('afgeleid', 'wie uit dienst gaat verdwijnt vanzelf van de site', 'kern/webmaker-team.js#publiek vraagt de personeelslijst bij het tonen'),
    volgt('buiten', 'staat er een teamblok op de site, dan zien bezoekers de naam en functie van deze medewerker meteen wel of niet meer; dat wacht niet op publiceren',
      'het team wordt bij het tonen gelezen en zit niet in de bevroren stand'),
    weigert('wie hier niet werkt, wordt geweigerd voor de keuze wordt bewaard')]
}, [{ wat: 'de leiding van de zaak', bron: 'managerOnly in routes/zaakweb.js' }], ['medewerker', 'website van de zaak']);

module.exports = { SITE: Object.freeze(SITE) };
