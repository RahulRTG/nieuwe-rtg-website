/* Vergeten, deelbestand "eigenladen": WAT VAN HET LID ZELF IS, MAAR NIET SIMPEL OP ZIJN
   SLEUTEL LIGT. Gevraagd door ./eigen.js, dat de rest van zijn laden zelf weggooit.

   Een lade op de sleutel van het lid gaat met een regel weg; die staan in EIGEN_TAKKEN. Hier
   staat wat een oordeel vraagt dat alleen het domein kan geven: een lijst met zijn rij tussen
   die van anderen, een notitie die hij met iemand deelde, een uitnodiging die bij een ander in
   de agenda staat, een verblijf dat nog moet beginnen. Tot 22 december 2026 bleef dat allemaal
   staan, tot zijn doelen, zijn gedachten en zijn beoordeling van een vakantiehuis toe.

   HET DOMEIN BESLIST, DEZE LAAG VRAAGT, zoals in ./positie.js en ./zaakboeken.js. Wat er weg
   gaat en wat er bij een ander blijft staat bij de functie zelf. De domeinen hangen niet aan
   de tas van deze route en worden hier gemaakt, op dezelfde opslag; bij het maken doen zij
   niets.

   EEN DOMEIN ZONDER ZIJN VERGEETFUNCTIE IS EEN FOUT EN GEEN OVERSLAG: anders blijft precies
   staan wat deze lijst belooft te wissen. Zij worden opgezocht voordat deze laag iets wist.

   test/vergeten-eigen.test.js zoekt in de broncode naar laden op de sleutel van een lid en
   zakt als er een bijkomt die niemand noemt. */
'use strict';

/* Per collectie de functie van haar domein. Die krijgt de sleutel, de codenaam en de lijst met
   bestanden die na het opslaan van de schijf gaan (./bytes.js). */
function domeinen({ db, save, crypto, schoon, sseToCustomer, sseToSupplier, notifySupplier }) {
  const k = { db, save, crypto, schoon, sseToCustomer, sseToSupplier, notifySupplier };
  const toestel = require('../identiteit/toestellen').maakToestellen(k).wisLid;
  const salon = require('../salon/vergeten')(k);
  // RTG Thuis en de postsleutels kennen geen sleutel van het lid, alleen zijn codenaam
  const opNaam = (fn) => (typeof fn === 'function' ? (key, codenaam) => fn(codenaam) : fn);
  const thuis = opNaam(require('../thuis/vergeten')(k)), sociaal = require('../sociaal/vergeten')(k);
  const verbinding = require('../connection-vergeten')(k), clips = require('../clips').maakClips(k).clipsVergeet;
  const theater = require('../theater/vergeten')(k), office = require('../office/vergeten')(k);
  const media = require('../mediaos/opslag')(k).vergeet, podium = require('../podium').maakPodium(k).podiumVergeet;
  const muziek = require('../muziek-vergeten')(k), loopbaan = require('../carriereledger/vergeten')(k);
  const plek = require('../gastzorg-vergeten')(k), pand = require('../vastgoed-vergeten')(k);
  return {
    naamDelen: require('../naamdeling')(k).vergeet,
    notities: require('../notities-vergeten')(k),            // zijn bord weg, en hij van een gedeelde lijst af
    agendas: require('../agenda-vergeten')(k).agendaVergeet, // zijn agenda, zijn uitnodigingen, zijn plek bij een ander
    gedachten: require('../gedachten')(k).gedachtenVergeet,
    doelen: require('../doelen')(k).doelenVergeet,
    gewoonten: require('../gewoonten')(k).gewoontenVergeet,
    toestellen: require('../toestellen')(k).toestellenVergeet, // zijn horloge of weegschaal, dat anders doorschreef
    toestelregister: toestel, toesteluitdaging: toestel,     // de telefoon waarmee hij inlogde, en hoe die heet
    drmRapport: require('../drm').maakDrm(k).drmVergeet,
    rtgid: require('../rtgid-vergeten')(k),                  // waar hij met RTG iD inlogde, en wie dat namens hem mocht
    ovOperaties: require('../ov/operatie')(k).ovOperatiesVergeet,
    avonden: require('../avond/plan')(k).vergeet,
    reisInvoer: require('../invoer').maakInvoer(k).invoer.vergeet, // wat er uit zijn paspoort en tickets werd gelezen
    mediaLijsten: require('../mediaos/lijsten')(k).mediaLijstenVergeet,
    onboarding: require('../onboarding/vergeten')(k),        // zijn naam, adres en telefoon; de handtekening blijft
    zakelijk: require('../zakelijk-vergeten')(k),
    metier: require('../metier/opslag')(k).vergeet,          // zijn werkprofiel, en wat hij over een ander schreef
    carriereLedger: loopbaan, carriereDelen: loopbaan,       // zijn loopbaan, die met een deelcode te lezen bleef
    connect: require('../connect/vergeten')(k),              // zijn onderwerpen en zijn leerdossier in Foundation Connect
    connections: sociaal, blocks: sociaal, gedragsmaatregelen: sociaal,                   // "user-37" in de vriendenlijst van een ander
    notifications: require('./ledenbel')(k),                 // "<codenaam> reageerde op je bericht" bij een ander
    posts: salon, campagnes: salon, salon,                   // De Salon: wat een zaak over hem schreef, zijn stem, zijn claim
    mailSleutels: opNaam(require('../mailsleutel')(k).vergeet), // voor een mailprogramma op zijn postvak
    thuisBoekingen: thuis, thuisReviews: thuis, thuisWens: thuis, thuisHuizen: thuis, // als gast en als verhuurder
    rendezvous: require('../rendezvous-vergeten')(k),        // zijn profiel stond nog bij de kandidaten
    vonk: require('../vonk/vergeten')(k),
    connectionBlocks: verbinding, connectionProfileMedia: verbinding, connectionCommunication: verbinding,
    neigingen: require('../neiging/opslag')(k).vergeet,      // wat RTG over zijn smaak bijhield
    pulse: require('../pulse/vergeten')(k),                  // zijn berichten, die in ieders feed bleven
    inhoudMeldingen: require('../inhoudmelding').vergeet(k), // wat van hem is weggehaald, en wie er meldde
    clips, clipsReacties: clips, clipsMeldingen: clips,
    theaterKanalen: theater, theaterVideos: theater, theaterReacties: theater, theaterMeldingen: theater,
    podiumKanalen: podium, podiumChat: podium, podiumMeldingen: podium,
    mediaAanwezig: media, mediaMomenten: media, mediaVolgt: media, mediaWerkherkomst: media, // zijn publieke naam in Media OS
    muziek, muziekUitgaven: muziek, muziekBestanden: muziek, // zijn muziek, die iedereen nog kon beluisteren
    leren: require('../leren/vergeten')(k),                  // zijn schrijfsels, zijn lijsten, zijn plek in een project
    klets: require('../kletspraat')(k).kletsVergeet,         // het gesprek tussen twee Rahuls over zijn dag
    berichtVlaggen: require('../berichten/vergeten')(k),
    officeDocs: office, officeAntwoorden: office,            // zijn brieven, rekenbladen en formulieren
    residentie: require('../residentie/vergeten')(k),        // zijn suite in De Residence
    locatieDelen: plek, zorgInzageStil: plek,                // een zaak zag hem nog als "actief"
    levensbanden: require('../levensband')(k).levensband.vergeet, // zijn partner, gezin of mentor
    splitsen: require('../ervaring/leden/splitsen-vergeten')(k),  // de rekening die hij met vrienden deelde
    bezichtigingen: pand, biedingen: pand, vastgoedAanbod: pand,  // een makelaar kon zijn bod nog aannemen
    assetWachtlijst: require('../assets/vergeten')(k),       // anders kocht hij nog een ticket
    werkruimtes: require('../tenant/vergeten')(k)            // Werk OS: zijn account eraf, zijn werk blijft
  };
}

module.exports = (kern) => {
  function wisEigenLaden(key, codenaam, teWissen) {
    const vergeet = domeinen(kern);
    for (const [tak, fn] of Object.entries(vergeet)) {
      if (typeof fn !== 'function') throw new Error('vergeten/eigenladen: ' + tak + ' heeft geen vergeetfunctie; ' +
        'zonder die functie blijft staan wat alleen over dit lid gaat');
    }
    for (const fn of new Set(Object.values(vergeet))) fn(key, codenaam, teWissen);
  }

  return { wisEigenLaden, EIGEN_LADEN: Object.keys(domeinen(kern)) };
};
