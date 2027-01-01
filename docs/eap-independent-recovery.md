# Onafhankelijke EAP-herstelketen

Implementatie voor een afzonderlijke ontvanger, actuele uitvoeringsbevoegdheden,
driebronnencontrole en gecontroleerde lokale activering. Dit is geen
productiekwalificatie. De lokale proeven gebruiken gescheiden processen en
opslagmappen op dezelfde computer. Zij bewijzen geen fysieke onafhankelijkheid,
WORM-opslag, complete leverancierintegratie of onafhankelijke audit.

## Componenten en vertrouwensgrenzen

`scripts/eap-witness.js` draait los van de applicatie, met een eigen SQLite-database
(WAL, FULL synchronous, transactionele revisiecontrole) en een append-only
verzoekjournaal. De processen krijgen geen applicatiedatabase. De ontvanger
luistert uitsluitend op loopback; plaats gecontroleerde HTTPS-ingress op zijn
host. Iedere aanvraag is daarnaast Ed25519-ondertekend en gebonden aan tenant,
rol, verzoekidentiteit en maximaal vijf minuten geldigheid. Antwoorden zijn
getekend met een vijfde, afzonderlijke ontvangersleutel en gebonden aan het
exacte verzoek. De standaard Node/OpenSSL-implementatie doet de cryptografie.

Vier vooraf ingestelde publieke sleutels hebben verschillende bevoegdheden:

| Rol | Bevoegdheid |
| --- | --- |
| application | Registreren, eenmalig dispatch claimen, intrekken, ontvangst en lokale herstelstand melden |
| operator | Lege installatie expliciet initialiseren, herstelepoch openen, beoordeelde vrijgave besluiten |
| domain | Uitgevoerde of aantoonbaar niet uitgevoerde handelingen en gestopte domeinworkers verklaren |
| authority | Actuele uitvoeringsrechten verlenen/intrekken en identiteits-/delegatiecontrole na herstel verklaren |

De applicatie krijgt nooit de andere privésleutels. De ontvanger bewaart alleen
hun publieke sleutels. Er is geen trust-on-first-use en geen route om deze
sleutels vanuit een herstelde database te wijzigen. Het gewone auditanker is
geen bewijs van zakelijke uitvoering en wordt daar niet voor gebruikt.

Het register bewaart id, actie, versie, binding, epoch, een digest van de
codenaam, ontvangstdigests en herstelverklaringen. Geen vrije invoer of volledig
zakelijk resultaat. Een codenaam-digest blijft herleidbare persoonsinformatie;
dit is geen anonimisering. Bewaartermijnen en gecontroleerde verwijdering zonder
replaybescherming te verliezen zijn nog een productievoorwaarde.

## Aansluiten

De voorbeelden in `deploy/eap-witness/` bevatten bewust geen werkende sleutels.
Provision een afzonderlijk beheerde host, opslag, back-upbeleid, HTTPS-ingress
en vijf verschillende sleutelparen. Houd operator- en authority-privésleutels
buiten de applicatiehost. Het systemd-bestand is een installatievoorbeeld; het
is deze ronde niet op een Linux-host uitgerold of gekwalificeerd.

Op de ontvanger:

```
RTG_EAP_WITNESS_CONFIG=/etc/rtg-witness/config.json node scripts/eap-witness.js
```

Op iedere applicatiewriter: stel `RTG_EAP_WITNESS_CLIENT_FILE` in op de
applicatieconfiguratie, buiten het herstelvolume. Zodra deze instelling bestaat,
weigert EAP bij onbereikbaarheid of oncontroleerbare antwoorden. Er is geen
terugval naar uitvoering zonder register. Zonder instelling blijft de oude
lokale modus bestaan voor ontwikkel-/migratiegebruik; die modus heeft deze
onafhankelijke garanties niet. Na herstelactivering weigert de persistente
`.eap-witness-required`-grens uitvoering zonder de instelling. Dit bestand bevat
het ondertekende compacte registerantwoord van de lokale activering en legt een
minimale epoch vast. Iedere registerreactie en iedere aangesloten domeinclaim
leest die grens opnieuw; langlevende processen cachen haar niet. Een lagere epoch
of gewijzigd bewijs sluit uitvoering. Een aanvullend `minimumEpoch` in de
clientconfiguratie kan de grens verhogen, nooit verlagen. Bewaar ook die
configuratie buiten de applicatieback-up.

Een rolhouder gebruikt een aparte clientconfiguratie met `role`, eigen
`signingKeyFile`, tenant, HTTPS-url en gepinde ontvanger-publicKey:

```
node scripts/eap-witness-command.js role-config.json inspect
node scripts/eap-witness-command.js role-config.json COMMAND body.json
```

Mutaties vereisen de zojuist beoordeelde `expectedRevision` in body.json. De
beheeropdracht ververst deze niet stilzwijgend. Een gewijzigde stand vereist een
nieuwe beoordeling. `bootstrap` met `emptyInstallation: true` is uitsluitend
voor een daadwerkelijk nieuwe lege installatie. Het is geen migratie van een
bestaand productiesysteem. Bestaande, niet geregistreerde handelingen laten de
herstelvergelijking falen; ontbrekende historische dekking mag niet worden
weggepoetst. Er is geen historische-importbypass.

Voor uitvoering moet de authority-rol bovendien een kortlopende `grant`
ondertekenen: subject (digest van de servercodenaam), action, huidige epoch,
`decision: allow|deny` en `validUntil` (maximaal vijf minuten). Deze rechten
staan buiten de applicatieback-up. Intrekking houdt bestaande voorstellen
blijvend tegen; opnieuw verlenen maakt die voorstellen niet opnieuw geldig.
Een allow-grant is geen toestemming namens de gebruiker: expliciet akkoord op
de exacte EAP-invoer blijft afzonderlijk vereist.

## Herstel, in volgorde

1. Stop **alle** applicatie- en domeinwriters en onderzoek reeds gestarte externe
   verzoeken. De operator stuurt `fence` met restoreId naar het onafhankelijke
   register. Dat verhoogt de epoch en weigert verdere dispatch. Dit annuleert
   geen reeds verstuurde zakelijke opdracht.
2. Gebruik het bestaande beheerde restorepad. De lokale quarantaine wordt vóór
   databasevervanging geplaatst. Herstel raakt het onafhankelijke register niet.
3. Voer lokaal `scripts/eap-herstelcontrole.js inspect` en daarna `seal` uit.
   Gebruik het overzicht **na** sealing als lokale verklaring. Die bevat de
   exacte fingerprint en alle permanent geblokkeerde oude claims.
4. De application-rol meldt `local` met restoreId, epoch, snapshotFingerprint en
   operations uit dit overzicht. Dit besluit niets over externe effecten.
5. De domeineigenaar meldt `domain` met dezelfde scope, `workersDrained: true`,
   een `fenceDigest` en voor **alle** extern geregistreerde operaties identiteit,
   outcome (`executed`, `not-executed` of `uncertain`), evidenceDigest en bij
   uitvoering resultDigest. Ook operaties die in de back-up ontbreken tellen mee.
   Deze verklaring moet uit de echte domeinadministratie en daadwerkelijke
   workerfencing komen. Een onbekende uitkomst is geen bewijs van afwezigheid.
6. De onafhankelijke authority-rol controleert identiteit en delegaties buiten
   de teruggezette rollen/sessies. Zij meldt `authority` met dezelfde scope,
   identityRevalidated, delegationsRevalidated, allowed, policyDigest,
   dezelfde fenceDigest en validUntil. De software **leidt die controles niet af**
   uit een oude sessie of uit een operatorlabel.
7. `inspect` retourneert de vergelijking. Elke afwijking houdt vrijgave dicht.
   De operator stuurt alleen bij een geschikt oordeel `release` met de exacte
   reviewDigest en actuele expectedRevision. Alle oude registerclaims worden
   blijvend gehouden. Het getekende resultaat opent de lokale applicatie nog niet.
8. Met dezelfde persistente witnessconfiguratie voert de lokale beheerder
   `node scripts/eap-herstelcontrole.js activate EPOCH` uit. De opdracht vergelijkt
   opnieuw de lokale fingerprint, herstelidentiteit, epoch en oude claims met het
   ondertekende registerantwoord. Zij bewaart dat antwoord, schrijft duurzaam
   de ondertekende minimale epoch via atomische vervanging en archiveert pas daarna
   de lokale quarantaine. Een bestaande hogere grens kan niet worden verlaagd.
   Alle writers moeten tot dit punt gestopt blijven.
9. Start uitsluitend writers met de verplichte witnessconfiguratie. Oude claims
   worden niet heruitgevoerd. Nieuwe voorstellen krijgen de nieuwe epoch en
   vereisen een nieuwe actuele authority-grant én expliciet gebruikersakkoord.

Een crash vóór lokale activering laat de quarantaine staan. Een crash nadat
activering heeft plaatsgevonden laat de verplichte witnessgrens bestaan.
Een verlopen vrijgave kan niet lokaal worden geactiveerd; open dan gecontroleerd
een nieuwe herstelronde, zonder oude claims terug te zetten. De beheerder mag de
marker niet handmatig verwijderen als alternatief voor deze keten.

## Wat de vergelijking wel en niet bewijst

De vergelijking controleert volledige dekking van de geregistreerde operaties,
identiteit/binding/versie, permanent gehouden lokale claims, tegenstrijdige
ontvangsten, onzekerheid, scope, epoch, workerfencing en actuele autorisatie.
Onbekende lokale of externe operaties blokkeren vrijgave. Ondertekende
verklaringen zijn toerekenbaar aan een gepinde bron; een handtekening bewijst
niet dat die bron inhoudelijk de waarheid spreekt. Domeinproviders en de
onafhankelijke identiteits-/delegatiecontrole moeten daarom afzonderlijk worden
gekwalificeerd. Er wordt geen betaling, boeking, compensatie of ontbrekende
zakelijke administratie gereconstrueerd door de herstelvergelijker.

De huidige ontvanger houdt een compacte volledige stand bij. Paginering,
schaalgrenzen, key rotation, onafhankelijke anti-rollbackbescherming van de
ontvanger zelf, monitoring, bewaarbeleid en domeinspecifieke evidence-adapters
zijn nog niet productiegekwalificeerd. SQL-triggers voorkomen gewone wijziging
van het journaal; zij beschermen niet tegen een beheerder die de hele witness-DB
vervangt. Back-up en herstel van de witness zelf mogen dus nooit met de
applicatieherstelronde worden gelijkgeschakeld.

De garantie voor reeds gestarte effecten vereist echte workerfencing/quiescence
bij de domeineigenaar. Een netwerk-time-out annuleert zulke effecten niet.
De huidige korte authority-grants vervangen evenmin een volledige onafhankelijke
IdP, apparaatverificatie of sessie-intrekking voor alle RTG-routes. Alleen de
via EAP aangesloten uitvoeringsketen gebruikt dit register.


Een authority-intrekking blokkeert toekomstige dispatch en houdt bestaande
registerclaims blijvend tegen. Een **al uitgegeven** dispatch kan echter al op
weg zijn naar een domeincommit. De afzonderlijke witness-transactie en die
zakelijke commit vormen geen gedeelde transactie. Directe intrekking in die
ruimte vereist een domeinspecifieke fencing-/autorisatiegrens en bevestigde
workerafhandeling; deze uitbreiding bewijst dat niet voor alle domeinen.
Een nieuwe grant heractiveert zo'n oude claim nooit, en een ontvangst van een
reeds uitgevoerde handeling wordt ook na intrekking als historisch feit bewaard.

## Begrenzing van epochbescherming

Het beheerde herstelpad behoudt `.eap-witness-required` en de herstelarchieven.
De lokale proef zet daadwerkelijk een oudere SQLite-registerdatabase terug:
de applicatie weigert daarna de lagere epoch. Ook een lopende client en de
controle binnen de domeinmutatie lezen een verhoogde grens opnieuw. Gewijzigde
ondertekende grensgegevens worden geweigerd. De oude reisbureau-ingang kan de
quarantaine niet omzeilen en vereist bij geconfigureerde witness een EAP-claim.

Dit bewijst geen universele monotone teller buiten alle herstel- en beheerrechten.
Gelijktijdige terugzetting van het onafhankelijke register, de lokale epochgrens
én de externe configuratie vereist een derde onafhankelijk bewaakte monotone
bron of gelijkwaardige operationele bescherming. Ook niet-aangesloten RTG-routes
zijn hiermee niet ineens gekwalificeerd. Het onafhankelijke register moet daarom
buiten de applicatieherstelprocedure en een afzonderlijk beheerd foutdomein staan.

## Aanvullende herstelacceptatie

Een gedetecteerde epochregressie, onverenigbare vrijgave of beschadigde lokale
grens maakt duurzaam een gewone `.eap-restore-block`-quarantaine aan. Dat gebeurt
buiten de teruggezette database. Een crash tussen het aanmaken van de map en het
schrijven van het herstelkenmerk laat de map en daarmee de blokkade bestaan.
Een gezond registerantwoord na het incident verwijdert deze map niet. Vrijgave
vereist opnieuw de beschreven offline herstelketen. Een ontbrekende lokale
epochgrens na een bewaard activeringsarchief wordt eveneens geblokkeerd.

| Geval | Lokaal getoetst gedrag en grens |
| --- | --- |
| Ouder, geldig ondertekend register | Lagere epoch geweigerd tegen de bewaarde ondertekende grens |
| Register verwijderd | Lopende ontvanger controleert bestandsidentiteit; nieuw gestarte ontvanger begint gesloten |
| Tegenstrijdige registers | Andere vrijgave binnen dezelfde epoch of revisie onder het activeringsbewijs leidt tot quarantaine; dit is geen multi-register-quorumprotocol |
| Register onbereikbaar | Geen zakelijke mutatie en geen ongecontroleerde fallback |
| Applicatie- en registerdatabase tegelijk teruggezet | Lagere epoch geweigerd zolang de beheerd behouden lokale grens bestaat |
| Herstart na rollbackdetectie | Quarantaine blijft, ook nadat het gezonde register is hersteld |
| Oude reisbureau-API | Quarantaine en verplichte EAP-claim gelden ook voor deze ingang |
| Langlevende client/domeinworker | Grens wordt opnieuw gelezen bij registerreacties en binnen de domeinclaim; alle niet-aangesloten RTG-workers zijn nog niet gekwalificeerd |

Deze proeven behouden de onafhankelijke grens en herstelarchieven bewust. Zij
bewijzen geen detectie wanneer alle bewijskopieën tegelijk worden teruggezet of
verwijderd. De productiekwalificatie vereist hiervoor onafhankelijke operationele
bescherming en toetsing van de werkelijke infrastructuur.

De aanvullende, begrensde [Trust Anchor-aansluiting](eap-trust-anchor.md) bewaart een afzonderlijk checkpoint wanneer ook de lokale epochgrens wordt teruggezet. De daarin genoemde infrastructuur- en dreigingsgrenzen blijven van toepassing.


### App-archieven mogen geen herstelbevoegdheden terugzetten

De uitgepakte app-back-up wordt vóór `dropdb` gecontroleerd door
`scripts/docker/eap-herstelarchief.sh`. Ieder bestand, iedere map en iedere
symlink op het hoogste niveau met een naam `.eap-*` wordt geweigerd. Dat omvat
de actuele blokkade, de verplichte epochgrens en eerdere activeringsbewijzen.
De hele naamfamilie blijft gereserveerd, ook voor toekomstige grensbestanden.

Alleen het behouden operationele herstelpad beheert deze bestanden. Een oude,
correct ondertekende grens in een back-up krijgt daardoor geen gelegenheid de
actuele grens via `cp` te overschrijven. Bij weigering blijft de doeldatabase
onaangeroerd; het archief wordt niet stilzwijgend opgeschoond en doorgestuurd.
Onderzoek de herkomst en maak via de bestaande backup-eigenaar een toegestane set.

De proeven maken en pakken echte tar/gzip-archieven uit en voeren de echte
validator uit. De image-overdracht controleert ook dit script byte voor byte.
Dat bewijst de archiefgrens, niet een volledige containerrestore of onafhankelijke
hosting. De Docker-daemon is nog niet beschikbaar.
