# RTG — kwalificatie van toestanden, rollen en Edge

## Kandidaat en oordeel

Lokale kandidaat: `464318c5daad5e08ae8a5a30efe5ac8ab00747d8`, vastgelegd op
8 december 2026 met toestemming van de eigenaar. Niet gepusht of gepubliceerd.
De eerste Edge-reparatiekandidaat is `263790270`; daarop is de volledige
316-schermmeting opnieuw uitgevoerd. Vervolgcorrecties en hun gerichte hertests
staan hieronder; eerdere resultaten worden niet stilzwijgend aan nieuwe code
toegeschreven.
De vervolgcorrecties staan in lokale commit `ab60cdf84`. Daarna zijn alleen
de afgeleide documentatie en dit verslag bijgewerkt.

**Nog niet 100% gekwalificeerd.** Dit document rapporteert de werkelijk
uitgevoerde proeven en de ontbrekende dekking. Een groene test van een
bewijsinstrument is geen groen bewijs van alle producten die dat instrument
kan beoordelen. De bestaande releasepoorten en normen zijn niet aangepast.

## Volledige afleiding van het bestaande contract

De bestaande Experience-lezers zijn op de actuele kandidaat uitgevoerd; de
contractvalidatie geeft geen fouten. De afgeleide matrix staat lokaal in
`artifacts/experience/premium-qualification/matrix.json`; de generator ernaast
hergebruikt de bestaande contractsamensteller en requirementfuncties.

| Doorsnede | Omvang | Betekenis |
|---|---:|---|
| Logische app-ingangen | 114 | MAPPEN, geen aparte telling van fysieke pagina's |
| Appschermbronnen | 316 | inclusief doorverwijzingen |
| Onderwerpen met verklaarde signature | 430 | app-ingangen en schermen overlappen |
| Toepasselijke dimensies | 3.360 | acht ervaringsdimensies, met gemotiveerde uitzonderingen |
| Afgeleide eisen | 105.458 | geen telling van unieke gebruikersfuncties |
| Bestemmingsconfiguraties | 42.132 | toestand × apparaat × netwerk, inclusief signature-uitbreidingen |
| Verklaarde interacties | 8.498 | inclusief overlap tussen app- en schermsignatures |

Basistoestanden: laden, leeg, normaal, niet beschikbaar, gewijzigd, offline,
onzeker en fout. Apparaten: kleine en grote telefoon, tablet en desktop.
Netwerken: offline, beperkt en normaal. Extra toestanden uit signatures zijn
niet verwijderd. De zes persona's van de app-ingangen zijn lid, lifestyle,
personeel, kantoor, gezin en zaak; dit is **niet** de volledige autorisatiematrix
van alle bedrijfsrollen, leeftijden, delegaties en tenants.

De matrixgenerator voert zelf niets uit. Zijn `NOT_TESTED` is geen bewering dat
andere tests falen, en zijn complete lijst is geen uitvoeringsbewijs.

## Uitgevoerde en lopende proeven

| Proef | Stand | Exacte grens |
|---|---|---|
| Experience-contractcontrole | Geslaagd | zes journeys, 296 nodes met route; niet de volledige 316-schermkwalificatie |
| Gerichte Edge-, account-, tenant- en matrixproeven | 117 geslaagd, 0 fouten, 0 skips | 14 testbestanden; inclusief echte browserproeven en unit/contracttests |
| Edge-inventaris in echte browser | Niet geslaagd: vijf regressies tegenover opgeslagen basislijn | alle 316 apppagina's, één lidpersona, 390×844, beginsituatie; klikt geen acties |
| Rolronde | 2.044 leden-endpoints bewezen; 0 gaten binnen deze proef | 5.197 geselecteerde API-methoderoutes; eigen wegwerpserver; geen volledige horizontale object/tenantmatrix |
| Aanvullende rolproef met plausibele invoer | Afgerond: 4.543 routes, 9.430 pogingen | 0 gevonden roltoegangen of datalekken; vijf routes onbeslist |
| Volledige bestaande Experience-proeven | Afgebroken tijdens toegankelijkheidsronde | 20 voorafgaande deelproeven met samen 536 tests geslaagd; geen volledig eindbewijs |
| APPWERKT-brede browserronde | Afgebroken | geen volledige uitslag; niet als geslaagd geteld |
| Hoofdactie-herstel: browsercomponenten en leespad | 19 tests geslaagd, 0 skips | echte browser-DOM met expliciete fixtures; geen autorisatiebewijs |
| Hoofdactie-herstel: volledige pagina's | vijf van vijf opnieuw gemeten met hoofdactie | echte ledensessie, beginsituatie; alle vijf zonder gemeld blikveldgebrek |
| Bestaande Edge-integratie na herstel | 14 tests geslaagd, 0 skips | actieve bladen, leespad, gewichtlaag, één balk, leveranciersbediening |
| Volledige Edge-ratel na herstel | Geslaagd op `263790270` | 316 bezocht, 286 met blikveld, 29 redirects, één zonder blikveld, nul laadfouten; acht bestaande meervoudige hoofdacties blijven |
| Vervolgcorrecties: gerichte hertests | 33 geslaagd, 0 skips | browsercomponenten, Reisboek-voorzijde, Edge-appmenu, continuïteit en Rahul |
| Reisboek na modulesplitsing | 6 geslaagd, 0 skips | echte server: toegangspoort, reis vastleggen, document toevoegen, drie extra viewport/taalcombinaties |
| Aanvullende contractcontroles | 23 geslaagd, 0 skips | inventaris, shell-laadketen en Edge-leespad; overlap met eerdere controles |
| Huisregelcontrole na correcties | Geslaagd, exit 0 | statische huisregels en afgeleide documenten; geen product- of vrijgavebewijs |

Testlogs staan in `artifacts/experience/premium-qualification/`. De eerste
sandboxpogingen met lokale serverstarts zijn apart als omgevingsfout herkend;
na toestemming zijn de betrokken proeven opnieuw buiten die beperking gestart.
Geen sandboxfout is stilzwijgend als productdefect of geslaagde proef geteld.

De Experience- en APPWERKT-rondes zijn gecontroleerd gestopt toen parallelle
testprocessen de gedeelde machine zwaar belastten. De toegankelijkheidsronde
liet daarbij een navigatietime-out zien. Dat is geen bewezen productdefect en
geen geslaagde scan. De logs blijven bewaard. De rolproef was vóór het stoppen
al afgerond. Tests op kandidaat `464318c5d` gelden niet automatisch als bewijs
voor de hierna gewijzigde productcode.

### Edge: concrete blokkerende bevinding

Alle 316 apppagina's zijn bezocht; zes afwijkende gevallen zijn vervolgens
afzonderlijk herhaald. Op 286 pagina's werd een blikveld gevonden. Een ontbrekend
blikveld is niet zonder meer een productdefect: een doorverwijzing of andere
rol kan een andere ingang hebben. De gemeten hoofdactie ging bij vijf pagina's
van `ja` naar `nee` tegenover de bestaande basislijn:

- `/apps/living-world.html`
- `/apps/luchthaven.html`
- `/apps/marechaussee.html`
- `/apps/reisboek.html`
- `/apps/reizen.html`

Dit bewijst een meetbare afwijking, niet dat de actie uit de HTML verdwenen is
of dat de recente Edge-wijziging de oorzaak is. Die causaliteit is nog niet
vastgesteld. De ratel is niet versoepeld en `EDGEDEKKING.json` is door de meter
terecht niet overschreven. Het volledige log staat in `edge.log`.

Broncontrole: `public/shared/edge/blikveld-hoofdactie.js` leest uitsluitend
`data-hoofdactie` of `data-rtg-edge-primary`. In de vijf onderzochte pagina's en
bijbehorende direct benoemde appbestanden is die markering niet aangetroffen;
`data-ds-actie` alleen benoemt geen hoofdactie voor deze lezer. De opgeslagen
basislijn van 18 oktober 2026 vermeldt voor Living World, Luchthaven en
Marechaussee `scherm:data-hoofdactie`, en voor Reisboek/Reizen `edge-padtabel`.
Een herstel moet de juiste hoofdactie bij de taak en actuele rol aanwijzen;
alle willekeurige knoppen als hoofdactie markeren zou geen geldige reparatie zijn.

### Herstel na toestemming van de eigenaar

De vijf bronnen wijzen hun eigen hoofdactie weer aan; geen padtabel of nieuw
actieregister is toegevoegd. Op Reisboek is voor een gewoon lid de hoofdactie
het lezen van de toegangsregels, niet boeken of zichzelf toegang verlenen.
Na laden van de gids blijft die aanwijzing behouden. Living World volgt zijn
bestaande primaire actie en het geopende bevestigingsformulier. TravelOS laat
de coveractie los zodra een tab gekozen is; de taxitaak wijst zijn eigen
formulierknop aan. Een collectie krijgt niet willekeurig een hoofdactie.

De gedeelde lezer sluit op DS-schermen verborgen/inert gemaakte secties,
gesloten dialogen, uitgeschakelde knoppen en de achtergrond van een modaal
venster uit. De bestaande legacy-verhuizing naar een gesloten Edge-blad blijft
ondersteund. Dit is UI-presentatie: serverautorisatie is niet gewijzigd.

`test/premium-hoofdactie.e2e.js` toetst vijf browsercomponent-scenario's met
expliciete fixtures. Samen met `test/edgeblikveld.test.js`: 19 geslaagd,
0 fouten, 0 overgeslagen. De echte deelmeting staat in `edge-herstel.json`:
vijf pagina's HTTP 200, vijf hoofdacties van het scherm zelf, geen
blikveldgebreken. Vervolgens is de volledige 316-schermratel op `263790270`
geslaagd, zonder `--aanvaard`. De meter heeft `EDGEDEKKING.json` bijgewerkt.
Dit bewijst geen foutloosheid: comm, home, magnaat, mall, mijn-post, passkeys,
podium en rtmail dragen nog `hoofdactie-meervoudig`. De meting blijft bovendien
beperkt tot beginsituatie, lidpersona en telefoonformaat.

De brede huisregelcontrole buiten de sandbox vond zes resterende meldingen:
de modulegroottes van Reisboek-momenten en Edge-modi, brede streeptekens in het
inventarisscript en drie verouderde afgeleide documenten (architectuur,
bewijsindex en functies). Vervolgcorrecties: de documentprojectie is zonder
inhoudelijke wijziging naar `reisboek-documenten.js` verplaatst en vóór de
renderer geladen; de Edge-module heeft een kortere inleidende toelichting;
de vier streeptekens zijn vervangen. Beide modules passen weer binnen 10 KiB.
Ook herstel van de taxitab zonder URL-hash is expliciet getest: de coveractie
mag dan niet tegelijk hoofdactie blijven. De 33 gerichte hertests zijn groen.
De drie afgeleide documenten zijn met hun bestaande generators bijgewerkt.
De laatste `node scripts/check.js` eindigde met `Alles in orde` (log:
`check-eind.log`). Daarbij meldt de controle nog steeds 912 vervallen
APPWERKT-bewijzen bij alle 114 app-rijen. Dat is een expliciete open
releasekwestie, geen bewijs dat deze apps nu allemaal werken of allemaal stuk
zijn. De volledige APPWERKT-hermeting is nog vereist.

## Eerstvolgende kwalificatiewerkvoorraad

1. De acht meervoudige hoofdacties per daadwerkelijke schermtoestand onderzoeken
   en corrigeren; een groen gebleven ratel is geen afwezigheid van gebreken.
2. De vijf onbesliste rolgevallen opnieuw uitvoeren met levende
   sessiecontroles, plus de buiten bereik gebleven rollen/objectgrenzen.
3. APPWERKT en de volledige Experience/toegankelijkheidsronde op de definitieve
   kandidaat afronden met begrensde gelijktijdigheid; geen oude logs promoveren.
4. Ontbrekende dynamische interacties, netwerktoestanden en Edge-pariteit aan
   werkelijk uitgevoerd bewijs koppelen. Menselijke taakbeoordeling en
   providergebonden proeven blijven aparte vereisten.

### Rollen: begrensd groen, geen algemene veiligheidsclaim

`ROLRONDE.json` is opnieuw gegenereerd op de kandidaat. Er zijn 2.044
leden-endpoints met bewezen verticale rolscheiding; de proef meldt geen gaten
en geen onbekende uitkomsten binnen die bewezen verzameling. Daarnaast noemt
de uitvoer 182 routes zonder expliciete anonieme weigering en 2.965 routes
buiten de bewezen ledenverzameling. Die aantallen worden niet bij groen geteld.

Veertien expliciete ledenroutes vallen buiten de generieke fixture: vier
Arrival-passroutes, drie kredietroutes, partijkoppeling, twee Leerhuisroutes,
twee muntbetalingsroutes, ondertiteling en het eigen domein. Extra tokens,
featureconfiguratie of een provider/model zijn daar vereist. De aanvullende
rolproef met plausibele invoer is afgerond. Hij vond geen verkeerde rol binnen,
geen gegevens in weigeringen en geen blijvende wijzigingen na afloop. Van 4.637
routes met rol werden 4.543 gekruist; 94 waren niet te kruisen. Vijf routes
bleven onbeslist doordat een verzoek of eigen-sessiecontrole status 0 opleverde:
PATCH en PUT `/api/scim/v2/Users/:id`, POST `/api/supplier/gebouwplus/lead`,
POST `/api/supplier/gemeente/bekendmakingen` en POST
`/api/supplier/horeca/haccp/batch`. Hun 401-antwoorden alleen zijn onvoldoende
om ontbrekende sessiecontroles als geslaagd te tellen.

## Wat een volledige goedkeuring nog vereist

1. Voor elke toepasselijke eis een werkelijk uitgevoerd, bron- en
   kandidaatgebonden bewijs. Een signature of bestaand scenario benoemen volstaat
   niet. De volledige dynamische interactievoorraad moet ook tijdens uitvoering
   worden gecontroleerd; alleen statisch benoemde acties tellen is onvoldoende.
2. De volledige rechtenmatrix per capability: juiste en verkeerde rol, ander
   account, andere tenant, delegatie, intrekking, verlopen sessie en toepasselijke
   leeftijds-/toelatingsgrenzen. Een lidmeting mag geen kantoorervaring bewijzen.
3. Edge-pariteit per actie: dezelfde canonieke handeling, invoer, autorisatie,
   bevestiging, resultaat, fout, onderbreken en hervatten als via het scherm.
4. Overige bronnen uit de broninventaris afzonderlijk behandelen: publieke
   site, geïsoleerde apppakketten en alternatieve ingangen vallen niet vanzelf
   onder de 316 Experience-appschermen. Ontwerpsjablonen zijn geen live schermen.
5. De acht bestaande eindpoorten: bewijsintegriteit, negatieve contracten,
   migratiecompatibiliteit, belasting, externe afhankelijkheden,
   ervaringsbudgetten, incidentherstel en onafhankelijke reproduceerbaarheid.
6. Twee onafhankelijke schone bewijsopbouwen op dezelfde kandidaat. Daarnaast
   echte menselijke taakbeoordeling: het contract verbiedt dat een agent zichzelf
   hiervoor als menselijke reviewer opvoert.

Geen poort wordt groen door deze lijst te verkorten. Simulaties blijven als
simulatie herkenbaar; echte providerhandelingen, betalingen, berichten aan
gebruikers of productie-uitrol zijn niet onderdeel van deze lokale testopdracht.
