# RTG megataak — definitieve overdracht van deze taak

Datum: 8 december 2026. Bronthread: 01a1db70-fb1f-7972-acd4-5cd9ede90e67.
Centrale taak: 01a255bd-a608-7433-82b1-6dc2075e60f9.
Dit is overdracht, geen oplevering. Geen nieuwe implementatie, tests, merge of uitrol na het overdrachtsverzoek.

## Checkout en behoud
- Pad: /Users/rahultravelgroup/Documents/Codex/2026-11-14/zoek-github-nieuwe-rtg-website
- Branch: codex/public-worlds-edge-to-edge-20261114
- HEAD: 0c1883178fbd85b882935e4850f3e76e4666d19d
- Origin: https://github.com/RahulRTG/nieuwe-rtg-website.git
- Trackingbranch: origin/codex/public-worlds-edge-to-edge-20261114.
- PR: actuele PR-status niet geverifieerd; geen PR/commit/push/merge/deployment in deze laatste uitvoeringsreeks.
- 420 gewijzigde/ongetrackte paden vóór dit overdrachtsbestand. Alle behouden. Manifest onderaan.
- Niet de hele dirty tree blind integreren: er zit ouder website-, Edge-, opslag- en domeinwerk in. Geen reset/clean/stash/delete uitgevoerd.
- Runtime voor laatst bewezen tests: /private/tmp/rtg-runtime26.ROECv4/node-v26.14.0-darwin-arm64/bin/node.

## Oorspronkelijke deliverables blijven behouden
Eén bestaande marketingsite en app, geen tweede voordeur. Luxe rustige artistieke RTG-vormgeving, geverfde lippen als icoon, eigen kleuren per wereld, TravelOS/reisbureau centraal en directe app-ingang. Randvullende pagina's, interactieve fotografie, toegankelijke leesbaarheid op alle pagina's/demo's. Edge: persoonlijk commandocentrum, clean iconen zonder tekst eronder, desktop/tablet tweede interactief scherm, zoeken/instellingen/navigatie/app-taken en echte chat/audio/video. Standaard gesloten; lippen zonder witte achtergrond en vloeiende scrolltransparantie. Diepe eerlijke demo's gebruiken echte apptechniek; geen fictieve boeking/partner/functionele claims. Publicatie was oorspronkelijk gevraagd, maar actuele kandidaat is niet vrijgegeven.
Later uitgebreid met volledige Unified Business en RTG Next: zestien bedrijfsdomeinen, twaalf technische pijlers en vijf permanente mechanismen, hergebruik bestaande eigenaren en Deep Green-bewijs. Niet afdoen met aantal tests.

## Bronnen en volledige open scope
Lees AGENTS.md, README.md, DOCUMENTENKAART.md en relevante brondocumenten vóór werk.
Leidend: AFBOUWPROGRAMMA.md; samenhangend uitvoeringsplan docs/rtg-unified-business-uitvoeringsplan.md (§1–100); docs/rtg-premium-afbouwplan.md.
Uitvoeringsplan §3 geeft per elk van zestien domeinen bestaande eigenaar, ontbrekende delta en vereiste eindproef. §9/12 en §14 bevatten UB/NX-volgorde/vrijgave; §13 technische pijlers; §16 permanente mechanismen. Deze tabellen blijven integraal vereist, niet vervangen door onderstaande samenvatting.
- Commerce, Finance, People, Operations, Supply Chain, Manufacturing, Office, Sign, Marketing, Digital, Communication, Service, Learning, Intelligence, Studio en Governance: volledige verticale ketens en negatieve/herstelproeven nog kwalificeren.
- Business DNA en vier OS'en boven dezelfde eigenaren; actuele rechten/context/privacy los van compositie.
- Duurzame procescoördinatie van sollicitatie, contract, employment, toegang, opleiding, rooster en payroll is NIET compleet.
- Office revisie/conflict/export, juridische Sign-bewijzen en externe trustdienst waar vereist blijven te kwalificeren.
- Manufacturing/warehouse-diepte, internationale accounting/payroll, echte marketingkanalen en veilige Studio-uitbreidingen zijn grote open pakketten.
- P0: tenantisolatie, supply-chain, crypto-inventaris/rotatie/herstel, echte restore/reconciliatie, performance/resourcebudgetten en platformbrede kwalificatie.
- Vervolg: gecontroleerde PQC-pilot (geen eigen crypto), voorspellingskalibratie, geïsoleerde Magnaat-Twin, begrensde runbooks, onafhankelijke benchmarking.
- Architecture Immune System, Cryptographic Lifecycle, Execution Intelligence, Continuous Verification en Digital Twin Infrastructure moeten bestaande lagen versterken, geen parallelle infrastructuren.
- Echte betaal-, mail-, telefonie-/videoketens en externe bewijsankers/providerconfiguratie mogen niet als geslaagd worden afgeleid uit demo's. Productiebetaling blijft bewust 503 waar niet ingericht.
- Laatste brede kwalificatie in overgedragen context: 25 fouten / 912 verouderde APPWERKT-bewijzen. Dit is ouder bewijs, NIET opnieuw gemeten nu. Exacte kandidaatbreedte opnieuw meten vóór vrijgave.
- Geen release/productstatus/Deep Green-promotie uit de gerichte tests hieronder.
- Nieuwe centrale scope “AI-vrij” en waardebepaling komt van de centrale taak; niet stilzwijgend als reeds gerealiseerd beschouwd.

## Laatst afgeronde gedocumenteerde incrementen
§90–93: Studio-regelpublicatie via bestaande broker, echte uitgavegoedkeuring, leeszuivere regelpoort.
§94–96: Office-besluiten aan inhoudversie gebonden, twee-editor-conflict, geschiedenisherstel met token en actuele contentovername.
§97–98: contractvoorwaarden onveranderlijk na eerste verklaring; gewijzigde conceptinhoud invalideert goedkeuring; gelezen voorwaardenversie verplicht bij tekenen.
§99: instroom leest actuele rolvensters; startdatum-only rolwijziging werd niet opgeslagen en is gerepareerd.
§100: optionele medewerkerId op arbeidscontract, beperkte instroomaantallen, personeelsvenster wist/ververst bij heropenen/sessiewissel. Geen autoriteitsverlening.

## Laatste increment — nog niet in §101 verwerkt
Productie:
- server/bedrijf/contract-persoon.js: shared validatie medewerkerId/employmentId. Eigen actief/wachtend werkruimtelid; bestaande entiteitkoppeling en rtgKey vereist voor employment. Alleen dezelfde entiteit, soort employment en vertrouwde sleutel/codenaam, geen vrije naam. Verlopen employment409; verkeerde scope404; bron ontbreekt503. Koppeling/wijziging vergt mens naast bestaande contractpoort.
- server/bedrijf/contract.js gebruikt deze validatie en bewaart de referentie. Bestaande immutable/goedkeuringsregels blijven.
- server/bedrijf/contract-tekenen.js neemt employmentId op in voorwaardenhash en hercontroleert bron vóór verklaring/save.
- public/apps/werk/acties.js heeft optioneel dienstverband-idveld. Geen nieuwe HR-administratie.
- test/werkcontract-employment.test.js: vier tests met geïnjecteerde bron.
- test/werkcontract-concern-bron.test.js: echte Concern-factory + echte contracttekenhandler; beëindiging op inclusieve einddatum en dag erna weigering zonder opslag-/audit-/rechtenbijwerking.
- test/bedrijfrecht.test.js negatieve HTTP-proef voor ongeldige employmentkoppeling.

Bewijs van deze laatste kandidaat, vóór overdrachtsverzoek:
1. node --test test/werkcontract-concern-bron.test.js test/werkcontract-employment.test.js test/werkcontract-vastgelegd.test.js test/werkcontract-tekenversie.test.js
   11/11 geslaagd, geen skips; exec chunk e9e837.
2. node --test test/bedrijfrecht.test.js test/werkregels.test.js test/werkcontract-tekenen.e2e.js
   30/30 geslaagd, geen skips, exit0, duur9931ms; sessie87289 afgesloten; eindchunk0f5a98. Omvat echte browserteken/conflict/personeelsprojectieproef.
Logs staan in deze thread-tooluitvoer, geen apart logfile vastgelegd. Oud proceshandle95283 was na contextovergang onbekend; resultaat daarvan niet geclaimd, daarna genoemde herhaling afgerond.
Scope: echte Concern-factory in geheugen, HTTP op lokale testserver, browser bestaande keten. Nog GEEN positieve volledige HTTP/PG-employmentkoppeling met echte RTG-identiteit/entiteitbinding, multiproces-crash- of productiekwalificatie voor deze nieuwe koppeling. Geen juridische geldigheid beloofd.

SHA256 laatste bron-/testversie:
- contract-persoon.js: 1c7822e4c4a84e19462ab9f8356946f3fbba5877b96127cb75f7fa499b7b0754
- contract.js: a0bc9ef026491c688c806c0a3bd709f77a1d3a46b0e4896eb44ef8216af37a67
- contract-tekenen.js: e1f2a852fc263c0640b813262b72e9e6db418fd68d3d1d679e3c01d757f15886
- public/apps/werk/acties.js: 61ba3ec73f2dbff76c8e18f70716ad7c6131e263c3d1857c990bda9f80d5ef08
- werkcontract-concern-bron.test.js: 633de2783f7e315d61b7add81df1ee94bd5197ded6a06d7ba4dd5d8fb2640b52
- werkcontract-employment.test.js: 7eff937887f9a4fbe3095af9ddb0419288f1c55fe0e2f15b66485156074f6fc2
- bedrijfrecht.test.js: 81968bb1300975963a63843441198ebf6d6e49d87aa3712f369d393894c9e83f
- werkregels.test.js: d267a5ba317a3fbc1bb2f2853502ef019b407cbedde9f0672d5372497f743fea
- werkcontract-tekenen.e2e.js: dcddfecd6cf4bebcb8b4199595da5cb9d5a08148b922abf20b8fb690f71828f1
- uitvoeringsplan: b6fee87657995b1444ded4d9590282c089284e986651f3f328e1f686231007f5
- AFBOUWPROGRAMMA.md: ef01107ca496a565f68f49f1e332f7582952333aa58933738d5349ddcf6a6f42

## Processen / veilig stoppunt
Alle door deze laatste uitvoering gestarte tests zijn beëindigd. Geen bekende schrijver of test actief in deze checkout. Procescontrole na expliciete toestemming zag geen node --test, rtg-runtime26 of server uit deze checkout.
Wel externe processen zichtbaar, NIET gestopt: PID4398 server in andere Codex-checkout 2026-12-07/ik-wil-dat-je-de-gehele; PID67440 trio.js en kinderen34339/82132/82332 in /Users/rahultravelgroup/rtg. Dit zijn niet onze recente tests. Geen uitspraak over alle andere Codex-agents.
Geen subagentwerk gestart in deze reeks.
Inhoudelijk goal blijft ACTIVE en onafgerond. De beschikbare goal-tool kan alleen complete/blocked, niet pauzeren. Niet onjuist gemarkeerd. Centrale taak/gebruiker moet automatische continuations via ondersteunde UI stoppen; bij continuation in deze thread geen nieuwe uitvoering starten wegens overdracht.

## Concrete volgende stap voor centrale eigenaar
Behoud/vergelijk deze volledige dirty checkout met de centrale kandidaat vóór integratie. Neem §1–100 en bovenstaande onafgedocumenteerde increment over zonder statuspromotie. Daarna positieve echte HTTP/PG-proef voor employmentreferentie, referentie-/identiteitslevenscyclus en rechtenintrekking; vervolgens duurzame hiringprocesketen via bestaande eigenaren. Pas brede releasekwalificatie toe op één exact samengestelde kandidaat, inclusief oudere website/Edge/open eisen. Niet enkel extra unit-testtotalen opvoeren.

## Exact dirty manifest vóór overdrachtsdocument
```text
 M AFBOUWPROGRAMMA.md
 M ARCHITECTUUR.md
 M BEWIJS.md
 M BUNDELS.md
 M CODECREDENTIALS.json
 M FUNCTIES.md
 M GRENZEN.json
 M HERITAGE.md
 M LANGUAGECAPABILITY.json
 M LANGUAGEFAILOVER.json
 M MEANINGPARITY.json
 M WERKRUIMTE.md
 M docs/rtg-premium-afbouwplan.md
 M explore/index.html
 M index.html
 M public/apps/app-main.js
 M public/apps/app-main/app-main-06.js
 M public/apps/app-main/app-main-10.js
 M public/apps/app-main/app-main-10a.js
 M public/apps/app-main/app-main-11.js
 M public/apps/app.html
 M public/apps/comm.html
 M public/apps/concern.html
 M public/apps/foundation/sw.js
 M public/apps/leverancier.js
 M public/apps/leverancier/leverancier-72.js
 M public/apps/office/app.js
 M public/apps/office/app/app-02.js
 M public/apps/office/app/app-02a.js
 M public/apps/office/app/app-02a2.js
 M public/apps/office/app/app-02b.js
 M public/apps/werk.html
 M public/apps/werk/acties.js
 M public/apps/werk/ai-toggle.js
 M public/apps/werk/app.js
 M public/apps/werk/command.js
 M public/apps/werk/kern.js
 M public/apps/werk/modules.js
 M public/apps/werk/start.js
 M public/apps/werk/uitgaven.js
 M public/ds/componenten/beleving.css
 M public/ds/contract.json
 M public/ds/edge.js
 M public/ds/rtg-ds.css
 M public/ds/shell.js
 M public/images/start/app-schermen/HERKOMST.json
 M public/images/start/app-schermen/gebruiker.png
 M public/images/start/app-schermen/organisatie.png
 M public/images/start/app-schermen/partner.png
 M public/shared/adaptief/brug.js
 M public/shared/adaptief/gewicht.js
 M public/shared/adaptief/register.js
 M public/shared/command.js
 M public/shared/command/bladhaak.js
 M public/shared/command/bladstand.js
 M public/shared/command/console.js
 M public/shared/command/praat.js
 M public/shared/command/romp.js
 M public/shared/command/werktafel.js
 M public/shared/edge/blikveld-hoofdactie.js
 M public/shared/experience-actions.js
 M public/shared/interface/second-screen.js
 M public/shared/interface/workspace-directory.js
 M public/shared/pass-recovery.js
 M public/shared/rtg-adaptive-edge-controls.js
 M public/shared/rtg-adaptive-edge-input.js
 M public/shared/rtg-adaptive-edge-services.js
 M public/shared/rtg-adaptive-edge.js
 M public/shared/rtg-edge-icons.js
 M public/shared/rtg-editorial-v4.js
 M public/shared/rtg-editorial-v4/rtg-editorial-v4-02.js
 M public/shared/rtg-intelligence-shell.css
 M public/shared/rtg-world-desktop.css
 M public/site/404.html
 M public/site/explore.js
 M public/site/passen/business-lite.html
 M public/site/passen/business-pass.html
 M public/site/passen/community.html
 M public/site/passen/lifestyle-pass.html
 M public/site/passen/rtg-pass.html
 M public/site/platform-data.js
 M public/site/platform-detail.js
 M public/site/platform-edge.js
 M public/site/platform-elements.js
 M public/site/start/experience-2.css
 M public/site/start/experience-command.js
 M public/site/start/experience.css
 M public/site/storyline-edge.js
 M public/site/techniek/techniek.html
 M public/site/website-truth.json
 M public/site/werelden/foundationos.html
 M public/site/werelden/livingos.html
 M public/site/werelden/travelos.html
 M public/site/werelden/workos.html
 M public/sw.js
 M scripts/check.js
 M scripts/edgekaart.js
 M scripts/imageherkomst.js
 M scripts/lib/pg-toetslijst.js
 M scripts/lib/swvingerafdruk.js
 M scripts/personalos-api-benchmark.js
 M scripts/personalos-benchmark.js
 M scripts/websitewaarheid.js
 M server/bedrijf/aansluiting.js
 M server/bedrijf/beeld.js
 M server/bedrijf/besluitlijst.js
 M server/bedrijf/contract.js
 M server/bedrijf/deuren.js
 M server/bedrijf/gebeurtenis.js
 M server/bedrijf/handeling-lijst.js
 M server/bedrijf/handeling-uitvoering.js
 M server/bedrijf/handeling.js
 M server/bedrijf/index.js
 M server/bedrijf/indienst.js
 M server/bedrijf/kennis.js
 M server/bedrijf/klant-pijplijn.js
 M server/bedrijf/productie-identiteit.js
 M server/bedrijf/project.js
 M server/bedrijf/regelpoort.js
 M server/bedrijf/regels.js
 M server/bedrijf/service.js
 M server/bedrijf/start.js
 M server/bedrijf/taak.js
 M server/bedrijf/uitdienst.js
 M server/bedrijf/uitgave.js
 M server/bedrijf/vlag.js
 M server/db/collectie-bewerken.js
 M server/db/collectie-postgres.js
 M server/db/collectie-sqlite.js
 M server/db/duurzaam.js
 M server/db/index.js
 M server/db/opslag.js
 M server/db/postgres-poorten.js
 M server/db/postgres.js
 M server/db/snapshot.js
 M server/db/sqlite.js
 M server/kern/bestanden.js
 M server/kern/comm/gesprek.js
 M server/kern/comm/index.js
 M server/kern/concern/employment.js
 M server/kern/concern/vestiging.js
 M server/kern/experience/action-attention.js
 M server/kern/experience/broker.js
 M server/kern/experience/contexts.js
 M server/kern/experience/index.js
 M server/kern/experience/intent-registry.js
 M server/kern/experience/opslag.js
 M server/kern/experience/projections.js
 M server/kern/fluister.js
 M server/kern/fluister/seintjes.js
 M server/kern/gastzorg.js
 M server/kern/kantoorwereld.js
 M server/kern/live.js
 M server/kern/neiging/bewaren.js
 M server/kern/neiging/opslag.js
 M server/kern/office/basis.js
 M server/kern/office/delen.js
 M server/kern/office/docs.js
 M server/kern/office/workflow.js
 M server/kern/personalos/engine.js
 M server/kern/reisbureau-betaling.js
 M server/kern/reisbureau-ketenbetaling.js
 M server/kern/service/zaak.js
 M server/kern/tenant/contract.js
 M server/kern/tenant/register.js
 M server/kern/vakbewijs.js
 M server/kern/veiligheid/alarm.js
 M server/kern/veiligheid/codewoord.js
 M server/kern/veiligheid/kring.js
 M server/kern/veiligheid/moment.js
 M server/kern/veiligheid/opslag.js
 M server/kern/veiligheid/plek.js
 M server/kern/veiligheid/rust.js
 M server/kern/veiligheid/wacht.js
 M server/kern/webauthn-beheer.js
 M server/kern/webauthn.js
 M server/kern/werkvormen.js
 M server/lib/ontvangst-operatiepad.js
 M server/middleware/landing.js
 M server/middleware/voordeur.js
 M server/opzet/kernlaag3w.js
 M server/opzet/koppen.js
 M server/opzet/opslagstart.js
 M server/opzet/routes-dwars.js
 M server/opzet/start.js
 M server/pg/collectietransactie.js
 M server/routes/concern/vestiging.js
 M server/routes/experience.js
 M server/routes/kantoorpakket-huis.js
 M server/routes/kantoorpakket.js
 M server/routes/regering.js
 M server/routes/social/leden.js
 M server/server.js
 M test/aanmelding-transport.test.js
 M test/adaptief.e2e.js
 M test/adaptiefdoe.test.js
 M test/appmenu.e2e.js
 M test/bedrijfkern.test.js
 M test/bedrijfrecht.test.js
 M test/collectie-meervoudig-sqlite.test.js
 M test/collectie-meervoudig.pg.test.js
 M test/collectie-meervoudig.test.js
 M test/comm-dm.test.js
 M test/concern-routes.e2e.js
 M test/concern-scherm.e2e.js
 M test/edgeblikveld.e2e.js
 M test/edgeblikveld.test.js
 M test/edgedekking-zelf.test.js
 M test/experience-network-http.test.js
 M test/experience-platform.test.js
 M test/experience-rtg.e2e.js
 M test/gedeeld-element.e2e.js
 M test/grammatica.e2e.js
 M test/kantoorpakket-alle.test.js
 M test/kern-live.test.js
 M test/mobile-content.e2e.js
 M test/neiging.test.js
 M test/office-enterprise.test.js
 M test/office-suite.e2e.js
 M test/office-tweede-helft.test.js
 M test/reisbetaling-integriteit.test.js
 M test/reisbureau-keten.test.js
 M test/reisketen-financiele-herstel.test.js
 M test/rtf-veilig.test.js
 M test/rtg-adaptive-edge.e2e.js
 M test/rust-eindigt.test.js
 M test/supplier-post-drive.test.js
 M test/tenantspine.test.js
 M test/werkcommandbalk.e2e.js
 M test/werkhandeling.test.js
 M test/werkindienst.test.js
 M test/werkplek-wijzigen.test.js
 M test/werkregels.test.js
 M test/werkscherm.e2e.js
 M test/werkstart-onvolledig.test.js
 M test/werktafel-lussen.e2e.js
 M test/werktafel.e2e.js
 M test/werkvormen.test.js
 M test/world-palette.e2e.js
?? docs/rtg-unified-business-uitvoeringsplan.md
?? public/apps/app-main/app-main-11a.js
?? public/apps/app-main/app-main-29e.js
?? public/apps/concern-vestigingen.js
?? public/apps/leverancier/leverancier-84ab.js
?? public/apps/werk/bedrijfsprofiel.js
?? public/apps/werk/command-broker.js
?? public/apps/werk/command-catalogus.js
?? public/apps/werk/command-herstel.js
?? public/apps/werk/module-context.js
?? public/apps/werk/object-entry.js
?? public/apps/werk/regels.js
?? public/apps/werk/startacties.js
?? public/ds/componenten/edge-command.css
?? public/ds/componenten/public-explore.css
?? public/ds/componenten/public-pages.css
?? public/ds/componenten/travel-cinematic.css
?? public/ds/componenten/travel-demo.css
?? public/ds/edge-command.css
?? public/ds/edge.assets.json
?? public/images/brand/owner-20261114/lips-transparent-v1.json
?? public/images/brand/owner-20261114/lips-transparent-v1.png
?? public/shared/command/surfaces.js
?? public/shared/edge/brand.js
?? public/shared/edge/command-center.js
?? public/shared/edge/communication.js
?? public/shared/edge/navigation.js
?? public/shared/sw-edge-assets.js
?? public/site/platform-desk.js
?? public/site/platform-photos.js
?? public/site/travel-cinematic.js
?? public/site/travel-conversation.js
?? public/site/travel-demo.js
?? public/site/travel-journey-model.js
?? public/site/world-cinematic-data.js
?? public/site/world-cinematic.js
?? public/site/world-demo-model.js
?? public/site/world-demo.js
?? scripts/lib/crypto-inventaris.js
?? scripts/lib/personalos-meetcontract.js
?? scripts/lib/schermbron-hash.js
?? server/bedrijf/bedrijfsprofiel.js
?? server/bedrijf/contract-persoon.js
?? server/bedrijf/contract-tekenen.js
?? server/bedrijf/experience-commit.js
?? server/bedrijf/experience.js
?? server/bedrijf/handeling-afronding.js
?? server/bedrijf/handeling-bevestiging.js
?? server/bedrijf/handeling-bonnen.js
?? server/bedrijf/handeling-commit.js
?? server/bedrijf/handeling-opdracht.js
?? server/bedrijf/handeling-regel.js
?? server/bedrijf/handeling-voorstel.js
?? server/bedrijf/regel-invoer.js
?? server/bedrijf/regelsimulatie.js
?? server/bedrijf/regelvoorstel.js
?? server/kern/concern/bedrijfsprofiel.js
?? server/kern/experience/action-workos.js
?? server/kern/experience/afronding.js
?? server/kern/experience/broker-afronden.js
?? server/kern/experience/broker-uitvoeringslot.js
?? server/kern/experience/broker-workos.js
?? server/kern/experience/evidence-view.js
?? server/kern/experience/werkobjecten.js
?? server/kern/experience/workos-observatie.js
?? server/kern/experience/workos-runtime.js
?? server/kern/office/werkstroomversie.js
?? server/kern/werkvormen-voorstel.js
?? server/routes/social/bellen.js
?? test/bedrijfsprofiel.test.js
?? test/bedrijfsvoorstel.e2e.js
?? test/collectie-duurzaam-json.test.js
?? test/command-surfaces.e2e.js
?? test/communication-call-intent.test.js
?? test/communication-call-owner.test.js
?? test/communication-controls.e2e.js
?? test/communication-thread-state.test.js
?? test/concern-bedrijfsprofiel.test.js
?? test/concern-context.e2e.js
?? test/concern-employment-wijziging.test.js
?? test/crypto-inventaris.test.js
?? test/demo-readability.e2e.js
?? test/edge-action-binding.test.js
?? test/edge-call-presentation.test.js
?? test/edge-command-center.e2e.js
?? test/edge-directory.test.js
?? test/edge-offline.test.js
?? test/experience-afronding.test.js
?? test/experience-collectie.pg.test.js
?? test/experience-crash.pg.test.js
?? test/experience-duurzaam.test.js
?? test/experience-evidence-view.test.js
?? test/experience-herstart.test.js
?? test/experience-uitvoeringslot.test.js
?? test/experience-werkcommandos.test.js
?? test/experience-werkcontext-scope.test.js
?? test/experience-werkobjecten.test.js
?? test/experience-workos-actie.test.js
?? test/experience-workos-broker.test.js
?? test/experience-workos-duurzaam.test.js
?? test/experience-workos-http.pg.test.js
?? test/experience-workos-observatie.test.js
?? test/experience-workos-regels.pg.test.js
?? test/experience-workos.pg.test.js
?? test/explore-serving.test.js
?? test/handeling-afronding.test.js
?? test/handeling-bevestiging.test.js
?? test/handeling-bonnen.test.js
?? test/handeling-commit.test.js
?? test/handeling-snapshot.test.js
?? test/handeling-uitvoering.test.js
?? test/handeling-voorstel.test.js
?? test/ledenprofiel-leeszuiver.test.js
?? test/lib/call-owner.js
?? test/lib/experience-pg-worker.js
?? test/lib/experience-workos-http.js
?? test/lib/experience-workos-local.js
?? test/lib/experience-workos-pg-worker.js
?? test/lib/experience-workos-stand.js
?? test/lib/office-werkstroom-twee-vensters.js
?? test/lib/werkcommand-passkey-browser.js
?? test/lib/werkcontext-pg-seed.js
?? test/lib/werkcontext-pg-worker.js
?? test/lib/werkregels-broker-browser.js
?? test/lib/werkregels-uitgave-keten.js
?? test/member-call-text.test.js
?? test/office-herstelversie.test.js
?? test/office-werkstroomversie.test.js
?? test/opslagstart-volgorde.test.js
?? test/personalos-meetcontract.test.js
?? test/personalos-resource.test.js
?? test/public-desktop-desk.e2e.js
?? test/public-edge-quiet.e2e.js
?? test/public-light-contrast.e2e.js
?? test/public-pages.e2e.js
?? test/public-photo-actions.e2e.js
?? test/public-site-contrast.e2e.js
?? test/regel-invoer.test.js
?? test/regelpoort-leeszuiver.test.js
?? test/regelpublicatie-herstel.test.js
?? test/regelvoorstel.test.js
?? test/travel-cinematic.e2e.js
?? test/travel-conversation.e2e.js
?? test/travel-journey-model.test.js
?? test/travel-public-demo.e2e.js
?? test/webauthn-leeszuiver.test.js
?? test/website-source-hash.test.js
?? test/werk-bedrijfsprofiel.e2e.js
?? test/werkcommand-broker.test.js
?? test/werkcommand-catalogus.test.js
?? test/werkcommand-context.test.js
?? test/werkcommand-productie.e2e.js
?? test/werkcontext-beschrijving.test.js
?? test/werkcontext-collectie.pg.test.js
?? test/werkcontext-collectie.test.js
?? test/werkcontext-crash.pg.test.js
?? test/werkcontext-duurzaam.test.js
?? test/werkcontext-productie.test.js
?? test/werkcontext-quotum.test.js
?? test/werkcontract-concern-bron.test.js
?? test/werkcontract-employment.test.js
?? test/werkcontract-tekenen.e2e.js
?? test/werkcontract-tekenversie.test.js
?? test/werkcontract-vastgelegd.test.js
?? test/werkindienst-rolvenster.test.js
?? test/werkinlog-context.test.js
?? test/werkmodule-context.test.js
?? test/werkobject-entry.test.js
?? test/werkprojectie-lezen.test.js
?? test/werkregels.e2e.js
?? test/werkrol-startwijziging.test.js
?? test/werksessie-race.test.js
?? test/werkstart-acties.test.js
?? test/werkstart-bronnen.test.js
?? test/werkstart-context.e2e.js
?? test/werkstart-context.test.js
?? test/werkstart-leeszuiver.test.js
?? test/werkvormen-voorstel.test.js
?? test/world-cinematic.e2e.js
?? test/world-demo-model.test.js
?? test/world-demo.e2e.js
```

