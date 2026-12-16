# Steun: backendcontract en open privacygrens

P3 bouwt op `d82fd2601a689d0abdc44e46be7096b7d76a24b8` en neemt alleen de
relevante welzijnshunks over uit
`refs/rtg-overdracht/2026-12-16/schermen`. De schermlaag, gegenereerde registers
en productiepoorten horen niet bij dit pakket.

**Geen volledige privacyacceptatie.** De weigeringen hieronder gelden voor de
actuele identiteit die de bestaande gezinssessie aanwijst. Het bestaande
identiteitssysteem kan een ouder een sessie als kind geven. Daardoor bewijst
P3 nog niet dat ouders nooit gevoelens kunnen lezen. Die blokkade staat
onderaan concreet beschreven en blijft open vóór vrijgave van Steun.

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
  op een kopie van uitsluitend dat gezin, zodat codenaam-, leeftijdsgroep- en
  oude-tokenonderhoud van de bestaande verifier de bron niet muteren.

Een ontbrekend gezin-id, profiel-id, aanmaakmoment of actuele profielrelatie
opent niets. De geboortedatum moet een bestaande kalenderdag en een leeftijd
van 0 t/m 120 opleveren. Onbekende leeftijd geeft geen leesbare historie en
weigert mutaties. Leeftijd komt uit `server/lib/leeftijd.js`, inclusief de
Nederlandse kalenderdag en de bestaande grens voor eigen toestemming.

## Routes

Alle routes zijn POST onder `/api/rtf/welzijn/steun/`, ontvangen `code` en
`token` en antwoorden met `Cache-Control: no-store`. De parser accepteert
alleen de hieronder genoemde opdrachtvelden naast die twee sessievelden.
Iedere mutatie noemt `doel: "steun-historie-v1"` en een nieuw `verzoekId`
(16–80 letters/cijfers/underscore/koppelteken; een UUID is geldig).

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
selecteert en bevestigt 1–60 regels `{d: "YYYY-MM-DD", m: 0..4}`. Ongeldige of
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

Uitvoeren met de gepinde Node 26.15.0:

```sh
node --test --test-reporter=tap --test-concurrency=1 test/welzijn-steun.test.js
```

De centrale integrator moet nog de gezamenlijke kandidaat, HTTP-/schermketen,
SQLite/PostgreSQL-opslag en vrijgavepoorten kwalificeren. Deze beperkte toets
bewijst geen isolatie tegenover alle andere asynchrone foundation-schrijvers.
De relevante oude dagboekfunctie is hier wel gericht beproefd; de bestaande
volledige dagboeksuites zijn binnen P3 niet opnieuw gestart.

De bestaande `gezinseigenaar.js::maak` zet bij een nieuw beheerderprofiel wel
`account.userId`, maar geen `geboren`. P3 weigert dat profiel zolang de
profielleeftijd onbekend is. Dat is een zichtbare functionele afhankelijkheid:
de gecontroleerde accountleeftijd moet in het vervolg betrouwbaar aan de
profielbeslissing worden gebonden. Een gekeurd gezin maakt een ontbrekende
profielgeboortedatum niet vanzelf bekend.

## Open: scheiding tussen handelende persoon en gekozen gezinsprofiel

Het actuele contract is concreet:

1. `server/foundation/gezinstoken.js` geeft een willekeurig 128-bit `GZ`-token;
   bewaart alleen de hash en bindt het onderwerp aan gezin, profiel, rol
   (`beheerder` of `lid`) en sessie-epoch. Maximaal zeven dagen, acht sessies;
   geen handelende persoon of bewijs van eigen authenticatie in dat onderwerp.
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

Daarom kunnen de huidige P3-weigeringen een ouder met een geldig kindtoken
niet onderscheiden van dat kind. Dit blokkeert privacyacceptatie en
productievrijgave van Steun; het wordt niet opgelost met alleen een extra
rolcontrole, sessie-epoch of interfaceknop.

De kleinste veilige **eerste vervolggrens** is een beperkte toevoeging aan
`server/foundation/gezinstoken.js`, `server/foundation/sollicitaties.js`,
`server/routes/welzijn.js` en `server/kern/welzijn-steun-gezag.js`, met
`test/gezinstoken.test.js` en `test/welzijn-steun.test.js`: geverifieerde
authenticatieherkomst doorgeven en voor privé-inhoud iedere onbekende of
gedelegeerde herkomst weigeren. Bestaande tokens krijgen nooit achteraf
automatisch eigen-authenticatiebewijs. Dit sluit de toegang veilig, maar
maakt Steun voor kinderen nog niet functioneel.

Het afhankelijke functionele vervolg moet de bestaande uitgevers en herstelweg
meenemen: `server/foundation/gezinseigenaar.js`, `server/foundation/gezin.js`,
`server/foundation/gezinstoegang.js`, `server/foundation/gezinsgezag.js`,
`server/foundation/gezinsdeur.js` en `server/routes/member/gezin.js`, met hun
gerichte gezins-/toegang-/passkeytoetsen. Ouderlijk openen, pincodeherstel,
profielwisseling en passkeykoppeling mogen geen zelfstandig privé-leesbewijs
voor het kind opleveren. Een afzonderlijk aantoonbaar eigen credential- en
herstelcontract voor het kind ontbreekt nog; het mag niet als al bestaand
worden aangenomen. Die afhankelijkheid moet worden opgelost zonder de eis
"ouders lezen geen gevoelens of gevoelige metadata" te verzwakken.
