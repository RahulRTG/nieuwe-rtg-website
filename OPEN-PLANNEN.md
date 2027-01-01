# Open plannen — één overzicht van alles wat nog niet is uitgevoerd

**Stand:** 27 december 2026, gecontroleerd tegen `main` @ `8d0d3f9f` en de open PR's van die ochtend.

> Dit document is een **navigatie- en uitvoeringsindex**, geen tweede bewijs- of completion-register. `npm run productie:status`, `APPWERKT.json` en de bronbestanden zelf blijven altijd leidend. Geen enkel onderdeel hieronder wordt door deze lijst als "klaar" of "live" verklaard.

---

## Besluit: alles wat is toegezegd hoort bij de afbouw (1 januari 2027)

De eigenaar koos op 1 januari 2027 de volledige scope: elk onderdeel dat in de documenten `toegezegd` is, wordt gebouwd, aangesloten en bewezen. Dat vervangt de eerdere volgorde waarin Golf 3 en 4 tot na de livegang bleven liggen. De lijst is gesloten: nieuwe ideeën komen er niet bij. De bron blijft het blok `toezegklassen` in `APPWERKT.json`; hier staat geen tweede lijst.

Wat dit besluit niet verandert: wat `afgewezen-met-grens` is, blijft afgewezen; wat `vraagt-besluit` is, wacht op een besluit per onderdeel; wat `extern` is, wacht op de partij buiten de code; en de productiepoorten blijven gelden.

**Eerst naslaan, dan bouwen.** De documenten lopen achter op de code. Bij de eerste steekproef stonden XLSX, DOCX schrijven, de toegangsreview, slapende rechten en de nieuwsbrief nog open terwijl ze gebouwd en getoetst waren. Elke golf begint daarom met het naslaan van zijn regels; een regel gaat alleen naar **staat** met een bestand en een geslaagde toets.

| Golf | Onderwerp | Documenten |
|---|---|---|
| 1 | De open PR's en een groene `main` | paragraaf 0 en 1 |
| 2 | Toegang en rechten | `AUTHORITY.md`, `BENOEMING.md`, `REPRESENTATIE.md`, `WEERBAARHEID.md`, `EIGENAAR.md`, `MIJNRTG.md` |
| 3 | De lanceerbare kern: Edge, reizen, navigatie, afspraken | `EDGE.md`, `NAVIGATIE.md`, `TRAVELCOMMERCE.md`, `AFSPRAAK.md`, `CONCIERGE.md`, `MAATSTAF.md` |
| 4 | Werk en kantoor | `OFFICE.md`, `KANTOOR.md`, `PERSONEEL.md`, `ARBEID.md`, `MARKETING.md`, `ACADEMY.md`, `ECONOMIE.md` |
| 5 | Mens en gemeenschap | `MENSNETWERK.md`, `RUGDEKKING.md`, `CARRIERE.md`, `GEMEENSCHAP.md`, `SAMENLEVING.md`, `POLITIEK.md`, `STAGE.md`, `CONNECT.md`, `VERDER.md`, `MENS.md`, `HDI.md` |
| 6 | AI, techniek en bewijs | `INTELLIGENTIE.md`, `AUTONOMIE.md`, `TOESTEL.md`, `CODE.md`, `VERANDERING.md`, `KEURING.md`, `CREATE.md`, `SOFTWAREMARKT.md`, `WERKRUIMTE.md`, `BETROUWBAARHEID.md` |

Onderdelen met de stand **jaren weg** horen bij hun golf, maar sommige kunnen niet met code alleen af: ze vragen gebruikscijfers over meerdere perioden, een externe bron of een standaard die nog niet af is. Die krijgen bij het naslaan hun voorwaarde erbij en worden niet als gebouwd gemeld.

---

## 0. Eerst: livegang- en CI-blockers (Golf 1)

Zonder deze punten kan `release-image.yml` geen ondertekende release-kandidaat bouwen en blijft `node scripts/productie-status.js` op `PRODUCTION_STATUS=BLOCKED`.

| # | Blokkade | Bron / bewijs | Wat nodig is |
|---|---|---|---|
| ~~L1~~ | ~~Jaarwisselingsbug in `test/assets.test.js`~~ | #802 | **Opgelost op `main`.** |
| **L2** | CI op `main` is rood | Issue #807 (run `51933206767`) | `test/laatste-twee-endpoints.test.js` toets 6 en de schermtoets op het Rome-concept; oorzaak nog niet vastgesteld. De eerdere fout in `test/grand-integratie.pg.test.js` (#800) sloot zichzelf na de groene run `51923859106` |
| ~~L3~~ | ~~`N40` — techniekinlog mist gedeelde wachtwoordrem~~ | #802, `server/routes/techniek/inlog.js` | **Opgelost op `main`.** |
| ~~L4~~ | ~~`N38` — zaakdoos-journaalhaak vóór `jsonGzip()`~~ | #802, `server/opzet/poortwachters.js` | **Opgelost op `main`.** |
| **L5** | Onafhankelijke herkeuring | [RTG-V1-RELEASE-READINESS-AUDIT.md](RTG-V1-RELEASE-READINESS-AUDIT.md) | `N53`, `N54` en `N55` staan daar op `FIXED (ronde 9)`; een herkeuring door een ander dan de bouwer blijft open |
| **L6** | `ronde.yml` / `De Beproeving` rood | Issue #756 (run `50606378646`) | `ROL-LEK` (2× `rit aanvragen` 403), `VERHALEN` en `eventLoopP99Ms` (67.5 vs 64.8). De te grote samenvatting is in #802 aangepakt; sindsdien is er geen nieuwe ronde op `main` geweest |
| **L7** | `wacht.yml` / `Browsercanary` geannuleerd | Issue #293 (run `51080626836`) | Oorzaak vaststellen en weer groen draaien |
| **L8** | `test/bewijskosten.test.js` op ondiepe kloon | Issue #600 | Volledige git-geschiedenis in release-omgeving |
| **L9** | Geen groene `release-image.yml` kandidaat | Laatste run `39214433493` (19 okt 2026) | Eerst 4 groene prerelease-runs op exact dezelfde `HEAD`-commit, daarna `release-image.yml` |
| **L10** | Actuele release op `app.rahultravelgroup.com` | Issue #755 gesloten; live-sonde 27 december 01:40 en 07:49 UTC groen | De host is weer bereikbaar. Welke commit er draait is hier niet vastgesteld |
| **L11** | Twee ontbrekende publieke sleutels | `deploy/` (`productie-auditboek.js`, `TRUST.md`) | `audit-anker.pub` (+ ≥2 externe ankerbestemmingen) en `evidence-runner-v1.pub` toevoegen |
| **L12** | Config-, infra- & `RTF_IBAN`-poorten | `scripts/golive.js`, `scripts/lib/productie-oordeel.js` | PG 16, Redis 7, S3, ClamAV, coturn TURN (`turns:`), SMTP (SPF/DKIM/DMARC), `ERR_WEBHOOK_URL`, 2 back-updoelen (incl. WORM), `RTG_HERSTEL_SMS_UIT_BEWUST=1` (of SMS), `RTF_IBAN`, vers `owner-readback` bewijs |
| **L13** | Uitgaande betaalrail ontbreekt | `server/config/productie-geld.js` | `uitgaandGeconfigureerd: false` hardcoded → kies óf `READY_ZONDER_RAIL`, óf bouw en bewijs echte uitbetaalprovider + 5 live geldproeven |

---

## 1. Open PR's en verdeling (Golf 1/2)

Besluit van de eigenaar, 27 december 2026: **elke lopende opdracht krijgt een eigen PR**. #808 blijft één geheel en gaat als eerste naar `main`; de andere PR's nemen de tak van #808 als basis. Latere plannen (paragraaf 2 tot en met 5) krijgen pas een PR als eraan gebouwd wordt.

| PR | Basis | Onderwerp |
|---|---|---|
| **#808** | `main` | Bundel van `main` en #773, #774, #775, #776, #781, #785, #789, #790, #792, #793, #794, #796, #797, #798, #799, #803, #805, #806 en #809. Die PR's zijn gesloten zonder eigen merge |
| **#810** | #808 | Link wacht op de actuele domeincontrole |
| **#811** | #810 | Drop: SHARE, COPY, REQUEST en CONTINUITY |
| **#812** | #808 | World Network: vakmanrecept |

#757 (PostgreSQL 19) is afgewezen: de upgrade en een echte terugzetproef blijven open.

**Opdrachten die een eigen PR krijgen** (uitgezet op 27 december; het PR-nummer volgt als er een wijziging staat):

| Opdracht | Bron |
|---|---|
| Post-quantum cryptografie en back-upketen | eigen tak |
| Marketing en Werk OS, groep 1: privacy en veiligheid | vervolg op #766 en #791 |
| Marketing en Werk OS, groep 2: betrouwbare balie | vervolg op #766 en #791 |
| Hele reis en verzekeraars: werk van na #789 | vervolg op #789 |
| Edge-balk: werk van na #792 | vervolg op #792 |
| RTG Service: bellen en meekijken betrouwbaar | vervolg op #795 |
| CI op `main` | issue #807 |
| Weekronde | issue #756 |
| De wacht | issue #293 |

---

## 2. Grote openstaande bouw- en productplannen (Golf 3)

| Plan / bronbestand | Huidige stand | Wat nog openstaat om af te maken |
|---|---|---|
| **WorkOS 73-delige ondernemerssuite**<br>[docs/workos-ondernemersfuncties-integratieplan.md](docs/workos-ondernemersfuncties-integratieplan.md)<br>[docs/rtg-unified-business-uitvoeringsplan.md](docs/rtg-unified-business-uitvoeringsplan.md) | Deelketens gebouwd t/m contracteigenaar/licenties; volledige 73-delige opdracht open | Werkelijke gebruikstelemetrie van softwareleveranciers, externe opzegbezorging, automatische abonnementsincasso, brede B01-periodeafsluiting, resterende matrixrijen (63 functies + 10 voorzieningen) |
| **RTG NEXT / Premium-afbouwplan (114 capabilities)**<br>[docs/rtg-premium-afbouwplan.md](docs/rtg-premium-afbouwplan.md)<br>[docs/rtg-next/werkboek.md](docs/rtg-next/werkboek.md) | Planning & inventaris staan; opgeslagen Experience-status `NOT_TESTED` | Fases 1–5 doorlopen: 12 referentie-ervaringen, lanceerbare kern compleet maken, alle families migreren, ketens tussen apps, onafhankelijke eindkwalificatie |
| **De Koppelpoort (externe ontwikkelaars)**<br>[KOPPELPOORT.md](KOPPELPOORT.md) | Ontwerpplan op `main` (#801); nog niet gebouwd | OAuth 2.1 + PKCE, pairwise ID's, `RTG:WEBHOOK:v1` + DLQ/replay, OpenAPI 3.1-export voor de 10 v1-capabilities, `contact.optin` + intrek-event, `APPPUB.` CI-token, proef-tenant, 3 anker-integraties |
| **Developer Cloud, App Store & bouwtraject**<br>[DEVELOPERCLOUD.md](DEVELOPERCLOUD.md)<br>[APPSTORE.md](APPSTORE.md)<br>[docs/appstore-ecosysteem-en-lus.md](docs/appstore-ecosysteem-en-lus.md)<br>[docs/rtg-bouwtraject-uitvoering.md](docs/rtg-bouwtraject-uitvoering.md)<br>[SOFTWAREMARKT.md](SOFTWAREMARKT.md) | Cel (`connect-src 'none'`), `rtg` CLI, privé-distributie en verantwoordingsdossier staan | Private enterprise-catalogus (eerst `CONCERN.md` + `TENANT.md` samenleggen), event mesh voor derden, TypeScript-typings/emulator-uitbreiding, Foundry-meters, grote externe diensten met eigen runtime-capabilities |
| **Prijslijn & commercie**<br>[PRIJZEN.md](PRIJZEN.md) | Besluit van 21 dec (#785), AI-laag (#790) en maandgift (#793) zitten in #808; nog niet op `main` | #808 naar `main` brengen zodat site, `server/kern/pasladder.js`, contracten, facturen en voorwaarden exact dezelfde bedragen gebruiken; serviceprofielen en upgrades uitwerken |
| **RTG 2030 capabilitycontract**<br>[docs/rtg-2030.md](docs/rtg-2030.md)<br>[docs/rtg-2030-documenten.md](docs/rtg-2030-documenten.md) | Ontwerpvoorstel + documenten-pilot (trash/restore) | Migratie van capability-beleid naar één gedeeld contract buiten de documentenpilot; 21 woordenlijsten in `CAPABILITEIT.json` scheiden |

---

## 3. Technische & kwaliteitsmigraties (Golf 4)

| Plan / bronbestand | Huidige stand | Wat nog openstaat |
|---|---|---|
| **Gecontroleerde Rust-migratie (13 modules)**<br>[docs/rust-migratie.md](docs/rust-migratie.md) + `RUST-MIGRATIES.json` | 1 `canary` (`magnaat-capabilities`), 2 `pariteit` (`magnaat-economische-motor`, `pay`), 1 `rust-bouw` (`ledengids`), **9 `geregistreerd`** | Stap voor stap door `rust-bouw` → `pariteit` → `schaduw` → `canary` → `rust` (max 1 tegelijk in `schaduw`/`canary`): `db/index.js`, `pg/sync.js`, `magnaat-controle.js`, `magnaatwereld.js`, `rtgone.js`, `mail.js`, `routes/rtmail.js`, `public/shared/media.js`, `appgids-data/deel1.js` |
| **Frontend- & kwaliteitsroadmap (`docs/naar-9.5.md`)**<br>[docs/naar-9.5.md](docs/naar-9.5.md) | Grotendeels `[x]`; **7 open items** | `bootSession` + realtime-wiring in appshell, overige hete render-functies (esc/XSS), `check.js`-regel voor `innerHTML +=`, lege catches → `RTGNet.fout(...)`, skeleton-loaders, staat-dragende helpers groeperen, backoffice-lijstvirtualisatie |
| **RTG Loop Fabric**<br>[RTG-LOOP-FABRIC-FINAL-AFBOUW.md](RTG-LOOP-FABRIC-FINAL-AFBOUW.md) | 8 source-owned flows bewezen | 8 resterende PHASE-flows en 8 STOP-flows missen source-specifieke authority, retention, versioning, ChangeReceipt/recovery, besluit of schaalbewijs |
| **Publieke RTG Mail & Navigatie NL**<br>[docs/publieke-rtg-mail.md](docs/publieke-rtg-mail.md)<br>[NEDERLAND-WEGENNET.md](NEDERLAND-WEGENNET.md) | Code staat; beide standaard uit | DNS (MX/SPF/DKIM/DMARC), inkomende mailroute (`MAIL_INBOUND_PROVIDER=aws-ses` of `MAIL_IN_POORT`) en NWB-import (`npm run navigatie:nederland`) op productiehost |
| **VELOCITY (prestaties, opdracht eigenaar 28 december 2026)**<br>`server/db/collectie-vast.js`, `scripts/lib/machinepaar.js` | Geen aparte motor of dienst. Boeken en betalen verwerken alleen wat wijzigt, met een groeiwacht; de weekronde vergelijkt met `main` op dezelfde machine | In deze volgorde: (1) facturen en betaalontvangsten niet meer als één geheel wegschrijven; (2) groeiwacht op alle geldroutes en prestatiegeschiedenis per versie; (3) zwaar werk en grote zaken naast betalingen meten, alleen scheiden als dat nodig blijkt; (4) grens aan de wachtrij en een tijdslimiet per verzoek; (5) snelheid in de browser. Zelfregelende limieten, kosten per handeling en RP-5 pas met echte gebruikscijfers |
| **Verbinden en decentraliseren (richting, besluit eigenaar 30 december 2026)**<br>[RTG-WORKSPACE-RUNTIME.md](RTG-WORKSPACE-RUNTIME.md), [TOESTEL.md](TOESTEL.md), [CONSOLIDATIE.md](CONSOLIDATIE.md) | Alleen een richting; er is nog niets van gebouwd. Wat er is wordt verbonden. Geen tweede frontendframework, eventbus, designsysteem per OS, agentframework, CURE voor de frontend of capabilityregister | **Eerst de open PR's afronden.** Daarna: (1) de schermen: dat doet PR #821 al (315 van de 330 routes op 30 december), dus alleen afmaken en hier niets dubbel bouwen; (2) elke module en widget kan zelfstandig uitvallen zonder Edge mee te nemen, en designsysteem, Edge en Workspace Runtime sluiten op elkaar aan; (3) CURE, CODE, PROOF en VELOCITY keuren ook de frontend; (4) uitvoeringsstatus, rechten en herstel via de bestaande uitvoeringscontracten; (5) widgets op brongebonden signalen; (6) meer op het toestel en offline, met de regel voor gelijktijdige wijzigingen uit `server/db/volgorde.js`; (7) fysiek scheiden alleen waar een meting dat rechtvaardigt |
| **Schaal & belasting**<br>[docs/schaal-65m.md](docs/schaal-65m.md)<br>[PRODUCTION.md](PRODUCTION.md) | Metingen in `Beproeving` staan | Load-tests op productievolume, PostgreSQL pool-/read-replica-afstemming, CDN voor statische assets |

---

## 4. Domein- en langetermijnplannen (achter de livegang / besluit nodig)

| Plan / bronbestand | Huidige stand | Wat nog openstaat |
|---|---|---|
| **RTG Planning**<br>[PLANNING.md](PLANNING.md) | Richtingsdocument + `PLANVORM.json`-meting | Besluit + uitbouw universele tijd-/capaciteitslaag; festival-, OV-, taxi- en schoolplanners lezen verzuim nog niet |
| **FoundationOS — `VERDER.md`**<br>[VERDER.md](VERDER.md) | Meting + 20 wetten + 8 ontwerpbesluiten; geen nieuw gedrag gebouwd | Eigenaarsbesluiten o.a. B5 (overdrachtstreden) en B7 (vergeten vs. collectieve kennis); controleer in `HEAD` of V3 (`livinglab` `b.door` i.p.v. sessie) en V8 (gestopt RTF-project) nog openstaan |
| **RTG CIVILIS**<br>[CIVILIS-UITVOERING.md](CIVILIS-UITVOERING.md) | Uitvoeringsregister (10 nov 2026); buiten de eerste lanceerkern | Open beslispunten, externe organisatie-acceptatie en ketenproeven per maatschappelijke sector |
| **RTG TravelOS (federatief)**<br>[TRAVELOS-UITVOERING.md](TRAVELOS-UITVOERING.md) | Uitvoeringscontract (11 nov 2026); status NO-GO | Aansluiting externe leveranciers, juridische rolvaststelling, integrale ketenkwalificatie |
| **RTG World Network**<br>[WORLDNETWORK.md](WORLDNETWORK.md) | Basis op `main`; vervolg van #799 zit in #808, vakmanrecept in #812 | #808 en daarna #812 afronden; externe systeemadapters waar nodig |
| **Consolidatie & oude megataak-overdracht**<br>[CONSOLIDATIE.md](CONSOLIDATIE.md)<br>[docs/rtg-megataak-overdracht.md](docs/rtg-megataak-overdracht.md) | Overdracht van losse lokale werkboom (`0c188317`) | Inventaris/opruiming van 420 oude dirty-tree-paden buiten deze repo, **nooit blind integreren** |

---

## 5. Extern, juridisch & investeerders (Golf 5 — niet in code op te lossen)

| Onderdeel | Bron | Wat nog openstaat |
|---|---|---|
| **18 compliance-vragen (`server/papieren`)** | `VERWERKINGSREGISTER.md` (15 gaten), `DATALEK.md` (4 gaten) | Alle **18/18 vragen** beantwoorden met echte gegevens via `npm run papierwerk -- --live` |
| **DPIA & verwerkersovereenkomsten** | [DPIA.md](DPIA.md), [VERWERKERS.md](VERWERKERS.md) | `[TE BEOORDELEN]`-besluiten (AVG art. 9 zorg/allergieën, AI-ballotage, minderjarigen) en getekende DPA's met hosting, CDN/WAF, betaalprovider, SMTP, AI, partners |
| **Extern release-dossier (19 controles)** | `deploy/external-release.example.json` | 0/19 getekend: pentest, Trivy/Grype image-scan, juridische vrijgave, DPIA, backup-restore-drill, rollback-drill, incidentdrill, SMTP, SMS (of uit), ClamAV, S3, TURN 2-AS'en, Foundation (`GESLOTEN`), en 5× geldrail (of 5× `OUT_OF_SCOPE` voor `READY_ZONDER_RAIL`) |
| **9+- en investeerdersplan** | [PLAN-9PLUS-RTG-2026-12-07.md](PLAN-9PLUS-RTG-2026-12-07.md), [WAARDERING-INVESTEERDERS-2026-12-07.md](WAARDERING-INVESTEERDERS-2026-12-07.md) | `9PLUS-BASELINE.json`, IP chain of title, cap table, echte pilotklanten, 24–36 mnd financieel model, data room, Wft-duiding (`RTG Bank`-naamgeving en e-geld/saldi) |

---

## Aanbevolen volgorde om alles in één strakke reeks af te maken

> Volgorde van vóór 1 januari 2027. Voor de toegezegde onderdelen geldt nu de tabel bovenaan; de stappen voor de livegang hieronder blijven gelden.

1. **Golf 1 (Livegang-kern):** #808 groen en naar `main`, daarna de PR's die erop gestapeld zijn, met de open punten uit **L2–L9** → groene `main` + `release-image.yml`.
2. **Golf 2 (Echt live onder `READY_ZONDER_RAIL`):** **L10–L12** + Golf 5 (18 papieren, DPIA/DPA's, pentest, image-scan, restore/rollback-drills) → eerste echte pilotklanten live.
3. **Golf 3 (Product & ecosysteem):** [KOPPELPOORT.md](KOPPELPOORT.md) (Baan 2 + 3 anker-integraties), resterende WorkOS-73-delen, RTG NEXT-referentie-ervaringen, `CONCERN`+`TENANT` samenleggen.
4. **Golf 4 (Diepe techniek & schaal):** resterende 9+ Rust-migraties, `docs/naar-9.5.md` (7 items), Loop Fabric, publieke Mail & Navigatie NL, productie-loadtests.
5. **Golf 5 (Volledige geldrail & uitbreidingen):** **L13** (uitbetaalprovider + 5 live geldproeven + Wft/e-geld), daarna pas — op basis van tractie en per domeinpoort — `Foundation`/`VERDER.md`, `CIVILIS`, `TravelOS`-federatief en `PLANNING`.
