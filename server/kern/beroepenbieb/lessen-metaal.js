'use strict';
/* Beroepslessen: metaal, machines en voertuigen. De vorm staat in ./lessen-bouw.js. */
module.exports = {
  'Metaal en machines': [
    ['Lasser', 'Je smelt metaal aan elkaar tot een geheel, van hekken tot schepen en leidingen.',
      'Metaal zet uit als het warm wordt en krimpt weer bij het afkoelen. Las je een lange naad in een keer, dan trekt het werkstuk krom. Een lasser zet de delen daarom eerst op een paar punten vast, en last dan kleine stukken om en om. Het licht van de lasboog is zo fel dat het je ogen verbrandt, ook als je even van opzij kijkt. Zonder laskap kijk je dus nooit, en je blijft op afstand.',
      'Staal van 1 meter wordt per graad 0,012 millimeter langer. Hoeveel langer wordt een balk van 2 meter die 100 graden warmer wordt?',
      '2,4 millimeter: 0,012 x 2 x 100 = 2,4.',
      'Zoek bij een brug de smalle spleet in het wegdek. Die is er om het staal ruimte te geven op warme dagen.', ['natuur.g6.materialen', 'rekenen.g8.meten-metriek']],
    ['Verspaner', 'Je maakt precieze onderdelen door met een draaibank of freesmachine metaal weg te halen.',
      'Een boor heeft een ideale snelheid aan de rand, en die hangt af van het materiaal. Een dikke boor legt per rondje meer weg af dan een dunne. Daarom draait een dikke boor langzamer. Te snel, dan wordt hij heet en bot. De formule: toerental = snelheid x 1.000 : (3,14 x diameter in millimeters). Een verspaner meet op honderdsten van een millimeter, dunner dan een haar.',
      'Je boort in staal met 30 meter per minuut en een boor van 10 millimeter. Hoeveel toeren per minuut is dat ongeveer?',
      'Ongeveer 955 toeren: 30 x 1.000 = 30.000, en 30.000 : 31,4 is ruim 955.',
      'Laat een munt en een schoteltje een rondje rollen. Welke legt meer weg af?', ['rekenen.g7.rekenmachine', 'natuurkunde.havo.eenheden']],
    ['Smid', 'Je vormt gloeiend staal met hamer en aambeeld, voor hekken, gereedschap en kunst.',
      'Heet staal is zacht en laat zich vormen. De kleur vertelt hoe heet het is: van donkerrood naar oranje naar geel. Zakt de kleur terug naar donker, dan stop je met slaan en gaat het stuk weer in het vuur. Wie doorslaat op te koud staal, krijgt scheuren. Bij smeden gaat er bijna geen metaal weg. Wordt een staaf langer, dan wordt hij dus dunner.',
      'Een staaf is 10 centimeter lang. Je smeedt hem tot hij half zo dik is, gemeten aan het oppervlak van de doorsnede. Hoe lang is hij dan?',
      '20 centimeter. Er blijft evenveel staal over, dus half zo dik betekent twee keer zo lang.',
      'Rol een balletje klei uit tot een sliert en meet hoe de lengte groeit terwijl hij dunner wordt.', ['natuurkunde.vwo.dichtheid', 'natuur.g6.materialen']]
  ],
  'Voertuigen': [
    ['Automonteur', 'Je onderhoudt en repareert auto\'s. Je werkt met gereedschap en met een computer die de auto uitleest.',
      'Een storingscode zegt niet welk onderdeel kapot is, maar welke meting niet klopt. Een code over de zuurstofsensor kan komen door de sensor, maar ook door een lek in de uitlaat of een losse stekker. Een goede monteur meet dus eerst en vervangt dan pas. Bij een gewone benzinemotor bestaat elke cyclus uit vier slagen: inlaten, samenpersen, verbranden en uitlaten. Daarvoor draait de motor twee rondjes.',
      'Een motor draait 3.000 toeren per minuut. Hoe vaak per minuut verbrandt een cilinder brandstof?',
      '1.500 keer. Er zijn twee rondjes nodig voor een verbranding, dus 3.000 : 2.',
      'Zoek met een volwassene in het boekje van een auto op wat de lampjes op het dashboard betekenen.', ['natuurkunde.havo.formules', 'informatica.havo.begrippen']],
    ['Fietstechnicus', 'Je repareert en bouwt fietsen, ook elektrische. Je stelt af tot alles licht loopt.',
      'Een versnelling is rekenen met tandwielen. Heeft het voorblad 44 tanden en het tandwiel achter 22, dan draait het wiel 2 keer rond bij een keer trappen. Een klein tandwiel achter geeft snelheid, een groot tandwiel geeft kracht voor een helling. Een versleten ketting is langer geworden en slijpt de tandwielen mee. Vervang je hem op tijd, dan spaar je de rest.',
      'Voor 44 tanden, achter 22, en het wiel legt per rondje 2,1 meter af. Hoe ver kom je met een keer trappen?',
      '4,2 meter: het wiel draait 44 : 22 = 2 keer, en 2 x 2,1 = 4,2.',
      'Tel de tanden van je eigen fiets en reken uit hoe ver je komt met een keer trappen.', ['rekenen.g7.verhoudingen', 'natuur.g7.kracht']],
    ['Vrachtwagenmonteur', 'Je houdt vrachtwagens veilig op de weg, vaak met grote en zware onderdelen.',
      'Een vrachtwagen remt met lucht. Het slimme zit in de parkeerrem: een sterke veer drukt de rem dicht, en luchtdruk houdt hem open. Valt de lucht weg door een lek, dan gaat de rem dus vanzelf dicht. Een systeem dat bij een storing naar de veilige kant valt, heet faalveilig. Dat idee kom je overal in de techniek tegen, van liften tot treinen.',
      'Een vrachtwagen verliest al zijn luchtdruk. Rijdt hij weg of blijft hij staan?',
      'Hij blijft staan. Zonder lucht drukt de veer de rem dicht.',
      'Bedenk van drie apparaten wat er gebeurt als de stroom uitvalt. Welke valt naar de veilige kant?', ['natuur.g7.kracht', 'natuurkunde.havo.formules']]
  ]
};
