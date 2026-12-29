# RTG Social - Unified Context Architecture

Uitvoeringscontract op basis van de twee eigenaarsopdrachten van 29 december
2026. De tweede opdracht vult de eerste aan; geen oorspronkelijke functie of
acceptatiegrens vervalt. **Het programma is niet voltooid.** Consolidatie van
schermen is op zichzelf geen productoplevering.

Onderzoeksbasis: `152d98cbaf051a372a3237a26946bea315f765fb`, op 29 december
2026 opnieuw vergeleken met remote HEAD. Werkbranch: `codex/rtg-social-context`.
De uitvoeringsstand staat in `AFBOUWPROGRAMMA.md`; dit document is het contract
en de bronkaart, geen tweede voltooiings- of schuldregister.

## Product en grenzen

Eén sociale ervaring, één identiteit, verschillende levenscontexten, eerlijke
kansen, maximale privacy en minimale digitale onrust. Vandaag, Berichten,
Maken, Ontdekken en Profiel vormen de vijf sociale hoofdonderdelen. De sociale
ervaring sluit aan op de bestaande productschil. De domeinen TravelOS, WorkOS,
Media OS, LibraryOS en Foundation houden hun gegevens en bevoegdheden.

De globale contextkeuze geldt voor gesprekken, oproepen, publicaties, contacten,
zoeken, evenementen, notificaties, profielen, widgets en Rahul. Context,
gesprekstype en autorisatie zijn drie verschillende begrippen. `Alles` is
uitsluitend een gecombineerde leesselectie van reeds toegestane gegevens,
nooit een publicatiedoelgroep. Dating blijft standaard buiten dit overzicht.

Werktoegang vereist een actuele server-side bevoegdheid van de organisatie.
Beëindiging daarvan trekt geen persoonlijke relatie of privégeschiedenis in.
Een vriendschap verleent geen werkrechten. Dezelfde persoon kan collega,
familie en beste vriend zijn zonder aparte accounts te krijgen.

Iedere context krijgt eigen keuzes voor profielvelden, zichtbaarheid,
beschikbaarheid, werktijden, meldingen, publicaties, gespreksgeschiedenis,
zoeken, AI-geheugen en bevoegdheden, contacttoelating en gedeelde informatie.
Een instelling kan bronrechten beperken, nooit uitbreiden. Een onbekende of
niet beschikbare bron geeft geen gegevens of verzonnen functionaliteit terug.

## Bronkaart: behouden capabilities

Deze kaart identificeert de bestaande eigenaren. Bestaan van een bestand is
geen bewijs dat de volledige capability operationeel of gemigreerd is.
Vóór vervanging moeten ook de onderliggende routes, gegevens, rollen en
foutpaden met gedragsproeven zijn afgedekt.

| Functie uit de opdracht | Bestaande bron/ingang | Sociale bestemming en behoudsgrens |
|---|---|---|
| Sociaal | `server/kern/socialewereld.js`, `socialecommand/`, `public/apps/sociaal.html` | Vandaag; bestaande graaf, cockpit, voorstellen en actielog behouden |
| Salon | `server/kern/salon/`, `server/routes/member/salonapp.js` | Momenten en publicaties; auteur, curatie, media, reacties, bewaren en archief |
| Pulse | `server/routes/member/pulse.js` | Gedachten en discussies; eigen bron en bestaande conversaties behouden |
| Berichten | `server/kern/comm/`, `server/routes/member/comm.js` | Universal Inbox; oude `berichten.html` verwijst al door naar `comm.html` |
| Bellen en videobellen | `server/routes/social/bellen.js`, `public/apps/comm.html` | Al bereikbaar vanuit communicatie; geen nieuwe belbackend |
| Meet | `server/kern/meet.js`, `meet-toegang.js`, `server/routes/meet.js` | Ontmoetingen en vergaderingen; kamerrechten en toegang behouden |
| Snaps | `server/kern/sociaal/snaps.js`, `server/routes/social/snaps.js` | Tijdelijke persoonlijke berichten; verval en beperkte ontvangers behouden |
| Camera | `public/apps/camera.html`, Salon-media-ingang | Maken; bestaande upload-, eigendoms- en ondertitelcontrole hergebruiken |
| Genootschappen | `server/routes/member/genootschap.js` | Communities; geheim lidmaatschap, prikbord, peilingen en bijeenkomsten |
| Cercle | `server/kern/rechterhand/cercle.js` | Clubs, lidnummers, reciprociteit en gastpassen |
| Entourage | `server/kern/rechterhand/entourage.js` | Gezamenlijke reiscontext; banden, dieet en documenten blijven brongebonden |
| Attenties | `server/kern/rechterhand/attenties.js` | Belangrijke momenten en attenties; geen automatische verzending of betaling |
| Rendez-vous | `server/routes/member/rendezvous.js`, `rendezvous-connection.js` | Afgeschermde datingcontext met eigen toestemming |
| Vonk | `server/kern/vonk/`, `server/routes/vonk.js` | Ontmoeten binnen dating; eigen selectie, voorwaarden en betalingsgrenzen |
| Zakelijk | `server/routes/zakelijk/`, `server/routes/member/zakelijk.js` | Professionele context; pasrechten zijn geen werkgeversmachtiging |
| Connect | `public/apps/connect.html`, `server/kern/connect/` | Foundation-ontdekking, ontwikkeling en portfolio; niet vervangen door contactbeheer |
| Contactbeheer | `server/kern/sociaal/vrienden/`, `server/routes/social/leden.js` | Getypeerde relaties en kringen boven bestaande relatie-eigenaren |
| Clips | `server/kern/clips-lezers.js`, `server/routes/clips.js`, `public/apps/clips.html` | Creatieve video; bronrechten, media en kanalen behouden |

**Correcties op de aangeleverde inventaris:** Connect is geen synoniem voor
de vriendengraaf. Bellen en videobellen zijn volgens de huidige communicatie-
ingang al functies binnen gesprekken. Beide constateringen voorkomen dat
bij consolidatie een zelfstandige capability verdwijnt.

`server/kern/wereld/feed.js` heeft al een gemeenschappelijke projectievorm.
`wereld/context.js` bezit bestaande lenzen; `wereld/koppel.js` koppelt alleen
Business aan een inboxlade. `comm/gesprek.js` gebruikt een deelnemerspaar voor
persoonlijke gesprekken. `comm/collega.js` houdt bedrijfsactoren gescheiden.
Nieuwe contextidentiteit moet deze sleutels uitbreiden zonder historische
paren te hernoemen of oude deeplinks te breken.

## Eerlijke distributie is een productvoorwaarde

Iedere geschikte openbare publicatie krijgt een eerste organische kans,
ook van een auteur met nul connecties of volgers. Bestaande bekendheid,
populariteit, betaling en accountnieuwheid geven geen organische voorrang
of permanente achterstand. De huidige viraliteitsdrempel in
`server/kern/salonviraal.js` is daarvoor onvoldoende en is geen bewijs van
eerlijke distributie.

Een waardering mag, op keuze van de gebruiker, een geschikte openbare
publicatie beschikbaar maken voor diens toegestane connecties. Dat is geen
pushopdracht. Herhaalde waarderingen en overlappende netwerken leveren per
publicatie en ontvanger één beschikbaarheid op. Intrekken, blokkeren,
moderatie, gewijzigde doelgroep en contextrechten worden bij uitlevering
opnieuw gecontroleerd. Privépublicaties verlaten nooit hun oorspronkelijke
publiek, ook niet via waarderingen of doorsturen.

Er komen geen openbare aantallen likes, volgers, views of shares, ook niet in
API's, widgets, previews of AI-antwoorden. Privé-auditgegevens zijn geen
publieke score. Bots, georganiseerde waarderingsgroepen en kunstmatige
verspreiding moeten begrensd en beproefd worden zonder nieuwe echte accounts
structureel uit te sluiten. Geen optimalisatiedoel voor kijktijd, terugkeer
of interactievolume. Geen betaalde invloed op het organische pad.

De eerste kans moet toetsbaar zijn met een onafhankelijke referentieproef:
geschikte nieuwkomers krijgen binnen een begrensde reeks eindige edities
daadwerkelijk een plek, ook naast gevestigde auteurs. Alleen een record
`geschikt=true` of een theoretische mogelijkheid is geen bereikbewijs.
Bij onvoldoende beschikbare lezers rapporteert RTG die beperking; het
verzint geen vertoningen. Metingen volgen aanbod, toewijzing en intrekking
zonder persoonsoverschrijdende gedragstracking.

## RTG Attention Policy

Dit beleid hoort in de bestaande bron- en projectielagen, niet in een nieuwe
app. Dezelfde regel geldt voor directe routes en indirecte afnemers.

| Onderwerp | Bindend gedrag |
|---|---|
| Persoonlijke foto's en video's | Publicatie pas zeven dagen na bevestiging |
| Reispublicaties | Pas zeven dagen na het einde van het verblijf; geen onmiddellijke vrijgave op basis van alleen een gekozen label |
| Privéberichten | Direct beschikbaar voor toegestane deelnemers |
| Actueel nieuws | Direct uitsluitend indien toegestaan; een zelfgekozen nieuwstype mag de mediapoort niet omzeilen |
| Tijdlijn | Eindige, overzichtelijke edities met een natuurlijk eindpunt |
| Video | Geen automatische vervolgvideo |
| Likes en volgers | Geen openbare aantallen of populariteitsranglijst |
| Notificaties | Gebundeld, tenzij urgent of persoonlijk gewenst |
| Tijdelijke berichten | Geen streaks, dagelijkse verplichtingen of verliesdreiging |
| Publicaties in wachtrij | Geen aftelklok en geen terugkeerherinneringen |
| Aanbevelingen | Interesse, inhoud, relevantie en gebruikersbelang; niet schermtijd |
| App openen | Geen automatische eindeloze contentstroom |
| Ongelezen berichten | Rustige, instelbare signalering |
| Aanwezigheid | Standaard niet openbaar |
| Leesbewijzen | Instelbaar per context |
| Terugkeer | Geen schuldgevoel, gemiste beloningen of kunstmatige urgentie |

Publicaties doorlopen concept, bevestigd, wacht op vrijgave, gepubliceerd,
verspreiding en gearchiveerd/ingetrokken. De auteur kan zijn concept bekijken;
dat verleent anderen geen recht. Bevestiging bindt publiek en beleid aan een
inhoudsversie. Vrijgave hercontroleert tijd, moderatie, rechten en media. Bij
wijziging of intrekking vervalt oud distributie- of vrijgavebewijs.

De bestaande media-links zijn tijdelijk overdraagbaar en de openbare index
kan worden gecachet (`server/media/toegang.js`). Die bestaande werking is
**geen bewijs** dat uitgestelde media veilig zijn. Vóór activering moeten ook
directe bestanden, getekende links, promotie, zoekindexen, caches, exports,
widgets, previews en AI aantoonbaar dezelfde vrijgavegrens toepassen.

## Publicatiecontract en gedeelde context

De projectie bevat auteur, bronverwijzing, type, levenscontext, toegestaan
publiek, publicatietijd, vrijgavetijd, distributiebeleid, reactierechten,
moderatiestatus, inhoudsversie en mediarechten. De bron blijft opslageigenaar.
Maken gebruikt per publicatievorm de bestaande schrijfeigenaar. Geen tweede
centrale publicatiedatabase en geen bulkverhuizing zonder aantoonbare noodzaak.

De consistente relatiegraaf is een samenhangende projectie van bestaande
relatie-eigenaren, geen kopie van werkgeversrollen, vriendschappen of
gezinsmachtigingen. Kringindeling verleent op zichzelf geen leesrecht.
Rahul gebruikt alleen de geselecteerde context en toegestane bronnen, ook
voor geheugen, samenvattingen en voorstellen. Persoonlijke, medische en
datinginformatie verrijkt nooit stil een zakelijk antwoord.

## Vergelijkingsopdracht marktfunctionaliteiten

De platformnamen zijn een functionele referentie uit de eigenaarsopdracht,
geen actuele concurrentie-audit. Voor iedere rij moet eerst het bestaande
RTG-pad, de bruikbare diepte en de aantoonbare ontbrekende functie worden
vastgesteld. Een kandidaatbron hieronder is geen voltooiingsclaim.

| Referentie | Gewenst vermogen | Eerst onderzoeken in RTG |
|---|---|---|
| LinkedIn | Loopbaan, professioneel netwerk, expertise, vacatures | Zakelijk, Werk, Connect |
| Instagram | Fotografie, creativiteit, visuele publicaties | Salon, Camera |
| Facebook | Familie, groepen, evenementen, herinneringen | Foundation, Genootschap, agenda, sociale graaf |
| X | Actuele discussies en maatschappelijke onderwerpen | Pulse, DemocratieOS |
| TikTok | Ontdekking van onbekend talent | Clips en eerlijke eerste distributie |
| WhatsApp | Persoonlijke en groepscommunicatie | Comm |
| Signal | Privacygerichte communicatie | Comm, actorgrenzen, encryptie-inventaris; geen E2EE-claim |
| Snapchat | Tijdelijke persoonlijke momenten | Snaps en verhalen |
| Reddit | Thematische communities en inhoudelijke discussie | Genootschap, Pulse |
| Discord | Meerdere gespreksonderwerpen binnen communities | Genootschap en comm; topicdiepte nog te bewijzen |
| Slack | Contextgebonden zakelijke communicatie | Comm-collega, WorkOS |
| Teams | Samenwerking, vergaderingen en gesprekken | WorkOS, Meet, comm |
| Pinterest | Inspiratie en persoonlijke verzamelingen | Salon bewaren, LibraryOS |
| YouTube | Langere video, kennis en creatieve kanalen | Media OS, Clips, LibraryOS |
| Telegram | Kanalen en grootschalige communicatie | Comm en communities; schaalgedrag nog te bewijzen |
| Meetup | Fysieke ontmoetingen en activiteiten | Meet, evenementen, Genootschap |
| Bluesky | Controle over sociale feeds | Wereld-lenzen en contextinstellingen |
| WeChat | Sociale en dagelijkse dienstverlening | LIFE, TravelOS, WorkOS; bronbevoegdheden behouden |
| Threads | Laagdrempelige publieke gesprekken | Pulse |

## Verplichte kwaliteitsdoorsneden

- Moderatie omvat melden, gebruikersbescherming, een traceerbaar besluit en
  bezwaar; een ondoorzichtige bereikscore is geen moderatiebeleid.
- Kinderen krijgen leeftijdsgeschikte instellingen en contactbeperkingen via
  bestaande leeftijds-, gezins- en identiteitsgrenzen.
- Portabiliteit, verwijdering, bewaartermijnen en eventueel archief blijven
  brongebonden. De limiet van 500 comm-berichten mag niet worden verward met
  een duurzaam retentiemodel; 400 inboxgesprekken is geen schaalbare cursor.
- Offline PWA-concepten en synchronisatie moeten accountisolatie, uitloggen,
  hernieuwde autorisatie en idempotentie bewijzen. Een cache is geen vrijgave.
- Toegankelijkheid omvat toetsenbord, schermlezer, rustige beweging,
  neurodiversiteit en begrijpelijke lege/fouttoestanden.
- Een directe gespreklink, melding, widget of WorkOS-ingang hoeft niet de
  sociale tijdlijn of andere zware functies te laden.
- Observability bewijst beschikbaarheid, fouten en beleid zonder invasieve
  gebruikerstracking. Waarde en autonomie gaan boven schermtijd, dagelijkse
  terugkeer, advertentievertoningen en maximaal aantal interacties.
- Migratie is gefaseerd, herstelbaar en gegevensbehoudend. Oude routes of
  collecties verdwijnen pas na gedrags-, historie- en herstelbewijs.

## Fases en afsluitvoorwaarden

| Fase | Vereist resultaat | Bewijs vóór afsluiten |
|---|---|---|
| 1 Inventarisatie | Alle capabilities, routes, rollen en eigenaren in beeld | Behoudsmatrix en reproduceerbare risico's; bestandlijst alleen is onvoldoende |
| 2 Contextarchitectuur | Alles, Privé, Werk, Beste vrienden, Familie en eigen kringen | Elke contextinstelling en elke leesoppervlakte; geen autorisatie door selectie |
| 3 Universal Inbox | Contextgescheiden gesprekken met behouden historie | Paar-/organisatie-idempotentie, bestaande deeplinks, uittreding, paginering en retentie |
| 4 Publicatiebeleid | Eén maker en contract, verborgen scores, veilige vrijgave | Geen voortijdige directe of indirecte toegang; versie-/intrekkings- en tijdgrensproeven |
| 5 Eerlijke distributie | Eerste bereik, vrijwillige netwerkverspreiding, misbruikbeperking | Nieuwkomer zonder connecties, ontdubbeling, toestemming, private doelgroep en geen betaalde voorrang |
| 6 Sociale ervaring | Vijf onderdelen en productbrede contextschakelaar | Alle behouden functies, directe toegang, eindige edities, digitale rust en toegankelijkheid |
| 7 CURE en opschoning | Minder aantoonbare schuld zonder verschuiving | Regressie-, beveiligings-, migratie-, herstel- en performancemetingen op één kandidaat |

Iedere fase rapporteert CURE's drie afzonderlijke beoordelingen:
schuldreductie, architecturale consolidatie en veilige codeverwijdering.
Geen normen versoepelen, geen onafhankelijke kernen geforceerd samenvoegen,
geen verlies verbergen in een lager bestandental. Onderzoek zonder bewezen
reductie sluit de betreffende implementatiefase niet af.

Het programma eindigt pas als alle volgende productproeven slagen: een
nieuwkomer krijgt organisch bereik; vrijwillige waardering verspreidt alleen
geschikte openbare inhoud; publieke populariteitscijfers ontbreken overal;
uitgestelde media blijven voor anderen onbereikbaar; werk geeft geen
privétoegang; alle bestaande functies en integraties blijven werken; geen
dubbele communicatie- of publicatiekernen; Rahul respecteert context en
autorisatie; de tijdlijn eindigt natuurlijk; iedere implementatiefase
vermindert schuld en heeft passend CURE-bewijs. Lokale deelproeven zijn geen
kwalificatie van deze gehele lijst of toestemming voor productie.
