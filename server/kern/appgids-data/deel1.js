/* App-gids data, deel1 (de leden-apps, eerste helft; het vervolg staat in
   deel6). Zie ../appgids.js voor de uitleg; nieuwe pagina's krijgen hier (of in
   het passende deel) een eigen entry.

   Opgeknipt op de 10 kB-grens: de staart staat in ./deel1b.js en ./deel1c.js,
   en dit bestand hangt ze er zelf achter -- hetzelfde patroon als deel6 en
   deel10. De knip zit op een entry-grens; de samengevoegde gids is er niet
   door veranderd, en de VOLGORDE ook niet: eerst wat hier staat, dan deel1c,
   dan deel1b. Wie die omzet, verandert stil welke entry wint. */
const G = require('./entry');


module.exports = Object.assign({
  /* ---- het leden-OS en de leden-apps (RTG-toon: ingetogen, je/jij) ---- */
  /* Er is nog maar EEN beginscherm. /apps/index.html (het scrollende
     bureaublad) en /apps/bureau.html brengen je allebei hier; ze houden een
     entry omdat de gids op pad zoekt en een oude link niets mag opleveren. */
  '/apps/app.html': G('Je homescreen: mappen boven de klok, bellen en je wallet eronder, Rahul in de balk.',
    ['Tik een app; omhoog vegen op het streepje onderin brengt je terug op de homescreen', 'Typ in de balk onderaan: het OS doet het zelf of Rahul pakt het op', 'Je ledenpas ligt in je wallet, de tegel rechts onder de klok'],
    'Je echte naam blijft in de kluis; partners zien alleen je codenaam. Dat is bewust ons ontwerp.'),
  '/apps/rtg.html': G('RTG: reizen, sociaal, leven, veilig, geld en media als zes standen van één premium leden-app.',
    ['Bekijk op Vandaag alleen wat aandacht vraagt', 'Wissel links direct tussen de zes standen', 'Open vanuit iedere stand de volledige specialistische werkruimte'],
    'Eén voordeur verandert geen rechten: iedere onderliggende dienst houdt zijn eigen gegevenspoort en toestemming.'),
  '/apps/index.html': G('De homescreen (dit pad brengt je daarheen).',
    ['Tik een app; omhoog vegen op het streepje onderin brengt je terug',
      'Bewaar liever / als bladwijzer: dit pad is een doorverwijzing en geen eigen scherm'],
    'Het scrollende bureaublad met alle apps in secties bestaat niet meer: een OS heeft een beginscherm, geen tweede.'),
  '/apps/bureau.html': G('De homescreen (dit pad brengt je daarheen).',
    ['Tik een app; omhoog vegen op het streepje onderin brengt je terug',
      'Kom je hier via een oude link of bladwijzer, vervang die dan door /'],
    'Een oude ingang uit de tijd dat er nog een apart bureaublad was.'),
  /* comm.html en berichten.html zijn HETZELFDE scherm: comm is de ene app
     waar Berichten, Bellen, Videobellen, Snaps en Meet in zijn opgegaan, en
     berichten.html is de oude naam die er nog heen wijst. Twee ingangen, dus
     twee sleutels -- maar de uitleg mag niet uiteenlopen, dus hij staat er
     letterlijk twee keer met hetzelfde verhaal. */
  ...require('./contact-en-netwerk'),
  '/apps/pulse.html': G('Pulse: wat er nu speelt in jouw RTG-wereld, rustig gebundeld.',
    ['Lees de hoogtepunten van vandaag', 'Tik door naar de app waar iets gebeurt', 'Stel in waarover je seintjes wilt'],
    'Geen eindeloze feed: Pulse toont wat er is en houdt dan op. Dat is bewust.'),
  '/apps/nieuws.html': G('RTG Nieuws: de redactie bundelt wat voor leden telt.',
    ['Lees artikelen per rubriek', 'Bewaar wat je later wilt lezen', 'Reageer waar dat kan'],
    'Kwaliteit boven snelheid: liever één goed stuk dan tien snelle.'),
  '/apps/hotels.html': G('Verblijven: hotels, appartementen en villa\'s van onze partners, met ledenprijzen.',
    ['Bekijk kamers, foto\'s en vrije data', 'Boek direct; de partner bevestigt', 'Open je kamer met keyless waar dat kan'],
    'De ledenprijsgarantie geldt overal: nooit meer dan de publieke prijs van de partner zelf.'),
  '/apps/reisbureau.html': G('Het RTG-reisbureau: samengestelde reizen tegen de nettoprijs.',
    ['Blader door de reizen of vraag AI-reisadvies', 'Vraag een reis aan; een reisadviseur bevestigt', 'Volg en annuleer je aanvragen onder Mijn'],
    'Vertel je wens in gewone woorden; het advies wijst de best passende reis aan en legt uit waarom.'),
  '/apps/reisuitnodiging.html': G('Een klaargezette reis aannemen: het reisbureau of een reisgenoot heeft een reis voor je klaargezet.',
    ['Open de link die je kreeg en bekijk waar en wanneer', 'Word lid (of log in) en neem de reis over', 'Daarna staat alles in je eigen reisoverzicht'],
    'De link laat bewust weinig zien; de volledige reis verschijnt pas nadat je hem hebt overgenomen.'),
  '/apps/foodcourt.html': G('De Food Court: alle restaurants op een rij, reserveren in een paar tikken.',
    ['Kies een restaurant en bekijk de tijdsloten', 'Reserveer; de zaak beslist en je krijgt bericht', 'Bekijk keuken, prijs en ledenvoordeel per zaak'],
    'Reserveer ruim vooruit voor de populaire avonden; annuleren kan altijd netjes in de app.'),
  '/apps/uitgaan.html': G('Uitgaan: bars, clubs en beachclubs met hun avonden en gastenlijsten.',
    ['Bekijk de avonden per adres', 'Zet jezelf op de gastenlijst', 'Laat je entreecode zien aan de deur'],
    'Je leeftijdslaag bepaalt wat je ziet; dat is voor je eigen veiligheid en die van de zaak.'),
  '/apps/mall.html': G('De RTG Mall: de enige plek waar je bij RTG koopt, van eigen-merk tot boutieks, plus de bibliotheken.',
    ['Bestel eigen-merk en boerderijproducten direct', 'Blader door de App- en Reis-Bibliotheek; installeren is inbegrepen', 'Leg mode apart of laat een maat naar de paskamer brengen'],
    'De bibliotheken zijn een pas-voordeel: tienduizenden apps en een miljoen reisgidsen, zonder bijbetalen.'),
  '/apps/pay.html': G('RTG Pay: betalen en tikken tussen vrienden, veilig en direct.',
    ['Stuur of vraag een tik', 'Bekijk je saldo en geschiedenis', 'Splits een rekening met je gezelschap'],
    'Voor elke betaling zie je eerst een bevestiging; niets gaat er zonder jouw akkoord uit.'),
}, require('./deel1c'), require('./deel1b'));
