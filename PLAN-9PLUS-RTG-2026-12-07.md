# RTG 9+-plan voor investeerders- en partnergereedheid

**Datum:** 7 december 2026  
**Repository:** `RahulRTG/nieuwe-rtg-website`  
**Beoordeelde basis:** commit `fdb376b90fe7b9e6ffe2f9579d9f532ee3a6e151`  
**Doel:** alle relevante zwakke plekken uit de technische en commerciële beoordeling aantoonbaar naar minimaal 9/10 brengen.

## 1. Wat “9+” betekent

9+ betekent niet dat de code omvangrijk is of dat een lokale test groen is. Het betekent dat een onafhankelijke investeerder, partner of auditor het risico kan controleren aan de hand van reproduceerbaar bewijs.

Voor elk domein gelden daarom drie voorwaarden:

1. de score is minimaal 9/10;
2. de status is `PROVEN`, niet `PARTIAL` of `UNPROVEN`;
3. er staat geen openstaande P1/P2-kwestie of onbeheerd hoog risico tegenover.

Een gemiddelde score is niet voldoende. De laagste kritieke score bepaalt of RTG werkelijk 9+ is.

## 2. De tien 9+-domeinen

| Domein | Gewenste eindtoestand | Bewijs voor 9+ |
|---|---|---|
| Productiebetrouwbaarheid | Meetbare beschikbaarheid, latency, foutpercentages en herstel | SLO-dashboard, incidentlog, loadtest en geslaagde rollback |
| Geld- en dataintegriteit | Geen dubbele boeking, refund of settlement; transacties zijn herstelbaar | PostgreSQL-concurrencytests, provider-timeouttests en ledger-reconciliatie |
| Security | Secrets, rollen, sessies, bestanden en providers zijn aantoonbaar beschermd | Externe pentest, secret scan, SAST/DAST en gesloten bevindingen |
| Privacy en compliance | DPIA, verwerkersafspraken, bewaartermijnen en rechten zijn compleet | Ondertekende DPIA, DPA-register, deletion/retention-tests |
| Commerciële consistentie | Catalogus, prijzen, contracten, btw, claims en runtime spreken elkaar niet tegen | Eén versieerbare catalogus plus contract-, factuur- en refundtests |
| Partneroperatie | Partners, leveranciers en incidenten hebben eigenaar, SLA en escalatie | End-to-end pilot met ondertekende partneracceptatie |
| Productkwaliteit | Belangrijkste klantflows zijn snel, toegankelijk en fouttolerant | Browserflows op PostgreSQL, accessibility- en performancebewijs |
| Architectuur en onderhoud | Broncode, gegenereerde artefacten, fixtures en bewijs zijn gescheiden | Architectuurkaart, ownership, dependencybeleid en drift-checks |
| Test- en release-integriteit | Volledige tests draaien in productieachtige omgeving; releases zijn herleidbaar | CI-artifact op exacte commit, geen verborgen skips, signed release |
| Investeerdersgereedheid | IP, financiën, contracten, traction en risico’s zijn controleerbaar | Data room, chain of title, financieel model en externe herwaardering |

## 3. Prioriteiten uit het beoordelingsrapport

### P0 — eerst oplossen vóór nieuwe publieke claims

- Productie draait niet op demo-, magnaat- of dev-veiligheidsinstellingen.
- `RTG_ENC_KEY` is verplicht; ontbrekende encryptieconfiguratie moet productie blokkeren.
- PostgreSQL en Redis moeten in CI en in de productieachtige browserproef werkelijk beschikbaar zijn.
- Recovery-links, test-PINs en demoaccounts mogen niet publiek beschikbaar zijn.
- De huidige testbasis mag niet als volledig groen worden gepresenteerd zolang de volledige 35-batch-run met PostgreSQL niet succesvol is afgerond.
- Nieuwe prijzen, Business Lite en partner-/monitoringclaims mogen niet publiek worden beloofd zolang runtime, contracten, voorwaarden en tests niet hetzelfde zeggen.

### P1 — grootste waarderisico’s

- Verificatie moet atomair zijn op SQLite én PostgreSQL; afwijzing mag nooit een gedeeltelijke goedkeuring achterlaten.
- Een refund waarvan het provider-ID verloren gaat, moet veilig kunnen worden gereconcilieerd zonder dubbele terugbetaling.
- Betalingen en boekingen moeten bestand zijn tegen twee gelijktijdige processen, timeouts, crashes en retries.
- De DPIA moet van voorbereiding naar een ondertekend besluit met beoordeelde risico’s, mitigaties en rest-risico’s.
- Product Catalog, Pricing, Contract, Usage/Bundle, Tax, Ledger/Settlement en Commercial Claims moeten één consistente keten vormen.
- Partneroperaties, leveranciershandoff, SLA’s en eventuele vlucht-/treinmonitoring moeten echt worden ingericht of expliciet uit de belofte worden gehaald.

## 4. Uitvoeringsroadmap

### Fase 0 — Baseline en eigenaarschap (week 0–1)

**Doel:** van losse bevindingen naar één bestuurbaar programma.

- Maak `9PLUS-BASELINE.json` met per domein: score, risico, eigenaar, bewijslink, deadline en status.
- Benoem per werkstroom één eigenaar: Product, Tech, Security, Privacy/Legal, Finance en Operations.
- Bevries nieuwe investeerdersclaims, prijsclaims en productiefunctionaliteit die nog niet met bewijs zijn afgedekt.
- Maak een risico-register met P0/P1/P2, impact, kans, mitigatie en rest-risico.
- Leg de release- en bewijsregels vast: iedere conclusie verwijst naar een commit, testartifact, contract of ondertekend besluit.

**Exitcriterium:** elke bevinding uit `PRIJZEN.md`, `DPIA.md`, `STANDAARD.md`, `KETENS.md` en `deploy/NATIVE.md` heeft een eigenaar en een concrete sluitingsactie.

### Fase 1 — Productie veilig en observeerbaar (week 1–3)

**Doel:** productiegedrag is veilig, meetbaar en herstelbaar.

- Maak startup fail-closed voor ontbrekende productieconfiguratie.
- Zet aantoonbaar uit: `RTG_MAGNAAT_TEST`, `RTG_DEMO`, `RTG_DEV_LINKS` en vergelijkbare debugpaden.
- Beheer secrets via een secret manager; implementeer rotatie en een gecontroleerde restore van encryptiesleutels.
- Richt PostgreSQL en Redis in als verplichte productieachtige CI-services.
- Voeg dashboards toe voor beschikbaarheid, latency, foutpercentage, queues, realtime-events en externe providers.
- Documenteer RTO/RPO, backupbeleid, rollback en incident-escalatie.
- Voer een volledige restore- en rollbackoefening uit en leg de tijden vast.

**Exitcriterium:** een onafhankelijke reviewer kan aantonen dat een veilige release, een herstelactie en een rollback uitvoerbaar zijn zonder demo- of devmodus.

### Fase 2 — Betalingen, verificatie en herstel (week 2–5)

**Doel:** de geld- en dataketen blijft correct bij fouten, retries en crashes.

- Maak verificatie één transactionele operatie op beide ondersteunde databases.
- Test expliciet: ongeldig document, verkeerde geboortedatum, fout na statuswijziging en rollback na auditfout.
- Ontwerp een expliciete refund-state-machine met provider-ID, idempotency key, timeoutstatus en reconciliatiestatus.
- Test provider-timeout vóór ontvangst van het refund-ID, na ontvangst van het ID en na procescrash.
- Bouw een reconciliation job die nooit een tweede refund uitvoert zonder providerbewijs.
- Test twee gelijktijdige boekingen, twee gelijktijdige refunds, SIGKILL tijdens commit en retry na netwerkfout.
- Maak periodieke ledger-reconciliatie verplicht; afwijkingen moeten naar menselijke escalatie.
- Voeg een payment kill-switch en runbook toe.

**Exitcriterium:** nul dubbele boekingen of refunds in de fault-injection-suite; elke onafgemaakte geldactie eindigt in een bekende, reconcilieerbare toestand.

### Fase 3 — Security, privacy en compliance (week 3–6)

**Doel:** gevoelige data en wettelijke verantwoordelijkheid zijn aantoonbaar beheerst.

- Laat een onafhankelijke securitypartij een pentest uitvoeren op web, API, authenticatie, autorisatie, uploads, payments en multi-tenancy.
- Draai secret scanning, dependency scanning, SAST, DAST, CodeQL-achtige checks en regelmatige container-/runtime-scans.
- Test IDOR, rolgrenzen, organization isolation, passkeys, recovery, sessie-invalidering en rate limits.
- Voltooi de DPIA: alle acht benoemde risico’s krijgen kans, impact, eigenaar, maatregel en rest-risico.
- Beslis expliciet over gezondheid, biometrie, kinderen, Art. 22, AI/derde landen, bewaartermijnen en proportionaliteit.
- Leg alle subprocessors vast en sluit ontbrekende verwerkersovereenkomsten.
- Bewijs dataportabiliteit, verwijdering, retention-watchdog, audittrail en herstel uit backup.

**Exitcriterium:** geen openstaande kritieke of hoge pentestbevindingen; DPIA en DPA-register zijn ondertekend; alle privacytests zijn reproduceerbaar groen.

### Fase 4 — Eén commerciële waarheid (week 4–7)

**Doel:** website, runtime, contract, factuur en voorwaarden verkopen exact hetzelfde product.

- Kies één canonieke, versieerbare productcatalogus en prijskaart.
- Beslis formeel welke prijzen, jaarfacturatie, commissie, btw en refundregels gelden.
- Migreer runtime, publieke pagina’s, contracttemplates, facturen en tests naar die versie.
- Bouw de ontbrekende usage/bundle-laag en commercial-claims-laag, of haal de belofte hierover tijdelijk weg.
- Maak contract snapshots immutable: een bestaande klant behoudt de prijs- en voorwaardenversie waarmee hij akkoord ging.
- Maak Business Lite pas beschikbaar nadat identity, organization/roles, capabilities, entitlement, bundels, prijslocks, Stripe/Connect, commissie, refund en factuur end-to-end werken.
- Laat een commerciële reviewer controleren dat gratis ondernemerscapaciteit en links geen verborgen uitzonderingen bevatten.

**Exitcriterium:** één catalogusversie produceert dezelfde prijs in productpagina, checkout, contract, factuur, refund en reporting; `beschikbaar: true` staat alleen aan voor bewezen functionaliteit.

### Fase 5 — Partneroperatie en productbelofte (week 5–8)

**Doel:** partners kunnen werkelijk leveren wat commercieel wordt beloofd.

- Richt partnerportaal, supplier task queue, eigenaar, SLA, status en escalatie in.
- Definieer per partnerbron: bron, updatefrequentie, foutgedrag, fallback en wie buiten kantooruren handelt.
- Maak eventuele vlucht-/treinmonitoring concreet met bron, cadence, alert, actie en klantcommunicatie.
- Beschrijf expliciet wat niet wordt gemonitord of gegarandeerd.
- Voer minimaal één volledige pilot uit: aanvraag, partnerhandoff, wijziging, incident, herstel en afsluiting.
- Laat de partner het resultaat schriftelijk accepteren.

**Exitcriterium:** een partner kan zonder mondelinge kennis van de oprichter een case uitvoeren, escaleren en afsluiten.

### Fase 6 — Architectuur, onderhoud en schaalbaarheid (week 6–10)

**Doel:** de codebasis blijft beheersbaar wanneer product en team groeien.

- Classificeer bestanden als productbron, gegenereerd artefact, fixture, mock, bewijs of legacy.
- Voeg checks toe die gegenereerde bestanden en route-/contractartefacten op drift controleren.
- Maak een architecture decision record voor databases, motor, payment boundaries, eventing en externe providers.
- Leg ownership vast per domein en maak een dependency- en dataflowkaart.
- Definieer performance-budgetten voor kernflows en voer loadtests uit op browse, checkout, booking, office en recovery.
- Maak een deprecation- en migratieplan voor dubbele of oude paden.

**Exitcriterium:** een nieuwe engineer kan de kernflow, verantwoordelijke eigenaar, test en rollbackpad vinden zonder verborgen tribal knowledge.

### Fase 7 — Investor proof en herwaardering (week 8–12, daarna doorlopend)

**Doel:** technische kwaliteit wordt omgezet in aantoonbare bedrijfswaarde.

- Sluit chain of title voor code, design, domeinen, merken, data en externe bijdragen.
- Verzamel ondertekende klant-, partner-, provider- en medewerkercontracten.
- Start met 3–5 gecontroleerde pilots en meet activatie, conversie, retentie, brutomarge, supportlast en incidenten.
- Bouw een 24–36 maanden financieel model met omzet, kosten, runway, scenario’s en aannames.
- Maak een data room met architectuur, security, DPIA, contracten, testbewijs, incidenten, cap table, schulden en subsidies.
- Laat de waardering opnieuw uitvoeren door een financieel deskundige zodra traction en financiële gegevens beschikbaar zijn.

**Exitcriterium:** een investeerder kan de technische stelling, commerciële stelling en financiële stelling onafhankelijk terugrekenen.

## 5. Harde eindacceptatiecriteria

De 9+-status gaat pas live wanneer alle onderstaande punten groen zijn:

- volledige test-run in productieachtige omgeving, inclusief PostgreSQL en Redis, zonder ongewenste skips of afgebroken batches;
- alle release-artifacts zijn gekoppeld aan exact één commit en reproduceerbaar;
- nul openstaande P1/P2-securitybevindingen en geen kritieke/hoge pentestbevinding zonder eigenaar en deadline;
- backup-restore, rollback, incidentdrill en recovery zijn daadwerkelijk uitgevoerd;
- verificatie, booking, payment, refund en settlement zijn idempotent en reconcilieerbaar;
- DPIA is ondertekend, alle risico’s zijn beoordeeld en subprocessors hebben passende afspraken;
- publieke prijs, checkout, contract, factuur, refund en runtime gebruiken één goedgekeurde versie;
- Business Lite en partnerfeatures zijn pas beschikbaar wanneer de volledige end-to-end keten werkt;
- minimaal één echte partnerpilot is succesvol geaccepteerd;
- IP chain of title, cap table, contracten, financiële model en data room zijn compleet;
- externe reviewer geeft per domein een score van minimaal 9/10.

## 6. Eerste veertien dagen

1. Freeze ongedekte claims en maak de 9+-baseline met eigenaren.
2. Maak PostgreSQL/Redis verplicht in CI en herhaal de volledige test-run.
3. Blokkeer productie bij ontbrekende `RTG_ENC_KEY` en debug-/demo-flags.
4. Bouw de verificatie-rollbacktest voor SQLite en PostgreSQL.
5. Bouw de verloren-refund-ID/reconciliatietest.
6. Stel één prijsbesluit vast en markeer alle tegenstrijdige runtime-waarden.
7. Zet Business Lite publiek alleen achter een bewezen feature-gate.
8. Maak de DPIA-risicomatrix compleet en plan juridische review.
9. Plan pentest, restore-oefening en eerste partnerpilot.
10. Open de investeerders-data-roomstructuur en verzamel IP-/contractbewijs.

## 7. Besturingsmodel

Wekelijks wordt per domein gerapporteerd:

- huidige score en vorige score;
- openstaande risico’s en rest-risico;
- bewijs dat deze week is toegevoegd;
- blokkades en benodigde beslissing;
- planning tot de volgende exit gate.

De programmabeslissing is binair: `9+ bewezen` of `nog niet investeerdersklaar`. Een mooie demo, een groene subset van tests of een hoge strategische potentie mag een ontbrekend bewijsstuk niet compenseren.

