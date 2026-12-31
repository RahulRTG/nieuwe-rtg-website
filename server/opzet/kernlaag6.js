/* DE KERN SAMENSTELLEN -- deel 6 van 7.
   Waarom er op positie is geknipt en wat `kern` en `hulp` zijn: zie de kop van
   ./kernlaag1.js. Wat er in dit deel zit, in deze volgorde:
     ov
     mobiliteit
     navigatie
     muziek
     muziek-samen
     muziek-uitgave
     muziek-rahul
     clips
     office
     stuur
     webauthn
     wbw
     sleutelwoorden
     aanmeldgesprek
     algpin
     (werkvenster, eenaccount en kantoorgesprek staan sinds de 10 kB-knip in
     ./kernlaag6b.js) */
'use strict';

module.exports = (kern, hulp) => {
  const { accounts, anthropic, app, crypto, db, etaMinutes, findSupplier, haversine, keyVanCodenaam, klokVan, leeftijdVan, log, logActivity, loginFails, media, noteFailedTry, notify, pinSlot, rememberSession, save, sessieregister, schoon, sseToCustomer, sseToOffice, supplierState } = hulp;

/* RTG OV (kern/ov.js): al het vervoer in een app. Lijnen met haltes, live
   voertuigen via de PDA, twee snelle check-ins (oplichtende code of GPS) en
   uitchecken met eerlijke km-prijs via RTG Pay. Na pay en sociaal gemount. */
// afwezigheid uit het verzuimregister, voor de OV-dienst en de taxidispatch
const afwezigOp = require('../kern/payroll/afwezig-laat')(() => kern);
Object.assign(kern, require('../kern/ov').maakOv({
  db, save, crypto, bewerkCollectie: hulp.bewerkCollectie, schoon, codenaamVan: kern.codenaamVan, haversine, etaMinutes, pay: kern.pay, notify, afwezigOp
}));
/* Het Mobility OS (kern/mobiliteit/): de vervoerskern onder alles wat rijdt,
   vaart of vliegt. Een moduleregister met afhankelijkheden (welk vervoer
   bestaat waar), een voertuigmodel voor alle categorieen, een rittenmotor die
   alle vervoersvormen deelt, instelbare toewijzing, dispatch en bedrijfspendel.
   Vertrek en bestemming komen uit RTG zelf -- onze horeca, hotels en OV-haltes
   -- dus na ov gemount, dat de lijnen en haltes neerzet. */
Object.assign(kern, require('./mobiliteitsdiensten')({
  db, save, crypto, schoon, codenaamVan: kern.codenaamVan, haversine, etaMinutes,
  notify, findSupplier, logActivity, sseToOffice, sseToCustomer,
  // dezelfde betaalkern en OV-prijsformule als het uitchecken
  pay: kern.pay, ovPrijsVan: kern.ovPrijsVan,
  lucht: () => kern.lucht, facturatieVan: () => kern.facturatie, notifySupplier: hulp.notifySupplier,
  // voor de dienstverbandcontrole bij zakelijke ritten; de kaartcode claimt atomair
  accounts, bewerkCollectie: hulp.bewerkCollectie, afwezigOp, zaakAbonnement: kern.zaakAbonnement,
  ritAnnuleren: (s, ref, meer) => kern.ervaringLid.annuleerItem(s, meer?.wat || 'ride', ref, meer)
}));

/* RTG Navigatie (kern/navigatie.js): het huiseigen navigatiesysteem. Een eigen
   wegennet met A*-route, bocht-voor-bocht en ETA per vervoerwijze; bestemmingen
   uit onze leveranciers, het OV, de loketten en de POI-lagen (tank/laad), en RTG
   Flits op de route. Niets naar derden. Na flits en ov gemount (koppelt eraan). */
Object.assign(kern, require('../kern/navigatie').maakNavigatie({
  db, save, crypto, haversine, flitsRond: kern.flitsRond, flitsMeld: kern.flitsMeld
}));
/* Welke kaarten een lid wil hebben (kern/navigatie/mijnkaarten.js). Eigen
   collectie op de sessiesleutel, en met opzet apart van de motor: de motor
   rekent, deze laag bewaart een keuze. */
Object.assign(kern, require('../kern/navigatie/mijnkaarten')({ db, save }));
/* Het pakket voor het TOESTEL (kern/navigatie/toestelpakket.js): wat er van een
   gebouwde kaart op te halen is, met de licentiepoort ervoor. Geen db en geen
   save: deze laag bewaart niets, ze leest wat er in RTG_DATA_DIR ligt en zegt
   wat een toestel mag ophalen. */
Object.assign(kern, require('../kern/navigatie/toestelpakket')());
/* De PLAATSLAAG (kern/plaats/, zie PLAATS.md): hekken, vensters, waarnemingen
   en het actielog. Hij LEEST de geometrie die er al ligt -- de gebiedenboom van
   het stadsweefsel (kernlaag1) en de zaken -- en bezit zelf geen positie. Hier
   gemount en niet eerder, omdat het weefsel er dan staat; een halve motor
   doorgeven aan de domeingrens levert een stille undefined op. */
Object.assign(kern, require('../kern/plaats')({ db, save, crypto,
  weefsel: kern.weefsel, navPoi: kern.navPoi }));
require('./plaatsbronnen')(kern, hulp);
/* RTG Clips (kern/clips.js): korte verticale video's die alleen op het
   toestel van de maker staan (OPFS); RTG bewaart enkel titel, affiche en
   het signaal-doorgeefluik. De feed is een eindige dagselectie, bewust
   zonder oneindige scroll. Na sociaal gemount (codenamen). */
/* RTG Studio: zelf muziek maken. Alles wordt opgewekt, niets gesampled -- zie
   kern/muziek-instrumenten.js. Daardoor zit er geen licentie van een ander in
   wat een lid maakt, en mag zijn eigen stuk wel onder zijn eigen clip. */
/* De studio is in drie lagen bedraad, en de volgorde is nodig: samen levert de
   makers-lijst waar muziek zijn toegang op baseert, en uitgave heeft beide. */
kern.muziekSamen = null;
Object.assign(kern, require('../kern/muziek')({ db, save, crypto, schoon,
  magBij: (t, key) => (kern.muziekSamen ? kern.muziekSamen.muziekMagBij(t, key) : t.key === key),
  stempel: (t, key) => { if (kern.muziekSamen) kern.muziekSamen.muziekStempel(t, key); } }));
kern.muziekSamen = require('../kern/muziek-samen')({ save,
  trackMet: kern.muziekTrackMet, codenaamVan: kern.codenaamVan });
/* Eigen audiobytes hangen aan de bestaande muziekpoort, niet aan zeven nieuwe
   namen in de gedeelde kern. */
kern.muziekMaak.bestanden = require('../kern/muziek-bestanden')({ db, save, crypto, schoon,
  media, codenaamVan: kern.codenaamVan });
Object.assign(kern, kern.muziekSamen);
Object.assign(kern, require('../kern/muziek-uitgave')({ db, save, crypto, schoon,
  trackMet: kern.muziekTrackMet, codenaamVan: kern.codenaamVan,
  makersVan: kern.muziekMakersVan, notify, sseToOffice,
  // de haak van de Media OS: nieuw werk wekt volgers (zie ./mediaos.js)
  nieuwWerk: (key, soort, titel) => (kern.mediaNieuwWerk ? kern.mediaNieuwWerk(key, soort, titel) : null),
}));
kern.muziekRahul = require('../kern/muziek-rahul')({ schoonTrack: kern.muziekSchoonTrack });
Object.assign(kern, require('../kern/clips').maakClips({
  db, save, crypto, schoon, codenaamVan: kern.codenaamVan, sseToCustomer, sseToOffice,
  // eigen muziek mag onder een eigen clip; de muziekmodule toetst het eigendom
  eigenTrack: kern.muziekEigenTrack,
  // de haak van de Media OS: nieuw werk wekt volgers (zie ./mediaos.js)
  nieuwWerk: (key, soort, titel) => (kern.mediaNieuwWerk ? kern.mediaNieuwWerk(key, soort, titel) : null),
}));
/* RTG Office (kern/office.js): het eigen kantoorpakket. Documenten
   (tekstdocument of rekenblad) op het account, alleen-lezen te delen op
   codenaam. Na sociaal gemount (codenamen en de codenaam-opzoeker). */
Object.assign(kern, require('../kern/office').maakOffice({
  db, save, crypto, schoon, codenaamVan: kern.codenaamVan, keyVanCodenaam, sseToCustomer, anthropic
}));
/* Het AI-stuur (kern/stuur.js): Rahul voert acties uit op elk toegestaan
   API-pad, als interne aanroep met de eigen inlog van de gebruiker. Een
   codepad, dezelfde rechten en dezelfde schakelkast als de app-knoppen. */
/* `isolatie` gaat LUI mee: de isolatielaag hangt zichzelf op kern.isolatie op
   vanuit routes/isolatie.js, en die wordt na deze regel gemount. Hem hier als
   waarde meegeven zou hem voorgoed op `undefined` vastzetten -- en dan versmalt
   het stuur nooit, zonder dat iets dat zegt. */
Object.assign(kern, require('../kern/stuur').maakStuur({ log, anthropic, app, crypto,
  isolatie: () => kern.isolatie }));
/* De opzoekers achter de verwijzingsketen (kern/stuur/menscontext-opzoek.js,
   EDGE.md par. 14.4): elk domein meldt zijn EIGEN soort; de rest blijft ONOPGELOST. */
kern.contextDomeinen = require('../kern/stuur/menscontext-opzoek').maakContextDomeinen();
if (kern.agenda && kern.agenda.contextDomein) kern.contextDomeinen.meld(kern.agenda.contextDomein);
if (kern.reisbureau && kern.reisbureau.contextDomein) kern.contextDomeinen.meld(kern.reisbureau.contextDomein);
if (kern.fluister && kern.fluister.conceptDomein) kern.contextDomeinen.meld(kern.fluister.conceptDomein);
if (kern.rechterhandDossier) kern.contextDomeinen.meld(kern.rechterhandDossier.reisboekContext);
/* Passkeys (kern/webauthn.js): inloggen met vingerafdruk/gezicht/sleutel.
   De verificatie draait op de eigen WebAuthn-laag (server/webauthn.js) op Node's
   crypto; wij bewaren alleen publieke sleutels per account, challenges leven kort
   en in RAM. Voor de auth-routes gemount (die geven de passkey-login een sessie). */
Object.assign(kern, require('../kern/webauthn').maakWebauthn({ db, accounts, schoon, bewerkCollectie: hulp.bewerkCollectie }));
/* Wie betaalt wat (kern/wbw.js): het gedeelde uitgavenlijstje van een groep
   Salon-vrienden, met sluitende centenverdeling en verrekenen via RTG Pay.
   Na pay en sociaal gemount (gebruikt beide). */
Object.assign(kern, require('../kern/wbw').maakWbw({
  db, save, crypto, schoon, codenaamVan: kern.codenaamVan,
  connectieTussen: kern.sociaalRelaties.connectieTussen, verbActief: kern.sociaalRelaties.verbActief, pay: kern.pay, notify
}));
/* Het aanmeldgesprek (kern/aanmeldgesprek.js): Rahul vervangt het ouderwetse
   aanmeldformulier met een menselijk gesprek dat de velden voor de ene
   registratieroute oplevert (en op "waarom?" eerlijk uitlegt waarvoor iets
   dient). */
/* Sleutelwoorden (kern/sleutelwoorden.js): inloggen door een gesprek met
   Rahul en vier onthouden woorden, drie per keer (roterend, scrypt, met een
   slot). Moet VOOR het aanmeldgesprek staan, want dat gebruikt swStart/swZeg. */
Object.assign(kern, require('../kern/sleutelwoorden').maakSleutelwoorden({ db, save, crypto, accounts, slot: pinSlot,
  bewerkCollectie: hulp.bewerkCollectie, veeg: require('../db/sqlite').veegSqlite }));
Object.assign(kern, require('../kern/aanmeldgesprek').maakAanmeldgesprek({ db, schoon, leeftijdVan, swStart: kern.swStart, swZeg: kern.swZeg }));
/* De algemene pin (kern/algpin.js): een pincode van het lid die de
   privacygevoelige apps op het OS beschermt en waarmee de werk-apps openen
   (het ene account = bevoegdheid, de pin = bewijs). */
Object.assign(kern, require('../kern/algpin').maakAlgPin({ db, save, crypto, slot: pinSlot, bewerkCollectie: hulp.bewerkCollectie }));

};
