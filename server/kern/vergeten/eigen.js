/* Vergeten, deelbestand "eigen": DE EERSTE SOORT uit de kop van ../vergeten.js.
   Alles wat ALLEEN over dit lid gaat -- zijn voorkeuren, zijn spullen, zijn
   geheugen, zijn eigen Salon-posts. Dat gaat weg, zonder afweging.

   De andere drie soorten hadden al hun eigen bestand (./anoniem.js voor het
   spoor in andermans werk, ./bytes.js voor wat buiten de database ligt, en
   server/bewaartermijnen.js voor wat met grond blijft staan); deze stond als
   enige nog los in de functie. Hij komt hier niet om de regels te verplaatsen
   maar omdat de LIJST het onderwerp is: elke naam erin is een tak die met dit
   lid meegaat, en dat is precies het soort opsomming dat moet kunnen groeien
   zonder dat het bestand eromheen onleesbaar wordt.

   DE EIGEN SALON-POSTS GAAN WEG, en dat is de schoonste lezing van art. 17: het
   is de inhoud van dit lid en dit lid vraagt vergetelheid. De reacties van
   anderen eronder verdwijnen mee -- dat is de prijs, en die is bewust betaald:
   een post laten staan met "(verwijderd)" erboven bewaart nog steeds wat iemand
   schreef toen hij nog niet weg wilde.

   Wat van hem is maar niet simpel op zijn sleutel ligt, vraagt ./eigenladen.js aan het
   domein. De techniek van het betalen staat in ./betaalsporen.js, en waarmee hij inlogde en
   bereikbaar was in ./inloggen.js.

   De bezem in test/vergeten.test.js veegt na afloop door de HELE database en
   rekent af wat er nog van het lid in staat. Hij ziet alleen waar zijn proeflid
   kwam; test/vergeten-eigen.test.js zoekt daarom ook in de broncode. */
'use strict';
const crypto = require('crypto');
const { vingerafdruk: pinVingerafdruk } = require('../sociaal/pin-tombstone');
const klok = require('../../lib/klok');

/* Elke naam hier is een tak die ALLEEN over dit lid gaat. Als lijst en niet als
   losse regels: zo is in een oogopslag te zien wat er meegaat, en is er een
   plek om er een bij te zetten. */
const EIGEN_TAKKEN = [
  'fluister',           // wat Rahul van u weet: weetjes, gesprek, gebruik
  'rahulRespect',       // de teller van de pestgrens
  'favorieten',         // uw adressen
  'zorgProfielen',      // allergieen en dieet: bijzondere persoonsgegevens
  'memberTaal',         // uw taalkeuze
  'reispolis',          // uw gekoppelde reisverzekering en wat u voorlegde
  'wallet',             // uw passen, tickets en sleutels
  'punten',             // uw spaarsaldo (zonder account niet meer te besteden)
  'appInstallaties', 'reisInstallaties', 'rijksInstallaties',  // wat u installeerde
  'clipsVolg',          // wie u volgt
  'lifestyle',          // uw rechterhand-voorkeuren
  'ontmoetVoorkeur', 'ontmoetPosities',   // Salon-ontmoetingen en uw positie daarin
  'accountRollen',      // uw koppelingen aan werkplekken
  'ledenBoard',         // uw eigen boardroom: wat u wel en niet deelt
  'contactPins',        // uw contactpin: het adres waarmee anderen u toevoegden
  'contactPinSecurity', // uw noodslot en eigen PIN-veiligheidsjournaal
  'reisOpgaven',         // wat u voor een gezamenlijke reis opgaf: plafond, data, voorkeuren
  'reisOpties',          // de opties die u voor uw reis klaarzette
  'reisVoorleggingen',   // de voorstellen die u voorlegde
  'reisInstemmingen',    // uw instemming op een voorstel
  'medicatie', 'gemoed', 'noodkaarten',           // medicijnschema, stemming en noodkaart
  'voeding', 'training', 'dagmetingen',           // maaltijden, oefenschema, metingen
  'mallLijsten', 'woningOnderhoud', 'homekit',    // boodschappen, klussen, uw scenes thuis
  'gastVoorkeuren',      // wat een zaak vooraf over u mocht weten, met hulp en allergie
  'mediaSmaak', 'mediaBieb', 'mediaMeldingen',    // wat u keek, bewaarde en wilde horen
  'eigenNamen',          // hoe u anderen noemt
  'ovRegie',             // uw keuzes voor het openbaar vervoer
  'socialebeleid', 'socialeacties',               // uw grenzen voor contact, en wat Rahul daarmee deed
  'levensbeleid',        // wat u nooit met uw kring deelt
  'magnaatLeven',        // uw stand in Magnaat
  'algPin', 'vakschema', 'meldingVoorkeur',       // uw pincode, werkschema en meldingen
  'accountWelzijn',      // hoe vaak u een werkdag begon
  'commerceManden',      // uw winkelmand
  'commercieel',         // waar u reclame voor toestond, met de geschiedenis
  'navKaarten'           // welke landkaarten u bewaarde
];

/* En deze liggen op 'lid:' + de sleutel. */
const LID_TAKKEN = [
  'boeken', 'galerij',   // uw leesplank en uw beelden
  'leerstofSessies', 'examenSessies', 'examenHistorie', 'onderwijs', 'bijles',   // wat u leerde, en vroeg
  'aiBudget',            // wat uw vragen aan Rahul deze maand kostten
  'klok'                 // uw wekkers, die anders bleven aflopen; onder een zaakcode staan hier gewerkte uren
];

module.exports = ({ db, lidBoardLogWis, kern }) => {
  const wisBetaalsporen = require('./betaalsporen')({ db });
  const wisInloggen = require('./inloggen')({ db });
  const { wisEigenLaden, EIGEN_LADEN } = require('./eigenladen')(kern || { db });

  /* `noteerPostBeelden` en `teWissen` komen van ./bytes.js mee: de beelden van
     een post moeten genoteerd zijn VOORDAT de post uit de lijst valt, anders
     zijn ze daarna niet meer terug te vinden en blijven ze als wees op schijf
     staan. Verzamelen voor het weggooien, want daarna is de link weg. */
  function wisEigen(key, noteerPostBeelden, teWissen, codenaam) {
    // eerst de domeinen: ontbreekt er een, dan is hier nog niets gewist
    wisEigenLaden(key, codenaam, teWissen);
    // cv en live-locatie weg, gastchats weg, likes weg
    delete db.data.cvs[key];
    delete db.data.live[key];
    for (const k of Object.keys(db.data.guestChats || {})) {
      if (k.split('|')[1] === key) delete db.data.guestChats[k];
    }
    if (Array.isArray(db.data.posts)) {
      for (const p of db.data.posts) if (p && p.likedBy) delete p.likedBy[key];
      noteerPostBeelden(key, teWissen);
      db.data.posts = db.data.posts.filter(p => !p || p.authorKey !== key);
    }
    /* Zijn meldingen, met de lade erbij: een lege lade op zijn sleutel is nog een spoor
       van hem. Een demo-profiel deelt zijn bel met iedereen; die wordt alleen leeg. */
    if (/^user-\d+$/.test(key)) delete db.data.notifications[key];
    else if (db.data.notifications[key]) db.data.notifications[key] = [];
    for (const tak of EIGEN_TAKKEN) { if (db.data[tak]) delete db.data[tak][key]; }
    for (const tak of LID_TAKKEN) { if (db.data[tak]) delete db.data[tak]['lid:' + key]; }
    if (db.data.rtfAppInstallaties) delete db.data.rtfAppInstallaties['mall:' + key]; // wat hij uit de RTF-bibliotheek in de Mall haalde
    /* HET VONK-PROFIEL, met zijn vak van 5 km (NAVIGATIE.md N21). Geen tak op de
       sleutel maar een laag dieper (db.data.vonk.profielen), dus de lijst
       hierboven raakte hem niet en bleef de plek van een vergeten lid staan. */
    if (db.data.vonk && db.data.vonk.profielen) delete db.data.vonk.profielen[key];
    /* Net zo'n laag dieper: zijn stemming van de dag, en zijn geldregels, potten en geldgrens.
       Die laatste liggen op de CODENAAM: wie de naam later krijgt, zou zijn grens erven en
       daarop geweigerd worden. Het geld zelf staat er niet in, dat is van RTG Pay. */
    if (db.data.wauw && db.data.wauw.stemmingen) delete db.data.wauw.stemmingen[key];
    if (codenaam && db.data.geldbeleid && db.data.geldbeleid.perLid) delete db.data.geldbeleid.perLid[codenaam];
    wisBetaalsporen(key, codenaam);
    wisInloggen(key);
    /* En het journaal van de eigen boardroom. Dat staat apart omdat het geen tak
       op de sleutel is maar een eigen lijst; het hoort er wel bij, want het legt
       vast WIE welke knop zette -- bij een kind is dat een ouder. Blijft het
       staan na "verwijder mijn gegevens", dan houden we een spoor van iemand die
       er niet meer is. */
    if (typeof lidBoardLogWis === 'function') lidBoardLogWis(key);

    /* DE OV-RITTEN: een lijst met `key` per rit en geen tak op de sleutel, dus
       EIGEN_TAKKEN raakt ze niet. Het ritoverzicht (halte naar halte) blijft
       normaal een jaar; op verzoek gaat het eerder weg (NAVIGATIE.md N17). Het
       geld zelf blijft in payBoekingen, met zijn eigen bewaarplicht. */
    if (Array.isArray(db.data.ovRitten)) db.data.ovRitten = db.data.ovRitten.filter(r => !r || r.key !== key);

    /* DE VAKBEWIJZEN, en die stonden hier niet -- met een reden die het waard is
       op te schrijven, want hij geldt voor alles wat er nog bij komt.

       Zij zijn geen tak op de sleutel maar een LIJST met een eigen sleutelvorm:
       `lid:<accountId>` in plaats van `user-<accountId>`. Daardoor zag de bezem
       van test/vergeten.test.js ze niet: die zoekt op de sleutel, de codenaam en
       de naam, en `lid:5` bevat `user-5` niet. Het stuk zelf (het nummer) gaat
       wel mee, want dat woont in het ledendossier en dat verdwijnt met het
       account -- maar de RIJ bleef staan: "dit account had een VOG, gezien en
       afgetekend op die datum", bij een account dat niet meer bestaat.

       Wie hier een lade bijzet met een eigen sleutelvorm, moet dus ook nagaan of
       de bezem hem kan zien. */
    const m = /^user-(\d+)$/.exec(String(key || ''));
    if (m && Array.isArray(db.data.vakbewijzen)) {
      const mijn = 'lid:' + Number(m[1]);
      db.data.vakbewijzen = db.data.vakbewijzen.filter(v => v && v.sleutel !== mijn);
    }
    /* EN DE SLEUTELWOORDEN, met hetzelfde gat: die staan op het kale account-id.
       Wat er ligt is gezegeld, maar het blijven afdrukken van woorden uit het
       hoofd van iemand die hier niet meer is. */
    if (m && db.data.sleutelwoorden) delete db.data.sleutelwoorden[m[1]];
  }

  return { wisEigen, EIGEN_TAKKEN, LID_TAKKEN, EIGEN_LADEN };
};
