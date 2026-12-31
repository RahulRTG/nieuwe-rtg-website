# RTG - volledige broninventaris voor premium migratie

Gemeten: 2026-12-31T11:52:50.985Z. Branch: `codex/rtg-gezamenlijke-afbouw`. Commit: `dbe02f00c059d3ccec5e1f1b3d32229f55468ee3`, inclusief lokale wijzigingen.

Dit is een reproduceerbare inventaris van de lokale checkout, niet van de live productieomgeving. Geen nieuwe waarheid naast SCHERMEIGENAAR, APPWERKT of het DS-contract. De JSON-bijlage bevat iedere bestandsvingerafdruk, schermrij, laadgraaf, catalogusregel, eigenaarsbesluit en geregistreerde serverroute.

## Dekking en harde grenzen

- Alle Git-gevolgde en niet-genegeerde lokale bestanden; geheime/runtime/genegeerde bestanden bewust buiten scope.
- 100% bestandsdekking is geen 100% toestand-, functie-, visuele of beveiligingsdekking.
- Panelen zijn letterlijke HTML-ids; dynamisch gemaakte schermen en toestanden vereisen runtime-taakproeven.
- Bestaande bewijsregisters worden als historische bron gekopieerd, niet opnieuw als groen verklaard.
- Routes zijn vers geregistreerd in een geïsoleerde server; niet alle routes zijn aangeroepen.
- Geen productwijzigingen, consolidatiebesluiten, verwijderingen of deployment in deze ronde.

Publieke fysieke schermbronnen: 336, uit `scripts/lib/schermbronnen.js`. Daarnaast 34 HTML-bronnen buiten dat bereik, afzonderlijk ingedeeld als apppakket, ontwerpbron, historische foutopname of nog te onderzoeken bron. Apppakketten blijven productscope onder hun eigen sandbox en toelatingspoort. Iedere bron heeft een expliciete reden in de JSON-bijlage. Explore behoudt zijn canonieke route `/explore/`.

| Doorsnede | Aantal |
|---|---|
| bestanden | 14917 |
| html | 370 |
| publiekeHtml | 336 |
| appsHtml | 319 |
| dsGemigreerd | 325 |
| dsPaginas | 336 |
| stijlblokken | 7 |
| stijlbladen | 452 |
| injecterendeScripts | 76 |
| catalogus | 149 |
| uniekeCatalogusPaden | 123 |
| capabilities | 310 |
| openOordelen | 8 |
| routerPaden | 5863 |
| zonderEigenaarApps | 0 |

## Codebasis

| Map | Bestanden | Bytes |
|---|---|---|
| .claude | 3 | 1820 |
| (root) | 431 | 116009899 |
| .evidence | 1 | 1176851 |
| .githooks | 1 | 966 |
| .github | 19 | 226922 |
| .ontwerp | 5 | 38214 |
| artifacts | 30 | 4187161 |
| bin | 1 | 2961 |
| deploy | 17 | 65850 |
| design | 26 | 48430423 |
| docs | 86 | 19871826 |
| experience-architecture | 2 | 1540722 |
| experience | 7 | 32726 |
| explore | 1 | 6019 |
| finetune | 2 | 139894 |
| infra | 2 | 14729 |
| motor | 27 | 460632 |
| ontwerp | 36 | 330374 |
| public | 2751 | 59980027 |
| screenshots | 3 | 114378 |
| scripts | 967 | 13352357 |
| server | 5918 | 32805775 |
| storeapps | 16 | 57175 |
| test | 4565 | 45408304 |

## Wat de migratie moet oplossen

- 325 pagina’s voldoen aan de bestaande statische DS-migratiemeting; dat bewijst nog geen overeenkomst met de goedgekeurde concepten.
- 7 HTML-bronnen bevatten stijlblokken. 76 scripts hebben gemeten stijlinjecties. Niet blind verwijderen: eerst de werkelijke laadweg en taak bewijzen.
- 0 HTML-bronnen onder apps hebben geen rij in SCHERMEIGENAAR. Dat kan een hulpscherm of pakket zijn; het is geen automatische opdracht tot verwijderen.
- Edge-signalen zijn geen bewijs dat alle schermacties via Edge werken. Per capability blijven actie, rol/tenant, bevestiging, resultaat, fout en hervatten te kwalificeren.
- README bevat verouderde uitspraken over de voordeur en Node-versie. De actuele projectinstructie en serverbron gaan voor; documentatie moet bij de migratie worden gelijkgetrokken.

## Bestaande consolidatiebesluiten - open

| Schermen | Klasse | Eigenaar | Reden/vervolg |
|---|---|---|---|
| apps/gemeenteloket.html, apps/gemeentepda.html | zelfde-component | - | {"schermen":["apps/gemeenteloket.html","apps/gemeentepda.html"],"klasse":"zelfde-component","stand":"open","eigenaar":null,"reden":"Bureau en buitendienst van dezelfde gemeente op dezelfde meldingroutes; mag als twee contexten bestaan.","vervolg":"De meldinglogica staat twee keer inline. Trek hem uit tot een gedeelde component."} |
| apps/rit.html, apps/ov.html | gedeeltelijk | apps/ov.html | {"schermen":["apps/rit.html","apps/ov.html"],"klasse":"gedeeltelijk","stand":"open","eigenaar":"apps/ov.html","reden":"RTG Aankomst & Chauffeur bouwt de ritaanvraag en het volgen opnieuw op /api/mob, naast RTG Vervoer.","vervolg":"rit.html wordt een aankomststand van ov.html (vlucht als vertrekpunt), of opent ov.html met die context; de eigen aanvraag- en volgcode vervalt."} |
| apps/pulse.html, apps/salon.html | gedeeltelijk | - | {"schermen":["apps/pulse.html","apps/salon.html"],"klasse":"gedeeltelijk","stand":"open","eigenaar":null,"reden":"Twee zelfstandige feeds met dezelfde workflow (plaatsen, reageren, volgen, bewaren) op twee opslagen: Pulse (9+ microblog) en De Salon (besloten beeldnetwerk).","vervolg":"Eigenaarskeuze 13 november 2026: Salon/Pulse samenvoegen tot een ervaring, met extra migratie- en ontwerptraject (AFBOUWPROGRAMMA.md; premium-afbouwplan par. 20.13). Uitvoering blijft open: alle bestaande functies behouden, leeftijd/publiek/blokkades gescheiden bewaken, objectschrijvers en id-mapping vaststellen, migratie en rollback bewijzen voordat oude ingangen worden omgeleid."} |
| apps/wereld.html, apps/sociaal.html | gedeeltelijk | - | {"schermen":["apps/wereld.html","apps/sociaal.html"],"klasse":"gedeeltelijk","stand":"open","eigenaar":null,"reden":"Twee overzichten van het sociale leven in hetzelfde menu: \\"Alles bij elkaar\\" (wereld.html, een tijdlijn over Salon, Pulse en Zakelijk) en \\"Sociaal\\" (sociaal.html, kring en momenten volgens LIFE.md).","vervolg":"Eigenaarskeuze 13 november 2026: Wereld/Sociaal samenvoegen tot een ervaring, met extra migratie- en ontwerptraject (AFBOUWPROGRAMMA.md; premium-afbouwplan par. 20.13). Uitvoering blijft open: contextoverzicht, publiceren, profiel/privacy, kringen en bevestigde plannen behouden; bestaande bron-, relatie- en Command-eigenaars blijven leidend. Oude ingangen pas omleiden na behoud-, autorisatie- en hervatproeven."} |
| apps/commerce.html, apps/mall.html | gedeeltelijk | apps/mall.html | {"schermen":["apps/commerce.html","apps/mall.html"],"klasse":"gedeeltelijk","stand":"open","eigenaar":"apps/mall.html","reden":"Twee winkelingangen voor een lid: RTG Mall en RTG Commerce, elk met een eigen mand of aanvraagweg.","vervolg":"Eigenaarskeuze 13 november 2026: Mall/Commerce samenvoegen tot een ervaring, met extra migratie- en ontwerptraject (AFBOUWPROGRAMMA.md; premium-afbouwplan par. 20.13). Uitvoering blijft open: ontdekken, appcatalogus, lijsten, mand, overdracht, orderstatus en nazorg behouden. Domeinen blijven eigenaar van aanbod/order/voorraad en Pay van betalingsuitkomst; geen tweede handels- of betaalwaarheid. Oude ingangen pas omleiden na migratie-, herstel- en negatieve proeven."} |
| apps/foundation/bieb.html, apps/foundation/geloofbieb.html, apps/foundation/schoolbieb.html, apps/foundation/beroepen.html | zelfde-component | - | {"schermen":["apps/foundation/bieb.html","apps/foundation/geloofbieb.html","apps/foundation/schoolbieb.html","apps/foundation/beroepen.html"],"klasse":"zelfde-component","stand":"open","eigenaar":null,"reden":"Vier bibliotheken met hetzelfde patroon (catalogus, installeren, verwijderen) op eigen catalogi; als contexten terecht apart.","vervolg":"Het patroon staat vier keer inline. Trek het uit tot een gedeelde bibliotheekcomponent."} |
| apps/foundation/gevoel.html, apps/foundation/kompas.html | zelfde-component | - | {"schermen":["apps/foundation/gevoel.html","apps/foundation/kompas.html"],"klasse":"zelfde-component","stand":"open","eigenaar":null,"reden":"Twee welzijnsgesprekken voor kinderen in een ander leeftijdsregister.","vervolg":"Nagaan of dit een component met een leeftijdsregister kan zijn; de inline-code staat nu twee keer."} |
| apps/rtmail.html, apps/leverancier-rtmail.html | zelfde-component | apps/rtmail.html | {"schermen":["apps/rtmail.html","apps/leverancier-rtmail.html"],"klasse":"zelfde-component","stand":"open","eigenaar":"apps/rtmail.html","reden":"RTMAIL voor een lid en voor een zaak: andere sessie, dezelfde mailervaring.","vervolg":"De zaakkant heeft een eigen inline-implementatie; laat die de rtmail-modules gebruiken."} |

## Aansluitverschillen - niets stil weggelaten

### htmlBuitenDsMeting (34)

- .ontwerp/foundationos/Main.dc.html
- .ontwerp/foundationos/Telefoon.dc.html
- artifacts/praktijk/fout-1440.html
- artifacts/praktijk/fout-390.html
- ontwerp/apps-canvas/Feed.dc.html
- ontwerp/apps-canvas/Kringen.dc.html
- ontwerp/apps-canvas/Main.dc.html
- ontwerp/apps-canvas/Speler.dc.html
- ontwerp/apps-canvas/ZorgAgenda.dc.html
- ontwerp/apps-canvas/ZorgHome.dc.html
- ontwerp/apps-canvas/Zorgmoment.dc.html
- ontwerp/apps-canvas/delen/Feed.part.html
- ontwerp/apps-canvas/delen/Kringen.part.html
- ontwerp/apps-canvas/delen/Main.part.html
- ontwerp/apps-canvas/delen/Speler.part.html
- ontwerp/apps-canvas/delen/ZorgAgenda.part.html
- ontwerp/apps-canvas/delen/ZorgHome.part.html
- ontwerp/apps-canvas/delen/Zorgmoment.part.html
- ontwerp/werkruimte-canvas/Context.dc.html
- ontwerp/werkruimte-canvas/Greep.dc.html
- ontwerp/werkruimte-canvas/Grens.dc.html
- ontwerp/werkruimte-canvas/Main.dc.html
- ontwerp/werkruimte-canvas/Slepen.dc.html
- ontwerp/werkruimte-canvas/Zoom.dc.html
- ontwerp/werkruimte-canvas/delen/Context.part.html
- ontwerp/werkruimte-canvas/delen/Greep.part.html
- ontwerp/werkruimte-canvas/delen/Grens.part.html
- ontwerp/werkruimte-canvas/delen/Main.part.html
- ontwerp/werkruimte-canvas/delen/Slepen.part.html
- ontwerp/werkruimte-canvas/delen/Zoom.part.html
- storeapps/rekenmachine/index.html
- storeapps/sneek/index.html
- storeapps/sudoku/index.html
- storeapps/tetris/index.html

### eigenaarZonderBestand (0)

Geen.

### catalogusZonderBestand (0)

Geen.

### experienceZonderBestand (0)

Geen.

## Elk HTML-scherm en iedere overige HTML-bron

DS = de bestaande statische migratiemeting. Edge = letterlijke integratiesignalen, niet volledig bewezen bediening. Een ontbrekend type is niet op basis van de bestandsnaam verzonnen. Detailinformatie en gekoppelde historische bewijzen staan per bestand in de JSON-bijlage.

### Apps en beheer

| Bestand | Titel | Eigenaar / capability | Type | DS | Edge-signalen | Aanpak |
|---|---|---|---|---|---|---|
| public/apps/agenda.html | RTG Agenda | eigenaar: agenda.afspraken | Niet verklaard | Ja | RTGAdaptief, RTGAppMenu, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/app.html | RTG, de app | eigenaar: kern.app | Niet verklaard | Nee | RTGAdaptief, RTGEdge, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeCommunication, RTGEdgeConcepthost, RTGEdgeConceptwerk, RTGEdgeDirectory, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeRahulzicht, RTGEdgeTaakbeeld, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | Migreren naar bestaande DS-compositie; taak en rechten behouden |
| public/apps/appcel.html | App Store · cel | eigenaar: appstore.cel | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/appstore-dossier.html | App Store &middot; inkoopdossier | eigenaar: appstore.dossier | Niet verklaard | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/appstore-kantoor.html | App Store &middot; keuring | eigenaar: appstore.keuring | Niet verklaard | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/appstore-uitgever.html | App Store · uitgever | eigenaar: appstore.uitgeven | Niet verklaard | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/architect-pda.html | RTG Architect PDA | eigenaar: ontwerp.opdracht | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/arrival.html | RTG Invisible Arrival | eigenaar: reizen.aankomst | gesprek | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/attenties.html | Attenties · Lifestyle Pass | eigenaar: relaties.attenties | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeActiestaat, RTGEdgeBlikveld, RTGEdgeBlikveldHoofdactie, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/avond.html | Een avond · RTG | eigenaar: leven.avond | taak | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/backoffice.html | RTG Backoffice | eigenaar: kantoor.appstore-keuring | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/balans.html | Balans | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/bank.html | Bank | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/belastingkantoor.html | Belastingkantoor (inspecteur) | eigenaar: overheid.belastingdienst | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/berichten.html | Berichten | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/bestanden.html | RTG Bestanden | eigenaar: docs.bestanden | Niet verklaard | Ja | RTGAdaptief, RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/bestellen.html | Bestellen · RTG | eigenaar: horeca.bestellen | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/bewijsmap.html | Bewijsmap | eigenaar: identiteit.bewijzen | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/boardroom.html | Boardroom | eigenaar: werk.boardroom | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/boeken.html | RTG Boeken | eigenaar: media.boeken | collectie | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/browser.html | RTG Browser | eigenaar: web.browser | canvas | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/camera.html | RTG Camera | eigenaar: media.camera | canvas | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/cellier.html | Cellier · Lifestyle Pass | eigenaar: leven.cellier | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/cercle.html | Cercle · Lifestyle Pass | eigenaar: leven.cercle | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/chauffeur.html | RTG Chauffeur | eigenaar: vervoer.chauffeur | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/clips.html | RTG Clips | eigenaar: media.clips | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/codewoord.html | Codewoord | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/comm.html | Berichten | eigenaar: comm.berichten | Niet verklaard | Ja | RTGAdaptief, RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/command.html | RTG Command · het kantoor in één app | eigenaar: kantoor.command | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/commerce.html | RTG Commerce | eigenaar: winkel.commerce | Niet verklaard | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/concern.html | Mijn concern &middot; RTG | eigenaar: werk.concern | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/concierge.html | Concierge-bureau · De Rechterhand | eigenaar: kantoor.concierge | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/connect.html | Ontdekken | eigenaar: ontdekken.connect | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/decision-room.html | Decision Room · WorkOS | eigenaar: werk.besluit | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/defensie.html | RTG Defensie | eigenaar: defensie.gereedheid | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/dispatch.html | RTG Dispatch | eigenaar: vervoer.dispatch | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/doelen.html | Doelen | eigenaar: leven.doelen | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/doos.html | RTG · Zaakdoos | eigenaar: werk.zaakoverzicht | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/entourage.html | Entourage · Lifestyle Pass | eigenaar: leven.entourage | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/festival-gast.html | RTG Festival · uw weekend | eigenaar: festival.gast | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/festival.html | RTG Festival | eigenaar: festival.crewdashboard | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/flits.html | RTG Flits | eigenaar: navigatie.verkeersmeldingen | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foodcourt.html | RTG Food Court | eigenaar: horeca.reserveren | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/galerij.html | RTG Galerij | eigenaar: media.galerij | Niet verklaard | Ja | RTGAdaptief, RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/garderobe.html | Garde-robe · Lifestyle Pass | eigenaar: leven.garderobe | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/gast.html | Aan tafel · RTG | eigenaar: horeca.tafelgast | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/gedachten.html | Gedachtenboek | eigenaar: leven.gedachtenboek | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/geld-command.html | RTG Geld | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/geld.html | RTG Geld | eigenaar: geld.overzicht | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/gemeente.html | RTG Gemeente | eigenaar: overheid.gemeente-burger | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/gemeenteloket.html | Gemeente-loket (medewerker) | eigenaar: overheid.loketbeheer | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/gemeentepda.html | Gemeente-PDA (buitendienst) | eigenaar: overheid.buitendienst | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/genootschap.html | Genootschap · RTG | eigenaar: sociaal.genootschap | taak | Ja | RTGAdaptief, RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/gereedschap.html | RTG Gereedschap | eigenaar: kern.gereedschap | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/ghost.html | Ghost Driver | eigenaar: vervoer.chauffeuradvies | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/handel.html | RTG Handel: inkoop tussen zaken | eigenaar: handel.inkoop | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/hangar.html | Hangar · Lifestyle Pass | eigenaar: reizen.vliegtuig | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/hardware-pda.html | RTG Hardware PDA | eigenaar: werk.werkopdrachten | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/home.html | RTG Home Kit | eigenaar: woning.apparaten | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca-bar.html | RTG Horeca: bar | eigenaar: horeca.bar | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca-beheer.html | RTG Horeca: beheer | eigenaar: horeca.beheer | Niet verklaard | Ja | RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca-bezorg.html | RTG Horeca: bezorging | eigenaar: horeca.bezorging | Niet verklaard | Ja | RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca-club.html | RTG Horeca: club | eigenaar: horeca.club | Niet verklaard | Ja | RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca-events.html | RTG Horeca: events | eigenaar: horeca.events | Niet verklaard | Ja | RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca-expeditie.html | RTG Horeca: expeditie | eigenaar: horeca.keuken | Niet verklaard | Ja | RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca-haccp.html | RTG Horeca: HACCP | eigenaar: horeca.haccp | Niet verklaard | Ja | RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca-hotel.html | RTG Horeca: hotel | eigenaar: horeca.hotel | Niet verklaard | Ja | RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca-pda.html | RTG Horeca: PDA Service | eigenaar: horeca.pda | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca-vloer.html | RTG Horeca: vloer | eigenaar: horeca.vloer | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/horeca.html | RTG Horeca | eigenaar: horeca.dashboard | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/hotels.html | RTG Verblijven | eigenaar: verblijf.hotel | collectie | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/ik.html | INSTELLINGEN | eigenaar: instellingen.profiel | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/isolatie.html | RTG · Isolatiemodus | eigenaar: techniek.isolatie | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/juridisch.html | Juridisch | eigenaar: site.juridisch | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/juridisch/partnervoorwaarden.html | Partnervoorwaarden, Rahul Travel Group | eigenaar: site.juridisch.partnervoorwaarden | detail | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/juridisch/privacy.html | Privacybeleid, Rahul Travel Group | eigenaar: site.juridisch.privacy | detail | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/juridisch/voorwaarden.html | Algemene voorwaarden, Rahul Travel Group | eigenaar: site.juridisch.voorwaarden | detail | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/kantoor-geld.html | RTG Geldherstel | eigenaar: kantoor.geldherstel | taak | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/kantoor-stad.html | Stad beheren | eigenaar: kantoor.stadsbeheer | taak | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/kantoor.html | WorkOS · RTG Kantoor | eigenaar: wereld.work | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/kantoorpda.html | De Kantoor-PDA zit nu in de personeels-app | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/kantoren.html | RTG Kantoren | eigenaar: kantoor.kantoren | Niet verklaard | Nee | RTGEdge, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel | Migreren naar bestaande DS-compositie; taak en rechten behouden |
| public/apps/kassa.html | De Kassa · RTG | eigenaar: handel.kassa | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/klankwerk-kantoor.html | Kantoor &middot; de RTG-naam onder een uitgave | eigenaar: kantoor.uitgavenaam | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/klankwerk.html | RTG Music Studio Pro &middot; maak zonder grenzen | eigenaar: media.muziek-maken | taak | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/kosten.html | RTG Kostprijs | eigenaar: kosten.beheer | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/krant.html | RTG Krant | eigenaar: media.krant | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/lab.html | RTG Onderzoekslab | eigenaar: kantoor.onderzoek | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/labfonds.html | Lab-fonds | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/labpas.html | Mijn Living Lab | eigenaar: onderzoek.deelname | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/leerhuis-werk.html | Leerhuis: aan het werk | eigenaar: leerhuis.werk | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/leerhuis.html | Mijn leerhuis | eigenaar: leerhuis.mijn | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/lesmaker.html | RTG Lesmaker | eigenaar: leren.lesmaker | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/leven.html | RTG Leven | eigenaar: leven.werkblad | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/leverancier-aanvragen.html | Aanvragen uit de Mall | eigenaar: handel.aanvragen | taak | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/leverancier-commerce.html | Verkoopwegen en retouren | eigenaar: handel.verkoopwegen | Niet verklaard | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/leverancier-marketing.html | Marketing van uw zaak | eigenaar: zaak.marketing | taak | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/leverancier-rtmail.html | RTMAIL zaak · RTG | eigenaar: zaak.rtmail | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/leverancier-service.html | Hulp van RTG | eigenaar: service.hulp | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/leverancier.html | RTG Partners, leverancier-app | eigenaar: zaak.beheer | Niet verklaard | Nee | RTGEdge, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel | Migreren naar bestaande DS-compositie; taak en rechten behouden |
| public/apps/library.html | Foundation LibraryOS | eigenaar: library.werk | detail | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/life.html | RTG Life | eigenaar: dag.overzicht | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/lifestyle.html | Het Privékantoor · Lifestyle Pass | eigenaar: concierge.privekantoor | taak | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/living-os.html | RTG Living OS | eigenaar: leven.vooruitzicht | Niet verklaard | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/living-world.html | RTG Living World · TravelOS | eigenaar: wereld.ervaringslus | collectie | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/livinglab.html | RTF Living Lab | eigenaar: onderzoek.lab | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/logboek.html | Logboek | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/loonstrook.html | Mijn loon | eigenaar: loon.strook | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/loopbaan.html | Mijn loopbaan | eigenaar: loopbaan.ledger | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/loopbaanbewijs.html | Een regel uit een loopbaan | eigenaar: loopbaan.bewijs | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/luchthaven.html | RTG Airport (operations) | eigenaar: luchthaven.operatie | taak | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/magnaat-kantoor.html | RTG Controleregister · Boardroom | eigenaar: kantoor.controleregister | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/magnaat-partnerstudio.html | Magnaat Partnerstudio · RTG | eigenaar: handel.digitaletweeling | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/magnaat.html | Magnaat Wereld · RTG | eigenaar: spel.magnaat | Niet verklaard | Nee | RTGAdaptief, RTGEdge, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel | Migreren naar bestaande DS-compositie; taak en rechten behouden |
| public/apps/maison.html | Maison · Lifestyle Pass | eigenaar: woning.huishouden | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/mall.html | RTG Mall | eigenaar: winkel.mall | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/marechaussee.html | Brigade RTG Airport (KMar) | eigenaar: luchthaven.grensbewaking | taak | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/mecenaat.html | Mecenaat | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/media.html | RTG Media | eigenaar: media.centrum | collectie | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/medicijnen.html | Medicijnen | eigenaar: gezondheid.medicatie | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/meet.html | RTG Meet | eigenaar: comm.videobellen | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/meldkamer.html | RTG Meldkamer | eigenaar: zorg.meldkamer | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/memo.html | RTG Memo | eigenaar: docs.spraakmemo | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/merken.html | Merken &amp; vestigingen · RTG Kantoor | eigenaar: kantoor.merken | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/metier.html | Métier | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/mijn-gegevens.html | Wat weet RTG van mij | eigenaar: privacy.gegevens | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/mijn-isolatie.html | RTG · Mijn bescherming | eigenaar: account.bescherming | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/mijn-neigingen.html | Mijn neigingen | eigenaar: privacy.voorkeuren | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/mijn-post.html | Post van RTG | eigenaar: instellingen.postvoorkeuren | Niet verklaard | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/mijn-relaties.html | Wie heeft toegang tot mij | eigenaar: privacy.toegang | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/mijn-sessies.html | Waar ben ik aanwezig | eigenaar: account.sessies | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/mijnmall.html | Mijn Mall | eigenaar: winkel.bestellingen | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/move.html | RTG Move | eigenaar: reizen.haalbaarheid | status | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/muziek.html | RTG Sound | eigenaar: media.luisteren | collectie | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/nalatenschap.html | Nalatenschap | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/navigatie.html | RTG Navigatie | eigenaar: navigatie.route | canvas | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/nieuws.html | RTG Nieuws | eigenaar: nieuws.lezen | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/notities.html | RTG Notities &amp; Taken | eigenaar: docs.notities | Niet verklaard | Ja | RTGAdaptief, RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/office.html | RTDocs · RTG WorkOS | eigenaar: docs.office | collectie | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/onderhoud.html | LivingOS · Onderhoud | eigenaar: woning.onderhoud | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/onderneming.html | Mijn onderneming &middot; RTG | eigenaar: werk.onderneming | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/oog.html | RTG Eye | eigenaar: zaak.visie-inspectie | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/ov.html | RTG Vervoer | eigenaar: vervoer.rit | taak | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/ovcontrol.html | RTG Mobility Control Tower | eigenaar: zaak.ovregie | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/ovdienst.html | RTG OV-dienst | eigenaar: zaak.ovdienst | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/overheid.html | De Overheid | eigenaar: overheid.rijk-burger | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/overheidspda.html | Overheids-PDA | eigenaar: overheid.pda | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/ovroutes.html | RTG OV-routes | eigenaar: zaak.ovroutes | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/pakketten.html | RTG Bedrijfspakketten | eigenaar: werk.bedrijfspakket | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/partner-network.html | Partner Network · RTG | eigenaar: zaak.partnernetwerk | Niet verklaard | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/partner-worden.html | Partner worden · RTG | eigenaar: zaak.partnerworden | Niet verklaard | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/passkeys.html | Passkeys | eigenaar: account.passkeys | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/pay.html | RTG Pay | eigenaar: betalen.rtgpay | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/payroll.html | RTG Payroll · het loonkantoor | eigenaar: kantoor.payroll | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/personeel.html | RTG Team Room, uw werkdag en team | eigenaar: zaak.teamroom | Niet verklaard | Nee | RTGEdge, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel | Migreren naar bestaande DS-compositie; taak en rechten behouden |
| public/apps/platformregister.html | Platformregister | eigenaar: kantoor.platformregister | Niet verklaard | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/podium.html | RTG Podium | eigenaar: media.podium | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/project-room.html | Project Room · WorkOS | eigenaar: werk.project | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/pulse.html | Pulse · RTG | eigenaar: sociaal.pulse | Niet verklaard | Ja | RTGAppMenu, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/rechtbank.html | De Rechtspraak (griffie) | eigenaar: overheid.rechtbank | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/redactie-pda.html | Redactie PDA · RTG | schil: zaak.redactie | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/redactie.html | RTG Redactie · Journalistiek | eigenaar: zaak.redactie | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/redactiekantoor.html | RTG Redactie (kantoor) | eigenaar: kantoor.redactie | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/reisboek.html | RTG TravelOS · Reisboek | eigenaar: reizen.reisboek | detail | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/reisbureau.html | RTG Reisbureau | eigenaar: reizen.reisbureau | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeActiestaat, RTGEdgeBlikveld, RTGEdgeBlikveldHoofdactie, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgePreferences, RTGEdgeReisPresentatie, RTGEdgeReisUitvoering, RTGGewicht, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/reisuitnodiging.html | Uw reis staat klaar · RTG | eigenaar: reizen.uitnodiging | detail | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/reizen-veilig.html | RTG Reizen & Veilig | eigenaar: reizen.veilig | collectie | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/reizen.html | TravelOS · RTG Reizen | eigenaar: wereld.travel | cover | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/rendezvous.html | Rendez-vous · RTG Signature | eigenaar: sociaal.ontmoeten | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/residentie.html | De Résidence | eigenaar: sociaal.residentie | canvas | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/rijksloket.html | Rijks-loket (ambtenaar) | eigenaar: overheid.rijksloket | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/rit.html | RTG Aankomst &amp; Chauffeur | tweede-ingang: vervoer.rit | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/routedekking.html | Routedekking | eigenaar: kantoor.routedekking | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/routedossier.html | Routedossier | eigenaar: kantoor.routedossier | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/rtg.html | LivingOS · RTG LIFE | eigenaar: wereld.living | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/rtgcode.html | RTG-code | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/rtgid.html | RTG iD | eigenaar: identiteit.rtgid-diensten | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/rtgkantoor.html | Het RTG Kantoor · de RTG AI | eigenaar: kantoor.ai-besturing | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/rtgone.html | WorkOS · Mijn werkdag | eigenaar: werk.rtgone | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/rtgschool.html | RTG School | eigenaar: leren.school | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/rtmail.html | RTMAIL · RTG | eigenaar: comm.mail | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/salon.html | De Salon \| RTG | eigenaar: sociaal.salon | Niet verklaard | Ja | RTGAdaptief, RTGAppMenu, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/scanner.html | RTG Scanner | eigenaar: docs.scanner | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/scherm.html | RTG · Tweede scherm | eigenaar: horeca.tweedescherm | status | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/schoolpartner.html | RTG School Partner | eigenaar: werk.schoolbeheer | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/service-bel.html | Bellen met RTG | eigenaar: service.bellen | Niet verklaard | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/service.html | RTG Service · de wachtrij | eigenaar: kantoor.servicewachtrij | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/sitemaker.html | Website-maker · RTG | eigenaar: werk.website-maker | canvas | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/sociaal-prive.html | Privé · RTG Social | eigenaar: sociaal.prive-ruimtes | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/sociaal.html | RTG Sociaal | eigenaar: sociaal.leven | Niet verklaard | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/spelen.html | Spelen | eigenaar: spelen.bordspel | Niet verklaard | Nee | RTGEdge, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel | Migreren naar bestaande DS-compositie; taak en rechten behouden |
| public/apps/spelscherm.html | RTG Game Night | eigenaar: spelen.projectiescherm | canvas | Ja | RTGEdgePreferences | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/sport.html | RTG Sport | eigenaar: sport.wedstrijd | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/sportclub.html | FC RTG · Clubkantoor | eigenaar: werk.sportclubbeheer | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/stad.html | Mijn Stad | eigenaar: reizen.stad | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/stadsdoos.html | RTG Stadsdoos veld-app | eigenaar: kantoor.stadsdoos | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/studio-pda.html | RTG Studio PDA | eigenaar: media.studio-pda | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/table.html | Table · Lifestyle Pass | eigenaar: leven.tafel-gelegenheid | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdgeActiestaat, RTGEdgeBlikveld, RTGEdgeBlikveldHoofdactie, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/techniek.html | RTG · Technische status | eigenaar: kantoor.techniekstatus | status | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/theater.html | RTG Theater | eigenaar: media.theater | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/thuis.html | RTG Thuis | eigenaar: verblijf.logeren-bij-leden | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/thuisrust.html | Thuisrust | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/thuiswacht.html | Thuiswacht | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/tijdlijn.html | Tijdlijn | eigenaar: sociaal.tijdlijn | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/toestemming.html | Toestemming | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/training.html | Training | eigenaar: gezondheid.training | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeActiestaat, RTGEdgeBlikveld, RTGEdgeBlikveldHoofdactie, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/uitgaan.html | RTG Uitgaan | eigenaar: leven.uitgaan | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/vandaag.html | Vandaag | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/veilig.html | RTG Veilig | eigenaar: veilig.noodcontacten | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/verificatie.html | Laten zien wie u bent | eigenaar: identiteit.verificatie | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/vertaler.html | RTG Vertaler | eigenaar: taal.vertalen | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/vertegenwoordiging.html | Het team om mij heen | eigenaar: mandaat.beheer | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/vitaal.html | Vitaal | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/vluchten.html | RTG Vluchten | eigenaar: reizen.vluchten | collectie | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/voeding.html | Voeding | eigenaar: gezondheid.voeding | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/voertuig.html | RTG Voertuig | eigenaar: vervoer.voertuig | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/vonk.html | RTG Vonk · geverifieerde introducties | eigenaar: daten.vonk | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/wallet.html | Wallet | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/wbw.html | Wie betaalt wat | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |
| public/apps/websitestudio.html | Website-studio · RTG Atelier | eigenaar: site.bouwen | canvas | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/wereld.html | RTG | eigenaar: sociaal.alles | collectie | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/werk.html | RTG Werk OS | eigenaar: werk.organisatie | taak | Ja | RTGEdge, RTGEdge2, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/werkplek.html | RTG Enterprise Campus | eigenaar: werk.werkplek | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/werkruimte.html | RTG Workspace | eigenaar: werk.werkruimte | Niet verklaard | Nee | RTGEdge, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeSmartMenu, RTGEdgeWorlds, RTGMetgezel | Migreren naar bestaande DS-compositie; taak en rechten behouden |
| public/apps/wonen.html | LivingOS · Mijn thuis | eigenaar: woning.overzicht | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/woningdossier.html | LivingOS · Woningdossier | eigenaar: woning.dossier | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/zaakkosten.html | RTG Kostprijs: wat uw zaak ons kost | eigenaar: kosten.zaak | Niet verklaard | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/zaakpay.html | RTG Pay · de zaak | eigenaar: zaak.pay | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/zaakweb.html | Mijn RTG-website · Zaak | eigenaar: site.mijnwebsite | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/zaal.html | De Zaal &middot; wat leden gemaakt hebben | eigenaar: media.zaal | collectie | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/zakelijk.html | RTG Zakelijk vervoer | eigenaar: vervoer.zakelijkbeleid | collectie | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/zorgbalie.html | De Zorgbalie zit nu in de personeels-app | alias:  | status | Ja | Geen directe vermelding | Alias behouden; bestemming/context toetsen |

### Foundation

| Bestand | Titel | Eigenaar / capability | Type | DS | Edge-signalen | Aanpak |
|---|---|---|---|---|---|---|
| public/apps/foundation/agenda.html | FoundationOS · Schooldag | schil: agenda.afspraken | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/arena.html | RTFoundation · De Arena | eigenaar: rtf.arena | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/babyboek.html | RTFoundation · Fotoboekje | eigenaar: rtf.fotoboekje | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/beheer.html | RTFoundation · Gezin beheren | eigenaar: gezin.beheer | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/beroepen.html | RTFoundation · Beroepen-Bibliotheek | eigenaar: rtf.beroepenbieb | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/foundation/bieb.html | RTFoundation · App-Bibliotheek | eigenaar: rtf.appbieb | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/foundation/bord.html | RTFoundation · Bord | eigenaar: rtf.bord | canvas | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/budget.html | RTFoundation · Maandbegroting | eigenaar: rtf.maandbegroting | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/buurtruil.html | Buurtruil · RTFoundation | eigenaar: gemeenschap.buurtruil | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/campus.html | RTF Campus · leren, maken en spelen | eigenaar: leren.overzicht | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/club.html | Clubportaal · RTFoundation | eigenaar: rtf.club | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/clubswerk.html | Clubs & steden · RTF | eigenaar: kantoor.clubbeheer | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/contact.html | RTFoundation · Contact | eigenaar: rtf.contact | gesprek | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/cv.html | RTFoundation · CV-maker | eigenaar: werk.cvmaker | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/dromen.html | RTFoundation · Onze dromen | eigenaar: rtf.dromen | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/geld-later.html | Geld &amp; Later · FoundationOS | eigenaar: rtf.geld-later | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/geld.html | RTFoundation · Geldmaatje | eigenaar: geld.sparen | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/geloofbieb.html | RTFoundation · Geloof &amp; Wijsheid-Bibliotheek | eigenaar: rtf.geloofbieb | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/foundation/geven.html | Geven aan de RTFoundation | eigenaar: geven.doneren | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/gevoel.html | RTFoundation · Hoe voel je je? | eigenaar: rtf.gevoel | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/foundation/gezondheid-welzijn.html | Gezondheid &amp; Welzijn · FoundationOS | eigenaar: rtf.gezondheid-welzijn | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/gezondheid.html | RTFoundation · Gezondheidsmaatje | eigenaar: rtf.gezondheidsmaatje | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/hulpwijzer.html | RTFoundation · Hulpwijzer | eigenaar: rtf.hulpwijzer | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/index.html | RTFoundation · jouw toekomst op wereldniveau | eigenaar: rtf.start | collectie | Ja | RTGAdaptief, RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/kantoor.html | RTF-kantoor | eigenaar: kantoor.rtfbeheer | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/keuken.html | RTFoundation · Gezinskeuken | eigenaar: rtf.gezinskeuken | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/klas.html | RTFoundation · Klas-PDA | eigenaar: rtf.klas | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/kleuren.html | RTFoundation · Kleuren en vormen | eigenaar: rtf.kleuren | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/klimaatfonds.html | Klimaatfonds · RTFoundation | eigenaar: gemeenschap.klimaatfonds | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/klusjes.html | RTFoundation · Klusjes en sterren | eigenaar: rtf.klusjes | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/kompas.html | RTFoundation · Kompas | eigenaar: rtf.kompas | gesprek | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/foundation/kwestiekantoor.html | Kwesties behandelen · RTF-kantoor | eigenaar: kantoor.democratie | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/kwesties.html | Wat speelt er · RTFoundation | eigenaar: democratie.kwestie | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/leerpaspoort.html | Mijn leerpaspoort · RTF Campus | schil: leren.school | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/leren.html | Leren &amp; Groei · FoundationOS | eigenaar: rtf.leren-groei | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/liedjes.html | RTFoundation · Liedjes en versjes | eigenaar: rtf.liedjes | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/magazine.html | RTFoundation &middot; Magazine | eigenaar: media.magazine | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/mail.html | FoundationOS · Bericht | eigenaar: rtf.bericht | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/markt.html | RTFoundation · Koopje | eigenaar: winkel.tweedehands | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/mediawijs.html | RTFoundation · Online wijs | eigenaar: rtf.mediawijs | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/meedoen-ontdekken.html | Meedoen &amp; Ontdekken · FoundationOS | eigenaar: rtf.meedoen | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/memorie.html | RTFoundation · Memorie | eigenaar: rtf.memorie | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/mijnbanden.html | RTFoundation · Wie mag iets van mij zien | eigenaar: rtf.wie-mag-zien | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/ochtend.html | RTFoundation · Ochtendritme | eigenaar: leven.ochtendritme | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/onveilig.html | Wegwijzer | eigenaar: rtf.onveilig | Niet verklaard | Ja | RTGAdaptief, RTGEdgePreferences, RTGGewicht, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/oppasinfo.html | RTFoundation · Belangrijke info | eigenaar: gezin.oppasinfo | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/opvoeden.html | RTFoundation · Opvoedhulp | eigenaar: gezin.opvoedhulp | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/os-bestuur.html | Governance · RTFoundation | eigenaar: kantoor.governance | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/os-deelnemer.html | Mijn hulpvraag · RTFoundation | eigenaar: hulp.aanvraagstatus | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/os-donateur.html | Mijn giften · RTFoundation | eigenaar: gift.overzicht | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/os-portaal.html | Portaal · RTFoundation | eigenaar: portaal.toegang | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/os-publiek.html | FoundationOS · RTFoundation in jouw buurt | eigenaar: wereld.foundation | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/os-veld.html | Mijn lijst · RTFoundation | eigenaar: werk.veldwerk | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/os-vrijwilliger.html | Mijn vrijwilligerswerk · RTFoundation | eigenaar: werk.vrijwilligerswerk | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/os.html | Foundation OS · RTFoundation | eigenaar: kantoor.hub | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/overhoren.html | RTFoundation · Overhoren | eigenaar: rtf.overhoren | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/partner.html | Stadsraad · RTFoundation | eigenaar: bestuur.stadsraad | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/pesten.html | RTFoundation · Sterker dan pesten | eigenaar: hulp.pesten | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/presenteren.html | RTFoundation · Spreekbeurt en presentatie | eigenaar: leren.presenteren | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/privacy.html | RTFoundation · Privacy en veiligheid | eigenaar: rtf.privacy-uitleg | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/projecten.html | RTFoundation · Samen aan een project | eigenaar: leren.project | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/rechten.html | RTFoundation · Wat mag ik op welke leeftijd | eigenaar: info.rechten | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/registreren.html | Registreren bij FOUNDATION | eigenaar: account.registratie | taak | Ja | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/reis.html | RTFoundation · Op reis | eigenaar: reizen.aanvraag | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/rust.html | RTFoundation · Even rust | eigenaar: gezondheid.rust | taak | Ja | RTGAdaptief, RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/samen-thuis.html | Samen Thuis · FoundationOS | eigenaar: rtf.samen-thuis | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/school.html | School · RTFoundation | eigenaar: rtf.school | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/schoolbieb.html | RTFoundation · School-Bibliotheek | eigenaar: rtf.schoolbieb | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | Open consolidatieoordeel eerst behandelen |
| public/apps/foundation/schrift.html | RTFoundation · Schrift | eigenaar: leren.livesles | canvas | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/schrijven.html | RTFoundation · Schrijven | eigenaar: leren.schrijven | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/societeit.html | RTFoundation · De Societeit | eigenaar: rtf.societeit | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/speelhal.html | RTFoundation · De Speelhal | eigenaar: spel.speelhal | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/speeltuin.html | RTFoundation · De Speeltuin | eigenaar: spel.speeltuin | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/steun.html | RTFoundation · Steun voor jou | eigenaar: gezondheid.steun | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/studie.html | RTFoundation · Verder leren | eigenaar: leren.volwassenenonderwijs | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/tellen.html | RTFoundation · Tellen tot tien | eigenaar: spel.tellen | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/toetsen.html | RTFoundation · Toetsplanner | eigenaar: leren.toetsplanner | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/veilig-vertrouwd.html | Veilig &amp; Vertrouwd · FoundationOS | eigenaar: rtf.veilig-vertrouwd | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/veilig.html | RTFoundation · Veilig thuis | eigenaar: rtf.veilig-thuis | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/verhaaltje.html | RTFoundation · Voorleesverhaaltjes | eigenaar: media.verhalen | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/verjaardagen.html | RTFoundation · Verjaardagen &amp; wensen | eigenaar: gezin.verjaardagen | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/vrienden.html | RTFoundation · Contacten | eigenaar: rtf.contacten | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/wegwijzer.html | Wegwijzer | eigenaar: hulp.wegwijzer | Niet verklaard | Ja | RTGEdgePreferences, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/werk.html | RTFoundation · Werk en vacatures | eigenaar: werk.vacatures | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/winkel.html | De winkel van de RTFoundation | eigenaar: rtf.winkel | collectie | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/zakgeld.html | RTFoundation · Zakgeld | eigenaar: geld.zakgeld | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/apps/foundation/zorg.html | Hulp &amp; Zorg · FoundationOS | eigenaar: rtf.hulp-zorg | taak | Ja | RTGEdge, RTGEdgeBrand, RTGEdgeGast, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePreferences, RTGEdgeWorlds, RTGMetgezel, RTGSprong | DS verfijnen; functionele en visuele acceptatie uitvoeren |

### Geïsoleerde apppakketten

| Bestand | Titel | Eigenaar / capability | Type | DS | Edge-signalen | Aanpak |
|---|---|---|---|---|---|---|
| storeapps/rekenmachine/index.html | Rekenmachine | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Pakket en sandbox behouden; eigen versie, machtigingen en taakacceptatie via de App Store toetsen |
| storeapps/sneek/index.html | Sneek | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Pakket en sandbox behouden; eigen versie, machtigingen en taakacceptatie via de App Store toetsen |
| storeapps/sudoku/index.html | Sudoku | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Pakket en sandbox behouden; eigen versie, machtigingen en taakacceptatie via de App Store toetsen |
| storeapps/tetris/index.html | Tetris | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Pakket en sandbox behouden; eigen versie, machtigingen en taakacceptatie via de App Store toetsen |

### Historische foutopnamen

| Bestand | Titel | Eigenaar / capability | Type | DS | Edge-signalen | Aanpak |
|---|---|---|---|---|---|---|
| artifacts/praktijk/fout-1440.html | RTG Werk OS | Niet geregistreerd | Niet verklaard | Nee | RTGAdaptief, RTGAppMenu, RTGEdge, RTGEdge2, RTGEdge2Context, RTGEdge2Reveal, RTGEdgeActiestaat, RTGEdgeAppBar, RTGEdgeBlikveld, RTGEdgeBlikveldHoofdactie, RTGEdgeBrand, RTGEdgeCommand, RTGEdgeConcepthost, RTGEdgeConceptwerk, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePages, RTGEdgePreferences, RTGEdgeRahulzicht, RTGEdgeSmartMenu, RTGEdgeTaakbeeld, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | Als historische waarneming behouden; niet als actuele interface of geslaagde proef tellen |
| artifacts/praktijk/fout-390.html | RTG Werk OS | Niet geregistreerd | Niet verklaard | Nee | RTGAdaptief, RTGAppMenu, RTGEdge, RTGEdge2, RTGEdge2Context, RTGEdge2Reveal, RTGEdgeActiestaat, RTGEdgeAppBar, RTGEdgeBlikveld, RTGEdgeBlikveldHoofdactie, RTGEdgeBrand, RTGEdgeCommand, RTGEdgeConcepthost, RTGEdgeConceptwerk, RTGEdgeIcons, RTGEdgeLibrary, RTGEdgePages, RTGEdgePreferences, RTGEdgeRahulzicht, RTGEdgeSmartMenu, RTGEdgeTaakbeeld, RTGEdgeWorlds, RTGGewicht, RTGMetgezel, RTGSprong | Als historische waarneming behouden; niet als actuele interface of geslaagde proef tellen |

### Ontwerpbronnen

| Bestand | Titel | Eigenaar / capability | Type | DS | Edge-signalen | Aanpak |
|---|---|---|---|---|---|---|
| .ontwerp/foundationos/Main.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| .ontwerp/foundationos/Telefoon.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/Feed.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/Kringen.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/Main.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/Speler.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/ZorgAgenda.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/ZorgHome.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/Zorgmoment.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/delen/Feed.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/delen/Kringen.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/delen/Main.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/delen/Speler.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/delen/ZorgAgenda.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/delen/ZorgHome.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/apps-canvas/delen/Zorgmoment.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/Context.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/Greep.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/Grens.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/Main.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/Slepen.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/Zoom.dc.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/delen/Context.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/delen/Greep.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/delen/Grens.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/delen/Main.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/delen/Slepen.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |
| ontwerp/werkruimte-canvas/delen/Zoom.part.html | - | Niet geregistreerd | Niet verklaard | Nee | Geen directe vermelding | Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren |

### Overig publiek

| Bestand | Titel | Eigenaar / capability | Type | DS | Edge-signalen | Aanpak |
|---|---|---|---|---|---|---|
| public/ds/atelier.html | RTG TravelOS · Reisregie | eigenaar: ontwerp.reisreview | Niet verklaard | Nee | Geen directe vermelding | Migreren naar bestaande DS-compositie; taak en rechten behouden |
| public/ds/edge-voorbeeld.html | Uw programma · Parijs (voorbeeld) | eigenaar: ontwerp.edgevoorbeeld | detail | Nee | RTGEdgeBrand, RTGEdgeGast, RTGEdgePreferences, RTGSprong | Migreren naar bestaande DS-compositie; taak en rechten behouden |
| public/ds/sjablonen/lab-dossier.html | Onderzoeksdossier | eigenaar: onderzoek.dossier-afdruk | Niet verklaard | Nee | Geen directe vermelding | Migreren naar bestaande DS-compositie; taak en rechten behouden |
| public/ds/voorbeeld.html | RTG Design System: voorbeeld | eigenaar: ontwerp.voorbeeld | Niet verklaard | Nee | Geen directe vermelding | Migreren naar bestaande DS-compositie; taak en rechten behouden |

### Publieke site

| Bestand | Titel | Eigenaar / capability | Type | DS | Edge-signalen | Aanpak |
|---|---|---|---|---|---|---|
| explore/index.html | Explore RTG \| De actuele productkaart | Niet geregistreerd | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| index.html | Rahul Travel Group \| Sociaal technologiebedrijf rondom mensen | Niet geregistreerd | cover | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/404.html | Pagina niet gevonden, Rahul Travel Group | eigenaar: site.404 | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/passen/business-lite.html | RTG Business Lite \| Rahul Travel Group | eigenaar: site.passen.business-lite | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/passen/business-pass.html | RTG Business Pass \| Rahul Travel Group | eigenaar: site.passen.business-pass | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/passen/community.html | RTG Community \| Rahul Travel Group | eigenaar: site.passen.community | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/passen/lifestyle-pass.html | RTG Lifestyle Pass \| Rahul Travel Group | eigenaar: site.passen.lifestyle-pass | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/passen/rtg-pass.html | RTG Pass \| Rahul Travel Group | eigenaar: site.passen.rtg-pass | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/techniek/techniek.html | Techniek \| Rahul Travel Group | eigenaar: site.techniek | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/werelden/foundationos.html | FoundationOS \| Rahul Travel Group | eigenaar: site.werelden.foundationos | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGEdgeTaakbeeld, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/werelden/livingos.html | LivingOS \| Rahul Travel Group | eigenaar: site.werelden.livingos | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGEdgeTaakbeeld, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/werelden/travelos.html | TravelOS \| Rahul Travel Group | eigenaar: site.werelden.travelos | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |
| public/site/werelden/workos.html | WorkOS \| Rahul Travel Group | eigenaar: site.werelden.workos | Niet verklaard | Ja | RTGAdaptief, RTGEdge, RTGEdge2, RTGEdgeBlikveld, RTGEdgeBrand, RTGEdgeIcons, RTGEdgeTaakbeeld, RTGMetgezel | DS verfijnen; functionele en visuele acceptatie uitvoeren |

## Centrale componenten

- edge-command
- edge-scherm
- kop
- knop
- icoon
- kaart
- tafel
- aandacht
- persoonlijk
- training
- veld
- lijst
- chip
- dialoog
- edge
- melding
- toestel
- paneel
- overgang
- meter
- lezer
- canvaslaag
- handelingen
- rooster
- sectie
- vel
- beeldsnede
- beleving
- brand-lockup
- magazine
- publiek-detail
- accountdeur
- rahul
- samen
- handenvrij
- conceptwerk
- uitvoer
- gebaar
- ios
- appmenu
- wereldwerkruimte
- wereldwerkruimte-widgets
- wereldwerkruimte-beelden
- randen
- browser
- webblok
- instellingen
- basis
- sprong
- taalkeuze
- overdracht
- sneltoets
- cookie
- volscherm
- poortgesprek
- plek
- magnaatproef
- werkdocument
- partner
- leverancier-overlays
- werkos
- library
- horeca
- horeca-werkvloer
- dagkamer
- daginhoud
- dagkalender
- foundation
- foundation-coach
- wereldnavigatie
- verbinding
- deelmenu
- focus
- inlogkleur
- ondertitelband
- scanknop
- spraak
- borden
- teamcall
- kostenbeeld
- collegachat
- zaakcommand
- ondernemerpoort
- split
- rahul-mond
- rahulpoort
- uitstap
- geld
- presentatierol
- uiteten
- one
- reisregie
- communicatie
- postvak
- winkel
- loonstrook
- passkeys
- bescherming
- scanner
- leerhuis
- galerij
- meet
- handel
- foundation-leren
- foundation-gezin
- foundation-zorg
- foundation-dag
- foundation-route
- foundation-loopbaan
- foundation-wensen
- foundation-contacten
- foundation-lezen
- foundation-spelen
- foundation-huishouden
- foundation-ontspanning
- foundation-buurt
- foundation-bestuur
- foundation-persoonsportalen
- foundation-informatie
- foundation-gezinboek
- foundation-bijdragen
- foundation-leswerk
- foundation-registreren
- foundation-publiek
- school
- vertrouwen
- gezelschap
- labwerk
- veiligwerk
- kantoorwerk
- redactiewerk
- persoonlijk-inzicht
- hulpruimte
- zakelijk-schermen
- leefruimte
- registerruimte
- uitgeefruimte
- kringbeheer
- horeca-service
- bedrijfspakketten
- buitendienst
- commandkantoor
- zaakpay
- zaakwebsite
- naamkantoor
- spelscherm
- zaal
- avond
- krant
- sport
- dienst
- verkenning
- loket
- bedrijfsborden
- identiteitsregie
- thuisbediening
- festival
- gemeente
- rechtbank
- burgerrecht
- overheidspda
- belastingkantoor
- overheidswerk
- overheid
- service
- kosten
- boardroom
- magnaatwerk
- foundation-organisatie
- foundation-kansen
- foundation-uitvoering
- foundation-spelwereld
- foundation-vrienden
- foundation-school
- werktools
- webstudio
- appcel
- organisatie
- life
- loonkantoor
- genootschap
- mediazaal
- mediabescherming
- eetgast
- opname
- rencontre
- kassa
- schoolpartner
- liedjes
- werktafel
- backoffice
- pay
- thuis
- living-home
- work-home
- settings
- private-office
- foundation-home
- office-editor
- office-workflow
- office-docs
- wereld-feed
- studio
- sound
- mediastudio
- sociaal
- salon

## Bewijsstand en vervolg

Geen scherm is in deze inventaris opnieuw visueel of interactief geaccepteerd. De historische APPWERKT-stand is {"stempel":{"op":"2026-12-11T02:48:53.918Z","commit":"2fc8e4b39","boomVuil":false,"boomAnders":0,"instrument":"scripts/appwerkt.js","node":"v26.14.0"},"telling":{"NIET_GETEST":114}}. Experience meldt "NOT_TESTED". Deze verschillende meetlatten mogen niet als één kwaliteitsscore worden gepresenteerd.

Voor uitvoering: eerst open eigenaarschap en consolidatiegevallen beoordelen; dan gedeelde DS/Edge-referenties; vervolgens alle schermrijen per familie migreren. Per rij: rol/tenant, taaklus, Edge-pariteit, mobiel/desktop, lege/laad/fout/offline/verlopen/hersteltoestand, toegankelijkheid en prestaties bewijzen. Historische URL’s blijven behouden of krijgen een getoetste doorverwijzing. Schermen met zorg, minderjarigen, identiteit en geld behouden hun domeingrenzen.

## Reproduceren

`node scripts/premium-inventaris.js --schrijf`

De generator leest de huidige checkout en start uitsluitend de bestaande geïsoleerde routekaart. Uitvoer: dit rapport en `rtg-premium-inventaris.json`. SHA-256 van het bronmanifest: `98005ee2652d7098db619207f167006665f21aba95e3e0c0ed21de6bacc9e9a5`. Genegeerde build-, runtime- en geheime bestanden zijn geen broninventaris; de inventaris meldt daarover geen volledigheid.
