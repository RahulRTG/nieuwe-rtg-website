/* ============================================================================
   DE UITVOER VAN UW GEGEVENS (AVG art. 15) -- wat "Download mijn gegevens" meegeeft.

   Wie hem mag vragen staat in routes/member/privacy.js; hier staat wat erin zit. Elke
   soort komt van de laag die hem bezit, dit bestand verzamelt alleen.

   HET BESTAND ZEGT ZELF WAT ER ONTBREEKT. Een uitvoer is een RECHT -- "wat heeft u van mij"
   -- en een onvolledig antwoord ziet er niet fout uit: het lijkt gewoon alsof er niets was.
   Tot 22 december 2026 stond erboven "Alle gegevens die RTG over u bewaart", terwijl onder
   meer de RTMAIL-berichten, de reserveringen en de vragen in de Mall er niet in zaten.
   ONTBREEKT noemt die soorten nu. Sluit u er een aan, haal hem daar dan weg;
   test/vergeten-zaken-route.test.js rekent de lijst na op wat een lid werkelijk intypte. Zijn
   medicijnschema, zijn notities en zijn agenda stonden er ook niet in, en die noemde de lijst
   niet eens; die geeft ./eigenuitvoer.js nu gewoon mee.

   Afgesplitst uit routes/member/privacy.js toen die over de 9,4 KB ging.
   ========================================================================== */
'use strict';
const inzagelog = require('../../inzagelog');

const TOELICHTING = 'Dit zijn gegevens die RTG over u bewaart, onder uw codenaam. Nog niet alles staat erin: ' +
  'wat er in elk geval ontbreekt, leest u bij nietInDezeUitvoer. Alles wat ontbreekt kunt u opvragen via het ' +
  'contactpunt in ons privacybeleid. In uw profiel staan ook uw eigen naam en uw contactgegevens. Bewaar dit ' +
  'bestand daarom zorgvuldig.';

const ONTBREEKT = [
  'Uw RTMAIL: uw berichten, concepten en instellingen. De berichten leest u in RTMAIL zelf.',
  'Voorstellen die zaken over u lieten maken, zoals een antwoord op uw vraag of op uw beoordeling.',
  'Uw vragen in de Mall, uw beoordelingen, uw reserveringen en boekingen, een huis dat u verhuurt, en uw offertes.',
  'Notities die een zaak over u maakte.',
  'Uw profiel, berichten en reacties op De Salon, uw vrienden en uw gesprekken met andere leden. Uw eigen contactetiketten staan bij identiteit als die bron beschikbaar is.',
  'Uw adres, uw geboortedatum, uw handtekening, uw identiteitsbewijs en andere bestanden die u uploadde.',
  'Uw voorkeuren en favoriete adressen, uw apparaten thuis, uw fotoalbums en afspeellijsten, en wat Rahul over u onthoudt.',
  'Uw saldo, uw punten, uw cadeaukaarten en uw wallet.',
  'Wat u plaatste in Pulse, RTG Clips, RTG Theater, RTG Podium en RTG Sound, een bezwaar als daar iets van u is weggehaald, en uw suite in De Résidence.',
  'Uw documenten in RTDocs (RTG Office). Die kunt u daar zelf exporteren.',
  'Uw eigen website, de foto\'s daarvan en de oude versies.',
  'Uw profiel, uw matches en uw gesprekken in Vonk en Rendez-vous.',
  'Uw projecten met anderen in Leren, en de gesprekken die Rahul met de Rahul van een vriend voerde.',
  'Uw loopbaan in Mijn loopbaan. Die downloadt u daar zelf.',
  'Volledige historische RTG iD-sessies en machtigingen. Actieve inzage en het bewaarde log staan bij identiteit als die bron beschikbaar is.',
  'Uw reisverzekering en wat u uw verzekeraar vroeg.',
  'Uw ritten, de tickets die u liet lezen, en wat u invulde voor een gezamenlijke reis.',
  'Uw gekoppelde horloges, telefoons en meettoestellen. Waar u bent aangemeld en uw volledige toestelhistorie. Actieve toestellen en de bewaarde posttoestemming staan bij identiteit als die bronnen beschikbaar zijn.',
  'In welke werkruimtes van Werk OS u staat, en wat u daar deed. Dat is het dossier van die organisatie; vraag het daar.'
];

module.exports = function maakGegevensuitvoer({ db, stateFor, myApplications, handelingsspoor, commGast, ordersVanKlant,
  lidBoard, lidBoardLog, lidBoardLogKeten, gezinVan, foundationVan, zaakpost, codenaamVan, zaaknaamVan, prijsmeldingen, mallBestellingenVan, zakelijkeAankopenVan, klachtBeeld, maatregelenVan }) {
  const eigenAantekeningen = require('./eigenuitvoer')({ opslag: () => db.data, klachtBeeld });

  /* Van welke zaken wil dit lid post, sinds wanneer, en welke zette hij weer uit
     (kern/marketing/aanmelding.js). Op zijn codenaam, want daar hangt de toestemming aan. */
  function postVanZaken(sessie) {
    const p = zaakpost.inzageVan(codenaamVan(sessie));
    return { ...p, aanmeldingen: p.aanmeldingen.map((a) => ({ ...a, naam: zaaknaamVan(a.zaak) })) };
  }

  function uitvoerVan(sessie, taal) {
    const key = sessie.key;
    /* De gastgesprekken komen sinds de verhuizing uit de communicatiekern
       (kern/comm/gast.js) en niet meer rechtstreeks uit db.data.guestChats. Mist die
       verhuizing iets, dan is het antwoord leeg en ziet het er niet fout uit. Vandaar dat
       voorLid() zijn eigen oude voorraad eerst binnenhaalt en de toets ervoor
       (test/comm-gast.test.js) de dag van de verhuizing nabootst. */
    const chats = commGast ? commGast.voorLid(key) : {};
    const likes = db.data.posts.filter(p => p.likedBy && p.likedBy[key]).map(p => ({ postId: p.id, author: p.author }));
    const state = stateFor(sessie, taal);
    const eigenGezin = sessie.account ? gezinVan(sessie.account.id) : null;
    return {
      exportedAt: new Date().toISOString(),
      note: TOELICHTING,
      nietInDezeUitvoer: ONTBREEKT,
      profile: state.user,
      cv: db.data.cvs[key] || null,
      applications: myApplications(key, true),
      invoices: state.invoices || [],
      trip: state.trip || null,
      live: db.data.live[key] || null,
      orders: ordersVanKlant(key),
      mallBestellingen: mallBestellingenVan ? mallBestellingenVan(key) : [],
      // wat u op rekening van een bedrijf kocht (kern/aankoop); de factuur zelf is van dat bedrijf
      zakelijkeAankopen: zakelijkeAankopenVan ? zakelijkeAankopenVan(key) : [],
      guestChats: chats,
      likedPosts: likes,
      notifications: db.data.notifications[key] || [],
      // wat RTG na een melding over u besloot, met uw bezwaar (kern/moderatie-maatregel.js)
      maatregelen: maatregelenVan ? maatregelenVan(key) : [],
      postVanZaken: postVanZaken(sessie),
      eigenAantekeningen: eigenAantekeningen(key),
      prijsmeldingen: prijsmeldingen ? prijsmeldingen.lijst({ key }) : [],
      // het gezin aan dit account (foundation/gezinseigenaar.js): profielen en codenamen
      foundationGezin: eigenGezin && (eigenGezin.gezin || eigenGezin.eigenIngang) ? eigenGezin : null,
      // vrijwilligerswerk en giften bij de RTFoundation (kern/rtfos/vergeet.js)
      foundation: foundationVan ? foundationVan(key, codenaamVan(sessie)) : null,
      /* Uw boardroom hoort in dit dossier. Die knoppen bepalen of uw locatie
         gedeeld wordt, of uw paspoort opvraagbaar is en of u vindbaar bent:
         dat is niet zomaar een voorkeur, dat is de instelling waarmee u uw
         eigen gegevensdeling regelt. Het journaal erbij, want anders zou een
         export wel de huidige stand tonen maar niet wie hem heeft gezet -- en
         bij een kind is dat een ouder. */
      boardroom: typeof lidBoard === 'function' ? lidBoard(key) : null,
      boardroomLogboek: typeof lidBoardLog === 'function' ? lidBoardLog(key, 200) : [],
      /* De ketenstand van dat journaal gaat mee in de export. Een spoor dat in
         een AVG-inzage terechtkomt zonder de mogelijkheid om na te rekenen of
         er aan gesleuteld is, vraagt van de betrokkene dat hij ons gelooft. */
      boardroomLogboekKeten: typeof lidBoardLogKeten === 'function' ? lidBoardLogKeten(key) : null,
      /* WAT ER ONDER UW SLEUTEL IS GEDAAN. Het handelingsspoor legt elke
         geslaagde schrijfactie vast; hier krijgt de betrokkene de regels die
         onder ZIJN sleutel staan, en niet die van een ander. Het spoor
         bewaart de body niet, en de afdruk ervan blijft binnen (beeld) -- dus
         dit zegt WAT er is gedaan en niet wat erin stond. */
      handelingen: typeof handelingsspoor === 'object' && handelingsspoor
        ? handelingsspoor.beeld({ over: key, max: 500 }) : null,
      /* Wie er in uw identiteitsdossier heeft gekeken, en waarom -- MET de
         bewaartermijn erbij (besluit 6). Een AVG-export is precies de plek
         waar een kale lijst als "dit is alles" leest terwijl het "dit is
         alles binnen de termijn" is, en dat verschil moet de betrokkene zelf
         kunnen zien in plaats van te moeten vermoeden. */
      inzageInUwDossier: sessie.account
        ? inzagelog.voorBetrokkene(sessie.account.id)
        : { regels: [], bewaardagen: inzagelog.BEWAARDAGEN, belofte: null, volledig: true, tekort: null }
    };
  }

  return { uitvoerVan };
};
