/* Sociale kernen samenstellen. De positionele splitsing en de contracten van
   kern/hulp staan in kernlaag1.js; volgorde volgt de gebruikte afhankelijkheden. */
'use strict';

module.exports = (kern, hulp) => {
  const { accounts, anthropic, bewerkCollectie, bijeen, inBundel, crypto, db, findSupplier, keyVanCodenaam, ledenAantal, leeftijdVan, liveCodename, media, notify, notifySupplier, onboarding, rtmail, save, schoon } = hulp;
  // sseToCustomer/sseToSupplier/sseToOffice worden via hulp.* gelezen (zie kern.comm)


/* Het Huis: het reisdossier achter de hoofdingang. Leest alleen wat er al is --
   de eigen reis van het lid, en de papieren die Entourage al bewaakt. Die grens
   wordt daar berekend, niet hier: een limiet hoort op één plek. */
kern.huis = require('../kern/huis')({
  reisVan: (sess) => (sess && sess.account
    ? (accounts.getMemberState(sess.account.id) || {}).trip
    : (sess && sess.tier !== 'guest' ? db.data.trip : null)) || null,
  entourageVan: (sess) => { try { return kern.rechterhandDossier.entourage(sess.key); } catch (e) { return null; } }
});
/* Connection OS formaliseert wat de twee producten al delen: de policy is een
   contract, de blokkadelaag een gedeelde waarheid, zodat een veiligheidsactie
   niet bij de grens van een app stopt. */
kern.connectionPolicy = require('../kern/connection-policy');
kern.connectionBlocking = require('../kern/connection-blocking')({ db, save });
// Rendez-vous deelt zijn 18+/KYC-poort met Vonk; de route bewaakt de pas.
Object.assign(kern, require('../kern/rendezvous')({ db, save, crypto, anthropic, notify, accounts, leeftijdVan,
  connectionBlocking: kern.connectionBlocking,
  partnerSuppliers: () => db.data.suppliers || [], partnerBookings: () => db.data.reserveringen || [],
  media, sseToCustomer: hulp.sseToCustomer,
  // een doelsleutel en nooit RTG_ENC_KEY: een ticket gaat naar de browser (zie media/montage.js)
  connectionMediaTicketSecret: accounts.sleutelVoor('connection-media-ticket'),
  /* codenaamVan en niet liveCodename: zie de kop van kern/rendezvous.js. Laat
     gebonden, want de sociale laag wordt later samengesteld. */
  codenaamVan: (k) => kern.codenaamVan(k),
  /* tableZet komt uit kern/rechterhand (kernlaag3) en staat er dus al: bij twee
     akkoorden krijgt elk lid de gelegenheid in zijn EIGEN dossier. */
  tableZet: kern.rechterhandDossier.tableZet,
  /* De contactpin uit kern/sociaal: Encounter LEENT hem als adres en maakt geen
     eigen koppelcode. Zie de kop van kern/rendezvous-kring.js. */
  handleVanPin: (pin) => kern.sociaalCodeLezer.handleVanPin(pin),
  sociaalRate: (...args) => kern.sociaalRelaties.sociaalRate(...args) }));
require('./salon-wereld')(kern, hulp);

require('./metier-koppeling')(kern, hulp);

/* Genootschap en wat erop draait (de gemeenschapslaag) staat in
   ./kernlaag4-gemeenschap.js, en wordt HIER aangeroepen: na Metier, voor de
   Berichten-app -- dezelfde plek als waar het stond. */
require('./kernlaag4-gemeenschap')(kern, hulp);
/* De Berichten-app: zoeken over alle kanalen, gesprekken vastzetten/stilzetten/
   archiveren, en de drie AI-taken (samenvatten, een antwoord opstellen, de
   afspraken eruit halen). De AI stelt op, de mens verstuurt. */
kern.berichten = require('../kern/berichten')({ db, save, bijeen, inBundel, socialConnecties: kern.sociaalInzage.socialConnecties,
  dmSleutel: kern.sociaalRelaties.dmSleutel, codenaamVan: kern.codenaamVan, rtmail, overheid: kern.overheid, anthropic,
  // de brug wordt hieronder pas gezet; vandaar bij gebruik ophalen
  commDm: () => kern.commDm, commWerk: () => kern.commWerk });

/* De communicatiekern (kern/comm) en de vier bruggen ernaartoe staan in
   ./kernlaag4-comm.js. Ze worden HIER aangeroepen en niet vanuit server.js,
   want de volgorde is inhoudelijk: na kern.berichten (de AI-laag wordt
   hergebruikt) en voor kern.care. */
require('./kernlaag4-comm')(kern, hulp);

Object.assign(kern, require('./care')({ db, save, crypto, schoon, notify, demoAanbod: kern.DEMO === true, persoonseis: kern.persoonseis,
  zorgVoor: kern.zorgVoor, zorgMee: kern.zorgMee,
  metingVanBehandelaar: (...a) => kern.metingVanBehandelaar(...a),
  betaalZaak: (...a) => kern.pay.betaalZaak(...a),
  terugZaak: (...a) => kern.pay.terugZaak(...a) }));
// Fluister: de persoonlijke assistent met geheugen (weetjes + focus)
/* Geldregie (kern/geldregie.js): RTG bepaalt de geldkant vanuit de boardroom:
   pasprijzen (publiek zichtbaar), de interne partnervergoeding per genre of
   zaak, en het RTG-ledenvoordeel per genre (RTG legt bij; de nettoprijzen-
   belofte uit de voorwaarden blijft intact). Voor lidacties gemount, want
   de betaal-seams rekenen het voordeel mee. */
Object.assign(kern, require('../kern/geldregie').maakGeldregie({ db, save }));
/* Ledenregister (kern/ledenregister.js): het kantooroverzicht van alle leden op
   codenaam, gesplitst per stad/land/alfabet/geslacht en pas, met de omzet per pas
   en de 30%-foundationsplit (20% lokaal, 10% RTF). Na de geldregie gemount, want
   het leunt op de pasprijzen daaruit. */
Object.assign(kern, require('../kern/ledenregister')({ accounts, onboarding, geldPasprijzen: kern.geldPasprijzen, ledenAantal, db }));
/* RTG Kostprijs (KOSTEN.md) met de economielaag ervoor (ECONOMIE.md). Die
   volgorde is een afhankelijkheid: de kostprijs verdeelt zijn nota's over de vier
   werelden en vraagt de firewall of de ene wereld de andere iets mag neerleggen.
   NA de geldregie om de pasprijs; het fonds gaat laat gebonden mee. Zet ook de
   kostenhaak aan, die tot hier leeg was. */
Object.assign(kern, require('../kern/economie')({ db, save }));
/* De eerste sensor van AUTONOMIE (server/kern/bedrijfsmaat/): de bedrijfsmaten
   uitgerekend op de pasgeschiedenis, de laatste bezoekdag, de uitkomsten en de
   lidmaatschapstermijnen, en elk getal over mensen langs de groepspoort. Leest
   alleen; na de economielaag omdat elke maat een economische wereld draagt. */
/* De twee bronnen eronder (besluiten van 25 september 2026): de dag van het
   laatste bezoek per lid (kern/aanwezigheid.js; de ledengids raakt hem aan) en
   de pasgeschiedenis (kern/pasgeschiedenis.js; de accountlaag meldt elke
   overgang). */
kern.aanwezigheid = require('../kern/aanwezigheid')({ db, save, bewerkCollectie });
kern.pasgeschiedenis = require('../kern/pasgeschiedenis')({ db, save, bewerkCollectie, accounts });
// de cadeaubon van RTG (besluit C14): de schakelaar die de e-geldpositie IS, standaard dicht
Object.assign(kern, require('../kern/cadeaubon')({ db, save }));
// het banksaldo van RTG, handmatig met het afschrift als bron (besluit C4); de bonnen komen uit C14
Object.assign(kern, require('../kern/bankpositie')({ db, save, bonnen: kern.cadeaubonVerplichting }));
// hoe leden bij RTG kwamen: een telling per maand, nooit per lid (besluit C6)
Object.assign(kern, require('../kern/aanmeldkanaal')({ db, save,
  campagneKanaal: (c) => { const x = kern.rtgCampagneVan && kern.rtgCampagneVan(c); return x ? x.kanaal : null; } }));
// de campagnes van RTG zelf (besluit C12): een code onder precies een kanaal
Object.assign(kern, require('../kern/rtgcampagne')({ db, save, kanalen: () => kern.AANMELDKANALEN }));
// het boek van RTG zelf, gevuld door Financien op naam (besluiten C8-C11)
Object.assign(kern, require('../kern/rtgboek')({ db, save, kanalen: kern.AANMELDKANALEN, campagnes: kern.rtgCampagnesInMaand }));
require('./kernlaag4-bedrijfsmaat')(kern, db.data);
// het streefbeeld (besluit C7): de machine stelt voor uit de bedrijfsmaten, de eigenaar tekent
Object.assign(kern, require('../kern/streefbeeld')({ db, save, bedrijfsmaat: kern.bedrijfsmaat }));
// het beslisgeheugen (besluit C13): besluit, gronden van toen, verwachting en de uitkomst na de termijn
Object.assign(kern, require('../kern/beslisgeheugen')({ db, save, bedrijfsmaat: kern.bedrijfsmaat }));
Object.assign(kern, require('../kern/kosten')({ db, save, bewerkCollectie, accounts, economie: kern.economie,
  keyVanCodenaam, bestandenOpslag: kern.bestandenOpslag,
  geldPasprijzen: () => (kern.geldPasprijzen ? kern.geldPasprijzen() : null),
  fonds: () => kern.fonds }));
/* De betaallaag meldt zijn transactiekosten op het OPLAADMOMENT (WAARDE.md par.
   1). Late binding: pay wordt eerder gebouwd en hoeft niets van de kosten te
   weten -- zelfde draadje als koppelGrens in kernlaag3b. */
if (kern.pay && kern.pay.koppelKosten) kern.pay.koppelKosten(kern.kosten.meldTransactie);
// En de RTFoundation-kant: zonder dit ziet een gezin nooit wat de RTFoundation
// voor hem betaalt. Late binding; die router bestaat al.
if (kern.rtf && kern.rtf.setKostenHook) kern.rtf.setKostenHook(() => kern.kosten);
/* De ledenbalie hangt in ./kernlaag7.js, met een eigen kern (kern/ledenbalie*.js)
   en een eigen zetel. Hier stond een TWEEDE bedrading uit een andere tak die
   een maakLedenbalie() verwachtte die deze kern niet heeft -- de server startte
   er niet eens op. Een kamer, een deur, een bedrading. */
};
