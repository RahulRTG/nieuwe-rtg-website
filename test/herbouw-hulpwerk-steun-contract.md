# Steun: backendcontract en open privacygrens

P3 bouwt op `d82fd2601a689d0abdc44e46be7096b7d76a24b8` en neemt alleen de
relevante welzijnshunks over uit
`refs/rtg-overdracht/2026-12-16/schermen`. De schermlaag, gegenereerde registers
en productiepoorten horen niet bij dit pakket.

**P3B sluit de privé-ingangen; Steun is nog niet functioneel vrijgegeven.**
Dit vervolg bouwt op P3-commit `2be7d6ed06bc7a1635b76ee2e9757e7b551b9c3a`.
De bestaande tokenuitgevers bewijzen uitsluitend toegang tot een gekozen
gezinsprofiel. Geen van hen geeft onafhankelijk eigen authenticatiebewijs af.
Daarom weigeren historie, eigen toestemming, bewaren en import nu iedere
huidige gezinssessie met 403, vóór inhoud of gevoelige metadata. Het beperkte
oudertoestemmingsbeheer blijft beschikbaar. Het hieronder beschreven interne
opslaggedrag is geen belofte dat de privé-routes al bruikbaar zijn.

## Eigenaar en gegevens

- `server/kern/welzijn.js` houdt het bestaande dagboek met zes gevoelens.
  Lezen maakt geen welzijnsvak meer aan. De bestaande drie dagboekroutes en
  algemene gezondheidstoestemming houden hun eigen gedrag.
- `server/kern/welzijn-steun.js` beheert de afzonderlijke Steun-opdrachten:
  vijf woorden, maximaal zestig incheckjes, aparte toestemming per profiel.
- `server/kern/welzijn-steun-gezag.js` leest de actuele profiel-, ouder- en
  leeftijdsbron. Geen nieuw account-, rollen- of toestemmingsframework.
- `server/kern/welzijn-steun-opslag.js` bewaakt het versleutelde opslagcontract
  binnen uitsluitend `foundation.gezinnen[code].profielen[id].steun`.
- `server/routes/welzijn.js` verifieert de bestaande gezinssessie opnieuw
  binnen de duurzame foundation-collectietransactie. Een leesverzoek verifieert
  na `db.verversVerzoekCollectie('foundation', {bewaarLezing:true})` op een
  JSON-kopie van uitsluitend dat gezin, zodat codenaam-, leeftijdsgroep- en
  oude-tokenonderhoud van de bestaande verifier de bron niet muteren. De JSON
  is dezelfde gegevensgrens als in de bestaande collectiebewerker; de echte
  `db.data`-proxy ondersteunt geen `structuredClone`.

Een ontbrekend gezin-id, profiel-id, aanmaakmoment of actuele profielrelatie
opent niets. De geboortedatum moet een bestaande kalenderdag en een leeftijd
van 0 t/m 120 opleveren. Onbekende leeftijd geeft geen leesbare historie en
weigert mutaties. Leeftijd komt uit `server/lib/leeftijd.js`, inclusief de
Nederlandse kalenderdag en de bestaande grens voor eigen toestemming.

## Routes

Alle routes zijn POST onder `/api/rtf/welzijn/steun/`, ontvangen `code` en
`token` en antwoorden met `Cache-Control: no-store`. De parser accepteert
alleen de hieronder genoemde opdrachtvelden naast die twee sessievelden.
De zes exacte paden staan bovendien in de centrale
`server/lib/eenmalig-geheim-routes.js`. Daardoor slaan de headerpoort,
dubbeltikcache en bodycache ze over: ook met een expliciete `Idempotency-Key`
bereikt iedere herhaling de actuele sessie-, rol- en toestemmingscontrole.
De domeineigen ontvangstbewijzen hieronder blijven de enige herhaalbeslissing.
Iedere mutatie noemt `doel: "steun-historie-v1"` en een nieuw `verzoekId`
(16-80 letters/cijfers/underscore/koppelteken; een UUID is geldig).
De vier privé-routes hebben eerst de P3B-identiteitsweigering; hun
opdrachtcontract geldt pas achter die poort. Een meegezonden `authenticatie`,
`herkomst`, `zelfstandig` of account-id is nooit authenticatiebewijs.

| Route | Extra invoer | Uitkomst |
| --- | --- | --- |
| `historie` | geen | Alleen eigen regels en eigen revisies, of expliciet onleesbaar/geen toestemming. Geen doelprofielselectie. |
| `toestemming` | `doel`, `aan`, `consentRevisie`, `verzoekId`, `bevestig` | Vanaf 16: eigen doeltoestemming geven of intrekken. |
| `ouderstatus` | `profielId` | Alleen toestemmingsstatus voor een eigen kind onder 16. |
| `oudertoestemming` | dezelfde toestemmingsvelden plus `profielId` | Actuele volwassen ouder/beheerder geeft of trekt toestemming in voor dit ene kind. |
| `bewaar` | `doel`, `revisie`, `verzoekId`, `bevestig: "BEWAAR"`, `woord` | Eén eigen incheck; woorden: moeilijk, zwaar, gaat wel, oké, goed. |
| `import` | `doel`, `revisie`, `verzoekId`, `bevestig: "IMPORT"`, `eigendom: "van-mij"`, `regels` | Eenmalige expliciete selectie oude eigen incheckjes. |

Een nog niet bestaand opslagvak heeft revisie `leeg`. Toestemming geven vraagt
`aan: true` en `bevestig: "TOESTEMMING"`; intrekken vraagt `aan: false` en
`bevestig: "WIS"`. Verouderde revisies of gewijzigd hergebruik van een
verzoeknummer geven 409. Een ongeldige identiteit/rol geeft 403, ongeldige
opdrachtinvoer 400, ontbrekende encryptie of opslagfout 503. Het historieantwoord
kan bij onleesbare opslag HTTP 200 met `leesbaar: false` geven; de client mag dat
nooit als een lege historie of een geslaagde reparatie voorstellen.

## Toestemming en privacy binnen het profielcontract

Algemene gezondheidstoestemming verleent geen Steun-toegang. Voor ieder kind
onder 16 is een eigen toestemmingsbewijs nodig van een actuele volwassen
ouder/beheerder in hetzelfde gezin. Het bewijs bindt zowel gever als kind aan
profiel-id, aanmaakmoment, rol en geboortedatum. Verwijderen, vervangen of
wijzigen van die bron verbreekt de toestemming. Een andere actuele bevoegde
ouder kan vervolgens expliciet toestemming geven of intrekken met de actuele
revisie; een oude herhaling kan dat niet overschrijven.

Vanaf de Nederlandse zestiende verjaardag vervalt oudertoestemming voor lezen
en bewaren, ook zonder wijziging van de geboortedatum in de database. De ouder
kan het kind dan niet meer via deze routes beheren. Er wordt niets automatisch
gewist: eigen expliciete toestemming kan de bestaande historie weer openen.

`ouderstatus` projecteert uitsluitend `ok`, `doel`, `profielId`,
`consentRevisie`, `toestemming` en `beschikbaar`. Het ontsleutelt alleen het
toestemmingsvak: geen woorden, datums, aantallen, activiteit, importstatus of
historierevisie. Bewaren en zelfs beschadiging van de historie veranderen dit
ouderantwoord niet. Gasten hebben geen toegang. Lezen met een doelprofielveld
wordt geweigerd, ook vanuit een ouderprofiel.

Intrekken vervangt alleen het betrokken `p.steun` door een intrekking met
nieuwe revisies en een verzoekafdruk. Ciphertext en historie zijn daar weg;
andere kinderen, het oude gevoelsdagboek en algemene gezondheidsgegevens
blijven behouden. Intrekken blijft mogelijk als de encryptiesleutel tijdelijk
ontbreekt. Dit is geen belofte over historische databaseback-ups of externe
exportbestanden; hun bestaande bewaarbeleid valt buiten deze mutatie.

## Opslag, herhaling en migratie

De bestaande serverkluis versleutelt toestemming en historie apart met haar
`RTGENC2`-formaat en geauthenticeerde context: doel, gezin-id, gezinscode,
profiel-id, profielaanmaakmoment en vaknaam. Plaintext-terugval wordt geweigerd.
Omwisselen tussen personen, gezinnen of vakken kan niet worden ontsleuteld.
Een onbekend/beschadigd formaat wordt niet door lege gegevens vervangen.
De server heeft technisch sleuteltoegang; dit is geen end-to-end-versleuteling.

Inhoud en verzoekbewijzen worden samen gepubliceerd binnen
`bewerkCollectie({ foundation: 'kaart' }, ..., { duurzaam: true })`. De opdracht
herauthenticeert en vergelijkt revisies op de actuele transactiekopie. Een
succesantwoord volgt pas na duurzame bevestiging. Een fout vóór publicatie
wordt teruggedraaid. Als de opslaglaag meldt dat de snapshot al zichtbaar is,
blijft het ontvangstbewijs behouden; dezelfde opdracht kan opnieuw duurzame
bevestiging vragen zonder een tweede incheck te maken.

Bewaren behoudt maximaal zestig regels en zestig schrijf-ontvangstbewijzen.
Een oude herhaling waarvan het bewijs is vervallen krijgt een revisieconflict,
geen tweede invoeging. De actuele toestemming, intrekking en eenmalige import
hebben afzonderlijke herhaalbewijzen. Een oud intrekkingsverzoek kan na een
nieuwe toestemming geen nieuwe historie wissen.

Import leest niet automatisch een toestel of browseropslag. De eigenaar
selecteert en bevestigt 1-60 regels `{d: "YYYY-MM-DD", m: 0..4}`. Ongeldige of
toekomstige datums, extra velden, andere indices en een totaal boven zestig
worden volledig geweigerd. Eén toestemmingstraject houdt één importbewijs;
dezelfde opdracht herhalen bevestigt dezelfde ontvangst. Deze import wordt
niet heropend door alleen opnieuw toestemming te geven terwijl de historie
blijft bestaan. Na expliciet intrekken en wissen kan een nieuw traject beginnen.
De client verwijdert oude toesteldata pas na een bevestigd succes. Er is geen
automatische conversie van oude/plaintext servervakken of onbekende ciphertext.

## Bewijs en grenzen van P3

`test/welzijn-steun.test.js` gebruikt de echte serverkluis, profielverifier,
gezinstokens en duurzame JSON-collectiebewerker. Het mount de echte routes in
een beperkte verzoekharnas en bootst geen HTTP-server, browser of databasecluster
na. De toetsen dekken aparte toestemming, privacyprojectie, actuele identiteit,
ouderwijziging, de zestiende verjaardag, intrekking, migratie, decryptiefouten,
conflicten vóór de transactiemutatie en fouten vóór/na zichtbare opslag.
Na P3B worden positieve privé-opslaggevallen uitsluitend als interne domeintoets
uitgevoerd; er wordt geen gefingeerd positief identiteitsbewijs in een route
geïnjecteerd. De routeproeven meten de harde privéweigering en het bereikbare
oudertoestemmingsbeheer. De echte `gezinseigenaar.js::sessie` wordt bovendien
gebruikt om te bewijzen dat zijn kindtoken geen bewaarde gevoelens ontsluit.
`test/gezinstoken.test.js` bewaakt daarnaast de algemene tokenfuncties,
ondertekende herkomst, legacygedrag en behoud bij rotatie/verlenging.

P3R bouwt op `dcafc8c8438a9183a5d3742609b8b0988bdcb5d9` met afhankelijkheden
P2 `ddae5f15c16ab9ef6f640dd2c1fa990c7e2bcbf7` en P2B
`c082b8d09e97be43bdb34f6dff264752895026a4`. Acht aanvullende regressies
gebruiken de echte `server/db/state.js`-proxy, de echte verzoekcontext en
verzoekbron; alleen het binnenhalen van een nieuwe PostgreSQL-bron wordt in
die beperkte proef vervangen. Ze meten geen draaiende PostgreSQL-server.
De echte headerpoort en dubbeltikcache worden afzonderlijk vóór de routes
gezet. Gelijke headers herhalen geen succes na tokenintrekking, ouderrolverlies
of intrekking van toestemming. Een oude toekenning krijgt dan 409; een
statuslezing toont de nieuwe intrekking zonder gevoelige inhoud. Alle zes
paden passeren ook de bodycache zonder antwoordopslag. Een verversingsfout
geeft 503 en kan opnieuw worden geprobeerd. De privé-ingangen blijven dicht.

Uitvoeren met de gepinde Node 26.15.0:

```sh
node --test --test-reporter=tap --test-concurrency=1 test/gezinstoken.test.js test/welzijn-steun.test.js
```

De centrale integrator moet nog de gezamenlijke kandidaat, HTTP-/schermketen,
SQLite/PostgreSQL-opslag en vrijgavepoorten kwalificeren. Deze beperkte toets
bewijst geen isolatie tegenover alle andere asynchrone foundation-schrijvers.
De relevante oude dagboekfunctie is hier wel gericht beproefd; de bestaande
volledige dagboeksuites zijn binnen P3 niet opnieuw gestart.

De bestaande `gezinseigenaar.js::maak` zet bij een nieuw beheerderprofiel wel
`account.userId`, maar geen `geboren`. P3/P3B weigerden daardoor privétoegang.
P3C bindt voor uitsluitend het eigen volwassen beheerderprofiel de gecontroleerde
accountleeftijd tijdelijk aan de profielbeslissing (hieronder). Een gekeurd
gezin maakt een ontbrekende profielgeboortedatum niet vanzelf bekend.

## P3B: gesloten herkomst zonder automatische opwaardering

`gezinstoken.geef` accepteert alleen de bestaande geldigheidsoptie. Iedere
nieuwe uitgifte krijgt in het bestaande HMAC-gebonden onderwerp
`authenticatie: {versie: 1, soort: "onbekend"}`. Losse issueropties of
cliëntclaims kunnen dit niet veranderen. De bestaande identiteit, geldigheid,
epoch, intrekking en scope blijven onderdeel van dezelfde tokencontrole.

Pas na die volledige controle projecteert `gezinstoken.zoek` de herkomst.
Een geldig v2-token met bekende gesloten markering `gedelegeerd` houdt die;
een oud token, ontbrekende/onbekende markering of zelfs een los ondertekend
`eigen`-label krijgt `onbekend`. Beide projecties hebben `zelfstandig: false`.
Er bestaat geen positieve privé-uitgifte in P3B. Een `eigen`-tekst is geen
vervanging voor nog aan te sluiten bewijs van een eigen credential.

`sollicitaties.js::verifieerProfiel` neemt deze serverprojectie over van
hetzelfde gevalideerde profiel. De Steun-route neemt haar over van die
verifier, nooit uit het verzoek. De privépoort weigert vóór de inhoudslezer
en vóór een schrijftransactie; de schrijfroute controleert ook binnen de
transactie opnieuw. Ontbrekende authenticatie is eveneens dicht.

Rotatie en verlenging behouden uitsluitend de door de tokenhouder
geprojecteerde gesloten herkomst. Zij maken dus geen eigen-authenticatiebewijs
van een oude sessie, een ouderlijke overdracht, een PIN-reset of een later
gekoppelde passkey. Alle gewone gezinsfuncties behouden hun bestaande
profieltokencontract. De oude dagboekroutes krijgen binnen P3B geen ander
gedrag; de scheiding hier betreft het afzonderlijke Steun-vak.

## Uitgangspunt P3B: functionele eigen identiteit achter de gesloten poort

Het actuele contract is concreet:

1. `server/foundation/gezinstoken.js` geeft een willekeurig 128-bit `GZ`-token;
   bewaart alleen de hash en bindt het onderwerp aan gezin, profiel, rol
   (`beheerder` of `lid`) en sessie-epoch. Maximaal zeven dagen, acht sessies;
   P3B voegt uitsluitend de gesloten authenticatieherkomst toe, geen bewezen
   handelende persoon.
2. `server/foundation/sollicitaties.js::verifieerProfiel` gebruikt
   `gezinshulp.js::profielVan`. De accountplicht in `accountplicht.js` controleert
   voor beschermde profielen de gekeurde volwassen **gezinseigenaar**, niet een
   onafhankelijke identiteit van de gebruiker van het kinderprofiel.
3. `server/foundation/gezinseigenaar.js::sessie`, bereikbaar via
   `/api/rtf/eigen-gezin/sessie` in `server/routes/member/gezin.js`, geeft die
   eigenaar bewust een volwaardige sessie van een gekozen kind. Dit is bestaande
   productfunctionaliteit, geen bewijs dat het kind zelf de aanvraag deed.
4. `server/foundation/gezin.js` laat de beheerder een profiel-PIN wijzigen.
   `gezinstoegang.js` kan daarna via inloggen/profielkeuze een nieuwe sessie
   uitgeven. Het intrekken van de oude sessies voorkomt die overname niet.
5. Een bestaande profieltokenhouder kan via `routes/member/gezin.js` een eigen
   account-passkey laten koppelen; `foundation/gezinsgezag.js::koppelPasskey`
   koppelt aan het aangewezen profiel. Alleen een passkey vragen zonder de
   subjectbinding te herstellen, sluit de bovenstaande omwegen dus niet.

P3B laat beide personen daarom niet binnen in privé-Steun. Voor functionele
opening is meer nodig dan een extra rolcontrole, sessie-epoch of interfaceknop.

Het kleinste functionele vervolg kan beginnen bij het **eigen beheerderprofiel
van een bestaand RTG-account**, zonder kindprofielen al te openen:

1. De accountpoort levert het werkelijk geauthenticeerde
   `req.session.account`. Eis een actuele binding van dat account aan precies
   `p.account.userId` én `g.eigenaar.userId`; haal deze niet uit een gekozen
   profiel-id, oudertoken of alleen `p.passkey.userId`. Een onbekende of
   conflicterende binding blijft dicht. Bestaande PIN-migraties worden niet
   achteraf tot bewezen persoonskoppeling verklaard.
2. Gebruik de bestaande `webauthn.stapOp`-implementatie in
   `server/kern/webauthn-stapop.js`: `stapOpOpties` en `stapOpMaak` binden een
   eenmalige challenge aan account en een serverbepaald doel, toetsen origin,
   RP-ID en user verification, en leveren de werkelijk gebruikte
   `credentialId`. Het doel moet ook gezin-id, profiel-id, profielversie en de
   account-sessie binden. `zwaarbewijs.eis` bestaat eveneens, maar geeft alleen
   `bewezen: true` terug; dat alleen is onvoldoende voor credentialintrekking.
3. Behoud de bestaande accounttokencontrole (`accounts.verifyToken` en
   `accounts.sessieVan`) en gebruik de vastgelegde bron waar beschikbaar:
   `routes/auth/webauthn.js` schrijft via
   `kern/identiteit/inlogherkomst.js::legInlogVast` een cryptografische
   authenticatorclaim in `kern/identiteit/sessieregister.js`. De claim bevat een
   authenticatorvingerafdruk; de registratie is geen zelfstandige
   toegangsverlening. Ontbrekend bewijs wordt niet uit aanwezigheid van een
   passkey of recent accounttoken gereconstrueerd.
4. Pas ná de echte verificatie en hercontrole van profiel/account binnen de
   mutatie mag de bestaande tokenhouder een apart doelgebonden eigen bewijs
   uitgeven. Bind het aan de actuele credential, account- en profielversie;
   herhaalverzoeken mogen de eenmalige ceremonie niet opnieuw verbreden.
   Intrekken van account, credential of koppeling moet dit bewijs direct
   ongeldig maken. PIN-herstel, account-herstel en profielwisseling geven
   uitsluitend de gesloten standaarduitgifte; opnieuw openen vereist de
   oorspronkelijke eigen bewijsketen, geen herstelrecht van een ouder.
5. Gebruik voor de leeftijd de gecontroleerde accountbron uit de kluis:
   `routes/office/verificaties.js` legt bij expliciete documentcontrole
   `geborenBron: "paspoort"` vast. Alleen `verified` of alleen een opgegeven
   geboortedatum bewijst die bron niet. Een lege profielgeboortedatum moet
   aantoonbaar aan deze bron worden verbonden, niet gevuld op basis van de
   rolnaam. Die controle hoort bij de bestaande account-/gezagseigenaar.

Minimale productbestanden voor dit eigen-beheerdervervolg:
`server/routes/member/gezin.js`, `server/foundation/gezinseigenaar.js`,
`server/foundation/gezinstoken.js`, `server/foundation/sollicitaties.js`,
`server/kern/welzijn-steun-gezag.js` en `server/routes/welzijn.js`, met gerichte
account-/token-/Steuntoetsen. De bestaande WebAuthn-, account- en
sessieregistermodules zijn bronafhankelijkheden; er is geen reden een tweede
ceremonie of identiteitsregister te bouwen.

Voor een **kindprofiel** ontbreekt nog een onafhankelijke, aantoonbare binding
van die persoon aan een eigen account/credential. Een ander account-id of
dezelfde geboortedatum bewijst die binding niet. Ook
`accounts/zelfdemens.js` kan alleen beperkt `zelfde`, `ander` of `onbekend`
vaststellen; `ander` bewijst niet wie het kind bedient. Kinderen onder de
bestaande accountleeftijd hebben bovendien nog geen eigen accountuitgever
langs dit pad. Eerst moet een beoordeeld registratie- en herstelcontract die
binding leveren. De ouder kan de aanmelding en toestemming ondersteunen,
maar krijgt geen eigen-private-uitgifte voor het kind.

Dat afhankelijke pakket moet ook `foundation/gezin.js`, `gezinstoegang.js`,
`gezinsgezag.js` en `gezinsdeur.js` bewaken: ouderlijk openen, PIN-herstel,
profielwisseling, passkeykoppeling en verlenging blijven gesloten tot
daadwerkelijk eigen bewijs bestaat. P3B laat dit zichtbaar onvoltooid;
"ouders lezen geen gevoelens of gevoelige metadata" wordt niet afgezwakt.

## P3C: eigen volwassen beheerder, echte passkey en actuele bronbinding

Basis: `a77df790e45fefc7e7891c2b564498d2fa25052e`. De bestaande route
`POST /api/rtf/eigen-gezin/sessie` krijgt een optioneel doel
`steun-historie-v1`. Zonder doel behoudt zij de gewone, voor privé-Steun
gesloten gezinssessie. Er is geen nieuwe route of cache-eigenaar; dit pad en
de zes Steun-paden staan in het centrale no-cache-register.

1. Stuur de bestaande accountbearer in `Authorization` en
   `{ "doel": "steun-historie-v1" }`, eventueel met het eigen `profielId`.
   De server controleert `accounts.verifyToken` en `accounts.sessieVan` opnieuw.
   Het enige toegelaten profiel is de oorspronkelijke beheerder van het unieke
   gezin waarvan `g.eigenaar.userId == p.account.userId == account.id`.
   `registratie.via` moet `account` zijn; een overname via PIN, vreemde eigenaar,
   ontbrekende datum/identiteit of dubbelzinnige binding geeft geen bewijs.
2. De bestaande WebAuthn-stapOp geeft HTTP 401 met `bevestigingNodig` en
   `bevestiging: {ceremonie, opties}`. Het serverdoel bindt de actuele
   accountsessie, accountversie, gezin, eigenaar, registratie en profielversie.
   `APP_URL` via de bestaande `appUrl` bepaalt origin/RP-ID. Stuur vervolgens
   hetzelfde doel plus `ceremonie` en het echte WebAuthn-`antwoord`.
   User verification, signature, origin, RP-ID en challenge worden door de
   bestaande verifier gecontroleerd; een challenge wordt één keer gebruikt.
3. De optionele interne persistcallback in `webauthn-stapop.js` schrijft
   vooraf niets. Binnen de bestaande duurzame `foundation`/`webauthn`-
   collectietransactie worden account en profiel herbeoordeeld. WebAuthn zoekt
   de gebruikte credential opnieuw, vergelijkt id, publieke sleutel,
   aanmaaktijd, teller en laatst-gebruikt, en past uitsluitend de geverifieerde
   teller/tijd toe. Pas daarna geeft de bestaande tokenhouder de gezinssessie
   uit. Een conflict geeft 409; een onbevestigde opslag geeft 503 en geen token.
   De normale WebAuthn-aanroep zonder callback behoudt haar eerdere gedrag.
4. Een eenmalige interne objectontvangst verbindt verifier en tokenhouder.
   Zij is geen clientveld, herstelrecht, register of tweede cryptolaag.
   Het bestaande HMAC-gebonden tokenonderwerp bewaart het Steun-doel,
   account-id, sessie-id, bron- en credentialvingerafdruk en oorspronkelijke
   bewijstermijn. De bronvingerafdruk gebruikt de bestaande kluissleutelafleiding;
   geen naam, kluisgeboortedatum of kale credential-id gaat naar het gezin.
5. Iedere privé-Steun-aanroep moet zowel dit gezinstoken als dezelfde actuele
   accountbearer meebrengen. De route ververst `foundation` en `webauthn`,
   controleert profiel, account, sessie, credential en bewijstermijn opnieuw en
   herhaalt dat onder het slot bij een mutatie. Intrekking, gewijzigde binding,
   ontbrekende/vervangen credential of ingetrokken keuring sluit de toegang.
   De tokenhouder zelf projecteert eigen bewijs nog steeds als gesloten;
   uitsluitend de actuele broncontrole levert de tijdelijke privébevoegdheid.
6. Volwassenheid komt uit de bestaande kluisbron: geldig kalenderdatum,
   leeftijd 18-120, minimaal A3 en `geborenBron: "paspoort"`. De leeftijd gaat
   alleen als tijdelijke beleidsinformatie naar de eigen Steun-beslissing.
   De profielgeboortedatum wordt niet gevuld. Rotatie/verlenging behoudt de
   oorspronkelijke bewijstermijn en binding; heropening na herstel of op een
   nieuwe accountsessie vraagt een nieuwe echte passkeybevestiging.

`test/gezin-eigen-authenticatie.test.js` gebruikt de echte accountgevel met
een gemigreerde SQLite-geheugenkluis, de echte gezinsfabrieken en verifier,
echte P-256-registratie/stapOp en de echte `db.data`-proxy/request-COW.
De kleine routeset draait in een verzoekharnas met beide echte headercaches.
De duurzame commitadapter bootst de opslaggrens en rollback na; dit is geen
bewijs van een draaiend PostgreSQL-cluster. De aanvankelijk rode COW- en
rollbackproeven vonden tellerverlies en een achtergebleven requestwrite.
Zij blijven aanwezig naast concurrente ceremonies, credentialintrekking en
vervanging vóór commit, actuele privéweigering, herstel, rotatie en gewone
WebAuthn-aanroep. Geen fictief positief identiteitssignaal wordt geïnjecteerd.

**Nog open:** zelfstandige kindidentiteit en haar registratie-/herstelcontract,
en een herbeoordeelbare ouderleeftijd voor toestemmingsbeheer wanneer het
ouderprofiel geen eigen geboortedatum heeft. De tijdelijke eigen kluisleeftijd
mag geen oudertoestemming afgeven die een later kindverzoek niet kan
herbeoordelen. Bestaand ouderbeheer met de bestaande profielbron blijft werken;
nieuwe kindprivétoegang blijft dicht. Ook ontbreekt clusterbewijs voor actuele
accountspiegel/credentialintrekking over meerdere processen. P3C is geen
volledige privacyacceptatie, geen schermimplementatie en geen productiepoort.
