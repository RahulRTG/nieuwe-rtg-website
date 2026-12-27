# Datalek: wat te doen, en binnen hoeveel tijd

Dit is geen juridisch advies. Het is het draaiboek dat voorkomt dat de eerste
drie uur na een lek opgaan aan uitzoeken wie je moet bellen. Laat het door een
jurist nakijken voordat je live gaat.

De namen en nummers hieronder typ je niet met de hand in dit bestand: **Rahul
vraagt ze uit** op de technische pagina en zet ze op de goede plek. Hij verzint
er nooit een — een verzonnen telefoonnummer is hier het gevaarlijkste dat er
bestaat, want je ontdekt het pas op het moment dat je belt.

**De klok: 72 uur.** Vanaf het moment dat je *bekend bent* met het lek heb je
72 uur om het bij de Autoriteit Persoonsgegevens te melden (AVG art. 33). Die
klok loopt in het weekend gewoon door. Bij hoog risico moet je de betrokkenen
zelf ook informeren, en dan geldt "onverwijld" (art. 34).

---

## Wie doet wat

| Rol | Wie, en hoe bereikbaar |
|---|---|
| Beslisser (meldt of niet) | {{rolBeslisser}} |
| Techniek (dicht het gat) | {{rolTechniek}} |
| Communicatie naar leden | {{rolCommunicatie}} |
| Jurist / DPO | {{rolJurist}} |

Eén beslisser. Bij twijfel meldt die; een melding die achteraf niet nodig bleek
kost niets, een gemiste melding kost een boete.

---

## Stap 1 -- eerst stoppen, dan begrijpen (eerste uur)

Het gat dichten gaat voor het onderzoek. Bewijs verzamelen mag niet betekenen
dat het lek blijft lopen.

- Zet de betrokken functie uit met de functieschakelaars op de technische
  pagina, of schakel de zekering om. Dat is sneller dan een deploy.
- Trek sessies in als tokens gelekt kunnen zijn.
- Is een sleutel gelekt, vervang dan alleen die ene, op de manier die er
  hieronder bij staat. **Nooit alleen de waarde in de secrets manager
  overschrijven:** met een andere `RTG_ENC_KEY` komt de app niet meer op, met een
  andere `RTG_VAULT_KEY` logt niemand meer in op zijn e-mailadres.
- **Niets weggooien.** Geen logs opschonen, geen "opruimen". Draai de
  bewaartermijn-veger niet. Wat je nu wist, kun je straks niet meer uitleggen.

### Een gelekte sleutel vervangen

Voor alle drie geldt:

- **Bewaar de oude sleutel offline.** Back-ups van voor de wissel gaan nergens
  anders mee open.
- **Wat al gekopieerd is, blijft leesbaar** met de oude sleutel. Vervangen
  beschermt alleen wat er vanaf nu staat. Neem dat mee in stap 3.
- Draai de commando's in de omgeving van de app (dezelfde sleutels, datamap en
  database) en als de gebruiker van de app. Hoe dat gaat, en hoe de app stil gaat en
  weer start, hangt af van de installatie. "App stil" is op **elke** server.

  | | commando `npm run <naam> -- <optie>` wordt | app stil | app (her)starten |
  |---|---|---|---|
  | Zonder Docker | `npm run <naam> -- <optie>` | `systemctl stop rtg` | `systemctl restart rtg` |
  | Publieke Docker-server (via `live.sh`) | `sh scripts/docker/live.sh beheer <naam> <optie>` | `sh scripts/docker/live.sh stop-app` | `sh scripts/docker/live.sh start-app` |
  | Lokale Docker-installatie | `docker compose run --rm app node scripts/<naam>.js <optie>` | `docker compose stop app` | `docker compose up -d --force-recreate app` |

  De laatste kolom vervangt ook een app die al draait. Dat is nodig: een draaiende
  app houdt de sleutels waarmee hij is gestart.

  Gebruik op een publieke server nooit de kale `docker compose`: die mist het
  uitgerolde image en de instellingen uit `deploy/live.env`. De secrets manager is
  daar het bestand achter `RTG_ENV_FILE`, normaal `.env.productie`.
- Een nieuwe sleutel maak je met `openssl rand -hex 32`.
- Maak na elke wissel een nieuwe sleutelset (`npm run live:sleutelset`). De vorige
  kent de nieuwe sleutel niet, dus een back-up van vanaf nu gaat er niet mee open.

Weet je niet welke gelekt is, doe dan `RTG_SECRET_KEY` eerst: daar kan een ander
zich mee aanmelden. De andere twee openen alleen gegevens die hij al heeft.

#### `RTG_SECRET_KEY` -- wie hem heeft, kan zich als elk lid aanmelden

1. Alleen als uitgegeven codes (cadeaukaarten, instapkaarten, toegangscodes)
   moeten blijven werken: zet er een eigen zegelsleutel voor in de secrets
   manager, `RTG_BEARER_RING=zegel1:<nieuwe sleutel>,geheim`. App stil, en dan,
   **nog met de oude `RTG_SECRET_KEY`**:

   ```bash
   node scripts/bearercode-herseal.js --uitvoeren --roteer --bevestig=HERZEGEL-BEARERCODE-V2
   ```

   Op de publieke Docker-server:

   ```bash
   sh scripts/docker/live.sh beheer bearercode-herseal --uitvoeren --roteer --bevestig=HERZEGEL-BEARERCODE-V2
   ```

   Laat `RTG_BEARER_RING` daarna staan. Heb je hier geen tijd voor, sla het dan
   over: die codes gaan niet meer open en moeten opnieuw worden uitgegeven.
2. App stil. Zet de nieuwe `RTG_SECRET_KEY` in de secrets manager.
3. Rond af op een server, met de oude sleutel erbij (typ of plak hem; hij komt
   niet in beeld):

   ```bash
   read -rs RTG_SECRET_KEY_OUD && export RTG_SECRET_KEY_OUD
   npm run sessiesleutel -- --afronden
   unset RTG_SECRET_KEY_OUD
   ```

   Op de publieke Docker-server is de middelste regel
   `sh scripts/docker/live.sh beheer sessiesleutel --afronden`; de oude sleutel gaat
   vanzelf mee. Lokaal: `docker compose run --rm -e RTG_SECRET_KEY_OUD app node
   scripts/sessiesleutel.js --afronden`.
4. Start de app. `npm run sessiesleutel` hoort te zeggen: "Niets staat dicht
   door een andere sleutel". Daarboven staat hoeveel leden een nieuw codewoord of
   nieuwe sleutelwoorden nodig hebben, en hoeveel schoolpeilingen gestopt zijn.

| Wat eraan hangt | Na de wissel |
|---|---|
| Inloggen van leden | Iedereen is uitgelogd en logt opnieuw in. Wachtwoorden en passkeys blijven werken |
| Sessies van kantoor, zaken en gasten | Lopen gewoon door, ook die van een indringer, tot stap 3 ze sluit |
| Nieuwe aanvragen, en het wissen van een account | Staan dicht tot stap 3. Een oud verzoek dat opnieuw wordt verstuurd, telt daarna als een tweede aanvraag |
| Interne post (RTMAIL) | Oude berichten zijn geblokkeerd tot stap 3. Zonder de oude sleutel blijven ze dat |
| Het stille codewoord | Slaat geen alarm meer. **Vraag de leden om een nieuw**; de app zegt het ook |
| Inloggen met sleutelwoorden | Werkt niet meer. Het lid logt in met zijn wachtwoord en stelt de vier woorden opnieuw in |
| Een lopend beraad | Een stem die al is uitgebracht telt mee, maar het lid ziet hem niet meer en kan hem niet meer wijzigen. Wie nog niet stemde, kan dat gewoon |
| Een lopende schoolpeiling die al antwoorden had | Neemt geen antwoorden meer aan. De school zet een nieuwe uit |
| Uitgegeven codes | Gaan niet meer open, behalve na stap 1 |
| Links en codes die nog openstaan: e-mail bevestigen, een ander mailadres, een bezorgcode | Vervallen. Vraag een nieuwe aan |
| Een beperking die een lid op een toestel zette | Geldt niet meer voor dat toestel. Het lid zet haar opnieuw |
| Het merk van een werkruimte | Toont de standaardstijl tot je het op de technische pagina opnieuw zet |
| Stadsdozen | Nemen geen update meer aan tot elke doos een nieuwe sleutel heeft (kantoor, Stad) |
| Het auditanker, zonder eigen `RTG_ANKER_SIGN_KEY` | Geeft alarm, en de tweede machine weigert nieuwe blokken. Zet een eigen `RTG_ANKER_SIGN_KEY` en geef de ontvanger een nieuwe, lege `RTG_ANKER_MAP`. Bewaar de oude map: dat is het bewijs tot hier |

Wat vervangen niet terugdraait: wie de oude sleutel **en** een kopie van de database
heeft, kan uitrekenen wie wat stemde, ook in gesloten en gevoelige beraden, en kan
gokken op de sleutelwoorden van leden. Neem dat mee in stap 3.

#### `RTG_VAULT_KEY` -- opent namen, e-mail, telefoon en dossiers

Deze waarde vervang je **niet**. Er komt een nieuwe sleutel naast, en alles gaat
daarheen over.

1. Op een server; zonder PostgreSQL eerst de app stil:

   ```bash
   npm run kluisbeheer -- --roteer
   ```

   Weigert hij omdat er een rij niet opengaat, zoek dan eerst uit of er een sleutel
   ontbreekt. Is de rij echt beschadigd, dan gaat het met `--laat-onleesbaar` erbij
   toch door. Die waarde blijft staan zoals hij is, en de oude sleutels blijven in de ring.

2. Doe wat het commando daarna opsomt: een kopie van `vault.ring` bij de andere
   sleutels, en dezelfde ring op elke andere server. Staat `RTG_VAULT_RING` in de
   secrets manager, dan moet de nieuwe ring dáárin, want die gaat voor het
   bestand. (Her)start de app, op elke server. In Docker staat `vault.ring` in het
   volume van de app; `npm run live:sleutelset` neemt hem mee.
3. **Met PostgreSQL is er dan nog niets overgezet.** Dat kan pas als elke server
   de ring heeft, anders leest er een zijn eigen leden niet meer. Draai nu, met de
   app aan, op elke server:

   ```bash
   npm run kluisbeheer -- --migreer
   ```

4. `npm run kluisbeheer` hoort te zeggen: "De kluis is rond".

Het commando weigert `--roteer` als er een rij is die met geen enkele sleutel opengaat,
en ook `--migreer` als `RTG_VAULT_RING` een sleutel uit `vault.ring` mist. Dan is meestal
een eerdere rotatie niet overgenomen; het commando zegt wat er in `RTG_VAULT_RING` moet.

Wat niet te vervangen is: de zoekcode waarmee een e-mailadres of telefoonnummer
bij inloggen wordt gevonden. Die blijft aan `RTG_VAULT_KEY` hangen. Wie de oude
sleutel en een kopie van de database heeft, kan dus nagaan of een adres dat hij
al kent lid is. Namen haalt hij er niet uit. Het inloggeheim van een klant met
SSO blijft onder de oude sleutel liggen tot het vernieuwd is: laat die klant bij
zijn provider een nieuw geheim maken en zet dat.

#### `RTG_ENC_KEY` -- opent de opslag: database, documenten, foto's

1. Zet in de secrets manager de nieuwe sleutel in `RTG_ENC_KEY` en de oude in
   `RTG_ENC_RING` (staat daar al iets, zet hem er dan met een komma voor).
   Herstart. Alles blijft leesbaar en wat nieuw is, ligt onder de nieuwe sleutel.
2. App stil. Op elke server:

   ```bash
   npm run opslagsleutel -- --hersleutel
   ```

   Dit mag onderbroken worden; nog eens draaien gaat verder waar het ophield.
3. Start de app en tel na met `npm run opslagsleutel`. Zegt dat op elke server
   "RTG_ENC_RING mag leeg", maak hem dan leeg bij de volgende herstart. Zegt het
   "MOET BLIJVEN STAAN", laat hem dan staan; de reden staat erbij.

Wat niet overgaat: bewijsarchieven (`.rtga`, `.rtge`) en back-ups. Die houden de
oude sleutel. Een waarde die met geen enkele sleutel opengaat, blijft liggen en
staat in de uitvoer.

## Stap 2 -- vastleggen wat je weet (eerste dag)

Schrijf mee vanaf minuut één, in een apart document buiten het systeem:

- Wanneer begon het, wanneer ontdekt, door wie, hoe?
- Welke gegevens: alleen codenamen, of ook namen en e-mailadressen uit de kluis?
  Dat verschil bepaalt het risico. Codenamen alleen is pseudonimisering die
  standhield; namen erbij is een identiteitslek.
- Hoeveel betrokkenen, bij benadering. Een schatting mag; nietsweten niet.
- Wat is er inmiddels aan gedaan?

Bronnen die hierbij helpen: het inzagejournaal (wie keek in de identiteitskluis
-- `/api/techniek/status`, veld `inzage`), het beveiligingslogboek, de
verzoeklog, en het auditlogboek van de boardroom.

## Stap 3 -- melden of niet (binnen 72 uur)

**Melden aan de AP** tenzij het lek waarschijnlijk *geen* risico oplevert voor
de betrokkenen. Codenamen zonder namen, of goed versleutelde gegevens waarvan
de sleutel niet mee is, kunnen zo'n geval zijn. Leg vast waarom je niet meldt --
die afweging moet je later kunnen tonen.

Melden kan bij de Autoriteit Persoonsgegevens (autoriteitpersoonsgegevens.nl).
Een eerste melding met onvolledige informatie mag; je vult later aan.

**Ook de betrokkenen informeren** bij hoog risico: namen, adressen, paspoortdata,
betaalgegevens of zorggegevens op straat. Schrijf in gewone taal: wat er is
gebeurd, welke gegevens, wat zij nu zelf kunnen doen, en waar ze terechtkunnen.
Geen juridisch jargon, geen bagatelliseren.

## Stap 4 -- erna

- Registreer het lek in het interne register (ook als je niet gemeld hebt --
  dat is verplicht, art. 33 lid 5).
- Wat maakte dit mogelijk, en wat verandert er zodat het niet terugkomt?
- Als een test dit had kunnen vangen: schrijf die test. Dat is de enige manier
  waarop een incident zich terugbetaalt.

---

## Vooraf regelen (nu, niet straks)

- [ ] Alle vragen van Rahul beantwoord (`npm run golive` telt wat er nog openstaat)
- [ ] Iemand aangewezen die 's nachts bereikbaar is
- [ ] Dit draaiboek een keer ingevuld uitgeprint of opgeslagen buiten het systeem —
      tijdens een lek is de server precies het ding dat je misschien niet vertrouwt
- [ ] Verwerkersovereenkomst met elke partner die klantdata ziet -- zij zijn
      verwerker, en moeten een lek *bij jou* melden, niet zelf afhandelen
- [ ] Intern register aangelegd (een spreadsheet volstaat)
- [ ] Dit draaiboek een keer droog doorgelopen met de betrokkenen
