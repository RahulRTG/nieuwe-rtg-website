# RTG Trust Anchor — begrensde EAP-aansluiting

Trust Anchor is onderdeel van de bestaande EAP-afronding. Deze implementatie
voegt een afzonderlijk beheerd checkpoint toe voor de herstelepoch en de exacte
vrijgave. Zij introduceert geen nieuw OS, AI-model, zakelijke actielaag of
algemene consensusarchitectuur. Productiekwalificatie blijft open.

## Wat de aansluiting doet

De gewone witness bewaart uitvoeringsrechten, ontvangsten en herstelverklaringen.
Het Trust Anchor bewaart uitsluitend een oplopende reeks checkpoints:
tenant, epoch, revisie, geblokkeerd/vrijgegeven en de digest van de vrijgave.
Het hoort buiten zowel de applicatieback-up als het witness-herstel en buiten
hun beheerbevoegdheden te staan. Het is geen replica die automatisch mee herstelt.

`scripts/eap-witness.js` kan met `purpose: "trust-anchor"` als afzonderlijk
proces starten. De bestaande ondertekende HTTP-transportlaag wordt hergebruikt;
`scripts/lib/eap-trust-anchor-store.js` bezit de aparte SQLite-checkpointopslag.
De applicatie krijgt alleen leesbevoegdheid. Iedere wijziging vereist twee
verschillende gepinde rollen, `operator` en `authority`, met afzonderlijke
sleutels en handtekeningen over exact dezelfde checkpointinhoud en verwachte
revisie. De antwoordondertekenaar is daarvan gescheiden.

Een volgende generatie begint geblokkeerd. Vrijgave binnen die generatie kan
alleen van geblokkeerd naar vrijgegeven, met opnieuw twee exacte goedkeuringen.
Een vrijgegeven generatie kan niet achteraf een andere vrijgavedigest krijgen.
Teruggaan, generaties overslaan, verouderde revisies en tegenstrijdige publicaties
worden geweigerd. Gelijke herhaalde publicatie voegt geen tweede checkpoint toe.

## Runtime en Edge

De applicatieconfiguratie kan `trustAnchors` bevatten. Zodra de lijst is opgegeven,
mag zij niet leeg zijn. Iedere bron heeft een afzonderlijk gepinde antwoordsleutel,
endpoint en leescredential. Iedere ingestelde bron moet bereikbaar zijn en
exact dezelfde epoch en vrijgavedigest bevestigen. Er is geen meerderheid die een
tegenstrijdige of ontbrekende bron wegstemt. Keys/urls moeten verschillen; dat
bewijst nog geen geografische of administratieve onafhankelijkheid.

De controle gebeurt bij voorbereiding, opnieuw vóór dispatch en vóór lokale
herstelactivering. Mismatch of een geblokkeerd checkpoint maakt de bestaande
duurzame herstelquarantaine aan. Een latere succesvolle aanvraag verwijdert die
niet. Onbereikbaarheid geeft geen uitvoeringsfallback. Historische status en
reconciliatie blijven feiten over eerdere uitvoering; zij voeren geen nieuwe
zakelijke actie uit.

Edge gebruikt dezelfde bestaande reisactie. De mobiele browserproef laat de
gehele lokale keten lopen: Edge-context → Rust-plancontrole → EAP-voorstel →
expliciet akkoord → witness/Trust Anchor → reisbureau → bronverificatie.
Bij een volgende geblokkeerde actie toont Edge onzekerheid, biedt uitsluitend
controle aan en hervat na opnieuw openen dezelfde uitvoering zonder nieuwe
bevestiging. Er wordt geen betaling of definitieve reisboeking gesuggereerd.

## Inrichten en bedienen

Voorbeelden: `deploy/eap-witness/trust-anchor.example.json` en
`application-with-anchor.example.json`. Zij bevatten geen werkende sleutels.
Provision de anchorhost, opslag, beheerrollen en HTTPS-ingress daadwerkelijk
apart. Gebruik geen applicatie- of witness-sleutels als anchor-beheersleutels.
De bestaande systemd-voorbeeldunit kan als afzonderlijke installatie met eigen
gebruiker, configuratie, datamap en rechten worden ingericht; die installatie
is hier niet uitgevoerd.

Start de afzonderlijke ontvanger:

```
RTG_EAP_WITNESS_CONFIG=/etc/rtg-trust-anchor/config.json node scripts/eap-witness.js
```

Lees met de bestaande rolclient het checkpoint via `head`. Een doelbestand bevat
`epoch`, `blocked`, `checkpointDigest` en de expliciet beoordeelde
`expectedRevision`. De digest gebruikt de bestaande canonicalisatie uit
`server/lib/eap-recovery-signature.js`: `digest(release)` voor een vrijgave,
`digest(null)` voor een geblokkeerde generatie of de aanvankelijke lege installatie.
Geen willekeurige JSON-serialisatie gebruiken voor die digest.

De onafhankelijke tweede beheerder kan zijn ondertekende goedkeuring maken:

```
node scripts/eap-witness-command.js authority-config.json approve-checkpoint target.json
```

Die opdracht verzendt niets. De operator neemt het exacte ondertekende object
op als `approval` naast dezelfde vier velden in het checkpointverzoek en verstuurt:

```
node scripts/eap-witness-command.js operator-config.json checkpoint approved-target.json
```

De goedkeuring is kort geldig. Rollen en revisies worden niet automatisch
vernieuwd; gewijzigde inhoud vereist nieuwe beoordeling. Initialisatie op epoch 1
is alleen bedoeld voor een nieuwe lege installatie. Historische migratie moet
apart worden beoordeeld; het anker reconstrueert geen ontbrekende geschiedenis.

## Herstelvolgorde

1. Stop en fence alle relevante domeinwriters; behandel al verzonden effecten
   volgens het bestaande herstelrunbook.
2. Laat alle onafhankelijke anchors de volgende epoch **geblokkeerd** vastleggen,
   met twee goedkeuringen per anker. Verifieer alle antwoorden vóór primair herstel.
3. Fence de primaire witness op diezelfde epoch en doorloop het bestaande
   lokale herstel, sealen, domeinreconciliatie en actuele autorisatie.
4. De witness kan na beoordeelde driebronnencontrole een vrijgave vastleggen.
   Dat opent de applicatie nog niet.
5. Laat de afzonderlijke beheerders op ieder anker de exacte digest van die
   witnessvrijgave beoordelen en binnen dezelfde epoch vrijgeven.
6. Voer de bestaande `activate EPOCH` uit. De opdracht controleert ook alle
   anchors voordat zij de lokale quarantaine archiveert. Start daarna uitsluitend
   writers met de goedgekeurde, buiten de back-up beheerde configuratie.

Bij een gedeeltelijke publicatie blijven de bronnen tegenstrijdig en dus dicht.
Geen automatische rollback van checkpoints, geen automatische vrijgave en geen
overslaan van een anker. Een verlopen witnessvrijgave vereist opnieuw de
gecontroleerde herstelprocedure; ankergoedkeuring verlengt die geldigheid niet.

## Bewezen grens en open kwalificatie

De lokale herstelproef zet applicatiedatabase, primaire witness en lokale
bewijsbestanden samen terug naar een oudere stand. Het afzonderlijke anker blijft
op de nieuwere generatie: voorbereiding wordt geweigerd en een nieuwe blijvende
quarantaine wordt aangemaakt. De proef gebruikt echte processen en SQLite-opslag.
Andere proeven testen dubbele goedkeuring, exactheid, verlopen/andere tenant,
concurrente checkpointpublicatie, SIGKILL, ontbrekende bron en tegenspraak.

Dit is geen hardwareteller, WORM-opslag, externe tijdstempeldienst of geografisch
gekwalificeerde infrastructuur. Als ook alle anchors en de gepinde configuratie
worden teruggezet of overgenomen, biedt deze lokale implementatie geen
onafhankelijke waarheid meer. De append-only SQL-regels beschermen niet tegen een
beheerder die de hele anchor-database vervangt. Tijdcontrole veronderstelt een
beheerste serverklok; sleutelrotatie, retentie, schaal en onafhankelijke reviews
blijven kwalificatiepunten.

De bewezen dreiging is datarollback met ongewijzigde gecontroleerde uitvoeringscode
en behouden externe configuratie. Een volledig overgenomen applicatie-/domeinhost
kan controles buiten zijn domein om proberen te passeren; deze aansluiting bewijst
geen bescherming tegen willekeurige zakelijke mutaties door zo'n host. Ook de
ruimte tussen de laatste netwerkcontrole en de domeincommit vereist nog echte
domeinfencing. Geen universele externe transactierail is hiermee gekwalificeerd.

De optionele afwezigheid van `trustAnchors` blijft een expliciete lokale
migratiemodus, zonder ankergarantie. Een productiedeployment moet de verplichte
configuratie buiten het herstelvolume bewaken; verwijderen ervan is geen
herstelprocedure. Alle niet-aangesloten RTG-routes/workers blijven buiten dit bewijs.
