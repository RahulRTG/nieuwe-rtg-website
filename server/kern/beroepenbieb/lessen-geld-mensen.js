'use strict';
/* Beroepslessen: geld en administratie, mensen op het werk. De vorm staat in ./lessen-bouw.js. */
module.exports = {
  'Geld en administratie': [
    ['Boekhouder', 'Je legt vast wat er in een bedrijf binnenkomt en uitgaat, zodat iedereen weet hoe het ervoor staat.',
      'In een boekhouding staat alles twee keer: waar het geld vandaan komt en waar het naartoe gaat. Koop je een laptop van 1.000 euro, dan heb je 1.000 euro minder op de bank en voor 1.000 euro meer aan spullen. Zo blijven beide kanten altijd gelijk. Klopt dat niet, dan zit er een fout. Een balans is een foto op een moment: links wat je hebt, rechts hoe het betaald is, met eigen geld of met schuld.',
      'Een bedrijf heeft voor 50.000 euro aan bezit en 30.000 euro schuld. Hoeveel is het eigen vermogen?',
      '20.000 euro: bezit min schuld.',
      'Schrijf een week lang alles op wat je krijgt en uitgeeft. Klopt het met wat je nog hebt?', ['economie.vo.sparen', 'rekenen.g8.schatten']],
    ['Salarisadministrateur', 'Je zorgt dat iedereen op tijd het juiste loon krijgt.',
      'Bruto is het loon dat is afgesproken. Netto is wat je op je rekening krijgt, na aftrek van onder andere belasting en pensioen. Naast het loon bouw je vakantiegeld op, minstens 8 procent van je brutoloon. Op een loonstrook staat elke stap apart. Wie hem leest, kan een fout zelf vinden. Dat is de bedoeling: het is jouw geld.',
      'Iemand verdient 2.500 euro bruto per maand. Hoeveel is 8 procent vakantiegeld over een heel jaar?',
      '2.400 euro. Het jaarloon is 12 x 2.500 = 30.000 euro, en 8 procent daarvan is 2.400.',
      'Vraag iemand of je samen een loonstrook mag bekijken en zoek het verschil tussen bruto en netto.', ['loopbaan.mbo.arbeid', 'rekenen.g7.procenten']],
    ['Verzekeringsadviseur', 'Je helpt mensen kiezen welke risico\'s ze zelf dragen en welke ze delen met anderen.',
      'Een verzekering is samen sparen voor pech. Iedereen betaalt een klein bedrag, en wie pech heeft krijgt daaruit betaald. Dat is vooral zinvol voor schade die je zelf niet kunt betalen, zoals een brand. Een kapotte telefoon is vervelend, maar vaak nog te dragen. Het eigen risico is het deel dat je altijd zelf betaalt. Hoe hoger dat is, hoe lager meestal de premie.',
      'Van 1.000 mensen hebben er elk jaar 10 een schade van 5.000 euro. Hoeveel moet iedereen minstens inleggen om dat te betalen?',
      '50 euro: 10 x 5.000 = 50.000, gedeeld door 1.000 mensen. In het echt komen daar kosten bij.',
      'Schrijf vijf dingen op die mis kunnen gaan. Welke zou je zelf kunnen betalen?', ['economie.vo.sparen', 'wiskunde.havo.statistiek']],
    ['Kassamedewerker', 'Je rekent af en bent vaak de enige die een klant spreekt.',
      'Wisselgeld geef je door op te tellen in plaats van af te trekken. Is het 7,40 euro en krijg je een tientje, dan tel je hardop door: 7,50, 8, 10. De klant telt mee en ziet dat het klopt. Bij contant geld rond je in Nederland het hele bedrag af op 5 cent. Leg het briefje pas in de lade als het wisselgeld is gegeven, dan is er nooit ruzie over welk briefje het was.',
      'Een klant moet 7,38 euro betalen, doet dat contant en geeft 10 euro. Hoeveel krijgt hij terug?',
      '2,60 euro. Contant wordt 7,38 afgerond naar 7,40, en 10 min 7,40 is 2,60.',
      'Speel winkeltje met echte munten en geef wisselgeld door op te tellen.', ['rekenen.g6.kommagetallen', 'rekenen.g8.schatten']]
  ],
  'Mensen op het werk': [
    ['HR-adviseur', 'Je helpt een organisatie goed met haar mensen om te gaan, van aannemen tot afscheid.',
      'Hoeveel mensen er ziek zijn, druk je uit in een percentage. Anders kun je een klein en een groot bedrijf niet vergelijken. Het getal zegt alleen dat er iets is, niet wat. Is het hoog op een afdeling, dan ga je luisteren: is het te zwaar, is er ruzie, of was er gewoon griep? Naar de ziekte zelf mag een werkgever niet vragen. Dat is iets tussen de werknemer en de bedrijfsarts.',
      'Een team van 20 mensen werkt 20 dagen in een maand. Samen waren ze 16 dagen ziek. Wat is het verzuim in procenten?',
      '4 procent. Er waren 20 x 20 = 400 werkdagen, en 16 van de 400 is 4 procent.',
      'Bedenk drie vragen die je mag stellen aan iemand die na ziekte terugkomt, zonder naar de ziekte te vragen.', ['rekenen.g7.procenten', 'loopbaan.mbo.arbeid']],
    ['Recruiter', 'Je zoekt mensen die bij het werk passen, en werk dat bij mensen past.',
      'Ons hoofd kiest graag iemand die op ons lijkt. Daarom stelt een goede recruiter iedereen dezelfde vragen, en schrijft hij vooraf op wat een goed antwoord is. Vraag naar wat iemand echt gedaan heeft: "Vertel eens over een keer dat het misging." Dat zegt meer dan "Kunt u goed samenwerken?" Vragen over zwangerschap, geloof of gezondheid horen niet in een sollicitatiegesprek.',
      'Mag een recruiter vragen of je binnenkort kinderen wilt?',
      'Nee. Dat zegt niets over het werk en kan leiden tot discriminatie. Je hoeft er geen antwoord op te geven.',
      'Beantwoord voor jezelf: wanneer ging er iets mis, wat deed je toen, en wat leerde je?', ['loopbaan.mbo.solliciteren', 'maatschappijleer.vo.rechtsstaat']],
    ['Roostermaker', 'Je maakt de puzzel van wie wanneer werkt, zo dat het werk gedaan wordt en mensen kunnen rusten.',
      'Een rooster begint met regels die niet mogen buigen. Een belangrijke: na een werkdag hoort iemand in de regel 11 uur achter elkaar rust te krijgen. Pas daarna kijk je hoeveel mensen er per uur nodig zijn, en als laatste naar wensen. Verdeel de vervelende diensten eerlijk en laat zien hoe je dat deed. Mensen vinden een zwaar rooster minder erg dan een oneerlijk rooster.',
      'Een dienst eindigt om 23.00 uur. Hoe laat mag iemand op zijn vroegst weer beginnen, bij 11 uur rust?',
      'Om 10.00 uur de volgende ochtend.',
      'Maak een eerlijk weekrooster voor de klusjes thuis. Wat is moeilijk om goed te verdelen?', ['rekenen.g7.puzzel', 'loopbaan.mbo.arbeid']],
    ['Arbo-adviseur', 'Je zorgt dat mensen gezond thuiskomen van hun werk.',
      'Een gevaar pak je aan in een vaste volgorde. Kun je het weghalen, dan doe je dat. Kan het niet, dan scherm je het af. Lukt dat ook niet, dan laat je mensen er korter bij werken. Pas als laatste deel je bescherming uit, zoals oordoppen. Die volgorde is er omdat bescherming alleen werkt als iedereen haar altijd goed draagt. Een stillere machine werkt vanzelf.',
      'Een machine maakt te veel lawaai. Zet in de goede volgorde: oordoppen, een stillere machine kopen, een kast om de machine.',
      'Eerst een stillere machine, dan een kast eromheen, en als laatste oordoppen.',
      'Zoek een gevaar in huis en bedenk of je het kunt weghalen in plaats van ervoor waarschuwen.', ['veiligheid.mbo.werkplek', 'natuur.g6.lichaam']]
  ]
};
