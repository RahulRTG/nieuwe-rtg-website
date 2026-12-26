# De Koppelpoort — externe ontwikkelaars met een contract

> **De App Store is een poort met een *cel* erachter. De Koppelpoort is een poort met een *contract* erachter.**  
> *RTG bepaalt de infrastructuur. De ontwikkelaar bepaalt de toepassing. Het lid bepaalt de toegang.*

**Status:** ontwerpplan (25 december 2026). Dit document **bouwt niets**, zet niets op een scherm en verklaart niet dat de voorgestelde Koppelpoort-onderdelen al draaien. Het hoort naast [APPSTORE.md](APPSTORE.md), [DEVELOPERCLOUD.md](DEVELOPERCLOUD.md) en het overkoepelende planoverzicht [OPEN-PLANNEN.md](OPEN-PLANNEN.md) als voorstel om eerst te beoordelen en pas nádat `main` groen is voor livegang te implementeren.

---

## 1. De vier uitgangspunten (eigenaarsbesluit)

### 1.1 `contact.optin` — onder strikte voorwaarden
- Standaard ontvangt een externe app **uitsluitend een app-specifieke (pairwise) pseudonieme identificatie** per `(app, org, lid)`, zodat twee externe apps hetzelfde lid nooit onderling kunnen correleren.
- Contactgegevens worden uitsluitend vrijgegeven na **expliciete toestemming per app, per gegeven en per doel**.
- Toestemming is **onmiddellijk intrekbaar** (propagatie via de Redis-bus over alle instances).
- **Iedere gegevensuitwisseling** wordt geregistreerd in het inzagelog (`server/inzagelog.js`).
- **Marketingtoestemming** staat volledig los van functioneel contact.
- **Reeds ontvangen gegevens:** intrekking stopt onmiddellijk alle toekomstige toegang en stuurt een ondertekend intrek-event (`contact.revoked` / `privacy.deleted`). Verwijderings- en bewaartermijnen voor eerder ontvangen gegevens worden afzonderlijk **contractueel** (verwerkersovereenkomst) vastgelegd.

### 1.2 De drie anker-integraties (*brug, geen afhankelijkheid*)
| Domein | Potentiële partners | Strategische waarde |
|---|---|---|
| Boekhouding | Exact, Moneybird, AFAS | Financiële infrastructuur zonder verplichte migratie |
| Agenda | Microsoft, Google | Productiviteit en tijdbeheer in de bestaande werkflow |
| Hospitality | Oracle MICROS, Lightspeed | Horeca, hotels en retail — overstappen zonder bestaande kassa/hardware op te geven |

Integratie is een brug naar RTG, geen afhankelijkheid van derden.

### 1.3 Partnerfee — vast aan de 0%-belofte
| Onderdeel | Tariefvoorstel |
|---|---|
| Launching partners, jaar 1 | € 0 |
| Commissie op omzet | **0%** |
| Standaard ontwikkelaarstoegang | Gratis |
| Enterprise-integraties | Vast abonnement |
| Intensief API-gebruik | Transparant verbruikstarief (op gemeten verbruik) |
| Aanvullende SLA en ondersteuning | Betaald |

RTG verdient aan infrastructuur en dienstverlening, niet aan het opeisen van een deel van andermans omzet.

### 1.4 De tien publieke capabilities (Koppelpoort v1)
Strikte afbakening: **geen toegang** tot de identiteitskluis zonder opt-in, privéberichten, persoonlijke AI-context, beveiligingssleutels, interne databases of betaalautorisaties.

*(Geverifieerde aansluiting op de huidige broncode @ `main`: de genoemde routes zijn vandaag interne app-/leveranciersroutes en **nog geen** externe OAuth-endpoints.)*

| Capability | Functie | Bestaande interne bron (aan te sluiten in v1) | Status in Koppelpoort |
|---|---|---|---|
| `identity.basic` | App-specifieke (pairwise) pseudonieme ID | `server/accounts/`, `server/kern/appstore/machtigingen.js` | Nieuw (HKDF/HMAC per `(app, org, lid)`) |
| `contact.optin` | Vrijgegeven contactgegevens (per gegeven + doel) | `server/inzagelog.js`, `server/kern/appstore/context.js` | Nieuw (`machtigingen.js` + `contact.revoked`) |
| `organisation.read` | Beperkte bedrijfsgegevens | `server/routes/tenant.js` (`/api/tenant/status`), `server/routes/concern/` | Bestaat intern; externe read-projectie nieuw |
| `calendar.read` | Agenda inzien | `server/routes/agenda.js` (`/api/agenda/mijn-lijst`, `/bereik`) | Bestaat intern; OAuth-laag nieuw |
| `calendar.write` | Afspraken beheren | `server/routes/agenda.js` (`/toevoegen`, `/wijzig`, `/verwijder`, `/bewaar`) | Bestaat intern; idempotentie + OAuth nieuw |
| `commerce.orders.read` | Bestellingen inzien | `server/routes/member/boeken.js` (`/api/orders/mine`), `server/routes/supplier/orders/` | Bestaat intern; org-scoped read-projectie nieuw |
| `commerce.orders.write` | Bestellingen verwerken *(zonder betaalautorisatie)* | `server/routes/supplier/orders/afhandeling.js` (`/status`, `/sectie`, `/station`) | Bestaat intern; betaalstappen uitgesloten |
| `reservations.manage` | Reserveringen beheren | `server/routes/member/handel/uitjes.js`, `server/routes/supplier/reserveringen.js` | Bestaat intern; OAuth + idempotentie nieuw |
| `finance.invoices.read` | Facturen inzien | `server/routes/facturatie.js` (`/api/supplier/facturen/mijn`, `/pdf`) | Bestaat intern; OAuth-laag nieuw |
| `finance.invoices.write` | Facturen aanmaken *(strikt idempotent; geen betalingen/terugboekingen)* | `server/routes/facturatie.js` (`/api/supplier/facturen/maak`) | Bestaat intern; `betaald` blijft uitgesloten in v1 |

---

## 2. Architectuur: één beveiligingsmodel, twee ontwikkelroutes

**Geen zevende begrip en geen tweede identiteitsmodel.** Een externe ontwikkelaar gebruikt dezelfde `org` (uitgever), dezelfde `app`-identiteit, dezelfde `machtigingen + doelen` (`server/kern/appstore/machtigingen.js`), dezelfde `keuring` + vier-ogen-besluit, dezelfde actor-envelop (`app:<sleutel>` naast `dienst:<naam>` en `ai:rahul`), en dezelfde CLI (`scripts/rtg.js`).

```mermaid
flowchart LR
  subgraph Maker["Externe ontwikkelaar (eigen cloud)"]
    B["Bestaande SaaS / backend"]
    CI["CI/CD (GitHub / GitLab)"]
  end

  subgraph RTG["RTG Ecosystem (Identiteit · Machtigingen · Doelen · Inzagelog)"]
    CEL["Baan 1: App Store (De Cel)\niframe sandbox · CSP sandbox\nconnect-src 'none' · form-action 'none'\nbase-uri 'none' · object-src 'none'"]
    KP["Baan 2: Koppelpoort (Het Contract)\nOAuth 2.1 + PKCE (S256)\nOpenAPI 3.1 (10 capabilities)\nRTG:WEBHOOK:v1"]
    M["Één machtigingen- &\ndoelenpoort"]
    BUS["Eventbus + Inzagelog\n(bus.js · envelop.js · idem.js)"]
    ORG["Tenant / Org\n(SSO + SCIM + contract)"]
  end

  CI -->|"APPPUB. token\n(alleen indienen)"| KP
  B <-->|"HTTPS · kortlevend token\nrate limit · tenant-isolatie · noodstop"| KP
  BUS -->|"Ondertekende webhook\nreplaybescherming · SSRF-wacht\nretry · DLQ · replay"| B
  CEL <-->|"Brug (bestaand)"| M
  KP <--> M
  M <--> ORG
  M <--> BUS
```

### Baan 1 — De Cel (blijft ongewijzigd streng)
`connect-src 'none'` is **nooit** op zichzelf voldoende voor sandbox-isolatie. In de huidige bron (`server/routes/appstore/cel.js` en `server/kern/appstore/brugklant.js:57-60`) staat daarom al een gestapelde grens:
- `iframe sandbox="allow-scripts"` (zonder `allow-same-origin`, `allow-forms`, `allow-popups`, `allow-top-navigation`);
- CSP-header `sandbox allow-scripts` op de celroute zelf;
- `connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'`;
- leeg `allow` (geen camera/microfoon/geolocatie) en hash-integriteit bij elke lezing.

*Bekende restgrens:* CPU- of geheugenuitputting (oneindige lus in een cel-script) wordt niet door CSP alleen opgelost; dat blijft een bewuste browser-/runtime-grens.

### Baan 2 — De Koppelpoort (te bouwen)
- **Geen server-side code van derden** binnen RTG; partners draaien hun eigen backend.
- **OAuth 2.1 + PKCE (`S256`)** met kortlevende access tokens (15 min) en roterende refresh tokens (replay = directe intrekking van de hele keten).
- **Scopes 1-op-1 uit `machtigingen.js`** met gesloten doelenlijst en vergunningsdiff bij elke update.
- **Ondertekende uitgaande webhooks (`RTG:WEBHOOK:v1`)** via `bus.js` en `server/kern/ssrf`: domeinscheiding, tijdstempel tegen replay, 24 uur sleutelrotatie-overlap, exponentiële retry, dode-brievenbak (DLQ) en handmatige `replay`.
- **Verplichte idempotency** (`Idempotency-Key`) op elke schrijf-capability (`calendar.write`, `commerce.orders.write`, `reservations.manage`, `finance.invoices.write`).
- **Rate limiting** per `(app, org)` en per IP, **harde tenant-isolatie** op elke query, en een **centrale noodstop** (per app, per org of platformbreed via de Redis-bus en Sentinel).
- **Eerlijke bereikklasse** in `server/kern/appstore/bereik.js`: een Koppelpoort-app krijgt altijd expliciet `spreekt met <domein>` — nooit `zonder bereik`.
- **Verplichte levenscyclus-events**: `contact.revoked`, `grant.revoked` en `privacy.deleted`.

---

## 3. De zeven bouwstenen (≤ 10 KB per servermodule, zero-dependency)

| # | Bouwsteen | Bestaand fundament | Nieuw te bouwen |
|---|---|---|---|
| 1 | OAuth 2.1 + PKCE + pairwise ID | `server/sso/`, `server/kluis.js`, `server/kern/stroomticket.js` | Nieuwe OAuth/PKCE- en pairwise-ID-modules (te plannen, nog niet aanwezig) |
| 2 | OpenAPI 3.1 uit de bron | `scripts/capabilities.js` | Nieuwe OpenAPI-generator → `KOPPELPOORT-OPENAPI.json` (drifttest in CI) |
| 3 | Uitgaande webhooks (`RTG:WEBHOOK:v1`) | `server/bus.js`, `server/kern/envelop.js`, `server/kern/ssrf`, `server/lib/idem.js` | Nieuwe webhook-leverings- en DLQ-modules (te plannen, nog niet aanwezig) |
| 4 | `contact.optin` + intrek-event | `server/inzagelog.js`, `server/kern/appstore/context.js` | Uitbreiding `machtigingen.js` (functioneel vs. marketing apart) |
| 5 | Private enterprise-catalogus | `CONCERN.md`, `TENANT.md`, private app-uitnodigingen | Eerst `CONCERN` + `TENANT` samenleggen (geen derde register) |
| 6 | Headless CI-publicatie & sandbox | `scripts/rtg.js`, `public/apps/appstore-uitgever.html` | `APPPUB.`-token (alleen indienen, nooit goedkeuren) + synthetische proef-tenant |
| 7 | Inkoopdossier & SLA-kaart | `server/kern/appstore/dossier-grenzen.js`, `SLO.json`, `paspoort.js` | Exacte scopes, externe host(s), retentie en *"wat deze koppeling nooit ontvangt"* |

---

## 4. De vier eerlijke bakken

| Bak | Onderdelen |
|---|---|
| **Staat** | De cel (`connect-src 'none'`, `form-action 'none'`, `base-uri 'none'`, `object-src 'none'`), `org`-uitgever, `manifest` + `machtigingen` + gesloten `doelen`, vergunningsdiff, proefkeuring, vier-ogen-besluit, kanaaldossier, `scripts/rtg.js`, `SSO`/`SCIM`, `bus.js`, `ssrf`, `idem.js`, `inzagelog.js`, `dienstidentiteit` |
| **Een stap weg** *(ná livegang van `main`)* | OAuth 2.1 + PKCE, pairwise ID's, `RTG:WEBHOOK:v1` + DLQ/replay, OpenAPI-export van de 10 v1-capabilities, `contact.optin`, `APPPUB.` CI-token, proef-tenant, TypeScript-typings |
| **Besluit nodig vóór bouwstart** | Exacte veldenlijst (allowlist) per van de 10 capabilities; contracttekst/DPA voor verwijdertermijnen na `contact.revoked`; welke 3 concrete partners eerst als design partner worden benaderd |
| **Jaren weg (bewust niet doen)** | Server-side code / managed databases van derden op RTG-servers ([DEVELOPERCLOUD.md](DEVELOPERCLOUD.md) §3.4), vrij uitgaand netwerk uit de cel, betaalautorisaties/payouts in Koppelpoort v1 |

---

## 5. Uitvoeringsvolgorde

1. **Spoor 1 (`main` → livegang eerst):** `main` groen maken (`test/assets.test.js`, `test/grand-integratie.pg.test.js`, `N40`, `N38`, `ronde.yml`, relevante open PR's) en de eerste live release (`READY_ZONDER_RAIL`) + pilotklanten afronden.
2. **Spoor 2, fase 1 — Schema & contract:** voor elk van de 10 capabilities de exacte request-/response-allowlist, foutcodes en mutatiecontracten vastleggen op basis van de bestaande routes uit §1.4.
3. **Spoor 2, fase 2 — Kern & mutatieproeven:** OAuth 2.1 + PKCE, pairwise ID, `RTG:WEBHOOK:v1`, `contact.optin`, `inzagelog` en noodstop bouwen, elk met een regressietest die op de oude stand zakt.
4. **Spoor 2, fase 3 — Drie anker-integraties:** boekhouding (Exact / Moneybird / AFAS), agenda (Microsoft / Google) en hospitality (Oracle MICROS / Lightspeed) inzetten als eerste echte gebruikers van de Koppelpoort.
5. **Spoor 2, fase 4 — DX, sandbox & launching partners:** `scripts/rtg.js` uitbreiden (`openapi`, `webhook replay`, `publish --token`), proef-tenant, TypeScript-typings en 0%-fee launching-partnerafspraken.

---

## 6. Verplichte bewijzen vóór v1 open mag

1. **Cross-tenant lektest** (2 orgs, 2 PostgreSQL-instances) over alle 10 capabilities.
2. **Pairwise-correlatietest:** hetzelfde lid krijgt bij app A en app B aantoonbaar twee onherleidbare ID's.
3. **Intrek-, replay- & noodstoptest:** hergebruik van een refresh token trekt de hele keten in; intrekking stopt verzoeken én stuurt `contact.revoked`; de noodstop blokkeert direct over alle instances.
4. **SSRF-, redirect-, idempotency- & drifttest:** geen `127.0.0.1`/RFC1918/redirects op webhooks; dubbele `*.write`/`*.manage` met dezelfde `Idempotency-Key` boekt exact één keer; `KOPPELPOORT-OPENAPI.json` faalt in CI bij drift.
5. **Cel-grensbewijs:** `connect-src 'none'`, `form-action 'none'`, `base-uri 'none'`, `object-src 'none'` en leeg `allow` blijven harde poorten in de keuring.
