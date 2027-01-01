# RTG Authority Engine

**Van toegang modelleren naar bevoegdheid modelleren.**

> Toegang: *"Rahul mag Finance in."*
>
> Bevoegdheid: *"Rahul mag namens RTG Nederland facturen bekijken en betalingen
> tot € 25.000 klaarzetten; hij mag ze niet zelfstandig uitvoeren; dit geldt tot
> 31 december; boven € 10.000 is een recente passkeybevestiging nodig; elke
> handeling wordt vastgelegd."*

Dit is een **richtingsdocument**, zoals `AFSPRAAK.md`, `EXECUTIE.md` en
`BENOEMING.md`. Per onderdeel staat erbij of het **staat**, **een stap weg** is,
**een besluit vraagt** of **jaren weg** is. De opdracht kwam van de eigenaar op
23 september 2026, in 66 punten; ze staan in par. 4 allemaal, naast de meting.

`BENOEMING.md` blijft gelden en wordt hier het **Foundation-profiel** van een
RTG-breed begrip. `CONTROLPLANE.md` (wie mag een economische handeling),
`KANTOORMACHT.md` (wat een medewerker van RTG mag), `EXECUTIE.md` (hoe een
handeling wordt uitgevoerd) en `MENSNETWERK.md` (wie namens een mens handelt)
worden hier niet overgedaan: deze laag knoopt ze aan elkaar.

---

## 0. Wat al gebeurd is (P0 en P0b, 23 september 2026)

Twee reparaties gingen vóór het ontwerp, omdat ze vandaag schade kunnen doen:

| | wat | stand |
|---|---|---|
| P0 | een ledenbalie-zetel kon door ELK boardroomlid worden uitgedeeld (alleen het scherm verborg de knop); nu alleen de eigenaar, met een verse passkey en een auditregel. Boardroomtoegang intrekken vraagt dezelfde passkey als geven. Twee schermen lazen de vraag om een passkey als "uitgelogd" en zijn gerepareerd. | staat |
| P0b | zeven auditregels schreven een naam die de aanroeper zelf in het verzoek typte als degene die de handeling deed (pasprijs, partnervergoeding, ledenvoordeel, AI-dataset-export, zaakabonnement, RTG Stad, rolwijzigingen in een werkruimte). De actor komt nu uit de sessie. Twee bestaande toetsen eisten het oude gedrag en zijn omgedraaid. | staat |

Die tweede is de leerzaamste: **een spoor waarin de dader zijn eigen naam typt, is
geen spoor** -- en het stond op zeven plekken, waarvan twee door een toets werden
beschermd. Het ontwerp hieronder begint daarom bij de vraag WIE, niet bij de vraag
WAT.

---

## 1. De meting

Drie metingen op 23 september 2026, over de hele `server/`-boom. Samengevat:

### 1.1 Er is geen beslispunt, er zijn er zeven

Er bestaat geen enkele `can(subject, action, resource, context)`. Wel zeven
gedeeltelijke:

| beslispunt | waar | wat het beslist | stand |
|---|---|---|---|
| AI-allowlist | `server/kern/stuur/beleid.js` (`beleidVoor`) | welke paden de AI mag, niet-genoemd is dicht | staat, alleen voor de AI |
| acht uitkomsten | `server/kern/commercie/besluit.js` (`beslis`) | een economische handeling, met `ONBEKEND` ≠ `WEIGEREN` | een stap weg: de motor is echt, maar hij hangt aan EEN route (`/api/office/bank/incasso`) |
| machtskaart | `server/kern/commercie/rechten.js` | nominaal naast effectief | een stap weg: leest, verleent niets |
| voornemen | `server/kern/commercie/voornemen.js` | plan → keuring → uitvoering | een stap weg: 2 kantoorroutes |
| eigen vergunning | `server/kern/bevoegdheid/` | mag RTG ZELF dit (bankrail, e-geld) | staat, ander onderwerp |
| frictie | `server/kern/frictie/motor.js` | hand / assist / auto | een stap weg: alleen in RTG Command |
| toegangsklassen | `server/kern/mutatiecontract/klassen.js` | zes klassen per route | een stap weg: gemeten, niet afgedwongen |

Daarnaast **vijf gezagsvocabulaires** (`GEZAG.json`) en een noemer van vier treden
eroverheen (`GEZAGSNOEMER.json`: geen / tonen / klaarzetten / uitvoeren), en de
huisregel INT-01: **er komt geen zesde**.

### 1.2 Er is geen afdwingpunt, er zijn er tientallen

- **16 poortfuncties** op de router (`auth`, `officeAuth`, `supplierAuth`,
  `boardroomAuth`, `balieAuth`, `techAuth`, `scimAuth`, `gezinsPoort` -- die laatste
  zeven keer gedefinieerd -- en meer), plus `kluisAuth` en `naamAuth`.
- **26 gezagsfuncties BINNEN handlers** (`HANDLERWACHT.json`): `werkPoort` (92
  routes), `poort` (86), `familieVan` (60). Dat is al relatiegebaseerde toegang
  (ReBAC), alleen verspreid.
- **Default-deny bestaat, maar alleen tijdens het toetsen**: `bewakersketen`,
  `routedekking`, `handlerwacht` (0 onbewaakt van 624 schrijfroutes),
  `ROLPROEF.json` (3884 routes, 0 open), `IDOR.json` (1623 routes, 0 doorbraak). Op
  de draaiende server weigert niets een route omdat hij geen poort heeft.
- **Buiten HTTP**:
  - de AI speelt een handeling af als intern HTTP-verzoek met het token van de
    gebruiker, dus elke poort draait opnieuw (staat);
  - de ledenstream toetst elke schrijfactie opnieuw (staat);
  - de kantoor- en leveranciersstream alleen bij het openen (een stap weg);
  - `/media/:naam` heeft **geen enkele toegangscontrole**: het rust op een naam van
    128 bits willekeur en wordt een jaar lang `public` gecachet (vraagt een besluit,
    par. 6);
  - 61 achtergrondtaken draaien als "het systeem", zonder het onderwerp opnieuw te
    toetsen (jaren weg voor taken die namens iemand handelen).

### 1.3 Er is geen lidmaatschap, er zijn er elf

Elf losse opslagplaatsen die elk "hoort bij" betekenen -- werkruimteleden,
rolvensters, dienstverbanden, de sleutelbos van het ene account, leverancierspersoneel,
boardroomtoegang, baliezetels, RTFOS-zetels, schoolrollen, SCIM-groepen, het
tenantregister -- met **vier** levenscycli ertussen. De rest is een lijst of een vlag.

### 1.4 Wat er onverwacht goed staat

Dit huis heeft meer dan het zelf weet:

- **identiteit**: een kluis gebonden aan tabel, kolom en rij; vijf
  zekerheidsstanden die bij elke lezing worden uitgerekend en nooit hoger dan het
  zwakste bewijs (`server/kern/identiteit/vertrouwen.js`); daarnaast A3 en 18+
  (`server/kern/volwassen.js`); passkeys met elf zware handelingen; TOTP;
  toestelbinding;
- **organisatie**: concern, entiteit, vestiging, afdeling met een dekkingsladder
  (`server/kern/concern/scope.js`), SCIM en SAML per organisatie, en een brug van
  een IdP-groep naar een rol (`server/kern/tenant/brug.js`);
- **tijdelijk en in nood**: vier zware rechten met een maximum in minuten, en
  noodtoegang met een reden, een uur en een journaalregel
  (`server/kern/command/toegang.js`); bijstand die op de klok verloopt;
- **delegatie**: de machtiging mens-namens-mens met een berekende stand, een
  NOOIT-lijst en een simulatie van het verschil (`server/kern/vertegenwoordiging/`);
- **vier ogen**: het lijf bevroren, verzoeker ≠ bevestiger, tien minuten
  (`server/kern/kantoor/tweedehandtekening.js`) -- maar voor twee handelingen;
- **audit**: een hashketen onder het inzagejournaal, 730 dagen, en een journaal
  dat weigert als het spoor niet vaststaat.

### 1.5 Wat er aantoonbaar ontbreekt

- **geen gegevensklasse per veld** (bevestigd; `KANTOORMACHT.md` zegt het al);
- **geen onderscheid tussen lezen en exporteren**; `/api/office/export.csv` liet
  geen enkel spoor na (gerepareerd: B1, en fase 6 in par. 5f);
- **geen machtigingsversie in het token** (`userId.exp.issued.sid`): intrekken
  bestaat per sessie en per account, niet per recht;
- **geen offboarding**: `server/kern/concern/employment.js` verwijst naar een
  `offboarding.js` die niet bestaat; alleen de SCIM-weg ruimt echt op;
- **geen toegangsreview, geen slapende rechten, geen historie van rechten**
  (alleen bestuurders en volmachten hebben een tijdlijn);
- **geen externe verankering** van de auditketen (`server/lib/keten-anker.js` staat
  er, maar is niet in bedrijf);
- **vier ogen faalde open** in `server/kern/appstore/vierogen.js`: zonder identiteit
  aan beide kanten liet hij door met graad `onbekend`. Dicht sinds 23 september 2026
  (par. 6, B2).

---

## 2. Correcties op de opdracht

De opdracht is juist in zijn richting. Vijf dingen erin zouden, letterlijk gebouwd,
tegen een regel van dit huis lopen, of zijn al anders opgelost.

### 2.1 Geen zesde gezagsvocabulaire -- de motor VERVANGT, hij komt er niet bij

Punt 7 vraagt interne handelingen (`READ`, `CREATE`, `EDIT`, `PREPARE`, `APPROVE`,
`EXECUTE`, `EXPORT`, `SHARE`, `DELETE`, `ADMIN`) naast de vier treden van de UI. Dat
is juist, en het is precies de vorm die al bestaat: de noemer
(`GEZAGSNOEMER.json`) is de UI-kant, en een HANDELING is geen trede maar een
werkwoord. Het gevaar zit in de vijf vocabulaires die er al zijn: een zesde
ernaast is wat INT-01 verbiedt. De motor wordt daarom gebouwd als de plek waar de
vijf **naartoe verhuizen**, en elke vocabulaire die verhuist verdwijnt uit
`GEZAG.json`. Het getal daar mag alleen dalen. Zie besluit A1.

### 2.2 Eén grammatica, geen tabel met alle rechten

Punt 66 (*"één RTG Authority Engine"*) klopt voor de **grammatica** en niet voor
de **inhoud**. Een recht is een werkwoord van een DOMEIN -- `casus.beheren`,
`invoice.read`, `stad.beheren` -- en die delen niets (`CAPABILITEIT.json`: 21
woordenlijsten, 91% van de leden in precies één). De motor bezit:

- wie iemand is (principal),
- waar iemand hoort (orggraaf en benoeming),
- onder welke voorwaarden (beleid, context, tekengrens),
- het besluit en het spoor.

Het domein bezit zijn eigen werkwoorden en verklaart ze bij de motor, zoals
`server/kern/appstore/machtigingen.js` dat al doet: met een doel en een grens.
`CONCERN.md` zegt *er komt geen derde rechtenmodel*; de motor is geen derde maar de
laag waar de twee die er zijn (`server/bedrijf/rollen-register.js` en de
RTFOS-`RECHTEN`) in opgaan.

### 2.3 RBAC, ABAC en ReBAC bestaan al -- alleen niet op een plek

Rollen als bundels van werkwoorden (RBAC): `rollen-register.js`, 18 werkwoorden,
14 rollen. Voorwaarden (ABAC): de uitgavegrens per stad, het werkvenster van een
werkgever, de stadsstand. Relaties (ReBAC): `familieVan`, `werkPoort`, de voogd.
Wat ontbreekt is niet het model maar de **ene vraag** waar ze samen antwoorden.

### 2.4 Rahul is al een doorsnede -- maar nog geen identiteit

Punt 22 (*user capability ∩ agent capability ∩ purpose ∩ data policy*) staat voor
een groot deel: de AI speelt elke handeling af met het token van de gebruiker, dus
hij kan nooit meer dan die gebruiker, en `beleid.js` versmalt daarbinnen. Wat
ontbreekt is punt 23: in het spoor staat de gebruiker en niet de agent. Alleen
`ai:onderzoeker` in `server/kern/service/onderzoeker.js` heeft een eigen naam.
Punt 24 (geen impersonatie) botst daarmee met hoe het vandaag werkt -- de AI
doet het verzoek ALS de gebruiker. Zie besluit A5.

### 2.5 Namen

Gemeten over `server/`, 23 september 2026:

| begrip | naam | waarom |
|---|---|---|
| lidmaatschap / aanstelling | **`benoeming`** | vrij in de code; `BENOEMING.md` gebruikt het al, en de Foundation wordt een profiel ervan |
| organisatiegraaf | **`orggraaf`** | vrij (0 treffers) |
| beleidsbeslisser (PDP) | **`beleidsmotor`** | vrij (1 treffer, in tekst) |
| financieel mandaat | **`tekengrens`** | `mandaat` is de AI-speelruimte, `bevoegdheid` is de vergunning van RTG zelf |
| recht (werkwoord) | blijft **`recht`** per domein | de motor krijgt geen eigen woordenlijst |
| NIET gebruiken | `policy` (waardebeleid), `capability` (128 bestanden), `machtiging` (vier betekenissen), `lidmaatschap` (de pas van een lid), `organisatie` (school), `delegatie` (privékantoor) | |

---

## 3. Het model

```
                 PRINCIPAL  (mens · agent · dienst · apparaat)
                     │
                 ORGGRAAF   (projectie over concern, tenant, werkruimte, RTFOS)
                     │
                 BENOEMING  (voorgesteld → aanvaard → actief → opgeschort → ingetrokken / verlopen)
                     │
       ┌─────────────┼──────────────┐
      ROL         RECHT          TEKENGRENS
   (bundel)   (werkwoord van   (bedrag · tweede hand ·
               een domein)       stap-op)
       └─────────────┼──────────────┘
                     │
               BELEIDSMOTOR   kan(principal, handeling, object, context)
                     │         → een van de acht uitkomsten, MET de opbouw
       ┌─────────────┼──────────────┐
     HTTP        STREAM/JOB      AGENT/EXPORT     (afdwingpunten)
       └─────────────┼──────────────┘
                     │
                   SPOOR   (hashketen; actor uit de sessie, nooit uit het verzoek)
```

Vijf keuzes die het model dragen, elk met een bestaand voorbeeld:

1. **De orggraaf is een PROJECTIE, geen tabel.** Hij leest concern, tenant,
   werkruimte en RTFOS en bezit er niets van -- de vorm van
   `server/kern/levensgraaf/graaf.js`. Een `organisaties`-tabel ernaast is de
   `Asset`-fout.
2. **Een benoeming heeft een BEREKENDE stand** (de vorm van
   `server/kern/vertegenwoordiging/machtiging.js`): alleen gebeurtenissen worden
   bewaard, de stand wordt bij elke vraag uitgerekend. Een verlopen rol is dus nooit
   "vergeten te beëindigen".
3. **Het besluit is een van de acht uitkomsten van `besluit.js`**, niet ja of nee,
   en draagt zijn opbouw: via welke benoeming, welke rol, welke voorwaarde. Zo is
   *"waarom mag deze persoon dit?"* (punt 59) geen tweede systeem maar het besluit
   zelf.
4. **Een vereiste is een filter en geen rol** (de vorm van
   `server/kern/persoonseis.js`): een verlopen VOG of een ontbrekende stap-op houdt
   de handeling tegen, niet de benoeming.
5. **Intrekken verhoogt een versie.** Het token krijgt een machtigingsversie per
   principal; een intrekking verhoogt die, en elk afdwingpunt -- ook een open stream
   -- vergelijkt hem. Dat is punt 30, en het is de enige manier waarop punt 17 en 29
   (onmiddellijk, overal) waar kunnen zijn zonder bij elk verzoek alles opnieuw te
   rekenen.

---

## 4. De 66 punten naast de meting

| # | punt | wat er staat | stand |
|---|---|---|---|
| 1 | P0: baliezetels, stap-op, audit, intrekken | par. 0 | **staat** |
| 2 | gedeelde kantoorcode weg als autorisatie | de code maakt nog steeds blijvend personeel | een stap weg (fase 2) |
| 3 | Office Membership als object | `benoeming`, in `BENOEMING.md` al uitgewerkt | een stap weg |
| 4 | functie ≠ bevoegdheid | `rollen-register.js` doet dit al (rol = bundel werkwoorden) | staat in WorkOS, een stap weg elders |
| 5 | RBAC + ABAC + ReBAC | alle drie aanwezig, verspreid (par. 2.3) | een stap weg |
| 6 | kamers apart autoriseerbaar | 26 kamers, één deur | een stap weg |
| 7 | expliciete handelingen intern | werkwoorden per domein + noemer voor de UI (par. 2.1) | een stap weg |
| 8 | bescherming per veld | geen gegevensklasse per veld; wel een veldlijst voor de balie en de AI | jaren weg als algemeen, een stap weg per dossier |
| 9 | financiële tekengrenzen | per stad in RTFOS; commerce-grenzen hard in code | een stap weg, per organisatie vraagt een besluit |
| 10 | scheiding van taken | drie conflicten GEMELD in `scope.js`, niet afgedwongen | een stap weg |
| 11 | vier ogen op beleid | twee handelingen; `vierogen.js` faalt open | een stap weg (en een reparatie, par. 6) |
| 12 | boardroom geen superrol | boardroom = ~100 routes in één keer | een stap weg |
| 13 | eigenaar geen dagelijkse superuser | de eigenaar komt via de envelop overal door | vraagt een besluit (A2) |
| 14 | just-in-time rechten | `command/toegang.js`: vier rechten met een maximum in minuten | staat in Command, een stap weg elders |
| 15 | delegatie | `vertegenwoordiging/` (mens-namens-mens), bijstand | staat; vakantiedelegatie is een stap weg |
| 16 | noodtoegang | reden, een uur, journaal in `command/toegang.js` | staat in Command |
| 17 | universele intrekking | per sessie en per account, niet per recht | een stap weg (versie, par. 3.5) |
| 18 | offboarding als één workflow | `offboarding.js` bestaat niet; SCIM ruimt wel op | een stap weg |
| 19 | rechten met tijdsgrens | rolvensters in `bedrijf/rollen.js` verlopen vanzelf | staat in WorkOS |
| 20 | contextafhankelijke rechten | werkvenster, stadsstand, toestelbinding | een stap weg |
| 21 | DLP: lezen ≠ exporteren | geen onderscheid; export zonder spoor | een stap weg |
| 22 | Rahul = doorsnede | het token van de gebruiker + `beleid.js` (par. 2.4) | staat grotendeels |
| 23 | agent heeft eigen identiteit | alleen `ai:onderzoeker` | een stap weg, vraagt besluit A5 |
| 24 | geen impersonatie | de AI handelt vandaag ALS de gebruiker | vraagt besluit A5 |
| 25 | beleidsmotor (PDP) | zeven gedeeltelijke (par. 1.1) | een stap weg |
| 26 | afdwingpunten overal | HTTP ja, ledenstream ja, kantoorstream en taken nee | een stap weg |
| 27 | default deny | alleen in de toetsen | vraagt besluit A3 |
| 28 | fail closed | `besluit.js`, `noteerVast` en sinds 23 september 2026 `vierogen.js` (par. 6, B2) | **staat** |
| 29 | realtime intrekken | ledenstream ja, kantoorstream nee | een stap weg |
| 30 | machtigingsversies | niet in het token | een stap weg |
| 31 | audit op rechtenwijzigingen | na P0b wie, niet altijd oud/nieuw | een stap weg |
| 32 | audit op gevoelige lezingen | balie en kluis ja, met hashketen | staat voor leden |
| 33 | reden bij inzage | balie, werkruimte (`REDEN_NODIG`) | staat |
| 34 | toegangsreviews | de review in `kern/beleidsmotor/`, met reden en journaal (par. 5g) | **staat** |
| 35 | slapende rechten | `kern/beleidsmotor/slapend.js`: een datum per zetel, 90 dagen (par. 5g) | **staat** |
| 36 | rechtensimulator | voor machtigingen (`vertegenwoordiging/simulatie.js`) | staat voor één soort |
| 37 | beleidssimulator | Command-simulatie in de schaduw | een stap weg |
| 38 | schaduwbeleid | `commercie/schaduw.js` met rijpheidseis | **staat** |
| 39 | rolpakketten | 14 vaste rollen in WorkOS | staat |
| 40 | eigen rollen | niet mogelijk | vraagt een besluit (A4) |
| 41 | organisatie-eenheden met overerving | dekkingsladder in `scope.js`, geen overerving van rechten | een stap weg |
| 42 | grenzen tussen bedrijven | tenant en concern | staat |
| 43 | franchise-isolatie | alleen documenten (`SOEVEREIN.md`) | jaren weg |
| 44 | externe identiteiten | codes per soort (partner, vrijwilliger, donateur) | een stap weg |
| 45 | data rooms | niets | jaren weg |
| 46 | machine-identiteiten | zes losse soorten, geen gedeeld type | een stap weg |
| 47 | minimale rechten voor processen | taken draaien als "het systeem" | jaren weg |
| 48 | SCIM | `server/scim/` | **staat** |
| 49 | SSO en federatie | SAML en OIDC | **staat** |
| 50 | passkeys voor bevoorrechte rollen | verplicht voor beide handtekeningen onder een geldhandeling van het kantoor (25 sep 2026, KANTOOR.md par. 14); verder niet per rol | staat voor geld |
| 51 | stap-op naar risico | per handeling (`ZWARE_ACTIES`), niet per bedrag | een stap weg |
| 52 | beheerde apparaten | toestelbinding voor leden | een stap weg |
| 53 | locatie als signaal | werkplekzone voor personeel | staat in één domein |
| 54 | dubbele controle op beleidswijziging | alleen de bankschakelaar | een stap weg |
| 55 | beschermde rollen | eigenaar, overdracht vraagt wachtwoord én passkey | staat voor één rol |
| 56 | geen stille escalatie | P0 en P0b sloten er twee | een stap weg |
| 57 | waarom heeft iemand toegang | het besluit met zijn opbouw (par. 3.3) | een stap weg |
| 58 | toegangsgraaf | offline: `KANTOORMACHT.json`, bewakerskaart | een stap weg |
| 59 | "waarom mag X dit?" | par. 3.3 | een stap weg |
| 60 | "wie mag hierbij?" | niets op objectniveau | jaren weg |
| 61 | impactanalyse van beleid | Command-simulatie | een stap weg |
| 62 | giftige combinaties | drie conflicten gemeld; leverancier + IBAN + betalen niet | een stap weg |
| 63 | minimale rechten voorstellen | niets | een stap weg na 35 |
| 64 | historie van rechten | alleen bestuurders en volmachten | jaren weg |
| 65 | bewijsexport voor auditors | niets (het CI-bewijsboek is iets anders) | een stap weg |
| 66 | één Authority Engine | dit document | een stap weg, in fasen |

---

## 5. Bouwvolgorde

Elke fase is afzonderlijk te mergen, loopt eerst **in de schaduw** (`schaduw.js`,
rijpheidseis 200 waarnemingen en 7 dagen) en schakelt pas daarna om. Niemand
verliest stil een recht en niemand krijgt er stil een bij: elke fase vergelijkt
per persoon de effectieve rechten vóór en ná, en meldt elke afwijking.

| fase | inhoud | hangt af van |
|---|---|---|
| 0 | P0 + P0b | **klaar** |
| 1 | **de beleidsmotor in de schaduw**: `kan(...)` leest de bestaande poorten en geeft een besluit met opbouw; draait naast elke kantoorroute en telt waar hij het oneens is (de vorm van `tegenfeit.js`) | **staat, in de schaduw** (23 september 2026; zie par. 5a) |
| 2 | **de benoeming, RTG-breed**: kantoor, balie, boardroom en RTFOS als profielen; de gedeelde kantoorcode wordt een eenmalige uitnodiging en nooit meer blijvend personeel | **staat** (23 september 2026; par. 5h): de uitnodiging op naam, en de gedeelde code koppelt geen kantoorrol meer (besluit van dezelfde dag). Inloggen op het kantoor met de code blijft |
| 3 | **machtigingsversie en universele intrekking**: in het token, in elke stream, en offboarding als één stap die faalt als een onderdeel faalt | **deels staat** (23 september 2026; zie par. 5b) |
| 4 | **kamers en werkwoorden**: de 26 kamers apart, met per kamer de noemertrede; de boardroom wordt een werkruimte en geen superrol | **de gegevens en de telling staan, in de schaduw** (23 september 2026; zie par. 5d); afdwingen wacht op fase 2 en op het besluit wie welk werkwoord krijgt |
| 5 | **tekengrenzen, scheiding van taken, vier ogen op beleid**: `besluit.js` per organisatie, de drie conflicten van `scope.js` afdwingen, `vierogen.js` dicht | **vier ogen staat** (23 september 2026; zie par. 5e), en **het onderwerp staat ook**: de uitgave in het Werk OS, met functiescheiding, de strengste van twee tekengrenzen (werkruimte en concerngraaf), en een betaalwijze die de werkruimte kiest en RTG aan of uit zet (par. 5e, vervolg). Samen tekenen staat ook: het bedrijf kiest versmallen, bestuur of een drempel (par. 5e) |
| 6 | **lezen ≠ exporteren**, en export met een spoor | **staat** (23 september 2026; zie par. 5f) |
| 7 | **identiteiten voor agents, diensten en apparaten** | **staat** (23 september 2026; par. 5c en 5i): agent, diensten, toestellen, webhooks, en de zaakdoos met een eigen sleutel in de schaduw. De gedeelde doos-sleutel gaat dicht met een schakelaar van de eigenaar, die weigert zolang er nog een doos gedeeld meldt (par. 5i) |
| 8 | **reviews, slapende rechten, simulator, "waarom"** -- allemaal lezers op het besluit | **staat** (23 september 2026; par. 5g) |
| later | gegevensklasse per veld, historie van rechten, data rooms, franchise | jaren weg |

### 5a. Fase 1, zoals hij er staat

`server/kern/beleidsmotor/` (drie bestanden) en `/api/office/beleidsmotor` (achter
`boardroomAuth`). De vier kantoordeuren staan als GEGEVENS in `regels.js`: een deur
is een lijst eisen die allemaal moeten kloppen, een eis een lijst feiten waarvan er
een genoeg is. `feiten.js` leest ze zelf uit het token en nooit uit wat een poort op
het verzoek zette, anders vergelijkt de schaduw de poort met zichzelf. Drie
uitkomsten, en `ONBEKEND` (een bron kon niet antwoorden) is geen `WEIGEREN`.

- **A1 in de schaduw.** `bewaak(deur, poort)` wikkelt `officeAuth`, `kluisAuth`,
  `naamAuth`, `boardroomAuth` en `balieAuth` met behoud van hun naam, velt een eigen
  besluit en telt na afloop `eens`, `oneens` of `onbekend`. Er is geen tak die iets
  tegenhoudt. Een deur mag pas verhuizen als hij rijp is (200 waarnemingen, 7 dagen:
  `RIJP` uit `commercie/schaduw.js`) en nooit oneens was. Dat verhuizen is een eigen
  stap met een eigen besluit.
- **A3 in de schaduw.** Een meelezer voor alle `/api/office`-routes telt elke route
  die afliep zonder een poort die de motor kent. Drie routes zijn verklaard open, elk
  met een reden (`VERKLAARD_OPEN`): de inlog, de live-stroom en de documentdownload.
- **Een teller en geen journaal**, de grens van `kantoor/mensdeur.js`: per deur en
  routepatroon een paar getallen, en de enige voorbeelden zijn die van `oneens`, in
  het geheugen en zonder sleutel of naam. De schrijfweg is die van `mensdeur`
  (`mensdeur-spoel.js`, nu met eigen tellers), zodat de PostgreSQL-les niet een
  tweede keer geleerd hoeft te worden.
- **Wat de schaduw bewijst, en wat niet.** Hij bewijst dat de SAMENSTELLING van de
  regels gelijk is aan die van de poorten. De feiten lezen dezelfde bronnen als de
  poorten (sessie, account, boardroomlijst, baliezetels), dus een fout in een bron
  zit aan beide kanten.
- **Wat de A3-meting meteen vond (B7).** `/api/office/doc` leverde een ontsleuteld
  paspoort of selfie uit aan ELK kantoortoken in de query, ook de gedeelde code,
  terwijl de lijst waar die link uit komt (`/api/office/verifications`) al achter
  `kluisAuth` hing. Nu is het document op naam, zoals de lijst
  (`officeQueryOpNaam`, `test/beleidsmotor.test.js` toets 6).
- **Getoetst** in `test/beleidsmotor.test.js`: tegen een echte server met de gedeelde
  code, een medewerker op naam en de eigenaar, door alle vier deuren nul keer oneens.
  Drie mutaties zakken: een verkeerd feit, een blinde A3-teller, de documentdeur open.
- **Uit de schaduw: een schakelaar per deur** (besluit van de eigenaar, 24 september
  2026). Eerst gemeten: een labronde over 586 kantoorroutes met zes soorten sessies
  gaf 3544 waarnemingen (kantoor 2632, boardroom 732, op naam 156, balie 24), NUL
  keer oneens, nul onbekend en nul routes zonder poort. Dat is een lab en geen
  proces, dus beslist de schakelaar niet zelf: `kern/beleidsmotor/afdwingen.js`
  laat een deur alleen op `afdwingen` als ./stand.js hem rijp noemt en hij nooit
  oneens was, met de reden in de weigering. Afdwingen zet de motor NAAST de poort
  en niet in zijn plaats -- de poort zet ook de sessievelden -- dus hij kan alleen
  een weigering toevoegen en nooit iets doorlaten wat de poort tegenhoudt.
  `ONBEKEND` wordt een 503 en geen 403. Terug naar de schaduw kan altijd. Alleen de
  eigenaar, met de passkey (`eigenaar-beleidsmotor-afdwingen`), onder *De
  kantoordeuren* in de boardroom. De rijpheid telt dagen sinds de start van het
  proces; een herstart zet die klok terug, en dat is de bestaande definitie.
  `test/beleidsafdwingen.test.js`, vijf mutaties die alle vijf zakken.

### 5a-bis. Besluit A2 in de schaduw

De eigenaar is geen dagelijkse superuser: gevoelige lezingen vragen ook van hem een
stap-op en een reden. De beleidsmotor telt nu waar dat zou gelden. `STAPOP_DEUREN`
in `regels.js` noemt de kluisdeur (`op-naam`: identiteit en HR) en de ledenbalie;
elke keer dat de eigenaar, via zijn account of een kantoorsessie op zijn sleutel
(het feit `eigenaarMens`), daar doorheen gaat, telt dat als `eigenaarZonderStapop`
per route. Er wordt niemand tegengehouden. Afdwingen is de volgende stap, en die
vraagt dat elk van die routes een reden kan ontvangen en dat het scherm de passkey
vraagt (`public/shared/zwaarstap.js` bestaat al). `test/beleidsmotor.test.js` toets
7 houdt vast dat een medewerker op naam er niet in telt; twee mutaties zakken.

### 5b. Fase 3, het deel dat nu staat

`server/kern/kantoor/intrekking.js`. Er komt geen tweede intrekmechanisme bij: elke
sessie draagt een `sid`, `accounts.trekInSessie` zet die duurzaam op de intreklijst
(over de bus naar elke instantie), en `sessionFor` weigert haar bij het volgende
verzoek. Nieuw is alleen de vraag welke kantoorsessies van deze mens zijn.

- **Drie intrekwegen sluiten nu wat openstaat.** De kantoorrol ontkoppelen
  (`/api/account/ontkoppel`), boardroomtoegang intrekken en een baliezetel
  weghalen sluiten elke open kantoorsessie van die mens, ook op een ander toestel.
  Het antwoord zegt hoeveel (`sessiesGesloten`). De sessie van wie intrekt blijft
  staan.
- **Elke stroom, elk bericht (B3).** `kern/sse.js` vraagt vlak voor ELK bericht of
  de stroom nog mag (`geldig()`). Een vraag die gooit, geldt als nee. De
  kantoorstroom kent daarvoor zijn sessie; de leveranciersstroom
  (`routes/supplier/stroom.js`) controleert de personeelssessie en of de zaak
  niet is geschorst.
- **B5.** `concern/employment.js` wijst nu naar `verandering-eigendom.js`, waar de
  offboarding echt staat.
- **Getoetst** in `test/kantoorintrekking.test.js`, tegen een echte server. Drie
  mutaties zakken: ontkoppelen zonder sluiten, een stroom zonder keuring per
  bericht, en intrekken van de boardroom zonder sluiten. De toets vond zelf een
  fout: een gesloten stroom werd uit de lijst gehaald terwijl de lus eroverheen
  liep, en de volgende verbinding miste dan een bericht.

**Wat nog niet staat.** Een machtigingsversie IN het token, zodat elke
bevoegdheidswijziging (niet alleen deze drie) een sessie ongeldig maakt; offboarding
als EEN stap die als geheel slaagt of faalt; en de sessies van de GEDEELDE
kantoorcode, die geen mens dragen en dus niet per mens in te trekken zijn. Dat
laatste lost fase 2 op (de code wordt een uitnodiging), en fase 2 wacht op de
schaduw van fase 1.

### 5c. Besluit A5: de AI handelt zichtbaar namens een mens

Rahul (`kern/stuur.js`) voert een handeling uit door de route intern opnieuw aan te
roepen met het token van de gebruiker. Voor de BEVOEGDHEID is dat goed (de AI kan
nooit meer dan de mens die hem iets vraagt) en dat blijft zo. Voor het SPOOR was het
slecht: er stond een klik van het lid, en niemand zag dat een machine het deed.

- **Het kenmerk.** `kern/agentteken.js` geeft de interne aanroep een kop met een
  geheim dat alleen in dit PROCES bestaat (de aanroep gaat naar 127.0.0.1, dus naar
  hetzelfde proces). Een ontbrekend of vals kenmerk is gewoon geen agent en nooit
  een fout.
- **De envelop.** `actor.id` blijft de mens: die sleutel is op meer plekken een
  datasleutel dan een naam. De agent komt ernaast als `actor.agent`
  (`'ai:rahul'`), dus het spoor noemt beide.
- **Terug naar de aanroeper.** Het antwoord meldt de handelaar (`X-RTG-Handelaar`,
  gezet bij de effectbon), en `/api/member/doe` geeft hem door als `agent`.
- **Getoetst** in `test/stuur.test.js` toets 10, tegen een echte server: via Rahul
  staat er `ai:rahul`, bij een gewone klik niets, en een vals of kaal kenmerk maakt
  er geen agent van. Twee mutaties zakken: het kenmerk niet meesturen, en het
  geheim niet controleren.

**Wat nog niet staat.** Een effectieve bevoegdheid als DOORSNEDE van mens, agent,
doel en gegevensbeleid. Vandaag is het de bevoegdheid van de mens, versmald door
`kern/stuur/beleid.js`; het mandaat (`kern/stuur/mandaat.js`) heeft nog geen
aanroeper. Diensten en toestellen kregen daarna een eigen identiteit (par. 5i).

### 5d. Fase 4 in de schaduw: de boardroom in werkwoorden, de kamers met hun soort

De meting vooraf: `boardroomAuth` staat op 115 routes, en die ene vlag zet
instellingen, geld, kosten, toegang, partners, export, techniek, De Salon en
Magnaat in een keer open. De 26 kamers hebben geen eigen deur. Ze hangen allemaal
achter `officeAuth`, en er bestaat nergens een toewijzing van mensen aan kamers.
De kamer staat in het lichaam van het verzoek (`id` of `kamer`) en niet in het pad.

- **De gegevens.** `kern/beleidsmotor/werkwoorden.js` deelt de boardroom op in tien
  werkwoorden (toegang, kosten, geld, export, partners, magnaat, techniek,
  toezicht, salon en instellingen). Elk werkwoord heeft een verklaarde trede van
  de gezagsnoemer; alleen `toezicht` staat op `tonen`. Het bestand legt ook per
  kamer de soort vast, uit KANTOORMACHT.md par. 3: 18 bestuurlijk, 1 sociaal en
  7 product. Alleen een bestuurlijke kamer kan een bevoegdheid dragen. Er komt
  geen zesde vocabulaire bij (besluit A1): dit zijn de onderwerpen waaronder de
  motor telt, geen nieuwe rollen.
- **De telling.** Achter de boardroom telt de motor per werkwoord hoe vaak het
  gebruikt werd, en achter de kantoordeur per kamer. Er wordt niet vastgelegd wie
  het deed. Een kamer-id die niet in het register staat telt niet mee, zodat
  invoer van buiten de opslag niet kan laten groeien. De stand
  (`/api/office/beleidsmotor`) toont `werkwoorden`, `kamers` en `zonderWerkwoord`.
- **Getoetst** in `test/beleidsmotor-werkwoorden.test.js`:
  - elke boardroomroute valt onder precies één werkwoord, en elk werkwoord raakt
    minstens één route;
  - de kamersoorten zijn gelijk aan het levende register;
  - elke kamerroute bestaat;
  - tegen een echte server wordt het gebruik geteld, en een geweigerde of
    verzonnen aanroep telt niet.

  Vier mutaties laten de toets zakken: tellen zonder door de poort te zijn
  gegaan, een verzonnen kamer toelaten, een werkwoord zonder route, en de
  kantine bestuurlijk maken.

**De toewijzing aan een kamer bestaat sinds 28 september 2026**, in de RTG-zaak
(`kern/vrijheid/rtghuis.js` en `rtgzetel.js`, VRIJHEID.md par. 6a): een
leidinggevende van RTG zet een medewerker op naam in kamers, en die zetel is ook
zijn kantoorsleutel. De motor telt sindsdien per kamer of de aanroeper er zit
(`naarToewijzing` in de stand: eigen, vreemd, zonder toewijzing, onbekend), nog
steeds zonder wie. Dat is het getal waarop een kamer ooit kan afdwingen.

**Wat nog niet staat, en waarom.** Er is nog geen zetel per werkwoord, en er
wordt niets tegengehouden. Wie welk werkwoord
krijgt is een besluit van de eigenaar, en dat hoort op een getal te staan: deze
telling levert dat getal. Afdwingen wacht op fase 2, omdat een werkwoord niet toe
te wijzen is aan de gedeelde code, die geen mens draagt. De uitrol gaat daarna per
kamer en per werkwoord, niet op een percentage (KANTOORMACHT.md). De vier kamers
die het machtsmodel mist (veiligheid, operaties, bestuur en risico) staan er ook
nog niet.

### 5e. Fase 5, de vier ogen: wat dicht is en wat eerst een onderwerp nodig heeft

De meting vooraf: `geld.goedkeuren` wordt door geen enkele route op naam
gecontroleerd. Het Werk OS (`server/bedrijf/`) kent geen factuur, betaling of
inkooporder, en contract, klant en dienstverband leggen niet vast wie ze
aanmaakte (`door` is hooguit een naam, en bij een dienstverband ontbreekt hij
helemaal). De echte goedkeuringen met vier ogen staan elders: de loonrun
(`kern/payroll/run.js`), de uitgaven van RTFOS (`kern/rtfos/geld-uitgaven.js`) en
de beslislaag van de geldketen (`kern/commercie/besluit.js`). Daar zaten gaten.

- **Een loonrun werd ondertekend met de gedeelde code.** De administrateur tekende
  achter `officeAuth`, en onder de handtekening stond `onbekend`. Een handtekening
  van niemand geeft geen vier ogen. `/api/office/payroll/run/keur` en `/definitief`
  hangen nu achter `naamAuth`. De naam komt uit de sessie (de codenaam van de mens),
  nooit uit het lichaam. De gedeelde code krijgt 403 met de weg erheen
  (`test/office-payroll-dekking.test.js`). Sinds 31 december 2026 geldt dat ook voor
  het laten vervallen van een run. De administrateur tekent ook nooit een run waar hij
  zelf in staat, en een manager die ook op kantoor werkt telt als een mens.
- **Een kantoormens besliste over zijn eigen geld** (31 december 2026). Een retour bij het
  eigen merk van de Mall en het weigeren van een betaalde bestelling gingen met de
  gedeelde code. Dat gaat nu op naam, met een regel in het logboek, en nooit voor de
  eigen aankoop. De balie beslist ook niet meer over haar eigen klacht
  (`test/kantoor-eigen-zaak.test.js`).
- **De beslislaag liet de aanvrager zichzelf goedkeuren.** Stap 4 van `beslis()`
  keek alleen of er een `goedgekeurdDoor` was, en niet of dat een ander was. Nu
  telt een goedkeuring door de aanvrager zelf niet als tweede persoon
  (`test/besluit.test.js` toets 7).

Alle zijn met een mutatie nagetrokken: haal de reparatie weg en de toets zakt.

**Wat nog niet staat, en waarom.** De drie conflicten van `scope.js` afdwingen
kan pas als er een ONDERWERP is om ze op af te dwingen. "Je keurt geen betaling
goed aan een relatie die je zelf aanmaakte" vraagt een betaling die in het Werk
OS bestaat en een relatie die haar maker vastlegt, en geen van beide is er. Een
afdwinging over rechten die niemand controleert, zou een schijnbewaker zijn.
Hetzelfde geldt voor een tekengrens per organisatie: `besluit.js` heeft een
globaal beleid, en `kern/concern/graaf-bevoegdheid.js` kent al een tekenlimiet
per bestuurder of volmacht. Die twee aan elkaar hangen is de volgende stap. Dat is
aansluiten en niet uitvinden, en er komt geen derde rechtenmodel bij.

**Het onderwerp staat (besluit van de eigenaar, 23 september 2026: de
Werk OS-betaling bouwen).** De meting vooraf vond dat het Werk OS het meeste al
had: de ene goedkeurroute (`bedrijf/regelpoort.js`) met een goedkeuring die aan
het bedrag hangt, bedrijfsregels met een drempel (`bedrijf/regels.js`), en een
dood startblok dat naar `/api/bedrijf/uitgave/maak` wees zonder dat die route
bestond. `bedrijf/uitgave.js` vult dat gat, en voegt geen rechtenmodel toe:

- **de uitgave draagt haar indiener uit de sessie** (`door`, het lid met een eigen
  sleutel). Het beheer-token dient niets in, want een uitgave zonder gezicht maakt
  functiescheiding ontoetsbaar;
- **de indiener keurt niet goed**, ook niet namens een tweede recht. Dat is het
  conflict `inkoop-en-betalen` van `scope.js`, nu afgedwongen op de plek waar het
  onderwerp woont (de haak `keurGrendel` in de goedkeurroute);
- **elke uitgave eist minstens een goedkeuring namens `geld.goedkeuren`**, ook
  zonder bedrijfsregel. Anders is een uitgave onder de drempel met alleen de
  indiener "rond". Een bedrijfsregel kan er iets bij eisen (`soort: 'uitgave'`,
  met drempel, land en afdeling zoals bij een contract);
- **de tekengrens is een versmalling per lid** (`/api/bedrijf/lid/tekengrens`,
  dezelfde deur als de rollen). Boven de grens keurt het lid niet goed namens
  `geld.goedkeuren`; geen grens betekent geen versmalling, en een grens verleent
  nooit een recht;
- **het bedrag staat vast**: er is geen route die het wijzigt;
- **er gaat geen geld** (GELD.md). De stand wordt berekend
  (`wacht op goedkeuring`, `goedgekeurd`, `betaald`), en betaald is een NOTITIE
  van een mens die niet de indiener is, met een kenmerk: de betaling gebeurt
  buiten RTG.

`test/bedrijfuitgave.test.js` loopt het tegen een echte server; acht mutaties
laten hem zakken, waaronder de indiener laten goedkeuren, de tekengrens negeren,
de basiseis weghalen en de indiener uit het verzoek nemen.

**Twee besluiten erna (23 september 2026), en de meting die ze vormde.**

*De strengste van twee grenzen.* De meting vond geen enkele koppeling tussen een
werkruimte en een entiteit, en een bestuurder in de concerngraaf was een VRIJE
naam ("marco") -- een tekenlimiet vergelijken op een naam die niemand heeft
gecontroleerd is raden. Daarom drie stukken, en geen van drie verleent iets:

- een bestuurder of gevolmachtigde is voortaan een RTG-codenaam, of uitdrukkelijk
  iemand van buiten RTG (`kern/concern/persoon.js`, dezelfde vorm als
  `kern/onderneming/bestuur-persoon.js`). Een vrije naam zonder die vlag wordt
  geweigerd; oude vrije namen blijven in het register staan maar tellen niet mee
  (`herkend` in `concernMagTekenen`);
- een werkruimte koppelt aan een entiteit (`/api/bedrijf/werkruimte/entiteit`)
  alleen via een lid dat aan zijn eigen RTG-account hangt en eigenaar van die
  entiteit is -- anders kan iemand de tekenlimieten van andermans bedrijf lenen;
- de goedkeurgrendel (`bedrijf/tekengrens.js`) neemt de laagste van de twee:
  de grens van het lid in de werkruimte, en de tekenlimiet van dezelfde mens als
  HERKENDE bestuurder of gevolmachtigde. Let op de eenheden: de concerngraaf
  rekent in euro's, het Werk OS in centen.

*De betaalwijze kiest de werkruimte, en RTG zet de tweede weg aan of uit.* De
meting vond dat "klaarzetten in RTG Rekening" niet kan als betaalopdracht: die boekt
meteen, heeft geen wachtstand, en de rij dient hem vanzelf in -- geld zou het
huis verlaten zonder dat een mens drukt. En er is geen rekening per werkruimte.
Dus:

- `extern` (standaard): buiten RTG betalen, en een ander dan de indiener noteert
  het met een kenmerk;
- `rekening`: een ander dan de indiener maakt een gewone SEPA-overboeking vanaf
  zijn EIGEN RTG-rekening, en het Werk OS toetst die opdracht
  (`kern/werkbetaling.js`): hij bestaat, is niet mislukt, komt van een rekening
  van deze codenaam, is precies dit bedrag, gaat naar het IBAN van de uitgave, en
  hangt nog niet aan een andere uitgave;
- de schakelaar van RTG (`/api/office/werkos/bankpad/zet`) staat standaard UIT,
  alleen de eigenaar zet hem, met de passkey (`eigenaar-werkbankpad`). Staat hij
  uit, dan valt een werkruimte die `rekening` koos terug op `extern`, met de reden
  in het antwoord.

`test/bedrijfuitgave-mix.test.js` loopt het met echte RTG-accounts en een echte
SEPA-opdracht; twaalf mutaties laten hem zakken. Twee zakten eerst NIET, en dat
waren zwakke beweringen: de eigenaarsgrendel werd alleen met de gedeelde code
beproefd (die al eerder faalde), en een externe met dezelfde naam als een lid
kwam in geen toets voor. *Een rekening op naam van de entiteit* (besluit van de eigenaar, 24 september
2026). Eerst gemeten: een RTG-rekening hoort bij precies een houder
(`kern/bank/eigendom.js`), maar die houder hoeft geen mens te zijn -- een zaak
bankiert al onder `zaak:<code>`. Een entiteit uit de concerngraaf bankiert daarom
onder `entiteit:<id>` (`kern/bank/entiteit.js`): zelfde grootboek, zelfde
bankregie en vergunningsgrendel, zelfde eigendomscontrole, en GEEN tweede soort
rekening. Vier grendels:

- RTG zet het product open (`/api/office/bank/entiteitrekening/zet`, alleen de
  eigenaar met de passkey `eigenaar-entiteitrekening`), standaard DICHT: een
  rechtspersoon is een nieuw soort klant;
- openen doet de eigenaar van de entiteit (`/api/concern/rekening/open`), met een
  KYC-minimum dat de graaf al kent -- een registratie en een HERKENDE bestuurder --
  en een per entiteit;
- de vlag `entiteit:` wordt alleen geaccepteerd van die ene aanroeper: de
  kantoorroute neemt de codenaam uit het verzoek, dus langs daar zou iedereen met
  de gedeelde code een rekening op naam van andermans bedrijf kunnen openen;
- er gaat ALLEEN geld af langs het Werk OS: betaalwijze `entiteit`, een uitgave die
  rond is, `/api/bedrijf/uitgave/betaal` door een ander dan de indiener, met de
  uitgave als idempotentiesleutel -- en "betaald noteren" weigert bij deze wijze,
  want het geld komt echt van de rekening of er staat niets.

De eigenaar ziet de rekening in RTG Concern; de twee schakelaars van RTG staan in
de boardroom onder *RTG Rekening voor bedrijven*. `test/entiteitrekening.test.js`
loopt de hele keten met echt geld in het grootboek; tien mutaties zakken, waarvan
de eigenaarscontrole van de schakelaar pas na een extra bewering. **Wat bewust nog
niet staat**: een rekening op naam van de WERKRUIMTE zelf (die is geen
rechtspersoon), en een volledige KYC voor een rechtspersoon (UBO-verificatie tegen
een register) -- het minimum hier is wat de graaf weet, en de UBO in de graaf is
een opgave en geen bewijs.

*De eigenaar van de entiteit staat er NU nog voor in* (22 december 2026). Tot die
dag keek alleen het koppelen naar hem. Ging hij uit dienst, dan koos wie bleef voor
"betalen vanaf de entiteit" en betaalde van ZIJN rekening; en verwijderde hij de
entiteit, dan gingen de betalingen door en kwam hij er zelf niet meer bij. Nu:

- bij het kiezen en bij elke betaling vraagt `bedrijf/entiteitkoppeling.js` of de
  entiteit bestaat en of haar eigenaar in deze werkruimte precies een actief lid is
  met het recht `werkruimte` (`entiteitAchter` in `bedrijf/zaakketen.js`, dezelfde
  vraag waar het meelezen van de zaak op rust). Zo niet, dan valt de werkruimte
  terug op `extern`, met de reden erbij;
- alleen hij kiest `entiteit`, en alleen hij leest er het IBAN; van de keuze af mag
  ieder die de betaalwijze mag zetten;
- zijn keuze geldt zolang hij BLEEF. Gaat hij uit dienst of raakt hij het recht
  `werkruimte` kwijt, en haalt een ander hem later terug, dan kiest hij opnieuw;
  anders zette die ander zijn keuze weer aan. De werkruimte onthoudt daarvoor wie
  koos en wanneer (`betaalKeuze`), en `keuzeGeldt` in `bedrijf/rollen-beleid.js`
  vergelijkt dat met sinds wanneer hij hier zonder onderbreking werkt. Dezelfde rol
  nog eens bewaren, of weer inloggen via de identiteitsprovider van de klant, is geen
  onderbreking. Voor het meelezen van de zaak geldt dezelfde regel, ook voor zijn plek
  in het team van die zaak. Een keuze van voor 22 december zegt niet wie haar maakte,
  en wordt dus eenmaal opnieuw gemaakt;
- losmaken kan hij ook van buiten, in RTG Concern
  (`/api/concern/entiteit/werkruimte/los`), want na zijn vertrek komt hij de
  werkruimte niet meer in. Het journaal daar meldt het. De betaalwijze, de tekenwijze
  en het meelezen waren zijn keuzes bij deze entiteit, en gaan mee weg; wie daarna een
  andere entiteit koppelt, begint zonder;
- een entiteit met een rekening of een gekoppelde werkruimte gaat niet weg; het
  antwoord zegt wat er eerst moet gebeuren (`kern/concern/buiten.js`);
- een betaling die al liep wordt niet half en niet dubbel. Dat zij begon staat vast
  VOORDAT de bank de opdracht krijgt, ook op PostgreSQL, waar de rest van een verzoek
  pas na het antwoord wordt vastgelegd (`bedrijf/eerstvast.js`). Stopt de server, of
  wijzigt een ander intussen de rekening, dan biedt een nieuwe druk dezelfde opdracht
  aan met dezelfde sleutel. Mag er intussen niet meer van deze rekening worden betaald,
  dan vraagt die druk de bank alleen wat ervan werd (`entiteitBetaal.uitkomst`) en boekt
  niets; zolang dat niet vaststaat noteert niemand haar buiten RTG
  (`bedrijf/entiteitbetaling.js`).

  *Wat dit niet oplost.* Op PostgreSQL staat de BOEKING pas vast na het antwoord van de
  bank. Botst die commit, dan heeft de bank de opdracht en loopt het saldo bij RTG achter
  tot iemand opnieuw drukt. Dat geldt voor elke opdracht naar buiten, ook uit RTG Bank en
  Pay. Er gaat vandaag geen echt geld naar buiten; dat een opdracht pas na haar
  vastlegging naar de bank gaat, is een voorwaarde voor het openen van die rail
  (`betaal/uitbetaalgate.json`).

`test/entiteitbetaling-vertrek.test.js` en `test/entiteitbetaling-gestart.test.js`
houden het vast met het saldo als bewijs, `test/entiteitbetaling.pg.test.js` op echte
PostgreSQL met een bank die op bevel wacht, `test/werkrol-sinds.test.js` de rekenregel
van "zolang hij bleef", en `test/entiteitbetaling-scherm.e2e.js` het scherm.

*Samen tekenen: het bedrijf kiest* (besluit van de eigenaar, 24 september 2026).
Een gekoppelde werkruimte heeft een tekenwijze (`bedrijf/samentekenen.js`), en
alle drie de standen bestaan:

- `versmallen` (standaard): een gewoon lid met `geld.goedkeuren` keurt zoals
  altijd, maar een herkende bestuurder die voor dit bedrag alleen GEZAMENLIJK
  bevoegd is telt pas mee als een tweede gezamenlijk bevoegde ook goedkeurt;
- `bestuur`: een uitgave is pas rond met een herkende bestuurder of
  gevolmachtigde die voor het bedrag alleen bevoegd is, of met twee gezamenlijk
  bevoegden -- naast de gewone goedkeuring, die niet wegvalt;
- `drempel`: tot en met een zelfgekozen bedrag versmallen, erboven bestuur.

Wat het bestuur mist, komt in `ontbreekt` van de regelpoort, dus "betaald
noteren" weigert vanzelf tot het rond is. Staat er voor een bedrag niemand
bevoegd in de graaf, dan zegt de stand dat in plaats van eeuwig te wachten. De
tekenwijze kiest de eigenaar van de gekoppelde entiteit -- wie zelf moet
goedkeuren, zet het regime niet losser. Een vertrek doet dat ook niet: koos hij
`bestuur` en is hij weg, dan blijft dat staan en zeggen de tekenwijze en de koppeling
dat alleen hij de werkruimte kan losmaken (`wieMaaktLos` in
`bedrijf/entiteitkoppeling.js`). **En de meting vond een gat dat daar
bij hoort**: loskoppelen (een leeg `entiteitId`) gebeurde vóór de
eigenaarscontrole, dus elk lid met het recht `werkruimte` kon de concerngraaf
en daarmee elke tekenlimiet ontlopen. Loskoppelen is nu ook van de eigenaar.
`test/samentekenen.test.js`, met negen mutaties die alle negen zakken; een
tiende (twee gezamenlijk bevoegden onder `bestuur`) overleefde eerst en kreeg
een eigen bewering.

*De zaak leest mee: een eigen keuze* (22 december 2026). Tot die dag zochten de
afdelingen van een zaak "de werkruimte onder de zaakcode", en die bestaat niet
(MARKETING.md par. 6.8). Een eerste versie van het herstel gebruikte daarvoor
dezelfde koppeling met de entiteit, en die is daar niet voor gegeven; zij is
nooit live gegaan. Lezen is daarom een aparte bevoegdheid
(`bedrijf/zaakafdelingen.js`, `bedrijf/zaakketen.js`). **Aanzetten** kan alleen
het lid dat zelf eigenaar is van de entiteit, het recht `werkruimte` heeft en
beheerder van de zaak is; het beheer-token kan het niet, want dat heeft geen
gezicht. **Uitzetten** kan iedereen met het recht `werkruimte`: het zijn de
gegevens van de werkruimte. En de bevoegdheid wordt **bij elke lezing** opnieuw
gewogen, zodat een vertrek, een verlopen rol, een andere entiteit of een
gesloten werkruimte vanzelf een einde maakt aan het meelezen.
`test/zaakketen.test.js` en `test/marketing-werkos-keten.test.js`, die laatste
langs de echte routes.

*De onderneming leest haar zaak zolang de eigenaar er beheerder is* (22 december
2026). Een beheerder mag zijn eigen onderneming aan de zaak koppelen, en die
koppeling bleef gelden nadat hij als beheerder was weggehaald. Zijn zaaklogin was
dicht, maar via zijn ledenaccount las hij nog de debiteuren, de kas en de klanten,
en kon hij een notitie, een kassaldo en een factuur in naam van de zaak zetten.
Nu geldt hier dezelfde regel als hierboven: de koppeling is een aantekening van
toen, en bij elke lezing en elke handeling wordt gevraagd of hij NU beheerder is,
met een open account. Die vraag staat op één plek (`kern/onderneming/zaakband.js`)
en gaat langs dezelfde functie als het meelezen. Ontbreekt zij, dan is het
antwoord nee. Een vervallen koppeling geeft ook geen voorrang: wie nu beheerder is,
koppelt de zaak aan zijn eigen onderneming. En wie geen beheerder is, hoort bij het
koppelen altijd hetzelfde, of er nu al een onderneming aan de zaak hangt of niet;
alleen wie de zaak ooit zelf aanvroeg, hoort dat een ander haar koppelde.
`test/onderneming-zaakband.test.js` en `test/onderneming-oudbeheerder.test.js`,
die laatste langs de echte routes.

*En een vestiging in RTG Concern ook* (22 december 2026). Dezelfde persoon kon de zaak
aan een vestiging van zijn eigen bedrijf hangen, en hield haar daar nadat hij weg was:
hij las de namen van het team, kon die mensen bij zijn eigen BV in dienst verklaren, en
wie de zaak daarna aannam kwam er vanzelf bij. Nu telt een koppeling alleen mee zolang
de eigenaar van de entiteit er beheerder is (`kern/concern/vestigingzaak.js`), met
dezelfde vraag als hierboven. Het personeelsregister van een zaak gaat pas open nadat
dat vaststaat. Dienstverbanden die er al waren blijven staan: dat is een feit over een
mens en een werkgever, en eindigt niet doordat die werkgever ergens beheerder af is.
`test/concern-vestigingzaak.test.js` en `test/concern-oudbeheerder.test.js`, die
laatste langs de echte routes.

### 5f. Fase 6: lezen is niet exporteren

De meting vooraf ging uit van wat een export DOET, niet van hoe hij heet. Een
kantoorroute die een bijlage meegeeft (`Content-Disposition: attachment`) stuurt
een bestand het huis uit, en dat is daarna niet meer terug te halen. Er zijn er
twee: `/api/office/export.csv` (alle bestellingen, ritten en boekingen met de
codenaam van de klant) en `/api/office/aidata/export` (de complete AI-dataset).
Beide eisen een mens (`kluisAuth` en `boardroomAuth`) en leggen hun spoor vast
VOORDAT de bytes gaan (`inzagelog.noteerVast` en de duurzame `afdelingen.audit`);
lukt dat niet, dan wordt er geweigerd. De andere exports in het huis zijn
zelfexports: een lid of een zaak die de eigen gegevens ophaalt. Dat is geen
kantoormacht.

- **Het register.** `EXPORTEN` in `kern/beleidsmotor/werkwoorden.js` noemt per
  export de poort, het spoor en wat erin zit. Het is geen zesde vocabulaire, maar
  de verklaring waar de beleidsmotor mee telt.
- **De telling.** Een GELEVERDE export telt apart van lezen. Een geweigerde telt
  niet (`/api/office/beleidsmotor`, veld `exporten`).
- **De handhaving.** `test/beleidsmotor-exporten.test.js` zoekt de bijlagen zelf
  op in de BRON, met het commentaar eruit. De toets zakt:
  - bij een kantoorexport die niet in het register staat;
  - bij een verklaarde export die geen bijlage meer geeft;
  - bij een export achter een poort die geen mens eist;
  - bij een register dat een andere poort noemt dan de router.

  Tegen een echte server exporteert de gedeelde code niets. Vier mutaties laten
  de toets zakken, waaronder de boekhoudexport terugzetten achter `officeAuth`.

**Wat dit NIET dekt.** Een JSON-antwoord met een hele collectie is ook bulk, maar
in de bron is dat niet te onderscheiden van een scherm. Een grens daarop vraagt
een gegevensklasse per veld, en die bestaat niet (par. 1.5). Het afschrift van een
lid (`/api/office/bank/afschrift`) blijft achter de gedeelde code: het is lezen,
en ENFORCE_EXECUTE vóór ENFORCE_READ is een besluit (`test/bankdeuren.test.js`).

### 5g. Fase 8: de toegangsreview

`/api/office/beleidsmotor/review` (boardroom, met een verplichte reden) geeft per
houder van een kantoorzetel:
- de codenaam, nooit een naam;
- de zetels en sinds wanneer;
- wat de vier deuren voor die mens zouden besluiten.

De review leest drie bronnen, elk met een eigen levenscyclus: de kantoorrol op
een account, de boardroomtoegang en de baliezetels. Hij schrijft er niets in.
Intrekken gebeurt waar het recht woont (fase 3), want een tweede intrekweg hier
zou uiteenlopen met de eerste. Drie dingen die niet mogen sneuvelen:

- **Een review is een lijst mensen.** Daarom vraagt hij een reden, en de regel
  in het inzagejournaal moet VASTSTAAN voordat de lijst wordt samengesteld.
  Onder `schrijf-verloren` komt er geen lijst.
- **Er wordt niet gerangschikt.** De volgorde is alfabetisch op codenaam en op
  niets anders, want een review die rangschikt maakt van toegang een score.
- **De deuren zijn GESIMULEERD en dat staat erbij**: "als deze mens met zijn
  eigen account en de kantoorrol inlogt". Een zetel zonder kantoorrol opent
  niets en wordt gemeld als `zetelZonderDeur`, niet verborgen.

In `nietGezien` staat wat de review niet ziet: de gedeelde code (die heeft
geen houder), rollen binnen RTFOS en rollen in het Werk OS van een klant.
`test/beleidsmotor-review.test.js` beproeft dit tegen een eerlijke en een
liegende server. Zes mutaties laten de toets zakken, waaronder het spoor
negeren, geen reden eisen, een zetelbron overslaan en een besluit vast op
toestaan zetten.

**De simulator** (`/api/office/beleidsmotor/simulatie`, boardroom, reden en een
journaalregel die vaststaat, net als de review) laat voor een codenaam zien welke
deuren van besluit wisselen als hij een zetel erbij krijgt (`plus`) of kwijtraakt
(`min`). Er verandert NIETS: het is een rekensom over dezelfde feiten als de
review, en de toets kijkt na afloop of de echte zetels gelijk bleven. Een
onbekende zetelsoort wordt genoemd (`genegeerd`) en niet stil verwerkt. De toets
vond meteen iets dat in het ontwerp stond maar in de verwachting ontbrak: wie een
boardroomzetel krijgt, zit ook aan de balie (`magBalie` rekent de boardroom mee),
dus de simulatie toont twee deuren die omslaan en niet een.

**Slapende rechten, op besluit van de eigenaar (23 september 2026): alleen de
laatste gebruiksdatum per zetel, 90 dagen bewaard** (`kern/beleidsmotor/slapend.js`).
Per houder en per zetel (kantoorrol, boardroom, balie) staat er EEN datum: de dag
waarop hij voor het laatst door die deur ging. Er staat geen tijdstip, geen route,
geen handeling en geen aantal bij, want dat zou een gedragslogboek over personeel
zijn. Een datum ouder dan 90 dagen wordt gewist. Een zetel zonder datum heet pas
`slapend: ja` als de meting zelf 90 dagen loopt; daarvoor heet hij `onbekend`, en
"we weten het niet" is geen "slapend". De schrijfweg is die van
`kantoor/mensdeur-spoel.js` (een RAM-buffer, `bewerkCollectie` op een timer), want
er wordt genoteerd NA het antwoord, en een `save()` daar brak al eens de
PostgreSQL-opstelling. `test/beleidsmotor-slapend.test.js` beproeft de 90 dagen met
een nagebootste klok, en de reviewtoets beproeft tegen een echte server dat de
kantoorrol vandaag `nee` is en een ongebruikte baliezetel `onbekend`. Vier mutaties
laten de toets zakken.

### 5h. Fase 2: de kantooruitnodiging op naam, naast de gedeelde code

Besluit van de eigenaar (23 september 2026): nu bouwen, en de gedeelde
kantoorcode laten werken tot de schaduw een week heeft gemeten. Wie vandaag de
kantoorrol koppelt, doet dat met een code die het hele kantoor kent, en die code
bewijst dus niet wie er koppelt. `kern/kantoor/uitnodiging.js` legt ernaast een
uitnodiging die dat wel doet:

- **op naam**: alleen het account waarvoor hij is gemaakt kan hem verzilveren. De
  poging van een ander verbruikt hem niet;
- **eenmalig**: een nieuwe uitnodiging voor dezelfde mens maakt de oude ongeldig;
- **zeven dagen geldig**;
- **zonder de code op te slaan**: de opslag houdt een hash. De eigenaar ziet de
  code een keer, in het antwoord.

De eigenaar maakt hem (`/api/office/kantoor/uitnodiging`). Dat is zwaar, net als
boardroomtoegang geven, en alleen de eigenaar mag het, ook niet wie
boardroomtoegang kreeg. De medewerker verzilvert hem via `/api/account/koppel` met
`uitnodiging` in plaats van `code`. Dat gaat langs hetzelfde pogingenslot en
dezelfde tweede factor, en de uitnodiging wordt pas verbruikt als ook die klopt.
Er wordt geen recht verleend dat de gedeelde code niet ook gaf.

**De schaduw**: elke geslaagde koppeling telt mee onder de weg waarlangs hij
kwam (`/api/office/kantoor/uitnodigingen`, veld `koppelwegen`). Zodra
`gedeeldeCode` niet meer stijgt, kan de gedeelde code dicht voor NIEUWE
koppelingen. Dat is een apart besluit, en deze module neemt het niet.
`test/kantooruitnodiging.test.js` beproeft dit tegen een echte server. Zeven
mutaties laten de toets zakken, waaronder het verzilveren door een ander, geen
vervaldatum, de code in de opslag en de eigenaarscontrole weglaten. Niet
beproefd is de volgorde met de tweede factor (dat de uitnodiging pas na een
geldige TOTP opgaat), want de toetsen draaien zonder `OFFICE_TOTP_SECRET`.

**Dicht voor nieuwe koppelingen (besluit van de eigenaar, later op 23 september
2026).** De week meten is niet afgewacht: de eigenaar koos "nu dicht". De
gedeelde code koppelt geen kantoorrol meer aan een account; `/api/account/koppel`
geeft 403 met `watNu: 'uitnodiging'`, goed of fout getypt hetzelfde antwoord, en
telt de poging als `gedeeldeCodeGeweigerd`. Wat blijft: inloggen op het kantoor
met de code (`/api/office/login`), en de koppelingen die al bestonden. Vier
dingen die dat besluit blootlegde:

- **er was geen scherm om een uitnodiging te maken of te verzilveren.** De
  boardroom heeft nu *Iemand in het kantoor* (alleen de eigenaar, met de vinger),
  en de kantoorlogin van `personeel.html` toont een veld voor de uitnodiging aan
  wie ingelogd is en de rol nog niet heeft. Het personeelsscherm koppelde tot dan
  STIL met de code na elke kantoorlogin; die regel is weg;
- **de ceremonie kende de naam `eigenaar-kantooruitnodiging` niet.** Zolang de
  eigenaar geen passkey heeft valt dat niet op; daarna was de route dicht voor
  precies de mens die hem mag gebruiken. Hij staat nu in `ZWARE_ACTIES`, en
  `test/eigenaarbevestiging.test.js` toets 0b leest elke `eis(..., '<naam>')` in
  `server/` en zakt op een naam die de lijst niet kent (mutatie: de naam eruit,
  toets zakt);
- **de volgorde met de tweede factor is nu beproefd**: `test/eenaccount.test.js`
  toets 8 draait met `OFFICE_TOTP_SECRET` en biedt twee keer dezelfde uitnodiging
  met een foute factor aan; beide keren is de factor het bezwaar. Met de proef
  weggehaald zakt hij;
- **de prijs**: wie een kantoorrol op naam nodig heeft (de balie, RTFOS-personeel,
  de vier-ogenproeven) heeft nu een uitnodiging van de eigenaar nodig. Zonder
  eigenaar is er niemand die uitnodigt, en dat is de bedoeling. De proeven doen
  het zoals productie (`kantoorKoppelBody` in `test/helper.js`, en de sleutelbos
  in `scripts/lib/proefsleutels.js`).

### 5i. Fase 7: diensten en toestellen met een eigen identiteit

De meting (23 september 2026) vond dat diensten en apparaten vandaag geen
identiteit hebben:
- de achtergrondtaken die gegevens schrijven, deden dat zonder actor (de
  bus-envelop gaf `null`) of met een los woord als `'automaat'` of `'systeem'`;
- een gekoppeld toestel schreef met een eigen sleutel, maar kwam op de bus niet
  voor;
- webhooks van aanbieders controleren een handtekening, maar leggen de aanbieder
  alleen vast als gegevensveld.

Achteraf was dus niet te zien WELKE dienst iets deed. "Het systeem" was een
alibi.

`kern/dienstidentiteit.js` gebruikt de vorm van de AI-agent: een VOORVOEGSEL in
de actor van de bus-envelop, `dienst:<naam>` en `toestel:<id>`, zoals
`ai:rahul`. Er komt geen nieuwe soort in de verzoek-envelop en geen nieuwe rol:
een identiteit zegt WIE er handelt en verleent niets.
- **Zeven diensten** die gegevens schrijven draaien nu binnen `alsDienst`:
  bewaarveger, webmaker-plan, prplus, payroll-bijwerken, zelfzorg, rtgai en
  agenda-ics. Ook wat verderop uit hun werk volgt, draagt die actor, via de keten
  van `kern/envelop.js`. De geplande publicatie van een site noteerde `null` als
  wie en noteert nu `dienst:webmaker-plan`.
- **De lijst is gesloten.** Een onbekende dienst gooit, en
  `test/dienstidentiteit.test.js` zakt zodra de bron een dienst noemt die niet is
  verklaard, of een verklaarde dienst nergens draait. Vier mutaties laten de
  toets zakken.
- **Een toestel schrijft als `toestel:<id>`**, niet als het lid. Het lid staat in
  de meting zelf.

**De zaakdoos krijgt een eigen sleutel, in de schaduw.** De vloot authenticeerde
met EEN gedeelde sleutel (`RTG_DOOS_SLEUTEL`), en een doos noemde zichzelf in het
verzoek (`body.doos`). Wie die sleutel had, kon zich dus voor elke doos uitgeven.
Nu staat er een sleutel per doos naast (`kern/zaakdoos/sleutels.js`, zoals bij de
toestellen):
- 48 hex-tekens, een keer getoond, en in de opslag alleen een hash;
- uitgeven en intrekken kan alleen de eigenaar, met dezelfde extra bevestiging als
  bij boardroomtoegang (`/api/office/doos/sleutel` en `.../weg`);
- met een eigen sleutel komt de NAAM uit het register en niet uit het verzoek;
- de meting draagt `bewezen` en het wereldbord laat het verschil zien;
- op de bus schrijft de doos als `doos:<naam>`, maar alleen als hij bewezen is: een
  zelfopgave op de bus zetten zou een verzonnen identiteit bewijzen.

De doos stuurt de eigen sleutel mee als hij er een heeft (`RTG_DOOS_ID` en
`RTG_DOOS_EIGEN_SLEUTEL`, via `kern/zaakdoos/koppen.js`). De gedeelde sleutel
werkt nog. Elke geldige aanroep telt onder de weg waarlangs hij kwam
(`/api/office/doos/sleutels`); de gedeelde sleutel weghalen is een apart besluit.

**Wanneer de gedeelde sleutel dicht mag: als elke doos er een heeft** (besluit
van de eigenaar, 23 september 2026). Daarvoor moet je zien WELKE dozen nog op de
gedeelde sleutel melden, en dat stond nergens. Het overzicht draagt nu
`nogGedeeld`: per naam de laatste keer en het aantal, over de laatste zeven dagen,
met `heeftEigen` als er al een sleutel is uitgegeven die nog niet op de doos
staat. De naam is een ZELFOPGAVE (de doos zegt hem zelf, met de gedeelde
sleutel) en het overzicht zegt dat er ook bij. Wie de gedeelde sleutel heeft, kan
namen verzinnen: daarom een regel per naam en geen reeks, na dertig dagen stilte
valt een naam uit de opslag, en er staan er nooit meer dan tweehonderd. De
boardroom toont het onder *De zaakdozen*, met uitgeven en intrekken voor de
eigenaar.

**De schakelaar staat er nu ook** (24 september 2026): `/api/office/doos/gedeeld/zet`,
alleen de eigenaar, met de passkey (`eigenaar-doossleutel-gedeeld`), en een knop
onder *De zaakdozen*. Het register weigert DICHTZETTEN zolang `nogGedeeld` niet
leeg is, met de namen in de weigering -- anders staat een werkende doos morgen
stil zonder dat iemand het zag aankomen. Weer openzetten kan altijd: dat is de
noodweg. Staat hij dicht, dan geeft de wacht (`routes/doos-wacht.js`) een goede
gedeelde sleutel een 403 met de reden, zonder hem als afketser te tellen (geen
IP-blokkade), en de doos blijft in `nogGedeeld` staan zodat het kantoor ziet
welke nog om moet. Een eigen sleutel komt gewoon binnen. Standaard staat hij
open; dichtzetten is aan de eigenaar.

**Die schermen vonden een gebrek dat geen toets zag: drie zware routes waren met
een passkey onbereikbaar.** De ceremonie kent alleen de namen in `ZWARE_ACTIES`
(`kern/webauthn-acties.js`), en `eigenaar-kantooruitnodiging`,
`eigenaar-doossleutel`(`-weg`) en `bank.incasso` stonden daar niet in. Zonder
passkey gaat een zware handeling op de terugval door, dus elke toets bleef groen.
Zodra de eigenaar een passkey zet, weigert de ceremonie de naam, en is de route
dicht voor precies de mens die hem mag gebruiken. De incassoronde is de gouden
geldketen van MACHINE.md par. 5a. De reparatie zit bij de oorzaak:
`kern/zwaarbewijs.js` weigert een onbekende naam bij de EERSTE aanroep met een
500, ook zonder passkey. De toets die de incassoronde loopt, zakte daar meteen
op. Daarnaast leest `test/eigenaarbevestiging.test.js` toets 0b elke naam die een
route als zware ceremonie eist; die lezing is de tweede lijn, want hij miste eerst
een naam met een punt en een naam via een hulpfunctie.

**Webhooks van aanbieders schrijven nu als `aanbieder:<naam>`** (stripe, mollie,
adyen, munt, storingen: een gesloten lijst), en alleen NA de controle van hun
handtekening. Bij Mollie is dat na het opnieuw ophalen van de betaling, want het
bericht zelf is geen bewijs. Een onbewezen afzender, zoals de demo-afzender,
draait zonder actor. De eerste versie gebruikte `AsyncLocalStorage.enterWith`, en
de toets vond dat de identiteit daarmee in de asynchrone context van de aanroeper
bleef hangen. Het werk na de handtekening gaat daarom als functie in `alsAanbieder`.

Getoetst in `test/doossleutels.test.js` en `test/dienstidentiteit.test.js`. Negen
mutaties laten de toetsen zakken, waaronder de eigen sleutel negeren, de naam uit
het verzoek nemen, een niet-eigenaar laten uitgeven, niet intrekken, de sleutel
in de opslag zetten en de aanbieder niet zetten.

**Wat nog niet staat.** De overige timers die niet schrijven (infrastructuur)
zijn niet omgezet. De toegangsreview (par. 5g) toont diensten, dozen en
aanbieders niet, want die houden geen zetel.

---

## 6. Bevindingen die niet op het ontwerp hoeven te wachten

| # | bevinding | voorstel | stand |
|---|---|---|---|
| B1 | `/api/office/export.csv` liet geen enkel spoor na | een journaalregel die weigert als hij niet vaststaat (`noteerVast`) | **staat** (23 september 2026; `test/ledenbaliespoor.test.js` toets 8, onder `schrijf-verloren` geen CSV) |
| B2 | `server/kern/appstore/vierogen.js` liet door zonder identiteit (`onbekend`) | weigeren met `geen-identiteit` en de weg eromheen | **staat** (23 september 2026; `test/appstore-vierogen.test.js` toets 0, `test/appstore-persoon.test.js` toets 7: de gedeelde code tekent een persoonlijke inzending niet meer af) |
| B3 | de kantoor- en leveranciersstream toetsten alleen bij het openen | bij elk bericht de sessie en de rechten opnieuw | **staat** (23 september 2026; par. 5b) |
| B4 | `/media/:naam` zonder toegangscontrole, een jaar `public` gecachet | eerst meten wat er staat; privémateriaal achter een korte, ondertekende link | vraagt een besluit |
| B5 | `employment.js` verwees naar een `offboarding.js` die niet bestaat | de verwijzing eerlijk maken | **staat** (verwijst nu naar `verandering-eigendom.js`) |
| B6 | de auditketen is niet extern verankerd | `server/lib/keten-anker.js` in bedrijf nemen | vraagt een besluit (waar) |
| B7 | `/api/office/doc` leverde paspoortscans aan de gedeelde code | op naam, zoals de lijst | **staat** (23 september 2026; gevonden door de A3-meting, par. 5a) |

---

## 7. Besluiten van de eigenaar

**Alle vijf genomen op 23 september 2026, telkens de aanbevolen keuze:** A1
vervangen (geleidelijk, `GEZAG.json` mag alleen dalen), A2 de eigenaar is geen
dagelijkse superuser (stap-op en reden bij gevoelige lezingen, ook voor hem),
A3 default-deny op de draaiende server, eerst in de schaduw, A4 eigen rollen
alleen als bundel van bestaande werkwoorden met een rechtensimulatie vooraf,
en A5 een agent handelt onder een eigen identiteit (`ai:<naam>`) namens een
mens. Wat hieronder staat is de afweging zoals die is voorgelegd; genomen is
niet gebouwd -- de stand per onderdeel blijft in par. 4 en 5.

**A1 -- Vervangt de beleidsmotor de vijf gezagsvocabulaires?**
- **(aanbevolen)** Ja, geleidelijk: elke vocabulaire die verhuist verdwijnt uit
  `GEZAG.json`, en dat getal mag alleen dalen. *Kost:* de motor moet de vijf eerst
  in de schaduw nadoen voordat er een weg kan.
- Nee, de motor komt ernaast. *Kost:* een zesde vocabulaire, precies wat INT-01
  verbiedt.

**A2 -- Blijft de eigenaar een dagelijkse superuser?**
- **(aanbevolen)** Nee. De eigenaar houdt de hoogste bestuursbevoegdheid, maar
  gevoelige lezingen (leden-, HR- en financiële dossiers) vragen ook voor hem een
  stap-op en een reden, en hij krijgt, net als iedereen, benoemingen. *Kost:* meer
  passkeymomenten voor u.
- Ja, de eigenaar blijft overal door. *Kost:* een gestolen eigenaarsessie opent
  alles.

**A3 -- Default-deny op de draaiende server?**
- **(aanbevolen)** Ja, eerst in de schaduw: een route zonder verklaarde poort
  wordt geteld, na rijpheid geweigerd. *Kost:* elke nieuwe route moet een poort
  verklaren.
- Alleen in de toetsen, zoals nu. *Kost:* een route die door de toetsen glipt, staat
  open in productie.

**A4 -- Mogen organisaties eigen rollen maken?**
- **(aanbevolen)** Ja, als bundel van BESTAANDE werkwoorden, nooit met nieuwe
  werkwoorden, en met een rechtensimulatie vóór activering.
- Nee, alleen de vaste pakketten.

**A5 -- Hoe handelt een agent?**
- **(aanbevolen)** Met een eigen identiteit (`ai:<naam>`), namens een mens, en het
  spoor noemt beide. De effectieve bevoegdheid blijft de doorsnede van mens, agent,
  doel en gegevensbeleid. *Kost:* de afspeelweg van `server/kern/stuur.js`, die
  vandaag het token van de gebruiker hergebruikt, moet om.
- Zoals nu: de agent handelt met het token van de gebruiker. *Kost:* in het spoor is
  niet te zien of een mens of Rahul iets deed.

---

## 7a. Gebruiken vraagt een account (eigenaarsbesluit 19 oktober 2026)

**Gebruik vraagt een account met minimaal een gratis account, behalve de
expliciete uitzonderingen hieronder.** Een functie mag daarnaast een pas,
gekeurde identiteit of rol vragen. Uitgevoerd door de APPWERKT-agent Toegang; de doorlopende toets is
de bezoekersvorm in `scripts/lib/doelgroepsessies.js`: een uitgelogde bezoeker
bereikt buiten de uitzonderingen niets.

Uitzonderingen, elk met de reden in `scripts/lib/publiek.js`:

1. inlog, registratie en wachtwoordherstel;
2. de ballotage-intake vóór het account;
3. de ondertekende webhooks van providers;
4. de openbare landing met de paspagina's;
5. de beschermingsdeur voor mensen in nood (`HDI.md` par. 7);
6. machine-tot-machineverkeer met een eigen handtekening, en een tv of tweede
   scherm dat koppelt met een eenmalige code van een ingelogd lid;
7. wat de wet openbaar wil: de jaarverslagen van de RTFoundation (ANBI), en niets
   daarnaast;
8. de accountloze Diner-tafelgast uit de gebruikersopdracht van 20 december
   2026: uitsluitend een door de manager expliciet uitgegeven `diner-tafel`-QR.
   De server maakt een tijdelijke deelnemer (`Gast N`) op die gewone tafel en
   bindt iedere vervolgactie en betaalherhaling aan de actuele uitgifte, het
   doel, de plek, het verval en de intrekking. Een oude QR krijgt deze scope
   alleen door bewuste rotatie. Kamer, club, bezorgen en persoonlijke Pay
   krijgen hierdoor geen toegang. Een aangeboden Authorization-header wordt
   altijd gecontroleerd, ook als hij leeg, ongeldig of ingetrokken is; er is
   dan geen terugval naar anoniem. Een account dat aanschuift houdt zijn
   accountbinding. Leeftijd blijft een door personeel te verifiëren feit.
   Een gewone bon of tegoed mag aan de eigen tafelsessie worden gekoppeld;
   de actuele toegang en bonsoort worden vóór de bindingsmutatie herlezen.
   Iedere meegegeven transportsleutel bij accountloos aanschuiven
   (`Idempotency-Key` of `idem`, `idempotentieSleutel`, `idempotencyKey` in de
   body) heeft de vorm van 32 hextekens of een canonieke UUIDv4. De client moet
   deze willekeurig genereren met zijn cryptografische toevalbron; formaat
   bewijst geen entropie.
   Alleen daarmee kan het verloren instapantwoord binnen het bestaande
   transportcachevenster worden hervat, na actuele QR-controle en zonder
   tweede deelnemer of QR-verbruik. Zonder transportsleutel blijft het eenmalige
   antwoord gelden. Beide bestaande kasten hervatten in hun oorspronkelijke
   volgorde na de actuele toegang, ook na wachten; sleutelprioriteit blijft
   gelijk. Accountjoins behouden hun bestaande sleutelformaten.

Uitgewerkt op dezelfde dag:

- Een kind of gastprofiel hangt aan het account van een ouder of eigenaar.
- Een klant aan tafel buiten uitzondering 8, op een gastlink of bij een vacature maakt in het scherm
  zelf snel een gratis account (`public/shared/accountdeur.js`) en gaat daarna
  verder waar hij was.
- Aannemen koppelt de nieuwe medewerker direct aan zijn account, zonder kassacode.
- De codeportalen van de RTFoundation (partner, gemeente, ondernemer,
  vrijwilliger, donateur, club, hulpvrager) vragen een account; de code koppelt
  dat account aan het dossier. Een hulpvrager in acute nood gaat via de
  beschermingsdeur.
- Een politieke partij handelt via een account met een partijrol die het kantoor
  koppelt; de partijsleutel is geen geloofsbrief meer. Dit vervangt het besluit
  van 29 september 2026 dat de partij niet aan een RTG-account hangt.
- Een passkey en de RTG Pay-wallet horen bij elk account, ook een gratis
  account (tweede besluit van 19 oktober 2026). Wat de wallet aan grenzen heeft
  (limieten, keuring), blijft gelden. Een kind- of gezinsprofiel bindt geen
  eigen toestel; dat loopt via de ouder.
- De omzetdag van een zaak loopt tot haar sluitingstijd, zonder ingestelde tijd
  tot 05:00 lokale tijd; een terugbetaling die vastloopt staat op de bestaande
  kantoorlijst openstaand; en 'Heel RTG' vindt elke app die een lid mag openen
  (zelfde dag).

## 8. Grenzen

1. **De actor komt uit de sessie, nooit uit het verzoek.** Par. 0 vond zeven
   plekken waar dat niet zo was; `check` hoort er een regel voor te krijgen.
2. **Een benoeming verleent nooit meer dan haar rol**, en een tekengrens versmalt
   alleen.
3. **Niemand benoemt zichzelf** en niemand keurt zijn eigen voorstel, ook de
   eigenaar niet.
4. **Een besluit draagt altijd zijn opbouw.** Een ja zonder "waarom" is een
   orakel.
5. **`ONBEKEND` is geen `WEIGEREN`, en ook geen `TOESTAAN`.** Bij een storing weigert
   een handeling die iets verplaatst; een lezing mag door, met het spoor erbij
   (`besluit.js`, `veiligeUitkomst`).
6. **Een agent kan nooit meer dan de mens namens wie hij handelt**, en geld verlaat
   het huis nooit vanzelf.
7. **Er komt geen score op een mens**, ook geen "risicoscore" op een medewerker
   voor toegangsreviews: een review toont wat iemand MAG en wat hij GEBRUIKT, nooit
   een cijfer.
8. **Geen tabel met alle rechten van alle domeinen.** De motor bezit de grammatica,
   het domein de werkwoorden.
