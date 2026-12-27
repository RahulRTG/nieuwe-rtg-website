# EAP 1.0 — kwalificatie en afronding

Besluit: de functionele ontwikkeling is bevroren. Alleen aantoonbare
lanceringsblokkades, fouten in bestaande garanties en kwalificatiewerk horen nog
in deze kandidaat. Geen nieuwe OS'en, nieuwe actiedomeinen of algemene
beveiligingsarchitecturen. Trust Anchor en Edge zijn expliciet meegenomen als bestaande
herstelgrens en gebruikersketen: zie [de begrensde Trust Anchor-aansluiting](eap-trust-anchor.md).
De bestaande witness- en herstelimplementatie blijft de basis.

**Vrijgave: geblokkeerd. Geen EAP 1.0-tag, productiepublicatie of EAP-5-claim.**
De negen criteria hieronder zijn afsluitvoorwaarden, geen telling van tests.
Een gedeeltelijk lokaal bewijs telt niet als een volledig afgesloten criterium.

## Afsluitcriteria

| Nr. | Criterium | Aanwezig bewijs | Nog nodig voor afsluiting |
| --- | --- | --- | --- |
| 1 | Onafhankelijke vertrouwensgrens en rollbackbescherming | Afzonderlijk witnessproces en Trust Anchor, dubbele checkpointgoedkeuring, ondertekende epochgrens, blijvende quarantaine en echte terugzetproeven | Werkelijk onafhankelijk beheer/opslag; herstel van primaire infrastructuur terwijl die grens behouden blijft; bescherming tegen gezamenlijk terugzetten van bewijskopieën |
| 2 | Externe reconciliatie | Domein-eigen teruglezing van reisaanvraag, dossier en visumtaak; synthetische externe ontvangst bij herstel | Echte externe domeinbron, afgebroken/vertraagde antwoorden en onzekere uitkomsten; onderbouwde actuele autorisatiebron |
| 3 | Alle relevante routes en workers | Onderstaande afgebakende routecontrole; oude reisbureau-ingang, concurrente testworkers en langlevende grenslezer getest | Volledige deploymentinventaris, alle writers en achtergrondtaken stoppen/fencen, bewijzen dat oude bevoegdheden nergens doorlopen |
| 4 | Volledige containerherstelproef | Scriptcontroles, echte archiefvalidatie tegen teruggezette EAP-grenzen en losse echte PostgreSQL-proeven | Echte containerketen met backup, pg_restore, witness, storing en herstart; Docker-daemon is lokaal niet beschikbaar |
| 5 | Veilige vrijgave | Lokale driebronnenvergelijking, dubbele actualiteitscontrole, crash vóór/na activering en permanent gehouden oude claims | Dezelfde keten met echte externe bronnen, operationele writerfencing en productieconfiguratie |
| 6 | Onafhankelijke beveiligings- en productiekwalificatie | Zelf uitgevoerde lokale controles | Onafhankelijke reviewer, bevindingenafhandeling, belasting-/storingsproeven, monitoring en beheeracceptatie |
| 7 | Documentatie en herstelprocedures | EAP-contract, acceptatiematrix, herstelrunbook, configuratievoorbeelden en dit afsluitplan | Benoemde operationele eigenaren, echte voorzieningen/configuratie, geoefende herstelprocedure en review door uitvoerende beheerders |
| 8 | Definitieve regressie en repositorycontrole | Lokale EAP-, PostgreSQL-, operationele en statische suite, inclusief mobiele Edge-keten met Rust, witness en Trust Anchor | Dezelfde exacte releasekandidaat in vereiste CI/staging en relevante volledige RTG-regressie; geen vervanging door deze lokale selectie |
| 9 | Vastleggen en gecontroleerd publiceren | Lokaal kandidaatrapport met bestands- en logdigests | Criteria 1–8 gesloten; gecontroleerde commit/CI/staging; beoordeelde release, vastgelegde herstelroute en publicatie |

## Onderzochte uitvoeringsroutes

Dit is een broncode-inventaris van de aangesloten reisketen, geen verklaring dat
alle 114 applicaties zijn aangesloten of alle actieve deploymentprocessen bekend zijn.

| Ingang / onderdeel | Eigenaar en controle | Bewijs / resterende grens |
| --- | --- | --- |
| `/api/member/doe/eap/prepare` en `/confirm` | `server/routes/edge-eap.js`, `stuur/eap/protocol.js` | Identiteit, actuele policy, exacte toestemming, duurzame claim en herstelgrens; EAP-HTTP- en browserproeven |
| `/status`, `/reconcile`, `/revoke` binnen dezelfde EAP-route | Protocol en domein-eigen teruglezing | Feitelijke uitvoering blijft bestaan na intrekking; reconciliatie roept de zakelijke uitvoering niet opnieuw aan |
| `/api/reisbureau/boek` | `server/routes/member/winkel.js` → `reisbureau-aanvraag.js` → `reisbureau-eap.js` | Oude ingang wordt geblokkeerd tijdens herstel; met witnessconfiguratie is een geldige EAP-claim vereist |
| Zakelijke insert | `reisbureau-eap.js: insert`, `stuur/eap/contract.js` | Herstel- en claimcontrole binnen de duurzame collectiepoort; eigenaar blijft reisbureau |
| Dossier/visum-neveneffecten | `reisbureau-aanvraag.js`, `reisbureau-nevenbewijs.js` | Eigenaar verifieert de neveneffecten; globale externe intrekking tussen dispatch en commit is niet bewezen |
| EAP composition root | `stuur/eap/runtime.js` | Resolveert uitsluitend `/api/reisbureau/boek`; andere RTG-acties zijn geen automatisch gekwalificeerde EAP-acties |
| Witnessproces | `scripts/eap-witness.js` | Eigen database en gepinde rollen; lokale procescrashes/concurrency bewezen, hostingonafhankelijkheid niet |
| Herstelbeheer | `scripts/docker/herstel.sh`, `eap-herstelcontrole.js` | Blokkade vóór restore; expliciete seal en activate; writers moeten aantoonbaar gestopt blijven |
| Algemene audit-ankertimer | `server/lib/ankertimer.js` | Bestaande auditfunctie; geen bewijs van zakelijke reconciliatie en geen vervanging voor EAP-writerfencing |

De actieve proces-/deploymentinventaris moet nog eigenaar, omgeving, identiteit,
credentialbron, schrijfrechten, stopprocedure en bewijs van beëindiging per writer
vastleggen. Een bestandszoekactie kan die operationele inventaris niet vervangen.

## Bewijs en hertesten

De lokale kandidaat staat in `.review/eap-candidate.json`: basiscommit,
werkboomfingerprint, afzonderlijke bestandsdigests, testlogs en beperkingen.
Dit genegeerde lokale bestand is geen gepubliceerd releasebewijs. De laatste
lokale meting voor de voorafgaande kandidaat was 108 EAP-controles, 16
PostgreSQL-proeven en 26 operationele regressiecontroles, zonder skips; de
repositorycontrole slaagde. De afrondingsronde legt haar eigen logs vast.

Uit te voeren op de definitieve kandidaat:

```
npm run test:eap
npm run test:eap:pg
node --test test/backupstand.test.js test/backup-sqlite-snapshot.test.js test/kwalificatie-overdracht.test.js test/livegang-pakket.test.js
npm run bewijs
npm run kaart
npm run objectmodel:vast
npm run commerce:vast
npm run functielijst
npm run check
```

PostgreSQL-tests vereisen een geïsoleerde echte testdatabase. Gebruik geen
productiedatabase. De volledige containerherstelproef en onafhankelijke beoordeling
komen daar bovenop; het ontbreken ervan mag niet als een skip worden weggeboekt.
Elke wijziging in uitvoeringscode maakt relevante eerdere gedragbewijzen opnieuw
te beoordelen. Alleen documentwijzigingen vragen geen fictieve nieuwe gedragclaims.

## Operationeel afronden

Volg [het bestaande herstelrunbook](eap-independent-recovery.md). Vul vóór een
productieproef de echte domeinbron, autorisatiebron, witnesshost, beheerrollen,
writerinventaris, monitoring en escalatiecontacten in. De eigenaar meldde dat de
onafhankelijke voorzieningen nog niet bestaan; voorbeelden in de repository
bewijzen hun beschikbaarheid niet.

Bij een afwijking: uitvoering gesloten houden, werkelijk uitgevoerde effecten
behouden, eerst reconciliëren, geen claim resetten en geen automatisch herstel
van oude toestemming. Een storing, blokkade of ontbrekende bron is geen
boekingsannulering en geen bewijs dat een zakelijke mutatie nooit plaatsvond.

Publiceer pas nadat de onafhankelijke beoordeling en CI/staging bij dezelfde
commit horen, de open bevindingen zijn afgehandeld en de operationele vrijgave is
vastgelegd. Leg daarna EAP 1.0 vast met beperkte, bewezen scope. De volgorde voor
verdere RTG-afbouw is stabiliteit, prestaties, samenwerking, gebruikerservaring,
visuele consistentie, beveiliging/privacy, commerciële gereedheid en lancering.


## Edge binnen de afsluiting

Edge hoort bij dezelfde kandidaat: actuele scherm-/reiscontext, ongeldig maken
van gewijzigde voorstellen, expliciete toestemming, zichtbare ontvangstcontrole,
onzekerheid en hervatten zonder heruitvoering. De browserketen met Trust Anchor
is opgenomen in `npm run test:eap`. De bestaande suite bewaakt daarnaast mobiel,
tablet, desktop en RTL-overloop. Dit is geen volledige visuele goedkeuring van
alle Edge-schermen, animaties, toegankelijkheid of alle RTG-applicaties. Die
productreview blijft onderdeel van afronding; er wordt geen nieuwe Edge-architectuur
of extra AI-autonomie aan toegevoegd.


### Definitieve functionele omvang van Edge

De gebruikersketen is context herkennen → actie voorbereiden → exact akkoord →
veilig uitvoeren → resultaat bij de eigenaar verifiëren. Interne epochs, claims,
Trust Anchor en reconciliatie verschijnen niet als productuitleg of foutdetails.

| Situatie | Gebruikersmelding en gedrag | Lokale dekking |
| --- | --- | --- |
| Ontvangst bij reisbureau bewezen | Aanvraag ontvangen en succesvol opgeslagen; de reis is nog niet definitief geboekt | Echte mobiele bronverificatie |
| Antwoord of nameting ontbreekt | We controleren uw aanvraag; uitkomst onbekend; niets opnieuw versturen | Verloren browserantwoord, geweigerde nameting en heropenen |
| Voorbereiding geblokkeerd | Tijdelijk geblokkeerd; deze aanvraag is nog niet verstuurd; invoer blijft staan | Gestopte echte Rust-motor in mobiele keten |
| Toestemming ingetrokken of verlopen vóór uitvoering | Alleen bij exact overeenkomende terminale serverstatus: niet uitgevoerd, opnieuw voorbereiden vereist | Intrekking in echte browserketen; verloop en ontbrekend/afwijkend bewijs in clientproeven |
| Intrekking na zakelijke uitvoering | Uitvoering blijft feitelijk geregistreerd; intrekking is geen bewijs van annulering | Bestaande protocol-/domeinproeven |
| Trust Anchor blokkeert na akkoord | Onbekende uitkomst controleren, geen nieuwe aanvraag | Echte afzonderlijke processen, status na heropenen |

Een HTTP-foutcode is geen bewijs van afwezigheid van een zakelijk effect. Ook een
403 bij teruglezen na succesvolle uitvoering blijft onzeker. De client controleert
bij fouten de exacte actie-ID en invoerbinding; alleen `revoked`/`expired` zonder
opgeslagen akkoord, resultaat of uitvoeringsgeschiedenis onderbouwt “niet uitgevoerd”.
Bij ontbrekend bewijs blijft de aanvraag onzeker en wordt het voorstel nooit hergebruikt.

De statusmelding heeft `role=status`, `aria-live=polite` en `aria-atomic=true`.
Dit is een controle op de melding, geen volledige screenreader- of
WCAG-kwalificatie. Ook volledige serverstoringen en productieherstel over echte
externe leveranciers blijven binnen de open kwalificatiepunten vallen.


### Aanvullende routecontrole bij de herstelafronding

De inspectie onderscheidt de afgeschermde eerste reisaanvraaginsert van de
vervolgwriters: `reisbureau-aanvraag.js` roept de visumtaak en het dossier aan;
`reisbureau-eap.js:complete` schrijft daarna de neveneffectstatus. Die vervolgketen
vormt geen gezamenlijke transactie met een extern herstelbesluit. Ook inning,
reisbesluit en ketenopslag schrijven aan dezelfde reiscollectie via andere eigenaren.
De inventaris is daarom geen bewijs dat alle writers veilig kunnen blijven draaien
tijdens restore. Operationele quiescence en domein-eigen fencing blijven nodig;
geen vrijgave op basis van alleen de EAP-insertcontrole.

De archiefcontrole sluit een aparte opening: bewaarde live herstelgrenzen mochten
niet alsnog door bestanden uit het archief worden overschreven. De nieuwe
extractiecontrole weigert zulke archieven vóór enige databasevervanging.
