/* Kern-module "vergeten": het recht op vergetelheid (AVG art. 17), op een plek.

   Dit stond eerst in de route, maar het is geen route-werk: het is BELEID. Welke
   takken meegaan, wat er wordt geanonimiseerd in plaats van gewist, en wat er
   met een reden mag blijven staan -- dat hoort als een leesbaar geheel bij
   elkaar, niet verspreid tussen het afhandelen van een verzoek.

   De soorten, elk in een eigen deelbestand onder ./vergeten/:

   1. WEG (eigen.js). Alles wat alleen over dit lid gaat: zijn voorkeuren,
      zijn spullen, zijn geheugen, zijn eigen Salon-posts.
   2. DE PERSOON ERUIT, DE REST BLIJFT (anoniem.js). Waar zijn spoor in het
      werk van een ander zit: een reactie in andermans draad, een DM die de
      helft van iemands gesprek is, de bel van een zaak, een cadeaukaart.
   3. BLIJFT, MET GROND. De fiscale administratie en het inzagejournaal, met
      termijn en al in server/bewaartermijnen.js.
   4. DE BYTES BUITEN DE DATABASE (bytes.js). Foto's, snaps, verhalen,
      site-beelden en kluisbestanden liggen als losse versleutelde bestanden
      op schijf; een weggehaald pad met een blijvend bestand is een wees die
      wij nog kunnen openen.
   5. DE POSITIE IN EEN DOMEIN MET EEN EIGEN DEUR (positie.js). Een rit, een
      SOS, een bezorgpunt: het domein wist, deze route vraagt het.
   6. WAT ZAKEN VAN DIT LID HEBBEN (zaken, zaakboeken, bestellingen). Zijn aanmelding
      voor hun post, zijn vraag in de Mall, zijn beoordeling, zijn offerte: het
      domein beslist wat van hem is en wat van de zaak.
   En als laatste het account zelf, met de identiteitsmap (account.js).

   test/vergeten.test.js en test/vergeten-gezelschap.test.js vegen na afloop door
   de HELE database en rekenen af wat er nog van het lid in staat -- voor elke
   pas apart, want een Lifestyle-lid heeft takken die een RTG-lid niet heeft. */
module.exports = function maakVergeten(kern, aanvraagPrivacy = {}) {
  const { db, save, bijeen, accounts, sessions, forgetSession,
    broadcastSync, gidsWeg, liveCodename, media, bestanden } = kern;
  const { rest, oudeTransacties, ...redactie } = aanvraagPrivacy;
  /* Het lidboard staat onder een eigen naam op de kern; alleen het wissen van
     het logboek is hier nodig. */
  const { lidBoardLogWis } = kern.lidboard || {};
  /* De bytes werken met een Set die hieronder wordt gevuld en aan het eind geleegd
     (./vergeten/rest.js): verzamelen VOOR het weggooien, want daarna is de link weg. */
  const bytes = require('./vergeten/bytes')({ db, media, bestanden });
  // het account en de identiteitsmap (paspoortscans en selfies)
  const account = require('./vergeten/account')({ kern, accounts });
  // de sporen naast het lid: sessiecontext, DemocratieOS en de open sessies
  const sporen = require('./vergeten/sporen')({ kern, sessions, forgetSession });
  // de positie van dit lid in de domeinen met een eigen deur
  const positie = require('./vergeten/positie')(kern, redactie);
  const anoniem = require('./vergeten/anoniem')({ db, accounts, spelVergeet: kern.spelVergeet, ...redactie });
  const { wisGesprekkenVan: wisGesprekken, wisSollicitatiechats } = require('./vergeten/gesprekken');
  const eigen = require('./vergeten/eigen')({ db, lidBoardLogWis, kern });
  const { wisBijZaken } = require('./vergeten/zaken')({ db, save });
  const { wisZaakboeken } = require('./vergeten/zaakboeken')(kern);
  const { wisBestellingen, vraagOpnieuw } = require('./vergeten/bestellingen')(kern);
  const aanwezigheid = require('./aanwezigheid');
  const pasgeschiedenis = require('./pasgeschiedenis');

  /* Wist dit lid definitief. Async omdat de mediastore ook een objectopslag op
     afstand kan zijn (S3); de aanroeper wacht erop voordat hij antwoordt --
     anders meldt het scherm "verwijderd" terwijl de foto's nog gaan. */
  async function wisLid(sessie) {
    // Een onleesbaar ontvangstboek mag niet pas na de eerste wissing weigeren.
    anoniem.controleerRedactie();
    const key = sessie.key;
    /* DE CODENAAM WORDT HIER GEPAKT, VOOR DE EERSTE VEEG. In de idempotentiering
       van betalen staat niet de sleutel maar de CODENAAM, en zodra de ledengids
       weg is (gidsWeg, verderop) is hij nergens meer op te halen. liveCodename
       neemt een SESSIE en geen sleutel -- dat is de tweede lijn onder
       sessie.codename, voor een sessie die hem niet zelf draagt. */
    let codenaam = sessie.codename || null;
    if (!codenaam && typeof liveCodename === 'function') {
      try { codenaam = liveCodename(sessie) || null; } catch (e) { codenaam = null; }
    }
    // lezen voor de eerste veeg: hapert het grootboek, dan is er nog niets gewist
    const lopend = [], oud = await oudeTransacties(key);
    rest.begin(key, codenaam);
    /* EERST DE POSITIES (./vergeten/positie.js): die vragen een domein om te
       wissen, en ontbreekt er een, dan faalt dit vóór de rest van de wissing.
       Wachten hoort erbij: op PostgreSQL wist de luchthaven in een eigen
       transactie, en mislukt die, dan bestaat het account nog en kan het lid het
       opnieuw vragen. */
    await Promise.all(Object.values(positie.wisPosities(key, codenaam, lopend)));
    /* Vroeg RTG een andere tafel of kamer aan omdat zijn reis verschoof, en wacht die nog op
       een ja, dan gaat die aanvraag eraf: voor wie er niet meer is zoekt RTG niet door. */
    if (aanvraagPrivacy.herstelStop) aanvraagPrivacy.herstelStop(key);
    wisZaakboeken(key, codenaam, lopend); // met dezelfde eis (./vergeten/zaakboeken.js)
    /* Zijn bestellingen, tafels en kamers. De zaak hoort waar zij allergieën opnieuw moet vragen;
       wat in het grootboek en het archief staat volgt na het vastleggen. */
    const vragen = wisBestellingen(key, codenaam, { oud, lopend });
    const teWissen = new Set([{ soort: 'transacties', wat: key }]);
    /* DE EERSTE SOORT: alles wat alleen over dit lid gaat -- zijn voorkeuren,
       zijn spullen, zijn geheugen, zijn eigen Salon-posts. De lijst met takken
       staat in ./vergeten/eigen.js; daar is de LIJST het onderwerp, en hier zou
       hij het bestand overheersen. */
    eigen.wisEigen(key, bytes.noteerPostBeelden, teWissen, codenaam);
    /* De twee bronnen onder de bedrijfsmaten (AUTONOMIE.md): de bezoekdag gaat
       weg, de pasovergangen verliezen hun codenaam. Waarom die twee verschillen
       staat bij `vergeet` in elk van beide. */
    if (codenaam) { aanwezigheid.vergeet(codenaam); pasgeschiedenis.vergeet(codenaam); }
    // de maandgift stopt en de naam op de rekening gaat eruit (rtfos/gift-maand.js)
    if (codenaam) kern.maandgiftVergeet(codenaam);
    wisBijZaken(key, codenaam); // aanmeldingen en marketingbalie (./vergeten/zaken.js)
    /* De gesprekken van de communicatiekern. De regel staat apart omdat hij
       binnen deze functie niet los te toetsen was; de kop van ./vergeten/
       gesprekken.js zegt welke lezing van art. 17 hij volgt. */
    wisGesprekken(db, key, codenaam);
    /* En de schakel van een sollicitatie: het record dat zegt wie er
       solliciteerde. Zie de opmerking bij wisSollicitatiechats(). */
    wisSollicitatiechats(db, key);
    /* En dan de tweede soort: het spoor van dit lid in het werk van een ANDER.
       De persoon gaat eruit en de rest blijft; het oordeel per geval staat in
       ./vergeten/anoniem.js. */
    const cn = (function () { try { return liveCodename && liveCodename(sessie); } catch (e) { return null; } })();
    anoniem.anonimiseer(key, cn, sessie);
    vraagOpnieuw(vragen); // na het schoonmaken van de bel
    /* De snaps en verhalen, de eigen sites, en de kluis. Alle drie dragen bytes
       buiten db.data; het waarom staat bij elk van hen in ./vergeten/bytes.js. */
    bytes.wisSnapsEnVerhalen(key, teWissen);
    bytes.wisSites(key, teWissen);
    bytes.wisKluis(key, teWissen);
    /* Uit de ledengids. Dit is de laatste plek waar de sleutel aan de codenaam
       vastzit; bleef hij staan, dan was het lid na "verwijderen" nog gewoon op
       codenaam te vinden en te bellen -- en dan is verwijderd een halve
       waarheid. test/vergeten.test.js veegt na afloop door de hele database om
       te controleren dat er geen enkele tak meer overblijft. */
    if (typeof gidsWeg === 'function') gidsWeg(key, teWissen);
    /* Het account zelf, met het gezin eraan en de HELE identiteitsmap erbij
       (paspoortscans en selfies): ./vergeten/account.js, met het waarom van de
       volgorde en van het inzagejournaal dat bewust blijft staan. */
    account.wisAccount(sessie, teWissen);
    /* EN HET API-SPOOR. Dat bewaart per schrijfhandeling WIE er handelde (de
       sleutel, nooit een naam); de bezem van test/vergeten.test.js rekent erop
       af als die blijft staan. De regels blijven, de actor wordt "gewist", de
       keten wordt opnieuw gezegeld en een regel zegt dat er is herschreven, met
       de oude kop erin: de persoon verdwijnt zonder dat het spoor een ander
       verleden vertelt. */
    // het externe anker: eerst de herzegeling tekenen (./vergeten-anker.js)
    const reden = 'recht op vergetelheid (AVG art. 17)';
    const herzegeling = require('./vergeten-anker').voor(kern, key, sessie, reden);
    if (kern.apiSpoor && kern.apiSpoor.wisActor) kern.apiSpoor.wisActor(key, reden);
    /* De sporen naast het lid: het sessieregister van Mijn RTG, de weg van een
       inbrengersnummer naar de mens in DemocratieOS, en zijn open sessies
       (./vergeten/sporen.js). */
    await sporen.wisSporen(key);
    /* EEN SUCCESANTWOORD BETEKENT HIER OOK: OP SCHIJF. De gewone save() is
       write-behind: onder de volledige parallelle suite gaf /api/privacy/delete
       al 200 terwijl db.json nog alle persoonsgegevens bevatte, en een herstart
       of backup kan dat in productie net zo goed raken. De duurzame bundel
       dwingt de opslag af voordat wisLid terugkeert: bevestigd is vastgelegd.

       OP POSTGRESQL is dat de commit bij het antwoord. Wat niet terug te draaien
       is (bestanden, ledengids, anker) wacht daarop: botst hij met een ander
       verzoek, dan is er niets weg en kan het lid het gewoon opnieuw vragen. In
       dezelfde commit staat wat er daarna nog weg moet. */
    const opdracht = rest.leg(teWissen);
    await bijeen(() => { save(); }, { duurzaam: true });
    broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
    await require('./vergeten-anker').naar(kern, herzegeling);
    /* En dan pas de bestanden. Een storing daar draait de wissing niet terug; de
       opdracht blijft staan tot het gelukt is (./vergeten/rest.js). */
    await rest.maakAf(opdracht);
  }

  return { wisLid };
};
