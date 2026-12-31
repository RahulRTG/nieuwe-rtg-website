/* De eigenaarsregels van het RTG Controleregister: DE LEDENLAAG.

   Het vervolg van ./tabel.js, en om dezelfde reden een eigen bestand: de tabel
   liep tegen de 10 KB (keuringsregel 13) en dat is de dakpan die zegt dat er
   een tweede onderwerp in zit. Dat onderwerp is de kant van het LID zelf: wat
   een lid over zijn eigen account beheert (/api/mijn). RTG Service staat niet
   hier maar in ./tabel.js, VOOR de office-regel, want de kantoorkant van de
   hulplijn is servicewerk en geen kantoorwerk.

   VOLGORDE IS GEDRAG, ook hier: deze lijst wordt achter ./tabel.js geplakt en
   voor ./tabel-hdi.js, precies waar hij stond toen hij nog in de tabel zelf
   zat. Wie hier een regel tussenvoegt, verandert waar alles eronder
   terechtkomt. */
'use strict';

module.exports = [
  /* Zakelijk kopen (/api/aankoop, kern/aankoop): op rekening van een bedrijf. De verkopende
     en betalende zaak hebben /api/supplier/aankoop en vallen onder dezelfde regel: een
     aankoop met akkoord, budget, factuur en creditnota is een geldstroom. */
  [/\/api\/(?:supplier\/)?aankoop(?:\/|$|\s)/, 'financien', 'Financiën'],
  // Privédoelen en eigen waarnemingen horen bij dezelfde service-eigenaar als
  // /api/doelen. Deze codetoewijzing verleent geen inzage in ledengegevens.
  [/(?:^|\s)\/api\/creator(?:\/|\s|$)/, 'klantenservice', 'Klantenservice'],
  /* DE ZELFBEDIENINGSLAAG VAN HET LID -- /api/mijn en de mijn-schermen.

     Kwam mee met de samenvoeging en viel met tweeentwintig punten op de
     restpost: vier werkprocesfamilies, veertien API-deuren en vier schermen.
     Dat is precies de reden dat de terugval rood is en niet stil groen --
     onbekend werk hoort niet bij Onderzoek te belanden, en hier ging het om de
     laag waar een lid zijn wachtwoordherstel, zijn tweefactor en zijn
     toestemmingen beheert.

     HET ZIJN TWEE FAMILIES EN GEEN EEN, dus staan er twee regels. Ze bij elkaar
     vegen zou korter zijn en onwaar: wie de tweefactor van een lid beheert doet
     ander werk dan wie zijn toestemmingen beheert, en het controleregister is
     er juist om die vraag te kunnen stellen.

       beveiliging  tweefactor, sessies, herstelkanaal -- dezelfde familie als
                    /login, /logout en /api/auth/tweede, die hierboven al bij
                    Intern & IT liggen.
       zeggenschap  gegevens, post (afmelden en voorkeuren) en relaties --
                    dezelfde familie als /api/privacy, /api/toestemming en
                    /api/inzagekaart, die alle drie bij Juridisch liggen.

     De schermen (/apps/mijn-*.html) staan in hetzelfde patroon als hun routes,
     om de reden die een paar regels hierboven bij routedekking staat: losse
     regels lopen na een hernoeming uit elkaar, en dan hangt het scherm ergens
     anders dan de deur die het bedient. */
  [/(?:^|\/)mijn[-/](?:tweefactor|sessies|herstelkanaal)/, 'intern', 'Intern & IT'],
  [/(?:^|\/)mijn[-/](?:gegevens|post|relaties|neigingen)/, 'juridisch', 'Juridisch'],
  /* RTG NEIGING (/api/neiging, NEIGING.md) HOORT BIJ DIEZELFDE ZEGGENSCHAP, en
     daarom staat `neigingen` hierboven in de schermregel en het routepad hier.

     Twee regels en niet een, om precies de reden die vier regels hierboven bij
     de schermen staat: het SCHERM heet mijn-neigingen.html en past op het
     mijn-patroon, de ROUTES heten /api/neiging/* en passen daar niet op. Ze bij
     elkaar vegen met een losser patroon zou beide families raken die er niets
     mee te maken hebben.

     WAAROM JURIDISCH EN NIET INTERN. Dit is dezelfde familie als
     mijn-gegevens: wat RTG van u weet, waarvoor het gebruikt mag worden, en de
     knop om het weg te halen. `vergeet` en `niet-voor` zijn zeggenschap over
     eigen gegevens, precies zoals /api/privacy en /api/toestemming. Het
     verschil met mijn-gegevens is de INHOUD (neigingen tegenover
     personalia) en niet het werk. */
  [/(?:^|\/)api\/neiging(?:\/|$)/, 'juridisch', 'Juridisch'],
  /* EEN DERDE FAMILIE: HET EIGEN LIDMAATSCHAP (/api/mijn/abonnement).

     Hij viel op de restpost toen de ledenkant van het lidmaatschap erbij kwam --
     zien wat er loopt, lezen wat opzeggen gaat doen, en opzeggen. Precies het
     soort werk waarvoor die terugval rood is: onbekend werk hoort niet stil bij
     Onderzoek te belanden.

     DE BALIE, EN NIET JURIDISCH OF FINANCIEN. Dat is geen smaak maar een
     afleiding: de KANTOORkant van exact dit werk ligt al bij de Ledenbalie
     (/api/aanmelding/opzeggen en /beslis, regel 26 van ../tabel.js). Deze drie
     routes zijn de ledenkant ervan -- dezelfde contracten, hetzelfde
     betaalschema, dezelfde `zegOpLidmaatschap`. Twee kanten van een handeling in
     twee kamers leggen is precies het uiteenlopen waar de schermregel hierboven
     over klaagt.

     Waarom dus niet Juridisch: een lidmaatschap is geen AVG-recht maar een
     overeenkomst, en de Juridisch-familie hierboven is uitdrukkelijk
     `zeggenschap` over gegevens. En niet Financien: daar hangt het GELD
     (/api/factuur, /api/bank/akkoord), en deze routes verplaatsen niets -- ze
     beeindigen een verplichting. Het bedrag komt van het contract. */
  [/(?:^|\/)mijn[-/]abonnement/, 'balie', 'De Ledenbalie'],
  /* Zelf gast worden (/api/mijn/pas/gast, besluit C5) is dezelfde ledenkant van het
     lidmaatschap: de kantoorkant (/api/office/pas/gast) is een balieHANDELING op
     naam, en de opzegweg eronder is exact die van /api/mijn/abonnement. */
  [/(?:^|\/)mijn[-/]pas(?:\/|$)/, 'balie', 'De Ledenbalie'],

  /* RTG Vertegenwoordiging (CARRIERE.md par. 6a en 6b) hoort in deze familie en
     niet bij de Ledenbalie: die doet inzage in het dossier van een lid met een
     reden, terwijl RTG hier juist GEEN partij is -- de client machtigt zijn
     eigen vertegenwoordiger en aanvaardt zelf. Een machtiging waarmee een mens
     commercieel namens een mens handelt is een rechtsfiguur, net als `mijn-
     relaties` hierboven, en ligt dus bij Juridisch.

     Een regel voor de routes, het scherm EN de functie, zodat ze niet bij drie
     kamers belanden. Hij sluit af op `(?:[\s/]|$)` en niet op een schuine
     streep, want de functiecatalogus draagt het KALE prefix als codepunt
     (../../functies/register/cat-life.js) -- dezelfde halve dekking waar de
     tenant-regels in ./tabel.js voor waarschuwen. */
  [/\/api\/vertegenwoordiging(?:[\s/]|$)|\/vertegenwoordiging\.html/, 'juridisch', 'Juridisch'],


  /* HET SCHERM WAAROP EEN LID ZIJN IDENTITEIT AANTOONT hoort bij dezelfde kamer
     als de kant waar een medewerker het aftekent: `office/verifications` ligt in
     ./tabel.js bij Juridisch, met de reden dat een mens van RTG een stuk ZIET en
     tekent dat hij het heeft gezien -- zonder de inhoud te beoordelen, want RTG
     is geen inspectie. Dit is de andere helft van precies die handeling, en de
     twee helften over twee kamers verdelen betekent dat niemand de keten ziet.

     Hij staat hier en niet in ./tabel-breed.js omdat die het brede patroon
     `verify` naar Intern & IT stuurt. Dat is juist voor de technische
     verify-routes (een token, een passkey) en verkeerd voor deze: hier draait
     het niet om een sleutel maar om een identiteitsbewijs. Smal gaat voor
     breed, en deze lijst wordt voor die brede geplakt. */
  [/\/apps\/verificatie\.html/, 'juridisch', 'Juridisch']
];
