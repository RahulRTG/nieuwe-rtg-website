/* DE WOORDENLIJSTEN VAN DE ACTION-BOUND BEVESTIGING -- welke handelingen vragen
   dat de passkey opnieuw wordt getoond, en in welke poort horen ze.

   WAAROM DIT EEN EIGEN BESTAND IS. De PIN-lijst stond op twee plekken:
   ./webauthn-actie.js kende hem als ACTIES en ../routes/social/pin.js schreef
   hem nog een keer op als PIN_ACTIES. Dezelfde waarheid op twee plekken is
   LAT.md regel 4, en bij juist DEZE lijst is de fout stil: een handeling die
   maar in een van de twee staat, wordt door de ene helft bewaakt en door de
   andere doorgelaten -- en dan staat er op het scherm dat er bevestigd moet
   worden terwijl de route het niet eist, of andersom.

   TWEE LIJSTEN, GEEN OVERLAP, EN DAT IS DE GRENS ZELF. De poorten delen een
   implementatie en een challenge-opslag, maar niet hun woordenlijst: elke poort
   keurt een actienaam af die niet in ZIJN lijst staat (`actieSchoon`). Daardoor
   is een ceremonie die voor een PIN-handeling is uitgegeven niet in te wisselen
   voor een zware handeling, ook al liggen beide in dezelfde opslag. De
   disjunctie is dus geen nette naamgeving maar de scheiding waar de
   veiligheid op rust; test/eigenaarbevestiging.test.js speelt dat na.

   WAAROM DE ZWARE LIJST KORT IS. Dit is niet "alles wat de eigenaar kan" -- de
   technische pagina en de boardroom tellen samen tientallen routes, en die elke
   keer een vinger laten vragen leert een mens alleen maar wegklikken
   (GRAMMATICA.md: twintig "weet u het zeker?"-vragen leren mensen op ja
   drukken). Hier staat alleen wat een gestolen open sessie NOOIT zelfstandig
   mag doen. Elke naam hieronder is nagelopen tegen een route die echt bestaat;
   een naam zonder route is een belofte zonder handhaver.

   `passkey-weg` staat er bewust bij en geldt voor IEDEREEN met een passkey, niet
   alleen voor de eigenaar. Zonder die regel is de hele lijst leeg te maken: wie
   een open sessie steelt haalt eerst de passkeys weg, en daarna zegt `nodig()`
   keurig dat er niets te bevestigen valt. Een ratel die je van bovenaf kunt
   openzetten is geen ratel. */
'use strict';

/* De drie PIN-handelingen. Ongewijzigd overgenomen uit ./webauthn-actie.js en
   ../routes/social/pin.js; dit is de plek waar ze nu nog staan. */
const PIN_ACTIES = Object.freeze([
  'rtg-pin-vernieuw',
  'rtg-pin-noodslot-uit',
  'rtg-pin-vast-aan'
]);

/* De zware handelingen, met per stuk de route die hem afdwingt. Wie hier iets
   toevoegt zonder die route te bedraden, zet een woord in een lijst en verder
   niets -- test/eigenaarbevestiging.test.js zakt daarop. */
const ZWARE_ACTIES = Object.freeze([
  'eigenaar-overdracht',        // POST /api/techniek/eigenaar
  'eigenaar-techniektoegang',   // POST /api/techniek/toegang
  'eigenaar-boardroomtoegang',  // POST /api/office/boardroom/toegang/geef
  'eigenaar-boardroomtoegang-weg', // POST /api/office/boardroom/toegang/weg
  'eigenaar-baliezetel',        // POST /api/office/balie/zetel  (geven en intrekken)
  'eigenaar-bewaarveeg',        // POST /api/techniek/bewaren/veeg  (alleen bevestig:'WIS')
  'eigenaar-noodrem-uit',       // POST /api/techniek/beveiliging/auto  (alleen bij UIT)
  'eigenaar-terugstorting',     // POST /api/office/bank/terugstorting
  'eigenaar-cadeaubon',         // POST /api/office/cadeaubon/stand  (de e-geldpositie, C14)
  'eigenaar-leidingtoets',      // POST /api/office/rtmail/leiding/toets  (juridische toets op sollicitatiepost, 584A)
  'eigenaar-leidinghold',       // POST /api/office/rtmail/leiding/hold  (een juridische hold beoordelen, 584A)
  'eigenaar-herstel-in',        // POST /api/techniek/herstel/inrichten
  'eigenaar-herstel-af',        // POST /api/techniek/herstel/afbreken
  'eigenaar-ssogeheim',         // POST /api/techniek/sso/geheim en /api/techniek/sso met clientSecret (B22, zonder terugval)
  'eigenaar-kantooruitnodiging', // POST /api/office/kantoor/uitnodiging
  'eigenaar-doossleutel',       // POST /api/office/doos/sleutel
  'eigenaar-doossleutel-weg', 'eigenaar-doossleutel-gedeeld', 'eigenaar-beleidsmotor-afdwingen', 'eigenaar-entiteitrekening',   // POST /api/office/doos/sleutel/weg
  'eigenaar-werkbankpad',       // POST /api/office/werkos/bankpad/zet
  'bank.incasso',               // POST /api/office/bank/incasso  (de geldketen, MACHINE.md par. 5a)
  'bank.bevestig',              // POST /api/office/bank/handtekening/bevestig  (tweede handtekening onder geld)
  'bank.afstemming',            // POST /api/office/bank/opdrachten/afstemming  (een onbekende uitbetaling afstemmen; kan geld terugboeken)
  'bank.incasso.risico',        // POST /api/office/bank/incasso/risico  (risicogoedkeuring boven de omkeerbaarheidsgrens, besluit 2C)
  'reisbureau.teruggave',       // POST /api/office/reisbureau/teruggave  (een betaalde reis terugbetalen)
  'asset.terugkoop',            // POST /api/office/asset/terugkoop  (een Asset-ticket terugkopen)
  'asset.terugkoop.risico',     // POST /api/office/asset/terugkoop/risico
  'asset.fees',                 // POST /api/office/asset/fees  (de jaarlijkse servicekosten bij leden innen)
  'pay.factuurcorrectie',       // POST /api/office/pay/factuurcorrectie  (een betaalde factuur terugbetalen)
  'connection.table.manage',    // POST /api/office/rendezvous/tafel/*
  'connection.safety.report.read', // GET /api/vonk/meldingen en /api/member/rendezvous/meldingen
  'kantoor-binnen',             // POST /api/account/start  (rol kantoor, in productie; kern/kantoor/productiedeur.js)
  'gezin-passkey-koppel',       // POST /api/rtf/gezin/passkey  (B19: eigen passkey aan het eigen gezinsprofiel)
  'gezin-sessie-verleng',       // POST /api/foundation/gezin/sessie/verleng  (B19: zeven dagen erbij, foundation/gezinsdeur.js)
  'kantoor-koppel',             // POST /api/account/koppel  (kantooruitnodiging, in productie; B24)
  'connect.afrekening',         // POST /api/office/connect/afrekening  (geld naar een verbonden account, zonder terugval)
  'eigenaar-vrijgave',        // POST /api/office/vrijgave/stand (aanzetten) en /api/office/vrijgave/besluit (vastleggen), zonder terugval
  'passkey-weg',                // POST /api/webauthn/weg
  'passkey-nieuw',              // POST /api/webauthn/registreer/opties  (P1-2: een TWEEDE passkey vraagt een vinger op de eerste)
  'toestel-binden'              // POST /api/mijn/toestel/bind  (P1-1: herbevestiging buiten het verse venster, naast het wachtwoord)
]);

module.exports = { PIN_ACTIES, ZWARE_ACTIES };
