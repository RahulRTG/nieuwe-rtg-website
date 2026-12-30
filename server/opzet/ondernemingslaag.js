/* De onderneming met haar concern en rechtsvormregister.
   De bestaande aanmeld- en onboardinghaken worden hier eenmaal verbonden;
   bank- en reisvoorzieningen houden hun eigen opbouwvolgorde. */
'use strict';
module.exports = (kern, hulp) => {
  const { db, save, crypto, schoon, findSupplier, keyVanCodenaam, accounts, ondernemerpoort, anthropic, magAi } = hulp;
/* De werkvormen (kern/werkvormen.js): elke zaak krijgt automatisch elke
   gereedschapskist die bij haar past -- een zzp'er die ritten rijdt heeft
   de vervoerstools EN de zzp-tools. De afleiding zelf hangt al aan db
   (db.capsVan); dit is de kern-ingang voor de route. */
Object.assign(kern, require('../kern/werkvormen')({ db }));
/* De ONDERNEMING (kern/onderneming): één bedrijfsobject dat bestaat vanaf
   "ik denk erover na" tot een groep met meerdere vennootschappen. Hij hangt
   hier, direct achter de werkvormen, omdat hij hun afleiding samenvoegt met
   twee assen die zij niet kent: de rechtsvorm (zzp, bv, stichting) en de
   levensfase. De boekingen- en bonnen-index komt rechtstreeks uit ../db,
   net als in kern/leverancier.js: O(1) per zaak in plaats van een scan. */
Object.assign(kern, require('../kern/onderneming')({ db, save, crypto, schoon, findSupplier,
  bankAfschrift: args => kern.bank.entiteitBoekhoudAfschrift(args),
  /* Codenaam en pas van de eigenaar, voor de catalogus-wensen op het kantoor.
     Uit de sociale kern, die eerder is gebouwd -- zo staat er ook daar geen
     echte naam in een lijst. */
  codenaamVan: kern.codenaamVan, tierVan: kern.sociaalRelaties.soortVan,
  /* Een bestuurder of aandeelhouder wijst naar een MENS, en niet naar zestig
     tekens tekst: kern/onderneming/bestuur-persoon.js zoekt de codenaam op en
     legt het betrouwbaarheidsniveau vast dat er op dat moment stond. */
  keyVanCodenaam, lidstandVan: require('../kern/betrouwbaarheid').maakLidstand({ accounts }),
  ordersVanZaak: require('../db').ordersVanZaak, boekingenVanZaak: require('../db').boekingenVanZaak,
  /* De aanvraag om een zaak loopt langs de BESTAANDE aanmeldingsstroom
     (gemount in kernlaag2), zodat er geen tweede deur ontstaat naast de deur
     waar een mens voor staat. Zie de kop van kern/onderneming/index.js. */
  aanmeldingen: kern.aanmeldingen,
  /* De poort die elke nieuwe zaak al door de basis loodst. Gelezen en niet
     nagebouwd: twee lijsten die allebei "is deze zaak er klaar voor" beweren,
     lopen uiteen. */
  ondernemerpoort,
  /* Het personeel van een zaak woont in de identiteitskluis (SQLite), niet in
     db.data. De toegangslaag telt en klokt het; namen worden hier niet
     opgehaald. Zie kern/onderneming/toegang.js. */
  staffLijst: (code) => accounts.listStaff(code),
  afwezigOp: require('../kern/payroll/afwezig-laat')(() => kern),
  /* De personeelskosten van deze maand, dezelfde som als in de boekhouding van de zaak. */
  personeelskosten: (zaak) => kern.financeVoor(zaak).personeel,
  /* Is dit account NU beheerder van die zaak? Dezelfde vraag als bij de
     werkruimtes (bedrijf/zaakketen.js). Zonder deze functie leest geen enkele
     onderneming een zaak; zie kern/onderneming/zaakband.js. */
  beheertZaak: (code, key) => require('../bedrijf/zaakketen').beheertZaak(accounts, code, key),
  /* De entiteit van het Concern, LUI gelezen: de concernlaag wordt na deze
     laag gebouwd (kernlaag4b). Het toegangsbeeld loopt er de keten
     werkruimte -> entiteit -> onderneming mee (bedrijf/zaakketen.js). */
  entiteitVind: (id) => (kern.concernWerk && typeof kern.concernWerk.entiteitVind === 'function'
    ? kern.concernWerk.entiteitVind(id) : null),
  /* De AI-laag van het Ondernemers-OS draait op dezelfde client en dezelfde
     poort als de rest van het huis; zonder sleutel valt hij terug op de eigen
     data. Zie kern/onderneming/ontwerper.js. */
  anthropic, magAi }));
/* De onboarding kan nu pas weten hoe De Salon en de bedrijvenkant heten: ze
   worden later gebouwd dan zij. Hier gaan de haken erin, zodat het meebouwen
   (het eerste Salon-bericht en het eigen bedrijf) echt ergens op uitkomt.
   Bewust ZONDER `if`: raakt deze bedrading zoek, dan hoort dat bij het opstarten
   om te vallen en niet stil een onboarding op te leveren die niets doet. */
kern.onboarding.zetHaken({ salon: kern.salon, ondernemingNieuw: kern.ondernemingNieuw,
  ondernemingVanEigenaar: kern.ondernemingVanEigenaar });
/* De Rechtsvormwacht (kern/onderneming/rechtsvormwacht.js): rechtsvormen --
   Nederlandse en buitenlandse in een register -- worden automatisch bijgewerkt
   in plaats van overgetypt. Zelfde ontwerp als de Regelwacht hierboven: een
   gevalideerde overlay op het gedeelde register, herstart-vast, met een
   dagelijkse bron-check en de ingebouwde tabel als veilige basis. Hij hangt
   direct achter de onderneming, want die tabel is van hem. */
Object.assign(kern, require('../kern/onderneming/rechtsvormwacht')({ db, save }));

/* RTG CONCERN: direct achter de onderneming, zie ./kernlaag4b-concern.js. */
require('./kernlaag4b-concern')(kern, hulp);
const { klokbeurt, nooitStil } = require('../lib/klokbeurt');
kern.rechtsvormwacht.herstelOverlay();
const rvTimer = setInterval(() => klokbeurt('rechtsvormwacht', kern.rechtsvormwacht.check), Number(process.env.RECHTSVORM_CHECK_MS || 86400000));
if (rvTimer.unref) rvTimer.unref();
const volgTimer = setInterval(() => nooitStil('rechtsvormen-volgen', kern.rechtsvormwacht.volg), 10000);   // alleen kijken
if (volgTimer.unref) volgTimer.unref();
};
