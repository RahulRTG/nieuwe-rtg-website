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

   De bezem in test/vergeten.test.js veegt na afloop door de HELE database en
   rekent af wat er nog van het lid in staat; die bewaakt dat deze lijst
   compleet blijft. */
'use strict';
const crypto = require('crypto');
const { vingerafdruk: pinVingerafdruk } = require('../sociaal/pin-tombstone');
const klok = require('../../lib/klok');
const { agendaLidSleutel } = require('../agenda');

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
  'reisInstemmingen'     // uw instemming op een voorstel
];

module.exports = ({ db, lidBoardLogWis }) => {

  /* `noteerPostBeelden` en `teWissen` komen van ./bytes.js mee: de beelden van
     een post moeten genoteerd zijn VOORDAT de post uit de lijst valt, anders
     zijn ze daarna niet meer terug te vinden en blijven ze als wees op schijf
     staan. Verzamelen voor het weggooien, want daarna is de link weg. */
  function wisEigen(key, noteerPostBeelden, teWissen, codenaam) {
    // cv en live-locatie weg, gastchats weg, likes weg
    delete db.data.cvs[key];
    delete db.data.live[key];
    for (const k of Object.keys(db.data.guestChats || {})) {
      if (k.split('|')[1] === key) delete db.data.guestChats[k];
    }
    for (const p of db.data.posts) if (p.likedBy) delete p.likedBy[key];
    if (Array.isArray(db.data.posts)) {
      noteerPostBeelden(key, teWissen);
      db.data.posts = db.data.posts.filter(p => p.authorKey !== key);
    }
    // meldingen weg (bij demo-profielen is dit de gedeelde demo-bel)
    if (db.data.notifications[key]) db.data.notifications[key] = [];
    for (const tak of EIGEN_TAKKEN) { if (db.data[tak]) delete db.data[tak][key]; }
    /* HET VONK-PROFIEL, met zijn vak van 5 km (NAVIGATIE.md N21). Geen tak op de
       sleutel maar een laag dieper (db.data.vonk.profielen), dus de lijst
       hierboven raakte hem niet en bleef de plek van een vergeten lid staan. */
    if (db.data.vonk && db.data.vonk.profielen) delete db.data.vonk.profielen[key];
    /* HET INTAKEPROFIEL, ook een laag dieper. Wie een vlucht bestelt, legt hier zijn
       paspoort neer: nummer, nationaliteit en geboortedatum. Wat iemand TEKENDE
       blijft staan: dat is het bewijs onder een overeenkomst en een
       betaalmachtiging, en of dat weg mag vraagt een besluit met een termijn. */
    const intake = (db.data.onboarding || {}).profielen || {}, p = intake[key];
    if (p && Object.keys(p.ondertekend || {}).length) { p.velden = {}; delete p.paspoort; } else delete intake[key];
    /* DE EIGEN AGENDA, onder 'lid:<sleutel>'. Een visumtaak erin draagt het nummer
       van de boeking (kern/visumtaak.js) en zou haar weer aan het lid knopen. */
    if (db.data.agendas) delete db.data.agendas[agendaLidSleutel(key)];
    /* DE IDEMPOTENTIESLEUTELS VAN BETALEN. betaalIdem is geen tak op de sleutel
       van het lid maar een ring van antwoorden op een idem-sleutel, en in zo'n
       bewaard antwoord staat de codenaam. Een `delete tak[key]` raakt hem dus
       niet, en na wissing bleef de codenaam daar staan. Het is puur techniek --
       een herhaalde betaalopdracht mag niet dubbel landen -- met geen andere
       grond dan dat, dus hij hoort mee te gaan. (De boekhouding zelf, paySaldi
       en payBoekingen, blijft: dat is het grootboek van RTG Pay met een eigen
       bewaarplicht. Zie test/vergeten.test.js voor waar die grens ligt.) */
    const ring = db.data.betaalIdem;
    if (ring && typeof ring === 'object') {
      for (const k of Object.keys(ring)) {
        if (k === '_keys') continue;
        const inhoud = JSON.stringify(ring[k] == null ? null : ring[k]);
        if (inhoud.includes(key) || (codenaam && inhoud.includes(codenaam))) delete ring[k];
      }
      if (Array.isArray(ring._keys)) ring._keys = ring._keys.filter(k => k in ring);
    }
    /* DE RING VAN RTG PAY, en alleen de eigen OPLADINGEN: daar staat de codenaam in
       de sleutel met de herhaalsleutel van het lid erachter, bij een kaartje uit
       een hele reis dus het id van die reis. De rest blijft. Een terugbetaling
       staat ook op zijn codenaam, maar die herhaalt de ZAAK, en zonder haar
       sleutel landt dat geld dubbel. */
    const laad = codenaam ? 'oplaad:' + codenaam + ':' : null;
    for (const r of laad ? [db.data.payIdem, db.data.payIdemAfdruk] : []) {
      if (!r || typeof r !== 'object') continue;
      for (const k of Object.keys(r)) if (k.startsWith(laad)) delete r[k];
      if (Array.isArray(r._keys)) r._keys = r._keys.filter(k => k in r);
    }
    /* DE BETAALWAARHEID (MONEY-012) houdt, net als paySaldi en payBoekingen,
       zijn CODENAAM: het is het bewijs dat er geld binnenkwam, met dezelfde
       bewaarplicht. De SLEUTEL gaat eruit (eigenaar en context); een betaling
       die nog openstond wikkelt dan niet meer af en escaleert naar een mens. */
    const bw = db.data.betaalWaarheid;
    if (bw && typeof bw === 'object') {
      for (const r of Object.values(bw)) {
        if (!r) continue;
        // exact en niet op een deel: user-7 is niet user-70
        const [soort, ...rest] = String(r.actor || '').split(':');
        const eigen = rest.join(':') === key, c = r.context;
        if (eigen) r.actor = soort + ':vergeten';
        if (c && (eigen || c.key === key)) { delete c.key; delete c.userId; }
      }
    }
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

  return { wisEigen, EIGEN_TAKKEN };
};
