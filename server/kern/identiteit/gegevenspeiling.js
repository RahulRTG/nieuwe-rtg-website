/* ============================================================================
   DE PEILINGEN VAN DE GEGEVENSKAART -- staat dit gegeven er, ja, nee of niet
   vast te stellen?

   Geknipt uit ./gegevenskaart.js op de 10 kB-grens, en op de naad die er ook
   inhoudelijk een is: hiernaast staat WAT de kaart samenstelt, hier staat HOE
   hij het te weten komt. Die tweede lijst groeit met elk gegeven dat dit huis
   erbij krijgt; de eerste niet.

   DE REGEL DIE DEZE LAAG DRAAGT (MIJNRTG.md G6): hier wordt niets UITGEREKEND.
   Elke peiling vraagt het aan de laag die het gegeven bezit -- de kluis, het
   dossier, het sessieregister -- en geeft ja, nee of null terug. Er is met
   opzet geen peiling die bij twijfel "nee" zegt: een storing die als
   afwezigheid op het scherm komt, stelt een mens gerust op precies het moment
   dat dat niet mag.
   ========================================================================== */
'use strict';

function maakPeilingen({ accounts, sessieregister, toestellen, commercieel, inzagekaart }) {
  /* DE PEILINGEN. Elk geeft true, false of null terug -- en null draagt altijd
     een reden. Er is met opzet geen peiling die bij twijfel "nee" zegt. */
  return {
    'kluis:naam': (u) => !!(u && accounts.realNameOf(u)),
    'kluis:codenaam': (u) => !!(u && u.codename),
    'kluis:email': (u) => !!(u && accounts.emailOf(u)),
    'kluis:telefoon': (u) => !!(u && accounts.phoneOf(u)),
    'kluis:verificatie': (u) => !!(u && u.verified && u.verified !== 'unverified'),
    'dossier:geboortedatum': (u, md) => !!(md && md.geboren),
    'dossier:adres': (u, md) => !!(md && md.adres),
    'dossier:tweefactor': (u, md) => !!(md && md.tweefactor && md.tweefactor.aan),
    'dossier:facturen': (u, md) => !!(md && (md.invoices || []).length),
    sessies: (u, md, key) => (sessieregister ? sessieregister.vanLid(key).length > 0 : null),
    toestellen: (u, md, key) => (toestellen ? toestellen.lijst(key).length > 0 : null),
    post: (u, md, key) => (commercieel ? commercieel.standVan(key).soorten.some(s => s.aan) : null),
    inzage: (u, md, key) => (inzagekaart ? (inzagekaart(key).kaart || []).length > 0 : null)
  };
}

function maakBeoordelaar(peiling) {
  /* Een peiling die stukloopt is GEEN "nee". Hij komt terug als onbekend met de
     storing erbij, want een kaart die een storing als afwezigheid toont, liegt
     precies op het moment dat het ertoe doet. */
  function peil(soort, u, md, key, storing) {
    if (!soort.meet) return { aanwezig: null, waarom: 'Deze kaart peilt dit niet; het staat hier omdat het bestaat en niet omdat het gemeten is.' };
    /* HIER GING HET EEN KEER MIS, EN PRECIES ZOALS DE KOP HET VERBIEDT. Een
       kluis die niet opengaat leverde `md = null`, en dan zeggen de
       dossier-peilingen hieronder keurig `false` -- oftewel "u heeft geen
       adres" op het moment dat we het niet KUNNEN weten. De storing moet dus
       meereizen tot hier; hem opvangen bij de bron en dan doorgaan is precies
       de vorm waarin een laag zijn eigen regel breekt. */
    if (storing && soort.meet.startsWith('dossier:')) {
      return { aanwezig: null, waarom: 'Uw dossier kon niet worden gelezen; dit is dus onbekend en niet afwezig.' };
    }
    const fn = peiling[soort.meet];
    if (!fn) return { aanwezig: null, waarom: 'Er is voor dit gegeven geen peiling gebouwd.' };
    try {
      const uit = fn(u, md, key);
      if (uit === null || uit === undefined) return { aanwezig: null, waarom: 'De laag die dit bezit is hier niet aangesloten.' };
      return { aanwezig: !!uit };
    } catch (e) {
      return { aanwezig: null, waarom: 'De peiling liep stuk; dit is dus onbekend en niet afwezig.' };
    }
  }

  return peil;
}

module.exports = { maakPeilingen, maakBeoordelaar };
