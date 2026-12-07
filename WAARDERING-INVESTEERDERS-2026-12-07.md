# Indicatieve technische waardering — Rahul Travel Group

**Datum:** 7 december 2026  
**Beoordeelde bron:** `RahulRTG/nieuwe-rtg-website`  
**Stand:** `main`, commit `fdb376b90fe7b9e6ffe2f9579d9f532ee3a6e151`  
**Doel:** investeerder- en partnerinformatie  
**Status:** indicatieve waardering; geen wettelijke, fiscale of registerwaardering

## 1. Conclusie

De repository bevat een omvangrijk, zelf ontwikkeld softwareplatform met ledenapp,
partner-/leveranciersomgeving, kantoor/backoffice, betaal- en ledgerlogica, AI-
assistenten, reis-/commerce-domeinen, identity/access, design system, deployment-
automatisering en een uitzonderlijk grote test- en bewijslaag.

Mijn indicatieve waardering van de overdraagbare software/IP in de huidige `main`
stand is:

| Waarderingsobject | Indicatieve waarde |
|---|---:|
| As-is technische/IP-waarde, zelfstandige koper | **€250.000–€750.000** |
| Centrale werkwaarde bij aantoonbare IP-eigendom en goede due diligence | **circa €450.000** |
| Strategische waarde bij extra distributie, klanten of infrastructuur | **€750.000–€2.000.000** |
| Waarde van de onderneming als SaaS-bedrijf | **niet verantwoord vast te stellen uit de code alleen** |

De bovenkant vereist onder meer bevestigde IP-eigendom, productie-inrichting,
security/compliance-afsluiting, een werkende PostgreSQL-productieketen, klanten
of pilots en aantoonbare omzet.

## 2. Wat aantoonbaar aanwezig is

- 11.723 tracked bestanden; circa 296,8 MB tracked content.
- Circa 138.734 regels JavaScript/TypeScript/CSS/HTML plus grote server-,
  browser-, script-, test- en registerlagen. De ruwe omvang bevat ook gegenereerde
  registers, bundels, mocks en documentatie; die zijn niet één-op-één economische
  broncode.
- 328 HTML-schermen en 158 beeldassets.
- Circa 5.503 route-/mount-verwijzingen in servercode.
- Een Rust-motor naast de Node.js-server.
- Commerciële bouwstenen voor productcatalogus, prijsbodems, contractprijs,
  betaaldienst, ledger, refunds/recovery, commissies, btw, claims en bundels.
- Security- en privacybouwstenen voor pseudonimisering, versleutelde kluis,
  inzagejournaal, passkeys, capability-/rolpoorten, idempotency en herstel.
- CI/CD, CodeQL, release gates, Docker/native deployment en uitgebreide
  bewijsregisters.

## 3. Verificatie-uitkomst

`npm test` bouwde de Rust-motor en startte 2.766 testbestanden in 35 batches.
In een waargenomen batchrapport stonden **742 tests: 740 pass, 2 fail, 0 skipped**;
de volledige 35-batch-run is lokaal afgebroken omdat die uitzonderlijk lang liep.

De waargenomen failures verwezen naar ontbrekende geïsoleerde PostgreSQL-
testinfrastructuur (`RTG_LIBRARY_TEST_PG_URL` of `npm run test:pg`). Daarom
kwalificeert deze run niet als volledig groen bewijs voor investeerders of productie.

Tijdens de run verschenen herhaaldelijk deze productie-waarschuwingen:

- `RTG_ENC_KEY` ontbreekt: encryptie-at-rest staat lokaal uit.
- `Magnaat Test` staat aan; demo-accounts, een bron-PIN en self-confirming
  betaalprovider worden expliciet genoemd.
- `RTG_DEV_LINKS=1`: herstellinks kunnen in antwoorden staan.

Dit zijn oplosbare deploymentproblemen, maar ze moeten vóór externe demonstratie,
partnergebruik of productie-aansprakelijkheid worden gesloten.

## 4. Waarderingsmethode

### Kostenbenadering

De codebasis vertegenwoordigt duidelijk meer dan een brochurewebsite. De waarde
zit in domeinmodellering, fout- en herstelpaden, betaalintegriteit, toegangsmodel,
testinfrastructuur en opgebouwde productkennis. Tegelijk zijn veel registers,
bundels en bewijsbestanden afgeleid of gegenereerd. Daarom is niet gerekend met
alle ruwe regels, maar met een genormaliseerde vervangingswaarde voor de unieke,
overdraagbare software en ontwerpkennis, verminderd voor ontbrekende externe
infrastructuur, onvolledige productie-/compliance-evidence, onduidelijke
commerciële activering en onderhoudsrisico door de enorme oppervlakte.

### Inkomstenbenadering

De repository bevat prijsvoorstellen, maar geen betrouwbare ARR, MRR, churn,
retentie, brutomarge, contracten, facturen of klantcohorten. Daarom kan een
SaaS-multiple nu niet verantwoord op RTG worden toegepast. Als later geverifieerde
recurring revenue bestaat, is een multiple slechts een tweede methode; recente
benchmarks noemen circa 4,8x ARR voor bootstrapped private SaaS en 5,3x voor
equity-backed bedrijven, terwijl publieke enterprise SaaS in Q4 2025 rond 5x
EV/TTM-revenue lag. Zie [SaaS Capital](https://www.saas-capital.com/blog-posts/private-saas-company-valuations/)
en [PitchBook Q4 2025](https://pitchbook.com/news/reports/q4-2025-enterprise-saas-public-comp-sheet-and-valuation-guide).

Die benchmarks zijn niet de waardering van RTG; zonder bewezen omzet leveren ze
alleen een toekomstig rekenkader.

## 5. Sterke punten voor investeerders en partners

1. **Diepe productbreedte.** Het is een platform met meerdere economische en
   operationele domeinen, niet alleen front-endfunctionaliteit.
2. **Hoge hoeveelheid eigen werk.** De combinatie van server, browser, Rust,
   registers, tests en deployment is moeilijk snel na te bouwen.
3. **Serieuze betrouwbaarheidspoging.** Idempotency, recovery, audit trails,
   release gates en negatieve tests zijn veel verder uitgewerkt dan in een
   gebruikelijke MVP.
4. **Strategische optionaliteit.** Het fundament kan worden ingezet voor
   membership, B2B-tools, commerce, travel, concierge en partneroperations.
5. **Commerciële architectuur aanwezig.** Prijs- en contractconcepten zijn al
   gemodelleerd, ook al zijn ze nog niet volledig als verkoopbare productie-
   propositie bewezen.

## 6. Belangrijkste waardedrukkers

1. **Geen bewezen tractie in de bron.** De code bewijst geen betalende leden,
   omzet, contracten, gebruiksvolume of retention.
2. **Commerciële inconsistentie/openstaande migratie.** `PRIJZEN.md` meldt dat
   nieuwe prijzen en jaarbetaling nog niet volledig in runtime, contracten en
   publieke voorwaarden zijn gemigreerd; dezelfde documentatie markeert
   Business Lite als nog niet gerealiseerd.
3. **Productie is niet volledig gecertificeerd.** De PostgreSQL-keten ontbreekt
   in deze lokale testomgeving; deploymentwaarschuwingen moeten dicht.
4. **Compliance exposure.** Het platform raakt betalingen, identiteit,
   gezondheidsgegevens, kinderen, locatie en AI. De DPIA/documentatie bevat nog
   expliciet open beslispunten; dit is geen afgeronde juridische clearance.
5. **Onderhoudbaarheid.** De oppervlakte is zeer groot en bevat duizenden
   registers, tests en afgeleide artefacten. Een koper heeft een technische
   rationalisatie- en ownership-audit nodig.
6. **Team- en IP-afhankelijkheid.** De waardering veronderstelt niet dat alle
   auteursrechten, bijdragen, merken, data, accounts en externe contracten
   juridisch aan dezelfde entiteit toekomen.

## 7. Wat nodig is voor een formele waardering

Voor een officiële investeerder-/aandeelhouderswaardering moeten minimaal worden
aangeleverd:

- jaarrekeningen, management accounts en cashpositie;
- MRR/ARR, cohortretentie, churn, CAC, LTV, brutomarge en pipeline;
- getekende klant-, partner-, provider- en werknemerscontracten;
- IP-overdracht van alle auteurs en bewijs van merk-/domeineigendom;
- productiearchitectuur, uptime, incidenten, back-up/restore en securitytest;
- volledig groene PostgreSQL-, provider- en productieaccountproeven;
- afgeronde DPIA, verwerkersovereenkomsten, privacy/consent-dossier en fiscale beoordeling;
- cap table, schulden, subsidies, verplichtingen en benodigde financiering;
- een 24–36 maanden financieel plan met scenario’s.

## 8. Verantwoord investeerderstekst

> Rahul Travel Group heeft een omvangrijk eigen softwareplatform opgebouwd met
> brede domeinfunctionaliteit, een sterke test-/bewijslaag en geïntegreerde
> commerciële en operationele bouwstenen. Op basis van de huidige broncode is de
> indicatieve as-is technische/IP-waarde €250.000–€750.000, met een centrale
> referentie van circa €450.000. De waarde kan strategisch hoger liggen wanneer
> een partner distributie, klanten, productie-infrastructuur en compliance-
> capaciteit toevoegt. Een bedrijfswaardering op omzetbasis is pas verantwoord
> na verificatie van omzet, klanten, contracten en productiegebruik.

Deze formulering moet niet worden gepresenteerd als een door een registervaluator,
accountant of financieel adviseur ondertekende waardering.

## 9. Eindadvies

Gebruik voor gesprekken met investeerders de **€450.000 centrale technische
referentie**, maar communiceer de volledige bandbreedte en de voorwaarden erbij.
Positioneer een investering primair als financiering van productisering,
productiehardening, compliance en commerciële validatie. Zodra de eerste echte
betalende klanten en 6–12 maanden verifieerbare recurring revenue beschikbaar
zijn, moet deze technische waardering worden vervangen door een gecombineerde
DCF-/ARR-/transactiemultiplewaardering.
