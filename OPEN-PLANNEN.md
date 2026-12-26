# Open plannen — één overzicht van alles wat nog niet is uitgevoerd

**Stand:** 25 december 2026, gecontroleerd tegen `main` @ `e6d7a89f` en de actuele open PR's.

> Dit document is een **navigatie- en uitvoeringsindex**, geen tweede bewijs- of completion-register. `npm run productie:status`, `APPWERKT.json` en de bronbestanden zelf blijven altijd leidend. Geen enkel onderdeel hieronder wordt door deze lijst als "klaar" of "live" verklaard.

---

## 0. Eerst: livegang- en CI-blockers (Golf 1)

Zonder deze punten kan `release-image.yml` geen ondertekende release-kandidaat bouwen en blijft `node scripts/productie-status.js` op `PRODUCTION_STATUS=BLOCKED`.

| # | Blokkade | Bron / bewijs | Wat nodig is |
|---|---|---|---|
| **L1** | Jaarwisselingsbug in `test/assets.test.js` | [test/assets.test.js](test/assets.test.js) (16/17 lokaal) | Laat test 1 en test 2 niet over 1 januari in hetzelfde jaar botsen (enige `getFullYear() + 1` in `test/`) |
| **L2** | Falende `test/grand-integratie.pg.test.js` | CI run `51550672581` (issue #800) | Reproduceren tegen PostgreSQL 16 + Redis en oorzaak fixen |
| **L3** | `N40` — techniekinlog mist gedeelde wachtwoordrem | `server/routes/techniek/inlog.js` | `.trim()`, gehashte emmernaam, aansluiten op `maakWachtwoordRem` / `INLOG_PADEN` |
| **L4** | `N38` — zaakdoos-journaalhaak vóór `jsonGzip()` | `server/opzet/lijfpoort.js` vs. `server/opzet/poortwachters.js` | Haak na `jsonGzip()` zetten zodat gecomprimeerde antwoorden ≥1024 B niet verdwijnen |
| **L5** | Ronde-9 herkeuring open (`N53`/`N54`/`N55`) | [RTG-V1-RELEASE-READINESS-AUDIT.md](RTG-V1-RELEASE-READINESS-AUDIT.md) | Onafhankelijke herkeuring afronden |
| **L6** | `ronde.yml` / `De Beproeving` rood | Issue #756 (run `50606378646`) | `ROL-LEK` (2× `rit aanvragen` 403), `VERHALEN`, `eventLoopP99Ms` (67.5 vs 64.8) en `$GITHUB_STEP_SUMMARY` > 1024 KB |
| **L7** | `wacht.yml` / `Browsercanary` geannuleerd | Issue #293 (run `51080626836`) | Oorzaak vaststellen en weer groen draaien |
| **L8** | `test/bewijskosten.test.js` op ondiepe kloon | Issue #600 | Volledige git-geschiedenis in release-omgeving |
| **L9** | Geen groene `release-image.yml` kandidaat | Laatste run `39214433493` (19 okt 2026) | Eerst 4 groene prerelease-runs op exact dezelfde `HEAD`-commit, daarna `release-image.yml` |
| **L10** | Live-host `app.rahultravelgroup.com` onbereikbaar | Issue #755 (timeout op alle 6 probes) | Proxy/container/poorten herstellen en actuele releasecommit uitrollen |
| **L11** | Twee ontbrekende publieke sleutels | `deploy/` (`productie-auditboek.js`, `TRUST.md`) | `audit-anker.pub` (+ ≥2 externe ankerbestemmingen) en `evidence-runner-v1.pub` toevoegen |
| **L12** | Config-, infra- & `RTF_IBAN`-poorten | `scripts/golive.js`, `scripts/lib/productie-oordeel.js` | PG 16, Redis 7, S3, ClamAV, coturn TURN (`turns:`), SMTP (SPF/DKIM/DMARC), `ERR_WEBHOOK_URL`, 2 back-updoelen (incl. WORM), `RTG_HERSTEL_SMS_UIT_BEWUST=1` (of SMS), `RTF_IBAN`, vers `owner-readback` bewijs |
| **L13** | Uitgaande betaalrail ontbreekt | `server/config/productie-geld.js` | `uitgaandGeconfigureerd: false` hardcoded → kies óf `READY_ZONDER_RAIL`, óf bouw en bewijs echte uitbetaalprovider + 5 live geldproeven |

---

## 1. Plannen die al gedeeltelijk op open PR's staan (Golf 1/2)

*Stand op 25 december 2026 (`gh pr list --state open`):*

| PR | Status | Onderwerp |
|---|---|---|
| **#801** | Open (`MERGEABLE`) | Dit overzicht + [KOPPELPOORT.md](KOPPELPOORT.md) |
| **#799** | Draft (`MERGEABLE`) | World Network: uitwerking van het verbonden web, met ketenproef |
| **#798** | Draft (`CONFLICTING`) | Eindeloze retry-lus bij mislukt verzoek opgelost (9 schermen incl. `app.html`) |
| **#797** | Draft (`MERGEABLE`, checks rood) | Integratie: open PR's samen naar `main` (faalt op `Schermtoetsen` deel 2 & 5) |
| **#796** | Draft (`CONFLICTING`) | Zes lussen gesloten + blokkeren in communicatie-app |
| **#794** | Draft (`MERGEABLE`) | Bewijsladder: alleen-in-de-keten van 41 naar 19 |
| **#793** | Draft (`CONFLICTING`) | Maandgift aan lokale foundation |
| **#792** | Draft (`CONFLICTING`, checks rood) | De Edge als tweede scherm (Design System + leden-app) |
| **#790** | Draft (`CONFLICTING`) | AI-tegoed en AI-budget als één laag (bouwt voort op #785) |
| **#789** | Draft (`CONFLICTING`, checks rood) | Hele reis in één keer (oefenversie) + concepten |
| **#785** | Draft (`CONFLICTING`) | Prijslijn: site leidend (€65 / €150 / €3.500 / €14.000), gratis = 0 externe AI |
| **#781** | Draft (`CONFLICTING`) | Loes, streaming, upgradeplan en fine-tuningvoorbereiding voor RTG Kompas |
| **#776/#775/#774/#773/#757** | Open (Dependabot) | `codeql-action/init`, `playwright 1.66.1`, `upload-pages-artifact`, `codeql-action/analyze`, `postgres:19-alpine` |

---

## 2. Grote openstaande bouw- en productplannen (Golf 3)

| Plan / bronbestand | Huidige stand | Wat nog openstaat om af te maken |
|---|---|---|
| **WorkOS 73-delige ondernemerssuite**<br>[docs/workos-ondernemersfuncties-integratieplan.md](docs/workos-ondernemersfuncties-integratieplan.md)<br>[docs/rtg-unified-business-uitvoeringsplan.md](docs/rtg-unified-business-uitvoeringsplan.md) | Deelketens gebouwd t/m contracteigenaar/licenties; volledige 73-delige opdracht open | Werkelijke gebruikstelemetrie van softwareleveranciers, externe opzegbezorging, automatische abonnementsincasso, brede B01-periodeafsluiting, resterende matrixrijen (63 functies + 10 voorzieningen) |
| **RTG NEXT / Premium-afbouwplan (114 capabilities)**<br>[docs/rtg-premium-afbouwplan.md](docs/rtg-premium-afbouwplan.md)<br>[docs/rtg-next/werkboek.md](docs/rtg-next/werkboek.md) | Planning & inventaris staan; opgeslagen Experience-status `NOT_TESTED` | Fases 1–5 doorlopen: 12 referentie-ervaringen, lanceerbare kern compleet maken, alle families migreren, ketens tussen apps, onafhankelijke eindkwalificatie |
| **De Koppelpoort (externe ontwikkelaars)**<br>[KOPPELPOORT.md](KOPPELPOORT.md) | Ontwerpplan op PR #801; nog niet gebouwd | OAuth 2.1 + PKCE, pairwise ID's, `RTG:WEBHOOK:v1` + DLQ/replay, OpenAPI 3.1-export voor de 10 v1-capabilities, `contact.optin` + intrek-event, `APPPUB.` CI-token, proef-tenant, 3 anker-integraties |
| **Developer Cloud, App Store & bouwtraject**<br>[DEVELOPERCLOUD.md](DEVELOPERCLOUD.md)<br>[APPSTORE.md](APPSTORE.md)<br>[docs/appstore-ecosysteem-en-lus.md](docs/appstore-ecosysteem-en-lus.md)<br>[docs/rtg-bouwtraject-uitvoering.md](docs/rtg-bouwtraject-uitvoering.md)<br>[SOFTWAREMARKT.md](SOFTWAREMARKT.md) | Cel (`connect-src 'none'`), `rtg` CLI, privé-distributie en verantwoordingsdossier staan | Private enterprise-catalogus (eerst `CONCERN.md` + `TENANT.md` samenleggen), event mesh voor derden, TypeScript-typings/emulator-uitbreiding, Foundry-meters, grote externe diensten met eigen runtime-capabilities |
| **Prijslijn & commercie**<br>[PRIJZEN.md](PRIJZEN.md) | Besluit van 21 dec in PR #785 (nog niet op `main`), AI-laag in PR #790, maandgift in PR #793 | PR #785/#790/#793 integreren zodat site, `server/kern/pasladder.js`, contracten, facturen en voorwaarden exact dezelfde bedragen gebruiken; serviceprofielen en upgrades uitwerken |
| **RTG 2030 capabilitycontract**<br>[docs/rtg-2030.md](docs/rtg-2030.md)<br>[docs/rtg-2030-documenten.md](docs/rtg-2030-documenten.md) | Ontwerpvoorstel + documenten-pilot (trash/restore) | Migratie van capability-beleid naar één gedeeld contract buiten de documentenpilot; 21 woordenlijsten in `CAPABILITEIT.json` scheiden |

---

## 3. Technische & kwaliteitsmigraties (Golf 4)

| Plan / bronbestand | Huidige stand | Wat nog openstaat |
|---|---|---|
| **Gecontroleerde Rust-migratie (13 modules)**<br>[docs/rust-migratie.md](docs/rust-migratie.md) + `RUST-MIGRATIES.json` | 1 `canary` (`magnaat-capabilities`), 2 `pariteit` (`magnaat-economische-motor`, `pay`), 1 `rust-bouw` (`ledengids`), **9 `geregistreerd`** | Stap voor stap door `rust-bouw` → `pariteit` → `schaduw` → `canary` → `rust` (max 1 tegelijk in `schaduw`/`canary`): `db/index.js`, `pg/sync.js`, `magnaat-controle.js`, `magnaatwereld.js`, `rtgone.js`, `mail.js`, `routes/rtmail.js`, `public/shared/media.js`, `appgids-data/deel1.js` |
| **Frontend- & kwaliteitsroadmap (`docs/naar-9.5.md`)**<br>[docs/naar-9.5.md](docs/naar-9.5.md) | Grotendeels `[x]`; **7 open items** | `bootSession` + realtime-wiring in appshell, overige hete render-functies (esc/XSS), `check.js`-regel voor `innerHTML +=`, lege catches → `RTGNet.fout(...)`, skeleton-loaders, staat-dragende helpers groeperen, backoffice-lijstvirtualisatie |
| **RTG Loop Fabric**<br>[RTG-LOOP-FABRIC-FINAL-AFBOUW.md](RTG-LOOP-FABRIC-FINAL-AFBOUW.md) | 8 source-owned flows bewezen | 8 resterende PHASE-flows en 8 STOP-flows missen source-specifieke authority, retention, versioning, ChangeReceipt/recovery, besluit of schaalbewijs |
| **Publieke RTG Mail & Navigatie NL**<br>[docs/publieke-rtg-mail.md](docs/publieke-rtg-mail.md)<br>[NEDERLAND-WEGENNET.md](NEDERLAND-WEGENNET.md) | Code staat; beide standaard uit | DNS (MX/SPF/DKIM/DMARC), inkomende mailroute (`MAIL_INBOUND_PROVIDER=aws-ses` of `MAIL_IN_POORT`) en NWB-import (`npm run navigatie:nederland`) op productiehost |
| **Schaal & belasting**<br>[docs/schaal-65m.md](docs/schaal-65m.md)<br>[PRODUCTION.md](PRODUCTION.md) | Metingen in `Beproeving` staan | Load-tests op productievolume, PostgreSQL pool-/read-replica-afstemming, CDN voor statische assets |

---

## 4. Domein- en langetermijnplannen (achter de livegang / besluit nodig)

| Plan / bronbestand | Huidige stand | Wat nog openstaat |
|---|---|---|
| **RTG Planning**<br>[PLANNING.md](PLANNING.md) | Richtingsdocument + `PLANVORM.json`-meting | Besluit + uitbouw universele tijd-/capaciteitslaag; festival-, OV-, taxi- en schoolplanners lezen verzuim nog niet |
| **FoundationOS — `VERDER.md`**<br>[VERDER.md](VERDER.md) | Meting + 20 wetten + 8 ontwerpbesluiten; geen nieuw gedrag gebouwd | Eigenaarsbesluiten o.a. B5 (overdrachtstreden) en B7 (vergeten vs. collectieve kennis); controleer in `HEAD` of V3 (`livinglab` `b.door` i.p.v. sessie) en V8 (gestopt RTF-project) nog openstaan |
| **RTG CIVILIS**<br>[CIVILIS-UITVOERING.md](CIVILIS-UITVOERING.md) | Uitvoeringsregister (10 nov 2026); buiten de eerste lanceerkern | Open beslispunten, externe organisatie-acceptatie en ketenproeven per maatschappelijke sector |
| **RTG TravelOS (federatief)**<br>[TRAVELOS-UITVOERING.md](TRAVELOS-UITVOERING.md) | Uitvoeringscontract (11 nov 2026); status NO-GO | Aansluiting externe leveranciers, juridische rolvaststelling, integrale ketenkwalificatie |
| **RTG World Network**<br>[WORLDNETWORK.md](WORLDNETWORK.md) | Basis op `main`; vervolg in PR #799 | PR #799 afronden; externe systeemadapters waar nodig |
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

1. **Golf 1 (Livegang-kern):** open fix-PR's oplossen & mergen (`#798`, `#785`, `#790`, `#796`, evt. `#794`), daarna **L1–L9** fixen → groene `main` + `release-image.yml`.
2. **Golf 2 (Echt live onder `READY_ZONDER_RAIL`):** **L10–L12** + Golf 5 (18 papieren, DPIA/DPA's, pentest, image-scan, restore/rollback-drills) → eerste echte pilotklanten live.
3. **Golf 3 (Product & ecosysteem):** [KOPPELPOORT.md](KOPPELPOORT.md) (Baan 2 + 3 anker-integraties), resterende WorkOS-73-delen, RTG NEXT-referentie-ervaringen, `CONCERN`+`TENANT` samenleggen.
4. **Golf 4 (Diepe techniek & schaal):** resterende 9+ Rust-migraties, `docs/naar-9.5.md` (7 items), Loop Fabric, publieke Mail & Navigatie NL, productie-loadtests.
5. **Golf 5 (Volledige geldrail & uitbreidingen):** **L13** (uitbetaalprovider + 5 live geldproeven + Wft/e-geld), daarna pas — op basis van tractie en per domeinpoort — `Foundation`/`VERDER.md`, `CIVILIS`, `TravelOS`-federatief en `PLANNING`.
