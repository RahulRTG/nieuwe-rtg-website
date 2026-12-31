# Edge — rustige meldingen vanuit echte bronnen

31 december 2026. Implementatie op `design/rtg-edge-definitief`, concept-PR #852. Dit is lokale implementatie- en toetsinformatie, geen releasekwalificatie of goedkeuring van alle schermen.

## Vorm en bediening

In rust zijn alleen de lips zichtbaar. Eén relevante update vormt tijdelijk een compacte capsule binnen de bestaande gereserveerde onderruimte. Geen permanente tekst, extra witte lijn of stapelende toastmeldingen. Ivoor en lijniconen geven contrast binnen licht, donker en bordeaux. De lips blijven Edge openen; de melding opent de bestaande broneigenaar. De gebruiker kan sluiten of via Escape terug naar de lips.

Een gewone melding verdwijnt na tien seconden; aanwijzen en toetsenbordfocus pauzeren dit. Een oproep blijft tot handelen, sluiten of beëindiging door de belbron. Een oproep heeft voorrang. Tekst wisselt niet onder een aangewezen of gefocuste knop. Er is geen afspeelwachtrij. De laatste veertig activiteiten blijven in deze paginasessie beschikbaar. Een andere sessie wist ze en maakt oude acties ongeldig.

Het bestaande instellingenmenu bevat **Edge meldingen**: Alleen belangrijk (standaard), Alle updates, Stil. Gewone widgetupdates en geslaagde taakwijzigingen verschijnen alleen bij Alle updates; inkomende post, berichten, oproepen en mislukte taakopslag tellen als belangrijk. Stil onderdrukt de capsule, niet de bestaande oproepbediening van de bron.

## Aangesloten bronnen

| Bron | Werkelijke aansluiting | Actie |
| --- | --- | --- |
| Actieve live widgets | Bestaande `desktop.widget.read`, vergelijking van gerenderde broninhoud, elke 60 seconden bij zichtbaar document | Bestaande app openen |
| RTmail | Geauthenticeerde `/api/member/rtmail/inbox`, elke 30 seconden | Bestaande RTmail openen |
| Berichten | `/api/comm/inbox`, ongelezen inkomend, niet gedempt en niet eigen laatste bericht | Bestaande Berichten openen |
| Dienstmeldingen | `/api/notifications`, ongelezen bronrecords | Activiteit bekijken |
| CollegaChat | Bestaande collega-eventhandler | Bestaand gesprek openen |
| TeamCall | Bestaande ring-, hangup- en leave-events | Bestaande oproepbediening openen |
| Ledenoproepen | Bestaande `rtg-call-state` gebeurtenis | Bestaande oproepbediening openen |
| Taken | Werkelijk opslagresultaat van `desktop.task.check` | Actiespoor bekijken |

De eerste inboxlezing is alleen een beginstand. Geen oude post aankondigen als nieuwe post. Gedempte en eigen gesprekken blijven stil. Netwerkfouten maken geen melding; 401/403 stopt die bron tot een sessiewijziging. Verzoeken hebben een timeout en worden afgebroken bij verlaten of wisselen van sessie.

Persoonlijke inboxpolling vereist een ledensessie, wordt uitgesloten in Foundation en wordt conservatief onderdrukt zolang een supplier-, office- of PDA-token is opgeslagen. Dit is nog geen fijnmazige selectie tussen gelijktijdige persoonlijke en zakelijke identiteiten. De afzonderlijke collega- en beleigenaren blijven hun eigen sessie gebruiken.

Dit werkt terwijl de applicatie open is. Het voegt geen achtergrondpush bij een gesloten browser toe. Alleen gemounte widgets met een bestaande live gegevensbron verversen automatisch. Een widget zonder gegevensbron krijgt geen verzonnen update. Bellen vereist de bestaande actieve belverbinding; de capsule start geen eigen verbinding, accepteert geen oproep en opent geen microfoon.

## Herbruikbare integratie

Een bestaande bron kan `window.RTGEdgeMoment.meld({ id, text, kort, soort, belangrijk, bellen, open })` gebruiken. Gebruik een stabiele gebeurtenis-ID (maximaal 256 tekens), een korte zichtbare tekst en een callback naar de bestaande bediening. `soort` kan `mail` of `bericht` zijn; `bellen` markeert een echte inkomende oproep. `annuleer(id)` beëindigt een oproepmelding; `zichtbaar(id)` laat de eigenaar bepalen of zijn eigen ringvenster tijdelijk verborgen mag worden. Bij ontbrekende Edge of een stille/onzichtbare capsule behoudt de bron zijn bestaande oproepbediening. De brug deelt dezelfde Edge alleen binnen dezelfde sessie en dezelfde origin.

## Bewijs en grenzen

- `test/edge-moment.e2e.js`: drie thema's, 320/390/1440 pixels, echte geslaagde en mislukte taakopslag, focus, timer, stilte, geen horizontale overflow en bereikbare lips.
- `test/edge-bronnen.e2e.js`: echt verzonden RTmail in wegwerpaccounts; werkelijk gewijzigde agenda; gecontroleerde collega- en beltransportevents door hun bestaande owners; geen automatische acceptatie; ophangen; voorkeur en sessiewissel. Een afzonderlijke inboxfixture toetst gedempte/eigen gesprekken, deduplicatie en geweigerde toegang. Dit is geen volledige externe telefonietest.
- Bestaande communicatie-, mobiele Edge-, werkblad-, widget- en belownerregressies blijven onderdeel van de controle.
- De beelden hieronder komen uit de werkende lokale browser met tijdelijke testgegevens. Ze zijn geen productiegegevens of ontwerptekeningen.

[Mobiele e-mailmelding](mail.png) · [Mobiele oproepmelding](oproep.png) · [Desktop licht](desktop.png)
