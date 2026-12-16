# WorkOS — integratieplan voor de volledige ondernemerssuite

Datum: 12 december 2026. Status: onderzoeks- en planningsbijlage. De uitvoeringsstand staat in het bestaande [uitvoeringsplan, paragrafen 103–112](rtg-unified-business-uitvoeringsplan.md#112-contracteigenaar-licentiegebruik-en-gekoppelde-uitgaven). De gebruiker heeft expliciet gekozen voor het bouwen van alle 73 onderdelen; de gebouwde deelketens en resterende scope zijn daar onderscheiden. De matrix is de bredere opdracht en geen verklaring dat alle 73 functies zijn opgeleverd.

## 1. Doel, scope en gecontroleerde bron

WorkOS wordt de zakelijke werkplek waarin een ondernemer klanten, geld, uitvoering, mensen en ontwikkeling in samenhang bestuurt. De functionele breedte uit de Odoo-vergelijking krijgt een plaats binnen RTG, inclusief de voorgestelde toekomstige mogelijkheden: ondernemersbriefing, scenario's, klantbeloften, besluitgeheugen, begrensde automatisering en leren van resultaten.

**Uitgangspunt:** de gevraagde functionaliteiten integreren in RTG WorkOS. Odoo is de functionele referentie, niet automatisch de te installeren backend. Een optionele Odoo-koppeling voor klanten met een bestaande installatie wordt afzonderlijk beschreven.

Onderzochte GitHub-bron: [RahulRTG/nieuwe-rtg-website, main op 5503f2e80c1612eafea5bdb164fb34cae5af85b4](https://github.com/RahulRTG/nieuwe-rtg-website/commit/5503f2e80c1612eafea5bdb164fb34cae5af85b4). De GitHub-commitlijst voor main wees tijdens dit onderzoek naar deze commit, met merge van PR #747 op 12 december 2026. Bronbestanden zijn via de GitHub-connector op deze vaste commit gelezen. De oudere lokale checkout is niet als actuele waarheid gebruikt.

Dit plan sluit aan op het al aanwezige [RTG Next — Unified Business & Adaptive Intelligence-uitvoeringsplan](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/docs/rtg-unified-business-uitvoeringsplan.md), vooral §3, §8–10 en de vervolgincrementen tot §102. Het vervangt dat programma niet en begint de reeds gebouwde incrementen niet opnieuw. [AFBOUWPROGRAMMA.md](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/AFBOUWPROGRAMMA.md), [CONSOLIDATIE.md](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/CONSOLIDATIE.md) en de bestaande bronregisters blijven leidend.

**Bewijsgrens:** de oorspronkelijke inventaris leest code, routes, documentatie en testinventaris. “Aanwezig” in de matrix betekent broncode aangetroffen; het betekent niet dat de complete productketen actueel operationeel is bewezen. De daaropvolgende implementatie en haar actuele unit-, HTTP- en browserproeven staan afzonderlijk in §103–110 van het uitvoeringsplan. Die deeloplevering kwalificeert niet automatisch de andere matrixrijen, PostgreSQL-productie of live providers.

De dekking is expliciet: 63 functionele rijen uit de acht eerdere tabellen plus 10 overkoepelende voorzieningen, samen 73 verwijzingen naar de vorige productvisie. De tien voorzieningen overlappen bewust met de 63 functies; ze zijn geen tien extra backends. Dit is geen volledige inventaris van ieder Odoo-veld of iedere externe Odoo-app.

## 2. Wat WorkOS al heeft

| Gecontroleerde basis | Wat de code laat zien | Gevolg voor het plan |
|---|---|---|
| WorkOS-wereld en Werk OS | Kantoor als wereldingang; Werk OS als organisatorische werkruimte; daarnaast onder meer Decision Room, Project Room, RTDocs, Onderneming, Horeca en Partner Network | Bestaande ingangen verdiepen; geen tweede zakelijke superapp bouwen |
| Werkruimte en rechten | `server/bedrijf/index.js` monteert domeinmodules achter werkruimte-, rollen- en productie-identiteitscontroles | Iedere nieuwe lezer en handeling aan dezelfde context verbinden |
| Directiebeeld en dagbriefing | `beeld.js` en `gezondheid.js` leveren cijfers, ontbrekende metingen en regelgebaseerd dagadvies | Briefing uitbreiden; niet als ontbrekende nieuwe motor behandelen |
| Klanten en projecten | CRM-fasen, productverwijzingen, projecten, taken, uren, budgetten en afhankelijkheden | Eerst de overgangen naar offerte, uitvoering en financiën sluiten |
| Ondernemingsfinanciën | Debiteuren/crediteuren, kasvooruitblik, offertebouw, simulatie en stressanalyse aanwezig in Onderneming | Zakelijk ontsluiten met juiste eigenaar en context; bestaande rekensommen hergebruiken |
| Kasvooruitblik | Standaard bekende bewegingen; saldo pas wanneer ingevoerd, met datum; geen nieuw te verwachten omzet verzinnen | Bankactualiteit, horizon en scenario's uitbreiden zonder de basis te overschrijven |
| Scenario's | Twaalf maanden en drie volumescenario's op expliciete aannames | Geen volledige digitale bedrijfskopie claimen; andere domeineffecten gecontroleerd toevoegen |
| Besluiten en geheugen | Besluitvorming, bronkoppelingen, evaluaties en terugzoeken | Verwachting en werkelijk resultaat verbinden aan bestaand besluit |
| Uitval en gevolgen | Uitvalanalyse en simulatie van openblijvend werk aanwezig; beperkingen expliciet | Leveranciersreferenties en kostenbewijs verdiepen; huidige naamvergelijking niet sterker voorstellen dan zij is |
| Contracten en uitgaven | Voorwaardenversies, goedkeuring, functiescheiding, tekenlimieten en betalingsbewijs | Uitbouwen via bestaande schrijvers; goedkeuring is niet automatisch betaling of gekwalificeerde ondertekening |
| Experience-uitvoering | Werkruimtecontext en broker gekoppeld aan gezamenlijke commit | Nieuwe acties één voor één toevoegen aan het gesloten actieregister |
| Loop Fabric | Incident/near-miss, bronversies, besluitcontext en runbookwijzigingen | Bestaande leerlus verbreden per bewezen proces |
| People-verbinding | Arbeidscontract kan naar werkruimtelid en Concern-employment verwijzen | De resterende hiring-, opleiding-, rooster- en loonverbindingen sluiten |
| Dagelijks werk | `praktijk*.js` verbindt aanbod, vraag, werk, externe deelnemers en betaalverzoek | Dit gebruiken als eerste eenvoudige verticale ondernemerservaring |

Belangrijke correctie op een oppervlakkige gap-analyse: dagbriefing, scenario's, besluitgeheugen, kasvooruitblik en uitvalanalyse zijn niet volledig nieuw. De hoofdopdracht is samenhang, diepte en aantoonbare werking.

Oudere richtingsdocumenten lopen deels achter op de code. Zo beschrijft ARBEID nog een ontbrekende WorkOS-Experience-binding, terwijl de huidige runtime en latere Unified Business-incrementen die binding bevatten. Daarom is broncode op de gekozen commit het uitgangspunt; oude beperkingen worden opnieuw getoetst voordat ze als achterstand tellen.

## 3. Architectuurkeuzes

### 3.1 Eén werkervaring, bestaande eigenaren

- `/apps/kantoor.html`: WorkOS-wereld en werkdag; persoonlijke en zakelijke bronnen expliciet onderscheiden.
- `/apps/werk.html` met `public/apps/werk/`: gekozen organisatie/werkruimte, dagelijks werk en operationele modules.
- `/apps/onderneming.html`: bestaande ondernemingskennis, offertes, financiële beelden en scenario's.
- Decision Room: bestaande besluitervaring gebruiken; geen tweede beslisdossier.
- RTDocs, RTMail, agenda, communicatie en specialistische apps: eigen software blijven, contextgebonden bereikbaar vanuit WorkOS.
- Concern, tenant, accounts en Authority: identiteit, organisatie, dienstverband en bevoegdheid blijven bij hun huidige eigenaar.
- Experience, Rahul en Edge: dezelfde toegestane gegevens en acties tonen; geen tweede opdracht- of toestemmingsmotor.
- Loop Fabric: leren verbinden aan bron, besluit, wijziging en verificatie; geen centrale kopie van alle bedrijfsdata.

Een functionele ingang als “Geld” of “Klanten” is navigatie binnen de bestaande ervaring. Het is geen nieuwe autoritatieve collectie. SCHERMEIGENAAR bepaalt uiteindelijk welk bestaand scherm eigenaar blijft.

### 3.2 Betekenissen die gescheiden blijven

`org` is de tenant; een werkruimte is een productinstantie; een juridische entiteit is een Concern-object; een leverancierscode is een zakelijke relatie; een RTG-account is een mens. Een holding geeft geen automatisch recht op alle dochtergegevens.

Projectie mag lezen en rekenen; een domein schrijft zijn eigen feiten. Geen universele `business_objects`-tabel, geen tweede klantenboek, geen tweede agenda en geen nieuwe generieke betaalmotor.

### 3.3 Van signaal naar gecontroleerde uitvoering

1. Bestaand brondomein levert een toegestane, actuele waarneming.
2. WorkOS toont betekenis, herkomst, actualiteit en wat niet bekend is.
3. Een rekendienst berekent een scenario of effect zonder productiedata te wijzigen.
4. Een voorstel verwijst naar de beoordeelde bronversies en betrokken objecten.
5. Bestaande regels en bevoegdheden bepalen of tonen, voorbereiden of uitvoeren is toegestaan.
6. De mens bevestigt waar het effect dat vraagt.
7. De domeinschrijver controleert context, versie, bevoegdheid en herhaling opnieuw.
8. Een ontvangst beschrijft het werkelijk bevestigde resultaat; onzekerheid wordt geen succes.
9. Evaluatie en Loop Fabric vergelijken uitkomst met bedoeling.

De scheiding tussen feit, scenario en voorspelling blijft zichtbaar. Een gewogen CRM-pijplijn is geen omzetprognose. Een verklarende AI-tekst wordt geen bron voor een bedrag.

### 3.4 De eerdere toekomstvisie aanpassen aan RTG

| Idee uit de visie | RTG-uitwerking |
|---|---|
| Prioriteiten op één gewogen score | Meerdere verklaarde dimensies tonen; beleidsvolgorde expliciet; een afruil naar de mens, geen verborgen totaalscore |
| Klantwaarde | Financiële bijdrage van contract/opdracht met beperkte inzage; geen ranglijst van de waarde van mensen |
| Automatische prijsoptimalisatie | Eerst doorrekenen wat de ondernemer zelf voorstelt; adviesprijzen vragen afzonderlijke onderbouwing en beleidskeuze |
| Volledig autonome agents | Bestaande actieregisters en mandaten; initiatief geeft geen nieuwe bevoegdheid |
| Zelflerend proces | Verbetering voorstellen, beoordelen, versiegebonden toepassen en verifiëren |
| Aanbod automatisch aanpassen | Onbeschikbare handelingen blokkeren; bestaande afspraken en historie blijven zichtbaar; alternatieven volgens domeinbeleid |
| Digitale kopie van het bedrijf | Een begrensd scenario met benoemde bronnen en ontbrekende effecten, geen alwetend model |
| Gezondheidscijfer | Bestaande verklaarde indicator niet uitbreiden tot universele optimalisatiescore |

## 4. Leeswijzer van de functiematrix

**Bronstatus**
- **B**: relevante implementatie rechtstreeks gelezen; volledige gevraagde uitkomst kan nog ontbreken.
- **A**: aanknopingspunt aangetroffen in directory, zoekresultaat of bestaand uitvoeringsplan; detailroute moet nog worden gekwalificeerd.
- **N**: volledige keten niet aangetoond in deze scan; onderzoek/bouwpakket, geen absolute afwezigheidsclaim.

**Planning**
- **P0** bron- en contextkwalificatie;
- **P1** opdracht tot uitvoering en betaling;
- **P2** geld, rendement en ondernemersbriefing;
- **P3** personeel en capaciteit;
- **P4** digitale verkoop, marketing en communicatie;
- **P5** inkoop, voorraad en gespecialiseerde bedrijfsvoering;
- **P6** scenario's, strategie en leren;
- **P7** geavanceerde configureerbaarheid, connectors en internationale schaal.

Fasen zijn afhankelijkheden, geen kalenderbelofte. P0 geldt voor ieder pakket; veiligheid, herstel en toegankelijkheid beginnen daar en lopen overal door. Iedere verticale oplevering krijgt haar eigen releasebesluit.

De broncodes E01–E20 worden in §11 gekoppeld aan vaste GitHub-bronnen. Een rij bevat de gewenste delta en een specifieke acceptatie-uitkomst; algemene grensproeven uit §8 gelden daarnaast.

## 5. Alle functionaliteiten naar WorkOS

### A. Ondernemer en besturing — 6 functies

| ID / functie | Basis en bronstatus | Integratie en ontbrekende diepte | Fase / acceptatie |
|---|---|---|---|
| A01 Dagelijks overzicht | B: dagbeeld en gezondheid, E03 | Bestaande briefing verbinden met kas, klantbeloften, capaciteit en besluiten; doorklik naar eigenaar | P2: ieder advies opent de juiste bron; een ontbrekende bron verschijnt niet als groen |
| A02 Prioriteiten | B: taken en signalen, E03/E04 | Deadline, financieel effect, afhankelijkheid en beleid naast elkaar; ondernemer kan verklaard prioriteren | P2: beleidswijziging verandert aantoonbaar de volgorde; geen verborgen score |
| A03 Strategie | B/A: besluiten, ondernemingsplan en stress, E06/E10 | Bevestigd doel aan besluiten, projecten, budget en evaluatiedatum koppelen | P6: doel → investering → project → resultaat is terug te volgen |
| A04 Besluitvorming | B: besluit/geheugen/Loop-context, E10/E12 | Alternatieven, aannames, bevoegdheid en geldigheidsduur aan bestaand besluit toevoegen waar nodig | P2/P6: gewijzigde bron maakt een oud uitvoeringsvoorstel ongeldig |
| A05 Scenario's | B: simulatie, stress en gevolg, E06/E11 | Operationele, financiële en capaciteitsberekeningen verbinden met expliciete scenario-invoer | P6: scenario wijzigt geen productiegegevens en toont alle niet berekende effecten |
| A06 Afhankelijkheid eigenaar | B: gevolg, uitval en persoonsreferenties, E11 | Taken, mandaten en kennis koppelen aan vervanging; ontbrekende relaties zichtbaar houden | P3/P6: proef “eigenaar vier weken afwezig” toont open werk en benoemde vervanging |

### B. Geld, winst en ruimte — 8 functies

| ID / functie | Basis en bronstatus | Integratie en ontbrekende diepte | Fase / acceptatie |
|---|---|---|---|
| B01 Boekhouding | A/B: facturatie, fiscaal, uitgaven; E05/E09/E20 | Per entiteit grootboekeigenaar vaststellen; bankreconciliatie, afsluiting, correcties en analytische gegevens kwalificeren | P1/P2: maand met creditnota en bankverschil sluit; iedere post herleidbaar |
| B02 Liquiditeit | B: kasvooruitblik, E05 | Bekende vervaldata behouden; 13-wekenweergave en scenario's toevoegen; beginsaldo en actualiteit expliciet | P2: zonder saldo alleen beweging; een vervallen saldo krijgt geen actuele kasclaim |
| B03 Debiteuren | A/B: debiteurenbron en kasgebruik, E05 | Geschil, betaalafspraak, herinnering en bankbewijs verbinden; verzending via bestaande communicatiepoort | P1/P2: deelbetaling en betwisting wijzigen het juiste openstaande bedrag zonder dubbele herinnering |
| B04 Budgetten | B: projectbudget en wijzigingen, E04 | Verplichtingen, werkelijke kosten en resterende verwachting naast budget; goedgekeurde wijzigingen bewaren | P2: budgetwijziging heeft reden; verplichting wordt niet tweemaal als kosten geteld |
| B05 Winstgevendheid | B/A: projecturen, kosten en bedrijfsmaat, E04/E13 | Omzet, directe kosten, uren, herstel en verdelingssleutels per opdracht verbinden; scope bedrijf versus RTG-intern bewaken | P2: steekproef sluit met bronnen; onbekende uren/kosten leveren onvolledige marge, geen schijnwinst |
| B06 Investeringen | B: besluittypes en scenario's, E06/E10 | Kopen, huren, uitbesteden en uitstellen vergelijken; kasimpact en aannames in besluit vastleggen | P6: dezelfde bronset levert reproduceerbare scenario's; betaling blijft een aparte handeling |
| B07 Uitgavenbeheer | B: uitgave, contracten, IT-licenties, E09 | Verplichtingen en abonnementen koppelen aan eigenaar, gebruik en opzegdatum | P2: dubbele factuur, ingetrokken goedkeuring en opzegdeadline aantoonbaar afgevangen |
| B08 Weerbaarheid | B: stress en uitval, E06/E11 | Concentratie van opdrachten, wederpartijen en verplichtingen tonen; alleen onderbouwde verlies-/cashscenario's | P6: uitval grootste contract toont effecten én ontbrekende dekking; geen kans verzonnen |

### C. Klanten en commerciële groei — 8 functies

| ID / functie | Basis en bronstatus | Integratie en ontbrekende diepte | Fase / acceptatie |
|---|---|---|---|
| C01 CRM | B: werkruimteklanten en kansen, E04; A: Onderneming-relaties, E05 | Overlap per use case oplossen; één eigenaar per relatie, bronverwijzingen naar uitvoering en geld | P1: hetzelfde dossier volgt aanvraag tot nazorg zonder tweede klantadministratie |
| C02 Verkoopselectie | B: pijplijn, capaciteit, E04/E07 | Kosten, uitvoerbaarheid en contractvoorwaarden toevoegen aan beoordeling; geen menswaardescore | P2: onuitvoerbare opdracht toont reden en alternatief vóór offerte |
| C03 Offertes | B: offertebouw en gedeelde regelsom, E05 | WorkOS-kans aan canonieke offerte koppelen; versie, acceptatie, project en factuur verbinden | P1: gewijzigde offerte vraagt nieuwe acceptatie; offerte en factuur rekenen hetzelfde |
| C04 Prijzen | B: prijsregels in offertebouw; A: Commercie, E05/E17 | Tariefversies, geldigheid en ondernemer-scenario's; adviesprijs alleen na afzonderlijk beleidsonderzoek | P2/P6: oude geaccepteerde offerte behoudt haar prijs bij tariefwijziging |
| C05 Abonnementen | A: commerciële contract-/facturatiebasis, E17/E20 | Zakelijke herhaling, verlenging, opzegging, wijziging en incassobewijs als complete keten | P4: verlengen/opzeggen rond periodegrens geeft één juiste factuur |
| C06 Klantbehoud | B/A: service en CRM, E04/E14 | Objectieve signalen samenbrengen; behoudactie en terugkijkmoment in bestaande taak/besluit | P4/P6: signaal verklaarbaar; geen automatische externe aanbieding zonder bevoegdheid |
| C07 Relatiebeheer | B: contacten en productverwijzingen, E04 | Bedrijfscontactrollen en vervanging vastleggen; bronrechten respecteren | P1/P3: vertrek contactpersoon maakt overdracht zichtbaar, zonder privérelaties vrij te geven |
| C08 Verhuur | A/N: domeinverhuur als aanknopingspunt, E20 | Per verhuurtype voorraad/capaciteit, uitgifte, retour, schade en facturatie toetsen | P5: dubbele reservering, te late retour en schade leveren correcte beschikbaarheid en afrekening |

### D. Website, marketing en kanalen — 8 functies

| ID / functie | Basis en bronstatus | Integratie en ontbrekende diepte | Fase / acceptatie |
|---|---|---|---|
| D01 Website | A: Webmaker/Sitemaker, E17/E20 | Vanuit WorkOS publiceren via bestaande eigenaar; aanbod uit echte bron en versiegebonden publicatie | P4: uitgevallen capaciteit blokkeert onuitvoerbare verkoop; rollback behoudt orders |
| D02 Webshop | A: Commerce, retail en Mall, E17 | Order, retour en kosten aan WorkOS-klantdossier verbinden | P4/P5: order → levering → gedeeltelijke retour → juiste credit/voorraad |
| D03 Marketing | A: campagnes, RTMail, kanalen, E17/E18 | Zakelijke segmentatie, toestemming, verzending, uitschrijving en attributie afbouwen | P4: intrekking vlak vóór verzending voorkomt verzending, ook na retry |
| D04 Content | A: Webmaker en bestaande publicatiekanalen, E17 | Redactionele planning, brongebonden concept en merkcontrole; publicatie afzonderlijk | P4: concept bevat geen onbevoegde klantinformatie en gaat alleen naar gekozen kanaal |
| D05 Evenementen | A: events/Podium in catalogus, E17 | Deelname en zakelijke opvolging verbinden zonder sociaal dossier te kopiëren | P4: ticket, annulering en toegestane opvolging blijven bij juiste organisatie |
| D06 Onderwijs/community | A: School/leerhuis/Library en communicatie, E15/E18 | Zakelijke leerroute en klantzelfservice verbinden aan gekozen onderwerp | P3/P4: klant kan passend materiaal openen; andere bedrijfsdossiers blijven afgeschermd |
| D07 Winkel/horeca | A/B: specialistische horeca/retail en voorraadlezers, E08/E17 | Bestaande vaksoftware aan ondernemingsbriefing koppelen; geen generieke vervangende kassa | P5: kassaverkoop verandert juiste voorraad, kas en rapportage één keer |
| D08 Conversatie | A: communicatie, RTMail, Edge, E18 | Gesprek expliciet aan bedrijfszaak koppelen; overdracht behoudt context en kanaalrechten | P4: zaakwissel, netwerkverlies en afsluiten veroorzaken geen verkeerd bericht of tweede gesprek |

### E. Projecten en dienstverlening — 7 functies

| ID / functie | Basis en bronstatus | Integratie en ontbrekende diepte | Fase / acceptatie |
|---|---|---|---|
| E01 Projecten | B: projecten/taken/praktijk, E04/E19 | Offerte, scopewijziging, werkbewijs en facturatie verbinden | P1: meerwerk verandert de geaccepteerde opdracht niet stilzwijgend |
| E02 Uren | B: taakuren en projectbeeld, E04 | Urenregistratie kwalificeren op datum, persoon, correctie, goedkeuring en factureerbaarheid | P1/P2: gecorrigeerde uren hebben historie; geen dubbele facturatie |
| E03 Capaciteit | B: vakwerkcapaciteit; A: domeinplanners, E07 | Specifieke planningsbronnen verbinden; reistijd, kwalificatie en concurrerende vraag expliciet | P3: twee opdrachten kunnen dezelfde onbeschikbare medewerker niet reserveren |
| E04 Buitendienst | A/B: klussen en dagelijks werk, E05/E19 | Werkbon, materiaal, afspraak, uitvoering en herstel afbouwen; offline apart kwalificeren | P1/P5: herstel na verbindingsverlies levert één werkbewijs en juiste materiaalmutatie |
| E05 Helpdesk | B/A: bedrijf/service en centraal Service, E14 | Eigenaar per ticket/case; triage, SLA, veldtaak en nazorg verbinden | P1/P4: escalatie blijft bij dezelfde zaak en eindigt met verifieerbare oplossing |
| E06 Afspraken | B/A: kantoorwereld, agenda en planners, E02/E07 | Voorbereiding, benodigde capaciteit en follow-up aan afspraak koppelen | P1/P3: annulering/uitloop verwerkt door naar uitvoering zonder tweede agenda |
| E07 Dienstkwaliteit | B/A: service, contracten, praktijk, E09/E14/E19 | Klantbelofte als versiegebonden verwijzing naar afspraak/contract, met eigenaar en deadline | P1/P2: een dreigende breuk is zichtbaar vóór verval en opent de juiste herstelactie |

### F. Inkoop, voorraad en productie — 9 functies

| ID / functie | Basis en bronstatus | Integratie en ontbrekende diepte | Fase / acceptatie |
|---|---|---|---|
| F01 Inkoop | A: groothandel/handelsketen en crediteuren, E05/E08/E20 | Aanvraag, goedkeuring, order, ontvangst en factuur koppelen; wederpartij-ID vastleggen | P5: gedeeltelijke levering en prijsverschil blijven zichtbaar tot juiste afhandeling |
| F02 Voorraad | B: bronlezers voor keuken, retail, boerderij, groothandel, E08 | Locatie, eenheid, reservering, telling, batch/serienummer en waardering per eigenaar verdiepen | P5: laatste artikel concurrent verkocht; één winnaar, kloppend journaal |
| F03 Magazijn/levering | A/N: bestaande lever- en voorraadketens, E08/E20 | Ontvangst, opslag, pick, transfer, verzending en retour als volledige keten kwalificeren | P5: dubbele scan en retour naar andere locatie geven geen dubbele voorraad |
| F04 Productie | N: volledige MRP-keten niet aangetoond; E20 | Eigen gespecialiseerd werkpakket: BOM-versie, werkcentra, orders, WIP, verbruik, gereedmelding en kostprijs | P5: grondstof → productie → gereed product sluit in hoeveelheid en kosten |
| F05 Productontwikkeling | A/N: Hardwarelab-concepten; E20 | Productwijziging, goedgekeurde BOM en effect op open productieorders; eigenaar eerst vaststellen | P5: wijziging wijzigt lopende order niet ongemerkt; oude versie traceerbaar |
| F06 Kwaliteit | A/N: incidenten/kennis en domeinbouwstenen, E12/E14 | Productchecks, afkeur, herwerk en vrijgave aansluiten op voorraad/productie | P5: afgekeurd product kan niet als vrijgegeven worden geleverd |
| F07 Onderhoud | A/N: apparatuur, incidenten en domeinmiddelen, E01/E20 | Asset, onderhoudsplan, stilstand, onderdelen en werkopdracht; voorspellen pas met meetdata | P5/P6: asset buiten dienst verdwijnt uit toewijsbare capaciteit |
| F08 Reparatie | A/N: service/veldwerk als basis, E14/E19 | Reparatieobject, diagnose, toestemming, onderdelen, arbeid en garantie vastleggen bij passende eigenaar | P5: reparatie/omruil beïnvloedt juiste voorraad en factuur, met volledige historie |
| F09 Partnerbeschikbaarheid | B/A: uitval, profielen en voorraadlezers, E08/E11/E16 | Betrouwbare partnerreferenties, beschikbaarheidsstatus en alternatieve uitvoeringsroute | P5/P6: uitval blokkeert nieuwe onuitvoerbare toezegging; bestaand werk krijgt herstelvoorstel |

### G. Mensen, kennis en organisatie — 9 functies

| ID / functie | Basis en bronstatus | Integratie en ontbrekende diepte | Fase / acceptatie |
|---|---|---|---|
| G01 Medewerkers | B/A: werkruimtelid, contractreferentie en Concern, E16 | Persoon, employment, zaakpersoneel en rolverbinding onderhouden zonder samenvoeging van dossiers | P3: naamgenoten, meerdere werkgevers en entiteiten krijgen de juiste context |
| G02 Werving | A: bestaande werving; open verbindingen in E20 | Sollicitatie → contract → employment → lidmaatschap → onboarding verbinden | P3: dubbele acceptatie maakt geen dubbel dienstverband; ontbrekende bron is zichtbaar |
| G03 Verlof/aanwezigheid | A: personeel, klok en planners, E07/E16 | Bronroute en lokale regels kwalificeren; teamcapaciteit projecteren zonder privégezondheid te lekken | P3: ingetrokken verlof wordt correct herpland; beperkte rol ziet geen reden |
| G04 Salaris | A: payroll, E16/E20 | Land/jaar/cao-dekking, contract, werkgegevens, correctie en betaling onderscheiden | P3/P7: gekozen loonrun en correctie sluiten; geen internationale dekking zonder bewijs |
| G05 Vaardigheden | A: vakbewijs, School/leerhuis, E15/E16 | Functie-eis, leerpad, bewijscontrole en verval koppelen | P3: een afgeronde cursus verleent niet vanzelf een gereguleerde bevoegdheid |
| G06 Beoordelingen | A/N: People/leerbouwstenen, E20 | Menselijk gesprek, doelen, beperkte feedback en ontwikkelafspraken; geen geautomatiseerde personeelsranglijst | P3/P6: medewerker en leidinggevende zien alleen passend dossier; bezwaar/correctie werkt |
| G07 In-/uitdienst | B/A: indienst, uitdienst, contract en employment, E16 | Toegang, apparatuur, overdracht, opleiding, planning en loonafsluiting verbinden | P3: vertrek trekt toegang in en toont open overdracht; contractstatus is niet het enige bewijs |
| G08 Wagenpark/faciliteiten | A: mobiliteit en IT-assets; E01/E20 | Voertuig/ruimte/apparaat per domein plannen; onderhoud, kosten en gebruik projecteren | P5: onbeschikbaar middel kan niet opnieuw worden toegewezen |
| G09 Bedrijfskennis | B/A: kennis, Office en Loop, E10/E12/E15 | Gevalideerde procedures, versie, eigenaar en terugvinden vanuit actuele taak | P1/P6: ingetrokken werkwijze wordt niet meer als actuele instructie aangeboden |

### H. AI, automatisering en uitvoering — 8 functies

| ID / functie | Basis en bronstatus | Integratie en ontbrekende diepte | Fase / acceptatie |
|---|---|---|---|
| H01 AI-assistenten | B/A: Rahul/Experience en gesloten werkwoorden, E12/E18 | Rolgerichte hulp boven bestaande capabilities; vrije tekst levert voorstel, geen gezag | P1–P7: zonder model blijven kernhandelingen werken; agent kan niet buiten actieregister schrijven |
| H02 Documentverwerking | A: Office, bestanden en documentcapabilities, E15 | Extractie → bronverwijzing → controle → domeinactie; classificatie en gevoelige data volgen bronbeleid | P4/P7: onjuist geëxtraheerd bedrag kan niet ongemerkt geboekt worden |
| H03 Automatisering | B: taak/ticket/regelcommando's, praktijk en broker, E12/E19 | Per keten duurzame voortgang, timeouts, retry en herstel; geen algemene “voer alles uit”-route | P1/P7: crash na effect vóór ontvangst maakt geen dubbel effect |
| H04 Goedkeuring | B: regels, contracten en uitgaven, E09/E16 | Bedrag, inhoud, actuele rol en voorwaardenversie aan dezelfde beslissing binden | P1: gewijzigde voorwaarden of ingetrokken rol weigeren uitvoering |
| H05 Uitlegbaarheid | B: herkomst, dossier, nietGemeten en geheugen, E03/E10 | Feit, aanname, scenario, bronversie en modelbijdrage in dezelfde dossierervaring | P2/P6: elk getal heeft bron/eenheid/peilmoment; niet-weten blijft zichtbaar |
| H06 Foutafhandeling | B: runtime, ontvangsten en idempotentie, E12/E19 | Proces-specifieke herstelpaden toevoegen; onzeker, geweigerd en bevestigd onderscheiden | P1–P7: timeout leidt tot ontvangstcontrole, niet blind opnieuw betalen of versturen |
| H07 Leren | B: WorkOS incident/runbook/Loop, E12 | Meer processen toelaten met doelbinding, beoordeling, versie en effectmeting | P6: les uit incident wordt na beoordeling toegepast en bij volgende casus gecontroleerd |
| H08 Maatwerk | B/A: regelsimulatie/voorstellen; Create/Office, E09/E15/E20 | Studio A/B verdiepen; typed schema-uitbreiding pas onder bestaande Create-/tenantgrenzen | P7: maker kan geen rol, financieel feit of bronbeleid omzeilen met eigen configuratie |

### I. Tien overkoepelende voorzieningen — expliciete dekking

| ID / voorziening uit eerdere visie | Waar geïntegreerd | Concrete oplevering |
|---|---|---|
| X01 Ondernemersbriefing | A01–A02, B02, E07; P2 | Eén brongebonden dagelijkse beslislijst in bestaande WorkOS-start |
| X02 Bedrijfsmodel voor scenario's | A05, B06/B08, E03; P6 | Versievaste scenarioberekening met benoemde dekking en onzekerheid |
| X03 Register van klantbeloften | C03, E01/E07, F09; P1/P2 | Verwijzingen naar canonieke toezeggingen; geen tweede contractwaarheid |
| X04 Besluitgeheugen | A04, G09, H05; P2/P6 | Verwachting, besluit, uitvoering en uitkomst terugleesbaar |
| X05 Bevoegdheden automatisering | H01/H03/H04; alle fasen | Bestaande rechten en mandaten bij iedere uitvoering opnieuw getoetst |
| X06 Bewaking afhankelijkheden | A06, B08, F09; P3/P5/P6 | Mensen, contracten en partners met bronverwijzingen en expliciete onbekenden |
| X07 Procesverbetering op bewijs | E05, F06, H07; P6 | Incident → beoordeeld voorstel → wijziging → nameting |
| X08 Strategische verkenning | A03, B06, C02; P6 | Nieuwe dienst/markt als hypothese met capaciteit, kosten en stopcriteria |
| X09 Overdraagbaarheid | A06, C07, G07/G09; P3/P6 | Geteste vervanging, overdracht en toegang voor kritieke werkzaamheden |
| X10 Duurzaamheid in beslissingen | F01/F03/F07, B06; P5/P6 | Meetbron, eenheid, factorversie en bereik bij een inkoop-/investeringsscenario; onbekende emissie nooit nul |

X10 is een aanvullend onderzoekspakket: in deze scan is geen volledige zakelijke ESG-keten bewezen. CO₂, afval, energie en sociale impact blijven afzonderlijke maten. Een financieel of maatschappelijk totaalcijfer is geen vervanging voor die afweging.

## 6. Uitvoerbare bouwpakketten en volgorde

### 6.1 Aansluiting op het bestaande programma

| Fase van deze bijlage | Bestaande programmaplaats | Werkpakket en afhankelijkheden |
|---|---|---|
| P0 | Unified Business fase 1–2, UB-01/UB-02 | Actuele nulmeting, eigenaar/context per pilot, bestaande bewijsstand herkwalificeren |
| P1 | Fase 5–6, UB-07 | Zelfstandige dienstverlener: aanvraag → offerte → werk → factuur → betaling → nazorg |
| P2 | Fase 4/6, Intelligence/Finance | Brongebonden ondernemersbriefing; kas en rendement bovenop P1 |
| P3 | Fase 5, People/Learning/Operations | Resterende personeelsketen na bestaande §100–102; capaciteit en overdracht |
| P4 | Fase 6/8, UB-06, Digital/Marketing | Website/webshop, consentgebonden communicatie en campagnes |
| P5 | Fase 8, Supply Chain/Manufacturing | Voorraad en inkoop eerst; MRP/PLM daarna als zelfstandig pakket |
| P6 | Fase 4/8, Intelligence en §13.2 | Scenario's, strategie en lerende processen op betrouwbare P1–P5-bronnen |
| P7 | Fase 7/9, Studio en enterprise | Configureerbaarheid, integraties, migratie en landendekking |
| Per verticale release | Fase 10 | Geldige kandidaatproeven, review, operationele inrichting en expliciet vrijgavebesluit |

Dit wijzigt de bestaande commerciële volgorde niet: reizen blijft de eerste RTG-identiteit; de dienstverlenersketen is de eerste beheersbare WorkOS-bouwroute. Hospitality blijft de proef voor meerdere activiteiten en rollen.

### 6.2 Eerste zes concrete incrementen

**Increment 1 — nulmeting en eigenaarschap.** Leg per geselecteerde pilotrequirement bronroute, scherm, schrijvende eigenaar, context, ontbrekende overgang, proef en externe afhankelijkheid vast in de bestaande plannings-/bewijsstructuur. Begin met A01, B02, C01/C03, E01/E02/E07 en H03/H04. Hergebruik actuele code; nieuwe implementatie pas na verschilmeting. Oplevering: onderbouwde werkverdeling zonder “bestand aanwezig = klaar”.

**Increment 2 — klantvraag naar geaccepteerde opdracht.** Verbind WorkOS-klant/kans en de bestaande praktijkroute met de passende offertestroom. Bewaar expliciete bronreferenties en versie; gebruik de bestaande regelsom. Acceptatie maakt maximaal één opdracht. Een gewijzigde offerte vraagt nieuwe beoordeling. Geen automatisch externe toezegging door een intern CRM-statusveld.

**Increment 3 — uitvoering naar facturatie.** Verbind project/taak, uren, materiaal of werkbewijs met de canonieke factuurroute. Onderscheid budget, kostprijs, verkoopbedrag, factuur en ontvangst. Meerwerk is een expliciete wijziging. Bewijs dat herhaling geen tweede factuur maakt en correctie geen historie wist.

**Increment 4 — financiële vooruitblik.** Koppel de bestaande kas-, debiteuren- en crediteurenlezers aan de geautoriseerde werkruimte/entiteit. Begin met bekende verplichtingen en opgegeven saldo; bankkoppeling is een afzonderlijke bron. Lever een 13-wekenbeeld als voorstel, met horizon, actualiteit en scenario-overrides. Houd werkelijke waarden en aannames apart.

**Increment 5 — ondernemersbriefing en voorstel.** Voeg brongebonden signalen toe aan bestaand start/dagbeeld. Toon impact als beschikbare dimensies, geen fictieve totaalscore. Eén regel kan openen naar een opdracht, factuur of besluit. Eerst alleen lezen/voorbereiden; een nieuwe uitvoerende actie krijgt een eigen gesloten contract.

**Increment 6 — besluit en resultaat terugvinden.** Koppel één operationele bijsturing aan bestaand besluitgeheugen. Bewaar verwachte uitkomst, evaluatiemoment en bronbasis. Leg de feitelijke uitkomst vast; gebruik de bestaande Loop Fabric alleen voor toegelaten leermateriaal. Eerste proef: herhaald uitvoeringsprobleem → goedgekeurde werkwijzewijziging → volgende opdracht → nameting.

Na deze zes incrementen volgt verbreding naar People, marketing en supply chain. De aanwezige contract- en brokerbeveiliging wordt hergebruikt, niet opnieuw gebouwd als start van dit programma.

### 6.3 Concrete brongebieden voor de eerste incrementen

| Gebied | Bestaande wijzigingsplaats | Wat daar verandert |
|---|---|---|
| Werkruimte/start | `server/bedrijf/start.js`, `gezondheid.js`, `beeld.js` | Alleen relevante signalen/lezers toevoegen; niet zelf financieel gaan rekenen |
| Dagelijks werk | `server/bedrijf/praktijk*.js`, `project.js`, `taak.js`, `klant*.js` | Ontbrekende bronreferenties en procesovergangen |
| Financiële en offerteberekening | `server/kern/onderneming/kas.js`, `offertebouw.js`, debiteuren/crediteuren, canonieke facturatie | Bestaande berekening verdiepen; bron-eenheden controleren en omzetting aan grens doen |
| Dossier en geheugen | `server/bedrijf/inzicht.js`, `geheugen.js`, `geheugenlezen.js` | Besluit en economische uitkomst verbinden met rechten en bronversies |
| Acties | `server/bedrijf/handeling-lijst.js`, bestaande uitvoerings-/commitmodules en Experience-adapter | Per nieuw werkwoord expliciete invoer, recht, preview, bevestiging en ontvangst |
| UI | `public/apps/werk/start.js`, `startacties.js`, `modules.js`, `module-context.js`, `praktijk*.js` | Bestaande modules en werktafel verdiepen; late oude-contextantwoorden weigeren |
| People | `server/bedrijf/contract-persoon.js`, `indienst.js`, Concern-employment | Bestaande referenties gebruiken; open hiring-/Learning-/payrollovergangen toevoegen |
| Leren | `server/bedrijf/loop-source*.js`, `loop-change.js`, `besluit-loop.js` | Alleen nieuwe beoordeelde bronflows, geen algemene onbeperkte zelfwijziging |

Bestandsnamen voor nog niet bestaande gespecialiseerde functies worden pas vastgesteld na het eigenaarsonderzoek. Een plan voor Manufacturing is geen reden om nu een generieke “super-ERP”-module te introduceren.

## 7. Datacontracten, synchronisatie en herstel

### 7.1 Voor ieder nieuw leesbeeld

Gebruik bestaande contracten; voeg uitsluitend ontbrekende betekenis toe. Nodig op het passende niveau: brondomein, objectreferentie, versie/peilmoment, tenant/werkruimte/entiteit, recht, classificatie, eenheid/valuta, bereik, ontbrekende bronnen en deeplink.

Een rapport toont wat werkelijk is bekeken. “Geen recht”, “bron niet beschikbaar”, “nog niet gemeten” en “nul” zijn verschillende uitkomsten. De bedrijfsmaat voor RTG-intern is niet automatisch een maat voor een externe WorkOS-klant.

### 7.2 Voor iedere nieuwe wijziging

Benoem de canonieke schrijver, toegestane actor, huidige bronversies, invoerschema, policy, bevestigingsgrens, idempotentiesleutel, conflictuitkomst, ontvangst en herstelpad. Mutatie en bewijs moeten overeenkomstig het bestaande opslagcontract duurzaam worden bevestigd. Een systeemoverschrijdende handeling is niet automatisch één transactie: externe effecten vragen eigen ontvangst en reconciliatie.

Een ontvangen timeout is geen bewijs dat een betaling of verzending niet heeft plaatsgevonden. Vraag eerst de bestaande ontvangst op. Bevestig niet op basis van een opnieuw berekende, andere inhoud.

### 7.3 Klantbelofte zonder tweede contract

De belofteprojectie wijst naar de eigenaar: offerte, contract, afspraak, ticket of order. Daar horen prestatie, deadline, partij, voorwaardenversie en wijzigingshistorie. WorkOS toont risico en opvolgactie. Alleen waar een legitieme toezegging nog geen bronobject heeft, wordt bij het verantwoordelijke domein een passend object toegevoegd.

### 7.4 Kostprijs en geld

Kostprijs is geen verkoopprijs. Afspraken zijn geen ontvangen omzet. Een reeds geboekte factuur en een CRM-kans worden niet samen als omzet opgeteld. Uren, tarieven, kortingen, valuta en fiscale behandeling dragen hun eigen versie/bron. Bestaande fiscale zekerheidsklassen worden behouden.

Voor nieuwe geldberekeningen wordt de bestaande eenheidsmodule gebruikt. Oudere modules die eurobedragen of afgeronde getallen voeren worden niet zonder conversie met centen gecombineerd. Valuta wordt niet impliciet op EUR gezet voor een geconsolideerd bedrijfsbeeld.

### 7.5 Migratie en continuïteit

Voeg referenties en versies aanvankelijk achterwaarts compatibel toe. Oude vrije namen worden niet automatisch identiteiten. Laat ambigue koppelingen door bevoegde gebruikers beoordelen. Draai nieuwe projecties eerst naast bestaande uitkomsten en vergelijk op echte brongevallen.

Hersteltests omvatten databaseherstart, twee workers, gelijktijdige wijziging, oude client, intrekking en hervatting. Een uitgeschakelde UI-functie blijft ook op de API beschermd. Historie blijft raadpleegbaar wanneer aanbod of activiteit wordt gestopt.

## 8. Acceptatie en bewijs

Voor iedere rij gelden naast haar eigen bedrijfsproef minimaal:

1. Correct normaal pad met de echte domeinroutes.
2. Verkeerde organisatie/werkruimte/entiteit en ontbrekende rol geweigerd.
3. Rolintrekking of bronwijziging tussen preview en commit afgewezen.
4. Dubbel verzoek of dubbele callback veroorzaakt geen dubbel effect.
5. Opslagfout of crash levert geen schijnsucces; herstel volgt de echte ontvangst.
6. Contextwissel toont geen vertraagd antwoord uit de vorige organisatie.
7. Ontbrekende data, valuta of provider wordt zichtbaar als onbekend/geblokkeerd.
8. Relevante privacy, toegankelijkheid, browserbediening en gegevensclassificatie blijven geldig.
9. Domeinbedragen en aantallen sluiten aan op de bronnen.
10. Zonder AI-model blijft de kernhandeling beschikbaar.

Bestaande tests om de eerste kwalificatie op aan te laten sluiten omvatten `test/bedrijfbeeld.test.js`, `test/bedrijfklant.test.js`, `test/bedrijfwerk.test.js`, `test/bedrijfuitgave.test.js`, `test/experience-workos-http.pg.test.js`, `test/experience-workos-regels.pg.test.js` en de contract/Concern-proeven uit Unified Business §101–102. Dit zijn geselecteerde bestaande ankers, geen verklaring dat zij in deze beurt zijn gedraaid of alle nieuwe gevallen dekken.

Een oplevering rapporteert scope, implementatie, integratiebewijs, provider-/landendekking en vrijgave afzonderlijk. APPWERKT blijft de voltooiingsbron. Deze matrix krijgt geen handmatig “alles groen”-percentage.

## 9. Odoo als optionele aansluiting

De standaardrichting is RTG-eigen functies verbinden. Voor ondernemingen die Odoo al gebruiken, kan een aparte adapter migratie of samenwerking ondersteunen. Dat is een aanvullende scope, geen impliciete afhankelijkheid van dit plan.

| Keuze | Wanneer passend | Gevolg |
|---|---|---|
| RTG-eigen uitvoering | Nieuwe RTG-ondernemer of functie met voldoende RTG-diepte | Bestaande RTG-domeinen blijven schrijver |
| Odoo als bestaande bron | Klant behoudt bijvoorbeeld Odoo-boekhouding of voorraad | WorkOS leest geautoriseerde projecties en geeft alleen gecontroleerde opdrachten terug |
| Gefaseerde overstap | Klant wil een geselecteerde keten verhuizen | Eerst importproef en reconciliatie; eigenaar wisselt expliciet op een gecontroleerd moment |

Per gekoppeld object: één autoritatieve schrijver, externe sleutel, tenantbinding, bronversie, valuta/tijdzone, conflictbeleid, retry en reconciliatie. Nooit twee kanten onbegrensd laten schrijven.

Volgorde voor een connector: alleen-lezen proef → verschillenrapport → gecontroleerde import → één afgebakende schrijfactie → herstart-/herhaalproef. Concrete Odoo-versie, editie, API-contract, hosting en abonnement worden dan opnieuw geverifieerd. In deze taak is geen Odoo-installatie, connector of gegevensoverdracht uitgevoerd.

## 10. Beslispunten en aanbevolen uitgangspositie

Geen extra toestemming is nodig om dit plan concreet te maken. De volgende keuzes zijn toekomstige implementatiebesluiten, geen blokkade voor deze oplevering:

| Beslispunt | Aanbevolen uitgangspositie | Wanneer opnieuw beoordelen |
|---|---|---|
| Native of Odoo-backend | RTG-eigen eigenaren; Odoo alleen optioneel via adapter | Eerste klant met bestaande Odoo-administratie |
| Eerste WorkOS-proef | Dienstverlener met één entiteit en volledige opdrachtketen | Na aantoonbaar werkende basis naar hospitality uitbreiden |
| Financiële bron | Bestaande facturen/verplichtingen plus verklaard saldo | Bankprovider, boekhouddekking en reconciliatie aantoonbaar gereed |
| Eerste land | Eén expliciet gekozen land-/jaar-/regimeset, logisch beginnend bij de eerste pilot | Iedere uitbreiding van payroll/fiscaliteit afzonderlijk |
| Prijsadvies en voorspellen | Expliciete scenario's; geen automatische prijs- of forecastclaim | Voldoende historie, terugtoetsing en vastgesteld beleid |
| Productie/PLM | Afzonderlijk gespecialiseerd pakket na voorraad/kosten/planning | Eerste concrete productiepilot |
| Autonome uitvoering | Alleen bestaande toegestane handelingen; uitbreiden per getoetst contract | Nadat bevestiging, idempotentie, herstel en mandaat zijn bewezen |
| Doorlooptijd en budget | Eerst P0 en eerste verticale keten ramen | Na bronkwalificatie en gekozen teamcapaciteit |

Een vaste einddatum of totaalbudget voor alle 73 rijen is op basis van deze broninspectie niet verantwoord. Voorraad-/productiediepte, internationale loon-/boekhouddekking en externe providers kunnen veel groter zijn dan een UI-integratie. Raming volgt per verticale keten met expliciete afhankelijkheden, geen verzonnen totaalcijfer.

## 11. Bronregister

Alle links verwijzen naar dezelfde gecontroleerde commit. B = rechtstreeks gelezen implementatie; A = aanwezige bron/verwijzing, nog te kwalificeren detailroute.

| Code | Bron | Gebruik |
|---|---|---|
| E01 | [bedrijf/index.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/index.js), [wereldlijst](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/WERELDLIJST.md) | WorkOS-opbouw en bestaande modules |
| E02 | [kantoorwereld.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/kantoorwereld.js), [start.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/start.js) | Werkdag, rolgebonden bronnen en grenzen |
| E03 | [beeld.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/beeld.js), [gezondheid.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/gezondheid.js) | Feitelijke cijfers en bestaande dagbriefing |
| E04 | [klant.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/klant.js), [klant-pijplijn.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/klant-pijplijn.js), [project.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/project.js) | CRM, projecten en grenzen |
| E05 | [Onderneming](https://github.com/RahulRTG/nieuwe-rtg-website/tree/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/onderneming), [kas.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/onderneming/kas.js), [offertebouw.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/onderneming/offertebouw.js) | Financiën, offertes en bestaande bronmodules |
| E06 | [simulatie.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/onderneming/simulatie.js), [stress.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/onderneming/stress.js) | Scenario's op aannames |
| E07 | [capaciteit.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/onderneming/capaciteit.js), [PLANNING.md](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/PLANNING.md) | Capaciteitsmeting en domeinplanners |
| E08 | [voorraad.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/onderneming/voorraad.js) | Vier domeinbronnen; geen vijfde voorraad |
| E09 | [uitgave.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/uitgave.js), [Unified Business §90–98](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/docs/rtg-unified-business-uitvoeringsplan.md#90-vervolg--studio-regels-aansluiten-op-de-zakelijke-broker) | Uitgaven, regels en inhoudgebonden goedkeuring |
| E10 | [geheugen.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/geheugen.js), [inzicht.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/inzicht.js) | Besluitgeheugen, dossiers en bewijsgrenzen |
| E11 | [uitval.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/uitval.js), [gevolg.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/gevolg.js) | Uitval, naamgrenzen en wat niet wordt berekend |
| E12 | [workos-runtime.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/experience/workos-runtime.js), [handeling-lijst.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/handeling-lijst.js), [loop-source.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/loop-source.js), [besluit-loop.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/besluit-loop.js) | Begrensde uitvoering en leren |
| E13 | [bedrijfsmaat](https://github.com/RahulRTG/nieuwe-rtg-website/tree/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/bedrijfsmaat), [stand-marge.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/bedrijfsmaat/stand-marge.js), [klantwaarde.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/kern/bedrijfsmaat/klantwaarde.js) | Metriekdefinities en economische scope |
| E14 | [bedrijf/service.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/service.js), [bestaand programmaplan](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/docs/rtg-unified-business-uitvoeringsplan.md#3-zestien-productgroepen-hergebruik-achterstand-en-eindproef) | Service-ankers; volledige keten nog te meten |
| E15 | [OFFICE.md](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/OFFICE.md), [bestaand programmaplan](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/docs/rtg-unified-business-uitvoeringsplan.md) | Office, Learning en ontbrekende diepte; oude uitspraken herkwalificeren |
| E16 | [contract-persoon.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/contract-persoon.js), [CONCERN.md](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/CONCERN.md), [TENANT.md](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/TENANT.md), [Unified Business §99–102](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/docs/rtg-unified-business-uitvoeringsplan.md#99-instroom-meet-actuele-toegang-niet-het-aantal-opgeslagen-rollen) | Personeel, organisatie en resterende keten |
| E17 | [bestaand programmaplan §3](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/docs/rtg-unified-business-uitvoeringsplan.md#3-zestien-productgroepen-hergebruik-achterstand-en-eindproef) | Commerce, Digital en Marketing-ankers |
| E18 | [bestaand programmaplan §5](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/docs/rtg-unified-business-uitvoeringsplan.md#5-adaptive-experience-en-edge), [README](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/README.md) | Communicatie, Rahul en gedeelde werkervaring |
| E19 | [praktijk.js](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/server/bedrijf/praktijk.js), [werk-frontend](https://github.com/RahulRTG/nieuwe-rtg-website/tree/5503f2e80c1612eafea5bdb164fb34cae5af85b4/public/apps/werk) | Eerste dagelijkse ondernemersroute |
| E20 | [Unified Business §3/8/9](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/docs/rtg-unified-business-uitvoeringsplan.md), [Premium Afbouwplan](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/docs/rtg-premium-afbouwplan.md) | Bestaande productpakketten en kwalificatieopdrachten |

Aanvullende kaders: [PLATFORM](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/PLATFORM.md), [SCHERMEIGENAAR](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/SCHERMEIGENAAR.json), [AUTONOMIE](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/AUTONOMIE.md), [ARBEID](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/ARBEID.md), [AGENTS](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/AGENTS.md), [DOCUMENTENKAART](https://github.com/RahulRTG/nieuwe-rtg-website/blob/5503f2e80c1612eafea5bdb164fb34cae5af85b4/DOCUMENTENKAART.md).

## 12. Geleverde uitkomst

Een complete mapping van de eerder besproken 63 functies en 10 voorzieningen naar WorkOS, met bestaande bron, benodigde uitbreiding, fase, acceptatie, architectuurgrenzen en eerste bouwincrementen. De opdracht is vervolgens uitgebreid naar daadwerkelijk bouwen van alle 73 onderdelen. De bouw loopt op `codex/workos-ondernemerssuite` in [concept-PR 753](https://github.com/RahulRTG/nieuwe-rtg-website/pull/753).

Het bestaande uitvoeringsplan beschrijft de geleverde ketens en hun grenzen: §103 ondernemerssturing, §104 uren/facturatie/afwikkeling/kas/milieu, §105 budget en meerwerk, §106 afwezigheid en persoonlijke overdracht, §107 creditnota’s en terugbetaalopgaven, §108 afstemming van betaalopgaven met de RTG-rekening, §109 betaalafspraken met termijnen en kasdoorwerking, §110 interne RTMail-herinneringen en versiegebonden klantcontacten, §111 dubbele uitgaven en het intrekken van goedkeuring, §112 contracteigenaren, licentietoewijzingen en opzegtermijnen. Een geleverde deelketen sluit een volledige matrixrij niet automatisch af. Onder B01 blijven onder andere externe afschriftimport, kostenreconciliatie en periodeafsluiting open; voor andere domeinen gelden hun eigen acceptaties in deze matrix. Er is geen productie-uitrol van deze branch gedaan.
