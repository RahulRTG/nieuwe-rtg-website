'use strict';
/* Beroepslessen: bouw en afbouw, hout. Per rij: naam, wat je doet, de les, een
   vraag, het antwoord, iets om zelf te proberen, en de RTG-lessen die je nodig hebt. */
module.exports = {
  'Bouw en afbouw': [
    ['Timmerman', 'Je maakt en plaatst kozijnen, daken, vloeren en trappen. Je werkt van een tekening naar iets dat past.',
      'Een timmerman controleert elke hoek voordat hij iets vastzet. Dat kan zonder dure spullen, met de 3-4-5-regel. Zet vanuit de hoek op de ene kant 60 cm uit en op de andere kant 80 cm. Is de schuine afstand tussen die twee punten precies 100 cm, dan is de hoek haaks. Hoe groter je meet, hoe kleiner de fout. Een kozijn dat een halve graad scheef staat, geeft een deur die klemt.',
      'Je zet 90 cm en 120 cm uit. Hoe lang moet de schuine kant zijn bij een rechte hoek?',
      '150 cm. Het is dezelfde driehoek als 3-4-5, maar dan 30 keer zo groot: 3 x 30, 4 x 30 en 5 x 30.',
      'Controleer met een rolmaat of een hoek van je kamer echt haaks is.', ['wiskunde.vo.pythagoras', 'rekenen.g6.meetinstrumenten']],
    ['Metselaar', 'Je bouwt muren van steen en mortel. Je werkt laag voor laag, langs een strak gespannen draad.',
      'Stenen liggen nooit recht boven elkaar. Elke laag verspringt, zodat een voeg altijd op een steen rust. Dat heet metselen in verband. Een muur met doorlopende voegen scheurt daar het eerst, want de mortel is zwakker dan de steen. Een laag is de steen plus een voeg. Die maat bepaal je vooraf, zodat de muur precies goed uitkomt onder het kozijn.',
      'Een steen met voeg is samen 6,25 cm hoog. Hoeveel lagen heb je nodig voor een muurtje van 1 meter?',
      '16 lagen, want 100 : 6,25 = 16.',
      'Bouw met blokjes een muurtje in verband en een muurtje met rechte voegen. Duw zachtjes tegen allebei.', ['rekenen.g6.kommagetallen', 'natuur.g7.kracht']],
    ['Schilder', 'Je beschermt hout, muren en metaal met verf en je maakt ze mooi. Het meeste werk zit in de voorbereiding.',
      'Verf hecht niet op vet of op losse deeltjes. Daarom eerst schoonmaken, dan schuren, dan stofvrij maken en pas dan gronden en aflakken. Wie een stap overslaat, ziet de verf na een winter bladderen. Buiten schilder je niet in de regen of in de volle zon: de verf droogt dan te langzaam of juist te snel. Op de bus staat hoeveel vierkante meter je met een liter doet.',
      'Een muur is 4 meter breed en 2,5 meter hoog. Je doet twee lagen, en een liter is genoeg voor 10 vierkante meter. Hoeveel liter heb je nodig?',
      '2 liter. De muur is 4 x 2,5 = 10 vierkante meter, en je schildert hem twee keer.',
      'Zoek op een bus verf op hoeveel vierkante meter je ermee doet, en reken uit hoeveel je voor je kamer nodig hebt.', ['rekenen.g6.omtrek-opp', 'wiskunde.vo.opp-omtrek']],
    ['Tegelzetter', 'Je legt vloeren en wanden van tegels, vlak en waterdicht. Vaak in badkamers en keukens.',
      'Een tegelzetter begint niet zomaar in een hoek. Hij meet het midden op en legt de tegels eerst los neer. Zo ziet hij of er aan de rand een smal strookje overblijft. Dan schuift hij een halve tegel op, zodat links en rechts even breed zijn. Koop altijd wat extra: er breekt weleens een tegel en je snijdt stukken weg.',
      'Een vloer is 3 bij 2 meter. De tegels zijn 50 bij 50 cm. Hoeveel tegels koop je als je 10 procent extra neemt?',
      '27 tegels. Er gaan 6 x 4 = 24 tegels op de vloer. Tien procent erbij is 26,4, en je rondt naar boven af.',
      'Teken een vloer op ruitjespapier en schuif met het patroon tot de randen even breed zijn.', ['rekenen.g6.schaal', 'rekenen.g7.procenten']],
    ['Dakdekker', 'Je maakt daken waterdicht, met pannen of met dakbedekking. Je werkt op hoogte, dus altijd met beveiliging.',
      'Water loopt naar beneden. Daarom begin je onderaan en ligt elke rij over de rij eronder. Draai je dat om, dan loopt het water juist onder de pannen. De lastigste plekken zijn niet het grote vlak, maar de randen: bij de schoorsteen, het dakraam en de goot. Daar ontstaan de meeste lekken. Een lek zit vaak hoger dan de natte plek op het plafond, want water kruipt langs het hout.',
      'Een dak heeft twee schuine kanten van 8 meter lang en 5 meter hoog, langs de helling gemeten. Hoeveel vierkante meter is dat samen?',
      '80 vierkante meter: 8 x 5 = 40 per kant, en er zijn twee kanten.',
      'Kijk vanaf de straat naar een pannendak. Welke rij ligt bovenop? Ga zelf nooit een dak op.', ['wiskunde.vo.opp-omtrek', 'aardrijkskunde.g8.klimaat']],
    ['Stratenmaker', 'Je legt straten, pleinen en stoepen. Wat je ziet zijn de stenen, maar het werk zit eronder.',
      'Een straat is zo goed als zijn zandbed. Is het zand niet vlak en goed aangetrild, dan zakt de straat weg waar auto\'s rijden. De randen krijgen een band, anders schuiven de stenen naar buiten. En een straat ligt nooit helemaal vlak: hij loopt een klein beetje af, zodat regen naar de put stroomt en niet blijft staan.',
      'Een terras is 6 bij 4 meter. Er gaan 50 klinkers in een vierkante meter. Hoeveel klinkers heb je nodig?',
      '1.200 klinkers. Het terras is 24 vierkante meter, en 24 x 50 = 1.200.',
      'Zoek na een regenbui op een plein waar het water heen loopt. Daar zit het laagste punt.', ['rekenen.g6.omtrek-opp', 'natuur.g7.kracht']],
    ['Kraanmachinist', 'Je tilt zware lasten met een kraan. Je rekent eerst, en je tilt daarna.',
      'Wat een kraan aankan, hangt niet alleen af van het gewicht. De afstand telt net zo zwaar mee. Hangt dezelfde last twee keer zo ver weg, dan trekt hij twee keer zo hard aan de kraan. Dat heet het moment: gewicht maal afstand. In de cabine hangt een tabel die per afstand zegt hoeveel je mag tillen. Bij harde wind stop je, want een last vangt wind als een zeil.',
      'Een kraan kan op 20 meter afstand 2 ton tillen. Hoeveel ton is dat op 10 meter, als het moment gelijk blijft?',
      '4 ton. Het moment is 20 x 2 = 40, en 40 : 10 = 4. De echte tabel van de kraan gaat altijd voor.',
      'Houd een pak melk vlak bij je lijf, en daarna met een gestrekte arm. Voel het verschil.', ['natuur.g7.kracht', 'natuurkunde.havo.formules']]
  ],
  'Hout en interieur': [
    ['Meubelmaker', 'Je maakt tafels, kasten en stoelen, vaak op maat. Je kiest het hout zelf uit.',
      'Hout blijft bewegen, ook als het al jaren een tafel is. In een vochtige zomer zet het uit, in een warme kamer krimpt het. Dat gebeurt vooral in de breedte en bijna niet in de lengte. Een meubelmaker laat het blad daarom los genoeg op het onderstel zitten om te kunnen bewegen. Lijm je het rondom vast, dan scheurt het blad.',
      'Een tafelblad van 40 cm breed krimpt 2 procent in de breedte. Hoeveel millimeter is dat?',
      '8 millimeter. Twee procent van 400 mm is 8 mm.',
      'Kijk onder een houten tafel hoe het blad vastzit. Zie je gleuven of klemmetjes met ruimte?', ['rekenen.g7.procenten', 'natuur.g6.materialen']]
  ]
};
