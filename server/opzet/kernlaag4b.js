/* DE KERN SAMENSTELLEN -- deel 4b.
   Waarom er op positie is geknipt en wat `kern` en `hulp` zijn: zie de kop van
   ./kernlaag1.js. Wat er in dit deel zit, in deze volgorde:
     bankregie
     bank
     reis
     invoerbalie + reisuitnodiging
     fiscaal/regelwacht
     fiscaal/btwaangifte
     thuis
     koppel
     tafelwensen
     checklijst
     onderneming, concern en rechtsvormregister via ./ondernemingslaag
     (opvang, afdelingshotel en regering staan sinds de 10 kB-knip in ./kernlaag4c.js) */
'use strict';

/* `bankregie` wordt hier verklaard en tot onderaan dit deel gebruikt; daarom
   loopt de grens met deel 4a ervoor en niet erin. */
module.exports = (kern, hulp) => {
  const { LANDEN, accounts, anthropic, betaal, betaalOpdrachten, bewerkCollectie, bijeen, crypto, db, economischeBoekingEenmaal, findSupplier, keyVanCodenaam, save, schoon, sseToCustomer, sseToOffice, sseToSupplier } = hulp;

const { bankregie } = require('./bank')(kern, { db, save, bijeen, inBundel: kern.inBundel, economischeBoekingEenmaal,
  crypto, schoon, betaal, keyVanCodenaam, findSupplier, accounts, sseToCustomer, sseToOffice, anthropic, betaalOpdrachten });
/* De Reiswijzer (kern/reis.js): alle reisregels van elk land -- visum,
   rijrichting, alarmnummer, water, fooi, let-op -- in place op de gedeelde
   LANDEN-tabel gezet, VOOR de Regelwacht zodat de overlay er bovenop komt. */
Object.assign(kern, require('../kern/reis')({ LANDEN }));
/* DE INVOERBALIE (kern/invoer.js): een reis die elders geboekt is, alsnog in
   RTG krijgen -- REIZEN.md fase 2. Staat hier omdat hij twee dingen nodig heeft
   die hierboven pas ontstaan: de plaatsbepaling van de Reiswijzer (om een
   bestemming in vrije tekst te herkennen) en de kluis van het lid (waar het
   originele bewijsstuk heen gaat, met quotum en virusscan en al -- deze module
   krijgt geen eigen opslag). */
Object.assign(kern, require('../kern/invoer').maakInvoer({
  db, save, bewerkCollectie, crypto, plaatsVind: kern.plaatsVind, bestandenUpload: kern.bestanden.bestandenUpload }));
/* DE REISUITNODIGING (kern/reisuitnodiging.js): een klaargezette reis plus een
   link. Het kantoor zet een reis klaar voor iemand die nog geen lid is, en een
   lid nodigt zijn reisgenoot uit. Krijgt de Invoerbalie mee (daar landen de
   overgenomen onderdelen; een tweede plek zou een tweede antwoord geven op
   "waar staat mijn reis") en de bestaande identiteitscontrole -- er komt geen
   eigen manier bij om vast te stellen wie iemand is. */
Object.assign(kern, require('../kern/reisuitnodiging').maakReisuitnodiging({
  db, save, bewerkCollectie, crypto, invoer: kern.invoer, idGeverifieerd: kern.idGeverifieerd }));
/* HET REISGEZELSCHAP (kern/reisgezelschap.js): de mensen rond EEN reis, en de
   poort die bepaalt wie wat van die reis ziet. Staat hier omdat hij de
   samengestelde Reis nodig heeft (kern.mijnReizen, hierboven gemonteerd) en de
   codenaam-laag -- er komt geen tweede plek waar een reis wordt samengesteld,
   en geen tweede plek waar een naam vandaan komt. */
Object.assign(kern, require('../kern/reisgezelschap').maakReisgezelschap({
  db, save, crypto, mijnReizen: kern.mijnReizen, codenaamVan: kern.codenaamVan,
  keyVanCodenaam,
  /* Beeld op de tijdlijn is een VERWIJZING naar de kluis van de reiziger; de
     deellaag van die kluis regelt de toegang. Zo komt er geen tweede opslag
     en geen tweede bewaartermijn bij. */
  bestandenDeel: kern.bestanden && kern.bestanden.bestandenDeel }));
/* De tijdzone-hulp van het huis leent diezelfde plaatsbepaling: van een zaak in
   "Ibiza" weten we zo dat zij in Europe/Madrid staat. Een keer registreren, en
   daarna geven de Mall, de vakwerk-agenda en de Food Court gegarandeerd
   HETZELFDE antwoord op "hoe laat is het bij deze zaak". */
require('../kern/tijdzone').zetLandVind(kern.landVind);
/* RTG Thuis (kern/thuis): thuisverhuur van lid aan lid -- ons antwoord op
   Airbnb, met alle premium functies gratis en de Reiswijzer aan boord. De
   commerciele tak (kern/thuis/zakelijk) draait op dezelfde landtabel als de
   rest van het huis: daar komt de logies-btw vandaan. */
Object.assign(kern, require('../kern/thuis')({ db, save, crypto, schoon, reiswijzer: kern.reiswijzer, landVind: kern.landVind, findSupplier, LANDEN, dienstTarieven: require('../kern/commercie/tarieven').maakDienstTarieven({ db, save }),
  seinen: { notify: hulp.notify, notifySupplier: hulp.notifySupplier, keyVan: c => hulp.keyVanCodenaam(c) },
  // vooraf betalen, en het geld pas na vertrek naar de verhuurder (kern/thuis/geld.js)
  payVan: () => kern.pay, facturatieVan: () => kern.facturatie, klachtVan: ref => kern.klachtLoopt('verblijf', ref) }));
/* De werkvloer-laag: de koppellaag (kern/koppel.js) zet een handeling van
   het ene scherm op het andere -- betalen op afstand met een RTG-code,
   aftekenen voor verzending, tekenen voor ontvangst. De tafellijst
   (kern/tafelwensen.js) brengt allergenen en wensen per stoel bij de
   bediening en per tafel bij de keuken. De checklijst (kern/checklijst.js)
   deel je met je team; iedereen vinkt zelf af. */
/* De persoonlijke betaalcode: een ondoorzichtige verwijzing per lidcode
   (kern/betaalcode.js), naast de ondertekening van kern/dyncode. */
Object.assign(kern, require('../kern/betaalcode')({ db, save, bijeen, inBundel: require('../db').inBundel, crypto }));
Object.assign(kern, require('../kern/koppel')({ db, save, crypto, schoon, dyncode: kern.dyncode, sseToSupplier }));
Object.assign(kern, require('../kern/tafelwensen')({ db, save, crypto, schoon }));
Object.assign(kern, require('../kern/checklijst')({ db, save, crypto, schoon }));
/* De visumtaak (kern/visumtaak.js) en de gedekte tafel (kern/tafeldek.js):
   dwarsverbindingen op wat hierboven al staat (reiswijzer, tafelwensen, de
   agenda en het zorgprofiel). De domeinen kennen deze lagen niet: luchthaven,
   reisbureau en de tafelplanning roepen de laat gebonden, optionele haken
   visumtaakVan/tafeldekVan aan, die vanaf hier iets teruggeven. */
Object.assign(kern, require('../kern/visumtaak').maakVisumtaak({ agenda: kern.agenda, reiswijzer: kern.reiswijzer }));
/* DE REISWACHT (kern/reiswacht.js): wat er speelt rond de komende reizen --
   REIZEN.md fase 3. Een momentopname bij opvraging en uitdrukkelijk geen
   achtergrondwachter; elke bron meldt zichzelf, ook (juist) de bronnen die er
   niet zijn. Leest laat uit de kern, want hij hangt aan De Reis (kernlaag3w),
   Entourage (kernlaag4) en de agenda. */
Object.assign(kern, require('../kern/reiswacht').maakReiswacht({ kern }));
/* DE OPLOSSER (kern/reisoplosser.js): de knop "Los het op" -- REIZEN.md fase 5.
   Leest de wacht en de domeinen, zet hoogstens een taak in de eigen agenda
   (na een klik van de mens, idempotent); boeken en betalen blijft bij het
   domein. Zelfde late lezing als de wacht, om dezelfde reden. */
Object.assign(kern, require('../kern/reisoplosser').maakReisoplosser({ kern }));
Object.assign(kern, require('../kern/tafeldek').maakTafeldek({ tafelwensen: kern.tafelwensen, zorgVoor: kern.zorgVoor }));
require('./ondernemingslaag')(kern, hulp);
/* De drie kamers van RTG Kantoren (opvang, afdelingshotel, regering) staan in
   ./kernlaag4c.js: op de 10 kB-grens uitgeknipt, en zij zijn de naad -- ze
   gebruiken als enige hier `bankregie` niet. */
/* Pay draait op de eigen bank zodra die live is: een saldotekort in de wallet
   wordt eerst gedekt vanaf de eigen betaalrekening (eigen rails), en pas
   daarna via de kaart-naad. Late binding, want de bank bouwt op pay. */
kern.pay.koppelBank(({ codenaam, centen, idem }) => bankregie.bankLedenAan()
  ? kern.bank.bankDekWallet({ codenaam, centen, idem })
  : { status: 403, error: 'De leden-bank is niet live.' });
/* DE TWEE PLAFONDS KOMEN HIER AAN HUN BRON. Ze zijn de grond onder het besluit
   in kern/bevoegdheid/lijst.js (WALLET_SALDO: gesloten circuit, harde
   plafonds), en stonden tot nu toe als constante in de twee lagen die ze
   handhaven -- alleen te verzetten door een programmeur. De boardroom zet ze nu
   (kern/bankregie/instellingen.js) en die twee lagen lezen ze hier vandaan.
   Late binding om dezelfde reden als de regel hierboven: pay en de puntenlaag
   bestaan al voordat de bankregie is gebouwd, en tot dat moment geldt hun eigen
   standaard. */
kern.pay.koppelPlafond(() => bankregie.bankPlafonds().walletCenten);
/* EN DE WAARDELAAG LEEST HETZELFDE GETAL. kern/waarde/klassen.js droeg voor
   PERSONAL_FUNDED een eigen plafondCenten, en dat liep meteen uit de pas: de
   boardroom verzette het walletplafond naar 10.000 en die laag weigerde nog
   steeds op 5.000, met een melding die een ander bedrag noemde dan het scherm
   van het lid. Twee waarheden over hetzelfde getal is precies wat LAT.md
   regel 4 verbiedt. */
if (kern.waarde && typeof kern.waarde.koppelWalletPlafond === 'function') {
  kern.waarde.koppelWalletPlafond(() => bankregie.bankPlafonds().walletCenten);
}
kern.puntenPlafond.puntenKoppelPlafond(() => bankregie.bankPlafonds().puntenCenten);
/* De geldnaden (cutover-reconcile en de late binding van het fonds aan de bank)
   staan in ./kern-geldnaden.js: dit deel liep over de 10 kB-grens. Ze horen
   achteraan, want ze kunnen pas als alles hierboven er is. bankregie gaat mee
   omdat hij hier wordt gemaakt en niet in hulp zit. */
require('./kern-geldnaden')(kern, hulp, { bankregie });
};
