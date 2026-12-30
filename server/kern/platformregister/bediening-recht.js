/* Het platformregister (deelmodule): WAT EEN MENS ALTIJD OVER ZICHZELF MAG --
   en dat is een andere reden dan de rest van ./bediening.js.

   WAAROM DIT UIT ./bediening.js IS GEKNIPT. Dat bestand ging over de 10 kB van
   keuringsregel 13, en de naad stond er al in: hij droeg TWEE soorten
   onschakelbaarheid met twee verschillende gronden, en een regel erbij duwde hem
   eroverheen.

     ./bediening.js     de besturing van het PLATFORM. Een schakelaar die de
                        schakelkast uitzet is geen schakelaar; een
                        gezondheidscontrole die je kunt uitzetten meldt nooit meer
                        iets. Hier gaat het over de machine.
     dit bestand        de RECHTEN VAN EEN MENS over zijn eigen account. Die
                        staan niet in de functiecatalogus omdat een knop erop
                        iets wegneemt wat een lid altijd hoort te kunnen. Hier
                        gaat het over de persoon.

   Dat verschil is niet cosmetisch. Wie de platformlijst leest, vraagt "kan dit
   uit zonder dat de server stuk gaat". Wie deze lijst leest, vraagt "mag RTG dit
   een mens afnemen". Dat tweede is een juridische en morele vraag en geen
   technische, en hij hoort niet tussen de gezondheidscontroles te staan.

   De beide lijsten worden in ./bediening.js weer samengevoegd, zodat
   ../platformregister.js en scripts/activering.js EEN lijst blijven zien. Er komt
   dus geen tweede register bij -- alleen een tweede bladzijde.

   DE LIJST IS UITPUTTEND. Wat er niet op staat en ook in geen functie zit, komt
   als 'onbenoemd' terug en valt op (scripts/activering.js). Een prefix hier
   zetten is dus een BESLUIT: het zegt dat RTG deze weg nooit centraal dichtdraait.
   Schrijf de grond erbij, en schrijf hem in de vorm van de regels hieronder --
   niet "dit hoort open te staan" maar wat er misgaat als hij dichtgaat. */
'use strict';

module.exports = [
  ['/api/bezwaar', 'Bezwaar maken', 'Bezwaar tegen een besluit over eigen inhoud, en de stand daarvan.',
    'een besluit zonder weg terug mag RTG een mens niet geven; daarom staat hier geen schakelaar op'],
  ['/api/mijn/aanmelding', 'Eigen aanmelding', 'De stand van een aanvraag die iemand zelf deed.',
    'wie wacht op een besluit moet dat altijd kunnen nazien'],
  ['/api/privacy', 'Privacyrechten', 'Inzage, export en verwijdering: de rechten van de betrokkene.',
    'een wettelijk recht is geen functie met een schakelaar'],
  ['/api/toestemming', 'Toestemming', 'Waar een lid ja of nee zegt tegen een verwerking.',
    'zie privacyrechten: de grondslag zelf is niet schakelbaar'],
  ['/api/inzagekaart', 'De inzagekaart', 'Wie heeft er in uw dossier gekeken, wanneer en met welke reden.',
    'zien wie in uw gegevens keek is hetzelfde AVG-recht als inzage zelf; een knop die dat dichtzet hoort niet te bestaan'],

  /* DE ZELFBEDIENING VAN HET LID OVER ZIJN EIGEN ACCOUNT.

     Zes prefixen die met de samenvoeging binnenkwamen en aan geen enkele
     functie hingen. Ze staan hier en niet in de functiecatalogus om dezelfde
     reden als /api/privacy drie regels hierboven: dit is geen dienst die je
     aanbiedt maar het beheer van je eigen account, en een schakelaar erop zet
     iets uit wat een lid altijd hoort te kunnen.

     Bij de beveiligingskant is dat het scherpst: een schakelaar op tweefactor
     of op het sluiten van sessies is een knop waarmee het huis de verdediging
     van een lid uitzet zonder dat dat lid er iets over te zeggen heeft. Bij het
     herstelkanaal geldt hetzelfde een slag erger -- wie daar de deur dichtzet,
     sluit iemand buiten zijn eigen account.

     De postkant is de enige waar je over kunt twijfelen, en daar staat het
     antwoord in het recht zelf: afmelden voor post is geen voorkeur die RTG
     mag intrekken. */
  ['/api/mijn/tweefactor', 'Tweefactor van het lid', 'Aanzetten, bevestigen, herstelcodes en weer uitzetten.',
    'een schakelaar hierop zet de verdediging van een lid uit zonder dat het lid daar iets over te zeggen heeft'],
  ['/api/mijn/sessies', 'Eigen sessies', 'Waar ben ik ingelogd, en het op afstand sluiten daarvan.',
    'een lid moet altijd een sessie kunnen sluiten die hij niet vertrouwt; dat is geen dienst maar een noodrem'],
  ['/api/mijn/herstelkanaal', 'Herstelkanaal', 'Het e-mailadres of telefoonnummer waarmee je weer binnenkomt.',
    'wie dit dichtzet sluit iemand buiten zijn eigen account'],
  ['/api/mijn/gegevens', 'Eigen gegevens', 'De gegevens die het lid over zichzelf beheert.',
    'zie privacyrechten: inzage in en beheer van je eigen gegevens is een recht en geen functie'],
  ['/api/mijn/post', 'Postvoorkeuren', 'Welke berichten wil ik wel en niet, en het volledig afmelden.',
    'afmelden voor post is een recht van de ontvanger; een schakelaar die dat intrekt hoort niet te bestaan'],
  ['/api/mijn/relaties', 'Eigen relaties', 'Met wie deelt dit account gegevens, en het intrekken daarvan.',
    'zie toestemming: het intrekken van een grondslag is niet schakelbaar'],
  /* Toestelbinding hoort bij de beveiligingskant hierboven en niet bij de
     zeggenschapskant: het bindt een sessie aan het toestel waarop zij draait
     (server/routes/member/toestellen.js), en intrekken sluit de sessies mee --
     kern/identiteit/bezitspaden.js noemt dat pad met zoveel woorden. Dezelfde
     verklaring staat al in kern/bestuursroutes.js regel 26; deze twee horen
     hetzelfde te zeggen. */
  ['/api/mijn/toestel', 'Eigen toestellen', 'Een sessie binden aan dit toestel, het een naam geven, en het weer intrekken.',
    'intrekken is een noodrem die sessies sluit; een schakelaar die dat wegneemt laat een verloren toestel ingelogd'],
  /* Exact dezelfde zeven rechten als bestuursroutes.js. Aanbod en tekenen
     vallen onder tg-aanmeld; een nieuw onderpad erft geen uitzondering. */
  ['/api/mijn/abonnement', 'Eigen lidmaatschap', 'Het lidmaatschap dat dit account heeft.',
    'een lid moet zijn eigen overeenkomst kunnen blijven inzien', { exact: true }],
  ['/api/mijn/abonnement/opzegvoorbeeld', 'Eigen opzegvoorbeeld', 'De gevolgen van het opzeggen lezen.',
    'een lid moet de gevolgen kennen voordat hij zijn overeenkomst opzegt', { exact: true }],
  ['/api/mijn/abonnement/opzeggen', 'Eigen opzegging', 'De eigen overeenkomst opzeggen.',
    'wie zich mag verbinden mag zich losmaken', { exact: true }],
  ['/api/mijn/abonnement/automatisch/betalen', 'Eigen abonnementsbetaling', 'De eigen getekende verplichting betalen.',
    'gesloten instroom mag een bestaande betaalverplichting niet onbetaalbaar maken', { exact: true }],
  ['/api/mijn/abonnement/automatisch/herstel', 'Eigen betaalherstel', 'De bestaande betaling controleren en herstellen.',
    'een onzekere betaling moet ook bij gesloten instroom herstelbaar blijven', { exact: true }],
  ['/api/mijn/abonnement/automatisch/intrekken', 'Eigen voorstel intrekken', 'Een voorstel zonder betaalstart veilig intrekken.',
    'gesloten instroom mag een lid niet vasthouden aan een open voorstel', { exact: true }],
  ['/api/mijn/abonnement/automatisch/stand', 'Eigen contractstand', 'De eigen overeenkomst en betaalstand lezen.',
    'een lid moet zijn eigen afspraak en betaalbewijs kunnen blijven inzien', { exact: true }],
  /* Van een betaalde pas naar gast, door het lid zelf (besluit C5): dezelfde afweging. */
  ['/api/mijn/pas/gast', 'Zelf gast worden', 'Het lid kiest zelf om gast te worden, nu of aan het eind van zijn periode.',
    'wie zich mag verbinden mag zich losmaken; een schakelaar hierop houdt een lid vast aan een pas die hij niet meer wil']
];
