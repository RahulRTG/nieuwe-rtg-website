/* Functiecatalogus "RTG Life": de lagen over het leven van het lid.
   Zie docs/life.md voor hun samenhang.

   Los schakelbaar en niet als een blok, want ze doen echt verschillende dingen:
   iemand die zijn medicatieschema wil en zijn stemming niet, hoort dat te kunnen
   kiezen. Alles staat standaard AAN -- deze lagen delen niets, ze staan hier om
   uit te KUNNEN, niet omdat ze riskant zijn.

   Twee deuren uit deze stapel staan met REDEN buiten de kast (zie de lijst in
   scripts/schakelbaar.js): /api/toestemming, omdat een knop die het intrekscherm
   dichtzet niet hoort te bestaan, en /api/toestel/meting, omdat die op een
   toestelsleutel binnenkomt en niet op een ledensessie. */
const { LEDEN, LEDEN_RTF } = require('./doelgroepen');

module.exports = [
  { id: 'experience-platform', categorie: 'Eigen apps', naam: 'RTG Experience Platform',
    standaard: true, doelgroepen: LEDEN,
    uitleg: 'De vier werelden, hun contextprojecties, resume state, attention en gebrokerde acties. Domeinen blijven eigenaar van hun brondata.',
    apps: ['living-world'], paden: ['/api/experience', '/api/living-world', '/api/personalos'] },
  { id: 'life', categorie: 'Eigen apps', naam: 'RTG Life (het ene scherm)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Het overzichtsscherm en de dagcoach: ze lezen de lagen hieronder en leggen ze naast elkaar. Ze meten zelf niets en bezitten niets, dus uitzetten haalt geen gegevens weg.',
    paden: ['/api/life', '/api/dag'] },
  { id: 'doelen', categorie: 'Eigen apps', naam: 'Doelen', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Waar u begon, waar u heen wilt en waarom; de mijlpalen worden afgeleid en niet bewaard.', paden: ['/api/doelen'] },
  { id: 'dagmetingen', categorie: 'Eigen apps', naam: 'Dagmetingen en toestellen', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Slaap, beweging, water en gewicht, zelf ingevuld of door een gekoppeld toestel weggeschreven. Zet u dit uit, dan kunt u ook geen nieuw toestel meer koppelen.',
    paden: ['/api/metingen', '/api/toestellen'] },
  { id: 'gemoed', categorie: 'Eigen apps', naam: 'Dagcheck-in (hoe zit u erbij)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Een tik per dag, met de keuze om er iets bij te schrijven. Wat u schrijft gaat door de grens uit kern/zorgniveau.js.', paden: ['/api/gemoed'] },
  { id: 'gewoonten', categorie: 'Eigen apps', naam: 'Gewoonten', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Kleine dingen die u vaker wilt doen; de dagenteller staat uit tot u hem zelf aanzet.', paden: ['/api/gewoonten'] },
  { id: 'gedachten', categorie: 'Eigen apps', naam: 'Gedachtenboek', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Opschrijven voor uzelf. Er leest geen model mee en er wordt niets samengevat.', paden: ['/api/gedachten'] },
  { id: 'medicijnen', categorie: 'Eigen apps', naam: 'Medicijnen (eigen schema)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Uw eigen medicatieschema en voorraad. RTG bepaalt nooit een dosering en controleert geen combinaties.', paden: ['/api/medicatie'] },
  { id: 'training', categorie: 'Eigen apps', naam: 'Training (eigen schema)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Uw eigen trainingsschema en wat u ervan deed. RTG schrijft geen training voor en rekent geen belasting uit.', paden: ['/api/training'] },
  { id: 'tijdlijn', categorie: 'Eigen apps', naam: 'Tijdlijn (terugkijken)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Wat er in de tijd met u gebeurd is, gelezen uit de lagen die u al had. Legt zelf niets vast, dus uitzetten haalt geen gegevens weg.', paden: ['/api/tijdlijn'] },
  { id: 'voeding', categorie: 'Eigen apps', naam: 'Voeding (weekplan)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Een weekplan voor wat u wilt eten. Er wordt niets geteld en er komt geen oordeel over wat u eet.', paden: ['/api/voeding'] },
  { id: 'noodkaart', categorie: 'Eigen apps', naam: 'Noodkaart', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Een noodcontact en, als u dat wilt, uw allergenen en middelen. U toont hem zelf; niemand kan hem opvragen.', paden: ['/api/noodkaart'] },
  { id: 'verzorging', categorie: 'Eigen apps', naam: 'Verzorging (kapper, barbier, nagels)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'De salonagenda vanaf de kant van het lid, op codenaam. Zorg en verzorging staan naast elkaar maar niet door elkaar: hier reist geen zorgprofiel mee.',
    paden: ['/api/verzorging'] },
  { id: 'opvangwijzer', categorie: 'Eigen apps', naam: 'Kinderopvang (ouderkant)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Welke kinderopvang er is en hoeveel plek daar vrij is, plus een aanvraag klaarzetten en zelf weer intrekken. ' +
      'Een vrije plek is geen plek: inschrijven doet de opvang zelf. De aanwezigheidslijst van een groep komt hier nooit uit; ' +
      'een ouder ziet een getal en niet de namen van andere kinderen.',
    paden: ['/api/opvang'] },
  /* `foundation` en de tweede deur: besluit van de eigenaar, uitgeschreven in
     de kop van routes/knelpunt.js en bewaakt door test/aanvoer.test.js 23. */
  { id: 'knelpunt', categorie: 'Eigen apps', naam: 'Knelpunten (welke weg ligt open)', standaard: true, doelgroepen: LEDEN_RTF,
    uitleg: 'Rekent uit welke weg naar een doel openligt, wat hem blokkeert en wat er niet is nagegaan. Bewaart niets: ' +
      'alles komt binnen in het verzoek en gaat eruit als antwoord. Er wordt niets gerangschikt en geen beste weg aangewezen. ' +
      'Een gezin mag dezelfde vraag stellen; dat geeft geen recht op de wegen die het ziet.',
    paden: ['/api/knelpunt', '/api/rtf/knelpunt'] },
  /* RTG Vertegenwoordiging (CARRIERE.md par. 6a): een mens die handelt namens
     een mens -- zaakwaarnemer, boekhouder, coach, ouder.

     STANDAARD AAN, en dat is hier geen vanzelfsprekendheid maar een keuze. De
     laag GEEFT namelijk niets: zonder machtiging gebeurt er niets namens een
     lid, en een machtiging ontstaat alleen doordat het lid hem ZELF aanvaardt.
     Wat de schakelaar uitzet is dus niet een bevoegdheid maar de MOGELIJKHEID
     om er een te verlenen -- inclusief het scherm waarop een lid ziet wie er
     vandaag al iets namens hem mag. Dat laatste is precies waarom hij aan staat:
     een knop die het inzagescherm dichtzet terwijl lopende machtigingen blijven
     bestaan, maakt het stiller en niet veiliger. Zelfde redenering als bij
     /api/toestemming in de kop hierboven. */
  { id: 'vertegenwoordiging', categorie: 'Eigen apps', naam: 'Vertegenwoordiging (wie mag iets namens mij)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Machtigingen van mens tot mens: wie mag wat namens een lid, sinds wanneer, tot wanneer, en wat is er ' +
      'namens hem gedaan. Een machtiging versmalt alleen wat het lid zelf al mocht en voegt er nooit iets aan toe; ' +
      'aanvaarden doet het lid zelf en intrekken kan altijd, per direct.',
    paden: ['/api/vertegenwoordiging'] },

  /* RUGDEKKING, en let op WELKE kant hier schakelbaar is: alleen de LEZENDE.
     Rugdekking toekennen en de beursstand omzetten doen kantoorroutes, en die
     horen niet aan een functieschakelaar -- dat is de bestuurslaag zelf.

     Wat deze knop uitzet is dus wat een SPORTER over zijn eigen programma ziet.
     Hij staat aan, en om dezelfde reden als vertegenwoordiging hierboven: een
     knop die het inzagescherm dichtzet terwijl de programma's gewoon doorlopen,
     maakt het stiller en niet veiliger. Uitzetten hoort te betekenen dat de
     functie er niet is, niet dat de mens er niets meer over hoort. */
  { id: 'rugdekking', categorie: 'Eigen apps', naam: 'Rugdekking (wie staat er achter mij)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Wat een lid ziet van het programma waarmee RTG achter hem staat: welke soort, welk bedrag, tot ' +
      'wanneer, en wat RTG ervoor terugvraagt. Daaronder staat even groot wat een tegenprestatie NOOIT kan zijn -- ' +
      'een mening, zwijgen, gezondheid, of exclusiviteit die hem afhankelijk maakt.',
    paden: ['/api/rugdekking'] },

  /* HET CARRIERE LEDGER (kern/carriereledger/). Ook aan, en hier is de reden
     scherper dan bij de twee hierboven: dit is de enige plek waar een mens zijn
     eigen loopbaan BIJHOUDT. Een schakelaar die hem uitzet, sluit iemand af van
     wat hij zelf heeft opgeschreven -- en van de deelcodes die hij aan derden
     heeft gegeven, want die blijven werken zolang ze niet verlopen zijn. Wie
     deze functie ooit wil kunnen sluiten, sluit eerst de codes.

     WAT ER MET OPZET NIET IN STAAT is een cijfer, een niveau of een percentage.
     CARRIERE.md par. 4.1 wijst de Career Score af en dit ledger in de plaats;
     scripts/lib/cijferopmens.js handhaaft dat. */
  { id: 'creator-prive', categorie: 'Eigen apps', naam: 'Privé makerswerkruimte', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Eigen doelen, begrensde proeven en verklaarde waarnemingen. Geen openbare maker, zaak, persoonsranglijst of financiële bevoegdheid.',
    paden: ['/api/creator'] },
  { id: 'carriereledger', categorie: 'Eigen apps', naam: 'Mijn loopbaan (het carriere ledger)', standaard: true, doelgroepen: LEDEN,
    uitleg: 'De loopbaan van een mens als chronologische reeks: wat er gebeurde, wanneer, en wie dat heeft ' +
      'bevestigd. Per regel staat erbij wat die bevestiging WEL en NIET zegt -- RTG stelt niets vast over de ' +
      'prestatie zelf. Een regel is apart te delen met een code die verloopt, zodat een sponsor of een bond ' +
      'een titel kan nakijken zonder het hele dossier te zien. Er staat nergens een cijfer op de mens.',
    paden: ['/api/carriere'] }
];
