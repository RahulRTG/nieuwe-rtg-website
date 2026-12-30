# SCHOOL.md -- RTG Education OS

Het diepte-document van de wereld die vandaag "RTG School" heet: het schoolkanaal
van de RTFoundation plus de leerkant in de ledenapp. `PLATFORM.md` beschrijft het
wereldpatroon dat elke wereld krijgt, `GELD.md`, `LEVEN.md`, `LIFE.md` en
`CONCERN.md` zijn de zusterdocumenten, `LAT.md` zegt hoe er geschreven wordt.
Dit zegt wat deze wereld is, wat er al staat, en -- zwaarder wegend -- wat hij
nooit mag worden.

---

## 0. De kern, in een zin

> Magister en Somtoday zijn systemen waarin mensen **registreren wat er is
> gebeurd**. RTG School is een systeem dat **lesgeven, leren, organiseren en
> menselijke zorg voortdurend op elkaar afstemt**.

En daaruit volgt de regel die het hele ontwerp stuurt:

> **Registratie is een bijproduct, geen doel.** Wat een docent invoert, hoort te
> ontstaan uit wat hij toch al doet. Wat een leerling oefent, hoort te volgen uit
> wat hij vandaag nodig heeft. Wat een school vastlegt, hoort een besluit te zijn
> dat later nog uit te leggen is.

Wij winnen dus niet met "dat hebben wij ook, plus AI". Wij winnen -- als wij
winnen -- omdat de cirkel rond is: lesgeven → oefenen → begrijpen → meten →
fouten verklaren → herstellen → onthouden → docent informeren → volgende les
beter. In één systeem, in 114 talen, met de mens aan het stuur.

**Wat wij niet beweren.** Niet dat niemand ter wereld een van deze onderdelen
heeft. Dat is niet na te trekken en dus geen belofte maar een verkooppraatje.
Wat wel te bewijzen valt: deze combinatie, in Nederlandse schoolsoftware, in één
systeem, met per belofte een meting erbij (§7).

---

## 1. Dit is geen groen veld, en dat is het belangrijkste feit hier

Gemeten op 19 augustus 2026, na de schermenronde van deze dag.

| Wat er staat | Hoeveel | Waar |
|---|---|---|
| schooladministratie (server) | 104 modules, **272 endpoints** | `server/school/` |
| schermen | leraar, directie, gezin, campus, bibliotheek | `public/apps/schoolpartner*`, `public/apps/foundation/school*` |
| dekking | **287 van 287** endpoints verantwoord (273 met een scherm, 3 in OPEN) | `test/schoolschermen.test.js` |
| rollen en rechten | 15 rollen, recht per handeling, inzagejournaal met verplichte reden | `school/rollen.js` |
| leerstofmotor | **195 leerdoelen** (181 met eigen opgaven, 14 met een opdracht), 71 opgavengeneratoren, referentieniveaus 1F-4F | `kern/leerstof*.js` |
| de Fabric | voorkennisgraaf, meerdere uitlegvormen en een eigen meting per doel, gekeurd bij het opstarten | `kern/leerstof-fabric.js` |
| rekenen po | **48 doelen** groep 1-8, met voorkennis en 111 uitlegvarianten, doorlopend tot in het mbo | `kern/leerstof-data/rekenen-g*.js` |
| taal po | **30 doelen** groep 1-8, spelling uit woordbanken met een regel in plaats van vaste woordparen | `kern/leerstof-data/taal-g*.js` |
| het hele po | **111 doelen** over zeven vakken, elk met voorkennis en meer dan een uitleg | `kern/leerstof-data/` |
| vo t/m wo | **55 doelen** over twintig vakken; vmbo 15, havo 34, vwo 38, mbo 10, hbo 4, wo 5 | `kern/leerstof-data/vo-*.js`, `vervolg*.js` |
| de hele bibliotheek | **geen enkel leerdoel** put nog uit een handgeschreven vragenlijst; 333 uitlegvarianten | `test/leerfabric.test.js` |
| Proof of Learning | elke beheersing draagt haar bewijs; zes soorten, zelfgemeld telt minder, school bevestigt | `kern/onderwijs-bewijs.js`, `school/bewijs.js` |
| Memory Engine | herhaalmoment per behaald doel; drie vragen, reeks 2/7/21/60/180 dagen | `kern/onderwijs-geheugen.js`, `kern/leerstof-herhalen.js` |
| Misconception Graph | 18 denkpatronen uit het feit van de opgave; klasbeeld zonder wie | `kern/leerstof-denkfout.js`, `school/denkfout.js` |
| Daily Learning Guarantee | dagplan uit huiswerk, herhalingen en leerlijn; vijf stukken, niets bewaard | `kern/leerstof-dag.js`, `school/dag.js` |
| Attention OS en Teacher Flow | een lijst in drie bakken, les afronden in een handeling, lesgeheugen | `school/aandacht.js`, `school/les.js` |
| Vervanger en nieuwe docent | briefing zonder zorgdossier, waarneming met einddatum, vijf stappen | `school/instap.js`, `school/waarneming.js` |
| Taallaag en Family Bridge | vakbeleid met een harde regel, terugvertaling met betekeniscontrole, bon | `kern/taalbeleid.js`, `kern/betekenis.js`, `school/taalpoort.js` |
| Language Independence Test | dezelfde vraag opnieuw gesteld uit het feit; aanwijzing, geen label, niets bewaard | `kern/leerstof-taalvorm.js`, `kern/taalcheck.js`, `school/taalcheck.js` |
| No-Lost-Child | de keten na de hulplijn, escalatie zonder naam of tekst, twee keuzes na de knop | `kern/opvolging.js`, `school/opvolging.js` |
| Toets als meetinstrument | keuring vooraf op echte opgaven, spiegel achteraf met een ondergrens van vijf | `kern/toetsbouw.js`, `kern/toetsspiegel.js`, `school/toetskeuring.js` |
| Belasting | de dag van de leerling over klassen heen, de week van de docent, niets bewaard | `kern/belasting.js`, `school/belasting.js` |
| Overdracht en adapters | pakket per doel met een restlijst; vertaling naar vier standaarden, met wat ze niet kunnen en waar hun veldnamen vandaan komen | `kern/overdracht.js`, `kern/koppelvlak.js`, `kern/koppelvlak-kaarten.js`, `school/overdracht.js` |
| Overstap tussen RTG-scholen | geadresseerd pakket met een code, veertien dagen geldig, weg na ophalen | `school/overdracht.js` |
| onderwijsladder | 25 fasen po t/m wo, doorstroomkaart, leerpaspoort | `kern/onderwijs-ladder.js` |
| toetsmotor | verse opgaven per leerling, uitslag per leerdoel, cijfer = advies | `school/toets.js` |
| toetsen (bewijs) | 100 tests groen over 19 bestanden | `test/school*.test.js` |

En hier is het eerlijke deel: **de vorm is overal om, de diepte verschilt per
laag.** Geen enkel leerdoel put nog uit een handgeschreven vragenlijst: de
motor maakt zijn opgaven uit REGELS en TABELLEN -- 'cht' wordt fout 'gt',
twaalf provincies leveren vierentwintig vragen, twintig gedateerde
gebeurtenissen leveren honderden "wat-was-eerder"-vragen, en een formule met
twee gegevens levert er zoveel als er getallen zijn. Een leerlijn uitbreiden is
daarmee een regel erbij en geen vragen tellen.

Wat de diepte betreft: het basisonderwijs is af (111 doelen, zeven vakken,
groep 1 t/m 8). Het vo staat op 55 doelen over twintig vakken -- genoeg om de
kern van elk vak te oefenen, te weinig voor een volledig examenprogramma. Het
mbo, hbo en wo zijn het dunst (10, 4 en 5 doelen) en gaan over
beroepsvaardigheden in plaats van vakken.

Wie dit verkoopt, zegt dus: het basisonderwijs is compleet, het voortgezet
onderwijs dekt de kern, en het vervolgonderwijs is een begin.

> **De volgorde van dit document is daarom niet "wat bouwen we erbij" maar "wat
> moet er onder".** Elk hoofdstuk hierna hangt aan hoofdstuk 2. Zonder die laag
> zijn Student Twin, Memory Engine en Misconception Graph mooie woorden om een
> lege bibliotheek.

---

## 2. De Universal Learning Fabric -- één structuur voor elk vak

Niet per vak een systeem. Eén structuur, waar elk vak op draait:

```
Concept -> Skill -> Prerequisite -> Explanation -> Example -> Practice -> Assessment -> Evidence
```

Vandaag kent een leerdoel vier velden (`id`, `naam`, `les`, `gen`) en optioneel
`ref`. Dat is de kiem, en hij moet groeien naar:

| Veld | Wat het doet | Waarom het niet mag ontbreken |
|---|---|---|
| `id` | `breuken.optellen`, `oorzaak_gevolg.industrialisatie` | een leerdoel dat van naam verandert, verliest de geschiedenis van elk kind dat het haalde |
| `vereist` | welke concepten hieraan voorafgaan | zonder voorkennisgraaf is "hij snapt het niet" een dood spoor |
| `uitleg[]` | meer dan één representatie van hetzelfde doel | §5 |
| `oefening` | generator of itembank | een vaste vragenlijst is na drie keer een geheugenspel |
| `meting` | hoe je vaststelt dat het beheerst is | §6 |
| `bewijs[]` | waarop de beheersing berust | §6 |

**De harde eis: één id-ruimte voor alle vakken.** Wiskunde, geschiedenis, taal en
biologie hangen aan dezelfde structuur, anders krijgt elk vak zijn eigen motor en
is de belofte "elke leerling kan elke dag elk vak oefenen" een roosterprobleem in
plaats van een eigenschap.

---

## 3. De Student Twin -- niet wat een kind kan, maar wat het nú nodig heeft

Een percentage is geen beeld. De twin draagt acht dimensies:

| Dimensie | De vraag | Wat het verandert |
|---|---|---|
| Kennis | wat beheerst hij, welke voorkennis ontbreekt | de volgende stap |
| Retentie | wat dreigt weg te zakken | §4 |
| Strategie | welk foutpatroon komt terug | §5 |
| Tempo | hoeveel oefening is nodig | het dagbudget |
| Taal | begrijpt hij het concept of struikelt hij over de formulering | §8 |
| Zelfstandigheid | lukt het zonder hints | wanneer een mens erbij moet |
| Context | wat behandelt de klas nu | aansluiting op de les |
| Belasting | wat staat er vandaag al gepland | §10 |

Waar dit toe leidt is het punt. Niet: *Mila scoort 63% op breuken, hier zijn
twintig sommen.* Maar: *Mila beheerst het rekenconcept waarschijnlijk wel en
maakt fouten zodra de opgave talig wordt* -- en dan komt dezelfde rekentaak
terug **met taalondersteuning**, niet met meer sommen.

**Wat de twin niet is.** Geen risicoscore, geen uitvalvoorspelling, geen label
dat aan een kind blijft plakken. Wat eruit komt zijn factoren met hun rekensom
erbij, precies zoals `school/analyse-signalen.js` dat vandaag al doet. Zie §11.

---

## 4. De Memory Engine -- van leren-toets-vergeten naar leren-beheersen-onthouden

> **Gebouwd op 19 augustus 2026.** Elk behaald leerdoel draagt een
> herhaalmoment, wat terugkomt zijn drie korte vragen, en die lopen door
> dezelfde weg als een gewone oefensessie.

Schoolsoftware kijkt naar gisteren. Deze laag kijkt naar wat een leerling
**dreigt te vergeten**. Elke beheerste node krijgt een retentiestand en een
herhaalmoment; wat terugkomt zijn drie korte controlevragen, niet de hele les
opnieuw.

De regel eromheen: **herhalen is geen straf en geen achterstand.** Een
herhaalvraag ziet er in het scherm hetzelfde uit als een nieuwe vraag, en er
komt geen enkele markering bij die zegt "dit had je moeten weten".

**Die belofte staat in de weg zelf en niet in het scherm.** Een herhaalsessie
zet zichzelf in dezelfde sessieplek als een oefensessie en wordt beantwoord
door dezelfde functie; alleen het starten gaat langs een eigen route, en alleen
het einde loopt anders af. Er is met opzet geen `herhaal-antwoord`: een tweede
antwoordweg is precies de plek waar het verschil alsnog binnensluipt.

**En de server meldt niet hoe laat het is.** Wat openstaat komt terug als een
naam en een vak, zonder datum en zonder aantal dagen. Dat is geen keuze van het
scherm: er kan geen "je bent twaalf dagen te laat" op een scherm belanden omdat
het nergens vandaan te halen is. Wat nog moet komen draagt wel een datum -- een
vooruitzicht is geen verwijt.

**De reeks in dagen is 2, 7, 21, 60, 180.** Een geslaagde ophaling zet een
trede hoger; een mindere zet **een** trede terug en nooit naar nul, en laat het
doel binnenkort terugkomen. Wie het na twee maanden even kwijt is, begint niet
opnieuw bij af. Een leerdoel raak je door een mindere ronde niet kwijt, en er
wordt geen bewijs vastgelegd van wat er niet lukte: dit huis houdt geen dossier
bij van de missers van een kind.

**Wat je op school laat zien, hoef je thuis niet nog eens.** Bewijs van school
(een becijferde toets, een observatie) schuift het moment vooruit -- alleen
vooruit, want dit mag een herhaling nooit naar voren halen.

Twee dingen die eruit volgen. Een geslaagde herhaling na weken is **beter
bewijs** dan de eerste sessie, dus ze telt mee in Proof of Learning als een
eigen soort. En een leerdoel van vóór deze laag krijgt zijn eerste moment bij
de eerste keer kijken en niet met terugwerkende kracht: dat laatste zou een
leerling met honderd doelen op dag een honderd herhalingen geven, en dat is
precies de berg waar deze laag tegen bedoeld is.

---

## 5. De Misconception Graph -- een fout is geen fout maar een denkfout

> **Gebouwd op 19 augustus 2026.** Achttien denkpatronen, geduid uit het feit
> van de opgave; de leerling krijgt de duiding en meteen een andere uitleg, de
> klas krijgt de telling zonder wie.

`antwoord = fout` is de armste vorm van informatie die een schoolsysteem kan
bewaren. Rijker: **welk denkpatroon** leidde ertoe.

```
maal.plus-in-plaats-van-maal   -- 3 x 7 = 10: opgeteld in plaats van vermenigvuldigd
breuken.noemer-opgeteld        -- 1/3 + 1/3 = 2/6: de noemer meegeteld
eenheden.niet-omgerekend       -- 1 meter = 1 centimeter: het getal laten staan
dt.t-vergeten                  -- hij ___ met de kale stam
```

**Hoe dit werkt zonder te raden.** Een opgave draagt sinds deze laag een
*feit*: de bouwstenen waaruit hij is gemaakt (de twee getallen, de bewerking,
de noemer, de eenheid). Dat feit blijft op de server -- de client krijgt alleen
de vraag -- en daarmee is een fout antwoord narekenbaar te duiden. Geen model,
geen gok: 3 x 7 met antwoord 10 **is** 3 + 7, en anders zeggen we niets.

**Liever niets dan een gok.** Past een fout op geen enkele regel, dan is het
gewoon een fout en staat er niets extra's. Een verzonnen denkfout is erger dan
geen: hij stuurt een kind een verkeerde uitleg in. Een specifieke duiding gaat
bovendien altijd vóór een algemene -- 3 x 7 = 5 is geen telfout maar een plus.

**Twee keer hetzelfde weegt zwaarder dan ontbrekende voorkennis.** Wie binnen
één sessie twee keer hetzelfde denkt, mist geen bouwsteen maar heeft een stap
anders geleerd; dan wijst het advies daarheen in plaats van naar de leerlijn
eronder.

Wat dat oplevert is niet een cijfer maar een les: *dit denkpatroon is deze week
elf keer langsgekomen bij dit leerdoel.* Daar hoort een klassikale mini-uitleg
bij -- en die maakt de docent beter, in plaats van hem te vervangen. Een patroon
dat de leraar heeft besproken verdwijnt uit het overzicht; dat is geen
opruimknop maar de werkwijze, want een berg oude signalen betekent niets meer.

**Geteld en niet bijgehouden wie.** In de klas staat per leerdoel per denkfout
een aantal en een laatste datum, en verder niets: geen leerlingsleutel, geen
lijst, geen weg terug naar een kind. Daarom staat er "elf keer" en niet "elf
van de zesentwintig leerlingen" -- dat laatste vraagt om identiteit, en die
wordt hier niet vastgelegd. De prijs is dat een leraar niet ziet wie het was;
de winst is dat niemand het ooit kan opvragen. De toets meet dat op de
**opslag** en niet op het antwoord, want een sleutel die stil in de database
belandt is precies wat een dossier van de missers van een kind zou worden.

Daaraan vast zit **Explain Differently**: hetzelfde leerdoel, andere
representatie. Eenvoudiger, visueel, stap voor stap, als praktijkvoorbeeld, als
verhaal, met analogie, in de thuistaal, tweetalig, of juist een niveau hoger.
Het leerdoel verandert niet; de weg ernaartoe wel. Dat is een sterker gebruik
van generatieve AI dan een chatbot naast het scherm.

---

## 5b. De Daily Learning Guarantee -- elke dag weet je waar je staat

> **Gebouwd op 19 augustus 2026.** Een dagplan uit wat er al is, begrensd op
> vijf stukken, met per stuk de reden erbij -- en er wordt niets van bewaard.

Deze laag verzint niets nieuws; ze brengt bij elkaar wat §2 tot en met §5
hebben opgeleverd. Wat er in een dag komt:

1. **wat de school vroeg** -- huiswerk met een leerdoel, van een mens die deze
   klas kent, en dat weegt zwaarder dan wat de motor zelf voorstelt;
2. **wat terugkomt** -- de openstaande herhalingen uit §4;
3. **waar je gebleven bent** -- het eerste doel in je leerlijn dat nog open
   staat en waarvan de voorkennis wél af is.

**De garantie is niet "er is altijd werk" maar "je weet altijd waar je
staat".** Een leerling zonder fase krijgt de ladder te zien in plaats van een
lege lijst; een leerling die zijn fase rond heeft, krijgt dat te horen met de
volgende trede erbij. En een kind dat de school in een klas heeft geplaatst
zonder ooit zelf een fase te kiezen, draait op de fase van de klas -- juist die
leerling zou anders alleen huiswerk zien, en juist voor hem is dit bedoeld.

**Er wordt niets bewaard, en dat kan ook niet.** `kern/leerstof-dag.js` krijgt
geen `db` en geen `save` mee. Dat is geen vergetelheid maar het ontwerp: een
plan dat je niet kunt opslaan, kun je later ook niet stiekem laten tellen. Geen
reeks, geen "vijf dagen achter elkaar", geen percentage af, geen lijst van wat
een kind niet heeft gedaan. Zo'n teller is het verslavende patroon dat dit huis
niet bouwt, en hij zou bovendien over de 18+-grens van de progressielaag heen
stappen.

**Het is een voorstel en het is begrensd.** Wie veertig herhalingen open heeft
staan, ziet er geen veertig: een berg is geen plan, en de rest komt vanzelf een
andere dag. Elk stuk draagt zijn reden in gewone taal, zodat het een uitnodiging
is en geen bevel van een machine. De vijf is een belofte en geen instelling --
hem verhogen laat een toets zakken, zodat iemand er nog een keer over nadenkt.

Wat er bewust **niet** in staat: een doel waarvan de voorkennis nog open is
(dat is precies de opgave waar een kind op vastloopt zonder te weten waarom),
en tijdsdruk die wij verzinnen. Een deadline van de leraar staat er zoals hij
is, zonder aftelklok.

---

## 6. Proof of Learning -- waarom denkt RTG dat ik dit kan?

> **Gebouwd op 19 augustus 2026.** Elk behaald leerdoel draagt zijn bewijs, de
> leerling kan het opvragen, en een becijferde schooltoets landt vanzelf in het
> paspoort. Wat hieronder staat is dus geen plan meer maar de beschrijving van
> wat er draait.

`mastered = true` is een bewering. Een bewering hoort bewijs te dragen:

```
leerdoel breuken.optellen -> beheersing STERK
  4 oefensessies (laatste 3 dagen geleden)
  2 docentobservaties
  1 toets (SO, 8 van 10)
  1 praktijkopdracht
```

Elke leerling kan dat opvragen -- letterlijk de vraag "waarom denkt RTG dat ik
dit kan?" -- en elke docent ook. Dat sluit aan op de bewijsarchitectuur die dit
huis al draagt (`BEWIJS.md`, `BEWIJSMATRIX.json`): een claim zonder bewijs is
hier geen claim.

**Vijf soorten bewijs, en niet alles weegt even zwaar.** Een oefensessie, een
oefen-huiswerk en een praktijkopdracht meld je zelf; een toets en een
observatie komen van school, met de naam van wie het zag. Alleen met
bevestiging van buiten je eigen sessies kan een beheersing **sterk** worden --
anders is "bevestigd door school" een vinkje dat iedereen zelf zet. De server
weigert een leerling die zichzelf een toets toekent.

**Wat sterk maakt is onafhankelijkheid, geen hoeveelheid.** Twee bevestigingen
van school (een toets en een observatie) wegen zwaarder dan drie eigen
oefensessies achter elkaar: die kunnen alle drie op dezelfde goede dag vallen.

**En er komt geen getal uit.** De beheersing is een woord -- enkel, stevig,
sterk -- met de telling erbij. Geen percentage, geen vergelijking, geen
ranglijst; het woord wordt bovendien niet opgeslagen maar telkens uit het
bewijs afgeleid, want een opgeslagen oordeel raakt los van waar het op stoelde.

Twee dingen die daaruit volgen:

- **Learning Recovery.** Een onvoldoende is geen eindpunt maar een lijst
  ontbrekende bouwstenen: *je mist er drie, twaalf minuten vandaag, acht
  donderdag, controle vrijdag.* Niet het hele hoofdstuk opnieuw.
- **Algorithmic Appeal.** Een leerling mag een aanbeveling betwisten. "Ik kan
  dit al" leidt tot een korte beheersingscheck van vijf vragen, en bij goed
  resultaat schuift de twin op. Een algoritme dat iemand eeuwig laag houdt, is
  geen onderwijs maar een gevangenis.

---

## 7. Wat wij beloven, en waarmee wij het meten

Geen belofte zonder meting. Dit is de lijst waarop RTG School afgerekend mag
worden -- door de school, door ons, door een toezichthouder.

| Belofte | Meting | Vandaag |
|---|---|---|
| Elke leerling kan elke schooldag elk actief vak oefenen | dekkingsmeter: vakken met minstens één oefenbaar leerdoel per fase | **ja** voor po en vo; mbo t/m wo dun |
| Een oefening is nooit na drie keer een geheugenspel | geen enkel leerdoel put uit een vaste vragenlijst | **ja**, hele bibliotheek (`test/leerfabric.test.js`) |
| Een leerdoel staat op precies één plek | de bibliotheek gooit bij een dubbele id | **ja** (`kern/leerstof-bibliotheek.js`) |
| Beheersing draagt altijd haar bewijs | elk behaald doel heeft bewijsregels; een leerling kan ze opvragen | **ja** (`test/bewijs.test.js`) |
| Een leerling bevestigt zichzelf niet | toets en observatie alleen via school | **ja**, met mutatie beproefd |
| Een herhaalvraag ziet eruit als een nieuwe vraag | zelfde kaart, zelfde antwoordroute; geen tweede weg | **ja** (`test/schoolschermen.test.js`) |
| Herhalen meldt nooit hoe laat je bent | de open lijst draagt geen datum en geen achterstand | **ja**, met mutatie beproefd |
| Een mindere herhaling wist niets | leerdoel blijft staan, reeks valt EEN trede terug | **ja** (`test/geheugen.test.js`) |
| Een denkfout wordt nooit gegokt | past niets, dan zegt de server niets | **ja** (`test/denkfout.test.js`) |
| De klas telt patronen zonder wie | opslagvorm is aantal + datum, meer niet | **ja**, op de opslag met mutatie beproefd |
| Het feit van een opgave verlaat de server niet | met de bouwstenen is het antwoord uit te rekenen | **ja** (`test/denkfout.test.js`) |
| Een ingeschreven leerling weet elke dag wat er klaarstaat | dagplan levert minstens een stuk zolang er iets open is | **ja** (`test/dagplan.test.js`) |
| Een dagplan telt nooit over dagen heen | de module krijgt geen db en geen save | **ja**, met mutatie beproefd |
| Een dagplan is hoogstens vijf stukken | harde bovengrens in de toets, niet de constante zelf | **ja**, met mutatie beproefd |
| De werklijst van een leraar noemt geen kind | geen naam, geen sleutel, geen tekst van een melding | **ja**, met mutatie beproefd |
| Niemands tempo wordt gemeten | de aandachtslijst schrijft niets weg | **ja** (`test/teacherflow.test.js`) |
| Een les rondt zichzelf niet af | bevestiging en naam verplicht, anders 400 | **ja**, met mutatie beproefd |
| Een lesverslag draagt alleen de telling | vaste lijst velden, op de opslag getoetst | **ja**, met mutatie beproefd |
| Een vervanger ziet geen zorgdossier | de vorm van de briefing ligt vast | **ja**, met mutatie beproefd |
| Een waarneming verloopt | na de einddatum staat een invaller overal buiten; de klas zonder docent staat op het dashboard | **ja** (`test/instap.test.js`), met de klok vooruit |
| Een nieuwe docent krijgt er nooit meer dan vijf | alle standen nagerekend, geen afkapgrens | **ja**, met mutatie beproefd |
| Een taalvak kan nooit volledig vertaald | het maximum staat in de kern, niet in een instelling | **ja**, met mutatie beproefd |
| Een teruggezette keuze wordt gemeld | het antwoord noemt het vak en de reden | **ja**, met mutatie beproefd |
| Verschoven betekenis houdt een bericht tegen | ontkenning, verplichting, getal en datum geteld | **ja**, met mutatie beproefd |
| Geen bonnetje, geen bericht | elk verstuurd bericht draagt model, gebruik en naam | **ja** (`test/taallaag.test.js`) |
| De bewaking weegt de inhoud nooit | zelfde melding met en zonder tekst geeft hetzelfde oordeel | **ja**, met mutatie beproefd |
| Een onbeantwoorde hulpvraag escaleert | acuut na twee uur, anders na een schooldag | **ja** (`test/opvolging.test.js`) |
| Een escalatie wijst niet terug naar een kind | vaste lijst velden, los getoetst | **ja**, met mutatie beproefd |
| Afronden kan niet zonder dat iemand keek | 409 zolang er geen gezien-moment is | **ja**, met mutatie beproefd |
| De keuring verandert niets aan een toets | ze geeft opmerkingen terug, geen toets | **ja** (`test/toetskeuring.test.js`) |
| Talige zwaarte telt bij een zaakvak, niet bij taal | de knip komt uit het taalbeleid | **ja**, met mutatie beproefd |
| Onder vijf gemaakte toetsen geen spiegel | hard getal in de toets, niet de constante | **ja**, met mutatie beproefd |
| De spiegel noemt geen leerling | vaste sleutelverzameling per leerdoel | **ja**, met mutatie beproefd |
| De dag van een kind telt over klassen heen | werk uit andere klassen telt mee in het klasbeeld | **ja**, met mutatie beproefd |
| Van elders komt alleen een aantal | de weekweergave draagt geen vaknaam en geen titel | **ja**, met mutatie beproefd |
| Het advies gaat over verplaatsen | geen woord over sneller of achterstand | **ja**, met mutatie beproefd |
| Zorg gaat ook met toestemming niet mee | 'nooit' kent geen vinkje | **ja**, met mutatie beproefd |
| Een pakket zegt wat er niet in zit | weggelaten-lijst met een reden per gegeven | **ja**, met mutatie beproefd |
| Ons model groeit niet mee met een koppelvlak | onbekend veld van buiten wordt geweigerd en gemeld | **ja**, met mutatie beproefd |
| Elke standaard zegt wat hij niet kan | kanNiet-lijst per standaard, ook op het scherm | **ja**, met mutatie beproefd |
| Elke veldnaam zegt waar hij vandaan komt | staat per veld (bevestigd/onbevestigd), bron per standaard, en geen derde staat | **ja**, met mutatie beproefd |
| Een onbevestigde veldnaam reist nooit zonder etiket | `bevestigd`, `onbevestigd` en een waarschuwing in elk antwoord, en op het scherm | **ja**, met mutatie beproefd |
| Een vertaalde opgave houdt hetzelfde antwoord | de vraag wordt opnieuw gesteld uit het feit | **ja** (`test/taalcheck.test.js`) |
| De taalvergelijking draait niet bij een taalvak | poort uit het taalbeleid, met uitleg | **ja**, met mutatie beproefd |
| Bij dezelfde zin trekt de test zich terug | een kale som heeft geen taal om over te struikelen | **ja**, met mutatie beproefd |
| Er komt geen etiket uit | woord "lijkt", geen niveau, niets opgeslagen | **ja**, met mutatie beproefd |
| Een pakket is geadresseerd | een andere school krijgt 403 | **ja**, met mutatie beproefd |
| Een pakket verloopt binnen twee weken | venster getoetst, niet alleen "in de toekomst" | **ja**, met mutatie beproefd |
| Na ophalen is het weg bij de verzender | tweede poging geeft 404 | **ja**, met mutatie beproefd |
| Zorg overleeft een echte overstap niet | met een gevuld zorgdossier getoetst | **ja** (`test/overdracht.test.js`) |
| Een leerdoel-id verandert nooit | registertoets op de bestaande ids | **ja** (`test/leerfabric.test.js`) |
| Een opgave verklapt nooit haar eigen antwoord | generatortoets over alle leerdoelen | **ja** -- ving bij het schrijven twee echte gevallen |
| Presentie van een les staat binnen 30 seconden | handelingen geteld + server gebenchmarkt (`test/presentiemeting.test.js`) | **deels**: het scherm is uitzonderingsgestuurd (iedereen staat op aanwezig), dus een klas van 30 met 2 afwezigen kost **3 handelingen** in plaats van 31, en de server schrijft die klas in **enkele milliseconden** weg -- ruim binnen zijn deel van de 30 seconden. Wat de mens kost is **ongemeten**: er is nooit een leraar mee geklokt |
| Geen zorgtoegang zonder doel en reden | invariant + toets | **ja** (`test/schoolenterprise.test.js`) |
| Een rapport bereikt het gezin alleen na menselijke vaststelling | invariant + toets | **ja** (`test/schoolbeeld.test.js`) |
| AI stelt nooit zelfstandig een schooladvies vast | policytoets + mutatie | **ja** sinds 20 augustus 2026: de grens staat op een plek (`kern/schooladvies.js`) en elke paduitspraak hangt eraan, met mutatie beproefd |
| Er staat bij wie beslist, met naam | elke adviessoort noemt een aanspreekbare partij | **ja**, en nooit RTG of de AI (`test/schooladvies.test.js`) |
| Een AI-tekst die iets vaststelt wordt gemeld | keuring op besluitende zinsdelen | **ja** -- de tekst wordt gemeld, niet stil bijgeschaafd |
| Geen hulpvraag raakt zoek | SLA + opvolgbewijs | **ja** sinds 19 augustus 2026 (`test/opvolging.test.js`), met mutatie beproefd |
| 114 talen | vertaaldekking, gerekend uit de tabel zelf | **dekking ja** (`test/taaldekking.test.js`): 114 talen in het register, 113 van de 113 doeltalen met alle 30 kernwoorden; **kwaliteit ongemeten** -- er is nog nooit een spreker langs deze tabel gelopen |
| Elk endpoint heeft een scherm | registertoets | **ja**, 287 van 287 (gemeten 30 december 2026; 273 met een scherm, 3 met naam en reden in OPEN -- zie test/schoolschermen.test.js) |
| Een leerling ziet vooraf waarop wordt gelet | rubric in het antwoord vóór het inleveren | **ja** (`test/schoollesruimte.test.js`) |
| Anoniem beoordelen lekt geen naam | geen naam en geen sleutel in lijst of inzending tot het oordeel er is | **ja** (`test/schoollesruimte.test.js`) |
| Feedback van een klasgenoot gaat eerst langs de leraar | niets bereikt een leerling vóór de vrijgave | **ja** (`test/schoollesruimte.test.js`) |
| De tijd van een toets loopt op de server | herstart met een verzette klok | **ja** (`test/schoollesruimte.test.js`) |
| Een gat in het leerplan valt op | elk leerdoel van een jaar om beurten weggehaald, en precies dat doel wordt gemeld | **ja**, tegen de leerlijn van RTG en niet tegen de wettelijke kerndoelen (`test/schoolleerplan.test.js`) |
| Een gat tegenover de kerndoelen valt op | les, oefening en toets om beurten weggehaald, en precies die schakel wordt gemeld | **ja**, voor rekenen en wiskunde in het basisonderwijs; de koppeling is een voorstel (`test/schoolofficieel.test.js`) |

Wie een belofte toevoegt zonder meting, voegt geen belofte toe maar een risico.

---

## 8. De taallaag -- leren ondanks een taalbarrière, zonder het Nederlands weg te nemen

> **Gebouwd op 19 augustus 2026.** Het vakbeleid met de harde regel, de poort
> naar het gezin met de terugvertaling en het bonnetje, en de Language
> Independence Test -- zie het eind van deze paragraaf.

Niet overal een vertaalknop. Elke inhoudseenheid draagt een canonieke vorm plus
representaties per taal, en de school stelt de regel in:

- bij **Nederlands** geen volledige vertaling -- dan meet je niet meer wat je
  wilt meten;
- bij **wiskunde en natuurkunde** thuistaalondersteuning toegestaan -- daar meet
  je het concept.

Dat onderscheid is het hele punt: **taal leren** is iets anders dan **leren
ondanks een taalbarrière**.

Daaraan vast twee dingen:

- **Language Independence Test.** Scoort een leerling slecht op natuurkunde in
  het Nederlands, dan komt dezelfde conceptuele vraag terug met beperkte
  thuistaalondersteuning. Wordt het antwoord dan goed, dan luidt de conclusie:
  *taalondersteuning lijkt hier relevanter dan extra natuurkunde-instructie.*
  Een aanwijzing voor een gesprek, geen diagnose, en nooit een label.
- **Meaning preservation in oudercommunicatie.** Bij gevoelige berichten ziet de
  docent vóór verzenden de terugvertaling, met de betekenisverschillen
  gemarkeerd: *"moet aanwezig zijn" kwam terug als "zou aanwezig moeten zijn".*

### Wat er van deze paragraaf staat, en onder welke grenzen

**Drie standen van steun, en het Nederlands verdwijnt nooit.** *Volledig* (les
en uitleg mogen in de thuistaal ernaast), *instructie* (alleen de vraagstelling
mag mee; de te meten inhoud blijft Nederlands) en *geen*. Steun staat er altijd
NAAST en vervangt niets: naast elkaar lezen is precies hoe je een taal erbij
leert.

**De harde regel is geen instelling.** Een school mag dit beleid aanpassen --
scholen verschillen, en wie hier lesgeeft weet beter wat zijn kinderen nodig
hebben. Maar bij een taalvak kan het nooit op *volledig*. Dat is de meting zelf:
een school die dat aanzet, meet vanaf dat moment niets meer en merkt het pas bij
het examen. Vandaar dat de regel in de kern staat en niet in een schermpje met
een schuifje, en dat het opslaan de keuze al terugzet. Een onbekend vak valt
terug op *instructie*: een vak dat we niet kennen kan een taalvak zijn.

**Terugzetten gebeurt hardop.** Wordt een keuze bijgesteld, dan zegt het
antwoord welk vak en waarom. Stil bijstellen is erger dan weigeren: dan denkt
een school dat het aanstaat.

**Meaning preservation is een telling en geen oordeel.** Vier dingen mogen er
nooit uit vallen, en dat zijn precies de vier waar het misgaat: een ontkenning
(*niet, geen, nooit*), een verplichting (*moet* dat terugkomt als *zou moeten*),
een getal (12,50 dat 1250 wordt) en een datum. De controle vergelijkt het
origineel met de terugvertaling en telt; ze kan niet hallucineren en ze werkt
ook zonder model.

Dat laatste is opzet. **Een model laten beoordelen of een vertaling klopt, is
het probleem met zichzelf laten nakijken**: dezelfde soort fout die de vertaling
maakte, maakt de beoordeling. Wat de telling niet kan is nuance beoordelen --
daarvoor is de mens er, en die is hier het sluitstuk en geen formaliteit.

**Geen bonnetje, geen bericht** (grens 5). Elk vertaald bericht dat een gezin
bereikt draagt een bon: welk model, welke gegevens wél en welke expliciet níét,
wanneer, en op wiens naam. De vertaal-AI ziet alleen de tekst -- geen kindnaam,
geen dossier, geen klas (grens 4) -- en dat staat op diezelfde bon. Verschuift
er iets in een ontkenning, verplichting, getal of datum, dan is bevestigen niet
genoeg: dan zegt de docent apart dat hij het gezien heeft. En is er geen
vertaling te maken, dan gebeurt er niets stils: het bericht gaat niet "maar toch
even" in het Nederlands de deur uit.

**De Language Independence Test, gebouwd op 19 augustus 2026.** Hij vraagt om
dezelfde conceptuele vraag in een tweede taal, en dat kan niet met een vertaler:
een half vertaalde som is een andere som. Het kan wel met het **feit** dat een
opgave sinds §5 al draagt -- de bouwstenen waaruit hij is gemaakt. Daaruit wordt
de vraag in de andere taal **opnieuw gesteld**, en het antwoord verandert niet,
want dat volgt uit de bouwstenen en niet uit de zin.

Drie vragen in het Nederlands, dezelfde drie opnieuw gesteld in de thuistaal.
Gaat het dan wel goed, dan luidt de uitkomst: *"in de eigen taal ging het beter;
taalondersteuning lijkt hier relevanter dan extra instructie op de stof zelf."*

**En daar houdt het op.** Het is een aanwijzing voor een gesprek: een zin met
"lijkt" erin, zonder taalniveau, zonder score en zonder etiket. Er wordt niets
opgeslagen -- `kern/taalcheck.js` en `school/taalcheck.js` schrijven niet -- want
wat je niet kunt bewaren, kan later niet aan een kind blijven plakken. Bij een
taalvak draait de test niet: daar zou hij de meting weghalen.

**En er is een geval waarin hij zich terugtrekt terwijl het technisch wél kan:
als de vraag in beide talen dezelfde is.** "7 x 7 =" heeft geen taal, dus een
kind dat daarop struikelt struikelt niet over de zin. De vergelijking zou dan
twee keer hetzelfde meten en er tóch een conclusie uit trekken -- precies de
schijnzekerheid waar deze paragraaf tegen bedoeld is. Dat maakt de test smal:
hij werkt bij opgaven die iets vertellen (procenten, eenheden, afronden,
temperatuur, delen met rest) en niet bij kale sommen. Acht leerdoelen, gemeten,
en dat aantal groeit met elke opgavevorm die een zin heeft.

**Nederlands en Engels zijn nagelopen; andere talen niet.** Voor een taal die er
niet staat komt er null uit en geen half werk. Die horen erbij te komen met
iemand die ze spreekt, niet met een gok -- dezelfde regel als bij de leerlijnen:
liever een lege plek dan een lege belofte.
  De docent corrigeert vóór verzending. Een vertaal-API zonder terugblik is bij
  leerplicht en zorg te gevaarlijk.
- **Family Bridge.** Een ouder die geen Nederlands spreekt moet vanaf dag één
  zelfstandig kunnen ziekmelden, toestemming geven, een gesprek plannen, een
  rapport lezen, een factuur begrijpen en een bericht beantwoorden -- en alles
  komt in het Nederlands terug bij het personeel.

---

## 9. Teacher Flow -- bijna geen administratie tijdens een les

> **Gebouwd op 19 augustus 2026.** Het Attention OS (een lijst in drie bakken),
> de les afronden in een handeling, het lesgeheugen dat terugkomt bij dezelfde
> leerstof, en de twee mensen die hier voor het eerst staan: de vervanger en de
> nieuwe docent.

Doelstelling, hard: **een docent voert tijdens een normale les vrijwel niets in.**
De les opent zichzelf, de klas staat aanwezig, hij tikt alleen de afwijkingen.
Leerdoelen en oefeningen staan klaar, werk stroomt binnen, foutpatronen worden
gegroepeerd. Aan het eind één vraag -- *les afronden?* -- met een concept van
aanwezigheid, behandelde leerdoelen, materiaal, voortgang en vervolgactie, en één
handeling: bevestigen.

Daaromheen:

- **Teaching Memory.** Volgend jaar dezelfde les: *vorig jaar liep 3B vast bij
  onderdeel C; uitleg B werkte beter dan A; vraag 17 bleek moeilijker dan
  bedoeld.* Niet alleen het kind leert; de les leert.
- **Institutional Memory.** Personeel vertrekt en neemt normaal een berg
  operationele kennis mee. Bewaard worden curriculumkeuzes, lesverbeteringen,
  toetskwaliteit, interventies en procesafspraken -- met besluit, eigenaar,
  datum en bewijs. Geen vrije AI-samenvattingen over mensen, en geen roddel.
- **Substitute Teacher Mode.** Docent ziek om 07:42: de vervanger opent het
  scherm en krijgt de les, het materiaal en het strikt noodzakelijke -- geen
  zorgdossier, tenzij expliciet noodzakelijk én toegestaan.
- **New Teacher Autopilot.** Een nieuwe docent krijgt vijf dingen, niet
  vijfhonderd. De rest komt als hij eraan toe is.
- **Attention OS.** Eén lijst per dag: nu / voor het eind van de dag / kan
  wachten. Geen 57 meldingen uit vijf hoeken van hetzelfde systeem.

### Wat er van deze paragraaf staat, en onder welke grenzen

**De indeling komt uit een regel en niet uit een gevoel.** Wat in *nu* staat,
staat daar omdat een kind de hulplijn heeft gebruikt en zei dat het niet kan
wachten, of omdat de klas vandaag nog niet is afgetekend. Niet omdat iets rood
mag kleuren.

**Eén regel per soort, met het aantal erbij.** Twaalf niet-becijferde toetsen
zijn één taak en geen twaalf taken. Dat is het verschil tussen een lijst en een
inbox.

**Er staat niets over een kind in.** Een regel zegt wát er wacht en hoevéél, en
wijst naar het scherm waar het hoort -- geen namen, geen tekst van een melding.
Een aandachtslijst die de noodkreet van een kind citeert, wordt gelezen door
iedereen die over een schouder meekijkt. De hulpvraag zelf staat achter de knop,
op het scherm dat ervoor is.

**Er wordt niets bewaard.** `school/aandacht.js` schrijft niet; de lijst wordt
telkens uitgerekend. Er is dus geen geschiedenis van hoe snel een leraar zijn
lijst leegwerkt, en die kan er later ook niet stilletjes bij komen -- grens 8:
werkdruk is hulp, geen beoordeling.

**Het afronden is één handeling, door een mens.** Het concept komt uit wat er
vandaag toch al gebeurde: de presentie, de leerdoelen die aan de orde waren, de
denkpatronen van vandaag. Zonder bevestiging én een naam gebeurt er niets --
dezelfde regel als bij het rapport.

**Een lesverslag gaat over de les en niet over kinderen.** Van de presentie gaat
alleen de *telling* mee; er komt geen leerlingsleutel en geen naam in. Wie er
was, staat in de presentielijst en hoort niet in een verslag dat jaren blijft
liggen. De vorm van dat verslag staat als lijst velden in de code en wordt op de
**opslag** getoetst, niet op wat een scherm ervan terugkrijgt.

**De vervanger krijgt de klas en verder niets.** De briefing draagt de klas, de
namen (zonder naam kun je niemand aanspreken en geen presentie aftekenen), wat
er vandaag speelt, het materiaal met een tweede uitleg erbij, en wat eerdere
lessen erover schreven -- juist hij heeft daaraan wat, want hij kent de klas
niet. Geen zorgdossier, geen incidenten, geen gezinssituatie: grens 4, de Child
Context Firewall. En de briefing **zegt zelf wat er niet in staat**, want een
vervanger die denkt dat hij alles ziet, gaat ervan uit dat er niets speelt --
en dat is precies het moment waarop een kind tussen wal en schip valt. De vorm
van die briefing ligt vast als een lijst velden en wordt daarop getoetst; er een
zorgveld bij zetten laat een toets zakken.

**Een waarneming verloopt vanzelf.** Een overname zonder einddatum is een tweede
vaste leraar via de achterdeur: ze begint als "even invallen bij ziekte" en
staat er een half jaar later nog. Veertien dagen als niemand iets zegt, negentig
als maximum; personeelszaken kiest de termijn op het scherm. Wie er nu voor de
klas staat, staat op één plek (`school/waarneming.js`). De poort van de klas, het
belkanaal, het beginscherm, de werkdruk, de briefing, de online les en het
dashboard vragen het daar: na de einddatum staat een invaller overal buiten.

**Dat een vervanging vanzelf stopt, mag niet ongemerkt gaan.** Het dashboard
meldt een klas zonder docent: nu, of vanaf drie dagen voordat de lopende
vervanging stopt terwijl de eigen docent er dan nog niet is. Een docent die van
school is telt als afwezig, en een vervanger die zelf ziek is telt niet als
vervanger. Het noemt de klas en de datum, en niet wie er afwezig is of waarom.
Verlof zonder einddatum loopt door tot de docent zelf zegt dat hij er weer is.

**Vijf dingen is geen afkapgrens maar een eigenschap.** De nieuwe docent krijgt
hoogstens vijf stappen omdat er maar vijf dingen tegelijk waar kunnen zijn --
niet omdat er bij vijf wordt afgekapt. Dat verschil is het hele punt: een
afkapgrens verbergt dat er een zesde bijkwam, en de toets loopt daarom álle
standen langs en rekent het maximum na. Wat af is valt weg, en er wordt niets
opgeslagen: geen voortgangsbalk en geen "3 van de 5 voltooid", want dat zou een
prestatiemeter op een mens zijn (grens 8).

**Teaching Memory staat vóór het afronden, niet erna.** Wie deze stof gaat
geven, ziet wat eerdere lessen erover hebben opgeschreven -- wat werkte, waar
het vastliep, door wie en wanneer. Daar heb je iets aan vóór de les, niet na
afloop. En het staat op de school en niet in een kladblok dat vertrekt als de
docent vertrekt: dat is het punt van Institutional Memory.

---

## 10. Toetsen als vak -- Assessment Compiler, Fairness Engine, Fingerprint

> **Gebouwd op 19 augustus 2026.** De keuring vooraf (dekking, vorm, overlap,
> tijd, taalbelasting), de spiegel achteraf met een ondergrens van vijf, en de
> belasting: de donderdag van de leerling en de week van de docent.

De docent zegt niet "maak dertig vragen" maar *ik wil betrouwbaar meten of 2 havo
doelen A t/m F beheerst.* Daarop controleert de compiler dekking,
moeilijkheidsverdeling, vraagvormen, verwachte tijd, taalbelasting, itemoverlap
en toegankelijkheid -- en zegt bijvoorbeeld: *deze toets meet doel E
onvoldoende.* AI is hier geen vraaggenerator maar een toetsconstructeur.

**Fairness Engine.** Een natuurkundevraag die vooral taalvaardigheid meet, is een
kapotte vraag. Het systeem markeert onnodige taalcomplexiteit en niet-noodzakelijke
culturele context; de docent beslist.

**Assessment Fingerprint.** Na afname krijgt niet alleen de leerling een uitslag
maar ook de toets zelf: p-waarde per vraag, onderscheidend vermogen, onverwachte
foutpatronen, mogelijke dubbelzinnigheid. Zo wordt de toetsbank elk jaar
aantoonbaar beter in plaats van elk jaar ouder.

### Wat er van deze paragraaf staat, en onder welke grenzen

**De compiler bouwt niet, hij keurt.** Er wordt niets automatisch bijgemaakt,
verwijderd of herschreven. Elke opmerking zegt wat er aan de hand is én wat het
kost om het te verhelpen; de docent beslist. Dat is niet uit voorzichtigheid: een
toets is een besluit over kinderen, en een besluit hoort een eigenaar te hebben.

**Ze oordeelt over de echte vraag.** De keuring trekt een paar opgaven uit
dezelfde generator die de toets straks gebruikt. Oordelen over een aanname in
plaats van over de vraag die er komt, is oordelen over niets.

**De Fairness Engine hangt aan het taalbeleid en niet aan een eigen lijst.** Een
talig zware vraag is bij een zaakvak een probleem en bij een taalvak de opgave --
dat onderscheid komt uit `kern/taalbeleid.js` (§8), zodat de twee niet uit elkaar
lopen. Culturele context wordt genoemd maar nooit verwijderd: soms is het precies
de bedoeling, en een compleet cultuurregister bestaat niet. Doen alsof het wel
bestaat is erger dan een korte, herkenbare lijst.

**De spiegel zegt niets onder vijf gemaakte toetsen.** Niet alleen omdat het
statistisch zwak is, maar omdat "de p-waarde van deze toets" bij een klas van één
de uitslag van dát kind ís, met een ander etiket erop. Een getal over de toets
dat feitelijk over een kind gaat, is een omweg om de regel te breken dat een kind
geen score buiten het potje krijgt. De vijf staat als hard getal in de toets en
niet als geïmporteerde constante: een toets die zijn eigen ondergrens leent,
zakt mee als iemand die verlaagt.

**Er is geen p-waarde per vraag, en dat is geen omissie.** Elke leerling krijgt
hier verse opgaven uit een generator, dus "vraag 3" is bij ieder kind een andere
vraag. Een p-waarde per vraag zou een getal zijn dat nergens over gaat. Per
leerdoel kan het wel, want dat is bij iedereen hetzelfde leerdoel.

**En de spiegel gaat over de toets.** Er komt geen leerlingsleutel en geen naam
uit; alles is over de groep geteld. Dat de berekening onderweg per leerling kijkt
-- dat moet, voor het onderscheidend vermogen -- is iets anders dan het naar
buiten laten komen.

**Belasting.** Zes docenten geven onafhankelijk huiswerk; het systeem ziet de
donderdag van de leerling. En de docent ziet zijn eigen week: eenennegentig open
antwoorden naast een rapportdeadline is een planningsfout, geen karakterfout.
Werkdrukhulp -- **nooit** een prestatiemeter over personeel (§11).

**Over klassen heen, want de donderdag van een kind trekt zich niets aan van
vakgrenzen.** Zit een leerling ook in een andere klas, dan telt dat werk mee in
het beeld van deze klas. Wat er van elders **meekomt is een telling en verder
niets**: geen titel, geen vak, geen leraar. Een docent hoort te zien dát er twee
dingen elders op die dag vallen; wat een collega precies opgeeft, gaat hem niet
aan. Een toets telt daarbij alleen mee als er een dag bij staat -- een deadline
zonder dag is er geen.

**Het advies gaat over verplaatsen en niet over harder werken.** Dat is het
verschil tussen hulp en een meetlat, en het is de zin die het onderscheid draagt:
*"Op donderdag komt er veel samen. Verplaatsen scheelt meer dan doorwerken."*

**Er wordt niets bewaard.** `school/belasting.js` schrijft niet; beide beelden
worden telkens uitgerekend. Er is dus geen geschiedenis van hoe snel iemand zijn
stapel wegwerkt, en die kan er later ook niet stilletjes bij komen.

**En er gaat niets naar het kind.** Een drukke dag is een signaal aan wie het
werk zet. Een melding aan een leerling dat het te druk is, verplaatst de last
naar degene die er niets over te zeggen heeft.

---

## 11. De grenzen

Waar een functie botst met een grens, vervalt de functie. Dit is het zwaarste
hoofdstuk van dit document.

1. **Een kind krijgt geen score buiten het potje.** Geen risicoscore, geen
   uitvalkans, geen ranglijst, geen niveau-label dat blijft plakken. Signalen
   zijn factoren met hun rekensom; de lijst staat op naam en nooit op zwaarte.
   Bestaande regel, blijft staan: alles wat een prestatie buiten de sessie
   bewaart **om haar te vergelijken of als stand te laten gelden**, valt onder
   `progressieMag` (18+), en School houdt vast aan **"leren is geen wedstrijd"**.

   **Een leerdossier valt daar niet onder, en dat is op 14 september 2026
   vastgelegd** (`FOUNDATION.md` par. 5.5). De letterlijke lezing van deze regel
   liep stuk op haar eigen bedoeling: zij zou betekenen dat School van een kind
   niets vastlegt -- geen behaald leerdoel, geen leerlijn, geen overgang -- en
   dat is niet de bescherming die de grens bedoelt maar het tegenovergestelde.
   Juist *"leren is geen wedstrijd"* is de reden: een leerdossier is geen
   wedstrijduitslag. Het mag op elke leeftijd bestaan zolang het over de persoon
   zelf gaat en nooit vergelijkt, geen blijvend niveau-label draagt, alleen
   leesbaar is voor de leerling en wie al een rechtmatige verhouding tot hem
   heeft, en aan de codenaam hangt. Valt er een van die vier weg, dan is het de
   progressielaag onder een andere naam en geldt `progressieMag` weer.

2. **De AI stelt geen schooladvies vast, kent geen niveau toe en verleent geen
   toegang.** Zij stelt voor; een mens besluit, met naam en moment. Dit is de
   schoolvariant van de bestaande huisregel dat AI nooit zelf toegang belooft.
3. **Human Override is een grondrecht, geen instelling.** Elke geautomatiseerde
   aanbeveling heeft een zichtbare uitweg: *niet passend, want ...*. De correctie
   wordt vastgelegd; het systeem leert niet stilzwijgend van vrije tekst.
4. **Child Context Firewall.** Niet elke AI krijgt hetzelfde kindbeeld. De
   huiswerk-AI ziet leerdoelen en werk, niet het zorgdossier, niet incidenten,
   niet de gezinssituatie. De vertaal-AI ziet de tekst die vertaald moet worden
   en verder niets. Minimale context per taak, per doel vastgelegd.
5. **AI Receipt.** Elke betekenisvolle AI-uitvoer draagt een bonnetje: welke
   gegevens wél gebruikt, welke expliciet niet, welk model, welk beleid, welk
   moment, en wie het heeft goedgekeurd. Zonder bonnetje geen uitvoer richting
   een gezin.
6. **Geen surveillance.** Geen camera-AI op gezichten, geen aandachtsscore, geen
   biometrie, geen toetsaanslagbewaking. Klassikaal inzicht komt uit interactie
   met het leerproces zelf: *achttien bezig, vier klaar, twee vragen hulp*.
7. **Geen looproute.** Van een pas bestaat alleen de huidige stand. Bestaande
   regel in `school/veiligheid.js`, en hij geldt ook voor elke toekomstige laag.
8. **Werkdruk is hulp, geen beoordeling.** Tijdmetingen over personeel dienen om
   werk te verdelen. Er komt geen productiviteitscijfer per docent, geen
   ranglijst, en geen veld waarin iemand aan een score hangt -- dezelfde regel
   die de anonieme peiling al draagt.
9. **Welzijn wordt niet gescoord.** Een belonging-check mag gesteld worden, maar
   levert geen psychologisch profiel en geen individuele score. Geaggregeerde
   trends, en individuele opvolging alleen waar beleid en toestemming dat
   toelaten.
10. **Registratie verdwijnt niet.** Uitschrijven wist geen dossier; een overstap
    laat een spoor na. Wat wanneer echt weg mag, staat in de bewaartermijnen en
    niet in een knop.
    **De leerling van 18 kiest wel over zijn EIGEN deel** (besluit 30 december 2026): bij zijn
    eigen ingang neemt hij het leerpaspoort, de oefeningen, de examentraining en de bijles mee,
    of wist ze (`foundation/gezinachttien-leer.js`). Wat de school bewaart blijft: inschrijving,
    cijfers, rapporten, aanwezigheid en ingeleverd werk. Het scherm noemt de school bij naam.
    **Na te kijken door een jurist:** welke termijnen voor die onderdelen gelden, en of de school
    een wisverzoek van een meerderjarige leerling zelf moet kunnen afhandelen. RTG noemt hier
    geen wettelijke termijn, want die is niet nagekeken.
11. **Codenamen blijven codenamen.** De onderwijsdata draait op codenamen; echte
    namen staan in de identiteitskluis. Geen enkele nieuwe laag hierboven mag die
    scheiding omzeilen -- ook niet "voor het gemak van de docent".
12. **Geen enkele externe standaard dicteert ons domeinmodel.** Edu-V, Entree,
    Edu-API, OSO: adapters eromheen, canoniek model binnen. Andersom is
    permanente schade.
11. **Na de 18e betaalt de ouder door tot iemand het stopt** (besluit 30 december 2026,
    `school/betaler.js`, uitgeschreven in `FOUNDATION.md` par. 10.3). Een openstaand bedrag
    heeft ook dan geen gevolg voor lessen of rapport.

---

## 12. No-Lost-Child -- het enige proces dat harder is dan de rest

> **Gebouwd op 19 augustus 2026.** De keten, de escalatie naar de directie
> zonder naam of tekst, en de twee keuzes van het kind na de knop.

De hulplijn bestaat (`school/hulplijn.js`): één knop voor het kind, acuut apart,
vertrouwelijk apart. Wat ontbrak is de **bewaking van opvolging**.

```
HELP_GEVRAAGD -> toegewezen mentor -> gezien binnen X -> afspraak? -> afgerond
```

Reageert niemand, dan verdwijnt de vraag niet stil maar escaleert hij. En de
grens erbij, die even hard is als het proces zelf:

> **Het systeem bewaakt dát er opvolging plaatsvindt. Het systeem beslist nooit
> wat er met het kind aan de hand is.**

De drempel blijft daarbij extreem laag: *"❤️ ik wil iemand spreken"*, zonder
formulier, met daarna hooguit twee keuzes (wanneer, en van wie).

### Wat er van deze paragraaf staat, en onder welke grenzen

**De bewaking ziet de tekst van de melding niet.** `kern/opvolging.js` krijgt
vier dingen: of het kind zelf zei dat het niet kan wachten, wanneer het is
gemeld, en welke stappen er zijn gezet. Meer heeft ze niet nodig om te weten dat
er niemand heeft gekeken -- en met meer zou ze gaan wegen wat er aan de hand is.
Dat is geen bescheidenheid maar het verschil tussen bewaken en beoordelen, en
het is de grens uit deze paragraaf, in code.

**Twee uur en een schooldag.** Acuut betekent dat het kind zelf zei dat het niet
kan wachten; dan is twee uur de grens. Anders een schooldag. Dat zijn geen
doelen om te halen maar het punt waarop iemand anders het moet weten. Zodra
iemand laat weten dát hij gekeken heeft, stopt die klok -- kijken is niet
hetzelfde als klaar, maar het is wel het enige dat de bewaking bewaakt.

**De escalatie vertelt dát er iets ligt, niet wat of van wie.** Het schoolbeeld
voor de directie draagt geen naam, geen tekst en geen sleutel: alleen de klas,
hoe lang het openstaat, en wat er ontbreekt. Dat moet wel -- een vertrouwelijke
melding is juist bedoeld voor als het thuis niet veilig is, en die route mag
niet alsnog opengaan omdat er niemand reageerde. *Bel de klas; open de melding
niet.* De vorm van zo'n escalatie ligt vast als een lijst velden en wordt daarop
getoetst, want een verse melding escaleert nog niet en dan bewijst een lege
lijst niets.

**De twee keuzes komen ná de knop.** Vooraf zou het een formulier zijn, en de
drempel hoort zo laag te blijven dat je hem per ongeluk haalt. Beide keuzes
hebben "maakt niet uit" en beide zijn een wens en geen opdracht aan de school.
Een onbekende keuze levert geen foutmelding op maar valt terug op "maakt niet
uit": een kind dat om hulp vraagt hoort geen formulierfout te krijgen.

**Afronden doet een mens, met zijn naam, en wist niets.** Een melding die
niemand heeft gezien kan niet afgerond zijn, en afgerond betekent dat de melding
blijft staan met wie hem afsloot erbij.

---

## 13. Identiteit, koppelingen en continuïteit

- **Universal School Identity.** Eén leerlingidentiteit via RTG iD, en
  interoperabel met de **Entree Federatie** -- geen gesloten eiland ernaast.
- **Integration Fabric.** Intern het canonieke onderwijsmodel; extern adapters
  voor Edu-V, Entree, Edu-API, OSO en overheidsdiensten. **Gebouwd op 19
  augustus 2026** als *vertaling* (`kern/koppelvlak.js`): heen en terug, met per
  standaard een lijst van wat hij **niet** kan dragen.

  **En de overstap werkt echt -- tussen twee RTG-scholen.** School A zet een
  pakket klaar met een code; school B haalt het op. Drie dingen die een losse
  code niet geeft: het pakket is **geadresseerd** (alleen de genoemde school kan
  het ophalen), het **verloopt** na veertien dagen, en het is **weg bij de
  verzender** na het ophalen -- een overdracht is een overdracht en geen archief.
  Het is hetzelfde pakket als hierboven, met dezelfde klassen en dezelfde
  restlijst: er bestaat geen tweede route met soepeler regels, en zorg gaat ook
  hier niet mee.

  **Wat er niet is: een verbinding met Edu-V of Entree zelf.** Dat is geen
  vertaalvraag maar een kwestie van sleutels, een contract en een partij aan de
  andere kant. Tot die er is, staat er geen knop die doet alsof.

  **En hier stond een te mooie zin.** Er stond: *"de dag dat er een tegenpartij
  is, is dat aansluiten en niet bouwen"*. Dat was niet waar, en de reden is
  pijnlijk simpel: de veldnamen in `kern/koppelvlak.js` waren **verzonnen**. Ze
  klonken als een standaard (`opleidingCode`, `groepCode`, `eduPersonOrgUnit`)
  en waren het niet. Op **19 augustus 2026** is dat nagezocht en gecorrigeerd,
  met dit resultaat:

  Op **20 augustus 2026** is er beter gezocht, en dat leverde ze **alle drie**
  alsnog op. Edu-V en OSO publiceren hun specificatie **ook op GitHub**; Edu-API
  niet, maar de officiele JSON-schema's reizen mee in een npm-pakket
  (`@universis/eduapi`), en alle dertig dragen een 1EdTech-PURL als `$id`. De
  stand nu -- **vier van de vier nagekeken**:

  | Standaard | Nagekeken? | Wat er is gecorrigeerd |
  |---|---|---|
  | **Entree Federatie** | **ja**, tegen REFEDS eduPerson 202208 v4.4.0 | `eduPersonOrgUnit` bestaat niet (wel `eduPersonOrgUnitDN`, en dat is een organisatieonderdeel en geen klas); `eduPersonAffiliation` is geen opleiding maar een soort persoon (faculty, student, staff, alum, member, affiliate, employee, library-walk-in); eduPerson kent helemaal geen geboortedatum. Alle drie een bevestigde `null` met de reden erbij. |
  | **Edu-V** | **ja**, tegen `students-api.yaml` en `association-api.yaml` | De verzonnen kaart is weg. `dateOfBirth` is bevestigd (alleen binnen de scope `student.demographics`). De naam splitst over `givenName`/`familyNamePrefix`/`familyName`. Klas en opleiding staan **niet op de leerling**: dat zijn een `Group` (`groupType: class`, de stamgroep) en een `Enrollment` (naar `studyOfferingId` + `studyYear`) in de Association API. |
  | **OSO** | **ja**, tegen `common/OSO_gegevensset.xsd` | `groepscode` en `schoolloopbaanlijst` zijn de echte elementen; mijn werknamen `groep` en `overstaphistorie` bestaan niet. `geboortedatum` bleek toevallig goed. De naam splitst over `voornaam` (meervoud), `voorletters-1`, `voorvoegsel`, `achternaam` en `roepnaam`. Een enkelvoudig opleidingveld kent de gegevensset niet. |
  | **Edu-API** | **ja**, tegen de officiele JSON-schema's v1.0 | **Alle vier de werknamen waren fout.** `person.dateOfBirth` had een voorvoegsel dat niet bestaat (het is `dateOfBirth` op `Person`); `program.code` wijst naar een object dat de leerling niet draagt (een opleiding is een `Education`/`EducationOffering` met een `primaryCode`, bereikt via een `Enrollment`); `group.code` noemt een objectsoort die Edu-API **helemaal niet kent**. Als enige van de vier heeft Edu-API wel een enkel naamveld: `formattedName` (de ontlede vorm heet `legalName`). |

  **Waar ik mee fout zat.** Op 19 augustus schreef ik hier dat Edu-V
  waarschijnlijk helemaal geen leerlingadministratie kent -- afgeleid uit een
  lijst API-namen uit zoekresultaten. Die lijst was onvolledig: er is een
  `students-api.yaml` met een compleet `Student`-object. Een gevolgtrekking uit
  een lijst die je niet zelf hebt gezien, is ook een gok.

  **En Edu-API is het duidelijkste bewijs waarom een werknaam nooit mag blijven
  staan.** Van de vier gokken bleek er niet een goed. Bovendien kwam er iets uit
  wat geen enkele gok had opgeleverd: Edu-API is een model voor **hoger
  onderwijs** -- cursussen, offerings, hoorcolleges en practica. Een
  **stamgroep**, de klas waar een Nederlands kind het hele jaar in zit, komt er
  niet in voor. Dat is geen tekortkoming van die standaard maar een verschil in
  onderwerp, en het staat nu in de kaart in plaats van weggepoetst met een veld
  dat er toevallig op lijkt.

  De regel eronder staat er nog steeds, en die is wat blijft: elk veld draagt
  `bevestigd` of `onbevestigd`, elke standaard draagt een **bron**, en geen
  antwoord van `naarBuiten`/`naarBinnen` reist zonder die vlag. Een ongelezen
  specificatie is nooit bevestigd -- ook niet als er toevallig geen veld
  meereist. En een veldnaam mag zijn eigen reden niet tegenspreken: dat ving bij
  het overzetten een echte fout.

  De eerlijke versie van de zin luidt dus: **de vertaling ligt klaar, is los
  getoetst, en alle vier de kaarten zijn tegen de specificatie zelf gehouden.
  Wat aansluiten nog vraagt, zijn sleutels, een contract en een partij aan de
  andere kant.**

  Wat blijft staan is de regel eronder, en die is belangrijker dan de vier
  vinkjes: een ongelezen specificatie is nooit bevestigd. Nu alle vier gelezen
  zijn, heeft die regel geen voorbeeld meer in de echte data -- dus beproeft
  `test/overdracht.test.js` hem met een **verzonnen kaart**. Een regel zonder
  voorbeeld is een regel die je niet hebt zien werken.
- **Transition Continuity.** Bij een overstap gaat niet "dossier.zip" mee, maar
  per doel: nodig voor inschrijving / nodig voor onderwijscontinuïteit / alleen
  met specifieke toestemming / niet overdraagbaar. **Gebouwd op 19 augustus
  2026** (`kern/overdracht.js`).

### Wat er van deze twee staat, en onder welke grenzen

**Het pakket zegt altijd wat er niet in zit.** Een overdracht die alleen toont
wat meegaat, laat de ontvangende school denken dat ze alles heeft. Elk pakket
draagt daarom een weggelaten-lijst met de reden per gegeven. Dat is de hele
winst: niet minder delen om het delen, maar **weten wat je niet hebt**.

**"Nooit" is geen instelling.** Zorg, incidenten, het inzagejournaal en signalen
staan op nooit, en daar is geen toestemmingsvinkje voor. Niet omdat toestemming
niets waard is, maar omdat een ouder die onder tijdsdruk een overstap regelt geen
vrije keuze maakt over het zorgdossier van zijn kind -- en omdat zulke stukken
horen bij de school die ze heeft opgebouwd, met hun eigen route en hun eigen
journaal.

**Toestemming is een handeling, geen stand.** Zonder een genoteerde toestemming
(wie, wanneer, welke velden) gaat een toestemmingsveld niet mee. De afwezigheid
van een nee is geen ja.

**Wat niet op de kaart staat, gaat niet mee.** Een onbekend gegeven glijdt niet
stilletjes in een pakket; het valt eruit en wordt gemeld.

**En de volgorde is de grens.** Eerst *wat* er meegaat (`kern/overdracht.js`),
pas daarna *in welke vorm* (`kern/koppelvlak.js`). Zou de standaard eerst komen,
dan bepaalt een koppelvlak wat er over een kind gedeeld wordt -- precies wat
grens 12 verbiedt. In dezelfde geest weigert `naarBinnen` elk veld dat niet op
onze kaart staat: ons model groeit niet mee met wat een leverancier stuurt, en
een veld dat er wél bij hoort komt op de kaart en niet in een uitzondering.
- **Future Passport.** Na twaalf jaar geen cijferexport maar een portfolio met
  kennis, vaardigheden, projecten, talen en verifieerbare credentials -- waarvan
  de leerling binnen de wettelijke grenzen zelf bepaalt wat hij deelt.
- **Offline School.** Een internetstoring stopt geen schooldag. Presentie,
  materiaal en oefenen werken door; mutaties dragen apparaat, lokale tijd,
  synctijd en conflictstatus. Bij een conflict kiest een mens -- er wordt nooit
  stil overschreven.

---

## 14. Wat wij bewust NIET bouwen

- Geen proctoring met camera- of gedragsbewaking. Safe Exam Mode schakelt hulp
  uit; het bespioneert geen kind.
- Geen automatische maatregel op een signaal. Een signaal leidt tot een gesprek.
- Geen AI die zelfstandig met een leerling communiceert buiten het leerdomein.
- Geen tweede rechtenmodel naast rollen en rechten van `school/rollen.js`.
- Geen "engagement"-mechaniek: geen streaks, geen badges die iets buiten de
  sessie bewaren, geen oneindige lijst. Bestaande huisregel, hier bevestigd.
- Geen tweede leerlingenlijst. School Core is de wortel: een leerling bestaat
  één keer (LAT-regel 4).
- Geen AI die zijn eigen vertaling nakijkt. De betekeniscontrole is een telling
  van ontkenningen, verplichtingen, getallen en data; een model dat zijn eigen
  werk beoordeelt, maakt bij het nakijken dezelfde fout als bij het vertalen.

---

## 15. De bouwvolgorde

Er is één juiste eerste stap, en het is niet de spannendste.

1. **De Fabric en de brandstof.** Structuur: gedaan (`vereist`, `uitleg[]`,
   `meting`, plus de keuring die bij het opstarten gooit). Brandstof: het
   basisonderwijs af, het vo op de kern van twintig vakken, het vervolgonderwijs
   een begin. Verdiepen per fase blijft werk -- maar het is nu vullen van een
   bestaande vorm en niet meer omzetten.
2. **Proof of Learning.** Gedaan: bewijs onder elke beheersing, de knop
   "Waarom?" bij de leerling, de observatie bij de leraar, en de brug van een
   becijferde schooltoets naar het leerpaspoort -- de eerste keer dat een
   schoolmodule het paspoort bijschrijft.
3. **Memory Engine.** Gedaan: retentiestand per behaald doel, de drie
   herhaalvragen door dezelfde weg als een oefensessie, en de kaart "wat komt
   er terug" op beide leerlingschermen.
4. **Misconception Graph + Explain Differently.** Gedaan: achttien
   denkpatronen, geduid uit het feit van de opgave; de duiding en een andere
   uitleg meteen bij de leerling, de telling zonder wie bij de leraar.
5. **Daily Learning Guarantee.** Gedaan: het dagplan dat uit 1 t/m 4 volgt --
   huiswerk vooraan, dan wat terugkomt, dan waar je gebleven bent; begrensd op
   vijf en met niets dat over dagen heen telt (zie §5b).
6. **Teacher Flow en Attention OS.** Gedaan: de lijst in drie bakken, de les
   afronden in een handeling, het lesgeheugen, en de instap van de vervanger en
   de nieuwe docent (zie §9).
7. **Taallaag en Family Bridge.** Gedaan: het vakbeleid met de harde regel, de
   poort naar het gezin met terugvertaling, betekeniscontrole en bon, en de
   Language Independence Test -- dezelfde vraag opnieuw gesteld uit het feit
   (zie §8).
8. **No-Lost-Child opvolgbewaking.** Gedaan: de keten van gevraagd tot
   afgerond, de escalatie naar de directie zonder naam of tekst, en de twee
   keuzes van het kind na de knop (zie §12).
9. **Assessment Compiler, Fairness Engine, Fingerprint.** Gedaan: de keuring
   vooraf, de spiegel achteraf en de belasting -- de donderdag van de leerling
   over klassen heen, en de week van de docent (zie §10).
10. **Integration Fabric** (Edu-V, Entree, Edu-API, OSO) -- als adapters.
    Gedaan: de vertaling heen en terug met per standaard wat hij niet kan
    dragen, de overdracht per doel met een restlijst, en de werkende overstap
    tussen twee RTG-scholen (zie §13). Wat er nog niet is: een verbinding met
    een van die externe diensten zelf. Dat is geen vertaalvraag maar een kwestie
    van sleutels, contracten en een partij aan de andere kant. De veldnamen zijn
    op 20 augustus 2026 alle vier nagekeken tegen hun eigen specificatie, met de
    bron erbij in `kern/koppelvlak-kaarten.js`.

Elke stap krijgt zijn meting uit §7 mee, en elke grens uit §11 wordt door een
toets bewaakt die iemand heeft zien zakken (LAT-regel 2).

---

## 16. De vijf dingen die mensen over vijf jaar mogen onthouden

1. **RTG Today** -- iedere leerling krijgt iedere dag zijn eigen leerroute.
2. **RTG Language Bridge** -- hetzelfde onderwijs in 114 talen, zonder het leren
   van Nederlands weg te nemen.
3. **RTG Learning Proof** -- geen zwarte doos, maar aantoonbaar waarom iemand
   iets beheerst.
4. **RTG Human Signal** -- hulpvragen worden nooit een diagnose, en raken nooit
   zoek.
5. **RTG Teacher Flow** -- lesgeven, presentie, differentiatie, toetsen,
   nakijken en vervolg uit één werkstroom.

En daarboven de ambitie waaruit ze allemaal volgen:

> RTG School probeert de docent niet slimmer te vervangen. Het probeert de school
> zó te organiseren dat docent en leerling tijd overhouden voor wat alleen mensen
> goed kunnen.

---

## 17. Lesruimte -- lesmodules, inleveropdrachten en toetsvoorwaarden

Toegevoegd op 28 december 2026, naar aanleiding van een inventaris van wat een
leeromgeving als Blackboard Learn kan. Die inventaris is als tekst aangeleverd
en niet tegen de documentatie van de leverancier nagelopen.

**Wat er al stond:** klassen en rollen, cijferboek met weging, huiswerk, een
vragenmotor per leerdoel, presentie, berichten en omroep, rapportages,
koppelvlakken en het leerpaspoort. **Wat ontbrak, en er nu is:**

| Onderdeel | Wat het doet | Waar |
|---|---|---|
| Lesmodules | uitleg, links, leerdoelen, opdrachten en toetsen op volgorde; een datum, "na module X", en overnemen naar een andere klas | `kern/lesroute.js`, `school/lesmateriaal*.js` |
| Inleveropdrachten | tekst, foto's, pdf's, geluid en video, versies, terugsturen, uitstel, groepen, rubric, anoniem beoordelen, feedback van klasgenoten | `kern/opdracht.js`, `kern/rubric.js`, `school/opdracht*.js` |
| Toetsvoorwaarden | tijdslimiet, pogingen, extra ruimte voor één leerling | `kern/toetsvoorwaarden.js`, `school/toets-aanpassing.js` |

Dit is geen eigen eiland. Een opdracht verschijnt in het dagplan, de planner en
de gezinsagenda, telt mee in de belasting van klas en leraar, meldt zich in de
aandachtslijst, en een voldoende voor eigen werk is een bewijs in het
leerpaspoort. Dat paspoort is de verbinding met de rest van het leven
(`LEVEN.md`, `CARRIERE.md`); er komt geen tweede vaardighedenregister naast.

### De grenzen

- **Het cijfer is van de leraar.** De rubric rekent een voorstel, en pas als elk
  criterium is ingevuld. Bijstellen of herkansen vervangt het oude cijfer.
- **Te laat is een feit en geen straf.** Het werk komt binnen, met dat erbij.
- **Groepswerk is geen bewijs van een leerling.** Wie wat deed weten wij niet.
- **Feedback van klasgenoten** kan pas vanaf drie inzendingen, is voor de
  leerling zonder naam, en gaat pas door als de leraar hem las.
- **Een leraar ziet hoeveel leerlingen een module af hebben**, niet wie, en
  nergens hoe lang iemand keek.
- **Overnemen kopieert een leeg concept**: geen werk, groep, uitstel of toets.

### Foto's en pdf's bij een opdracht

Sinds 28 december 2026 kan een leerling een foto (JPEG, PNG) of pdf inleveren,
als de leraar dat bij de opdracht aanzet. De regels staan in
`school/bijlage-regels.js`, opslaan en wissen in `school/opdracht-bijlage.js`.

- **Wie hem ziet:** de leerling, zijn ouders, zijn groep en de leraren die bij
  de klas kunnen. Nooit een klasgenoot die feedback geeft, en er is geen link
  die iemand kan doorsturen. Er kijkt geen AI naar.
- **Wat we niet bewaren:** de bestandsnaam, de locatie en de cameragegevens. Een
  pdf kan van binnen wel een naam dragen; bij een anonieme opdracht mag hij dus
  niet. Een gezicht of naam OP een foto herkennen wij niet.
- **Hoe lang: de school kiest** (besluit van de eigenaar, 28 december 2026), want
  de school is er verantwoordelijk voor. Na het oordeel 30, 90, 180 (standaard),
  365 of 730 dagen (`school/bijlage-termijn.js`). Vast staan: niet ingeleverd 7
  dagen, zonder oordeel 365 dagen. Een vaste wettelijke termijn voor gewoon
  schoolwerk vonden wij niet; dan geldt "niet langer dan nodig". Dat is niet door
  een jurist nagekeken. Korter zetten wist, dus de directie ziet eerst hoeveel
  bijlagen weggaan en bevestigt dat aantal; de keuze komt in het journaal. De
  leerling ziet de termijn bij het toevoegen. **Niet voor schoolexamens** als de
  school daar een langere termijn voor heeft: per opdracht kiezen kan niet. De tekst en het oordeel blijven, met erbij dat er iets was. Met het
  profiel of het gezin gaan de bijlagen ook. Mislukt het wissen, dan probeert de
  bewaarveger het elk uur opnieuw en toont niemand de bijlage nog.
- **Reservekopieën** lopen achter: RTG houdt de laatste 14 dagkopieën, dus daar
  staat een gewiste foto nog even in (`opzet/backup.js`).
- **Grenzen:** 5 per versie, 4 MB per stuk, 30 per leerling per opdracht. Elk
  bestand gaat eerst door de virusscanner.

### Geluid en video bij een opdracht

De leraar zet het per opdracht aan: geen, geluid, of geluid en video. De leerling
neemt op in de browser, luistert of kijkt terug en zet het dan pas klaar. De keuring
staat in `school/bijlage-opname.js`; bewaren, tonen en wissen gaan als bij een foto.

- **Een stem of gezicht zegt wie het is.** Daarom staat het standaard uit en kan het
  niet samen met anoniem beoordelen. De camera kijkt standaard naar het werk.
- **De inhoud beslist** of het geluid of video is. Titel, maker en plaats gaan eruit;
  een bestand dat wij niet helemaal kunnen lezen, weigeren wij.
- **Altijd woorden erbij.** De leerling schrijft kort op wat er te horen en te zien
  is, zodat ook een dove of blinde lezer het werk kan volgen. Dat is geen
  woordelijke ondertiteling.
- **Grenzen:** geluid 5 minuten, video 1 minuut, samen met de 4 MB per bestand.
  Een spreekbeurt van tien minuten past dus niet.
- **Beproefd** met opnames uit Chromium en met kleine bestanden uit ffmpeg. Een
  iPhone en Firefox zijn niet geprobeerd. Een opname uit de ene browser speelt soms
  niet in een oude andere; dan staat er een download.

### Gesproken feedback van de leraar

Bij het nakijken neemt de leraar geluid of video op, met dezelfde opnameknop als de
leerling (`public/shared/schoolopname.js`). De regels staan in
`school/opdracht-gesproken.js`: een zin in woorden is verplicht, hooguit drie opnames
per werk, en de leerling hoort ze pas als het oordeel is vastgelegd of het werk
teruggaat. Bewaren en wissen gaan als bij een bijlage van de leerling.

### Bestaand lesmateriaal invoeren

Een school die overstapt, neemt haar lessen mee. `school/invoer.js` leest Word,
PowerPoint, pdf en Common Cartridge, de open vorm die Canvas, Blackboard en
Moodle kunnen maken. Word en pdf worden geknipt op de koppen, PowerPoint per dia.
De route `lees` geeft een voorstel en bewaart niets, ook het bestand niet. De
docent verbetert titels, koppen en tekst en haalt weg wat niet hoeft; `neem` zet
de gekozen modules daarna als concept in de klas, alles of niets.

- **Zonder gebruiksrecht komt er niets in.** De docent zegt op welke grond en van
  wie. Dat hangt aan elk stuk, de klas ziet de bron, en loopt het recht af of
  wordt het ingetrokken, dan gaat ook de tekst dicht. Het blijft een verklaring
  van de docent; RTG toetst geen licentie.
- **Wat niet meekomt, staat in het verslag:** toetsen, discussies, opdrachten,
  koppelingen, losse bestanden, beeld en geluid. Een formule of afbeelding in de tekst laat
  een plek met een naam achter, geen stil gat.
- **Een reservekopie van Moodle en een eigen export van Blackboard worden
  geweigerd.** Daar kunnen gegevens van leerlingen in zitten.
- **Een pdf is een afdruk.** Alinea's, kolommen, koppen en machten zijn afgeleid
  uit de opmaak (`school/pdf-opmaak.js`), en het scherm zegt dat erbij. Een scan
  zonder tekst, een beveiligde pdf en een pdf waarvan de letters niet zijn terug te
  lezen, worden geweigerd met uitleg. Er wordt niets geraden uit een plaatje.
- **Notities van de spreker en verborgen dia's gaan niet mee** uit PowerPoint: daar
  staan vaak antwoorden in. Het verslag noemt de dia.
- **Beeld en geluid verlaten de computer van de docent niet.** De browser stuurt
  alleen de tekstdelen: tot 4 MB uit een pakket, tot 5,5 MB uit een pdf.
- **Beproefd met** twee echte uitgaven van SLO (pdf) en verder met zelfgemaakte
  bestanden. Een echte export van een school is nog niet geprobeerd; doe dat voor
  livegang.

### Een eigen vragenbank

Een klas heeft een eigen vragenbank (`school/vragenbank.js`, regels in
`school/vraag-regels.js`): keuzevragen en korte antwoorden, elk bij een leerdoel. Bij
het maken van een toets kiest de leraar tussen verse opgaven en de eigen vragenbank.

- **Vragen van elders komen als voorstel binnen**: QTI 1.2 (ook uit Common
  Cartridge), QTI 2 en 3, en Moodle XML. Er wordt pas bewaard met een leerdoel en
  een gebruiksrecht.
- **Liever een vraag minder dan een foute vraag.** Een vraag met beeld, een
  formule, een foutmarge, meer goede antwoorden of een eigen puntentelling komt
  niet mee; het verslag noemt soort en aantal. Een bestand met uitslagen van
  leerlingen wordt geweigerd.
- **Een toets houdt zijn eigen kopie.** Een vraag wijzigen raakt geen toets die
  klaarstaat. Alleen het gebruiksrecht kijkt naar nu: vervalt dat, dan kan niemand
  meer met die vraag beginnen. Wat al gemaakt is, blijft staan.
- **De toetsmatrijs** zegt per leerdoel hoeveel vragen erin komen (1 tot 10) en
  welk deel van de toets dat is. De keuring rekent met die verdeling, en bewijs in
  het leerpaspoort telt per leerdoel over het eigen aantal.
- **Een leerdoel dat om een opdracht vraagt, krijgt ook hier geen toetsvraag.**
- **De school heeft ook een vragenbank** (`school/vraag-bank.js`, `vraag-deel.js`).
  Delen verhuist een vraag, zodat er nooit twee versies zijn. Collega's gebruiken
  hem in hun toetsen of nemen hem over in de eigen vragenbank, met het gebruiksrecht
  erbij. Wijzigen, terughalen en verwijderen kan alleen de klas die hem deelde, of
  de directie. Een andere school ziet niets. Hooguit 5000 vragen per school.
- De bestanden in de proef zijn zelf gemaakt; een echte export is nog niet geprobeerd.

### Een collega leest mee

Een leraar kan een collega van dezelfde school vragen een lesmodule te lezen
voordat de klas hem ziet (`school/lesmateriaal-meelezen.js`).

- **Twee mensen.** Wie het vroeg of de klas zelf geeft, kan niet oordelen.
- **Het oordeel hoort bij de tekst.** Verandert er iets in de module, dan vervalt
  het. Een andere datum of volgorde telt niet als wijziging van de les.
- **De school kiest of het moet.** Standaard is het vrij. Zet de directie het aan,
  dan opent een nieuwe of gewijzigde module pas na een akkoord. Wat al zichtbaar
  was, blijft staan.
- **Over de les, niet over de leraar.** Geen telling per leraar en geen score.
- **Geen keurmerk.** Een akkoord zegt dat een collega de les las. Het is geen
  vakinhoudelijke goedkeuring door RTG; die loopt via het nakijkscherm voor
  vakspecialisten.

### Eigen leerlijnen en cursussen

Een school stelt zelf een leerlijn of cursus samen uit lessen die haar leraren al
gebruiken (`school/leerlijn.js`, `leerlijn-regels.js` en `leerlijn-klas.js`). Een
leerlijn is een rij blokken; een blok heeft leerdoelen van RTG, eigen doelen in
woorden, een aantal weken en lessen.

- **Leraren maken, de directie stelt vast.** Een klas werkt alleen met een
  vastgestelde versie. Een wijziging is weer een concept, en wie vaststelt moet
  precies die tekst voor zich hebben gehad. De laatste tien versies blijven staan.
- **Een les is een kopie, zonder iets van een kind.** Een opdracht gaat mee als
  sjabloon; een toets niet, die hoort bij de klas die hem maakt.
- **In de klas komen de lessen als concept.** De leraar opent ze zelf, en meelezen
  blijft gelden. Nog een keer starten geeft geen dubbele lessen. Een nieuwe versie
  van een les komt naast de oude, want in de oude zit werk van leerlingen.
- **Een eerste dag telt schoolweken door**, zonder vakanties; dat staat erbij.
- **De leerling ziet zijn blokken**, wat hij er leert en welke les open is. Geen
  percentage en geen vergelijking.
- **Nakijken is geen goedkeuring.** Het scherm noemt een blok zonder les, een
  leerdoel zonder les, voorkennis die te laat komt en verlopen gebruiksrecht. Bij
  eigen doelen heeft RTG geen oefeningen of toetsvragen, en RTG keurt de inhoud niet.
- **Een cursus is een klas.** Wie over klassen heen een groep wil, maakt daar een
  klas voor; er is geen aparte inschrijving op een cursus.

### Hervatten na lange tijd

Wie lang weg was, begint niet opnieuw (`kern/leerstof-hervat.js`, in het dagplan
van `kern/leerstof-dag.js`). Er is geen nieuwe route en er wordt niets bewaard.

- **Eerst wat je nu nodig hebt.** Vooraan staat de voorkennis van het volgende
  leerdoel die langer dan 180 dagen niet is gezien, met de reden erbij. Het nieuwe
  doel wacht daarop.
- **Bewijs vervalt niet door tijd.** Het plan zegt ook niet hoe lang iemand weg was.
- **Een vernieuwde officiële eis staat erbij** als het bewijs van school tegen een
  eerdere uitgave is gegeven. Zonder die gegevens zeggen we niets.
- **Een nieuwe fase zonder bewijs eronder** geeft de onderste open steen in plaats
  van een leeg plan.
- **Grens:** RTG kijkt alleen naar de directe voorkennis en alleen naar bewijs in het
  eigen leerpaspoort. Of een vakdiploma of bevoegdheid nog geldt, bepaalt RTG niet.

### De startcheck: kijk wat ik al kan

Voor wie zonder school begint of na jaren terugkomt (`kern/leerstof-startpunt.js`
met de regels, `kern/leerstof-peiling.js` met de vragen). Je kiest een fase en een
vak; in hooguit acht stappen van twee opgaven staat er een leerdoel om mee te
beginnen, en dat komt in het dagplan. Beide deuren hebben hem: het lid en de
leerling met een gezinsprofiel.

- **Een startpunt is geen bewijs.** Er komt niets bij de behaalde leerdoelen.
- **Alleen echte voorkennis telt.** Wie een doel laat zien, slaat over wat eronder
  ligt. Een hogere groep alleen zegt niets.
- **Geen cijfer en geen niveau.** Tussendoor staat er niet of een antwoord goed was,
  en "weet ik nog niet" is een gewoon antwoord.
- **Grens:** twee opgaven per doel is weinig. Wie zich vergist, begint iets te laag en
  kan de check opnieuw doen. Alleen doelen met oefenvragen doen mee.

### De schoolbibliotheek: alleen echte lessen

Tot 29 december 2026 toonde `kern/schoolbieb.js` vijftigduizend apps die niet
bestonden, met verzonnen sterren en prijzen. Nu toont hij de lessen uit de leerlijn
zelf: lezen, bewaren en doorklikken naar oefenen in het leerpaspoort. De
leeftijdspoort is gebleven. Een ouder leest mee en krijgt geen oefenknop.

### Vijf besluiten van de eigenaar (29 december 2026)

1. **AI bereidt lesstof voor als concept.** Een leraar leest, past aan en keurt goed;
   daarvoor ziet geen leerling het.
2. **Praten kan bij een opdracht.** De leraar laat elke reactie eerst door. Er komt
   geen open forum.
3. **Geen software van anderen in School**, tot er privacyregels voor zijn.
4. **De schoolbibliotheek toont onze eigen lessen**, geen verzonnen apps.
5. **LibraryOS-teksten mogen in een les**, alleen om te lezen, met bronvermelding en
   zonder leesgegevens te bewaren. Vervalt het recht, dan gaat de tekst dicht.

### AI bereidt voor, de leraar kijkt na

`kern/lesconcept.js` laat een model een les of toetsvragen voorbereiden bij een
leerdoel; `school/ai-concept.js` geeft dat als voorstel terug en bewaart niets.

- Elk voorbereid stuk van een les draagt een merk. Zolang een leraar het niet heeft
  nagekeken, weigert de server de module zichtbaar te maken, ook als de oproep het merk
  weglaat. De leerling ziet daarna dat AI hielp.
- Bij toetsvragen staat geen vinkje vooraf aan. Een vraag zonder precies een goed
  antwoord valt af.
- Er gaat niets over een leerling mee. Staat er een naam uit de klas in de wens, dan gaat
  de aanvraag niet door. Dat vangt de namen in deze klas, niet elke omschrijving.
- Zonder model komt er een melding en geen verzonnen les.

Gemeten met een nagebootste modelserver (`test/schoolaiconcept.test.js`). Hoe goed de
lessen van een echt model zijn, is nog niet beoordeeld.

### Een tekst uit LibraryOS in een les

Een maker geeft een tekst vrij voor een school (`LIBRARYOS.md`); de docent zet hem in een
module (`school/lestekst.js`). School bewaart alleen de verwijzing. Trekt de maker hem
terug, dan ziet de klas meteen dat hij dicht is en gaat de les verder. Er is geen knop
"gelezen" bij zo'n tekst, want wij houden niet bij wie las. Een leerling met een
schermafdruk of kopie houdt die; dat kan techniek niet terughalen.

### Reageren bij een opdracht

De leraar zet het per opdracht aan (`school/opdracht-reactie.js`). Elke reactie wacht tot
de leraar hem leest en doorlaat, een voor een; later weghalen kan ook. Een leerling mag
zijn reactie terugnemen, behalve als de leraar hem tegenhield: dan blijft hij voor de leraar
staan. De klas ziet de naam erbij, een ouder alleen wat het eigen kind schreef. Er zijn geen
priveberichten, likes, tellers of meldingen. Bij anoniem beoordelen kan het niet aan, want
een reactie met naam kan verraden wie welk werk maakte.

### Overgaan naar de nieuwe kerndoelen

Bekijkt een leraar of directie de oude reeks, dan staat eronder wat overgaan vraagt
(`kern/leerplan-overstap.js`): welk eigen werk mee kan na nalezen, wat bij geen nieuwe eis
hoort, en waar nog iets ontbreekt. Het leest alleen en rust op onze eigen koppeling.

### De praktijkcasus in een les

Een lesstuk waarin de leerling iets meemaakt, kiest en het gevolg leest
(`kern/lescasus.js`, `school/lesmateriaal-casus.js`). De leraar schrijft de situatie,
de keuzes en de gevolgen; er beslist geen model en geen kans. Bij een verkeerde keuze
kiest de leerling opnieuw. Dat bewaren wij niet, en de leraar ziet alleen hoeveel
leerlingen de module af hebben. De goede keuze gaat nooit vooraf naar het scherm. Een
casus reist mee naar een andere klas en in een leerlijn, en een collega leest hem mee.

### Het oefenbedrijf
Een klas runt een verzonnen zaak, week voor week: een lunchroom, een webwinkel of een
telefoonreparatie. De leraar kiest het aantal weken, het startgeld, de groepen en het nieuws
per week. De leerling kiest prijs, inkoop, uren en reclame, en schrijft op waarom. Daarna
rekent hij zelf de winst uit; pas dan gaat het bedrijf verder.
(`kern/oefenbedrijf.js`, `kern/oefenbedrijf-beeld.js`, `school/oefenbedrijf*.js`)
1. **Geen kans en geen model.** Dezelfde keuzes geven dezelfde week, en elke stap staat er.
   Het nieuws is bekend voordat iemand beslist.
2. **De getallen zijn oefengetallen van RTG** en zeggen niets over een echte zaak. Alleen het
   btw-tarief komt uit de tabel van het huis. Inkoop staat zonder btw; dat is een
   vereenvoudiging, en die staat op het scherm.
3. **Het blijft in de klas.** Er is geen zaakcode, klant of betaling, en geen verband met WorkOS.
   Dit is dus geen oefenversie van WorkOS maar een eigen spel met dezelfde vakken: kassa,
   voorraad, rooster en boekhouding.
4. **Geen cijfer en geen ranglijst.** De lijst van de leraar staat op naam. Hoe vaak iemand zich
   verrekende, wordt niet bewaard. Beoordelen kan met een gewone inleveropdracht ernaast.
5. **Niemand strandt.** Is het geld op, dan kan de leraar geld bijlenen. Dat staat als lening in
   beeld en kan alleen als het bedrijf echt stilstaat.

### Wat als? (directie en bestuur)

Vier vragen: meer of minder leerlingen, docenten die uitvallen, een lokaal dicht,
en een ander budget. `server/school/watals-regels.js` rekent alleen met klassen,
roosters, vaste docenten en budgetten die de school zelf invulde. Een norm (de
grootste klas, lesuren per docent) vult de school in; zonder norm komt er geen
antwoord. Wat ontbreekt staat bij de uitkomst. Er wordt niets bewaard, en het
recht is `bestuur`. Een vestiging sluiten kan nog niet: een klas is niet aan een
vestiging gekoppeld.

### De Beroepen-Bibliotheek

Hier stonden twee miljoen leer-apps uit een formule. Nu hebben alle tweehonderd
beroepen een eigen les, een vraag met uitleg en iets om te proberen (`kern/beroepenbieb/lessen-*.js`),
en links naar de schoollessen die het profiel al mag zien. Een naam in `data.js`
zonder les verschijnt niet, en het stadsweefsel en de knelpunthulp beloven hem dan ook niet. De
lessen zijn door RTG geschreven en nog niet door vakmensen nagekeken.

### Wat er niet is

*Met opzet niet (§11, §14):* een plagiaat- of AI-score, meekijken tijdens een
toets, een risicovoorspelling per leerling, een vergelijking tussen leerlingen
en het meten van klikgedrag.

*Nog niet, en het is een besluit van de eigenaar:* een discussieforum in de
klas. Dat raakt de kinderbescherming.

*Nog niet gebouwd:* aantekeningen in een document,
LTI en SCORM, videolessen via een externe dienst,  lesstof die AI
voorbereidt. Het voorbeeld voor een rubric is vaste tekst en geen AI.

---

## 18. Education OS -- het doelontwerp naast de code gelegd

Op 28 december 2026 leverde de eigenaar een strategisch doelontwerp aan: zestien
motoren die onderwijs aan de mens hangen en niet aan zijn inschrijving. Dit is
de vergelijking met wat er staat. **Een doelontwerp is geen besluit om te
bouwen**: `CONSOLIDATIE.md` laat geen nieuwe domeinen toe, en FoundationOS blijft
achter zijn productiepoort.

De kolom "staat er" noemt de eigenaar van nu. Een motor wordt dáár uitgebreid;
er komt geen tweede naast.

| Motor | Staat er | Wat ontbreekt |
|---|---|---|
| 1. Universal Knowledge | de Fabric: 195 leerdoelen met voorkennis en uitlegvormen (`kern/leerstof-fabric.js`) | versies, bronnen en beroepscompetenties per leerdoel; een brede inhoud |
| 2. Curriculum Compiler | **nieuw**: gaten, volgorde en niet-getoetste doelen (`kern/leerplan.js`); de cykluscontrole van het Leerhuis | een programma ontwerpen vanuit een einddoel in gewone taal; kerndoelen van een land |
| 3. Digital Learning Twin | Student Twin, geheugen, denkfouten, dagplan (§3 t/m §5b) | een route die uitlegt waarom hij van die van een ander verschilt |
| 4. Simulation Engine | scenario's in het Leerhuis (`acties-simulatie.js`), bedrijfstraining in Magnaat | **uitgebreid**: de praktijkcasus in een les en het oefenbedrijf voor een klas (§17). Geen koppeling met WorkOS |
| 5. Real World Learning | praktijkvoorstellen binnen een eigen organisatie (Leerhuis) | opdrachtgevers van buiten, met toezicht van de school |
| 6. Continuity Engine | leerpaspoort en overstap tussen twee RTG-scholen (§13) | **uitgebreid**: hervatten na jaren zit in het dagplan (§17). Kwalificaties van buiten RTG lezen wij niet |
| 7. Qualification Translator | niets | alles; vraagt officiële bronnen per land |
| 8. Opportunity Engine | de niveauladder (`kern/onderwijs-ladder.js`) en Carrière | routes met kosten, eisen en beurzen uit een echte bron |
| 9. Global Exchange | overstappakket en adapters (§13) | een activiteit tussen twee zelfstandige instellingen |
| 10. Civic Academy | burgerschap en maatschappijleer in de leerlijn; Beraad als aparte motor | de Discussiekamer is in deze repository niet gevonden |
| 11. Institutional Intelligence | belasting, financiën, HR, waarneming en de wat-als-vragen voor directie en bestuur | een vestiging sluiten, een nieuw programma |
| 12. Institutional Memory | het lesgeheugen en de instap voor een nieuwe docent (§9) | delen tussen scholen |
| 13. Education Recovery | **uitgebreid**: paspoort, voorkennispad, oefenen zonder klas en de startcheck (§17) | erkenning door een instelling of begeleider |
| 14. Knowledge Evolution | **nieuw**: welke lessen, opdrachten en toetsen een leerdoel raakt; in het Leerhuis per organisatie | broncontrole, schoolbreed zoeken en gecontroleerd publiceren |
| 15. Education Runtime | niets voor derden in School; `APPSTORE.md` is het derdenkanaal | vraagt een besluit over code van derden bij kinderen |
| 16. Trust Network | bewijs onder elk leerdoel; de hybride handtekening van het auditboek | een kwalificatie die buiten RTG om na te kijken is |

### Wat er nu gebouwd is, en onder welke grenzen

`kern/leerplan.js` leest de lessen van een klas en houdt ze naast de leerlijn.
Hij noemt wat ontbreekt en waarvoor het nodig is, wat wel gegeven maar nergens
getoetst is, en welke les vóór zijn voorkennis staat. Bij elk leerdoel is te
vragen welke activiteiten in deze klas een mens moet nakijken als het verandert.

- **De maatstaf is de leerlijn van RTG**, en dat staat in elk antwoord. "Niets
  ontbreekt" betekent niet dat een school aan de wet voldoet.
- **Het leest alleen.** Een gat vullen of accepteren doet de leraar.
- **Er staat geen leerling in**, en geen percentage.
- **Kennis uit een eerder jaar heet verondersteld**, niet ontbrekend.
- **Een lege leerlijn geeft een weigering** en nooit een geruststelling.

### De volgorde die hieruit volgt

Een motor leunt op wat er al is en vraagt geen bron van buiten: een
kwalificatie die buiten RTG om te controleren is (16). Motoren 5, 7, 8 en 9 vragen echte partners
of officiële gegevens; zonder die bron zou het verzonnen inhoud zijn.

---

## 19. De curriculumlaag -- officieel, eigen en van buiten naast elkaar

Opdracht van de eigenaar, 28 december 2026: RTG maakt zelf onderwijs, legt het
naast officiële eisen en neemt bestaand materiaal op. Eerst de analyse van de
broncode, daarna één afgebakende proef door de hele keten.

### Wat er stond, wat er nu bij is en wat ontbreekt

| Gebied | Eigenaar | Stand |
|---|---|---|
| 1. Official Curriculum Registry | de Fabric: `kern/leerstof-officieel.js` | **nieuw**, met twee vakken (po): Nederlands uit 2026 (19 doelzinnen), en rekenen en wiskunde uit 2026 (15) met de reeks van 2006 (11) ernaast. Er stonden alleen losse labels als `1F`, zonder bron |
| 2. Universal Knowledge | de Fabric | 195 leerdoelen met voorkennis; geen versie per leerdoel |
| 3. Lesson Studio | lesmodules (§17) | een docent maakt lessen, en een collega van dezelfde school kan meelezen vóór publicatie; geen vakinhoudelijke redactie |
| 4. Textbook Studio | LibraryOS: edities, credits, rechten, vrijgave (`LIBRARYOS.md`) | staat als besloten proef voor volwassen makers; een docent kan een vrijgegeven tekst in een les zetten (29 december 2026) |
| 5. Course Studio | Leerhuis: curricula met standen, voor organisaties | **uitgebreid**: School heeft eigen leerlijnen en cursussen, van concept tot in de klas (§17). Geen diploma's, studiepunten of inschrijving over klassen heen |
| 6. Exam Studio | toetsen op de motor, toetskeuring | **uitgebreid**: een vragenbank per klas en een voor de hele school (§17). Met een toetsmatrijs: per leerdoel een eigen aantal vragen. |
| 7. Simulation Studio | de praktijkcasus in een les, scenario's in het Leerhuis, Magnaat | **uitgebreid**: een oefenbedrijf voor een klas (§17). Proefjes met echte modellen ontbreken |
| 8. Existing Education Integration | lesmodules, adapters (§13) | **uitgebreid**: verwijzing met grond, houder en einddatum. Sinds 28 december 2026 ook invoer van Word, PowerPoint, pdf en Common Cartridge, en van toetsvragen uit QTI en Moodle XML (§17). Geen LTI, SCORM of CASE |
| 9. Curriculum Compliance | `kern/leerplan-officieel.js` | **nieuw**: per eis wat er is en wat er mist, voor een klas en de hele school |
| 10. Content Supply Chain | LibraryOS (instemming, bevroren editie) en Leerhuis (schrijver keurt niet goed) | niet aangesloten op de lessen van RTG zelf |
| 11. Knowledge Evolution | `uitgaveRaakt()` | **nieuw in de regels**: een nieuwe uitgave wijst de geraakte activiteiten aan. Nog geen scherm. Tussen rekenen 2006 en 2026 zegt hij weinig: daar is geen eis dezelfde gebleven |
| 12. Trust Network | leerpaspoort | **uitgebreid**: toets, cijfer en bewijs dragen hun grondslag. Buiten RTG om na te kijken: nog niet |

### De bron, en wat die niet zegt

Er staan drie uitgaven letterlijk in, met hun vastlegging erbij.
`node scripts/officieel-bron.js <map|pdf> --controle` zakt zodra één teken afwijkt.

| Vak | Uitgave | Bron | Status, nagekeken op `slo.nl` (28 december 2026) |
|---|---|---|---|
| Nederlands | kerndoel 1A t/m 9B, 19 doelzinnen | de bundel van SLO van juli 2026 (pdf) | in de wet sinds augustus 2026; elke school vanaf augustus 2031 |
| Rekenen en wiskunde | kerndoel 10A t/m 18B, 15 doelzinnen | dezelfde bundel (pdf) | in de wet sinds augustus 2026; elke school vanaf augustus 2031 |
| Rekenen en wiskunde (oud) | kerndoel 23 t/m 33 | de open data van SLO, release 2026.7 | **de reeks uit 2006**; bruikbaar tot een school overgaat, uiterlijk augustus 2031 |

- **Correctie.** Rekenen stond hier eerst als "geldend sinds augustus 2026". Dat
  was fout: de open data is van 2026, maar de kerndoelen erin zijn die uit 2006
  (vergeleken met het kerndoelenboekje). De datum van een publicatie is niet de
  datum van de eis.
- **De school kiest de reeks, RTG raadt niet.** Bij rekenen staan de kerndoelen
  van 2026 voorop en die van 2006 één knop verder. RTG weet niet welke school al
  over is; een toets of cijfer noemt daarom de nieuwe eis en, als die er is, ook
  de oude (`ook` in de grondslag). Een ouder cijfer verandert niet mee.
- **Eén regel is met het oog overgenomen**: de gestapelde breuken bij 10B vallen
  in platte tekst uit elkaar. Staat die regel er in een volgende bundel anders,
  dan stopt het script.
- De wettekst zelf is nog niet naast onze tekst gelegd.
- **Een status hangt aan één uitgave.** Een volgende begint weer op onbekend.
- **De koppeling met onze leerdoelen is een voorstel van RTG.** Geen
  vakspecialist heeft hem bekeken. Tot dat gebeurt is dit geen curriculumdekking.
- **Alle elf rekendoelen van 2006 hebben minstens één RTG-leerdoel** (28 december 2026). Voor
  wiskundetaal (23, groep 6), schriftelijk rekenen (30, groep 7) en de
  rekenmachine (31, groep 7) zijn er een les met vier uitlegvormen en eigen
  opgaven bijgekomen (`kern/leerstof-data/rekenen-aanpak.js`). De groep is een
  keuze van RTG; het kerndoel noemt geen jaar. Dit zijn onze eigen lessen, nog
  niet door een rekenspecialist nagekeken.
- **Een leerdoel is geen dekking van het kerndoel.** Vooral bij 30 niet: het
  systeem ziet of het antwoord en een tussenstap kloppen, en niet hoe een kind
  het op papier heeft opgeschreven. Dat blijft aan de leraar.
- **Een toets slaat niet stil een deel over.** Deze leerdoelen noemen hun vier
  soorten vragen (`vormen`). Kiest de leraar geen aantal, dan komt elke soort een
  keer langs; kiest hij minder, dan zegt de toetskeuring wat erbuiten valt. De
  antwoorden worden uit de vraag nagerekend (`test/rekenaanpak.test.js`).

### Rekenen en wiskunde 2026: denken telt mee

Van de 15 doelzinnen vragen er twee iets van de **school** (17A en 18B). Aan de
andere 13 hangt minstens één RTG-leerdoel; twaalf leerdoelen zijn nieuw.

- **Zeven maken hun eigen opgaven**: patronen, ruimte, stappenplannen,
  meetinstrumenten, modellen, snelheid en geheugen, en rekenen met het nieuws
  (`leerstof-data/rekenen-denken*.js`). De antwoorden worden uit de vraag
  nagerekend (`test/wiskunde2026.test.js`). De foute keuzes zijn fouten die
  kinderen maken, niet zomaar getallen.
- **Vijf dragen een opdracht**: bouwen en tekenen, je aanpak laten zien, een
  probleem zonder vaste aanpak, zelf een stappenplan bedenken en zelf iets
  onderzoeken (`leerstof-data/rekenen-maken.js`). De leraar beoordeelt.
- **Wat het systeem niet ziet**: een tekening, grafiek of bouwsel. Er komt alleen
  tekst binnen; dat staat bij de opdracht. Of een kind echt met een liniaal
  overweg kan, blijkt uit de vragen over aflezen ook niet.
- `rekenen.g8.kwadraten` hangt aan geen kerndoel: dat is stof van RTG.
- Groep, lessen en koppeling zijn een keuze van RTG en nog door geen
  rekenspecialist nagekeken.

### Nederlands: wat een mens moet beoordelen

Van de 19 doelzinnen vragen er twee iets van de **school** (1A en 1B: een rijke
taalomgeving). Die krijgen een eigen stand en geen leerdoel. Aan de andere 17
hangt nu minstens één RTG-leerdoel; 14 daarvan zijn nieuw.

- **Vijf maken hun eigen opgaven**: verhaal, genres, feit en mening,
  taalvariatie en bronnen (`leerstof-data/taal-gebruik.js`). De antwoorden worden
  uit de vraag afgeleid (`test/nederlands.test.js`). Alle zinnen zijn van RTG.
- **Negen dragen een opdracht** in plaats van oefenvragen: schrijven, spelen met
  taal, samenvatten, een gesprek, overleg, terugkijken, eigen taal, leesvoorkeur
  en wat een boek met je doet (`leerstof-data/taal-maken*.js`). Een quiz over
  gesprekken meet geen gesprek. Zo'n doel is daarom niet te oefenen, te toetsen of
  als oefen-huiswerk op te geven; de leraar zet de opdracht klaar en beoordeelt.
- **Van spreken en luisteren ziet het systeem niets.** Er komt een verslag binnen;
  dat staat bij de opdracht, zodat een leraar niet denkt dat het gemeten is.
- **Niets wacht op een opdracht.** Een ander leerdoel mag er geen als voorkennis
  vragen: dan stond een kind stil omdat zijn leraar er nog geen gaf.
- Groep, lessen en koppeling zijn een keuze van RTG en nog door geen
  taalspecialist nagekeken.

### Een vakspecialist kijkt het na

Tot 28 december 2026 bleef elke koppeling een voorstel, omdat er geen plek was om
haar te keuren. Die is er nu: in RTG School het deel **Voor vakspecialisten**
(`apps/rtgschool/nakijken.js`, regels in `kern/leerstof-nakijk.js`).

- **Wie.** Een mens met een eigen account, een vastgestelde identiteit en een
  vakbewijs voor dat vak dat RTG heeft gezien. Dat is het bestaande vakbewijs, met
  twee soorten erbij. Wie zijn eigen bewijs aftekende, komt er niet door.
- **Wat.** Per kerndoel de koppeling, en per leerdoel de les met uitleg,
  voorbeeldvragen en antwoorden of de opdracht. Afkeuren vraagt een reden.
- **Het oordeel hoort bij de tekst van dat moment** (`kern/leerstof-vinger.js`).
  Verandert de les, de koppeling of het bestand dat de opgaven maakt, dan staat er
  "opnieuw nakijken". Dat is grof met opzet: liever een keer te vaak.
- **Afkeuren weegt het zwaarst**, ook als een ander akkoord is. Elk oordeel is een
  regel erbij. Trekt RTG het vakbewijs in, dan telt het oordeel niet meer; is het
  alleen verlopen, dan wel.
- **Wat de school merkt.** Een afgekeurde koppeling heet nooit "aangeboden", en een
  afgekeurde les van RTG telt niet als les. De leraar ziet de reden en niet wie het
  was. Lessen gaan niet vanzelf dicht: dat besluit is van de leraar. Een nieuw
  cijfer noemt de koppeling "nagekeken" als alle kerndoelen erachter akkoord zijn;
  een ouder cijfer verandert niet mee. Het kantoor ziet de lijst met afkeuringen.
- **Wat het niet bewijst.** Een akkoord is het oordeel van een vakmens over onze
  tekst, geen besluit van SLO of de inspectie. Eén akkoord is genoeg; een tweede
  lezer is niet verplicht. **Er heeft nog geen echte specialist gekeken**: alles
  staat dus nog op "nog niet nagekeken".

### Regels die blijven staan

- **Vier soorten, nooit op één hoop**: een officiële eis, een RTG-leerdoel, eigen
  werk van de docent en materiaal van buiten.
- **Geen percentage.** Een les, een toets en een ongecontroleerde koppeling
  opgeteld ziet eruit als naleving. Er staan aantallen, en elk gat bij naam.
- **Elk antwoord noemt wat niet is vastgesteld**: of de koppeling klopt, of een
  toets goed meet, of het materiaal juist is, of leerlingen het beheersen en of
  de school aan de wet voldoet.
- **Materiaal van buiten telt pas mee met een grond.** Dat is een verklaring van
  de docent en geen juridische toets. Loopt het recht af of wordt het
  ingetrokken, dan gaat het stuk dicht en houdt het de volgende les niet tegen.
- **Een uitgave verandert nooit.** Een nieuwe komt ernaast; een ouder cijfer
  blijft wijzen naar de eisen waartegen het is gegeven.

### Wat de proef bewijst

`test/schoolofficieel.test.js` loopt van kerndoel 27 via een les van RTG, een les
van de docent en materiaal van buiten naar oefening, toets, het cijfer van een
mens en het leerbewijs. Hij haalt elke schakel om beurten weg, en doet daarna een
nieuwe uitgave (verzonnen, alleen in de toets), een ingetrokken recht, een
overstap naar een andere school en een stroomstoring.
