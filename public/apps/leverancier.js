/* de leverancier-app: de basis (helpers, taal, elementen) */
(function(){
  const $ = s => document.querySelector(s);
  const T = (k, nl) => (window.RTGi18n ? RTGi18n.t(k, nl) : nl);
  const lang = () => (window.RTGi18n ? RTGi18n.lang : 'nl');
  // geld krijgt altijd twee decimalen: "184,50" leest als een bedrag, "184,5" niet
  const eur = n => '€ ' + Number(n).toLocaleString(lang() === 'en' ? 'en-US' : 'nl-NL',
    { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const STATUS = { 'nieuw':'new', 'in bereiding':'in preparation', 'klaar':'ready', 'geserveerd':'served', 'geweigerd':'declined', 'terugbetaald':'refunded',
    'aangevraagd':'requested', 'onderweg':'on the way', 'aangekomen':'at pickup', 'rijdt':'driving', 'gearriveerd':'completed' };
  const tStatus = s => (lang() === 'en' ? (STATUS[s] || s) : s);
  // dynamische tekst (bon-regels, gerechten) in de moedertaal van de ingelogde medewerker
  const MTX = t => (window.MoederTaal ? MoederTaal.tekst(t) : t);
  const TYPELABEL = { 'Hotel':'Hotel', 'Restaurant':'Restaurant', 'Bar':'Bar', 'Taxi':'Taxi', 'Privéjet':'Private jet', 'Appartement':'Apartment', 'Club':'Club' };
  const tType = s => (lang() === 'en' ? (TYPELABEL[s] || s) : s);
  const ALG = { 'vis':'fish', 'soja':'soy', 'sesam':'sesame', 'gluten':'gluten', 'noten':'nuts', 'schaaldieren':'shellfish', 'ei':'egg', 'melk':'milk', 'pinda':'peanut', 'selderij':'celery', 'mosterd':'mustard' };
  const tAlg = a => (lang() === 'en' ? (ALG[a] || a) : a);

  const DEMO = [
    { code:'KIKUNOI', name:'Sal de Mar',      type:'Restaurant', icon:'', sub:'Restaurant · Ibiza' },
    { code:'PONTO',   name:'Sunset Ibiza',    type:'Bar',        icon:'', sub:'Bar · Ibiza' },
    { code:'HOSHI',   name:'Aguamarina Ibiza', type:'Hotel',     icon:'', sub:'Hotel · Ibiza' },
    { code:'SAKURA',  name:'Villa Bahia Ibiza', type:'Appartement', icon:'', sub:'Appartement · Ibiza' },
    { code:'MKKX',    name:'Ibiza Executive Cars', type:'Taxi',  icon:'', sub:'Taxi · Ibiza' },
    { code:'JETAG',   name:'Aria Private Aviation', type:'Privéjet', icon:'', sub:'Privéjet · Amsterdam' },
    { code:'IBIZAIR', name:'Ibiza Sky Charter', type:'Helikopter', icon:'', sub:'Helikopter transfers · Ibiza' },
    { code:'AYAKA',   name:'Atelier Marfil', type:'Zelfstandig', icon:'', sub:'Sieraden & goudsmid · Ibiza' },
    { code:'KAITO',   name:'Studio Milan', type:'Zelfstandig', icon:'', sub:'Health & wellness · Ibiza' },
    { code:'CASTELL', name:'Castell Bouw & Ambacht', type:'Bouw', icon:'', sub:'Timmerman, loodgieter & elektricien · Ibiza' },
    { code:'TALLER',  name:'Taller Ibiza Motors', type:'Autogarage', icon:'', sub:'Onderhoud, APK & banden · Ibiza' },
    { code:'BRILLA',  name:'Brilla Schoonmaak', type:'Schoonmaak', icon:'', sub:'Huis- en villaschoonmaak · Ibiza' },
    { code:'VERDIA',  name:'Verdia Tuinen', type:'Hovenier', icon:'', sub:'Hovenier & tuinonderhoud · Sant Rafel' },
    { code:'LAVANDA', name:'Lavanda Wasserij', type:'Wasserij', icon:'', sub:'Wasserij & stomerij met bezorging · Ibiza' },
    { code:'ESCOLA',  name:'Autoescola Illa', type:'Rijschool', icon:'', sub:'Rijlessen & examentraining · Ibiza-stad' },
    { code:'FAUNA',   name:'Clinica Fauna', type:'Dierenarts', icon:'', sub:'Dierenartspraktijk · Sant Jordi' },
    { code:'DENTAL',  name:'Clinica Dental Blanca', type:'Tandarts', icon:'', sub:'Tandarts & mondhygiene · Ibiza-stad' },
    { code:'LUZ',     name:'Studio Luz', type:'Fotograaf', icon:'', sub:'Fotografie & film · op locatie' },
    { code:'MUDANZA', name:'Mudanza Isla', type:'Verhuizer', icon:'', sub:'Verhuis- & tilservice · Ibiza' },
    { code:'DIGITAL', name:'Casa Digital', type:'IT-hulp', icon:'', sub:'IT-hulp aan huis · Ibiza' },
    { code:'ESVEDRA', name:'Es Vedra Cruises', type:'Activiteit', icon:'', sub:'Tours & cruises · Ibiza' },
    { code:'MACE',    name:'MACE Museum Eivissa', type:'Activiteit', icon:'', sub:'Museum · Ibiza' },
    { code:'ISLAREN', name:'Isla Rent Ibiza', type:'Autoverhuur', icon:'', sub:'Autoverhuur · Ibiza' },
    { code:'IBIZALIV', name:'Ibiza Living Estates', type:'Vastgoed', icon:'', sub:'Makelaar · Ibiza' },
    { code:'MAISON',  name:'Maison Solène', type:'Mode', icon:'', sub:'Modehuis · Ibiza' },
    { code:'AZUL',    name:'Azul Yacht Charter', type:'Charter', icon:'', sub:'Boten & jachten · Ibiza' },
    { code:'MERCABIZA', name:'Mercabiza', type:'Groothandel', icon:'', sub:'Groothandel & versmarkt · Ibiza' },
    { code:'AEGIS',   name:'Aegis Elite Security', type:'Beveiliging', icon:'', sub:'Beveiliging · Ibiza' },
    { code:'CANFERRER', name:'Finca Can Ferrer', type:'Boerderij', icon:'', sub:'Boerderij · Ibiza' },
    { code:'LUMINA',  name:'Lumina Media', type:'Creator', icon:'', sub:'Content creators · Ibiza' },
    { code:'VORA',    name:'Vora Beach Club', type:'Beachclub', icon:'', sub:'Beachclub · Cala Nova' },
    { code:'BRISA',   name:'Cafe Brisa', type:'Koffie', icon:'', sub:'Koffie & patisserie · Ibiza-stad' },
    { code:'FUEGO',   name:'Chef Fuego', type:'Privéchef', icon:'', sub:'Privéchef & catering · op locatie' },
    { code:'LUNARA',  name:'Casa Lunara', type:'Villa\'s', icon:'', sub:'Villa\'s & fincas · Es Cubells' },
    { code:'MOTOISLA', name:'Moto Isla', type:'Tweewielers', icon:'', sub:'Scooters, motoren & quads · Ibiza' },
    { code:'FESTA',   name:'Festa Ibiza Events', type:'Events', icon:'', sub:'Events & festivals · Cala Comte' },
    { code:'SERENA',  name:'Serena Spa', type:'Wellness', icon:'', sub:'Wellness & spa · Santa Eularia' },
    { code:'ZENITH',  name:'Zenith Spa & Wellness', type:'Zorg', icon:'', sub:'Dagspa & behandelingen · Talamanca' },
    { code:'CLARA',   name:'Kliniek Clara Ibiza', type:'Zorg', icon:'', sub:'Privékliniek & herstel · Vila' },
    { code:'ORODOR',  name:'Casa d\'Oro', type:'Juwelier', icon:'', sub:'Juwelier & horloges · Dalt Vila' },
    { code:'LIENZO',  name:'Galeria Lienzo', type:'Galerie', icon:'', sub:'Kunst & galerie · Dalt Vila' },
    { code:'TERRAMAR', name:'TerraMar Cargo', type:'Vracht', icon:'', sub:'Internationale vracht · Haven van Ibiza' },
    { code:'MERIDIAAN', name:'Meridiaan Toren', type:'Kantoorgebouw', icon:'', sub:'Kantoorgebouw · Amsterdam Zuidas' },
    { code:'SAROCA',  name:'Club de Golf Sa Roca', type:'Golfclub', icon:'', sub:'Golf & countryclub · Roca Llisa' },
    { code:'FORTIA',  name:'Fortia Club', type:'Fitnessclub', icon:'', sub:'Sport & fitnessclub · Marina Botafoch' },
    { code:'VELVET',  name:'Velvet & Blade', type:'Beauty-salon', icon:'', sub:'Beauty-salon & barbier · Vara de Rey' },
    { code:'AMICS',   name:'Amics Petcare', type:'Petcare', icon:'', sub:'Pension, uitlaat & trim · Sant Jordi' },
    { code:'NIDO',    name:'Nido Kinderopvang & Nanny', type:'Kinderopvang', icon:'', sub:'Opvang & nanny-service · Santa Gertrudis' },
    { code:'PORTELL', name:'Marina Portell', type:'Marina', icon:'', sub:'Marina & jachthaven · Marina Botafoch' },
    { code:'AURELIA', name:'Aurelia Weddings & Events', type:'Weddings', icon:'', sub:'Weddings & privé-events · Sant Antoni' },
/* de partnercatalogus: welke zaken er in de demo bestaan */
    { code:'LEXNOVA', name:'LexNova Advocaten & Notarissen', type:'Professioneel', icon:'', sub:'Advocaat, notaris, fiscalist · Vara de Rey' },
    { code:'SEGUR',   name:'Segur Advies', type:'Verzekeringen', icon:'', sub:'Verzekeringsadvies · Ibiza-stad' },
    { code:'VALAURA', name:"Val d'Aurora Resort", type:'Wintersport', icon:'', sub:"Wintersport & seizoensresort · Val d'Aurora" }
  ];

  // Eigen app per sector: dezelfde motor, een eigen ingang, naam en kassa.
  const SECTOR_DEF = {
    restaurant:  { label:'RTG Restaurant',  labelEn:'RTG Restaurant', codes:['KIKUNOI'], icon:'' },
    bar:         { label:'RTG Bar & Club',  labelEn:'RTG Bar & Club', codes:['PONTO'],   icon:'' },
    hotel:       { label:'RTG Hotel',       labelEn:'RTG Hotel',      codes:['HOSHI'],   icon:'' },
    appartement: { label:'RTG Appartement', labelEn:'RTG Apartment',  codes:['SAKURA'],  icon:'' },
    taxi:        { label:'RTG Taxi',        labelEn:'RTG Taxi',       codes:['MKKX'],    icon:'' },
    privejet:    { label:'RTG Privéjet',    labelEn:'RTG Private Jet', codes:['JETAG'],  icon:'' },
    helikopter:  { label:'RTG Helikopter',  labelEn:'RTG Helicopter',  codes:['IBIZAIR'], icon:'' },
    zzp:         { label:'RTG Zelfstandig', labelEn:'RTG Independent', codes:['AYAKA','KAITO'], icon:'' },
    bouw:        { label:'RTG Bouw & Installatie', labelEn:'RTG Construction & Trades', codes:['CASTELL'], icon:'' },
    autogarage:  { label:'RTG Garage', labelEn:'RTG Garage', codes:['TALLER'], icon:'' },
    schoonmaak:  { label:'RTG Schoonmaak', labelEn:'RTG Cleaning', codes:['BRILLA'], icon:'' },
    hovenier:    { label:'RTG Hovenier', labelEn:'RTG Gardening', codes:['VERDIA'], icon:'' },
    wasserij:    { label:'RTG Wasserij', labelEn:'RTG Laundry', codes:['LAVANDA'], icon:'' },
    rijschool:   { label:'RTG Rijschool', labelEn:'RTG Driving School', codes:['ESCOLA'], icon:'' },
    dierenarts:  { label:'RTG Dierenarts', labelEn:'RTG Veterinary', codes:['FAUNA'], icon:'' },
    tandarts:    { label:'RTG Tandarts', labelEn:'RTG Dental', codes:['DENTAL'], icon:'' },
    fotograaf:   { label:'RTG Fotografie', labelEn:'RTG Photography', codes:['LUZ'], icon:'' },
    verhuizer:   { label:'RTG Verhuisservice', labelEn:'RTG Movers', codes:['MUDANZA'], icon:'' },
    ithulp:      { label:'RTG IT-hulp', labelEn:'RTG IT Support', codes:['DIGITAL'], icon:'' },
    activiteiten:{ label:'RTG Activiteiten', labelEn:'RTG Experiences', codes:['ESVEDRA','MACE'], icon:'' },
    autoverhuur: { label:'RTG Autoverhuur', labelEn:'RTG Car Rental', codes:['ISLAREN'], icon:'' },
    vastgoed:    { label:'RTG Vastgoed', labelEn:'RTG Real Estate', codes:['IBIZALIV'], icon:'' },
    boerderij:   { label:'RTG Boerderij', labelEn:'RTG Farm', codes:['CANFERRER'], icon:'' },
    creator:     { label:'RTG Creators', labelEn:'RTG Creators', codes:['LUMINA'], icon:'' },
    retail:      { label:'RTG Mode', labelEn:'RTG Fashion', codes:['MAISON'], icon:'' },
    groothandel: { label:'RTG Groothandel', labelEn:'RTG Wholesale', codes:['MERCABIZA'], icon:'' },
    charter:     { label:'RTG Charter', labelEn:'RTG Charter', codes:['AZUL'], icon:'' },
    beveiliging: { label:'RTG Beveiliging', labelEn:'RTG Security', codes:['AEGIS'], icon:'' },
    beachclub:   { label:'RTG Beachclub', labelEn:'RTG Beach Club', codes:['VORA'], icon:'' },
    koffie:      { label:'RTG Koffie & Patisserie', labelEn:'RTG Coffee & Patisserie', codes:['BRISA'], icon:'' },
    chef:        { label:'RTG Privéchef & Catering', labelEn:'RTG Private Chef & Catering', codes:['FUEGO'], icon:'' },
    villa:       { label:"RTG Villa's & Fincas", labelEn:'RTG Villas & Fincas', codes:['LUNARA'], icon:'' },
    tweewielers: { label:'RTG Tweewielers & Quads', labelEn:'RTG Two-wheelers & Quads', codes:['MOTOISLA'], icon:'' },
    events:      { label:'RTG Events & Festivals', labelEn:'RTG Events & Festivals', codes:['FESTA'], icon:'' },
    wellness:    { label:'RTG Wellness & Spa', labelEn:'RTG Wellness & Spa', codes:['SERENA'], icon:'' },
    zorg:        { label:'RTG Zorg & Welzijn', labelEn:'RTG Care & Wellness', codes:['ZENITH','CLARA'], icon:'' },
    juwelier:    { label:'RTG Juwelier', labelEn:'RTG Jeweller', codes:['ORODOR'], icon:'' },
    galerie:     { label:'RTG Kunst & Galerie', labelEn:'RTG Art & Gallery', codes:['LIENZO'], icon:'' },
    vracht:      { label:'RTG Vracht', labelEn:'RTG Freight', codes:['TERRAMAR'], icon:'' },
    kantoorgebouw: { label:'RTG Enterprise', labelEn:'RTG Enterprise', codes:['MERIDIAAN'], icon:'' },
    golfclub:    { label:'RTG Golf & Countryclub', labelEn:'RTG Golf & Country Club', codes:['SAROCA'], icon:'' },
    fitnessclub: { label:'RTG Sport & Fitness', labelEn:'RTG Sports & Fitness', codes:['FORTIA'], icon:'' },
    beautysalon: { label:'RTG Beauty & Barbier', labelEn:'RTG Beauty & Barber', codes:['VELVET'], icon:'' },
    petcare:     { label:'RTG Petcare', labelEn:'RTG Petcare', codes:['AMICS'], icon:'' },
    kinderopvang: { label:'RTG Kinderopvang & Nanny', labelEn:'RTG Childcare & Nanny', codes:['NIDO'], icon:'' },
    marina:      { label:'RTG Marina', labelEn:'RTG Marina', codes:['PORTELL'], icon:'' },
    weddingplanner: { label:'RTG Weddings & Events', labelEn:'RTG Weddings & Events', codes:['AURELIA'], icon:'' },
    professioneel: { label:'RTG Professionele Diensten', labelEn:'RTG Professional Services', codes:['LEXNOVA'], icon:'' },
    verzekeringen: { label:'RTG Verzekeringsadvies', labelEn:'RTG Insurance Advice', codes:['SEGUR'], icon:'' },
    wintersport: { label:'RTG Alpine', labelEn:'RTG Alpine', codes:['VALAURA'], icon:'' },
    horeca:  { label:'RTG Horeca',   labelEn:'RTG Hospitality', codes:['KIKUNOI','PONTO'], icon:'', legacy:true },
    verblijf:{ label:'RTG Verblijf', labelEn:'RTG Stays',       codes:['HOSHI','SAKURA'],  icon:'', legacy:true },
    vervoer: { label:'RTG Vervoer',  labelEn:'RTG Transport',   codes:['MKKX','JETAG','IBIZAIR'], icon:'', legacy:true }
  };
  const SECTOR = (new URLSearchParams(location.search).get('sector') || '').toLowerCase();
  const SDEF = SECTOR_DEF[SECTOR] || null;

  /* De zaak weet zelf bij welke sector-app hij hoort: na het inloggen (of met
     een bewaarde sessie) opent meteen de juiste ingang, net zoals een
     ledenaccount zijn eigen pas-app opent. Demo-partners herkennen we aan hun
     code, alle andere zaken aan hun type. */
  const TYPE2SECTOR = { apartment: 'appartement', jet: 'privejet', activiteit: 'activiteiten', verhuur: 'autoverhuur' };
  function sectorVan(sup){
/* de sector van een zaak bepalen */
    if (!sup) return null;
    for (const k of Object.keys(SECTOR_DEF)){
      if (!SECTOR_DEF[k].legacy && SECTOR_DEF[k].codes.includes(sup.code)) return k;
    }
    const t = String(sup.type || '').toLowerCase();
    const k2 = TYPE2SECTOR[t] || t;
    return (SECTOR_DEF[k2] && !SECTOR_DEF[k2].legacy) ? k2 : null;
  }
  function naarEigenSector(sup){
    const doel = sectorVan(sup);
    if (!doel || SECTOR === doel) return false;
/* de sectorwissel en de tabbladen per sector */
    location.replace(location.pathname + '?sector=' + doel + (KAMERS[location.hash] || /^#tab=[a-z]+$/.test(location.hash) ? location.hash : ''));
    return true;
  }

  /* DE ADRESSEN VAN TWEE KANTOORKAMERS: de PR-kamer (knop bij de planning op de marketingbalie)
     en de boekhouding (knop op Overzicht en in de ondernemer-poort). Verder opent
     het Kantoor alleen uit de personeelskiezer, en die is er buiten Magnaat Test niet. Het blijft
     voor managers: ieder ander krijgt met dit adres de gewone app. */
  const KAMERS = { '#pr-kamer': 'marketing', '#boekhouding': 'fin' };
  function kantoorKamer(){
    if (!KAMERS[location.hash] || !actor().manager) return false;
    kantoorSec = KAMERS[location.hash];
    enterStation('kantoor');
    return true;
  }

  const TABDEF = {
    home:     { label:'Overzicht', svg:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>' },
    /* Regie heeft bewust GEEN cap: elke zaak, van eenmanszaak tot resort, heeft
       baat bij zien wat er op hem wacht en wat er scheef staat. Een cap zou
       betekenen dat de kleinste zaken -- die het minste personeel hebben om het
       zelf bij te houden -- hem als eerste missen. */
    regie:    { label:'Regie',     svg:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>' },
    orders:   { label:'Orders',    svg:'<path d="M6 2h9l3 3v17H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>', cap:'orders' },
    rides:    { label:'Ritten',    svg:'<path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11"/><rect x="3" y="11" width="18" height="6" rx="2"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/>', cap:'rides' },
    menu:     { label:'Menu',      svg:'<path d="M4 3v18M8 3v6a2 2 0 0 1-4 0M18 3c-2 0-3 2-3 5s1 4 3 4v9"/>', cap:'menu' },
    price:    { label:'Prijs',     svg:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2 0 0 1 5 0c0 2-2.5 1.5-2.5 3.5M12 16v.5"/>', cap:'pricing' },
    kassa:    { label:'Kassa',     svg:'<rect x="3" y="9" width="18" height="11" rx="2"/><path d="M6 9V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3"/><path d="M7 13h2M11 13h2M15 13h2M7 16.5h2M11 16.5h2M15 16.5h2"/>' },
    bezorg:   { label:'Bezorgen',  svg:'<circle cx="6.5" cy="17" r="2.5"/><circle cx="17.5" cy="17" r="2.5"/><path d="M6.5 17h6.5l2.2-6.5H19"/><path d="M12.5 6.5H16l1.8 4"/><path d="M4 12h4"/>' },
    tickets:  { label:'Tickets',   svg:'<path d="M4 8a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M12 6v2M12 11v2M12 16v2"/>', cap:'tickets' },
    vastgoed: { label:'Vastgoed',  svg:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>', cap:'vastgoed' },
    vracht:   { label:'Vracht',    svg:'<path d="M4 14l8-1.5L20 14l-1.4 3.6H5.4z"/><path d="M7 12.5V8h4v4M11 10.5V6h5v6.5"/><path d="M3 20c1.2.8 2.4.8 3.6 0 1.2.8 2.4.8 3.6 0 1.2.8 2.4.8 3.6 0 1.2.8 2.4.8 3.6 0"/>', cap:'vracht' },
    gebouw:   { label:'Gebouw',    svg:'<path d="M5 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17"/><path d="M15 9h3a1 1 0 0 1 1 1v11"/><path d="M3 21h18"/><path d="M8 7h2M8 11h2M8 15h2M12 7h.01M12 11h.01M12 15h.01"/>', cap:'gebouw' },
    golf:     { label:'Golfbaan',  svg:'<path d="M12 3v12"/><path d="M12 3l6 2.5-6 2.5"/><circle cx="12" cy="18.5" r="2.5"/>', cap:'golf' },
    fitclub:  { label:'Club',      svg:'<path d="M3 12h2M19 12h2M8 12h8"/><rect x="5" y="8" width="3" height="8" rx="1"/><rect x="16" y="8" width="3" height="8" rx="1"/>', cap:'fitclub' },
    alpine:   { label:'Resort',    svg:'<path d="M3 20L10 6l4 8 3-5 4 11z"/><path d="M8 20l2-4"/><path d="M14.5 4.5h.01"/>', cap:'alpine' },
    weddings: { label:'Draaiboek', svg:'<path d="M12 8c-1.5-2.5-5-2.5-6 0-0.8 2 0.8 4 6 8 5.2-4 6.8-6 6-8-1-2.5-4.5-2.5-6 0z"/><path d="M12 3v2M7 4.5l1 1.5M17 4.5l-1 1.5"/>', cap:'weddings' },
    advies:   { label:'Praktijk',  svg:'<path d="M12 4v16M6 20h12"/><path d="M12 6h6l-2.5 5a3 3 0 0 0 5 0L18 6M12 6H6l2.5 5a3 3 0 0 1-5 0L6 6"/>', cap:'advies' },
    polis:    { label:'Advies',    svg:'<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12h6M12 9v6"/>', cap:'polis' },
    marina:   { label:'Marina',    svg:'<circle cx="12" cy="5" r="2"/><path d="M12 7v13"/><path d="M5 13c0 4 3 6.5 7 7 4-0.5 7-3 7-7"/><path d="M9 10h6"/>', cap:'marina' },
    beauty:   { label:'Salon',     svg:'<circle cx="6.5" cy="7" r="2.5"/><circle cx="6.5" cy="17" r="2.5"/><path d="M8.7 8.6 19 18M8.7 15.4 19 6M12.6 12l1.6 1.5"/>', cap:'beauty' },
    petcare:  { label:'Petcare',   svg:'<circle cx="8" cy="7.5" r="1.8"/><circle cx="16" cy="7.5" r="1.8"/><circle cx="4.8" cy="11.5" r="1.6"/><circle cx="19.2" cy="11.5" r="1.6"/><path d="M12 11.5c-2.8 0-5 2.2-5 4.6 0 1.6 1.2 2.9 2.8 2.9 0.9 0 1.5-0.4 2.2-0.4s1.3 0.4 2.2 0.4c1.6 0 2.8-1.3 2.8-2.9 0-2.4-2.2-4.6-5-4.6z"/>', cap:'petcare' },
    opvang:   { label:'Opvang',    svg:'<circle cx="12" cy="7" r="3"/><path d="M6 21c0-3.9 2.7-6.5 6-6.5s6 2.6 6 6.5"/><path d="M4.5 10.5c1-2.5 2.5-4 4.5-4.8M19.5 10.5c-1-2.5-2.5-4-4.5-4.8"/>', cap:'opvang' },
    boerderij:{ label:'Boerderij', svg:'<path d="M4 10l6-4 6 4"/><path d="M6 10v9h8v-9"/><path d="M14 13h6v6h-6z"/><path d="M9 19v-4h2v4"/>', cap:'boerderij' },
    creator:  { label:'Creator',   svg:'<rect x="3" y="5" width="13" height="14" rx="2"/><path d="M16 9l5-3v12l-5-3"/>', cap:'creator' },
    samenwerking:{ label:'Samenwerken', svg:'<path d="M9 11l2 2 4-4"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/><path d="M7 10v4a3 3 0 0 0 3 3h4"/>' },
    facturen: { label:'Facturen',  svg:'<path d="M6 2h9l3 3v17l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h4"/>' },
    rtfmarkt: { label:'De Salon · RTF', svg:'<path d="M4 7h16l-1 4a3 3 0 0 1-3 2.4H8A3 3 0 0 1 5 11z"/><path d="M4 7 6 3h12l2 4"/><path d="M6 13v7h12v-7"/>' },
    huur:     { label:'Verhuur',   svg:'<path d="M5 12l1.6-4.6A2 2 0 0 1 8.5 6h7a2 2 0 0 1 1.9 1.4L19 12"/><rect x="3.5" y="12" width="17" height="5.5" rx="1.8"/><circle cx="7.5" cy="17.5" r="1.6"/><circle cx="16.5" cy="17.5" r="1.6"/><path d="M7 9.5h10"/>', cap:'huur' },
    verkoop:  { label:'Verkoop',   svg:'<path d="M5 12l1.6-4.6A2 2 0 0 1 8.5 6h7a2 2 0 0 1 1.9 1.4L19 12"/><rect x="3.5" y="12" width="17" height="5.5" rx="1.8"/><circle cx="7.5" cy="17.5" r="1.6"/><circle cx="16.5" cy="17.5" r="1.6"/><path d="M9.5 9.2l1.6 1.6 3-3"/>', cap:'huur' },
    retail:   { label:'Mode',      svg:'<path d="M8 4l-4 3 1.5 2.5L7 8.5V20h10V8.5l1.5 1L20 7l-4-3-2 1.5a2 2 0 0 1-4 0z"/>', cap:'retail' },
    winkelvloer:{ label:'Winkelvloer', svg:'<path d="M4 7h16l-1 4a3 3 0 0 1-3 2.4H8A3 3 0 0 1 5 11z"/><path d="M4 7 6 3h12l2 4"/><path d="M6 13v7h12v-7"/><path d="M10 20v-4h4v4"/>', cap:'retail' },
/* de sectoriconen */
    zorgbalie:{ label:'Zorgbalie', svg:'<path d="M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.4-7 10-7 10z"/>', cap:'care' },
    charter:  { label:'Charter',   svg:'<path d="M4 15l8-3 8 3-1.6 4H5.6z"/><path d="M12 12V4l6 4-6 1"/><path d="M3 20c1.2.8 2.4.8 3.6 0 1.2.8 2.4.8 3.6 0 1.2.8 2.4.8 3.6 0 1.2.8 2.4.8 3.6 0"/>', cap:'charter' },
    groothandel:{ label:'Groothandel', svg:'<rect x="3" y="8" width="18" height="12" rx="1.5"/><path d="M3 8l2-4h14l2 4"/><path d="M10 12h4"/>', cap:'groothandel' },
    inkoop:   { label:'Inkoop',    svg:'<circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/><path d="M2 3h3l2.2 12.3a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.2L21 7H6"/>', cap:'menu' },
    boardroom:{ label:'Boardroom', svg:'<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M7 20h10M12 18v2"/><path d="M7 12l2.5-2.5L12 12l3-3 2 2"/>' },
    beveiliging:{ label:'Commandocentrum', svg:'<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9.5 12l1.8 1.8 3.4-3.6"/>', cap:'beveiliging' },
    paspoort: { label:'Identiteit', svg:'<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="10" r="2.4"/><path d="M8 16c0.5-2 2.2-3 4-3s3.5 1 4 3"/>' },
    rooms:    { label:'Kamers',    svg:'<path d="M3 18v-8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8"/><path d="M3 18h18M3 21v-3M21 21v-3"/><path d="M7 8V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2"/>', cap:'bookings' },
    dorp:     { label:'Afdelingen', svg:'<path d="M3 21h18"/><path d="M5 21V8l4-3 4 3v13"/><path d="M13 21v-9h6v9"/><path d="M8 12h.01M8 15h.01M16 15h.01M16 18h.01"/>' },
    minibar:  { label:'Minibar',   svg:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 12h14"/><path d="M9 7.5v1.5M9 15.5v1.5"/>', cap:'bookings' },
    tafels:   { label:'Tafels',    svg:'<circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>', cap:'menu' },
    klussen:  { label:'Klussen',   svg:'<path d="M14.5 6.5a4 4 0 0 0-5.6 4.9L3 17.3V21h3.7l5.9-5.9a4 4 0 0 0 4.9-5.6l-2.6 2.6-2.4-2.4z"/>', cap:'bookings' },
    beheer:   { label:'Beheer',    svg:'<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>' },
    doors:    { label:'Deuren',    svg:'<rect x="5" y="3" width="14" height="18" rx="1.5"/><circle cx="15" cy="12" r="1.2"/><path d="M5 21h14"/>', cap:'doors' },
    gasten:   { label:'Gasten',    svg:'<circle cx="12" cy="7.5" r="3"/><path d="M5.5 20c.7-3.6 3.2-5.5 6.5-5.5s5.8 1.9 6.5 5.5"/><path d="M12 14.5v2M12 19v.5"/>' },
    location: { label:'Locatie',   svg:'<path d="M12 21s7-5.5 7-11a7 7 0 0 0-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>', cap:'location' },
    gchat:    { label:'Berichten',  svg:'<path d="M21 12a8 8 0 0 1-8 8H4l2.5-3A8 8 0 1 1 21 12z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/>' },
    ai:       { label:'AI',        svg:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>' },
    meer:     { label:'Meer',      svg:'<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>' },
    contract: { label:'Contracten', svg:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/><path d="M14.5 18.5l1.5 1.5 3-3"/>' },
    borden:   { label:'Borden',     svg:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 8v8M12.5 8v5M17 8v3"/>' },
    reviews:  { label:'Reviews',    svg:'<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z"/>' },
    voorraad: { label:'Voorraad',   svg:'<path d="M3 8l9-5 9 5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19z"/><path d="M3 8h18M9 12h6"/>' },
    onboarding: { label:'Onboarding', svg:'<path d="M16 11a4 4 0 1 0-8 0"/><circle cx="12" cy="7" r="3"/><path d="M4 21c0-4 3.5-7 8-7 1.4 0 2.7 0.3 3.8 0.8"/><path d="M15.5 19l1.8 1.8 3.2-3.6"/>' },
    page:     { label:'Pagina',    svg:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M3 17l5-5 4 4 3-3 6 6"/>' },
    team:     { label:'Team',       svg:'<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5.5a3 3 0 0 1 0 5.5M17 14c2.6 0.6 4 2.7 4 6"/>' }
  };

  // API-client uit de gedeelde app-shell (public/shared/appshell.js).
  const API = RTGApp.maakAPI({ foutTekst: 'API-fout' });

  let S = null;          // supplier
  let state = null;      // dashboard state
  let notifs = [];
  let source = null;

  /* Meenemen (shared/uitvoer.js): de zaakstatus komt binnen via applyState()
     en daar hangt per soort zaak een andere werklijst onder -- bonnen bij de
     horeca, boekingen bij een hotel of een vakman, ritten bij vervoer. We
     geven de lijst die deze zaak ECHT heeft, met de velden los in plaats van
     de regel die op de kaart staat. De gast blijft op codenaam, net als op
     het scherm; de echte naam zit in de kluis en hoort daar te blijven. */
  const uitDag = w => String(w == null ? '' : w).slice(0, 10);
  if (window.RTGUitvoer) RTGUitvoer.bron(function () {
    if (!state) return null;
    const orders = state.orders || [];
    if (orders.length) return { naam: 'bonnen', kolommen: ['bon', 'gast', 'status', 'datum', 'bedrag', 'betaald', 'tafel'],
      rijen: orders.map(o => [o.ref, o.customerCodename, o.status, uitDag(o.at), o.total == null ? '' : o.total,
        o.paid ? 'ja' : 'nee', o.table || '']) };
    const boekingen = state.boekingen || [];
    if (boekingen.length) return { naam: 'boekingen', kolommen: ['boeking', 'gast', 'status', 'aangevraagd', 'wanneer'],
      rijen: boekingen.map(b => [b.ref, b.customerCodename, b.status, uitDag(b.at), b.wanneer || '']) };
    const ritten = state.rides || [];
    if (ritten.length) return { naam: 'ritten', kolommen: ['rit', 'gast', 'status', 'datum', 'van', 'naar'],
      rijen: ritten.map(r => [r.ref, r.customerCodename, r.status, uitDag(r.at), r.from || '', r.to || '']) };
    return null;
  });

  let toastTimer;
  function toast(m){ const t=$('#toast'); t.textContent=m; t.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),3000); }

  /* LADEN MISLUKT: ZEG HET, EN STOP. Een laadfunctie die hier haar tekenfunctie
     weer aanroept, laadt opnieuw zolang de gegevens leeg zijn: een eindeloze lus
     (test/laadlus.test.js). De knop laat de mens bepalen wanneer het opnieuw gaat. */
  function laadMislukt(doel, klas, e, opnieuw){
    const el = $(doel); if (!el) return;
    el.innerHTML = '<div class="'+klas+'"><p></p><button class="obtn" type="button">'+T('laden.opnieuw','Probeer opnieuw')+'</button></div>';
    el.querySelector('p').textContent = (e && e.message) || T('laden.mislukt','Laden lukte niet.');
    el.querySelector('button').addEventListener('click', opnieuw);
  }

  // ---- sollicitatiechat: samen met de kandidaat een afspraak maken ----
  let apChatId = null, apChatTimer = null;
  function escT(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
  function ensureApChatEl(){
/* het chatvenster met een partner */
    let ov = document.getElementById('apchat'); if (ov) return ov;
    ov = document.createElement('div'); ov.id='apchat';
    ov.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:none;align-items:flex-end;justify-content:center;';
    ov.innerHTML='<div class="s-ldotcr">'+
      '<div class="s-1v5qrhq"><b id="apchatWie" class="h-flex1"></b><button id="apchatX" class="s-706yuo">✕</button></div>'+
      '<div id="apchatMsgs" class="s-1bn3jy2"></div>'+
      '<div class="s-1kmznm4"><input id="apchatIn" placeholder="'+T('ap.chat.ph','Bericht (bijv. Kun je donderdag om 15u?)')+'" class="s-17fb91e"><button id="apchatSend" class="obtn primary">'+T('ap.chat.send','Stuur')+'</button></div>'+
      '</div>';
    document.body.appendChild(ov);
    ov.querySelector('#apchatX').addEventListener('click', closeApChat);
    ov.addEventListener('click', e=>{ if(e.target===ov) closeApChat(); });
    ov.querySelector('#apchatSend').addEventListener('click', sendApChat);
    ov.querySelector('#apchatIn').addEventListener('keydown', e=>{ if(e.key==='Enter') sendApChat(); });
    return ov;
  }
  function apMsgHtml(m){
    const mij = m.van==='werkgever';
    const inner = mij ? escT(m.tekst) : '<span class="xlate">'+escT(m.tekst)+'</span>';
    return '<div class="' + (mij ? 's-k0xhj9' : 's-1u4lhty') + '">'+inner+'</div>';
  }
  function apVertaal(root){ if(!root||!window.Vertaal) return; const to=(window.RTGi18n?RTGi18n.lang:'nl'); root.querySelectorAll('.xlate:not([data-vt])').forEach(el=>{ el.setAttribute('data-vt','1'); Vertaal.vul(el, el.textContent, to); }); }
  async function laadApChat(){
    if (!apChatId) return;
    try { const d = await API.call('/supplier/apply/chat', { id: apChatId });
      const box = document.getElementById('apchatMsgs'); if(!box) return;
      box.innerHTML = (d.chat.berichten||[]).map(apMsgHtml).join('') || '<div class="s-ik9gcz">'+T('ap.chat.leeg','Nog geen berichten. Stel een afspraak voor.')+'</div>';
      apVertaal(box); box.scrollTop = box.scrollHeight;
    } catch(e){}
  }
  function openApChat(id, wie){
    apChatId = id; const ov = ensureApChatEl();
    ov.querySelector('#apchatWie').textContent = (wie||T('ap.chat.title','Chat met kandidaat'));
    ov.style.display='flex'; laadApChat();
    clearInterval(apChatTimer); apChatTimer = setInterval(laadApChat, 4000);
  }
  function closeApChat(){ apChatId=null; clearInterval(apChatTimer); const ov=document.getElementById('apchat'); if(ov) ov.style.display='none'; }
  async function sendApChat(){
    const inp = document.getElementById('apchatIn'); const t=(inp.value||'').trim(); if(!t||!apChatId) return; inp.value='';
    try { await API.call('/supplier/apply/chat/send', { id: apChatId, text: t }); laadApChat(); } catch(e){ toast(e.message); }
  }
  function timeAgo(iso){ const s=Math.max(1,Math.round((Date.now()-new Date(iso))/1000)); if(s<60)return T('t.now','zojuist'); const ago=T('t.ago',' geleden'); const m=Math.round(s/60); if(m<60)return m+T('t.min',' min')+ago; const h=Math.round(m/60); if(h<24)return h+T('t.hour',' uur')+ago; return Math.round(h/24)+T('t.days',' dag(en)')+ago; }
  function has(cap){ return S && S.caps && S.caps.includes(cap); }

  // ---- login ----
  function initials(name){ return String(name||'?').trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase(); }

  function renderGate(){
    const list = SDEF ? DEMO.filter(d => SDEF.codes.includes(d.code)) : DEMO;
    if (SDEF){
      document.title = SDEF.label + ', RTG Partners';
      const badge = document.querySelector('#gate .badge');
      if (badge) badge.textContent = (lang() === 'en' ? SDEF.labelEn : SDEF.label);
    }
    // het inlogscherm blijft kaal: geen demo-partnerlijst; de demo logt in met
    // de account-gegevens (of via ?sector=). De lijst blijft wel bestaan als
    // element voor eventuele diepe koppelingen, maar wordt niet gevuld.
    const gl = $('#gateList');
    if (gl) gl.innerHTML = '';
    /* De oude naam/PIN-kiezer bestaat alleen in de expliciete Magnaat Test-
       omgeving. De server is de bron van die stand; lokaal/staging valt dus
       niet stil terug op de oude bearer. */
    fetch('/api/health').then(r => r.json()).then(h => {
      legacyPinUi = h && h.testomgeving === true;
      if (!legacyPinUi) return;
      buildPad();
      document.querySelectorAll('[data-code]').forEach(b => b.addEventListener('click', () => pickPartner(b.dataset.code)));
    }).catch(() => { legacyPinUi = false; });
    const lf = document.getElementById('loginForm');
    if (lf) lf.addEventListener('submit', e => {
      e.preventDefault();
      login({ login: document.getElementById('liUser').value,
        password: document.getElementById('liPass').value }, false);
    });
    /* De poort is een gesprek met Rahul, net als in de leden-app: hij vraagt de
       gebruikersnaam, dan het wachtwoord, en belt daarna aan bij dezelfde route
       als het formulier hiernaast (/api/supplier/mijn/login). Er gaat niets van dit
       gesprek naar een taalmodel en Rahul beslist niets -- de server zegt ja of
       nee. Het formulier blijft in de pagina staan als vangnet: is de poort er
       niet, dan is er gewoon het oude blok. */
    if (lf && window.RTGPoort && window.RTGPoort.gesprek){
      const doos = document.createElement('div');
      doos.id = 'gateGesprek';   // de tweede stap zet hem even weg (leverancier-06a.js)
      lf.parentNode.insertBefore(doos, lf);
      lf.style.display = 'none';   // .login-form staat op display:flex, dus [hidden] alleen is niet genoeg
      window.RTGPoort.gesprek(doos, {
        groet: () => T('gate.rp.groet','Welkom terug.'),
        wacht: () => T('gate.rp.wacht','Een ogenblik, ik kijk het na.'),
        stuurLabel: T('gate.rp.stuur','Stuur'),
        stappen: [
          { sleutel:'username', vraag: () => T('gate.rp.wie','Open uw werkplek met uw persoonlijke RTG-account. Wat is uw e-mail of gebruikersnaam?'),
            plho: () => T('gate.user','RTG e-mail of gebruikersnaam'), type:'text', autocomplete:'username' },
          { sleutel:'password', vraag: () => T('gate.rp.pass','Dank u. En uw wachtwoord?'),
            plho: () => T('gate.pass','Wachtwoord'), type:'password', autocomplete:'current-password' }
        ],
        klaar: async (a) => {
          const ok = await login({ login: a.username, password: a.password }, false, true);
          if (!ok) throw new Error(T('login.bad','Onjuiste gebruikersnaam of wachtwoord.'));
        }
      });
    }
    const tog = document.getElementById('enrollToggle'), ef = document.getElementById('enrollForm');
    if (tog && ef) tog.addEventListener('click', () => {
      const open = ef.hasAttribute('hidden');
      if (open) { ef.removeAttribute('hidden'); tog.setAttribute('aria-expanded', 'true'); document.getElementById('enBedrijf').focus(); }
      else { ef.setAttribute('hidden', ''); tog.setAttribute('aria-expanded', 'false'); }
    });
    if (ef) ef.addEventListener('submit', enroll);
    gateTik();
  }
  // De klok en de datum op het inlogscherm komen van de ene RTG-klok
  // (/shared/klok.js): overal dezelfde cijfers, met seconden en milliseconden.
  function gateTik(){ if (window.RTGKlok) RTGKlok.alles(); }

  // Uitgenodigd door de werkgever: aanmelden met bedrijfsnaam + kassacode + eigen
  // RTG-inlog. Alleen echte RTG/Lifestyle/Business-leden komen erin.
  async function enroll(e){
    e.preventDefault();
    if (!API.enabled){ toast(T('sup.needserver','Start de server (npm start) om de leverancier-app te gebruiken.')); return; }
    const msg = document.getElementById('enrollMsg');
    const bedrijf = document.getElementById('enBedrijf').value.trim();
    const kassacode = document.getElementById('enCode').value.trim();
    const login2 = document.getElementById('enLogin').value.trim();
    const password = document.getElementById('enPass').value;
    msg.className = 'enroll-msg';
/* aanmelden als medewerker bij een zaak */
    msg.textContent = T('enr.busy','Bezig met aanmelden...');
    try {
      const r = await API.call('/supplier/staff/join', { bedrijf, kassacode, login: login2, password });
      msg.className = 'enroll-msg ok';
      msg.textContent = T('enr.ok','Gelukt! U bent aangemeld. U wordt ingelogd...');
      await login({ login: login2, password, bedrijf: r.code }, false, true);
    } catch (err) {
      msg.className = 'enroll-msg err';
      msg.textContent = err.message || T('enr.fail','Aanmelden mislukt. Controleer de gegevens.');
    }
  }

  // Functies per genre: zo kiest personeel direct de eigen rol,
  // en solliciteert een kandidaat overal op dezelfde manier.
  const TYPEOF = { KIKUNOI:'restaurant', PONTO:'bar', HOSHI:'hotel', SAKURA:'apartment', MKKX:'taxi', JETAG:'jet', IBIZAIR:'helikopter', AYAKA:'zzp', KAITO:'zzp', CASTELL:'bouw', TALLER:'autogarage', BRILLA:'schoonmaak', VERDIA:'hovenier', LAVANDA:'wasserij', ESCOLA:'rijschool', FAUNA:'dierenarts', DENTAL:'tandarts', LUZ:'fotograaf', MUDANZA:'verhuizer', DIGITAL:'ithulp', ESVEDRA:'activiteit', MACE:'activiteit', ISLAREN:'verhuur', IBIZALIV:'vastgoed', MAISON:'retail', AZUL:'charter', LUNARA:'villa', TERRAMAR:'vracht', MERIDIAAN:'kantoorgebouw', SAROCA:'golfclub', FORTIA:'fitnessclub', VELVET:'beautysalon', AMICS:'petcare', NIDO:'kinderopvang', PORTELL:'marina', AURELIA:'weddingplanner', LEXNOVA:'professioneel', SEGUR:'verzekeringen', VALAURA:'wintersport' };
  const FUNCS = {
    restaurant: ['Bediening','Keuken','Gastheer/gastvrouw','Afwas'],
    bar:        ['Bediening','Bar','Keuken','Security'],
    club:       ['Bediening','Bar','Security'],
    hotel:      ['Receptie','Housekeeping','Roomservice','Onderhoud','Security'],
    apartment:  ['Beheer','Housekeeping','Onderhoud'],
    villa:      ['Beheer','Housekeeping','Onderhoud'],
    taxi:       ['Taxi centrale','Chauffeur'],
    jet:        ['Operations','Crew','Piloot'],
    helikopter: ['Operations','Piloot','Crew','Grondpersoneel'],
    activiteit: ['Gids','Security','Ticketbalie'],
    verhuur:    ['Balie','Monteur','Schoonmaak'],
    vastgoed:   ['Makelaar','Bezichtigingen','Backoffice'],
    vracht:     ['Expediteur','Planner','Douane-declarant','Loods'],
    kantoorgebouw: ['Receptie','Security','Facilitair','Concierge & jetset'],
    golfclub:   ['Club-secretaris','Golfpro','Caddiemaster','Greenkeeping'],
    fitnessclub: ['Clubmanager','Receptie & check-in','Trainer'],
    beautysalon: ['Salonmanager','Barbier','Stylist','Nagelstudio'],
    petcare:    ['Eigenaar','Dierverzorging','Uitlaatservice','Trimsalon'],
    kinderopvang: ['Locatiemanager','Pedagogisch medewerker','Nanny-coordinator'],
    marina:     ['Havenmeester','Steiger & brandstof','Service & helling','Marina-concierge'],
    weddingplanner: ['Weddingplanner','Dagcoordinatie','Styling & decor'],
    professioneel: ['Officemanager','Advocaat','Notaris','Fiscalist'],
    verzekeringen: ['Adviseur'],
    wintersport: ['Resortmanager','Skischool','Liften & pistes','Verhuur','Berggids & lawinedienst']
  };
  let pickCode = null, gateRoster = null, pendingStation = null, legacyPinUi = false;
  const spH2 = () => document.querySelector('#staffPick h2');
  const spDeck = () => document.querySelector('#staffPick .sp-deck');

  async function pickPartner(code){
    if (!API.enabled){ toast(T('sup.needserver','Start de server (npm start) om de leverancier-app te gebruiken.')); return; }
    if (!legacyPinUi) return toast(T('sp.accountonly','Log in met uw persoonlijke RTG-account.'));
    pickCode = code;
    gateRoster = { supplier:{ name: code }, staff: [] };
    try { gateRoster = await API.call('/supplier/roster', { code }); } catch(e){}
    $('#spBiz').textContent = gateRoster.supplier.name;
    $('#spPin').classList.remove('open');
    renderRoles();
    $('#staffPick').classList.add('open');
  }
  // Stap 1: de rol
  function renderRoles(){
    spH2().textContent = T('sp.roleq','Wie bent u?');
    spDeck().textContent = T('sp.roledeck','Kies uw rol; u logt in met uw eigen pincode.');
    $('#spBack2') && $('#spBack2').remove();
    $('#spList').innerHTML = [
      ['personeel','',T('sp.r.staff','Personeel'),T('sp.r.staff.s','Bediening, keuken, receptie, chauffeurs...')],
      ['management','',T('sp.r.mgmt','Management'),T('sp.r.mgmt.s','Managers en chefs, volledige toegang met eigen pincode')],
      ['sollicit','',T('sp.r.apply','Solliciteren'),T('sp.r.apply.s','Werken bij ' + gateRoster.supplier.name + '? Solliciteer direct.')]
    ].map(r =>
      '<button class="sp-person" data-rol="'+r[0]+'"><span class="av">'+r[1]+'</span><span><b>'+r[2]+'</b><span>'+r[3]+'</span></span></button>'
    ).join('');
    // Vaste werkplekken. Horeca krijgt keuken, bar, bediening en events;
    // elk bedrijf krijgt een Kantoor waar het management alles regelt.
    // Een werkplek open je met je eigen naam en PIN.
    const gtype = (gateRoster.supplier && gateRoster.supplier.type) || TYPEOF[pickCode] || '';
    const horeca = ['restaurant','bar','club'].includes(gtype);
    const st = [];
    if (horeca){
      st.push(
        ['keuken','\uD83D\uDD25',T('st.keuken','Keuken-scherm'),T('st.keuken.s','Bontickets, bump-knoppen, allergieen groot in beeld')],
        ['bar','\uD83C\uDF78',T('st.bar','Bar-scherm'),T('st.bar.s','Drankjes klaarmelden, ophaalcodes groot in beeld')],
        ['bediening','\uD83E\uDDFE',T('st.bediening','Bedieningspost'),T('st.bediening.s','Uitserveren, tafels en de PDA op een plek')],
        ['events','\uD83C\uDF9F',T('st.events','Events-scherm'),T('st.events.s','Gastenlijst en check-in aan de deur')]
      );
    }
    if (gtype === 'zzp'){
      st.push(['agenda','\uD83D\uDDD3\uFE0F',T('st.agenda','Agenda'),T('st.agenda.s','Uw boekingen: bevestigen, leveren en afronden')]);
    }
    if (['taxi','jet'].includes(gtype)){
      st.push(['chauffeur', gtype==='jet' ? '\u2708\uFE0F' : '\uD83D\uDE98',
        gtype==='jet' ? T('st.crew','Crew-post') : T('st.chauffeur','Chauffeurspost'),
        T('st.chauffeur.s','Uw ritten, route en verdiensten; grote knoppen per ritfase')]);
    }
    st.push(['kantoor','\uD83D\uDDDD',T('st.kantoor','Kantoor'),
      horeca ? T('st.kantoor.s','Alles aanpassen: HR, keuken, bar, bediening en events (alleen management)')
             : T('st.kantoor.s2','Alles aanpassen: HR, marketing en het aanbod (alleen management)')]);
    $('#spList').innerHTML += '<div class="s-1ttomk2">'+T('st.h','Werkplekken')+'</div>' +
      st.map(r => '<button class="sp-person" data-station="'+r[0]+'"><span class="av">'+r[1]+'</span><span><b>'+r[2]+'</b><span>'+r[3]+'</span></span></button>').join('');
    $('#spList').querySelectorAll('[data-station]').forEach(b => b.addEventListener('click', () => {
      pendingStation = b.dataset.station;
      renderStationPersons();
    }));
    $('#spList').querySelectorAll('[data-rol]').forEach(b => b.addEventListener('click', () => {
      const r = b.dataset.rol;
      pendingStation = null;
      if (r === 'management') renderPersons(null, true);
      else if (r === 'personeel') renderFuncs();
      else renderApply();
    }));
  }

  // Werkplek openen: iedereen van het team mag dat, op eigen naam en PIN.
  function renderStationPersons(){
    let all = gateRoster.staff || [];
    if (pendingStation === 'kantoor') all = all.filter(m => m.role === 'manager');
    const naam = stationLabel(pendingStation);
    spH2().textContent = naam;
    spDeck().textContent = pendingStation === 'kantoor'
      ? T('st.pickmgr','Het Kantoor is voor eigenaren en managers. Kies uw naam en voer uw pincode in.')
      : T('st.pickname','Wie opent deze werkplek? Kies uw naam en voer uw pincode in.');
    $('#spList').innerHTML = (all.map(m =>
      '<button class="sp-person" data-sid="'+m.id+'" data-name="'+m.name.replace(/"/g,'&quot;')+'" data-role="'+m.role+'">'+
        '<span class="av">'+initials(m.name)+'</span><span><b>'+m.name+'</b><span>'+(m.func||T('role.'+m.role, m.role==='manager'?'Manager':'Medewerker'))+'</span></span></button>'
    ).join('') || '<div class="empty s-1rbiiu6">'+T('sp.nostaff','Nog geen persoonlijke accounts. Log in als Beheer en voeg je team toe.')+'</div>') + backBtn();
    $('#spList').querySelectorAll('.sp-person[data-sid]').forEach(b => b.addEventListener('click', () => openPin(b.dataset.sid, b.dataset.name, b.dataset.role)));
    bindBack(() => { pendingStation = null; renderRoles(); });
  }
  // Stap 2a: personeel kiest de functie
  function renderFuncs(){
    const type = TYPEOF[pickCode] || 'restaurant';
    spH2().textContent = T('sp.funcq','Wat is uw functie?');
    spDeck().textContent = T('sp.funcdeck','Kies uw functie, daarna uw naam en pincode.');
    $('#spList').innerHTML = (FUNCS[type]||[]).map(f =>
      '<button class="sp-person" data-func="'+f.replace(/"/g,'&quot;')+'"><span class="av">'+f[0]+'</span><span><b>'+f+'</b></span></button>'
    ).join('') + backBtn();
    $('#spList').querySelectorAll('[data-func]').forEach(b => b.addEventListener('click', () => renderPersons(b.dataset.func, false)));
    bindBack(renderRoles);
  }
  // Stap 2b/3: personen (van een functie, of het management)
  function renderPersons(func, mgmt){
    const all = gateRoster.staff || [];
    let list = mgmt ? all.filter(m => m.role === 'manager')
      : all.filter(m => (m.func||'').toLowerCase() === String(func).toLowerCase());
    const fallback = !mgmt && !list.length;
/* de personeelskiezer: wie ben jij */
    if (fallback) list = all;
    spH2().textContent = mgmt ? T('sp.r.mgmt','Management') : func;
    spDeck().textContent = fallback ? T('sp.nofunc','Nog niemand met deze functie; kies uw naam uit het team.') : T('sp.pickname','Kies uw naam en voer uw pincode in.');
    $('#spList').innerHTML = (list.map(m =>
      '<button class="sp-person" data-sid="'+m.id+'" data-name="'+m.name.replace(/"/g,'&quot;')+'" data-role="'+m.role+'">'+
        '<span class="av">'+initials(m.name)+'</span><span><b>'+m.name+'</b><span>'+(m.func||T('role.'+m.role, m.role==='manager'?'Manager':'Medewerker'))+'</span></span></button>'
    ).join('') || '<div class="empty s-1rbiiu6">'+T('sp.nostaff','Nog geen persoonlijke accounts. Log in als Beheer en voeg je team toe.')+'</div>') + backBtn();
    $('#spList').querySelectorAll('.sp-person[data-sid]').forEach(b => b.addEventListener('click', () => openPin(b.dataset.sid, b.dataset.name, b.dataset.role)));
    bindBack(mgmt ? renderRoles : renderFuncs);
  }
  // Solliciteren: bij elk bedrijf hetzelfde formulier. Het vraagt een account (eigenaarsbesluit
  // 19 oktober 2026): eerst inloggen of gratis aanmelden, hier in het scherm (shared/accountdeur.js).
  function renderApply(){
    spH2().textContent = T('sp.applyh','Solliciteren');
    spDeck().textContent = T('sp.applydeck','Bij elke RTG-partner solliciteert u op dezelfde manier. Het bedrijf ziet uw sollicitatie direct in de app.');
    $('#spList').innerHTML = '<div id="apDeur"></div>' + backBtn();
    bindBack(renderRoles);
    RTGAccountDeur.eis($('#apDeur'), { waarom: T('sp.a.account','Solliciteren doet u met een RTG-account; een gratis account is genoeg.') }).then(applyForm);
  }
  function applyForm(){
    const type = TYPEOF[pickCode] || 'restaurant';
    $('#spList').innerHTML =
      '<div class="field h-mt40"><label>'+T('sp.a.name','Uw naam')+'</label><input id="apName"></div>'+
      '<div class="field"><label>'+T('sp.a.func','Functie')+'</label><select id="apFunc" class="s-1r27qfv">'+
        (FUNCS[type]||[]).map(f=>'<option>'+f+'</option>').join('')+'</select></div>'+
      '<div class="field"><label>'+T('sp.a.contact','Telefoon of e-mail')+'</label><input id="apContact"></div>'+
      '<div class="field"><label>'+T('sp.a.note','Korte motivatie (optioneel)')+'</label><textarea id="apNote" class="s-15ojqpm"></textarea></div>'+
      '<button class="bigbtn" id="apSend">'+T('sp.a.send','Verstuur sollicitatie')+'</button>' + backBtn();
    bindBack(renderRoles);
    $('#apSend').addEventListener('click', async () => {
      const name = $('#apName').value.trim(), contact = $('#apContact').value.trim();
      if (!name || !contact){ toast(T('sp.a.fill','Vul uw naam en telefoonnummer of e-mailadres in.')); return; }
      try {
        const r = await fetch('/api/supplier/apply', { method: 'POST', headers: RTGAccountDeur.kop({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ code: pickCode, name, func: $('#apFunc').value, contact, note: $('#apNote').value.trim() }) });
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) { RTGAccountDeur.vergeet(); renderApply(); return; }
        if (!r.ok) throw new Error(d.error || T('sp.a.fout','Versturen lukte niet.'));
        toast(T('sp.a.sent','Verstuurd. ') + gateRoster.supplier.name + ' ' + T('sp.a.sent2','neemt contact met u op.'));
        renderRoles();
      } catch(e){ toast(e.message); }
    });
  }
  function backBtn(){ return '<button class="sp-biz-btn h-mt90" id="spBack2">← '+T('sp.back','Terug')+'</button>'; }
  function bindBack(fn){ const b = $('#spBack2'); if (b) b.addEventListener('click', fn); }

  $('#spBack').addEventListener('click', () => $('#staffPick').classList.remove('open'));

  // Stap 2: persoon gekozen → pincode invoeren.
  let pinFor = null, pinBuf = '';
  function renderDots(){
    document.querySelectorAll('#spDots i').forEach((el,i)=> el.classList.toggle('on', i < pinBuf.length));
  }
  function openPin(sid, name, role){
    if (!legacyPinUi) return;
    pinFor = Number(sid); pinBuf = '';
    $('#spPinName').textContent = name;
    $('#spPinRole').textContent = T('role.'+role, role==='manager'?'Manager':'Medewerker');
    $('#spDots').classList.remove('bad'); renderDots();
    $('#spPin').classList.add('open');
  }
  function buildPad(){
    const keys = ['1','2','3','4','5','6','7','8','9','','0',''];
    $('#spPad').innerHTML = keys.map(k => k==='' ? '<span></span>' :
      '<button class="sp-key'+(k===''?' wide':'')+'" data-k="'+k+'">'+k+'</button>').join('');
    document.querySelectorAll('#spPad [data-k]').forEach(b => b.addEventListener('click', () => pinKey(b.dataset.k)));
  }
  async function pinKey(k){
    $('#spDots').classList.remove('bad');
    if (k===''){ pinBuf = pinBuf.slice(0,-1); renderDots(); return; }
    if (pinBuf.length >= 4) return;
    pinBuf += k; renderDots();
    if (pinBuf.length === 4){
      const pin = pinBuf;
      const ok = await login({ code: pickCode, staffId: pinFor, pin }, true, true);
      if (!ok){ $('#spDots').classList.add('bad'); pinBuf=''; setTimeout(renderDots, 400); }
    }
  }
  $('#spPinCancel').addEventListener('click', () => { $('#spPin').classList.remove('open'); pinBuf=''; });

/* inloggen met het eigen RTG-account, met de tweede stap, en de app openen */
  // de werkplek-zone kan om een positie vragen: dan een keer ophalen en
  // opnieuw proberen; de server vergelijkt en bewaart er niets van
  const vraagPositie = () => new Promise(af => {
    if (!navigator.geolocation) return af(null);
    navigator.geolocation.getCurrentPosition(
      p => af({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => af(null), { enableHighAccuracy: true, timeout: 8000 });
  });

  /* DE TWEEDE STAP (N19). Staat de tweede factor van het account aan, dan geeft
     het wachtwoord alleen een bewijs, en DEZELFDE route ruilt dat met een code
     om (server/routes/supplier/pda/posities-inlog.js). Het codeveld staat in
     leverancier.html (#codeForm); de rest van de poort wacht zolang. Geeft een
     belofte op de werksessie. Terug, een verlopen bewijs of geen werkplek meer
     wijst af met een fout die `tweede` draagt, zodat de aanroeper de echte reden
     toont en niet "onjuiste inloggegevens". Een verkeerde code blijft staan. */
  function vraagCode(d, body){
    const vorm = $('#codeForm'), veld = $('#liCode'), fout = $('#codeFout');
    const weg = [$('#loginForm'), document.getElementById('gateGesprek'), $('#gate .enroll-box')].filter(Boolean);
    const was = weg.map(x => x.style.display);
    weg.forEach(x => { x.style.display = 'none'; });
    vorm.hidden = false; fout.textContent = ''; veld.value = '';
    try { veld.focus(); } catch(e){}
    return new Promise((af, mis) => {
      const sluit = (dan) => {
        vorm.hidden = true; vorm.onsubmit = null; $('#codeTerug').onclick = null;
        weg.forEach((x, i) => { x.style.display = was[i]; });
        dan();
      };
      const stop = (tekst) => sluit(() => mis(Object.assign(new Error(tekst), { tweede: true })));
      $('#codeTerug').onclick = () => stop(T('gate.code.terug', 'De inlog is afgebroken. Log opnieuw in.'));
      vorm.onsubmit = async (e) => {
        e.preventDefault(); fout.textContent = '';
        const knop = vorm.querySelector('button[type="submit"]'); knop.disabled = true;
        try {
          const r = await API.call('/supplier/mijn/login', { bewijs: d.bewijs, code: veld.value.trim(), bedrijf: (body && body.bedrijf) || '' });
          knop.disabled = false;
          sluit(() => af(r));
        } catch (err) {
          knop.disabled = false; veld.value = '';
          // verlopen, of geen werkplek meer: terug naar de inlog, met de reden
          if (err.status === 401 || err.status === 404) return stop(err.message);
          fout.textContent = err.message || T('login.failed', 'Inloggen mislukt.');
          try { veld.focus(); } catch(e2){}
        }
      };
    });
  }

  /* "DIT WAS UW LAATSTE HERSTELCODE" (N19). Een herstelcode als tweede stap
     zegt hoeveel er over zijn (`let` in het antwoord), en dat hoort de
     medewerker te horen, zoals in de personeels-app. Na het inloggen laadt de
     sectorwissel de pagina vaak opnieuw, en dan is een toast weg voor hij
     gelezen is: daarom reist het bericht via sessionStorage mee en toont de
     pagina die de app opent het. Zonder sessionStorage meteen. */
  const HERSTELBERICHT = 'rtg_sup_herstelbericht';
  function bewaarBericht(m){ try { sessionStorage.setItem(HERSTELBERICHT, m); } catch(e){ toast(m); } }
  function toonBericht(){
    let m = null;
    try { m = sessionStorage.getItem(HERSTELBERICHT); sessionStorage.removeItem(HERSTELBERICHT); } catch(e){}
    if (m) toast(m);
  }

  // Productie gebruikt uitsluitend /supplier/mijn/login. Alleen de expliciete
  // Magnaat Test-kiezer mag nog naar de oude /supplier/login.
  async function login(body, legacy, silent){
    if (!API.enabled){ toast(T('sup.needserver','Start de server (npm start) om de leverancier-app te gebruiken.')); return false; }
    let bericht = null;
    try {
      let d;
      const route = legacy ? '/supplier/login' : '/supplier/mijn/login';
      try { d = await API.call(route, body); }
      catch(e1){
        if (!(e1.data && e1.data.locatieNodig)) throw e1;
        const pos = await vraagPositie();
        if (!pos) throw e1;
        d = await API.call(route, Object.assign({ positie: pos }, body));
      }
      if (!legacy && d.tweedeFactorNodig) { d = await vraagCode(d, body); bericht = d.let || null; }
      API.token = d.token;
      applyState(d.state);
      if (legacy) koppelAanRtgAccount(body, false); // uitsluitend testmigratie
    } catch(e){
      // de tweede stap heeft een eigen reden; de poort en de aanmelding tonen hem zelf
      if (silent) { if (e.tweede) throw e; return false; }
      toast(e.tweede ? e.message : !legacy ? T('login.bad','Onjuiste RTG-inloggegevens.') : (e.message||T('login.failed','Inloggen mislukt.')));
      return false;
    }
    try { localStorage.setItem('rtg_sup_token', API.token); } catch(e){}
    if (bericht) bewaarBericht(bericht);
    // de zaak opent zijn eigen sector-app (behalve midden in een kassa-station)
    if (!pendingStation && naarEigenSector(S)) return true;
    if (pendingStation){
      try { localStorage.setItem('rtg_sup_station', pendingStation); } catch(e){}
      enterStation(pendingStation);
    } else {
      try { localStorage.removeItem('rtg_sup_station'); } catch(e){}
      enterApp();
    }
    toonBericht();
    return true;
  }

  function enterApp(){
    if (kantoorKamer()) return;
    $('#staffPick').classList.remove('open');
    $('#spPin').classList.remove('open');
    $('#gate').style.display = 'none';
    $('#app').classList.add('active');
    buildTabs();
    renderAll();
    startStream();
    loadNotifs();
    // RTMAIL deep-link: een Office-actie landt direct op het juiste zakelijke
    // werkblad. Alleen bestaande tab-id's worden geaccepteerd.
    try {
      const rtmailTab = (new URLSearchParams(location.search).get('rtmail') || '').toLowerCase();
      if (rtmailTab && TABDEF[rtmailTab]) setTimeout(() => openTab(rtmailTab, true), 0);
      const tab = (/^#tab=([a-z]+)$/.exec(location.hash) || [])[1]; // vanuit een melding
      if (tab) setTimeout(() => naarTab(tab), 0);
    } catch (e) {}
    // de moedertaal van de ingelogde medewerker: het hele scherm en de
    // bonnen volgen (de keuze zelf zet hij in de personeels-app)
    if (window.MoederTaal) MoederTaal.start((p, b) => API.call(p, b), () => { try { renderAll(); } catch(e){} });
  }

  // Blijf ingelogd: met een bewaard token direct de app in, zonder PIN.
  async function restoreSession(){
    if (!API.enabled) return;
    let t = null; try { t = localStorage.getItem('rtg_sup_token'); } catch(e){}
    if (!t) return;
    API.token = t;
    try {
      const st = (await API.call('/supplier/state')).state;
      // de bewaarde sessie weet bij welke sector hij hoort: verkeerde (of
      // ontbrekende) ingang stuurt meteen door naar de eigen sector-app
      if (st.supplier && naarEigenSector(st.supplier)) return;
      // vangnet voor zaken zonder eigen sector-ingang
      if (SDEF && st.supplier && !sectorVan(st.supplier) && !SDEF.codes.includes(st.supplier.code)){ API.token = null; return; }
      applyState(st);
      let stn = null; try { stn = localStorage.getItem('rtg_sup_station'); } catch(e2){}
      if (stn && !KAMERS[location.hash]) enterStation(stn); else enterApp();
      toonBericht();   // na de sectorwissel: het bericht van de inlog hierboven
    } catch(e){
      API.token = null;
      try { localStorage.removeItem('rtg_sup_token'); } catch(e2){}
    }
  }

  /* Alleen de reiswerktafels: geen antwoord of herhaling uit een vorige
     sessie. Een authfout maakt beide panelen en hun lopende antwoorden oud. */
  function maakReisApi(el){
    const token = API.token;
    const panelen = ['#zaakReisContracten', '#zaakReisOpdrachten'].map(s => el.querySelector(s)).filter(Boolean);
    let geldig = true;
    function actueel(){
      try { return geldig && !!token && API.token === token && localStorage.getItem('rtg_sup_token') === token; }
      catch (_) { return false; }
    }
    function wis(){
      geldig = false;
      window.removeEventListener('storage', sessieWissel);
      panelen.forEach(p => {
        p._reisGeneratie = (p._reisGeneratie || 0) + 1;
        p._reisOpdrachtGeneratie = (p._reisOpdrachtGeneratie || 0) + 1;
        p.replaceChildren('Uw reissessie is niet meer bevoegd. Open uw werkplek opnieuw.');
      });
    }
    function sessieWissel(e){
      if (e.key !== 'rtg_sup_token' && e.key !== null) return;
      if (!actueel()) wis();
    }
    // Eén bewaker per werkplek. Vernieuwen vervangt de vorige bewaker;
    // een ander tabblad mag zijn nieuwe token behouden terwijl dit beeld wist.
    if (el._reisStop) el._reisStop();
    el._reisStop = () => window.removeEventListener('storage', sessieWissel);
    window.addEventListener('storage', sessieWissel);
    const verlopen = () => Object.assign(new Error('De reissessie is gewijzigd. Open uw werkplek opnieuw.'), { status: 401 });
    return async (pad, body) => {
      try {
        if (!actueel()) throw verlopen();
        const r = await API.call('/supplier/reisbureau/' + pad, body);
        if (!actueel()) throw verlopen();
        return r;
      } catch (e) {
        if ([401, 403].includes(e.status)) wis();
        throw e;
      }
    };
  }

  // Wissel van gebruiker: sessie loslaten, terug naar het inlogscherm.
  function switchUser(){
    if (source){ try{ source.close(); }catch(_){} source = null; }
    stationMode = null; pendingStation = null;
    $('#station').classList.remove('on');
    // Verbergen alleen houdt oude dossiers en pending reishosts verbonden.
    $('#stBody').replaceChildren();
    RTGApp.meldAf([API.token]); // ook op de server uit, alleen dit toestel
    API.token = null; state = null; S = null; notifs = [];
    try { localStorage.removeItem('rtg_sup_token'); localStorage.removeItem('rtg_sup_station'); } catch(e){}
    $('#app').classList.remove('active');
    $('#gate').style.display = '';
/* een account voor alles: partner kiezen en de staat toepassen */
    if (pickCode) pickPartner(pickCode); else $('#staffPick').classList.remove('open');
  }

  function applyState(st){ state = st; S = st.supplier; }

  /* ---- Een account voor alles ----
     Wie hier net zijn werk-inlog bewees EN een RTG-leden-account op dit
     toestel heeft, wordt stil gekoppeld: voortaan is dat ene account genoeg.
     En op het inlogscherm: staat er al een koppeling, dan verschijnt een
     "verder met uw RTG-account"-keuze die de werk-sessie direct start. */
  function lidToken(){ try { return localStorage.getItem('rtg_member_token'); } catch(e){ return null; } }
  const accApi = (pad, body) => fetch('/api/account/' + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lidToken() },
    body: JSON.stringify(body || {}) }).then(r => r.json().then(j => ({ ok: r.ok, j })));
  async function koppelAanRtgAccount(body, isCred){
    if (!lidToken()) return;
    try {
      const soort = body.staffId != null ? 'personeel' : (isCred ? 'zaak' : null);
      if (!soort) return;
      const r = await accApi('koppel', soort === 'personeel'
        ? { soort, code: body.code, staffId: body.staffId, pin: body.pin }
        : { soort, username: body.username, password: body.password });
      if (r.ok) toast(T('acc.gekoppeld', 'Gekoppeld aan uw RTG-account: voortaan is een inlog genoeg.'));
    } catch(e){}
  }
  async function rtgAccountKeuze(){
    const gate = $('#gate');
    if (!gate || !API.enabled || !lidToken()) return;
    try {
      const r = await accApi('rollen');
      const rollen = (r.ok && r.j.rollen || []).filter(x => x.rol === 'zaak' || x.rol === 'personeel');
      if (!rollen.length) return;
      const doos = document.createElement('div');
      doos.className = 'login-form';
      doos.setAttribute('aria-label', 'Verder met uw RTG-account');
      doos.innerHTML = rollen.map((x, i) =>
        '<button type="button" data-acc-start="' + i + '">' + (x.naam || 'Beheer') + ' · ' + (x.zaakNaam || x.code) +
        ' <small>' + T('acc.een', 'met uw RTG-account') + '</small></button>').join('');
      gate.querySelector('.login-form').after(doos);
      doos.querySelectorAll('[data-acc-start]').forEach(b => b.addEventListener('click', async () => {
        const x = rollen[Number(b.dataset.accStart)];
        const s = await accApi('start', { rol: x.rol, code: x.code, staffId: x.staffId });
        if (!s.ok) return toast(s.j.error || T('login.failed', 'Inloggen mislukt.'));
        API.token = s.j.token;
        try { localStorage.setItem('rtg_sup_token', API.token); } catch(e){}
        applyState(s.j.state);
        // Rahul denkt mee (agenda, uren, zorgprofiel): advies, nooit een slot
        API.call('/supplier/werkadvies', {}).then(a => { if (a && a.advies) toast('' + a.advies.tekst); }).catch(()=>{});
        if (naarEigenSector(S)) return;
        enterApp();
      }));
    } catch(e){}
  }
  setTimeout(rtgAccountKeuze, 800);


  /* De Zaakdoos: draait dit scherm op het kastje in de zaak, zeg dan eerlijk
     wanneer de lijn weg is. Alles blijft gewoon werken; het journaal
     synchroniseert vanzelf zodra de lijn terug is. */
  (function () {
    let doosTimer = null, doosBanner = false;
    async function doosCheck() {
      try {
        const d = await (await fetch('/api/doos/status')).json();
        if (!d.doos) return; // gewone cloudserver: niets te bewaken
        if (!doosTimer) doosTimer = setInterval(doosCheck, 10000);
        if (d.modus === 'lokaal' && window.RTGNet) {
          doosBanner = true;
          RTGNet.toon('' + T('doos.lokaal', 'Zaakdoos: de lijn is weg; de zaak draait lokaal door en synchroniseert vanzelf.') + (d.journaal ? ' (' + d.journaal + ' actie(s) in het journaal)' : ''));
        } else if (doosBanner && window.RTGNet) { doosBanner = false; RTGNet.verberg(); }
      } catch (e) {}
    }
    setTimeout(doosCheck, 2500);
  })();
  /* ================= werkplekken: keuken, bar, bediening =================
     Elk gerecht op de kaart hoort bij een station (keuken of bar). Een
     bestelling verschijnt als ticket op elk station dat iets moet maken;
     pas als alle stations klaar zijn, is de bestelling klaar en ziet de
     bedieningspost hem bij "Uit te serveren". */
  let stationMode = null, stClockTimer = null;
  // een scherm per keukensectie: hetzelfde keukenscherm, zes kanten
  const KSECTIES = {
    chef:    ['\uD83D\uDC68\u200D\uD83C\uDF73', 'Chef'],
    warm:    ['\uD83D\uDD25', 'Warme kant'],
    koud:    ['\u2744\uFE0F', 'Koude kant'],
    snack:   ['\uD83C\uDF5F', 'Snacks'],
    dessert: ['\uD83C\uDF70', 'Desserts'],
    pas:     ['\uD83C\uDF7D\uFE0F', 'De pas']
  };
  let keukenSectie = (() => { try { return localStorage.getItem('rtg_sup_ksectie') || 'chef'; } catch(e){ return 'chef'; } })();
  function sectieOf(it){
    const m = (state && state.menu || []).find(x => x.id === it.id);
    return (m && m.station !== 'bar') ? (m.sectie || 'warm') : null;
  }
  function sectiesVanOrder(o){
    const set = new Set();
    (o.items||[]).forEach(it => { const s2 = sectieOf(it); if (s2) set.add(s2); });
    return [...set];
  }

  function stationOf(it){
    const m = (state && state.menu || []).find(x => x.id === it.id);
    return m && m.station === 'bar' ? 'bar' : 'keuken';
  }

  /* ---- het vuurplan: zelfde rekenregels als de servercoach ----
     Nominale tijd per kant (prepMin op het gerecht wint); klaar telt 0,
     bezig de halve tijd, niet gestart de volle tijd. De langzaamste kant
     bepaalt het doel; de rest start precies zo laat dat alles tegelijk
     warm op de pas ligt. */
  const KTIJD = { warm: 12, koud: 6, snack: 8, dessert: 5 };
  function sectieDuur(o, sec){
    let t = KTIJD[sec] || 8;
    (o.items||[]).forEach(it => {
      const m = (state && state.menu || []).find(x => x.id === it.id);
      if (m && m.station !== 'bar' && (m.sectie||'warm') === sec && m.prepMin) t = Math.max(t, m.prepMin);
    });
    return t;
  }
  function vuurplan(o){
    const nodig = sectiesVanOrder(o);
    const fase = o.secties || {};
    const faseVan = k => k === 'bar' ? (o.stations||{}).bar : fase[k];
    const rest = {};
    nodig.forEach(sec => { const t = sectieDuur(o, sec); rest[sec] = fase[sec]==='klaar' ? 0 : fase[sec]==='bezig' ? Math.ceil(t/2) : t; });
    // de bar telt als eigen kant mee: drankjes gaan met de rest van de bon samen uit
    if ((o.items||[]).some(it => stationOf(it) === 'bar')){
      const bf = (o.stations||{}).bar;
      rest.bar = bf === 'klaar' ? 0 : bf === 'bezig' ? 2 : 4;
    }
    const alle = Object.keys(rest);
    let doel = alle.length ? Math.max.apply(null, alle.map(k => rest[k])) : 0;
    // de deurhost-koppeling: deelt de gast zijn reis (GPS), dan mikt het
    // vuurplan op de aankomst, zodat alles warm klaarstaat als de gast zit
    // (behalve bij spoed: dan telt alleen de kooktijd)
    if (!o.spoed && !o.guestArrived && Number.isFinite(o.guestEtaMin) && o.guestEtaMin > doel) doel = o.guestEtaMin;
    const plan = {};
    alle.forEach(k => {
      const f = faseVan(k);
      if (f==='klaar') plan[k] = doel > 0 ? { doe:'warm', min:doel } : { doe:'pas', min:0 };
      else if (f==='bezig') plan[k] = { doe:'bezig', min:rest[k] };
      else { const w = doel - rest[k]; plan[k] = w >= 2 ? { doe:'wacht', min:w } : { doe:'nu', min:0 }; }
    });
    // spoed van de bediening: niets houdt nog in, alles start nu
    if (o.spoed) alle.forEach(k => { if (plan[k].doe === 'wacht') plan[k] = { doe:'nu', min:0 }; });
    return { doel, plan };
  }
  // spoedbonnen bovenaan, daarna de oudste eerst; het spoedmerkje per gerecht
  const spoedEerst = (a,b) => ((b.spoed?1:0) - (a.spoed?1:0)) || opTijd(a,b);
  const spoedMerk = (o, it) => (o.spoed && (!o.spoed.itemId || o.spoed.itemId === it.id)) ? '' : '';
  // KDS-tijdbanden: groen tot 6 min, amber tot 12, rood daarna, knipperen vanaf 18
  function ageKlasse(a){ return a >= 18 ? ' late flash' : a >= 12 ? ' late' : a >= 6 ? ' warn' : ' ok'; }
  function vpChip(sec, p){
    if (!p) return '';
    const kant = KSECTIES[sec] || (sec === 'bar' ? ['','Bar'] : ['·', sec]);
    const lbl = { nu: T('vp.nu','start nu'), wacht: T('vp.wacht','wacht'), bezig: T('vp.bezig','bezig'), warm: T('vp.warm','houd warm'), pas: T('vp.pas','naar de pas') }[p.doe] || '';
    const min = (p.doe==='wacht'||p.doe==='bezig'||p.doe==='warm') && p.min ? ' ~'+p.min+'m' : '';
    return '<span class="vp '+p.doe+'">'+kant[0]+' '+T('ks.'+sec, kant[1])+' · '+lbl+min+'</span>';
  }
  // de deurhost-regel op de bon: waar is de gast (GPS uit de leden-app)
  function gastRegel(o){
    if (o.guestArrived) return '<div class="tkc-who">'+T('kds.gastin','De gast is binnen.')+'</div>';
    if (Number.isFinite(o.guestEtaMin)) return '<div class="tkc-who">'+T('kds.gast','Gast onderweg, ~')+o.guestEtaMin+' min</div>';
    return '';
  }
  // hoe lang staat het al op de pas: sneller rood dan de bontijd (eten wordt koud)
  function pasKlasse(a){ return a >= 6 ? ' late flash' : a >= 3 ? ' warn' : ' ok'; }
  // de statusbalk boven de bonnen: open, te laat, oudste
  function stStats(list){
    const ages = list.map(o => ageMin(o.at));
    const laat = ages.filter(a => a >= 12).length;
/* de bonnenstatistiek van de kassa */
    const oudste = ages.length ? Math.max.apply(null, ages) : 0;
    return '<div class="st-stats">'+
      '<div class="st-stat"><b>'+list.length+'</b><span>'+T('kds.open','Open bonnen')+'</span></div>'+
      '<div class="st-stat'+(laat?' rood':' groen')+'"><b>'+laat+'</b><span>'+T('kds.laat','Te laat')+'</span></div>'+
      '<div class="st-stat"><b>'+oudste+'m</b><span>'+T('kds.oudste','Oudste bon')+'</span></div>'+
    '</div>';
  }
  // de all-day-telling: totalen per gerecht over alle open bonnen, zoals op een echte lijn
  function allDay(list, filt){
    const per = {};
    list.forEach(o => (o.items||[]).forEach(it => {
      if (filt === 'bar'){
        // de barkant: alle drankjes die nog gemaakt moeten worden
        if (stationOf(it) !== 'bar' || (o.stations||{}).bar === 'klaar') return;
        per[it.name] = (per[it.name]||0) + it.qty;
        return;
      }
      const sec = sectieOf(it); if (!sec) return;
      if (filt && sec !== filt) return;
      if ((o.secties||{})[sec] === 'klaar') return;
      per[it.name] = (per[it.name]||0) + it.qty;
    }));
    minOverschot(per);
    const rows = Object.entries(per).sort((a,b) => b[1]-a[1]).slice(0, 14);
    if (!rows.length) return '';
    return '<div class="allday"><span class="ad-h">'+T('kds.allday','All day')+'</span>'+rows.map(r => '<span class="ad"><b>'+r[1]+'×</b>'+r[0]+'</span>').join('')+'</div>';
  }
  const opTijd = (a,b) => new Date(a.at) - new Date(b.at);
  /* ---- het overschot: te veel gemaakt is voorraad op de pas ----
     De AI verrekent het overal: maak-nu en all day tellen het eraf, en de
     coach zegt: gebruik eerst wat er ligt. */
  const overschotLijst = () => (state && state.overschot) || [];
  const overQty = naam => overschotLijst().filter(x => x.name === naam).reduce((n,x) => n + x.qty, 0);
  // trek het overschot van de telling af (wat er ligt hoef je niet te maken)
  function minOverschot(per){
    Object.keys(per).forEach(n => {
      const ov = overQty(n);
      if (!ov) return;
      if (typeof per[n] === 'number') per[n] = Math.max(0, per[n] - ov);
      else per[n].n = Math.max(0, per[n].n - ov);
      if ((typeof per[n] === 'number' ? per[n] : per[n].n) <= 0) delete per[n];
    });
    return per;
  }
  function overschotChips(){
    const l = overschotLijst();
    if (!l.length) return '';
    return '<div class="allday"><span class="ad-h">'+T('over.h','Op de pas over')+'</span>'+
      l.map(x => '<span class="ad"><b>'+x.qty+'×</b>'+MTX(x.name)+'</span>').join('')+'</div>';
  }
  // de melder voor de pas-schermen: is over, gebruikt of afschrijven
  function overschotBlok(){
    const l = overschotLijst();
    return '<div class="tkc st-hulp h-volbreed"><h3>'+T('over.h','Op de pas over')+'</h3>'+
      '<div class="tkc-who">'+T('over.deck','Te veel gemaakt? Meld het hier; elk scherm telt het van de maaklijst af en de coach zegt: gebruik eerst wat er ligt.')+'</div>'+
      '<div class="row-gap"><select class="st-in h-flex2" id="ovGerecht">'+
        (state.menu||[]).map(m=>'<option value="'+m.id+'">'+m.name+'</option>').join('')+'</select>'+
      '<input class="st-in s-mbp5mo" id="ovAantal" type="number" inputmode="numeric" min="1" value="1">'+
      '<button class="tkc-start s-1kswpwe" id="ovBij">'+T('over.is','Is over')+'</button></div>'+
      (l.length ? l.map(x => '<div class="st-row"><span><b class="s-12itpbj">'+x.qty+'×</b> '+MTX(x.name)+'<span class="sub">'+timeAgo(x.at)+' · '+(x.door||'')+'</span></span>'+
        '<span class="acts"><button class="obtn primary" data-overgebruikt="'+x.id+'">'+T('over.gebruikt','Gebruikt')+'</button><button class="obtn warn" data-overweg="'+x.id+'">✕</button></span></div>').join('')
      : '<div class="tkc-who">'+T('over.leeg','Er ligt nu niets over.')+'</div>')+'</div>';
  }
  function orderStations(o){
    const set = new Set();
    (o.items||[]).forEach(it => set.add(stationOf(it)));
    return [...set];
  }
  function stationLabel(st){
    return { keuken: T('st.keuken','Keuken-scherm'), bar: T('st.bar','Bar-scherm'), bediening: T('st.bediening','Bedieningspost'),
             events: T('st.events','Events-scherm'), kantoor: T('st.kantoor','Kantoor'),
             chauffeur: (S && S.type === 'jet') ? T('st.crew','Crew-post') : T('st.chauffeur','Chauffeurspost') }[st] || st;
  }
  function tickClock(){
    const el = $('#stClock');
    if (el) el.textContent = new Date().toLocaleTimeString(lang()==='en'?'en-GB':'nl-NL', { hour:'2-digit', minute:'2-digit' });
  }
  function enterStation(st){
    stationMode = st;
    $('#staffPick').classList.remove('open');
    $('#spPin').classList.remove('open');
    $('#gate').style.display = 'none';
    $('#app').classList.add('active');
    $('#station').classList.add('on');
    $('#stBiz').textContent = S ? S.name : '';
    $('#stLabel').textContent = stationLabel(st);
    tickClock();
    clearInterval(stClockTimer);
    stClockTimer = setInterval(tickClock, 20000);
    renderStation();
    startStream();
    // de kok of barman ziet zijn scherm en zijn bonnen in zijn moedertaal
    if (window.MoederTaal) MoederTaal.start((p, b) => API.call(p, b), () => { try { renderStation(); } catch(e){} });
  }
  $('#stExit').addEventListener('click', () => {
    stationMode = null;
    clearInterval(stClockTimer);
    $('#station').classList.remove('on');
    try { localStorage.removeItem('rtg_sup_station'); } catch(e){}
    if (KAMERS[location.hash]) history.replaceState(null, '', location.pathname + location.search);
    buildTabs();
    renderAll();
  });

  function ageMin(iso){ return Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000)); }
  function ticketCard(o, st, opts){
    opts = opts || {};
    const items = (o.items||[]).filter(it => !st || stationOf(it) === st);
    const secIcon = it => (st === 'keuken' && sectieOf(it)) ? KSECTIES[sectieOf(it)][0] + ' ' : '';
    const a = ageMin(o.at);
    const tier = opts.dim ? '' : ageKlasse(a);
    const phase = (o.stations||{})[st];
    let act = '';
    if (opts.serve){
      act = '<div class="tkc-act"><button class="tkc-serve" data-stserve="'+o.ref+'">'+T('st.served','Geserveerd')+'</button></div>';
    } else if (st && !opts.dim){
      act = '<div class="tkc-act">'+
        (!phase ? '<button class="tkc-start" data-stgo="'+o.ref+'" data-phase="bezig">'+T('st.start','Start')+'</button>' : '')+
        '<button class="tkc-ready" data-stgo="'+o.ref+'" data-phase="klaar">'+T('st.ready','Klaar')+'</button></div>';
    }
    return '<div class="tkc'+tier+(opts.dim?' dim':'')+'">'+
      '<div class="tkc-top"><span class="tkc-code">'+o.pickup+(o.table?' <span class="txt-md">\uD83E\uDE91 '+o.table+'</span>':'')+'</span><span class="tkc-age">'+a+' min</span></div>'+
      '<div class="tkc-who">'+o.customerCodename+' \u00b7 '+o.ref+(o.paid?'':' \u00b7 '+T('st.unpaid','onbetaald'))+'</div>'+
      '<div class="tkc-items">'+items.map(it=>'<span class="rcp-item" data-rcp="'+it.id+'"><b>'+it.qty+'\u00d7</b>'+secIcon(it)+MTX(it.name)+'</span>').join('')+'</div>'+
      (o.allergyNote?'<div class="tkc-alg">\u26a0 '+o.allergyNote+'</div>':'')+
      /* De leeftijdscontrole hoort bij wie schenkt en wie uitserveert, niet bij
         wie kookt. Op het keukenscherm nam die regel de plek in van een
         gerechtregel zonder dat de kok er iets mee kan; bij de bar staat er
         alcohol op de bon en daar telt hij wel. */
      (o.leeftijdOk && st !== 'keuken'?'<div class="tkc-alg s-1u23sv3">\uD83D\uDD1E '+T('st.agever','Leeftijd in de app geverifieerd (paspoort)')+'</div>':'')+
      ((st==='keuken'||st==='bar')&&!opts.dim?(function(){
        const vp = vuurplan(o);
        const kanten = Object.keys(vp.plan);
        return kanten.length ? '<div class="st-badges">'+kanten.map(s2 => vpChip(s2, vp.plan[s2])).join('')+'</div>' : '';
      })():'')+
      (opts.dim?'':gastRegel(o))+
      (opts.badges?'<div class="st-badges">'+orderStations(o).map(s2=>{
        const p=(o.stations||{})[s2]||'';
        return '<span class="st-badge '+p+'">'+(s2==='bar'?'\uD83C\uDF78':'\uD83D\uDD25')+' '+s2+(p?' \u00b7 '+(p==='klaar'?T('st.b.klaar','klaar'):T('st.b.bezig','bezig')):'')+'</span>';
      }).join('')+'</div>':'')+
      act+'</div>';
  }

  // draaiboek-regels voor een werkplek: alle gepubliceerde events vanaf vandaag
  function dueOf(e, it){
    const d = new Date((e.date || '2099-01-01') + 'T00:00:00');
    d.setDate(d.getDate() - (it.daysBefore || 0));
    return d.toISOString().slice(0, 10);
  }
  function dueLabel(due, daysBefore){
    const today = new Date().toISOString().slice(0, 10);
    const morgen = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const naam = due === today ? T('rs.today','vandaag') : due === morgen ? T('rs.tomorrow','morgen') : due;
    return naam + (daysBefore ? ' \u00b7 D-' + daysBefore : '');
  }
  function runsheetFor(station){
    const today = new Date().toISOString().slice(0, 10);
    const out = [];
    for (const e of (state.events || [])){
      if (!e.published || (e.date || '') < today) continue;
      for (const it of (e.runsheet || [])){
        if (station === 'party' || it.station === station || it.station === 'alle')
          out.push({ e, it, due: dueOf(e, it) });
      }
    }
/* de looplijst per station, op tijd gesorteerd */
    out.sort((a, b) => a.due.localeCompare(b.due) || (a.it.time.localeCompare(b.it.time)));
    return out;
  }
  const RUN_ICON = { keuken:'\uD83D\uDD25', bar:'\uD83C\uDF78', bediening:'\uD83E\uDDFE', party:'\uD83C\uDF9F', alle:'\uD83D\uDCE2' };
  function runsheetStrip(station){
    const rows = runsheetFor(station);
    if (!rows.length) return '';
    const today = new Date().toISOString().slice(0, 10);
    return '<div class="st-sec">\uD83D\uDCCB '+T('rs.h','Draaiboek')+' & '+T('rs.mep','mise en place')+'</div>'+
      '<div class="tkc h-volbreed">'+rows.map(r =>
        '<div class="st-row'+(r.it.done?'" style="opacity:0.5;':'"')+'">'+
        '<span>'+
        '<span class="' + (r.due===today ? 's-fqi76x' : 's-1fnlj3p') + '">'+dueLabel(r.due, r.it.daysBefore)+'</span>'+
        '<b class="s-1nhm19k">'+r.it.time+'</b>'+
        (station==='party'?'<span class="s-1wdyim9">'+(RUN_ICON[r.it.station]||'')+'</span>':'')+
        (r.it.done?'<s>'+r.it.text+'</s>':r.it.text)+
        '<span class="sub">'+r.e.name+' \u00b7 '+r.e.date+(r.it.done&&r.it.doneBy?' \u00b7 \u2713 '+r.it.doneBy:'')+'</span></span>'+
        '<button class="obtn'+(r.it.done?' primary':'')+'" data-rundone="'+r.e.id+'" data-item="'+r.it.id+'">'+(r.it.done?'\u2713':T('rs.doit','Gedaan'))+'</button></div>'
      ).join('')+'</div>';
  }

  /* De voorraadbalk op de werkvloer: wat is laag, wat is op, en welke
     gerechten verdienen een 86 omdat een ingredient uit het recept op is.
     Gevoed door het keukenbrein (kern/keuken.js), zuinig ververst. */
  let wvInfo = null, wvAt = 0, wvBezig = false;
  function laadWerkvloer(){
    if (wvBezig || Date.now() - wvAt < 15000) return;
    wvBezig = true;
    API.call('/supplier/keuken/werkvloer').then(d => { wvInfo = d; wvAt = Date.now(); wvBezig = false; renderStation(); }).catch(() => { wvBezig = false; wvAt = Date.now(); });
  }
  function werkvloerBalk(){
    if (!wvInfo) return '';
    const chips = [];
    (wvInfo.adviezen||[]).forEach(a => chips.push('<button class="obtn warn" data-st86adv="'+a.menuItemId+'">\u26d4 86: '+esc(a.gerecht)+' ('+esc(a.ingredient)+' '+T('st.isop','is op')+')</button>'));
    (wvInfo.op||[]).forEach(a => chips.push('<span class="ad s-vjo3oh">'+esc(a.naam)+' '+T('st.op','OP')+'</span>'));
    (wvInfo.laag||[]).forEach(a => chips.push('<span class="ad">'+esc(a.naam)+' '+T('st.laag','laag')+' ('+a.aantal+' '+esc(a.eenheid)+')</span>'));
    chips.push('<button class="obtn ghost" data-stderf>\u267b '+T('st.derf','Derving melden')+'</button>');
    return '<div class="allday"><span class="ad-h">\ud83d\udce6 '+T('st.voorraad','Voorraad')+'</span>'+chips.join('')+'</div>';
  }
  function renderStation(){
    const el = $('#stBody'); if (!el || !state) return;
    $('#stBiz').textContent = S ? S.name : '';
    $('#stLabel').textContent = stationLabel(stationMode) + (stationMode === 'keuken' ? ' \u00b7 ' + T('ks.'+keukenSectie, (KSECTIES[keukenSectie]||['',''])[1]) : '');
    // Een bewerkt reiscontract en een half ingevulde bronreferentie blijven bij
    // een update staan; elke reispoort controleert opnieuw de bevoegdheid.
    const reis = el.querySelector('#zaakReisContracten'), opdrachten = el.querySelector('#zaakReisOpdrachten');
    if (stationMode === 'kantoor' && kantoorSec === 'reiscontracten' &&
      ((reis && reis._reisControle && reis.querySelector('form')) ||
       (opdrachten && opdrachten._opdrachtControle && opdrachten.querySelector('[name="bewijsRef"]')))) {
      if (reis && reis._reisControle) reis._reisControle();
      if (opdrachten && opdrachten._opdrachtControle) opdrachten._opdrachtControle();
      return;
    }
    const live = (state.orders||[]).filter(o => !['geserveerd','geweigerd','terugbetaald'].includes(o.status));
    let html = '';
    if (stationMode === 'keuken' || stationMode === 'bar'){ laadWerkvloer(); html += werkvloerBalk(); }
/* de bedieningspas: wat kan er nu gelopen worden, en waarheen */
    if (stationMode === 'bediening'){
      /* De bedieningspas: wat kan er NU gelopen worden en waarheen. Spoed en
         het langst wachtende eerst; de bestemming (tafel of ophaalcode) staat
         groot; de tafelklok bundelt complete tafels in een loop. */
      const serve = live.filter(o => o.status === 'klaar')
        .sort((a,b) => ((b.spoed?1:0)-(a.spoed?1:0)) || (new Date(a.pasAt||a.at) - new Date(b.pasAt||b.at)));
      const making = live.filter(o => o.status !== 'klaar').sort(spoedEerst);
      // wie is er echt ingeklokt: de pas weet op wie hij kan rekenen
      const binnen = (state.klok && state.klok.binnen) || [];
      html += '<div class="allday"><span class="ad-h">\uD83D\uDC65 '+T('bp.binnen','Ingeklokt')+'</span>'+
        (binnen.length ? '<span class="ad">'+binnen.join(', ')+'</span>' : '<span class="ad">'+T('bp.niemand','Niemand ingeklokt')+'</span>')+'</div>';
      const tafelsKlaar = {};
      serve.forEach(o => { if (o.table) (tafelsKlaar[o.table] = tafelsKlaar[o.table] || []).push(o); });
      const loop = Object.keys(tafelsKlaar).filter(t => !making.some(o => (o.table||'') === t));
      if (loop.length)
        html += '<div class="allday" role="status"><span class="ad-h">\uD83E\uDE91 '+T('pas.compleet','Tafel compleet')+'</span>'+
          loop.map(t => '<span class="ad"><b>'+t+'</b>'+tafelsKlaar[t].map(o=>o.pickup).join(', ')+' \u00b7 '+T('bp.eenloop','pak alles in een loop')+'</span>').join('')+'</div>';
      html += '<div class="st-sec">'+T('bp.h','Bedieningspas, klaar om te lopen')+' ('+serve.length+')</div>';
      html += serve.length ? serve.map(o => {
        const pa = ageMin(o.pasAt || o.at);
        return '<div class="tkc'+pasKlasse(pa)+'">'+
          '<div class="tkc-top"><span class="tkc-code">'+(o.table?'\uD83E\uDE91 '+o.table:'\uD83D\uDCE6 '+o.pickup)+'</span><span class="tkc-age">'+pa+' '+T('pas.op','min op de pas')+'</span></div>'+
          '<div class="tkc-who">'+(o.table?T('bp.naar','breng naar de tafel'):T('bp.ophaal','ophaalbestelling, code ')+o.pickup)+' \u00b7 '+o.customerCodename+(o.spoed?' \u00b7 \u26A1 '+T('spoed.chip','Spoed'):'')+'</div>'+
          '<div class="tkc-items">'+(o.items||[]).map(it=>'<span><b>'+it.qty+'\u00D7</b>'+MTX(it.name)+'</span>').join('')+'</div>'+
          gastRegel(o)+
          (o.allergyNote?'<div class="tkc-alg">\u26A0 '+MTX(o.allergyNote)+'</div>':'')+
          '<div class="tkc-act"><button class="tkc-serve" data-stserve="'+o.ref+'">'+T('st.served','Geserveerd')+'</button></div></div>';
      }).join('') : '<div class="st-empty">'+T('st.noserve','Niets klaar om uit te serveren. Zodra keuken en bar klaar zijn, verschijnt de bestelling hier.')+'</div>';
      // de spoedbon: een enkel gerecht komt als gewone bon op de lijn en telt
      // gewoon mee in de maak-nu- en all-day-tellingen; geen bel, geen flits
      html += '<div class="tkc st-hulp h-volbreed"><h3>\u26A1 '+T('spoed.h','Spoedbon')+'</h3>'+
        '<div class="tkc-who">'+T('spoed.deck','Gerecht gevallen of vergeten? Zet het als gewone bon op de lijn; de keuken ziet gewoon een bon erbij.')+'</div>'+
        '<div class="row-gap"><select class="st-in h-flex2" id="spGerecht">'+
          (state.menu||[]).map(m=>'<option value="'+m.id+'">'+m.name+'</option>').join('')+'</select>'+
        '<input class="st-in s-mbp5mo" id="spAantal" type="number" inputmode="numeric" min="1" value="1">'+
        '<select class="st-in h-flex1" id="spTafel"><option value="">'+T('spoed.geentafel','geen tafel')+'</option>'+
          (state.tables||[]).map(t=>'<option value="'+t.name+'">'+t.name+'</option>').join('')+'</select></div>'+
        '<div class="tkc-act"><button class="tkc-ready" id="spGo">\u26A1 '+T('spoed.go','Zet op de lijn')+'</button></div></div>';
      html += overschotBlok();
      html += '<div class="st-sec">'+T('st.making','In de maak')+' ('+making.length+')</div>';
      html += making.length ? making.map(o => {
        const vp = vuurplan(o);
        return '<div class="tkc">'+
          '<div class="tkc-top"><span class="tkc-code">'+o.pickup+(o.table?' <span class="txt-md">\uD83E\uDE91 '+o.table+'</span>':'')+'</span><span class="tkc-age">'+ageMin(o.at)+' min</span></div>'+
          (o.intern?'<div class="tkc-who">\u26A1 '+T('spoed.van','Spoedbon van ')+(o.spoed&&o.spoed.door?o.spoed.door:'')+'</div>':'')+
          '<div class="tkc-items">'+(o.items||[]).map(it=>'<span>'+spoedMerk(o,it)+'<b>'+it.qty+'\u00D7</b>'+MTX(it.name)+'</span>').join('')+'</div>'+
          '<div class="st-badges">'+Object.entries(vp.plan).map(([k,p])=>vpChip(k,p)).join('')+'</div>'+
          gastRegel(o)+
          '<div class="tkc-act"><button class="tkc-start" data-settbl="'+o.ref+'" data-cur="'+(o.table||'')+'">\uD83E\uDE91 '+(o.table?o.table+' \u00b7 '+T('st.tblwissel','wijzig'):T('st.tblset','Tafel kiezen'))+'</button>'+
          (o.intern?'<button class="obtn" data-spoedaf="'+o.ref+'" style="margin-left:0.5rem;">'+T('spoed.af','Intrekken')+'</button>':'')+'</div></div>';
      }).join('') : '<div class="st-empty">'+T('st.nomaking','Geen lopende bestellingen.')+'</div>';
      html += runsheetStrip('bediening');
      const tables = state.tables || [];
      if (tables.length){
        html += '<div class="st-sec">'+T('st.tables','Tafels, tik om te wisselen')+'</div><div class="st-tblgrid">'+
          tables.map(t=>'<button class="tbl tbl-'+t.status+'" data-sttbl="'+t.id+'" data-cur="'+t.status+'"><b>'+t.name+'</b><span>'+t.seats+' '+T('tbl.pers','pers.')+'</span><i>'+tTbl(t.status)+'</i></button>').join('')+'</div>'+
          '<button class="obtn h-mt50" data-tblqr>'+T('st.tblqr','Print tafel-QR’s (scan en bestel)')+'</button>'+
          '<button class="obtn h-mt50" data-tafelticket>'+T('st.tafelticket','Tafel op één ticket (samenvoegen + afrekenen)')+'</button>';
      }
      html += '<div class="st-sec">'+T('st.more','Meer')+'</div>'+
        '<button class="obtn" data-aanwezig style="width:100%;margin-bottom:0.5rem;">\u{1F465} '+T('st.aanwezig','Aanwezigheid (binnen + man/vrouw)')+'</button>'+
        '<button class="obtn" data-idcheck style="width:100%;margin-bottom:0.5rem;">\u{1F6E1}\uFE0F '+T('st.idcheck','ID / leeftijd controleren (Zegel scannen)')+'</button>'+
        '<a class="tkc s-atntux" href="/apps/personeel.html"><b class="s-2uh62t">\uD83D\uDCF1 '+T('st.pda','Open de volledige PDA')+'</b><span class="s-3w5r68">'+T('st.pda.s','Rooster, taken, teamchat, videobellen en SOS.')+'</span></a>';
    } else if (stationMode === 'events'){
      const evs = state.events || [];
      html += runsheetStrip('party');
      html += evs.length ? evs.map(e => {
        const taken = (e.guests||[]).reduce((n,g)=>n+g.qty,0);
        const inb = (e.guests||[]).filter(g=>g.checkedIn).reduce((n,g)=>n+g.qty,0);
        return '<div class="tkc'+(e.published?'':' dim')+'">'+
          '<div class="tkc-top"><span class="s-ilwx04">'+e.name+(e.published?'':' \u00b7 '+T('ev.concept','concept'))+'</span><span class="tkc-age">'+e.date+(e.time?' \u00b7 '+e.time:'')+'</span></div>'+
          (e.desc?'<div class="tkc-who">'+e.desc+'</div>':'')+
          '<div class="tkc-who">'+taken+' / '+e.capacity+' '+T('ev.signedup','aangemeld')+' \u00b7 '+inb+' '+T('ev.inside','binnen')+(e.price?' \u00b7 '+eur(e.price)+' p.p.':'')+'</div>'+
          '<div class="ev-bar"><i style="width:'+Math.min(100, Math.round(taken/e.capacity*100))+'%;"></i></div>'+
          ((e.guests||[]).length ? '<div class="s-pgepwb">'+e.guests.map(g =>
            '<div class="st-row"><span>'+g.codename+' \u00b7 '+g.qty+' '+T('ev.pers','pers.')+'</span>'+
            '<button class="obtn'+(g.checkedIn?' primary':'')+'" data-evcheck="'+e.id+'" data-key="'+g.key+'">'+(g.checkedIn?'\u2713 '+T('ev.in','binnen'):T('ev.checkin','Check in'))+'</button></div>'
          ).join('')+'</div>' : '<div class="tkc-who">'+T('ev.noguests','Nog geen aanmeldingen.')+'</div>')+
        '</div>';
      }).join('') : '<div class="st-empty">'+T('ev.none','Nog geen events. De manager maakt ze aan in het Kantoor; leden melden zich aan via de leden-app.')+'</div>';
    } else if (stationMode === 'kantoor'){
      html += renderKantoor();
    } else if (stationMode === 'chauffeur'){
      // de chauffeurspost: mijn actieve rit groot in beeld, open ritten om te
      // pakken, en de verdiensten van vandaag
      const mij = actor().staffId;
      const ritten = state.rides || [];
      const actief = ritten.filter(r => !RIT_KLAAR(r.status) && r.driver && r.driver.staffId === mij);
      const straks = r => r.plannedFor && (new Date(r.plannedFor) - Date.now()) > 45 * 60000;
      const alleOpen = ritten.filter(r => r.status === 'aangevraagd' && !r.driver);
      const open = alleOpen.filter(r => !straks(r));
      const gepland = alleOpen.filter(straks);
      const vandaag = new Date().toISOString().slice(0, 10);
      const klaarVandaag = ritten.filter(r => (r.status === 'afgerond' || r.status === 'gearriveerd') && r.driver && r.driver.staffId === mij && String(r.finishedAt || r.at).slice(0, 10) === vandaag);
      const omzet = klaarVandaag.reduce((s2, r) => s2 + (r.quote || 0), 0);
      html += '<div class="st-sec">'+T('ch.mijn','Mijn rit')+' ('+actief.length+')</div>';
      html += actief.length ? actief.map(r => {
        const nxt = NEXT_RIDE[r.status];
        return '<div class="tkc h-volbreed">'+
          '<div class="tkc-top"><span class="tkc-code s-prn3gf">'+r.customerCodename+'</span><span class="tkc-age">'+tStatus(r.status)+'</span></div>'+
          '<div class="tkc-who s-2uh62t">'+(r.from||'')+' → '+(r.to||T('sup.opendest','open bestemming'))+'</div>'+
/* de rittenkaart van een chauffeur */
          '<div class="tkc-who">'+ritRegel(r)+(r.vehicle?' ·  '+r.vehicle.name+' ('+(r.vehicle.plate||'')+')':'')+'</div>'+
          (r.note?'<div class="tkc-alg">'+r.note+'</div>':'')+
          (r.pickupEtaMin!=null && r.status==='onderweg' ? '<div class="tkc-who">~'+r.pickupEtaMin+' min '+T('ch.naargast','naar de gast')+'</div>':'')+
          (r.dropEtaMin!=null && r.status==='aan-boord' ? '<div class="tkc-who">~'+r.dropEtaMin+' min '+T('ch.naarbestemming','naar de bestemming')+'</div>':'')+
          (nxt?'<div class="tkc-act"><button class="tkc-ready" data-chgo="'+r.ref+'" data-st="'+nxt+'">'+T(RIDE_NEXT_LABEL[nxt], RIDE_NEXT_NL[nxt])+'</button></div>':'')+
        '</div>';
      }).join('') : '<div class="st-empty">'+T('ch.geenrit','Geen actieve rit. Neem hieronder een open rit aan.')+'</div>';
      html += '<div class="st-sec">'+T('ch.open','Open ritten')+' ('+open.length+')</div>';
      html += open.length ? open.map(r =>
        '<div class="tkc">'+
          '<div class="tkc-top"><span class="tkc-code">'+r.customerCodename+'</span><span class="tkc-age">'+timeAgo(r.at)+'</span></div>'+
          '<div class="tkc-who">'+(r.from||'')+' → '+(r.to||T('sup.opendest','open bestemming'))+'</div>'+
          '<div class="tkc-who">'+ritRegel(r)+' · '+r.when+'</div>'+
          '<div class="tkc-act"><button class="tkc-start" data-chneem="'+r.ref+'">'+T('ch.neem','Neem deze rit')+'</button></div>'+
        '</div>'
      ).join('') : '<div class="st-empty">'+T('ch.geenopen','Geen open aanvragen. Nieuwe ritten verschijnen hier vanzelf.')+'</div>';
      if (gepland.length){
        html += '<div class="st-sec">'+T('ch.gepland','Gepland')+' ('+gepland.length+')</div>';
        html += gepland.map(r =>
          '<div class="tkc dim">'+
            '<div class="tkc-top"><span class="tkc-code">'+r.customerCodename+'</span><span class="tkc-age"></span></div>'+
            '<div class="tkc-who">'+(r.from||'')+' → '+(r.to||T('sup.opendest','open bestemming'))+'</div>'+
            '<div class="tkc-who">'+ritRegel(r)+' · <b>'+r.when+'</b></div>'+
            '<div class="tkc-act"><button class="tkc-start" data-chneem="'+r.ref+'">'+T('ch.neem','Neem deze rit')+'</button></div>'+
          '</div>'
        ).join('');
      }
      html += '<div class="st-sec">'+T('ch.vandaag','Vandaag')+'</div>'+
        '<div class="tkc"><div class="tkc-top"><span class="s-12h62uq">'+klaarVandaag.length+' '+T('ch.ritten','rit(ten) afgerond')+'</span>'+
        '<span class="tkc-code">'+eur(omzet)+'</span></div><div class="tkc-who">'+T('ch.netto','Wat RTG inhoudt, staat bij Boekhouding in uw verkoopafspraak. Bij RTG Pay gaat ook het tarief van de betaaldienst eraf.')+'</div></div>';
    } else if (stationMode === 'agenda'){
      // de agenda van de zelfstandige professional: aanvragen bevestigen,
      // leveren en afronden, met de verdiensten van vandaag eronder
      const bs = state.boekingen || [];
      const openB = bs.filter(b => b.status === 'aangevraagd');
      const komend = bs.filter(b => b.status === 'bevestigd');
      const vandaagB = new Date().toISOString().slice(0, 10);
      const klaarB = bs.filter(b => b.status === 'afgerond' && String(b.finishedAt || b.at).slice(0, 10) === vandaagB);
      const omzetB = klaarB.reduce((x, b) => x + (b.price || 0), 0);
      const kaartB = (b, acties) => '<div class="tkc h-volbreed">'+
        '<div class="tkc-top"><span class="tkc-code s-prmggw">'+b.customerCodename+'</span><span class="tkc-age">'+(b.wanneer || timeAgo(b.at))+'</span></div>'+
        '<div class="tkc-who s-2uh62t">'+(b.service.soort==='product'?'':'')+b.service.name+(b.service.duurMin?' · '+b.service.duurMin+' min':'')+' · <b class="s-12itpbj">'+eur(b.price)+'</b></div>'+
        (b.note?'<div class="tkc-alg">'+b.note+'</div>':'')+
        (b.zorg?'<div class="tkc-alg s-14oeqwv">'+T('sup.zorgp','Zorgprofiel gast:')+' '+[((b.zorg.allergenen||[]).length?T('zorg.allergie','Allergie')+': '+b.zorg.allergenen.join(', '):''), b.zorg.dieet, b.zorg.medisch].filter(Boolean).join(' · ')+'</div>':'')+
        (acties?'<div class="tkc-act">'+acties+'</div>':'')+
      '</div>';
      html += '<div class="st-sec">'+T('ag.open','Nieuwe aanvragen')+' ('+openB.length+')</div>';
      html += openB.length ? openB.map(b => kaartB(b,
        '<button class="tkc-start" data-bkgo="'+b.ref+'" data-st="bevestigd">'+T('ag.bevestig','Bevestig')+'</button>'+
        '<button class="obtn warn" data-bkgo="'+b.ref+'" data-st="geweigerd" style="margin-left:0.5rem;">'+T('ag.weiger','Weiger')+'</button>')).join('')
        : '<div class="st-empty">'+T('ag.geenopen','Geen nieuwe aanvragen. Leden boeken uw diensten en producten via de RTG-app; betaald is definitief.')+'</div>';
      html += '<div class="st-sec">'+T('ag.komend','Bevestigd')+' ('+komend.length+')</div>';
      html += komend.length ? komend.map(b => kaartB(b,
        '<button class="tkc-ready" data-bkgo="'+b.ref+'" data-st="afgerond">'+T('ag.rondaf','Rond af')+'</button>')).join('')
        : '<div class="st-empty">'+T('ag.geenkomend','Nog niets bevestigd.')+'</div>';
      html += '<div class="st-sec">'+T('ch.vandaag','Vandaag')+'</div>'+
        '<div class="tkc"><div class="tkc-top"><span class="s-12h62uq">'+klaarB.length+' '+T('ag.klaar','afspraak/afspraken afgerond')+'</span>'+
        '<span class="tkc-code">'+eur(omzetB)+'</span></div><div class="tkc-who">'+T('ch.netto','Wat RTG inhoudt, staat bij Boekhouding in uw verkoopafspraak. Bij RTG Pay gaat ook het tarief van de betaaldienst eraf.')+'</div></div>';
    } else {
      const st = stationMode;
      if (st === 'keuken'){
        // kies de kant: chef ziet alles, elke sectie alleen het eigen werk, de pas verzamelt
        html += '<div class="st-chips">'+Object.keys(KSECTIES).map(k =>
          '<button data-ksel="'+k+'"'+(keukenSectie===k?' class="on"':'')+'>'+KSECTIES[k][0]+' '+T('ks.'+k, KSECTIES[k][1])+'</button>').join('')+'</div>';
        html += '<div id="coachBox" style="grid-column:1/-1;display:none;"></div>';
        if (keukenSectie !== 'chef' && keukenSectie !== 'pas'){
          const sec = keukenSectie;
          const mijn = live.filter(o => sectiesVanOrder(o).includes(sec));
          const actief = mijn.filter(o => (o.secties||{})[sec] !== 'klaar').sort(spoedEerst);
          const klaarHier = mijn.filter(o => (o.secties||{})[sec] === 'klaar');
          const kaart = (o, dim) => {
            const items = (o.items||[]).filter(it => sectieOf(it) === sec);
            const a = ageMin(o.at);
            const tier = dim ? '' : ageKlasse(a);
            const fase = (o.secties||{})[sec];
            const advies = dim ? null : vuurplan(o).plan[sec];
            return '<div class="tkc'+tier+(dim?' dim':'')+'">'+
              '<div class="tkc-top"><span class="tkc-code">'+o.pickup+(o.table?' <span class="txt-md">\uD83E\uDE91 '+o.table+'</span>':'')+'</span><span class="tkc-age">'+a+' min</span></div>'+
              '<div class="tkc-who">'+o.customerCodename+' \u00b7 '+o.ref+'</div>'+
              '<div class="tkc-items">'+items.map(it=>'<span class="rcp-item" data-rcp="'+it.id+'"><b>'+it.qty+'\u00d7</b>'+it.name+'</span>').join('')+'</div>'+
              (o.allergyNote?'<div class="tkc-alg">\u26a0 '+o.allergyNote+'</div>':'')+
              (advies?'<div class="st-badges">'+vpChip(sec, advies)+'</div>':'')+
              (dim?'':'<div class="tkc-act">'+(!fase?'<button class="tkc-start" data-secgo="'+o.ref+'" data-phase="bezig">'+T('st.start','Start')+'</button>':'')+
                '<button class="tkc-ready" data-secgo="'+o.ref+'" data-phase="klaar">'+T('st.ready','Klaar')+'</button></div>')+
            '</div>';
          };
          html += stStats(actief) + allDay(actief, sec) + overschotChips();
          // de bezetting: wie staat er op deze kant; het scherm rekent per kok
          const koks = ((state.lijn||{})[sec]) || [];
          const ikSta = koks.some(k => k.id === actor().staffId);
          const perKok = koks.length ? Math.ceil(actief.length / koks.length) : actief.length;
          html += '<div class="allday"><span class="ad-h">'+T('lijn.h','Bezetting')+'</span>'+
            (koks.length ? '<span class="ad">'+koks.map(k=>k.name.split(' ')[0]).join(', ')+' · <b>'+perKok+'</b> '+T('lijn.perkok','bon(nen) p.p.')+'</span>' : '<span class="ad">'+T('lijn.leeg','Niemand aangemeld')+'</span>')+
            '<button class="obtn'+(ikSta?' primary':'')+'" data-lijnaan="'+sec+'">'+(ikSta?'✓ '+T('lijn.af','Aangemeld, tik om af te melden'):T('lijn.aan','Meld je aan op deze kant'))+'</button></div>';
          // maak nu: wat deze kant NU in een keer maakt, gebundeld over de bonnen
          const nuPer = {};
          actief.forEach(o => {
            const p = vuurplan(o).plan[sec];
            if (!p || (p.doe !== 'nu' && p.doe !== 'bezig')) return;
            (o.items||[]).forEach(it => { if (sectieOf(it) === sec){ const r = nuPer[it.name] = nuPer[it.name] || { n:0, bonnen:[] }; r.n += it.qty; r.bonnen.push(o.pickup); } });
          });
          minOverschot(nuPer);
          const nuRows = Object.entries(nuPer).sort((a,b)=>b[1].n-a[1].n);
          if (nuRows.length)
            html += '<div class="tkc s-b2bdil"><h3>'+T('lijn.maaknu','Maak nu, in een keer')+'</h3>'+
              nuRows.map(([naam,r])=>'<div class="st-row"><span><b class="s-12itpbj">'+r.n+'×</b> '+naam+'<span class="sub">'+T('lijn.bonnen','bonnen ')+[...new Set(r.bonnen)].join(', ')+'</span></span></div>').join('')+'</div>';
          // tussendoor: slim gebruik van de wachttijd (voorbereiden, MEP, de lijn)
          const straks = {};
          actief.forEach(o => {
            const p = vuurplan(o).plan[sec];
            if (!p || p.doe !== 'wacht') return;
            (o.items||[]).forEach(it => { if (sectieOf(it) === sec){ const r = straks[it.name] = straks[it.name] || { n:0, min:p.min }; r.n += it.qty; r.min = Math.min(r.min, p.min); } });
/* de straks-taken en de mise-en-place van vandaag */
          });
          const straksRows = Object.entries(straks).sort((a,b)=>a[1].min-b[1].min).slice(0,6);
          const dmsK = (state.dailyMeps||{})[new Date().toISOString().slice(0,10)];
          const mepOpen = dmsK ? (dmsK.tasks||[]).filter(x=>!x.done).slice(0,3) : [];
          if (straksRows.length || mepOpen.length || !actief.length)
            html += '<div class="tkc h-volbreed"><h3>'+T('lijn.tussendoor','Tussendoor')+'</h3>'+
              straksRows.map(([naam,r])=>'<div class="st-row"><span>'+T('lijn.zetklaar','Zet vast klaar: ')+'<b>'+r.n+'×</b> '+naam+'<span class="sub">'+T('lijn.startover','start over ~')+r.min+' min</span></span></div>').join('')+
              mepOpen.map(x=>'<div class="st-row"><span><b class="s-1nhlea1">'+x.time+'</b>'+x.task+'<span class="sub">'+T('lijn.mep','mise en place van vandaag')+'</span></span></div>').join('')+
              (!straksRows.length && !mepOpen.length ? '<div class="tkc-who">'+T('lijn.hygiene','Rustig moment: werkbank afnemen, koeling en parstock checken, garnituur bijvullen.')+'</div>' : '')+
            '</div>';
          html += actief.length ? actief.map(o=>kaart(o,false)).join('') : '<div class="st-empty">'+T('ks.calm','Niets voor deze kant. Nieuwe bestellingen met werk voor ')+T('ks.'+sec, KSECTIES[sec][1]).toLowerCase()+T('ks.calm2',' verschijnen hier vanzelf.')+'</div>';
          if (klaarHier.length){
            html += '<div class="st-sec">'+T('ks.done','Klaargemeld door deze kant')+'</div>';
            html += klaarHier.map(o=>kaart(o,true)).join('');
          }
          el.innerHTML = html;
          bindStation(el);
          return;
        }
        if (keukenSectie === 'pas'){
          const keukenOrders = live.filter(o => sectiesVanOrder(o).length);
          const bezig = keukenOrders.filter(o => (o.stations||{}).keuken !== 'klaar').sort(spoedEerst);
          const opDePas = keukenOrders.filter(o => (o.stations||{}).keuken === 'klaar')
            .sort((a,b) => new Date(a.pasAt||a.at) - new Date(b.pasAt||b.at));
          const badge = o => '<div class="st-badges">'+Object.entries(vuurplan(o).plan).map(([s2,p]) => vpChip(s2, p)).join('')+'</div>';
          // de tafelklok van de pas: staat alles van een tafel op de pas, dan
          // kan de hele tafel in een keer uit
          const tafels = {};
          opDePas.forEach(o => { if (o.table) (tafels[o.table] = tafels[o.table] || []).push(o); });
          const compleet = Object.keys(tafels).filter(t => !bezig.some(o => (o.table||'') === t));
          if (compleet.length)
            html += '<div class="allday" role="status"><span class="ad-h">\uD83E\uDE91 '+T('pas.compleet','Tafel compleet')+'</span>'+
              compleet.map(t => '<span class="ad"><b>'+t+'</b>'+tafels[t].map(o=>o.pickup).join(', ')+' \u00b7 '+T('pas.samen','stuur samen uit')+'</span>').join('')+'</div>';
          html += overschotBlok();
          html += '<div class="st-sec">'+T('ks.pas.klaar','Op de pas, samenstellen en doorgeven')+' ('+opDePas.length+')</div>';
          html += opDePas.length ? opDePas.map(o => {
            const pa = ageMin(o.pasAt || o.at);
            return '<div class="tkc'+pasKlasse(pa)+'"><div class="tkc-top"><span class="tkc-code">'+o.pickup+(o.table?' <span class="txt-md">\uD83E\uDE91 '+o.table+'</span>':'')+'</span><span class="tkc-age">'+pa+' '+T('pas.op','min op de pas')+'</span></div>'+
            '<div class="tkc-who">'+o.customerCodename+' \u00b7 '+(o.status==='klaar'?T('ks.pas.wacht','wacht op bediening'):T('ks.pas.bar','wacht nog op de bar'))+'</div>'+
            '<div class="tkc-items">'+(o.items||[]).filter(it=>sectieOf(it)).map(it=>'<span><b>'+it.qty+'\u00d7</b>'+KSECTIES[sectieOf(it)][0]+' '+it.name+'</span>').join('')+'</div>'+
            gastRegel(o)+
            (o.allergyNote?'<div class="tkc-alg">\u26a0 '+o.allergyNote+'</div>':'')+'</div>';
          }).join('') : '<div class="st-empty">'+T('ks.pas.leeg','Nog niets op de pas. Zodra alle kanten klaar zijn, komt de bestelling hier binnen.')+'</div>';
          html += '<div class="st-sec">'+T('ks.pas.bezig','In de maak, per kant')+' ('+bezig.length+')</div>';
          html += bezig.map(o =>
            '<div class="tkc"><div class="tkc-top"><span class="tkc-code">'+o.pickup+(o.table?' <span class="txt-md">\uD83E\uDE91 '+o.table+'</span>':'')+'</span><span class="tkc-age">'+ageMin(o.at)+' min</span></div>'+
            badge(o)+
            gastRegel(o)+
            (o.allergyNote?'<div class="tkc-alg">\u26a0 '+o.allergyNote+'</div>':'')+'</div>'
          ).join('');
          el.innerHTML = html;
          bindStation(el);
          return;
        }
      }
      const mine = live.filter(o => (o.items||[]).some(it => stationOf(it) === st));
      const act = mine.filter(o => (o.stations||{})[st] !== 'klaar').sort(spoedEerst);
      const done = mine.filter(o => (o.stations||{})[st] === 'klaar');
      if (st === 'keuken' || st === 'bar') html += stStats(act);
      if (st === 'keuken') html += allDay(act);
      if (st === 'bar') html += allDay(act, 'bar') + overschotChips() + overschotBlok();
      html += act.length ? act.map(o => ticketCard(o, st, {})).join('') : '<div class="st-empty">'+T('st.calm','Rustig. Nieuwe bestellingen verschijnen hier vanzelf, met geluid van de bel in de app.')+'</div>';
      if (done.length){
        html += '<div class="st-sec">'+T('st.done','Klaargemeld, wacht op uitserveren')+'</div>';
        html += done.map(o => ticketCard(o, st, { dim:true })).join('');
      }
      if (st === 'keuken'){
        const vandaagStr = new Date().toISOString().slice(0, 10);
        const morgenStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
        const dms = state.dailyMeps || {};
        html += '<div class="st-sec">\uD83D\uDCC5 '+T('dm.h','Dagelijkse mise en place (\u00e0 la carte)')+'</div>';
        const dmCard = (plan, label) => {
          const open = plan.tasks.filter(x=>!x.done).length;
          return '<div class="tkc h-volbreed">'+
            '<div class="tkc-top"><span class="s-12h62uq">'+label+' \u00b7 \u00b1'+plan.covers+' couverts</span><span class="tkc-age">'+plan.factorLabel+' \u00b7 '+T('dm.by','voorspeld door')+' '+plan.by+'</span></div>'+
            '<div class="s-1fa4ugf">'+plan.portions.map(p=>'<span class="st-badge">'+p.name+' \u00b7 <b class="s-12itpbj">'+p.n+'\u00d7</b></span>').join('')+'</div>'+
            plan.tasks.map(x=>'<div class="st-row'+(x.done?'" style="opacity:0.5;':'"')+'"><span><b class="s-1nhm19k">'+x.time+'</b>'+(x.done?'<s>'+x.task+'</s>':x.task)+(x.done&&x.doneBy?'<span class="sub">\u2713 '+x.doneBy+'</span>':'')+'</span>'+
              '<button class="obtn'+(x.done?' primary':'')+'" data-dmdone="'+plan.date+'" data-item="'+x.id+'">'+(x.done?'\u2713':T('rs.doit','Gedaan'))+'</button></div>').join('')+
            (open?'':'<div class="tkc-who">\u2705 '+T('dm.alldone','Alles afgevinkt, de lijn staat.')+'</div>')+
          '</div>';
        };
        if (dms[vandaagStr]) html += dmCard(dms[vandaagStr], T('rs.today','vandaag').toUpperCase());
        if (dms[morgenStr]) html += dmCard(dms[morgenStr], T('rs.tomorrow','morgen').toUpperCase());
        html += '<div class="tkc"><div class="tkc-who">'+T('dm.deck','De voorspelling rekent met de verkoop van de afgelopen drie weken, de tafelcapaciteit en de weekdag.')+'</div>'+
          '<div class="tkc-act"><button class="tkc-start" data-dmgen="vandaag">\u2728 '+(dms[vandaagStr]?T('dm.redo','Opnieuw voor vandaag'):T('dm.today','Voorspel vandaag'))+'</button>'+
          '<button class="tkc-start" data-dmgen="morgen">\u2728 '+(dms[morgenStr]?T('dm.redo2','Opnieuw voor morgen'):T('dm.tomorrow','Voorspel morgen'))+'</button></div></div>';
        const evs2 = (state.events||[]).filter(e => e.published && (e.date||'') >= vandaagStr && (e.catering && e.catering.mode !== 'geen' || (e.allergies||[]).length));
        if (evs2.length){
          html += '<div class="st-sec">\uD83D\uDC68\u200D\uD83C\uDF73 '+T('ek.h','Event-keuken')+'</div>';
          html += evs2.map(e => {
            const dishes = e.catering.mode === 'menu'
              ? e.catering.itemIds.map(id => (state.menu||[]).find(m => m.id === id)).filter(Boolean)
              : (state.menu||[]).filter(m => m.station !== 'bar');
            const covers = Math.max((e.guests||[]).reduce((n,g)=>n+g.qty,0), Math.ceil(e.capacity*0.6));
            const herkomstLabel = alternatief => {
              const h = alternatief && alternatief.herkomst;
              if (h && (h.modus === 'regels' || h.ai === false)) return T('ek.alt.rules','Regelkaart · chefcontrole vereist');
              if (h && (h.modus === 'model' || h.ai === true)) return T('ek.alt.model','Modelvoorstel · chefcontrole vereist');
              return T('ek.alt.unknown','Herkomst onbekend · chefcontrole vereist');
            };
            return '<div class="tkc">'+
              '<div class="tkc-top"><span class="s-12h62uq">'+e.name+'</span><span class="tkc-age">'+e.date+'</span></div>'+
              '<div class="tkc-who">'+(e.catering.mode==='menu'?T('ek.menu','Vast menu')+' \u00b7 '+dishes.length+' '+T('ek.courses','gangen'):e.catering.mode==='alacarte'?'\u00c0 la carte':'')+' \u00b7 \u00b1'+covers+' couverts</div>'+
              (e.catering.mode==='menu' && dishes.length ? '<div class="tkc-items s-2tvgiv">'+dishes.map(d=>'<span>\u2022 '+d.name+'</span>').join('')+'</div>' : '')+
              ((e.allergies||[]).length ? (e.allergies||[]).map(a =>
                '<div class="tkc-alg">\u26a0 '+a.allergen+' ('+a.count+'\u00d7)'+
                (a.alternative?'<br>\u2192 <b>'+a.alternative.name+'</b>'+(a.alternative.desc?': '+a.alternative.desc:'')+'<span class="sub"> · '+herkomstLabel(a.alternative)+'</span>':'<br>'+T('ek.noalt','Nog geen vervangend gerecht, vraag het Kantoor of tik hieronder.'))+'</div>').join('') : '')+
              '<div class="tkc-act"><button class="tkc-ready" data-kmep="'+e.id+'">\u2728 '+T('ek.mep','Organiseer de mise en place')+'</button></div>'+
            '</div>';
          }).join('');
        }
      }
      html += runsheetStrip(st);
    }
/* de keukenhulp: live advies van het model of de regelcoach */
    // De PR-kamer (leverancier-pr.js) gaat mee als haar kamer opnieuw wordt opgebouwd: wat iemand
    // daar typt is nog niet verstuurd, en de cursor blijft waar hij stond.
    const pr = el.querySelector('#prPlusWortel'), hier = document.activeElement;
    el.innerHTML = html;
    const plek = pr && el.querySelector('#prPlusWortel');
    if (plek){ plek.replaceWith(pr); if (pr.contains(hier)) hier.focus({ preventScroll: true }); }
    bindStation(el);
  }

  // de keukenhulp: haalt live advies op (Claude of de regel-coach) en toont het
  let coachSeq = 0;
  async function loadCoach(el){
    const box = el.querySelector('#coachBox'); if (!box) return;
    const mijn = ++coachSeq;
    try {
      const d = await API.call('/supplier/kitchen/coach', {});
      if (mijn !== coachSeq) return; // er is al een nieuwere render
      if (!d.lines || !d.lines.length){ box.style.display = 'none'; return; }
      box.style.display = 'block';
      box.innerHTML = '<div class="tkc s-9zkwi0">'+
        '<h3>\uD83E\uDD16 '+T('kc.h','Keukenhulp')+(d.ai?' \u00b7 Claude':'')+'</h3>'+
        d.lines.map(l=>'<div class="s-djfgbg">'+l+'</div>').join('')+'</div>';
    } catch(e){ box.style.display = 'none'; }
  }
  /* Het gerechtenmenu: tik op een gerecht en kies recept, bereidingswijze,
     allergenen met vervangers, een dranksuggestie of een 86-melding
     (uitverkocht; leden kunnen het per direct niet meer bestellen). */
  function sluitDish(){ const d = document.getElementById('dishSheet'); if (d) d.remove(); }
  function dishSheet(itemId){
    sluitDish();
    const m = (state.menu||[]).find(x => x.id === itemId); if (!m) return;
    const host = $('#station') || document.body;
    const wrap = document.createElement('div');
    wrap.id = 'dishSheet';
    const alg = (m.allergens||[]).length
      ? m.allergens.map(a => '<span class="ds-alg">'+a+'</span>').join('')
      : '<span class="ds-alg ok">'+T('ds.noalg','geen allergenen geregistreerd')+'</span>';
    const icoon = KSECTIES[m.sectie||'warm'] && m.station !== 'bar' ? KSECTIES[m.sectie||'warm'][0]+' ' : (m.station==='bar'?'':'');
    wrap.innerHTML = '<div class="ds-scrim"></div>'+
      '<div class="ds-card" role="dialog" aria-modal="true" aria-label="'+m.name+'">'+
        '<div class="ds-top"><div><b>'+icoon+m.name+'</b>'+
          (m.desc?'<span class="ds-desc">'+m.desc+'</span>':'')+
          '<div class="ds-algs">'+alg+'</div></div>'+
          '<button class="st-exit" data-dsluit>'+T('ds.sluit','Sluit')+'</button></div>'+
        '<div class="ds-acts">'+
          '<button data-dsk="recept">'+T('ds.recept','Recept')+'</button>'+
          '<button data-dsk="bereiding">'+T('ds.bereiding','Bereidingswijze')+'</button>'+
          '<button data-dsk="allergenen">'+T('ds.allergenen','Allergenen en vervangers')+'</button>'+
          '<button data-dsk="pairing">'+T('ds.pairing','Dranksuggestie')+'</button>'+
          '<button data-ds86'+(m.uitverkocht?' class="aan"':'')+'>'+(m.uitverkocht?T('ds.86off','86 opheffen'):T('ds.86','86, uitverkocht'))+'</button>'+
        '</div>'+
        (m.uitverkocht?'<div class="ds-86">'+T('ds.86nu','Dit gerecht staat op 86: leden kunnen het nu niet bestellen.')+'</div>':'')+
        '<div class="ds-body" id="dsBody">'+T('ds.kies','Kies hierboven wat je wilt zien.')+'</div>'+
      '</div>';
    host.appendChild(wrap);
    wrap.querySelector('.ds-scrim').addEventListener('click', sluitDish);
    wrap.querySelector('[data-dsluit]').addEventListener('click', sluitDish);
    wrap.querySelectorAll('[data-dsk]').forEach(b => b.addEventListener('click', async () => {
      const body = wrap.querySelector('#dsBody');
      wrap.querySelectorAll('[data-dsk]').forEach(x => x.classList.toggle('aan', x === b));
      body.textContent = T('ds.laden','De AI-chef schrijft...');
      try {
        const d = await API.call('/supplier/menu/kennis', { itemId, soort: b.dataset.dsk });
        body.textContent = d.tekst;
        if (b.dataset.dsk === 'recept') m.recept = d.tekst;
      } catch(e){ body.textContent = e.message; }
    }));
    wrap.querySelector('[data-ds86]').addEventListener('click', async () => {
      try {
        const d = await API.call('/supplier/menu/86', { itemId, op: !m.uitverkocht });
        m.uitverkocht = d.uitverkocht;
        toast(m.uitverkocht ? '86: '+m.name : ''+m.name+' '+T('ds.weerbeschikbaar','is weer beschikbaar'));
        dishSheet(itemId);
      } catch(e){ toast(e.message); }
    });
  }

  function bindStation(el){
    if (stationMode === 'keuken') loadCoach(el);
    // de voorraadbalk: 86 zetten op advies en derving melden vanaf de vloer
    el.querySelectorAll('[data-st86adv]').forEach(b => b.addEventListener('click', async () => {
      try {
        await API.call('/supplier/menu/86', { itemId: b.dataset.st86adv, op: true });
        toast(''+T('st.86gezet','86 gezet; leden kunnen het niet meer bestellen.'));
        wvAt = 0; laadWerkvloer(); await refresh();
      } catch(e){ toast(e.message); }
    }));
    const stDerf = el.querySelector('[data-stderf]'); if (stDerf) stDerf.addEventListener('click', async () => {
      const naam = prompt(T('st.derfwat','Welk artikel is er weg (naam van de voorraadlijst)?')); if (!naam) return;
      const art = ((wvInfo && wvInfo.artikelen) || []).find(a => a.naam.toLowerCase() === naam.trim().toLowerCase());
      if (!art){ toast(T('st.derfgeen','Dat artikel staat niet op de voorraadlijst.')); return; }
      const hv = prompt(T('vr.derfvraag','Hoeveel is er weg (breuk, derving)?')); if (!hv) return;
      const reden = prompt(T('vr.derfreden','Reden?')) || '';
      try {
        await API.call('/supplier/keuken/verspilling', { artikelId: art.id, hoeveelheid: Number(String(hv).replace(',', '.')), reden });
        toast(''+T('st.derfok','Geboekt in het voorraadlogboek.'));
        wvAt = 0; laadWerkvloer();
      } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('.rcp-item').forEach(s2 => s2.addEventListener('click', () => dishSheet(s2.dataset.rcp)));
    el.querySelectorAll('[data-settbl]').forEach(b => b.addEventListener('click', async () => {
      const t = prompt(T('st.tblq','Welke tafel? (leeg = geen tafel)'), b.dataset.cur || '');
      if (t === null) return;
      try { await API.call('/supplier/order/table', { ref: b.dataset.settbl, table: t.trim() }); await refresh(); } catch(e){ toast(e.message); }
    }));
    // het overschot: is over melden, gebruikt afboeken of afschrijven
    const ovBij = el.querySelector('#ovBij'); if (ovBij) ovBij.addEventListener('click', async () => {
      try { await API.call('/supplier/overschot', { op: 'erbij', itemId: el.querySelector('#ovGerecht').value, qty: el.querySelector('#ovAantal').value }); toast(''+T('over.toast','Gemeld; elk scherm telt het nu van de maaklijst af.')); await refresh(); } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-overgebruikt]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/overschot', { op: 'gebruikt', id: b.dataset.overgebruikt }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-overweg]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/overschot', { op: 'weg', id: b.dataset.overweg }); await refresh(); } catch(e){ toast(e.message); }
    }));
    // de spoedbon: als gewone bon op de lijn zetten, of intrekken
    const spGo = el.querySelector('#spGo'); if (spGo) spGo.addEventListener('click', async () => {
      try {
        await API.call('/supplier/order/spoed', { itemId: el.querySelector('#spGerecht').value, qty: el.querySelector('#spAantal').value, table: el.querySelector('#spTafel').value });
        toast(''+T('spoed.toast','Spoedbon staat op de lijn, als gewone bon.'));
        await refresh();
      } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-spoedaf]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/order/spoed', { ref: b.dataset.spoedaf, op: false }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-lijnaan]').forEach(b => b.addEventListener('click', async () => {
      try { const d = await API.call('/supplier/lijn', { sectie: b.dataset.lijnaan }); toast(d.aangemeld ? ''+T('lijn.aant','Aangemeld op deze kant.') : T('lijn.aftoast','Afgemeld van deze kant.')); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-ksel]').forEach(b => b.addEventListener('click', () => {
      keukenSectie = b.dataset.ksel;
      try { localStorage.setItem('rtg_sup_ksectie', keukenSectie); } catch(e){}
      renderStation();
    }));
    el.querySelectorAll('[data-secgo]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/order/sectie', { ref: b.dataset.secgo, sectie: keukenSectie, phase: b.dataset.phase }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-stgo]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/order/station', { ref: b.dataset.stgo, station: stationMode, phase: b.dataset.phase }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-stserve]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/order/status', { ref: b.dataset.stserve, status: 'geserveerd' }); await refresh(); } catch(e){ toast(e.message); }
    }));
/* de tafelstatus en het inchecken van gasten */
    el.querySelectorAll('[data-sttbl]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/table/status', { id: b.dataset.sttbl, status: TBL_NEXT[b.dataset.cur]||'vrij' }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-evcheck]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/event/checkin', { eventId: b.dataset.evcheck, key: b.dataset.key }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-rundone]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/event/runsheet/done', { id: b.dataset.rundone, itemId: b.dataset.item }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kmep]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true; b.textContent = T('ek.busy','De mise en place wordt georganiseerd...');
      try { const d = await API.call('/supplier/event/mep', { id: b.dataset.kmep });
        toast('\u2705 '+d.added+' '+T('ek.planned','MEP-taken ingepland voor '+d.covers+' couverts.'));
        await refresh(); } catch(e){ toast(e.message); b.disabled = false; }
    }));
    el.querySelectorAll('[data-dmgen]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true; b.textContent = T('dm.busy','Voorspellen...');
      try { const d = await API.call('/supplier/mep/daily', { day: b.dataset.dmgen });
        toast('\u2728 '+T('dm.done1','Voorspelling klaar:')+' '+d.plan.covers+' couverts ('+d.plan.factorLabel+')'+(d.histDagen?', '+T('dm.hist','op basis van')+' '+d.histDagen+' '+T('dm.days','dagen historie'):''));
        await refresh(); } catch(e){ toast(e.message); b.disabled = false; }
    }));
    el.querySelectorAll('[data-dmdone]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/mep/daily/done', { date: b.dataset.dmdone, taskId: b.dataset.item }); await refresh(); } catch(e){ toast(e.message); }
    }));
    if (stationMode === 'kantoor') bindKantoor(el);
    // chauffeurspost: ritfase doorzetten of een open rit aannemen
    el.querySelectorAll('[data-chgo]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/ride/status', { ref: b.dataset.chgo, status: b.dataset.st }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-bkgo]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/booking/status', { ref: b.dataset.bkgo, status: b.dataset.st }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-chneem]').forEach(b => b.addEventListener('click', async () => {
      try {
        const s2 = await API.call('/supplier/ride/suggest', { ref: b.dataset.chneem });
        await API.call('/supplier/ride/assign', { ref: b.dataset.chneem, self: true, vehicleId: s2.vehicleId });
        toast(T('ch.genomen','Rit is van u.') + (s2.vehicleName ? '  ' + s2.vehicleName : ''));
        await refresh();
      } catch(e){ toast(e.message); }
    }));
  }

  /* ---- het Kantoor: de eigenaar/manager past hier alles aan ---- */
  let kantoorSec = 'bo', kantoorMsg = '';
  let kantoorEdit = null;   // gerecht dat open staat in de kaart-bewerker
  // de AI-bedrijfsagent: vaste leverancier, inkoopvoorstellen en het AI-weekrooster
  let agentData = null, agentMarkt = null, agentBusy = false;
  // de urenregistratie: iedereen klokt via de PDA, het kantoor ziet het beeld
  let klokOverzicht = null, klokBusy = false;
  async function laadKlok(){
    if (klokBusy) return;
    klokBusy = true;
    try { klokOverzicht = (await API.call('/staff/klok/overzicht', {})).rows; } catch(e){ klokOverzicht = []; }
    klokBusy = false;
    renderStation();
  }
  async function laadAgent(){
    if (agentBusy) return;
    agentBusy = true;
    try { agentData = (await API.call('/supplier/agent', {})).agent; } catch(e){ agentData = { voorstellen: [], error: e.message }; }
    try { if (!agentMarkt) agentMarkt = (await API.call('/supplier/inkoop/markt', {})).groothandels || []; } catch(e){ agentMarkt = agentMarkt || []; }
    agentBusy = false;
    renderStation();
  }
  // eigen backoffice van de zaak: dagcijfers, weektrend, toppers en actiecentrum
  let boData = null, boBusy = false, vwData = null, synData = null;
  async function laadBackoffice(){
    if (boBusy) return;
    boBusy = true;
    try { boData = await API.call('/supplier/backoffice', {}); }
    catch(e){ boData = { error: e.message }; }
    // de voorspeller kijkt mee: wat komt er morgen waarschijnlijk?
    try { vwData = await API.call('/supplier/voorspel', {}); } catch(e){ vwData = null; }
    // synergie: deals en pakketten samen met andere zaken
    try { synData = await API.call('/supplier/synergie', {}); } catch(e){ synData = null; }
    boBusy = false;
    renderStation();
  }
  // open uitnodigingen (kassacodes) van het team, voor de HR-sectie
  let invData = null, invBusy = false;
  async function laadInvites(){
    if (invBusy) return;
    invBusy = true;
    try { invData = await API.call('/supplier/staff/invites', {}); }
    catch(e){ invData = { invites: [] }; }
    invBusy = false;
    renderStation();
  }
  // boekhouding: btw per genre, personeelskosten en cadeaukaarten, per land
  let finData = null, finBusy = false, finMsg = '', accAntwoord = '';
  /* De treasury van de zaak (leverancier-19b.js). Twee antwoorden naast elkaar
     en niet een: `tresData` is de STAND (wat staat er, wat is apart gezet) en
     `tresGraaf` is waar de omzet heen ging. Die tweede is afgeleid uit het
     grootboek en de eerste niet -- ze samenvoegen zou dat verschil verstoppen. */
  let tresData = null, tresGraaf = null, tresBusy = false, tresMsg = '';
  let zakData = null, zakBusy = false;
  let thuisData = null, thuisBusy = false;
  let wvData = null, wvBusy = false, wvTab = 'koppel';
  // Salon-bedrijfsprofiel: volgers, aanbiedingen, polls en cijfers
  let mktData = null, mktBusy = false, mktMsg = '';
  async function laadMarketing(){
    if (mktBusy) return;
    mktBusy = true;
    try { mktData = await API.call('/supplier/salon/stats', {}); }
    catch(e){ mktData = { error: e.message }; }
    mktBusy = false;
    renderStation();
  }
  // Een bestand (PDF/CSV) ophalen met het token en als download aanbieden.
  async function dlBestand(pad, body, filename){
    if (!API.token) return;
    try {
      const res = await fetch('/api' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + API.token }, body: JSON.stringify(body || {}) });
      if (!res.ok) throw new Error('fout');
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch(e){ toast(T('fn.dlfout','Exporteren lukte niet.')); }
  }
  async function laadFinance(){
    if (finBusy) return;
    finBusy = true;
    try { finData = await API.call('/supplier/finance', {}); }
    catch(e){ finData = { error: e.message }; }
    finBusy = false;
    renderStation();
  }
  /* De graaf mag mislukken zonder het bord mee te nemen: hij is de uitleg bij de
     stand en niet de stand zelf. Zou een storing daar het hele scherm leeg
     laten, dan ziet een ondernemer niets terwijl zijn saldo gewoon bekend is. */
  async function laadTreasury(){
    if (tresBusy) return;
    tresBusy = true;
    try { tresData = await API.call('/supplier/pay/treasury', {}); }
    catch(e){ tresData = { error: e.message }; }
    try { tresGraaf = await API.call('/supplier/pay/graaf', { dagen: 30 }); }
    catch(e){ tresGraaf = null; }
    tresBusy = false;
    renderStation();
  }
  async function treasuryZet(body, gelukt){
    try {
      const r = await API.call('/supplier/pay/treasury/zet', body);
      tresMsg = gelukt; tresData = null; tresGraaf = null;
      if (r && r.error) tresMsg = r.error;
    } catch(e){ tresMsg = e.message; }
    laadTreasury();
  }
  /* ---- de btw-aangifte van de zaak (server: kern/fiscaal/btwaangifte.js) ----

     Dit scherm rekent zelf NIETS uit. Het toont wat de aangifte zegt, en die
     komt uit het factuurregister. Een tweede optelling hier zou een tweede
     btw-motor zijn, en de hele opzet van die laag is dat er er maar een is. Ook
     de periodegrenzen komen van de server mee (van/tot); hier worden alleen de
     labels 2026K3 gemaakt.

     De weigeringen worden letterlijk getoond en niet vertaald naar iets
     vriendelijkers: "de periode loopt nog", "de cijfers zijn veranderd" en "al
     ingediend" zijn precies wat de ondernemer moet lezen.

     Een eigen deelbestand OP DEZE PLEK, en niet aan het eind van een deel: de
     delen worden rauw aaneengeplakt, dus de plek in de stroom bepaalt in welke
     scope een functie staat. Hier, vlak na laadFinance, is dat de scope van de
     app zelf, en kunnen renderStation (deel 15) en de bedrading (deel 22) er
     allebei bij. Aan het eind van deel 12 zat dit middenin een andere functie
     en was het op het scherm een ReferenceError; check.js regel 42 wees dat aan. */
  let btwData = null, btwBusy = false, btwOpen = null, btwMsg = '', btwNaheff = null;
  async function laadBtw(){
    if (btwBusy) return;
    btwBusy = true;
    try { btwData = await API.call('/supplier/btw/aangiftes', {}); }
    catch(e){ btwData = { error: e.message, aangiftes: [] }; }
    /* De naheffingen die de Belastingdienst oplegde. Concepten zitten er niet
       bij -- die filtert de server weg, want een concept is nog geen besluit. */
    try { btwNaheff = (await API.call('/supplier/btw/naheffingen', {})).naheffingen; }
    catch(e){ btwNaheff = []; }
    btwBusy = false;
    renderStation();
  }
  function btwPeriodes(){
    const p = /^(\d{4})K([1-4])$/.exec(btwData && btwData.lopendePeriode || '');
    if (!p) return []; // Zonder registerdatum geen geraden aangiftetijdvak.
    const uit = []; let j = Number(p[1]), k = Number(p[2]);
    for (let i = 0; i < 5; i++){ uit.push(j + 'K' + k); k -= 1; if (k === 0){ k = 4; j -= 1; } }
    return uit;
  }
  /* De kaart. Bewust NAAST "Btw deze maand" en niet als hetzelfde getal
     eronder: dat bord is de maandstand uit de kassa en de boekingen, de
     aangifte is de periode uit het factuurregister. Twee verschillende vragen,
     en ze horen niet als een cijfer gepresenteerd te worden. */
  function btwKaart(){
    if (!btwData && !btwBusy) laadBtw();
    const eerder = ((btwData && btwData.aangiftes) || []).slice().sort((a, b) => (a.periode < b.periode ? 1 : -1));
    const toon = btwOpen || eerder[0] || null;
    return '<div class="tkc h-volbreed"><h3>'+T('fn.btwaan','Btw-aangifte')+'</h3>'+
      /* Deze zin ZEI eerst "omzet zonder factuur staat er niet in". Dat was
         waar en het was een pleister: een betaalde bestelling, boeking of rit
         boekte helemaal geen factuur, dus die omzet viel buiten de aangifte.
         Sinds kern/lidacties/factuur.js boekt elke betaalde transactie er een,
         langs welke weg hij ook wordt afgerekend -- dus staat er nu wat er
         gebeurt, en niet meer waar de lezer op moest letten. */
      '<div class="tkc-who">'+T('fn.btwaan.s','Opgemaakt uit uw factuurregister: elke regel telt mee met het tarief dat erop staat. Elke betaalde transactie boekt zelf een factuur, ook een bestelling die aan de balie wordt afgerekend. Controleren en indienen doet u zelf; RTG dient nooit voor u in en verzendt niets.')+'</div>'+
      '<div class="btw-rij">'+
      '<select class="st-in btw-per" id="btwPer">'+
      btwPeriodes().map(p => '<option value="'+p+'"'+(toon && toon.periode === p ? ' selected' : '')+'>'+p+'</option>').join('')+'</select>'+
      '<button class="obtn primary" id="btwOp">'+T('fn.btwopmaak','Opmaken')+'</button></div>'+
      (btwMsg ? '<div class="tkc-who btw-melding">'+escT(btwMsg)+'</div>' : '')+
      (btwData && btwData.error ? '<div class="tkc-who">'+escT(btwData.error)+'</div>' : '')+
      btwDetail(toon)+
      (eerder.length > 1 ? '<div class="tkc-who btw-eerder">'+T('fn.btweerder','Eerder')+': '+
        eerder.slice(1, 6).map(a => escT(a.periode)+' ('+(a.stand === 'ingediend' ? T('fn.btwin','ingediend') : T('fn.btwcon','concept'))+')').join(' · ')+'</div>' : '')+
      /* De bewijsketen onder de aangifte (deel 12a2). Bewust ONDER het detail
         en niet ernaast: eerst wat er staat, dan waarom het er staat. */
      btwWaaromKaart(toon)+
      btwAfsluiting(toon)+
      btwNaheffingen()+
      '</div>';
  }
  /* De naheffingen. Alleen tonen wat er staat: het bedrag, de grond van een
     boete en het besluit op een bezwaar komen alle drie van de Belastingdienst,
     en het scherm rekent of vertaalt er niets aan. */
  function btwNaheffingen(){
    if (!btwNaheff || !btwNaheff.length) return '';
    return '<div class="btw-blok"><b>'+T('fn.nh','Naheffing van de Belastingdienst')+'</b>'+
      btwNaheff.map(n =>
        '<div class="st-row"><span>'+escT(n.kenmerk)+' · '+escT(n.periode)+
        '<span class="sub">'+T('fn.nh.stand','stand')+': '+escT(n.status)+
        (n.boeteCenten ? ' · '+T('fn.nh.boete','boete')+' '+eur(n.boeteCenten/100)+(n.boeteGrond ? ' ('+escT(n.boeteGrond)+')' : '') : '')+
        (n.vervaltOp ? ' · '+T('fn.nh.vervalt','vervalt')+' '+escT(n.vervaltOp) : '')+
        (n.bezwaar && n.bezwaar.besluit ? ' · '+T('fn.nh.besluit','besluit op bezwaar')+': '+escT(n.bezwaar.besluit)+' · '+escT(n.bezwaar.motivering || '') : '')+
        '</span></span><b class="btw-saldo betaal">'+eur(n.totaalCenten/100)+'</b></div>'+
        (n.betaaldOp
          ? '<div class="tkc-who">'+T('fn.nh.betaald','Betaald op')+' '+escT(String(n.betaaldOp).slice(0,10))+
            (n.terugbetaaldOp ? ' · '+T('fn.nh.terug','teruggestort op')+' '+escT(String(n.terugbetaaldOp).slice(0,10)) : '')+'</div>'
          /* Betalen mag zolang de aanslag staat -- ook tijdens een bezwaar, want
             bezwaar schort de betaling niet op. Is hij vernietigd, dan valt er
             niets meer te betalen en staat de knop er dus ook niet. */
          : ['vastgesteld','bezwaar','gehandhaafd'].includes(n.status)
            ? '<div class="btw-rij"><button class="obtn primary" data-nhbet="'+escT(n.id)+'">'+
              T('fn.nh.betaal','Betalen')+' '+eur(n.totaalCenten/100)+'</button></div>' : '')+
        (n.status === 'vastgesteld'
          ? '<div class="btw-rij"><input class="st-in btw-kenmerk" id="nhr'+escT(n.id)+'" placeholder="'+T('fn.nh.reden','Waarom bent u het er niet mee eens?')+'">'+
            '<button class="obtn" data-nhbez="'+escT(n.id)+'">'+T('fn.nh.bezwaar','Bezwaar maken')+'</button></div>'
          : n.status === 'bezwaar' ? '<div class="tkc-who">'+T('fn.nh.loopt','Uw bezwaar loopt; een andere inspecteur beoordeelt het.')+'</div>' : '')
      ).join('')+'</div>';
  }
  function btwBedrading(el){
    async function opmaken(periode, correctie){
      btwMsg = '';
      try {
        const d = await API.call('/supplier/btw/opmaken', { periode, correctie: !!correctie });
        btwOpen = d.aangifte;
        btwMsg = d.bijgewerkt ? T('fn.btwbij','De aangifte is bijgewerkt met de facturen die er sindsdien bij kwamen.') : '';
        await laadBtw();
      } catch(e){ toast(e.message); btwMsg = e.message; renderStation(); }
    }
    const bO = el.querySelector('#btwOp'); if (bO) bO.addEventListener('click', () => opmaken(el.querySelector('#btwPer').value, false));
    const bC = el.querySelector('#btwCorr'); if (bC) bC.addEventListener('click', () => opmaken(bC.dataset.p, true));
    el.querySelectorAll('[data-nhbet]').forEach(b => b.addEventListener('click', async () => {
      btwMsg = '';
      try {
        const d = await API.call('/supplier/btw/naheffing/betaal', { id: b.dataset.nhbet });
        btwMsg = d.let || '';
        btwData = null; await laadBtw();
      } catch(e){ toast(e.message); btwMsg = e.message; renderStation(); }
    }));
    el.querySelectorAll('[data-nhbez]').forEach(b => b.addEventListener('click', async () => {
      const veld = el.querySelector('#nhr' + b.dataset.nhbez);
      btwMsg = '';
      try {
        const d = await API.call('/supplier/btw/naheffing/bezwaar', { id: b.dataset.nhbez, reden: veld ? veld.value : '' });
        btwMsg = d.let || '';
        btwData = null; await laadBtw();
      } catch(e){ toast(e.message); btwMsg = e.message; renderStation(); }
    }));
    btwWaaromBedrading(el); btwAfsluitingBedrading(el);   // deel 12a2; hijst over de bundel heen
    const bD = el.querySelector('#btwDien'); if (bD) bD.addEventListener('click', async () => {
      btwMsg = '';
      try {
        const d = await API.call('/supplier/btw/indienen', { id: bD.dataset.id, kenmerk: (el.querySelector('#btwKenmerk') || {}).value || '' });
        btwOpen = d.aangifte; btwMsg = d.let || '';
        await laadBtw();
      } catch(e){ toast(e.message); btwMsg = e.message; renderStation(); }
    });
  }
  /* ---- de btw-aangifte, deel 2: HET DETAIL van een aangifte ----

     Afgesplitst van leverancier-12a.js, dat tegen de omvanglat aan liep toen de
     naheffing erbij kwam. Op deze plek in de stroom -- de delen worden rauw
     aaneengeplakt -- staat dit in dezelfde scope als btwKaart() hierboven, dus
     die kan er gewoon bij; zie de kop van leverancier-12a.js voor waarom die
     plek uitmaakt. */
  function btwDetail(a){
    if (!a) return '';
    const rijen = (a.tarieven || []).map(r =>
      '<div class="st-row"><span>'+T('fn.btwomzet','Omzet')+' '+r.tarief+'%'+
      '<span class="sub">'+(r.rubriek ? T('fn.btwrub','rubriek')+' '+r.rubriek+' · ' : '')+
        T('fn.grondslag','grondslag')+' '+eur(r.omzetCenten/100)+'</span>'+
      '</span><b class="btw-btw">'+eur(r.btwCenten/100)+'</b></div>').join('')
      || '<div class="tkc-who">'+T('fn.btwleeg','Geen facturen in deze periode.')+'</div>';
    const terug = a.saldoCenten < 0;
    return '<div class="btw-blok">'+
      '<div class="st-row"><span><b>'+escT(a.periode)+'</b>'+(a.soort === 'correctie' ? ' ('+T('fn.btwcorr','correctie')+')' : '')+
        '<span class="sub">'+escT(a.van)+' t/m '+escT(a.tot)+' · '+a.verkoopFacturen+' '+T('fn.btwvk','verkoopfacturen')+
        ' · '+a.inkoopFacturen+' '+T('fn.btwik','inkoopfacturen')+'</span></span>'+
        '<span class="sub">'+(a.stand === 'ingediend' ? T('fn.btwin','ingediend') : T('fn.btwcon','concept'))+'</span></div>'+
      rijen+
      '<div class="st-row streep"><span>'+T('fn.btwversch','Verschuldigde btw')+'</span><b>'+eur(a.verschuldigdCenten/100)+'</b></div>'+
      '<div class="st-row"><span>'+T('fn.btwvoor','Voorbelasting')+'<span class="sub">'+T('fn.btwvoor.s','btw op uw inkoopfacturen')+'</span></span><b>- '+eur(a.voorbelastingCenten/100)+'</b></div>'+
      '<div class="st-row streep"><span><b>'+(terug ? T('fn.btwterug','Terug te vragen') : T('fn.btwbetaal','Te betalen'))+'</b></span>'+
        '<b class="btw-saldo '+(terug ? 'terug' : 'betaal')+'">'+eur(Math.abs(a.saldoCenten)/100)+'</b></div>'+
      (a.verschilCenten != null ? '<div class="tkc-who">'+T('fn.btwversch2','Verschil met de ingediende aangifte')+': '+eur(a.verschilCenten/100)+'</div>' : '')+
      (a.let ? '<div class="tkc-who">'+escT(a.let)+'</div>' : '')+
      (a.stand === 'ingediend'
        ? '<div class="tkc-who">'+T('fn.btwinop','Ingediend op')+' '+escT(String(a.ingediendOp).slice(0, 10))+' '+T('fn.btwdoor','door')+' '+
            escT(a.ingediendDoor)+' · '+T('fn.btwkenmerk','kenmerk')+' '+escT(a.kenmerk)+'</div>'+
          '<button class="obtn" id="btwCorr" data-p="'+escT(a.periode)+'">'+T('fn.btwmaakcorr','Correctie opmaken')+'</button>'
        : a.periodeLoopt ? ''
        : btwPreflight(a)+
          '<div class="btw-rij">'+
          '<input class="st-in btw-kenmerk" id="btwKenmerk" placeholder="'+T('fn.btwkenmerk.ph','Kenmerk van de Belastingdienst')+'">'+
          '<button class="obtn primary" id="btwDien" data-id="'+escT(a.id)+'">'+T('fn.btwdien','Indienen vastleggen')+'</button></div>')+
      '</div>';
  }
  /* ---- "Waarom?" -- de bewijsketen op het scherm (server: kern/fiscaal/herkomst.js) ----

     De aangifte hierboven zegt een bedrag. Deze kaart vouwt dat bedrag open:
     per tarief, met de facturen eronder, plus de twee dingen die de server
     erbij vindt -- of de opbouw aansluit op de telling waar de aangifte op
     staat, en of er een percentage op een factuurregel staat dat op die dag in
     dit land niet bestond.

     NET ALS DE KAART HIERBOVEN REKENT DIT SCHERM NIETS UIT. Ook niet "even" de
     som van de tarieven als controle: dan staat er een derde teller in huis,
     en die is het vroeg of laat oneens met de andere twee. Wat hier staat komt
     van /supplier/btw/verklaar, inclusief het oordeel of het aansluit.

     UITZONDERINGSGESTUURD (ONTWERP.md): als alles klopt, staat er een rustige
     opbouw en verder niets. Alleen wat afwijkt krijgt kleur -- een opbouw die
     niet aansluit en een tarief dat die dag niet bestond. Een scherm dat bij
     "alles in orde" een groen vinkje toont, leert de lezer over kleur heen te
     kijken, en dan valt de ene keer dat het misgaat ook niet meer op.

     Een eigen deelbestand op deze plek in de stroom, vlak na btwDetail: de
     delen worden rauw aaneengeplakt en delen dus een scope, dus btwKaart() en
     btwBedrading() in deel 12a kunnen deze functies aanroepen ook al staan ze
     hier lager -- functiedeclaraties hijsen over het hele bestand. */
  let waaromData = null, waaromPer = null, waaromBusy = false, herbouwUit = null;

  async function laadWaarom(periode){
    if (waaromBusy) return;
    waaromBusy = true; waaromPer = periode; herbouwUit = null;
    try { waaromData = await API.call('/supplier/btw/verklaar', { periode }); }
    catch(e){ waaromData = { error: e.message }; }
    waaromBusy = false;
    renderStation();
  }

  /* De klasse van de uitkomst (server: kern/fiscaal/zekerheid.js). Wordt
     getoond zoals hij binnenkomt: "vastgesteld" onder een getelde opbouw is
     iets anders dan "vraag een fiscalist" onder een schatting, en dat verschil
     is precies de bedoeling van die laag. */
  function waaromKlasse(z){
    if (!z) return '';
    return '<div class="tkc-who"><b>'+escT(z.kop || '')+'</b> · '+escT(z.waarom || '')+
      (z.mits ? ' '+escT(z.mits) : '')+'</div>';
  }

  function waaromOpbouw(d){
    const rijen = (d.tarieven || []).map(t =>
      '<div class="st-row"><span>'+T('fn.wrm.tar','Omzet')+' '+t.tarief+'%'+
        '<span class="sub">'+T('fn.grondslag','grondslag')+' '+eur(t.grondslagCenten/100)+' · '+
        (t.facturen || []).length+' '+T('fn.wrm.fact','facturen')+'</span></span>'+
        '<b class="btw-btw">'+eur(t.btwCenten/100)+'</b></div>'+
      /* De facturen zelf, ingesprongen: dit is de onderste trede van de keten
         die de gebruiker hier kan zien. Dieper (de regels van een factuur) zou
         betekenen dat dit scherm het factuurregister gaat tonen, en daar is de
         facturenkaart voor. */
      '<div class="wrm-fact">'+(t.facturen || []).slice(0, 12).map(f =>
        '<span>'+escT(f.nummer)+' <span class="sub">'+escT(f.datum)+' · '+eur(f.btwCenten/100)+'</span></span>').join('')+
      ((t.facturen || []).length > 12 ? '<span class="sub">'+T('fn.wrm.meer','en meer')+'</span>' : '')+'</div>').join('');
    return rijen || '<div class="tkc-who">'+T('fn.btwleeg','Geen facturen in deze periode.')+'</div>';
  }

  /* De twee bevindingen. Allebei alleen zichtbaar als ze er zijn. */
  function waaromBevindingen(d){
    let uit = '';
    if (d.sluitAan === false)
      uit += '<div class="tkc-who let"><b>'+T('fn.wrm.scheef','De opbouw sluit niet aan')+'</b> · '+
        T('fn.wrm.scheef.s','Deze posten tellen niet op tot het bedrag waar de aangifte op staat. Verschil')+
        ': '+eur((d.afwijkingCenten || 0)/100)+'</div>';
    const vr = d.vreemdeTarieven || [];
    if (vr.length)
      uit += '<div class="tkc-who let"><b>'+T('fn.wrm.vreemd','Een percentage dat die dag niet bestond')+'</b>'+
        vr.slice(0, 6).map(v => '<div class="sub">'+escT(v.nummer)+' ('+escT(v.datum)+'): '+v.tarief+'% · '+
          T('fn.wrm.vreemd.s','toen golden hier')+' '+(v.bestond || []).join('%, ')+'%</div>').join('')+
        (vr.length > 6 ? '<div class="sub">'+T('fn.wrm.meer','en meer')+'</div>' : '')+'</div>';
    return uit;
  }

  function btwWaaromKaart(toon){
    const per = (toon && toon.periode) || null;
    const d = waaromData;
    const zelfde = d && !d.error && d.periode === per;
    return '<div class="btw-blok">'+
      '<div class="btw-rij"><b>'+T('fn.wrm','Waarom dit bedrag?')+'</b>'+
        (per ? '<button class="obtn" id="btwWrm" data-p="'+escT(per)+'">'+
          (waaromBusy ? T('fn.wrm.bezig','Bezig…') : T('fn.wrm.knop','Vouw open'))+'</button>' : '')+
        (toon && toon.stand === 'ingediend'
          ? '<button class="obtn" id="btwHerb" data-id="'+escT(toon.id)+'">'+T('fn.wrm.herb','Herbouw dit bedrag')+'</button>' : '')+
      '</div>'+
      (d && d.error ? '<div class="tkc-who let">'+escT(d.error)+'</div>' : '')+
      (zelfde
        ? '<div class="st-row streep"><span><b>'+T('fn.btwversch','Verschuldigde btw')+'</b>'+
            '<span class="sub">'+escT(d.van)+' t/m '+escT(d.tot)+' · '+d.facturen+' '+T('fn.wrm.fact','facturen')+'</span></span>'+
            '<b>'+eur(d.verschuldigdCenten/100)+'</b></div>'+
          waaromOpbouw(d)+waaromBevindingen(d)+waaromKlasse(d.zekerheid)
        : '')+
      /* De uitslag van een herbouw. Groen of rood zonder tussenweg: hij is op
         de cent gelijk of hij is dat niet, en een "bijna" bestaat hier niet. */
      (herbouwUit
        ? '<div class="tkc-who '+(herbouwUit.gelijk ? '' : 'let')+'"><b>'+
            (herbouwUit.gelijk ? T('fn.wrm.groen','Op de cent gelijk') : T('fn.wrm.rood','Niet gelijk'))+'</b> · '+
            escT(herbouwUit.uitslag || '')+
            (herbouwUit.gelijk ? '' : ' '+T('fn.wrm.nu','Nu geteld')+': '+eur(herbouwUit.herbouwd.saldoCenten/100)+
              ' · '+T('fn.wrm.toen','ingediend')+': '+eur(herbouwUit.ingediend.saldoCenten/100))+'</div>'
        : '')+
      '</div>';
  }

  function btwWaaromBedrading(el){
    const b = el.querySelector('#btwWrm');
    if (b) b.addEventListener('click', () => laadWaarom(b.dataset.p));
    const h = el.querySelector('#btwHerb');
    if (h) h.addEventListener('click', async () => {
      btwMsg = '';
      try { herbouwUit = await API.call('/supplier/btw/herbouw', { id: h.dataset.id }); }
      catch(e){ toast(e.message); herbouwUit = null; }
      renderStation();
    });
  }
  /* ---- de afsluiting van de periode en de pre-flight ----

     Afgesplitst van leverancier-12a2.js, dat over de omvanglat ging, en de
     snee valt op een echte grens: hiernaast staat WAAR EEN BEDRAG VANDAAN KOMT
     (de bewijsketen), hier staat OF DE PERIODE AF IS en WAT ER GEBEURT ALS JE
     indient. Terugkijken en vooruitkijken zijn twee vragen.

     Zelfde plek in de stroom, dus zelfde scope: btwKaart() en btwDetail() in de
     delen hierboven roepen deze functies aan, ook al staan ze lager -- de delen
     worden rauw aaneengeplakt en functiedeclaraties hijsen. */
  /* ---- de afsluiting van de periode (server: kern/fiscaal/aansluiting.js) ----

     Drie getallen die samen het kwartaal zijn: bewezen, uitzondering,
     ontbrekend. De derde is waarom deze kaart bestaat -- geld waar geen
     controle overheen ligt, ziet er in elk ander overzicht uit als nul.

     De balk is bewust GEEN percentagecijfer alleen: 99,96% leest als "af",
     terwijl de 0,04% ernaast juist het enige is dat werk vraagt. Dus staan de
     bedragen erbij, en is de uitzondering de enige die kleur krijgt. */
  let sluitData = null, sluitBusy = false;

  async function laadSluiting(periode){
    if (sluitBusy) return;
    sluitBusy = true;
    try { sluitData = await API.call('/supplier/btw/afsluiting', { periode }); }
    catch(e){ sluitData = { error: e.message }; }
    sluitBusy = false;
    renderStation();
  }

  function sluitBalk(d){
    const t = d.dekking.totaalCenten || 1;
    const b = (n) => Math.max(0, Math.round((n / t) * 1000) / 10);
    const delen = [b(d.dekking.bewezenCenten), b(d.dekking.uitzonderingCenten), b(d.dekking.ontbrekendCenten)];
    const schaal = Math.max(100, delen.reduce((som, n) => som + n, 0));
    return '<svg class="afs-balk" viewBox="0 0 '+schaal+' 1" preserveAspectRatio="none" role="img" aria-label="'+
        T('fn.afs.bewezen','Bewezen')+' '+d.dekking.bewezenPct+'%, '+
        T('fn.afs.uitz','Uitzondering')+' '+d.dekking.uitzonderingPct+'%, '+
        T('fn.afs.ontbr','Ontbrekend')+' '+d.dekking.ontbrekendPct+'%">'+
      '<rect class="afs-b" x="0" width="'+delen[0]+'" height="1"></rect>'+
      '<rect class="afs-u" x="'+delen[0]+'" width="'+delen[1]+'" height="1"></rect>'+
      '<rect class="afs-o" x="'+(delen[0]+delen[1])+'" width="'+delen[2]+'" height="1"></rect>'+
      '</svg>';
  }

  function btwAfsluiting(toon){
    const per = (toon && toon.periode) || null;
    const d = sluitData;
    const zelfde = d && !d.error && d.periode === per;
    return '<div class="btw-blok">'+
      '<div class="btw-rij"><b>'+T('fn.afs','Is deze periode af?')+'</b>'+
        (per ? '<button class="obtn" id="btwAfs" data-p="'+escT(per)+'">'+
          (sluitBusy ? T('fn.wrm.bezig','Bezig…') : T('fn.afs.knop','Nakijken'))+'</button>' : '')+
      '</div>'+
      (d && d.error ? '<div class="tkc-who let">'+escT(d.error)+'</div>' : '')+
      (zelfde
        ? sluitBalk(d)+
          '<div class="st-row"><span>'+T('fn.afs.bewezen','Bewezen')+
            '<span class="sub">'+d.dekking.bewezenPct+'%</span></span><b>'+eur(d.dekking.bewezenCenten/100)+'</b></div>'+
          (d.dekking.uitzonderingCenten
            ? '<div class="st-row"><span class="let">'+T('fn.afs.uitz','Uitzondering')+
              '<span class="sub">'+d.dekking.uitzonderingPct+'%</span></span><b class="let">'+eur(d.dekking.uitzonderingCenten/100)+'</b></div>' : '')+
          (d.dekking.ontbrekendCenten
            ? '<div class="st-row"><span class="let">'+T('fn.afs.ontbr','Ontbrekend')+
              '<span class="sub">'+T('fn.afs.ontbr.s','geen controle ligt hierover')+' · '+d.dekking.ontbrekendPct+'%</span></span>'+
              '<b class="let">'+eur(d.dekking.ontbrekendCenten/100)+'</b></div>' : '')+
          /* De controles zelf: alleen wat niet sluit krijgt kleur. Een rij
             groene vinkjes leert de lezer over kleur heen te kijken. */
          d.controles.map(c => '<div class="tkc-who'+(c.stand === 'sluit_aan' ? '' : ' let')+'">'+
            escT(c.naam)+' · '+escT(c.stand.replace(/_/g, ' '))+
            (c.let ? '<span class="sub">'+escT(c.let)+'</span>' : '')+'</div>').join('')+
          '<div class="tkc-who">'+escT(d.let)+'</div>'
        : '')+
      '</div>';
  }

  /* ---- de pre-flight (server: kern/fiscaal/preflight.js) ----
     Wat er gebeurt als je indient, VOOR de klik. Alleen zichtbaar op een
     aangifte die nog niet is ingediend en waarvan de periode voorbij is --
     daarbuiten is er niets te keuren en zou de kaart alleen ruis zijn. */
  let vlucht = null;

  function btwPreflight(a){
    if (!a || a.stand === 'ingediend' || a.periodeLoopt) return '';
    const kleur = vlucht && vlucht.uitslag === 'BLOCK' ? ' let'
      : vlucht && vlucht.uitslag === 'REVIEW' ? ' let' : '';
    return '<div class="btw-rij"><button class="obtn" id="btwPre" data-id="'+escT(a.id)+'">'+
        T('fn.pre','Wat gebeurt er als ik indien?')+'</button></div>'+
      (vlucht
        ? '<div class="tkc-who'+kleur+'"><b>'+escT(vlucht.uitslag)+'</b>'+
          (vlucht.redenen && vlucht.redenen.length
            ? vlucht.redenen.map(r => '<span class="sub">'+escT(r)+'</span>').join('')
            : '<span class="sub">'+escT(vlucht.let || '')+'</span>')+'</div>'
        : '');
  }

  function btwAfsluitingBedrading(el){
    const a = el.querySelector('#btwAfs');
    if (a) a.addEventListener('click', () => laadSluiting(a.dataset.p));
    const p = el.querySelector('#btwPre');
    if (p) p.addEventListener('click', async () => {
      try { vlucht = await API.call('/supplier/btw/preflight',
        { id: p.dataset.id, kenmerk: (el.querySelector('#btwKenmerk') || {}).value || '' }); }
      catch(e){ toast(e.message); vlucht = null; }
      renderStation();
    });
  }
  /* ---- de verkoopafspraak en de commissie (server: kern/commercie/verkoopafspraak.js) ----

     Dit scherm rekent niets uit: percentages, voorbeeld en bedragen per verkoop
     komen van de server. Zelfde plek in de stroom als de btw-aangifte, dus zelfde
     scope: de kaart hangt in deel 15 en de bedrading in deel 22. */
  let vaData = null, vaBusy = false, vaMsg = '';
  async function laadAfspraak(){
    if (vaBusy) return;
    vaBusy = true;
    try { vaData = await API.call('/supplier/verkoopafspraak', {}); }
    catch(e){ vaData = { error: e.message }; }
    vaBusy = false;
    renderStation();
  }
  const vaEur = c => eur((c || 0) / 100).replace(' ', '\u00a0'); // bedrag en teken blijven op een regel
  const vaStand = s => ({ verrekend: T('va.st.in','ingehouden'), open: T('va.st.open','nog in te houden'),
    geen: T('va.st.geen','geen commissie'), 'uit-te-zoeken': T('va.st.zoek','RTG zoekt dit uit') })[s] || s;
  function vaRegel(r){
    const terug = r.terugCenten > 0 ? ' · '+T('va.terug','teruggegeven')+' '+vaEur(r.terugCenten) : '';
    const som = r.pct == null || r.commissieCenten == null ? escT(r.reden || '')
      : T('va.over','over')+' '+vaEur(r.grondslagCenten)+' '+(r.soort === 'reis' ? T('va.eigendeel','eigen deel')+' ' : '')+T('va.zonderbtw','zonder btw')+' · '+r.pct+'% = '+vaEur(r.commissieCenten)+
        (r.btwCenten ? ' + '+vaEur(r.btwCenten)+' btw' : '');
    return '<div class="st-row"><span>'+(r.soort === 'reis' ? T('va.reis','Reis')+' '+escT(r.titel || r.ref)+' · '+T('va.reisv','verkocht voor')+' '+vaEur(r.verkoopCenten) : (r.soort === 'verblijf' ? T('va.kamer','Kamer')+' ' : '')+escT(r.ref))+' · '+(r.koper === 'betaald' ? T('va.lidb','betaald lid') : r.koper === 'gratis' ? T('va.lidg','gratis lid') : T('va.lido','lid onbekend'))+
      '<span class="sub">'+som+'</span><span class="sub">'+vaStand(r.status)+terug+'</span></span><b>'+(r.inhoudingCenten == null ? '' : vaEur(r.inhoudingCenten))+'</b></div>';
  }
  function vaTarief(naam, rij, eigen){
    return '<div class="st-row"><span>'+naam+(eigen ? '<span class="sub">'+T('va.dit','dit geldt voor u')+'</span>' : '')+'</span><span>'+
      T('va.lidg','gratis lid')+' <b>'+rij.gratis+'%</b> · '+T('va.lidb','betaald lid')+' <b>'+rij.betaald+'%</b></span></div>';
  }
  /* De factuur van RTG: de gegevens die erop moeten staan, en de stukken tot nu toe. */
  function vaFactuur(f){
    const g = f.gegevens || {}, veld = (id, label, waarde, extra) => '<label class="tkc-who" for="'+id+'">'+label+'</label><input class="st-in s-7tta5" id="'+id+'" maxlength="80" value="'+escAttr(waarde || '')+'"'+(extra || '')+'>';
    const wacht = f.wachtOp === 'btw-nummer' ? T('va.f.btw','De factuur wacht op uw btw-nummer.') : f.wachtOp ? T('va.f.wacht','De factuur wacht op uw factuurgegevens.') : '';
    return '<h3>'+T('va.f.kop','Facturen van RTG')+'</h3><div class="tkc-who">'+T('va.f.uitleg','Na elke maand krijgt u een factuur voor de ingehouden commissie. Betalen is niet nodig: het bedrag is al verrekend.')+'</div>'+
      (wacht ? '<div class="tkc-who" role="status"><b>'+wacht+'</b></div>' : '')+
      f.lijst.map(x => '<div class="st-row"><span>'+escT(x.nummer)+'<span class="sub">'+(x.credit ? T('va.f.credit','creditnota') : T('va.f.factuur','factuur'))+' · '+escT(x.datum)+' · '+vaEur(Math.round(x.totaal * 100))+'</span></span>'+
        '<button class="obtn" data-vapdf="'+escAttr(x.id)+'" data-nr="'+escAttr(x.nummer)+'" aria-label="PDF '+escAttr(x.nummer)+'">PDF</button></div>').join('')+
      veld('vaNaam', T('va.f.naam','Officiële naam van uw onderneming'), g.naam, ' autocomplete="organization"')+
      veld('vaAdres', T('va.f.adres','Straat en huisnummer'), g.adres, ' autocomplete="street-address"')+
      veld('vaPlaats', T('va.f.plaats','Postcode en plaats'), g.plaats)+
      veld('vaBtw', T('va.f.btwnr','Btw-nummer (verplicht buiten Nederland)'), g.btwNummer)+
      '<button class="obtn'+(f.gegevens ? '' : ' primary')+'" id="vaGegevens">'+T('va.f.bewaar','Bewaar de factuurgegevens')+'</button>';
  }
  function afspraakKaart(){
    if (!vaData && !vaBusy) laadAfspraak();
    const kop = '<div class="tkc h-volbreed" id="vaKaart"><h3>'+T('va.kop','Verkoopafspraak en commissie')+'</h3>';
    if (!vaData) return kop+'<div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
    if (vaData.error) return kop+'<div class="tkc-who">'+escT(vaData.error)+'</div></div>';
    const d = vaData, a = d.afspraak, m = d.maand;
    let h = kop+(vaMsg ? '<div class="tkc-who" role="status">'+escT(vaMsg)+'</div>' : '');
    if (a){
      h += '<div class="st-row"><span>'+T('va.totaal','Commissie deze maand')+' ('+escT(m.maand)+')<span class="sub">'+vaEur(m.commissieCenten)+' + '+vaEur(m.btwCenten)+' btw'+
        (m.openCenten ? ' · '+T('va.waarvan','waarvan nog in te houden')+' '+vaEur(m.openCenten) : '')+'</span></span><b>'+vaEur(m.totaalCenten)+'</b></div>'+
        (m.rijen.length ? m.rijen.slice(0, 25).map(vaRegel).join('') : '<div class="tkc-who">'+T('va.leeg','Nog geen geleverde en betaalde verkoop via RTG deze maand.')+'</div>')+
        (m.aantal > 25 ? '<div class="tkc-who">'+T('va.meer','De volledige lijst staat in Boekhouding (CSV).')+'</div>' : '')+
        (a.btwBekend ? '' : '<div class="tkc-who">'+T('va.btwopen','RTG stelt eerst vast welke btw op de commissie hoort. Tot dan wordt er niets ingehouden.')+'</div>');
    } else {
      h += '<div class="tkc-who">'+T('va.nog','U heeft de nieuwe verkoopafspraak nog niet aanvaard. RTG houdt nu geen commissie in.')+'</div>';
    }
    h += vaTarief(T('va.zg','Gratis ondernemer'), d.matrix.gratis, d.verkoper === 'gratis')+
      vaTarief(T('va.zb','Betaalde ondernemer'), d.matrix.betaald, d.verkoper === 'betaald')+
      '<div class="tkc-who">'+T('va.regel','U betaalt alleen over verkopen via RTG die geleverd en betaald zijn, over het bedrag zonder btw. Fooi en bezorgkosten tellen niet mee. Uw eigen kassa valt erbuiten. Bij een terugbetaling krijgt u de commissie terug.')+'</div>'+
      '<div class="tkc-who">'+T('va.regelreis','Verkoopt u als reisbureau een reis via RTG? Dan telt alleen uw eigen deel: de verkoopprijs min wat u aan de leveranciers van die reis betaalt. Onderdelen die u zelf levert, tellen helemaal mee.')+'</div>'+
      '<div class="tkc-who">'+T('va.vb','Voorbeeld: een verkoop van')+' '+vaEur(d.voorbeeld.verkoopCenten)+' '+T('va.vb2','inclusief 21% btw')+'. '+
      d.voorbeeld.regels.map(r => r.pct+'%: '+vaEur(r.commissieCenten)+(r.btwCenten ? ' + '+vaEur(r.btwCenten)+' btw' : '')).join('; ')+'.</div>';
    if (a) h += '<div class="tkc-who">'+T('va.door','Aanvaard door')+' '+escT(a.door)+' · '+new Date(a.at).toLocaleDateString(document.documentElement.lang || undefined)+' · '+T('va.versie','versie')+' '+escT(a.versie)+'</div>'+vaFactuur(d.factuur);
    else if (!d.verkoper) h += '<div class="tkc-who">'+T('va.geenabo','Het abonnement van uw zaak is nog niet vastgelegd. Vraag RTG dat te doen; daarna kunt u de afspraak aanvaarden.')+'</div>';
    else h += '<label class="tkc-who" for="vaLand">'+T('va.land','Land van vestiging van uw onderneming')+'</label>'+
      '<select class="st-in s-7tta5" id="vaLand"><option value="">'+T('va.kies','Kies een land')+'</option>'+((finData && finData.landen) || []).map(l => '<option value="'+l.code+'">'+escT(l.naam)+'</option>').join('')+'</select>'+
      '<div class="btw-rij"><input type="checkbox" id="vaOk"><label class="tkc-who" for="vaOk">'+T('va.ok','Ik mag deze onderneming binden en ga akkoord met deze percentages voor verkopen vanaf nu.')+'</label></div>'+
      '<button class="obtn primary" id="vaGo">'+T('va.go','Aanvaard de verkoopafspraak')+'</button>';
    return h+'</div>';
  }
  function afspraakBedrading(el){
    el.querySelectorAll('[data-vapdf]').forEach(b => b.addEventListener('click', () => dlBestand('/supplier/facturen/pdf', { id: b.dataset.vapdf }, b.dataset.nr+'.pdf')));
    const bew = el.querySelector('#vaGegevens'), w = id => el.querySelector(id).value.trim();
    if (bew) bew.addEventListener('click', async () => {
      bew.disabled = true;
      try {
        vaData = await API.call('/supplier/verkoopafspraak/factuurgegevens', { naam: w('#vaNaam'), adres: w('#vaAdres'), plaats: w('#vaPlaats'), btwNummer: w('#vaBtw') });
        vaMsg = T('va.f.klaar','De factuurgegevens zijn bewaard.');
        renderStation();
      } catch(e){ bew.disabled = false; toast(e.message); }
    });
    const g = el.querySelector('#vaGo'); if (!g) return;
    g.addEventListener('click', async () => {
      if (g.disabled) return;
      if (!el.querySelector('#vaLand').value) return toast(T('va.kiesland','Kies eerst het land van vestiging.'));
      if (!el.querySelector('#vaOk').checked) return toast(T('va.vink','Zet eerst het vinkje bij uw akkoord.'));
      g.disabled = true;
      try {
        vaData = await API.call('/supplier/verkoopafspraak/aanvaard', { versie: vaData.versie, land: el.querySelector('#vaLand').value, akkoord: true });
        vaMsg = T('va.klaar','De verkoopafspraak geldt vanaf nu voor nieuwe verkopen.');
        renderStation();
      } catch(e){ g.disabled = false; toast(e.message); }
    });
  }
  // het vakwerk-dashboard (dienstverlenende genres): vandaag-bord, aanvragen, KPI's en AI
  let vakData = null, vakBusy = false, vakAiMsg = '', vakAiBusy = false, vakUren = null, vakPro = null;
  async function laadVakwerk(){
    if (vakBusy) return;
    vakBusy = true;
    try { vakData = await API.call('/supplier/vak/bord', {}); }
    catch(e){ vakData = { error: e.message }; }
    try { vakUren = (await API.call('/supplier/vak/uren', {})).uren; } catch(e){ vakUren = null; }
    // de pro-laag: offertes, klantenboek, werkbonnen en onderhoud
    try { vakPro = await API.call('/supplier/vak/pro', {}); } catch(e){ vakPro = null; }
    vakBusy = false;
    renderStation();
  }
  // ritgeschiedenis komt gepagineerd van de server (schaalvast bij miljoenen ritten)
  let histData = null, histPage = 1, histQ = '', histBusy = false;
  async function laadHistorie(){
    if (histBusy) return;
    histBusy = true;
    try { histData = await API.call('/supplier/ride/history', { page: histPage, q: histQ }); }
    catch(e){ histData = { items: [], total: 0, page: 1, pages: 1, omzet: 0 }; }
    histBusy = false;
    renderStation();
  }
  function renderKantoor(){
    // Elk bedrijf heeft HR en Marketing; de rest van de secties hangt af van
    // de sector: horeca beheert de kaart en events, een hotel de kamers en
    // minibar, een appartement de deuren, vervoer de prijzen aan RTG.
    const type = (S && S.type) || 'restaurant';
    const horeca = ['restaurant','bar','club'].includes(type);
    const secs = [
      ['bo','\uD83D\uDCCA',T('kt.bo','Backoffice')],
      ['fin','\uD83D\uDCDA',T('kt.fin','Boekhouding')],
      ['hr','\uD83D\uDC65',T('kt.hr','HR & team')],
      // hosts horen bij de leveranciers: elke zaak host op RTG Thuis
      ['thuis','\u2302',T('kt.thuis','RTG Thuis')],
      // de werkvloer: het andere scherm, de tafellijst en de checklijsten
      ['werkvloer','\u21C4',T('kt.werkvloer','Werkvloer')]
    ];
    if (horeca) secs.push(
      ['keuken','\uD83D\uDD25',T('kt.keuken','Keuken')],
      ['bar','\uD83C\uDF78','Bar'],
      ['bediening','\uD83E\uDDFE',T('kt.bediening','Bediening')],
      ['events','\uD83C\uDF9F','Events']
    );
    if (type === 'hotel') secs.push(
      ['kamers','\uD83D\uDECF',T('kt.kamers','Kamers')],
      ['minibar','\uD83E\uDDCA','Minibar']
    );
    if (type === 'apartment' || type === 'villa') secs.push(
      ['kamers','\uD83C\uDFE1',T('kt.units','Verblijven')],
      ['deuren','\uD83D\uDEAA',T('kt.deuren','Deuren')]
    );
/* de secties van een taxi- of jetzaak */
    if (type === 'taxi' || type === 'jet') secs.push(
      ['ritten','\uD83D\uDDFA',T('kt.ritten','Ritten')],
      ['historie','\uD83D\uDCD2',T('kt.historie','Historie')],
      ['vloot', type==='jet' ? '\u2708\uFE0F' : '\uD83D\uDE98', T('kt.vloot','Vloot')],
      ['tarief','\uD83E\uDDEE',T('kt.tarief','Tarief')],
      ['prijzen','\uD83D\uDCB6',T('kt.prijzen','Prijzen')]
    );
    // de dienstverlenende genres (zelfstandige, privechef, wellness en de
    // vakmannen-golf) krijgen hun eigen vandaag-bord en aanbodbeheer
    if (['zzp','chef','wellness','bouw','autogarage','schoonmaak','hovenier','wasserij',
      'rijschool','dierenarts','tandarts','fotograaf','verhuizer','ithulp'].includes(type)) secs.push(
      ['vandaag','\u2600\uFE0F',T('kt.vandaag','Vandaag')],
      ['diensten','\uD83D\uDDC2\uFE0F',T('kt.diensten','Aanbod')]
    );
    secs.push(['reiscontracten', '', 'Reisopdrachten']);
    secs.push(['marketing','\uD83D\uDCE3','Marketing']);
    /* TREASURY voor elke zaak, ongeacht genre. Geld dat binnenkomt is niet
       hetzelfde als geld dat van u is: er zit btw in en er komt een loonrun aan.
       Dat geldt voor een taxibedrijf net zo hard als voor een restaurant, dus
       deze sectie hangt niet aan een genre. */
    secs.push(['treasury','\u25C8',T('kt.treasury','Treasury')]);
    if (!secs.some(s2 => s2[0] === kantoorSec)) kantoorSec = 'bo';
    let html = '<div class="st-chips">'+secs.map(s2 =>
      '<button data-ksec="'+s2[0]+'"'+(kantoorSec===s2[0]?' class="on"':'')+'>'+s2[1]+' '+s2[2]+'</button>').join('')+'</div>';
    if (kantoorMsg){ html += '<div class="tkc s-9ncju4">'+kantoorMsg+'</div>'; }
    if (kantoorSec === 'reiscontracten') {
      if (type === 'reisbureau') html += '<div class="tkc h-volbreed" id="zaakReisContracten"></div>';
      html += '<div class="tkc h-volbreed" id="zaakReisOpdrachten"></div>';
    }
/* de eigen backoffice van de zaak */
    if (kantoorSec === 'bo'){
      // de eigen backoffice van de zaak, met dezelfde patronen als het
      // RTG-controlecentrum maar dan uitsluitend over dit bedrijf
      if (!boData){
        laadBackoffice();
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.bo','Backoffice')+'</h3><div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
      } else if (boData.error){
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.bo','Backoffice')+'</h3><div class="tkc-who">'+boData.error+'</div></div>';
      } else {
        const b = boData;
        html += '<div class="tkc h-volbreed">'+
          '<div class="s-1gyqkqu">'+
          [[T('bz.today','Omzet vandaag'), eur(b.stats.omzetVandaag)],
           [T('bz.trans','Transacties'), b.stats.transactiesVandaag],
           [T('bz.kassa','Waarvan kassa'), eur(b.stats.kassaVandaag)],
           [T('bz.week','Weekomzet'), eur(b.stats.omzetWeek)],
           [T('bz.binnen','Nu ingeklokt'), b.stats.binnenNu],
           [T('bz.acties','Open acties'), b.stats.openActies]]
          .map(x => '<div class="s-yabwgt">'+
            '<div class="s-1pbo3xb">'+x[0]+'</div>'+
            '<div class="s-ifv4d7">'+x[1]+'</div></div>').join('')+'</div>'+
          '<div class="tkc-who h-mt50">'+T('bz.nulcom','Wat RTG inhoudt, staat bij Boekhouding in uw verkoopafspraak. Bij RTG Pay gaat ook het tarief van de betaaldienst eraf.')+'</div>'+
          '<div class="s-zuehxw">'+
          '<button class="obtn" id="boBrief">'+T('bz.brief','Dagbriefing')+'</button>'+
          '<button class="obtn ghost" id="boRapport">'+T('z3.rapport','Weekrapport')+' (print)</button>'+
          '<button class="obtn ghost" id="boPresent">'+T('z3.pres','Presentatie')+'</button></div>'+
          '<div id="boBriefTxt" style="display:none;border:1px solid var(--gold);border-radius:0;padding:0.7rem 0.9rem;font-size:0.82rem;line-height:1.6;"></div></div>';
        // de kantoorvleugel: de week als 3D-skyline op de huiseigen Drie-motor
        html += '<div class="tkc h-volbreed" id="zaak3dKaart"><h3>'+T('z3.h','De zaak in 3D')+'</h3>'+
          '<canvas id="zaak3d" class="s-10g6mn8" aria-label="'+T('z3.aria','Een draaibare 3D-skyline van uw omzet per dag: hoe hoger het blok, hoe meer omzet; vandaag in bordeaux en een gouden pin op de beste dag.')+'"></canvas>'+
          '<div class="tkc-who" id="zaak3dUitleg"></div></div>';
        html += '<div class="tkc h-volbreed"><h3>'+T('bz.actie','Actiecentrum van de zaak')+'</h3>'+
          (b.alerts.length ? b.alerts.map(a =>
            '<div class="st-row"><span>'+(a.level==='rood'?'':a.level==='amber'?'':'')+' '+a.text+'</span></div>').join('')
            : '<div class="tkc-who">✓ '+T('bz.niks','Alles loopt. Vastgelopen bestellingen, wachtende gasten en open personeelszaken verschijnen hier vanzelf.')+'</div>')+'</div>';
        // de voorspeller: eerlijk vooruitkijken op basis van het eigen ritme
        if (vwData && vwData.ok){
          const m = vwData.morgen;
          html += '<div class="tkc h-volbreed"><h3>'+T('vw.h','Verwachting voor morgen')+'</h3>'+
            (m
              ? '<div class="tkc-who">'+T('vw.d','Op basis van uw eigen ritme van de afgelopen weken')+' ('+vwData.weken+' '+T('vw.weken','weken geschiedenis')+'): '+
                  '<b>'+m.verwachtTransacties+'</b> '+T('vw.trans','transacties')+' · <b>'+eur(m.verwachtCenten)+'</b> '+T('vw.omzet','omzet')+' ('+m.dagNaam+').'+
                  (m.drukUren.length ? ' '+T('vw.druk','Drukste uren')+': '+m.drukUren.map(u => u.uur+':00').join(', ')+'.' : '')+
                  ((vwData.vasteGasten||[]).length ? ' '+T('vw.gast','Vaste gasten')+': '+vwData.vasteGasten.map(g => g.codenaam).join(', ')+'.' : '')+
                  (m.advies ? '<br>'+m.advies : '')+
                  (m.bevoorrading ? '<br>'+m.bevoorrading : '')+'</div>'
              : '<div class="tkc-who">'+(vwData.uitleg||'')+'</div>')+'</div>';
        }
        // synergie: samen met andere zaken deals en hele pakketten maken
        const mijnCode = (S && S.code) || '';
        const synDeals = (synData && synData.deals) || [];
        const kansen = (vwData && vwData.dealkansen) || [];
        html += '<div class="tkc h-volbreed"><h3>'+T('sy.h','Synergie: samen deals maken')+'</h3>'+
          '<div class="tkc-who">'+T('sy.d','Stel met een andere RTG-zaak een pakket samen met een prijs; elke deelnemer tekent voor zijn aandeel en pas dan staat het live voor leden. RTG Pay splitst elke aankoop exact volgens de afspraak.')+'</div>'+
          kansen.map((k,i) =>
            '<div class="st-row"><span>'+esc(k.tekst)+
              '<span class="sub">'+T('sy.kans','Voorstel van de dealvinder')+': <b>'+esc(k.voorstel.naam)+'</b> · '+eur(k.voorstel.prijsCenten)+
              ' ('+k.voorstel.aandelen.map(a => eur(a.centen)).join(' / ')+', 10% '+T('sy.voordeel','pakketvoordeel')+')</span></span>'+
            '<button class="obtn" data-synkans="'+i+'">'+T('sy.stel','Stel voor')+'</button></div>').join('')+
          synDeals.slice(0,6).map(d => {
/* de aandelen in een deal, en wie akkoord is */
            const mij = d.aandelen.find(a => a.code === mijnCode) || {};
            return '<div class="st-row"><span><b>'+esc(d.naam)+'</b> · '+eur(d.prijsCenten)+
              '<span class="sub">'+d.aandelen.map(a => esc(a.naam)+' '+eur(a.centen)+(a.akkoord?' ✓':' …')).join(' + ')+
              ' · status: '+esc(d.status)+'</span></span>'+
              (d.status === 'voorstel' && !mij.akkoord
                ? '<span><button class="obtn" data-synja="'+d.id+'">✓ '+T('sy.teken','Teken')+'</button> '+
                  '<button class="obtn ghost" data-synnee="'+d.id+'">✕</button></span>'
                : (d.status !== 'gestopt' ? '<button class="obtn ghost" data-synstop="'+d.id+'">'+T('sy.stop','Stop')+'</button>' : ''))+
              '</div>';
          }).join('')+
          '<div class="s-12ib2j6">'+
            '<input id="synNaam" placeholder="'+T('sy.naam','Naam van de deal')+'" class="s-bgva62">'+
            '<input id="synPartner" placeholder="'+T('sy.partner','Partnercode (bijv. SAKURA)')+'" class="s-jwsivx">'+
            '<input id="synPrijs" inputmode="decimal" placeholder="'+T('sy.prijs','Totaal EUR')+'" class="s-1lkmfch">'+
            '<input id="synMijn" inputmode="decimal" placeholder="'+T('sy.mijn','Mijn deel EUR')+'" class="s-1lkmfch">'+
            '<button class="obtn" id="synMaak">'+T('sy.maak','Stel voor')+'</button></div></div>';
        // baas over uw zaak: elke functie aan of uit; alleen app-betalen heeft
        // bewust geen knop, wel kiest u het moment (vooraf of achteraf)
        const caps2 = (S && S.caps) || [];
        const inst = state.settings || {};
        const optAan = k => !inst.opties || inst.opties[k] !== false;
        const rijen = [];
        if (caps2.includes('menu') || caps2.includes('rooms')){
          rijen.push(['ordersOpen', T('sw.orders','Bestellen via de app'), T('sw.orders.s','Leden kunnen bij u bestellen'), inst.ordersOpen !== false]);
          rijen.push(['reservationsOpen', T('sw.res','Reserveringen'), T('sw.res.s','Nieuwe reserveringen aannemen'), inst.reservationsOpen !== false]);
        }
        rijen.push(['betaalVooraf', T('sw.vooraf','Vooraf betalen'), T('sw.vooraf.s','Uit = gasten betalen achteraf. Betalen zelf gaat altijd via de app.'), optAan('betaalVooraf')]);
        rijen.push(['gastchat', T('sw.chat','Gastchat'), T('sw.chat.s','Gasten kunnen uw team berichten sturen'), optAan('gastchat')]);
        if (caps2.includes('rides')) rijen.push(['ritten', T('sw.ritten','Ritaanvragen'), T('sw.ritten.s','Nieuwe ritten aannemen via de app'), optAan('ritten')]);
        if (caps2.includes('doors')) rijen.push(['deurenGast', T('sw.deuren','Digitale gastsleutel'), T('sw.deuren.s','Gearriveerde gasten openen zelf de voordeur'), optAan('deurenGast')]);
        if (horeca) rijen.push(['events', T('sw.events','Event-aanmeldingen'), T('sw.events.s','Leden kunnen zich aanmelden voor uw events'), optAan('events')]);
        const swRows = rijen.map(r =>
          '<div class="st-row"><span>'+r[1]+'<span class="sub">'+r[2]+'</span></span>'+
          '<button class="obtn'+(r[3]?' primary':' warn')+'" data-kopt="'+r[0]+'" data-val="'+(r[3]?'0':'1')+'">'+(r[3]?T('sw.aan','Aan'):T('sw.uit','Uit'))+'</button></div>').join('');
        html += '<div class="tkc h-volbreed"><h3>'+T('sw.h','Baas over uw zaak')+'</h3>'+
          '<div class="tkc-who">'+T('sw.s','Zet elke functie aan of uit wanneer u dat wilt. Alleen betalen via de app staat altijd aan; het moment (vooraf of achteraf) bepaalt u zelf.')+'</div>'+
          funcBlok(T('sw.blok','Schakelaars'), rijen.map(r => ({ aan: r[3] })), swRows)+
          '<div class="st-row"><span>'+T('sw.apppay','Betalen via de app')+'<span class="sub">'+T('sw.apppay.s','Vast onderdeel van elk RTG-partnerschap')+'</span></span>'+
          '<span class="pill klaar">'+T('sw.altijd','Altijd aan')+'</span></div></div>';
        html += werkvensterBlokHtml(inst);
        const maxD = Math.max.apply(null, b.week.map(d => d.omzet).concat([1]));
        html += '<div class="tkc"><h3>'+T('bz.weekh','Omzet per dag')+'</h3>'+
          '<div class="s-2wkit8">'+
          b.week.map((d, i) =>
            '<div class="s-22kawz">'+
            '<span class="s-1nccjyo">'+(d.omzet?eur(d.omzet):'·')+'</span>'+
            '<i style="display:block;width:100%;max-width:32px;border-radius:0;min-height:2px;height:'+Math.max(2, Math.round(d.omzet/maxD*70))+'%;background:'+(i===6?'var(--burgundy)':'var(--gold)')+';"></i>'+
            '<span class="s-179p4gf">'+d.label+'</span></div>').join('')+'</div></div>';
        html += '<div class="tkc"><h3>'+T('bz.top','Toppers')+'</h3>'+
          (b.toppers.length ? b.toppers.map((t2, i) =>
            '<div class="st-row"><span>'+(['','',''][i]||'')+' '+t2.naam+'<span class="sub">'+t2.aantal+'x '+T('bz.verkocht','verkocht')+'</span></span><b class="s-12itpbj">'+eur(t2.omzet)+'</b></div>').join('')
            : '<div class="tkc-who">'+T('bz.geentop','Nog geen verkopen. Zodra er via de app of de kassa verkocht wordt, staan de toppers hier.')+'</div>')+'</div>';
      }
    }
/* de boekhouding van de zaak: btw, personeelskosten en cadeaukaarten */
    if (kantoorSec === 'fin'){
      // de boekhouding van de zaak: btw per genre, personeelskosten uit de
      // klokuren en een boekhoudkundig correcte cadeaukaartenadministratie
      if (!finData){
        laadFinance();
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.fin','Boekhouding')+'</h3><div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
      } else if (finData.error){
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.fin','Boekhouding')+'</h3><div class="tkc-who">'+finData.error+'</div></div>';
      } else {
        const f = finData;
        if (finMsg){ html += '<div class="tkc s-9ncju4">'+finMsg+'</div>'; }
        // De onderste streep bovenaan: wat blijft er deze maand over? Omzet min de
        // af te dragen btw, de loonkosten en de commissie volgens de verkoopafspraak.
        const omzetMaand = (f.btw || []).reduce((s2, r) => s2 + (r.omzet || 0), 0);
        const loonTot = (f.personeel && f.personeel.totaal) || 0;
        const comMaand = ((f.commissie || {}).commissieCenten || 0) / 100;
        const nettoOver = Math.round((omzetMaand - (f.btwTotaal || 0) - loonTot - comMaand) * 100) / 100;
        html += '<div class="tkc s-9ncju4"><h3>'+T('fn.netto','Wat u overhoudt')+' ('+f.maand+')</h3>'+
          '<div class="st-row"><span>'+T('fn.omzetmaand','Omzet deze maand')+'<span class="sub">'+T('fn.nulcom','voor aftrek van RTG-commissie')+'</span></span><b>'+eur(omzetMaand)+'</b></div>'+
          '<div class="st-row"><span>'+T('fn.minbtw','Af te dragen btw')+'</span><b class="s-popvjv">- '+eur(f.btwTotaal || 0)+'</b></div>'+
          '<div class="st-row"><span>'+T('fn.minloon','Loonkosten')+'</span><b class="s-popvjv">- '+eur(loonTot)+'</b></div>'+
          (f.commissie ? '<div class="st-row"><span>'+T('fn.mincom','RTG-commissie')+'<span class="sub">'+T('fn.mincom.s','zonder btw')+'</span></span><b class="s-popvjv">- '+eur(comMaand)+'</b></div>' : '')+
          '<div class="st-row" style="border-top:1px solid var(--line);"><span><b>'+T('fn.overhoudt','Blijft over (indicatie)')+'</b></span><b class="s-hmoqdt">'+eur(nettoOver)+'</b></div>'+
          '<div class="tkc-who">'+T('fn.netto.s','Indicatie vóór inkoop, huur en overige kosten. Bij RTG Pay gaat ook het tarief van de betaaldienst eraf.')+'</div>'+
          '<div class="s-1cjkjh8">'+
          '<button class="obtn" id="fnPdf">⤓ '+T('fn.exportpdf','Overzicht (PDF)')+'</button>'+
          '<button class="obtn" id="fnCsv">⤓ '+T('fn.exportcsv','Boekhouding (CSV)')+'</button></div></div>';
        html += '<div class="tkc h-volbreed"><h3>'+T('fn.land','Land & uurloon')+'</h3>'+
          '<div class="tkc-who">'+T('fn.land.s','Het land bepaalt de btw-tarieven, werkgeverslasten en aangifteregels; het uurloon voedt de personeelskosten.')+'</div>'+
          '<div class="s-ve9i1u">'+
          '<select class="st-in s-7tta5" id="fnLand">'+f.landen.map(l=>'<option value="'+l.code+'"'+(l.code===f.land?' selected':'')+'>'+l.naam+'</option>').join('')+'</select>'+
          '<input class="st-in s-jwrt7e" id="fnUur" type="number" step="0.5" value="'+(f.personeel.uurloon||'')+'" placeholder="€/uur">'+
          '<button class="obtn primary" id="fnSave">'+T('fn.save','Opslaan')+'</button></div></div>';
        html += '<div class="tkc"><h3>'+T('fn.btw','Btw deze maand')+' ('+f.maand+')</h3>'+
          (f.btw.length ? f.btw.map(r =>
            '<div class="st-row"><span>'+r.label+'<span class="sub">'+T('fn.omzet','omzet')+' '+eur(r.omzet)+' · '+T('fn.grondslag','grondslag')+' '+eur(r.grondslag)+' · '+r.tarief+'%</span></span>'+
            '<b class="s-12itpbj">'+eur(r.btw)+'</b></div>').join('')
            : '<div class="tkc-who">'+T('fn.geenomzet','Nog geen omzet deze maand.')+'</div>')+
          '<div class="st-row" style="border-top:1px solid var(--line);"><span><b>'+T('fn.afdragen','Af te dragen btw')+'</b></span><b class="s-12itpbj">'+eur(f.btwTotaal)+'</b></div></div>';
        html += afspraakKaart(); // zie leverancier-12a4.js
        html += btwKaart(); // de aangifte zelf; zie leverancier-12a.js
        html += '<div class="tkc"><h3>'+T('fn.personeel','Personeelskosten')+' ('+f.maand+')</h3>'+
          '<div class="st-row"><span>'+T('fn.uren','Geklokte uren')+(f.personeel.uurloon ? ' × € '+f.personeel.uurloon : ' · '+T('fn.geenuur','vul eerst een uurloon in'))+'<span class="sub">'+f.personeel.uren+' '+T('fn.uur','uur')+'</span></span><b>'+eur(f.personeel.bruto)+'</b></div>'+
          '<div class="st-row"><span>'+T('fn.lasten','Werkgeverslasten')+'<span class="sub">~'+f.personeel.lastenPct+'% ('+f.landNaam+')</span></span><b>'+eur(f.personeel.lasten)+'</b></div>'+
          (f.personeel.vakantiegeld ? '<div class="st-row"><span>'+T('fn.vak','Vakantiegeldreserve')+'<span class="sub">'+f.personeel.vakantiegeldPct+'%</span></span><b>'+eur(f.personeel.vakantiegeld)+'</b></div>' : '')+
          '<div class="st-row" style="border-top:1px solid var(--line);"><span><b>'+T('fn.totaal','Totale loonkosten')+'</b></span><b class="s-12itpbj">'+eur(f.personeel.totaal)+'</b></div>'+
          '<div class="tkc-who">'+T('fn.minuur','Indicatie minimumuurloon')+': € '+f.personeel.uurloonMin+'</div></div>';
        html += '<div class="tkc h-volbreed"><h3>'+T('fn.gc','Cadeaukaarten')+'</h3>'+
          '<div class="st-row"><span>'+T('fn.gcverkocht','Verkocht deze maand')+'<span class="sub">'+T('fn.gcv.s','nog geen omzet, geen btw')+'</span></span><b>'+eur(f.giftcards.verkocht)+'</b></div>'+
          '<div class="st-row"><span>'+T('fn.gcin','Ingewisseld deze maand')+'<span class="sub">'+T('fn.gci.s','omzet + btw-moment')+'</span></span><b>'+eur(f.giftcards.ingewisseld)+'</b></div>'+
          '<div class="st-row"><span>'+T('fn.gcopen','Openstaand saldo')+'<span class="sub">'+T('fn.gco.s','verplichting op de balans')+' · '+f.giftcards.aantal+' '+T('fn.kaarten','kaart(en)')+'</span></span><b class="s-12itpbj">'+eur(f.giftcards.open)+'</b></div>'+
          '<div class="s-1cjjwhp">'+
          '<input class="st-in s-jwrt7e" id="gcBedrag" type="number" placeholder="€ 50">'+
          '<button class="obtn primary" id="gcSell">'+T('fn.gcsell','Verkoop kaart')+'</button></div>'+
          '<div class="s-d4ljwg">'+
          '<input class="st-in s-7tta5" id="gcCode" placeholder="GC-XXXX-XXXX-…">'+
          '<input class="st-in s-jwr67v" id="gcInBedrag" type="number" placeholder="€">'+
          '<button class="obtn" id="gcRedeem">'+T('fn.gcredeem','In te wisselen')+'</button></div></div>';
        html += '<div class="tkc"><h3>'+T('fn.regels','Regels in ')+f.landNaam+'</h3>'+
          f.regels.map(r => '<div class="tkc-who s-15vclsu">• '+r+'</div>').join('')+'</div>';
        // de zakelijke rekening van de zaak bij RTG Rekening: opent zichzelf bij het
        // eerste bezoek van de manager (gratis, hoort bij het financiele hart)
        if (!zakData && !zakBusy){
          zakBusy = true;
          API.call('/supplier/bank/zakelijk', {}).then(d => { zakData = d; zakBusy = false; renderStation(); })
            .catch(e => { zakData = { error: e.message }; zakBusy = false; renderStation(); });
        }
        html += '<div class="tkc h-volbreed"><h3>'+T('fn.zak','Zakelijke rekening (RTG Rekening)')+'</h3>'+
          (!zakData ? '<div class="tkc-who">'+T('kt.laden','Laden...')+'</div>'
           : zakData.error ? '<div class="tkc-who">'+zakData.error+'</div>'
           : '<div class="st-row"><span>'+escT(zakData.rekening.naam)+'<span class="sub">'+escT(zakData.rekening.iban)+'</span></span>'+
             '<b class="s-12itpbj">'+eur((zakData.saldoCenten||0)/100)+'</b></div>'+
             ((zakData.afschrift||[]).slice(0,6).map(r=>'<div class="st-row"><span class="sub">'+escT(r.oms||r.soort)+'</span><span class="sub">'+(r.af?'− ':'+ ')+eur(r.centen/100)+'</span></div>').join('')||'<div class="tkc-who">'+T('fn.zak.leeg','Nog geen boekingen.')+'</div>')+
             '<div class="tkc-who">'+T('fn.zak.s','Hoort gratis bij het financiele hart: elke zaak bankiert onder de eigen vlag, naast de betalingen die via de kaart-rails lopen.')+'</div>')+
          '</div>';
        html += '<div class="tkc h-volbreed"><h3>'+T('fn.ai','AI-boekhouder')+'</h3>'+
          '<div class="tkc-who">'+T('fn.ai.s2','Kent uw branche, uw cijfers en de regels. Stel een vraag, of laat hem u proactief bijsturen met adviezen op uw eigen cijfers.')+'</div>'+
          '<div id="accVragen" class="s-v5wsc3"></div>'+
          '<div class="row-gap"><input class="st-in h-flex1" id="accQ" placeholder="'+T('fn.ai.ph','Bijv. hoeveel btw draag ik deze maand af?')+'">'+
          '<button class="obtn primary" id="accGo">'+T('fn.vraag','Vraag')+'</button></div>'+
          '<div id="accA" style="display:'+(accAntwoord?'block':'none')+';border:1px solid var(--gold);border-radius:0;padding:0.7rem 0.9rem;font-size:0.82rem;line-height:1.6;margin-top:0.5rem;">'+accAntwoord+'</div>'+
          '<button class="obtn h-mt60" id="accAdvies">'+T('fn.adviezen','Stuur mij bij, geef adviezen')+'</button>'+
          '<div id="accAdv"></div></div>';
      }
    }
/* het thuiskantoor: de zaak als host op RTG Thuis */
    if (kantoorSec === 'thuis'){
      // het THUIS-KANTOOR: de zaak als host op RTG Thuis (verhuur onder de
      // zaaknaam) -- dashboard, aanvragen, aanbod, prijsadvies en blokkades
      if (!thuisData){
        if (!thuisBusy){
          thuisBusy = true;
          Promise.all([API.call('/supplier/thuis/bord', {}), API.call('/supplier/thuis/huizen', {}), API.call('/supplier/thuis/zakelijkbord', {})])
            .then(function(u){ thuisData = { bord: u[0], huizen: u[1].huizen, z: u[2] }; })
            .catch(function(e){ thuisData = { error: e.message }; })
            .then(function(){ thuisBusy = false; renderStation(); });
        }
        html += '<div class="tkc h-volbreed"><h3>'+T('th.kop','RTG Thuis')+'</h3><div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
      } else if (thuisData.error){
        html += '<div class="tkc h-volbreed"><h3>'+T('th.kop','RTG Thuis')+'</h3><div class="tkc-who">'+thuisData.error+'</div></div>';
      } else {
        const bord = thuisData.bord;
        html += '<div class="tkc s-9ncju4"><h3>'+T('th.bord','Het host-dashboard')+'</h3>'+
          '<div class="st-row"><span>'+T('th.live','Huizen live')+'</span><b>'+bord.live+' / '+bord.huizen+'</b></div>'+
          '<div class="st-row"><span>'+T('th.ink','Inkomsten (afgeronde verblijven)')+'</span><b class="s-12itpbj">'+eur(bord.inkomstenTotaal)+'</b></div>'+
          '<div class="st-row"><span>'+T('th.bez','Bezetting komende 30 dagen')+'</span><b>'+bord.bezettingPct+'%</b></div>'+
          '<div class="st-row"><span>Superhost</span><b>'+(bord.superhost ? '★ '+T('th.ja','ja') : T('th.nog','nog niet (3 verblijven, gemiddeld 4,8+)'))+'</b></div>'+
          '<div class="tkc-who">'+(bord.vast ? T('th.vast','Staat vast bij RTG')+': '+eur(bord.vast)+'. ' : '')+(bord.viaRtg === false ? T('th.rtgdicht','Betalen via RTG kan nog niet. Spreek de betaling zelf af met uw gast. Gasten zien uw zaaknaam als host.') : T('th.viartg','Uw gast betaalt vooraf via RTG Pay. Het geld komt 1 dag na vertrek op uw zaaksaldo, als er geen klacht openstaat. RTG houdt 0% in. Gasten zien uw zaaknaam als host.'))+'</div></div>';
        html += '<div class="tkc h-volbreed"><h3>'+T('th.aanvragen','Aanvragen')+' ('+bord.aanvragen.length+')</h3>'+
          (bord.aanvragen.length ? bord.aanvragen.map(function(a){
            return '<div class="st-row"><span><b>'+escT(a.titel)+'</b> · '+escT(a.van)+' → '+escT(a.tot)+' · '+a.gasten+' '+T('th.gasten','gasten')+
              '<span class="sub">'+T('th.gast','gast')+' '+escT(a.gast)+(a.gastRating ? ' · ★ '+a.gastRating : '')+' · '+eur(a.prijsopbouw.totaal)+'</span></span>'+
              '<span><button class="obtn primary" data-thok="'+escT(a.ref)+'">'+T('th.ok','Accepteer')+'</button> <button class="obtn" data-thnee="'+escT(a.ref)+'">'+T('th.nee','Wijs af')+'</button></span></div>';
          }).join('') : '<div class="tkc-who">'+T('th.geenaanvr','Geen openstaande aanvragen.')+'</div>')+'</div>';
        html += '<div class="tkc h-volbreed"><h3>'+T('th.komend','Komende en lopende verblijven')+'</h3>'+
          (bord.komend.length ? bord.komend.map(function(k){
            return '<div class="st-row"><span>'+escT(k.titel)+' · '+escT(k.van)+' → '+escT(k.tot)+'<span class="sub">'+escT(k.status === 'wacht-op-betaling' ? T('th.wacht','wacht op betaling') : k.status)+' · '+T('th.gast','gast')+' '+escT(k.gast)+
                (k.geld && k.geld.vast ? ' · '+eur(k.geld.vast)+' '+(k.geld.klacht ? T('th.klacht','staat vast tot RTG over een klacht beslist') : T('th.tot','staat vast tot')+' '+escT(k.geld.vrijVanaf)) : '')+'</span></span>'+
              (k.status === 'ingecheckt' ? '<button class="obtn" data-thuit="'+escT(k.ref)+'">'+T('th.uit','Check uit')+'</button>' : '')+
              (k.status === 'bevestigd' || k.status === 'wacht-op-betaling' ? '<span>'+(k.status === 'bevestigd' && k.tot <= new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date()) ? '<button class="obtn" data-thrond="'+escT(k.ref)+'">'+T('th.rondaf','Afronden')+'</button> ' : '')+
                '<button class="obtn warn" data-thweg="'+escT(k.ref)+'">'+T('th.weg','Annuleer')+'</button></span>' : '')+'</div>';
          }).join('') : '<div class="tkc-who">'+T('th.geenkomend','Nog niets geboekt.')+'</div>')+'</div>';
        /* de commerciele tak: wat een zaak anders maakt dan een prive-host --
           logies-btw uit de landtabel, langverblijf, factuur en de commissie */
        const zb = thuisData.z || {};
        const zHuizen = zb.huizen || [];
        const zVan = function(id){ for (var i=0;i<zHuizen.length;i++) if (zHuizen[i].id === id) return zHuizen[i]; return null; };
        html += '<div class="tkc s-9ncju4"><h3>'+T('th.zkop','De commerciele tak')+'</h3>'+
          '<div class="st-row"><span>'+T('th.zport','Commercieel aanbod (live)')+'</span><b>'+((zb.portefeuille||{}).live||0)+' / '+((zb.portefeuille||{}).commercieel||0)+'</b></div>'+
          '<div class="st-row"><span>'+T('th.zverb','Afgeronde verblijven')+'</span><b>'+(zb.verblijven||0)+' · '+(zb.nachten||0)+' '+T('th.znachten','nachten')+'</b></div>'+
          '<div class="st-row"><span>'+T('th.zomzet','Omzet exclusief btw')+'</span><b>'+eur(zb.omzetExclBtw||0)+'</b></div>'+
          '<div class="st-row"><span>'+T('th.zbtw','Logies-btw af te dragen')+'</span><b>'+eur(zb.btwAfTeDragen||0)+'</b></div>'+
          '<div class="st-row"><span>'+T('th.zcomm','Partnercommissie')+' ('+(zb.commissiePct||0)+'%)</span><b>'+eur(zb.commissie||0)+'</b></div>'+
          '<div class="st-row"><span>'+T('th.znetto','Na commissie, exclusief btw')+'</span><b class="s-12itpbj">'+eur(zb.nettoUitbetaling||0)+'</b></div>'+
          '<div class="tkc-who">'+escT(zb.uitleg || T('th.zuit','Zet een huis commercieel om er beroepsmatig mee te verhuren: logies-btw uit de landtabel, langverblijf op maandtarief en een kostenplaats bij de boeking.'))+'</div></div>';
        html += '<div class="tkc h-volbreed"><h3>'+T('th.huizen','Ons aanbod op RTG Thuis')+'</h3>'+
          (thuisData.huizen.length ? thuisData.huizen.map(function(h){
            const zk = zVan(h.id);
            return '<div class="st-row"><span><b>'+escT(h.titel)+'</b> · '+escT(h.plaats)+' · '+eur(h.prijs)+'/'+T('th.nacht','nacht')+
              (h.rating.sterren ? ' · ★ '+h.rating.sterren : '')+(h.live ? '' : ' · '+T('th.pauze','gepauzeerd'))+
              (zk ? ' · <span class="s-12itpbj">'+T('th.zcom','commercieel')+' · btw '+zk.btwPct+'%'+(zk.zakelijk.maandprijs?' · '+eur(zk.zakelijk.maandprijs)+'/'+T('th.zmaand','maand'):'')+'</span>' : '')+
              '<span class="sub" data-thadvuit="'+escT(h.id)+'">'+(h.instant?T('th.instant','instant boeken'):T('th.opaanvraag','op aanvraag'))+(h.keyless?' · keyless':'')+'</span></span>'+
              '<span><button class="obtn" data-thzak="'+escT(h.id)+'" data-thzaan="'+(zk?'1':'0')+'">'+(zk?T('th.zuitzet','Terug naar prive'):T('th.zaanzet','Maak commercieel'))+'</button> '+
              '<button class="obtn" data-thadv="'+escT(h.id)+'">'+T('th.advies','AI-prijsadvies')+'</button> <button class="obtn" data-thblok="'+escT(h.id)+'">'+T('th.blok','Blokkeer')+'</button></span></div>';
          }).join('') : '<div class="tkc-who">'+T('th.geenhuizen','Nog geen huizen; zet er hieronder een live.')+'</div>')+'</div>';
        html += '<div class="tkc h-volbreed"><h3>'+T('th.nieuw','Zet een huis live (manager)')+'</h3>'+
          '<div class="s-11bcvsg">'+
          '<input class="st-in s-7v397" id="thTitel" placeholder="'+T('th.titel','Titel')+'">'+
          '<input class="st-in s-1cv6gu6" id="thPlaats" placeholder="'+T('th.plaats','Plaats')+'">'+
          '<select class="st-in s-1cv6gu6" id="thType"><option value="villa">Villa</option><option value="appartement">Appartement</option><option value="huis">Huis</option><option value="kamer">'+T('th.kamer','Privekamer')+'</option><option value="boot">'+T('th.boot','Woonboot')+'</option><option value="natuur">'+T('th.natuur','Natuurhuisje')+'</option></select>'+
          '<input class="st-in s-jwrt7e" id="thPrijs" type="number" min="1" value="150" placeholder="€/'+T('th.nacht','nacht')+'">'+
          '<input class="st-in s-jwr67v" id="thGasten" type="number" min="1" max="20" value="4" placeholder="'+T('th.gasten','gasten')+'">'+
          '<label class="s-lxvf9b"><input type="checkbox" id="thInstant" checked> instant</label>'+
          '<label class="s-lxvf9b"><input type="checkbox" id="thKeyless" checked> keyless</label>'+
          '<button class="obtn primary" id="thZet">'+T('th.zet','Zet live')+'</button></div>'+
          '<div class="tkc-who">'+T('th.zet.s','Alle premium functies zijn inbegrepen: instant of aanvraag, kortingen, borg, keyless deurcodes, co-hosts en AI-prijsadvies.')+'</div></div>';
      }
    }
    /* Een gezette handtekening terugtekenen: de paden staan in verhoudingen
       (0 tot 1), dus hij past op elk formaat. */
    function handtekeningSvg(paden){
      if (!paden || !paden.length) return '';
      const d = paden.map(function(p){
        return 'M' + p.map(function(pt){ return (pt[0]*160).toFixed(1)+' '+(pt[1]*54).toFixed(1); }).join(' L');
      }).join(' ');
      return '<svg viewBox="0 0 160 54" width="120" height="40" aria-label="handtekening" class="s-qrpfa9">'+
        '<path d="'+d+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
    }

    if (kantoorSec === 'werkvloer'){
      /* DE WERKVLOER: het bureau-scherm van de koppellaag (wat staat er op
         het andere scherm klaar), de tafellijst met wensen en allergenen,
         en de checklijsten die met het team zijn gedeeld. */
      if (!wvData){
        if (!wvBusy){
          wvBusy = true;
          Promise.all([API.call('/werkvloer/koppel', {}), API.call('/werkvloer/keukenbord', {}), API.call('/werkvloer/checklijsten', {})])
            .then(function(u){ wvData = { koppel: u[0], keuken: u[1], chk: u[2] }; })
            .catch(function(e){ wvData = { error: e.message }; })
            .then(function(){ wvBusy = false; renderStation(); });
        }
        html += '<div class="tkc h-volbreed"><h3>'+T('wv.kop','Werkvloer')+'</h3><div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
      } else if (wvData.error){
        html += '<div class="tkc h-volbreed"><h3>'+T('wv.kop','Werkvloer')+'</h3><div class="tkc-who">'+wvData.error+'</div></div>';
      } else {
        const tabs = [['koppel', T('wv.t1','Het andere scherm')], ['tafels', T('wv.t2','Tafels & allergenen')], ['chk', T('wv.t3','Checklijsten')]];
        html += '<div class="tkc h-volbreed"><div class="s-1fa4ugf">'+
          tabs.map(function(t){ return '<button class="obtn'+(wvTab===t[0]?' primary':'')+'" data-wvtab="'+t[0]+'">'+escT(t[1])+'</button>'; }).join('')+'</div></div>';

        if (wvTab === 'koppel'){
          const k = wvData.koppel;
          html += '<div class="tkc s-9ncju4"><h3>'+T('wv.koppel','Zet klaar voor het andere scherm')+'</h3>'+
            '<div class="tkc-who">'+escT(k.uitleg)+'</div>'+
            '<div class="s-1cjkjh8">'+
            '<select class="st-in s-1cv90sa" id="wvSoort">'+
              '<option value="betaal">'+T('wv.s1','Betalen op afstand')+'</option>'+
              '<option value="verzenden">'+T('wv.s2','Aftekenen voor verzending')+'</option>'+
              '<option value="ontvangst">'+T('wv.s3','Tekenen voor ontvangst')+'</option></select>'+
            '<input class="st-in s-7vq8q" id="wvTitel" placeholder="'+T('wv.titel','Waar gaat het over?')+'">'+
            '<input class="st-in s-1cv73tp" id="wvBedrag" type="number" min="0" step="0.01" placeholder="'+T('wv.bedrag','Bedrag (alleen bij betalen)')+'">'+
            '<input class="st-in s-1cv73tp" id="wvRef" placeholder="'+T('wv.ref','Bon- of factuurnummer')+'">'+
            '<button class="obtn primary" id="wvMaak">'+T('wv.zet','Zet klaar')+'</button></div></div>';
          html += '<div class="tkc h-volbreed"><h3>'+T('wv.open','Openstaand en afgerond')+' ('+k.open+' '+T('wv.openn','open')+')</h3>'+
            (k.verzoeken.length ? k.verzoeken.map(function(v){
              const st = v.status === 'open' ? T('wv.st.open','wacht op het andere scherm')
                : v.status === 'getekend' ? T('wv.st.get','getekend')
                : v.status === 'betaald' ? T('wv.st.bet','betaald')
                : v.status === 'verlopen' ? T('wv.st.ver','verlopen') : T('wv.st.an','geannuleerd');
              return '<div class="st-row"><span><b>'+escT(v.titel)+'</b> · '+escT(v.soortLabel)+(v.bedrag?' · '+eur(v.bedrag):'')+
                '<span class="sub">'+escT(st)+' · '+T('wv.door','door')+' '+escT(v.door)+
                (v.handtekening ? ' · '+T('wv.getdoor','getekend door')+' '+escT(v.handtekening.door) : '')+
                (v.betaald ? ' · '+escT(v.betaald.hoe)+(v.betaald.ref?' '+escT(v.betaald.ref):'') : '')+'</span></span>'+
                '<span>'+(v.status === 'open' && v.soort === 'betaal' ? '<button class="obtn" data-wvbet="'+escT(v.id)+'">'+T('wv.gemeld','Betaling melden')+'</button> ' : '')+
                (v.status === 'open' ? '<button class="obtn" data-wvann="'+escT(v.id)+'">'+T('wv.stop','Intrekken')+'</button>' : '')+
                (v.handtekening ? handtekeningSvg(v.handtekening.paden) : '')+'</span></div>';
            }).join('') : '<div class="tkc-who">'+T('wv.niets','Niets klaargezet. Begin hierboven; wat u klaarzet staat meteen op uw telefoon.')+'</div>')+'</div>';
        }

        if (wvTab === 'tafels'){
          const kb = wvData.keuken;
          html += '<div class="tkc s-9ncju4"><h3>'+T('wv.keuken','Het keukenbord')+'</h3>'+
            '<div class="st-row"><span>'+T('wv.gasten','Gasten op de lijst')+'</span><b>'+kb.gasten+'</b></div>'+
            '<div class="st-row"><span>'+T('wv.metall','Tafels met een allergeen')+'</span><b class="s-12itpbj">'+kb.tafelsMetAllergeen+'</b></div>'+
            (kb.samen.length ? kb.samen.map(function(r){
              return '<div class="st-row"><span>'+(r.soort==='allergeen'?'<b class="s-12itpbj">'+escT(r.wat)+'</b>':escT(r.wat))+
                '<span class="sub">'+T('wv.optafels','op tafel')+' '+escT(r.tafels.join(', '))+'</span></span><b>'+r.aantal+'x</b></div>';
            }).join('') : '<div class="tkc-who">'+T('wv.geentafels','Nog geen tafels op de lijst.')+'</div>')+
            '<div class="tkc-who">'+escT(kb.regel)+'</div></div>';
          html += '<div class="tkc h-volbreed"><h3>'+T('wv.tafels','De tafels')+'</h3>'+
            kb.tafels.map(function(t){
              return '<div class="st-row"><span><b>'+T('wv.tafel','Tafel')+' '+escT(t.tafel)+'</b>'+(t.event?' · '+escT(t.event):'')+' · '+t.aantalGasten+' '+T('wv.pers','personen')+
                '<span class="sub">'+(t.telling.length ? t.telling.map(function(r){ return escT(r.wat)+' '+r.aantal+'x'; }).join(' · ') : T('wv.geenbijz','geen bijzonderheden'))+'</span></span>'+
                '<button class="obtn" data-wvkaart="'+escT(t.id)+'">'+T('wv.kaart','Bedieningskaart')+'</button></div>';
            }).join('')+
            '<div class="s-1cjkjh8">'+
            '<input class="st-in s-jwrt7e" id="wvTafel" placeholder="'+T('wv.tafelnr','Tafel')+'">'+
            '<input class="st-in s-1cv7qt8" id="wvEvent" placeholder="'+T('wv.event','Event (optioneel)')+'">'+
            '<input class="st-in s-jwrt7e" id="wvGasten" type="number" min="1" max="30" value="4" placeholder="'+T('wv.aantal','Personen')+'">'+
            '<button class="obtn primary" id="wvTafelZet">'+T('wv.tafelbij','Tafel bijzetten')+'</button></div>'+
            '<div class="tkc-who">'+T('wv.tafeluit','Zet de tafel hier neer en vul de wensen per stoel aan op de telefoon, aan tafel, waar de gast ze vertelt.')+'</div></div>';
        }

        if (wvTab === 'chk'){
          const c = wvData.chk;
          html += '<div class="tkc h-volbreed"><h3>'+T('wv.chk','Checklijsten')+'</h3>'+
            '<div class="tkc-who">'+escT(c.uitleg)+'</div>'+
            (c.lijsten.length ? c.lijsten.map(function(l){
              return '<div class="st-row"><span><b>'+escT(l.titel)+'</b>'+(l.event?' · '+escT(l.event):'')+
                '<span class="sub">'+l.af+'/'+l.totaal+' ('+l.pct+'%) · '+T('wv.meedoen','meedoen')+': '+escT(l.meedoen.join(', '))+'</span></span>'+
                '<span>'+(l.klaar?'<b class="s-12itpbj">'+T('wv.af','af')+'</b> ':'')+
                '<button class="obtn" data-wvdeel="'+escT(l.id)+'">'+T('wv.deel','Delen met')+'</button></span></div>'+
                l.items.map(function(i){
                  return '<div class="st-row" style="padding-left:1rem;"><span>'+(i.klaar?'✓ ':'○ ')+escT(i.tekst)+
                    (i.voor?' <span class="sub">'+T('wv.voor','voor')+' '+escT(i.voor)+'</span>':'')+
                    (i.klaar?'<span class="sub">'+T('wv.doorwie','afgevinkt door')+' '+escT(i.klaar.door)+'</span>':'')+'</span>'+
                    '<button class="obtn" data-wvvink="'+escT(l.id)+'" data-wvitem="'+escT(i.id)+'" data-wvaan="'+(i.klaar?'0':'1')+'">'+
                    (i.klaar?T('wv.terug','Terug'):T('wv.vink','Afvinken'))+'</button></div>';
                }).join('');
            }).join('') : '<div class="tkc-who">'+T('wv.geenchk','Nog geen checklijsten.')+'</div>')+
            '<div class="s-1cjkjh8">'+
            '<input class="st-in s-7v397" id="wvChkTitel" placeholder="'+T('wv.chktitel','Titel van de lijst')+'">'+
            '<input class="st-in s-1cv73tp" id="wvChkEvent" placeholder="'+T('wv.event','Event (optioneel)')+'">'+
            '<input class="st-in s-7x07s" id="wvChkItems" placeholder="'+T('wv.chkitems','Punten, gescheiden door een komma')+'">'+
            '<input class="st-in s-1cv90sa" id="wvChkDeel" placeholder="'+T('wv.chkdeel','Delen met (namen, komma)')+'">'+
            '<button class="obtn primary" id="wvChkMaak">'+T('wv.chkmaak','Maak de lijst')+'</button></div></div>';
        }
      }
    }
/* het AI-weekrooster: een voorstel op de verwachte drukte */
    if (kantoorSec === 'hr'){
      // het AI-weekrooster: voorstel op de verwachte drukte, de gemachtigde stelt vast
      if (!agentData) laadAgent();
      const rp = agentData && agentData.rooster;
      html += '<div class="tkc h-volbreed"><h3>'+T('ag2.rooster','AI-weekrooster')+'</h3>'+
        '<div class="tkc-who">'+T('ag2.rooster.deck','De AI plant de week op de verwachte drukte per dag: drukke dagen iedereen op de vloer, rustige dagen om de beurt vrij.')+'</div>'+
        (rp ? rp.days.map(d=>'<div class="st-row"><span><b>'+d.label+'</b> <span class="sub">'+d.date+'</span></span>'+
            '<span class="sub" style="text-align:right;">'+d.staff.map(m=>m.name.split(' ')[0]+': '+m.shift.split(' ')[0]).join(' · ')+'</span></div>').join('')+
          (rp.status==='voorstel'
            ? '<div class="tkc-act"><button class="tkc-ready" id="agRoosterOk">✓ '+T('ag2.rooster.ok','Stel vast')+'</button><button class="obtn warn" id="agRoosterNee" style="margin-left:0.5rem;">'+T('ag2.nee','Wijs af')+'</button></div>'
            : '<div class="tkc-who">✓ '+T('ag2.rooster.vast','Vastgesteld; het rooster in de PDA volgt dit plan.')+'</div>')
        : '<div class="tkc-act"><button class="tkc-start" id="agRooster">'+T('ag2.rooster.stel','Stel het weekrooster voor')+'</button></div>')+'</div>';
      // urenregistratie: wie is binnen, wie werkte wanneer en hoelang
      if (!klokOverzicht) laadKlok();
      const tijd = iso => new Date(iso).toLocaleString(lang()==='en'?'en-GB':'nl-NL', { weekday:'short', hour:'2-digit', minute:'2-digit' });
      html += '<div class="tkc h-volbreed"><h3>'+T('kt.uren','Urenregistratie')+'</h3>'+
        '<div class="tkc-who">'+T('kt.uren.deck','Iedereen klokt via de PDA; hier staat precies wie wanneer en hoelang werkt.')+'</div>'+
        (klokOverzicht && klokOverzicht.length ? klokOverzicht.map(r =>
          '<div class="st-row"><span>'+(r.binnen?'':'')+r.name+'<span class="sub">'+(r.func||(r.role==='manager'?'Manager':''))+
            (r.laatsteIn?' · '+T('kt.uren.in','in ')+tijd(r.laatsteIn)+(r.laatsteUit?' · '+T('kt.uren.uit','uit ')+tijd(r.laatsteUit):' · '+T('kt.uren.nu','nu binnen')):' · '+T('kt.uren.nooit','nog niet geklokt'))+'</span></span>'+
          '<span class="sub" style="text-align:right;font-variant-numeric:tabular-nums;">'+T('kt.uren.vandaag','vandaag ')+r.vandaagUren+'u<br>'+T('kt.uren.week','week ')+r.weekUren+'u</span></div>').join('')
        : '<div class="tkc-who">…</div>')+'</div>';
      const apps = (state.applications||[]).filter(x=>x.status==='nieuw');
      html += '<div class="tkc"><h3>'+T('kt.sollicitaties','Sollicitaties')+(apps.length?' ('+apps.length+')':'')+'</h3>'+
        (apps.length ? apps.map(x=>'<div class="st-row"><span>'+x.name+' \u00b7 '+x.func+(x.viaRTG?' \u00b7 RTG':'')+'<span class="sub">'+x.contact+'</span></span>'+
          '<span class="acts"><button class="obtn primary" data-khire="'+x.id+'">'+T('ap.hire','Aannemen')+'</button><button class="obtn warn" data-kno="'+x.id+'">'+T('ap.reject','Afwijzen')+'</button></span></div>').join('')
        : '<div class="tkc-who">'+T('kt.noapps','Geen open sollicitaties.')+'</div>')+'</div>';
      html += '<div class="tkc"><h3>'+T('kt.team','Team & uitnodigingen')+'</h3>'+
        (state.staff||[]).map(m=>'<div class="st-row h-wrap"><span>'+m.name+'<span class="sub">'+(m.func||'')+' \u00b7 '+(m.role==='manager'?'Manager':T('kt.staff','Medewerker'))+(m.lid?' \u00b7 '+T('kt.lid','RTG-lid'):'')+'</span></span>'+
          '<span class="acts">'+(m.id!==actor().staffId
            ? (legacyPinUi ? '<button class="obtn" data-kreset="'+m.id+'">'+T('kt.reset','Reset testcode')+'</button>' : '')+
              '<button class="obtn warn" data-kdel="'+m.id+'">'+T('kt.ontslag','Ontslag')+'</button>'
            : '')+'</span></div>').join('')+
        '<div class="tkc-who s-1xl14qy">'+T('kt.invite.intro','Nodig uit; de medewerker meldt zich zelf aan met bedrijfsnaam + kassacode en een eigen RTG-account.')+'</div>'+
        '<div class="st-form"><input class="st-in" id="ktName" placeholder="'+T('kt.name.opt','Naam (optioneel)')+'"><input class="st-in" id="ktFunc" placeholder="'+T('kt.func','Functie (bijv. Bediening)')+'">'+
        '<select class="st-in" id="ktRole"><option value="staff">'+T('kt.staff','Medewerker')+'</option><option value="manager">Manager</option></select>'+
        '<button class="bigbtn h-mt20" id="ktInvite">'+T('kt.invite','Nodig uit, kassacode verschijnt')+'</button></div></div>';
      // Open uitnodigingen: de kale code is alleen bij uitgifte zichtbaar.
      if (!invData) laadInvites();
      const openInv = (invData && invData.invites) || [];
      html += '<div class="tkc"><h3>\ud83c\udf9f '+T('kt.openinv','Personeelsuitnodigingen')+(openInv.length?' ('+openInv.length+')':'')+'</h3>'+
        (invData
          ? (openInv.length ? openInv.map(i =>
              '<div class="st-row"><span><span class="s-12itpbj">'+
              (i.status==='actief'?T('kt.codeonce','Code eenmalig uitgegeven'):
                i.status==='verlopen'?T('kt.expired','Verlopen · code verborgen'):
                i.status==='uitgever-niet-actief'?T('kt.uitgeverweg','Uitgever werkt hier niet meer · maak een nieuwe code'):
                  T('kt.revoked','Ingetrokken · code verborgen'))+'</span>'+
              '<span class="sub">'+(i.naam?escT(i.naam)+' \u00b7 ':'')+(i.func?escT(i.func)+' \u00b7 ':'')+(i.role==='manager'?'Manager \u00b7 ':'')+T('kt.geldigtot','geldig t/m')+' '+new Date(i.expires).toLocaleDateString()+'</span></span>'+
              '<span class="acts"><button class="obtn" data-krot="'+escT(i.id)+'">'+T('kt.roteer','Nieuwe code')+'</button>'+
              (i.status==='actief'?'<button class="obtn warn" data-kinv="'+escT(i.id)+'">'+T('kt.intrek','Trek in')+'</button>':'')+'</span></div>').join('')
            : '<div class="tkc-who">'+T('kt.geeninv','Geen uitnodigingen.')+'</div>')
          : '<div class="tkc-who">'+T('kt.laden','Laden...')+'</div>')+'</div>';
      html += '<div class="tkc"><h3>'+T('kt.oproep','Hele team oproepen')+'</h3><div class="tkc-who">'+T('kt.oproep.s','Laat alle telefoons trillen, bijvoorbeeld bij een briefing.')+'</div>'+
        '<button class="obtn h-mt40" id="ktBuzz">\uD83D\uDCE2 '+T('kt.buzzall','Buzz iedereen')+'</button></div>';
      // personeelszaken: verlofaanvragen beslissen en zien wie er nu is ingeklokt
      const verlofOpen = (state.verlof || []).filter(v => v.status === 'nieuw');
      const verlofRest = (state.verlof || []).filter(v => v.status !== 'nieuw').slice(0, 8);
      html += '<div class="tkc"><h3>\uD83C\uDF34 '+T('kt.verlof','Verlof & ziek')+(verlofOpen.length ? ' ('+verlofOpen.length+')' : '')+'</h3>'+
        (verlofOpen.length ? verlofOpen.map(v =>
          '<div class="st-row h-wrap"><span>'+v.name+'<span class="sub">'+v.van+' t/m '+(v.tot||'')+'</span></span>'+
          '<span class="acts"><button class="obtn primary" data-kvja="'+v.id+'">'+T('kt.vja','Goedkeuren')+'</button><button class="obtn warn" data-kvnee="'+v.id+'">'+T('kt.vnee','Afwijzen')+'</button></span></div>').join('')
          : '<div class="tkc-who">'+T('kt.geenverlof','Geen open aanvragen. Personeel vraagt verlof aan via de PDA; ziekmeldingen komen hier ook binnen.')+'</div>')+
        (verlofRest.length ? verlofRest.map(v =>
          '<div class="st-row"><span>'+v.name+'<span class="sub">'+(v.soort==='ziek'?T('kt.ziek','ziek gemeld')+' '+v.van:v.van+' t/m '+(v.tot||''))+'</span></span>'+
          '<span class="sub" style="text-transform:uppercase;font-size:0.6rem;letter-spacing:0.06em;">'+(v.status==='goedgekeurd'?'\u2705 '+T('kt.vok','goedgekeurd'):v.status==='afgewezen'?'\u2715 '+T('kt.vno','afgewezen'):'\uD83E\uDD12 '+T('kt.vzm','gemeld'))+'</span></div>').join('') : '')+'</div>';
      // RTG Vrijheid: wat op een mens wacht en de bezetting; laadTijdKaart vult hem (leverancier-55e.js)
      html += '<div class="tkc h-volbreed" id="tijdKaart"><h3>'+T('kt.tijd','Tijd van het team')+'</h3><div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
      const klok2 = state.klok || { vandaag: [], binnen: [] };
      html += '<div class="tkc"><h3>\u23F1 '+T('kt.klok','Nu ingeklokt')+' ('+klok2.binnen.length+')</h3>'+
        (klok2.binnen.length ? klok2.binnen.map(n => '<div class="st-row"><span>\uD83D\uDFE2 '+n+'</span></div>').join('')
          : '<div class="tkc-who">'+T('kt.niemandin','Niemand is nu ingeklokt.')+'</div>')+
        (klok2.vandaag.length ? '<div class="tkc-who h-mt40">'+T('kt.klokv','Vandaag geklokt')+': '+klok2.vandaag.length+' '+T('kt.klokr','registratie(s)')+' \u00B7 '+[...new Set(klok2.vandaag.map(e=>e.name))].length+' '+T('kt.klokp','personen')+'</div>' : '')+'</div>';
    }
/* hr-plus: inwerken, groeigesprekken, certificaten en dienstjaren */
    if (kantoorSec === 'hr'){
      // hr-plus (los script leverancier-hr.js): inwerktrajecten,
      // groeigesprekken, certificaten & bevoegdheden en dienstjaren;
      // display:contents laat de kaarten in het kantoorraster meelopen
      // de uren die een mens moet nakijken en de loonrun die op een handtekening wacht
      html += '<div id="hrLoonWortel" class="s-q28qmq"></div>';
      html += '<div id="hrPlusWortel" class="s-q28qmq"></div>';
    }
/* de menukaart per station (keuken of bar) */
    if (kantoorSec === 'keuken' || kantoorSec === 'bar'){
      const stn = kantoorSec;
      const items = (state.menu||[]).filter(m=>(m.station==='bar')===(stn==='bar'));
      const KANTEN = { warm:'Warme kant', koud:'Koude kant', snack:'Snacks', dessert:'Desserts' };
      // de kaart-bewerker: de chef past alles per gerecht aan, ook het vuurplan
      const bewerker = x => '<div class="st-form s-5rgccw" data-kedit-form="'+x.id+'">'+
        '<input class="st-in" data-kf="name" value="'+escT(x.name)+'" placeholder="'+T('menu.name','Naam')+'">'+
        '<div class="row-gap"><input class="st-in h-flex2" data-kf="cat" value="'+escT(x.cat||'')+'" placeholder="'+T('menu.cat','Categorie')+'"><input class="st-in h-flex1" data-kf="price" type="number" inputmode="decimal" value="'+x.price+'" placeholder="\u20ac"></div>'+
        '<input class="st-in" data-kf="desc" value="'+escT(x.desc||'')+'" placeholder="'+T('kt.m.desc','Omschrijving (voor gast en keuken)')+'">'+
        (stn==='keuken'
          ? '<div class="row-gap"><select class="st-in h-flex2" data-kf="sectie">'+Object.keys(KANTEN).map(k=>'<option value="'+k+'"'+((x.sectie||'warm')===k?' selected':'')+'>'+T('ks.'+k, KANTEN[k])+'</option>').join('')+'</select>'+
            '<input class="st-in h-flex1" data-kf="prepMin" type="number" inputmode="numeric" value="'+(x.prepMin||'')+'" placeholder="'+T('kt.m.vuur','vuurplan-min')+'" title="'+T('kt.m.vuur.t','Bereidingstijd in minuten voor het vuurplan; leeg = de standaardtijd van de kant')+'"></div>'
          : '')+
        '<input class="st-in" data-kf="allergens" value="'+escT((x.allergens||[]).join(', '))+'" placeholder="'+T('kt.m.alg','Allergenen, met komma ertussen')+'">'+
        '<div class="row-gap"><button class="bigbtn h-flex1" data-ksave="'+x.id+'">'+T('kt.m.save','Opslaan')+'</button>'+
        '<button class="obtn" data-kedit="'+x.id+'">'+T('kt.m.klaar','Klaar')+'</button></div></div>';
      html += '<div class="tkc h-volbreed"><h3>'+(stn==='bar'?'\uD83C\uDF78 Bar':'\uD83D\uDD25 '+T('kt.keuken','Keuken'))+' \u00b7 '+items.length+' '+T('kt.items','items op de kaart')+'</h3>'+
        (items.length ? items.map(x=>'<div class="st-row"><span>'+x.name+(x.uitverkocht?' <b class="s-15g9sga">86</b>':'')+
          '<span class="sub">'+x.cat+' \u00b7 '+eur(x.price)+(stn==='keuken'?' \u00b7 '+T('ks.'+(x.sectie||'warm'), KANTEN[x.sectie||'warm'])+(x.prepMin?' \u00b7 \uD83D\uDD25 '+x.prepMin+' min':''):'')+'</span></span>'+
          '<span class="acts"><button class="obtn'+(kantoorEdit===x.id?' primary':'')+'" data-kedit="'+x.id+'">\u270E</button><button class="obtn" data-kst="'+x.id+'">\u21c4 '+(stn==='bar'?T('kt.tokeuken','naar keuken'):T('kt.tobar','naar bar'))+'</button><button class="obtn warn" data-kmdel="'+x.id+'">\u2715</button></span></div>'+
          (kantoorEdit===x.id ? bewerker(x) : '')).join('')
        : '<div class="tkc-who">'+T('kt.noitems','Nog niets op de kaart voor deze werkplek.')+'</div>')+
        '<div class="st-form"><input class="st-in" id="ktMn" placeholder="'+T('menu.name','Naam')+'"><div class="row-gap"><input class="st-in h-flex2" id="ktMc" placeholder="'+T('menu.cat','Categorie')+'"><input class="st-in h-flex1" id="ktMp" type="number" inputmode="decimal" placeholder="\u20ac"></div>'+
        '<button class="bigbtn h-mt20" id="ktMAdd">'+T('kt.addcard','Zet op de kaart bij ')+(stn==='bar'?'de bar':T('kt.dekitchen','de keuken'))+'</button></div></div>';
      if (stn === 'keuken'){
        // de AI-inkoop: vaste leverancier koppelen, voorstellen goedkeuren of aanpassen
        if (!agentData){
          html += '<div class="tkc h-volbreed"><h3>\ud83e\udde0 '+T('ag2.h','AI-inkoop')+'</h3><div class="tkc-who">\u2026</div></div>';
          laadAgent();
        } else {
          const A = agentData;
          html += '<div class="tkc h-volbreed"><h3>\ud83e\udde0 '+T('ag2.h','AI-inkoop')+'</h3>'+
            '<div class="tkc-who">'+T('ag2.deck','De AI stelt de inkoop voor op de verkoop, de mise en place en de verwachte drukte. De gemachtigde keurt goed, past aan of wijst af; pas dan wordt er echt besteld bij de vaste leverancier.')+'</div>'+
            // meerdere groothandels: elke gekoppelde staat als chip met een weg-knop
            ((A.partners||[]).length ? '<div class="s-1mthf6o">'+
              A.partners.map(p=>'<span class="s-10tpnk2">\ud83d\udce6 '+p.naam+
                '<button data-agweg="'+p.code+'" class="s-1noqgjh" title="'+T('ag2.weg','loskoppelen')+'">\u2715</button></span>').join('')+'</div>' : '')+
            '<div class="row-gap"><select class="st-in h-flex2" id="agGh"><option value="">'+T('ag2.kies2','Groothandel erbij...')+'</option>'+
              (agentMarkt||[]).filter(g=>!(A.partners||[]).find(p=>p.code===g.code)).map(g=>'<option value="'+g.code+'">'+g.name+'</option>').join('')+'</select>'+
              '<label class="s-u0hb56"><input type="checkbox" id="agAuto"'+(A.auto?' checked':'')+'>'+T('ag2.auto','automatisch na de MEP-voorspelling')+'</label></div>'+
            '<div class="tkc-act"><button class="tkc-start" id="agKoppel">'+T('ag2.koppel2','Koppel erbij')+'</button>'+
            ((A.partners||[]).length?'<button class="tkc-ready" id="agStel">\u2728 '+T('ag2.stel','Stel inkoop voor')+'</button>':'')+'</div>'+
            ((A.partners||[]).length>1?'<div class="tkc-who h-mt30">'+T('ag2.multi','De AI vergelijkt de gekoppelde groothandels per bestelling en kiest de beste dekking en prijs.')+'</div>':'')+
            (A.voorstellen||[]).slice(0,3).map(v=>{
              const wacht = v.status === 'wacht-op-goedkeuring';
              return '<div class="s-kl68p">'+
                '<div class="tkc-top"><span class="s-12h62uq">'+(v.groothandelNaam||'')+' \u00b7 \u20ac '+v.totaal+'</span><span class="tkc-age">'+(wacht?'\u23f3 '+T('ag2.wacht','wacht op de gemachtigde'):v.status+(v.ref?' \u00b7 '+v.ref:''))+'</span></div>'+
                '<div class="tkc-who">'+v.uitleg+'</div>'+
                (v.regels||[]).slice(0,10).map(r=>'<div class="st-row"><span>'+r.naam+'<span class="sub">'+(r.reden||'')+' \u00b7 \u20ac '+r.prijs+' / '+(r.eenheid||'st')+'</span></span>'+
                  (wacht?'<input class="st-in s-1hu8ltd" type="number" min="1" value="'+r.aantal+'" data-agr="'+v.id+'" data-pid="'+r.productId+'">':'<span class="sub">'+r.aantal+'\u00d7</span>')+'</div>').join('')+
                (wacht?'<div class="tkc-act"><button class="tkc-ready" data-agok="'+v.id+'">\u2714 '+T('ag2.ok','Keur goed en bestel')+'</button><button class="obtn warn" data-agnee="'+v.id+'" style="margin-left:0.5rem;">'+T('ag2.nee','Wijs af')+'</button></div>':'')+
              '</div>';
            }).join('')+'</div>';
        }
      }
    }
    if (kantoorSec === 'bediening'){
      const st2 = state.settings || {};
      html += '<div class="tkc"><h3>'+T('kt.open','Open of dicht')+'</h3>'+
        '<div class="st-row"><span>'+T('bh.orders','Bestellingen')+'<span class="sub">'+T('kt.orders.s','Leden kunnen bestellen via de app')+'</span></span><button class="obtn'+(st2.ordersOpen!==false?' primary':' warn')+'" data-ktoggle="ordersOpen">'+(st2.ordersOpen!==false?T('kt.isopen','Open'):T('kt.isclosed','Dicht'))+'</button></div>'+
        '<div class="st-row"><span>'+T('bh.res','Reserveringen')+'<span class="sub">'+T('kt.res.s','Nieuwe reserveringen aannemen')+'</span></span><button class="obtn'+(st2.reservationsOpen!==false?' primary':' warn')+'" data-ktoggle="reservationsOpen">'+(st2.reservationsOpen!==false?T('kt.isopen','Open'):T('kt.isclosed','Dicht'))+'</button></div></div>';
      html += '<div class="tkc"><h3>'+T('kt.tafels','Tafelindeling')+'</h3>'+
        (state.tables||[]).map(t=>'<div class="st-row"><span>'+t.name+'<span class="sub">'+t.seats+' '+T('tbl.pers','pers.')+' \u00b7 '+tTbl(t.status)+'</span></span>'+
          '<span class="acts"><button class="obtn" data-sttbl="'+t.id+'" data-cur="'+t.status+'">\u21bb</button><button class="obtn warn" data-ktdel="'+t.id+'">\u2715</button></span></div>').join('')+
        '<div class="st-form"><div class="row-gap"><input class="st-in h-flex2" id="ktTn" placeholder="'+T('kt.tafelnaam','Tafelnaam')+'"><input class="st-in h-flex1" id="ktTs" type="number" placeholder="4"></div>'+
        '<button class="bigbtn h-mt20" id="ktTAdd">'+T('kt.tafeladd','Tafel toevoegen')+'</button></div></div>';
    }
/* de events van de zaak */
    if (kantoorSec === 'events'){
      const evs = state.events || [];
      html += '<div class="tkc"><h3>'+T('kt.newevent','Nieuw event')+'</h3><div class="st-form">'+
        '<input class="st-in" id="kEvName" placeholder="'+T('kt.ev.name','Naam, bijv. Jazz & sake night')+'">'+
        '<div class="row-gap"><input class="st-in h-flex2" id="kEvDate" type="date"><input class="st-in h-flex1" id="kEvTime" type="time"></div>'+
        '<input class="st-in" id="kEvDesc" placeholder="'+T('kt.ev.desc','Korte omschrijving')+'">'+
        '<div class="row-gap"><input class="st-in h-flex1" id="kEvCap" type="number" placeholder="'+T('kt.ev.cap','Capaciteit')+'"><input class="st-in h-flex1" id="kEvPrice" type="number" placeholder="'+T('kt.ev.price','Prijs p.p. (0 = gratis)')+'"></div>'+
        '<button class="bigbtn h-mt20" id="kEvAdd">'+T('kt.ev.add','Maak aan als concept')+'</button></div></div>';
      html += evs.map(e=>{
        const taken=(e.guests||[]).reduce((n,g)=>n+g.qty,0);
        const rs = e.runsheet || [];
        const stOpts = [['keuken','\uD83D\uDD25 '+T('kt.keuken','Keuken')],['bar','\uD83C\uDF78 Bar'],['bediening','\uD83E\uDDFE '+T('kt.bediening','Bediening')],['party','\uD83C\uDF9F Party manager'],['alle','\uD83D\uDCE2 '+T('rs.all','Iedereen')]];
        const herkomstLabel = alternatief => {
          const h = alternatief && alternatief.herkomst;
          if (h && (h.modus === 'regels' || h.ai === false)) return T('ek.alt.rules','Regelkaart · chefcontrole vereist');
          if (h && (h.modus === 'model' || h.ai === true)) return T('ek.alt.model','Modelvoorstel · chefcontrole vereist');
          return T('ek.alt.unknown','Herkomst onbekend · chefcontrole vereist');
        };
        return '<div class="tkc'+(e.published?'':' dim')+' h-volbreed"><div class="tkc-top"><span class="s-12h62uq">'+e.name+'</span><span class="tkc-age">'+e.date+(e.time?' \u00b7 '+e.time:'')+'</span></div>'+
        '<div class="tkc-who">'+taken+' / '+e.capacity+' '+T('ev.signedup','aangemeld')+(e.price?' \u00b7 '+eur(e.price)+' p.p.':'')+(e.published?'':' \u00b7 '+T('ev.concept','concept'))+'</div>'+
        '<h3 class="h-mt40">\uD83D\uDC68\u200D\uD83C\uDF73 '+T('ek.h','Event-keuken')+'</h3>'+
        '<div class="st-form"><select class="st-in" id="kcm'+e.id+'">'+
          '<option value="geen"'+(e.catering.mode==='geen'?' selected':'')+'>'+T('ek.none','Geen eten / n.v.t.')+'</option>'+
          '<option value="menu"'+(e.catering.mode==='menu'?' selected':'')+'>'+T('ek.menu','Vast menu')+'</option>'+
          '<option value="alacarte"'+(e.catering.mode==='alacarte'?' selected':'')+'>\u00c0 la carte</option></select>'+
        '<div class="s-1fa4ugf">'+(state.menu||[]).filter(m=>m.station!=='bar').map(m=>
          '<button class="mn-station'+(e.catering.itemIds.includes(m.id)?'" style="border-color:var(--gold);color:var(--rtg-leesgoud,var(--gold));':'"')+'" data-kdish="'+m.id+'" data-ev="'+e.id+'">'+m.name+'</button>').join('')+'</div>'+
        '<button class="obtn" data-kcat="'+e.id+'">'+T('ek.save','Bewaar de eventkeuken')+'</button></div>'+
        '<div class="st-form h-mt50">'+
        ((e.allergies||[]).map(a=>'<div class="st-row"><span>\u26a0 '+a.allergen+' ('+a.count+'\u00d7)'+
          (a.alternative?'<span class="sub">\u2192 '+a.alternative.name+' · '+herkomstLabel(a.alternative)+'</span>':'')+'</span>'+
          '<span class="acts">'+(!a.alternative?'<button class="obtn primary" data-kalt="'+e.id+'" data-al="'+a.id+'">\u2728 '+T('ek.alt','Vervangend gerecht')+'</button>':'')+
          '<button class="obtn warn" data-kaldel="'+e.id+'" data-al="'+a.id+'">\u2715</button></span></div>').join(''))+
        '<div class="row-gap"><input class="st-in h-flex2" id="kaN'+e.id+'" placeholder="'+T('ek.allergen','Allergeen, bijv. noten')+'"><input class="st-in h-flex1" id="kaC'+e.id+'" type="number" placeholder="1\u00d7"></div>'+
        '<button class="obtn" data-kaladd="'+e.id+'">'+T('ek.addal','Allergeen registreren')+'</button>'+
        '<button class="obtn primary" data-kmep="'+e.id+'">\u2728 '+T('ek.mep','Organiseer de mise en place')+'</button></div>'+
        '<h3 class="h-mt60">\uD83D\uDCCB '+T('rs.h','Draaiboek')+' ('+rs.length+')</h3>'+
        (rs.length ? rs.map(it=>'<div class="st-row"><span>'+(it.daysBefore?'<span class="s-10r37a5">D-'+it.daysBefore+'</span>':'')+'<b class="s-v20qaz">'+it.time+'</b>'+(RUN_ICON[it.station]||'')+' '+it.text+(it.done?' <span class="sub" style="display:inline;">\u2713 '+(it.doneBy||'')+'</span>':'')+'</span>'+
          '<button class="obtn warn" data-krdel="'+e.id+'" data-item="'+it.id+'">\u2715</button></div>').join('')
          : '<div class="tkc-who">'+T('rs.none','Nog geen draaiboek. Voer regels in, plak een bestaand draaiboek, of laat de AI er een opstellen.')+'</div>')+
        '<div class="st-form"><div class="row-gap"><input class="st-in h-flex1" type="time" id="krT'+e.id+'">'+
        '<select class="st-in h-flex1" id="krD'+e.id+'"><option value="0">'+T('rs.d0','Dag zelf')+'</option><option value="1">D-1</option><option value="2">D-2</option><option value="3">D-3</option></select>'+
        '<select class="st-in s-stwpme" id="krS'+e.id+'">'+stOpts.map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select></div>'+
        '<input class="st-in" id="krX'+e.id+'" placeholder="'+T('rs.what','Wat moet er gebeuren?')+'">'+
        '<button class="obtn" data-kradd="'+e.id+'">'+T('rs.add','Regel toevoegen')+'</button></div>'+
        '<div class="st-form h-mt70">'+
        '<textarea class="st-in s-bi8iov" id="krP'+e.id+'" placeholder="'+T('rs.paste','Plak hier een bestaand draaiboek (per regel een tijd en taak), of kies een bestand...')+'"></textarea>'+
        '<div class="s-11bcvsg">'+
        '<label class="obtn" style="cursor:pointer;">\uD83D\uDCC4 '+T('rs.upload','Upload bestand')+'<input type="file" accept=".txt,.csv,.md,text/plain" data-krfile="'+e.id+'" style="display:none;"></label>'+
        '<button class="obtn" data-krimp="'+e.id+'">'+T('rs.import','Verwerk met AI')+'</button>'+
        '<button class="obtn primary" data-krai="'+e.id+'">\u2728 '+T('rs.suggest','Laat de AI een draaiboek opstellen')+'</button></div></div>'+
        '<div class="tkc-act h-mt70"><button class="'+(e.published?'tkc-start':'tkc-ready')+'" data-kevpub="'+e.id+'">'+(e.published?T('kt.ev.offline','Haal offline'):T('kt.ev.publish','Publiceer voor leden'))+'</button>'+
        '<button class="tkc-start s-12c0kj4" data-kevdel="'+e.id+'">\u2715</button></div></div>';
      }).join('');
    }
    if (kantoorSec === 'kamers'){
      const rooms = state.rooms || [];
      const verblijfGenre = type === 'apartment' || type === 'villa';
      const unit = verblijfGenre ? T('kt.unit','verblijf') : T('kt.kamer','kamer');
      html += '<div class="tkc h-volbreed"><h3>'+(verblijfGenre?''+T('kt.units','Verblijven'):''+T('kt.kamers','Kamers'))+' ('+rooms.length+')</h3>'+
        (rooms.length ? rooms.map(r => {
          const hk = (r.hk && r.hk.status) || 'schoon';
          return '<div class="st-row"><span>'+r.name+(r.available?'':' · '+T('kt.offline','offline'))+
            '<span class="sub">'+eur(r.price)+' '+T('sup.pernight','p.n.')+' · '+tHk(hk)+(hk==='defect'&&r.hk&&r.hk.note?' ·  '+r.hk.note:'')+'</span></span>'+
            '<span class="acts"><button class="obtn'+(r.available?' primary':' warn')+'" data-kmrt="'+r.id+'">'+(r.available?T('kt.isopen','Open'):T('kt.isclosed','Dicht'))+'</button>'+
            '<button class="obtn" data-kmhk="'+r.id+'" data-cur="'+hk+'">'+tHk(hk)+'</button>'+
            '<button class="obtn warn" data-kmrd="'+r.id+'">✕</button></span></div>';
        }).join('') : '<div class="tkc-who">'+T('sup.norooms','Nog geen kamers. Voeg uw eerste kamer toe.')+'</div>')+
        '<div class="st-form"><div class="row-gap"><input class="st-in h-flex2" id="kRmN" placeholder="'+T('sup.roomname','Kamernaam')+'"><input class="st-in h-flex1" id="kRmP" type="number" inputmode="decimal" placeholder="€"></div>'+
        '<button class="bigbtn h-mt20" id="kRmAdd">'+(verblijfGenre?T('kt.unitadd','Verblijf toevoegen'):T('kt.kameradd','Kamer toevoegen'))+'</button></div>'+
        '<div class="tkc-who">'+T('kt.hknote','Tik op de bezem om de housekeeping-status door te schakelen; Dicht = direct onzichtbaar voor gasten.')+'</div></div>';
    }
/* de minibar-catalogus */
    if (kantoorSec === 'minibar'){
      const cat = (state.minibar && state.minibar.catalog) || [];
      html += '<div class="tkc h-volbreed"><h3>'+T('kt.mbcat','Minibar-catalogus')+' ('+cat.length+')</h3>'+
        (cat.length ? cat.map(m=>'<div class="st-row"><span>'+m.name+'<span class="sub">'+eur(m.price)+'</span></span>'+
          '<button class="obtn warn" data-kmbd="'+m.id+'">✕</button></div>').join('')
        : '<div class="tkc-who">'+T('kt.nomb','Nog geen artikelen in de minibar.')+'</div>')+
        '<div class="st-form"><div class="row-gap"><input class="st-in h-flex2" id="kMbN" placeholder="'+T('mb.newitem','Nieuw artikel')+'"><input class="st-in h-flex1" id="kMbP" type="number" inputmode="decimal" placeholder="€"></div>'+
        '<button class="bigbtn h-mt20" id="kMbAdd">'+T('team.add','Toevoegen')+'</button></div>'+
        '<div class="tkc-who">'+T('kt.mbnote','De telling per kamer doet housekeeping in het tabblad Minibar; hier beheert u het assortiment en de prijzen.')+'</div></div>';
    }
    if (kantoorSec === 'deuren'){
      const doors = state.doors || [];
      html += '<div class="tkc h-volbreed"><h3>'+T('kt.deuren','Deuren')+'</h3>'+
        (doors.length ? doors.map(d=>'<div class="st-row"><span>'+(d.locked?'':'')+' '+d.name+
          '<span class="sub">'+(d.locked?T('door.locked','Vergrendeld'):T('door.open','OPEN, vergrendelt zichzelf'))+(d.lastBy?' · '+T('door.lastby','laatst:')+' '+d.lastBy:'')+'</span></span>'+
          '<button class="obtn'+(d.locked?' primary':' warn')+'" data-kdoor="'+d.id+'">'+(d.locked?T('door.openbtn','Open 10 sec'):T('door.lockbtn','Vergrendel nu'))+'</button></div>').join('')
        : '<div class="tkc-who">'+T('door.none','Nog geen digitale deuren gekoppeld.')+'</div>')+
        '<div class="tkc-who">'+T('door.note','Elke opening komt in de activiteitenfeed: wie, welke deur, wanneer. Gearriveerde gasten kunnen de voordeur zelf openen via hun app.')+'</div></div>';
    }
    if (kantoorSec === 'ritten'){
      // dispatch: open ritten toewijzen (slim voorstel met een tik), lopende ritten volgen
      const ritten = state.rides || [];
      const straks2 = r => r.plannedFor && (new Date(r.plannedFor) - Date.now()) > 45 * 60000;
      const alleOpenK = ritten.filter(r => r.status === 'aangevraagd' && !r.driver);
      const open = alleOpenK.filter(r => !straks2(r));
      const geplandK = alleOpenK.filter(straks2);
      const bezig = ritten.filter(r => !RIT_KLAAR(r.status) && (r.driver || r.status !== 'aangevraagd'));
      const chauffeurs = (state.staff||[]);
      const wagens = (state.fleet||[]).filter(v=>v.active);
      html += '<div class="tkc h-volbreed"><h3>'+T('kt.openritten','Open aanvragen')+' ('+open.length+')</h3>'+
        (open.length ? open.map(r =>
          '<div class="st-row h-wrap"><span>'+r.customerCodename+'<span class="sub">'+(r.from||'')+' → '+(r.to||'?')+' · '+ritRegel(r)+' · '+r.when+'</span></span>'+
          '<span class="acts h-wrap">'+
            '<select class="st-in s-1rjkne0" data-ktch="'+r.ref+'">'+chauffeurs.map(m=>'<option value="'+m.id+'">'+m.name+'</option>').join('')+'</select>'+
            '<select class="st-in s-1rjkne0" data-ktvg="'+r.ref+'">'+wagens.map(v=>'<option value="'+v.id+'">'+v.name+'</option>').join('')+'</select>'+
            '<button class="obtn primary" data-ktwijs="'+r.ref+'">'+T('kt.wijs','Wijs toe')+'</button>'+
            '<button class="obtn" data-ktslim="'+r.ref+'">'+T('kt.slim','Slim')+'</button></span></div>'
        ).join('') : '<div class="tkc-who">'+T('kt.geenopen','Geen open aanvragen.')+'</div>')+'</div>';
      html += '<div class="tkc h-volbreed"><h3>'+T('kt.gepland','Gepland')+' ('+geplandK.length+')</h3>'+
        (geplandK.length ? geplandK.map(r =>
          '<div class="st-row h-wrap"><span>'+r.customerCodename+'<span class="sub">'+(r.from||'')+' → '+(r.to||'?')+' · '+ritRegel(r)+' · <b>'+r.when+'</b></span></span>'+
          '<span class="acts h-wrap">'+
            '<select class="st-in s-1rjkne0" data-ktch="'+r.ref+'">'+chauffeurs.map(m=>'<option value="'+m.id+'">'+m.name+'</option>').join('')+'</select>'+
            '<select class="st-in s-1rjkne0" data-ktvg="'+r.ref+'">'+wagens.map(v=>'<option value="'+v.id+'">'+v.name+'</option>').join('')+'</select>'+
            '<button class="obtn primary" data-ktwijs="'+r.ref+'">'+T('kt.wijs','Wijs toe')+'</button>'+
            '<button class="obtn" data-ktslim="'+r.ref+'">'+T('kt.slim','Slim')+'</button></span></div>'
        ).join('') : '<div class="tkc-who">'+T('kt.nietsgepland','Geen geplande ritten. Leden kunnen ritten dagen vooruit boeken.')+'</div>')+'</div>';
      html += '<div class="tkc h-volbreed"><h3>'+T('kt.lopend','Lopend')+' ('+bezig.length+')</h3>'+
        (bezig.length ? bezig.map(r =>
          '<div class="st-row"><span>'+r.customerCodename+' · '+tStatus(r.status)+
          '<span class="sub">'+(r.driver?r.driver.name:'?')+(r.vehicle?' · '+r.vehicle.name:'')+' · '+(r.to||'?')+' · '+(r.quote?eur(r.quote):'')+'</span></span></div>'
        ).join('') : '<div class="tkc-who">'+T('kt.geenlopend','Niets onderweg.')+'</div>')+'</div>';
    }
    if (kantoorSec === 'historie'){
      // ritgeschiedenis: gepagineerd en doorzoekbaar via de server, zodat dit
      // scherm er hetzelfde uitziet met tien of tien miljoen afgeronde ritten
      if (!histData){
        laadHistorie();
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.historie','Historie')+'</h3><div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
      } else {
        const h = histData;
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.historie','Historie')+' ('+h.total+')</h3>'+
          '<div class="tkc-who">'+T('kt.omzet','Totale ritomzet')+': <b class="s-12itpbj">'+eur(h.omzet)+'</b> · '+T('kt.nulcom','Voor aftrek van wat RTG volgens uw verkoopafspraak inhoudt.')+'</div>'+
          '<div class="s-1w18tsl"><input class="st-in h-flex1" id="ktHz" placeholder="'+T('kt.zoekrit','Zoek op gast, referentie of chauffeur')+'" value="'+histQ.replace(/"/g,'&quot;')+'">'+
          '<button class="obtn" id="ktHzGo">'+T('kt.zoek','Zoek')+'</button></div>'+
          (h.items.length ? h.items.map(r =>
            '<div class="st-row"><span>'+r.customerCodename+'<span class="sub">'+(r.from||'')+' → '+(r.to||'?')+' · '+ritRegel(r)+' · '+String(r.finishedAt||r.at).slice(0,16).replace('T',' ')+(r.driver?' · '+r.driver.name:'')+'</span></span>'+
            '<b class="s-12itpbj">'+(r.quote?eur(r.quote):'')+'</b></div>'
          ).join('') : '<div class="tkc-who">'+(histQ ? T('kt.nietsgevonden','Niets gevonden voor deze zoekopdracht.') : T('kt.geenhistorie','Nog geen afgeronde ritten.'))+'</div>')+
          (h.pages > 1 ? '<div class="s-tdpubh">'+
            '<button class="obtn" data-khist="-1"'+(h.page<=1?' disabled':'')+'>‹</button>'+
            '<span class="tkc-who s-40wpk4">'+T('kt.pagina','Pagina')+' '+h.page+' / '+h.pages+'</span>'+
            '<button class="obtn" data-khist="1"'+(h.page>=h.pages?' disabled':'')+'>›</button></div>' : '')+
          (h.total ? '<div class="st-form"><button class="bigbtn" id="ktCsv">'+T('kt.csv','Exporteer alles als CSV')+' ('+h.total+')</button></div>' : '')+'</div>';
      }
    }
    if (kantoorSec === 'vloot'){
      const wagens = state.fleet || [];
      html += '<div class="tkc h-volbreed"><h3>'+(type==='jet'?''+T('kt.vloot','Vloot'):''+T('kt.vloot','Vloot'))+' ('+wagens.length+')</h3>'+
        (wagens.length ? wagens.map(v =>
          '<div class="st-row"><span>'+v.name+(v.active?'':' · '+T('kt.offline','offline'))+'<span class="sub">'+(v.plate||'')+' · '+v.seats+' '+T('tbl.pers','pers.')+'</span></span>'+
          '<span class="acts"><button class="obtn'+(v.active?' primary':' warn')+'" data-ktvt="'+v.id+'">'+(v.active?T('kt.isopen','Open'):T('kt.isclosed','Dicht'))+'</button>'+
          '<button class="obtn warn" data-ktvd="'+v.id+'">✕</button></span></div>'
        ).join('') : '<div class="tkc-who">'+T('kt.geenvloot','Nog geen voertuigen.')+'</div>')+
        '<div class="st-form"><input class="st-in" id="ktVn" placeholder="'+T('kt.vnaam','Naam, bijv. Mercedes S-klasse')+'">'+
        '<div class="row-gap"><input class="st-in h-flex2" id="ktVp" placeholder="'+T('kt.kenteken','Kenteken / registratie')+'"><input class="st-in h-flex1" id="ktVs" type="number" placeholder="4"></div>'+
        '<button class="bigbtn h-mt20" id="ktVAdd">'+T('kt.vadd','Voertuig toevoegen')+'</button></div></div>';
    }
/* TREASURY: geld dat binnenkomt is niet hetzelfde als geld dat van u is.

   De klassieke manier waarop een horecazaak omvalt, is niet dat er te weinig
   binnenkwam maar dat er te veel uitging omdat het saldo eruitzag als winst. Er
   zat btw in die nog afgedragen moest worden en er kwam een loonrun aan.

   Dit bord houdt daarom VIER getallen uit elkaar die op elk ander scherm een
   getal zijn -- saldo, apart gezet, vastgezet en beschikbaar -- en zet daar het
   enige antwoord onder dat een ondernemer echt zoekt: hoeveel kan ik vandaag
   uitgeven zonder dat het straks pijn doet.

   HET HEEFT TANDEN, en dat is geen schermkwestie: `uitbetaal` op de server
   betaalt BESCHIKBAAR uit en niet het saldo (kern/pay/kassa.js). Zonder die
   helft zou dit bord een geruststelling tonen die de volgende uitbetaling
   meeneemt.

   WAT ER GESCHAT IS, ZEGT DAT OOK. De percentages zijn een instelling van de
   zaak, geen aangifte; kern/fiscaal rekent de werkelijke btw. Dat staat op het
   scherm en niet alleen in de code -- een apart gezet bedrag dat zich voordoet
   als een afdracht is gevaarlijker dan geen bedrag. */
    if (kantoorSec === 'treasury'){
      if (!tresData){
        laadTreasury();
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.treasury','Treasury')+'</h3><div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
      } else if (tresData.error){
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.treasury','Treasury')+'</h3><div class="tkc-who">'+tresData.error+'</div></div>';
      } else {
        const tr = tresData;
        if (tresMsg){ html += '<div class="tkc h-volbreed h-goudrand">'+tresMsg+'</div>'; }
        /* De vier getallen naast elkaar, en met opzet niet opgeteld tot een
           "totaal". Wie ze optelt, krijgt het saldo terug -- en dat getal was
           nou juist het misverstand. */
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.trstand','Wat er staat')+'</h3>'+
          '<div class="st-row"><span>'+T('kt.trsaldo','Op uw RTG-rekening')+'</span><b>'+eur(tr.saldo/100)+'</b></div>'+
          '<div class="st-row"><span>'+T('kt.trapart','Zelf apart gezet')+'<span class="sub">'+T('kt.trapartsub','btw, loonreserve')+'</span></span><b>'+eur(tr.apartGezet/100)+'</b></div>'+
          (tr.gereserveerd ? '<div class="st-row"><span>'+T('kt.trvast','Vastgezet bij een lid')+'<span class="sub">'+T('kt.trvastsub','borgen die nog lopen')+'</span></span><b>'+eur(tr.gereserveerd/100)+'</b></div>' : '')+
          '<div class="st-row"><span><b>'+T('kt.trvrij','Beschikbaar')+'</b><span class="sub">'+T('kt.trvrijsub','dit kan worden uitbetaald')+'</span></span><b>'+eur(tr.beschikbaar/100)+'</b></div>'+
          (tr.onderBuffer
            ? '<div class="tkc-who">'+T('kt.tronder','U zit onder de bodem die u zelf heeft ingesteld. Dat is geen storing, maar het is wel het signaal waar u de bodem voor heeft gezet.')+'</div>'
            : '<div class="st-row"><span>'+T('kt.trliq','Vrij boven uw eigen bodem')+'</span><b>'+eur(tr.vrijeLiquiditeit/100)+'</b></div>')+
          '<div class="tkc-who">'+T('kt.trvandaag','Vandaag ontvangen')+': '+eur(tr.ontvangenVandaag/100)+'</div></div>';

        /* De oormerken zelf, elk met een knop om vrij te geven -- dat is de
           handeling die erbij hoort: de btw is afgedragen, dus het geld is weer
           van u. Zonder die knop is apart zetten een eenrichtingsweg. */
        const om = tr.oormerken || [];
        html += '<div class="tkc"><h3>'+T('kt.troorm','Apart gezet')+'</h3>'+
          (om.length ? om.map(o => '<div class="st-row"><span>'+o.naam+
            (o.doel ? '<span class="sub">'+o.doel+'</span>' : '')+'</span>'+
            '<span><b>'+eur(o.centen/100)+'</b> <button class="obtn" data-trvrij="'+o.id+'">'+T('kt.trvrijgeef','Vrijgeven')+'</button></span></div>').join('')
            : '<div class="tkc-who">'+T('kt.trgeenoorm','U heeft nog niets apart gezet.')+'</div>')+
          '<div class="st-form"><div class="row-gap"><input class="st-in h-flex2" id="trNaam" placeholder="'+T('kt.trnaam','Waarvoor, bijv. Btw Q3')+'"><input class="st-in h-flex1" id="trBedrag" type="number" inputmode="decimal" placeholder="€"></div>'+
          '<button class="bigbtn h-mt20" id="trApart">'+T('kt.trapartzet','Apart zetten')+'</button></div>'+
          '<div class="tkc-who">'+T('kt.troormnote','Er beweegt geen geld: apart gezet geld staat gewoon op uw rekening. Het telt alleen niet mee als beschikbaar, en gaat dus niet mee bij een uitbetaling.')+'</div></div>';

        /* De regels die het automatisch doen. Per ONTVANGST en niet een keer per
           dag: een dagelijkse taak is een taak die kan uitvallen, en dan is er
           een dag waarop het saldo weer als winst leest. */
        const b = tr.beleid || {};
        html += '<div class="tkc"><h3>'+T('kt.trregels','Automatisch bij elke ontvangst')+'</h3>'+
          '<div class="st-form"><div class="row-gap">'+
          '<input class="st-in h-flex1" id="trBtw" type="number" inputmode="decimal" placeholder="'+T('kt.trbtwpct','Btw %')+'" value="'+(b.btwPct||0)+'">'+
          '<input class="st-in h-flex1" id="trLoon" type="number" inputmode="decimal" placeholder="'+T('kt.trloonpct','Loon %')+'" value="'+(b.payrollPct||0)+'">'+
          '<input class="st-in h-flex1" id="trBuffer" type="number" inputmode="decimal" placeholder="'+T('kt.trbuffer','Bodem €')+'" value="'+((b.bufferCenten||0)/100)+'">'+
          '</div><button class="bigbtn h-mt20" id="trBeleid">'+T('kt.trbewaar','Bewaren')+'</button></div>'+
          '<div class="tkc-who">'+T('kt.trschat','Deze percentages zijn een schatting die u zelf instelt. De werkelijke btw-aangifte rekent uw boekhouding; dit zet alleen geld apart.')+'</div></div>';

        /* WAAR DE EURO HEEN GING. Let op de vlag per regel: de kosten staan echt
           in het grootboek, het btw- en loondeel zijn een percentage. Een
           schatting die zich voordoet als een afdracht is gevaarlijker dan geen
           bedrag, dus staat het verschil op het scherm. */
        if (tresGraaf && tresGraaf.opsplitsing){
          html += '<div class="tkc h-volbreed"><h3>'+T('kt.trgraaf','Waar uw omzet heen ging')+'</h3>'+
            '<div class="tkc-who">'+T('kt.trperiode','Laatste')+' '+tresGraaf.sindsDagen+' '+T('kt.trdagen','dagen')+' · '+
              tresGraaf.aantal+' '+T('kt.trbetalingen','betalingen')+' · '+eur(tresGraaf.ontvangen/100)+'</div>'+
            tresGraaf.opsplitsing.map(o => '<div class="st-row"><span>'+o.wat+
              '<span class="sub">'+(o.afgeleid ? T('kt.trafgeleid','geschat &middot; ')+o.uitleg : T('kt.trecht','uit het grootboek'))+'</span></span>'+
              '<b>'+eur(o.centen/100)+'</b></div>').join('')+
            '</div>';
        }
      }
    }
/* het tarief van de zaak */
    if (kantoorSec === 'tarief'){
      const t2 = (state.settings && state.settings.tarief) || {};
      html += '<div class="tkc"><h3>'+T('kt.tarief','Tarief')+'</h3>'+
        '<div class="tkc-who">'+T('kt.tarief.s','Elke aanvraag krijgt hiermee direct een vaste nettoprijs voor het lid.')+'</div>'+
        '<div class="st-form">'+
        '<label class="soft-xs">'+T('kt.start','Starttarief (€)')+'</label><input class="st-in" id="ktTa" type="number" step="0.1" value="'+(t2.start||0)+'">'+
        '<label class="soft-xs">'+T('kt.perkm','Per kilometer (€)')+'</label><input class="st-in" id="ktTb" type="number" step="0.1" value="'+(t2.perKm||0)+'">'+
        '<label class="soft-xs">'+T('kt.min','Minimumprijs (€)')+'</label><input class="st-in" id="ktTc" type="number" step="1" value="'+(t2.minimum||0)+'">'+
        '<button class="bigbtn h-mt20" id="ktTSave">'+T('kt.tsave','Tarief opslaan')+'</button></div></div>';
    }
    if (kantoorSec === 'vandaag'){
      // het slimme vandaag-bord van de dienstverlener (zzp, chef, wellness)
      if (!vakData){
        laadVakwerk();
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.vandaag','Vandaag')+'</h3><div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
      } else if (vakData.error){
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.vandaag','Vandaag')+'</h3><div class="tkc-who">'+vakData.error+'</div></div>';
      } else {
        const v = vakData, k = v.kpi;
        const rij = (b, knop) => '<div class="st-row"><span>'+(b.soort==='product'?'':'')+' '+b.dienst+
          '<span class="sub">'+b.klant+(b.tijd?' · '+b.tijd:(b.datum?' · '+b.datum:' · '+T('kt.geendatum','nog geen datum')))+(b.duurMin?' · '+b.duurMin+' min':'')+'</span></span>'+
          '<span class="acts"><b class="s-i5p02d">'+eur(b.prijs)+'</b>'+(knop||'')+'</span></div>';
        // KPI-strip
        html += '<div class="tkc h-volbreed"><h3>'+T('kt.vandaag','Vandaag')+' · '+v.label+'</h3>'+
          '<div class="s-fn152f">'+
          [[T('vk.omzetvd','Omzet vandaag'), eur(k.omzetVandaag)],
           [T('vk.omzetwk','Deze week'), eur(k.omzetWeek)],
           [T('vk.omzetmnd','Deze maand'), eur(k.omzetMaand)],
           [T('vk.gembon','Gem. bon'), eur(k.gemBon)],
           [T('vk.open','Open aanvragen'), k.openAanvragen],
           [T('vk.bezet','Bezet vandaag'), k.bezetUurVandaag+' u']]
          .map(x => '<div class="s-yabwgt">'+
            '<div class="s-1pbo3xb">'+x[0]+'</div>'+
            '<div class="s-ifv4d7">'+x[1]+'</div></div>').join('')+'</div>'+
          '<div class="tkc-who h-mt50">'+T('vk.nulcom','Wat RTG inhoudt, staat bij Boekhouding in uw verkoopafspraak. Bij RTG Pay gaat ook het tarief van de betaaldienst eraf.')+'</div></div>';
        // aanvragen die op bevestiging wachten
        html += '<div class="tkc h-volbreed"><h3>'+T('vk.tebev','Wacht op bevestiging')+' ('+v.teBevestigen.length+')</h3>'+
          (v.teBevestigen.length ? v.teBevestigen.map(b => rij(b, '<button class="obtn primary" data-vakbev="'+b.ref+'">'+T('vk.bevestig','Bevestig')+'</button>')).join('')
            : '<div class="tkc-who">'+T('vk.geentebev','Geen openstaande aanvragen.')+'</div>')+'</div>';
        // het vandaag-bord
        html += '<div class="tkc h-volbreed"><h3>'+T('vk.vandaaglijst','Vandaag')+' ('+v.vandaag.length+')</h3>'+
          (v.vandaag.length ? v.vandaag.map(b => rij(b, b.status==='bevestigd' ? '<button class="obtn" data-vakaf="'+b.ref+'">'+T('vk.afronden','Afronden')+'</button>' : '')).join('')
            : '<div class="tkc-who">'+T('vk.geenvandaag','Vandaag staat er niets in de agenda.')+'</div>')+'</div>';
        // de eerstvolgende afspraken
        if (v.binnenkort.length) html += '<div class="tkc h-volbreed"><h3>'+T('vk.binnenkort','Binnenkort')+' ('+v.binnenkort.length+')</h3>'+
          v.binnenkort.slice(0,12).map(b => rij(b, '')).join('')+'</div>';
        // boekingen zonder datum die nog gepland moeten worden
        if (v.zonderDatum.length) html += '<div class="tkc h-volbreed"><h3>'+T('vk.zonderdatum','Nog te plannen')+' ('+v.zonderDatum.length+')</h3>'+
          v.zonderDatum.map(b => rij(b, b.status==='aangevraagd' ? '<button class="obtn primary" data-vakbev="'+b.ref+'">'+T('vk.bevestig','Bevestig')+'</button>' : '')).join('')+'</div>';
        // de beschikbaarheid: werkdagen en openingstijden waarin leden boeken
        if (vakUren){
          const dagNamen = ['Zo','Ma','Di','Wo','Do','Vr','Za'];
          html += '<div class="tkc h-volbreed"><h3>'+T('vk.beschik','Beschikbaarheid')+'</h3>'+
            '<div class="tkc-who h-mt0">'+T('vk.beschik.s','Leden boeken alleen binnen deze werkdagen en tijden; de app biedt vrije tijdvakken aan op basis van de duur van de dienst.')+'</div>'+
            '<div class="s-11eanzr">'+
            dagNamen.map((d,i)=>'<button class="obtn'+(vakUren.dagen[i]?' primary':'')+'" data-vakdag="'+i+'">'+d+'</button>').join('')+'</div>'+
            '<div class="row-gap"><label class="soft-xs s-bvoq63">'+T('vk.van','Van')+'</label><input class="st-in h-flex1" id="vakVan" type="time" value="'+vakUren.van+'">'+
            '<label class="soft-xs s-bvoq63">'+T('vk.tot','Tot')+'</label><input class="st-in h-flex1" id="vakTot" type="time" value="'+vakUren.tot+'"></div>'+
            '<button class="bigbtn h-mt40" id="vakUrenSave">'+T('vk.urenopslaan','Beschikbaarheid opslaan')+'</button></div>';
        }
        // de genre-bewuste AI-assistent
        html += '<div class="tkc h-volbreed"><h3>'+T('vk.assistent','Meedenken met de assistent')+'</h3>'+
          '<div class="st-form"><input class="st-in" id="vakQ" placeholder="'+T('vk.aiplace','Bijv. waar moet ik me vandaag op richten?')+'">'+
          '<button class="bigbtn" id="vakAi"'+(vakAiBusy?' disabled':'')+'>'+(vakAiBusy?T('vk.aidenkt','De assistent denkt na...'):T('vk.aivraag','Vraag advies'))+'</button></div>'+
          (vakAiMsg ? '<div class="s-g1lqtw">'+vakAiMsg+'</div>' : '')+'</div>';
      }
    }
    if (kantoorSec === 'diensten'){
      // het aanbod van de zelfstandige: diensten en producten, eigen beheer
      const sv = state.services || [];
      html += '<div class="tkc h-volbreed"><h3>'+T('kt.aanbod','Uw diensten en producten')+' ('+sv.length+')</h3>'+
        (sv.length ? sv.map(x =>
          '<div class="st-row"><span>'+(x.soort==='product'?'':'')+' '+x.name+'<span class="sub">'+(x.desc||'')+(x.duurMin?' · '+x.duurMin+' min':'')+'</span></span>'+
          '<span class="acts"><b class="s-i5p02d">'+eur(x.price)+'</b><button class="obtn warn" data-svdel="'+x.id+'">✕</button></span></div>').join('')
          : '<div class="tkc-who">'+T('kt.geenaanbod','Nog geen aanbod. Voeg hieronder uw eerste dienst of product toe.')+'</div>')+
        '<div class="st-form"><input class="st-in" id="svNaam" placeholder="'+T('kt.svnaam','Naam, bijv. Personal styling')+'">'+
        '<input class="st-in" id="svDesc" placeholder="'+T('kt.svdesc','Korte omschrijving')+'">'+
        '<div class="row-gap"><input class="st-in h-flex1" id="svPrijs" type="number" placeholder="€">'+
        '<input class="st-in h-flex1" id="svDuur" type="number" placeholder="'+T('kt.svduur','min.')+'">'+
        '<select class="st-in h-flex1" id="svSoort"><option value="dienst">'+T('kt.svdienst','Dienst')+'</option><option value="product">'+T('kt.svproduct','Product')+'</option></select></div>'+
        '<button class="bigbtn h-mt20" id="svAdd">'+T('kt.svadd','Zet in de RTG-app')+'</button></div>'+
        '<div class="tkc-who">'+T('kt.svnote','Leden zien dit direct in de app en boeken met datum en tijd.')+'</div></div>';
    }
    /* Vakwerk Pro, tweede laag: vaste afspraken, wachtlijst, beoordelingen
       en de team-capaciteit -- ook dit elders betaalde functies. */
    if (kantoorSec === 'vandaag' && vakData && !vakData.error && vakPro && vakPro.ok){
      if ((vakPro.offertes || []).length) html += '<div class="tkc h-volbreed"><h3>Offertes</h3>' + vakPro.offertes.map(o => {
        const id = esc(o.id);
        const veld = (naam, type, label, waarde) => '<label>' + label + '<input class="st-in" type="' + type + '" data-vp' + naam + '="' + id + '" value="' + esc(waarde || '') + '"></label>';
        return '<div class="st-row"><div><b>' + esc(o.klant) + '</b><p>' + esc(o.omschrijving) + '</p><p>' + esc(o.status) + (o.boekingStatus ? ' · boeking ' + esc(o.boekingStatus) : '') + '</p>' +
          (o.status === 'aangevraagd' ? veld('prijs', 'number', 'Prijs in euro', '') + veld('toel', 'text', 'Toelichting', '') +
            (o.aanvraagId ? veld('datum', 'date', 'Datum', o.wens) + veld('tijd', 'time', 'Begintijd bij de zaak', '') + veld('duur', 'number', 'Duur in minuten', 60) + veld('geldig', 'datetime-local', 'Geldig tot', '') : '') +
            '<button class="obtn" data-vpbied="' + id + '">Offerte aanbieden</button><button class="obtn" data-vpwei="' + id + '">Afwijzen</button>' : '') + '</div></div>';
      }).join('') + '</div>';
      // vaste afspraken: het ritme per klant; de motor plant, u bevestigt
      if ((vakPro.ritmes || []).length) html += '<div class="tkc h-volbreed"><h3>'+T('vp.ritmes','Vaste afspraken')+' ('+vakPro.ritmes.length+')</h3>'+
        '<div class="tkc-who h-mt0">'+T('vp.ritmes.s','Terugkerende klussen: de app plant telkens de volgende afspraak als aanvraag in; u bevestigt gewoon. Stoppen kan door beide kanten.')+'</div>'+
        vakPro.ritmes.map(r =>
          '<div class="st-row"><span>'+r.klant+'<span class="sub">'+r.dienst+' · '+(r.intervalWeken===1?T('vp.elkeweek','elke week'):T('vp.elke','elke')+' '+r.intervalWeken+' '+T('vp.weken','weken'))+' · '+r.tijd+' · '+T('vp.laatst','laatst')+' '+r.laatst+'</span></span>'+
          '<span class="acts"><button class="obtn warn" data-vprstop="'+r.id+'">'+T('vp.stop','Stop')+'</button></span></div>').join('')+'</div>';
      // de wachtlijst: wie wacht op een plek; uitnodigen is een seintje, geen boeking
      if ((vakPro.wachtlijst || []).length) html += '<div class="tkc h-volbreed"><h3>'+T('vp.wacht','Wachtlijst')+' ('+vakPro.wachtlijst.length+')</h3>'+
        '<div class="tkc-who h-mt0">'+T('vp.wacht.s','Bij een geweigerde of vrijgevallen afspraak krijgt de eerste wachtende vanzelf bericht; uitnodigen kan ook met de hand. Het lid boekt altijd zelf.')+'</div>'+
        vakPro.wachtlijst.map(w =>
          '<div class="st-row"><span>'+w.klant+'<span class="sub">'+w.datum+(w.dienst?' · '+w.dienst:'')+'</span></span>'+
          '<span class="acts">'+(w.uitgenodigd?'<span class="sub">'+T('vp.uitgenodigd','uitgenodigd')+'</span>':'<button class="obtn" data-vpwnodig="'+w.id+'">'+T('vp.nodig','Nodig uit')+'</button>')+'</span></div>').join('')+'</div>';
      // beoordelingen: het gemiddelde en de laatste woorden van klanten
      if (vakPro.beoordelingen && vakPro.beoordelingen.score) html += '<div class="tkc h-volbreed"><h3>'+T('vp.reviews','Beoordelingen')+' · ✶ '+vakPro.beoordelingen.score.score+' ('+vakPro.beoordelingen.score.aantal+')</h3>'+
        vakPro.beoordelingen.recent.map(r =>
          '<div class="st-row"><span>✶ '+r.sterren+' · '+r.klant+'<span class="sub">'+r.dienst+(r.tekst?' · "'+r.tekst+'"':'')+' · '+r.datum+'</span></span></div>').join('')+'</div>';
      // team-capaciteit: zoveel vaklieden tegelijk, zoveel boekingen naast elkaar
      if (vakUren) html += '<div class="tkc h-volbreed"><h3>'+T('vp.cap','Team-capaciteit')+'</h3>'+
        '<div class="tkc-who h-mt0">'+T('vp.cap.s','Hoeveel vaklieden werken er tegelijk? Zoveel boekingen mogen elkaar overlappen in de tijdvakken (1 = eenmanszaak).')+'</div>'+
        '<div class="row-gap"><input class="st-in" id="vpCap" type="number" min="1" max="20" value="'+(vakUren.capaciteit||1)+'" style="width:5.5rem;">'+
        '<button class="obtn" id="vpCapZet">'+T('vp.bewaar','Bewaar')+'</button></div></div>';
    }
/* een prijs doorgeven aan RTG */
    if (kantoorSec === 'prijzen'){
      const h = state.prices || [];
      html += '<div class="tkc"><h3>'+T('kt.newprice','Prijs doorgeven aan RTG')+'</h3>'+
        '<div class="st-form"><input class="st-in" id="kPrS" placeholder="'+T('kt.service','Dienst, bijv. Luchthaven, centrum')+'">'+
        '<input class="st-in" id="kPrP" type="number" inputmode="decimal" placeholder="€">'+
        '<button class="bigbtn h-mt20" id="kPrSend">'+T('kt.sendprice','Verstuur naar RTG')+'</button></div>'+
        '<div class="tkc-who">'+T('kt.pricenote','RTG-leden betalen uw nettoprijs. Wat RTG inhoudt, staat bij Boekhouding in uw verkoopafspraak. Bij RTG Pay gaat ook het tarief van de betaaldienst eraf.')+'</div></div>';
      html += '<div class="tkc"><h3>'+T('sup.pricehist','Eerder doorgegeven')+'</h3>'+
        (h.length ? h.slice(0,10).map(p=>'<div class="st-row"><span>'+p.service+'<span class="sub">'+timeAgo(p.at)+'</span></span><b class="s-12itpbj">'+eur(p.price)+'</b></div>').join('')
        : '<div class="tkc-who">'+T('sup.noprices','Nog geen prijzen doorgegeven.')+'</div>')+'</div>';
    }
    if (kantoorSec === 'marketing'){
      const photos = state.photos || [];
      html += '<div class="tkc"><h3>'+T('sup.photos','Foto\'s op uw pagina')+' ('+photos.length+'/6)</h3>'+
        '<div class="ph-grid h-mt50">'+
        photos.map((p,i)=>'<div class="ph"><img src="'+p+'" alt=""><button data-kphd="'+i+'">✕</button></div>').join('')+
        (photos.length<6?'<label class="ph add">+<input type="file" id="kPhFile" accept="image/jpeg,image/png,image/webp" style="display:none;"></label>':'')+
        '</div><div class="tkc-who">'+T('sup.photonote','Gasten zien deze foto\'s in de RTG-app bij uw pagina, direct na plaatsen.')+'</div></div>';
      html += '<div class="tkc"><h3>'+T('sup.salonpub','Publiceer op De Salon')+'</h3>'+
        '<div class="st-form"><textarea class="st-in s-1olxuka" id="kSpText" placeholder="'+T('kt.salonph','Vertel RTG-leden over uw nieuwste aanbod, suite of avond...')+'"></textarea>'+
        (photos.length?'<div class="ph-pick">'+photos.map((p,i)=>'<img src="'+p+'" data-kpick="'+i+'" alt="">').join('')+'</div>':'')+
        '<div id="kSpProd"></div><button class="bigbtn" id="kSpPost">'+T('sup.salonpost','Publiceer als RTG-partner')+'</button></div>'+
        '<div class="tkc-who">'+T('sup.salonnote','Uw bericht staat er direct, zonder wachttijd (de 7-dagen-regel geldt alleen voor leden). Alle leden zien het met uw bedrijfsnaam als partner; uw volgers krijgen een melding.')+'</div></div>';
      // het verplichte Salon-bedrijfsaccount met marketinggereedschap en cijfers
      if (!mktData){
        laadMarketing();
        html += '<div class="tkc h-volbreed"><h3>✦ '+T('mk.salon','Uw Salon-bedrijfsaccount')+'</h3><div class="tkc-who">'+T('kt.laden','Laden...')+'</div></div>';
      } else if (mktData.error){
        html += '<div class="tkc h-volbreed"><h3>✦ '+T('mk.salon','Uw Salon-bedrijfsaccount')+'</h3><div class="tkc-who">'+mktData.error+'</div></div>';
      } else {
        const mk = mktData;
        if (mktMsg){ html += '<div class="tkc s-9ncju4">'+mktMsg+'</div>'; }
        html += '<div class="tkc h-volbreed"><h3>✦ '+T('mk.salon','Uw Salon-bedrijfsaccount')+'</h3>'+
          '<div class="tkc-who">'+T('mk.salon.s','Vast onderdeel van uw RTG-partnerschap: leden volgen uw zaak en krijgen een melding bij elk bericht.')+'</div>'+
          '<div class="s-116fi4o">'+
          [[T('mk.volgers','Volgers'), mk.volgers], [T('mk.posts','Berichten'), mk.posts], ['Likes', mk.likes], [T('mk.reacties','Reacties'), mk.reacties]]
          .map(x => '<div class="s-1fnwq24">'+
            '<div class="s-c8fkab">'+x[1]+'</div>'+
            '<div class="s-1wpvz51">'+x[0]+'</div></div>').join('')+'</div>'+
          '<div class="st-form"><textarea class="st-in s-1a76yta" id="mkBio" placeholder="'+T('mk.bioph','Uw bio op De Salon, bijv. aan zee sinds 1998, drie generaties.')+'">'+(mk.bio||'')+'</textarea>'+
          '<button class="obtn primary" id="mkBioSave" style="align-self:flex-start;">'+T('mk.biosave','Bio opslaan')+'</button></div></div>';
        html += '<div class="tkc"><h3>'+T('mk.deal','Exclusieve aanbieding')+'</h3>'+
          '<div class="tkc-who">'+T('mk.deal.s','Alleen voor leden; zij claimen met een persoonlijke code die u aan de kassa verzilvert. Pure klantbinding.')+'</div>'+
          '<div class="st-form"><input class="st-in" id="mkDt" placeholder="'+T('mk.dealtitel','Titel, bijv. Amuse van het huis')+'">'+
          '<input class="st-in" id="mkDx" placeholder="'+T('mk.dealtekst','Tekst, bijv. Bij elk diner deze maand')+'">'+
          '<input class="st-in" id="mkDg" type="date">'+
          '<button class="bigbtn" id="mkDealGo">'+T('mk.dealgo','Zet op De Salon')+'</button></div>'+
          (mk.deals.length ? mk.deals.map(d2 =>
            '<div class="st-row"><span>'+d2.titel+'<span class="sub">'+(d2.geldigTot?'t/m '+d2.geldigTot+' · ':'')+d2.claims+' '+T('mk.claims','geclaimd')+' · '+d2.verzilverd+' '+T('mk.verzilverd','verzilverd')+'</span></span></div>').join('') : '')+
          '<div class="s-v4g2d9"><input class="st-in h-flex1" id="mkCode" placeholder="RTG-D-XXXXXX">'+
          '<button class="obtn" id="mkRedeem">'+T('mk.innen','Verzilver')+'</button></div></div>';
        html += '<div class="tkc"><h3>'+T('mk.poll','Vraag het uw leden (poll)')+'</h3>'+
          '<div class="tkc-who">'+T('mk.poll.s','Marketinginzicht: laat leden kiezen en zie live de uitslag.')+'</div>'+
          '<div class="st-form"><input class="st-in" id="mkPv" placeholder="'+T('mk.pollvraag','Vraag, bijv. welk menu in december?')+'">'+
          '<input class="st-in" id="mkP1" placeholder="'+T('mk.optie','Optie')+' 1"><input class="st-in" id="mkP2" placeholder="'+T('mk.optie','Optie')+' 2"><input class="st-in" id="mkP3" placeholder="'+T('mk.optie','Optie')+' 3 ('+T('mk.optioneel','optioneel')+')">'+
          '<button class="bigbtn" id="mkPollGo">'+T('mk.pollgo','Plaats de poll')+'</button></div>'+
          (mk.polls.length ? mk.polls.map(pl =>
            '<div class="h-mt40"><div class="tkc-who s-1btm41d">'+pl.vraag+'</div>'+
            pl.opties.map(o => '<div class="st-row" style="padding:0.3rem 0;"><span class="sub">'+o.tekst+'</span><b class="s-12itpbj">'+o.stemmen+'</b></div>').join('')+'</div>').join('') : '')+'</div>';
      }
      // pr-plus (los script leverancier-pr.js): planner, nieuwsbrief, bereik
      html += '<div id="prPlusWortel" class="s-q28qmq"></div>';
    }
    return html;
  }

  function bindKantoor(el){
    const reisApi = maakReisApi(el);
    if (window.RTGReisketenWerktafel) window.RTGReisketenWerktafel.mount(el.querySelector('#zaakReisContracten'), reisApi);
    if (window.RTGReisketenLeverancier) window.RTGReisketenLeverancier.mount(el.querySelector('#zaakReisOpdrachten'), reisApi);
    el.querySelectorAll('[data-ksec]').forEach(b => b.addEventListener('click', () => { kantoorSec = b.dataset.ksec; kantoorMsg=''; histData = null; histPage = 1; boData = null; finData = null; finMsg = ''; mktData = null; mktMsg = ''; invData = null; vakData = null; vakAiMsg = ''; vakUren = null; thuisData = null; wvData = null; tresData = null; tresGraaf = null; tresMsg = ''; renderStation(); }));
    // Salon-bedrijfsaccount: bio, aanbiedingen (plaatsen en verzilveren) en polls
    const mkB = el.querySelector('#mkBioSave'); if (mkB) mkB.addEventListener('click', async () => {
      try { await API.call('/supplier/salon/bio', { bio: el.querySelector('#mkBio').value }); mktMsg = ''+T('mk.bioklaar','Bio opgeslagen.'); mktData = null; renderStation(); } catch(e){ toast(e.message); }
    });
    const mkD = el.querySelector('#mkDealGo'); if (mkD) mkD.addEventListener('click', async () => {
      try {
        await API.call('/supplier/salon/deal', { titel: el.querySelector('#mkDt').value, text: el.querySelector('#mkDx').value, geldigTot: el.querySelector('#mkDg').value });
        mktMsg = ''+T('mk.dealklaar','Aanbieding staat op De Salon.');
        mktData = null;
        renderStation();
      } catch(e){ toast(e.message); }
    });
    const mkR = el.querySelector('#mkRedeem'); if (mkR) mkR.addEventListener('click', async () => {
      try {
        const d = await API.call('/supplier/salon/deal/redeem', { code: el.querySelector('#mkCode').value });
        mktMsg = ''+T('mk.geind','Verzilverd:')+' <b>'+d.titel+'</b> · '+d.codename;
        mktData = null;
        renderStation();
      } catch(e){ toast(e.message); }
    });
    const mkP = el.querySelector('#mkPollGo'); if (mkP) mkP.addEventListener('click', async () => {
      try {
        await API.call('/supplier/salon/poll', { vraag: el.querySelector('#mkPv').value,
          opties: [el.querySelector('#mkP1').value, el.querySelector('#mkP2').value, el.querySelector('#mkP3').value].filter(x => x && x.trim()) });
        mktMsg = ''+T('mk.pollklaar','Poll staat op De Salon.');
        mktData = null;
        renderStation();
      } catch(e){ toast(e.message); }
    });
    // boekhouding: land en uurloon opslaan, cadeaukaarten en de AI-boekhouder
/* De handelingen van het treasury-bord (leverancier-19b.js): apart zetten,
   vrijgeven en de automatische regels.

   LOSSE REGELS EN GEEN FUNCTIE, en dat is hier geen stijlkeuze. De delen van
   deze app zijn stukken van EEN bestand: leverancier-21.js begint bindKantoor()
   en leverancier-22.js loopt daar middenin door. Een fragment landt dus in de
   scope waar zijn buren staan. Dit blok stond eerst als `function
   bindTreasury(el)` in een fragment tussen 20 en 21 -- en dat is de scope van de
   tekenfunctie, niet van bindKantoor. De aanroep werd daarmee een
   ReferenceError en het treasury-vak bleef leeg; scripts/check.js regel 37 ving
   dat voordat een mens het zag.

   Eigen fragment omdat leverancier-21.js er anders over de keuringsgrens van
   10240 byte gaat. Het sorteert na 21 en voor 22, dus middenin bindKantoor --
   precies waar deze regels horen.

   Vrijgeven is de handeling die er echt bij hoort. De btw is afgedragen, dus
   het geld is weer van u; zonder die knop is apart zetten een eenrichtingsweg. */

    /* TREASURY (leverancier-19b.js). Drie handelingen: apart zetten, vrijgeven
       en de automatische regels. Vrijgeven is de handeling die er echt bij
       hoort -- de btw is afgedragen, dus het geld is weer van u; zonder die
       knop is apart zetten een eenrichtingsweg. */
    el.querySelectorAll('[data-trvrij]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/pay/treasury/vrij', { id: b.dataset.trvrij });
        tresMsg = ''+T('kt.trvrijklaar','Vrijgegeven. Dit bedrag is weer beschikbaar.'); }
      catch(e){ tresMsg = e.message; }
      tresData = null; tresGraaf = null; laadTreasury();
    }));
    const trA = el.querySelector('#trApart'); if (trA) trA.addEventListener('click', async () => {
      const naam = (el.querySelector('#trNaam')||{}).value || '';
      const euroIn = parseFloat(((el.querySelector('#trBedrag')||{}).value || '').replace(',', '.'));
      if (!naam || !isFinite(euroIn)) { toast(T('kt.trvul','Vul een naam en een bedrag in.')); return; }
      try { await API.call('/supplier/pay/treasury/apart', { naam: naam, centen: Math.round(euroIn * 100) });
        tresMsg = ''+T('kt.trapartklaar','Apart gezet. Dit gaat niet mee bij een uitbetaling.'); }
      catch(e){ tresMsg = e.message; }
      tresData = null; tresGraaf = null; laadTreasury();
    });
    const trB = el.querySelector('#trBeleid'); if (trB) trB.addEventListener('click', () => {
      const num = (id) => parseFloat(((el.querySelector(id)||{}).value || '').replace(',', '.'));
      const buf = num('#trBuffer');
      treasuryZet({ btwPct: num('#trBtw'), payrollPct: num('#trLoon'),
        bufferCenten: isFinite(buf) ? Math.round(buf * 100) : undefined },
      ''+T('kt.trbeleidklaar','De regels staan. Vanaf de volgende ontvangst gaat dit deel meteen apart.'));
    });
/* de instellingen van de zaak opslaan */
    const fnS = el.querySelector('#fnSave'); if (fnS) fnS.addEventListener('click', async () => {
      try {
        await API.call('/supplier/settings', { land: el.querySelector('#fnLand').value, uurloon: Number(el.querySelector('#fnUur').value) });
        finData = null; finMsg = '';
        await refresh();
      } catch(e){ toast(e.message); }
    });
    const fnP = el.querySelector('#fnPdf'); if (fnP) fnP.addEventListener('click', () => dlBestand('/supplier/finance/export', { formaat: 'pdf' }, 'RTG-boekhouding.pdf'));
    const fnC = el.querySelector('#fnCsv'); if (fnC) fnC.addEventListener('click', () => dlBestand('/supplier/finance/export', { formaat: 'csv' }, 'RTG-boekhouding.csv'));
    afspraakBedrading(el); // de verkoopafspraak; zie leverancier-12a4.js
    btwBedrading(el); // de knoppen van de btw-aangifte; zie leverancier-12a.js
    const gS = el.querySelector('#gcSell'); if (gS) gS.addEventListener('click', async () => {
      /* TWEE MAATREGELEN, EN ZE DOEN VERSCHILLENDE DINGEN (TAKEN.md 4.60).
         De knop op slot vangt de DUBBELTIK: twee klikken binnen een seconde
         sturen niet twee verzoeken. De idem-sleutel vangt de HERHALING van
         dezelfde poging -- een hapering, of iemand die na een timeout opnieuw
         probeert terwijl het verzoek wel is aangekomen. Zonder de sleutel gaf
         dat een tweede cadeaukaart met saldo, en die is gewoon inwisselbaar. */
      if (gS.disabled) return;
      gS.disabled = true;
      try {
        const d = await API.call('/supplier/giftcard/sell', { bedrag: Number(el.querySelector('#gcBedrag').value) });
        finMsg = d.kaart.code
          ? ''+T('fn.gcklaar','Cadeaukaart verkocht. Geef deze code mee:')+' <b class="s-12itpbj">'+d.kaart.code+'</b> (€ '+d.kaart.bedrag+')'
          : T('fn.gceenmaal','Deze kaart is al verkocht; de code wordt maar een keer getoond.');
        finData = null;
        renderStation();   // hertekent het scherm, dus de knop komt vers terug
      } catch(e){ gS.disabled = false; toast(e.message); }
    });
    const gR = el.querySelector('#gcRedeem'); if (gR) gR.addEventListener('click', async () => {
      try {
        const d = await API.call('/supplier/giftcard/redeem', { code: el.querySelector('#gcCode').value, bedrag: Number(el.querySelector('#gcInBedrag').value) });
        finMsg = ''+T('fn.gcgeind','Ingewisseld. Restsaldo op de kaart:')+' <b class="s-12itpbj">€ '+d.saldo+'</b>';
        finData = null;
        renderStation();
      } catch(e){ toast(e.message); }
    });
    const aG = el.querySelector('#accGo'); if (aG) aG.addEventListener('click', async () => {
      const q = el.querySelector('#accQ').value.trim();
      if (!q) return;
      accAntwoord = '…';
      renderStation();
      try { accAntwoord = esc((await API.call('/supplier/accountant', { question: q })).answer); }
      catch(e){ accAntwoord = esc(e.message); }
      renderStation();
    });
    const aQ = el.querySelector('#accQ'); if (aQ) aQ.addEventListener('keydown', e => { if (e.key === 'Enter' && aG) aG.click(); });
    // branchevragen als klikbare chips
    const vBox = el.querySelector('#accVragen');
    if (vBox) API.call('/supplier/accountant/vragen', {}).then(d => {
      vBox.innerHTML = (d.vragen || []).map(q => '<button class="obtn js-accv" style="font-size:0.72rem;padding:0.3rem 0.7rem;">' + esc(q) + '</button>').join('');
      vBox.querySelectorAll('.js-accv').forEach(b => b.addEventListener('click', () => { const q = el.querySelector('#accQ'); q.value = b.textContent; if (aG) aG.click(); }));
    }).catch(() => {});
    // proactieve adviezen op de eigen cijfers
    const adv = el.querySelector('#accAdvies');
    if (adv) adv.addEventListener('click', async () => {
      const box = el.querySelector('#accAdv');
      box.innerHTML = '<div class="tkc-who h-mt60">' + T('fn.advbezig', 'Ik kijk naar uw cijfers…') + '</div>';
      try {
        const d = await API.call('/supplier/accountant/adviezen', {});
        box.innerHTML = (d.intro ? '<div class="s-x3in7y">' + esc(d.intro) + '</div>' : '') +
          (d.adviezen || []).map(a => '<div class="s-q8bqou"><b class="s-1pyrn6v">' + esc(a.titel) + '</b><div class="s-6sv1bt">' + esc(a.tekst) + '</div></div>').join('');
      } catch(e){ box.innerHTML = '<div class="tkc-who">' + esc(e.message) + '</div>'; }
    });
    // schakelaars van de zaak: elke functie aan of uit, direct doorgevoerd
    wireFuncBlok(el);
    bindWerkvenster(el);
    el.querySelectorAll('[data-kopt]').forEach(b => b.addEventListener('click', async () => {
      const k = b.dataset.kopt, v = b.dataset.val === '1';
      b.disabled = true;
      try {
        if (k === 'ordersOpen' || k === 'reservationsOpen') await API.call('/supplier/settings', { [k]: v });
        else await API.call('/supplier/settings', { opties: { [k]: v } });
        boData = null;
        await refresh();
      } catch(e){ toast(e.message); b.disabled = false; }
    }));
    const bb = el.querySelector('#boBrief'); if (bb) bb.addEventListener('click', () => {
      const t2 = el.querySelector('#boBriefTxt');
      if (!t2) return;
      t2.textContent = (boData && boData.briefing) || '';
      t2.style.display = t2.style.display === 'none' ? 'block' : 'none';
    });
    // de kantoorvleugel (los script): 3D-weekskyline + het drukklare Weekrapport
    if (window.RTGZaakKantoor) RTGZaakKantoor.bind(el, { boData: boData, vwData: vwData, T: T, S: S, toast: toast, esc: esc, eur: eur, lang: lang });
    // hr-plus (los script): de volle HR-kamer op de eigen API
    if (window.RTGZaakHR) RTGZaakHR.bind(el, { api: (p, b) => API.call(p, b), T: T, esc: esc, toast: toast, staff: (state && state.staff) || [] });
    if (window.RTGZaakLoon) RTGZaakLoon.bind(el, { api: (p, b) => API.call(p, b), T: T, esc: esc, toast: toast });
    // pr-plus (los script): planner, nieuwsbrief, bereik + Persdossier
    if (window.RTGZaakPR) RTGZaakPR.bind(el, { api: (p, b) => API.call(p, b), T: T, esc: esc, toast: toast, S: S, lang: lang, mktData: mktData, fotos: (state && state.photos) || [] });
    if (window.RTGZaakPuls) RTGZaakPuls.bind(el, { api: (p, b) => API.call(p, b), T: T, esc: esc, toast: toast, S: S });
    // de generieke kamer-laag: Kamerrapport (print) + Rahul-advies in elke kamer
    if (window.RTGZaakKamer) RTGZaakKamer.bind(el, { api: (p, b) => API.call(p, b), T: T, esc: esc, toast: toast, S: S, lang: lang, sectie: kantoorSec,
      label: ((el.querySelector('[data-ksec="' + kantoorSec + '"]') || {}).textContent || kantoorSec).trim() });
    // synergie: tekenen, stoppen en een nieuwe deal voorstellen
    const synVer = async () => { boData = null; synData = null; await refresh(); };
    el.querySelectorAll('[data-synkans]').forEach(b => b.addEventListener('click', async () => {
      const k = ((vwData && vwData.dealkansen) || [])[Number(b.dataset.synkans)];
      if (!k) return;
      try {
        await API.call('/supplier/synergie/maak', { naam: k.voorstel.naam,
          omschrijving: T('sy.kansoms','Voorgesteld door de dealvinder op basis van combinatiegedrag van gasten.'),
          prijsCenten: k.voorstel.prijsCenten, aandelen: k.voorstel.aandelen });
        toast(''+T('sy.voorgesteld','Voorgesteld; de partner tekent in het eigen kantoor.'));
        await synVer();
      } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-synja]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/synergie/reageer', { id: b.dataset.synja, akkoord: true }); toast(''+T('sy.ok','Getekend.')); await synVer(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-synnee]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/synergie/reageer', { id: b.dataset.synnee, akkoord: false }); await synVer(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-synstop]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/synergie/stop', { id: b.dataset.synstop }); await synVer(); } catch(e){ toast(e.message); }
    }));
    const sm = el.querySelector('#synMaak'); if (sm) sm.addEventListener('click', async () => {
      const w = id => (el.querySelector(id) || {}).value || '';
      const totaal = Math.round(parseFloat(String(w('#synPrijs')).replace(',', '.')) * 100);
      const mijn = Math.round(parseFloat(String(w('#synMijn')).replace(',', '.')) * 100);
      if (!(totaal > 0) || !(mijn >= 0) || mijn > totaal) { toast(T('sy.bedrag','Controleer de bedragen.')); return; }
      try {
        await API.call('/supplier/synergie/maak', { naam: w('#synNaam'),
          prijsCenten: totaal, aandelen: [
            { code: (S && S.code) || '', centen: mijn },
            { code: String(w('#synPartner')).toUpperCase().trim(), centen: totaal - mijn }
          ] });
        toast(''+T('sy.voorgesteld','Voorgesteld; de partner tekent in het eigen kantoor.'));
        await synVer();
      } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-khire]').forEach(b => b.addEventListener('click', async () => {
      try { const d = await API.call('/supplier/apply/decide', { id: b.dataset.khire, action: 'aannemen' });
        kantoorMsg = '\u2705 '+T('kt.hired','Aangenomen.')+' <b>'+escT(d.invite.naam)+'</b> '+T('kt.hired.geef','meldt zich zelf aan met bedrijfsnaam')+' <b>'+escT(d.bedrijf)+'</b> + '+T('kt.invite.code','Kassacode')+' <b class="s-1ygfjez">'+escT(d.invite.kassacode)+'</b>';
        invData = null;
        await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kreset]').forEach(b => b.addEventListener('click', async () => {
      try { const d = await API.call('/supplier/staff/reset-pin', { staffId: b.dataset.kreset });
        kantoorMsg = '\ud83d\udd11 '+T('kt.resetdone','Code gereset voor')+' <b>'+escT(d.staff.name)+'</b> \u00b7 '+T('kt.newpin','nieuwe pincode')+': <b class="s-12itpbj">'+escT(d.pin)+'</b> ('+T('kt.pinonce','geef eenmalig door')+')';
        await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kinv]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/staff/invite/intrek', { id: b.dataset.kinv });
        invData = null; toast(T('kt.ingetrokken','Uitnodiging ingetrokken.')); renderStation(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-krot]').forEach(b => b.addEventListener('click', async () => {
      try { const d = await API.call('/supplier/staff/invite/roteer', {
        id: b.dataset.krot, idem: RTGIdem('inv-roteer')
      });
        kantoorMsg = T('kt.invite.rotated','Nieuwe uitnodigingscode; geef hem nu eenmalig door:')+'<br>'+
          '<b class="kantoor-code-eenmalig">'+escT(d.invite.kassacode)+'</b>';
        invData = null; await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kno]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/apply/decide', { id: b.dataset.kno, action: 'afwijzen' }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kdel]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm(T('kt.ontslagvraag','Deze persoon kan dan niet meer bij uw zaak. Loonstroken blijven leesbaar. Doorgaan?'))) return;
      try {
        const r = await API.call('/supplier/staff/remove', { staffId: b.dataset.kdel });
        toast(r.dienstverband ? T('kt.dienstloopt','Toegang gesloten. Het dienstverband loopt nog: de werkgever beëindigt het in RTG Concern.') : T('kt.ontslagok','Toegang gesloten.'));
        await refresh();
      } catch(e){ toast(e.message); }
    }));
    // binds van het THUIS-KANTOOR (sectie 'thuis' in het Kantoor)
    el.querySelectorAll('[data-thok]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/thuis/beslis', { ref: b.dataset.thok, akkoord: true });
        kantoorMsg = '✓ ' + T('th.geaccepteerd', 'Aanvraag geaccepteerd; de gast krijgt de bevestiging (en bij keyless straks de deurcode).');
        thuisData = null; renderStation(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-thnee]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/thuis/beslis', { ref: b.dataset.thnee, akkoord: false });
        thuisData = null; renderStation(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-thuit]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/thuis/checkuit', { ref: b.dataset.thuit });
        kantoorMsg = '✓ ' + T('th.uitgecheckt', 'Uitgecheckt. De betaling spreekt u af met uw gast; jullie kunnen elkaar een review geven.');
        thuisData = null; renderStation(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-thrond]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/thuis/rondaf', { ref: b.dataset.thrond }); thuisData = null; renderStation(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-thweg]').forEach(b => b.addEventListener('click', async () => {
      const reden = (prompt(T('th.waarom', 'Waarom gaat dit verblijf niet door? Uw gast leest dit.')) || '').trim(); if (!reden) return;
      const weg = ingehouden => API.call('/supplier/thuis/annuleer', { ref: b.dataset.thweg, reden, ingehouden });
      try {
        try { await weg(); } catch(e){ const d = e.data || e; if (d.code !== 'BEVESTIG_VOORSCHOT') throw e; if (!confirm(e.message)) return; await weg(d.terug); }
        toast(T('th.wegok', 'Geannuleerd. Uw gast heeft bericht.'));
        thuisData = null; renderStation(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-thadv]').forEach(b => b.addEventListener('click', async () => {
      try {
        const d = await API.call('/supplier/thuis/prijsadvies', { id: b.dataset.thadv });
        const uitEl = el.querySelector('[data-thadvuit="' + b.dataset.thadv + '"]');
        if (uitEl) uitEl.textContent = T('th.advies', 'AI-prijsadvies') + ': ' + eur(d.advies) + ' (' + T('th.nu', 'nu') + ' ' + eur(d.huidig) + ', ' + T('th.bez2', 'bezetting') + ' ' + d.bezettingPct + '%). ' + d.uitleg;
      } catch(e){ toast(e.message); }
    }));
    /* de commerciele tak aan- of uitzetten; aan vraagt om het maandtarief
       voor langverblijf (leeg of 0 laten kan gewoon) */
    el.querySelectorAll('[data-thzak]').forEach(b => b.addEventListener('click', async () => {
      const aan = b.dataset.thzaan !== '1';
      let maand = 0;
      if (aan) {
        const inv = prompt(T('th.zvraag', 'Maandtarief voor langverblijf (vanaf 28 nachten), 0 = geen:'), '0');
        if (inv === null) return;
        maand = Number(inv) || 0;
      }
      try { await API.call('/supplier/thuis/zakelijk', { id: b.dataset.thzak, zakelijk: { aan, opFactuur: aan, maandprijs: maand } });
        kantoorMsg = '✓ ' + (aan ? T('th.zaan', 'Commercieel aanbod: de logies-btw van het land staat nu op de prijs en zakelijke gasten kunnen een kostenplaats meegeven. De factuur maakt u zelf.')
                                 : T('th.zuit2', 'Terug naar prive-verhuur: geen btw en geen commissie.'));
        thuisData = null; renderStation(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-thblok]').forEach(b => b.addEventListener('click', async () => {
      const van = prompt(T('th.blokvan', 'Blokkeer van (JJJJ-MM-DD):')); if (!van) return;
      const tot = prompt(T('th.bloktot', 'tot (JJJJ-MM-DD):')); if (!tot) return;
      try { await API.call('/supplier/thuis/blokkeer', { id: b.dataset.thblok, van, tot });
        kantoorMsg = '✓ ' + T('th.geblokt', 'Periode geblokkeerd in de kalender.');
        thuisData = null; renderStation(); } catch(e){ toast(e.message); }
    }));
    const thZ = el.querySelector('#thZet'); if (thZ) thZ.addEventListener('click', async () => {
      try {
        await API.call('/supplier/thuis/huis', { huis: {
          titel: el.querySelector('#thTitel').value, plaats: el.querySelector('#thPlaats').value,
          type: el.querySelector('#thType').value, prijs: Number(el.querySelector('#thPrijs').value),
          maxGasten: Number(el.querySelector('#thGasten').value),
          instant: el.querySelector('#thInstant').checked, keyless: el.querySelector('#thKeyless').checked,
          visual: Math.floor(Math.random() * 8) } });
        kantoorMsg = '✓ ' + T('th.livegezet', 'Het huis staat live op RTG Thuis, onder de zaaknaam.');
        thuisData = null; renderStation();
      } catch(e){ toast(e.message); }
    });
    // binds van de WERKVLOER (sectie 'werkvloer' in het Kantoor)
    el.querySelectorAll('[data-wvtab]').forEach(b => b.addEventListener('click', () => { wvTab = b.dataset.wvtab; renderStation(); }));

    const wvVerse = () => { wvData = null; renderStation(); };
    const wvM = el.querySelector('#wvMaak'); if (wvM) wvM.addEventListener('click', async () => {
      try {
        const soort = el.querySelector('#wvSoort').value;
        const r = await API.call('/werkvloer/koppel/maak', { soort,
          titel: el.querySelector('#wvTitel').value,
          bedrag: Number(el.querySelector('#wvBedrag').value) || 0,
          ref: el.querySelector('#wvRef').value, vanScherm: 'bureau' });
        kantoorMsg = '✓ ' + T('wv.klaar', 'Staat klaar op het andere scherm.') + ' ' + r.uitleg;
        wvVerse();
      } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-wvbet]').forEach(b => b.addEventListener('click', async () => {
      const ref = prompt(T('wv.betref', 'Betaalkenmerk (bijvoorbeeld het RTG Pay-nummer):'));
      if (ref === null) return;
      try { await API.call('/werkvloer/koppel/betaald', { id: b.dataset.wvbet, ref, hoe: 'RTG Pay' });
        kantoorMsg = '✓ ' + T('wv.betaald', 'Genoteerd als betaald.'); wvVerse(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-wvann]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/werkvloer/koppel/annuleer', { id: b.dataset.wvann }); wvVerse(); } catch(e){ toast(e.message); }
    }));

    const wvT = el.querySelector('#wvTafelZet'); if (wvT) wvT.addEventListener('click', async () => {
      const n = Math.max(1, Math.min(30, Number(el.querySelector('#wvGasten').value) || 1));
      const gasten = []; for (let i = 1; i <= n; i++) gasten.push({ stoel: i });
      try {
        await API.call('/werkvloer/tafel', { tafel: { tafel: el.querySelector('#wvTafel').value,
          event: el.querySelector('#wvEvent').value, gasten } });
        kantoorMsg = '✓ ' + T('wv.tafelgezet', 'De tafel staat op de lijst; vul de wensen per stoel aan op de telefoon.');
        wvVerse();
      } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-wvkaart]').forEach(b => b.addEventListener('click', async () => {
      try {
        const d = await API.call('/werkvloer/bedieningskaart', { id: b.dataset.wvkaart });
        kantoorMsg = T('wv.tafel', 'Tafel') + ' ' + d.tafel + ': ' + d.stoelen.map(s => s.naam + ' (' + s.regel + ')').join(' | ');
        renderStation();
      } catch(e){ toast(e.message); }
    }));

    const wvC = el.querySelector('#wvChkMaak'); if (wvC) wvC.addEventListener('click', async () => {
      try {
        await API.call('/werkvloer/checklijst', { lijst: {
          titel: el.querySelector('#wvChkTitel').value,
          event: el.querySelector('#wvChkEvent').value,
          items: String(el.querySelector('#wvChkItems').value || '').split(',').map(s => s.trim()).filter(Boolean),
          gedeeld: String(el.querySelector('#wvChkDeel').value || '').split(',').map(s => s.trim()).filter(Boolean) } });
        kantoorMsg = '✓ ' + T('wv.chkklaar', 'De lijst staat er; wie meedoet ziet hem op zijn eigen scherm.');
        wvVerse();
      } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-wvvink]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/werkvloer/checklijst/vink', { id: b.dataset.wvvink, item: b.dataset.wvitem, aan: b.dataset.wvaan === '1' });
        wvVerse(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-wvdeel]').forEach(b => b.addEventListener('click', async () => {
      const met = prompt(T('wv.deelvraag', 'Met wie deel je deze lijst? (namen, gescheiden door een komma; leeg = het hele team)'));
      if (met === null) return;
      try { await API.call('/werkvloer/checklijst/deel', { id: b.dataset.wvdeel, met: met.split(',').map(s => s.trim()).filter(Boolean) });
        wvVerse(); } catch(e){ toast(e.message); }
    }));
/* een medewerker uitnodigen */
    const ktInvite = el.querySelector('#ktInvite'); if (ktInvite) ktInvite.addEventListener('click', async () => {
      // knop op slot tegen de dubbeltik, sleutel tegen een herhaalde poging:
      // een vergeten tweede kassacode is een open deur (TAKEN.md 4.61)
      if (ktInvite.disabled) return;
      ktInvite.disabled = true;
      try {
        const d = await API.call('/supplier/staff/invite', { name: el.querySelector('#ktName').value.trim(), func: el.querySelector('#ktFunc').value.trim(), role: el.querySelector('#ktRole').value, idem: RTGIdem('inv') });
        kantoorMsg = T('kt.invite.done','Uitnodiging klaar. Geef deze twee dingen door aan uw medewerker:')+'<br>'+
          '<b>'+T('kt.invite.biz','Bedrijfsnaam')+':</b> '+escT(d.bedrijf)+'<br>'+
          '<b>'+T('kt.invite.code','Kassacode')+':</b> <span class="s-nlo183">'+escT(d.invite.kassacode)+'</span><br>'+
          '<span class="sub">'+T('kt.invite.note','Eenmalig, 30 dagen geldig.')+'</span>';
        toast(T('kt.invite.toast','Kassacode aangemaakt.'));
        invData = null; laadInvites();   // hertekent, dus de knop komt vers terug
      } catch(e){ ktInvite.disabled = false; toast(e.message); }
    });
    const ktBuzz = el.querySelector('#ktBuzz'); if (ktBuzz) ktBuzz.addEventListener('click', async () => {
      try { await API.call('/supplier/team/buzz', { all: true }); toast(T('kt.buzzed','Iedereen opgeroepen.')); } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-kst]').forEach(b => b.addEventListener('click', async () => {
      const menu = (state.menu||[]).map(x => x.id === b.dataset.kst ? { ...x, station: x.station === 'bar' ? 'keuken' : 'bar' } : x);
      try { await API.call('/supplier/menu', { menu }); await refresh(); } catch(e){ toast(e.message); }
    }));
    // de kaart-bewerker openen/sluiten en opslaan (alles per gerecht, ook het vuurplan)
    el.querySelectorAll('[data-kedit]').forEach(b => b.addEventListener('click', () => {
      kantoorEdit = kantoorEdit === b.dataset.kedit ? null : b.dataset.kedit;
      renderStation();
    }));
    el.querySelectorAll('[data-ksave]').forEach(b => b.addEventListener('click', async () => {
      const form = el.querySelector('[data-kedit-form="'+b.dataset.ksave+'"]'); if (!form) return;
      const v = k => { const inp = form.querySelector('[data-kf="'+k+'"]'); return inp ? inp.value : null; };
      const menu = (state.menu||[]).map(x => {
        if (x.id !== b.dataset.ksave) return x;
        const naam = (v('name')||'').trim();
        return { ...x,
          name: naam || x.name,
          cat: (v('cat')||'').trim() || x.cat,
          price: Number(v('price')) > 0 ? Number(v('price')) : x.price,
          desc: (v('desc')||'').trim(),
          sectie: v('sectie') != null ? v('sectie') : x.sectie,
          prepMin: v('prepMin') != null ? (parseInt(v('prepMin'), 10) || 0) : x.prepMin,
          allergens: v('allergens') != null ? v('allergens').split(',').map(a=>a.trim()).filter(Boolean) : x.allergens
        };
      });
      try { await API.call('/supplier/menu', { menu }); kantoorEdit = null; toast(T('kt.m.saved','Kaart bijgewerkt; het vuurplan rekent er direct mee.')); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kmdel]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/menu', { menu: (state.menu||[]).filter(x=>x.id!==b.dataset.kmdel) }); await refresh(); } catch(e){ toast(e.message); }
    }));
    const ktM = el.querySelector('#ktMAdd'); if (ktM) ktM.addEventListener('click', async () => {
      const name = el.querySelector('#ktMn').value.trim(), price = Number(el.querySelector('#ktMp').value);
      if (!name || !(price>0)){ toast(T('menu.fill','Vul een naam en prijs in.')); return; }
      const item = { id: RTGId('m'), cat: el.querySelector('#ktMc').value.trim()||T('menu.other','Overig'), name, desc:'', price, allergens:[], station: kantoorSec };
      try { await API.call('/supplier/menu', { menu: [...(state.menu||[]), item] }); await refresh(); } catch(e){ toast(e.message); }
    });
    // de AI-bedrijfsagent: koppelen, inkoop voorstellen, goedkeuren/aanpassen/afwijzen, rooster
    const agK = el.querySelector('#agKoppel'); if (agK) agK.addEventListener('click', async () => {
      try { await API.call('/supplier/agent/koppel', { groothandelCode: el.querySelector('#agGh').value, auto: el.querySelector('#agAuto').checked }); agentData = null; toast(T('ag2.gekoppeld','Vaste leverancier bijgewerkt.')); renderStation(); } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-agweg]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/agent/koppel', { groothandelCode: b.dataset.agweg, weg: true }); agentData = null; toast(T('ag2.los','Groothandel losgekoppeld.')); renderStation(); } catch(e){ toast(e.message); }
    }));
    const agS = el.querySelector('#agStel'); if (agS) agS.addEventListener('click', async () => {
      try { await API.call('/supplier/agent/voorstel', {}); agentData = null; renderStation(); } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-agok]').forEach(b => b.addEventListener('click', async () => {
      const id = b.dataset.agok;
      const regels = [...el.querySelectorAll('[data-agr="'+id+'"]')].map(inp => ({ productId: inp.dataset.pid, aantal: inp.value }));
      try { const d = await API.call('/supplier/agent/beslis', { id, actie: 'akkoord', regels }); toast('✓ '+T('ag2.besteld','Besteld bij de leverancier')+(d.order?' ('+d.order.ref+')':'')); agentData = null; renderStation(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-agnee]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/agent/beslis', { id: b.dataset.agnee, actie: 'afwijzen' }); agentData = null; renderStation(); } catch(e){ toast(e.message); }
    }));
    const agR = el.querySelector('#agRooster'); if (agR) agR.addEventListener('click', async () => {
      try { await API.call('/supplier/rooster/voorstel', {}); agentData = null; renderStation(); } catch(e){ toast(e.message); }
    });
    const agRok = el.querySelector('#agRoosterOk'); if (agRok) agRok.addEventListener('click', async () => {
      try { await API.call('/supplier/rooster/beslis', { actie: 'akkoord' }); agentData = null; toast(T('ag2.rooster.vastok','Weekrooster vastgesteld.')); renderStation(); } catch(e){ toast(e.message); }
    });
    const agRnee = el.querySelector('#agRoosterNee'); if (agRnee) agRnee.addEventListener('click', async () => {
      try { await API.call('/supplier/rooster/beslis', { actie: 'afwijzen' }); agentData = null; renderStation(); } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-ktoggle]').forEach(b => b.addEventListener('click', async () => {
      const k = b.dataset.ktoggle, cur = (state.settings||{})[k] !== false;
      try { const body = {}; body[k] = !cur; await API.call('/supplier/settings', body); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-ktdel]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/table/remove', { id: b.dataset.ktdel }); await refresh(); } catch(e){ toast(e.message); }
    }));
    const ktT = el.querySelector('#ktTAdd'); if (ktT) ktT.addEventListener('click', async () => {
      const name = el.querySelector('#ktTn').value.trim(); if(!name){ toast(T('kt.filltafel','Geef de tafel een naam.')); return; }
      try { await API.call('/supplier/table/add', { name, seats: Number(el.querySelector('#ktTs').value)||4 }); await refresh(); } catch(e){ toast(e.message); }
    });
    const kEv = el.querySelector('#kEvAdd'); if (kEv) kEv.addEventListener('click', async () => {
      const name = el.querySelector('#kEvName').value.trim(), date = el.querySelector('#kEvDate').value;
      if (!name || !date){ toast(T('kt.ev.fill','Vul minimaal een naam en datum in.')); return; }
      try { await API.call('/supplier/event', { action:'add', event: { name, date, time: el.querySelector('#kEvTime').value, desc: el.querySelector('#kEvDesc').value.trim(), capacity: Number(el.querySelector('#kEvCap').value)||50, price: Number(el.querySelector('#kEvPrice').value)||0 } });
        kantoorMsg = '\u2705 '+T('kt.ev.made','Event aangemaakt als concept. Publiceer hem zodra hij af is.');
        await refresh(); } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-kevpub]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/event', { action:'publish', id: b.dataset.kevpub }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kevdel]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/event', { action:'remove', id: b.dataset.kevdel }); await refresh(); } catch(e){ toast(e.message); }
    }));
    // draaiboek: regel toevoegen / weghalen / plakken / uploaden / AI
/* een reactie toevoegen aan een kaartrij */
    el.querySelectorAll('[data-kradd]').forEach(b => b.addEventListener('click', async () => {
      const id = b.dataset.kradd;
      const text = el.querySelector('#krX'+id).value.trim();
      if (!text){ toast(T('rs.fill','Omschrijf wat er moet gebeuren.')); return; }
      try { await API.call('/supplier/event/runsheet', { id, action:'add', item: { time: el.querySelector('#krT'+id).value || '00:00', station: el.querySelector('#krS'+id).value, text, daysBefore: Number(el.querySelector('#krD'+id).value)||0 } }); await refresh(); } catch(e){ toast(e.message); }
    }));
    // eventkeuken: gerechten aan/uit tikken en bewaren
    el.querySelectorAll('[data-kdish]').forEach(b => b.addEventListener('click', () => {
      const aan = b.style.borderColor !== '';
      b.style.borderColor = aan ? '' : 'var(--gold)';
      b.style.color = aan ? '' : 'var(--gold)';
    }));
    el.querySelectorAll('[data-kcat]').forEach(b => b.addEventListener('click', async () => {
      const id = b.dataset.kcat;
      const itemIds = [...el.querySelectorAll('[data-kdish][data-ev="'+id+'"]')].filter(x => x.style.borderColor !== '').map(x => x.dataset.kdish);
      try { await API.call('/supplier/event/catering', { id, mode: el.querySelector('#kcm'+id).value, itemIds });
        kantoorMsg = '\u2705 '+T('ek.saved','Eventkeuken bewaard; de keuken ziet het direct op het keukenscherm.');
        await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kaladd]').forEach(b => b.addEventListener('click', async () => {
      const id = b.dataset.kaladd;
      const allergen = el.querySelector('#kaN'+id).value.trim();
      if (!allergen){ toast(T('ek.fillallergen','Vul het allergeen in.')); return; }
      try { await API.call('/supplier/event/allergy', { id, action:'add', allergen, count: Number(el.querySelector('#kaC'+id).value)||1 }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kaldel]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/event/allergy', { id: b.dataset.kaldel, action:'remove', allergyId: b.dataset.al }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kalt]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true; b.textContent = T('ek.altmaking','Voorstel wordt opgesteld...');
      try { const d = await API.call('/supplier/event/allergy/alt', { id: b.dataset.kalt, allergyId: b.dataset.al });
        const h = d.alternative && d.alternative.herkomst;
        const herkomstLabel = h && (h.modus === 'regels' || h.ai === false)
          ? T('ek.alt.rules','Regelkaart · chefcontrole vereist')
          : h && (h.modus === 'model' || h.ai === true)
            ? T('ek.alt.model','Modelvoorstel · chefcontrole vereist')
            : T('ek.alt.unknown','Herkomst onbekend · chefcontrole vereist');
        kantoorMsg = '\u2728 '+T('ek.altmade','Vervangend gerecht')+': <b>'+d.alternative.name+'</b>'+(d.alternative.desc?' \u00b7 '+d.alternative.desc:'')+'<span class="sub"> · '+herkomstLabel+'</span>';
        await refresh(); } catch(e){ toast(e.message); b.disabled = false; }
    }));
    el.querySelectorAll('[data-kmep]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true; b.textContent = T('ek.busy','De mise en place wordt georganiseerd...');
      try { const d = await API.call('/supplier/event/mep', { id: b.dataset.kmep });
        kantoorMsg = '\u2705 '+d.added+' '+T('ek.planned2','MEP-taken ingepland (') + d.covers + ' couverts); '+T('ek.onscreen','de keuken ziet ze dagen vooruit op het keukenscherm.');
        await refresh(); } catch(e){ toast(e.message); b.disabled = false; }
    }));
    el.querySelectorAll('[data-krdel]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/event/runsheet', { id: b.dataset.krdel, action:'remove', itemId: b.dataset.item }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-krfile]').forEach(inp => inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { el.querySelector('#krP'+inp.dataset.krfile).value = String(rd.result || '').slice(0, 6000); toast(T('rs.loaded','Bestand ingeladen, klik op Verwerk met AI.')); };
      rd.readAsText(f);
    }));
    el.querySelectorAll('[data-krimp]').forEach(b => b.addEventListener('click', async () => {
      const id = b.dataset.krimp;
      const text = el.querySelector('#krP'+id).value.trim();
      if (!text){ toast(T('rs.pastefirst','Plak eerst een draaiboek of upload een bestand.')); return; }
      b.disabled = true;
      try { const d = await API.call('/supplier/event/runsheet/ai', { id, mode:'import', text });
        kantoorMsg = '\u2705 '+d.added+' '+T('rs.imported','regels in het draaiboek gezet, verdeeld over de werkplekken.');
        await refresh(); } catch(e){ toast(e.message); b.disabled = false; }
    }));
    el.querySelectorAll('[data-krai]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true; b.textContent = T('rs.thinking','De AI stelt het draaiboek op...');
      try { const d = await API.call('/supplier/event/runsheet/ai', { id: b.dataset.krai, mode:'suggest' });
        kantoorMsg = '\u2728 '+d.added+' '+T('rs.suggested','regels voorgesteld. Pas aan wat niet past en publiceer het event.');
        await refresh(); } catch(e){ toast(e.message); b.disabled = false; }
    }));
    // kamers of verblijven: open/dicht, housekeeping doorschakelen, toevoegen
    el.querySelectorAll('[data-kmrt]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/room/toggle', { id: b.dataset.kmrt }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kmhk]').forEach(b => b.addEventListener('click', async () => {
      const volg = { schoon:'vuil', vuil:'bezig', bezig:'bezet', bezet:'defect', defect:'schoon' };
      try { await API.call('/supplier/room/hk', { id: b.dataset.kmhk, status: volg[b.dataset.cur] || 'schoon' }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kmrd]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/room/remove', { id: b.dataset.kmrd }); await refresh(); } catch(e){ toast(e.message); }
    }));
    const kRm = el.querySelector('#kRmAdd'); if (kRm) kRm.addEventListener('click', async () => {
      const name = el.querySelector('#kRmN').value.trim(), price = Number(el.querySelector('#kRmP').value);
      if (!name || !(price>0)){ toast(T('sup.roomfill','Vul een kamernaam en prijs in.')); return; }
      try { await API.call('/supplier/room/add', { name, price }); kantoorMsg = '\u2705 '+T('sup.roomadded','Kamer toegevoegd en direct zichtbaar.'); await refresh(); } catch(e){ toast(e.message); }
    });
    // minibar-assortiment
    el.querySelectorAll('[data-kmbd]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/minibar/item/remove', { id: b.dataset.kmbd }); await refresh(); } catch(e){ toast(e.message); }
    }));
    const kMb = el.querySelector('#kMbAdd'); if (kMb) kMb.addEventListener('click', async () => {
      const name = el.querySelector('#kMbN').value.trim(), price = Number(el.querySelector('#kMbP').value);
      if (!name || !(price>0)){ toast(T('mb.fill','Vul een artikel en prijs in.')); return; }
      try { await API.call('/supplier/minibar/item/add', { name, price }); await refresh(); } catch(e){ toast(e.message); }
    });
    // deuren
    el.querySelectorAll('[data-kdoor]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/door/toggle', { id: b.dataset.kdoor }); await refresh(); } catch(e){ toast(e.message); }
    }));
    // aanbodbeheer van de zelfstandige
    const svA = el.querySelector('#svAdd'); if (svA) svA.addEventListener('click', async () => {
      try {
        await API.call('/supplier/service', { action: 'add',
          name: el.querySelector('#svNaam').value, desc: el.querySelector('#svDesc').value,
          price: Number(el.querySelector('#svPrijs').value), duurMin: Number(el.querySelector('#svDuur').value),
          soort: el.querySelector('#svSoort').value });
        kantoorMsg = ''+T('kt.svklaar','In de app gezet; leden kunnen direct boeken.');
        await refresh();
      } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-svdel]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/service', { action: 'remove', id: b.dataset.svdel }); await refresh(); } catch(e){ toast(e.message); }
    }));
    // vakwerk: een aanvraag bevestigen of een afspraak afronden
    el.querySelectorAll('[data-vakbev]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/booking/status', { ref: b.dataset.vakbev, status: 'bevestigd' }); vakData = null; kantoorMsg = ''+T('vk.bevok','Bevestigd; het lid krijgt bericht.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-vakaf]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/booking/status', { ref: b.dataset.vakaf, status: 'afgerond' }); vakData = null; kantoorMsg = ''+T('vk.afok','Afgerond en genoteerd.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    // Vakwerk Pro: offertes beantwoorden, werkbonnen schrijven, klantnotities
    // bewaren en onderhoudsherinneringen sturen (alles op codenaam)
    el.querySelectorAll('[data-vpbied]').forEach(b => b.addEventListener('click', async () => {
      const id = b.dataset.vpbied;
      const p = el.querySelector('[data-vpprijs="'+id+'"]'), t2 = el.querySelector('[data-vptoel="'+id+'"]');
      const waarde = naam => el.querySelector('[data-vp' + naam + '="' + id + '"]')?.value;
      const geldig = waarde('geldig');
      try { await API.call('/supplier/vak/offerte/antwoord', { id, versie: vakPro.offertes.find(o => o.id === id).versie, prijs: p && p.value, toelichting: t2 && t2.value, datum: waarde('datum'), tijd: waarde('tijd'), duurMin: waarde('duur'), geldigTot: geldig ? new Date(geldig).toISOString() : null });
        vakPro = null; vakData = null; kantoorMsg = ''+T('vp.biedok','Offerte verstuurd; het lid krijgt bericht en kan akkoord geven.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-vpwei]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/vak/offerte/weiger', { id: b.dataset.vpwei });
        vakPro = null; vakData = null; kantoorMsg = ''+T('vp.weiok','Afgewezen; het lid krijgt netjes bericht.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-vpwb]').forEach(b => b.addEventListener('click', async () => {
      const ref = b.dataset.vpwb;
      const w = el.querySelector('[data-vpwbw="'+ref+'"]'), m = el.querySelector('[data-vpwbm="'+ref+'"]');
      try { await API.call('/supplier/vak/werkbon', { ref, werk: w && w.value, materiaal: m && m.value });
        vakPro = null; vakData = null; kantoorMsg = ''+T('vp.wbok','Werkbon opgeslagen; het lid ziet hem bij de boeking.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-vpnzet]').forEach(b => b.addEventListener('click', async () => {
      const cn = b.dataset.vpnzet;
      const inp = el.querySelector('[data-vpnin="'+cn+'"]');
      try { await API.call('/supplier/vak/klantnotitie', { codenaam: cn, tekst: inp && inp.value });
        vakPro = null; kantoorMsg = ''+T('vp.notok','Notitie bewaard.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-vpher]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/vak/onderhoud/herinner', { codenaam: b.dataset.vpher, dienstId: b.dataset.vpherd });
        vakPro = null; vakData = null; kantoorMsg = ''+T('vp.herok','Herinnering gestuurd, een keer per 30 dagen.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-vphzet]').forEach(b => b.addEventListener('click', async () => {
      const inp = el.querySelector('[data-vphin="'+b.dataset.vphzet+'"]');
      try { await API.call('/supplier/vak/dienst/herhaal', { id: b.dataset.vphzet, mnd: inp && inp.value });
        kantoorMsg = ''+T('vp.herhok','Herhaal-interval bewaard.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    // Vakwerk Pro laag 2: ritme stoppen, wachtende uitnodigen, capaciteit
    el.querySelectorAll('[data-vprstop]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/vak/ritme/stop', { id: b.dataset.vprstop });
        vakPro = null; vakData = null; kantoorMsg = ''+T('vp.rstopok','Vaste afspraak gestopt; het lid krijgt bericht.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-vpwnodig]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/vak/wachtlijst/uitnodig', { id: b.dataset.vpwnodig });
        vakPro = null; kantoorMsg = ''+T('vp.nodigok','Seintje gestuurd; het lid boekt zelf.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    const vpCapBtn = el.querySelector('#vpCapZet'); if (vpCapBtn) vpCapBtn.addEventListener('click', async () => {
      try { const r = await API.call('/supplier/vak/capaciteit', { capaciteit: el.querySelector('#vpCap').value });
        vakUren = r.uren; kantoorMsg = ''+T('vp.capok','Capaciteit bewaard; de tijdvakken rekenen er direct mee.'); await refresh(); } catch(e){ toast(e.message); }
    });
    // vakwerk: werkdagen aan/uit tikken (lokaal, tot Opslaan)
    el.querySelectorAll('[data-vakdag]').forEach(b => b.addEventListener('click', () => {
      b.classList.toggle('primary');
    }));
    const vakUrenBtn = el.querySelector('#vakUrenSave'); if (vakUrenBtn) vakUrenBtn.addEventListener('click', async () => {
      const dagen = [...el.querySelectorAll('[data-vakdag]')].sort((a,c)=>a.dataset.vakdag-c.dataset.vakdag).map(b => b.classList.contains('primary'));
      try {
        await API.call('/supplier/vak/uren-zet', { dagen, van: el.querySelector('#vakVan').value, tot: el.querySelector('#vakTot').value });
        vakData = null; vakUren = null; kantoorMsg = ''+T('vk.urenok','Beschikbaarheid opgeslagen; leden zien alleen vrije tijden.');
        await refresh();
      } catch(e){ toast(e.message); }
    });
    // vakwerk: de genre-bewuste assistent om advies vragen
    const vakAiBtn = el.querySelector('#vakAi'); if (vakAiBtn) vakAiBtn.addEventListener('click', async () => {
      vakAiBusy = true; renderStation();
      try { const d = await API.call('/supplier/vak/ai', { q: (el.querySelector('#vakQ') ? el.querySelector('#vakQ').value : '') });
        vakAiMsg = d.antwoord + (d.voorstellen && d.voorstellen.length ? '\n\n• '+d.voorstellen.join('\n• ') : '');
      } catch(e){ vakAiMsg = e.message; }
      vakAiBusy = false; renderStation();
    });
    // verlofaanvragen beslissen
    el.querySelectorAll('[data-kvja]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/leave/decide', { id: b.dataset.kvja, action: 'goedkeuren' }); kantoorMsg = ''+T('kt.vgedaan','Verlof goedgekeurd; het staflid ziet dit direct op de PDA.'); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-kvnee]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/leave/decide', { id: b.dataset.kvnee, action: 'afwijzen' }); await refresh(); } catch(e){ toast(e.message); }
    }));
    // ritgeschiedenis: bladeren, zoeken en de volledige export van de server
    const ktCsv = el.querySelector('#ktCsv'); if (ktCsv) ktCsv.addEventListener('click', () => {
      API.download('/supplier/rides.csv', {}, 'ritten-' + new Date().toISOString().slice(0, 10) + '.csv').catch(() => {});
    });
    el.querySelectorAll('[data-khist]').forEach(b => b.addEventListener('click', () => {
      histPage = Math.max(1, histPage + Number(b.dataset.khist));
      histData = null;
      renderStation();
    }));
    const ktHzoek = () => {
      histQ = (el.querySelector('#ktHz') ? el.querySelector('#ktHz').value : '').trim();
      histPage = 1;
      histData = null;
      renderStation();
    };
    const hzGo = el.querySelector('#ktHzGo'); if (hzGo) hzGo.addEventListener('click', ktHzoek);
    const hzIn = el.querySelector('#ktHz'); if (hzIn) hzIn.addEventListener('keydown', e => { if (e.key === 'Enter') ktHzoek(); });
    // dispatch: toewijzen met de hand of met het slimme voorstel
    el.querySelectorAll('[data-ktwijs]').forEach(b => b.addEventListener('click', async () => {
      const ref = b.dataset.ktwijs;
      try {
        await API.call('/supplier/ride/assign', { ref, staffId: Number(el.querySelector('[data-ktch="'+ref+'"]').value), vehicleId: el.querySelector('[data-ktvg="'+ref+'"]') ? el.querySelector('[data-ktvg="'+ref+'"]').value : null });
        kantoorMsg = ''+T('kt.gewezen','Rit toegewezen; de gast en de chauffeur zijn op de hoogte.');
        await refresh();
      } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-ktslim]').forEach(b => b.addEventListener('click', async () => {
      const ref = b.dataset.ktslim;
      b.disabled = true;
      try {
        const s2 = await API.call('/supplier/ride/suggest', { ref });
        if (!s2.staffId){ toast(T('kt.niemandvrij','Iedereen is bezet.')); b.disabled = false; return; }
        await API.call('/supplier/ride/assign', { ref, staffId: s2.staffId, vehicleId: s2.vehicleId });
        kantoorMsg = ''+T('kt.slimgewezen','Slim toegewezen:')+' <b>'+s2.staffName+'</b>'+(s2.vehicleName?' · '+s2.vehicleName:'');
        await refresh();
      } catch(e){ toast(e.message); b.disabled = false; }
    }));
    // vloot
    el.querySelectorAll('[data-ktvt]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/fleet', { action: 'toggle', id: b.dataset.ktvt }); await refresh(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-ktvd]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/fleet', { action: 'remove', id: b.dataset.ktvd }); await refresh(); } catch(e){ toast(e.message); }
    }));
    const ktV = el.querySelector('#ktVAdd'); if (ktV) ktV.addEventListener('click', async () => {
      const name = el.querySelector('#ktVn').value.trim();
      if (!name){ toast(T('kt.vnaamleeg','Geef het voertuig een naam.')); return; }
      try { await API.call('/supplier/fleet', { action: 'add', name, plate: el.querySelector('#ktVp').value.trim(), seats: Number(el.querySelector('#ktVs').value)||4 }); await refresh(); } catch(e){ toast(e.message); }
    });
    // tarief
    const ktT2 = el.querySelector('#ktTSave'); if (ktT2) ktT2.addEventListener('click', async () => {
      try {
        await API.call('/supplier/settings', { tarief: { start: Number(el.querySelector('#ktTa').value), perKm: Number(el.querySelector('#ktTb').value), minimum: Number(el.querySelector('#ktTc').value) } });
        kantoorMsg = ''+T('kt.tklaar','Tarief opgeslagen; nieuwe aanvragen krijgen direct de nieuwe prijs.');
        await refresh();
      } catch(e){ toast(e.message); }
    });
    // prijzen aan RTG
    const kPr = el.querySelector('#kPrSend'); if (kPr) kPr.addEventListener('click', async () => {
      const service = el.querySelector('#kPrS').value.trim(), price = Number(el.querySelector('#kPrP').value);
      if (!service || !(price>0)){ toast(T('sup.fillprice','Vul een dienst en prijs in.')); return; }
      try { await API.call('/supplier/price', { service, price }); kantoorMsg = '\u2705 '+T('sup.pricesent','Prijs verstuurd naar RTG.'); await refresh(); } catch(e){ toast(e.message); }
    });
    // marketing: foto's en een Salon-bericht
    el.querySelectorAll('[data-kphd]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/photo/remove', { index: Number(b.dataset.kphd) }); await refresh(); } catch(e){ toast(e.message); }
    }));
    const kPh = el.querySelector('#kPhFile'); if (kPh) kPh.addEventListener('change', () => {
      const file = kPh.files && kPh.files[0]; if (!file) return;
      if (file.size > 1024*1024){ toast(T('sup.phtoobig','Foto te groot (max 1 MB).')); return; }
      fileToDataURL(file, async url => {
        try { await API.call('/supplier/photo/add', { image: url }); kantoorMsg = '\u2705 '+T('sup.phadded','Foto geplaatst.'); await refresh(); } catch(e){ toast(e.message); }
      });
    });
    let kPicked = null;
    el.querySelectorAll('[data-kpick]').forEach(img => img.addEventListener('click', () => {
      kPicked = kPicked === Number(img.dataset.kpick) ? null : Number(img.dataset.kpick);
      el.querySelectorAll('[data-kpick]').forEach(x => x.classList.toggle('sel', Number(x.dataset.kpick) === kPicked));
    }));
    RTGSalonProducten.zet(el.querySelector('#kSpProd'), API.call.bind(API), esc, toast);
    const kSp = el.querySelector('#kSpPost'); if (kSp) kSp.addEventListener('click', async () => {
      const text = el.querySelector('#kSpText').value.trim();
      if (!text){ toast(T('sup.salonempty','Schrijf eerst een tekst.')); return; }
      kSp.disabled = true;
      try { await API.call('/supplier/salon/post', { text, photoIndex: kPicked, producten: RTGSalonProducten.gekozen() });
        RTGSalonProducten.wis();
        kantoorMsg = '\u2705 '+T('sup.salondone','Gepubliceerd op De Salon.');
        await refresh(); } catch(e){ toast(e.message); kSp.disabled = false; }
    });
    laadTijdKaart(el);
  }

  /* `stroom`: er gebeurde iets in de zaak, en niet door een knop hier. In de marketingkamer komen
     van de zaak zelf alleen de foto's; de rest haalt zij zelf op. Zijn die nog dezelfde, dan
     blijft de kamer staan met wat iemand er typt en koos, en werkt de PR-kamer haar lijsten bij. */
  async function refresh(stroom){
    const fotos = () => stationMode === 'kantoor' && kantoorSec === 'marketing' && JSON.stringify((state && state.photos) || []);
    const voor = stroom && fotos();
    try {
      applyState((await API.call('/supplier/state')).state);
      if (!voor || voor !== fotos() || !window.RTGZaakPR || !RTGZaakPR.ververs()) renderAll();
    }
    catch(e){
      // Een geweigerde algemene lezing bereikt renderStation niet. Alleen
      // de geopende reiswerktafel hercontroleert dan zijn eigen sessiepoort.
      const reis = $('#zaakReisContracten');
      if (stationMode === 'kantoor' && kantoorSec === 'reiscontracten' && reis && reis._reisControle) reis._reisControle();
    }
  }

  /* Het werkvenster (werkgever): wanneer mag personeel de werkomgeving in
     (leverancier-app en PDA), en wanneer niet. Per weekdag een tijdslot of de
     dag dicht; de manager valt er nooit onder. De server dwingt het af bij
     elke ingang (PIN-login en het ene RTG-account); dit paneel stelt het
     alleen in. Rahul adviseert los hiervan (agenda/uren), maar blokkeert
     nooit. Helpers voor 20-kantoor-02 (html) en 20-kantoor-10 (binden). */
  function werkvensterBlokHtml(inst){
    const wv = (inst && inst.werkvenster) || { aan: false, dagen: {}, vrijgesteld: [] };
    const DAG = [[1,T('wv.ma','ma')],[2,T('wv.di','di')],[3,T('wv.wo','wo')],[4,T('wv.do','do')],[5,T('wv.vr','vr')],[6,T('wv.za','za')],[0,T('wv.zo','zo')]];
/* de weekbeschikbaarheid per dag */
    const rows = DAG.map(d => {
      const slot = wv.dagen[d[0]] || {};
      return '<div class="st-row" data-wvdag="'+d[0]+'" style="gap:0.5rem;">'+
        '<span class="s-1dsxntc">'+d[1]+'</span>'+
        '<input type="time" class="wv-van" value="'+(slot.van||'')+'" aria-label="'+T('wv.vanaf','Vanaf')+' '+d[1]+'" '+(slot.dicht?'disabled':'')+' style="background:var(--card2,#1B1817);border:1px solid var(--line);border-radius:0;color:var(--txt);padding:0.25rem 0.4rem;font-size:0.72rem;">'+
        '<input type="time" class="wv-tot" value="'+(slot.tot||'')+'" aria-label="'+T('wv.tot','Tot')+' '+d[1]+'" '+(slot.dicht?'disabled':'')+' style="background:var(--card2,#1B1817);border:1px solid var(--line);border-radius:0;color:var(--txt);padding:0.25rem 0.4rem;font-size:0.72rem;">'+
        '<button class="obtn'+(slot.dicht?' warn':'')+'" data-wvdicht="'+d[0]+'">'+(slot.dicht?T('wv.dicht','Dicht'):T('wv.open','Open'))+'</button></div>';
    }).join('');
    // de werkplek-zone: een punt met straal; buiten de zone geen werksessie,
    // tenzij iemand thuiswerk-toestemming heeft (dan werkt het overal, net
    // als op de desktop). De positie van het toestel wordt alleen op het
    // inlogmoment vergeleken en nooit opgeslagen.
    const plek = wv.plek || null;
    const veldStijl = 'background:var(--card2,#1B1817);border:1px solid var(--line);border-radius:0;color:var(--txt);padding:0.25rem 0.4rem;font-size:0.72rem;';
    const plekBlok = '<div class="s-zcmmo8">'+
      '<b class="s-2tfhuo">'+T('wv.plekh','Werkplek-zone')+'</b>'+
      '<div class="tkc-who">'+T('wv.pleks','Alleen op de werkplek inloggen: het toestel deelt bij het inloggen eenmalig zijn positie, de server vergelijkt die met deze zone en bewaart er niets van. Thuiswerk-toestemming per persoon heft de zone op.')+'</div>'+
      '<div class="st-row" style="gap:0.5rem;flex-wrap:wrap;">'+
      '<span class="s-jwt5vg">'+(plek ? (plek.lat.toFixed(3))+', '+(plek.lng.toFixed(3))+' · '+plek.radiusM+' m' : T('wv.plekleeg','Nog geen zone ingesteld'))+'</span>'+
      '<input type="number" id="wvPlekStraal" min="50" max="50000" step="50" value="'+(plek?plek.radiusM:250)+'" aria-label="'+T('wv.straal','Straal in meters')+'" style="'+veldStijl+'width:5.5rem;">'+
      '<button class="obtn" id="wvPlekHier">'+T('wv.hier','Zet op mijn huidige locatie')+'</button>'+
      (plek ? '<button class="obtn'+(plek.aan?' primary':' warn')+'" id="wvPlekAan" data-val="'+(plek.aan?'0':'1')+'">'+(plek.aan?T('sw.aan','Aan'):T('sw.uit','Uit'))+'</button>'+
        '<button class="obtn warn" id="wvPlekWeg">'+T('wv.weg','Weghalen')+'</button>' : '')+
      '</div></div>';
    // per persoon: wanneer de PDA en de werkpagina voor wie beschikbaar zijn
    const stnd = { zaak: T('wv.zaak','Volgens de zaak'), altijd: T('wv.altijd','Altijd'), nooit: T('wv.nooit','Nooit'), eigen: T('wv.eigen','Eigen tijden') };
    const psRows = (state.staff||[]).filter(m => m.role !== 'manager').map(m => {
      const p = (wv.perStaff||{})[m.id] || {};
      const stand = p.stand || 'zaak';
      return '<div class="st-row" data-wvps="'+m.id+'" style="gap:0.4rem;flex-wrap:wrap;">'+
        '<span class="s-jwsivx">'+esc(m.name)+'</span>'+
        '<select class="wvps-stand" aria-label="'+T('wv.stand','Beschikbaarheid')+' '+esc(m.name)+'" style="'+veldStijl+'">'+
        Object.keys(stnd).map(k => '<option value="'+k+'"'+(stand===k?' selected':'')+'>'+stnd[k]+'</option>').join('')+'</select>'+
        '<input type="time" class="wvps-van" value="'+(p.van||'')+'" aria-label="'+T('wv.vanaf','Vanaf')+' '+esc(m.name)+'"'+(stand==='eigen'?'':' hidden')+' style="'+veldStijl+'">'+
        '<input type="time" class="wvps-tot" value="'+(p.tot||'')+'" aria-label="'+T('wv.tot','Tot')+' '+esc(m.name)+'"'+(stand==='eigen'?'':' hidden')+' style="'+veldStijl+'">'+
        '<button class="obtn'+(p.thuiswerk?' primary':'')+'" data-wvthuis="'+(p.thuiswerk?'1':'0')+'">'+(p.thuiswerk?T('wv.thuisaan','Thuiswerk aan'):T('wv.thuisuit','Thuiswerk uit'))+'</button></div>';
    }).join('');
    const psBlok = psRows ? '<div class="s-1h1elyr">'+
      '<b class="s-2tfhuo">'+T('wv.persh','Per persoon')+'</b>'+
      '<div class="tkc-who">'+T('wv.perss','Wanneer de PDA en de werkpagina voor wie beschikbaar zijn: volgens het venster van de zaak, altijd, nooit, of eigen tijden. Thuiswerk aan = deze persoon kan ook buiten de werkplek-zone aan het werk.')+'</div>'+
      psRows+'</div>' : '';
    return '<div class="tkc"><h3>'+T('wv.h','Werkvenster')+'</h3>'+
      '<div class="tkc-who">'+T('wv.s','U bepaalt wanneer uw personeel op de werkpagina en de PDA kan. Buiten het venster geeft de server geen werksessie; managers vallen er nooit onder. Rahul mag op basis van agenda en gezondheid iets anders adviseren, maar de toegang bepaalt u.')+'</div>'+
      '<div class="st-row"><span>'+T('wv.aanh','Venster actief')+'<span class="sub">'+T('wv.aans','Uit = iedereen kan altijd inloggen')+'</span></span>'+
      '<button class="obtn'+(wv.aan?' primary':' warn')+'" id="wvAan" data-val="'+(wv.aan?'0':'1')+'">'+(wv.aan?T('sw.aan','Aan'):T('sw.uit','Uit'))+'</button></div>'+
      rows+plekBlok+psBlok+
      '<div class="s-kb6a1n"><button class="obtn primary" id="wvSave">'+T('wv.bewaar','Venster bewaren')+'</button></div>'+
      '<div class="tkc-who h-mt40">'+T('wv.leeg','Een dag zonder tijden is gewoon open; "Dicht" sluit de hele dag.')+'</div></div>';
  }
  function bindWerkvenster(el){
    const aan = el.querySelector('#wvAan');
    if (aan) aan.addEventListener('click', async () => {
      try { await API.call('/supplier/werkvenster', { aan: aan.dataset.val === '1' }); boData = null; await refresh(); }
      catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-wvdicht]').forEach(b => b.addEventListener('click', () => {
      // lokaal wisselen; pas "Venster bewaren" stuurt alles in een keer op
      const rij = b.closest('[data-wvdag]');
      const dicht = b.textContent.trim() !== T('wv.dicht','Dicht');
      b.textContent = dicht ? T('wv.dicht','Dicht') : T('wv.open','Open');
      b.classList.toggle('warn', dicht);
      rij.querySelectorAll('input').forEach(i => { i.disabled = dicht; });
    }));
    // de werkplek-zone: hier zetten, aan/uit of weghalen
    const plekHier = el.querySelector('#wvPlekHier');
    if (plekHier) plekHier.addEventListener('click', () => {
      if (!navigator.geolocation) { toast(T('wv.geengps','Dit toestel deelt geen locatie.')); return; }
      navigator.geolocation.getCurrentPosition(async p => {
        const radiusM = Number(el.querySelector('#wvPlekStraal').value) || 250;
        try {
          await API.call('/supplier/werkvenster', { plek: { lat: p.coords.latitude, lng: p.coords.longitude, radiusM, aan: true } });
          toast(''+T('wv.plekok','Werkplek-zone ingesteld.')); boData = null; await refresh();
        } catch(e){ toast(e.message); }
      }, () => toast(T('wv.gpsmis','Locatie ophalen lukte niet; sta locatie toe in de browser.')), { enableHighAccuracy: true, timeout: 8000 });
    });
    const plekAan = el.querySelector('#wvPlekAan');
    if (plekAan) plekAan.addEventListener('click', async () => {
      try { await API.call('/supplier/werkvenster', { plek: { aan: plekAan.dataset.val === '1' } }); boData = null; await refresh(); }
      catch(e){ toast(e.message); }
    });
    const plekWeg = el.querySelector('#wvPlekWeg');
    if (plekWeg) plekWeg.addEventListener('click', async () => {
      try { await API.call('/supplier/werkvenster', { plek: null }); boData = null; await refresh(); }
      catch(e){ toast(e.message); }
    });
    // per persoon: eigen tijden tonen zodra de stand "eigen" is; thuiswerk wisselt lokaal
    el.querySelectorAll('[data-wvps] .wvps-stand').forEach(sel => sel.addEventListener('change', () => {
      const rij = sel.closest('[data-wvps]');
      const eigen = sel.value === 'eigen';
      rij.querySelector('.wvps-van').hidden = !eigen;
      rij.querySelector('.wvps-tot').hidden = !eigen;
    }));
    el.querySelectorAll('[data-wvthuis]').forEach(b => b.addEventListener('click', () => {
      const aan = b.dataset.wvthuis !== '1';
      b.dataset.wvthuis = aan ? '1' : '0';
      b.classList.toggle('primary', aan);
      b.textContent = '' + (aan ? T('wv.thuisaan','Thuiswerk aan') : T('wv.thuisuit','Thuiswerk uit'));
    }));
    const opslaan = el.querySelector('#wvSave');
/* de weekbeschikbaarheid opslaan */
    if (opslaan) opslaan.addEventListener('click', async () => {
      const dagen = {};
      el.querySelectorAll('[data-wvdag]').forEach(rij => {
        const d = rij.dataset.wvdag;
        const knop = rij.querySelector('[data-wvdicht]');
        if (knop.textContent.trim() === T('wv.dicht','Dicht')) { dagen[d] = { dicht: true }; return; }
        const van = rij.querySelector('.wv-van').value, tot = rij.querySelector('.wv-tot').value;
        dagen[d] = (van && tot) ? { van, tot } : { dicht: false }; // leeg = weer altijd open
      });
      const perStaff = {};
      el.querySelectorAll('[data-wvps]').forEach(rij => {
        perStaff[rij.dataset.wvps] = {
          stand: rij.querySelector('.wvps-stand').value,
          van: rij.querySelector('.wvps-van').value, tot: rij.querySelector('.wvps-tot').value,
          thuiswerk: rij.querySelector('[data-wvthuis]').dataset.wvthuis === '1'
        };
      });
      try { await API.call('/supplier/werkvenster', { dagen, perStaff }); toast(''+T('wv.bewaard','Werkvenster bewaard.')); boData = null; await refresh(); }
      catch(e){ toast(e.message); }
    });
  }
  // ---- navigatie: vijf vaste knoppen, de rest overzichtelijk onder "Meer" ----
  const MAIN_TABS = ['home', 'kassa', 'ai', 'gchat', 'meer'];
  // de spiegel-koppeling met het tweede scherm: welke werkplek hoort bij welke tab
  const SPIEGEL_WERK = { keuken: 'keuken', bar: 'bar', bediening: 'serveren', kassa: 'kassa',
    tafels: 'gasten', gasten: 'gasten', rooms: 'kamers', dorp: 'serveren' };
  let spiegelKanaal = null;
  try { spiegelKanaal = new BroadcastChannel('rtg-scherm'); } catch (e) {}
  function zendSpiegel(tab){
    const werk = SPIEGEL_WERK[tab]; if (!werk || !spiegelKanaal) return;
    try { spiegelKanaal.postMessage({ type: 'werkplek', werk }); } catch (e) {}
  }
  function buildTabs(){
    $('#tabbar').innerHTML = MAIN_TABS.map((k,i) =>
      '<button data-tab="'+k+'"'+(i===0?' class="active"':'')+'><svg viewBox="0 0 24 24">'+TABDEF[k].svg+'</svg>'+T('tab.'+k, TABDEF[k].label)+'</button>'
    ).join('');
    document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => openTab(b.dataset.tab, true)));
  }
  function openTab(tab, focusView){
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.dataset.view===tab));
    const hi = MAIN_TABS.includes(tab) ? tab : 'meer';
    document.querySelectorAll('.tabbar button').forEach(b => {
      const on = b.dataset.tab===hi;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); // schermlezer meldt de actieve tab
    });
    $('#content').scrollTop = 0;
    // het tweede scherm (spiegel-modus) volgt de werkplek van dit hoofdscherm:
    // we zenden de best passende werkplek uit over een BroadcastChannel.
    zendSpiegel(tab);
    // Alleen bij een echte klik de focus naar de nieuwe weergave verplaatsen, zodat
    // toetsenbord- en schermlezergebruikers meelopen (niet bij programmatische wissels).
    if (focusView){
      const v = document.querySelector('.view[data-view="'+tab+'"]');
      if (v){ v.setAttribute('tabindex','-1'); v.focus({ preventScroll: true }); }
    }
  }
  /* Vanuit een melding: het tabblad als deze zaak het heeft, anders het overzicht. */
  function naarTab(tab){
    const t = TABDEF[tab], kan = t && (!t.cap || has(t.cap)) && document.querySelector('.view[data-view="'+tab+'"]');
    openTab(kan ? tab : 'home', true);
  }
  // ---- vastgoed: de slimme makelaars-backoffice ----
  let vg = null;
  const PAND_ST = { 'beschikbaar':'beschikbaar', 'onder-optie':'onder optie', 'verkocht':'verkocht', 'verhuurd':'verhuurd' };
  async function laadVastgoed(){
    if (!has('vastgoed') || !API.live) return;
    try { vg = await API.call('/supplier/vastgoed/overzicht', {}); } catch(e){ vg = { stats:{}, panden:[], aanbiedingen:[], bezichtigingen:[], biedingen:[] }; }
    renderVastgoed();
  }
  const geld = n => '\u20AC ' + Number(n||0).toLocaleString('nl-NL');
  function renderVastgoed(){
    const el = $('#vgWrap'); if (!el) return;
    if (!has('vastgoed')){ el.innerHTML = ''; return; }
    if (!vg){ el.innerHTML = '<div class="empty">\u2026</div>'; laadVastgoed(); return; }
    const canEdit = actor().manager;
    const st = vg.stats || {};
    const sel = 'style="width:100%;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.7rem 0.8rem;font-size:0.85rem;color:var(--txt);outline:none;"';
    let html = '';
    // dashboard
    html += '<div class="card"><div class="tt-h">'+T('vg.dash','Portefeuille')+'</div>'+
      '<div class="s-yie925">'+
      [[st.beschikbaar||0, T('vg.beschikbaar','beschikbaar')],[st.onderOptie||0, T('vg.optie','onder optie')],[st.verkocht||0, T('vg.verkocht','verkocht/verhuurd')],
       [st.openBezichtigingen||0, T('vg.bez','open bezichtigingen')],[st.openBiedingen||0, T('vg.bod','open biedingen')],[st.totaal||0, T('vg.totaal','panden')]]
      .map(c => '<div class="s-nzmwiy"><div class="s-tltgyz">'+c[0]+'</div><div class="s-a3o71b">'+c[1]+'</div></div>').join('')+
      '</div><div class="s-188v9s6">'+T('vg.waarde','Portefeuillewaarde (koop):')+' <b class="s-12itpbj">'+geld(st.portefeuille)+'</b></div></div>';
    // open biedingen
    const openBod = (vg.biedingen||[]).filter(b => b.status === 'open');
    if (openBod.length) html += '<div class="card"><div class="tt-h">\uD83D\uDCB0 '+T('vg.biedingen','Biedingen')+' ('+openBod.length+')</div>'+
      openBod.map(b => '<div class="mitem"><div class="r1"><span class="nm">'+esc(b.codename)+' \u00B7 '+esc(b.pand)+'</span><span class="pr">'+geld(b.bedrag)+'</span></div>'+
        (canEdit?'<div class="s-15zpg3n"><button class="obtn primary" data-bod="'+b.ref+'" data-actie="accepteren">'+T('vg.accept','Accepteren')+'</button>'+
        '<button class="obtn" data-bod="'+b.ref+'" data-actie="tegenbod">'+T('vg.tegen','Tegenbod')+'</button>'+
        '<button class="obtn" data-bod="'+b.ref+'" data-actie="afwijzen">'+T('vg.afwijs','Afwijzen')+'</button></div>':'')+'</div>').join('')+'</div>';
    // open bezichtigingen
    const openBez = (vg.bezichtigingen||[]).filter(b => b.status === 'aangevraagd');
    if (openBez.length) html += '<div class="card"><div class="tt-h">\uD83D\uDC41\uFE0F '+T('vg.bezichtigingen','Bezichtigingen')+' ('+openBez.length+')</div>'+
      openBez.map(b => '<div class="mitem"><div class="r1"><span class="nm">'+esc(b.codename)+' \u00B7 '+esc(b.pand)+'</span></div>'+
        (b.wens?'<div class="ds">'+T('vg.wens','wens')+': '+esc(b.wens)+'</div>':'')+
        '<div class="s-fnxhcu"><button class="obtn primary" data-bezbev="'+b.ref+'">'+T('vg.bevestig','Bevestig + keyless')+'</button>'+
        '<button class="obtn" data-bezafw="'+b.ref+'">'+T('vg.afwijs','Afwijzen')+'</button></div></div>').join('')+'</div>';
/* de panden van een vastgoedzaak */
    html += '<div class="card"><div class="tt-h">'+T('vg.panden','Panden')+' ('+(vg.panden||[]).length+')</div>'+
      (vg.panden||[]).map(p => '<div class="mitem"><div class="r1"><span class="nm">'+esc(p.titel)+'</span><span class="pr">'+geld(p.prijs)+(p.transactie==='huur'?'/mnd':'')+'</span></div>'+
        '<div class="ds">'+esc(p.soort)+' \u00B7 '+esc(p.plaats||'')+' \u00B7 \uD83D\uDECF\uFE0F'+(p.slaapkamers||0)+' \u00B7 \uD83D\uDEC1'+(p.badkamers||0)+' \u00B7 '+(p.oppervlakte||0)+'m\u00B2'+(p.keyless?' \u00B7 \uD83D\uDD13 keyless':'')+' \u00B7 '+T('vg.st.'+p.status, PAND_ST[p.status]||p.status)+' \u00B7 \uD83D\uDCF7'+((p.fotos||[]).length)+'</div>'+
        (canEdit?'<div class="s-15zpg3n">'+
          '<button class="obtn primary" data-vgaanbod="'+p.id+'" data-titel="'+escAttr(p.titel)+'">'+T('vg.aanbieden','Aanbieden')+'</button>'+
          '<button class="obtn" data-vgfoto="'+p.id+'">\uD83D\uDCF7 '+T('vg.foto','Foto')+'</button>'+
          '<button class="obtn" data-vgcontract="'+p.id+'" data-titel="'+escAttr(p.titel)+'">\uD83D\uDCDD '+T('vg.contract','Contract')+'</button>'+
          '<button class="rr-del" data-vgdel="'+p.id+'">\u2715</button></div>':'')+'</div>').join('')+
      (canEdit ? '<details class="h-mt100"><summary class="s-8gssez">'+T('vg.nieuw','Pand toevoegen')+'</summary><div class="h-mt80">'+
        '<div class="field"><label>'+T('vg.f.titel','Titel')+'</label><input id="vgTitel" placeholder="Villa met zeezicht"></div>'+
        '<div class="row-gap"><div class="field h-flex1"><label>'+T('vg.f.soort','Soort')+'</label><select id="vgSoort" '+sel+'><option value="woning">woning</option><option value="appartement">appartement</option><option value="villa">villa</option><option value="commercieel">commercieel</option><option value="grond">grond</option></select></div>'+
        '<div class="field h-flex1"><label>'+T('vg.f.trans','Koop/huur')+'</label><select id="vgTrans" '+sel+'><option value="koop">koop</option><option value="huur">huur (p/mnd)</option></select></div></div>'+
        '<div class="row-gap"><div class="field h-flex2"><label>'+T('vg.f.plaats','Plaats')+'</label><input id="vgPlaats"></div>'+
        '<div class="field h-flex1"><label>'+T('vg.f.prijs','Prijs \u20AC')+'</label><input id="vgPrijs" type="number" inputmode="numeric"></div></div>'+
        '<div class="row-gap"><div class="field h-flex1"><label>'+T('vg.f.slk','Slaapk.')+'</label><input id="vgSlk" type="number" value="3"></div>'+
        '<div class="field h-flex1"><label>'+T('vg.f.bdk','Badk.')+'</label><input id="vgBdk" type="number" value="2"></div>'+
        '<div class="field h-flex1"><label>m\u00B2</label><input id="vgOpp" type="number"></div></div>'+
        '<div class="field"><label>'+T('vg.f.oms','Omschrijving')+'</label><textarea id="vgOms" rows="2" class="s-ou25cp"></textarea></div>'+
        '<label class="field s-hakdr6"><input type="checkbox" id="vgKeyless" checked class="s-mcabm6"> '+T('vg.f.keyless','Keyless toegang mogelijk')+'</label>'+
        '<button class="obtn primary" id="vgAdd">'+T('vg.f.voeg','Toevoegen')+'</button></div></details>' : '')+'</div>'+
      '<input type="file" id="vgFile" accept="image/*" style="display:none;">';
    el.innerHTML = html;
    // acties
    document.querySelectorAll('[data-bod]').forEach(k => k.addEventListener('click', async () => {
      const body = { ref: k.dataset.bod, actie: k.dataset.actie };
      if (k.dataset.actie === 'tegenbod'){ const t = prompt(T('vg.q.tegen','Tegenbod in euro?')); if (!t) return; body.tegenbod = Number(t); }
      try { await API.call('/supplier/bod/beslis', body); await laadVastgoed(); openTab('vastgoed'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-bezbev]').forEach(k => k.addEventListener('click', async () => {
      const m = prompt(T('vg.q.moment','Datum en tijd van de bezichtiging (JJJJ-MM-DD UU:MM):'), new Date(Date.now()+86400000).toISOString().slice(0,16).replace('T',' '));
      if (!m) return;
      try { await API.call('/supplier/bezichtiging/beslis', { ref: k.dataset.bezbev, actie: 'bevestigen', moment: m.replace(' ','T') }); toast(T('vg.bevok','Bevestigd; keyless staat klaar als het pand keyless is.')); await laadVastgoed(); openTab('vastgoed'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-bezafw]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/bezichtiging/beslis', { ref: k.dataset.bezafw, actie: 'afwijzen' }); await laadVastgoed(); openTab('vastgoed'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-vgaanbod]').forEach(k => k.addEventListener('click', async () => {
      const wie = prompt(T('vg.q.aan','Aanbieden aan wie? Typ codenamen (komma\'s), of laat leeg voor PUBLIEK:'));
      if (wie === null) return;
      const body = { pandId: k.dataset.vgaanbod };
      if (wie.trim()) body.codenamen = wie.split(','); else { body.publiek = true; body.salon = confirm(T('vg.q.salon','Ook op De Salon plaatsen voor uw volgers?')); }
      try { const r = await API.call('/supplier/aanbieding', body); toast(T('vg.aanbok','Aangeboden aan ')+(r.aanbieding.publiek?T('vg.iedereen','iedereen'):(r.aanbieding.aan+' lid/leden'))+(r.aanbieding.nietGevonden.length?' ('+T('vg.nietgev','niet gevonden')+': '+r.aanbieding.nietGevonden.join(', ')+')':'')); await laadVastgoed(); openTab('vastgoed'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-vgcontract]').forEach(k => k.addEventListener('click', () => {
      openTab('contract');
      setTimeout(() => { const t = document.getElementById('ctTitel'); if (t){ t.value = T('vg.koopc','Koopovereenkomst ')+k.dataset.titel; const so = document.getElementById('ctSoort'); if (so){ so.value='algemeen'; } } }, 200);
      toast(T('vg.contracttip','Vul de codenaam van de koper in en verstuur het contract.'));
    }));
    document.querySelectorAll('[data-vgfoto]').forEach(k => k.addEventListener('click', () => {
      const file = document.getElementById('vgFile');
      file.onchange = () => { if (!file.files[0]) return; fotoKlein(file.files[0], async (d) => {
        try { await API.call('/supplier/pand/foto', { id: k.dataset.vgfoto, foto: d }); toast(T('vg.fotook','Foto toegevoegd.')); await laadVastgoed(); openTab('vastgoed'); } catch(e){ toast(e.message); }
      }); file.value=''; };
      file.click();
    }));
    document.querySelectorAll('[data-vgdel]').forEach(k => k.addEventListener('click', async () => {
      if (!confirm(T('vg.delvraag','Dit pand verwijderen?'))) return;
      try { await API.call('/supplier/pand', { id: k.dataset.vgdel, weg: true }); await laadVastgoed(); openTab('vastgoed'); } catch(e){ toast(e.message); }
    }));
    const add = document.getElementById('vgAdd');
    if (add) add.addEventListener('click', async () => {
      const g = id => $(id) ? $(id).value : undefined;
      try { await API.call('/supplier/pand', { titel: g('#vgTitel'), soort: g('#vgSoort'), transactie: g('#vgTrans'), plaats: g('#vgPlaats'),
        prijs: Number(g('#vgPrijs')), slaapkamers: Number(g('#vgSlk')), badkamers: Number(g('#vgBdk')), oppervlakte: Number(g('#vgOpp')),
        omschrijving: g('#vgOms'), keyless: $('#vgKeyless') ? $('#vgKeyless').checked : true });
        toast(T('vg.addok','Het pand staat in uw portefeuille.')); await laadVastgoed(); openTab('vastgoed'); } catch(e){ toast(e.message); }
    });
  }

  // ---- contracten: opstellen en ondertekenen ----
  let contracten = null;
  const CON_ST = { 'wacht': 'wacht op handtekening(en)', 'getekend': 'volledig getekend', 'geweigerd': 'geweigerd', 'ingetrokken': 'ingetrokken', 'verlopen': 'verlopen' };
  async function laadContracten(){
    if (!API.live) return;
    try { contracten = (await API.call('/supplier/contracten')).contracten; } catch(e){ contracten = []; }
    renderContracten();
  }
  /* Onboarding & contract voor de eigen mensen: welke gegevens ze invullen en
     welk contract ze tekenen. Aan te passen met AI in gewone taal. */
  let onbCfg = null;
  const ONB_WIE = { guest:'gast', rtg:'RTG', lifestyle:'Lifestyle', business:'Business', rtf:'RTF' };
  async function laadOnbCfg(){ try { onbCfg = await API.call('/supplier/onboarding/config'); } catch(e){ onbCfg = { fout:1 }; } renderOnbCfg(); }
  function renderOnbCfg(){
    const el = $('#onbCfgWrap'); if (!el) return;
    if (onbCfg === null){ el.innerHTML = '<div class="empty">\u2026</div>'; laadOnbCfg(); return; }
    if (onbCfg.fout){ el.innerHTML = '<div class="softline">'+T('onb.err','Kon de onboarding niet laden.')+'</div>'; return; }
    const canEdit = actor().manager;
    const c = onbCfg.config, cnt = onbCfg.ondertekenaars || [];
    let h = '';
/* het aanmeldformulier aanpassen in gewone taal */
    if (canEdit) h += '<div class="card s-1p274fk"><div class="tt-h">\u2728 '+T('onb.ai','Aanpassen met AI')+'</div>'+
      '<p class="sub">'+T('onb.ai.s','Beschrijf in gewone taal wat u wilt. Bijv. "voeg het veld BSN toe" of "zet in het contract dat annuleren tot 24 uur vooraf kan".')+'</p>'+
      '<div class="s-1stuony"><input id="onbAiIn" class="st-in h-flex1" placeholder="'+T('onb.ai.ph','Wat wilt u aanpassen?')+'"><button class="obtn primary" id="onbAiGo">'+T('onb.ai.go','Aanpassen')+'</button></div>'+
      '<div id="onbAiUit" class="sub h-mt50"></div></div>';
    h += '<div class="card"><div class="tt-h">\ud83d\udccb '+T('onb.velden','Verplichte gegevens')+'</div>'+
      c.velden.map(v => '<div class="st-row"><span>'+esc(v.label)+'<span class="sub">'+esc(v.type)+' \u00b7 '+(v.voorWie||[]).map(w=>ONB_WIE[w]||w).join(', ')+'</span></span></div>').join('')+'</div>';
    h += '<div class="card"><div class="tt-h">\ud83d\udcc4 '+esc(c.contract.titel)+' <span class="sub">v'+c.contract.versie+'</span></div>'+
      '<div class="s-z7x8o3">'+esc(c.contract.tekst)+'</div></div>';
    h += '<div class="card"><div class="tt-h">\u270d\ufe0f '+T('onb.get','Ondertekend')+' ('+cnt.length+')</div>'+
      (cnt.length ? cnt.slice(0,30).map(o=>'<div class="st-row"><span>'+esc(o.naam)+'<span class="sub">v'+o.versie+' \u00b7 '+new Date(o.at).toLocaleDateString('nl-NL')+'</span></span></div>').join('') : '<p class="sub">'+T('onb.niemand','Nog niemand heeft getekend.')+'</p>')+'</div>';
    el.innerHTML = h;
    const go = $('#onbAiGo'); if (go) go.addEventListener('click', async () => {
      const opdracht = (($('#onbAiIn')||{}).value || '').trim();
      if (opdracht.length < 3){ toast(T('onb.ai.kort','Beschrijf iets uitgebreider.')); return; }
      go.disabled = true; $('#onbAiUit').textContent = T('onb.ai.bezig','Bezig...');
      try { const r = await API.call('/supplier/onboarding/ai', { opdracht }); onbCfg = { config: r.config, ondertekenaars: cnt }; renderOnbCfg(); toast('\u2728 ' + (r.uitleg || T('onb.klaar','Aangepast.'))); }
      catch(e){ $('#onbAiUit').textContent = e.message; go.disabled = false; }
    });
  }
  function renderContracten(){
    const el = $('#contractWrap'); if (!el) return;
    if (contracten === null){ el.innerHTML = '<div class="empty">\u2026</div>'; laadContracten(); return; }
    const canEdit = actor().manager;
    let html = '';
    html += '<div class="card"><div class="tt-h">'+T('ct.lijst','Contracten')+' ('+contracten.length+')</div>'+
      (contracten.length ? contracten.map(c => {
        const ontv = c.partij.kind === 'lid' ? c.partij.codename : c.partij.naam;
        const zaakGetekend = !!c.tekenZaak, partijGetekend = !!c.tekenPartij;
        const magZaakTekenen = canEdit && !zaakGetekend && c.status === 'wacht';
        const magIkTekenen = !partijGetekend && c.partij.kind === 'staff' && c.status === 'wacht' && !canEdit;
        return '<div class="mitem"><div class="r1"><span class="nm">'+esc(c.titel)+'</span><span class="pr s-pao10c">'+T('ct.st.'+c.status, CON_ST[c.status]||c.status)+'</span></div>'+
          '<div class="ds">'+T('ct.soort.'+c.soort, c.soort)+' \u00B7 '+esc(ontv)+' \u00B7 '+(zaakGetekend?'\u2705':'\u25CB')+' '+T('ct.zaak','zaak')+' / '+(partijGetekend?'\u2705':'\u25CB')+' '+T('ct.partij','ontvanger')+'</div>'+
          (c.velden && c.velden.length ? '<div class="ds">'+c.velden.map(v=>esc(v.label)+': '+esc(v.waarde)).join(' \u00B7 ')+'</div>' : '')+
          '<details class="h-mt30"><summary class="s-1e3zego">'+T('ct.tekst','Voorwaarden')+'</summary><div class="s-17ktn50">'+esc(c.tekst)+'</div></details>'+
          ((magZaakTekenen||magIkTekenen)?'<div class="h-mt50"><button class="obtn primary" data-cteken="'+c.ref+'">'+T('ct.teken','Onderteken')+'</button></div>':'')+
          (canEdit && c.status === 'wacht' && !partijGetekend ? '<div class="h-mt50"><button class="obtn" data-ctintrek="'+c.ref+'">'+T('ct.intrek','Intrekken')+'</button></div>' : '')+
          (c.status === 'wacht' && c.verloopt ? '<div class="ds">'+T('ct.tot','Verloopt op')+' '+new Date(c.verloopt).toLocaleDateString(document.documentElement.lang || undefined)+'</div>' : '')+
          (c.gesloten && c.gesloten.reden ? '<div class="ds">'+T('ct.reden','Reden')+': '+esc(c.gesloten.reden)+'</div>' : '')+
          '</div>';
      }).join('') : '<div class="empty">'+T('ct.geen','Nog geen contracten.')+'</div>')+'</div>';
    if (canEdit){
      html += '<div class="card"><div class="tt-h">'+T('ct.nieuw','Nieuw contract')+'</div>'+
        '<div class="field"><label>'+T('ct.f.soort','Soort')+'</label><select id="ctSoort" class="s-ubwbx3"><option value="verhuur">'+T('ct.soort.verhuur','Verhuur')+'</option><option value="personeel">'+T('ct.soort.personeel','Personeel')+'</option><option value="algemeen">'+T('ct.soort.algemeen','Algemeen')+'</option></select></div>'+
        '<div class="field"><label>'+T('ct.f.ontv','Voor wie')+'</label><select id="ctOntv" class="s-ubwbx3"><option value="lid">'+T('ct.f.lid','Een lid (codenaam)')+'</option><option value="staff">'+T('ct.f.staff','Een personeelslid')+'</option></select></div>'+
        '<div class="field" id="ctLidVeld"><label>'+T('ct.f.code','Codenaam van het lid')+'</label><input id="ctCode" placeholder="'+T('ct.f.codeph','Bijv. Zilveren Valk 12')+'"></div>'+
        '<div class="field" id="ctStaffVeld" style="display:none;"><label>'+T('ct.f.wie','Personeelslid')+'</label><select id="ctStaff" class="s-ubwbx3"></select></div>'+
        '<div class="field"><label>'+T('ct.f.titel','Titel')+'</label><input id="ctTitel" placeholder="'+T('ct.f.titelph','Bijv. Huurovereenkomst')+'"></div>'+
        '<div class="field"><label>'+T('ct.f.tekst','Voorwaarden')+'</label><textarea id="ctTekst" rows="4" class="s-kzj9i7" placeholder="'+T('ct.f.tekstph','De afspraken en voorwaarden\u2026')+'"></textarea></div>'+
        '<button class="obtn primary" id="ctMaak">'+T('ct.f.maak','Contract versturen')+'</button></div>';
    }
    el.innerHTML = html;
    document.querySelectorAll('[data-cteken]').forEach(k => k.addEventListener('click', async () => {
      const naam = prompt(T('ct.tekenvraag','Typ uw naam om digitaal te ondertekenen:'));
      if (!naam) return;
      try { await API.call('/supplier/contract/teken', { ref: k.dataset.cteken, naam, akkoord: true }); toast(T('ct.tekenok','Ondertekend.')); await laadContracten(); openTab('contract'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-ctintrek]').forEach(k => k.addEventListener('click', async () => {
      if (!confirm(T('ct.intrekvraag','Dit contract intrekken? De ontvanger krijgt bericht en kan niet meer tekenen.'))) return;
      try { await API.call('/supplier/contract/intrek', { ref: k.dataset.ctintrek }); toast(T('ct.intrekok','Ingetrokken.')); await laadContracten(); openTab('contract'); } catch(e){ toast(e.message); }
    }));
    const ontvSel = document.getElementById('ctOntv');
    if (ontvSel){
      const staffSel = document.getElementById('ctStaff');
      if (staffSel) staffSel.innerHTML = (Array.isArray(state.staff) ? state.staff : []).map(m => '<option value="'+m.id+'">'+esc(m.name)+' ('+esc(m.func||m.role||'')+')</option>').join('');
      ontvSel.addEventListener('change', () => {
        document.getElementById('ctLidVeld').style.display = ontvSel.value === 'lid' ? '' : 'none';
        document.getElementById('ctStaffVeld').style.display = ontvSel.value === 'staff' ? '' : 'none';
      });
    }
    const maak = document.getElementById('ctMaak');
    if (maak) maak.addEventListener('click', async () => {
      const soort = $('#ctSoort').value, ontv = $('#ctOntv').value;
      const body = { soort, titel: $('#ctTitel').value, tekst: $('#ctTekst').value };
      if (ontv === 'staff') body.staffId = $('#ctStaff') ? $('#ctStaff').value : null;
      else body.codenaam = $('#ctCode').value;
      try { await API.call('/supplier/contract/maak', body); toast(T('ct.maakok','Contract verstuurd; de ontvanger tekent in de app.')); await laadContracten(); openTab('contract'); } catch(e){ toast(e.message); }
    });
  }

  // ---- boerderij: de slimme boer-backoffice (percelen, dieren, taken, AI) ----
  let boer = null;
  const FASE_LBL = { 'leeg':'leeg', 'gezaaid':'net gezaaid', 'groeit':'groeit', 'te-oogsten':'oogstklaar', 'geoogst':'geoogst' };
  const FASE_KL = { 'te-oogsten':'#7EE0A3', 'groeit':'var(--gold)', 'gezaaid':'#8FB8D8', 'geoogst':'var(--soft)', 'leeg':'var(--soft)' };
  const URG_KL = { 'hoog':'#E0736A', 'midden':'var(--gold)', 'laag':'var(--soft)' };
  async function laadBoerderij(){
    if (!has('boerderij') || !API.live) return;
    try { boer = await API.call('/supplier/boerderij/overzicht', {}); } catch(e){ boer = null; return laadMislukt('#boerWrap', 'empty', e, laadBoerderij); }
    renderBoerderij();
  }
  function boerToe(r){ if (r && r.overzicht){ boer = r.overzicht; } else if (r && r.percelen){ boer = r; } renderBoerderij(); }
  function renderBoerderij(){
    const el = $('#boerWrap'); if (!el) return;
    if (!has('boerderij')){ el.innerHTML = ''; return; }
    if (!boer){ el.innerHTML = '<div class="empty">…</div>'; laadBoerderij(); return; }
    const canEdit = actor().manager;
/* de boerderijkaart: dier of gewas, met zijn cijfers */
    const o = boer, st = o.stats || {}, isDier = o.kind !== 'gewas', isGewas = o.kind !== 'dier';
    const sel = 'style="background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.5rem 0.6rem;font-size:0.82rem;color:var(--txt);"';
    let html = '';
    // type + kiezer
    html += '<div class="card"><div class="tt-h">'+T('boer.type','Soort boerderij')+'</div>'+
      '<div class="s-eul1qn">'+(window.RTGGlyf?RTGGlyf.svgHTML(o.typeIcon,{klasse:'gl-inline'}):'')+' <b>'+esc(o.typeLabel||T('boer.geen','nog niet gekozen'))+'</b></div>'+
      (canEdit ? '<div class="s-1738il7">'+
        o.types.map(t => '<button class="obtn'+(t.id===o.type?' primary':'')+'" data-btype="'+t.id+'">'+(window.RTGGlyf?RTGGlyf.svgHTML(t.icon,{klasse:'gl-inline'}):'')+' '+esc(t.label)+'</button>').join('')+'</div>' : '')+'</div>';
    html += '<div class="card"><div class="tt-h">'+T('boer.mall','Bestellingen uit de Mall')+'</div><div id="boerMall"></div></div>';
    // Vandaag-briefing
    const br = o.briefing || { punten:[] };
    html += '<div class="card"><div class="tt-h">'+T('boer.vandaag','Vandaag')+' · '+esc(br.seizoenLabel||'')+'</div>'+
      (br.punten.length ? br.punten.map(p => '<div class="mitem" style="border-left:3px solid '+(URG_KL[p.urgentie]||'var(--soft)')+';"><div class="ds s-1btm41d">'+esc(p.tekst)+'</div></div>').join('')
        : '<div class="ds h-mt50">'+T('boer.rustig','Niets dringends. Mooie dag om vooruit te werken.')+'</div>')+'</div>';
    // stats
    const tiles = [[st.percelen||0, T('boer.percelen','percelen')],[ (st.hectare||0)+' ha', T('boer.opp','oppervlak')],[st.teOogsten||0, T('boer.oogstklaar','oogstklaar')],[st.dieren||0, T('boer.dieren','dieren')]];
    if (isDier){ tiles.push([st.melkPerDag||0, T('boer.melk','L melk/dag')]); tiles.push([st.eierenPerDag||0, T('boer.eieren','eieren/dag')]); tiles.push([(st.voerPerDag||0)+' kg', T('boer.voer','voer/dag')]); }
    tiles.push([st.openTaken||0, T('boer.taken','open taken')]);
    html += '<div class="card"><div class="s-o4320n">'+
      tiles.map(c => '<div class="s-nzmwiy"><div class="s-1r0guzu">'+c[0]+'</div><div class="s-1jq4whw">'+c[1]+'</div></div>').join('')+'</div></div>';
    // percelen (gewasbedrijven)
    if (isGewas){
      html += '<div class="card"><div class="tt-h">'+T('boer.perc','Percelen')+' ('+(o.percelen||[]).length+')</div>'+
        (o.percelen||[]).map(p => {
          const bar = '<div class="s-v9c81s"><div style="height:100%;width:'+(p.voortgang||0)+'%;background:'+(FASE_KL[p.fase]||'var(--gold)')+';"></div></div>';
          return '<div class="mitem"><div class="r1"><span class="nm">'+esc(p.naam)+'</span><span class="pr">'+(p.ha||0)+' ha</span></div>'+
          '<div class="ds">'+(p.gewasLabel ? esc(p.gewasLabel)+' · <span style="color:'+(FASE_KL[p.fase]||'var(--soft)')+';">'+T('boer.fase.'+p.fase, FASE_LBL[p.fase]||p.fase)+'</span>'+(p.fase==='groeit'||p.fase==='gezaaid'?' · '+(p.restDagen)+' '+T('boer.dgn','dagen tot oogst'):'')+(p.opbrengst?' · '+p.opbrengst+' '+(p.eenheid||'kg'):'') : T('boer.braak','braak, nog niet ingezaaid'))+'</div>'+
          (p.gewasLabel && p.fase!=='geoogst' ? bar : '')+
          '<div class="s-14dz8xb">'+
            (canEdit ? '<select data-zaaisel="'+p.id+'" '+sel+'><option value="">'+T('boer.zaaikies','zaai...')+'</option>'+o.gewaskeuze.map(g=>'<option value="'+g.id+'">'+esc(g.label)+'</option>').join('')+'</select>' : '')+
            (p.gewasLabel && p.fase==='te-oogsten' ? '<button class="obtn primary" data-oogst="'+p.id+'">'+T('boer.oogsten','Oogsten')+'</button>' : '')+
            (p.gewasLabel && p.fase!=='geoogst' ? '<button class="obtn" data-water="'+p.id+'">'+T('boer.water','Water')+'</button>' : '')+
            (canEdit ? '<button class="rr-del" data-percdel="'+p.id+'">✕</button>' : '')+
          '</div></div>';
        }).join('')+
        (canEdit ? '<div class="s-1stvyn0"><input id="boerPcNaam" placeholder="'+T('boer.pcnaam','Naam perceel')+'" class="s-11ts7hx"><input id="boerPcHa" type="number" min="0" step="0.1" placeholder="ha" class="s-xhqwuk"><button class="obtn primary" id="boerPcAdd">+</button></div>' : '')+'</div>';
    }
    // dieren
    if (isDier){
      html += '<div class="card"><div class="tt-h">'+T('boer.dgroep','Dieren')+' ('+(o.dieren||[]).length+')</div>'+
        (o.dieren||[]).map(d => '<div class="mitem"><div class="r1"><span class="nm">'+esc(d.soortLabel)+' × '+(d.aantal||0)+'</span><span class="pr">'+(d.dagopbrengst||0)+' '+(d.eenheid||'')+'/dag</span></div>'+
          '<div class="ds">'+(d.stal?esc(d.stal)+' · ':'')+T('boer.voernodig','voer')+' '+(d.voerKgPerDag||0)+' kg/dag · '+T('boer.gezond','gezondheid')+': <span style="color:'+(d.gezondheid==='goed'?'#7EE0A3':d.gezondheid==='ziek'?'#E0736A':'var(--gold)')+';">'+esc(d.gezondheid)+'</span>'+(d.laatsteVoer?' · '+T('boer.gevoerd','gevoerd')+' '+timeAgo(d.laatsteVoer):'')+'</div>'+
          '<div class="s-14dz8xb">'+
            '<button class="obtn primary" data-voer="'+d.id+'">'+T('boer.voeren','Voeren')+'</button>'+
            '<input type="number" min="0" data-opbin="'+d.id+'" placeholder="'+(d.eenheid||'')+'/dag" class="s-kl6gq5"><button class="obtn" data-opbset="'+d.id+'">'+T('boer.opbregistr','Opbrengst')+'</button>'+
            (canEdit ? '<select data-gezond="'+d.id+'" '+sel+'><option value="goed"'+(d.gezondheid==='goed'?' selected':'')+'>'+T('boer.g.goed','goed')+'</option><option value="aandacht"'+(d.gezondheid==='aandacht'?' selected':'')+'>'+T('boer.g.aandacht','aandacht')+'</option><option value="ziek"'+(d.gezondheid==='ziek'?' selected':'')+'>'+T('boer.g.ziek','ziek')+'</option></select><button class="rr-del" data-dierdel="'+d.id+'">✕</button>' : '')+
          '</div></div>').join('')+
        (canEdit ? '<div class="s-m6o005"><select id="boerDrSoort" '+sel+'>'+o.dierkeuze.map(g=>'<option value="'+g.id+'">'+esc(g.label)+'</option>').join('')+'</select><input id="boerDrAantal" type="number" min="0" placeholder="'+T('boer.aantal','aantal')+'" class="s-jvck5p"><button class="obtn primary" id="boerDrAdd">+</button></div>' : '')+'</div>';
    }
    // takenbord
    html += '<div class="card"><div class="tt-h">'+T('boer.takenbord','Takenbord')+'</div>'+
      (o.taken||[]).map(t => '<div class="mitem" style="opacity:'+(t.klaar?'0.55':'1')+';"><div class="r1"><span class="nm">'+(t.klaar?'✓ ':'')+esc(t.wat)+'</span>'+(t.voor?'<span class="pr ' + (!t.klaar&&t.voor<new Date().toISOString().slice(0,10) ? 's-14n40hq' : 's-1pv2lmv') + '">'+esc(t.voor)+'</span>':'')+'</div>'+
        (t.waar?'<div class="ds">'+esc(t.waar)+(t.door?' · '+esc(t.door):'')+'</div>':'')+
        (!t.klaar ? '<div class="s-jvldbz"><button class="obtn primary" data-taakklaar="'+t.id+'">'+T('boer.afronden','Afronden')+'</button>'+(canEdit?'<button class="rr-del" data-taakdel="'+t.id+'">✕</button>':'')+'</div>' : '')+'</div>').join('')+
      (canEdit ? '<div class="s-m6o005"><input id="boerTkWat" placeholder="'+T('boer.tkwat','Nieuwe taak')+'" class="s-q4snmy"><input id="boerTkVoor" type="date" class="s-1f8lgfe"><button class="obtn primary" id="boerTkAdd">+</button></div>' : '')+'</div>';
    // Verkoop: producten (oogst vult de voorraad) en verkopen via de Salon
    html += '<div class="card"><div class="tt-h">'+T('boer.verkoop','Verkoop via de Salon')+'</div>'+
      '<p class="sub h-mt20">'+T('boer.verkoop.sub','Uw oogst komt hier automatisch in de voorraad. Zet een prijs en plaats het in de Salon; leden claimen en halen op.')+'</p>'+
      ((o.producten||[]).length ? (o.producten||[]).map(pr => '<div class="mitem"><div class="r1"><span class="nm">'+esc(pr.naam)+'</span><span class="pr">'+pr.voorraad+' '+esc(pr.eenheid)+'</span></div>'+
        '<div class="s-1yabp00">'+
          '<span class="s-b4rdxo">€</span><input type="number" min="0" step="0.1" value="'+(pr.prijs||'')+'" data-prijsin="'+pr.id+'" class="s-j52dwk"><span class="s-b4rdxo">/'+esc(pr.eenheid)+'</span>'+
          (canEdit?'<button class="obtn" data-prijsset="'+pr.id+'">'+T('boer.prijsopslaan','Prijs')+'</button>':'')+
          (canEdit?'<button class="obtn primary" data-naarsalon="'+pr.id+'">'+(pr.inSalon?''+T('boer.opnieuwsalon','Opnieuw in Salon'):'✦ '+T('boer.insalon','In de Salon'))+'</button>':'')+
          (canEdit?'<button class="rr-del" data-proddel="'+pr.id+'">✕</button>':'')+
        '</div></div>').join('')
        : '<div class="ds h-mt50">'+T('boer.geenprod','Nog geen producten. Oogst een perceel of voeg er hieronder een toe.')+'</div>')+
      (canEdit ? '<div class="s-m6o005"><input id="boerPrNaam" placeholder="'+T('boer.prnaam','Product')+'" class="s-1hdld0o"><input id="boerPrEenh" placeholder="'+T('boer.preenh','kg')+'" class="s-1b459jf"><input id="boerPrPrijs" type="number" min="0" step="0.1" placeholder="€" class="s-xhqwuk"><button class="obtn primary" id="boerPrAdd">+</button></div>' : '')+'</div>';
    // AI-adviseur
    if (canEdit){
      html += '<div class="card"><div class="tt-h">'+T('boer.ai','AI-adviseur')+'</div>'+
        '<p class="sub h-mt30">'+T('boer.ai.sub','Vraag advies of geef een opdracht, bijv. "zaai tomaat op Kasblok 1" of "voeg 20 melkkoeien toe".')+'</p>'+
        '<div id="boerAiOut" class="h-mt50"></div>'+
        '<div class="s-1stuony"><input id="boerAiIn" placeholder="'+T('boer.ai.ph','Uw vraag of opdracht...')+'" class="s-15cxk9r"><button class="obtn primary" id="boerAiGo">'+T('boer.ai.go','Vraag')+'</button></div></div>';
    }
    el.innerHTML = html;
    laadBoerMall();
    // wiring
    el.querySelectorAll('[data-btype]').forEach(b => b.addEventListener('click', async () => { try { boerToe(await API.call('/supplier/boerderij/type', { type: b.dataset.btype })); toast(T('boer.typeok','Boerderijtype ingesteld.')); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-zaaisel]').forEach(s2 => s2.addEventListener('change', async () => { if (!s2.value) return; try { const r = await API.call('/supplier/boerderij/zaai', { id: s2.dataset.zaaisel, gewas: s2.value }); toast(T('boer.zaaiok','Gezaaid. Oogst verwacht rond ')+r.oogstVerwacht); boerToe(r); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-oogst]').forEach(b => b.addEventListener('click', async () => { try { const r = await API.call('/supplier/boerderij/oogst', { id: b.dataset.oogst }); toast(T('boer.oogstok','Geoogst: ')+r.opbrengst+' '+r.eenheid); boerToe(r); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-water]').forEach(b => b.addEventListener('click', async () => { try { boerToe(await API.call('/supplier/boerderij/water', { id: b.dataset.water })); toast(T('boer.waterok','Beregend.')); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-percdel]').forEach(b => b.addEventListener('click', async () => { try { boerToe(await API.call('/supplier/boerderij/perceel', { weg: true, id: b.dataset.percdel })); } catch(e){ toast(e.message); } }));
    const pcAdd = $('#boerPcAdd'); if (pcAdd) pcAdd.addEventListener('click', async () => { const naam = $('#boerPcNaam').value.trim(); if (!naam) return; try { boerToe(await API.call('/supplier/boerderij/perceel', { naam, ha: Number($('#boerPcHa').value)||0 })); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-voer]').forEach(b => b.addEventListener('click', async () => { try { const r = await API.call('/supplier/boerderij/voer', { id: b.dataset.voer }); toast(T('boer.voerok','Gevoerd ')+'('+r.voerKg+' kg).'); boerToe(r); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-opbset]').forEach(b => b.addEventListener('click', async () => { const inp = el.querySelector('[data-opbin="'+b.dataset.opbset+'"]'); const v = inp?Number(inp.value):0; try { boerToe(await API.call('/supplier/boerderij/opbrengst', { id: b.dataset.opbset, waarde: v })); toast(T('boer.opbok','Opbrengst vastgelegd.')); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-gezond]').forEach(s2 => s2.addEventListener('change', async () => { try { boerToe(await API.call('/supplier/boerderij/dier', { id: s2.dataset.gezond, gezondheid: s2.value })); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-dierdel]').forEach(b => b.addEventListener('click', async () => { try { boerToe(await API.call('/supplier/boerderij/dier', { weg: true, id: b.dataset.dierdel })); } catch(e){ toast(e.message); } }));
    const drAdd = $('#boerDrAdd'); if (drAdd) drAdd.addEventListener('click', async () => { try { boerToe(await API.call('/supplier/boerderij/dier', { soort: $('#boerDrSoort').value, aantal: Number($('#boerDrAantal').value)||0 })); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-taakklaar]').forEach(b => b.addEventListener('click', async () => { try { boerToe(await API.call('/supplier/boerderij/taak/klaar', { id: b.dataset.taakklaar })); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-taakdel]').forEach(b => b.addEventListener('click', async () => { try { boerToe(await API.call('/supplier/boerderij/taak', { weg: true, id: b.dataset.taakdel })); } catch(e){ toast(e.message); } }));
    const tkAdd = $('#boerTkAdd'); if (tkAdd) tkAdd.addEventListener('click', async () => { const wat = $('#boerTkWat').value.trim(); if (!wat) return; try { boerToe(await API.call('/supplier/boerderij/taak', { wat, voor: $('#boerTkVoor').value })); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-prijsset]').forEach(b => b.addEventListener('click', async () => { const inp = el.querySelector('[data-prijsin="'+b.dataset.prijsset+'"]'); try { boerToe(await API.call('/supplier/boerderij/product', { id: b.dataset.prijsset, prijs: inp?Number(inp.value):0 })); toast(T('boer.prijsok','Prijs opgeslagen.')); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-naarsalon]').forEach(b => b.addEventListener('click', async () => { try { const r = await API.call('/supplier/boerderij/naar-salon', { id: b.dataset.naarsalon }); toast(T('boer.salonok','In de Salon gezet; leden zien het nu.')); boerToe(r); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-proddel]').forEach(b => b.addEventListener('click', async () => { try { boerToe(await API.call('/supplier/boerderij/product', { weg: true, id: b.dataset.proddel })); } catch(e){ toast(e.message); } }));
    const prAdd = $('#boerPrAdd'); if (prAdd) prAdd.addEventListener('click', async () => { const naam = $('#boerPrNaam').value.trim(); if (!naam) return; try { boerToe(await API.call('/supplier/boerderij/product', { naam, eenheid: $('#boerPrEenh').value.trim()||'kg', prijs: Number($('#boerPrPrijs').value)||0 })); } catch(e){ toast(e.message); } });
/* de boerderij-AI: een vraag over het bedrijf */
    const aiGo = $('#boerAiGo'); if (aiGo){
      const doeAi = async () => { const vraag = $('#boerAiIn').value.trim(); if (!vraag) return; const out = $('#boerAiOut'); out.innerHTML = '<div class="ds">'+T('boer.aidenkt','Even denken...')+'</div>';
        try { const r = await API.call('/supplier/boerderij/ai', { vraag }); out.innerHTML = '<div class="mitem"'+(r.gedaan?' style="border-left:3px solid #7EE0A3;"':'')+'><div class="ds s-pcf0s6">'+esc(r.antwoord)+'</div></div>'; $('#boerAiIn').value=''; if (r.overzicht){ boer = r.overzicht; } if (r.gedaan) renderBoerderij(); }
        catch(e){ out.innerHTML = '<div class="ds s-14n40hq">'+esc(e.message)+'</div>'; } };
      aiGo.addEventListener('click', doeAi);
      const aiIn = $('#boerAiIn'); if (aiIn) aiIn.addEventListener('keydown', e => { if (e.key==='Enter') doeAi(); });
    }
  }

  // ---- content creator: de carriere-backoffice ----
  let cr = null;
  let crDoelEdit = null, crWaarnemingEdit = null;
  const crHerhalingen = new Map();
  const PLAT_ICO = { instagram:'', tiktok:'', youtube:'▶', x:'𝕏', twitch:'', podcast:'', blog:'' };
  async function laadCreator(){
    if (!has('creator') || !API.live) return;
    try { cr = await API.call('/supplier/creator/overzicht', {}); } catch(e){ cr = null; return laadMislukt('#creatorWrap', 'empty', e, laadCreator); }
    renderCreator();
  }
  function crToe(r){ if (r && r.overzicht) cr = r.overzicht; else if (r && r.stats) cr = r; renderCreator(); }
  function renderCreator(){
    const el = $('#creatorWrap'); if (!el) return;
    if (!has('creator')){ el.innerHTML = ''; return; }
    if (!cr){ el.innerHTML = '<div class="empty">…</div>'; laadCreator(); return; }
    const canEdit = actor().manager, o = cr, st = o.stats || {};
    const inp = 'class="rtg-veld"';
    const kort = n => n >= 1000 ? (Math.round(n/100)/10)+'K' : String(n);
    let html = '';
    // profiel
    html += '<div class="card"><div class="tt-h">'+T('cr.profiel','Profiel')+'</div>'+
      (canEdit ? '<div class="s-1o01ub"><input id="crNiche" aria-label="Specialisme" placeholder="Specialisme" value="'+escAttr(o.niche||'')+'" '+inp+'><textarea id="crBio" aria-label="Korte bio" placeholder="'+T('cr.bio','Korte bio')+'" '+inp+' rows="2">'+esc(o.bio||'')+'</textarea><fieldset><legend>Vakgebieden, ook zonder AI</legend>'+ (o.vakkeuze||[]).map(v => '<label><input type="checkbox" name="crVak" value="'+escAttr(v.id)+'"'+((o.vakken||[]).includes(v.id)?' checked':'')+'> '+esc(v.naam)+'</label>').join(' ')+'</fieldset><button class="obtn primary" id="crProfielOp">'+T('cr.opslaan','Opslaan')+'</button></div>'
        : '<div class="h-mt40"><b>'+esc(o.niche||'')+'</b><div class="ds">'+esc(o.bio||'')+'</div></div>')+'</div>';
    // stats
    const tiles = [[kort(st.zelfOpgegevenVolgers||0), T('cr.zelfvolgers','zelf opgegeven volgers')],[st.platforms||0, T('cr.platforms','platforms')],[st.teProduceren||0, T('cr.productie','in productie')],[st.gepost||0, T('cr.gepostzelf','gepost: eigen opgave')],['€ '+(st.gemTarief||0), T('cr.gemtarief','gem. tarief')],[st.portfolio||0, T('cr.portfolio','portfolio')]];
    html += '<div class="card"><div class="s-1qcxkm">'+
      tiles.map(c => '<div class="s-nzmwiy"><div class="s-mfl5gt">'+c[0]+'</div><div class="s-1jq4whw">'+c[1]+'</div></div>').join('')+'</div><p class="ds">'+esc(st.bereikToelichting||'Geen gemeten bereik.')+'</p></div>';
    // platforms
    html += '<div class="card"><div class="tt-h">'+T('cr.platformzelf','Platforms & eigen opgaven')+'</div>'+
      (o.platforms||[]).map(p => '<div class="mitem"><div class="r1"><span class="nm">'+(PLAT_ICO[p.platform]||'')+' '+esc(p.handle||p.platform)+'</span><span class="pr">'+kort(p.volgers||0)+'</span></div>'+
        '<div class="ds">Zelf verklaard · '+esc(p.verklaardOp||'datum onbekend')+'</div>'+
        (canEdit?'<div class="s-18zj5ot"><input aria-label="Zelf opgegeven volgers" type="number" min="0" data-pfvin="'+p.id+'" value="'+(p.volgers||0)+'" class="s-b6g00f"><button class="obtn" data-pfvset="'+p.id+'">'+T('cr.volgersbewaar','Opgave bewaren')+'</button><button class="rr-del" data-pfdel="'+p.id+'">✕</button></div>':'')+'</div>').join('')+
      (canEdit ? '<div class="s-m6o005"><select id="crPfPlat" class="s-1h2i3jg">'+o.platformkeuze.map(p=>'<option value="'+p+'">'+(PLAT_ICO[p]||'')+' '+p+'</option>').join('')+'</select><input id="crPfHandle" placeholder="@handle" '+inp+'><input id="crPfVolg" type="number" min="0" placeholder="'+T('cr.volgers','volgers')+'" class="s-18q0949"><button class="obtn primary" id="crPfAdd">+</button></div>' : '')+'</div>';
    // tarieven
    html += '<div class="card"><div class="tt-h">'+T('cr.tarieven','Tarieven')+'</div>'+
      (o.tarieven||[]).map(t => '<div class="mitem"><div class="r1"><span class="nm">'+esc(t.soort)+'</span><span class="pr">€ '+(t.prijs||0)+(canEdit?' <button class="rr-del" data-trdel="'+t.id+'">✕</button>':'')+'</span></div></div>').join('')+
      (canEdit ? '<div class="s-m6o005"><select id="crTrSoort" class="s-1h2i3jg">'+(o.werksoortkeuze||[]).map(x=>'<option value="'+x.id+'">'+esc(x.naam)+'</option>').join('')+'</select><input id="crTrPrijs" type="number" min="0" placeholder="€" class="s-18q0949"><button class="obtn primary" id="crTrAdd">+</button></div>' : '')+'</div>';
    // content-kalender
    html += '<div class="card"><div class="tt-h">'+T('cr.kalender','Content-kalender')+'</div>'+
      (o.ideeen||[]).map(i => '<div class="mitem"><div class="r1"><span class="nm">'+esc(i.tekst)+'</span>'+(i.voor?'<span class="pr s-1pv2lmv">'+esc(i.voor)+'</span>':'')+'</div>'+
        '<div class="ds">'+(i.status==='gepost'?'Gepost volgens eigen verklaring; niet bevestigd door een platform':T('cr.status.'+i.status, i.status))+(i.script?' ·  '+T('cr.heeftscript','script klaar'):'')+'</div>'+
        (canEdit?'<div class="s-15zpg3n">'+
          (i.status!=='productie'?'<button class="obtn" data-ideest="'+i.id+'" data-st="productie">▶ '+T('cr.naarprod','In productie')+'</button>':'')+
          (i.status!=='gepost'?'<button class="obtn primary" data-ideest="'+i.id+'" data-st="gepost">'+T('cr.gepostverklaar','Verklaar als gepost')+'</button>':'')+
          (i.script?'<button class="obtn" data-ideescript="'+i.id+'">'+T('cr.bekijkscript','Script')+'</button>':'')+
          '<button class="rr-del" data-ideedel="'+i.id+'">✕</button></div>':'')+
        '<div class="crScript ds s-pcf0s6" data-scriptbox="'+i.id+'" hidden>'+esc(i.script||'')+'</div></div>').join('')+
      (canEdit ? '<div class="s-1l9czlq"><input id="crIdTekst" placeholder="'+T('cr.nieuwidee','Nieuw idee')+'" '+inp+'><input id="crIdVoor" type="date" '+inp+'><button class="obtn primary" id="crIdAdd">+</button></div>' : '')+'</div>';
    if (canEdit && o.groei) html += creatorGroeiHtml(o.groei);
    // AI content-helper
    if (canEdit){
      html += '<div class="card"><div class="tt-h">'+T('cr.ai','AI content-helper')+'</div>'+
        '<p class="sub h-mt30">'+T('cr.ai.voorstel','Ideeën en bewerkbare scripts, ook via lokale sjablonen. Geen gemeten of gegarandeerde groei. Publiceren gebeurt hier niet.')+'</p>'+
        '<div id="crAiOut" class="h-mt50"></div>'+
        '<div class="s-1stuony"><input id="crAiIn" placeholder="'+T('cr.ai.ph','Vraag of opdracht...')+'" '+inp+'><button class="obtn primary" id="crAiGo">'+T('cr.ai.go','Vraag')+'</button></div></div>';
    }
    el.innerHTML = html;
    // wiring
    const pOp = $('#crProfielOp'); if (pOp) pOp.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/profiel', { niche: $('#crNiche').value, bio: $('#crBio').value, vakken: [...el.querySelectorAll('[name="crVak"]:checked')].map(v=>v.value) })); toast(T('cr.profielok','Profiel opgeslagen.')); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-pfvset]').forEach(b => b.addEventListener('click', async () => { const i2 = el.querySelector('[data-pfvin="'+b.dataset.pfvset+'"]'); try { crToe(await API.call('/supplier/creator/platform', { id: b.dataset.pfvset, volgers: i2?Number(i2.value):0 })); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-pfdel]').forEach(b => b.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/platform', { weg: true, id: b.dataset.pfdel })); } catch(e){ toast(e.message); } }));
/* portfolio en trajecten van een creator */
    bindCreatorGroei(el);
    const pfAdd = $('#crPfAdd'); if (pfAdd) pfAdd.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/platform', { platform: $('#crPfPlat').value, handle: $('#crPfHandle').value, volgers: Number($('#crPfVolg').value)||0 })); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-trdel]').forEach(b => b.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/tarief', { weg: true, id: b.dataset.trdel })); } catch(e){ toast(e.message); } }));
    const trAdd = $('#crTrAdd'); if (trAdd) trAdd.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/tarief', { soort: $('#crTrSoort').value, prijs: Number($('#crTrPrijs').value)||0 })); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-ideest]').forEach(b => b.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/idee', { id: b.dataset.ideest, status: b.dataset.st })); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-ideedel]').forEach(b => b.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/idee', { weg: true, id: b.dataset.ideedel })); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-ideescript]').forEach(b => b.addEventListener('click', () => { const box = el.querySelector('[data-scriptbox="'+b.dataset.ideescript+'"]'); if (box) box.hidden = !box.hidden; }));
    const idAdd = $('#crIdAdd'); if (idAdd) idAdd.addEventListener('click', async () => { const tekst = $('#crIdTekst').value.trim(); if (!tekst) return; try { crToe(await API.call('/supplier/creator/idee', { tekst, voor: $('#crIdVoor').value })); } catch(e){ toast(e.message); } });
    const aiGo = $('#crAiGo'); if (aiGo){
      const doe = async () => { const opdracht = $('#crAiIn').value.trim(); if (!opdracht) return; const out = $('#crAiOut'); out.innerHTML = '<div class="ds">'+T('cr.aidenkt','Even denken...')+'</div>';
        try { const r = await API.call('/supplier/creator/ai', { opdracht }); out.innerHTML = '<div class="mitem"><div class="ds">'+esc(r.bron||'Voorstel')+'</div><div class="ds s-pcf0s6">'+esc(r.antwoord)+'</div></div>'; $('#crAiIn').value=''; if (r.overzicht){ cr = r.overzicht; } if (r.gedaan) renderCreator(); }
        catch(e){ out.innerHTML = '<div class="ds s-14n40hq">'+esc(e.message)+'</div>'; } };
      aiGo.addEventListener('click', doe);
      const aiIn = $('#crAiIn'); if (aiIn) aiIn.addEventListener('keydown', e => { if (e.key==='Enter') doe(); });
    }
  }

  function crLokaleTijd(iso){ const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16); }
  function creatorGroeiHtml(g){
    const veld = (naam, label, type, waarde, keuzes, optioneel) => '<label>'+esc(label)+
      (keuzes ? '<select class="rtg-veld" name="'+naam+'">'+keuzes.map(x=>'<option value="'+escAttr(x.id)+'"'+(x.id===waarde?' selected':'')+'>'+esc(x.naam)+'</option>').join('')+'</select>'
        : '<input class="rtg-veld" name="'+naam+'" type="'+type+'"'+(type==='number'?' step="any"':'')+(optioneel?'':' required')+' value="'+escAttr(waarde == null ? '' : waarde)+'">')+'</label>';
    const formulier = (soort, titel, inhoud) => '<form class="card" data-crform="'+soort+'"><h3>'+esc(titel)+'</h3>'+inhoud+'<button class="obtn primary" type="submit">Vastleggen</button><p class="ds" role="status" data-crmelding></p></form>';
    const verborgen = (naam, waarde) => '<input type="hidden" name="'+naam+'" value="'+escAttr(String(waarde))+'">';
    let h = '<section><h2>Eigen doel en proef</h2><p class="ds">'+esc(g.grens)+'</p><p class="ds">Privé voor de managers van dit account. Meetmethode: een vaste stand in de gekozen eenheid, niet de som van losse metingen. De eindstand hoort bij het exacte eindmoment van de proef. Een stopregel in woorden beoordeelt u zelf.</p><button class="obtn" id="crExport">Exporteer eigen dossier en historie</button>';
    if (!g.beschikbaar) return h+'<p class="ds">Duurzame opslag is niet aangesloten; schrijven is niet beschikbaar.</p></section>';
    h += g.doelen.map(d=>'<div class="mitem"><b>'+esc(d.titel)+'</b><p class="ds">Versie '+d.versie+' · '+esc(d.richting)+' '+d.streefwaarde+' '+esc(d.meeteenheid)+' · '+d.capaciteitUren+' uur beschikbaar</p><button class="obtn" data-crdoeledit="'+d.id+'">Nieuwe doelversie</button></div>').join('');
    const d = g.doelen.find(x=>x.id===crDoelEdit) || {};
    h += formulier('doel', d.id?'Doel bijstellen; eerdere versies blijven bewaard':'Een doel kiezen',
      (d.id?verborgen('id',d.id)+verborgen('verwachteVersie',d.versie)+veld('reden','Waarom bijstellen?','text',''):'')+
      veld('titel','Doel','text',d.titel)+veld('uitgangssituatie','Uitgangssituatie','text',d.uitgangssituatie)+
      veld('meeteenheid','Eenheid','',d.meeteenheid,g.meeteenheden.map(id=>({id,naam:id})))+
      veld('uitgangswaarde','Uitgangswaarde (mag onbekend blijven)','number',d.uitgangswaarde,null,true)+
      veld('uitgangsbronref','Bronverwijzing uitgangswaarde','text',d.uitgangsbronref,null,true)+
      veld('uitgangsdatum','Meetmoment uitgangswaarde','datetime-local',d.uitgangsdatum?crLokaleTijd(d.uitgangsdatum):'',null,true)+
      veld('richting','Vergelijking','',d.richting,[{id:'minstens',naam:T('cr.minimaal','Minstens')},{id:'hoogstens',naam:T('cr.maximaal','Hoogstens')}])+
      veld('streefwaarde','Streefwaarde','number',d.streefwaarde)+veld('capaciteitUren','Beschikbare uren voor de proef','number',d.capaciteitUren));
    if (d.id) h += '<button class="obtn" data-crdoeledit="">Nieuw doel in plaats van bijstellen</button>';
    if (g.doelen.length) h += formulier('proef','Een begrensde proef vastleggen',
      veld('doelId','Doel','',null,g.doelen.map(x=>({id:x.id,naam:x.titel+' · versie '+x.versie})))+
      veld('hypothese','Hypothese','text','')+veld('aanpak','Welke handeling probeert u?','text','')+
      veld('start','Begin','datetime-local',crLokaleTijd(Date.now()+60000))+
      veld('einde','Einde (maximaal 90 dagen)','datetime-local',crLokaleTijd(Date.now()+7*86400000))+
      veld('maxUren','Urenlimiet','number','')+veld('minimumWaarnemingen','Benodigd aantal standen, inclusief eindstand','number',1)+veld('stopregel','Wanneer stopt u eerder?','text',''));
    h += g.proeven.map(p=>'<div class="card"><h3>'+esc(p.hypothese)+'</h3><p class="ds">'+esc(p.start)+' tot '+esc(p.einde)+' · maximaal '+p.maxUren+' uur · doelversie '+p.doelVersie+'</p><p>'+esc(p.stopregel)+'</p>'+
      (p.gestoptOp?'<p>Gestopt: '+esc(p.stopreden)+'</p>':Date.parse(p.einde)>Date.now()?formulier('stop','Proef stoppen',verborgen('id',p.id)+verborgen('verwachteVersie',p.versie)+veld('reden','Stopreden','text','')):'')+
      '<button class="obtn" data-creval="'+p.id+'">Evaluatie vastleggen</button></div>').join('');
    if (g.proeven.length){
      const w = g.waarnemingen.find(x=>x.id===crWaarnemingEdit) || {}, p = g.proeven.find(x=>x.id===w.proefId) || g.proeven.at(-1);
      h += formulier('waarneming',w.id?'Waarneming corrigeren met behoud van historie':'Zelf verklaarde waarneming',
        (w.id?verborgen('id',w.id)+verborgen('verwachteVersie',w.versie)+veld('reden','Correctiereden','text',''):'')+
        veld('proefId','Proef','',p.id,g.proeven.map(x=>({id:x.id,naam:x.hypothese})))+
        veld('waarde','Stand in de gekozen eenheid','number',w.waarde)+veld('bestedeUren','Tot en met dit meetmoment bestede uren','number',w.bestedeUren)+
        veld('waargenomenOp','Meetmoment (eindstand: exact het einde)','datetime-local',crLokaleTijd(w.waargenomenOp || (Date.parse(p.einde)<Date.now()?p.einde:Date.now())))+
        veld('bronref','Eigen bronverwijzing; niet door RTG geverifieerd','text',w.bronref)+veld('toelichting','Toelichting','text',w.toelichting,null,true));
      h += g.waarnemingen.map(x=>'<p class="ds">'+esc(x.waargenomenOp)+' · '+x.waarde+' · '+esc(x.bronref)+' · zelf verklaard · versie '+x.versie+' <button class="obtn" data-crwaaredit="'+x.id+'">Corrigeren</button></p>').join('');
      if (w.id) h += '<button class="obtn" data-crwaaredit="">Nieuwe waarneming</button>';
    }
    h += g.evaluaties.slice(-10).reverse().map(e=>'<details class="card"><summary>'+esc(e.uitslag.replaceAll('_',' '))+' · '+esc(e.at)+'</summary><p>'+esc(e.grens)+'</p><p>'+esc(e.redenen.join(', '))+'</p><pre>'+esc(JSON.stringify({ bronnen:e.bronnen, laatsteWaarde:e.laatsteWaarde, verschil:e.verschil, meeteenheid:e.meeteenheid },null,2))+'</pre></details>').join('');
    return h+'</section>';
  }
/* de boerderij: bestellingen uit de Mall aannemen, klaarzetten, afronden of weigeren */
  async function laadBoerMall(){
    const el = $('#boerMall'); if (!el) return;
    let d;
    try { d = await API.call('/supplier/boerderij/bestellingen', {}); }
    catch(e){ return laadMislukt('#boerMall', 'empty', e, laadBoerMall); }
    const KNOP = { aanvaard:T('boer.m.aan','Aannemen'), klaar:T('boer.m.klaar','Staat klaar'), afrond:T('boer.m.af','Opgehaald'), weiger:T('boer.m.weiger','Weigeren') };
    const rij = b => '<div class="mitem" data-mallorder="'+escAttr(b.id)+'"><div class="r1"><span class="nm">'+b.aantal+'× '+esc(b.product)+'</span><span class="pr">'+esc(b.statusLabel)+'</span></div>'+
      '<div class="ds">'+esc(b.codenaam)+(b.totaalCenten!=null||b.prijs.totaal!=null ? ' · '+eur(b.totaalCenten!=null ? b.totaalCenten/100 : b.prijs.totaal) : '')+' · '+(b.terugbetaald?T('boer.m.terug','terugbetaald'):b.betaald?T('boer.m.betaald','betaald via RTG Pay'):T('boer.m.zelf','rekent bij u af'))+(b.note?' · '+esc(b.note):'')+(b.reden?' · '+esc(b.reden):'')+'</div>'+
      (b.acties.length?'<div class="s-15zpg3n">'+b.acties.map(a=>'<button class="obtn'+(a==='weiger'?'':' primary')+'" data-mallstap="'+a+'">'+KNOP[a]+'</button>').join('')+'</div>':'')+'</div>';
    el.innerHTML = '<p class="sub h-mt30">'+T('boer.m.sub2','De koper heeft vooraf betaald; het geld staat op uw RTG Pay. Weigert u, of reageert u niet binnen twee weken, dan krijgt de koper alles terug.')+'</p>'+
      (d.open.length ? d.open.map(rij).join('') : '<div class="ds h-mt50">'+T('boer.m.leeg','Geen open bestellingen.')+'</div>')+
      (d.klaar.length ? '<details><summary class="sub">'+T('boer.m.oud','Eerdere bestellingen')+'</summary>'+d.klaar.map(rij).join('')+'</details>' : '');
    el.querySelectorAll('[data-mallstap]').forEach(b => b.addEventListener('click', async () => {
      const actie = b.dataset.mallstap; let reden = '';
      if (actie === 'weiger'){ reden = (prompt(T('boer.m.waarom','Waarom kunt u niet leveren? De koper leest dit.')) || '').trim(); if (!reden) return; }
      b.disabled = true;
      try { await API.call('/supplier/boerderij/bestelling', { id: b.closest('[data-mallorder]').dataset.mallorder, actie, reden }); } catch(e){ toast(e.message); }
      laadBoerMall();
    }));
  }

/* Makersproeven bedienen en het eigen proefdossier downloaden. */
  function bindCreatorGroei(el){
    async function verzend(pad, body, knop){
      const sleutel = JSON.stringify([pad,body]);
      if (!crHerhalingen.has(sleutel)) crHerhalingen.set(sleutel,RTGIdem('creator'));
      knop.disabled = true;
      try { const r = await API.call('/supplier/creator/'+pad,{...body,idem:crHerhalingen.get(sleutel)}); crHerhalingen.delete(sleutel); crDoelEdit=null; crWaarnemingEdit=null; crToe(r); }
      catch(e){ const m=knop.closest('form')?.querySelector('[data-crmelding]'); if(m) m.textContent=e.message; else toast(e.message); }
      finally { knop.disabled=false; }
    }
    el.querySelectorAll('[data-crdoeledit]').forEach(b=>b.addEventListener('click',()=>{ crDoelEdit=b.dataset.crdoeledit; renderCreator(); }));
    el.querySelectorAll('[data-crwaaredit]').forEach(b=>b.addEventListener('click',()=>{ crWaarnemingEdit=b.dataset.crwaaredit; renderCreator(); }));
    el.querySelectorAll('[data-crform]').forEach(f=>f.addEventListener('submit',e=>{
      e.preventDefault(); const b=Object.fromEntries(new FormData(f)), soort=f.dataset.crform;
      for(const k of ['uitgangswaarde','streefwaarde','capaciteitUren','maxUren','minimumWaarnemingen','waarde','bestedeUren','verwachteVersie']) if(k in b) b[k]=b[k]===''?null:Number(b[k]);
      for(const k of ['uitgangsdatum','start','einde','waargenomenOp']) if(k in b) b[k]=b[k]?new Date(b[k]).toISOString():null;
      if(b.uitgangsbronref==='') b.uitgangsbronref=null;
      if(soort==='proef') b.doelVersie=cr.groei.doelen.find(d=>d.id===b.doelId).versie;
      if(soort==='stop') b.actie='stop';
      verzend(soort==='stop'?'proef':soort,b,f.querySelector('[type="submit"]'));
    }));
    el.querySelectorAll('[data-creval]').forEach(b=>b.addEventListener('click',()=>verzend('evaluatie',{proefId:b.dataset.creval},b)));
    const ex=el.querySelector('#crExport'); if(ex) ex.addEventListener('click',async()=>{
      try { const d=await API.call('/supplier/creator/export',{}), url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'})), a=document.createElement('a'); a.href=url; a.download='rtg-eigen-proefdossier.json'; a.click(); URL.revokeObjectURL(url); }
      catch(e){toast(e.message);}
    });
  }

  // ---- samenwerken: creators <-> leveranciers, met EGn knop ----
  let sw = null, swLijst = null;
  const kortN = n => n >= 1000 ? (Math.round(n/100)/10)+'K' : String(n);
  async function laadSamenwerking(){
    if (!API.live) return;
    try { sw = await API.call('/supplier/samenwerking/mijn', {}); } catch(e){ sw = null; return laadMislukt('#swWrap', 'empty', e, laadSamenwerking); }
    try { swLijst = { creators: (await API.call('/supplier/samenwerking/creators', {})).creators };
      if (sw && sw.isCreator) swLijst.leveranciers = (await API.call('/supplier/samenwerking/leveranciers', {})).leveranciers;
    } catch(e){ swLijst = {}; }
    renderSamenwerking();
  }
  function renderSamenwerking(){
    const el = $('#swWrap'); if (!el) return;
    if (!sw){ el.innerHTML = '<div class="empty">…</div>'; laadSamenwerking(); return; }
    const canEdit = actor().manager, mk = sw.isCreator;
    const st = 'style="background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.5rem 0.6rem;color:var(--txt);"';
    const kaartAnder = a => a.niche != null || a.bereik != null
      ? '<b>'+esc(a.name)+'</b>'+(a.niche?' · '+esc(a.niche):'')+(a.opgegevenVolgers?' · '+kortN(a.opgegevenVolgers)+' opgegeven volgers (geen uniek bereik)':'')
      : (a.icon||'')+' <b>'+esc(a.name)+'</b>'+(a.typeLabel?' · '+esc(a.typeLabel):'');
    const statusKl = { 'voorgesteld':'var(--gold)', 'geaccepteerd':'#7EE0A3', 'afgewezen':'#E0736A' };
    let html = '';
    // lopende samenwerkingen (in + uit)
    const inl = (sw.voorstellen&&sw.voorstellen.in)||[], uitl = (sw.voorstellen&&sw.voorstellen.uit)||[];
    html += '<div class="card"><div class="tt-h">'+T('sw.mijn','Mijn samenwerkingen')+'</div>'+
      (inl.length||uitl.length ? [].concat(inl,uitl).map(x => '<div class="mitem" style="border-left:3px solid '+(statusKl[x.status]||'var(--soft)')+';"><div class="r1"><span class="nm">'+kaartAnder(x.ander)+'</span><span class="pr" style="color:'+(statusKl[x.status]||'var(--soft)')+';">'+T('sw.st.'+x.status, x.status)+'</span></div>'+
        (x.bericht?'<div class="ds">'+esc(x.bericht)+(x.budget?' · € '+x.budget:'')+(x.soort?' · '+esc(x.soort):'')+'</div>':'')+
        (x.richting==='in'&&x.status==='voorgesteld'&&canEdit ? '<div class="s-fnxhcu"><button class="obtn primary" data-swja="'+x.id+'">'+T('sw.accept','Accepteren')+'</button><button class="obtn" data-swnee="'+x.id+'">'+T('sw.afwijs','Afwijzen')+'</button></div>' : '')+
        '</div>').join('')
        : '<div class="ds h-mt50">'+T('sw.geen','Nog geen samenwerkingen. Start er hieronder een.')+'</div>')+'</div>';
/* creator: leveranciers vinden en open oproepen */
    if (mk){
      html += '<div class="card"><h2 class="tt-h">'+T('sw.samenmaken','Samen produceren met een maker')+'</h2>' +
        ((swLijst && swLijst.creators) || []).map(c => '<div class="mitem"><b>' + esc(c.name) + '</b>' +
          (canEdit ? '<label>'+T('sw.voorstel','Voorstel')+'<input data-swpitch="' + esc(c.code) + '"></label><button class="obtn" data-swvoorstel="' + esc(c.code) + '">'+T('sw.voorstellen','Samenwerking voorstellen')+'</button>' : '') + '</div>').join('') +
        (!swLijst?.creators?.length ? '<p class="ds">'+T('sw.geenmakers','Er zijn nu geen andere makers beschikbaar om te benaderen.')+'</p>' : '') + '</div>';
      // CREATOR: leveranciers vinden + open oproepen
      html += '<div class="card"><div class="tt-h">'+T('sw.vind','Vind een leverancier om mee samen te werken')+'</div>'+
        ((swLijst&&swLijst.leveranciers)||[]).slice(0,40).map(l => '<div class="mitem"><div class="r1"><span class="nm">'+(window.RTGGlyf?RTGGlyf.svgHTML(l.icon,{klasse:'gl-inline'}):'')+' '+esc(l.name)+'</span><span class="pr s-9uxsi">'+esc(l.typeLabel||'')+'</span></div>'+
          (canEdit?'<div class="s-15zpg3n"><input placeholder="'+T('sw.pitch','Korte pitch...')+'" data-swpitch="'+l.code+'" '+st+' style="flex:1;min-width:8rem;"><button class="obtn primary" data-swvoorstel="'+l.code+'">'+T('sw.werksamen','Werk samen')+'</button></div>':'')+'</div>').join('')+'</div>';
      const oproepen = (sw.openOproepen||[]).filter(op => !op.ikReageerde);
      html += '<div class="card"><div class="tt-h">'+T('sw.oproepen','Open oproepen van leveranciers')+' ('+oproepen.length+')</div>'+
        (oproepen.length ? oproepen.map(op => '<div class="mitem"><div class="r1"><span class="nm">'+esc(op.titel)+'</span><span class="pr">'+(op.budget?'€ '+op.budget:'')+'</span></div>'+
          '<div class="ds">'+(op.van?esc(op.van.name)+' · ':'')+esc(op.omschrijving||'')+(op.soort?' · '+esc(op.soort):'')+'</div>'+
          (canEdit?'<div class="s-15zpg3n"><input placeholder="'+T('sw.reactie','Jouw reactie...')+'" data-swreactie="'+op.id+'" '+st+' style="flex:1;min-width:8rem;"><button class="obtn primary" data-swreageer="'+op.id+'">'+T('sw.reageer','Reageer')+'</button></div>':'')+'</div>').join('')
          : '<div class="ds h-mt50">'+T('sw.geenoproep','Nu geen open oproepen.')+'</div>')+'</div>';
    } else {
      // LEVERANCIER: creators oproepen + reacties + creators direct benaderen
      if (canEdit) html += '<div class="card"><div class="tt-h">'+T('sw.roepop','Roep content creators op')+'</div>'+
        '<div class="s-1o01ub"><input id="swOpTitel" placeholder="'+T('sw.optitel','Titel (bijv. Zomercampagne)')+'" '+st+'><input id="swOpOms" placeholder="'+T('sw.opoms','Wat zoek je?')+'" '+st+'><div class="s-1x93582"><select id="swOpSoort" '+st+'>'+['reel','post','video','campagne','review','story'].map(x=>'<option value="'+x+'">'+x+'</option>').join('')+'</select><input id="swOpBudget" type="number" min="0" placeholder="'+T('sw.budget','budget €')+'" class="s-1k7ky6g"><button class="obtn primary" id="swOpPlaats">'+T('sw.plaats','Plaats oproep')+'</button></div></div></div>';
      // mijn oproepen met reacties
      (sw.mijnOproepen||[]).forEach(op => {
        html += '<div class="card"><div class="tt-h">'+esc(op.titel)+' '+(op.open?'<span class="s-12l468r">'+T('sw.open','open')+'</span>':'<span class="s-1pkrthn">'+T('sw.dicht','gesloten')+'</span>')+'</div>'+
          '<div class="ds s-m3b83">'+esc(op.omschrijving||'')+(op.budget?' · € '+op.budget:'')+'</div>'+
          ((op.reacties||[]).length ? (op.reacties||[]).map(r => '<div class="mitem"><div class="r1"><span class="nm">'+esc(r.creator.name)+(r.creator.bereik?' · '+kortN(r.creator.bereik):'')+'</span>'+(r.status==='gekozen'?'<span class="pr s-yc9v9z">'+T('sw.gekozen','gekozen')+'</span>':'')+'</div>'+
            (r.bericht?'<div class="ds">'+esc(r.bericht)+'</div>':'')+
            (canEdit&&r.status!=='gekozen'&&op.open?'<div class="h-mt35"><button class="obtn primary" data-swkies="'+op.id+'" data-creator="'+r.creatorCode+'">'+T('sw.kiesdeze','Kies deze creator')+'</button></div>':'')+'</div>').join('')
            : '<div class="ds">'+T('sw.geenreacties','Nog geen reacties.')+'</div>')+
          (canEdit&&op.open?'<button class="obtn h-mt50" data-swsluit="'+op.id+'">'+T('sw.sluit','Oproep sluiten')+'</button>':'')+'</div>';
      });
      // creators direct benaderen
      html += '<div class="card"><div class="tt-h">'+T('sw.vindcreator','Benader een creator direct')+'</div>'+
        ((swLijst&&swLijst.creators)||[]).slice(0,40).map(c => '<div class="mitem"><div class="r1"><span class="nm">'+esc(c.name)+(c.niche?' · '+esc(c.niche):'')+'</span><span class="pr">'+kortN(c.opgegevenVolgers||0)+' '+T('sw.volgersopgave','opgegeven volgers, geen uniek bereik')+'</span></div>'+
          (canEdit?'<div class="s-15zpg3n"><input placeholder="'+T('sw.pitch','Korte pitch...')+'" data-swpitch="'+c.code+'" '+st+' style="flex:1;min-width:8rem;"><button class="obtn primary" data-swvoorstel="'+c.code+'">'+T('sw.werksamen','Werk samen')+'</button></div>':'')+'</div>').join('')+'</div>';
    }
    if (window.RTGSamenwerkingDossier) html += RTGSamenwerkingDossier.render(sw.dossiers || [], sw.uitnodigingen || [], canEdit, esc);
    el.innerHTML = html;
    if (window.RTGSamenwerkingDossier) RTGSamenwerkingDossier.bind(el, API, laadSamenwerking, toast);
    // wiring
    el.querySelectorAll('[data-swja]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/samenwerking/beslis', { id: b.dataset.swja, actie: 'accepteren' }); toast(T('sw.geaccept','Samenwerking geaccepteerd.')); laadSamenwerking(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-swnee]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/samenwerking/beslis', { id: b.dataset.swnee, actie: 'afwijzen' }); laadSamenwerking(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-swvoorstel]').forEach(b => b.addEventListener('click', async () => { const pi = el.querySelector('[data-swpitch="'+b.dataset.swvoorstel+'"]'); try { await API.call('/supplier/samenwerking/voorstel', { naarCode: b.dataset.swvoorstel, bericht: pi?pi.value:'' }); toast(T('sw.verstuurd','Voorstel verstuurd.')); laadSamenwerking(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-swreageer]').forEach(b => b.addEventListener('click', async () => { const ri = el.querySelector('[data-swreactie="'+b.dataset.swreageer+'"]'); try { await API.call('/supplier/samenwerking/reageer', { oproepId: b.dataset.swreageer, bericht: ri?ri.value:'' }); toast(T('sw.gereageerd','Reactie verstuurd.')); laadSamenwerking(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-swkies]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/samenwerking/kies', { oproepId: b.dataset.swkies, creatorCode: b.dataset.creator }); toast(T('sw.selectievoorstel','Voorstel klaar; de maker moet nog aanvaarden.')); laadSamenwerking(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-swsluit]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/samenwerking/oproep/sluit', { id: b.dataset.swsluit }); laadSamenwerking(); } catch(e){ toast(e.message); } }));
    const opP = $('#swOpPlaats'); if (opP) opP.addEventListener('click', async () => { const titel = $('#swOpTitel').value.trim(); if (!titel) return; try { await API.call('/supplier/samenwerking/oproep', { titel, omschrijving: $('#swOpOms').value, soort: $('#swOpSoort').value, budget: Number($('#swOpBudget').value)||0 }); toast(T('sw.oproepok','Oproep geplaatst; creators zien het.')); laadSamenwerking(); } catch(e){ toast(e.message); } });
  }

  // ---- facturen aan bedrijven: een kamer of bestelling op rekening van een ander bedrijf (kern/aankoop) ----
  /* De factuur zelf staat gewoon tussen de andere. Hier staat wat er nog bij hoort: het
     bedrijf zegt dat hij niet klopt, een creditnota, en het geld dat binnenkwam of terugging. */
  let factBedrijf = null, factOpRek = [];
  async function laadFactBedrijf(){
    if (!actor().manager) return;
    try { const r = await API.call('/supplier/aankoop/verkocht', {}); factBedrijf = r.verkocht; factOpRek = r.bedrijven || []; } catch(e){ factBedrijf = []; }
    const el = $('#factBedrijf'); if (el){ el.innerHTML = factBedrijfHtml(); factBedrijfWire(el); }
  }
  function factBedrijfHtml(){
    if (!factBedrijf) return '';
    return factOpRekHtml() + (!factBedrijf.length ? '' : '<div class="card"><div class="tt-h">'+T('fact.bedrijf','Op rekening van bedrijven')+'</div>'+factBedrijf.map((r, i) => {
      const f = r.factuur, s = f.stand || {}, b = f.bezwaar, knop = (doe, tekst) => ' <button class="obtn" data-fbdoe="'+doe+'" data-fbnr="'+i+'">'+tekst+'</button>';
      return '<div class="mitem"><div class="r1"><span class="nm">'+esc(f.nummer)+' · '+esc(r.bedrijf)+'</span><span class="pr">'+eur(r.centen/100)+'</span></div>'+
        '<div class="ds">'+esc(r.titel)+' · '+esc(r.wanneer)+factStand(f, 'uit')+f.creditnotas.map(n => ' · '+T('fact.bedrijf.cn','creditnota')+' '+esc(n.nummer)+' '+eur(n.centen/100)).join('')+'</div>'+
        (b ? '<div class="ds">'+(b.status === 'open' ? '<b>'+T('fact.bedrijf.vraag','Volgens het bedrijf klopt deze factuur niet:')+'</b> '+esc(b.reden||'') : T('fact.bedrijf.antw','Uw antwoord:')+' '+esc(b.antwoord||''))+'</div>' : '')+
        '<div class="h-mt35">'+(r.restCenten > 0 ? knop('credit', T('fact.bedrijf.credit','Crediteer')) : '')+
          (b && b.status === 'open' ? knop('antwoord', T('fact.bedrijf.klopt','De factuur klopt')) : '')+
          (s.wat === 'open' ? knop('ontvangst', T('fact.bedrijf.binnen','Geld ontvangen')) : '')+
          (s.wat === 'terug' ? knop('terugbetaling', T('fact.bedrijf.terug','Terugbetaald')) : '')+'</div></div>';
    }).join('')+'</div>');
  }
  /* U kiest per bedrijf of het op rekening mag kopen (kern/aankoop/oprekening.js). */
  function factOpRekHtml(){
    if (!factOpRek.length) return '';
    const S = { gevraagd: T('fact.oprek.vraagt','vraagt of het bij u op rekening mag kopen'), ja: T('fact.oprek.ja','mag op rekening kopen'), nee: T('fact.oprek.nee','mag niet op rekening kopen'),
      ingetrokken: T('fact.oprek.weg','mag niet meer op rekening kopen'), verlopen: T('fact.oprek.laat','vroeg het; de vraag is verlopen') };
    const knop = (r, ja, tekst) => '<button class="obtn" data-oprek="'+esc(r.org)+'" data-oprekja="'+(ja?1:0)+'">'+tekst+'</button> ';
    return '<div class="card" id="factOpRek"><div class="tt-h">'+T('fact.oprek.kop','Wie mag op rekening kopen')+'</div><div class="ds">'+
      T('fact.oprek.uitleg','U levert eerst en krijgt daarna betaald op factuur. U kiest dit per bedrijf en kunt het altijd intrekken; wat al besteld is, gaat door.')+'</div>'+
      factOpRek.map(r => '<div class="mitem"><div class="r1"><span class="nm">'+esc(r.naam)+'</span></div><div class="ds">'+(S[r.stand]||'')+'</div><div class="h-mt35">'+
        (r.stand !== 'ja' ? knop(r, true, T('fact.oprek.k.ja','Toestaan')) : '')+(r.stand === 'gevraagd' ? knop(r, false, T('fact.oprek.k.nee','Niet toestaan')) : '')+
        (r.stand === 'ja' ? knop(r, false, T('fact.oprek.k.weg','Trek in')) : '')+'</div></div>').join('')+'</div>';
  }
  function factBedrijfWire(el){
    el.querySelectorAll('[data-oprek]').forEach(k => k.addEventListener('click', async () => {
      k.disabled = true;
      try { await API.call('/supplier/aankoop/rekening', { org: k.dataset.oprek, ja: k.dataset.oprekja === '1' }); toast(T('fact.oprek.ok','Vastgelegd. Het bedrijf heeft bericht.')); await laadFactBedrijf(); }
      catch(e){ k.disabled = false; toast(e.message); }
    }));
    const vraag = zin => (window.prompt(zin) || '').trim();
    el.querySelectorAll('[data-fbdoe]').forEach(k => k.addEventListener('click', async () => {
      const r = factBedrijf[Number(k.dataset.fbnr)], doe = k.dataset.fbdoe, zelf = { soort: r.soort, id: r.id };
      let pad = 'afboeken', body = { ...zelf, wat: doe };
      if (doe === 'antwoord'){
        const antwoord = vraag(T('fact.bedrijf.waarom','Waarom klopt de factuur wel? Het bedrijf leest dit.')); if (!antwoord) return;
        pad = 'antwoord'; body = { ...zelf, antwoord };
      }
      if (doe === 'credit'){
        const euro = vraag(T('fact.bedrijf.hoeveel','Hoeveel euro crediteert u? Er kan nog')+' '+eur(r.restCenten/100)+'.'), centen = Math.round(Number(euro.replace(',', '.'))*100);
        if (!(centen > 0)) return;
        const reden = vraag(T('fact.bedrijf.reden','Waarom? Dit staat op de creditnota.')); if (!reden) return;
        pad = 'credit'; body = { ...zelf, centen, rest: r.restCenten, reden };
      }
      k.disabled = true;
      try { await API.call('/supplier/aankoop/'+pad, body); toast(T('fact.bedrijf.ok','Vastgelegd. Het bedrijf heeft bericht.')); await laadFacturen(); }
      catch(e){ k.disabled = false; toast(e.message); }
    }));
  }

  // ---- facturen: automatisch bij elke verkoop, plus de AI-factuurtool ----
  let fact = null, factAiAntwoord = '';   // het laatste AI-antwoord blijft staan over herbouw heen
  async function laadFacturen(){
    if (!API.live) return;
    try { fact = await API.call('/supplier/facturen/mijn', {}); } catch(e){ fact = { verkocht:[], gekocht:[], stats:{} }; }
    renderFacturen(); laadFactBedrijf();
  }
  /* De stand komt van de server (server/kern/facturatie/stand.js): lid, zaak en pdf zeggen
     hetzelfde. Is er direct afgerekend (pin, vooraf, via de notaris), dan staat die betaalwijze
     er en verder niets; een factuur van voor de betaalstand draagt niets, en dan staat er ook
     niets. `kant` 'in' is een factuur die deze zaak zelf kreeg. */
  function factStand(f, kant){
    const s = f.stand; if (!s || s.direct) return '';
    const met = (zin, bedrag) => zin.replace('{bedrag}', eur(bedrag)), tot = s.uiterlijk ? esc(s.uiterlijk) : '';
    if (s.wat === 'betaald') return ' · '+T('fact.betaald','betaald');
    if (s.wat === 'verrekend') return ' · '+T('fact.verrekend','verrekend met een creditnota');
    if (s.wat === 'terug') return ' · '+met(kant === 'in' ? T('fact.terug.u','u krijgt nog {bedrag} terug') : T('fact.terug.klant','de klant krijgt nog {bedrag} terug'), s.bedrag)+
      (tot?', '+T('fact.terug.tot','uiterlijk')+' '+tot:'');
    return ' · '+(s.deels ? met(T('fact.opendeel','nog {bedrag} open'), s.bedrag) : T('fact.open','open'))+
      (s.termijn ? ', '+met(T('fact.termijn','eerstvolgende termijn {bedrag} uiterlijk'), s.termijn)+' '+tot : tot ? ', '+T('fact.uiterlijk','te betalen uiterlijk')+' '+tot : '')+
      (s.voldaanGemeld ? ' · '+(kant === 'in' ? T('fact.gemeld.u','door u als voldaan gemeld op {dag}, de verkoper boekt hem nog af') : T('fact.gemeld.koper','de koper meldt voldaan op {dag}')).replace('{dag}', esc(s.voldaanGemeld)) : '');
  }
  /* Alleen de verkoper weet of het geld binnen is, dus alleen bij een verstuurde factuur staat
     een knop. Houdt Werk OS er een deelbetaling, afspraak of herinnering op bij, dan weigert
     de gewone afboeking, en staat dat er in plaats van een knop die niets doet. Meldde de koper
     dat hij heeft voldaan, dan kan de verkoper ook zeggen van niet: dan vervalt die melding. */
  function factBetaalKnop(f, kant){
    if (kant === 'in' || !actor().manager || !f.stand || f.stand.direct || f.stand.wat === 'verrekend') return '';
    const knop = (naar, tekst) => ' <button class="obtn" data-factbetaald="'+f.id+'" data-naar="'+naar+'">'+tekst+'</button>';
    const niet = () => knop('0', T('fact.tochniet','Toch niet betaald')), gemeld = f.stand.voldaanGemeld ? niet() : '';
    if (f.historie) return ' <span class="ds">'+T('fact.werkos','De betaling hiervan houdt u bij in Werk OS.')+'</span>'+gemeld;
    return f.stand.wat === 'betaald' ? niet() : knop('1', T('fact.isbetaald','Betaald'))+gemeld;
  }
  function factBetaalWire(el){
    el.querySelectorAll('[data-factbetaald]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      const id = b.dataset.factbetaald, naar = b.dataset.naar === '1';
      try { await API.call('/supplier/facturen/betaald', { id, betaald: naar }); factNet.add(id);
        toast(naar ? T('fact.klaar','De factuur staat op betaald.') : T('fact.isopen','De factuur staat open.')); await laadFacturen();
        // de lijst is opnieuw opgebouwd: wie met het toetsenbord werkt, staat weer op dezelfde factuur
        const nieuw = $('#factWrap') && $('#factWrap').querySelector('[data-factbetaald="'+id+'"]'); if (nieuw) nieuw.focus(); }
      catch(e){ b.disabled = false; toast(e.message); }
    }));
  }
  function factRij(f, kant){
    return '<div class="mitem"><div class="r1"><span class="nm">'+esc(f.nummer)+' · '+esc(kant==='in'?f.verkoper:f.koper)+'</span><span class="pr">'+geld(f.totaal)+'</span></div>'+
      '<div class="ds">'+esc(f.datum)+' · '+T('fact.soort.'+f.soort, f.soort)+' · '+T('fact.btw','btw')+' '+geld(f.btwBedrag)+(f.methode?' · '+esc(f.methode):'')+factStand(f, kant)+'</div>'+
      '<div class="h-mt35"><button class="obtn" data-factpdf="'+f.id+'" data-nr="'+escAttr(f.nummer)+'">PDF</button>'+factBetaalKnop(f, kant)+'</div></div>';
  }
  /* Elke kassabon is een factuur, dus een factuur op rekening zakt binnen een dag onder de bonnen. Wat nog aandacht
     vraagt (open, of geld terug) staat daarom altijd bovenaan, en wat hier net is afgeboekt blijft daar staan: een
     vergissing is dan meteen te herstellen. De rest volgt, nieuwste eerst. `factTonen` overleeft een herbouw. */
  const factTonen = { uit: 60, in: 60 }, factNet = new Set();
  function factLijst(rijen, kant, telling){
    const boven = f => factNet.has(f.id) || ['open','terug'].includes((f.stand || {}).wat);
    const alle = rijen.filter(boven).concat(rijen.filter(f => !boven(f))), rest = alle.length - factTonen[kant], ouder = telling - alle.length;
    return '<div data-factkant="'+kant+'">'+alle.slice(0, factTonen[kant]).map(f => factRij(f, kant)).join('')+'</div>'+
      (rest > 0 ? '<button class="obtn h-mt50" data-factmeer="'+kant+'">'+T('fact.meer','Toon meer')+' ('+rest+')</button>'
        : ouder > 0 ? '<div class="ds h-mt50">'+T('fact.ouder','Oudere facturen die hier niet staan: {n}.').replace('{n}', ouder)+'</div>' : '');
  }
  function factMeerWire(el){
    el.querySelectorAll('[data-factmeer]').forEach(b => b.addEventListener('click', () => {
      const kant = b.dataset.factmeer, eerste = factTonen[kant]; factTonen[kant] += 60; renderFacturen();
      // wie met het toetsenbord werkt, gaat verder bij de eerste die erbij kwam
      const rij = $('#factWrap').querySelectorAll('[data-factkant="'+kant+'"] [data-factpdf]')[eerste]; if (rij) rij.focus({ preventScroll: true });
    }));
  }
  function renderFacturen(){
    const el = $('#factWrap'); if (!el) return;
    if (!fact){ el.innerHTML = '<div class="empty">…</div>'; laadFacturen(); return; }
    const canEdit = actor().manager, st = fact.stats || {};
    // elk seintje van de server bouwt deze lijst opnieuw op: wie op een factuur staat, staat daar daarna weer
    const op = el.contains(document.activeElement) ? document.activeElement.dataset : {}, soort = ['factbetaald','factmeer','factpdf'].find(k => op[k]);
    const stondOp = soort ? '[data-'+soort+'="'+op[soort]+'"]' : null;
    let html = '';
    html += '<div class="card"><div class="s-1qcxkm">'+
      [[st.verkocht||0, T('fact.verkocht','verkoopfacturen')],[geld(st.omzet||0), T('fact.omzet','omzet')],[geld(st.btwAfdracht||0), T('fact.btwaf','btw')]]
      .map(c => '<div class="s-nzmwiy"><div class="s-1mdjzmx">'+c[0]+'</div><div class="s-1jq4whw">'+c[1]+'</div></div>').join('')+'</div></div>';
/* de AI-factuurtool */
    if (canEdit){
      html += '<div class="card"><div class="tt-h">'+T('fact.ai','AI-factuurtool')+'</div>'+
        '<p class="sub h-mt30">'+T('fact.ai.sub','Vraag iets, of maak een factuur in gewone taal: "maak een factuur voor [codenaam], 3 uur advies a 90 euro" (een prijs is inclusief btw).')+'</p>'+
        '<div id="factAiOut" class="h-mt50"></div>'+
        '<div class="s-1stuony"><input id="factAiIn" placeholder="'+T('fact.ai.ph','Vraag of opdracht...')+'" class="s-15cxk9r"><button class="obtn primary" id="factAiGo">'+T('fact.ai.go','Vraag')+'</button></div></div>';
    }
    html += '<div id="factBedrijf">'+factBedrijfHtml()+'</div>';
    html += '<div class="card"><div class="tt-h">'+T('fact.uit','Verstuurde facturen')+' ('+(st.verkocht||0)+')</div>'+
      ((fact.verkocht||[]).length ? factLijst(fact.verkocht, 'uit', st.verkocht) : '<div class="ds h-mt50">'+T('fact.geenuit','Nog geen facturen. Bij elke kassaverkoop komt hier automatisch een factuur.')+'</div>')+'</div>';
    if (canEdit) html += '<div class="card"><div class="tt-h">'+T('fact.zakelijk','Kopen op rekening van uw zaak')+'</div><p class="sub h-mt30">'+T('fact.zakelijk.sub','Akkoord geven, zien wat uw medewerkers bestelden en welke factuur erbij hoort.')+'</p><a class="obtn" href="/apps/zakelijk.html">'+T('fact.zakelijk.open','Open Zakelijk')+'</a></div>';
    if ((fact.gekocht||[]).length) html += '<div class="card"><div class="tt-h">'+T('fact.in','Ontvangen facturen')+' ('+st.gekocht+')</div>'+
      factLijst(fact.gekocht, 'in', st.gekocht)+'</div>';
    el.innerHTML = html;
    // het laatste AI-antwoord terugzetten, zodat een tussentijdse herbouw (bijv.
    // door de sync-SSE van de nieuwe factuur) het niet wegveegt
    const outHerstel = $('#factAiOut'); if (outHerstel && factAiAntwoord) outHerstel.innerHTML = factAiAntwoord;
    el.querySelectorAll('[data-factpdf]').forEach(b => b.addEventListener('click', () => dlBestand('/supplier/facturen/pdf', { id: b.dataset.factpdf }, (b.dataset.nr||'factuur')+'.pdf')));
    factBetaalWire(el); factMeerWire(el); factBedrijfWire(el);
    const weer = stondOp && el.querySelector(stondOp); if (weer) weer.focus({ preventScroll: true });
    const aiGo = $('#factAiGo'); if (aiGo){
      const doe = async () => { const opdracht = $('#factAiIn').value.trim(); if (!opdracht) return; factAiAntwoord = '<div class="ds">…</div>'; const out = $('#factAiOut'); out.innerHTML = factAiAntwoord;
        try { let r = await API.call('/supplier/facturen/ai', { opdracht });
          /* Een factuur maken gaat langs de marketingbalie: pas goedkeuren boekt (MARKETING.md par. 6.6a). */
          if (r.naarBalie) r = await API.call('/supplier/marketing/finance/factuur', { opdracht });
          factAiAntwoord = '<div class="mitem"'+(r.gedaan?' style="border-left:3px solid #7EE0A3;"':'')+'><div class="ds s-pcf0s6">'+esc(r.antwoord)+'</div></div>';
          if (r.overzicht){ fact = r.overzicht; }
          renderFacturen(); }
        catch(e){ factAiAntwoord = '<div class="ds s-14n40hq">'+esc(e.message)+'</div>'; const o2 = $('#factAiOut'); if (o2) o2.innerHTML = factAiAntwoord; } };
      aiGo.addEventListener('click', doe);
      const i2 = $('#factAiIn'); if (i2) i2.addEventListener('keydown', e => { if (e.key==='Enter') doe(); });
    }
  }

  // ---- De Salon: de zaak verkoopt (optioneel) op de gezinsmarktplaats ----
  let rtfmData = null, rtfmCats = [], rtfmStaatVar = 'gebruikt', rtfmBusy = false;
  async function laadRtfm(){
    if (rtfmBusy) return; rtfmBusy = true;
    try { rtfmData = await API.call('/supplier/markt/mijn', {}); if (rtfmData.categorieen) rtfmCats = rtfmData.categorieen; }
    catch(e){ rtfmData = { ads: [], postvak: [] }; }
    rtfmBusy = false; renderRtfMarkt();
  }
  function rtfmCatNaam(c){ return ({kleding:'Kleding',kids:'Kids & baby',wonen:'Wonen',elektronica:'Elektronica','vrije-tijd':'Vrije tijd',tuin:'Tuin',vervoer:'Vervoer',boeken:'Boeken',sport:'Sport',overig:'Overig'}[c])||c; }
  function renderRtfMarkt(){
    const el = $('#mktWrap'); if (!el) return;
    if (!rtfmData){ el.innerHTML = '<div class="empty">…</div>'; laadRtfm(); return; }
    const canEdit = actor().manager;
    let html = '';
    if (canEdit){
      html += '<div class="card"><div class="tt-h">'+T('mkt.plaats','Plaats een advertentie')+'</div>'+
        '<input id="mktTitel" placeholder="'+T('mkt.titel','Titel, bijv. Etalagepop tweedehands')+'" style="width:100%;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.6rem 0.7rem;color:var(--txt);margin-top:0.5rem;">'+
        '<div class="s-1s2zw02">'+
          '<select id="mktCat" style="flex:1;min-width:8rem;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.55rem 0.6rem;color:var(--txt);">'+rtfmCats.map(c=>'<option value="'+c+'">'+rtfmCatNaam(c)+'</option>').join('')+'</select>'+
          '<select id="mktStaat" style="flex:1;min-width:8rem;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.55rem 0.6rem;color:var(--txt);"><option value="gebruikt">Gebruikt</option><option value="zgan">Zo goed als nieuw</option><option value="nieuw">Nieuw</option></select>'+
          '<input id="mktPrijs" type="number" inputmode="numeric" placeholder="€" class="s-fy7ta8">'+
        '</div>'+
        '<textarea id="mktOms" placeholder="'+T('mkt.oms','Omschrijving')+'" style="width:100%;min-height:4rem;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.6rem 0.7rem;color:var(--txt);margin-top:0.4rem;"></textarea>'+
        '<div class="s-1s2zw02">'+
          '<input id="mktPlaats" placeholder="'+T('mkt.plaatsnaam','Plaats')+'" style="flex:1;min-width:6rem;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.55rem 0.6rem;color:var(--txt);">'+
          '<button class="obtn" id="mktAiOms">'+T('mkt.omshulp','Omschrijving opzetten')+'</button>'+
          '<button class="obtn" id="mktAiPrijs">'+T('mkt.prijshulp','Prijs indiceren')+'</button>'+
        '</div>'+
        '<div id="mktAiUit" class="sub" style="margin-top:0.35rem;color:var(--rtg-leesgoud,var(--gold));"></div>'+
        '<label class="s-dpwh9n"><input type="checkbox" id="mktAkkoord" class="h-mt20"><span>'+T('mkt.akkoord','Ik bied alleen toegestane waar aan en houd het netjes en respectvol.')+'</span></label>'+
        '<button class="obtn primary" id="mktPlaatsBtn" style="width:100%;">'+T('mkt.plaatsbtn','Zet in De Salon')+'</button>'+
        '<div id="mktMelding" class="sub h-mt40"></div></div>';
    }
    const ads = rtfmData.ads || [];
    html += '<div class="card"><div class="tt-h">'+T('mkt.mijn','Mijn advertenties')+' ('+ads.length+')</div>'+
      (ads.length ? ads.map(a =>
        '<div class="mitem s-t1pes8"><div><b>'+esc(a.titel)+'</b><div class="ds">'+(a.prijs>0?'€ '+a.prijs:'Gratis')+' · '+a.status+(a.meldingen?' · '+a.meldingen+' melding(en)':'')+'</div></div>'+
        '<div class="s-1x92i8j">'+(canEdit?(a.status!=='verkocht'?'<button class="obtn" data-mktverk="'+a.id+'">'+T('mkt.verkocht','Verkocht')+'</button>':'<button class="obtn" data-mktheropen="'+a.id+'">'+T('mkt.heropen','Te koop')+'</button>')+'<button class="obtn warn" data-mktdel="'+a.id+'">'+T('mkt.del','Verwijder')+'</button>':'')+'</div></div>'
      ).join('') : '<div class="ds h-mt50">'+T('mkt.geen','Nog niets geplaatst. Zet uw eerste advertentie hierboven.')+'</div>')+'</div>';
    const pv = rtfmData.postvak || [];
    if (pv.length) html += '<div class="card"><div class="tt-h">'+T('mkt.berichten','Berichten')+' ('+pv.length+')</div>'+
      pv.map(c => '<div class="mitem"><b>'+esc(c.adTitel)+'</b><div class="ds">'+esc(c.metNaam)+': '+esc(c.laatste)+'</div></div>').join('')+'</div>';
    el.innerHTML = html;
    const uit = $('#mktAiUit');
    const aiOms = $('#mktAiOms'); if (aiOms) aiOms.addEventListener('click', async () => {
      const titel = $('#mktTitel').value.trim(); if (!titel){ uit.textContent = T('mkt.eerst','Vul eerst een titel in.'); return; }
      try { const r = await API.call('/supplier/markt/ai', { soort:'beschrijving', titel, beschrijving:$('#mktOms').value.trim(), categorie:$('#mktCat').value, staat:$('#mktStaat').value }); if (r.tekst) $('#mktOms').value = r.tekst; uit.textContent = r.ai === false ? 'Vaste invulhulp · bron: '+(r.bron||'ingevoerde velden')+'. Controleer de omschrijving zelf.' : ''; } catch(e){}
    });
    const aiPr = $('#mktAiPrijs'); if (aiPr) aiPr.addEventListener('click', async () => {
      try { const r = await API.call('/supplier/markt/ai', { soort:'prijs', titel:$('#mktTitel').value.trim(), categorie:$('#mktCat').value, staat:$('#mktStaat').value }); if (r.prijs && !$('#mktPrijs').value) $('#mktPrijs').value = r.prijs.midden; uit.textContent = (r.ai === false ? 'Lokale prijsregel · bron: '+(r.bron||'richtprijsregels')+'. ' : '')+(r.tekst||''); } catch(e){}
    });
/* iets op de marktplaats plaatsen */
    const plaatsBtn = $('#mktPlaatsBtn'); if (plaatsBtn) plaatsBtn.addEventListener('click', async () => {
      const m = $('#mktMelding');
      try {
        const r = await API.call('/supplier/markt/plaats', { akkoord:$('#mktAkkoord').checked, titel:$('#mktTitel').value.trim(), beschrijving:$('#mktOms').value.trim(), categorie:$('#mktCat').value, staat:$('#mktStaat').value, prijs:Number($('#mktPrijs').value)||0, plaats:$('#mktPlaats').value.trim(), levering:['ophalen'] });
        m.style.color = '#7EE0A3'; m.textContent = r.waarschuwing ? T('mkt.let','Geplaatst. Let op: ')+r.waarschuwing : T('mkt.gedaan','Geplaatst in De Salon.');
        rtfmData = null; laadRtfm();
      } catch(e){ m.style.color = '#E0736A'; m.textContent = e.message; }
    });
    el.querySelectorAll('[data-mktverk]').forEach(b => b.addEventListener('click', async () => { await API.call('/supplier/markt/status', { id:b.dataset.mktverk, status:'verkocht' }).catch(()=>{}); rtfmData=null; laadRtfm(); }));
    el.querySelectorAll('[data-mktheropen]').forEach(b => b.addEventListener('click', async () => { await API.call('/supplier/markt/status', { id:b.dataset.mktheropen, status:'te-koop' }).catch(()=>{}); rtfmData=null; laadRtfm(); }));
    el.querySelectorAll('[data-mktdel]').forEach(b => b.addEventListener('click', async () => { if(!confirm(T('mkt.delc','Deze advertentie verwijderen?')))return; await API.call('/supplier/markt/verwijder', { id:b.dataset.mktdel }).catch(()=>{}); rtfmData=null; laadRtfm(); }));
  }

  // ---- retail / mode: de slimme merk-backoffice ----
  let retailData = null;         // volledige retail-toestand van de server
  let retailSec = 'overzicht';   // overzicht | catalogus | voorraad | clienteling
  let retailKlant = null;        // geopend klantdossier (clienteling)
  let retailArtBewerk = null;    // id van het artikel dat bewerkt wordt (of 'nieuw')
  const RSEC = [['overzicht','','Overzicht'],['catalogus','','Collecties'],['voorraad','','Voorraad'],['clienteling','','Klanten']];
  async function laadRetail(){
    if (!has('retail') || !API.live) return;
    try { retailData = (await API.call('/supplier/retail', {})).retail; } catch(e){ retailData = { collecties:[], artikelen:[], apart:[], paskamer:[], styling:[], klanten:[], stats:{}, maten:[], seizoenen:[] }; }
    renderRetail();
  }
  function rSelStyle(){ return 'style="width:100%;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.7rem 0.8rem;font-size:0.85rem;color:var(--txt);outline:none;"'; }
  function retailSubnav(){
    return '<div class="st-chips s-1jr4fe9">'+
      RSEC.map(s => { const on = retailSec===s[0]; return '<button data-rsec="'+s[0]+'" class="' + (on ? 's-52gokr' : 's-1ksq6wm') + '">'+s[1]+' '+T('rt.sec.'+s[0], s[2])+'</button>'; }).join('')+'</div>';
  }
  function collNaam(cid){ const c = (retailData.collecties||[]).find(x => x.id===cid); return c ? (c.seizoen+' '+c.jaar+' · '+c.naam) : T('rt.los','Losse artikelen'); }
  function renderRetail(){
    const el = $('#retailWrap'); if (!el) return;
    if (!has('retail')){ el.innerHTML = ''; return; }
    if (!retailData){ el.innerHTML = '<div class="empty">…</div>'; laadRetail(); return; }
    const canEdit = actor().manager;
    let html = retailSubnav();
    if (retailSec === 'overzicht') html += retailOverzicht(canEdit);
    else if (retailSec === 'catalogus') html += retailCatalogusView(canEdit);
    else if (retailSec === 'voorraad') html += retailVoorraadView();
    else if (retailSec === 'clienteling') html += retailClienteling(canEdit);
    el.innerHTML = html;
    el.querySelectorAll('[data-rsec]').forEach(b => b.addEventListener('click', () => { retailSec = b.dataset.rsec; retailKlant = null; retailArtBewerk = null; renderRetail(); }));
    retailBindActions(el, canEdit);
  }
  function retailOverzicht(canEdit){
    const st = retailData.stats || {};
    const kpi = (v,l) => '<div class="s-eogdoi"><div class="s-plkwk7">'+v+'</div><div class="tt-h h-mt15">'+l+'</div></div>';
    let html = '<div class="card"><div class="tt-h">'+T('rt.vandaag','Vandaag')+'</div>'+
      '<div class="s-yie925">'+
      kpi(geld(st.omzetVandaag||0), T('rt.omzet','omzet'))+kpi(st.bonnenVandaag||0, T('rt.bonnen','bonnen'))+kpi(st.klanten||0, T('rt.klanten','klanten'))+
      kpi(st.artikelen||0, T('rt.artikelen','artikelen'))+kpi(st.voorraadTotaal||0, T('rt.voorraad','stuks voorraad'))+kpi((retailData.paskamer||[]).length+(retailData.apart||[]).length, T('rt.vloer','op de vloer'))+
      '</div></div>';
    // bestsellers
    const bs = st.bestsellers || [];
    html += '<div class="card"><div class="tt-h">'+T('rt.bestsellers','Bestsellers')+'</div>'+
      (bs.length ? '<div class="h-mt50">'+bs.map((b,i) => '<div class="mitem"><div class="r1"><span class="nm">'+(i+1)+'. '+esc(b.naam)+'</span><span class="pr">'+b.aantal+'×</span></div></div>').join('') + '</div>'
        : '<div class="empty">'+T('rt.geenverkoop','Nog geen verkopen vandaag.')+'</div>')+'</div>';
    // sell-through per collectie (balkjes)
    const sthr = st.sellThrough || [];
    if (sthr.length) html += '<div class="card"><div class="tt-h">'+T('rt.sellthrough','Sell-through per collectie')+'</div>'+
      '<div class="s-1ydzaen">'+sthr.map(c =>
        '<div><div class="s-99omnx"><span>'+esc(c.collectie)+'</span><span class="s-12itpbj">'+c.pct+'%</span></div>'+
        '<div class="s-1cq8pe0"><div style="height:100%;width:'+c.pct+'%;background:var(--gold);"></div></div>'+
        '<div class="tt-h h-mt20">'+c.verkocht+' '+T('rt.verkocht','verkocht')+' · '+c.voorraad+' '+T('rt.opvoorraad','op voorraad')+'</div></div>').join('')+'</div></div>';
    // lage voorraad / bijbestellen
    const laag = st.laag || [];
    html += '<div class="card"><div class="tt-h">'+T('rt.bijbestel','Bijbestellen (lage voorraad)')+'</div>'+
      (laag.length ? '<div class="h-mt50">'+laag.map(v => '<div class="mitem"><div class="r1"><span class="nm">'+esc(v.artikel)+'</span><span class="pr ' + (v.voorraad<=0 ? 's-popvjv' : 's-1qeblr2') + '">'+v.voorraad+'</span></div><div class="ds">'+esc(v.kleur)+' · '+T('rt.maat','maat')+' '+esc(v.maat)+' · '+esc(v.vsku)+'</div></div>').join('')+'</div>'
        : '<div class="empty">'+T('rt.voorraadok','Alle maten ruim op voorraad.')+'</div>')+'</div>';
    // open paskamerverzoeken (ook af te handelen vanuit de backoffice)
    const pk = retailData.paskamer || [];
    if (pk.length) html += '<div class="card"><div class="tt-h">'+T('rt.paskamer','Paskamerverzoeken')+'</div>'+
      '<div class="h-mt50">'+pk.map(v => '<div class="mitem"><div class="r1"><span class="nm">'+esc(v.artikelNaam)+'</span><span class="pr">'+esc(v.maat)+'</span></div>'+
        '<div class="ds">'+esc(v.codenaam||'Gast')+' · '+esc(v.kleur)+(v.paskamer?' · '+esc(v.paskamer):'')+'</div>'+
        '<div class="h-mt40"><button class="obtn primary" data-rpkbreng="'+v.id+'">'+T('rt.breng','Breng gebracht')+'</button></div></div>').join('')+'</div></div>';
    // artikelen met een aangekondigde drop (release)
    if (canEdit){
      const drops = (retailData.artikelen||[]).filter(a => a.drop && !a.drop.gereleased);
      if (drops.length) html += '<div class="card"><div class="tt-h">'+T('rt.drops','Aangekondigde drops')+'</div>'+
        '<div class="h-mt50">'+drops.map(a => '<div class="mitem"><div class="r1"><span class="nm">'+esc(a.naam)+'</span><span class="pr">'+esc(a.drop.datum)+' '+esc(a.drop.tijd)+'</span></div>'+
          '<div class="h-mt40"><button class="obtn primary" data-rrelease="'+a.id+'">'+T('rt.release','Nu vrijgeven')+'</button></div></div>').join('')+'</div></div>';
    }
    return html;
  }
  function retailCatalogusView(canEdit){
    let html = '';
    // collecties
/* de collecties van een retailzaak */
    const cols = retailData.collecties || [];
    html += '<div class="card"><div class="tt-h">'+T('rt.collecties','Collecties')+'</div>'+
      (cols.length ? '<div class="h-mt50">'+cols.map(c => '<div class="mitem"><div class="r1"><span class="nm">'+esc(c.naam)+'</span><span class="pr">'+esc(c.seizoen)+' '+c.jaar+'</span></div>'+
        (canEdit?'<div class="h-mt40"><button class="obtn warn" data-rcoldel="'+c.id+'">'+T('rt.verwijder','Verwijder')+'</button></div>':'')+'</div>').join('')+'</div>'
        : '<div class="empty">'+T('rt.geencoll','Nog geen collecties.')+'</div>')+
      (canEdit ? '<div class="s-1d1ef2i">'+
        '<div class="field s-40wpk4"><label>'+T('rt.f.collnaam','Naam')+'</label><input id="rColNaam" placeholder="'+T('rt.f.collnaamph','Bijv. Riviera')+'"></div>'+
        '<div class="field s-40wpk4"><label>'+T('rt.f.seizoen','Seizoen')+'</label><select id="rColSeiz" '+rSelStyle()+'>'+(retailData.seizoenen||['SS','AW']).map(s=>'<option>'+s+'</option>').join('')+'</select></div>'+
        '<div class="field s-3pv9f0"><label>'+T('rt.f.jaar','Jaar')+'</label><input id="rColJaar" type="number" value="'+(new Date().getFullYear())+'"></div>'+
        '<button class="obtn primary" id="rColAdd">'+T('rt.f.voeg','Voeg toe')+'</button></div>' : '')+'</div>';
    // artikelen
    const arts = retailData.artikelen || [];
    html += '<div class="card"><div class="tt-h">'+T('rt.artikelen2','Artikelen')+' ('+arts.length+')</div>'+
      (arts.length ? '<div class="s-1ydynf4">'+arts.map(a => {
        const drop = a.drop && !a.drop.gereleased ? '<span class="pill s-1cf4tbn">'+T('rt.drop','drop')+' '+esc(a.drop.datum)+'</span>' : '';
        return '<div class="mitem"><div class="s-1x9526n">'+
          (a.foto ? '<img src="'+esc(a.foto)+'" alt="'+esc(a.naam)+'" class="s-2ouq6i">' : '<div class="s-1le4fr6"></div>')+
          '<div class="s-1ujuoye"><div class="r1"><span class="nm">'+esc(a.naam)+drop+'</span><span class="pr">'+geld(a.price)+'</span></div>'+
          '<div class="ds">'+esc(collNaam(a.collectieId))+' · '+esc(a.categorie||'')+'</div>'+
          '<div class="ds">'+esc((a.varianten||[]).map(v=>v.kleur).filter((x,i,z)=>z.indexOf(x)===i).join(', '))+' · '+T('rt.totvoorraad','voorraad')+' '+(a.voorraad||0)+'</div>'+
          (canEdit?'<div class="s-fnxhcu"><button class="obtn" data-rartedit="'+a.id+'">'+T('rt.bewerk','Bewerk')+'</button><button class="obtn warn" data-rartdel="'+a.id+'">'+T('rt.verwijder','Verwijder')+'</button></div>':'')+
          '</div></div></div>';
      }).join('')+'</div>' : '<div class="empty">'+T('rt.geenart','Nog geen artikelen.')+'</div>')+
      (canEdit ? '<div class="h-mt80"><button class="obtn primary" id="rArtNieuw">'+T('rt.nieuwart','+ Nieuw artikel')+'</button></div>' : '')+'</div>';
    // artikel-formulier
    if (canEdit && retailArtBewerk) html += retailArtikelForm();
    return html;
  }
  function retailArtikelForm(){
    const a = retailArtBewerk === 'nieuw' ? null : (retailData.artikelen||[]).find(x => x.id === retailArtBewerk);
    const maten = retailData.maten || ['XS','S','M','L','XL','XXL'];
    const gekozenM = a ? [...new Set((a.varianten||[]).map(v=>v.maat))] : ['S','M','L'];
    const kleuren = a ? [...new Set((a.varianten||[]).map(v=>v.kleur))].join(', ') : '';
    return '<div class="card" id="rArtForm"><div class="tt-h">'+(a?T('rt.bewerkart','Artikel bewerken'):T('rt.nieuwart2','Nieuw artikel'))+'</div>'+
      '<div class="field"><label>'+T('rt.f.naam','Naam')+'</label><input id="rArtNaam" value="'+esc(a?a.naam:'')+'" placeholder="'+T('rt.f.naamph','Bijv. Zijden slipdress')+'"></div>'+
      '<div class="s-imadgu">'+
        '<div class="field"><label>'+T('rt.f.sku','SKU')+'</label><input id="rArtSku" value="'+esc(a?a.sku:'')+'" placeholder="'+T('rt.optioneel','optioneel')+'"></div>'+
        '<div class="field"><label>'+T('rt.f.cat','Categorie')+'</label><input id="rArtCat" value="'+esc(a?a.categorie:'')+'" placeholder="'+T('rt.f.catph','Bijv. Jurken')+'"></div>'+
      '</div>'+
      '<div class="s-imadgu">'+
        '<div class="field"><label>'+T('rt.f.materiaal','Materiaal')+'</label><input id="rArtMat" value="'+esc(a?a.materiaal:'')+'" placeholder="'+T('rt.f.materiaalph','Bijv. 100% zijde')+'"></div>'+
        '<div class="field"><label>'+T('rt.f.prijs','Publieke prijs (€)')+'</label><input id="rArtPrijs" type="number" step="0.01" value="'+(a?a.publiekePrijs:'')+'"></div>'+
      '</div>'+
      '<div class="field"><label>'+T('rt.f.coll','Collectie')+'</label><select id="rArtColl" '+rSelStyle()+'>'+(retailData.collecties||[]).map(c=>'<option value="'+c.id+'"'+(a&&a.collectieId===c.id?' selected':'')+'>'+esc(c.seizoen+' '+c.jaar+' · '+c.naam)+'</option>').join('')+'</select></div>'+
      '<div class="field"><label>'+T('rt.f.oms','Omschrijving')+'</label><textarea id="rArtOms" rows="2">'+esc(a?a.omschrijving:'')+'</textarea></div>'+
      '<div class="field"><label>'+T('rt.f.kleuren','Kleuren (komma’s)')+'</label><input id="rArtKleuren" value="'+esc(kleuren)+'" placeholder="'+T('rt.f.kleurenph','Bijv. Zwart, Ivoor, Camel')+'"></div>'+
      '<div class="field"><label>'+T('rt.f.maten','Maten')+'</label><div id="rArtMaten" class="s-c1fzjn">'+
        maten.map(m => '<button type="button" class="obtn rmaat'+(gekozenM.includes(m)?' primary':'')+'" data-rmaat="'+m+'">'+m+'</button>').join('')+'</div></div>'+
      '<div class="s-imadgu">'+
        '<div class="field"><label>'+T('rt.f.startvoorraad','Startvoorraad p. maat')+'</label><input id="rArtVoorraad" type="number" value="'+(a?'':'8')+'" placeholder="'+T('rt.optioneel','optioneel')+'"></div>'+
        '<div class="field"><label>'+T('rt.f.drop','Drop-datum')+'</label><input id="rArtDrop" type="date" value="'+esc(a&&a.drop?a.drop.datum:'')+'"></div>'+
      '</div>'+
      '<div class="field"><label>'+T('rt.f.foto','Foto')+'</label><label class="obtn" style="cursor:pointer;">'+T('rt.f.kiesfoto','Kies foto')+'<input type="file" id="rArtFoto" accept="image/*" style="display:none;"></label> <span id="rArtFotoNaam" class="s-1vi7o4u">'+(a&&a.foto?T('rt.fotoaanwezig','foto aanwezig'):'')+'</span></div>'+
      '<div class="s-jt21gw"><button class="obtn primary" id="rArtBewaar">'+T('rt.bewaar','Bewaar artikel')+'</button><button class="obtn" id="rArtAnnuleer">'+T('rt.annuleer','Annuleer')+'</button></div></div>';
  }
  function retailVoorraadView(){
    let html = '<div class="card"><div class="tt-h">'+T('rt.zoekvoorraad','Voorraad opzoeken')+'</div>'+
      '<div class="s-1stuony"><input id="rZoek" placeholder="'+T('rt.zoekph','Naam, kleur of maat…')+'" style="flex:1;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.7rem 0.8rem;font-size:0.9rem;color:var(--txt);outline:none;"><button class="obtn primary" id="rZoekBtn">'+T('rt.zoek','Zoek')+'</button></div>'+
      '<div class="h-mt60" id="rZoekUit"></div></div>';
    // alle varianten met snelle bijstelknoppen
    html += '<div class="card"><div class="tt-h">'+T('rt.allevoorraad','Alle voorraad')+'</div><div class="h-mt50">'+
      (retailData.artikelen||[]).map(a => '<div class="s-j0vkha"><div class="s-o5lt0p">'+esc(a.naam)+'</div>'+
        (a.varianten||[]).map(v => retailVariantRij(v)).join('')+'</div>').join('') + '</div></div>';
    return html;
  }
  function retailVariantRij(v){
    return '<div class="mitem s-hal0qp"><div class="s-1ujuoye"><div class="nm">'+esc(v.kleur)+' · '+esc(v.maat)+'</div><div class="ds">'+esc(v.vsku)+'</div></div>'+
      '<button class="obtn" data-rvmin="'+esc(v.vsku)+'">−</button>'+
      '<span class="' + (v.voorraad<=3 ? 's-1f5sowa' : 's-fkbod') + '">'+v.voorraad+'</span>'+
      '<button class="obtn" data-rvplus="'+esc(v.vsku)+'">+</button></div>';
  }
  function retailClienteling(canEdit){
    if (retailKlant) return retailKlantDossier(canEdit);
    const kl = retailData.klanten || [];
/* clienteling: het klantdossier van een retailzaak */
    let html = '<div class="card"><div class="tt-h">'+T('rt.klantdossier','Clienteling')+' ('+kl.length+')</div>'+
      '<p class="ds s-1pdzuuw">'+T('rt.clienteltip','Het geheime wapen van elk modehuis: maten, verlanglijst, aankoophistorie en stylist-notities per klant.')+'</p>'+
      (kl.length ? '<div class="s-1ydy0fl">'+kl.map(k => '<button class="mitem s-lrcplb" data-rklant="'+esc(k.key)+'"><div class="r1"><span class="nm">'+esc(k.codenaam||k.key)+'</span><span class="pr">'+geld(k.besteedTotaal)+'</span></div><div class="ds">'+k.aankopen+' '+T('rt.aankopen','aankopen')+' · '+(k.wishlist?k.wishlist.length:0)+' '+T('rt.opverlang','op verlanglijst')+'</div></button>').join('')+'</div>'
        : '<div class="empty">'+T('rt.geenklant','Nog geen klantdossiers. Ze ontstaan zodra u een klant erbij pakt op de vloer (PDA) of een verkoop op naam boekt.')+'</div>')+'</div>';
    return html;
  }
  function retailKlantDossier(canEdit){
    const k = retailKlant;
    const maten = retailData.maten || [];
    let html = '<div class="s-m3b83"><button class="obtn" id="rKlantTerug">← '+T('rt.terug','Terug')+'</button></div>';
    html += '<div class="card"><div class="r1"><span class="nm s-gidsbo">'+esc(k.codenaam||k.key)+'</span><span class="pr">'+geld(k.besteedTotaal)+'</span></div>'+
      '<div class="ds">'+k.aankopen+' '+T('rt.aankopen','aankopen')+(k.sinds?' · '+T('rt.klantsinds','klant sinds')+' '+esc(String(k.sinds).slice(0,10)):'')+'</div></div>';
    // maten + voorkeuren
    html += '<div class="card"><div class="tt-h">'+T('rt.maten2','Maten & voorkeuren')+'</div>'+
      '<div class="s-1w7svcu">'+
      ['Boven','Onder','Schoen','Jurk','Confectie'].map(cat => '<div class="field s-40wpk4"><label>'+T('rt.mt.'+cat.toLowerCase(),cat)+'</label><input class="rMaatIn s-lax0rf" data-rmaatcat="'+cat+'" value="'+esc((k.maten&&k.maten[cat])||'')+'"></div>').join('')+'</div>'+
      '<div class="field"><label>'+T('rt.voorkeuren','Voorkeuren')+'</label><textarea id="rVoorkeuren" rows="2">'+esc(k.voorkeuren||'')+'</textarea></div>'+
      '<button class="obtn primary" id="rMatenBewaar">'+T('rt.bewaarmaten','Bewaar maten')+'</button></div>';
    // verlanglijst
    html += '<div class="card"><div class="tt-h">'+T('rt.verlanglijst','Verlanglijst')+'</div>'+
      ((k.wishlist&&k.wishlist.length) ? '<div class="s-1ydy0fl">'+k.wishlist.map(w => '<div class="mitem"><div class="r1"><span class="nm">'+esc(w.naam)+'</span><span class="pr">'+geld(w.price)+'</span></div></div>').join('')+'</div>'
        : '<div class="empty">'+T('rt.geenverlang','Nog niets op de verlanglijst.')+'</div>')+'</div>';
    // historie
    html += '<div class="card"><div class="tt-h">'+T('rt.historie','Aankoophistorie')+'</div>'+
      ((k.historie&&k.historie.length) ? '<div class="h-mt50">'+k.historie.slice().reverse().map(h => '<div class="mitem"><div class="r1"><span class="nm">'+esc(h.naam)+'</span><span class="pr">'+geld(h.bedrag)+'</span></div><div class="ds">'+esc(String(h.at).slice(0,10))+'</div></div>').join('')+'</div>'
        : '<div class="empty">'+T('rt.geenhist','Nog geen aankopen.')+'</div>')+'</div>';
    // notities
    html += '<div class="card"><div class="tt-h">'+T('rt.notities','Stylist-notities')+'</div>'+
      ((k.notities&&k.notities.length) ? '<div class="h-mt50">'+k.notities.slice().reverse().map(n => '<div class="mitem"><div class="ds s-1btm41d">'+esc(n.tekst)+'</div><div class="ds">'+esc(n.door||'Team')+' · '+esc(String(n.at).slice(0,10))+'</div></div>').join('')+'</div>' : '')+
      '<div class="s-1stuony"><input id="rNotitie" placeholder="'+T('rt.notitieph','Nieuwe notitie…')+'" class="s-1nda6qn"><button class="obtn primary" id="rNotitieAdd">'+T('rt.voegtoe','Voeg toe')+'</button></div></div>';
    // stylingvoorstel sturen
    html += '<div class="card"><div class="tt-h">'+T('rt.styling','Stylingvoorstel sturen')+'</div>'+
      '<p class="ds s-kpqwcd">'+T('rt.stylingtip','Kies artikelen; ze verschijnen als voorstel in de app van de klant.')+'</p>'+
      '<div class="s-8guk1q">'+(retailData.artikelen||[]).map(a => '<label class="s-15vryp6"><input type="checkbox" class="rStylPick" value="'+a.id+'"> '+esc(a.naam)+' · '+geld(a.price)+'</label>').join('')+'</div>'+
      '<div class="field"><label>'+T('rt.stylingtitel','Titel')+'</label><input id="rStylTitel" value="'+T('rt.stylingtiteldef','Een selectie voor u')+'"></div>'+
      '<div class="field"><label>'+T('rt.stylingbericht','Bericht')+'</label><input id="rStylBericht" placeholder="'+T('rt.stylingberichtph','Optioneel persoonlijk bericht')+'"></div>'+
      '<button class="obtn primary" id="rStylStuur">'+T('rt.stuurstyling','Stuur voorstel')+'</button></div>';
    return html;
  }
  function retailBindActions(el, canEdit){
    el.querySelectorAll('[data-rpkbreng]').forEach(b => b.addEventListener('click', async () => {
      const paskamer = prompt(T('rt.welkepaskamer','In welke paskamer? (optioneel)')) || '';
      try { await API.call('/supplier/retail/paskamer/breng', { id: b.dataset.rpkbreng, paskamer }); toast(T('rt.gebracht','Gemarkeerd als gebracht.')); await laadRetail(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-rrelease]').forEach(b => b.addEventListener('click', async () => {
      try { const r = await API.call('/supplier/retail/drop/release', { artikelId: b.dataset.rrelease }); toast(T('rt.gereleased','Drop is live')+(r.bericht?' · '+r.bericht+' '+T('rt.opwachtlijst','op de wachtlijst geinformeerd'):'')); await laadRetail(); } catch(e){ toast(e.message); }
    }));
    // collecties
    const colAdd = el.querySelector('#rColAdd');
    if (colAdd) colAdd.addEventListener('click', async () => {
      try { await API.call('/supplier/retail/collectie', { naam: $('#rColNaam').value, seizoen: $('#rColSeiz').value, jaar: Number($('#rColJaar').value) }); toast(T('rt.colok','Collectie toegevoegd.')); await laadRetail(); } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-rcoldel]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm(T('rt.colweg','Deze collectie verwijderen?'))) return;
      try { await API.call('/supplier/retail/collectie', { action:'remove', id: b.dataset.rcoldel }); await laadRetail(); } catch(e){ toast(e.message); }
    }));
    // artikelen
    const artNieuw = el.querySelector('#rArtNieuw');
    if (artNieuw) artNieuw.addEventListener('click', () => { retailArtBewerk = 'nieuw'; renderRetail(); const f = $('#rArtForm'); if (f) f.scrollIntoView({ behavior:'smooth' }); });
    el.querySelectorAll('[data-rartedit]').forEach(b => b.addEventListener('click', () => { retailArtBewerk = b.dataset.rartedit; renderRetail(); const f = $('#rArtForm'); if (f) f.scrollIntoView({ behavior:'smooth' }); }));
    el.querySelectorAll('[data-rartdel]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm(T('rt.artweg','Dit artikel verwijderen?'))) return;
      try { await API.call('/supplier/retail/artikel', { action:'remove', id: b.dataset.rartdel }); toast(T('rt.artwegok','Artikel verwijderd.')); retailArtBewerk = null; await laadRetail(); } catch(e){ toast(e.message); }
    }));
    // artikel-formulier
    let artFotoData = null;
    el.querySelectorAll('[data-rmaat]').forEach(b => b.addEventListener('click', () => b.classList.toggle('primary')));
    const artFoto = el.querySelector('#rArtFoto');
    if (artFoto) artFoto.addEventListener('change', () => { if (artFoto.files && artFoto.files[0]) fileToDataURL(artFoto.files[0], d => { artFotoData = d; const n = $('#rArtFotoNaam'); if (n) n.textContent = T('rt.fotogekozen','foto gekozen'); }); });
    const artAnn = el.querySelector('#rArtAnnuleer');
    if (artAnn) artAnn.addEventListener('click', () => { retailArtBewerk = null; renderRetail(); });
    const artBewaar = el.querySelector('#rArtBewaar');
/* een artikel bewaren in de retailcatalogus */
    if (artBewaar) artBewaar.addEventListener('click', async () => {
      const naam = $('#rArtNaam').value.trim();
      if (!naam) return toast(T('rt.geefnaam','Geef het artikel een naam.'));
      const maten = [...el.querySelectorAll('[data-rmaat].primary')].map(b => b.dataset.rmaat);
      if (!maten.length) return toast(T('rt.kiesmaat','Kies minstens een maat.'));
      const kleuren = $('#rArtKleuren').value.split(',').map(s => s.trim()).filter(Boolean);
      if (!kleuren.length) kleuren.push('Zwart');
      const start = Math.max(0, parseInt($('#rArtVoorraad').value, 10) || 0);
      const bestaand = retailArtBewerk === 'nieuw' ? null : (retailData.artikelen||[]).find(x => x.id === retailArtBewerk);
      const bestaandeV = {}; if (bestaand) (bestaand.varianten||[]).forEach(v => { bestaandeV[v.kleur+'|'+v.maat] = v.voorraad; });
      const varianten = [];
      for (const kl of kleuren) for (const m of maten) varianten.push({ kleur: kl, maat: m, voorraad: bestaand ? (bestaandeV[kl+'|'+m] != null ? bestaandeV[kl+'|'+m] : start) : start });
      const dropDatum = $('#rArtDrop').value;
      const artikel = { naam, sku: $('#rArtSku').value, categorie: $('#rArtCat').value, materiaal: $('#rArtMat').value,
        omschrijving: $('#rArtOms').value, publiekePrijs: Number($('#rArtPrijs').value) || 0, collectieId: $('#rArtColl').value || null,
        varianten, drop: dropDatum ? { datum: dropDatum, tijd: '10:00' } : null };
      if (artFotoData) artikel.foto = artFotoData;
      const body = { artikel }; if (bestaand) body.id = bestaand.id;
      try { await API.call('/supplier/retail/artikel', body); toast(T('rt.artok','Artikel bewaard.')); retailArtBewerk = null; await laadRetail(); openTab('retail'); } catch(e){ toast(e.message); }
    });
    // voorraad
    const zoekBtn = el.querySelector('#rZoekBtn');
    const doeZoek = async () => {
      try { const r = await API.call('/supplier/retail/zoek', { q: $('#rZoek').value }); const uit = $('#rZoekUit');
        uit.innerHTML = r.resultaten.length ? r.resultaten.map(v => '<div class="mitem"><div class="r1"><span class="nm">'+esc(v.artikel)+'</span><span class="pr ' + (v.laag ? 's-1qeblr2' : 's-1btm41d') + '">'+v.voorraad+'</span></div><div class="ds">'+esc(v.kleur)+' · '+T('rt.maat','maat')+' '+esc(v.maat)+' · '+geld(v.price)+'</div></div>').join('') : '<div class="empty">'+T('rt.nietsgevonden','Niets gevonden.')+'</div>';
      } catch(e){ toast(e.message); }
    };
    if (zoekBtn) zoekBtn.addEventListener('click', doeZoek);
    const zoekIn = el.querySelector('#rZoek'); if (zoekIn) zoekIn.addEventListener('keydown', e => { if (e.key === 'Enter') doeZoek(); });
    const pasVoorraad = async (vsku, delta) => { try { await API.call('/supplier/retail/voorraad', { vsku, delta }); await laadRetail(); } catch(e){ toast(e.message); } };
    el.querySelectorAll('[data-rvmin]').forEach(b => b.addEventListener('click', () => pasVoorraad(b.dataset.rvmin, -1)));
    el.querySelectorAll('[data-rvplus]').forEach(b => b.addEventListener('click', () => pasVoorraad(b.dataset.rvplus, 1)));
    // clienteling
    el.querySelectorAll('[data-rklant]').forEach(b => b.addEventListener('click', async () => {
      try { retailKlant = (await API.call('/supplier/retail/klant', { key: b.dataset.rklant })).klant; renderRetail(); } catch(e){ toast(e.message); }
    }));
    const klTerug = el.querySelector('#rKlantTerug'); if (klTerug) klTerug.addEventListener('click', () => { retailKlant = null; renderRetail(); });
    const matBew = el.querySelector('#rMatenBewaar');
    if (matBew) matBew.addEventListener('click', async () => {
      const maten = {}; el.querySelectorAll('.rMaatIn').forEach(i => { if (i.value.trim()) maten[i.dataset.rmaatcat] = i.value.trim(); });
      try { await API.call('/supplier/retail/klant/maten', { key: retailKlant.key, maten, voorkeuren: $('#rVoorkeuren').value }); toast(T('rt.matenok','Maten bewaard.')); retailKlant = (await API.call('/supplier/retail/klant', { key: retailKlant.key })).klant; renderRetail(); } catch(e){ toast(e.message); }
    });
    const notAdd = el.querySelector('#rNotitieAdd');
    if (notAdd) notAdd.addEventListener('click', async () => {
      const tekst = $('#rNotitie').value.trim(); if (!tekst) return;
      try { await API.call('/supplier/retail/klant/notitie', { key: retailKlant.key, tekst }); retailKlant = (await API.call('/supplier/retail/klant', { key: retailKlant.key })).klant; renderRetail(); } catch(e){ toast(e.message); }
    });
    const stylStuur = el.querySelector('#rStylStuur');
    if (stylStuur) stylStuur.addEventListener('click', async () => {
      const artikelIds = [...el.querySelectorAll('.rStylPick:checked')].map(c => c.value);
      if (!artikelIds.length) return toast(T('rt.kiesart','Kies minstens een artikel.'));
      try { await API.call('/supplier/retail/styling', { key: retailKlant.key, artikelIds, titel: $('#rStylTitel').value, bericht: $('#rStylBericht').value }); toast(T('rt.stylok','Voorstel verstuurd naar de klant.')); renderRetail(); } catch(e){ toast(e.message); }
    });
  }

  // ---- identiteit & leeftijd: het gecontroleerde paspoortkanaal ----
  let paspoortData = null;      // eigen verzoeken + incidenten
  let paspoortBevestiging = null;  // laatste ja/nee-uitslag
  let paspoortInzage = null;    // geopende inzage (id-kaart of scan)
  async function laadPaspoort(){
    if (!API.live) return;
    try { paspoortData = await API.call('/supplier/paspoort/overzicht', {}); } catch(e){ paspoortData = { verzoeken:[], incidenten:[], niveaus:[] }; }
    renderPaspoort();
  }
  function pnBadge(st){
    const kleur = st==='goedgekeurd'?'var(--green)':st==='geweigerd'||st==='afgewezen'?'var(--burgundy)':st==='verlopen'||st==='ingetrokken'?'var(--soft)':'var(--amber)';
    return '<span class="pill" style="color:'+kleur+';border-color:'+kleur+';">'+T('pn.st.'+st, st)+'</span>';
  }
  function renderPaspoort(){
    const el = $('#paspoortWrap'); if (!el) return;
    if (!paspoortData){ el.innerHTML = '<div class="empty">…</div>'; laadPaspoort(); return; }
    const sel = 'style="width:100%;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.7rem 0.8rem;font-size:0.85rem;color:var(--txt);outline:none;"';
    let html = '';
    // aanvraagformulier
    html += '<div class="card"><div class="tt-h">'+T('pn.vraag','Identiteit opvragen')+'</div>'+
      '<div class="field"><label>'+T('pn.codenaam','Codenaam van de gast')+'</label><input id="pnCode" placeholder="'+T('pn.codeph','Bijv. Zilveren Valk 12')+'" autocomplete="off"></div>'+
      '<div class="s-imadgu">'+
        '<div class="field s-40wpk4"><label>'+T('pn.minleeftijd','Leeftijdseis (optioneel)')+'</label><input id="pnLeeftijd" type="number" placeholder="18" inputmode="numeric"></div>'+
        '<div class="field s-40wpk4"><label>'+T('pn.reden','Reden (optioneel)')+'</label><input id="pnReden" placeholder="'+T('pn.redenph','Bijv. leeftijdscontrole')+'"></div>'+
      '</div>'+
      '<div class="s-1l8bx7q">'+
        '<button class="obtn primary" data-pnvraag="bevestiging">'+T('pn.jaNee','Ja/nee-check')+'</button>'+
        '<button class="obtn" data-pnvraag="idkaart">'+T('pn.idkaart','ID-kaart vragen')+'</button>'+
        '<button class="obtn" data-pnvraag="paspoort">'+T('pn.paspoort','Paspoort vragen')+'</button>'+
      '</div>'+
      '<div class="h-mt70" id="pnUitslag"></div></div>';
    // geopende inzage
    if (paspoortInzage) html += paspoortInzageKaart(paspoortInzage);
    // lopende en afgehandelde verzoeken
    const vz = paspoortData.verzoeken || [];
    html += '<div class="card"><div class="tt-h">'+T('pn.verzoeken','Mijn verzoeken')+'</div>'+
      (vz.length ? '<div class="s-1ydy0fl">'+vz.map(v => '<div class="mitem"><div class="r1"><span class="nm">'+esc(v.codenaam||'\u2013')+'</span>'+pnBadge(v.status)+'</div>'+
        '<div class="ds">'+T('pn.niveau.'+v.niveau, v.niveau)+(v.incident?' · '+T('pn.viaIncident','via incident'):'')+(v.reden?' · '+esc(v.reden):'')+'</div>'+
        (v.status==='goedgekeurd'?'<div class="h-mt40"><button class="obtn primary" data-pnbekijk="'+v.id+'">'+T('pn.bekijk','Inzage openen')+'</button>'+(v.vervalt?' <span class="ds">'+T('pn.tot','geldig tot')+' '+new Date(v.vervalt).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})+'</span>':'')+'</div>':'')+
        '</div>').join('')+'</div>'
        : '<div class="empty">'+T('pn.geenverzoek','Nog geen verzoeken.')+'</div>')+'</div>';
    // incident melden
    html += '<div class="card"><div class="tt-h">'+T('pn.incident','Incident: identiteit opeisen')+'</div>'+
      '<p class="ds s-kpqwcd">'+T('pn.incidenttip','Alleen bij een echt incident. RTG-kantoor beoordeelt het verzoek en geeft de identiteit pas daarna vrij. Alles wordt gelogd.')+'</p>'+
      '<div class="field"><label>'+T('pn.codenaam','Codenaam van de gast')+'</label><input id="pnIncCode" placeholder="'+T('pn.codeph','Bijv. Zilveren Valk 12')+'" autocomplete="off"></div>'+
      '<div class="field"><label>'+T('pn.incReden','Wat is er gebeurd?')+'</label><textarea id="pnIncReden" rows="2" '+sel+' placeholder="'+T('pn.incRedenph','Beschrijf het incident (min. 10 tekens)')+'"></textarea></div>'+
      '<div class="field"><label>'+T('pn.incNiveau','Gevraagd niveau')+'</label><select id="pnIncNiveau" '+sel+'><option value="idkaart">'+T('pn.niveau.idkaart','ID-kaart')+'</option><option value="paspoort">'+T('pn.niveau.paspoort','Paspoort')+'</option></select></div>'+
      '<button class="obtn warn h-mt70" id="pnIncMeld">'+T('pn.incMeld','Incident melden bij RTG')+'</button></div>';
    // eigen incidenten
    const inc = paspoortData.incidenten || [];
    if (inc.length) html += '<div class="card"><div class="tt-h">'+T('pn.incidenten','Mijn incidenten')+'</div>'+
      '<div class="h-mt50">'+inc.map(i => '<div class="mitem"><div class="r1"><span class="nm">'+esc(i.codenaam||'\u2013')+'</span>'+pnBadge(i.status)+'</div><div class="ds">'+esc(i.reden)+'</div></div>').join('')+'</div></div>';
    el.innerHTML = html;
    paspoortBind(el);
  }
  function paspoortInzageKaart(inh){
    let body = '';
    if (inh.niveau === 'bevestiging'){
      body = '<div class="s-papaze">'+(inh.geverifieerd?''+T('pn.geverifieerd','RTG-geverifieerd'):''+T('pn.nietgeverifieerd','niet geverifieerd'))+
        (inh.voldoetLeeftijd!=null?'<br>'+(inh.voldoetLeeftijd?''+T('pn.voldoet','voldoet aan de leeftijdseis'):''+T('pn.voldoetniet','voldoet NIET aan de leeftijdseis')):'')+'</div>';
    } else {
      body = '<div class="s-1x95p66">'+
        (inh.foto?'<img src="'+esc(inh.foto)+'" alt="'+T('pn.pasfoto','Pasfoto')+'" class="s-1nxzbro">':'')+
        '<div><div class="s-1hx94wt">'+esc(inh.naam||'')+'</div>'+
        '<div class="ds">'+(inh.nationaliteit?esc(inh.nationaliteit)+' · ':'')+(inh.geboortedatum?esc(inh.geboortedatum):'')+(inh.leeftijd!=null?' ('+inh.leeftijd+')':'')+'</div>'+
        '<div class="ds s-14w8tzk">'+(inh.geverifieerd?''+T('pn.geverifieerd','RTG-geverifieerd'):'')+(inh.gezichtGecontroleerd?' · '+T('pn.gezicht','gezicht gecontroleerd'):'')+'</div></div></div>'+
        (inh.scan?'<div class="h-mt60"><div class="tt-h">'+T('pn.scan','Paspoortscan')+'</div><img src="'+esc(inh.scan)+'" alt="'+T('pn.scan','Paspoortscan')+'" class="s-1bvkg3n"></div>':'');
    }
    return '<div class="card s-1p274fk"><div class="tt-h s-1poh6kx">'+T('pn.inzage','Inzage')+' · '+T('pn.niveau.'+inh.niveau, inh.niveau)+'</div><div class="h-mt50">'+body+'</div>'+
      '<button class="obtn h-mt70" id="pnSluit">'+T('pn.sluit','Sluiten')+'</button></div>';
  }
  function paspoortBind(el){
    el.querySelectorAll('[data-pnvraag]').forEach(b => b.addEventListener('click', async () => {
      const codenaam = ($('#pnCode').value||'').trim(); if (!codenaam) return toast(T('pn.geefcode','Vul een codenaam in.'));
      const body = { codenaam, niveau: b.dataset.pnvraag };
      const lft = $('#pnLeeftijd').value; if (lft) body.minLeeftijd = Number(lft);
      const reden = $('#pnReden').value; if (reden) body.reden = reden;
      try {
        const r = await API.call('/supplier/paspoort/vraag', body);
        const uit = $('#pnUitslag');
        if (r.niveau === 'bevestiging'){
          const be = r.bevestiging;
          uit.innerHTML = '<div class="s-1ki64hw">'+
            (be.geverifieerd?''+T('pn.geverifieerd','RTG-geverifieerd'):''+T('pn.nietgeverifieerd','niet geverifieerd'))+
            (be.voldoetLeeftijd!=null?' · '+(be.voldoetLeeftijd?''+be.minLeeftijd+'+':''+T('pn.voldoetniet','voldoet niet')):'')+'</div>';
        } else {
          uit.innerHTML = '<div class="s-emejf6">'+T('pn.verstuurd','Verzoek verstuurd. De gast krijgt een melding en kan het goedkeuren of weigeren.')+'</div>';
          await laadPaspoort();
        }
      } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-pnbekijk]').forEach(b => b.addEventListener('click', async () => {
      try { const r = await API.call('/supplier/paspoort/bekijk', { id: b.dataset.pnbekijk }); paspoortInzage = r.inhoud; renderPaspoort(); const c = $('#paspoortWrap'); if (c) c.scrollTop = 0; }
      catch(e){ toast(e.message); await laadPaspoort(); }
    }));
    const sluit = el.querySelector('#pnSluit'); if (sluit) sluit.addEventListener('click', () => { paspoortInzage = null; renderPaspoort(); });
    const incBtn = el.querySelector('#pnIncMeld');
    if (incBtn) incBtn.addEventListener('click', async () => {
      const codenaam = ($('#pnIncCode').value||'').trim(); const reden = ($('#pnIncReden').value||'').trim();
      if (!codenaam) return toast(T('pn.geefcode','Vul een codenaam in.'));
      if (reden.length < 10) return toast(T('pn.geefreden','Beschrijf het incident (min. 10 tekens).'));
      try { await API.call('/supplier/paspoort/incident', { codenaam, reden, niveau: $('#pnIncNiveau').value }); toast(T('pn.incok','Incident gemeld. RTG beoordeelt het.')); $('#pnIncCode').value=''; $('#pnIncReden').value=''; await laadPaspoort(); }
      catch(e){ toast(e.message); }
    });
  }

  // ---- groothandel: de groothandel beheert assortiment, functies en orders ----
  let ghEdit = null;
  async function renderGroothandel(){
    const el = $('#groothandelWrap'); if (!el) return;
    if (!has('groothandel')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/groothandel/overzicht'); } catch(e){ return; }
    const cats = d.categorieen || [];
    // functie-schakelaars
    const ghChips = '<div class="s-c1fzjn">' +
      (d.functies||[]).map(f => '<button class="js-ghf ' + (f.aan ? 's-is1nsk' : 's-hlj81h') + '" data-id="'+f.id+'" data-aan="'+f.aan+'">'+esc(f.naam)+'</button>').join('') +
      '</div>';
    let h = funcBlok(T('gh.functies','Uw functies (aan/uit)'), d.functies||[], ghChips);
    // binnenkomende orders
    const ink = d.inkomend || { open:[], afgerond:[], omzet:0 };
    h += '<div class="st-sec">'+T('gh.orders','Bestellingen')+' · '+T('gh.omzet','omzet')+' '+eur(ink.omzet||0)+'</div>';
    h += ink.open.length ? ink.open.map(o => ghOrderKaart(o, true)).join('') : '<p class="sub">'+T('gh.geenorders','Geen openstaande bestellingen.')+'</p>';
    if ((ink.keuringen||[]).length) h += '<div class="st-sec">'+T('gh.keuringen','Afgekeurde leveringen')+' ('+ink.keuringen.length+')</div>'+ink.keuringen.map(o=>ghOrderKaart(o,false)).join('');
    if (ink.afgerond.length) h += '<details class="h-mt60"><summary class="sub" style="cursor:pointer;">'+T('gh.afgerond','Afgerond')+' ('+ink.afgerond.length+')</summary>'+ink.afgerond.map(o=>ghOrderKaart(o,false)).join('')+'</details>';
    // assortiment
    h += '<div class="st-sec h-mt100">'+T('gh.assortiment','Assortiment')+' <button class="js-ghnew s-2vt4hk">+ '+T('gh.nieuw','Nieuw product')+'</button></div>';
    h += '<div id="ghForm"></div>';
    h += '<div class="h-mt50">'+(d.producten||[]).map(p =>
      '<div class="s-wx1jrq">'+
      '<div class="h-flex1"><b class="s-2txdhg">'+esc(p.naam)+'</b><span class="sub"> · '+esc(p.categorie)+' · '+T('gh.per','per')+' '+esc(p.eenheid)+'</span>'+
      '<div class="sub">'+T('gh.inkoop','inkoop')+' '+eur(p.inkoopPrijs)+' · '+T('gh.consument','consument')+' '+eur(p.consumentPrijs)+' · '+T('gh.voorraad','voorraad')+' '+p.voorraad+(p.actief?'':' · <span class="s-12itpbj">'+T('gh.uit','uit')+'</span>')+'</div></div>'+
      '<button class="js-ghedit s-nvw2hz" data-id="'+p.id+'">'+T('gh.bewerk','Bewerk')+'</button></div>').join('');
    el.innerHTML = h;
    wireFuncBlok(el);
/* de functies van een groothandel aan- en uitzetten */
    el.querySelectorAll('.js-ghf').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/groothandel/functie', { id:b.dataset.id, aan: b.dataset.aan!=='true' }); renderGroothandel(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-ghverder]').forEach(b => b.addEventListener('click', async () => {
      // de stand die op het scherm stond gaat mee: een tweede tik slaat geen stap over
      try { await API.call('/supplier/groothandel/order/status', { ref:b.dataset.ghverder, actie:'verder', van:b.dataset.ghvan }); renderGroothandel(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-ghweiger]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/groothandel/order/status', { ref:b.dataset.ghweiger, actie:'weiger' }); renderGroothandel(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-ghkeur]').forEach(b => b.addEventListener('click', () => ghKeurAntwoord(b)));
    const nw = el.querySelector('.js-ghnew'); if (nw) nw.addEventListener('click', () => { ghEdit = { }; ghForm(cats); });
    el.querySelectorAll('.js-ghedit').forEach(b => b.addEventListener('click', () => { ghEdit = (d.producten||[]).find(p=>p.id===b.dataset.id) || {}; ghForm(cats); }));
    if (ghEdit) ghForm(cats);
  }
  function ghOrderKaart(o, open){
    const naam = o.klant ? (o.klant.naam || '') : '';
    return '<div class="s-1aizwhk">'+
      '<div class="s-1x93s7l"><b class="s-1q6kbkp">'+esc(naam)+' · '+eur(o.subtotaal)+'</b>'+
      '<span class="sub">'+esc(o.soort)+(o.bron==='ai'?' · AI':'')+' · '+esc(o.status)+'</span></div>'+
      '<div class="sub">'+o.regels.map(r=>r.aantal+'× '+esc(r.naam)).join(', ')+'</div>'+
      (open ? '<div class="s-1stuony"><button data-ghverder="'+o.ref+'" data-ghvan="'+esc(o.status)+'" class="s-7o62ce">'+T('gh.verder','Volgende stap')+'</button>'+
        '<button data-ghweiger="'+o.ref+'" class="s-1gth2jo">'+T('gh.weiger','Weiger')+'</button></div>' : '')+ghKeuring(o)+'</div>';
  }
  function ghForm(cats){
    const el = $('#ghForm'); if (!el) return; const p = ghEdit || {};
    el.innerHTML = '<div class="s-1ejt61w">'+
      '<input id="ghNaam" class="st-in s-1j59oiv" placeholder="'+T('gh.f.naam','Productnaam')+'" value="'+esc(p.naam||'')+'">'+
      '<div class="row-gap"><select id="ghCat" class="st-in h-flex1">'+cats.map(c=>'<option'+(p.categorie===c?' selected':'')+'>'+esc(c)+'</option>').join('')+'</select>'+
      '<input id="ghEen" class="st-in h-flex1" placeholder="'+T('gh.f.eenheid','Eenheid')+'" value="'+esc(p.eenheid||'stuk')+'"></div>'+
      '<div class="row-gap"><input id="ghIn" class="st-in h-flex1" type="number" step="0.01" placeholder="'+T('gh.f.inkoop','Inkoopprijs')+'" value="'+(p.inkoopPrijs!=null?p.inkoopPrijs:'')+'"><input id="ghCon" class="st-in h-flex1" type="number" step="0.01" placeholder="'+T('gh.f.consument','Consumentprijs')+'" value="'+(p.consumentPrijs!=null?p.consumentPrijs:'')+'"></div>'+
      '<div class="row-gap"><input id="ghVoor" class="st-in h-flex1" type="number" placeholder="'+T('gh.f.voorraad','Voorraad')+'" value="'+(p.voorraad!=null?p.voorraad:'')+'"><input id="ghMin" class="st-in h-flex1" type="number" placeholder="'+T('gh.f.min','Min. bestel')+'" value="'+(p.minBestel!=null?p.minBestel:1)+'"></div>'+
      '<div class="s-1stuony"><button id="ghSave" class="s-ytc7pj">'+T('gh.opslaan','Opslaan')+'</button>'+
      '<button id="ghCancel" class="s-1js1zvy">'+T('gh.annuleer','Annuleer')+'</button></div></div>';
    $('#ghCancel').addEventListener('click', () => { ghEdit = null; renderGroothandel(); });
    $('#ghSave').addEventListener('click', async () => {
      const body = { id:p.id, naam:$('#ghNaam').value.trim(), categorie:$('#ghCat').value, eenheid:$('#ghEen').value.trim(),
        inkoopPrijs:$('#ghIn').value, consumentPrijs:$('#ghCon').value, voorraad:$('#ghVoor').value, minBestel:$('#ghMin').value };
      try { await API.call('/supplier/groothandel/product', body); ghEdit = null; toast(T('gh.opgeslagen','Product opgeslagen.')); renderGroothandel(); } catch(e){ toast(e.message); }
    });
  }

  // ---- inkoop: een horecazaak koopt in bij een groothandel (met AI-bijbestellen) ----
  let inkVoorstel = null;
  async function renderInkoop(){
    const el = $('#inkoopWrap'); if (!el) return;
    if (!has('menu')){ el.innerHTML = ''; return; }
    let markt, mijn;
    try { markt = await API.call('/supplier/inkoop/markt'); mijn = await API.call('/supplier/inkoop/mijn'); } catch(e){ return; }
    let h = '';
    for (const g of (markt.groothandels||[])){
      h += '<div class="s-4ofu9k">'+
        '<div class="s-1nmb7fl"><b class="h-flex1">'+esc(g.naam)+'</b>'+
        '<button class="js-inkai s-1sp7iqy" data-code="'+g.code+'">'+T('ink.ai','AI-bijbestellen')+'</button></div>'+
        '<div id="inkai-'+g.code+'"></div>'+
        g.producten.slice(0,60).map(p => '<div class="s-14xlsom">'+
          '<div class="h-flex1"><span class="s-2tw3ie">'+esc(p.naam)+'</span><span class="sub"> · '+eur(p.prijs)+'/'+esc(p.eenheid)+'</span></div>'+
          '<input class="st-in js-inkq s-j8gmo9" data-code="'+g.code+'" data-pid="'+p.id+'" type="number" min="0" placeholder="0"></div>').join('')+
        '<button class="js-inkbestel s-ie5m1d" data-code="'+g.code+'">'+T('ink.bestel','Bestellen')+'</button></div>';
    }
    if (!(markt.groothandels||[]).length) h += '<p class="sub">'+T('ink.geen','Geen groothandel beschikbaar voor inkoop.')+'</p>';
    // mijn bestellingen
    if ((mijn.bestellingen||[]).length){
      h += '<div class="st-sec">'+T('ink.mijn','Mijn inkooporders')+'</div>';
      h += mijn.bestellingen.slice(0,20).map(o => '<div class="s-1k01xs1" data-inkorder="'+esc(o.ref)+'"><div class="s-1x93s7l"><b class="s-1q6iem4">'+esc(o.groothandelNaam)+' · '+eur(o.subtotaal)+'</b><span class="sub">'+esc(o.status)+(o.bron==='ai'?' · AI':'')+'</span></div><div class="sub">'+o.regels.map(r=>r.aantal+'× '+esc(r.naam)).join(', ')+'</div>'+inkActies(o, mijn.manager)+'</div>').join('');
    }
    if (mijn.manager) h += inkGrens(mijn.akkoordVanaf);
    el.innerHTML = h;
    inkBind(el, mijn);
    el.querySelectorAll('.js-inkbestel').forEach(b => b.addEventListener('click', () => inkBestel(b.dataset.code, false)));
    el.querySelectorAll('.js-inkai').forEach(b => b.addEventListener('click', () => inkAi(b.dataset.code)));
  }
  function inkRegels(code){
    const regels = [];
    document.querySelectorAll('.js-inkq[data-code="'+code+'"]').forEach(inp => { const a = Number(inp.value)||0; if (a>0) regels.push({ productId: inp.dataset.pid, aantal: a }); });
    return regels;
  }
  async function inkBestel(code){
    const regels = inkRegels(code);
    if (!regels.length) return toast(T('ink.kies','Vul minstens een aantal in.'));
    try { inkKlaar(await API.call('/supplier/inkoop/bestel', { groothandelCode: code, regels, idem: inkSleutel(code, regels) }), T('ink.besteld','Bestelling geplaatst.')); } catch(e){ toast(e.message); }
  }
  async function inkAi(code){
/* de inkoop-AI: wat is er nodig bij deze groothandel */
    const box = $('#inkai-'+code); if (box) box.innerHTML = '<p class="sub">'+T('ink.aidenkt','De AI kijkt naar uw verkoop en mise-en-place…')+'</p>';
    try {
      const v = await API.call('/supplier/inkoop/ai', { groothandelCode: code }), sleutel = RTGId('inkoop-ai');
      inkVoorstel = v;
      if (!box) return;
      if (!v.regels.length){ box.innerHTML = '<p class="sub">'+esc(v.uitleg)+'</p>'; return; }
      box.innerHTML = '<div class="s-1ej7ge6">'+
        '<div class="sub" style="margin-bottom:0.35rem;">'+esc(v.uitleg)+'</div>'+
        v.regels.map(r=>'<div class="sub">'+r.aantal+'× '+esc(r.naam)+' · '+eur(r.prijs)+' <span style="opacity:0.7;">('+esc(r.reden)+')</span></div>').join('')+
        '<button class="js-inkaiok s-14rskzv" data-code="'+code+'">'+T('ink.aibevestig','Bijbestelling plaatsen')+'</button></div>';
      box.querySelector('.js-inkaiok').addEventListener('click', async () => {
        try { inkKlaar(await API.call('/supplier/inkoop/ai-bevestig', { groothandelCode: code, idem: sleutel, regels: v.regels.map(r=>({productId:r.productId, aantal:r.aantal})) }), T('ink.aiok','Bijbestelling geplaatst.')); } catch(e){ toast(e.message); }
      });
    } catch(e){ if (box) box.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; }
  }

  // ---- rondom een inkooporder: akkoord, annuleren en keuren (server/kern/groothandel/leverlus.js) ----
  let inkIdem = { vorm: null, sleutel: null };
  // een sleutel per samengestelde bestelling: een tweede tik is dezelfde bestelling
  function inkSleutel(code, regels){
    const vorm = code + JSON.stringify(regels);
    if (inkIdem.vorm !== vorm) inkIdem = { vorm, sleutel: RTGId('inkoop') };
    return inkIdem.sleutel;
  }
  function inkKlaar(r, tekst){
    inkIdem = { vorm: null, sleutel: null };
    toast(r.order && r.order.status === 'wacht-akkoord' ? T('ink.wacht','Uw manager moet deze bestelling eerst goedkeuren.') : tekst);
    renderInkoop();
  }
  const KEUR_ST = { gemeld: 'afgekeurd, wacht op de groothandel', erkend: 'afkeuring erkend', betwist: 'afkeuring niet erkend' };
  function keurTekst(k){
    return '<div class="sub">'+T('ink.keur.'+k.status, KEUR_ST[k.status])+' · '+eur(k.bedrag)+' · '+k.regels.map(r=>r.aantal+'× '+esc(r.naam)).join(', ')+'</div>'+
      '<div class="sub">'+esc(k.reden)+(k.antwoord?' · '+T('ink.antwoord','antwoord')+': '+esc(k.antwoord):'')+'</div>';
  }
  function inkActies(o, manager){
    const knop = (doe, tekst, soort) => '<button class="obtn'+(soort||'')+'" data-ink="'+doe+'">'+tekst+'</button> ';
    let h = o.keuring ? keurTekst(o.keuring) : '', k = '';
    if (o.akkoord && o.akkoord.status === 'wacht') h += '<div class="sub">'+esc(o.akkoord.door)+' · '+T('ink.wachtop','wacht op akkoord van een manager')+'</div>';
    if (o.akkoord && o.akkoord.status === 'geweigerd') h += '<div class="sub">'+T('ink.nietakkoord','Niet goedgekeurd')+(o.akkoord.toelichting?': '+esc(o.akkoord.toelichting):'')+'</div>';
    if (o.status === 'wacht-akkoord' && manager) k += knop('ja', T('ink.ja','Goedkeuren'), ' primary') + knop('nee', T('ink.nee','Niet goedkeuren'), ' warn');
    if (o.status === 'aangevraagd' || (o.status === 'wacht-akkoord' && !manager)) k += knop('weg', T('ink.annuleer','Annuleer'), ' warn');
    if (o.status === 'geleverd' && !o.keuring) k += knop('keur', T('ink.afkeuren','Levering afkeuren'));
    return h + (k ? '<div class="h-mt50">'+k+'</div>' : '') + '<div data-inkvorm></div>';
  }
  function inkGrens(centen){
    return '<div class="st-sec">'+T('ink.grens','Akkoord op inkoop')+'</div><div class="row-gap"><input id="inkGrens" class="st-in h-flex1" type="number" min="0" inputmode="decimal" aria-label="'+T('ink.grens2','Akkoord nodig vanaf (€)')+'" placeholder="'+T('ink.grens2','Akkoord nodig vanaf (€)')+'" value="'+(centen?centen/100:'')+'">'+
      '<button class="obtn" id="inkGrensZet">'+T('gh.opslaan','Opslaan')+'</button></div><p class="sub">'+T('ink.grens3','Bestelt een medewerker voor dit bedrag of meer, dan keurt een manager het eerst goed. Leeg is geen grens.')+'</p>';
  }
  function inkKeurVorm(o, el, doe){
    el.innerHTML = '<p class="sub">'+T('ink.keuruitleg','Vul in hoeveel u van elk product afkeurt.')+'</p>'+
      o.regels.map((r,i) => '<div class="s-14xlsom"><div class="h-flex1">'+esc(r.naam)+' <span class="sub">('+r.aantal+')</span></div><input class="st-in s-j8gmo9" type="number" min="0" max="'+r.aantal+'" data-keurregel="'+i+'" aria-label="'+esc(r.naam)+'" placeholder="0"></div>').join('')+
      '<input class="st-in" data-keurreden maxlength="300" aria-label="'+T('ink.keurreden','Wat is er mis?')+'" placeholder="'+T('ink.keurreden','Wat is er mis?')+'"> <button class="obtn primary" data-keurstuur>'+T('ink.keurstuur','Stuur naar de groothandel')+'</button>';
    el.querySelector('[data-keurstuur]').addEventListener('click', () => doe('/supplier/inkoop/keur', { reden: el.querySelector('[data-keurreden]').value,
      regels: [...el.querySelectorAll('[data-keurregel]')].map(x => ({ regel: Number(x.dataset.keurregel), aantal: Number(x.value)||0 })) }, T('ink.gekeurd','De groothandel heeft bericht.')));
  }
  function inkBind(el, mijn){
    el.querySelectorAll('[data-inkorder]').forEach(rij => {
      const o = mijn.bestellingen.find(x => x.ref === rij.dataset.inkorder); if (!o) return;
      const doe = async (pad, body, tekst) => { try { await API.call(pad, { ref: o.ref, ...body }); toast(tekst); renderInkoop(); } catch(e){ toast(e.message); } };
      rij.querySelectorAll('[data-ink]').forEach(b => b.addEventListener('click', () => {
        const wat = b.dataset.ink;
        if (wat === 'weg') doe('/supplier/inkoop/annuleer', {}, T('ink.geannuleerd','Bestelling geannuleerd.'));
        if (wat === 'ja') doe('/supplier/inkoop/akkoord', { akkoord: true }, T('ink.goed','Goedgekeurd en verstuurd.'));
        if (wat === 'nee'){ const t = prompt(T('ink.neewaarom','Waarom niet? (mag leeg)')); if (t !== null) doe('/supplier/inkoop/akkoord', { akkoord: false, toelichting: t }, T('ink.afgewezen','Niet goedgekeurd.')); }
        if (wat === 'keur') inkKeurVorm(o, rij.querySelector('[data-inkvorm]'), doe);
      }));
    });
    const g = el.querySelector('#inkGrensZet'); if (g) g.addEventListener('click', async () => {
      try { await API.call('/supplier/inkoop/grens', { centen: Math.round((Number(el.querySelector('#inkGrens').value)||0)*100) }); toast(T('ink.grensok','Opgeslagen.')); renderInkoop(); } catch(e){ toast(e.message); }
    });
  }
  // de kant van de groothandel: erkennen of niet
  function ghKeuring(o){
    if (!o.keuring) return '';
    return keurTekst(o.keuring) + (o.keuring.status === 'gemeld' && actor().manager ? '<div class="h-mt50">'+
      '<button class="obtn primary" data-ghkeur="ja" data-ref="'+esc(o.ref)+'">'+T('gh.keurja','Erkennen')+'</button> '+
      '<button class="obtn" data-ghkeur="terug" data-ref="'+esc(o.ref)+'">'+T('gh.keurterug','Erkennen, terug in voorraad')+'</button> '+
      '<button class="obtn warn" data-ghkeur="nee" data-ref="'+esc(o.ref)+'">'+T('gh.keurnee','Niet erkennen')+'</button></div>' : '');
  }
  async function ghKeurAntwoord(b){
    const wat = b.dataset.ghkeur, body = { ref: b.dataset.ref, erkend: wat !== 'nee', terugInVoorraad: wat === 'terug' };
    if (wat === 'nee'){ body.antwoord = prompt(T('gh.keurwaarom','Waarom erkent u dit niet? De koper leest dit.')); if (!body.antwoord) return; }
    try { await API.call('/supplier/groothandel/keuring', body); toast(T('gh.keurok','De koper heeft bericht.')); renderGroothandel(); } catch(e){ toast(e.message); }
  }

/* de veilige bezorgdienst van een modezaak */
  // ---- mode-bezorging: veilig laten bezorgen, in een tik op te zetten ----
  async function renderModeBezorg(){
    const el = $('#modeBezorgWrap'); if (!el) return;
    if (!has('retail')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/mode/bezorg/overzicht'); } catch(e){ el.innerHTML=''; return; }
    const ins = d.instellingen || { aan:false };
    let h = '<div class="st-sec h-mt140">'+T('mb.h','Veilige bezorgdienst')+'</div>';
    h += '<div class="s-1sjhzq7">'+
      '<label class="s-86dceh"><input type="checkbox" id="mbAan"'+(ins.aan?' checked':'')+'> '+T('mb.aan','Bezorgen aan (met bezorgcode, foto-bewijs en live volgen)')+'</label>'+
      '<div class="row-gap h-mt50"><input id="mbKosten" class="st-in h-flex1" type="number" step="0.5" placeholder="'+T('mb.kosten','Kosten €')+'" value="'+(ins.kosten!=null?ins.kosten:'')+'"><input id="mbGratis" class="st-in h-flex1" type="number" placeholder="'+T('mb.gratis','Gratis vanaf €')+'" value="'+(ins.gratisVanaf!=null?ins.gratisVanaf:'')+'"><input id="mbId" class="st-in h-flex1" type="number" placeholder="'+T('mb.idgrens','ID vanaf €')+'" value="'+(ins.waardegrensId!=null?ins.waardegrensId:'')+'"></div>'+
      '<label class="s-86dceh h-mt50"><input type="checkbox" id="mbPost"'+(ins.post?' checked':'')+'> '+T('mb.post','Ook per post versturen')+'</label>'+
      '<div class="row-gap h-mt50"><input id="mbPostKosten" class="st-in h-flex1" type="number" step="0.05" min="0" aria-label="'+T('mb.postkosten','Verzendkosten €')+'" placeholder="'+T('mb.postkosten','Verzendkosten €')+'" value="'+(ins.postKosten!=null?ins.postKosten:'')+'"></div>'+
      '<p class="sub">'+T('mb.online','Met een van beide aan kunnen leden uw collectie direct bestellen en betalen in de Mall. Reageer binnen 14 dagen; daarna krijgt het lid zijn geld terug.')+'</p>'+
      '<button id="mbSave" class="s-ie5m1d">'+T('mb.opslaan','Opslaan')+'</button></div>';
    // bezorgbord
    h += '<div class="st-sec">'+T('mb.bord','Bezorgingen')+' · '+T('mb.omzet','omzet')+' '+eur(d.omzet||0)+'</div>';
    h += (d.open||[]).length ? (d.open||[]).map(mbKaart).join('') : '<p class="sub">'+T('mb.geen','Geen open bezorgingen.')+'</p>';
    if ((d.afgerond||[]).length) h += '<details class="h-mt50"><summary class="sub">'+T('mb.afgerond','Afgerond')+' ('+d.afgerond.length+')</summary>'+d.afgerond.map(mbKaart).join('')+'</details>';
    el.innerHTML = h;
    const save = $('#mbSave'); if (save) save.addEventListener('click', async () => {
      try { await API.call('/supplier/mode/bezorg/setup', { aan: $('#mbAan').checked, kosten:$('#mbKosten').value, gratisVanaf:$('#mbGratis').value, waardegrensId:$('#mbId').value, post: $('#mbPost').checked, postKosten:$('#mbPostKosten').value }); toast(T('mb.opgeslagen','Bezorgdienst bijgewerkt.')); renderModeBezorg(); } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-mbneem]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/mode/bezorg/neem', { ref:b.dataset.mbneem }); renderModeBezorg(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-mbpost]').forEach(b => b.addEventListener('click', async () => {
      const vervoerder = prompt(T('mb.vervoerder','Met welke vervoerder verstuurt u het pakket?')); if (!vervoerder) return;
      const volgcode = prompt(T('mb.volgcode','Wat is de volgcode? (mag leeg)')); if (volgcode === null) return;
      try { await API.call('/supplier/mode/bezorg/verstuur', { ref:b.dataset.mbpost, vervoerder, volgcode }); toast(T('mb.verstuurd','Verstuurd. Het lid heeft bericht.')); renderModeBezorg(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-mbretour]').forEach(b => b.addEventListener('click', async () => { const r = prompt(T('mb.retourreden','Reden van retour?'),'Past niet'); if (r===null) return; try { const t = await API.call('/supplier/mode/bezorg/retour', { ref:b.dataset.mbretour, reden:r }); if (t.terugCenten) toast(T('mb.terug','Terugbetaald aan het lid:')+' '+eur(t.terugCenten/100)); renderModeBezorg(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-mbaf]').forEach(b => b.addEventListener('click', async () => {
      const code = prompt(T('mb.vraagcode','Bezorgcode van de klant (uit de app):')); if (!code) return;
      try { await API.call('/supplier/mode/bezorg/overhandig', { ref:b.dataset.mbaf, bezorgcode:code.trim(), idOk:true }); toast(''+T('mb.afgeleverd','Veilig afgeleverd.')); renderModeBezorg(); } catch(e){ toast(e.message); }
    }));
  }
  function mbKaart(b){
    const done = ['afgeleverd','retour','geannuleerd'].includes(b.status);
    return '<div class="' + (b.status==='onderweg' ? 's-18tbc4' : 's-1aizwhk') + '">'+
      '<div class="s-1x93s7l"><b class="s-1q6kbkp">'+esc(b.codenaam)+' · '+eur(b.waarde)+(b.kosten?' + '+eur(b.kosten):'')+'</b>'+
      '<span class="sub">'+esc(b.status)+(b.betaald?' · '+T('mb.betaald','betaald'):'')+'</span></div>'+
      '<div class="sub">'+b.items.map(i=>i.aantal+'× '+esc(i.naam)+(i.maat?' ('+esc(i.maat)+')':'')).join(', ')+' · '+esc(b.adres)+'</div>'+
      (b.koerier?'<div class="sub">'+T('mb.koerier','koerier')+': '+esc(b.koerier)+'</div>':'')+
      (b.zending?'<div class="sub">'+T('mb.met','verstuurd met')+' '+esc(b.zending.vervoerder)+(b.zending.volgcode?' · '+esc(b.zending.volgcode):'')+'</div>':'')+
      (b.nietOntvangen&&!done?'<div class="sub"><b>'+T('mb.nietaan','Het lid meldt dat het pakket niet is aangekomen.')+'</b></div>':'')+
      (!done ? '<div class="s-1e47xc3">'+
        (b.wijze==='post' ? (b.status==='onderweg' ? '' : '<button data-mbpost="'+b.ref+'" class="s-7o62ce">'+T('mb.verstuur','Verstuurd')+'</button>') : b.status==='onderweg' ? '<button data-mbaf="'+b.ref+'" class="s-7o62ce">'+T('mb.afronden','Afronden (code)')+'</button>' :
          '<button data-mbneem="'+b.ref+'" class="s-7o62ce">'+T('mb.aannemen','Aannemen')+'</button>')+
        '<button data-mbretour="'+b.ref+'" class="s-1gth2jo">'+(b.wijze==='post'||b.status!=='onderweg' ? T('mb.terugbetalen','Terugbetalen') : T('mb.retour','Retour'))+'</button></div>' : '')+'</div>';
  }

  // ---- autoverkoop: showroom + proefritten + koopaanvragen ----
  let vkAutoBewerk = null;
  async function renderVerkoop(){
    const el = $('#verkoopWrap'); if (!el) return;
    if (!has('huur')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/verkoop/overzicht'); } catch(e){ el.innerHTML=''; return; }
    let h = '<div class="s-fjc5rs"><label class="s-86dceh"><input type="checkbox" id="vkAan"'+(d.aan?' checked':'')+'> '+T('vk.aan','Autoverkoop aan (exclusieve showroom voor leden)')+'</label></div>';
    // open aanvragen
    h += '<div class="st-sec">'+T('vk.aanvragen','Aanvragen')+'</div>';
    h += (d.open||[]).length ? (d.open||[]).map(vkDeal).join('') : '<p class="sub">'+T('vk.geen','Geen open aanvragen.')+'</p>';
    // showroom
    h += '<div class="st-sec h-mt100">'+T('vk.showroom','Showroom')+' <button class="js-vknew s-2vt4hk">+ '+T('vk.nieuw','Auto toevoegen')+'</button></div><div id="vkForm"></div>';
    h += (d.showroom||[]).map(a => '<div class="s-wx1jrq">'+
      '<div class="h-flex1"><b class="s-2txdhg">'+(a.vip?'':'')+esc(a.naam)+'</b><span class="sub"> · '+eur(a.prijs)+' · '+a.km.toLocaleString('nl-NL')+' km · '+esc(a.brandstof)+'</span>'+
      '<div class="sub">'+esc(a.status)+(a.garantieMnd?' · '+a.garantieMnd+' mnd garantie':'')+'</div></div>'+
      '<button class="js-vkedit s-nvw2hz" data-id="'+a.id+'">'+T('vk.bewerk','Bewerk')+'</button></div>').join('');
    el.innerHTML = h;
    const aan = $('#vkAan'); if (aan) aan.addEventListener('change', async () => { try { await API.call('/supplier/verkoop/aan', { aan: aan.checked }); renderVerkoop(); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-vkplan]').forEach(b => b.addEventListener('click', async () => { const m = prompt(T('vk.moment','Wanneer? (bv. za 10:00)')); if(m===null) return; try { await API.call('/supplier/verkoop/deal', { ref:b.dataset.vkplan, actie:'plan', moment:m }); renderVerkoop(); } catch(e){ toast(e.message); } }));
/* een verkoopaanvraag aanvaarden of een tegenbod doen */
    el.querySelectorAll('[data-vkact]').forEach(b => b.addEventListener('click', async () => {
      const actie = b.dataset.act; const body = { ref:b.dataset.vkact, actie };
      if (actie==='aanvaard'){ const p = prompt(T('vk.tegenbod','Verkoopprijs bevestigen of tegenbod (€):'), b.dataset.prijs||''); if(p===null) return; body.prijs = p; if (b.dataset.inruil==='1'){ const t = prompt(T('vk.taxatie','Inruil taxeren op (€):'),'0'); if(t!==null) body.taxatie = t; } }
      try { await API.call('/supplier/verkoop/deal', body); renderVerkoop(); } catch(e){ toast(e.message); }
    }));
    const nw = el.querySelector('.js-vknew'); if (nw) nw.addEventListener('click', () => { vkAutoBewerk = {}; vkForm(d.brandstoffen||[]); });
    el.querySelectorAll('.js-vkedit').forEach(b => b.addEventListener('click', () => { vkAutoBewerk = (d.showroom||[]).find(a=>a.id===b.dataset.id) || {}; vkForm(d.brandstoffen||[]); }));
    if (vkAutoBewerk) vkForm(d.brandstoffen||[]);
  }
  function vkDeal(d){
    const koop = d.soort==='koop';
    let acties = '';
    if (koop){
      if (d.status==='aangevraagd') acties = '<button class="js-vkact s-7o62ce" data-vkact="'+d.ref+'" data-act="aanvaard" data-prijs="'+(d.prijs||'')+'" data-inruil="'+(d.inruil?1:0)+'">'+T('vk.aanvaard','Aanvaarden')+'</button>';
      else if (d.status==='getekend') acties = '<button class="js-vkact s-7o62ce" data-vkact="'+d.ref+'" data-act="afgeleverd">'+T('vk.aflever','Afgeleverd')+'</button>';
      else acties = '<span class="sub" style="flex:1;align-self:center;">'+T('vk.wacht','wacht op tekenen')+'</span>';
    } else {
      if (d.status==='aangevraagd') acties = '<button data-vkplan="'+d.ref+'" class="s-7o62ce">'+T('vk.plan','Inplannen')+'</button>';
      else if (d.status==='ingepland') acties = '<button class="js-vkact s-7o62ce" data-vkact="'+d.ref+'" data-act="gereden">'+T('vk.gereden','Gereden')+'</button>';
    }
    return '<div class="s-1aizwhk">'+
      '<div class="s-1x93s7l"><b class="s-1q6kbkp">'+(koop?'':'')+esc(d.autoNaam)+'</b><span class="sub">'+esc(d.codenaam)+' · '+esc(d.status)+'</span></div>'+
      '<div class="sub">'+(koop? (T('vk.bod','bod')+' '+eur(d.bod||0)+(d.inruil?' · '+T('vk.inruil','inruil')+' '+esc([d.inruil.merk,d.inruil.model].filter(Boolean).join(' ')):'')+(d.concierge?' · '+T('vk.concierge','concierge')+' '+esc(d.adres||''):'')) : (d.wens?esc(d.wens):T('vk.proefrit','proefrit'))+(d.moment?' · '+esc(d.moment):''))+'</div>'+
      '<div class="s-1stuony">'+acties+'<button class="js-vkact s-1gth2jo" data-vkact="'+d.ref+'" data-act="afwijs">'+T('vk.afwijs','Afwijzen')+'</button></div></div>';
  }
  function vkForm(brandstoffen){
    const el = $('#vkForm'); if (!el) return; const a = vkAutoBewerk || {};
    el.innerHTML = '<div class="s-1ejt61w">'+
      '<div class="row-gap"><input id="vkMerk" class="st-in h-flex1" placeholder="'+T('vk.f.merk','Merk')+'" value="'+esc(a.merk||'')+'"><input id="vkModel" class="st-in h-flex1" placeholder="'+T('vk.f.model','Model')+'" value="'+esc(a.model||'')+'"></div>'+
      '<div class="row-gap"><input id="vkJaar" class="st-in h-flex1" type="number" placeholder="'+T('vk.f.jaar','Jaar')+'" value="'+(a.jaar||'')+'"><input id="vkKm" class="st-in h-flex1" type="number" placeholder="'+T('vk.f.km','Km')+'" value="'+(a.km!=null?a.km:'')+'"><input id="vkPrijs" class="st-in h-flex1" type="number" placeholder="'+T('vk.f.prijs','Prijs €')+'" value="'+(a.prijs!=null?a.prijs:'')+'"></div>'+
      '<div class="row-gap"><select id="vkBr" class="st-in h-flex1">'+(brandstoffen||['Benzine']).map(b=>'<option'+(a.brandstof===b?' selected':'')+'>'+esc(b)+'</option>').join('')+'</select><input id="vkPk" class="st-in h-flex1" type="number" placeholder="'+T('vk.f.pk','Pk')+'" value="'+(a.vermogenPk||'')+'"><input id="vkGar" class="st-in h-flex1" type="number" placeholder="'+T('vk.f.garantie','Garantie mnd')+'" value="'+(a.garantieMnd!=null?a.garantieMnd:12)+'"></div>'+
      '<input id="vkHist" class="st-in s-186m9vs" placeholder="'+T('vk.f.historie','Historie / bijzonderheden')+'" value="'+esc(a.historie||'')+'">'+
      '<label class="s-1odxoez"><input type="checkbox" id="vkVip"'+(a.vip?' checked':'')+'> '+T('vk.f.vip','VIP / exclusief (bovenaan)')+'</label>'+
      '<div class="s-1stu1of"><button id="vkSave" class="s-ytc7pj">'+T('vk.opslaan','Opslaan')+'</button>'+
      '<button id="vkCancel" class="s-1js1zvy">'+T('vk.annuleer','Annuleer')+'</button></div></div>';
    $('#vkCancel').addEventListener('click', () => { vkAutoBewerk = null; renderVerkoop(); });
    $('#vkSave').addEventListener('click', async () => {
      const body = { id:a.id, merk:$('#vkMerk').value.trim(), model:$('#vkModel').value.trim(), jaar:$('#vkJaar').value, km:$('#vkKm').value,
        prijs:$('#vkPrijs').value, brandstof:$('#vkBr').value, vermogenPk:$('#vkPk').value, garantieMnd:$('#vkGar').value,
        historie:$('#vkHist').value.trim(), vip:$('#vkVip').checked };
      try { await API.call('/supplier/verkoop/auto', body); vkAutoBewerk = null; toast(T('vk.opgeslagen','Auto opgeslagen.')); renderVerkoop(); } catch(e){ toast(e.message); }
    });
  }


/* Een vrachtvolgcode bestaat alleen in dit dialoog zolang de expediteur haar
   bewust kopieert. De lijst, browseropslag en latere antwoorden krijgen haar
   nooit terug. De dialoog hoort bij de hele vrachtmodule, niet bij één kaart. */
  function vrToonCode(code, kop){
    if (!code) return;
    const oud = document.getElementById('vrCodeEenmalig'); if (oud) oud.remove();
    const laag = document.createElement('div'); laag.id = 'vrCodeEenmalig';
    laag.className = 'vr-code-laag';
    laag.innerHTML = '<div class="vr-code-kaart" role="dialog" aria-modal="true" aria-labelledby="vrCodeKop">'+
      '<b id="vrCodeKop">'+esc(kop)+'</b><p class="sub">'+T('vr.codeonce','Kopieer deze klantcode nu. RTG bewaart haar niet leesbaar en toont haar later niet opnieuw. De klant vult haar in op Mijn bestellingen, bij Zendingen.')+'</p>'+
      '<input id="vrVerseCode" class="st-in" readonly autocomplete="off" spellcheck="false">'+
      '<div class="vr-code-acties"><button class="obtn primary" data-vrcode-copy>'+T('vr.kopieer','Kopieer')+'</button><button class="obtn" data-vrcode-dicht>'+T('vr.sluit','Sluit')+'</button></div></div>';
    document.body.appendChild(laag);
    const invoer = laag.querySelector('#vrVerseCode'); invoer.value = code; invoer.focus(); invoer.select();
    laag.querySelector('[data-vrcode-copy]').addEventListener('click', () => {
      const klaar = () => toast(T('vr.gekopieerd','Volgcode gekopieerd.'));
      if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(code).then(klaar, () => invoer.select());
      else invoer.select();
    });
    laag.querySelector('[data-vrcode-dicht]').addEventListener('click', () => laag.remove());
    laag.addEventListener('keydown', e => { if (e.key === 'Escape') laag.remove(); });
  }

  // ---- vracht & expeditie: internationale zendingen over lucht, water en land ----
  /* Zonder pictogrammen: de gedeelde themalaag houdt lopende tekst bewust
     zakelijk (emoticons worden eruit geveegd), dus hier alleen woorden. */
  const VR_MOD = {
    lucht:       { label:'Lucht' },
    zee:         { label:'Zee' },
    binnenvaart: { label:'Binnenvaart' },
    weg:         { label:'Weg' },
    spoor:       { label:'Spoor' }
  };
  const VR_STATUS = { onderweg:'onderweg', douane:'bij de douane', aangekomen:'aangekomen', afgeleverd:'afgeleverd', geweigerd:'geweigerd', retour:'terug naar afzender' };
  let vrEtappes = [{ modaliteit:'weg', van:'', naar:'' }];

  function vrModOpties(gekozen){
    return Object.keys(VR_MOD).map(k => '<option value="'+k+'"'+(k===gekozen?' selected':'')+'>'+T('vr.mod.'+k, VR_MOD[k].label)+'</option>').join('');
  }
  function vrEtappeRijen(){
    return vrEtappes.map((e,i) =>
      '<div class="row-gap s-r32pz1">'+
      '<select class="st-in js-vrmod s-12baygy" data-i="'+i+'">'+vrModOpties(e.modaliteit)+'</select>'+
      '<input class="st-in js-vrvan h-flex1" data-i="'+i+'" placeholder="'+T('vr.et.van','Van (haven, airport, depot)')+'" value="'+escAttr(e.van)+'" maxlength="60">'+
      '<input class="st-in js-vrnaar h-flex1" data-i="'+i+'" placeholder="'+T('vr.et.naar','Naar')+'" value="'+escAttr(e.naar)+'" maxlength="60">'+
      (vrEtappes.length>1 ? '<button class="js-vretweg s-1jniys1" data-i="'+i+'" aria-label="'+T('vr.et.weg','Etappe weghalen')+'">✕</button>' : '')+
      '</div>').join('');
  }
/* De vrachtkaart met etappetijdlijn, documenten en klantcode-acties. */
  /* WAT DE ONTVANGER MELDDE en het antwoord erop (kern/vracht-ontvanger.js). De ontvanger
     leest elke tekst; de knop waarop u drukt is de keus. */
  const vrConcept = {};   // wat er getypt is, blijft staan als het bord opnieuw tekent
  function vrAntwoordVorm(z, uitleg, knoppen){
    return '<form data-vrant="'+z.id+'" class="h-mt50"><label class="sub">'+uitleg+'<textarea class="st-in" rows="2" maxlength="600" required>'+esc(vrConcept[z.id]||'')+'</textarea></label>'+
      '<div class="row-gap h-mt40">'+knoppen.map(k=>'<button class="obtn'+(k[2]||'')+'" type="submit" value="'+k[0]+'">'+k[1]+'</button>').join('')+'</div></form>';
  }
  const vrSchadeOpen = z => (z.schade||[]).some(s=>!s.antwoord);
  function vrOntvanger(z){
    const w = z.weigering, sch = z.schade || [];
    return (z.ontvanger ? '<div class="sub h-mt40">'+T('vr.volgt','Ontvanger met account')+': <b>'+esc(z.ontvanger.codenaam)+'</b>'+
        (w || sch.length ? '' : ' <button class="obtn" data-vrlos="'+z.id+'">'+T('vr.los','Loskoppelen')+'</button>')+'</div>' : '')+
      (w ? '<div class="sub h-mt40"><b>'+T('vr.geweigerd','Geweigerd')+':</b> '+esc(w.reden)+(w.antwoord ? '<br><b>'+T('vr.uwantwoord','Uw antwoord')+':</b> '+esc(w.antwoord) : '')+'</div>' : '')+
      sch.map(s=>'<div class="sub h-mt40"><b>'+T('vr.schade','Schade gemeld')+':</b> '+esc(s.tekst)+(s.antwoord ? '<br><b>'+T('vr.uwantwoord','Uw antwoord')+':</b> '+esc(s.antwoord) : '')+'</div>').join('')+
      (z.status==='geweigerd' ? vrAntwoordVorm(z, T('vr.antweiger','Uw antwoord aan de ontvanger'), [['opnieuw',T('vr.opnieuw','Opnieuw aanbieden'),' primary'],['retour',T('vr.retour','Terug naar afzender')]]) : '')+
      (vrSchadeOpen(z) ? vrAntwoordVorm(z, T('vr.antschade','Uw antwoord op de schademelding'), [['schade',T('vr.stuur','Antwoord versturen'),' primary']]) : '')+
      (z.status==='aangekomen' ? '<details class="h-mt40"><summary class="sub">'+T('vr.aandedeur','Ontvanger neemt het niet aan')+'</summary>'+vrAntwoordVorm(z, T('vr.waaromniet','Waarom niet?'), [['weigering',T('vr.legvast','Weigering vastleggen')]])+'</details>' : '');
  }
  function vrOntvangerBind(el){
    const doe = async (id, wat, tekst) => {
      try { await API.call('/supplier/vracht/antwoord', { id, wat, tekst, idem:RTGIdem('vracht-antwoord') }); delete vrConcept[id]; toast(T('vr.vast','Vastgelegd.')); renderVracht(); } catch(e){ toast(e.message); }
    };
    el.querySelectorAll('[data-vrant] textarea').forEach(t => t.addEventListener('input', () => { vrConcept[t.form.dataset.vrant] = t.value; }));
    el.querySelectorAll('[data-vrant]').forEach(f => f.addEventListener('submit', async e => {
      e.preventDefault();
      const knoppen = f.querySelectorAll('button'); knoppen.forEach(k => { k.disabled = true; });
      await doe(f.dataset.vrant, e.submitter.value, f.querySelector('textarea').value.trim());
      knoppen.forEach(k => { k.disabled = false; });
    }));
    el.querySelectorAll('[data-vrlos]').forEach(b => b.addEventListener('click', () => doe(b.dataset.vrlos, 'loskoppelen')));
  }
  function vrTijdlijn(z){
    return '<div class="vr-tijdlijn">'+z.etappes.map(e => {
      const stand = e.status==='bezig' ? ' bezig' : e.status==='klaar' ? ' klaar' : '';
      return '<span title="'+escAttr(e.document)+'" class="vr-etappe'+stand+'">'+
        T('vr.mod.'+e.modaliteit, VR_MOD[e.modaliteit].label)+' · '+esc(e.van)+' → '+esc(e.naar)+(e.status==='klaar'?' · '+T('vr.et.klaar','klaar'):e.status==='bezig'?' · '+T('vr.et.nu','nu'):'')+'</span>';
    }).join('')+'</div>';
  }
  function vrKaart(z){
    const docs = z.etappes.map(e => esc(e.document)).filter((v,i,a)=>a.indexOf(v)===i).join(' · ');
    let acties = '';
/* de statusknoppen van een vrachtzending */
    const toegang = z.volgtoegang || null;
    const actief = !!(toegang && toegang.stand === 'actief');
    const codeStand = actief
      ? T('vr.codeactief','Klantlink actief')+' · '+T('vr.tot','tot')+' '+new Date(toegang.expires_at).toLocaleDateString('nl-NL')+' · '+toegang.gebruik+'/'+toegang.max_gebruik+' '+T('vr.bekeken','keer bekeken')
      : T('vr.codegesloten','Geen actieve klantlink');
    if (z.status==='onderweg') acties += '<button data-vret="'+z.id+'" class="s-7o62ce">'+T('vr.etklaar','Etappe klaar')+'</button>';
    if (z.status==='douane') acties += '<button data-vrdouane="'+z.id+'" class="s-7o62ce">'+T('vr.douane','Douane heeft ingeklaard')+'</button>';
    if (z.status==='aangekomen') acties += '<button data-vraf="'+z.id+'" class="s-7o62ce">'+T('vr.afleveren','Afleveren')+'</button>';
    if (z.status!=='afgeleverd' && z.status!=='retour') acties += '<button data-vrmeld="'+z.id+'" class="s-1gth2jo">'+T('vr.melding','Melding')+'</button>';
    acties += '<button data-vrcode="'+z.id+'" data-vrcode-actief="'+(actief?'1':'0')+'" class="obtn">'+(actief?T('vr.codevernieuw','Nieuwe volgcode'):T('vr.codeuitgeven','Volgcode uitgeven'))+'</button>';
    if (actief) acties += '<button data-vrcode-weg="'+z.id+'" class="obtn warn">'+T('vr.codeintrek','Volgcode intrekken')+'</button>';
    return '<div class="' + (z.status==='afgeleverd' ? 's-1aizwhk' : 's-18tbc4') + '">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(z.ref)+' · '+esc(z.klant)+'</b>'+
      '<span class="s-1sa9p48">'+esc(T('vr.st.'+z.status, VR_STATUS[z.status]||z.status))+'</span></div>'+
      '<div class="sub">'+esc(z.inhoud)+' · '+z.gewichtKg.toLocaleString('nl-NL')+' kg · '+z.colli+' colli · '+esc(z.incoterm)+'</div>'+
      '<div class="sub">'+esc(z.van.plaats)+' ('+esc(z.van.land)+') → '+esc(z.naar.plaats)+' ('+esc(z.naar.land)+') · ETA '+esc(z.eta)+'</div>'+
      vrTijdlijn(z)+
      '<div class="sub h-mt40">'+T('vr.docs','Documenten')+': '+docs+' · '+esc(codeStand)+'</div>'+
      vrOntvanger(z)+
      (z.gebeurtenissen.length ? '<details class="h-mt35"><summary class="sub" style="cursor:pointer;">'+T('vr.logboek','Logboek')+' ('+z.gebeurtenissen.length+')</summary>'+
        z.gebeurtenissen.map(g=>'<div class="sub">'+new Date(g.at).toLocaleString('nl-NL')+' · '+esc(g.tekst)+'</div>').join('')+'</details>' : '')+
      (acties ? '<div class="s-1e47xc3">'+acties+'</div>' : '')+'</div>';
  }

  async function renderVracht(){
    const el = $('#vrWrap'); if (!el) return;
    if (!has('vracht')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/vracht'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    let h = '<div class="s-1ah2knl">'+
      [[k.onderweg, T('vr.k.onderweg','onderweg')],[k.douane, T('vr.k.douane','bij douane')],[k.afgeleverd, T('vr.k.af','afgeleverd')],[k.kilosOnderweg.toLocaleString('nl-NL')+' kg', T('vr.k.kg','onderweg in kilo’s')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';
    h += '<div class="sub h-mt50">'+T('vr.permod','Actieve etappes per modaliteit')+': '+Object.keys(VR_MOD).map(m=>T('vr.mod.'+m, VR_MOD[m].label)+' '+(k.perModaliteit[m]||0)).join(' · ')+'</div>';

    // nieuwe zending: klant, lading, herkomst/bestemming en de etappe-bouwer
    h += '<div class="st-sec h-mt100">'+T('vr.nieuw','Nieuwe zending')+'</div>'+
      '<div class="s-owx58s">'+
      '<div class="row-gap"><input id="vrKlant" class="st-in h-flex2" placeholder="'+T('vr.klant','Klant')+'" maxlength="60"><input id="vrInhoud" class="st-in s-1dzu8du" placeholder="'+T('vr.inhoud','Wat gaat er mee (lading)')+'" maxlength="120"></div>'+
      '<div class="row-gap h-mt40"><input id="vrGewicht" class="st-in h-flex1" type="number" min="1" placeholder="'+T('vr.gewicht','Gewicht (kg)')+'"><input id="vrColli" class="st-in h-flex1" type="number" min="1" placeholder="'+T('vr.colli','Colli')+'">'+
      '<select id="vrIncoterm" class="st-in h-flex1">'+(d.incoterms||[]).map(t=>'<option'+(t==='DAP'?' selected':'')+'>'+t+'</option>').join('')+'</select></div>'+
      '<div class="row-gap h-mt40"><input id="vrVanPlaats" class="st-in h-flex1" placeholder="'+T('vr.vanplaats','Van: plaats')+'" maxlength="60"><input id="vrVanLand" class="st-in h-flex1" placeholder="'+T('vr.vanland','Van: land')+'" maxlength="40"><input id="vrNaarPlaats" class="st-in h-flex1" placeholder="'+T('vr.naarplaats','Naar: plaats')+'" maxlength="60"><input id="vrNaarLand" class="st-in h-flex1" placeholder="'+T('vr.naarland','Naar: land')+'" maxlength="40"></div>'+
      '<div class="sub h-mt55">'+T('vr.route','De route, etappe voor etappe; het juiste vervoersdocument (AWB, B/L, CMR, CIM, CMNI) regelt de app per etappe:')+'</div>'+
      '<div id="vrEtappes">'+vrEtappeRijen()+'</div>'+
      '<div class="s-1stuony">'+
      '<button id="vrEtPlus" class="s-14oztf5">+ '+T('vr.etplus','Etappe')+'</button>'+
      '<button id="vrBoek" class="s-ytc7pj">'+T('vr.boek','Zending boeken')+'</button></div></div>';

    // de zendingen zelf: lopend eerst, afgeleverd inklapbaar
    const klaar = z => (z.status==='afgeleverd' || z.status==='retour') && !vrSchadeOpen(z);   // een open melding blijft in beeld
    const lopend = d.zendingen.filter(z=>!klaar(z)), af = d.zendingen.filter(klaar);
    h += '<div class="st-sec h-mt100">'+T('vr.lopend','Lopende zendingen')+'</div>';
    h += lopend.length ? lopend.map(vrKaart).join('') : '<p class="sub">'+T('vr.geen','Geen lopende zendingen.')+'</p>';
    if (af.length) h += '<details class="h-mt60"><summary class="sub" style="cursor:pointer;">'+T('vr.afgerond','Afgerond')+' ('+af.length+')</summary>'+af.map(vrKaart).join('')+'</details>';
    el.innerHTML = h;
    vrOntvangerBind(el);

    // de etappe-bouwer onthoudt wat er al getypt is voordat hij opnieuw tekent
    const leesEtappes = () => {
      el.querySelectorAll('.js-vrmod').forEach(x=>{ vrEtappes[+x.dataset.i].modaliteit = x.value; });
      el.querySelectorAll('.js-vrvan').forEach(x=>{ vrEtappes[+x.dataset.i].van = x.value; });
      el.querySelectorAll('.js-vrnaar').forEach(x=>{ vrEtappes[+x.dataset.i].naar = x.value; });
    };
    const bindEtWeg = () => { el.querySelectorAll('.js-vretweg').forEach(b => b.addEventListener('click', () => { leesEtappes(); vrEtappes.splice(+b.dataset.i,1); $('#vrEtappes').innerHTML = vrEtappeRijen(); bindEtWeg(); })); };
    bindEtWeg();
    const plus = el.querySelector('#vrEtPlus'); if (plus) plus.addEventListener('click', () => {
      leesEtappes();
      if (vrEtappes.length>=8) { toast(T('vr.max8','Tot 8 etappes per zending.')); return; }
      vrEtappes.push({ modaliteit:'weg', van:'', naar:'' }); $('#vrEtappes').innerHTML = vrEtappeRijen(); bindEtWeg();
    });
    const boek = el.querySelector('#vrBoek'); if (boek) boek.addEventListener('click', async () => {
      leesEtappes();
      try {
        const d = await API.call('/supplier/vracht/maak', {
          idem: RTGIdem('vracht-maak'),
          klant: $('#vrKlant').value, inhoud: $('#vrInhoud').value, gewichtKg: $('#vrGewicht').value, colli: $('#vrColli').value,
          incoterm: $('#vrIncoterm').value,
          van: { plaats: $('#vrVanPlaats').value, land: $('#vrVanLand').value },
          naar: { plaats: $('#vrNaarPlaats').value, land: $('#vrNaarLand').value },
          etappes: vrEtappes
        });
        vrEtappes = [{ modaliteit:'weg', van:'', naar:'' }];
        vrToonCode(d.zending && d.zending.volgcode, T('vr.codekopnieuw','Nieuwe volgcode voor de klant'));
        toast(T('vr.geboekt','Zending geboekt; de eerste etappe loopt.')); renderVracht();
      } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-vret]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/vracht/etappe', { id:b.dataset.vret, idem:RTGIdem('vracht-etappe') }); renderVracht(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-vrdouane]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/vracht/douane', { id:b.dataset.vrdouane, idem:RTGIdem('vracht-douane') }); renderVracht(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-vraf]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/vracht/afleveren', { id:b.dataset.vraf, idem:RTGIdem('vracht-afleveren') }); toast(''+T('vr.klaar','Afgeleverd en getekend.')); renderVracht(); } catch(e){ toast(e.message); } }));
/* een melding in het vrachtlogboek */
    el.querySelectorAll('[data-vrmeld]').forEach(b => b.addEventListener('click', async () => {
      const t = prompt(T('vr.meldvraag','Korte melding voor het logboek (de klant ziet dit op de volgcode):')); if (!t) return;
      try { await API.call('/supplier/vracht/melding', { id:b.dataset.vrmeld, tekst:t, idem:RTGIdem('vracht-melding') }); renderVracht(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-vrcode]').forEach(b => b.addEventListener('click', async () => {
      if (b.dataset.vrcodeActief === '1' && !confirm(T('vr.codevervangvraag','De huidige klantcode wordt direct onbruikbaar. Een nieuwe uitgeven?'))) return;
      try {
        const d = await API.call('/supplier/vracht/volgcode/roteer', { id:b.dataset.vrcode, idem:RTGIdem('vracht-code') });
        vrToonCode(d.zending && d.zending.volgcode, T('vr.codekopvernieuw','Vernieuwde volgcode voor de klant'));
        renderVracht();
      } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-vrcode-weg]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm(T('vr.codeintrekvraag','Deze klantcode direct intrekken?'))) return;
      try { await API.call('/supplier/vracht/volgcode/intrek', { id:b.dataset.vrcodeWeg, reden:'ingetrokken vanuit vrachtbeheer' }); renderVracht(); }
      catch(e){ toast(e.message); }
    }));
  }

  // ---- het kantoorgebouw (RTG Enterprise): het hele huis op een scherm ----
  const GB_MELD = { schoonmaak: 'Schoonmaak', onderhoud: 'Onderhoud', catering: 'Catering' };
  const GB_JET = { concierge: 'Concierge', chauffeur: 'Chauffeur', 'jet-transfer': 'Jet-transfer', lounge: 'Executive lounge' };

  function gbKnop(attr, id, tekst, goud){
    return '<button '+attr+'="'+id+'" style="'+(goud?'background:var(--gold);color:#000;border:none;':'background:none;border:1px solid var(--line);color:var(--soft);')+'border-radius:0;padding:0.35rem 0.7rem;font-family:inherit;font-size:0.72rem;'+(goud?'font-weight:600;':'')+'">'+tekst+'</button>';
  }
  async function renderGebouw(){
    const el = $('#gebWrap'); if (!el) return;
    if (!has('gebouw')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/gebouw'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    let h = '<div class="s-1ah2knl">'+
      [[k.huurders, T('gb.k.huurders','huurders')],[k.bezetting+'%', T('gb.k.bezetting','bezetting')],[k.zalenVandaag, T('gb.k.zalen','zalen vandaag')],[k.openMeldingen, T('gb.k.meld','open meldingen')],[k.bezoekersBinnen, T('gb.k.binnen','bezoekers binnen')],[k.jetsetOpen, T('gb.k.jetset','jetset open')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // de stapeling: huurders per verdieping, van boven naar beneden
    h += '<div class="st-sec h-mt100">'+T('gb.toren',(d.naam||'De toren')+(d.vloeren ? ' · '+d.vloeren+' verdiepingen' : ''))+'</div>';
    h += d.huurders.map(x => '<div class="s-15d06p3">'+
      '<span class="sub" style="flex:0 0 5.5rem;">'+T('gb.verd','verdieping')+' '+x.verdiepingen.join(' + ')+'</span><b class="s-1q6kbkp">'+esc(x.naam)+'</b><span class="sub">'+x.badges+' '+T('gb.passen','passen')+'</span></div>').join('');

    // vergaderzalen: boeken zonder dubbele boekingen
    h += '<div class="st-sec h-mt100">'+T('gb.zalen','Vergaderzalen')+'</div>'+
      '<div class="s-owx58s">'+
      '<div class="row-gap"><select id="gbZaal" class="st-in h-flex2">'+d.zalen.map(z=>'<option value="'+z.id+'">'+esc(z.naam)+' · vd '+z.verdieping+' · '+z.capaciteit+'p · '+eur(z.uurprijs)+'/u</option>').join('')+'</select>'+
      '<input id="gbHuurder" class="st-in h-flex2" placeholder="'+T('gb.huurder','Huurder')+'" maxlength="60"></div>'+
      '<div class="row-gap h-mt40"><input id="gbDatum" class="st-in h-flex1" type="date"><input id="gbVan" class="st-in h-flex1" type="time"><input id="gbTot" class="st-in h-flex1" type="time">'+
      '<button id="gbBoek" class="s-ytc7pj">'+T('gb.boek','Boek')+'</button></div>'+
      ((d.boekingen||[]).length ? d.boekingen.slice(0,8).map(b=>'<div class="sub h-mt35">'+esc(b.datum)+' '+esc(b.van)+' tot '+esc(b.tot)+' · '+esc(b.zaal)+' · '+esc(b.huurder)+' · '+eur(b.prijs)+' <button data-gbzweg="'+b.id+'" class="s-1c3qrvd">✕</button></div>').join('') : '<p class="sub h-mt40">'+T('gb.geenboek','Nog geen boekingen.')+'</p>')+'</div>';

    // receptie: de bezoekersstroom
    h += '<div class="st-sec h-mt100">'+T('gb.receptie','Receptie · bezoekers')+'</div>'+
      '<div class="row-gap"><input id="gbBezNaam" class="st-in h-flex2" placeholder="'+T('gb.bez.naam','Naam bezoeker')+'" maxlength="60"><input id="gbBezVoor" class="st-in h-flex2" placeholder="'+T('gb.bez.voor','Voor welke huurder')+'" maxlength="60"><button id="gbBezMeld" class="s-ytc7pj">'+T('gb.bez.meld','Aanmelden')+'</button></div>';
    h += (d.bezoekers||[]).slice(0,8).map(b=>'<div class="s-57bs1i">'+
      '<b class="s-1q6kbkp">'+esc(b.naam)+'</b><span class="sub">'+esc(b.voorWie)+' · '+esc(b.status)+(b.badge?' · '+esc(b.badge):'')+'</span>'+
      (b.status==='verwacht'?gbKnop('data-gbbin', b.id, T('gb.bez.binnen','Binnen'), true):b.status==='binnen'?gbKnop('data-gbweg', b.id, T('gb.bez.weg','Vertrokken')):'')+'</div>').join('') || '<p class="sub">'+T('gb.bez.geen','Nog geen bezoekers aangemeld.')+'</p>';

    // facilitair: meldingen door het gebouw
    h += '<div class="st-sec h-mt100">'+T('gb.fac','Facilitair · meldingen')+'</div>'+
      '<div class="row-gap"><select id="gbMSoort" class="st-in h-flex1">'+Object.keys(GB_MELD).map(s=>'<option value="'+s+'">'+GB_MELD[s]+'</option>').join('')+'</select>'+
      '<input id="gbMVerd" class="st-in s-12b8eiu" type="number" min="1" max="'+(d.vloeren||1)+'" placeholder="'+T('gb.m.verd','Verd.')+'"><input id="gbMTekst" class="st-in s-1dzu8du" placeholder="'+T('gb.m.tekst','Wat is er nodig?')+'" maxlength="160"><button id="gbMeld" class="s-ytc7pj">'+T('gb.m.meld','Meld')+'</button></div>';
    h += (d.meldingen||[]).filter(m=>m.status!=='klaar').map(m=>'<div class="s-57bs1i">'+
      '<span class="sub" style="flex:0 0 7rem;">'+GB_MELD[m.soort]+' · vd '+m.verdieping+'</span><b class="s-1q6iem4">'+esc(m.tekst)+'</b><span class="sub">'+esc(m.status)+'</span>'+
      (m.status==='open'?gbKnop('data-gbmb', m.id, T('gb.m.pak','Oppakken'), true):gbKnop('data-gbmk', m.id, T('gb.m.klaar','Klaar'), true))+'</div>').join('') || '<p class="sub">'+T('gb.m.geen','Geen open meldingen; het huis is op orde.')+'</p>';

    // valet + de jetset-laag
    h += '<div class="st-sec h-mt100">'+T('gb.jetset','Valet en de jetset-diensten')+'</div>'+
      '<div class="row-gap"><input id="gbValetWie" class="st-in h-flex2" placeholder="'+T('gb.valet.wie','Valet: voor wie?')+'" maxlength="60"><button id="gbValet" class="s-1kjog3n">'+T('gb.valet.vraag','Wagen voorrijden')+'</button></div>';
    h += (d.valet||[]).filter(v=>v.status!=='klaar').map(v=>'<div class="sub" style="padding:0.3rem 0;">'+esc(v.wie)+' · '+esc(v.wagen)+' · '+esc(v.status)+' '+
      (v.status==='gevraagd'?gbKnop('data-gbvv', v.id, T('gb.valet.voor','Voorgereden'), true):gbKnop('data-gbvk', v.id, T('gb.valet.klaar','Klaar'), true))+'</div>').join('');
    h += '<div class="row-gap h-mt50"><select id="gbJSoort" class="st-in h-flex1">'+Object.keys(GB_JET).map(s=>'<option value="'+s+'">'+GB_JET[s]+'</option>').join('')+'</select>'+
      '<input id="gbJVoor" class="st-in h-flex1" placeholder="'+T('gb.j.voor','Voor wie')+'" maxlength="60"><input id="gbJWens" class="st-in s-1dzu8du" placeholder="'+T('gb.j.wens','De wens (bijv. wagen naar Schiphol om 16:00)')+'" maxlength="160"><button id="gbJVraag" class="s-ytc7pj">'+T('gb.j.vraag','Vraag aan')+'</button></div>';
    h += (d.jetset||[]).map(j=>'<div class="' + (j.status==='afgerond' ? 's-q8bqou' : 's-dbavhu') + '">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+GB_JET[j.soort]+' · '+esc(j.voorWie)+'</b><span class="sub">'+esc(j.status)+'</span></div>'+
      '<div class="sub">'+esc(j.wens)+' · '+esc(j.moment)+(j.notitie?' · '+esc(j.notitie):'')+'</div>'+
      (j.status!=='afgerond'?'<div class="s-1stuony">'+
        (j.status==='aangevraagd'?gbKnop('data-gbjb', j.id, T('gb.j.bevestig','Bevestig'), true):'')+gbKnop('data-gbja', j.id, T('gb.j.afgerond','Afgerond'))+'</div>':'')+'</div>').join('');
    h += '<p class="sub h-mt50">'+T('gb.j.regel','Een jet-transfer is een dienstverzoek aan RTG Aviation; de concierge bevestigt pas na overleg, nooit vanzelf.')+'</p>';
    el.innerHTML = h;
/* het gebouwbeheer: de knoppen en hun acties */
    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderGebouw(); } catch(e){ toast(e.message); }
    }));
    const bind3 = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    bind3('gbBoek', async () => { try { await API.call('/supplier/gebouw/zaal', { zaalId: $('#gbZaal').value, huurder: $('#gbHuurder').value, datum: $('#gbDatum').value, van: $('#gbVan').value, tot: $('#gbTot').value }); toast(T('gb.geboekt','Zaal geboekt.')); renderGebouw(); } catch(e){ toast(e.message); } });
    bind3('gbBezMeld', async () => { try { await API.call('/supplier/gebouw/bezoeker', { naam: $('#gbBezNaam').value, voorWie: $('#gbBezVoor').value }); renderGebouw(); } catch(e){ toast(e.message); } });
    bind3('gbMeld', async () => { try { await API.call('/supplier/gebouw/melding', { soort: $('#gbMSoort').value, verdieping: $('#gbMVerd').value, tekst: $('#gbMTekst').value }); renderGebouw(); } catch(e){ toast(e.message); } });
    bind3('gbValet', async () => { try { await API.call('/supplier/gebouw/valet', { wie: $('#gbValetWie').value }); renderGebouw(); } catch(e){ toast(e.message); } });
    bind3('gbJVraag', async () => { try { await API.call('/supplier/gebouw/jetset', { soort: $('#gbJSoort').value, voorWie: $('#gbJVoor').value, wens: $('#gbJWens').value }); renderGebouw(); } catch(e){ toast(e.message); } });
    doe('data-gbzweg', '/supplier/gebouw/zaal/weg', ds => ({ id: ds.gbzweg }));
    doe('data-gbbin', '/supplier/gebouw/bezoeker/status', ds => ({ id: ds.gbbin, status: 'binnen' }));
    doe('data-gbweg', '/supplier/gebouw/bezoeker/status', ds => ({ id: ds.gbweg, status: 'vertrokken' }));
    doe('data-gbmb', '/supplier/gebouw/melding/status', ds => ({ id: ds.gbmb, status: 'bezig' }));
    doe('data-gbmk', '/supplier/gebouw/melding/status', ds => ({ id: ds.gbmk, status: 'klaar' }));
    doe('data-gbvv', '/supplier/gebouw/valet/status', ds => ({ id: ds.gbvv, status: 'voorgereden' }));
    doe('data-gbvk', '/supplier/gebouw/valet/status', ds => ({ id: ds.gbvk, status: 'klaar' }));
    doe('data-gbjb', '/supplier/gebouw/jetset/status', ds => ({ id: ds.gbjb, status: 'bevestigd' }));
    doe('data-gbja', '/supplier/gebouw/jetset/status', ds => ({ id: ds.gbja, status: 'afgerond' }));
    // RTG Enterprise (losse scripts): 3D-toren + contracten/leads/energie en het hele pand
    const geCtx = { api: (p, b2) => API.call(p, b2), T, esc, toast, eur, d };
    if (window.RTGZaakGebouw) RTGZaakGebouw.bind(el, geCtx);
    if (window.RTGZaakPand) RTGZaakPand.bind(el, geCtx);
  }

  // ---- de golf- en countryclub: teetimes, pro's, wedstrijden, baanstatus ----
  function clKnop(attr, id, tekst, goud){
    return '<button '+attr+'="'+id+'" style="'+(goud?'background:var(--gold);color:#000;border:none;':'background:none;border:1px solid var(--line);color:var(--soft);')+'border-radius:0;padding:0.35rem 0.7rem;font-family:inherit;font-size:0.72rem;'+(goud?'font-weight:600;':'')+'">'+tekst+'</button>';
  }
  async function renderGolf(){
    const el = $('#golfWrap'); if (!el) return;
    if (!has('golf')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/golf'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    let h = '<div class="s-1ah2knl">'+
      [[k.teetimesVandaag, T('golf.k.tee','flights vandaag')],[k.spelersVandaag, T('golf.k.spelers','spelers vandaag')],[k.lessenOpen, T('golf.k.les','lessen open')],[k.inschrijvingen, T('golf.k.wed','wedstrijd-inschrijvingen')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // de baan zelf: status van de greenkeeper
    h += '<div class="st-sec h-mt100">'+esc(d.naam)+' · '+d.holes+' holes · par '+d.par+'</div>'+
      '<div class="row-gap s-18e5kwn"><span class="sub h-flex1">'+T('golf.baan','Baanstatus')+': <b>'+esc(d.baanStatus)+'</b> · greenfee '+inEur(d.greenfee)+' '+T('golf.pp','p.p.')+'</span>'+
      ['open','onderhoud','gesloten'].filter(s=>s!==d.baanStatus).map(s=>clKnop('data-gfbaan', s, s)).join(' ')+'</div>';

    // teetimes: een flight boeken zonder dubbele starttijden
    h += '<div class="st-sec h-mt100">'+T('golf.tee','Teetimes')+'</div>'+
      '<div class="s-owx58s">'+
      '<div class="row-gap"><input id="gfNaam" class="st-in h-flex2" placeholder="'+T('golf.tee.naam','Naam flight')+'" maxlength="60"><select id="gfSpelers" class="st-in s-12b91id">'+[1,2,3,4].map(n=>'<option value="'+n+'"'+(n===2?' selected':'')+'>'+n+' '+(n===1?T('golf.speler','speler'):T('golf.spelers','spelers'))+'</option>').join('')+'</select></div>'+
      '<div class="row-gap h-mt40"><input id="gfDatum" class="st-in h-flex1" type="date"><input id="gfTijd" class="st-in h-flex1" type="time">'+
      '<button id="gfBoek" class="s-ytc7pj">'+T('golf.boek','Boek')+'</button></div>'+
      ((d.teetimes||[]).length ? d.teetimes.slice(0,10).map(t=>'<div class="sub h-mt35">'+esc(t.datum)+' '+esc(t.tijd)+' · '+esc(t.naam)+' · '+t.spelers+' '+T('golf.spelers','spelers')+' · '+eur(t.prijs)+' <button data-gfweg="'+t.id+'" class="s-1c3qrvd">✕</button></div>').join('') : '<p class="sub h-mt40">'+T('golf.geen','De tee sheet is nog leeg.')+'</p>')+'</div>';

    // de pro's: lessen boeken
    h += '<div class="st-sec h-mt100">'+T('golf.pros','De pro\'s · lessen')+'</div>'+
      '<div class="row-gap"><select id="gfPro" class="st-in h-flex2">'+d.pros.map(p=>'<option value="'+p.id+'">'+esc(p.naam)+' · '+esc(p.les)+' · '+eur(p.prijs)+'</option>').join('')+'</select>'+
      '<input id="gfLesNaam" class="st-in h-flex2" placeholder="'+T('golf.les.naam','Voor wie')+'" maxlength="60"></div>'+
      '<div class="row-gap h-mt40"><input id="gfLesDatum" class="st-in h-flex1" type="date"><input id="gfLesTijd" class="st-in h-flex1" type="time">'+
      '<button id="gfLes" class="s-ytc7pj">'+T('golf.les.boek','Plan les')+'</button></div>';
    h += (d.lessen||[]).map(l=>'<div class="s-57bs1i">'+
      '<b class="s-1q6kbkp">'+esc(l.naam)+'</b><span class="sub">'+esc(l.pro)+' · '+esc(l.datum)+' '+esc(l.tijd)+' · '+eur(l.prijs)+'</span>'+clKnop('data-gflk', l.id, T('golf.les.klaar','Gegeven'), true)+'</div>').join('') || '<p class="sub">'+T('golf.les.geen','Geen lessen gepland.')+'</p>';

    // wedstrijden: de maandbeker
    h += '<div class="st-sec h-mt100">'+T('golf.wed','Wedstrijden')+'</div>';
    h += d.wedstrijden.map(w=>'<div class="s-q8bqou">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(w.naam)+' · '+esc(w.datum)+'</b><span class="sub">'+esc(w.vorm)+' · '+w.inschrijvingen.length+' '+T('golf.van','van')+' '+w.max+'</span></div>'+
      (w.inschrijvingen.length?'<div class="sub h-mt30">'+w.inschrijvingen.slice(0,12).map(i=>esc(i.naam)+(i.handicap!=null?' (hcp '+i.handicap+')':'')).join(' · ')+'</div>':'')+
      '<div class="row-gap h-mt45"><input data-gfwn="'+w.id+'" class="st-in h-flex2" placeholder="'+T('golf.wed.naam','Naam speler')+'" maxlength="60"><input data-gfwh="'+w.id+'" class="st-in s-12b8eiu" type="number" step="0.1" placeholder="hcp">'+
      '<button data-gfwin="'+w.id+'" class="s-ytc7pj">'+T('golf.wed.in','Schrijf in')+'</button></div></div>').join('');
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderGolf(); } catch(e){ toast(e.message); }
    }));
    const bind4 = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    bind4('gfBoek', async () => { try { await API.call('/supplier/golf/tee', { naam: $('#gfNaam').value, spelers: $('#gfSpelers').value, datum: $('#gfDatum').value, tijd: $('#gfTijd').value }); toast(T('golf.geboekt','Teetime geboekt.')); renderGolf(); } catch(e){ toast(e.message); } });
    bind4('gfLes', async () => { try { await API.call('/supplier/golf/les', { proId: $('#gfPro').value, naam: $('#gfLesNaam').value, datum: $('#gfLesDatum').value, tijd: $('#gfLesTijd').value }); renderGolf(); } catch(e){ toast(e.message); } });
/* de golfbaan: status en de winkel */
    el.querySelectorAll('[data-gfbaan]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/golf/baan', { status: b.dataset.gfbaan }); renderGolf(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-gfwin]').forEach(b => b.addEventListener('click', async () => {
      const w = b.dataset.gfwin;
      try { await API.call('/supplier/golf/wedstrijd/in', { wedstrijdId: w, naam: el.querySelector('[data-gfwn="'+w+'"]').value, handicap: el.querySelector('[data-gfwh="'+w+'"]').value }); renderGolf(); } catch(e){ toast(e.message); }
    }));
    doe('data-gfweg', '/supplier/golf/tee/weg', ds => ({ id: ds.gfweg }));
    doe('data-gflk', '/supplier/golf/les/klaar', ds => ({ id: ds.gflk }));
  }

  // ---- de sport- en fitnessclub: leden, check-in, lessen, banen, PT ----
  async function renderFitclub(){
    const el = $('#fitWrap'); if (!el) return;
    if (!has('fitclub')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/fitclub'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    let h = '<div class="s-1ah2knl">'+
      [[k.leden, T('fit.k.leden','leden')],[k.binnenNu, T('fit.k.binnen','nu binnen')],[k.checkinsVandaag, T('fit.k.check','check-ins vandaag')],[k.lesplekkenVrij, T('fit.k.plek','lesplekken vrij')],[k.banenVandaag, T('fit.k.baan','banen vandaag')],[k.ptOpen, T('fit.k.pt','PT open')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // de receptie: leden en check-in
    h += '<div class="st-sec h-mt100">'+T('fit.leden','Leden · check-in')+'</div>'+
      '<div class="row-gap"><input id="ftNaam" class="st-in h-flex2" placeholder="'+T('fit.lid.naam','Naam nieuw lid')+'" maxlength="60"><select id="ftSoort" class="st-in h-flex1">'+Object.keys(d.lidSoorten).map(s=>'<option value="'+s+'">'+s+' · '+eur(d.lidSoorten[s])+'</option>').join('')+'</select>'+
      '<button id="ftLid" class="s-ytc7pj">'+T('fit.lid.maak','Schrijf in')+'</button></div>';
    h += (d.leden||[]).slice(0,10).map(l=>'<div class="s-57bs1i">'+
      '<b class="s-1q6kbkp">'+esc(l.naam)+'</b><span class="sub">'+esc(l.pas)+' · '+esc(l.soort)+' · '+(l.binnen?T('fit.binnen','binnen'):T('fit.buiten','buiten'))+'</span>'+
      (l.binnen?clKnop('data-ftuit', l.id, T('fit.uit','Check uit')):clKnop('data-ftin', l.id, T('fit.in','Check in'), true))+'</div>').join('');

    // groepslessen met capaciteit
    h += '<div class="st-sec h-mt100">'+T('fit.lessen','Groepslessen vandaag')+'</div>';
    h += d.lessen.map(l=>'<div class="s-q8bqou">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(l.naam)+' · '+esc(l.tijd)+'</b><span class="sub">'+l.deelnemers.length+' '+T('golf.van','van')+' '+l.capaciteit+'</span></div>'+
      (l.deelnemers.length?'<div class="sub h-mt30">'+l.deelnemers.slice(0,12).map(esc).join(' · ')+'</div>':'')+
      '<div class="row-gap h-mt45"><input data-ftln="'+l.id+'" class="st-in h-flex2" placeholder="'+T('fit.les.naam','Naam deelnemer')+'" maxlength="60">'+
      '<button data-ftlin="'+l.id+'" class="s-ytc7pj">'+T('fit.les.in','Meld aan')+'</button></div></div>').join('');

    // padel- en tennisbanen zonder dubbele boekingen
    h += '<div class="st-sec h-mt100">'+T('fit.banen','Banen')+' · '+inEur(d.baanUurprijs)+' '+T('fit.peruur','per uur')+'</div>'+
      '<div class="s-owx58s">'+
      '<div class="row-gap"><select id="ftBaan" class="st-in h-flex2">'+d.banen.map(b=>'<option value="'+b.id+'">'+esc(b.naam)+'</option>').join('')+'</select>'+
      '<input id="ftBNaam" class="st-in h-flex2" placeholder="'+T('fit.baan.naam','Op naam van')+'" maxlength="60"></div>'+
      '<div class="row-gap h-mt40"><input id="ftBDatum" class="st-in h-flex1" type="date"><input id="ftBVan" class="st-in h-flex1" type="time"><input id="ftBTot" class="st-in h-flex1" type="time">'+
      '<button id="ftBBoek" class="s-ytc7pj">'+T('golf.boek','Boek')+'</button></div>'+
      ((d.baanboekingen||[]).length ? d.baanboekingen.slice(0,8).map(b=>'<div class="sub h-mt35">'+esc(b.datum)+' '+esc(b.van)+' tot '+esc(b.tot)+' · '+esc(b.baan)+' · '+esc(b.naam)+' · '+eur(b.prijs)+'</div>').join('') : '<p class="sub h-mt40">'+T('fit.baan.geen','Nog geen baanboekingen.')+'</p>')+'</div>';

    // personal training: aanvragen en inplannen
    h += '<div class="st-sec h-mt100">'+T('fit.pt','Personal training')+'</div>'+
      '<div class="row-gap"><input id="ftPtNaam" class="st-in h-flex1" placeholder="'+T('fit.pt.naam','Wie wil trainen')+'" maxlength="60"><input id="ftPtDoel" class="st-in h-flex2" placeholder="'+T('fit.pt.doel','Het doel (bijv. marathon in oktober)')+'" maxlength="160">'+
      '<button id="ftPt" class="s-ytc7pj">'+T('fit.pt.vraag','Vraag aan')+'</button></div>';
    h += (d.pt||[]).map(p=>'<div class="s-57bs1i">'+
      '<b class="s-1q6kbkp">'+esc(p.naam)+'</b><span class="sub">'+esc(p.doel)+' · '+esc(p.status)+'</span>'+
      (p.status==='aangevraagd'?clKnop('data-ftpi', p.id, T('fit.pt.plan','Ingepland'), true):p.status==='ingepland'?clKnop('data-ftpa', p.id, T('fit.pt.klaar','Afgerond')):'')+'</div>').join('');
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderFitclub(); } catch(e){ toast(e.message); }
    }));
    const bind5 = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    bind5('ftLid', async () => { try { await API.call('/supplier/fitclub/lid', { naam: $('#ftNaam').value, soort: $('#ftSoort').value }); toast(T('fit.lid.klaar','Lid ingeschreven; de clubpas ligt klaar.')); renderFitclub(); } catch(e){ toast(e.message); } });
    bind5('ftBBoek', async () => { try { await API.call('/supplier/fitclub/baan', { baanId: $('#ftBaan').value, naam: $('#ftBNaam').value, datum: $('#ftBDatum').value, van: $('#ftBVan').value, tot: $('#ftBTot').value }); renderFitclub(); } catch(e){ toast(e.message); } });
    bind5('ftPt', async () => { try { await API.call('/supplier/fitclub/pt', { naam: $('#ftPtNaam').value, doel: $('#ftPtDoel').value }); renderFitclub(); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-ftlin]').forEach(b => b.addEventListener('click', async () => {
      const l = b.dataset.ftlin;
      try { await API.call('/supplier/fitclub/les/in', { lesId: l, naam: el.querySelector('[data-ftln="'+l+'"]').value }); renderFitclub(); } catch(e){ toast(e.message); }
    }));
    doe('data-ftin', '/supplier/fitclub/checkin', ds => ({ id: ds.ftin }));
    doe('data-ftuit', '/supplier/fitclub/checkout', ds => ({ id: ds.ftuit }));
    doe('data-ftpi', '/supplier/fitclub/pt/status', ds => ({ id: ds.ftpi, status: 'ingepland' }));
    doe('data-ftpa', '/supplier/fitclub/pt/status', ds => ({ id: ds.ftpa, status: 'afgerond' }));
  }

  // ---- de beauty-salon en barbier: stoelen, agenda en de walk-in rij ----
  function vzKnop(attr, id, tekst, goud){
    return '<button '+attr+'="'+id+'" style="'+(goud?'background:var(--gold);color:#000;border:none;':'background:none;border:1px solid var(--line);color:var(--soft);')+'border-radius:0;padding:0.35rem 0.7rem;font-family:inherit;font-size:0.72rem;'+(goud?'font-weight:600;':'')+'">'+tekst+'</button>';
  }
  const vzGoud = 'background:var(--gold);color:#000;border:none;border-radius:0;padding:0.45rem;font-weight:600;font-family:inherit;';
  async function renderBeauty(){
    const el = $('#beautyWrap'); if (!el) return;
    if (!has('beauty')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/beauty'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
/* de kengetallen van een beautysalon */
    let h = '<div class="s-1ah2knl">'+
      [[k.afsprakenVandaag, T('bs.k.af','afspraken vandaag')],[k.wachtenden, T('bs.k.wacht','in de wachtrij')],[k.inDeStoel, T('bs.k.stoel','in de stoel')],[eur(k.omzetVandaag), T('bs.k.omzet','omzet vandaag')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // de agenda: behandeling op de juiste stoel, zonder dubbele bezetting
    h += '<div class="st-sec h-mt100">'+T('bs.agenda','De agenda')+'</div>'+
      '<div class="s-owx58s">'+
      '<div class="row-gap"><select id="bsBeh" class="st-in h-flex2">'+d.behandelingen.map(b=>'<option value="'+b.id+'">'+esc(b.naam)+' · '+b.duurMin+' min · '+eur(b.prijs)+'</option>').join('')+'</select>'+
      '<select id="bsStoel" class="st-in h-flex2">'+d.stoelen.map(s=>'<option value="'+s.id+'">'+esc(s.naam)+'</option>').join('')+'</select></div>'+
      '<div class="row-gap h-mt40"><input id="bsNaam" class="st-in h-flex2" placeholder="'+T('bs.naam','Op naam van')+'" maxlength="60"><input id="bsDatum" class="st-in h-flex1" type="date"><input id="bsTijd" class="st-in h-flex1" type="time">'+
      '<button id="bsBoek" style="flex:1;'+vzGoud+'">'+T('bs.boek','Boek')+'</button></div>'+
      ((d.afspraken||[]).length ? d.afspraken.slice(0,10).map(a=>'<div class="sub h-mt35">'+esc(a.datum)+' '+esc(a.van)+' tot '+esc(a.tot)+' · '+esc(a.stoel)+' · '+esc(a.naam)+' · '+esc(a.behandeling)+' · '+eur(a.prijs)+' '+
        (a.status==='gepland'?vzKnop('data-bsk', a.id, T('bs.klaar','Klaar'), true)+' '+vzKnop('data-bsw', a.id, T('bs.weg','Weg')):'· '+esc(a.status))+'</div>').join('') : '<p class="sub h-mt40">'+T('bs.geen','De agenda is nog leeg.')+'</p>')+'</div>';

    // de walk-in rij aan de deur
    h += '<div class="st-sec h-mt100">'+T('bs.rij','Walk-in wachtrij')+'</div>'+
      '<div class="row-gap"><input id="bsWNaam" class="st-in h-flex2" placeholder="'+T('bs.rij.naam','Wie loopt er binnen')+'" maxlength="60"><select id="bsWBeh" class="st-in h-flex2">'+d.behandelingen.map(b=>'<option value="'+b.id+'">'+esc(b.naam)+'</option>').join('')+'</select>'+
      '<button id="bsWalk" style="flex:1;'+vzGoud+'">'+T('bs.rij.in','In de rij')+'</button></div>';
    h += (d.wachtrij||[]).map(w=>'<div class="s-57bs1i">'+
      '<span class="sub" style="flex:0 0 3rem;">nr '+w.nr+'</span><b class="s-1q6kbkp">'+esc(w.naam)+'</b><span class="sub">'+esc(w.behandeling)+' · '+esc(w.status)+'</span>'+
      (w.status==='wacht'?vzKnop('data-bswp', w.id, T('bs.rij.pak','In de stoel'), true):vzKnop('data-bswk', w.id, T('bs.klaar','Klaar'), true))+'</div>').join('') || '<p class="sub">'+T('bs.rij.leeg','Niemand in de rij; de deur staat open.')+'</p>';
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderBeauty(); } catch(e){ toast(e.message); }
    }));
    const b1 = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    b1('bsBoek', async () => { try { await API.call('/supplier/beauty/boek', { behandelingId: $('#bsBeh').value, stoelId: $('#bsStoel').value, naam: $('#bsNaam').value, datum: $('#bsDatum').value, tijd: $('#bsTijd').value }); toast(T('bs.geboekt','Afspraak in de agenda.')); renderBeauty(); } catch(e){ toast(e.message); } });
    b1('bsWalk', async () => { try { await API.call('/supplier/beauty/walkin', { naam: $('#bsWNaam').value, behandelingId: $('#bsWBeh').value }); renderBeauty(); } catch(e){ toast(e.message); } });
    doe('data-bsk', '/supplier/beauty/status', ds => ({ id: ds.bsk, status: 'klaar' }));
    doe('data-bsw', '/supplier/beauty/status', ds => ({ id: ds.bsw, status: 'weg' }));
    doe('data-bswp', '/supplier/beauty/walkin/status', ds => ({ id: ds.bswp, status: 'in de stoel' }));
    doe('data-bswk', '/supplier/beauty/walkin/status', ds => ({ id: ds.bswk, status: 'klaar' }));
  }

  // ---- petcare: het pension, de uitlaatrondes en de trimsalon ----
  async function renderPetcare(){
    const el = $('#petWrap'); if (!el) return;
    if (!has('petcare')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/petcare'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    let h = '<div class="s-1ah2knl">'+
      [[k.gasten, T('pc.k.gast','gasten in het pension')],[k.hokkenVrij, T('pc.k.vrij','hokken vrij')],[k.rondesVandaag, T('pc.k.ronde','rondes gepland')],[k.trimOpen, T('pc.k.trim','trimafspraken')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // het pension: check-in met dieet, notities en check-uit
    h += '<div class="st-sec h-mt100">'+T('pc.pension','Het pension')+'</div>'+
      '<div class="row-gap"><select id="pcDier" class="st-in s-12b91id"><option value="hond">hond</option><option value="kat">kat</option><option value="anders">anders</option></select>'+
      '<input id="pcNaam" class="st-in h-flex1" placeholder="'+T('pc.naam','Naam dier')+'" maxlength="40"><input id="pcBaas" class="st-in h-flex1" placeholder="'+T('pc.baas','Baasje')+'" maxlength="60">'+
      '<input id="pcDieet" class="st-in h-flex2" placeholder="'+T('pc.dieet','Dieet of bijzonderheden')+'" maxlength="120"><button id="pcIn" style="flex:1;'+vzGoud+'">'+T('pc.in','Check in')+'</button></div>';
    h += (d.gasten||[]).map(g=>'<div class="s-q8bqou">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(g.naam)+' ('+esc(g.dier)+') · hok '+g.hok+'</b><span class="sub">'+esc(g.baasje)+(g.tot?' · tot '+esc(g.tot):'')+'</span>'+vzKnop('data-pcuit', g.id, T('pc.uit','Check uit'))+'</div>'+
      (g.dieet?'<div class="sub h-mt25">'+esc(g.dieet)+'</div>':'')+
      (g.notities&&g.notities.length?'<div class="sub h-mt25">'+esc(g.notities[0].tekst)+'</div>':'')+
      '<div class="row-gap h-mt40"><input data-pcnt="'+g.id+'" class="st-in s-1dzu8du" placeholder="'+T('pc.notitie','Notitie voor het baasje')+'" maxlength="160">'+vzKnop('data-pcnb', g.id, T('pc.noteer','Noteer'), true)+'</div></div>').join('');

    // de uitlaatrondes
    h += '<div class="st-sec h-mt100">'+T('pc.rondes','Uitlaatrondes')+'</div>'+
      '<div class="row-gap"><input id="pcRTijd" class="st-in h-flex1" type="time"><button id="pcRonde" style="flex:1;'+vzGoud+'">'+T('pc.ronde.maak','Nieuwe ronde')+'</button></div>';
    h += (d.rondes||[]).map(r=>'<div class="s-1covwa3">'+
      '<b class="s-t77uvk">'+esc(r.tijd)+'</b><span class="sub h-flex1">'+(r.honden.length?r.honden.map(esc).join(' · '):T('pc.ronde.leeg','nog geen honden'))+' · '+esc(r.status)+'</span>'+
      (r.status==='gepland'?'<input data-pcrh="'+r.id+'" class="st-in s-12babhf" placeholder="'+T('pc.ronde.hond','Hond erbij')+'" maxlength="40">'+vzKnop('data-pcrb', r.id, T('pc.ronde.bij','Erbij'), true)+vzKnop('data-pcrk', r.id, T('pc.ronde.klaar','Gelopen')):'')+'</div>').join('');

    // de trimsalon
    h += '<div class="st-sec h-mt100">'+T('pc.trim','De trimsalon')+'</div>'+
      '<div class="row-gap"><input id="pcTNaam" class="st-in h-flex1" placeholder="'+T('pc.naam','Naam dier')+'" maxlength="40"><input id="pcTBaas" class="st-in h-flex1" placeholder="'+T('pc.baas','Baasje')+'" maxlength="60">'+
      '<input id="pcTDatum" class="st-in h-flex1" type="date"><input id="pcTTijd" class="st-in h-flex1" type="time"><button id="pcTrim" style="flex:1;'+vzGoud+'">'+T('bs.boek','Boek')+'</button></div>';
    h += (d.trim||[]).map(t=>'<div class="sub" style="padding:0.3rem 0;">'+esc(t.datum)+' '+esc(t.tijd)+' · '+esc(t.naam)+' van '+esc(t.baasje)+' '+vzKnop('data-pctk', t.id, T('bs.klaar','Klaar'), true)+'</div>').join('');
    h += '<p class="sub h-mt50">'+esc(d.verwijzing||'')+'</p>';
    el.innerHTML = h;

/* petcare: de acties op een verblijf */
    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset, b)); renderPetcare(); } catch(e){ toast(e.message); }
    }));
    const b2 = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    b2('pcIn', async () => { try { await API.call('/supplier/petcare/checkin', { dier: $('#pcDier').value, naam: $('#pcNaam').value, baasje: $('#pcBaas').value, dieet: $('#pcDieet').value }); renderPetcare(); } catch(e){ toast(e.message); } });
    b2('pcRonde', async () => { try { await API.call('/supplier/petcare/ronde', { tijd: $('#pcRTijd').value }); renderPetcare(); } catch(e){ toast(e.message); } });
    b2('pcTrim', async () => { try { await API.call('/supplier/petcare/trim', { naam: $('#pcTNaam').value, baasje: $('#pcTBaas').value, datum: $('#pcTDatum').value, tijd: $('#pcTTijd').value }); renderPetcare(); } catch(e){ toast(e.message); } });
    doe('data-pcuit', '/supplier/petcare/checkuit', ds => ({ id: ds.pcuit }));
    doe('data-pcnb', '/supplier/petcare/notitie', ds => ({ id: ds.pcnb, tekst: (el.querySelector('[data-pcnt="'+ds.pcnb+'"]')||{}).value }));
    doe('data-pcrb', '/supplier/petcare/ronde/hond', ds => ({ id: ds.pcrb, naam: (el.querySelector('[data-pcrh="'+ds.pcrb+'"]')||{}).value }));
    doe('data-pcrk', '/supplier/petcare/ronde/klaar', ds => ({ id: ds.pcrk }));
    doe('data-pctk', '/supplier/petcare/trim/klaar', ds => ({ id: ds.pctk }));
  }

  // ---- de kinderopvang en nanny-service: groepen, ophaalregel, nanny's ----
  async function renderOpvang(){
    const el = $('#opvWrap'); if (!el) return;
    if (!has('opvang')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/opvang'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    let h = '<div class="s-1ah2knl">'+
      [[k.aanwezig, T('op.k.aan','kinderen aanwezig')],[k.plekkenVrij, T('op.k.vrij','plekken vrij')],[k.nannyOpen, T('op.k.nanny','nanny-aanvragen')],[k.verslagenVandaag, T('op.k.verslag','verslagjes vandaag')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // de groepen: aanmelden en ophalen (alleen door de aangemelde ouder)
    h += '<div class="st-sec h-mt100">'+T('op.groepen','De groepen')+'</div>'+
      '<div class="row-gap"><select id="opGroep" class="st-in h-flex2">'+d.groepen.map(g=>'<option value="'+g.id+'">'+esc(g.naam)+' · '+g.aanwezig.length+' van '+g.capaciteit+'</option>').join('')+'</select>'+
      '<input id="opKind" class="st-in h-flex1" placeholder="'+T('op.kind','Voornaam kind')+'" maxlength="30"><input id="opOuder" class="st-in h-flex1" placeholder="'+T('op.ouder','Naam ouder')+'" maxlength="60">'+
      '<button id="opMeld" style="flex:1;'+vzGoud+'">'+T('op.meld','Meld aan')+'</button></div>';
    h += d.groepen.map(g=>'<div class="s-q8bqou">'+
      '<b class="s-2txdhg">'+esc(g.naam)+'</b>'+
      (g.aanwezig.length?g.aanwezig.map(kd=>'<div class="s-1d7lcvd">'+
        '<span class="s-1q6iem4">'+esc(kd.voornaam)+'</span>'+
        '<input data-opoud="'+g.id+':'+kd.id+'" class="st-in s-12baygy" placeholder="'+T('op.ouder','Naam ouder')+'" maxlength="60">'+
        vzKnop('data-ophaal', g.id+':'+kd.id, T('op.haal','Ophalen'), true)+'</div>').join(''):'<p class="sub h-mt30">'+T('op.leeg','Nog niemand aangemeld.')+'</p>')+'</div>').join('');

    // de nanny-service: aanvraag, en een mens bevestigt met een gescreende nanny
    h += '<div class="st-sec h-mt100">'+T('op.nanny','Nanny-service')+'</div>'+
      '<div class="row-gap"><input id="opGezin" class="st-in h-flex1" placeholder="'+T('op.gezin','Gezin')+'" maxlength="60"><input id="opNDatum" class="st-in h-flex1" type="date"><input id="opNVan" class="st-in h-flex1" type="time"><input id="opNTot" class="st-in h-flex1" type="time">'+
      '<button id="opNVraag" style="flex:1;'+vzGoud+'">'+T('op.vraag','Vraag aan')+'</button></div>';
    h += (d.nannyBoekingen||[]).map(a=>'<div class="' + (a.status==='afgerond' ? 's-q8bqou' : 's-dbavhu') + '">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(a.gezin)+' · '+esc(a.datum)+' '+esc(a.van)+' tot '+esc(a.tot)+'</b><span class="sub">'+esc(a.status)+(a.nanny?' · '+esc(a.nanny):'')+'</span></div>'+
      (a.status==='aangevraagd'?'<div class="row-gap h-mt45"><select data-opnn="'+a.id+'" class="st-in h-flex2">'+d.nannies.map(n=>'<option value="'+n.id+'">'+esc(n.naam)+' (gescreend)</option>').join('')+'</select>'+vzKnop('data-opnb', a.id, T('op.bevestig','Bevestig'), true)+'</div>':
        a.status==='bevestigd'?'<div class="h-mt45">'+vzKnop('data-opna', a.id, T('op.afgerond','Afgerond'))+'</div>':'')+'</div>').join('');

    // dagverslagjes met alleen voornamen
    h += '<div class="st-sec h-mt100">'+T('op.verslag','Dagverslagjes')+'</div>'+
      '<div class="row-gap"><input id="opVKind" class="st-in h-flex1" placeholder="'+T('op.kind','Voornaam kind')+'" maxlength="30"><input id="opVTekst" class="st-in s-1dzu8du" placeholder="'+T('op.vtekst','Wat is er vandaag beleefd?')+'" maxlength="240">'+
      '<button id="opVMaak" style="flex:1;'+vzGoud+'">'+T('op.schrijf','Schrijf')+'</button></div>';
    h += (d.verslagen||[]).slice(0,6).map(v=>'<div class="sub" style="padding:0.3rem 0;"><b>'+esc(v.voornaam)+'</b> · '+esc(v.tekst)+'</div>').join('');
    h += '<p class="sub h-mt50">'+esc(d.regel||'')+'</p>';
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderOpvang(); } catch(e){ toast(e.message); }
    }));
    const b3 = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    b3('opMeld', async () => { try { await API.call('/supplier/opvang/kind', { groepId: $('#opGroep').value, voornaam: $('#opKind').value, ouder: $('#opOuder').value }); renderOpvang(); } catch(e){ toast(e.message); } });
    b3('opNVraag', async () => { try { await API.call('/supplier/opvang/nanny', { gezin: $('#opGezin').value, datum: $('#opNDatum').value, van: $('#opNVan').value, tot: $('#opNTot').value }); renderOpvang(); } catch(e){ toast(e.message); } });
    b3('opVMaak', async () => { try { await API.call('/supplier/opvang/verslag', { voornaam: $('#opVKind').value, tekst: $('#opVTekst').value }); renderOpvang(); } catch(e){ toast(e.message); } });
    doe('data-ophaal', '/supplier/opvang/kind/ophaal', ds => {
      const [groepId, kindId] = ds.ophaal.split(':');
      return { groepId, kindId, ouder: (el.querySelector('[data-opoud="'+ds.ophaal+'"]')||{}).value };
    });
    doe('data-opnb', '/supplier/opvang/nanny/zet', ds => ({ id: ds.opnb, status: 'bevestigd', nannyId: (el.querySelector('[data-opnn="'+ds.opnb+'"]')||{}).value }));
    doe('data-opna', '/supplier/opvang/nanny/zet', ds => ({ id: ds.opna, status: 'afgerond' }));
  }

  // ---- de marina: ligplaatsen, passanten, brandstof, service, concierge ----
  const MR_SVC = { hijs: 'Hijskraan', helling: 'Hellingbaan', onderhoud: 'Onderhoud', schoonmaak: 'Schoonmaak' };
  const MR_CON = { tender: 'Tender', catering: 'Catering aan boord', crew: 'Crew voor een dag', 'charter-transfer': 'Charter-transfer' };
  async function renderMarina(){
    const el = $('#marWrap'); if (!el) return;
    if (!has('marina')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/marina'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    const goud = 'background:var(--gold);color:#000;border:none;border-radius:0;padding:0.45rem;font-weight:600;font-family:inherit;';
    const knop = (attr, id, tekst, vol) => '<button '+attr+'="'+id+'" style="'+(vol?'background:var(--gold);color:#000;border:none;':'background:none;border:1px solid var(--line);color:var(--soft);')+'border-radius:0;padding:0.35rem 0.7rem;font-family:inherit;font-size:0.72rem;'+(vol?'font-weight:600;':'')+'">'+tekst+'</button>';
/* de kengetallen van een jachthaven */
    let h = '<div class="s-1ah2knl">'+
      [[k.bezet+' van '+k.ligplaatsen, T('mr.k.bezet','ligplaatsen bezet')],[k.passanten, T('mr.k.pas','passanten')],[k.brandstofOpen, T('mr.k.brand','brandstof open')],[k.serviceOpen, T('mr.k.svc','service open')],[k.conciergeOpen, T('mr.k.con','concierge open')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // het havenoverzicht: elke steiger een regel
    h += '<div class="st-sec h-mt100">'+esc(d.naam)+' · '+T('mr.plaatsen','de ligplaatsen')+'</div>';
    h += d.ligplaatsen.map(p=>'<div class="s-15d06p3">'+
      '<span class="sub" style="flex:0 0 3.2rem;">'+esc(p.id)+'</span><span class="sub" style="flex:0 0 6.5rem;">tot '+p.lengteMax+' m · '+eur(p.dagprijs)+'/n</span>'+
      (p.boot?'<b class="s-1q6kbkp">'+esc(p.boot.naam)+' ('+p.boot.lengte+' m)</b><span class="sub">'+esc(p.boot.eigenaar)+(p.vast?' · '+T('mr.vast','vaste ligger'):' · tot '+esc(p.boot.tot||''))+'</span>'+(p.vast?knop('data-mrop', esc(p.id), T('mr.opzeg','Zeg op')):knop('data-mrweg', esc(p.id), T('mr.vertrek','Vertrek')))
        :'<span class="sub h-flex1">'+T('mr.vrij','vrij')+'</span>')+'</div>').join('');

    // een passant binnenmelden: de eerste passende plaats
    h += '<div class="st-sec h-mt100">'+T('mr.passant','Passant binnenmelden')+'</div>'+
      '<div class="row-gap"><input id="mrBoot" class="st-in h-flex2" placeholder="'+T('mr.boot','Naam boot')+'" maxlength="60"><input id="mrEig" class="st-in h-flex2" placeholder="'+T('mr.eig','Eigenaar')+'" maxlength="60">'+
      '<input id="mrLen" class="st-in" type="number" step="0.5" min="1" placeholder="m" style="flex:0 0 4.5rem;"><input id="mrNacht" class="st-in" type="number" min="1" value="1" style="flex:0 0 4.5rem;">'+
      '<button id="mrMeld" style="flex:1;'+goud+'">'+T('mr.meld','Wijs plaats toe')+'</button></div>'+
      '<label class="sub"><input type="checkbox" id="mrVast"> '+T('mr.vastvink','Vaste ligger, zonder vertrekdatum')+'</label>';

    // de brandstofsteiger
    h += '<div class="st-sec h-mt100">'+T('mr.brandstof','De brandstofsteiger')+'</div>'+
      '<div class="row-gap"><input id="mrBBoot" class="st-in h-flex2" placeholder="'+T('mr.boot','Naam boot')+'" maxlength="60"><select id="mrBSoort" class="st-in h-flex1"><option value="diesel">diesel</option><option value="benzine">benzine</option></select>'+
      '<input id="mrBLiters" class="st-in h-flex1" type="number" min="1" placeholder="liters"><button id="mrBVraag" style="flex:1;'+goud+'">'+T('mr.tank','Meld aan')+'</button></div>';
    h += (d.brandstof||[]).filter(b=>b.status==='gevraagd').map(b=>'<div class="sub" style="padding:0.3rem 0;">'+esc(b.boot)+' · '+esc(b.soort)+' · '+b.liters+' l '+knop('data-mrbk', b.id, T('mr.getankt','Getankt'), true)+'</div>').join('');

    // service en de hellingbaan
    h += '<div class="st-sec h-mt100">'+T('mr.service','Service en de helling')+'</div>'+
      '<div class="row-gap"><input id="mrSBoot" class="st-in h-flex2" placeholder="'+T('mr.boot','Naam boot')+'" maxlength="60"><select id="mrSSoort" class="st-in h-flex1">'+Object.keys(MR_SVC).map(s=>'<option value="'+s+'">'+MR_SVC[s]+'</option>').join('')+'</select>'+
      '<input id="mrSWens" class="st-in s-1dzu8du" placeholder="'+T('mr.wens','Wat moet er gebeuren?')+'" maxlength="160"><button id="mrSVraag" style="flex:1;'+goud+'">'+T('mr.tank','Meld aan')+'</button></div>';
    h += (d.service||[]).filter(s=>s.status!=='klaar').map(s=>'<div class="s-57bs1i">'+
      '<span class="sub" style="flex:0 0 7rem;">'+MR_SVC[s.soort]+'</span><b class="s-1q6iem4">'+esc(s.boot)+' · '+esc(s.wens)+'</b><span class="sub">'+esc(s.status)+'</span>'+
      (s.status==='open'?knop('data-mrsb', s.id, T('mr.pak','Oppakken'), true):knop('data-mrsk', s.id, T('mr.klaar','Klaar'), true))+'</div>').join('') || '<p class="sub">'+T('mr.svc.geen','Geen open verzoeken op de werf.')+'</p>';

    // de marina-concierge: de jetset op het water
    h += '<div class="st-sec h-mt100">'+T('mr.concierge','De marina-concierge')+'</div>'+
      '<div class="row-gap"><select id="mrCSoort" class="st-in h-flex1">'+Object.keys(MR_CON).map(s=>'<option value="'+s+'">'+MR_CON[s]+'</option>').join('')+'</select>'+
      '<input id="mrCVoor" class="st-in h-flex1" placeholder="'+T('mr.voor','Voor wie')+'" maxlength="60"><input id="mrCWens" class="st-in s-1dzu8du" placeholder="'+T('mr.cwens','De wens (bijv. tender om 12:00 naar de baai)')+'" maxlength="160">'+
      '<button id="mrCVraag" style="flex:1;'+goud+'">'+T('mr.vraag','Vraag aan')+'</button></div>';
    h += (d.concierge||[]).map(c=>'<div class="' + (c.status==='afgerond' ? 's-q8bqou' : 's-dbavhu') + '">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+MR_CON[c.soort]+' · '+esc(c.voorWie)+'</b><span class="sub">'+esc(c.status)+'</span></div>'+
      '<div class="sub">'+esc(c.wens)+' · '+esc(c.moment)+(c.notitie?' · '+esc(c.notitie):'')+'</div>'+
      (c.status!=='afgerond'?'<div class="s-1stuony">'+
        (c.status==='aangevraagd'?knop('data-mrcb', c.id, T('mr.bevestig','Bevestig'), true):'')+knop('data-mrca', c.id, T('mr.afgerond','Afgerond'))+'</div>':'')+'</div>').join('');
    h += '<p class="sub h-mt50">'+T('mr.regel','Een charter-transfer is een dienstverzoek aan RTG Charter; de concierge bevestigt pas na overleg, nooit vanzelf.')+'</p>';
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderMarina(); } catch(e){ toast(e.message); }
    }));
    const bnd = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    bnd('mrMeld', async () => { try { const r = await API.call('/supplier/marina/passant', { naam: $('#mrBoot').value, eigenaar: $('#mrEig').value, lengte: $('#mrLen').value, nachten: $('#mrNacht').value, vast: $('#mrVast').checked }); toast(T('mr.toegewezen','Ligplaats')+' '+r.ligplaats.id+(r.prijs == null ? '' : ' · '+eur(r.prijs))); renderMarina(); } catch(e){ toast(e.message); } });
    bnd('mrBVraag', async () => { try { await API.call('/supplier/marina/brandstof', { boot: $('#mrBBoot').value, soort: $('#mrBSoort').value, liters: $('#mrBLiters').value }); renderMarina(); } catch(e){ toast(e.message); } });
    bnd('mrSVraag', async () => { try { await API.call('/supplier/marina/service', { boot: $('#mrSBoot').value, soort: $('#mrSSoort').value, wens: $('#mrSWens').value }); renderMarina(); } catch(e){ toast(e.message); } });
    bnd('mrCVraag', async () => { try { await API.call('/supplier/marina/concierge', { soort: $('#mrCSoort').value, voorWie: $('#mrCVoor').value, wens: $('#mrCWens').value }); renderMarina(); } catch(e){ toast(e.message); } });
    doe('data-mrweg', '/supplier/marina/vertrek', ds => ({ id: ds.mrweg }));
    el.querySelectorAll('[data-mrop]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm(T('mr.opzegvraag','De vaste ligger opzeggen? De plaats komt dan vrij.'))) return;
      try { await API.call('/supplier/marina/vertrek', { id: b.dataset.mrop, opzeggen: true }); renderMarina(); } catch(e){ toast(e.message); }
    }));
    doe('data-mrbk', '/supplier/marina/brandstof/klaar', ds => ({ id: ds.mrbk }));
    doe('data-mrsb', '/supplier/marina/service/status', ds => ({ id: ds.mrsb, status: 'bezig' }));
    doe('data-mrsk', '/supplier/marina/service/status', ds => ({ id: ds.mrsk, status: 'klaar' }));
    doe('data-mrcb', '/supplier/marina/concierge/status', ds => ({ id: ds.mrcb, status: 'bevestigd' }));
    doe('data-mrca', '/supplier/marina/concierge/status', ds => ({ id: ds.mrca, status: 'afgerond' }));
  }

  // ---- weddings en prive-events: het draaiboek over de keten ----
  const PL_GOUD = 'background:var(--gold);color:#000;border:none;border-radius:0;padding:0.45rem;font-weight:600;font-family:inherit;';
  function plKnop(attr, id, tekst, vol){
    return '<button '+attr+'="'+id+'" style="'+(vol?'background:var(--gold);color:#000;border:none;':'background:none;border:1px solid var(--line);color:var(--soft);')+'border-radius:0;padding:0.35rem 0.7rem;font-family:inherit;font-size:0.72rem;'+(vol?'font-weight:600;':'')+'">'+tekst+'</button>';
  }
  async function renderWeddings(){
    const el = $('#wedWrap'); if (!el) return;
    if (!has('weddings')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/weddings'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
/* de kengetallen van een weddingplanner */
    let h = '<div class="s-1ah2knl">'+
      [[k.events, T('wd.k.events','draaiboeken')],[k.gepland, T('wd.k.gepland','gepland')],[k.takenOpen, T('wd.k.taken','taken open')],[k.gedraaid, T('wd.k.gedraaid','gedraaid')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // een nieuwe dag aannemen
    h += '<div class="st-sec h-mt100">'+T('wd.nieuw','Nieuwe dag aannemen')+'</div>'+
      '<div class="row-gap"><input id="wdKlant" class="st-in h-flex2" placeholder="'+T('wd.klant','Voor wie (bijv. Sophie en Milan)')+'" maxlength="60"><select id="wdSoort" class="st-in h-flex1"><option value="bruiloft">bruiloft</option><option value="prive-event">prive-event</option></select>'+
      '<select id="wdLoc" class="st-in h-flex2">'+d.locaties.map(l=>'<option value="'+escAttr(l)+'">'+esc(l)+'</option>').join('')+'</select></div>'+
      '<div class="row-gap h-mt40"><input id="wdDatum" class="st-in h-flex1" type="date"><input id="wdGasten" class="st-in h-flex1" type="number" min="2" placeholder="'+T('wd.gasten','gasten')+'"><input id="wdBudget" class="st-in h-flex1" type="number" min="0" placeholder="'+T('wd.budget','budget')+'">'+
      '<button id="wdMaak" style="flex:1;'+PL_GOUD+'">'+T('wd.aannemen','Neem aan')+'</button></div>';

    // de draaiboeken zelf
    h += d.events.map(e=>'<div class="' + (e.status==='gedraaid' ? 's-3zlc2l' : 's-1q3oiup') + '">'+
      '<div class="s-tbd6xd"><b class="s-209icl">'+esc(e.klant)+' · '+esc(e.soort)+'</b><span class="sub">'+esc(e.status)+'</span></div>'+
      '<div class="sub">'+esc(e.datum)+' · '+esc(e.locatie)+' · '+e.gasten+' '+T('wd.gasten','gasten')+(e.budget?' · '+eur(e.budget):'')+'</div>'+
      (e.taken.length?e.taken.map(t=>'<div class="s-1d7lcvd">'+
        '<span class="s-208vd2">'+esc(t.tekst)+'</span><span class="sub">'+esc(t.partner)+'</span>'+
        (t.status==='open'?plKnop('data-wdtk', e.id+':'+t.id, T('wd.klaar','Klaar'), true):'<span class="sub">'+T('wd.klaar','Klaar').toLowerCase()+'</span>')+'</div>').join(''):'')+
      (e.status!=='gedraaid'?'<div class="row-gap h-mt45"><input data-wdtt="'+e.id+'" class="st-in s-1dzu8du" placeholder="'+T('wd.taak','Nieuwe taak')+'" maxlength="160">'+
        '<select data-wdtp="'+e.id+'" class="st-in h-flex2">'+d.keten.map(p=>'<option value="'+escAttr(p)+'">'+esc(p)+'</option>').join('')+'</select>'+plKnop('data-wdta', e.id, T('wd.voeg','Voeg toe'), true)+'</div>'+
        '<div class="s-1stuony">'+(e.status==='intake'?plKnop('data-wdsp', e.id, T('wd.plan','Zet op gepland'), true):'')+plKnop('data-wdsg', e.id, T('wd.draai','Dag gedraaid'))+'</div>':'')+'</div>').join('');
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderWeddings(); } catch(e){ toast(e.message); }
    }));
    const bw = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    bw('wdMaak', async () => { try { await API.call('/supplier/weddings/event', { klant: $('#wdKlant').value, soort: $('#wdSoort').value, locatie: $('#wdLoc').value, datum: $('#wdDatum').value, gasten: $('#wdGasten').value, budget: $('#wdBudget').value }); renderWeddings(); } catch(e){ toast(e.message); } });
    doe('data-wdta', '/supplier/weddings/taak', ds => ({ eventId: ds.wdta, tekst: (el.querySelector('[data-wdtt="'+ds.wdta+'"]')||{}).value, partner: (el.querySelector('[data-wdtp="'+ds.wdta+'"]')||{}).value }));
    doe('data-wdtk', '/supplier/weddings/taak/klaar', ds => { const [eventId, taakId] = ds.wdtk.split(':'); return { eventId, taakId }; });
    doe('data-wdsp', '/supplier/weddings/event/status', ds => ({ id: ds.wdsp, status: 'gepland' }));
    doe('data-wdsg', '/supplier/weddings/event/status', ds => ({ id: ds.wdsg, status: 'gedraaid' }));
  }

  // ---- de professionele praktijk: dossiers en de agenda per adviseur ----
  async function renderAdvies(){
    const el = $('#advWrap'); if (!el) return;
    if (!has('advies')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/advies'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    let h = '<div class="s-1ah2knl">'+
      [[k.dossiers, T('lx.k.dossiers','dossiers')],[k.lopend, T('lx.k.lopend','lopend')],[k.afspraken, T('lx.k.afspraken','afspraken')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    h += '<div class="st-sec h-mt100">'+T('lx.team','De adviseurs')+'</div>';
    h += d.adviseurs.map(a=>'<div class="s-15d06p3">'+
      '<b class="s-1q6kbkp">'+esc(a.naam)+'</b><span class="sub">'+esc(a.vak)+' · '+eur(a.uurtarief)+' '+T('lx.peruur','per uur')+'</span></div>').join('');

    // een dossier openen
    h += '<div class="st-sec h-mt100">'+T('lx.dossiers','Dossiers')+'</div>'+
      '<div class="row-gap"><input id="lxKlant" class="st-in h-flex1" placeholder="'+T('lx.klant','Client')+'" maxlength="60"><select id="lxVak" class="st-in h-flex1"><option value="advocaat">advocaat</option><option value="notaris">notaris</option><option value="fiscalist">fiscalist</option></select>'+
      '<input id="lxOms" class="st-in h-flex2" placeholder="'+T('lx.oms','Waar gaat het over (kort)')+'" maxlength="160"><button id="lxMaak" style="flex:1;'+PL_GOUD+'">'+T('lx.open','Open dossier')+'</button></div>';
    h += (d.dossiers||[]).map(x=>'<div class="s-57bs1i">'+
      '<span class="sub" style="flex:0 0 4.5rem;">'+esc(x.id)+'</span><b class="s-1q6iem4">'+esc(x.klant)+' · '+esc(x.omschrijving)+'</b><span class="sub">'+esc(x.vak)+' · '+esc(x.status)+'</span>'+
      (x.status!=='afgerond'?plKnop('data-lxaf', x.id, T('lx.afgerond','Afgerond')):'')+'</div>').join('');

    // een afspraak in de agenda van de adviseur
    h += '<div class="st-sec h-mt100">'+T('lx.agenda','Afspraak plannen')+'</div>'+
      '<div class="row-gap"><select id="lxAdv" class="st-in h-flex2">'+d.adviseurs.map(a=>'<option value="'+a.id+'">'+esc(a.naam)+' ('+esc(a.vak)+')</option>').join('')+'</select>'+
      '<select id="lxDos" class="st-in h-flex1">'+(d.dossiers||[]).map(x=>'<option value="'+x.id+'">'+esc(x.id)+' · '+esc(x.klant)+'</option>').join('')+'</select>'+
      '<input id="lxDatum" class="st-in h-flex1" type="date"><input id="lxTijd" class="st-in h-flex1" type="time">'+
      '<button id="lxBoek" style="flex:1;'+PL_GOUD+'">'+T('lx.boek','Plan')+'</button></div>';
    h += (d.afspraken||[]).slice(0,8).map(f=>'<div class="sub" style="padding:0.3rem 0;">'+esc(f.datum)+' '+esc(f.tijd)+' · '+esc(f.adviseur)+' · '+esc(f.dossier)+' · '+esc(f.klant)+'</div>').join('');
    h += '<p class="sub h-mt50">'+esc(d.regel||'')+'</p>';
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderAdvies(); } catch(e){ toast(e.message); }
    }));
    const ba = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    ba('lxMaak', async () => { try { await API.call('/supplier/advies/dossier', { klant: $('#lxKlant').value, vak: $('#lxVak').value, omschrijving: $('#lxOms').value }); renderAdvies(); } catch(e){ toast(e.message); } });
    ba('lxBoek', async () => { try { await API.call('/supplier/advies/afspraak', { adviseurId: $('#lxAdv').value, dossierId: $('#lxDos').value, datum: $('#lxDatum').value, tijd: $('#lxTijd').value }); renderAdvies(); } catch(e){ toast(e.message); } });
    doe('data-lxaf', '/supplier/advies/dossier/status', ds => ({ id: ds.lxaf, status: 'afgerond' }));
  }

  // ---- verzekeringsadvies: aanvragen, advies van een mens, doorverwijzen ----
  async function renderPolis(){
    const el = $('#polWrap'); if (!el) return;
    if (!has('polis')){ el.innerHTML = ''; return; }
/* de polis van een verzekeringszaak */
    let d; try { d = await API.call('/supplier/polis'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    let h = '<div class="s-1ah2knl">'+
      [[k.open, T('sg.k.open','aanvragen open')],[k.geadviseerd, T('sg.k.klaar','advies klaar')],[k.doorverwezen, T('sg.k.door','doorverwezen')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    h += '<div class="st-sec h-mt100">'+T('sg.vraag','Nieuwe adviesvraag')+'</div>'+
      '<div class="row-gap"><input id="sgKlant" class="st-in h-flex1" placeholder="'+T('sg.klant','Voor wie')+'" maxlength="60"><select id="sgProd" class="st-in h-flex2">'+d.producten.map(p=>'<option value="'+p.id+'">'+esc(p.naam)+' · '+esc(p.indicatie)+'</option>').join('')+'</select>'+
      '<input id="sgSit" class="st-in s-1dzu8du" placeholder="'+T('sg.sit','De situatie (bijv. drie weken Ibiza met de boot)')+'" maxlength="200"><button id="sgVraag" style="flex:1;'+PL_GOUD+'">'+T('sg.aanvraag','Vraag advies')+'</button></div>';
    h += (d.aanvragen||[]).map(a=>'<div class="' + (a.status==='doorverwezen' ? 's-q8bqou' : 's-dbavhu') + '">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(a.klant)+' · '+esc(a.product)+'</b><span class="sub">'+esc(a.status)+'</span></div>'+
      '<div class="sub">'+esc(a.situatie)+(a.advies?' · '+T('sg.advies','advies')+': '+esc(a.advies):'')+'</div>'+
      (a.status==='aangevraagd'?'<div class="row-gap h-mt45"><input data-sgat="'+a.id+'" class="st-in s-1dzu8du" placeholder="'+T('sg.schrijf','Het advies, geschreven door de adviseur')+'" maxlength="240">'+plKnop('data-sgak', a.id, T('sg.klaarzet','Advies klaar'), true)+'</div>':
        a.status==='advies-klaar'?'<div class="h-mt45">'+plKnop('data-sgdw', a.id, T('sg.verwijs','Doorverwijzen naar de verzekeraar'))+'</div>':'')+'</div>').join('');
    h += '<p class="sub h-mt50">'+esc(d.regel||'')+'</p>';
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderPolis(); } catch(e){ toast(e.message); }
    }));
    const bp = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    bp('sgVraag', async () => { try { await API.call('/supplier/polis/vraag', { klant: $('#sgKlant').value, productId: $('#sgProd').value, situatie: $('#sgSit').value }); renderPolis(); } catch(e){ toast(e.message); } });
    doe('data-sgak', '/supplier/polis/zet', ds => ({ id: ds.sgak, status: 'advies-klaar', advies: (el.querySelector('[data-sgat="'+ds.sgak+'"]')||{}).value }));
    doe('data-sgdw', '/supplier/polis/zet', ds => ({ id: ds.sgdw, status: 'doorverwezen' }));
  }

  // ---- RTG Alpine: de berg op een scherm ----
  async function renderAlpine(){
    const el = $('#alpWrap'); if (!el) return;
    if (!has('alpine')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/alpine'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    const goud = 'background:var(--gold);color:#000;border:none;border-radius:0;padding:0.45rem;font-weight:600;font-family:inherit;';
    const knop = (attr, id, tekst, vol) => '<button '+attr+'="'+id+'" style="'+(vol?'background:var(--gold);color:#000;border:none;':'background:none;border:1px solid var(--line);color:var(--soft);')+'border-radius:0;padding:0.35rem 0.7rem;font-family:inherit;font-size:0.72rem;'+(vol?'font-weight:600;':'')+'">'+tekst+'</button>';
    let h = '<div class="s-1ah2knl">'+
      [[k.pistesOpen+' van '+k.pistes, T('al.k.pistes','pistes open')],[k.liftenOpen, T('al.k.liften','liften open')],[k.lawine == null ? T('al.lawnog','niet gezet') : 'niveau '+k.lawine, T('al.k.lawine','lawine')],[k.passenActief, T('al.k.passen','passen actief')],[k.verhuurLopend, T('al.k.huur','verhuur lopend')],[k.chaletsBezet, T('al.k.chalets','chalets bezet')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // de berg: pistes, liften en het lawineniveau van de berggids
    h += '<div class="st-sec h-mt100">'+esc(d.naam)+' · '+esc(d.hoogte)+'</div>';
    h += d.pistes.map(p=>'<div class="s-5fdu0n">'+
      '<span class="sub" style="flex:0 0 4.2rem;">'+esc(p.kleur)+'</span><b class="s-1q6kbkp">'+esc(p.naam)+'</b><span class="sub">'+esc(p.status)+'</span>'+
      knop('data-alp', p.id+':'+(p.status==='open'?'dicht':'open'), p.status==='open'?T('al.dicht','Sluit'):T('al.open','Open'), p.status!=='open')+'</div>').join('');
    h += d.liften.map(l=>'<div class="s-5fdu0n">'+
      '<span class="sub" style="flex:0 0 4.2rem;">'+esc(l.soort)+'</span><b class="s-1q6kbkp">'+esc(l.naam)+'</b><span class="sub">'+esc(l.status)+'</span>'+
      knop('data-all', l.id+':'+(l.status==='open'?'dicht':'open'), l.status==='open'?T('al.dicht','Sluit'):T('al.open','Open'), l.status!=='open')+'</div>').join('');
    h += '<div class="row-gap s-1p57fsb"><span class="sub h-flex1">'+T('al.lawine','Lawineniveau (zet de berggids)')+': <b>'+(k.lawine == null ? T('al.lawnog','niet gezet') : k.lawine)+'</b></span>'+
      [1,2,3,4,5].filter(n=>n!==k.lawine).map(n=>knop('data-alw', String(n), String(n))).join(' ')+'</div>';

    // skipassen
    h += '<div class="st-sec h-mt100">'+T('al.passen','Skipassen')+' · '+inEur(d.dagpas)+' '+T('al.perdag','per dag')+'</div>'+
      '<div class="row-gap"><input id="alPNaam" class="st-in h-flex2" placeholder="'+T('al.naam','Op naam van')+'" maxlength="60"><input id="alPDagen" class="st-in s-mbp5mo" type="number" min="1" max="14" value="6">'+
      '<button id="alPas" style="flex:1;'+goud+'">'+T('al.pas','Maak pas')+'</button></div>';
    h += (d.passen||[]).slice(0,6).map(p=>'<div class="sub" style="padding:0.3rem 0;">'+esc(p.id)+' · '+esc(p.naam)+' · '+p.dagen+' '+T('al.dagen','dagen')+' · tot '+esc(p.tot)+' · '+eur(p.prijs)+'</div>').join('');

    // materiaalverhuur
    h += '<div class="st-sec h-mt100">'+T('al.verhuur','Materiaalverhuur')+'</div>'+
      '<div class="row-gap h-wrap">'+d.materiaal.map(m=>'<label class="sub" style="display:flex;gap:0.3rem;align-items:center;"><input type="checkbox" data-alhm="'+m.id+'">'+esc(m.naam)+' · '+eur(m.dagprijs)+'/d</label>').join('')+'</div>'+
      '<div class="row-gap h-mt40"><input id="alHNaam" class="st-in h-flex2" placeholder="'+T('al.naam','Op naam van')+'" maxlength="60"><input id="alHDagen" class="st-in s-mbp5mo" type="number" min="1" max="21" value="6">'+
      '<button id="alHuur" style="flex:1;'+goud+'">'+T('al.huur','Verhuur')+'</button></div>';
    h += (d.verhuur||[]).map(v=>'<div class="sub" style="padding:0.3rem 0;">'+esc(v.naam)+' · '+v.items.map(esc).join(' + ')+' · '+v.dagen+' d · '+eur(v.prijs)+' '+knop('data-alhi', v.id, T('al.inleveren','Ingeleverd'), true)+'</div>').join('');

/* de skischool: groepslessen en de rest */
    h += '<div class="st-sec h-mt100">'+T('al.school','De skischool')+'</div>';
    h += d.groepslessen.map(l=>'<div class="s-q8bqou">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(l.naam)+' · '+esc(l.tijd)+'</b><span class="sub">'+l.deelnemers.length+' van '+l.capaciteit+'</span></div>'+
      (l.deelnemers.length?'<div class="sub h-mt30">'+l.deelnemers.slice(0,10).map(esc).join(' · ')+'</div>':'')+
      '<div class="row-gap h-mt45"><input data-algn="'+l.id+'" class="st-in h-flex2" placeholder="'+T('al.deelnemer','Naam deelnemer')+'" maxlength="60">'+knop('data-algi', l.id, T('al.meld','Meld aan'), true)+'</div></div>').join('');
    h += '<div class="row-gap h-mt50"><select id="alIns" class="st-in h-flex2">'+d.instructeurs.map(i=>'<option value="'+i.id+'">'+esc(i.naam)+' · priveles '+eur(i.prijs)+'</option>').join('')+'</select>'+
      '<input id="alLNaam" class="st-in h-flex1" placeholder="'+T('al.voorwie','Voor wie')+'" maxlength="60"><input id="alLDatum" class="st-in h-flex1" type="date"><input id="alLTijd" class="st-in h-flex1" type="time">'+
      '<button id="alPrive" style="flex:1;'+goud+'">'+T('al.plan','Plan')+'</button></div>';
    h += (d.privelessen||[]).map(l=>'<div class="sub" style="padding:0.3rem 0;">'+esc(l.datum)+' '+esc(l.tijd)+' · '+esc(l.instructeur)+' · '+esc(l.naam)+' '+knop('data-allk', l.id, T('al.gegeven','Gegeven'), true)+'</div>').join('');

    // de chalets
    h += '<div class="st-sec h-mt100">'+T('al.chalets','De chalets')+'</div>'+
      '<div class="row-gap"><select id="alCh" class="st-in h-flex2">'+d.chalets.map(c=>'<option value="'+c.id+'">'+esc(c.naam)+' · '+c.bedden+' bedden · '+eur(c.nachtprijs)+'/n</option>').join('')+'</select>'+
      '<input id="alCNaam" class="st-in h-flex1" placeholder="'+T('al.naam','Op naam van')+'" maxlength="60"><input id="alCVan" class="st-in h-flex1" type="date"><input id="alCNachten" class="st-in s-mbp5mo" type="number" min="1" max="28" value="7">'+
      '<button id="alChalet" style="flex:1;'+goud+'">'+T('al.boek','Boek')+'</button></div>';
    h += (d.chaletBoekingen||[]).map(b=>'<div class="sub" style="padding:0.3rem 0;">'+esc(b.chalet)+' · '+esc(b.naam)+' · '+esc(b.van)+' tot '+esc(b.tot)+' · '+eur(b.prijs)+'</div>').join('');
    h += '<p class="sub h-mt50">'+esc(d.regel||'')+'</p>';
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderAlpine(); } catch(e){ toast(e.message); }
    }));
    const ba = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    ba('alPas', async () => { try { await API.call('/supplier/alpine/pas', { naam: $('#alPNaam').value, dagen: $('#alPDagen').value }); renderAlpine(); } catch(e){ toast(e.message); } });
    ba('alHuur', async () => { try {
      const items = [...el.querySelectorAll('[data-alhm]:checked')].map(x => x.dataset.alhm);
      await API.call('/supplier/alpine/huur', { naam: $('#alHNaam').value, dagen: $('#alHDagen').value, items });
      renderAlpine();
    } catch(e){ toast(e.message); } });
    ba('alPrive', async () => { try { await API.call('/supplier/alpine/prive', { instructeurId: $('#alIns').value, naam: $('#alLNaam').value, datum: $('#alLDatum').value, tijd: $('#alLTijd').value }); renderAlpine(); } catch(e){ toast(e.message); } });
    ba('alChalet', async () => { try { await API.call('/supplier/alpine/chalet', { chaletId: $('#alCh').value, naam: $('#alCNaam').value, van: $('#alCVan').value, nachten: $('#alCNachten').value }); renderAlpine(); } catch(e){ toast(e.message); } });
    doe('data-alp', '/supplier/alpine/piste', ds => { const [id, status] = ds.alp.split(':'); return { id, status }; });
    doe('data-all', '/supplier/alpine/lift', ds => { const [id, status] = ds.all.split(':'); return { id, status }; });
    doe('data-alw', '/supplier/alpine/lawine', ds => ({ niveau: ds.alw }));
    doe('data-alhi', '/supplier/alpine/huur/in', ds => ({ id: ds.alhi }));
    doe('data-algi', '/supplier/alpine/groep/in', ds => ({ lesId: ds.algi, naam: (el.querySelector('[data-algn="'+ds.algi+'"]')||{}).value }));
    doe('data-allk', '/supplier/alpine/prive/klaar', ds => ({ id: ds.allk }));
  }

  // ---- de zorgtak van de verzekeraar: zorgpassen en de declaratieketen ----
  async function renderZorgpolis(){
    const el = $('#polZorgWrap'); if (!el) return;
    if (!has('polis')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/zorgpolis'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const goud = 'background:var(--gold);color:#000;border:none;border-radius:0;padding:0.45rem;font-weight:600;font-family:inherit;';
    const knop = (attr, id, tekst, vol) => '<button '+attr+'="'+id+'" style="'+(vol?'background:var(--gold);color:#000;border:none;':'background:none;border:1px solid var(--line);color:var(--soft);')+'border-radius:0;padding:0.35rem 0.7rem;font-family:inherit;font-size:0.72rem;'+(vol?'font-weight:600;':'')+'">'+tekst+'</button>';
    const k = d.kpi;
    let h = '<div class="st-sec h-mt140">'+T('zp.kop','Zorgverzekering · de werkplek')+'</div>'+
      '<div class="s-1ah2knl">'+
      [[k.actief, T('zp.k.actief','actieve polissen')],[k.open, T('zp.k.open','declaraties open')],[k.goedgekeurd, T('zp.k.goed','goedgekeurd')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // inschrijven: op codenaam, door een mens; de pas landt in de wallet
    h += '<div class="row-gap h-mt70"><input id="zpCode" class="st-in h-flex2" placeholder="'+T('zp.codenaam','Codenaam van het lid')+'" maxlength="60">'+
      '<select id="zpPakket" class="st-in h-flex1">'+Object.keys(d.pakketten).map(p=>'<option value="'+esc(p)+'">'+esc(p)+' · '+eur(d.pakketten[p])+' p/m</option>').join('')+'</select>'+
      '<button id="zpIn" style="flex:1;'+goud+'">'+T('zp.schrijfin','Schrijf in')+'</button></div>'+
      (Object.keys(d.pakketten).length ? '' : '<p class="sub h-mt30">'+T('zp.geenpak','Vul eerst uw zorgpakketten en premies in bij Inrichting.')+'</p>')+
      '<p class="sub h-mt30">'+T('zp.regel','Inschrijven doet altijd een medewerker, op codenaam; de zorgpas verschijnt direct in de RTG Wallet van het lid.')+'</p>';
    h += (d.verzekerden||[]).slice(0,10).map(v=>'<div class="s-57bs1i">'+
      '<span class="sub" style="flex:0 0 4.5rem;">'+esc(v.pas)+'</span><b class="s-1q6kbkp">'+esc(v.codenaam)+'</b><span class="sub">'+esc(v.pakket)+' · '+esc(v.status)+'</span>'+
      (v.status==='actief'?knop('data-zpstop', v.id, T('zp.stop','Stop polis')):'')+'</div>').join('');

    // declaraties: invoeren en beslissen (mens beslist; afwijzen met reden)
    h += '<div class="st-sec h-mt100">'+T('zp.decl','Declaraties')+'</div>'+
      '<div class="row-gap"><input id="zpDPas" class="st-in s-1hwwkj3" placeholder="'+T('zp.pasnr','Pasnummer (ZP-XXXX)')+'" maxlength="12">'+
      '<input id="zpDOms" class="st-in h-flex2" placeholder="'+T('zp.oms','Waar gaat het over?')+'" maxlength="160"><input id="zpDBedrag" class="st-in s-12b91id" type="number" min="1" step="0.01" placeholder="EUR">'+
      '<button id="zpDIn" style="flex:1;'+goud+'">'+T('zp.dien','Dien in')+'</button></div>';
    h += (d.declaraties||[]).map(x=>'<div class="' + (x.status==='ingediend' ? 's-dbavhu' : 's-q8bqou') + '">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(x.codenaam)+' · '+esc(x.omschrijving)+'</b><span class="sub">'+eur(x.bedrag)+' · '+esc(x.status)+'</span></div>'+
      (x.reden?'<div class="sub">'+T('zp.reden','Reden')+': '+esc(x.reden)+'</div>':'')+
      (x.status==='ingediend'?'<div class="row-gap h-mt45">'+knop('data-zpgoed', x.id, T('zp.goed','Keur goed'), true)+
        '<input data-zpredin="'+x.id+'" class="st-in h-flex2" placeholder="'+T('zp.redenwaarom','Reden bij afwijzen')+'" maxlength="160">'+knop('data-zpaf', x.id, T('zp.af','Wijs af'))+'</div>':'')+'</div>').join('');

    // de pas-controle: alleen actief, pakket en codenaam
    h += '<div class="st-sec h-mt100">'+T('zp.check','Pas-controle')+'</div>'+
      '<div class="row-gap"><input id="zpCPas" class="st-in" placeholder="'+T('zp.pasnr','Pasnummer (ZP-XXXX)')+'" maxlength="12" style="flex:2;text-transform:uppercase;">'+
      '<button id="zpCGo" style="flex:1;'+goud+'">'+T('zp.controle','Controleer')+'</button></div><div id="zpCUit" class="sub h-mt40"></div>';
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderZorgpolis(); } catch(e){ toast(e.message); }
    }));
    const bz = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    bz('zpIn', async () => { try { const r = await API.call('/supplier/zorgpolis/inschrijf', { codenaam: $('#zpCode').value, pakket: $('#zpPakket').value, door: (state && state.actor && state.actor.name) || '' }); toast(T('zp.klaar','Ingeschreven; pas ')+r.verzekerde.pas+T('zp.inwallet',' ligt in de wallet van het lid.')); renderZorgpolis(); } catch(e){ toast(e.message); } });
    bz('zpDIn', async () => { try { await API.call('/supplier/zorgpolis/declaratie', { pas: $('#zpDPas').value, omschrijving: $('#zpDOms').value, bedrag: $('#zpDBedrag').value }); renderZorgpolis(); } catch(e){ toast(e.message); } });
    bz('zpCGo', async () => { try { const r = await API.call('/supplier/zorgpolis/pas', { pas: $('#zpCPas').value });
      $('#zpCUit').textContent = (r.actief ? T('zp.actief','Actief') : T('zp.nietactief','Niet actief')) + ' · ' + r.pakket + ' · ' + r.codenaam;
    } catch(e){ $('#zpCUit').textContent = e.message; } });
    doe('data-zpstop', '/supplier/zorgpolis/stop', ds => ({ id: ds.zpstop }));
    doe('data-zpgoed', '/supplier/zorgpolis/declaratie/beslis', ds => ({ id: ds.zpgoed, besluit: 'goedgekeurd', door: (state && state.actor && state.actor.name) || '' }));
    el.querySelectorAll('[data-zpaf]').forEach(b => b.addEventListener('click', async () => {
      const idd = b.dataset.zpaf;
      try { await API.call('/supplier/zorgpolis/declaratie/beslis', { id: idd, besluit: 'afgewezen',
        reden: (el.querySelector('[data-zpredin="'+idd+'"]')||{}).value, door: (state && state.actor && state.actor.name) || '' }); renderZorgpolis(); } catch(e){ toast(e.message); }
    }));
  }
  // ---- de eigen mini-boardroom van de zaak: functies + HR + marketing ----
  // ---- interactieve AI-agenda in de boardroom + ballon-badge op de Meer-tab ----
  let agendaSupData = null;
  function agendaBadgeSup(n){
    const tab = document.querySelector('#tabbar [data-tab="meer"]'); if (!tab) return;
    tab.style.position = 'relative';
    let b = tab.querySelector('.ag-ballon');
    if (n > 0){
      if (!b){ b = document.createElement('span'); b.className = 'ag-ballon'; b.setAttribute('aria-label', T('ag.badge','afspraken op de agenda')); tab.appendChild(b); }
      b.textContent = n > 9 ? '9+' : String(n);
      b.style.cssText = 'position:absolute;top:3px;left:50%;margin-left:6px;min-width:15px;height:15px;padding:0 3px;border-radius:0;background:#E0736A;color:#fff;font-size:9px;font-weight:700;line-height:15px;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.4);';
    } else if (b) b.remove();
  }
  async function laadAgendaSup(){ if (!API.live) return; try { agendaSupData = await API.call('/supplier/agenda/lijst', {}); } catch(e){ agendaSupData = { items:[], telling:0 }; } agendaBadgeSup(agendaSupData.telling||0); renderAgendaSup(); }
  function agendaToeSup(r){ if (r && r.items){ agendaSupData = r; agendaBadgeSup(r.telling||0); } renderAgendaSup(); }
  function agendaCardHtml(o, canEdit, prefix, aiPad){
    const dagLbl = d => { try { return new Date(d+'T12:00:00').toLocaleDateString(lang()==='en'?'en-GB':'nl-NL',{weekday:'short',day:'numeric',month:'short'}); } catch(e){ return d; } };
    const inp = 'style="background:var(--card,var(--bg));border:1px solid var(--line);border-radius:0;padding:0.5rem 0.6rem;color:var(--txt);"';
    const items = o.items||[];
    return '<div class="card"><div class="tt-h">'+T('ag.titel','Agenda')+(o.telling?' <span class="s-14n40hq">('+o.telling+')</span>':'')+'</div>'+
      (items.length ? items.map(i => '<div class="mitem" data-agitem="'+i.id+'" style="opacity:'+(i.gedaan?'0.55':'1')+';"><div class="r1"><span class="nm">'+(i.gedaan?'✓ ':'')+esc(i.titel)+'</span><span class="pr s-1pv2lmv">'+esc(dagLbl(i.datum))+(i.tijd?' · '+esc(i.tijd):'')+'</span></div>'+
        (canEdit?'<div class="s-xivkzw">'+(!i.gedaan?'<button class="obtn" data-'+prefix+'done="'+i.id+'">'+T('ag.gedaan','Gedaan')+'</button>':'')+'<button class="rr-del" data-'+prefix+'del="'+i.id+'">✕</button></div>':'')+'</div>').join('')
        : '<div class="ds h-mt50">'+T('ag.leeg','Nog niets gepland. Typ hieronder of laat de AI het inplannen.')+'</div>')+
      (canEdit ? '<div class="s-1l9czlq"><input id="'+prefix+'Titel" placeholder="'+T('ag.wat','Afspraak')+'" '+inp+' style="flex:1;min-width:8rem;"><input id="'+prefix+'Datum" type="date" '+inp+'><input id="'+prefix+'Tijd" type="time" '+inp+'><button class="obtn primary" id="'+prefix+'Add">+</button></div>'+
        '<div class="s-e7t9zs"><div class="s-oqfvs0">'+T('ag.aihint','Of typ het in gewone taal:')+'</div><div id="'+prefix+'AiOut"></div><div class="s-1stuony"><input id="'+prefix+'AiIn" placeholder="'+T('ag.aiph','bijv. vergadering morgen om 15u')+'" '+inp+' class="h-flex1"><button class="obtn primary" id="'+prefix+'AiGo">'+T('ag.plan','Plan')+'</button></div></div>' : '')+'</div>';
  }
  function renderAgendaSup(){
    const el = $('#agendaSupCard'); if (!el) return;
    if (!actor().manager){ el.innerHTML = ''; return; }
    if (!agendaSupData){ el.innerHTML = ''; laadAgendaSup(); return; }
    el.innerHTML = agendaCardHtml(agendaSupData, true, 'sag', '/supplier/agenda');
    el.querySelectorAll('[data-sagdone]').forEach(b => b.addEventListener('click', async () => { try { agendaToeSup(await API.call('/supplier/agenda/wijzig', { id: b.dataset.sagdone, gedaan: true })); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-sagdel]').forEach(b => b.addEventListener('click', async () => { try { agendaToeSup(await API.call('/supplier/agenda/verwijder', { id: b.dataset.sagdel })); } catch(e){ toast(e.message); } }));
    const add = $('#sagAdd'); if (add) add.addEventListener('click', async () => { const titel = $('#sagTitel').value.trim(); const datum = $('#sagDatum').value; if (!titel||!datum){ toast(T('ag.vulin','Vul een afspraak en datum in.')); return; } try { agendaToeSup(await API.call('/supplier/agenda/toevoegen', { titel, datum, tijd: $('#sagTijd').value })); } catch(e){ toast(e.message); } });
    const aiGo = $('#sagAiGo'); if (aiGo){ const doe = async () => { const opdracht = $('#sagAiIn').value.trim(); if (!opdracht) return; const out = $('#sagAiOut'); out.innerHTML = '<div class="ds">…</div>'; try { const r = await API.call('/supplier/agenda/ai', { opdracht }); out.innerHTML = '<div class="ds ' + (r.gedaan ? 's-yc9v9z' : 's-1btm41d') + '">'+esc(r.antwoord)+'</div>'; $('#sagAiIn').value=''; agendaToeSup(r); } catch(e){ out.innerHTML = '<div class="ds s-14n40hq">'+esc(e.message)+'</div>'; } }; aiGo.addEventListener('click', doe); const i2 = $('#sagAiIn'); if (i2) i2.addEventListener('keydown', e => { if (e.key==='Enter') doe(); }); }
  }

  async function renderZaakBoard(){
    const el = $('#boardroomWrap'); if (!el) return;
    renderVooruitSup();   // wat er vanzelf op de zaak afkomt (55c), boven de agenda
    renderPostSup();      // en wat er uit de post te bevestigen valt (55d)
    renderAgendaSup();
    let d; try { d = await API.call('/supplier/zaak/board'); } catch(e){ return; }
    const zbChips = '<div class="s-c1fzjn">'+
      (d.functies||[]).map(f => '<button class="js-zbf" data-id="'+f.id+'" data-aan="'+f.aan+'" style="border:1px solid '+(f.aan?'#1f5637':'var(--rood)')+';background:'+(f.aan?'#12321f':'#3a1420')+';color:'+(f.aan?'#7EE0A3':'#F4B8C6')+';border-radius:0;padding:0.34rem 0.75rem;font-size:0.74rem;font-weight:600;font-family:inherit;">'+(f.aan?'● ':'○ ')+esc(f.naam)+'</button>').join('')+
      '</div>';
    let h = funcBlok(T('zb.functies','Functies (aan/uit)'), d.functies||[], zbChips);
    // HR
/* de HR-cijfers op het zaakbord */
    const hr = d.hr || {};
    h += '<div class="st-sec">'+T('zb.hr','HR')+'</div><div class="stats s-bykqji">'+
      zbCel(hr.teamAantal||0, T('zb.team','Team'))+zbCel(hr.ingeklokt||0, T('zb.ingeklokt','Ingeklokt'))+
      zbCel(hr.openVerlof||0, T('zb.verlof','Verlof/ziek'), hr.openVerlof)+zbCel(hr.openSollicitaties||0, T('zb.soll','Sollicitaties'), hr.openSollicitaties)+
      zbCel(hr.openVacatures||0, T('zb.vac','Vacatures'))+'</div>'+
      '<button class="js-zbnaar" data-tab="team" style="background:var(--card2);border:1px solid var(--line);border-radius:0;padding:0.4rem 0.7rem;color:var(--txt);font-size:0.75rem;font-family:inherit;margin-bottom:1rem;">'+T('zb.naarteam','Naar het team ›')+'</button>';
    // Marketing
    const mk = d.marketing || {};
    h += '<div class="st-sec">'+T('zb.marketing','Marketing (De Salon)')+'</div><div class="stats s-bykqji">'+
      zbCel(mk.volgers||0, T('zb.volgers','Volgers'))+zbCel(mk.posts||0, T('zb.posts','Posts'))+
      zbCel(mk.lopendeDeal?1:0, T('zb.deal','Actie'))+zbCel(mk.lopendePoll?1:0, T('zb.poll','Poll'))+'</div>'+
      '<div class="sub" style="margin-bottom:0.5rem;">'+(mk.salonActief? (mk.bioIngevuld&&mk.fotoIngevuld ? '✓ '+T('zb.compleet','profiel compleet, zichtbaar voor leden') : ''+T('zb.onvolledig','profiel onvolledig, nog niet zichtbaar')) : '○ '+T('zb.salonuit','Salon-marketing staat uit'))+'</div>'+
      (mk.laatstePost? '<div class="sub">'+T('zb.laatste','Laatste post')+': '+esc(mk.laatstePost.text)+'</div>' : '')+
      '<button class="js-zbnaar" data-tab="page" style="background:var(--card2);border:1px solid var(--line);border-radius:0;padding:0.4rem 0.7rem;color:var(--txt);font-size:0.75rem;font-family:inherit;margin-top:0.5rem;">'+T('zb.naarsalon','Naar De Salon ›')+'</button>';
    // Rechtstreekse ontvangsten: geld dat direct van klanten binnenkwam (Face ID)
    let ont = null; try { ont = await API.call('/supplier/ontvangsten'); } catch(e){}
    if (ont){
      const e2 = n => '€ '+((n||0)/100).toLocaleString('nl-NL',{minimumFractionDigits:2,maximumFractionDigits:2});
      h += '<div class="st-sec">'+T('zb.ontvangsten','Rechtstreekse ontvangsten')+'</div>'+
        '<div class="stats s-bykqji">'+
        '<div class="b" style="flex:1;min-width:5rem;"><div class="v">'+e2(ont.som)+'</div><div class="l">'+T('zb.binnen','Binnengekomen')+'</div></div>'+
        '<div class="b" style="flex:1;min-width:4.5rem;"><div class="v">'+(ont.aantal||0)+'</div><div class="l">'+T('zb.betalingen','Betalingen')+'</div></div>'+
        '<div class="b" style="flex:1;min-width:5rem;"><div class="v">'+e2(ont.saldo)+'</div><div class="l">'+T('zb.saldo','Uitbetaalbaar')+'</div></div></div>'+
        '<div class="sub" style="margin-bottom:0.5rem;">'+T('zb.directsub','Face ID-betalingen van klanten, rechtstreeks op uw rekening.')+'</div>'+
        '<div class="s-1mti267">'+
        '<input id="bvCode" placeholder="'+T('zb.codenaam','codenaam klant')+'" class="s-186ss1h">'+
        '<input id="bvBedrag" type="number" min="0.5" step="0.5" placeholder="'+T('zb.bedrag','bedrag €')+'" class="s-1lkmfch">'+
        '<input id="bvOms" placeholder="'+T('zb.waarvoor','waarvoor')+'" class="s-186ss1h">'+
        '<button class="abtn" id="bvSend">'+T('zb.stuurverzoek','Stuur betaalverzoek')+'</button></div>'+
        (ont.openVerzoeken&&ont.openVerzoeken.length? '<div class="sub" style="margin-bottom:0.25rem;">'+T('zb.open','Openstaand')+':</div>'+ont.openVerzoeken.map(v=>'<div class="s-wh3bqt"><span>'+esc(v.naarCodename||'')+' · '+esc(v.omschrijving||'')+'</span><span>'+e2(v.bedrag)+' <button class="bev-plan" data-bvweg="'+v.ref+'">✕</button></span></div>').join(''):'')+
        (ont.betalingen&&ont.betalingen.length? '<div class="sub" style="margin:0.5rem 0 0.25rem;">'+T('zb.recent','Recent binnen')+':</div>'+ont.betalingen.slice(0,6).map(b=>'<div class="s-tdqbsd"><span>'+esc(b.codename||'')+' · '+esc(b.omschrijving||'')+'</span><b>'+e2(b.bedrag)+'</b></div>').join(''):'');
    }
    // Boerderij-KPI's: de boardroom van de boer (oogst, dieropbrengst, taken)
    if (has('boerderij')){
      let bo = boer; if (!bo){ try { bo = await API.call('/supplier/boerderij/overzicht', {}); boer = bo; } catch(e){} }
      if (bo){ const bst = bo.stats||{}; const bbr = bo.briefing||{ punten:[] };
        h += '<div class="st-sec">'+T('zb.boer','Boerderij')+(bo.typeLabel?' · '+esc(bo.typeLabel):'')+'</div>'+
          '<div class="stats s-bykqji">'+
          zbCel(bst.teOogsten||0, T('zb.oogstklaar','Oogstklaar'), bst.teOogsten)+
          zbCel((bst.hectare||0)+' ha', T('zb.areaal','Areaal'))+
          zbCel(bst.melkPerDag||0, T('zb.melk','L melk/dag'))+
          zbCel(bst.dieren||0, T('zb.dieren','Dieren'))+
          zbCel(bst.openTaken||0, T('zb.boertaken','Open taken'), bst.openTaken)+'</div>'+
          (bbr.punten.length ? '<div class="sub" style="margin-bottom:0.4rem;">'+esc(bbr.punten[0].tekst)+'</div>' : '')+
          '<button class="js-zbnaar" data-tab="boerderij" style="background:var(--card2);border:1px solid var(--line);border-radius:0;padding:0.4rem 0.7rem;color:var(--txt);font-size:0.75rem;font-family:inherit;margin-bottom:1rem;">'+T('zb.naarboer','Naar de boerderij ›')+'</button>';
      }
    }
    /* ---- Werkbeleid: wat staat er dicht op de passen van uw mensen? ----
       Een bedrijf dat passen voor zijn mensen neemt, moet kunnen zeggen welke
       functies daarop dicht staan. Eén regel maakt dat veilig, en die staat er
       met zoveel woorden bij: u kunt alleen DICHTzetten, nooit openzetten.
       Verplicht aanzetten van locatie, GPS of paspoort delen bestaat hier
       bewust niet -- dat zou geen beleid zijn maar een afluisterknop.

       De chips lezen als de rest van dit scherm: groen = de medewerker beslist
       zelf, rood = wij hebben hem dicht gezet. */
    let wb = null; try { wb = await API.call('/supplier/werkbeleid'); } catch(e){}
    if (wb && wb.beleid){
      const fns = (wb.beleid.functies||[]);
      const wbChips = '<div class="sub" style="margin:0 0 0.5rem;">'+T('wb.regel','U kunt functies alleen dichtzetten, nooit openzetten. Verplicht aanzetten van locatie, GPS of paspoort delen bestaat hier bewust niet.')+'</div>'+
        '<div class="s-c1fzjn">'+
        fns.map(f => '<button class="js-wbf" data-id="'+f.id+'" data-dicht="'+f.dicht+'" title="'+esc(f.uitleg||'')+'" style="border:1px solid '+(f.dicht?'var(--rood)':'#1f5637')+';background:'+(f.dicht?'#3a1420':'#12321f')+';color:'+(f.dicht?'#F4B8C6':'#7EE0A3')+';border-radius:0;padding:0.34rem 0.75rem;font-size:0.74rem;font-weight:600;font-family:inherit;">'+(f.dicht?'○ ':'● ')+esc(f.naam)+'</button>').join('')+
        '</div>'+
        (wb.beleid.gewijzigd ? '<div class="sub" style="margin-top:0.5rem;font-size:0.7rem;">'+T('wb.laatst','Laatst gewijzigd')+': '+esc(String(wb.beleid.gewijzigd).slice(0,10))+(wb.beleid.door?' · '+esc(wb.beleid.door):'')+'</div>' : '');
      // het blok telt hoeveel er VRIJ zijn, zodat de kop leest als de andere
      const alsFuncties = fns.map(f => ({ id:f.id, naam:f.naam, aan: !f.dicht }));
      h += '<div class="st-sec">'+T('wb.kop','Werkbeleid op de passen van uw mensen')+'</div>'+
        funcBlok(T('wb.functies','Vrij voor de medewerker'), alsFuncties, wbChips);
    }

    // de belastingtool van de zaak: dezelfde motor als de Business Pass
    h += '<div class="st-sec">'+T('zb.bel','Belastingtool')+'</div>'+
      '<div class="sub" style="margin-bottom:0.5rem;">'+T('zb.bel.s','Vul de verwachte jaarwinst in voor een indicatie van de belasting, de nettowinst en wat u maandelijks opzij zet. Het land van de zaak is het vertrekpunt.')+'</div>'+
      '<div class="s-1mti267">'+
      '<input id="zbBelWinst" type="number" min="1" placeholder="'+T('zb.bel.ph','jaarwinst €')+'" class="s-186ss1h">'+
      '<button class="abtn" id="zbBelGo">'+T('zb.bel.reken','Reken')+'</button></div>'+
      '<div id="zbBelRes" style="display:none;border:1px solid var(--line);border-radius:0;padding:0.7rem 0.9rem;font-size:0.78rem;line-height:1.7;color:var(--muted);margin-bottom:0.8rem;"></div>';
    el.innerHTML = h;
    const zbGo = el.querySelector('#zbBelGo');
    if (zbGo) zbGo.addEventListener('click', async () => {
      const box = el.querySelector('#zbBelRes');
      box.style.display = 'block'; box.textContent = '…';
      try {
        const d2 = await API.call('/supplier/belasting', { winst: Number(el.querySelector('#zbBelWinst').value) });
        const rij = (l, v, sterk) => '<div class="s-1dax52"><span>'+l+'</span><span class="' + (sterk ? 's-gt2ob4' : 's-11qsifn') + '">'+v+'</span></div>';
        box.innerHTML = '<div class="s-1ea2n16">'+d2.regime+' · '+d2.landNaam+'</div>'+
          rij(T('zb.bel.winst','Jaarwinst'), eur(d2.winst))+
          d2.posten.map(p2 => rij(p2.label, (p2.bedrag<0?'- ':'')+eur(Math.abs(p2.bedrag)))).join('')+
          rij(T('zb.bel.betalen','Te betalen (indicatie)'), eur(d2.belasting), true)+
          rij(T('zb.bel.netto','Netto over'), eur(d2.netto), true)+
          '<div class="s-t234uz">'+T('zb.bel.zet','Zet ~')+d2.reserveerPct+'% '+T('zb.bel.opzij','opzij: ongeveer')+' '+eur(d2.perMaand)+' '+T('zb.bel.pm','per maand')+'.</div>'+
          '<div class="s-167crz0">'+T('zb.bel.disc','Indicatie; dit is voorlichting, geen bindend fiscaal advies.')+'</div>';
      } catch(e){ box.textContent = e.message; }
    });
    wireFuncBlok(el);
    el.querySelectorAll('.js-zbf').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/zaak/functie', { id:b.dataset.id, aan: b.dataset.aan!=='true' }); await refresh(); renderZaakBoard(); } catch(e){ toast(e.message); }
    }));
    /* Een chip omzetten stuurt de VOLLEDIGE dicht-lijst terug, niet een los
       aan/uit: dan kan een half mislukt verzoek nooit een beleid achterlaten
       dat niemand zo bedoeld heeft. */
    el.querySelectorAll('.js-wbf').forEach(b => b.addEventListener('click', async () => {
      const dicht = [];
      el.querySelectorAll('.js-wbf').forEach(x => {
        const nu = x === b ? x.dataset.dicht !== 'true' : x.dataset.dicht === 'true';
        if (nu) dicht.push(x.dataset.id);
      });
      try { await API.call('/supplier/werkbeleid/zet', { uit: dicht }); renderZaakBoard(); }
      catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('.js-zbnaar').forEach(b => b.addEventListener('click', () => openTab(b.dataset.tab)));
    const bvSend = $('#bvSend');
    if (bvSend) bvSend.addEventListener('click', async () => {
      const bedrag = Number(($('#bvBedrag')||{}).value);
      if (!(bedrag >= 0.5)) { toast(T('zb.bedragmin','Kies een bedrag van minstens € 0,50.')); return; }
      /* Knop op slot tegen de dubbeltik, idem-sleutel tegen een herhaalde
         poging. Twee verzoeken van hetzelfde bedrag kan de gast namelijk
         ALLEBEI afrekenen (TAKEN.md 4.60). */
      if (bvSend.disabled) return;
      bvSend.disabled = true;
      try { await API.call('/supplier/betaalverzoek', { codename: ($('#bvCode')||{}).value, bedrag, omschrijving: ($('#bvOms')||{}).value, idem: RTGIdem('bv') }); toast(''+T('zb.verzoekgestuurd','Betaalverzoek verstuurd.')); renderZaakBoard(); }
      catch(e){ bvSend.disabled = false; toast(e.message); }
    });
    el.querySelectorAll('[data-bvweg]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/betaalverzoek/intrek', { ref:b.dataset.bvweg }); renderZaakBoard(); } catch(e){ toast(e.message); }
    }));
  }
/* DIT SLUITHAAKJE HOORT HIER, EN NIET EEN BESTAND VERDEROP.

   Het stond bovenaan 56.js, waardoor renderZaakBoard() pas daar dichtging en
   alles wat ertussen stond BINNEN die functie kwam te liggen -- zoals de
   Vooruit-kaart en de postvoorstellen van deze zaak (55c/55d). Aan deze kant
   viel dat niet meteen op, want renderZaakBoard roept ze zelf aan en een
   functieverklaring hijst binnen zijn eigen functie. Kapot was het toch: de
   `let`-variabelen ernaast werden bij ELKE render opnieuw op null gezet, dus de
   kaart haalde zijn gegevens elke keer opnieuw op en onthield niets.

   Aan de ledenkant liep dezelfde fout wel meteen stuk ("renderVooruit is not
   defined"). Zie de gelijkluidende opmerking in apps/app-main/app-main-53.js. */
  /* ---------- "Vooruit": wat er op de zaak afkomt ----------

     De tegenhanger van de Vooruit-kaart in de ledenapp (app-main/app-main-53b.js),
     op dezelfde motor: kern/levensgraaf, met de code van de zaak als eigenaar.
     Boven de agenda, en dat is met opzet -- de agenda is wat u ZELF plant, dit is
     wat er vanzelf op u afkomt.

     NIEMAND TYPT HIER IETS IN. Elke regel komt uit iets wat de zaak al deed: een
     boeking die is binnengekomen, een afspraak die in de agenda staat. Daarom
     staat er ook bij WAAR het vandaan komt; een lijst die zichzelf vult verdient
     die verantwoording, anders is het een lijst waarvan niemand weet wie hem bijhoudt.

     Deelt de IIFE-scope met 54/55: API, T, esc, lang, $, actor komen daarvandaan. */
  let vooruitSupData = null;
  async function laadVooruitSup(){
    if (!API.live) return;
    try { vooruitSupData = await API.call('/supplier/vooruit', {}); } catch(e){ vooruitSupData = { fout: true }; }
  }
  function renderVooruitSup(){
    const el = $('#vooruitSupCard'); if (!el) return;
    /* Alleen de manager, net als de agenda ernaast: hier staan klanten (op
       codenaam) en verplichtingen van de zaak, en dat is geen dienstrooster. */
    if (!actor().manager){ el.innerHTML = ''; return; }
    if (!vooruitSupData){ el.innerHTML = ''; laadVooruitSup().then(renderVooruitSup); return; }
    const d = vooruitSupData;
    if (d.fout){ el.innerHTML = ''; return; }
    const dagLbl = x => { try { return new Date(x+'T12:00:00').toLocaleDateString(lang()==='en'?'en-GB':'nl-NL',{day:'numeric',month:'short'}); } catch(e){ return x; } };
    const regel = r => '<div class="vo-rij"><span>'+esc((r.waarvan ? r.waarvan+' · ' : '')+r.naam)+'</span>'+
      '<span class="vo-dag">'+esc(dagLbl(r.datum))+'</span></div>';
    let h = '<div class="card"><div class="tt-h">'+T('vo.titel','Vooruit')+
      (d.achterstallig.length ? ' <span class="vo-let">('+d.achterstallig.length+')</span>' : '')+'</div>';
    if (!d.totaal){
      h += '<div class="vo-fijn vo-mt">'+T('sup.vo.leeg','Er staat nog niets met een datum op deze zaak. Zodra er een boeking binnenkomt of u iets in de agenda zet, verschijnt het hier vanzelf.')+'</div>';
    } else {
      if (d.achterstallig.length){
        h += '<div class="vo-groep laat">'+T('vo.laat','Al voorbij')+'</div>';
        h += d.achterstallig.slice(0,4).map(regel).join('');
      }
      for (const v of d.vensters){
        if (!v.aantal) continue;
        h += '<div class="vo-groep">'+esc(v.label)+'</div>';
        h += v.items.slice(0,5).map(regel).join('');
        break;   // alleen het eerstvolgende gevulde venster; dit is een kaart, geen lijst
      }
      h += '<div class="vo-fijn vo-mt2">'+T('vo.bron','Automatisch verzameld uit')+': '+esc(d.bronnen.join(', '))+'.</div>';
    }
    for (const a of (d.afgekapt || [])) h += '<div class="vo-fijn vo-dak">'+T('vo.dak','Wij tonen de eerste')+' '+a.dak+' '+T('vo.uit','uit')+' '+esc(a.bron)+'.</div>';
    for (const s2 of (d.stuk || [])) h += '<div class="vo-fijn vo-let">'+T('vo.stuk','Wij kunnen dit deel nu niet uitlezen')+': '+esc(s2)+'.</div>';
    h += '</div>';
    el.innerHTML = h;
  }
  /* De post-voorstellen van de zaak: datums die zichzelf aandienen.

     Dezelfde kaart als in de ledenapp (app-main/app-main-53c.js), op het postvak
     van de zaak. Voor een kantoor is dit eerder regel dan uitzondering: een
     leveringsbevestiging, een keuringsafspraak, een inspectie -- die komen bijna
     allemaal per post binnen en staan daarna nergens meer.

     ER GAAT NIETS VANZELF. Wat hier staat komt uit gewone taal in een bericht,
     en dat raden gaat vaak goed en soms mis. Vandaar de ZIN erbij en een knop
     ervoor. Zie de kop van server/kern/postdatum.js.

     Deelt de IIFE-scope met 54/55: API, T, esc, lang, $, actor komen daarvandaan. */
  let postSupData = null;
  async function laadPostSup(){
    if (!API.live) return;
    try { postSupData = await API.call('/supplier/vooruit/post', {}); } catch(e){ postSupData = { fout: true }; }
  }
  function renderPostSup(){
    const el = $('#postSupCard'); if (!el) return;
    // alleen de manager; de route weigert de rest ook, dit voorkomt een lege kaart
    if (!actor().manager){ el.innerHTML = ''; return; }
    if (!postSupData){ el.innerHTML = ''; laadPostSup().then(renderPostSup); return; }
    const d = postSupData;
    if (d.fout){ el.innerHTML = ''; return; }
    if (!d.voorstellen || !d.voorstellen.length){
      /* Een lege kaart mag niet lezen als "er stond niets in de post" terwijl de
         lezer wel iets heeft laten liggen. */
      el.innerHTML = d.overgeslagen
        ? '<div class="card"><div class="tt-h">' + T('po.titel','Uit uw post') + '</div>'
          + '<div class="vo-fijn vo-mt">' + T('po.niets','Wij vonden geen datum die wij met zekerheid konden lezen.') + ' '
          + d.overgeslagen + ' ' + T('po.over','stonden er te twijfelachtig bij (bijvoorbeeld 03/04: dat is 3 april of 4 maart).') + '</div></div>'
        : '';
      return;
    }
    const dagLbl = x => { try { return new Date(x+'T12:00:00').toLocaleDateString(lang()==='en'?'en-GB':'nl-NL',{day:'numeric',month:'short'}); } catch(e){ return x; } };
    let h = '<div class="card"><div class="tt-h">' + T('po.titel','Uit uw post')
      + ' <span class="vo-let">(' + d.voorstellen.length + ')</span></div>'
      + '<div class="vo-fijn vo-mt">' + T('po.uitleg2','Dit vonden wij in de post van deze zaak. Er gaat niets vanzelf in de agenda; u bevestigt.') + '</div>';
    for (const v of d.voorstellen.slice(0,6)){
      h += '<div class="po-blok"><div class="po-van">' + esc(v.van)
        + (v.vertrouwd ? '' : ' · <span class="vo-let">' + T('po.buiten','van buiten') + '</span>') + '</div>'
        + '<div class="po-ond">' + esc(v.onderwerp) + '</div>';
      for (const dt of v.datums.slice(0,3)){
        h += '<div class="vo-rij"><span>' + esc(dt.zin) + '</span><span class="vo-dag">'
          + esc(dagLbl(dt.datum)) + (dt.tijd ? ' ' + esc(dt.tijd) : '') + '</span></div>'
          + '<div class="po-knoppen"><button class="obtn primary" data-poneem="' + esc(v.id)
          + '" data-podag="' + esc(dt.datum) + '" data-potitel="' + esc(v.onderwerp) + '">'
          + T('po.zet2','Zet in de agenda') + '</button></div>';
      }
      h += '<div class="po-knoppen"><button class="obtn" data-poweg="' + esc(v.id) + '">'
        + T('po.weg','Niet nodig') + '</button></div></div>';
    }
    if (d.overgeslagen) h += '<div class="vo-fijn vo-dak">' + d.overgeslagen + ' '
      + T('po.over2','datums waren te twijfelachtig om voor te stellen.') + '</div>';
    h += '</div>';
    el.innerHTML = h;

    // na een besluit opnieuw ophalen: de tower ernaast is er ook door veranderd
    const opnieuw = () => { postSupData = null; vooruitSupData = null; agendaSupData = null;
      renderPostSup(); renderVooruitSup(); laadAgendaSup(); };
    el.querySelectorAll('[data-poneem]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/vooruit/post/neem',
        { id: b.dataset.poneem, datum: b.dataset.podag, titel: b.dataset.potitel }); opnieuw(); }
      catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-poweg]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/vooruit/post/negeer', { id: b.dataset.poweg }); opnieuw(); }
      catch(e){ toast(e.message); }
    }));
  }
  /* DE REISVERZEKERAAR TIJDENS EEN VERSTORING (kern/reispolis.js). Een lid legt
     een andere vlucht voor; hier zegt een medewerker wat gedekt is en tot welk
     bedrag. Wat RTG niet weet staat er als onbekend, want op deze bedragen wordt
     beslist. Staat tussen twee hele functies (na 55d), zie de kop van 55e. */
  async function renderReispolis(){
    const el = $('#polReisWrap'); if (!el) return;
    if (!has('polis')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/reispolis'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const SOORT = { vlucht:T('rp.vlucht','Vlucht'), rit:T('rp.rit','Vervoer'), verblijf:T('rp.verblijf','Verblijf') };
    const STAND = { open:T('rp.open','wacht op uw antwoord'), antwoord:T('rp.antwoord','beantwoord'), gekozen:T('rp.gekozen','opgelost: het lid koos deze vlucht'), vervallen:T('rp.vervallen','niet meer actueel: de reis of de prijs is veranderd') };
    const mist = v => v.waardeMist.length ? ' · '+T('rp.mist','niet meegeteld')+': '+esc(v.waardeMist.join(', ')) : '';
    const waarde = v => v.waarde===null ? T('rp.waardeweg','De waarde van de hele reis is nu niet bekend') : (v.waardeMist.length?T('rp.waardedeel','Waarde van de reis, voor zover bekend'):T('rp.waarde','Waarde van de hele reis'))+': '+eur(v.waarde/100)+mist(v);
    const posten = o => Object.keys(SOORT).map(k=>SOORT[k]+' '+(o.kosten[k]===null?T('rp.onbekend','onbekend'):eur(o.kosten[k]/100))).join(', ');
    const minder = o => { const m = Object.keys(o.goedkoper).filter(k=>o.goedkoper[k]); return m.length ? ' · '+T('rp.minder','wordt goedkoper, niet afgetrokken')+': '+m.map(k=>SOORT[k]+' '+eur(o.goedkoper[k]/100)).join(', ') : ''; };
    const kaart = v => '<div class="'+(v.stand==='open'?'s-dbavhu':'s-q8bqou')+'" data-rpv="'+v.id+'">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(v.codenaam)+' · '+esc(v.reisnummer)+'</b><span class="sub">'+STAND[v.stand]+'</span></div>'+
      '<div class="sub">'+(v.reden==='geschrapt'?T('rp.geschrapt','De airline heeft de vlucht geschrapt.'):v.reden==='overstap-gemist'?T('rp.gemist','Het lid mist een overstap door een vertraging.'):v.reden==='terugreis-gemist'?T('rp.laat','Het lid landt te laat voor de terugreis.'):T('rp.zelf','Het lid wil een andere vlucht.'))+' '+waarde(v)+'</div>'+
      v.opties.map(o=>'<div class="sub h-mt30">'+(o.gekozen?'✓ ':'')+(o.richting==='terug'?T('rp.terug','Terug'):T('rp.heen','Heen'))+' '+esc(o.nummer||'')+' · '+esc(o.datum)+' '+esc(o.tijd)+(o.nlTijd?' ('+T('rp.nltijd','NL-tijd')+')':'')+' · '+T('rp.extra','extra kosten')+' '+eur(o.totaal/100)+' ('+posten(o)+')'+minder(o)+
        (o.zelfRegelen?' · '+o.zelfRegelen+' '+T('rp.zelfreg','keer moet het lid zelf iets verzetten; die kosten zijn onbekend'):'')+(o.vergoed===undefined?'':' · '+T('rp.vergoed','u vergoedt')+' '+eur(o.vergoed/100))+'</div>').join('')+
      [...new Set(v.opties.map(o=>o.bron))].map(b=>'<div class="sub h-mt30">'+T('rp.bron','De bedragen komen uit')+' '+esc(b)+'.</div>').join('')+
      (v.antwoord?'<div class="sub h-mt30">'+esc(v.antwoord.toelichting)+'</div>':'')+
      (v.stand==='open'?'<div class="h-mt45">'+Object.keys(SOORT).map(k=>'<label class="sub"><input type="checkbox" data-rpd="'+k+'"> '+SOORT[k]+' '+T('rp.gedekt','gedekt')+'</label> ').join('')+
        '<label class="sub"><input type="checkbox" data-rpr> '+T('rp.direct','Wij betalen de zaken rechtstreeks')+'</label></div>'+
        '<div class="row-gap h-mt45"><input class="st-in h-flex1" data-rpm type="number" min="0" step="0.01" placeholder="'+T('rp.max','Hoogste bedrag')+'" aria-label="'+T('rp.max','Hoogste bedrag')+'">'+
        '<input class="st-in h-flex2" data-rpt maxlength="240" placeholder="'+T('rp.uitleg','Uitleg voor het lid')+'" aria-label="'+T('rp.uitleg','Uitleg voor het lid')+'"><button class="abtn" data-rpja>'+T('rp.stuur','Stuur antwoord')+'</button></div>':'')+'</div>';
    /* Wat bij een andere vraag al is ingevuld blijft staan, en ook waar iemand typt. */
    const vak = id => [...el.querySelectorAll('[data-rpv]')].find(k => k.dataset.rpv === id), velden = k => k ? [...k.querySelectorAll('input')] : [], WAT = x => x.type === 'checkbox' ? 'checked' : 'value';
    const was = [...el.querySelectorAll('[data-rpv]')].map(k => [k.dataset.rpv, velden(k).map(x => x[WAT(x)])]), hier = el.contains(document.activeElement) && document.activeElement.closest('[data-rpv]'), plek = hier && [hier.dataset.rpv, velden(hier).indexOf(document.activeElement)];
    el.innerHTML = '<div class="st-sec h-mt140">'+T('rp.kop','Hulp tijdens een reis')+'</div><p class="sub">'+T('rp.sub','U antwoordt terwijl het lid nog kan kiezen. RTG beslist nooit over de dekking.')+'</p>'+
      '<div class="s-1ah2knl">'+[[d.kpi.open,T('rp.k1','vragen open')],[d.kpi.opgelost,T('rp.k2','reizen opgelost')],[eur(d.kpi.toegezegd/100),T('rp.k3','door u toegezegd')]].map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>'+
      (d.vragen.map(kaart).join('')||'<p class="sub">'+T('rp.leeg','Er zijn nu geen vragen.')+'</p>')+
      '<div class="st-sec h-mt100">'+T('rp.polissen','Gekoppelde reispolissen')+'</div><div class="row-gap" data-rpv="nodig"><input id="rpCode" class="st-in h-flex2" maxlength="60" placeholder="'+T('zp.codenaam','Codenaam van het lid')+'" aria-label="'+T('zp.codenaam','Codenaam van het lid')+'">'+
      '<input id="rpVan" class="st-in h-flex1" type="date" aria-label="'+T('rp.van','Geldig vanaf')+'"><input id="rpTot" class="st-in h-flex1" type="date" aria-label="'+T('rp.tot','Geldig tot en met')+'"><button class="abtn" id="rpNodig">'+T('rp.nodig','Nodig uit')+'</button></div>'+
      '<p class="sub h-mt30">'+T('rp.ja','Het lid moet zelf ja zeggen. Daarvoor ziet u niets.')+'</p>'+
      d.polissen.map(p=>'<div class="sub">'+esc(p.codenaam)+' · '+esc(p.van)+' '+T('rp.totm','t/m')+' '+esc(p.tot)+' · '+esc(p.status)+'</div>').join('');
    was.forEach(([id, w]) => velden(vak(id)).forEach((x, i) => { if (w[i] !== undefined) x[WAT(x)] = w[i]; }));
    if (plek && velden(vak(plek[0]))[plek[1]]) velden(vak(plek[0]))[plek[1]].focus();
    /* Is de vraag intussen veranderd (409), dan toont het scherm meteen hoe hij er
       nu voor staat. Bij een andere fout blijft staan wat er was ingevuld. */
    const stuur = async (pad, body) => { try { await API.call(pad, body); } catch(e){ toast(e.message); if (e.status !== 409 || !body.id) return; } if (!body.id) velden(vak('nodig')).forEach(x => { x.value = ''; }); renderReispolis(); };
    $('#rpNodig').addEventListener('click', () => stuur('/supplier/reispolis/uitnodigen', { codenaam: $('#rpCode').value, van: $('#rpVan').value, tot: $('#rpTot').value }));
    el.querySelectorAll('[data-rpja]').forEach(b => b.addEventListener('click', () => {
      const k = b.closest('[data-rpv]'), dekt = {}; k.querySelectorAll('[data-rpd]').forEach(x => { dekt[x.dataset.rpd] = x.checked; });
      stuur('/supplier/reispolis/antwoord', { id: k.dataset.rpv, dekt, max: Math.round(Number(k.querySelector('[data-rpm]').value) * 100), rechtstreeks: k.querySelector('[data-rpr]').checked, toelichting: k.querySelector('[data-rpt]').value });
    }));
  }
/* TIJD VAN HET TEAM (VRIJHEID.md): de kaart in het Kantoor waarin een
   leidinggevende beoordeelt wat op een MENS wacht en de bezetting per weekdag
   vastlegt. leverancier-16.js zet de lege kaart neer, bindKantoor roept
   laadTijdKaart aan. Dit deel staat tussen twee hele functies (na
   leverancier-55d.js): een deel dat midden in een functie valt, is onzichtbaar.

   Het overzicht opent alleen met een PERSOONLIJKE login: bij bijzonder verlof
   kan de reden erin staan, en die leest niet een gedeeld bedrijfsaccount. Wie
   met het bedrijfsaccount binnen is, krijgt de zin van de server te zien en
   geen lege kaart. Een afwijzing vraagt een reden, want de medewerker leest
   hem. */
  let tijdOv = null, tijdEisen = [];
  const TIJD_DAGEN = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
  const TIJD_STAP = { werkstand: 'Werk', dekking: 'Bezetting', bevoegdheden: 'Bevoegdheden', rust: 'Rust', eerlijkheid: 'Eerlijkheid', teamImpact: 'Team' };

  function tijdNaam(id){
    const m = ((state && state.staff) || []).find(x => String(x.id) === String(id));
    return m ? m.name : T('kt.tijd.onbekend', 'Onbekende medewerker');
  }

  function tijdWachtHtml(v){
    const stappen = Object.keys(TIJD_STAP).filter(k => v[k]).map(k =>
      '<div class="tkc-who">' + escT(T('kt.tijd.s.' + k, TIJD_STAP[k])) + ': ' + escT(v[k].stand) + (v[k].uitleg ? ' · ' + escT(v[k].uitleg) : '') + '</div>').join('');
    const alts = (v.alternatieven || []).map(a => '<div class="tkc-who">→ ' + escT(a.zin || '') + '</div>').join('');
    return '<div class="st-row h-stapel"><span>' + escT(tijdNaam(v.persoon)) + '<span class="sub">' + escT(v.datum) + (v.vanaf ? ' ' + escT(v.vanaf) : '') +
      ' · ' + escT(v.soort) + '</span></span>' + stappen + alts +
      (v.reden ? '<div class="tkc-who">' + T('kt.tijd.reden', 'Reden (alleen voor u)') + ': ' + escT(v.reden) + '</div>' : '') +
      '<input class="h-volbreed h-mt40" data-tijdreden="' + escT(v.id) + '" maxlength="500" placeholder="' + T('kt.tijd.waarom', 'Reden bij afwijzen (de medewerker leest hem)') + '">' +
      '<span class="acts h-mt40"><button class="obtn primary" data-tijdja="' + escT(v.id) + '">' + T('kt.vja', 'Goedkeuren') + '</button>' +
      '<button class="obtn warn" data-tijdnee="' + escT(v.id) + '">' + T('kt.vnee', 'Afwijzen') + '</button></span></div>';
  }

  function tijdEisHtml(e, i){
    const ver = Object.entries(e.vereist || {}).map(([c, n]) => c + ' ×' + n).join(', ');
    return '<div class="st-row"><span>' + TIJD_DAGEN[e.weekdag] + ' ' + escT(e.van) + ' ' + T('kt.tijd.tot', 'tot') + ' ' + escT(e.tot) + '<span class="sub">' +
      T('kt.tijd.min', 'minstens') + ' ' + e.minBezetting + (e.kamer ? ' · ' + escT(e.kamer) : '') + (ver ? ' · ' + escT(ver) : '') + '</span></span>' +
      '<span class="acts"><button class="obtn" data-tijdeisweg="' + i + '">' + T('kt.tijd.weg', 'Weg') + '</button></span></div>';
  }

  function renderTijdKaart(el, fout){
    const k = el.querySelector('#tijdKaart'); if (!k) return;
    const kop = '<h3>' + T('kt.tijd', 'Tijd van het team') + (tijdOv && tijdOv.wachtend.length ? ' (' + tijdOv.wachtend.length + ')' : '') + '</h3>';
    if (fout || !tijdOv){ k.innerHTML = kop + '<div class="tkc-who">' + escT(fout || T('kt.laden', 'Laden...')) + '</div>'; return; }
    const o = tijdOv;
    k.innerHTML = kop +
      '<div class="tkc-who">' + T('kt.tijd.deck', 'Wat het systeem niet zelf mag besluiten, wacht hier op u. Een verzoek dat veilig is, keurt het zelf goed; een dat niet kan, krijgt alternatieven.') + '</div>' +
      (o.wachtend.length ? o.wachtend.map(tijdWachtHtml).join('') : '<div class="tkc-who h-mt40">' + T('kt.tijd.leeg', 'Er wacht niets op u.') + '</div>') +
      '<div class="tkc-who h-mt60"><b>' + T('kt.tijd.bez', 'Bezetting per weekdag') + '</b></div>' +
      (tijdEisen.length ? tijdEisen.map(tijdEisHtml).join('') : '<div class="tkc-who">' + T('kt.tijd.geeneis', 'Nog geen bezetting vastgelegd, dus kan het systeem niet zeggen of iemand gemist kan worden: dan beslist u.') + '</div>') +
      '<div class="st-row h-wrap h-mt40"><select id="tijdDag">' + TIJD_DAGEN.map((d, i) => '<option value="' + i + '">' + d + '</option>').join('') + '</select>' +
      '<input type="time" id="tijdVan" value="09:00" aria-label="van"><input type="time" id="tijdTot" value="17:00" aria-label="tot">' +
      '<input type="number" id="tijdMin" min="0" value="1" aria-label="' + T('kt.tijd.min', 'minstens') + '">' +
      (o.kamers ? '<select id="tijdKamer"><option value="">' + T('kt.tijd.alle', 'hele huis') + '</option>' + o.kamers.map(c => '<option>' + escT(c) + '</option>').join('') + '</select>' : '') +
      '<button class="obtn" id="tijdEisPlus">+ ' + T('kt.tijd.plus', 'Voeg toe') + '</button></div>' +
      '<div class="tkc-act"><button class="tkc-ready" id="tijdEisBewaar">' + T('kt.tijd.bewaar', 'Bewaar de bezetting') + '</button></div>' +
      '<div class="tkc-who h-mt60"><b>' + T('kt.tijd.fd', 'Feestdagen') + '</b></div>' +
      '<div class="st-row h-wrap"><input class="h-flex1" id="tijdFd" value="' + escT(o.feestdagen.join(', ')) + '" placeholder="2026-12-25, 2026-12-26">' +
      '<button class="obtn" id="tijdFdBewaar">' + T('kt.tijd.bewaar2', 'Bewaar') + '</button></div>' +
      (o.ontbreekt.length ? '<div class="tkc-who h-mt60"><b>' + T('kt.tijd.niet', 'Wat het systeem niet weet') + '</b></div>' +
        o.ontbreekt.map(r => '<div class="tkc-who">' + escT(r) + '</div>').join('') : '');
    bindTijdKaart(el, k);
  }

  async function tijdKaartDoe(el, pad, lijf, klaar){
    try { await API.call(pad, lijf); if (klaar) toast(klaar); await laadTijdKaart(el); }
    catch(e){ toast(e.message); }
  }

  function bindTijdKaart(el, k){
    k.querySelectorAll('[data-tijdja]').forEach(b => b.addEventListener('click', () =>
      tijdKaartDoe(el, '/supplier/tijd/beoordeel', { id: b.dataset.tijdja, besluit: 'APPROVED' }, T('kt.tijd.ok', 'Goedgekeurd; de medewerker ziet het direct.'))));
    k.querySelectorAll('[data-tijdnee]').forEach(b => b.addEventListener('click', () => {
      const r = k.querySelector('[data-tijdreden="' + b.dataset.tijdnee + '"]');
      const reden = r ? r.value.trim() : '';
      if (!reden){ toast(T('kt.tijd.moet', 'Geef een reden: de medewerker leest hem.')); if (r) r.focus(); return; }
      tijdKaartDoe(el, '/supplier/tijd/beoordeel', { id: b.dataset.tijdnee, besluit: 'DECLINED', reden });
    }));
    k.querySelectorAll('[data-tijdeisweg]').forEach(b => b.addEventListener('click', () => {
      tijdEisen.splice(Number(b.dataset.tijdeisweg), 1); renderTijdKaart(el);
    }));
    const plus = k.querySelector('#tijdEisPlus'); if (plus) plus.addEventListener('click', () => {
      const kamer = k.querySelector('#tijdKamer');
      const e = { weekdag: Number(k.querySelector('#tijdDag').value), van: k.querySelector('#tijdVan').value, tot: k.querySelector('#tijdTot').value,
        minBezetting: Math.max(0, parseInt(k.querySelector('#tijdMin').value, 10) || 0), vereist: {} };
      if (kamer && kamer.value) e.kamer = kamer.value;
      tijdEisen.push(e); renderTijdKaart(el);
    });
    const bewaar = k.querySelector('#tijdEisBewaar'); if (bewaar) bewaar.addEventListener('click', () =>
      tijdKaartDoe(el, '/supplier/tijd/bezetting', { eisen: tijdEisen }, T('kt.tijd.bewaard', 'Bezetting bewaard.')));
    const fd = k.querySelector('#tijdFdBewaar'); if (fd) fd.addEventListener('click', () => {
      const lijst = k.querySelector('#tijdFd').value.split(/[\s,]+/).filter(Boolean);
      tijdKaartDoe(el, '/supplier/tijd/feestdagen', { feestdagen: lijst }, T('kt.tijd.bewaard2', 'Feestdagen bewaard.'));
    });
  }

  async function laadTijdKaart(el){
    if (!el.querySelector('#tijdKaart')) return;
    try { tijdOv = await API.call('/supplier/tijd/overzicht', {}); tijdEisen = (tijdOv.eisen || []).map(e => ({ ...e, vereist: { ...(e.vereist || {}) } })); }
    catch(e){ tijdOv = null; return renderTijdKaart(el, e.message); }
    renderTijdKaart(el);
  }
  /* ---------- Inrichting: wat de zaak zelf invult ----------

     Een nieuwe zaak begint leeg. Boven haar scherm staat wat er nog ontbreekt
     en waar ze het invult; daarna klapt het dicht en blijft het bereikbaar.
     Alleen een manager past aan. Bron: /supplier/inrichting. */
  // een prijs die nog niet is ingevuld is geen nul euro
  const inEur = x => (x == null ? T('in.nog','nog invullen') : eur(x));
  let inrichtOpen = {}, inrichtMeld = '';
  const inVeld = (v, waarde, id) => '<label class="sub h-mt45">'+esc(v.label)+(v.mag ? ' ('+T('in.mag','mag leeg')+')' : '')+
    (v.soort === 'keuze'
      ? '<select class="st-in" id="'+id+'" data-inv="'+esc(v.sleutel)+'"><option value="">'+T('in.kies','Kies')+'</option>'+
        v.opties.map(o => '<option'+(o === waarde ? ' selected' : '')+'>'+esc(o)+'</option>').join('')+'</select>'
      : '<input class="st-in" id="'+id+'" data-inv="'+esc(v.sleutel)+'" value="'+esc(waarde == null ? '' : waarde)+'" maxlength="'+(v.max || 80)+'" type="'+
        ({ tijd: 'time', datum: 'date' }[v.soort] || 'text')+'"'+(v.soort === 'getal' ? ' inputmode="decimal"' : '')+'>')+'</label>';
  const inRij = (l, r) => '<details class="s-q8bqou"><summary><b>'+esc(r ? (r.waarden.naam || r.id) : T('in.nieuw','Toevoegen'))+'</b>'+
    (r ? ' <span class="sub">'+esc(l.velden.filter(v => !['naam','nr'].includes(v.sleutel)).filter(v => r.waarden[v.sleutel] != null && r.waarden[v.sleutel] !== '').map(v => v.label.replace(/ \(.*/, '')+': '+r.waarden[v.sleutel]).join(' · '))+'</span>' : '')+'</summary>'+
    '<div data-inform="'+esc(l.sleutel)+'" data-inid="'+esc(r ? r.id : '')+'">'+
    l.velden.map((v, i) => inVeld(v, r ? r.waarden[v.sleutel] : '', 'in-'+l.sleutel+'-'+(r ? l.rijen.indexOf(r) : 'n')+'-'+i)).join('')+
    '<div class="row-gap h-mt50"><button class="obtn primary" type="button" data-inbewaar>'+(r ? T('in.bewaar','Bewaar') : T('in.voeg','Voeg toe'))+'</button>'+
    (r ? '<button class="obtn warn" type="button" data-inweg>'+T('in.weg','Haal weg')+'</button>' : '')+'</div></div></details>';

  async function renderInrichting(){
    const plekken = [...document.querySelectorAll('[data-inricht]')].filter(p => has(p.dataset.inricht));
    if (!plekken.length || !API.live) return;
    let d; try { d = await API.call('/supplier/inrichting', {}); }
    catch(e){ plekken.forEach(p => { p.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; }); return; }
    for (const p of plekken){
      const o = d.onderdelen.find(x => x.cap === p.dataset.inricht);
      if (o) tekenInrichting(p, o, d.magAanpassen);
    }
  }
  function tekenInrichting(p, o, mag){
    const mist = o.mist.length ? T('in.mist','Nog in te vullen')+': '+o.mist.join(', ')+'.' : T('in.klaar','Alles is ingevuld.');
    if (!mag){ p.innerHTML = o.mist.length ? '<div class="card"><p class="sub">'+esc(mist)+' '+T('in.manager','Een manager vult dit in.')+'</p></div>' : ''; return; }
    const open = inrichtOpen[o.cap] == null ? o.mist.length > 0 : inrichtOpen[o.cap];
    p.innerHTML = '<details class="card" data-inkaart'+(open ? ' open' : '')+'><summary><b>'+T('in.titel','Inrichting')+'</b> <span class="sub">'+esc(mist)+'</span></summary>'+
      '<p class="sub" role="status" data-inmeld>'+esc(inrichtMeld)+'</p>'+
      (o.basis.length ? '<div class="st-sec h-mt100">'+T('in.basis','Basis')+'</div><div data-inform="">'+o.basis.map((v, i) => inVeld(v, v.waarde, 'in-basis-'+o.cap+'-'+i)).join('')+
        '<div class="row-gap h-mt50"><button class="obtn primary" type="button" data-inbewaar>'+T('in.bewaar','Bewaar')+'</button></div></div>' : '')+
      o.lijsten.map(l => '<div class="st-sec h-mt100">'+esc(l.label)+'</div>'+l.rijen.map(r => inRij(l, r)).join('')+inRij(l, null)).join('')+'</details>';
    inrichtMeld = '';
    p.querySelector('[data-inkaart]').addEventListener('toggle', e => { if (e.target.matches('[data-inkaart]')) inrichtOpen[o.cap] = e.target.open; });
    const stuur = async (knop, pad, body, klaar) => {
      knop.disabled = true;
      try { await API.call(pad, Object.assign({ cap: o.cap }, body)); inrichtMeld = klaar; inrichtOpen[o.cap] = true; await renderInrichting(); inrichtHerteken(o.cap); }
      catch(e){ p.querySelector('[data-inmeld]').textContent = e.message; toast(e.message); knop.disabled = false; }
    };
    p.querySelectorAll('[data-inform]').forEach(f => {
      const lijst = f.dataset.inform, id = f.dataset.inid || null;
      f.querySelector('[data-inbewaar]').addEventListener('click', e => {
        const waarden = Object.fromEntries([...f.querySelectorAll('[data-inv]')].map(x => [x.dataset.inv, x.value]));
        stuur(e.target, lijst ? '/supplier/inrichting/rij' : '/supplier/inrichting/basis', lijst ? { lijst, id, waarden } : { waarden }, T('in.bewaard','Bewaard.'));
      });
      const weg = f.querySelector('[data-inweg]');
      if (weg) weg.addEventListener('click', () => { if (confirm(T('in.zeker','Dit weghalen?'))) stuur(weg, '/supplier/inrichting/rij/weg', { lijst, id }, T('in.weggehaald','Weggehaald.')); });
    });
  }
  function inrichtHerteken(cap){
    ({ alpine: renderAlpine, marina: renderMarina, gebouw: renderGebouw, golf: renderGolf, fitclub: renderFitclub, petcare: renderPetcare,
      beauty: renderBeauty, opvang: renderOpvang, weddings: renderWeddings, advies: renderAdvies, polis: renderPolis, reservations: renderTafels })[cap]();
  }
/* een cel op het zaakbord, en de samenvatting van schakelaars */
  function zbCel(n, label, waarschuw){
    return '<div class="b" style="flex:1;min-width:4.5rem;"><div class="v'+(waarschuw?' a':'')+'">'+n+'</div><div class="l">'+label+'</div></div>';
  }
  /* Gedeeld met de Boardroom: vat een rij aan/uit-schakelaars samen tot een
     rustige, inklapbare kop "titel · X/Y aan". Alleen open als er iets uit staat
     (de uitzondering telt), of wanneer de gebruiker erop tikt. Zo lijken alle
     schakelpanelen op elkaar en oogt veel opties nooit slordig. */
  function funcBlok(titel, functies, chipsHTML){
    const totaal = functies.length;
    const aan = functies.filter(f => f.aan).length;
    const uit = totaal - aan;
    const afwijkt = uit > 0;
    return '<button type="button" class="func-kop" data-funcblok>'+
      '<span class="func-chev">'+(afwijkt?'▾':'▸')+'</span>'+
      '<span class="func-naam">'+esc(titel)+'</span>'+
      '<span class="func-tel'+(afwijkt?' let':'')+'">'+aan+'/'+totaal+' '+T('fb.aan','aan')+(uit?' · '+uit+' '+T('fb.uit','uit'):'')+'</span></button>'+
      '<div class="func-body"'+(afwijkt?'':' hidden')+'>'+chipsHTML+'</div>';
  }
  /* Klap elk funcBlok in een container open/dicht (chevron mee). */
  function wireFuncBlok(root){
    if (!root) return;
    root.querySelectorAll('[data-funcblok]').forEach(k => k.addEventListener('click', () => {
      const body = k.nextElementSibling; if (!body) return;
      const chev = k.querySelector('.func-chev');
      const dicht = body.hidden; body.hidden = !dicht;
      if (chev) chev.textContent = dicht ? '▾' : '▸';
    }));
  }

  /* ---- het beveiligings-commandocentrum ---- */
  let bevDatum = null; // gekozen roosterdag
  function bevVandaag(){ return new Date().toISOString().slice(0,10); }
  async function renderBeveiliging(){
    const el = $('#bevWrap'); if (!el) return;
    if (!has('beveiliging')) { el.innerHTML=''; return; }
    let cmd, roo;
    if (!bevDatum) bevDatum = bevVandaag();
    try { cmd = await API.call('/supplier/beveiliging/command'); } catch(e){ el.innerHTML='<div class="softline">'+esc(e.message)+'</div>'; return; }
    try { roo = await API.call('/supplier/beveiliging/rooster', { van: bevDatum, dagen: 1 }); } catch(e){ roo = { dagen: [] }; }
    const b = cmd.budget || {};
    // 1) momentopname
    let h = '<div class="stats s-fmbhfn">'+
      zbCel(cmd.opDienst.length, T('bev.opdienst','Op dienst'))+
      zbCel(cmd.team, T('bev.team','Bewakers'))+
      zbCel(cmd.posten, T('bev.posten','Posten'))+
      zbCel(cmd.openVandaag, T('bev.openvandaag','Open vandaag'), cmd.openVandaag)+
      zbCel(cmd.openAanvragen, T('bev.aanvragen','Aanvragen'), cmd.openAanvragen)+
      zbCel(cmd.incidentenOpen, T('bev.incidenten','Incidenten'), cmd.incidentenOpen)+'</div>';
    if (cmd.sosActief) h += '<div class="card" style="border:1px solid var(--rood);background:#3a1420;color:#F4B8C6;margin-bottom:0.75rem;font-weight:600;">'+T('bev.sos','Actieve SOS! Een bewaker heeft de noodknop ingedrukt. Bekijk het incident en stuur bijstand.')+'</div>';
    // 2) functies aan/uit
    const bevChips = '<div class="s-c1fzjn">'+
      (cmd.functies||[]).map(f => '<button class="js-bevf" data-id="'+f.id+'" data-aan="'+f.aan+'" style="border:1px solid '+(f.aan?'#1f5637':'var(--rood)')+';background:'+(f.aan?'#12321f':'#3a1420')+';color:'+(f.aan?'#7EE0A3':'#F4B8C6')+';border-radius:0;padding:0.34rem 0.75rem;font-size:0.74rem;font-weight:600;font-family:inherit;">'+(f.aan?'● ':'○ ')+esc(f.naam)+'</button>').join('')+'</div>';
    h += funcBlok(T('bev.func','Functies (aan/uit)'), cmd.functies||[], bevChips);
    // 3) budget
    if (b.budgetUren){
      const kleur = b.overschrijding ? 'var(--rood)' : (b.pct>=85?'#E0A93A':'#7EE0A3');
      h += '<div class="st-sec">'+T('bev.budget','Budget & uren')+'</div>'+
        '<div class="card s-dj0tnd">'+
        '<div class="s-1s6beiz"><span>'+b.urenGepland+' / '+b.budgetUren+' '+T('bev.uur','uur')+' ('+b.maand+')</span><b>€ '+b.bestedBedrag+' / € '+b.budgetBedrag+'</b></div>'+
        '<div class="s-1hui97f"><div style="height:100%;width:'+Math.min(100,b.pct)+'%;background:'+kleur+';"></div></div>'+
        '<div class="sub h-mt40">'+esc(b.advies)+'</div>'+
        (b.perPost&&b.perPost.length? '<div class="sub h-mt40">'+b.perPost.map(p=>esc(p.naam)+': '+p.uren+' u (€ '+p.bedrag+')').join(' · ')+'</div>':'')+
        '<div class="s-1e47xc3"><input id="bevBudUren" type="number" min="0" placeholder="'+T('bev.buduren','budget-uren/mnd')+'" value="'+b.budgetUren+'" class="s-186ss1h">'+
        '<input id="bevBudTarief" type="number" min="0" placeholder="'+T('bev.tarief','tarief/uur')+'" value="'+b.tariefUur+'" class="s-186s51y">'+
        '<button class="abtn" id="bevBudSave">'+T('bev.opslaan','Opslaan')+'</button></div>'+
        '</div>';
    }
    // 4) rooster met AI-overname
    h += '<div class="st-sec">'+T('bev.rooster','Rooster')+'</div>'+
      '<div class="s-15oo0j7">'+
      '<input id="bevDag" type="date" value="'+bevDatum+'" class="s-k43idi">'+
      '<button class="abtn" id="bevAI">'+T('bev.ai','AI neemt het over')+'</button></div>';
    const dag = roo.dagen && roo.dagen[0];
    if (dag){
      h += '<div class="card s-xmivqi">'+ (dag.posten.length? dag.posten.map(p =>
        '<div class="s-l4s0j1">'+
          '<div class="s-7l4opl"><b>'+esc(p.post)+'</b>'+(p.open?'<span style="color:var(--rood);font-size:0.72rem;">'+p.open+' '+T('bev.open','open')+'</span>':'<span class="s-8zliaq">'+T('bev.gedekt','gedekt')+'</span>')+'</div>'+
          p.shifts.map(sl => '<div class="sub h-mt20">'+esc(sl.shift)+': '+
            (sl.bezet.length? sl.bezet.map(d=>'<span class="bev-chip'+(d.afwezig?' uit':d.status==='ingeklokt'?' on':'')+'"'+(d.afwezig?' title="'+esc(d.afwezig===true?T('bev.afwezig','afwezig'):d.afwezig)+'"':'')+'>'+esc(d.guardNaam||'?')+(d.afwezig?' · '+T('bev.afwezig','afwezig'):d.status==='ingeklokt'?' ●':'')+' <a data-schrap="'+d.id+'">✕</a></span>').join(' ') : '')+
            (sl.open? ' <button class="bev-plan" data-post="'+p.postId+'" data-shift="'+sl.shiftId+'">+ '+T('bev.plan','plan')+'</button>':'')+
          '</div>').join('')+
        '</div>'
      ).join('') : '<div class="softline">'+T('bev.geenpost','Nog geen posten. Voeg hieronder objecten toe.')+'</div>')+'</div>';
    }
    // 5) inzetaanvragen
    h += '<div class="st-sec">'+T('bev.inzet','Inzetaanvragen')+'</div>';
    const open = (cmd.functies||[]).find(f=>f.id==='aanvragen' && f.aan);
    h += '<div class="card s-xmivqi"><div id="bevAvLijst"></div>'+
      (open? '<div class="s-1738il7">'+
        '<input id="bevAvKlant" placeholder="'+T('bev.klant','klant')+'" class="s-186s51y">'+
        '<input id="bevAvObject" placeholder="'+T('bev.object','object/locatie')+'" class="s-186ss1h">'+
        '<input id="bevAvDatum" type="date" value="'+bevDatum+'" class="s-k42vdz">'+
        '<input id="bevAvAantal" type="number" min="1" value="1" class="s-186q83d" title="'+T('bev.aantal','aantal bewakers')+'">'+
        '<button class="abtn" id="bevAvAdd">'+T('bev.avadd','Aanvraag toevoegen')+'</button></div>':'')+
      '</div>';
    // 6) posten beheren
    const posten = cmd.postenLijst || [];
    h += '<div class="st-sec">'+T('bev.postbeheer','Posten & objecten')+'</div>'+
      '<div class="card s-xmivqi">'+
      (posten.length? posten.map(p => '<div class="s-lnqlha">'+
        '<span><b>'+esc(p.naam)+'</b>'+(p.klant?' · '+esc(p.klant):'')+' · '+(p.minMan||1)+' '+T('bev.man','man')+(p.orders?'<br><span class="sub">'+esc(p.orders)+'</span>':'')+'</span>'+
        '<button class="abtn ghost" data-postweg="'+p.id+'">✕</button></div>').join('') : '<div class="softline">'+T('bev.geenpost2','Nog geen posten.')+'</div>')+
      '<div class="s-1738il7">'+
      '<input id="bevPostNaam" placeholder="'+T('bev.postnaam','postnaam')+'" class="s-186ss1h">'+
      '<input id="bevPostKlant" placeholder="'+T('bev.klant','klant')+'" class="s-186s51y">'+
      '<input id="bevPostMin" type="number" min="1" value="1" class="s-186q83d" title="'+T('bev.min','min. bezetting')+'">'+
      '<button class="abtn" id="bevPostAdd">'+T('bev.postadd','Post toevoegen')+'</button></div></div>';
    // 7) incidenten
/* Vervolg van leverancier-56 (op de 10 kB-leesgrens geknipt toen het
   Meer-scherm er een knop bij kreeg -- RTG Commerce). De bundelvolgorde is
   alfabetisch, dus 56, 56a, 57: de tekst in apps/leverancier.js blijft
   letterlijk dezelfde. Dit deel: de staart van het beveiligingsbord. */
/* de incidenten op het beveiligingsbord */
    if (cmd.incidenten && cmd.incidenten.length){
      h += '<div class="st-sec">'+T('bev.incs','Incidenten')+'</div><div class="card h-mb50">'+
        cmd.incidenten.map(x => '<div class="h-lijstrij">'+
          '<span><b'+(x.ernst==='kritiek'||x.ernst==='hoog'?' class="h-rood"':'')+'>'+(x.sos?'':'')+esc(x.soort)+'</b> · '+esc(x.post)+' · '+esc(x.guardNaam||'')+'<br><span class="sub">'+esc(x.tekst)+'</span></span>'+
          '<button class="bev-inc h-zelfboven" data-id="'+x.id+'">'+(x.status==='open'?T('bev.afh','Afhandelen'):T('bev.heropen','Heropen'))+'</button></div>').join('')+'</div>';
    }
    el.innerHTML = h;
    wireFuncBlok(el);
    // bindingen
    el.querySelectorAll('.js-bevf').forEach(x => x.addEventListener('click', async () => {
      try { await API.call('/supplier/beveiliging/functie', { id:x.dataset.id, aan: x.dataset.aan!=='true' }); renderBeveiliging(); } catch(e){ toast(e.message); }
    }));
    const bind = (id, fn) => { const e2=$('#'+id); if (e2) e2.addEventListener('click', fn); };
    const dagInp = $('#bevDag'); if (dagInp) dagInp.addEventListener('change', () => { bevDatum = dagInp.value || bevVandaag(); renderBeveiliging(); });
    bind('bevAI', async () => { try { const r = await API.call('/supplier/beveiliging/planauto', { datum: bevDatum }); toast(r.uitleg); renderBeveiliging(); } catch(e){ toast(e.message); } });
    bind('bevBudSave', async () => { try { await API.call('/supplier/beveiliging/budget', { periodeUren: $('#bevBudUren').value, tariefUur: $('#bevBudTarief').value }); renderBeveiliging(); } catch(e){ toast(e.message); } });
    bind('bevAvAdd', async () => { try { await API.call('/supplier/beveiliging/aanvraag', { klant:$('#bevAvKlant').value, object:$('#bevAvObject').value, datum:$('#bevAvDatum').value, aantal:$('#bevAvAantal').value }); renderBeveiliging(); } catch(e){ toast(e.message); } });
    bind('bevPostAdd', async () => { try { await API.call('/supplier/beveiliging/post', { naam:$('#bevPostNaam').value, klant:$('#bevPostKlant').value, minMan:$('#bevPostMin').value }); renderBeveiliging(); } catch(e){ toast(e.message); } });
    el.querySelectorAll('.bev-plan').forEach(x => x.addEventListener('click', async () => {
      const gid = prompt(T('bev.wieplan','Welke bewaker? Typ de naam precies.')); if (!gid) return;
      const staff = (state.staff||[]).find(m => m.name.toLowerCase() === gid.trim().toLowerCase());
      if (!staff) { toast(T('bev.geenbewaker','Geen bewaker met die naam.')); return; }
      try { await API.call('/supplier/beveiliging/dienst', { postId:x.dataset.post, shiftId:x.dataset.shift, datum:bevDatum, guardId:staff.id }); renderBeveiliging(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-schrap]').forEach(x => x.addEventListener('click', async () => {
      try { await API.call('/supplier/beveiliging/dienst/weg', { id:x.dataset.schrap }); renderBeveiliging(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('.bev-inc').forEach(x => x.addEventListener('click', async () => {
      try { await API.call('/supplier/beveiliging/incident/beslis', { id:x.dataset.id }); renderBeveiliging(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-postweg]').forEach(x => x.addEventListener('click', async () => {
      try { await API.call('/supplier/beveiliging/post/weg', { id:x.dataset.postweg }); renderBeveiliging(); } catch(e){ toast(e.message); }
    }));
    // de aanvragenlijst los inladen (eigen endpoint met open + afgerond)
    bevLaadAanvragen();
  }
  async function bevLaadAanvragen(){
    const el = $('#bevAvLijst'); if (!el) return;
    let d; try { d = await API.call('/supplier/beveiliging/aanvragen'); } catch(e){ return; }
    if (!d.open.length && !d.afgerond.length){ el.innerHTML = '<div class="softline">'+T('bev.geenav','Nog geen inzetaanvragen.')+'</div>'; return; }
    el.innerHTML = d.open.map(a => '<div class="h-lijstrij">'+
      '<span><b>'+esc(a.klant)+'</b> · '+esc(a.object)+' · '+esc(a.datum)+' · '+a.aantal+'× '+esc(a.shiftId)+'</span>'+
      '<span class="h-rij3"><button class="abtn" data-avplan="'+a.ref+'">'+T('bev.avplan','Inplannen')+'</button>'+
      '<button class="abtn ghost" data-avweg="'+a.ref+'">'+T('bev.avweg','Afwijzen')+'</button></span></div>').join('')+
      (d.afgerond.length? '<div class="sub h-mt40">'+d.afgerond.slice(0,5).map(a=>esc(a.object)+' ('+esc(a.status)+')').join(' · ')+'</div>':'');
    el.querySelectorAll('[data-avplan]').forEach(x => x.addEventListener('click', async () => {
      try { const r = await API.call('/supplier/beveiliging/aanvraag/beslis', { ref:x.dataset.avplan, actie:'plan' }); toast(T('bev.ingepland','Ingepland en op het rooster gezet.')); renderBeveiliging(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-avweg]').forEach(x => x.addEventListener('click', async () => {
      try { await API.call('/supplier/beveiliging/aanvraag/beslis', { ref:x.dataset.avweg, actie:'afwijzen' }); renderBeveiliging(); } catch(e){ toast(e.message); }
    }));
  }
/* Vervolg van leverancier-56a. Dit deel: het Meer-scherm (alle overige
   functies als nette knoppen) en het begin van renderAll. */
  // alle overige functies als nette knoppen in het Meer-scherm
  function renderMeer(){
    const el = $('#meerWrap'); if (!el) return;
    // het afdelingenbord (dorp) is er voor kamers (hotel), de nachtzaak, restaurants en beachclubs
    const dorpKan = has('bookings') || ['bar', 'club', 'beachclub', 'restaurant'].includes(S && S.type);
    const keys = Object.keys(TABDEF).filter(k => !MAIN_TABS.includes(k) && (!TABDEF[k].cap || has(TABDEF[k].cap)) && (k !== 'bezorg' || !!(state && state.bezorg)) && (k !== 'dorp' || dorpKan));
    // vervoerszaken krijgen de Ghost Driver erbij: de vooruitkijkende
    // verkeersleider (eigen app-pagina, zelfde zaak-inlog)
    const ghost = has('rides')
      ? '<button class="meer-btn" data-ghost="1"><svg viewBox="0 0 24 24"><path d="M12 3a7 7 0 0 1 7 7v9l-2.3-2-2.4 2-2.3-2-2.3 2-2.4-2L5 19v-9a7 7 0 0 1 7-7z"/><circle cx="9.5" cy="11" r="1"/><circle cx="14.5" cy="11" r="1"/></svg><b>Ghost Driver</b></button>'
      : '';
    // een tweede scherm aansluiten: een extra beeldscherm dat schermvullend een
    // werkplek toont (keuken, bar, uit te serveren, kassa, gasten) of het
    // hoofdscherm spiegelt. Werkt op elke zaak; opent een eigen venster.
    const scherm = '<button class="meer-btn" data-scherm="1"><svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 20h8M12 17v3"/></svg><b>'+T('tab.scherm','Tweede scherm')+'</b></button>';
    // RTG Office hoort bij elke zaak: de team-drive met documenten,
    // rekenbladen en presentaties (zelfde zaak-inlog, eigen pagina)
    const office = '<button class="meer-btn" data-office="1"><svg viewBox="0 0 24 24"><path d="M6 2h9l3 3v17H6z"/><path d="M9 9h6M9 13h6M9 17h4"/></svg><b>RTG Office</b></button>';
    // RTMAIL voor de zaak: het postvak op de zaakcode, waar de draaiboeken hun
    // seintjes bezorgen (eigen pagina, zelfde zaak-inlog).
    const rtmail = '<button class="meer-btn" data-rtmail="1"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg><b>RTMAIL</b></button>';
    // Het marketingteam van de zaak (MARKETING.md): merkdossier, agents en de
    // balie waar de manager elk voorstel goedkeurt. Alleen voor de manager; de
    // server zegt hetzelfde, dit verbergt alleen een tegel die toch 403 geeft.
    const mktMag = (() => { const a = actor(); return !!(a.manager || a.role === 'manager' || !a.staffId); })();
    const marketing = mktMag ? '<button class="meer-btn" data-marketing="1"><svg viewBox="0 0 24 24"><path d="M4 10v4h3l6 4V6L7 10z"/><path d="M17 9a4 4 0 0 1 0 6"/></svg><b>Marketing</b></button>' : '';
    /* RTG Handel: inkoop bij andere zaken, over alle genres heen (eigen pagina,
       zelfde zaak-inlog). Zie server/kern/handelsketen.js. */
    const handel = '<button class="meer-btn" data-handel="1"><svg viewBox="0 0 24 24"><path d="M3 7h13l2 4h3v6H3z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/></svg><b>RTG Handel</b></button>';
    /* Mijn RTG-website: de automatische bedrijfssite op naam.rtg (eigen
       pagina, zelfde zaak-inlog). Zie server/kern/webplatform.js. */
    const festival = '<button class="meer-btn" data-festival="1"><svg viewBox="0 0 24 24"><path d="M3 20h18M5 20V9l7-5 7 5v11"/><path d="M9 20v-6h6v6"/></svg><b>' + T('tab.festival','Festival') + '</b></button>';
    const web = '<button class="meer-btn" data-zaakweb="1"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg><b>'+T('tab.zaakweb','Mijn website')+'</b></button>';
    /* RTG Commerce: verkoopwegen en retouren (COMMERCE.md). */
    const comm = '<button class="meer-btn" data-commerce="1"><svg viewBox="0 0 24 24"><path d="M4 7h16l-2 11H6z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg><b>'+T('tab.commerce','Verkoop &amp; retour')+'</b></button>';
    el.innerHTML = '<div class="meer-grid">' + keys.map(k =>
      '<button class="meer-btn" data-goto2="'+k+'"><svg viewBox="0 0 24 24">'+TABDEF[k].svg+'</svg><b>'+T('tab.'+k, TABDEF[k].label)+'</b></button>'
    ).join('') + web + office + rtmail + marketing + handel + ghost + festival + scherm + '</div>';
    el.querySelectorAll('[data-goto2]').forEach(b => b.addEventListener('click', () => openTab(b.dataset.goto2)));
    el.querySelectorAll('[data-festival]').forEach(b => b.addEventListener('click', () => { location.href = '/apps/festival.html'; }));
    el.querySelectorAll('[data-zaakweb]').forEach(b => b.addEventListener('click', () => { location.href = '/apps/zaakweb.html'; }));
    el.querySelectorAll('[data-office]').forEach(b => b.addEventListener('click', () => { location.href = '/apps/office.html?werk=zaak'; }));
    el.querySelectorAll('[data-rtmail]').forEach(b => b.addEventListener('click', () => { location.href = '/apps/leverancier-rtmail.html'; }));
    el.querySelectorAll('[data-marketing]').forEach(b => b.addEventListener('click', () => { location.href = '/apps/leverancier-marketing.html'; }));
    el.querySelectorAll('[data-commerce]').forEach(b => b.addEventListener('click', () => { location.href = '/apps/leverancier-commerce.html'; }));
    el.querySelectorAll('[data-handel]').forEach(b => b.addEventListener('click', () => { location.href = '/apps/handel.html'; }));
    el.querySelectorAll('[data-ghost]').forEach(b => b.addEventListener('click', () => { location.href = '/apps/ghost.html'; }));
    el.querySelectorAll('[data-scherm]').forEach(b => b.addEventListener('click', () => {
      window.open('/apps/scherm.html', 'rtg-scherm', 'width=1280,height=800');
      toast(T('scherm.geopend','Tweede scherm geopend. Sleep het venster naar uw extra beeldscherm en kies daar een werkplek of "Spiegel".'));
    }));
  }

  function renderAll(){
    $('#supIcon').textContent = S.icon;
    $('#supName').textContent = S.name;
    $('#supType').textContent = tType(S.typeLabel) + ' · ' + S.city;
    renderActor();
    if (stationMode){ renderStation(); return; }
/* alles opnieuw tekenen, en het actieve tabblad zichtbaar maken */
    renderHome(); renderOrders(); renderRides(); renderMenu(); renderPrice(); renderLocation(); renderKassa(); renderBezorg(); renderTickets(); renderVerhuur(); renderCharter(); renderVastgoed(); renderVracht(); renderGebouw(); renderGolf(); renderFitclub(); renderBeauty(); renderPetcare(); renderOpvang(); renderMarina(); renderWeddings(); renderAdvies(); renderPolis(); renderZorgpolis(); renderReispolis(); renderAlpine(); renderInrichting(); renderBoerderij(); renderCreator(); renderSamenwerking(); renderFacturen(); renderRtfMarkt(); renderRetail(); renderModeBezorg(); renderWinkelvloer(); renderZorgbalieLev(); renderVerkoop(); renderGroothandel(); renderInkoop(); renderZaakBoard(); renderBeveiliging(); renderPaspoort(); renderContracten(); renderOnbCfg(); renderRooms(); renderDorp(); renderMinibar(); renderKlussen(); renderTafels(); renderBeheer(); renderDoors(); renderGasten(); renderGChat(); laadInbox(); renderPage(); renderTeam(); renderBorden(); renderReviews(); renderRegie(); renderVoorraad(); renderMeer(); renderAIChips();
    // Zorg dat het actieve tabblad ook echt zichtbaar is: de tabbar-knop staat al
    // op 'active', maar zonder deze aanroep krijgt geen enkele .view de active-klasse
    // en blijft het overzicht leeg bij de eerste render.
    if (!document.querySelector('.view.active')){
      const knop = document.querySelector('.tabbar button.active');
      openTab(knop ? knop.dataset.tab : 'home');
    }
  }

  function actor(){ return (state && state.actor) || { name:'Beheer', role:'manager', manager:true }; }
  function renderActor(){
    const a = actor();
    $('#actorAv').textContent = initials(a.name);
    $('#actorName').textContent = a.name;
  }

  // ---- home ----
  function renderHome(){
    const open = (state.orders||[]).filter(o => !['geserveerd','geweigerd','terugbetaald'].includes(o.status));
    /* `paid` betekent sinds de tegenboeking "er IS betaald" en niet "het geld
       ligt hier". Wie hier alleen `paid` leest, telt een teruggestorte bon mee
       in "Ontvangen" -- en dat valt niemand op, want er staat gewoon een bedrag. */
    const revenue = (state.orders||[]).filter(o=>o.paid && !o.refunded).reduce((s,o)=>s+o.total,0);
    $('#homeH').textContent = T('sup.hello','Goedendag,') + ' ' + S.name.split(' ')[0] + '.';
    const rating = state.reviews && state.reviews.rating;
    $('#homeSub').textContent = tType(S.typeLabel) + (rating ? ' ·  ' + rating.score + ' (' + rating.aantal + ' reviews)' : '') + ' · ' + T('sup.connected','verbonden met RTG');
    let stat = '';
    if (has('orders')) stat += '<div class="b"><div class="l">'+T('sup.openorders','Open orders')+'</div><div class="v a">'+open.length+'</div></div>';
    if (has('rides')) stat += '<div class="b"><div class="l">'+T('tab.rides','Ritten')+'</div><div class="v a">'+(state.rides||[]).length+'</div></div>';
    if (has('bookings')) stat += '<div class="b"><div class="l">'+T('sup.bookings','Boekingen')+'</div><div class="v a">'+(state.orders||[]).length+'</div></div>';
    stat += '<div class="b"><div class="l">'+T('sup.received','Ontvangen')+'</div><div class="v g">'+eur(revenue)+'</div></div>';
    $('#homeStat').innerHTML = stat;
    let extra = '';

    // Vandaag nog doen: alles wat aandacht vraagt, met een sprong naar de juiste tab
    const todos = [];
    const unreadChats = (state.guestChats || []).reduce((n, c) => n + (c.unread || 0), 0);
    if (unreadChats) todos.push({ icon:'', txt: unreadChats + ' ' + T('todo.chats','onbeantwoord(e) gastbericht(en)'), tab:'gchat' });
    const newOrders = (state.orders || []).filter(o => o.status === 'nieuw').length;
    if (newOrders) todos.push({ icon:'', txt: newOrders + ' ' + T('todo.orders','nieuwe bestelling(en)'), tab:'orders' });
    const newRides = (state.rides || []).filter(r => r.status === 'aangevraagd').length;
    if (newRides) todos.push({ icon:'', txt: newRides + ' ' + T('todo.rides','open ritaanvraag/-vragen'), tab:'rides' });
    if (state.minibar){
      const roomsAll = (state.rooms || []).map(r => r.name);
      const notCounted = roomsAll.filter(r => !state.minibar.countedToday.includes(r));
      if (notCounted.length) todos.push({ icon:'', txt: notCounted.length + ' ' + T('todo.minibar','minibar(s) nog tellen'), tab:'minibar' });
    }
    const openRooms = Object.keys((state.pos && state.pos.openRooms) || {}).length;
    if (openRooms) todos.push({ icon:'', txt: openRooms + ' ' + T('todo.folio','open kamerrekening(en)'), tab:'kassa' });
    const dirty = (state.rooms || []).filter(r => r.hk && (r.hk.status === 'vuil')).length;
    if (dirty) todos.push({ icon:'', txt: dirty + ' ' + T('todo.dirty','kamer(s) schoon te maken'), tab:'rooms' });
    const defect = (state.rooms || []).filter(r => r.hk && r.hk.status === 'defect').length;
    if (defect) todos.push({ icon:'', txt: defect + ' ' + T('todo.defect','kamer(s) defect'), tab:'rooms' });
    const openTickets = (state.tickets || []).filter(t => t.status !== 'klaar').length;
    if (openTickets) todos.push({ icon:'', txt: openTickets + ' ' + T('todo.tickets','open klus(sen)'), tab:'klussen' });
    const newApps = (state.applications || []).filter(x => x.status === 'nieuw').length;
    if (newApps) todos.push({ icon:'', txt: newApps + ' ' + T('todo.apps','nieuwe sollicitatie(s)'), tab:'team' });
    const openRes = (state.reserveringen || []).filter(r => r.status === 'aangevraagd').length;
    if (openRes) todos.push({ icon:'', txt: openRes + ' ' + T('todo.res','open reservering(en) om te bevestigen'), tab:'orders' });
    extra += '<div class="card"><div class="tt-h">' + T('todo.h','Vandaag nog doen') + '</div>' +
      (todos.length ? todos.map(t =>
        '<button class="todo-row" data-goto="' + t.tab + '"><span>' +RTGGlyf.tekst(t.icon)+ '</span><b>' + t.txt + '</b><i>›</i></button>'
      ).join('') : '<div class="s-12fq584">✓ ' + T('todo.none','Alles is bij. Geen openstaande acties.') + '</div>') +
      (actor().manager ? '<button class="todo-row" id="homeBoek"><span></span><b>' + T('home.boek','Boekhouding, commissie en facturen van RTG') + '</b><i>›</i></button>' : '') +
      '</div>';

    // recente reviews van gasten (1-5 sterren, geplaatst na afronding)
    const recentRevs = (state.reviews && state.reviews.recent) || [];
    if (recentRevs.length){
      extra += '<div class="card"><div class="tt-h">' + T('rev.h','Recente reviews') + '</div>' +
        recentRevs.slice(0,3).map(r =>
          '<div class="s-w1gbnz"><b>' + ''.repeat(r.score) + '<span style="opacity:0.25;">' + ''.repeat(5 - r.score) + '</span></b> <span class="cn">' + r.codename + '</span>' +
          (r.tekst ? '<div class="s-1jxqkiq">' + r.tekst + '</div>' : '') + '</div>'
        ).join('') + '</div>';
    }

    const guests = (state.guests || []);
    if (guests.length){
      extra += '<div class="card s-1ms83wl"><div class="s-1ja3gvh"><span class="livedot"></span>'+T('sup.enroute','Gasten onderweg naar u')+'</div>'+
        guests.map(g => '<div class="guest-row"><span class="cn">'+g.codename+'</span>'+
          (g.arrived?'<span class="ge here">✓ '+T('sup.arrived','gearriveerd')+'</span>':(g.etaMin!=null?'<span class="ge"><b>'+g.etaMin+'</b> '+T('sup.minaway','min')+'</span>':'<span class="ge">'+T('sup.enrouteshort','onderweg')+'</span>'))+
        '</div>').join('')+'</div>';
    }
    extra += '<div class="card"><div class="s-e7z6gs">'+T('sup.yourprice','Uw prijs voor RTG-leden')+'</div>'+
      '<div class="s-de44td">'+T('sup.pricebody','U levert RTG-leden uw beste prijs; RTG brengt de gasten. Wat RTG inhoudt, staat bij Boekhouding in uw verkoopafspraak. Bij RTG Pay gaat ook het tarief van de betaaldienst eraf.')+'</div>'+
      '<button class="obtn primary h-mt80" data-goto="price">'+T('sup.newprice','Nieuwe prijs doorgeven')+'</button></div>';
    if (has('menu')) extra += '<div class="card"><div class="s-e7z6gs">'+T('sup.menu','Menukaart')+'</div><div class="s-de44td">'+(state.menu||[]).length+' '+T('sup.dishesvisible','gerechten zichtbaar voor gasten.')+'</div><button class="obtn h-mt80" data-goto="menu">'+T('sup.viewmenu','Bekijk menu')+'</button></div>';
    $('#homeExtra').innerHTML = extra;
    laadPrijsMeldingen();
    const boek = $('#homeBoek'); if (boek) boek.addEventListener('click', () => { kantoorSec = 'fin'; enterStation('kantoor'); });
    document.querySelectorAll('#content [data-goto]').forEach(b => b.addEventListener('click', ()=>openTab(b.dataset.goto)));
  }

  // ---- orders ----
  const NEXT = { 'nieuw':'in bereiding', 'in bereiding':'klaar', 'klaar':'geserveerd' };
  function pillClass(st){ return st==='nieuw'?'nieuw':st==='in bereiding'?'bereiding':(st==='klaar'||st==='geserveerd')?'klaar':''; }
  // Met het componentframework (Util.el): tekst (gast-codenaam, gerechtnamen,
  // allergie) wordt structureel als tekstknoop gezet -> altijd veilig, en elke
  // knop draagt zijn eigen handler (geen losse her-binding meer).
  function orderKaart(o){
/* een bestelkaart opbouwen */
    const E = Util.el;
    return E('div', { class: 'order', dataset: { ref: o.ref } },
      E('div', { class: 'top' },
        E('div', {},
          E('div', { class: 'who' }, T('sup.guest', 'Gast') + ' ', E('span', { class: 'cn' }, o.customerCodename)),
          E('div', { class: 'ref' }, o.ref + ' · ' + timeAgo(o.at)),
          (o.pickup && !['geserveerd', 'geweigerd', 'terugbetaald'].includes(o.status))
            ? E('div', { class: 'pickup' }, T('sup.pickup', 'Ophaalcode') + ' ', E('b', {}, o.pickup)) : null),
        E('div', { style: { textAlign: 'right' } },
          E('div', { class: 'amt' }, eur(o.total)),
          E('div', { style: { marginTop: '0.3rem' } }, E('span', { class: 'pill ' + pillClass(o.status) }, tStatus(o.status))))),
      E('ul', {}, o.items.map(i => E('li', {}, E('span', {}, i.qty + '× ' + i.name), E('span', {}, eur(i.price * i.qty))))),
      o.guestArrived ? E('div', { class: 'enroute here' }, '' + T('sup.guesthere', 'Gast is gearriveerd. Serveer nu.'))
        : (o.guestEtaMin != null ? E('div', { class: 'enroute' }, '' + T('sup.guesteta', 'Gast onderweg, arriveert over ~') + o.guestEtaMin + ' ' + T('sup.min', 'min') + '. ' + T('sup.readyontime', 'Zet op tijd klaar.')) : null),
      o.allergyNote ? E('div', { class: 'allergy' }, '' + T('sup.allergy', 'Allergie:') + ' ' + o.allergyNote) : null,
      o.zorg ? E('div', { class: 'allergy' }, '' + T('sup.zorgp', 'Zorgprofiel gast:') + ' ' + zorgTekst(o.zorg)) : null,
      o.tagSalon ? E('div', { class: 'salon' }, '✦ ' + T('sup.wantssalon', 'Gast wil dit taggen voor De Salon')) : null,
      E('div', { class: 'acts' },
        E('span', { class: 'pill ' + (o.paid ? 'betaald' : 'onbetaald') },
          o.refunded ? T('sup.refunded', 'terugbetaald') : (o.paid ? '✓ ' + T('bo.paid', 'betaald') : T('sup.notpaid', 'nog niet betaald'))),
        NEXT[o.status] ? E('button', { class: 'obtn primary js-next', onclick: () => setStatus(o.ref, NEXT[o.status]) }, T('sup.markas', 'Markeer:') + ' ' + tStatus(NEXT[o.status])) : null,
        o.status === 'nieuw' ? E('button', { class: 'obtn warn js-reject', onclick: () => setStatus(o.ref, 'geweigerd') }, T('sup.reject', 'Weiger')) : null,
        (o.paid && !o.refunded) ? E('button', { class: 'obtn warn js-refund', onclick: () => refund(o.ref) }, T('sup.refund', 'Terugstorten')) : null));
  }
  function renderOrders(){
    renderReserveringen();
    laadEtenWerkblad();
    const list = state.orders || [];
    const wrap = $('#orderList');
    if (!list.length){ Util.vervang(wrap, Util.el('div', { class: 'empty' }, T('sup.noorders', 'Nog geen bestellingen. Zodra een RTG-gast bij u bestelt, verschijnt het hier, live.'))); return; }
    Util.vervang(wrap, list.map(orderKaart));
  }

  const RES_PILL = { aangevraagd:'nieuw', bevestigd:'bereiding', aangekomen:'klaar' };
  function resStatusTekst(st){
    return st==='aangevraagd'?T('res.st.nieuw','nieuw'):st==='bevestigd'?T('res.bevestigd','bevestigd'):st==='aangekomen'?T('res.st.er','aan tafel'):st==='no-show'?'no-show':st==='afgerond'?T('res.st.weg','vertrokken'):st==='tegenvoorstel'?T('res.st.voorstel','wacht op de gast'):st;
  }
  function resRij(r, vandaag){
    const knoppen = [];
    if (r.status === 'aangevraagd') knoppen.push('<button class="obtn primary js-resok">'+T('res.ok','Bevestig')+'</button>','<button class="obtn warn js-resnee">'+T('sup.reject','Weiger')+'</button>');
    if (r.status === 'bevestigd'){
      knoppen.push('<button class="obtn js-restafel">'+(r.tafel?esc(r.tafel):T('res.tafel','Tafel'))+'</button>');
      if (vandaag) knoppen.push('<button class="obtn primary js-reser">'+T('res.er','Gast is er')+'</button>','<button class="obtn warn js-resno">'+T('res.noshow','No-show')+'</button>');
    }
    knoppen.push(...resUitzonderKnoppen(r, vandaag)); // andere tijd, doorzetten, annuleren: leverancier-84a0c.js
    if (r.status === 'aangekomen') knoppen.push('<button class="obtn js-resweg">'+T('res.weg','Vertrokken')+'</button>');
    return '<div class="s-18ylv35" data-res="'+r.id+'">'+
      '<span><b>'+r.tijd+'</b> · <b class="cn">'+esc(r.customerCodename)+'</b> · '+r.personen+'p'+
        (r.tafel?' ·  '+esc(r.tafel):'')+(r.notitie?' ·  '+esc(r.notitie):'')+(vandaag&&r.datum===planDag?'':' · '+r.datum)+(r.aanbetaling?' · '+esc(r.aanbetaling.uitleg):'')+resUitzonderTekst(r)+
        (r.zorg?'<span class="s-12agxa1">'+esc(zorgTekst(r.zorg))+'</span>':'')+'</span>'+
      (knoppen.length ? '<span class="s-mif44q">'+knoppen.join('')+'</span>'
        : '<span class="pill '+(RES_PILL[r.status]||'klaar')+' s-11qsifn">'+resStatusTekst(r.status)+'</span>')+'</div>';
  }
  let planDag = null; // de dag van de planning; een open tafel van gisteren krijgt zijn datum erbij
  async function renderReserveringen(){
    const wrap = $('#resWrap');
    if (!wrap) return;
    const later = (state.reserveringen || []).filter(r => r.datum > new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date()) && ['aangevraagd','tegenvoorstel','bevestigd'].includes(r.status));
    let plan = null;
    try { plan = await API.call('/supplier/tafelplan', {}); } catch(e){ plan = { reserveringen: [], tafels: [], verwachtePersonen: 0, openAanvragen: 0, zonderTafel: 0 }; }
    planDag = plan.datum || null;
    if (!plan.reserveringen.length && !later.length && !plan.tafels.length){ wrap.innerHTML = ''; return; }
    const chips = plan.tafels.length
      ? '<div class="pos-chips h-mt50">'+plan.tafels.map(t => t.status==='vrij'
        ? '<span><button class="obtn js-walkin" data-tafel="'+esc(t.name)+'" style="padding:0.15rem 0.5rem;">'+esc(t.name)+' · '+T('res.vrij','vrij')+'</button></span>'
        : '<span>'+esc(t.name)+' · '+t.status+(t.reserveringen.length?' · '+t.reserveringen.join(', '):'')+(t.rekening?' · '+eur(t.rekening.totaal):'')+'</span>').join('')+'</div>'+ '<div class="softline h-mt30">'+T('res.walkins','Een vrije tafel aantikken plaatst een walk-in.')+'</div>' : '';
    const rekeningen = plan.tafels.filter(t => t.rekening);
    const rekBlok = rekeningen.length
      ? rekeningen.map(t => '<div class="s-ejem2y" data-tafelrek="'+esc(t.name)+'">'+
          '<span><b>'+esc(t.name)+'</b> · '+t.rekening.posten+' '+T('pos.posts','post(en)')+' · <b class="s-12itpbj">'+eur(t.rekening.totaal)+'</b></span>'+
          '<span class="s-1wrzvzr">'+
            '<button class="obtn primary js-rekpay" data-method="rtgpay">RTG Pay</button>'+
            '<button class="obtn js-reksplit">'+T('res.splits','Splits')+'</button>'+
            '<button class="obtn js-rekpay" data-method="contant">'+T('pos.cash','Contant')+'</button></span>'+
        '</div>').join('')
      : '';
    wrap.innerHTML = '<div class="card"><div class="tt-h">'+T('res.vandaag','Tafelplanning vandaag')+'</div>'+
      '<div class="pos-chips h-mt40">'+
        '<span>'+plan.verwachtePersonen+' '+T('res.verwacht','verwacht')+'</span>'+
        (plan.openAanvragen?'<span>'+plan.openAanvragen+' '+T('res.open','open aanvraag(en)')+'</span>':'')+
        (plan.zonderTafel?'<span>'+plan.zonderTafel+' '+T('res.zonder','zonder tafel')+'</span>':'')+
      '</div>'+chips+rekBlok+
      (plan.reserveringen.length ? plan.reserveringen.map(r => resRij(r, true)).join('') : '<div class="softline h-mt50">'+T('res.leeg','Nog geen reserveringen voor vandaag.')+'</div>')+
      '</div>'+
      (later.length ? '<div class="card"><div class="tt-h">'+T('res.later','Komende dagen')+'</div>'+later.map(r => resRij(r, false)).join('')+'</div>' : '');
    // een open rekening afrekenen: RTG Pay (met tap to pay) of contant, tafel weer vrij
/* een tafel afrekenen */
    wrap.querySelectorAll('[data-tafelrek]').forEach(el => {
      const rekenAf = async (extra) => {
        const body = Object.assign({ room: el.dataset.tafelrek }, extra);
        try {
          if (body.method === 'rtgpay'){
            /* Met de kaart erbij (leverancier-61.js). Zonder bedrag: bij het
             uitchecken telt de SERVER de open posten op, dus wat deze bon
             kost weet dit scherm nog niet. Liever geen regel dan een
             verzonnen regel. */
          body.payCode = await payCodeMetKaart(); if (!body.payCode) return;
            body.idem = RTGIdem('trek');
          }
          const d = await API.call('/supplier/pos/checkout', body);
          let boodschap = T('res.rekklaar','Rekening afgerekend:')+' '+el.dataset.tafelrek+', '+eur(d.sale.total)+' ('+methodLabel(d.sale.method)+')'+(d.voorafCenten?'. '+T('res.vooraf','Vooraf betaald:')+' '+eur(d.voorafCenten/100)+', '+T('res.nogte','nu te betalen:')+' '+eur(d.restCenten/100):'');
          if (d.gesplitst) boodschap += ' · '+T('res.gesplitst','gesplitst met')+' '+d.gesplitst.vrienden+' ('+eur(d.gesplitst.perPersoon/100)+' p.p.)';
          if (d.splitsFout) boodschap += ' · '+d.splitsFout;
          toast(boodschap);
          if (d.melding) window.alert(d.melding);
          await refresh(); renderReserveringen();
        } catch(e){ betaalFout(body, e); }
      };
      el.querySelectorAll('.js-rekpay').forEach(b => b.addEventListener('click', () => rekenAf({ method: b.dataset.method })));
      // splitsen: een gast betaalt het geheel met RTG Pay, de tafelgenoten
      // krijgen meteen een Klompje voor hun deel, uit naam van de betaler
      const sp = el.querySelector('.js-reksplit'); if (sp) sp.addEventListener('click', () => {
        const namen = window.prompt(T('res.splitswie','Codenamen van de tafelgenoten (met komma); de betaler tikt zo zijn code:'));
        if (!namen) return;
        rekenAf({ method: 'rtgpay', splitsMet: namen.split(',').map(x => x.trim()).filter(Boolean) });
      });
    });
    wrap.querySelectorAll('.js-walkin').forEach(b => b.addEventListener('click', async () => {
      const p = window.prompt(T('res.walkinp','Walk-in aan '+b.dataset.tafel+': met hoeveel personen?'), '2');
      if (!p) return;
      try { await API.call('/supplier/walkin', { tafel: b.dataset.tafel, personen: Number(p) }); toast(''+T('res.walkintoast','Walk-in geplaatst.')); renderReserveringen(); }
      catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-res]').forEach(el => {
      const doe = async (pad, body, boodschap) => {
        try { await API.call(pad, body); if (boodschap) toast(boodschap); await refresh(); }
        catch(e){ toast(e.message); }
      };
      const id = el.dataset.res;
      const ok = el.querySelector('.js-resok'); if (ok) ok.addEventListener('click', () => doe('/supplier/reservering/beslis', { id, action:'bevestig' }, ''+T('res.oktoast','Reservering bevestigd; de gast hoort het meteen.')));
      const nee = el.querySelector('.js-resnee'); if (nee) nee.addEventListener('click', () => doe('/supplier/reservering/beslis', { id, action:'weiger' }, T('res.neetoast','Reservering geweigerd.')));
      const tf = el.querySelector('.js-restafel'); if (tf) tf.addEventListener('click', () => {
        const namen = plan.tafels.map(t => t.name);
        const keuze = window.prompt(T('res.tafelp','Welke tafel?')+' ('+namen.join(', ')+')');
        if (keuze) doe('/supplier/reservering/tafel', { id, tafel: keuze.trim() }, ''+T('res.tafeltoast','Tafel toegewezen; de gast krijgt bericht.'));
      });
      bindResUitzonder(el, id, doe);
      const er = el.querySelector('.js-reser'); if (er) er.addEventListener('click', () => doe('/supplier/reservering/komst', { id, actie:'aangekomen' }, T('res.ertoast','Welkom; de tafel staat op bezet.')));
      const no = el.querySelector('.js-resno'); if (no) no.addEventListener('click', () => doe('/supplier/reservering/komst', { id, actie:'no-show' }, T('res.noshowtoast','Gemeld als no-show; de tafel is weer vrij.')));
      const weg = el.querySelector('.js-resweg'); if (weg) weg.addEventListener('click', () => doe('/supplier/reservering/komst', { id, actie:'vertrokken' }, T('res.wegtoast','Afgerond; de tafel is weer vrij.')));
    });
  }
  async function setStatus(ref, status){
    try { await API.call('/supplier/order/status', {ref, status}); toast(T('sup.status','Status:')+' '+tStatus(status)); await refresh(); }
    catch(e){ toast(e.message); }
  }
  async function refund(ref){
    try { const d = await API.call('/supplier/refund', {ref}); toast(T('sup.refundedtoast','Terugbetaald:')+' '+eur(d.order.total)); await refresh(); }
    catch(e){ toast(e.message); }
  }

  // ---- rides (taxi/jet) ----
  const NEXT_RIDE = { 'aangevraagd':'geaccepteerd', 'geaccepteerd':'onderweg', 'onderweg':'aangekomen', 'aangekomen':'aan-boord', 'aan-boord':'afgerond',
                      'rijdt':'afgerond', 'gearriveerd':null };
  const RIDE_NEXT_LABEL = { 'geaccepteerd':'sup.ride.accept', 'onderweg':'sup.ride.go', 'aangekomen':'sup.ride.atpickup', 'aan-boord':'sup.ride.driving', 'afgerond':'sup.ride.done' };
  const RIDE_NEXT_NL = { 'geaccepteerd':'Accepteer de rit', 'onderweg':'Ik rijd naar de gast', 'aangekomen':'Ik sta voor', 'aan-boord':'Gast aan boord', 'afgerond':'Rit afronden' };
  const RIT_KLAAR = st => st === 'gearriveerd' || st === 'afgerond' || st === 'geweigerd';
  function ridePill(st){ return st==='aangevraagd'?'nieuw':RIT_KLAAR(st)?'klaar':'bereiding'; }
  function ritRegel(r){
    return (r.passengers?''+r.passengers+' ':'')+(r.luggage?''+r.luggage+' ':'')+(r.km?'· '+r.km+' km ':'')+(r.quote?'· <b class="s-12itpbj">'+eur(r.quote)+'</b>':'');
  }
  function renderRides(){
    const list = (state.rides || []).filter(r => !RIT_KLAAR(r.status));
    $('#rideList').innerHTML = list.length ? list.map(r => {
      const nxt = NEXT_RIDE[r.status];
      const eta = (r.status === 'aangevraagd' || r.status === 'onderweg')
        ? (r.pickupEtaMin != null ? '<div class="enroute">'+T('sup.pickupeta','Gast op ~')+r.pickupEtaMin+' '+T('sup.min','min')+' '+T('sup.rijden','rijden')+'.</div>' : '')
        : (r.status === 'rijdt' && r.dropEtaMin != null ? '<div class="enroute">'+T('sup.dropeta','Aankomst bestemming over ~')+r.dropEtaMin+' '+T('sup.min','min')+'.</div>' : '');
      return '<div class="order" data-rref="'+r.ref+'">'+
        '<div class="top"><div><div class="who">'+T('sup.guest','Gast')+' <span class="cn">'+r.customerCodename+'</span></div>'+
          '<div class="ref">'+(r.from||'')+' → '+(r.to||T('sup.opendest','open bestemming'))+' · '+timeAgo(r.at)+'</div></div>'+
          '<span class="pill '+ridePill(r.status)+'">'+tStatus(r.status)+'</span></div>'+
        '<div class="ref h-mt25">'+ritRegel(r)+
          (r.driver?' ·  '+r.driver.name+(r.vehicle?' ('+r.vehicle.name+')':''):' · <span class="s-1q1tsw1">'+T('sup.ride.nodriver','nog geen chauffeur')+'</span>')+'</div>'+
        (r.note?'<div class="ref">'+r.note+'</div>':'')+
        (r.zorg?'<div class="allergy">'+T('sup.zorgp','Zorgprofiel gast:')+' '+esc(zorgTekst(r.zorg))+'</div>':'')+
        eta +
        '<div class="acts">'+
          (nxt?'<button class="obtn primary js-rnext">'+T(RIDE_NEXT_LABEL[nxt], RIDE_NEXT_NL[nxt])+'</button>':'')+
          (r.status==='aangekomen'?'<button class="obtn warn js-rweg">'+T('sup.ride.noshow','Gast kwam niet')+'</button>':'')+
          (r.status==='aangevraagd'?'<button class="obtn warn js-rreject">'+T('sup.reject','Weiger')+'</button>':'')+
        '</div>'+
      '</div>';
    }).join('') : '<div class="empty">'+T('sup.norides','Geen ritaanvragen. RTG-gasten die een rit boeken, verschijnen hier met bestemming en live locatie.')+'</div>';
    document.querySelectorAll('[data-rref]').forEach(el => {
      const ref = el.dataset.rref;
      const r = (state.rides||[]).find(x=>x.ref===ref);
      const nb = el.querySelector('.js-rnext'); if (nb) nb.addEventListener('click', ()=>setRideStatus(ref, NEXT_RIDE[r.status]));
      const rw = el.querySelector('.js-rweg'); if (rw) rw.addEventListener('click', ()=>setRideStatus(ref,'niet-gekomen'));
      const rj = el.querySelector('.js-rreject'); if (rj) rj.addEventListener('click', ()=>setRideStatus(ref,'geweigerd'));
    });
  }
  async function setRideStatus(ref, status){
    try { await API.call('/supplier/ride/status', {ref, status}); toast(T('sup.status','Status:')+' '+tStatus(status)); await refresh(); }
    catch(e){ toast(e.message); }
  }

  // ---- menu: bekijken voor iedereen, bewerken voor managers/chefs ----
  function renderMenu(){
    const el = $('#menuList'); if (!el) return;
    const m = state.menu || [];
    const canEdit = actor().manager;
    const cats = [...new Set(m.map(x=>x.cat))];
    let html = m.length ? cats.map(c =>
      '<div class="menu-cat">'+c+'</div>' + m.filter(x=>x.cat===c).map(x =>
        '<div class="mitem"><div class="r1"><span class="nm">'+x.name+'</span><span class="row-mid-gap">'+
        (canEdit?'<button class="mn-station" data-mst="'+x.id+'">'+(x.station==='bar'?'\uD83C\uDF78 bar':'\uD83D\uDD25 '+T('menu.keuken','keuken'))+'</button>':'<span class="soft-xs">'+(x.station==='bar'?'\uD83C\uDF78':'\uD83D\uDD25')+'</span>')+
        '<span class="pr">'+eur(x.price)+'</span>'+
        (canEdit?'<button class="rr-del" data-mdel="'+x.id+'">✕</button>':'')+'</span></div>'+
        (x.desc?'<div class="ds">'+x.desc+'</div>':'')+
        (x.allergens&&x.allergens.length?'<div class="alg">'+x.allergens.map(a=>'<span>'+tAlg(a)+'</span>').join('')+'</div>':'')+
        '</div>'
      ).join('')
    ).join('') : '<div class="empty">'+T('sup.nomenu','Nog geen menukaart. Voeg gerechten toe zodat gasten vooraf kunnen bestellen.')+'</div>';
/* Een gerecht met ingrediënten, dieetlabels en keuzes aan de menukaart toevoegen. */
    if (canEdit){
      html += '<div class="card h-mt120"><div class="tt-h">'+T('menu.add','Gerecht toevoegen')+'</div>'+
        '<div class="field"><label>'+T('menu.name','Naam')+'</label><input id="mnName" placeholder="'+T('menu.nameph','Bijv. gegrilde octopus')+'"></div>'+
        '<div class="row-gap"><div class="field h-flex2"><label>'+T('menu.cat','Categorie')+'</label><input id="mnCat" placeholder="'+T('menu.catph','Bijv. Voorgerechten')+'"></div>'+
        '<div class="field h-flex1"><label>'+T('menu.price','Prijs (€)')+'</label><input id="mnPrice" type="number" inputmode="decimal" placeholder="45"></div></div>'+
        '<div class="field"><label>'+T('menu.desc','Omschrijving')+'</label><input id="mnDesc" placeholder="'+T('menu.descph','Kort en smakelijk')+'"></div>'+
        '<div class="field"><label>'+T('menu.alg','Allergenen (komma\'s)')+'</label><input id="mnAlg" placeholder="vis, soja"></div>'+
        '<div class="row-gap"><div class="field h-flex2"><label>Ingrediënten</label><input id="mnIng" placeholder="tomaat"></div><div class="field h-flex1"><label>Bereiding (min)</label><input id="mnPrep" placeholder="12"></div></div>'+
        '<div class="field"><label>Dieetlabels</label><input id="mnDieet" placeholder="vegetarisch"></div><div class="field"><label>Keuzes</label><input id="mnOpt" placeholder="Cuisson*: medium, doorbakken +1; Extra: kaas"></div>'+
        '<div class="field"><label>'+T('menu.station','Werkplek')+'</label><select id="mnStation" class="s-1r27qfv">'+
        '<option value="keuken"'+((S&&(S.type==='bar'||S.type==='club'))?'':' selected')+'>\uD83D\uDD25 '+T('menu.keuken','Keuken')+'</option>'+
        '<option value="bar"'+((S&&(S.type==='bar'||S.type==='club'))?' selected':'')+'>\uD83C\uDF78 Bar</option></select></div>'+
        '<button class="bigbtn" id="mnAdd">'+T('menu.addbtn','Zet op de kaart')+'</button></div>';
    }
    el.innerHTML = html;
    el.querySelectorAll('[data-mdel]').forEach(b => b.addEventListener('click', async () => {
      const menu = (state.menu||[]).filter(x => x.id !== b.dataset.mdel);
      try { await API.call('/supplier/menu', { menu }); toast(T('menu.removed','Van de kaart gehaald.')); await refresh(); openTab('menu'); } catch(e){ toast(e.message); }
    }));
    // gerecht wisselen van werkplek: keuken <-> bar (bepaalt op welk scherm het ticket komt)
    el.querySelectorAll('[data-mst]').forEach(b => b.addEventListener('click', async () => {
      const menu = (state.menu||[]).map(x => x.id === b.dataset.mst ? { ...x, station: x.station === 'bar' ? 'keuken' : 'bar' } : x);
      try { await API.call('/supplier/menu', { menu }); toast(T('menu.stmoved','Verplaatst naar de andere werkplek.')); await refresh(); openTab('menu'); } catch(e){ toast(e.message); }
    }));
    const add = $('#mnAdd'); if (add) add.addEventListener('click', async () => {
      const name = $('#mnName').value.trim(), price = Number($('#mnPrice').value);
      if (!name || !(price>0)){ toast(T('menu.fill','Vul een naam en prijs in.')); return; }
      const opties = $('#mnOpt').value.split(';').map((g,gi)=>{ const p=g.split(':'), kop=(p[0]||'').trim(), verplicht=kop.endsWith('*'); const keuzes=(p.slice(1).join(':')||'').split(',').map((v,ki)=>{const m=v.trim().match(/^(.*?)(?:\s+\+(\d+(?:[.,]\d+)?))?$/);return {id:'k-'+gi+'-'+ki,naam:(m&&m[1]||'').trim(),prijsCenten:Math.round(Number((m&&m[2]||'0').replace(',','.'))*100)};}).filter(k=>k.naam);return {id:'g-'+gi,naam:kop.replace(/\*$/,'').trim(),verplicht,min:verplicht?1:0,max:verplicht?1:Math.max(1,keuzes.length),keuzes};}).filter(g=>g.naam&&g.keuzes.length);
      const item = { id: RTGId('m'), cat: $('#mnCat').value.trim()||T('menu.other','Overig'), name, desc: $('#mnDesc').value.trim(), price, allergens: $('#mnAlg').value.split(',').map(a=>a.trim().toLowerCase()).filter(Boolean), ingredienten:$('#mnIng').value.split(',').map(a=>a.trim()).filter(Boolean), dieet:$('#mnDieet').value.split(',').map(a=>a.trim().toLowerCase()).filter(Boolean), opties, prepMin:Number($('#mnPrep').value)||undefined, station: $('#mnStation') ? $('#mnStation').value : 'keuken' };
      try { await API.call('/supplier/menu', { menu: [...(state.menu||[]), item] }); toast(T('menu.added','Staat op de kaart, gasten zien het direct.')); await refresh(); openTab('menu'); } catch(e){ toast(e.message); }
    });
  }
/* Menukaart, dynamische prijzen, locatie en de sectorgebonden kassa. */
  // ---- dynamische prijs ----
  function renderPrice(){
    const h = state.prices || [];
    $('#prHistory').innerHTML = '<div class="tt-h prijskop">'+T('sup.pricehist','Eerder doorgegeven')+'</div>' +
      (h.length ? h.slice(0,8).map(p=>'<div class="price-row"><span class="s">'+p.service+'<br><span class="prijstijd">'+timeAgo(p.at)+'</span></span><span class="p">'+eur(p.price)+'</span></div>').join('') : '<div class="softline">'+T('sup.noprices','Nog geen prijzen doorgegeven.')+'</div>');
  }
  $('#prSend').addEventListener('click', async () => {
    const service = $('#prService').value.trim();
    const price = Number($('#prPrice').value);
    if (!service || !(price>0)){ toast(T('sup.fillprice','Vul een dienst en prijs in.')); return; }
    try { await API.call('/supplier/price', {service, price}); toast(T('sup.pricesent','Prijs verstuurd naar RTG.')); $('#prService').value=''; $('#prPrice').value=''; await refresh(); openTab('price'); }
    catch(e){ toast(e.message); }
  });

  // ---- locatie ----
  function renderLocation(){
    const loc = S.loc || {};
    $('#locWrap').innerHTML =
      '<div class="loc-card"><div class="loc-map"><div class="pin"></div><div class="lbl">'+(loc.label||T('sup.locunknown','Locatie onbekend'))+'</div></div>'+
      '<div class="loc-info">'+T('sup.locinfo','Uw locatie is zichtbaar voor RTG-gasten met een actieve rit of bestelling bij u. Gasten delen hun locatie terug wanneer zij onderweg zijn.')+'</div></div>'+
      '<button class="bigbtn" id="locShare">'+T('sup.sharelive','Deel mijn live locatie')+'</button>';
    $('#locShare').addEventListener('click', shareLocation);
  }
  function shareLocation(){
    if (navigator.geolocation){
      navigator.geolocation.getCurrentPosition(async pos => {
        try { await API.call('/supplier/location', { lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'Live positie' }); toast(T('sup.locshared','Live locatie gedeeld met gasten.')); await refresh(); }
        catch(e){ toast(e.message); }
      }, () => locatieGeweigerd(), { timeout: 4000 });
    } else locatieGeweigerd();
  }
  function locatieGeweigerd(){
    toast(T('sup.locnotshared','Locatie niet gedeeld. Geef locatietoegang om uw werkelijke positie te delen.'));
  }

  // ---- kassa, per sector ----
  let bon = {};        // horeca: menu-id -> aantal
  function bonTotal(){ return (state.menu||[]).reduce((s,m)=>s+m.price*(bon[m.id]||0),0); }
  /* Luchtzijde: staat de zaak op de luchthaven, dan toont de kassa dubbele
     prijzen (normaal + luchthavenprijs met de toeslag van het beheer). De bon
     gaat met NORMALE prijzen naar de server; die rekent dezelfde toeslag en
     de gast betaalt de luchthavenprijs. De vertaalknop () zet de kaartnamen
     in elke actieve wereldtaal, voor de gast aan de balie. */
  const MENU_VERTAAL = { naar: null, map: {} };
  const mNaam = x => MENU_VERTAAL.map[x.id] || x.name;
  function luchtPct(){ const st = state.settings || {}; return st.luchtzijde ? (Number.isFinite(Number(st.luchtToeslagPct)) ? Math.round(Number(st.luchtToeslagPct)) : 15) : 0; }
  function luchtPrijs(p){ const pct = luchtPct(); return pct ? Math.round(p * (1 + pct / 100) * 100) / 100 : p; }
/* HOE EEN BETAALCODE VAN EEN GAST BINNENKOMT, en daarna de kassa-opbouw.

   Dit is de tweede helft van ./leverancier-61.js. Dat bestand ging over de
   10 kB-lat toen het bedoelingsscherm bij de betaalcode kwam, en de knip loopt
   hier waar het onderwerp wisselt: daar de menukaart, hier de betaalcode en het
   scherm dat hem gebruikt.

   DE KNIP LOOPT OP DE PLEK ZELF EN VERPLAATST NIETS. De delen van een bundel
   worden achter elkaar geplakt (scripts/bundel.js) en ze splitsen NIET op
   functiegrenzen: dit bestand begint en eindigt gewoon midden in de app-functie.
   Een blok uit het midden knippen en achteraan bijplakken zet het daarmee in een
   ANDERE functie -- en dat is op het scherm een ReferenceError. Dat is hier een
   keer gebeurd; check.js regel 24 ving het op.

   Twee functies, en het verschil ertussen is de reden dat het er twee zijn:
   `vraagPayCode` HAALT de code op (tap to pay, scannen, typen) en
   `payCodeMetKaart` laat er eerst het bedoelingsscherm overheen gaan. De vier
   kassa-ingangen roepen de tweede aan; de eerste is alleen voor de tweede. */

  function methodLabel(m){ return m==='rtgpay'?'RTG Pay':m==='pin'?T('pos.pin','PIN'):m==='contant'?T('pos.cash','Contant'):m==='rtg'?T('pos.rtg','RTG-code'):m==='kamer'?T('pos.room','Op de kamer'):m==='tafel'?T('pos.table','Op de tafel'):m==='app'?T('pos.app','In de app'):m; }
  /* RTG Pay aan de kassa: tap to pay als het kan (de gast houdt zijn toestel
     hiertegen), met altijd de uitweg om de code te typen; werkt de NFC-chip
     niet of tikt er niemand, dan komt het typvenster vanzelf.

     DIT HAALT ALLEEN DE CODE OP. Wat ermee gebeurt voordat het een bon wordt,
     staat in payCodeMetKaart hieronder -- en dat is wat de kassa's aanroepen. */
  async function vraagPayCode(){
    if (window.TapPay && TapPay.kan()){
      const tap = window.confirm(T('pos.tapkeuze','Tap to pay: de gast tikt zijn toestel hiertegen. Liever de code scannen of typen? Kies dan Annuleren.'));
      if (tap){
        toast(''+T('pos.tap','Tap to pay: laat de gast het toestel hiertegen houden...'));
        const code = await TapPay.lees(12000);
        if (code){ toast(''+T('pos.tapok','Code ontvangen via tap to pay.')); return code; }
        toast(T('pos.tapmis','Geen tik ontvangen; scan of typ de code van de gast.'));
      }
    }
    // scan de betaal-QR op het scherm van de gast; het scanscherm biedt zelf een
    // typveld aan als er geen camera is of de code niet leesbaar is
    if (window.RTGScanknop){
      return await new Promise((resolve) => {
        let klaar = false;
        RTGScanknop.open({
          titel: T('pos.scanbetaal','Scan de betaalcode'),
          hint: T('pos.scanbetaalhint','Scan de QR op het scherm van de gast.'),
          handTekst: T('pos.oftyp','Of typ de betaalcode'),
          /* HOOFDLETTERS ALLEEN WAAR DAT MAG. Een getypte kassacode leest
             prettiger in kapitalen, maar een ondertekende RTG-code is
             hoofdlettergevoelig -- de regel staat in shared/rtgcode.js, want
             elke scanner heeft hem. */
          onCode: (c) => {
            klaar = true;
            var t = (c.tekst||'').trim();
            resolve((window.RTGCode && !RTGCode.hoofdlettersMogen(t) ? t : t.toUpperCase()) || null);
          },
          onSluit: () => { if (!klaar) resolve(null); }
        });
      });
    }
    const c = window.prompt(T('pos.paycode','Betaalcode van de gast (uit de app):'));
    return c ? c.trim().toUpperCase() : null;
  }

  /* WAT DE KASSA OVER EEN BETALING ZEGT, blijft staan tot het gelezen is. Kwam er geen antwoord, dan weet dit scherm niet of
     er betaald is; dezelfde bon nog eens afrekenen kan altijd, want de server herkent hem. */
  function betaalFout(body, e){
    if (!body.payCode){ toast(e.message); return; }
    window.alert(e.status ? e.message : T('pos.onzeker','Er kwam geen antwoord, dus het is niet zeker of er betaald is. Reken zo nog eens af; de klant betaalt niet twee keer.'));
  }

  /* DE ENE WEG WAARLANGS EEN BETAALCODE VAN EEN GAST BINNENKOMT. Het
     bedoelingsscherm stond eerst alleen in de POS-verkoop; de andere drie
     kassa-ingangen (uitchecken van een kamer of tafel, en de winkelvloer) namen
     dezelfde code zonder kaart. Een belofte uit LINK.md die op een van de vier
     plekken geldt, is geen belofte (LAT.md regel 4).

     Een getypte code van zes tekens gaat rechtstreeks door: daar valt niets te
     tonen wat de kassa niet al weet, en de gast staat ervoor. Gaat er iets mis
     bij het ophalen (geen netwerk, verlopen code), dan stopt het hier: liever
     geen bon dan een bon waarvan niemand zag wat hij deed.

     `bedrag` is optioneel en in euro's: staat het vast voordat de gast betaalt,
     dan komt het als "Deze bon" naast wat de code maximaal toestaat. Bij het
     uitchecken en op de winkelvloer rekent de server het totaal pas uit, dus
     daar blijft het leeg -- liever geen regel dan een verzonnen regel. */
  async function payCodeMetKaart(bedrag){
    const code = await vraagPayCode();
    if (!code) return null;
    if (String(code).slice(0,5) !== 'RTG1.' || !window.RTGLinkKaart) return code;
    let kaart = null;
    try { kaart = await API.call('/link/los', { tekst: code }); }
    catch(e){ toast(e.message); return null; }
    const extra = Number.isFinite(Number(bedrag)) && Number(bedrag) > 0
      ? [{ naam: T('pos.dezebon','Deze bon'), waarde: eur(Number(bedrag)), nadruk: true }] : [];
    const keuze = await RTGLinkKaart.toon(kaart, { extra });
    return keuze ? code : null;
  }

  function renderKassa(){
    const el = $('#kassaWrap'); if (!el) return;
    const type = S.type;
    let html = '';
    if (type==='restaurant'||type==='bar'||type==='club') html = kassaHoreca();
    else if (type==='hotel'||type==='apartment'||type==='villa') html = kassaHotel();
    else html = kassaVervoer();
    html += kassaDay();
    html += '<div id="zWrap"></div><div id="shiftWrap"></div>';
    el.innerHTML = html;
    bindKassa(type);
    laadZ();
/* de shift-samenvatting: het avondbriefingmoment */
    laadShift();
  }

  /* De shift-samenvatting: het avondbriefing-moment. Gasten, no-shows en
     walk-ins, de toppers van de dag, de derving en wie er op de kassa stond. */
  async function laadShift(){
    const el = $('#shiftWrap'); if (!el) return;
    let r; try { r = await API.call('/supplier/shift', {}); } catch(e){ return; }
    const heeftGasten = r.gasten.reserveringen || r.gasten.walkIns || r.gasten.noShows;
    if (!r.bonnen && !heeftGasten) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="card"><div class="tt-h">'+T('shift.h','Shift-samenvatting')+'</div>'+
      (heeftGasten?'<div class="pos-chips h-mt40">'+
        '<span>'+r.gasten.personen+' '+T('shift.gasten','gasten aan tafel')+'</span>'+
        '<span>'+r.gasten.reserveringen+' '+T('shift.res','reservering(en)')+'</span>'+
        (r.gasten.walkIns?'<span>'+r.gasten.walkIns+' walk-in(s)</span>':'')+
        (r.gasten.noShows?'<span class="s-popvjv">✗ '+r.gasten.noShows+' no-show(s)</span>':'')+
      '</div>':'')+
      (r.verblijf?'<div class="pos-chips h-mt40">'+
        '<span>'+r.verblijf.bezet+' / '+r.verblijf.totaal+' '+T('rc.bezet','bezet')+'</span>'+
        (r.verblijf.aankomsten?'<span>'+r.verblijf.aankomsten+' '+T('shift.aank','check-in(s)')+'</span>':'')+
        (r.verblijf.vertrekken?'<span>'+r.verblijf.vertrekken+' '+T('shift.vertr','check-out(s)')+'</span>':'')+
        (r.verblijf.noShows?'<span class="s-popvjv">✗ '+r.verblijf.noShows+' no-show(s)</span>':'')+
        (r.verblijf.adr?'<span>ADR '+eur(r.verblijf.adr)+'</span>':'')+
      '</div>':'')+
      ((r.toppers||[]).length?'<div class="st-row h-mt40"><span>'+T('shift.toppers','Toppers')+'</span><span class="sub">'+r.toppers.map(t=>t.aantal+'× '+esc(t.naam)).join(' · ')+'</span></div>':'')+
      (r.derving?'<div class="st-row"><span>'+T('shift.derving','Derving (kostprijs)')+'</span><b class="s-popvjv">'+eur(r.derving)+'</b></div>':'')+
      ((r.team||[]).length?'<div class="st-row"><span>'+T('shift.team','Op de kassa')+'</span><span class="sub">'+r.team.map(t=>esc(t.naam)+' '+eur(t.omzet)).join(' · ')+'</span></div>':'')+
      '<div class="softline h-mt30">'+T('shift.s','Samen met het Z-rapport hierboven is dit de briefing voor morgen.')+'</div></div>';
  }

  /* De dagafsluiting (Z-rapport): omzet, bonnen, fooien en de btw-splitsing
     van vandaag, met de boekhoudexport (journaalregels als CSV) eronder. */
  async function laadZ(){
    const el = $('#zWrap'); if (!el) return;
    let r; try { r = await API.call('/supplier/dagrapport', {}); } catch(e){ return; }
    el.innerHTML = '<div class="card"><div class="tt-h">'+T('pos.z','Dagafsluiting (Z-rapport)')+'</div>'+
      '<div class="st-row"><span>'+T('pos.z.omzet','Omzet vandaag')+'</span><b>'+eur(r.omzet)+'</b></div>'+
      '<div class="st-row"><span>'+T('pos.z.bonnen','Bonnen')+'</span><b>'+r.bonnen+'</b></div>'+
      (r.fooien?'<div class="st-row"><span>'+T('pos.fooien','Fooien')+'</span><b>'+eur(r.fooien)+'</b></div>':'')+
      (r.btw||[]).map(b => '<div class="st-row"><span>'+esc(b.label)+' · '+b.tarief+'% btw</span><b>'+eur(b.omzet)+' <span class="sub">'+T('pos.z.waarvanbtw','waarvan btw')+' '+eur(b.btw)+'</span></b></div>').join('')+
      Object.entries(r.betaalwijzen||{}).map(([w, b2]) => '<div class="st-row"><span class="sub">'+T('pos.z.ontv','Ontvangsten')+' '+esc(methodLabel(w))+'</span><span class="sub">'+eur(b2)+'</span></div>').join('')+
      /* Openstaand gezet is GEEN ontvangst: die posten komen bij de check-out
         alsnog als bon langs. Ze stonden tot deze ronde tussen de ontvangsten,
         waardoor de som het dubbele van de lade was (TAKEN.md 4.59). */
      Object.entries(r.openstaandGezet||{}).map(([w, b2]) => '<div class="st-row"><span class="sub">'+T('pos.z.open','Openstaand gezet')+' '+esc(methodLabel(w))+'</span><span class="sub">'+eur(b2)+'</span></div>').join('')+
      '<button class="bigbtn h-mt50" id="zCsv">'+T('pos.z.csv','Boekhoudexport (CSV)')+'</button>'+
      '<div class="softline h-mt30">'+T('pos.z.s','Journaalregels per btw-categorie en betaalwijze; in te lezen in Exact, Twinfield of Excel.')+'</div></div>';
    const k = el.querySelector('#zCsv');
    if (k) k.addEventListener('click', () => { API.download('/supplier/dagrapport.csv', { datum: r.datum }, 'dagrapport-' + r.datum + '.csv').catch(() => {}); });
  }

  // horeca: tik gerechten aan, bon loopt op, afrekenen met PIN of contant
  function kassaHoreca(){
    const m = state.menu || [];
    if (!m.length) return '<div class="card"><div class="s-19t7uz0">'+T('pos.nomenu','Zet eerst gerechten op de menukaart; die worden hier uw kassaknoppen.')+'</div></div>';
    const total = bonTotal();
    const pct = luchtPct();
    const lines = m.filter(x=>bon[x.id]).map(x=>'<div class="pos-line"><span>'+bon[x.id]+'× '+mNaam(x)+'</span><span>'+eur(x.price*bon[x.id])+(pct?' ·  '+eur(luchtPrijs(x.price)*bon[x.id]):'')+'</span></div>').join('');
    return '<div class="card"><div class="tt-h">'+T('pos.newbon','Nieuwe bon')+
      (pct?' <span class="s-xrorl4">'+T('pos.luchtzijde','LUCHTZIJDE')+' +'+pct+'%</span>':'')+'</div>'+
      '<div class="pos-pay s-p5wqo6">'+
        '<button class="obtn" id="posVertaal">'+(MENU_VERTAAL.naar?MENU_VERTAAL.naar.toUpperCase():T('pos.vertaal','Vertaal de kaart'))+'</button>'+
        (pct?'<button class="obtn" id="posPass">'+T('pos.pass','Boarding pass')+'</button>':'')+
      '</div>'+
      '<div class="pos-grid">'+m.map(x=>'<button class="pos-key" data-pos="'+x.id+'"><b>'+mNaam(x)+'</b><span>'+eur(x.price)+(pct?' ·  '+eur(luchtPrijs(x.price)):'')+(bon[x.id]?' · '+bon[x.id]+'×':'')+'</span></button>').join('')+'</div>'+
      (lines?'<div class="pos-bon">'+lines+'<div class="pos-line total"><span>'+T('pos.total','Totaal')+'</span><span>'+eur(total)+(pct?' ·  '+eur(luchtPrijs(total)):'')+'</span></div>'+
        (pct?'<div class="s-1k33i11">'+T('pos.luchtsub','De gast betaalt de luchthavenprijs (); de bon draagt beide prijzen.')+'</div>':'')+'</div>':'')+
      '<div class="pos-pay">'+
        '<button class="obtn" id="posClear"'+(total?'':' disabled')+'>'+T('pos.clear','Leegmaken')+'</button>'+
        '<button class="obtn primary js-pay" data-method="rtgpay"'+(total?'':' disabled')+'>'+T('pos.payrtg','Afrekenen, RTG Pay')+'</button>'+
        '<button class="obtn js-pay" data-method="contant"'+(total?'':' disabled')+'>'+T('pos.cash','Contant')+'</button>'+
        '<button class="obtn js-pay" data-method="cadeaukaart"'+(total?'':' disabled')+'>'+T('pos.gc','Cadeaukaart')+'</button>'+
      '</div>'+
      ((state.tables||[]).length ? '<div class="pos-pay h-mt40">'+
        '<select id="posTafel" class="s-wybeoc">'+
          '<option value="">'+T('pos.tafelkies','Tafel...')+'</option>'+
          (state.tables||[]).map(t=>'<option value="'+t.name.replace(/"/g,'&quot;')+'">'+t.name+'</option>').join('')+'</select>'+
        '<button class="obtn js-pay" data-method="tafel"'+(total?'':' disabled')+'>'+T('pos.optafel','Op de tafel')+'</button>'+
      '</div>' : '')+
      '</div>'+
      // gast toont het oplichtende scherm; sla de code aan om de bestelling uit te geven
      '<div class="card"><div class="tt-h">'+T('pos.redeemh','RTG-ophaalcode innen')+'</div>'+
      '<div class="s-5874ud">'+T('pos.redeemsub','De gast laat de afhaal-QR in zijn app zien. Scan hem; de bestelling wordt gekoppeld, zo nodig afgerekend en uitgegeven. Het bonnummer alleen opent niets.')+'</div>'+
      '<div class="tt-add"><input id="posCode" placeholder="'+T('pos.codeph','Scan de afhaal-QR')+'" maxlength="80" autocapitalize="characters" autocomplete="off" spellcheck="false"><button id="posScan" title="'+T('pos.scan','Scan de code')+'" aria-label="'+T('pos.scan','Scan de code')+'"></button><button id="posRedeem">'+T('pos.redeem','Innen')+'</button></div>'+
      '<div id="posRedeemResult"></div></div>';
  }

  // hotel: bedrag op de kamer zetten of direct afrekenen
  function kassaHotel(){
/* afrekenen, of op de kamer laten schrijven */
    const rooms = state.rooms || [];
    return '<div class="card"><div class="tt-h">'+T('pos.charge','Afrekening of kamerlast')+'</div>'+
      '<div class="field"><label>'+T('pos.roomlbl','Kamer (optioneel)')+'</label><select id="posRoom" class="s-18pfzb1">'+
        '<option value="">'+T('pos.noroom','Geen kamer, losse verkoop')+'</option>'+
        rooms.map(r=>'<option value="'+r.name.replace(/"/g,'&quot;')+'">'+r.name+'</option>').join('')+'</select></div>'+
      '<div class="field"><label>'+T('pos.desc','Omschrijving')+'</label><input id="posDesc" placeholder="'+T('pos.deschotel','Bijv. minibar, spa, roomservice')+'"></div>'+
      '<div class="field"><label>'+T('pos.amount','Bedrag (€)')+'</label><input id="posAmt" type="number" inputmode="decimal" placeholder="45"></div>'+
      '<div class="pos-pay">'+
        '<button class="obtn primary js-pay" data-method="kamer">'+T('pos.toroom','Op de kamer')+'</button>'+
        '<button class="obtn js-pay" data-method="rtgpay">RTG Pay</button>'+
        '<button class="obtn js-pay" data-method="contant">'+T('pos.cash','Contant')+'</button>'+
        '<button class="obtn js-pay" data-method="cadeaukaart">'+T('pos.gc','Cadeaukaart')+'</button>'+
      '</div></div>' + kassaOpenRooms();
  }

  // open kamerrekeningen: alles wat op de kamer staat, in één keer uitchecken
  function kassaOpenRooms(){
    const open = (state.pos && state.pos.openRooms) || {};
    const rooms = Object.keys(open);
    if (!rooms.length) return '';
    return '<div class="card"><div class="tt-h">'+T('pos.openrooms','Open kamerrekeningen')+'</div>'+
      rooms.map(r =>
        '<div class="pos-sale"><div><b>'+r+'</b><span>'+open[r].count+' '+T('pos.posts','post(en)')+'</span></div>'+
        '<div class="row-mid-gap"><span class="amt s-14jo6ez">'+eur(open[r].total)+'</span>'+
        '<button class="obtn primary js-checkout" data-room="'+r.replace(/"/g,'&quot;')+'" data-method="rtgpay">'+T('pos.checkoutrtg','Check-out, RTG Pay')+'</button>'+
        '<button class="obtn js-checkout" data-room="'+r.replace(/"/g,'&quot;')+'" data-method="contant">'+T('pos.cash','Contant')+'</button></div></div>'
      ).join('')+'</div>';
  }

  // vervoer: rit afrekenen
  function kassaVervoer(){
    return '<div class="card"><div class="tt-h">'+T('pos.ridebill','Rit afrekenen')+'</div>'+
      '<div class="field"><label>'+T('pos.ride','Rit')+'</label><input id="posDesc" placeholder="'+T('pos.descride','Bijv. luchthaven naar Cala Jondal')+'"></div>'+
      '<div class="field"><label>'+T('pos.amount','Bedrag (€)')+'</label><input id="posAmt" type="number" inputmode="decimal" placeholder="28"></div>'+
      '<div class="pos-pay">'+
        '<button class="obtn primary js-pay" data-method="rtgpay">'+T('pos.payrtg','Afrekenen, RTG Pay')+'</button>'+
        '<button class="obtn js-pay" data-method="contant">'+T('pos.cash','Contant')+'</button>'+
      '</div></div>';
  }

  // dagoverzicht: totaal, per betaalmethode, per medewerker, laatste bonnen
  function kassaDay(){
    const p = state.pos || { total:0, count:0, byMethod:{}, byActor:{}, sales:[] };
    let html = '<div class="card"><div class="tt-h">'+T('pos.today','Vandaag')+'</div>'+
      '<div class="pos-day"><b>'+eur(p.total)+'</b><span>'+p.count+' '+T('pos.bons','bon(nen)')+'</span></div>';
    const methods = Object.keys(p.byMethod);
    if (methods.length) html += '<div class="pos-chips">'+methods.map(m=>'<span>'+methodLabel(m)+' '+eur(p.byMethod[m])+'</span>').join('')+(p.fooien?'<span>'+T('pos.fooien','Fooien')+' '+eur(p.fooien)+'</span>':'')+'</div>';
    else if (p.fooien) html += '<div class="pos-chips"><span>'+T('pos.fooien','Fooien')+' '+eur(p.fooien)+'</span></div>';
    const actors = Object.keys(p.byActor);
    if (actors.length>1 || (actors.length===1 && actors[0]!==actor().name))
      html += '<div class="pos-chips actors">'+actors.map(a=>'<span>'+a+' '+eur(p.byActor[a])+'</span>').join('')+'</div>';
    html += p.sales.length
      ? p.sales.map(s=>'<div class="pos-sale"><div><b>'+(s.desc||((s.items||[]).map(i=>i.qty+'× '+i.name).join(', '))||T('pos.sale','Verkoop'))+'</b>'+
          '<span>'+s.bon+' · '+s.actor+(s.room?' · '+s.room:'')+' · '+timeAgo(s.at)+'</span></div>'+
          '<div class="amt">'+eur(s.total)+'<span class="m">'+methodLabel(s.method)+'</span></div></div>').join('')
      : '<div class="softline">'+T('pos.nosales','Nog geen verkopen vandaag.')+'</div>';
    return html + '</div>';
  }

  function bindKassa(type){
    document.querySelectorAll('[data-pos]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.pos; bon[id] = (bon[id]||0)+1; renderKassa(); openTab('kassa');
    }));
    const clear = $('#posClear'); if (clear) clear.addEventListener('click', () => { bon = {}; renderKassa(); openTab('kassa'); });
    document.querySelectorAll('.js-pay').forEach(b => b.addEventListener('click', () => paySale(type, b.dataset.method)));
    const redeem = $('#posRedeem'); if (redeem) redeem.addEventListener('click', redeemCode);
    // scan de ophaalcode van het lid (het oplichtende scherm toont hem als QR)
    const posScan = $('#posScan'); if (posScan) posScan.addEventListener('click', () => {
      if (!window.RTGScanknop){ toast(T('pos.scannietklaar','De scanner is nog niet geladen.')); return; }
      RTGScanknop.open({ titel: T('pos.scan','Scan de ophaalcode'), hint: T('pos.scanhint','Scan de QR op het scherm van het lid.'), onCode: (c) => {
        const el = $('#posCode'); if (el) el.value = String(c.tekst || '').trim().toUpperCase().slice(0, 80);
        redeemCode();
      } });
    });
    // de vertaalknop: de kaartnamen in elke actieve wereldtaal, voor de gast
    const vt = $('#posVertaal'); if (vt) vt.addEventListener('click', async () => {
      const naar = (window.prompt(T('pos.vertaalnaar','Taalcode voor de kaart (bijv. en, es, de, fr) of nl voor terug:'), MENU_VERTAAL.naar || 'en')||'').trim().toLowerCase();
      if (!naar) return;
      if (naar === 'nl'){ MENU_VERTAAL.naar = null; MENU_VERTAAL.map = {}; renderKassa(); openTab('kassa'); return; }
      try {
        const m = state.menu || [];
        const r = await API.call('/supplier/vertaal', { teksten: m.map(x=>x.name), naar });
        MENU_VERTAAL.naar = r.naar; MENU_VERTAAL.map = {};
        m.forEach((x,i)=>{ MENU_VERTAAL.map[x.id] = r.teksten[i] || x.name; });
        renderKassa(); openTab('kassa');
      } catch(e){ toast(e.message); }
    });
    // luchtzijde: de boarding pass van de gast aan de deur of de balie checken
    const bp = $('#posPass'); if (bp) bp.addEventListener('click', async () => {
      const code = window.prompt(T('pos.passvraag','Boarding pass-code van de gast (begint met BP.):'));
      if (!code) return;
      try {
        const r = await API.call('/supplier/lucht/pass', { code });
        toast(r.geldig
          ? ''+T('pos.passok','Geldig:')+' '+r.pass.naam+' · '+r.pass.vlucht+' '+r.pass.tijd+' · '+T('pos.stoel','stoel')+' '+r.pass.stoel+' · gate '+r.pass.gate
          : '✗ '+(r.reden||T('pos.passnee','Niet geldig.')));
      } catch(e){ toast(e.message); }
    });
    const codeInp = $('#posCode'); if (codeInp) codeInp.addEventListener('keydown', e => { if (e.key==='Enter') redeemCode(); });
    document.querySelectorAll('.js-checkout').forEach(b => b.addEventListener('click', async () => {
      const body = { room: b.dataset.room, method: b.dataset.method };
      try {
        if (body.method === 'rtgpay'){
          /* Met de kaart erbij (leverancier-61.js). Zonder bedrag: bij het
             uitchecken telt de SERVER de open posten op, dus wat deze bon
             kost weet dit scherm nog niet. Liever geen regel dan een
             verzonnen regel. */
          body.payCode = await payCodeMetKaart(); if (!body.payCode) return;
          body.idem = RTGIdem('co');
        }
        const d = await API.call('/supplier/pos/checkout', body);
        toast(T('pos.checkedout','Uitgecheckt:')+' '+b.dataset.room+', '+eur(d.sale.total)+' ('+methodLabel(d.sale.method)+')');
        if (d.melding) window.alert(d.melding);
        await refresh(); openTab('kassa');
      } catch(e){ betaalFout(body, e); }
    }));
  }

  async function redeemCode(){
    const inp = $('#posCode');
    const code = (inp.value||'').trim().toUpperCase();
    if (!code){ toast(T('pos.entercode','Scan de afhaal-QR van het lid.')); return; }
    const box = $('#posRedeemResult');
    try {
      const d = await API.call('/supplier/pos/redeem', { code, idem: RTGIdem('afhaal') });
      const o = d.order;
      box.innerHTML = '<div class="enroute here h-mt80">✓ '+T('pos.bon','Bon')+' '+esc(o.bon || o.ref)+' · '+T('sup.guest','Gast')+' <b>'+o.codename+'</b> · '+
        o.items.map(i=>i.qty+'× '+i.name).join(', ')+' · '+eur(o.total)+
        (o.wasPaid ? ' · '+T('pos.waspaid','al betaald in de app') : ' · '+T('pos.chargedrtg','afgerekend via RTG'))+'</div>';
      inp.value = '';
      toast(T('pos.redeemed','Uitgegeven aan')+' '+o.codename+'.');
      await refresh(); openTab('kassa');
      $('#posRedeemResult').innerHTML = box.innerHTML;
    } catch(e){
      box.innerHTML = '<div class="enroute s-1kyh0rc">'+e.message+'</div>';
      toast(e.message);
    }
  }

  async function paySale(type, method){
    let body = { method };
/* de bon van de kassa naar een bestelling */
    if (type==='restaurant'||type==='bar'||type==='club'){
      const items = (state.menu||[]).filter(m=>bon[m.id]).map(m=>({ name:m.name, qty:bon[m.id], price:m.price }));
      if (!items.length){ toast(T('pos.empty','Tik eerst gerechten aan.')); return; }
      body.items = items; body.total = bonTotal();
      if (method === 'tafel'){
        body.room = (($('#posTafel')||{}).value||'');
        if (!body.room){ toast(T('pos.kiestafel','Kies eerst een tafel.')); return; }
      }
    } else {
      body.total = Number(($('#posAmt')||{}).value);
      body.desc = (($('#posDesc')||{}).value||'').trim();
      const room = ($('#posRoom')||{}).value;
      if (room) body.room = room;
      if (!(body.total>0)){ toast(T('pos.fillamount','Vul een bedrag in.')); return; }
    }
    if (method === 'rtgpay'){
      // de kaart zit in payCodeMetKaart (leverancier-61.js)
      body.payCode = await payCodeMetKaart(body.total); if (!body.payCode) return;
      body.idem = RTGIdemBon('pos', body);
    }
    /* Cadeaukaart: de bon draagt de omzet en trekt het saldo af, in EEN
       handeling. Daarom hoort de code hier en niet in het boekhoudscherm --
       daar boekt hij alleen saldo af en telt er niets als omzet. */
    if (method === 'cadeaukaart'){
      body.gcCode = (window.prompt(T('pos.gcvraag','Code van de cadeaukaart (bijv. GC-1A2B-…):'))||'').trim();
      if (!body.gcCode) return;
    }
    try {
      const d = await API.call('/supplier/pos/sale', body);
      bon = {}; RTGIdemBon.klaar('pos');
      toast(T('pos.done','Afgerekend:')+' '+eur(d.sale.total)+' ('+methodLabel(d.sale.method)+'), '+T('pos.bonnr','bon')+' '+d.sale.bon+
        (d.sale.kaartId ? ' · '+T('pos.gcrest','restsaldo')+' '+eur(d.sale.gcRest) : '')+
        (d.sale.betaaldienstKosten ? ' · '+T('pos.kosten','betaaldienst')+' '+eur(d.sale.betaaldienstKosten/100)+' '+T('pos.kostendirect','direct verrekend') : ''));
      if (d.melding) window.alert(d.melding);
      await refresh(); openTab('kassa');
    } catch(e){ betaalFout(body, e); }
  }

  // ---- kamers (hotel/appartement): beschikbaarheid + housekeeping ----
  const HK_LABEL = { schoon:'Schoon', vuil:'Vuil', bezig:'Bezig', bezet:'Bezet', defect:'Defect' };
  const HK_LABEL_EN = { schoon:'Clean', vuil:'Dirty', bezig:'In progress', bezet:'Occupied', defect:'Out of order' };
  const tHk = s => (lang() === 'en' ? (HK_LABEL_EN[s] || s) : (HK_LABEL[s] || s));
  let hkDefectFor = null; // kamer-id waarvoor de defect-notitie openstaat
  // ---- tickets: dagprogramma, entree-check en aanbodbeheer ----
  let programma = null;
  async function laadProgramma(){
    if (!has('tickets') || !API.live) return;
    try { programma = await API.call('/supplier/programma', { datum: window.RTGSlot.dag }); } catch(e){ programma = { datum: '', slots: [] }; } // nooit null laten: dat zou opnieuw laden blijven aanroepen
    renderTickets();
  }
  function renderTickets(){
    const el = $('#ticketsWrap'); if (!el) return;
    if (!has('tickets')){ el.innerHTML = ''; return; }
    if (!programma){ el.innerHTML = '<div class="empty">'+T('tk2.laden','Programma laden\u2026')+'</div>'; laadProgramma(); return; }
    const canEdit = actor().manager;
    let html = '';
    // entree-check: code afvinken op eigen naam
    html += '<div class="card"><div class="tt-h">'+T('tk2.deur','Entree-check')+'</div>'+
      '<div class="s-v4gpcs">'+
      '<input id="tkCode" placeholder="'+T('tk2.codeph','Entreecode, bijv. K7M2PX')+'" style="flex:1;background:var(--card2,var(--card));border:1px solid var(--line);border-radius:0;padding:0.7rem 0.9rem;font-size:1rem;letter-spacing:0.14em;text-transform:uppercase;color:var(--txt);outline:none;">'+
      '<button class="obtn primary" id="tkCheck">'+T('tk2.binnen','Binnen')+'</button></div>'+
      '<div id="tkUit" style="margin-top:0.5rem;font-size:0.82rem;color:var(--muted);"></div></div>';
    // dagprogramma
    const slots = programma.slots || [];
    html += '<div class="card"><div class="tt-h">'+T('tk2.prog','Programma')+'</div><div class="field"><label for="tkDag">'+T('tk2.dag','Dag')+'</label><input type="date" id="tkDag" value="'+esc(programma.datum)+'"></div>'+
      (slots.length ? slots.map((sl, i) =>
        '<div class="mitem"><div class="r1"><span class="nm">'+sl.tijd+' \u00B7 '+esc(sl.naam)+'</span>'+
        '<span class="pr">'+sl.binnen+'/'+sl.verkocht+' '+T('tk2.binnenkort','binnen')+' \u00B7 '+sl.verkocht+'/'+sl.capaciteit+'</span></div>'+
        (sl.gasten.length ? '<div class="ds"><button class="obtn" data-tkg="'+i+'" style="padding:0.2rem 0.8rem;font-size:0.7rem;">'+T('tk2.gasten','Gastenlijst')+' ('+sl.gasten.length+')</button>'+
          '<span id="tkGast-'+i+'" style="display:none;">'+sl.gasten.map(g => '<br>'+(g.binnen?'\u2705':'\u25CB')+' '+esc(g.codename)+' \u00B7 '+g.personen+'p \u00B7 '+esc(g.ref)).join('')+'</span></div>' : '')+
        window.RTGSlot.onder(sl, { manager: canEdit, T, esc })+'</div>').join('')
      : '<div class="empty">'+T('tk2.leeg','Nog geen tijdsloten. '+(canEdit?'Voeg hieronder een activiteit toe.':''))+'</div>')+'</div>';
    // de eigen transferdienst (chauffeurs van de zaak rijden; ritten in de Ritten-tab)
    const tr = state.transfer;
    if (tr){
      html += '<div class="card"><div class="tt-h">'+T('tk2.transfer','Eigen transferdienst')+'</div>'+
        '<div class="' + (tr.aan ? 's-ahxg3t' : 's-2t82vw') + '">'+
        (tr.aan ? '\u25CF '+T('tk2.tr.aan','Aan: gasten met een ticket vragen de transfer aan; uw chauffeurs zien de ritten in de Ritten-tab en op de PDA.')
                : '\u25CB '+T('tk2.tr.uit','Uit.'))+'</div>'+
        '<div class="s-1wup11f">'+T('tk2.tr.prijs','Prijs per rit:')+' <b class="s-12itpbj">'+(tr.prijs ? eur(tr.prijs) : T('tk2.tr.incl','inclusief bij het ticket (\u20AC 0)'))+'</b></div>'+
        (canEdit ? '<div class="s-roj8fr">'+
          '<button class="obtn'+(tr.aan?'':' primary')+'" data-traan="'+(tr.aan?'0':'1')+'">'+(tr.aan?T('tk2.tr.zetuit','Zet uit'):T('tk2.tr.zetaan','Zet aan'))+'</button>'+
          '<input id="trPrijs" type="number" inputmode="decimal" value="'+(tr.prijs||0)+'" class="s-1nv0j17">'+
          '<button class="obtn" id="trPrijsZet">'+T('tk2.tr.prijszet','Prijs opslaan')+'</button>'+
          '<span class="s-1pkrthn">'+T('tk2.tr.nul','0 = inclusief')+'</span></div>' : '')+'</div>';
    }
    // aanbodbeheer (manager)
    const acts = state.activiteiten || [];
    html += '<div class="card"><div class="tt-h">'+T('tk2.aanbod','Aanbod')+' ('+acts.length+')</div>'+
      acts.map(a => '<div class="mitem"><div class="r1"><span class="nm">'+esc(a.name)+'</span><span class="row-mid-gap"><span class="pr">'+eur(a.prijs)+'</span>'+
        (canEdit?'<button class="rr-del" data-tkdel="'+a.id+'">\u2715</button>':'')+'</span></div>'+
        '<div class="ds">'+(a.desc?esc(a.desc)+' \u00B7 ':'')+T('tk2.cap','cap.')+' '+a.capaciteit+' \u00B7 '+(a.tijden||[]).join(', ')+(a.duur?' \u00B7 '+esc(a.duur):'')+'</div></div>').join('')+
      (canEdit ? '<div class="h-mt100">'+
        '<div class="field"><label>'+T('tk2.f.naam','Activiteit')+'</label><input id="tkName" placeholder="'+T('tk2.f.naamph','Bijv. sunset cruise')+'"></div>'+
        '<div class="field"><label>'+T('tk2.f.desc','Omschrijving')+'</label><input id="tkDesc"></div>'+
        '<div class="row-gap">'+
        '<div class="field h-flex1"><label>'+T('tk2.f.prijs','Prijs p.p. (\u20AC)')+'</label><input id="tkPrijs" type="number" inputmode="decimal"></div>'+
        '<div class="field h-flex1"><label>'+T('tk2.f.cap','Capaciteit')+'</label><input id="tkCap" type="number" inputmode="numeric"></div>'+
        '<div class="field h-flex1"><label>'+T('tk2.f.duur','Duur')+'</label><input id="tkDuur" placeholder="2 uur"></div></div>'+
        '<div class="field"><label>'+T('tk2.f.tijden','Tijdsloten (komma\'s)')+'</label><input id="tkTijden" placeholder="10:00, 14:00, 17:30"></div>'+
        '<button class="obtn primary" id="tkAdd">'+T('tk2.f.voeg','Toevoegen')+'</button></div>' : '')+'</div>';
    el.innerHTML = html;
    window.RTGSlot.bind({ api: (p, b) => API.call(p, b), T, toast, slots, datum: programma.datum, teken: renderTickets, laad: laadProgramma });
    const check = document.getElementById('tkCheck');
    if (check) check.addEventListener('click', async () => {
      const uit = document.getElementById('tkUit');
      try {
        const r = await API.call('/supplier/ticket/checkin', { code: $('#tkCode').value });
        uit.innerHTML = '<span class="s-11zyxj0">\u2705 '+esc(r.ticket.codename)+' \u00B7 '+esc(r.ticket.naam)+' \u00B7 '+r.ticket.personen+'p \u00B7 '+T('tk2.welkom','welkom!')+'</span>';
        $('#tkCode').value = '';
        laadProgramma();
      } catch(e){ uit.innerHTML = '<span class="s-popvjv">\u26D4 '+esc(e.message)+'</span>'; }
    });
    document.querySelectorAll('[data-traan]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/transfer', { aan: k.dataset.traan === '1' }); await refresh(); openTab('tickets'); } catch(e){ toast(e.message); }
    }));
    const trZet = document.getElementById('trPrijsZet');
    if (trZet) trZet.addEventListener('click', async () => {
      try { await API.call('/supplier/transfer', { prijs: Number($('#trPrijs').value) }); toast(T('tk2.tr.ok','De transferprijs staat vast.')); await refresh(); openTab('tickets'); } catch(e){ toast(e.message); }
    });
    document.querySelectorAll('[data-tkg]').forEach(k => k.addEventListener('click', () => {
      const g = document.getElementById('tkGast-' + k.dataset.tkg);
      if (g) g.style.display = g.style.display === 'none' ? '' : 'none';
    }));
/* een activiteit toevoegen of verwijderen */
    document.querySelectorAll('[data-tkdel]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/activiteit', { id: k.dataset.tkdel, weg: true }); await refresh(); await laadProgramma(); openTab('tickets'); } catch(e){ toast(e.message); }
    }));
    const voeg = document.getElementById('tkAdd');
    if (voeg) voeg.addEventListener('click', async () => {
      try {
        await API.call('/supplier/activiteit', { name: $('#tkName').value, desc: $('#tkDesc').value, prijs: Number($('#tkPrijs').value),
          capaciteit: Number($('#tkCap').value), duur: $('#tkDuur').value, tijden: $('#tkTijden').value });
        toast(T('tk2.f.ok','De activiteit staat in het aanbod.'));
        await refresh(); await laadProgramma(); openTab('tickets');
      } catch(e){ toast(e.message); }
    });
  }

  // ---- autoverhuur: vloot, huren, foto's, SOS ----
  let huren = null;
  function fotoKlein(file, cb){
    const r = new FileReader();
    r.onload = () => { const img = new Image(); img.onload = () => {
      const c = document.createElement('canvas'); const sc = Math.min(1, 900 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      cb(c.toDataURL('image/jpeg', 0.7));
    }; img.src = r.result; };
    r.readAsDataURL(file);
  }
  async function laadHuren(){
    if (!has('huur') || !API.live) return;
    try { huren = (await API.call('/supplier/huur/overzicht')).huren; } catch(e){ huren = []; }
    renderVerhuur();
  }
  const HUUR_ST = { 'aangevraagd': 'geboekt, klaar voor uitgifte', 'lopend': 'onderweg met de gast', 'afgerond': 'afgerond' };
  function renderVerhuur(){
    const el = $('#huurWrap'); if (!el) return;
    if (!has('huur')){ el.innerHTML = ''; return; }
    if (huren === null){ el.innerHTML = '<div class="empty">\u2026</div>'; laadHuren(); return; }
    const canEdit = actor().manager;
    let html = '';
    // lopende en geboekte huren
    html += '<div class="card"><div class="tt-h">'+T('vh.huren','Huren')+' ('+huren.length+')</div>'+
      (huren.length ? huren.map(h => {
        let knop = '';
        if (h.status === 'aangevraagd') knop =
          '<button class="obtn" data-vhfoto="'+h.ref+'" data-fase="voor">\uD83D\uDCF7 '+T('vh.fotovoor','Voor-foto')+' ('+h.fotosVoor+')</button> '+
          '<button class="obtn primary" data-vhst="'+h.ref+'" data-st="lopend">'+T('vh.uitgeven','Uitgeven')+'</button>';
        else if (h.status === 'lopend') knop =
          '<button class="obtn" data-vhfoto="'+h.ref+'" data-fase="na">\uD83D\uDCF7 '+T('vh.fotona','Na-foto')+' ('+h.fotosNa+')</button> '+
          '<button class="obtn primary" data-vhst="'+h.ref+'" data-st="afgerond">'+T('vh.innemen','Innemen en afronden')+'</button>';
        return '<div class="mitem">'+
          (h.sos && h.sos.length ? '<div class="s-bdrhbx">\uD83D\uDEA8 <b>SOS:</b> '+esc(h.sos[0].bericht)+
            (Number.isFinite(h.sos[0].lat) ? ' \u00B7 <a class="s-12itpbj" target="_blank" rel="noopener" href="geo:'+h.sos[0].lat+','+h.sos[0].lng+'?q='+h.sos[0].lat+','+h.sos[0].lng+'">'+T('vh.kaart','kaart')+'</a>' : '')+
            ' <button class="obtn" data-vhsosok="'+h.ref+'" style="padding:0.15rem 0.7rem;font-size:0.7rem;">'+T('vh.sosok','Afgehandeld')+'</button></div>' : '')+
          '<div class="r1"><span class="nm">'+esc(h.codename)+' \u00B7 '+esc(h.auto)+(h.kenteken?' ('+esc(h.kenteken)+')':'')+'</span><span class="pr">'+eur(h.prijs)+'</span></div>'+
          '<div class="ds">'+h.van+' \u2192 '+h.tot+' \u00B7 '+T('vh.st.'+h.status, HUUR_ST[h.status]||h.status)+
          ' \u00B7 \uD83D\uDCF7 '+h.fotosVoor+'/'+h.fotosNa+(h.borg?' \u00B7 '+T('vh.borg','borg')+' '+eur(h.borg):'')+
          (h.uitgifte ? ' \u00B7 '+h.uitgifte.kmStart+' km' : '')+
          (h.locatie ? ' \u00B7 <a class="s-12itpbj" target="_blank" rel="noopener" href="geo:'+h.locatie.lat+','+h.locatie.lng+'?q='+h.locatie.lat+','+h.locatie.lng+'">\uD83D\uDCCD '+T('vh.live','live locatie')+'</a>' : '')+'</div>'+
          (h.inname ? '<div class="ds ' + (h.inname.meerkosten>0 ? 's-1poh6kx' : 's-1tbe7y6') + '">'+
            (h.inname.meerkosten>0 ? T('vh.meer','Meerkosten')+': '+eur(h.inname.meerkosten)+' ('+h.inname.gereden+' km, '+h.inname.extraKm+' extra'+(h.inname.tankKosten>0?', tank '+eur(h.inname.tankKosten):'')+')'
              : '\u2713 '+h.inname.gereden+' km, '+T('vh.geenmeer','geen meerkosten \u2013 borg vrij'))+'</div>' : '')+
          (knop ? '<div class="h-mt50">'+knop+'</div>' : '')+'</div>';
      }).join('') : '<div class="empty">'+T('vh.geen','Nog geen huren. Betaalde boekingen verschijnen hier live.')+'</div>')+'</div>';
    // de vloot
/* de vloot van een voertuigzaak */
    const autos = state.autos || [];
    html += '<div class="card"><div class="tt-h">'+T('vh.vloot','Vloot')+' ('+autos.filter(a=>a.actief!==false).length+')</div>'+
      autos.filter(a => a.actief !== false).map(a =>
        '<div class="mitem"><div class="r1"><span class="nm">'+(a.icoon||'\uD83D\uDE97')+' '+esc(a.name)+(a.plate?' \u00B7 '+esc(a.plate):'')+'</span><span class="row-mid-gap"><span class="pr">'+eur(a.dagprijs)+'/'+T('vh.dag','dag')+'</span>'+
        (canEdit?'<button class="rr-del" data-vhdel="'+a.id+'">\u2715</button>':'')+'</span></div>'+
        '<div class="ds">'+esc(a.categorie||'')+' \u00B7 '+(a.transmissie==='automaat'?T('vh.aut','automaat'):T('vh.hand','handgeschakeld'))+' \u00B7 '+esc(a.brandstof||'')+' \u00B7 \uD83D\uDC65 '+(a.stoelen||'-')+' \u00B7 \uD83E\uDDF3 '+(a.bagage||0)+(a.airco?' \u00B7 \u2744\uFE0F':'')+
        ' \u00B7 '+(a.kmPerDag?a.kmPerDag+' km/'+T('vh.dag','dag')+' (+'+eur(a.meerKm||0)+'/km)':T('vh.onbeperkt','onbeperkt km'))+' \u00B7 '+T('vh.borg','borg')+' '+eur(a.borg||0)+' \u00B7 '+T('vh.vanaf','vanaf')+' '+(a.minLeeftijd||21)+' jr</div></div>').join('')+
      (canEdit ? '<details class="h-mt100"><summary class="s-8gssez">'+T('vh.f.nieuw','Auto toevoegen')+'</summary><div class="h-mt80">'+
        '<div class="row-gap"><div class="field h-flex2"><label>'+T('vh.f.auto','Auto')+'</label><input id="vhName" placeholder="Fiat 500 Cabrio"></div>'+
        '<div class="field h-flex1"><label>'+T('vh.f.kenteken','Kenteken')+'</label><input id="vhPlate"></div></div>'+
        '<div class="field"><label>'+T('vh.f.cat','Categorie')+'</label><input id="vhCat" placeholder="Compact cabrio"></div>'+
        '<div class="row-gap">'+
        '<div class="field h-flex1"><label>'+T('vh.f.trans','Schakeling')+'</label><select id="vhTrans" class="s-ubwbx3"><option value="handgeschakeld">'+T('vh.hand','handgeschakeld')+'</option><option value="automaat">'+T('vh.aut','automaat')+'</option></select></div>'+
        '<div class="field h-flex1"><label>'+T('vh.f.brand','Brandstof')+'</label><select id="vhBrand" class="s-ubwbx3"><option value="benzine">benzine</option><option value="diesel">diesel</option><option value="elektrisch">elektrisch</option><option value="hybride">hybride</option></select></div></div>'+
        '<div class="row-gap">'+
        '<div class="field h-flex1"><label>'+T('vh.f.stoelen','Stoelen')+'</label><input id="vhStoelen" type="number" inputmode="numeric" value="5"></div>'+
        '<div class="field h-flex1"><label>'+T('vh.f.deuren','Deuren')+'</label><input id="vhDeuren" type="number" inputmode="numeric" value="4"></div>'+
        '<div class="field h-flex1"><label>'+T('vh.f.bagage','Koffers')+'</label><input id="vhBagage" type="number" inputmode="numeric" value="2"></div></div>'+
        '<div class="row-gap">'+
        '<div class="field h-flex1"><label>'+T('vh.f.prijs','\u20AC/dag')+'</label><input id="vhPrijs" type="number" inputmode="numeric"></div>'+
        '<div class="field h-flex1"><label>'+T('vh.f.borg','Borg \u20AC')+'</label><input id="vhBorg" type="number" inputmode="numeric" value="300"></div>'+
        '<div class="field h-flex1"><label>'+T('vh.f.leeftijd','Min. lft')+'</label><input id="vhLft" type="number" inputmode="numeric" value="21"></div></div>'+
        '<div class="field"><label for="vhApk">'+T('vh.f.apk','APK geldig tot (mag leeg)')+'</label><input id="vhApk" type="date"></div>'+
        '<div class="row-gap">'+
        '<div class="field h-flex1"><label>'+T('vh.f.km','Km/dag (0=onbep.)')+'</label><input id="vhKm" type="number" inputmode="numeric" value="200"></div>'+
        '<div class="field h-flex1"><label>'+T('vh.f.meerkm','\u20AC per extra km')+'</label><input id="vhMeerkm" type="number" inputmode="decimal" value="0.25"></div>'+
        '<label class="field s-1s9mcz1"><input type="checkbox" id="vhAirco" checked class="s-mcabm6"> '+T('vh.f.airco','Airco')+'</label></div>'+
        '<button class="obtn primary" id="vhAdd">'+T('vh.f.voeg','Toevoegen')+'</button></div></details>' : '')+'</div>'+
      '<input type="file" id="vhFile" accept="image/*" capture="environment" style="display:none;">';
    el.innerHTML = html;
    document.querySelectorAll('[data-vhst]').forEach(k => k.addEventListener('click', async () => {
      const body = { ref: k.dataset.vhst, status: k.dataset.st };
      if (k.dataset.st === 'lopend'){
        const km = prompt(T('vh.q.kmstart','Km-stand bij uitgifte?')); if (km == null) return;
        body.kmStart = Number(km);
        const tank = prompt(T('vh.q.tankstart','Tankniveau bij uitgifte in achtsten (8 = vol)?'), '8'); body.tankStart = Number(tank);
      } else if (k.dataset.st === 'afgerond'){
        const km = prompt(T('vh.q.kmeind','Km-stand bij inname?')); if (km == null) return;
        body.kmEind = Number(km);
        const tank = prompt(T('vh.q.tankeind','Tankniveau bij inname in achtsten (8 = vol)?'), '8'); body.tankEind = Number(tank);
      }
      try { await API.call('/supplier/huur/status', body); await laadHuren(); openTab('huur'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-vhsosok]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/huur/sos-ok', { ref: k.dataset.vhsosok }); await laadHuren(); openTab('huur'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-vhfoto]').forEach(k => k.addEventListener('click', () => {
      const file = document.getElementById('vhFile');
      file.onchange = () => {
        if (!file.files[0]) return;
        fotoKlein(file.files[0], async (dataUrl) => {
          try { await API.call('/supplier/huur/foto', { ref: k.dataset.vhfoto, fase: k.dataset.fase, foto: dataUrl });
            toast(T('vh.foto.ok','De staat is vastgelegd.')); await laadHuren(); openTab('huur'); }
          catch(e){ toast(e.message); }
        });
        file.value = '';
      };
      file.click();
    }));
    document.querySelectorAll('[data-vhdel]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/auto', { id: k.dataset.vhdel, weg: true }); await refresh(); openTab('huur'); } catch(e){ toast(e.message); }
    }));
    const voeg = document.getElementById('vhAdd');
    if (voeg) voeg.addEventListener('click', async () => {
      const g = id => $(id) ? $(id).value : undefined;
      try { await API.call('/supplier/auto', { name: g('#vhName'), plate: g('#vhPlate'), dagprijs: Number(g('#vhPrijs')),
        categorie: g('#vhCat'), transmissie: g('#vhTrans'), brandstof: g('#vhBrand'),
        stoelen: Number(g('#vhStoelen')), deuren: Number(g('#vhDeuren')), bagage: Number(g('#vhBagage')),
        borg: Number(g('#vhBorg')), minLeeftijd: Number(g('#vhLft')), kmPerDag: Number(g('#vhKm')),
        meerKm: Number(g('#vhMeerkm')), apkTot: g('#vhApk'), airco: $('#vhAirco') ? $('#vhAirco').checked : true });
        toast(T('vh.f.ok','De auto staat in de vloot.')); await refresh(); openTab('huur'); } catch(e){ toast(e.message); }
    });
  }

  // ---- charter: boten en jachten ----
  let charters = null;
  async function laadCharters(){
    if (!has('charter') || !API.live) return;
    try { charters = (await API.call('/supplier/charter/overzicht')).charters; } catch(e){ charters = []; }
    renderCharter();
  }
  const CHARTER_ST = { 'aangevraagd': 'geboekt, klaar om uit te varen', 'lopend': 'onderweg op zee', 'afgerond': 'afgerond' };
  const BOOT_TYPES = ['Motorjacht','Zeiljacht','Catamaran','RIB','Sloep'];
  function renderCharter(){
    const el = $('#charterWrap'); if (!el) return;
    if (!has('charter')){ el.innerHTML = ''; return; }
    if (charters === null){ el.innerHTML = '<div class="empty">…</div>'; laadCharters(); return; }
    const canEdit = actor().manager;
    const selCss = 'style="width:100%;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.7rem 0.8rem;font-size:0.85rem;color:var(--txt);outline:none;"';
    let html = '';
    // lopende en geboekte charters
    html += '<div class="card"><div class="tt-h">'+T('ch.charters','Charters')+' ('+charters.length+')</div>'+
      (charters.length ? charters.map(c => {
        let knop = '';
        if (c.status === 'aangevraagd') knop =
          '<button class="obtn" data-chfoto="'+c.ref+'" data-fase="voor">'+T('ch.fotovoor','Voor-foto')+' ('+c.fotosVoor+')</button> '+
          '<button class="obtn primary" data-chst="'+c.ref+'" data-st="lopend">'+T('ch.uitvaren','Uitvaren')+'</button>';
        else if (c.status === 'lopend') knop =
          '<button class="obtn" data-chfoto="'+c.ref+'" data-fase="na">'+T('ch.fotona','Na-foto')+' ('+c.fotosNa+')</button> '+
          '<button class="obtn primary" data-chst="'+c.ref+'" data-st="afgerond">'+T('ch.teruggeven','Teruggeven en afronden')+'</button>';
        return '<div class="mitem">'+
          (c.sos && c.sos.length ? '<div class="s-bdrhbx"><b>SOS:</b> '+esc(c.sos[0].bericht)+
            (Number.isFinite(c.sos[0].lat) ? ' · <a class="s-12itpbj" target="_blank" rel="noopener" href="geo:'+c.sos[0].lat+','+c.sos[0].lng+'?q='+c.sos[0].lat+','+c.sos[0].lng+'">'+T('ch.kaart','kaart')+'</a>' : '')+
            ' <button class="obtn" data-chsosok="'+c.ref+'" style="padding:0.15rem 0.7rem;font-size:0.7rem;">'+T('ch.sosok','Afgehandeld')+'</button></div>' : '')+
          '<div class="r1"><span class="nm">'+esc(c.codename)+' · '+esc(c.boot)+' ('+esc(c.type)+')</span><span class="pr">'+eur(c.prijs)+'</span></div>'+
          '<div class="ds">'+c.van+' → '+c.tot+' · '+(c.gasten?c.gasten+' '+T('ch.gasten','gasten')+' · ':'')+(c.metSkipper?''+T('ch.metskipper','met schipper')+(c.skipperNaam?' ('+esc(c.skipperNaam)+')':''):T('ch.bareboat','bareboat'))+' · '+T('ch.st.'+c.status, CHARTER_ST[c.status]||c.status)+
          ' ·  '+c.fotosVoor+'/'+c.fotosNa+(c.borg?' · '+T('ch.borg','borg')+' '+eur(c.borg):'')+
          (c.uitvaart ? ' · '+c.uitvaart.urenStart+' '+T('ch.uur','mu') : '')+
          (c.locatie ? ' · <a class="s-12itpbj" target="_blank" rel="noopener" href="geo:'+c.locatie.lat+','+c.locatie.lng+'?q='+c.locatie.lat+','+c.locatie.lng+'">'+T('ch.live','live positie')+'</a>' : '')+'</div>'+
          (c.teruggave ? '<div class="ds ' + (c.teruggave.meerkosten>0 ? 's-1poh6kx' : 's-1tbe7y6') + '">'+
            (c.teruggave.meerkosten>0 ? T('ch.meer','Meerkosten')+': '+eur(c.teruggave.meerkosten)+' ('+c.teruggave.gevaren+' '+T('ch.uur','mu')+(c.teruggave.brandstofKosten>0?', '+T('ch.brandstof','brandstof')+' '+eur(c.teruggave.brandstofKosten):'')+')'
              : '✓ '+c.teruggave.gevaren+' '+T('ch.uur','mu')+', '+T('ch.geenmeer','geen meerkosten, borg vrij'))+'</div>' : '')+
          (knop ? '<div class="h-mt50">'+knop+'</div>' : '')+'</div>';
      }).join('') : '<div class="empty">'+T('ch.geen','Nog geen charters. Betaalde boekingen verschijnen hier live.')+'</div>')+'</div>';
    // de vloot
    const boten = state.boten || [];
    html += '<div class="card"><div class="tt-h">'+T('ch.vloot','Vloot')+' ('+boten.filter(b=>b.actief!==false).length+')</div>'+
      boten.filter(b => b.actief !== false).map(b =>
        '<div class="mitem"><div class="r1"><span class="nm">'+(b.icoon||'')+' '+esc(b.naam)+'</span><span class="row-mid-gap"><span class="pr">'+eur(b.dagprijs)+'/'+T('ch.dag','dag')+'</span>'+
        (canEdit?'<button class="rr-del" data-chdel="'+b.id+'">✕</button>':'')+'</span></div>'+
        '<div class="ds">'+esc(b.type||'')+' · '+(b.lengte||0)+'m ·  '+(b.gasten||0)+(b.hutten?' ·  '+b.hutten+' '+T('ch.hutten','hutten'):'')+' · '+esc(b.brandstof||'')+' · '+(b.snelheidKn||0)+' kn · '+esc(b.ligplaats||'')+
        ' · '+T('ch.borg','borg')+' '+eur(b.borg||0)+' · '+(b.skipperVerplicht?''+T('ch.skipperv','schipper verplicht'):(b.vaarbewijsVereist?T('ch.vaarbewijs','vaarbewijs vereist'):T('ch.vrij','vrij te huren')))+
        (b.skipperPrijsPerDag?' (+'+eur(b.skipperPrijsPerDag)+'/'+T('ch.dag','dag')+')':'')+'</div></div>').join('')+
      (canEdit ? '<details class="h-mt100"><summary class="s-8gssez">'+T('ch.f.nieuw','Vaartuig toevoegen')+'</summary><div class="h-mt80">'+
        '<div class="row-gap"><div class="field h-flex2"><label>'+T('ch.f.naam','Naam')+'</label><input id="chNaam" placeholder="Serenidad"></div>'+
        '<div class="field h-flex1"><label>'+T('ch.f.type','Type')+'</label><select id="chType" '+selCss+'>'+BOOT_TYPES.map(t=>'<option>'+t+'</option>').join('')+'</select></div></div>'+
        '<div class="row-gap">'+
        '<div class="field h-flex1"><label>'+T('ch.f.lengte','Lengte (m)')+'</label><input id="chLengte" type="number" inputmode="decimal" value="14"></div>'+
        '<div class="field h-flex1"><label>'+T('ch.f.gasten','Gasten')+'</label><input id="chGasten" type="number" inputmode="numeric" value="10"></div>'+
        '<div class="field h-flex1"><label>'+T('ch.f.hutten','Hutten')+'</label><input id="chHutten" type="number" inputmode="numeric" value="2"></div></div>'+
        '<div class="row-gap">'+
        '<div class="field h-flex1"><label>'+T('ch.f.brand','Brandstof')+'</label><select id="chBrand" '+selCss+'><option value="diesel">diesel</option><option value="benzine">benzine</option><option value="elektrisch">elektrisch</option><option value="geen">geen</option></select></div>'+
        '<div class="field h-flex1"><label>'+T('ch.f.snelheid','Snelheid (kn)')+'</label><input id="chSnelheid" type="number" inputmode="numeric" value="24"></div></div>'+
        '<div class="field"><label>'+T('ch.f.ligplaats','Ligplaats')+'</label><input id="chLig" placeholder="Marina Botafoch"></div>'+
        '<div class="row-gap">'+
        '<div class="field h-flex1"><label>'+T('ch.f.prijs','€/dag')+'</label><input id="chPrijs" type="number" inputmode="numeric"></div>'+
        '<div class="field h-flex1"><label>'+T('ch.f.borg','Borg €')+'</label><input id="chBorg" type="number" inputmode="numeric" value="2000"></div>'+
        '<div class="field h-flex1"><label>'+T('ch.f.skipperprijs','Schipper €/dag')+'</label><input id="chSkPrijs" type="number" inputmode="numeric" value="300"></div></div>'+
        '<label class="field s-hakdr6"><input type="checkbox" id="chSkV" class="s-mcabm6"> '+T('ch.f.skipperv','Schipper verplicht')+'</label>'+
        '<label class="field s-hakdr6"><input type="checkbox" id="chVb" checked class="s-mcabm6"> '+T('ch.f.vaarbewijs','Vaarbewijs vereist bij bareboat')+'</label>'+
        '<button class="obtn primary" id="chAdd">'+T('ch.f.voeg','Toevoegen')+'</button></div></details>' : '')+'</div>'+
      '<input type="file" id="chFile" accept="image/*" capture="environment" style="display:none;">';
    el.innerHTML = html;
    document.querySelectorAll('[data-chst]').forEach(k => k.addEventListener('click', async () => {
      const body = { ref: k.dataset.chst, status: k.dataset.st };
      if (k.dataset.st === 'lopend'){
        const uren = prompt(T('ch.q.urenstart','Motorurenstand bij uitvaren?')); if (uren == null) return;
        body.urenStart = Number(uren);
        body.brandstofStart = Number(prompt(T('ch.q.brandstart','Brandstofniveau bij uitvaren in achtsten (8 = vol)?'), '8'));
      } else if (k.dataset.st === 'afgerond'){
        const uren = prompt(T('ch.q.ureneind','Motorurenstand bij teruggave?')); if (uren == null) return;
        body.urenEind = Number(uren);
        body.brandstofEind = Number(prompt(T('ch.q.brandeind','Brandstofniveau bij teruggave in achtsten (8 = vol)?'), '8'));
      }
      try { await API.call('/supplier/charter/status', body); await laadCharters(); openTab('charter'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-chsosok]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/charter/sos-ok', { ref: k.dataset.chsosok }); await laadCharters(); openTab('charter'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-chfoto]').forEach(k => k.addEventListener('click', () => {
      const file = document.getElementById('chFile');
      file.onchange = () => {
        if (!file.files[0]) return;
        fotoKlein(file.files[0], async (dataUrl) => {
          try { await API.call('/supplier/charter/foto', { ref: k.dataset.chfoto, fase: k.dataset.fase, foto: dataUrl });
            toast(T('ch.foto.ok','De staat is vastgelegd.')); await laadCharters(); openTab('charter'); }
          catch(e){ toast(e.message); }
        });
        file.value = '';
      };
      file.click();
    }));
/* een boot toevoegen of verwijderen */
    document.querySelectorAll('[data-chdel]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/boot', { id: k.dataset.chdel, weg: true }); await refresh(); openTab('charter'); } catch(e){ toast(e.message); }
    }));
    const voeg = document.getElementById('chAdd');
    if (voeg) voeg.addEventListener('click', async () => {
      const g = id => $(id) ? $(id).value : undefined;
      try { await API.call('/supplier/boot', { naam: g('#chNaam'), type: g('#chType'), lengte: Number(g('#chLengte')),
        gasten: Number(g('#chGasten')), hutten: Number(g('#chHutten')), brandstof: g('#chBrand'), snelheidKn: Number(g('#chSnelheid')),
        ligplaats: g('#chLig'), dagprijs: Number(g('#chPrijs')), borg: Number(g('#chBorg')), skipperPrijsPerDag: Number(g('#chSkPrijs')),
        skipperVerplicht: $('#chSkV') ? $('#chSkV').checked : false, vaarbewijsVereist: $('#chVb') ? $('#chVb').checked : true });
        toast(T('ch.f.ok','Het vaartuig staat in de vloot.')); await refresh(); openTab('charter'); } catch(e){ toast(e.message); }
    });
  }

  // ---- de ophaal/bezorgdienst van de zaak ----
  const BZ_ST = { 'nieuw':'nieuw', 'in bereiding':'in bereiding', 'klaar':'klaar', 'onderweg':'onderweg', 'niet thuis':'niemand thuis' };
  function renderBezorg(){
    const el = $('#bezorgWrap'); if (!el) return;
    const b = state && state.bezorg;
    if (!b){ el.innerHTML = ''; return; }
    const canEdit = actor().manager;
    let html = '';
    // dienststatus + schakelaars
    html += '<div class="card"><div class="tt-h">'+T('bz.dienst','De dienst')+'</div>'+
      '<div class="' + (b.aan ? 's-ahxg3t' : 's-2t82vw') + '">'+
      (b.aan ? '\u25CF ' + T('bz.open','Open: leden kunnen bestellen.') : '\u25CB ' + T('bz.dicht','Gesloten: leden zien u niet in de bestellijst.'))+'</div>'+
      (canEdit ? '<div class="s-d7civ9">'+
        '<button class="obtn'+(b.aan?'':' primary')+'" data-bzaan="'+(b.aan?'0':'1')+'">'+(b.aan?T('bz.zetdicht','Dienst sluiten'):T('bz.zetopen','Dienst openen'))+'</button>'+
        '<button class="obtn" data-bzk="ophalen" data-bzv="'+(b.ophalen?'0':'1')+'">'+(b.ophalen?'\u2713 ':'')+T('bz.ophalen','Ophalen')+'</button>'+
        '<button class="obtn" data-bzk="bezorgen" data-bzv="'+(b.bezorgen?'0':'1')+'">'+(b.bezorgen?'\u2713 ':'')+T('bz.bezorgen','Bezorgen')+'</button>'+
      '</div>' : '')+
      '<div class="s-n64piw">'+T('bz.vandaag','Vandaag afgerond:')+' <b>'+(b.vandaagKlaar||0)+'</b></div></div>';
    // lopende leveringen met statusknoppen
    const lopend = b.lopend || [];
    html += '<div class="card"><div class="tt-h">'+T('bz.lopend','Lopende leveringen')+' ('+lopend.length+')</div>'+
      (lopend.length ? lopend.map(o => {
        const wie = o.bezorger ? ' \u00B7 \uD83D\uDEF5 ' + esc(o.bezorger.name) : '';
        const eta = o.etaMin ? ' \u00B7 ' + o.etaMin + ' min' : '';
        let knop = '';
        if (o.status === 'nieuw') knop = '<button class="obtn" data-bzord="'+o.ref+'" data-st="in bereiding">'+T('bz.bereiden','In bereiding')+'</button>';
        else if (o.status === 'in bereiding') knop = '<button class="obtn" data-bzord="'+o.ref+'" data-st="klaar">'+T('bz.klaar','Klaar')+'</button>';
        else if (o.status === 'klaar' && o.levering === 'ophalen') knop = '<button class="obtn primary" data-bzlev="'+o.ref+'" data-st="opgehaald">'+T('bz.opgehaald','Opgehaald')+'</button>';
        else if (o.status === 'klaar' && o.levering === 'bezorgen') knop = o.bezorger ? '<button class="obtn primary" data-bzlev="'+o.ref+'" data-st="onderweg">'+T('bz.vertrek','Onderweg')+'</button>' : '<span class="s-9uxsi">'+T('bz.wachtbez','wacht op een bezorger (PDA)')+'</span>';
        else if (o.status === 'onderweg') knop = '<button class="obtn primary" data-bzlev="'+o.ref+'" data-st="bezorgd">'+T('bz.bezorgd','Bezorgd')+'</button>';
        return '<div class="mitem"><div class="r1"><span class="nm">'+(o.levering==='bezorgen'?'\uD83D\uDEF5':'\uD83E\uDDFA')+' '+esc(o.customerCodename)+' \u00B7 '+T('bz.st.'+o.status, BZ_ST[o.status]||o.status)+wie+eta+'</span><span class="pr">'+eur(o.total)+'</span></div>'+
          '<div class="ds">'+o.items.map(i=>i.qty+'x '+esc(i.name)).join(', ')+(o.levering==='bezorgen'&&o.adres?' \u00B7 \uD83D\uDCCD '+esc(o.adres):' \u00B7 '+T('bz.code','code')+' <b>'+o.pickup+'</b>')+'</div>'+
          (knop?'<div class="h-mt50">'+knop+'</div>':'')+bzMisluktHtml(o)+'</div>';
      }).join('') : '<div class="empty">'+T('bz.geen','Nog geen lopende leveringen. Betaalde bestellingen verschijnen hier live.')+'</div>')+'</div>';
    // assortiment
    const prods = b.producten || [];
    html += '<div class="card"><div class="tt-h">'+T('bz.assort','Assortiment')+' ('+prods.length+')</div>'+
      (prods.length ? prods.map(p =>
        '<div class="mitem"><div class="r1"><span class="nm">'+esc(p.name)+'</span><span class="row-mid-gap"><span class="pr">'+eur(p.price)+'</span>'+
        (canEdit?'<button class="rr-del" data-bzdel="'+p.id+'">\u2715</button>':'')+'</span></div>'+
        (p.desc?'<div class="ds">'+esc(p.desc)+'</div>':'')+
        ((p.alcohol||(p.allergens&&p.allergens.length))?'<div class="ds">'+esc([p.alcohol?T('bz.alcohol','bevat alcohol'):'',(p.allergens||[]).join(', ')].filter(Boolean).join(' \u00B7 '))+'</div>':'')+'</div>'
      ).join('') : '<div class="empty">'+T('bz.leeg','Nog geen producten. Voeg ze hieronder toe; dan kan de dienst open.')+'</div>')+
      (canEdit ? '<div class="h-mt100">'+
        '<div class="field"><label>'+T('bz.f.naam','Product')+'</label><input id="bzName" placeholder="'+T('bz.f.naamph','Bijv. paella om mee te nemen')+'"></div>'+
        '<div class="row-gap"><div class="field h-flex2"><label>'+T('bz.f.desc','Omschrijving')+'</label><input id="bzDesc" placeholder="'+T('bz.f.descph','Kort en duidelijk')+'"></div>'+
        '<div class="field h-flex1"><label>'+T('bz.f.prijs','Prijs (\u20AC)')+'</label><input id="bzPrice" type="number" inputmode="decimal" placeholder="24"></div></div>'+
        '<div class="field"><label>'+T('bz.f.allerg','Allergenen (met komma\u2019s)')+'</label><input id="bzAllergenen" placeholder="'+T('bz.f.allergph','Bijv. gluten, noten, melk')+'"></div>'+
        '<label class="field s-hakdr6"><input type="checkbox" id="bzAlcohol" class="s-mcabm6"> '+T('bz.f.alcohol','Bevat alcohol (alleen voor leden met een geverifieerde leeftijd)')+'</label>'+
        '<button class="obtn primary" id="bzAdd">'+T('bz.f.voeg','Toevoegen')+'</button></div>' : '')+'</div>';
    el.innerHTML = html;
    // acties
    bindBzMislukt();
    document.querySelectorAll('[data-bzaan]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/bezorg/instellingen', { aan: k.dataset.bzaan === '1' }); await refresh(); openTab('bezorg'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-bzk]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/bezorg/instellingen', { [k.dataset.bzk]: k.dataset.bzv === '1' }); await refresh(); openTab('bezorg'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-bzord]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/order/status', { ref: k.dataset.bzord, status: k.dataset.st }); await refresh(); openTab('bezorg'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-bzlev]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/bezorg/status', { ref: k.dataset.bzlev, status: k.dataset.st }); await refresh(); openTab('bezorg'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-bzdel]').forEach(k => k.addEventListener('click', async () => {
      try { await API.call('/supplier/bezorg/product', { id: k.dataset.bzdel, weg: true }); await refresh(); openTab('bezorg'); } catch(e){ toast(e.message); }
    }));
    const voeg = document.getElementById('bzAdd');
    if (voeg) voeg.addEventListener('click', async () => {
      try {
        await API.call('/supplier/bezorg/product', { name: $('#bzName').value, desc: $('#bzDesc').value, price: Number($('#bzPrice').value),
          alcohol: $('#bzAlcohol').checked, allergens: $('#bzAllergenen').value });
        toast(T('bz.f.ok','Het product staat in het assortiment.'));
        await refresh(); openTab('bezorg');
      } catch(e){ toast(e.message); }
    });
  }

  /* Het receptiebord: vandaag in een oogopslag. Aanvragen bevestigen,
     aankomsten inchecken (de logies gaan meteen als kamerlast op de
     rekening), vertrekken uitchecken; staat er nog iets open, dan wijst
     de check-out naar de kassa. */
  async function laadReceptie(){
    const el = $('#receptieWrap'); if (!el) return;
    let r; try { r = await API.call('/supplier/receptie', {}); } catch(e){ el.innerHTML = ''; return; }
    const AFZEG = '<button class="obtn warn js-vbweg">'+T('rc.annuleer','Annuleer')+'</button>';
    const leeg = !r.aanvragen.length && !r.aankomsten.length && !r.inHuis.length && !r.komend.length;
    const rij = (v, knoppen, sub) => '<div class="s-18ylv35" data-vb="'+v.id+'">'+
      '<span><b class="cn">'+esc(v.codenaam)+'</b> · '+esc(v.roomName)+' · '+(sub||v.aankomst+' tot '+v.vertrek+' · '+v.personen+'p · '+eur(v.totaal))+
      (v.notitie?' ·  '+esc(v.notitie):'')+
      (v.zakelijk?' · '+T('rc.zakelijk','zakelijk: de logies gaan op factuur naar')+' '+esc(v.zakelijk.bedrijf)+(v.zakelijk.factuur?' ('+esc(v.zakelijk.factuur)+')':''):'')+
      (v.zorg?'<span class="s-12agxa1">'+esc(zorgTekst(v.zorg))+'</span>':'')+'</span>'+
      (knoppen?'<span class="s-1wrzvzr">'+knoppen+'</span>':'')+
    '</div>';
/* de receptie van vandaag */
    el.innerHTML = '<div class="card"><div class="tt-h">'+T('rc.h','Receptie vandaag')+'</div>'+
      '<div class="pos-chips h-mt40">'+
        '<span>'+r.bezetting.bezet+' / '+r.bezetting.totaal+' '+T('rc.bezet','bezet')+'</span>'+
        (r.bezetting.vuil?'<span>'+r.bezetting.vuil+' '+T('rc.vuil','voor housekeeping')+'</span>':'')+
        (r.aanvragen.length?'<span>'+r.aanvragen.length+' '+T('rc.aanvragen','aanvraag(en)')+'</span>':'')+
      '</div>'+
      ((r.hkEerst||[]).length?'<div class="s-94pgia">'+T('rc.hkeerst','Housekeeping eerst:')+' <b>'+r.hkEerst.map(esc).join(', ')+'</b> · '+T('rc.hkeerst2','daar komt vandaag alweer een gast aan.')+'</div>':'')+
      (r.aanvragen.length?'<div class="s-x3n22l">'+T('rc.nieuw','Aanvragen')+'</div>'+r.aanvragen.map(v => rij(v,
        '<button class="obtn primary js-vbok">'+T('res.ok','Bevestig')+'</button><button class="obtn warn js-vbnee">'+T('sup.reject','Weiger')+'</button>')).join(''):'')+
      (r.aankomsten.length?'<div class="s-ds4k2m">'+T('rc.aankomst','Aankomsten')+'</div>'+r.aankomsten.map(v => rij(v,
        '<button class="obtn primary js-vbin">'+T('rc.checkin','Check-in')+'</button><button class="obtn warn js-vbnoshow">'+T('res.noshow','No-show')+'</button>'+AFZEG)).join(''):'')+
      (r.inHuis.length?'<div class="s-ds4k2m">'+T('rc.inhuis','In huis')+'</div>'+r.inHuis.map(v => rij(v,
        '<button class="obtn js-vbuit">'+T('rc.checkout','Check-out')+'</button>',
        T('rc.tot','tot')+' '+v.vertrek+(v.vertrek<=r.datum?' · <b class="s-12itpbj">'+T('rc.vandaagweg','vertrekt vandaag')+'</b>':'')+(v.openLast?' · '+T('rc.open','rekening')+' <b>'+eur(v.openLast)+'</b>':''))).join(''):'')+
      (r.komend.length?'<div class="s-x3n22l">'+T('rc.komend','Komende dagen')+'</div>'+r.komend.map(v => rij(v, AFZEG)).join(''):'')+
      (leeg?'<div class="softline h-mt50">'+T('rc.leeg','Nog geen verblijven. Zodra een gast boekt, staat het hier.')+'</div>':'')+
      '</div>';
    el.querySelectorAll('[data-vb]').forEach(elv => {
      const id = elv.dataset.vb;
      const doe = async (pad, body, boodschap) => {
        try { await API.call(pad, Object.assign({ id }, body)); if (boodschap) toast(boodschap); await refresh(); laadReceptie(); }
        catch(e){
          // een huis zonder kassa: de receptie zegt zelf dat er betaald is
          if (e.data && e.data.code === 'GAST_BETAALD') { if (confirm(e.message)) return doe(pad, { betaald:true }, boodschap); return; }
          toast(e.message);
        }
      };
      const ok = elv.querySelector('.js-vbok'); if (ok) ok.addEventListener('click', () => doe('/supplier/verblijf/beslis', { actie:'bevestig' }, ''+T('rc.oktoast','Bevestigd; de gast hoort het meteen.')));
      const nee = elv.querySelector('.js-vbnee'); if (nee) nee.addEventListener('click', () => doe('/supplier/verblijf/beslis', { actie:'weiger' }, T('rc.neetoast','Geweigerd.')));
      const inb = elv.querySelector('.js-vbin'); if (inb) inb.addEventListener('click', () => doe('/supplier/verblijf/checkin', {}, ''+T('rc.intoast','Ingecheckt; de logies staan op de kamerrekening.')));
      const uit = elv.querySelector('.js-vbuit'); if (uit) uit.addEventListener('click', () => doe('/supplier/verblijf/checkout', {}, T('rc.uittoast','Uitgecheckt; de kamer staat klaar voor housekeeping.')));
      const weg = elv.querySelector('.js-vbweg'); if (weg) weg.addEventListener('click', () => {
        const reden = (prompt(T('rc.waarom','Waarom gaat dit verblijf niet door? De gast leest dit.')) || '').trim();
        if (reden) doe('/supplier/verblijf/annuleer', { reden }, T('rc.wegtoast','Geannuleerd; de gast heeft bericht.'));
      });
      const ns = elv.querySelector('.js-vbnoshow'); if (ns) ns.addEventListener('click', () => doe('/supplier/verblijf/noshow', {}, T('rc.noshowtoast','Gemeld als no-show; de kamer blijft vrij.')));
    });
  }

  function renderRooms(){
    const el = $('#roomsWrap'); if (!el) return;
    const rooms = state.rooms;
    if (!Array.isArray(rooms)){ el.innerHTML = ''; return; }
    let html = '<div id="receptieWrap"></div><div id="planWrap"></div><div class="card">';
    html += rooms.length ? rooms.map(r => {
      const hk = (r.hk && r.hk.status) || 'schoon';
      return '<div class="room-row'+(r.available?'':' off')+' h-wrap">'+
        '<div class="rr-t"><b>'+r.name+' <span class="hk-pill hk-'+hk+'">'+tHk(hk)+'</span>'+
          (r.vroegVrij ? ' <span class="hk-pill hk-schoon">'+T('hk.vroegvrij','vroege check-in')+'</span>' : '')+'</b>'+
          '<span>'+(r.desc||'')+' · '+eur(r.price)+' '+T('sup.pernight','p.n.')+
          (r.hk && r.hk.by ? ' · '+r.hk.by+(r.hk.at?', '+timeAgo(r.hk.at):'') : '')+
          (r.vroegVrij ? ' ·  '+T('hk.vroegvrij2','vrijgegeven door housekeeping')+' ('+r.vroegVrij.door+')' : '')+
          (hk==='defect' && r.hk.note ? ' ·  '+r.hk.note : '')+'</span></div>'+
        '<button class="rr-toggle'+(r.available?' on':'')+'" data-rtoggle="'+r.id+'" aria-label="aan/uit"><span></span></button>'+
        '<button class="rr-del" data-rdel="'+r.id+'">✕</button>'+
        '<div class="hk-chips">'+['schoon','vuil','bezig','bezet','defect'].map(s =>
          '<button class="hk-chip hk-'+s+(hk===s?' on':'')+'" data-hk="'+r.id+'" data-hkst="'+s+'">'+tHk(s)+'</button>').join('')+'</div>'+
        (hkDefectFor===r.id ? '<div class="tt-add s-186m9vs"><input id="hkNote" placeholder="'+T('hk.noteph','Wat is er kapot?')+'"><button id="hkNoteOk">'+T('hk.report','Meld defect')+'</button></div>' : '')+
      '</div>';
    }).join('') : '<div class="softline">'+T('sup.norooms','Nog geen kamers. Voeg uw eerste kamer toe.')+'</div>';
    html += '<div class="tt-add h-wrap">'+
      '<input id="rmName" placeholder="'+T('sup.roomname','Kamernaam')+'" class="s-7t6am">'+
      '<input id="rmPrice" type="number" inputmode="decimal" placeholder="€" class="s-jwr67v">'+
      '<button id="rmAdd">'+T('team.add','Toevoegen')+'</button></div>';
    html += '<div class="note-soft">'+T('sup.roomnote','Uit = direct onzichtbaar voor gasten en de backoffice, zonder telefoontjes.')+'</div>';
    html += '</div>';
    el.innerHTML = html;
    el.querySelectorAll('[data-rtoggle]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/room/toggle', { id: b.dataset.rtoggle }); await refresh(); openTab('rooms'); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-hk]').forEach(b => b.addEventListener('click', async () => {
      const id = b.dataset.hk, st = b.dataset.hkst;
      if (st === 'defect'){ hkDefectFor = id; renderRooms(); openTab('rooms'); const n = $('#hkNote'); if (n) n.focus(); return; }
      hkDefectFor = null;
      try { await API.call('/supplier/room/hk', { id, status: st }); await refresh(); openTab('rooms'); } catch(e){ toast(e.message); }
    }));
    const hkOk = $('#hkNoteOk'); if (hkOk) hkOk.addEventListener('click', async () => {
      const note = ($('#hkNote').value || '').trim();
      const id = hkDefectFor; hkDefectFor = null;
      try { await API.call('/supplier/room/hk', { id, status: 'defect', note }); toast(T('hk.reported','Defect gemeld, klus staat klaar voor onderhoud en de kamer is uit de verkoop.')); await refresh(); openTab('rooms'); }
      catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-rdel]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/room/remove', { id: b.dataset.rdel }); toast(T('sup.roomremoved','Kamer verwijderd.')); await refresh(); openTab('rooms'); } catch(e){ toast(e.message); }
    }));
    const add = $('#rmAdd'); if (add) add.addEventListener('click', async () => {
      const name = $('#rmName').value.trim(), price = Number($('#rmPrice').value);
      if (!name || !(price>0)){ toast(T('sup.roomfill','Vul een kamernaam en prijs in.')); return; }
      try { await API.call('/supplier/room/add', { name, price }); toast(T('sup.roomadded','Kamer toegevoegd en direct zichtbaar.')); await refresh(); openTab('rooms'); } catch(e){ toast(e.message); }
    });
    laadReceptie();
    laadPlanning();
  }

  /* De kamerkalender: veertien dagen vooruit, per kamer een rij blokjes.
     Goud = bevestigd, merkrood = ingecheckt; tik-tekst (title) toont wie. */
  async function laadPlanning(){
    const el = $('#planWrap'); if (!el) return;
    let p; try { p = await API.call('/supplier/kamerplanning', {}); } catch(e){ el.innerHTML = ''; return; }
    if (!p.kamers.length){ el.innerHTML = ''; return; }
    const dagLabel = d => d.slice(8, 10);
/* de kamerkalender */
    el.innerHTML = '<div class="card"><div class="tt-h">'+T('rc.plan','Kamerkalender')+' <span class="sub">('+p.dagen.length+' '+T('vr.dagen','dagen')+')</span></div>'+
      '<div class="s-1o5wmup">'+p.dagen.map(d => '<span class="s-gs5au2">'+dagLabel(d)+'</span>').join('')+'</div>'+
      p.kamers.map(k => '<div class="s-1wh5dc0">'+
        '<span class="s-1phutar">'+esc(k.name)+'</span>'+
        '<span class="s-7cvann">'+k.dagen.map(d =>
          '<span title="'+d.datum+(d.codenaam?', '+esc(d.codenaam):'')+'" style="width:16px;height:16px;flex-shrink:0;border-radius:0;border:1px solid var(--line);background:'+
          (d.status==='ingecheckt'?'#7F1634':d.status==='bevestigd'?'#A98F1C':'transparent')+';"></span>').join('')+'</span>'+
      '</div>').join('')+
      '<div class="softline h-mt45">'+T('rc.plan.s','Goud is bevestigd, rood slaapt er nu; leeg is vrij om te verkopen.')+'</div></div>';
  }

  /* ---- het hoteldorp: negen afdelingen, een motor ----
     Elke afdeling (front office, guest manager, concierge, parking, security,
     gym, spa, klusjesman, IT) heeft dezelfde lichte lijst: waar + wat + wie,
     met een eigen statusketen. Een tik zet de post een stap verder. */
  let dorpKant = (() => { try { return localStorage.getItem('rtg_dorp_kant') || 'frontoffice'; } catch(e){ return 'frontoffice'; } })();
  async function renderDorp(){
    const el = $('#dorpWrap'); if (!el) return;
    // kamers geven het hoteldorp; nachtzaken, restaurants en beachclubs hun eigen dorp
    if (!Array.isArray(state.rooms) && !['bar', 'club', 'beachclub', 'restaurant'].includes(S && S.type)){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/dorp', {}); } catch(e){ el.innerHTML = ''; return; }
    const afd = d.afdelingen.find(a => a.key === dorpKant) || d.afdelingen[0];
    dorpKant = afd.key;
    const rij = p => {
      const i = afd.keten.indexOf(p.status);
      const volgende = i >= 0 && i < afd.keten.length - 1 ? afd.keten[i + 1] : null;
      return '<div class="s-18ylv35" data-dpost="'+p.id+'">'+
        '<span>'+(p.waar?'<b>'+esc(p.waar)+'</b> · ':'')+esc(p.tekst)+' <span class="sub">'+esc(p.door)+' · '+timeAgo(p.updatedAt||p.at)+
          ((p.via||[]).length?' · '+T('dorp.via','via')+' '+p.via.map(esc).join(', '):'')+'</span></span>'+
        (volgende
          ? '<span class="s-b3jkew"><span class="pill bereiding">'+esc(p.status)+'</span><button class="obtn primary js-dverder">'+esc(volgende)+'</button><button class="obtn js-dstuur" title="'+T('dorp.stuur','Stuur door naar een andere afdeling')+'">↪</button></span>'
          : '<span class="pill klaar" style="flex-shrink:0;">'+esc(p.status)+'</span>')+
      '</div>';
    };
    // het specialistische gereedschap van deze afdeling (dagstaat, wachtrij...)
    let tools = null;
    try { tools = await API.call('/supplier/dorp/tools', { afdeling: dorpKant }); } catch(e){}
    const kop = t => '<div class="s-ds4k2m">'+t+'</div>';
    // de gereedschapskist: generieke widgets (cijfers, lijst, knoppen, actie, meter)
    let toolsBlok = '';
    if (tools && Array.isArray(tools.tools)) toolsBlok = tools.tools.map(w => {
      if (w.type === 'cijfers') return kop(esc(w.titel))+'<div class="pos-chips h-mt35">'+
        w.items.map(i => '<span>'+esc(i.label)+' · <b>'+esc(String(i.waarde))+'</b></span>').join('')+'</div>';
      if (w.type === 'lijst') return kop(esc(w.titel))+((w.rijen||[]).length ? w.rijen.map(r =>
        '<div class="st-row"><span>'+(r.icoon?r.icoon+' ':'')+esc(r.tekst)+(r.sub?'<span class="sub" style="display:block;">'+esc(r.sub)+'</span>':'')+'</span>'+
        (r.rechts?'<b class="' + (r.rood ? 's-1fp8htv' : 's-qopcz1') + '">'+esc(r.rechts)+'</b>':'')+'</div>').join('')
        : '<div class="softline h-mt35">'+esc(w.leeg||'')+'</div>');
      if (w.type === 'knoppen') return kop(esc(w.titel))+'<div class="pos-chips h-mt35">'+
        w.knoppen.map(k => '<span><button class="obtn js-dsnel" data-snel="'+esc(k)+'" style="padding:0.15rem 0.55rem;">'+esc(k)+'</button></span>').join('')+'</div>';
      if (w.type === 'actie') return kop(esc(w.titel))+'<button class="obtn primary js-dactie h-mt35" data-tekst="'+esc(w.tekst)+'">'+esc(w.knop)+'</button>';
      if (w.type === 'meter') return kop(esc(w.titel))+'<div class="pos-chips h-mt35">'+
        w.opties.map(o => '<span><button class="obtn'+(w.stand&&w.stand.stand===o?' primary':'')+'" data-meter="'+esc(o)+'" style="padding:0.15rem 0.55rem;">'+esc(o)+'</button></span>').join('')+'</div>'+
        (w.stand?'<div class="softline h-mt25">'+T('gy.nu','Nu')+' '+esc(w.stand.stand)+' · '+esc(w.stand.door)+', '+timeAgo(w.stand.at)+'</div>':'');
      // de leeftijdscheck aan de deur: ja/nee op codenaam, zonder gegevens
      if (w.type === 'leeftijd') return kop(esc(w.titel))+
        '<div class="tt-add s-ixm1sc"><input id="dorpLftIn" placeholder="'+T('dorp.lft.ph','Codenaam van de gast')+'" class="s-7ug9o">'+
        '<button class="obtn js-dlft" data-min="18">18+?</button><button class="obtn js-dlft" data-min="21">21+?</button></div>'+
        '<div id="dorpLftUit" class="softline h-mt30">'+esc(w.hint||'')+'</div>';
      return '';
    }).join('');
    // de buurt op het conciergescherm: partners om de hoek, op afstand gesorteerd
    let buurtBlok = '';
    if (dorpKant === 'concierge'){
      if (!renderDorp.buurt){
        try { renderDorp.buurt = (await API.call('/supplier/dorp/buurt', {})).buurt || []; } catch(e){ renderDorp.buurt = []; }
      }
      if (renderDorp.buurt.length) buurtBlok = '<div class="s-5vz2p">'+T('dorp.buurt','In de buurt')+'</div>'+
        '<div class="pos-chips h-mt35">'+renderDorp.buurt.map(b =>
          '<span><button class="obtn js-dbuurt" data-naam="'+esc(b.naam)+'" data-soort="'+esc(b.soort)+'" data-km="'+b.km+'" style="padding:0.15rem 0.5rem;">'+RTGGlyf.tekst(b.icon)+' '+esc(b.naam)+' · '+b.km+' km</button></span>').join('')+'</div>'+
        '<div class="softline h-mt30">'+T('dorp.buurt.s','Een tik zet de naam alvast in de wens.')+'</div>';
    }
    el.innerHTML =
      '<div class="card s-1fa4ugf">'+d.afdelingen.map(a =>
        '<button class="obtn'+(a.key===dorpKant?' primary':'')+'" data-dkant="'+a.key+'">'+RTGGlyf.tekst(a.icon)+' '+esc(a.label)+(a.openAantal?' · '+a.openAantal:'')+'</button>').join('')+'</div>'+
      '<div class="card"><div class="tt-h">'+RTGGlyf.tekst(afd.icon)+' '+esc(afd.label)+' <span class="sub">('+afd.keten.join(' · ')+')</span></div>'+
        toolsBlok+
        (afd.open.length ? afd.open.map(rij).join('') : '<div class="softline h-mt50">'+T('dorp.leeg','Niets open bij deze afdeling.')+'</div>')+
        buurtBlok+
        (afd.klaar.length ? '<div class="s-ds4k2m">'+T('dorp.klaar','Net afgerond')+'</div>'+afd.klaar.map(rij).join('') : '')+
        '<div class="tt-add s-1k4off3">'+
          '<input id="dorpWaar" placeholder="'+esc(afd.waarHint)+'" class="s-1cv6gu6">'+
          '<input id="dorpTekst" placeholder="'+esc(afd.watHint)+'" class="s-7vq8q">'+
          '<button id="dorpAdd">'+T('dorp.zet','Zet erbij')+'</button></div>'+
      '</div>';
    el.querySelectorAll('[data-dkant]').forEach(b => b.addEventListener('click', () => {
      dorpKant = b.dataset.dkant;
      try { localStorage.setItem('rtg_dorp_kant', dorpKant); } catch(e){}
      renderDorp();
    }));
/* een bericht van de zaak verder plaatsen */
    el.querySelectorAll('[data-dpost]').forEach(elp => {
      const knop = elp.querySelector('.js-dverder');
      if (knop) knop.addEventListener('click', async () => {
        try { await API.call('/supplier/dorp/verder', { id: elp.dataset.dpost }); renderDorp(); } catch(e){ toast(e.message); }
      });
      // afdelingen praten met elkaar: de post reist door, met het spoor erbij
      const stuurKnop = elp.querySelector('.js-dstuur');
      if (stuurKnop) stuurKnop.addEventListener('click', async () => {
        const naar = window.prompt(T('dorp.stuurwaar','Naar welke afdeling?')+' ('+d.afdelingen.map(a=>a.key).join(', ')+')');
        if (!naar) return;
        try {
          const r = await API.call('/supplier/dorp/stuurdoor', { id: elp.dataset.dpost, naar: naar.trim().toLowerCase() });
          const doel = d.afdelingen.find(a => a.key === r.post.afdeling);
          toast((doel?doel.icon+' ':'')+T('dorp.gestuurd','Doorgestuurd naar')+' '+(doel?doel.label:r.post.afdeling)+'.');
          renderDorp();
        } catch(e){ toast(e.message); }
      });
    });
    // de buurt: een tik zet de naam alvast in de wens van de concierge
    el.querySelectorAll('.js-dbuurt').forEach(b => b.addEventListener('click', () => {
      const inp = el.querySelector('#dorpTekst');
      if (inp){ inp.value = T('dorp.regelbij','Regel bij')+' '+b.dataset.naam+' ('+b.dataset.soort+', '+b.dataset.km+' km): '; inp.focus(); }
    }));
    // de leeftijdscheck: de paspoort-bevestiging geeft ja/nee, nooit gegevens
    el.querySelectorAll('.js-dlft').forEach(b => b.addEventListener('click', async () => {
      const inp = el.querySelector('#dorpLftIn'), uit = el.querySelector('#dorpLftUit');
      const codenaam = (inp && inp.value || '').trim();
      if (!codenaam){ toast(T('dorp.lft.leeg','Vul de codenaam van de gast in.')); return; }
      const min = Number(b.dataset.min);
      try {
        const r = await API.call('/supplier/paspoort/vraag', { codenaam, niveau: 'bevestiging', minLeeftijd: min });
        const ok = r.bevestiging && r.bevestiging.voldoetLeeftijd === true;
        uit.innerHTML = ok
          ? '<b class="s-13791xt">'+esc(codenaam)+' '+T('dorp.lft.ja','is')+' '+min+'+</b>'
          : '<b class="s-1f73nxk">'+esc(codenaam)+' '+T('dorp.lft.nee','is NIET aantoonbaar')+' '+min+'+</b>';
      } catch(e){ uit.innerHTML = '<b class="s-1cx07o7">'+esc(e.message)+'</b>'; }
    }));
    // het logmoment: een tik en het staat geklokt als afgeronde post
    el.querySelectorAll('.js-dactie').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/dorp/post', { afdeling: dorpKant, waar: '', tekst: b.dataset.tekst, directKlaar: true }); toast(afd.icon+' '+T('dorp.geklokt','Geklokt.')); renderDorp(); }
      catch(e){ toast(e.message); }
    }));
    // de meter van de afdeling: drukte, voorraad, seizoen
    el.querySelectorAll('[data-meter]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/dorp/drukte', { afdeling: dorpKant, stand: b.dataset.meter }); renderDorp(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('.js-dsnel').forEach(b => b.addEventListener('click', () => {
      const inp = el.querySelector('#dorpTekst');
      if (inp){ inp.value = b.dataset.snel+' '; inp.focus(); }
    }));
    const add = el.querySelector('#dorpAdd'); if (add) add.addEventListener('click', async () => {
      const waar = el.querySelector('#dorpWaar').value.trim();
      const tekst = el.querySelector('#dorpTekst').value.trim();
      if (!tekst){ toast(T('dorp.vul','Schrijf kort op wat er speelt.')); return; }
      try { await API.call('/supplier/dorp/post', { afdeling: dorpKant, waar, tekst }); toast(afd.icon+' '+T('dorp.gezet','Staat op de lijst van')+' '+afd.label+'.'); renderDorp(); }
      catch(e){ toast(e.message); }
    });
  }

  // ---- minibar-telling per kamer ----
  let mbRoom = null;       // gekozen kamer
  let mbQty = {};          // artikel-id -> gebruikt aantal
  function renderMinibar(){
    const el = $('#minibarWrap'); if (!el) return;
    const mb = state.minibar;
    if (!mb){ el.innerHTML = ''; return; }
    const rooms = (state.rooms || []).map(r => r.name);
    if (mbRoom && !rooms.includes(mbRoom)) mbRoom = null;

    // telling invoeren
    let html = '<div class="card"><div class="tt-h">' + T('mb.count','Telling invoeren') + '</div>';
    html += '<div class="mb-rooms">' + rooms.map(r => {
      const done = mb.countedToday.includes(r);
      return '<button class="mb-room' + (mbRoom === r ? ' on' : '') + '" data-mbroom="' + r.replace(/"/g,'&quot;') + '">' + (done ? '✓ ' : '') + r + '</button>';
    }).join('') + '</div>';
    if (mbRoom){
      html += '<div class="s-vm08fj">' + T('mb.howmany','Hoeveel is er gebruikt uit') + ' ' + mbRoom + '?</div>';
      html += mb.catalog.map(m => {
        const q = mbQty[m.id] || 0;
        return '<div class="mb-item"><div class="mi"><b>' + m.name + '</b><span>' + eur(m.price) + '</span></div>' +
          '<div class="qty"><button data-mbmin="' + m.id + '">−</button><b>' + q + '</b><button data-mbplus="' + m.id + '">+</button></div></div>';
      }).join('');
      const total = mb.catalog.reduce((s, m) => s + m.price * (mbQty[m.id] || 0), 0);
      html += '<button class="bigbtn" id="mbSubmit">' + (total > 0
        ? T('mb.register','Registreer telling') + ', ' + eur(total) + ' ' + T('mb.toroom','op de kamer')
        : T('mb.registerzero','Registreer: niets gebruikt')) + '</button>';
    }
    html += '</div>';

    // vandaag-overzicht
    const notCounted = rooms.filter(r => !mb.countedToday.includes(r));
    html += '<div class="card"><div class="tt-h">' + T('mb.today','Vandaag geteld') + ' (' + mb.countedToday.length + '/' + rooms.length + ')</div>' +
      (notCounted.length
        ? '<div class="s-g6iei2">' + T('mb.todo','Nog tellen:') + ' ' + notCounted.join(', ') + '</div>'
        : '<div class="s-1hjg3ow">✓ ' + T('mb.alldone','Alle kamers zijn vandaag geteld.') + '</div>') +
      (mb.recent.length ? mb.recent.map(e =>
        '<div class="pos-sale"><div><b>' + e.room + '</b><span>' + (e.items.length ? e.items.map(i => i.qty + 'x ' + i.name).join(', ') : T('mb.nothing','niets gebruikt')) + ' · ' + e.actor + ' · ' + timeAgo(e.at) + '</span></div>' +
        '<div class="amt s-14jo6ez">' + (e.total ? eur(e.total) : '') + '</div></div>').join('') : '') +
      '</div>';

    // catalogus
    html += '<div class="card"><div class="tt-h">' + T('mb.catalog','Catalogus') + '</div>' +
      mb.catalog.map(m => '<div class="pos-sale"><div><b>' + m.name + '</b></div><div class="row-mid-gap"><span class="amt s-14jo6ez">' + eur(m.price) + '</span><button class="rr-del" data-mbdel="' + m.id + '">✕</button></div></div>').join('') +
      '<div class="tt-add"><input id="mbName" placeholder="' + T('mb.newitem','Nieuw artikel') + '" class="s-7sjb3"><input id="mbPrice" type="number" inputmode="decimal" placeholder="€" class="s-jwqj8c"><button id="mbAdd">' + T('team.add','Toevoegen') + '</button></div></div>';

    el.innerHTML = html;
    el.querySelectorAll('[data-mbroom]').forEach(b => b.addEventListener('click', () => { mbRoom = b.dataset.mbroom; mbQty = {}; renderMinibar(); openTab('minibar'); }));
    el.querySelectorAll('[data-mbplus]').forEach(b => b.addEventListener('click', () => { mbQty[b.dataset.mbplus] = (mbQty[b.dataset.mbplus] || 0) + 1; renderMinibar(); openTab('minibar'); }));
    el.querySelectorAll('[data-mbmin]').forEach(b => b.addEventListener('click', () => { mbQty[b.dataset.mbmin] = Math.max(0, (mbQty[b.dataset.mbmin] || 0) - 1); renderMinibar(); openTab('minibar'); }));
    const sub = $('#mbSubmit'); if (sub) sub.addEventListener('click', submitMinibar);
    el.querySelectorAll('[data-mbdel]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/minibar/item/remove', { id: b.dataset.mbdel }); await refresh(); openTab('minibar'); } catch(e){ toast(e.message); }
    }));
    const add = $('#mbAdd'); if (add) add.addEventListener('click', async () => {
      const name = $('#mbName').value.trim(), price = Number($('#mbPrice').value);
      if (!name || !(price > 0)){ toast(T('mb.fill','Vul een artikel en prijs in.')); return; }
      try { await API.call('/supplier/minibar/item/add', { name, price }); toast(T('mb.added','Artikel toegevoegd.')); await refresh(); openTab('minibar'); } catch(e){ toast(e.message); }
    });
  }
  async function submitMinibar(){
    if (!mbRoom) return;
/* de minibar tellen, per kamer */
    const items = Object.entries(mbQty).filter(([,q]) => q > 0).map(([id, qty]) => ({ id, qty }));
    try {
      const d = await API.call('/supplier/minibar/count', { room: mbRoom, items });
      toast(d.charged > 0
        ? T('mb.done','Geteld. ') + eur(d.charged) + ' ' + T('mb.charged','op de kamerrekening gezet.')
        : T('mb.donezero','Geteld: niets gebruikt.'));
      mbRoom = null; mbQty = {};
      await refresh(); openTab('minibar');
    } catch(e){ toast(e.message); }
  }

  // ---- tafelindeling (horeca) ----
  const TBL_NEXT = { vrij:'bezet', bezet:'gereserveerd', gereserveerd:'dicht', dicht:'vrij' };
  const TBL_EN = { vrij:'free', bezet:'occupied', gereserveerd:'reserved', dicht:'closed' };
  const tTbl = s => (lang()==='en' ? (TBL_EN[s]||s) : s);
  function renderTafels(){
    const el = $('#tafelsWrap'); if (!el) return;
    const tables = state.tables;
    if (!Array.isArray(tables)){ el.innerHTML = ''; return; }
    const canEdit = actor().manager;
    const free = tables.filter(t=>t.status==='vrij').length;
    let html = '<div class="card"><div class="tt-h">'+T('tbl.floor','Zaal')+' · '+free+'/'+tables.length+' '+T('tbl.free','vrij')+'</div>'+
      '<div class="tbl-grid">'+tables.map(t =>
        '<button class="tbl tbl-'+t.status+'" data-tbl="'+t.id+'"><b>'+t.name+'</b><span>'+t.seats+' '+T('tbl.pers','pers.')+'</span><i>'+tTbl(t.status)+'</i>'+
        (canEdit?'<em class="tbl-del" data-tdel="'+t.id+'">✕</em>':'')+'</button>'
      ).join('')+'</div>'+
      '<div class="note-soft">'+T('tbl.note','Tik een tafel: vrij, bezet, gereserveerd, dicht. Gasten zien live hoeveel tafels vrij zijn.')+'</div>';
    if (canEdit){
      html += '<div class="tt-add"><input id="tblName" placeholder="'+T('tbl.nameph','Bijv. Tafel 7 of Bar links')+'" class="s-7tta5"><input id="tblSeats" type="number" inputmode="numeric" placeholder="4" class="s-jwqj8c"><button id="tblAdd">'+T('team.add','Toevoegen')+'</button></div>';
    }
    html += '</div>';
    el.innerHTML = html;
    el.querySelectorAll('[data-tbl]').forEach(b => b.addEventListener('click', async e => {
      if (e.target.classList.contains('tbl-del')) return;
      const t = tables.find(x=>x.id===b.dataset.tbl);
      try { await API.call('/supplier/table/status', { id: t.id, status: TBL_NEXT[t.status]||'vrij' }); await refresh(); openTab('tafels'); } catch(err){ toast(err.message); }
    }));
    el.querySelectorAll('[data-tdel]').forEach(x => x.addEventListener('click', async e => {
      e.stopPropagation();
      try { await API.call('/supplier/table/remove', { id: x.dataset.tdel }); await refresh(); openTab('tafels'); } catch(err){ toast(err.message); }
    }));
    const add = $('#tblAdd'); if (add) add.addEventListener('click', async () => {
      const name = $('#tblName').value.trim(), seats = Number($('#tblSeats').value)||2;
      if (!name){ toast(T('tbl.fill','Geef de tafel een naam.')); return; }
      try { await API.call('/supplier/table/add', { name, seats }); await refresh(); openTab('tafels'); } catch(e){ toast(e.message); }
    });
  }

  // ---- beheer: open/dicht-schakelaars (managers/chefs) ----
  function renderBeheer(){
    const el = $('#beheerWrap'); if (!el) return;
    if (!actor().manager){
      el.innerHTML = '<div class="card"><div class="s-19t7uz0">'+T('bh.only','Alleen managers en chefs kunnen instellingen aanpassen. Vraag uw manager.')+'</div></div>';
      return;
    }
    const st = state.settings || { ordersOpen: true, reservationsOpen: true };
    const row = (key, label, sub, on) =>
      '<div class="room-row"><div class="rr-t"><b>'+label+'</b><span>'+sub+'</span></div>'+
      '<button class="rr-toggle'+(on?' on':'')+'" data-set="'+key+'" data-val="'+(!on)+'"><span></span></button></div>';
    el.innerHTML = '<div class="card">'+
      row('ordersOpen', T('bh.orders','Bestellingen'), on1(st.ordersOpen), st.ordersOpen) +
      row('reservationsOpen', T('bh.res','Reserveringen'), on1(st.reservationsOpen), st.reservationsOpen) +
      row('luchtzijde', ''+T('bh.lucht','Luchtzijde'),
        st.luchtzijde ? T('bh.luchtaan','Aan: boarding pass aan de deur, dubbele prijzen op de kassa (+')+(st.luchtToeslagPct==null?15:st.luchtToeslagPct)+'%)'
          : T('bh.luchtuit','Uit: de zaak staat niet op een luchthaven'), !!st.luchtzijde) +
      (st.luchtzijde ? '<div class="tt-add"><input id="bhLuchtPct" type="number" min="0" max="100" inputmode="numeric" value="'+(st.luchtToeslagPct==null?15:st.luchtToeslagPct)+'" class="s-186qv2w"><button id="bhLuchtPctZet">'+T('bh.pctzet','Toeslag % opslaan')+'</button></div>' : '')+
      '<div class="note-soft">'+T('bh.note','Dicht = leden kunnen direct niet meer bestellen of reserveren; de kaart blijft zichtbaar. Alles wordt gelogd.')+'</div></div>'+
      kaartVoordeel() + kaartVooraf(st) + kaartConnection() +
      kaartGeschikt() +
      '<div class="card" id="bedrijfsprofiel"><h3>'+T('dna.titel','Uw bedrijfsinrichting')+'</h3><p>'+T('dna.intro','Vergelijk een uitbreiding zonder uw huidige inrichting te veranderen.')+'</p><button type="button" class="obtn" data-dna-open>'+T('dna.open','Bekijk activiteiten')+'</button><div data-dna-inhoud></div></div>'+
      '<div class="card"><div class="tt-h">'+T('bh.more','Verder beheren')+'</div>'+
      '<div class="s-130lboj">'+T('bh.tips','Menukaart bewerken doet u onder Menu. Tafels onder Tafels. Kamers en prijzen onder Kamers. Personeel en pincodes onder Team.')+'</div></div>'+
      '<div class="card"><div class="tt-h">Magnaat Partnerstudio</div><div class="note-soft">Bouw een veilige digitale tweeling van uw echte bedrijf en train personeel zonder echt geld, klantdata of productieacties.</div><div class="tt-add"><a class="obtn primary" href="/apps/magnaat-partnerstudio.html">Open Partnerstudio</a></div></div>'+
      '<div class="card"><div class="tt-h">App Store &middot; uitgeven</div><div class="note-soft">Publiceer uw eigen app in de officiele RTG App Store. Uw app draait bij een lid in een afgeschermde cel zonder netwerk; wat hij van het lid mag, kiest het lid zelf. Een mens van RTG keurt elke versie voordat hij verschijnt.</div><div class="tt-add"><a class="obtn primary" href="/apps/appstore-uitgever.html">Open het uitgeversbureau</a></div></div>'+
      '<div class="card"><div class="tt-h">'+T('ug.h','Officiele documentatie overschrijven')+'</div>'+
      '<div class="s-1ix7x1k">'+T('ug.sub','Met een druk op de knop naar uw oude apparatuur of een harde schijf, altijd achter het vier- of zes-ogenprincipe: 4 ogen = twee collega\'s tekenen, 6 ogen = drie. De bundel komt een keer vrij; daarna start u een nieuwe uitgifte.')+'</div>'+
      '<div class="tt-add h-wrap"><select id="ugBron" class="s-162476n"></select>'+
      '<select id="ugOgen" class="s-162476n"><option value="4">4 ogen (2 pers.)</option><option value="6">6 ogen (3 pers.)</option></select>'+
      '<input id="ugDoel" placeholder="'+T('ug.doel','Doel, bijv. harde schijf archief')+'" class="s-1cv6gu6">'+
      '<button id="ugStart">'+T('ug.start','Start uitgifte')+'</button></div>'+
      '<div id="ugLijst"></div></div>';
    function on1(v){ return v ? T('bh.open','Open, gasten kunnen dit nu gebruiken') : T('bh.closed','Dicht, tijdelijk niet beschikbaar'); }
    el.querySelectorAll('[data-set]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/settings', { [b.dataset.set]: b.dataset.val === 'true' }); toast(T('bh.saved','Opgeslagen, leden zien het direct.')); await refresh(); openTab('beheer'); } catch(e){ toast(e.message); }
    }));
    koppelGeschikt(el, async () => { await refresh(); openTab('beheer'); });
    koppelVooraf(el, async () => { await refresh(); openTab('beheer'); });
    koppelVoordeel(el, async () => { await refresh(); openTab('beheer'); });
    koppelConnection(el, async () => { await refresh(); openTab('beheer'); });
    koppelBedrijfsprofiel(el);
    const lp = $('#bhLuchtPctZet'); if (lp) lp.addEventListener('click', async () => {
      try { await API.call('/supplier/settings', { luchtToeslagPct: Number($('#bhLuchtPct').value) }); toast(T('bh.saved','Opgeslagen, leden zien het direct.')); await refresh(); openTab('beheer'); } catch(e){ toast(e.message); }
    });
    const us = $('#ugStart'); if (us) us.addEventListener('click', async () => {
      try { await API.call('/supplier/uitgifte/start', { bron: $('#ugBron').value, ogen: Number($('#ugOgen').value), doel: $('#ugDoel').value });
        toast(T('ug.gestart','Uitgifte gestart; laat een collega meetekenen.')); laadUitgifte(); } catch(e){ toast(e.message); }
    });
    laadUitgifte();
  }
  /* De documentenuitgifte (4/6-ogen): lijst, meetekenen en de bundel als
     download naar de schijf. Andere ogen = een andere collega logt in en
     tekent; de server bewaakt dat dezelfde naam nooit dubbel telt. */
  async function laadUitgifte(){
    const el = $('#ugLijst'); if (!el) return;
    let r; try { r = await API.call('/supplier/uitgifte', {}); } catch(e){ return; }
    const bron = $('#ugBron');
    if (bron && !bron.options.length) bron.innerHTML = r.bronnen.map(b => '<option value="'+b.id+'">'+b.label+'</option>').join('');
    el.innerHTML = (r.uitgiften||[]).slice(0,6).map(u =>
      '<div class="st-row"><span>'+u.code+' · '+esc(u.bronLabel)+' · '+u.ogen+' ogen<br><span class="sub">'+u.handtekeningen.map(h=>esc(h.door)).join(' + ')+' → '+esc(u.doel)+'</span></span>'+
      (u.status==='wacht-op-ogen' ? '<button class="obtn" data-ugteken="'+u.id+'">'+T('ug.teken','Teken mee')+' ('+u.nogNodig+')</button>'
        : u.status==='vrijgegeven' ? '<button class="obtn primary" data-ugdl="'+u.id+'">'+T('ug.dl','Overschrijven')+'</button>'
        : '<span class="sub">✓ '+T('ug.klaar','overgeschreven')+'</span>')+'</div>').join('') || '<div class="softline">'+T('ug.leeg','Nog geen uitgiften.')+'</div>';
    el.querySelectorAll('[data-ugteken]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/uitgifte/teken', { id: b.dataset.ugteken }); toast(T('ug.getekend','Getekend.')); laadUitgifte(); } catch(e){ toast(e.message); }
    }));
/* een uitgiftebundel openen */
    el.querySelectorAll('[data-ugdl]').forEach(b => b.addEventListener('click', async () => {
      try {
        const d = await API.call('/supplier/uitgifte/bundel', { id: b.dataset.ugdl });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([d.blad], { type: 'text/plain' }));
        a.download = d.bestandsnaam; a.click(); URL.revokeObjectURL(a.href);
        toast(T('ug.over','Overgeschreven; sla het bestand op de schijf op.')); laadUitgifte();
      } catch(e){ toast(e.message); }
    }));
  }

  // ---- klussen (onderhoud) + gevonden voorwerpen ----
  function renderKlussen(){
    const el = $('#klussenWrap'); if (!el) return;
    if (!has('bookings')){ el.innerHTML = ''; return; }
    const tickets = state.tickets || [];
    const lost = state.lostfound || [];
    const open = tickets.filter(t => t.status !== 'klaar');
    const done = tickets.filter(t => t.status === 'klaar').slice(0, 6);
    const roomOpts = (state.rooms || []).map(r => '<option value="' + r.name.replace(/"/g,'&quot;') + '">' + r.name + '</option>').join('');

    let html = '<div class="card"><div class="tt-h">' + T('tk.open','Openstaande klussen') + ' (' + open.length + ')</div>';
    html += open.length ? open.map(t =>
      '<div class="tk-row"><div class="tk-t"><b>' + t.text + '</b><span>' + (t.room ? t.room + ' · ' : '') + t.by + ' · ' + timeAgo(t.at) + '</span></div>' +
      '<span class="pill ' + (t.status === 'bezig' ? 'bereiding' : 'nieuw') + '">' + (t.status === 'bezig' ? T('tk.busy','bezig') : T('tk.new','open')) + '</span>' +
      (t.status === 'open'
        ? '<button class="obtn primary" data-tk="' + t.id + '" data-tkst="bezig">' + T('tk.pickup','Oppakken') + '</button>'
        : '<button class="obtn primary" data-tk="' + t.id + '" data-tkst="klaar">' + T('tk.done','Klaar') + '</button>') +
      '</div>'
    ).join('') : '<div class="s-1yjf63y">✓ ' + T('tk.none','Geen openstaande klussen.') + '</div>';
    html += '<div class="tt-add h-wrap"><input id="tkText" placeholder="' + T('tk.newph','Nieuwe klus, bijv. lamp vervangen') + '" class="s-7ug9o">' +
      '<select id="tkRoom" class="s-162476n"><option value="">' + T('tk.noroom','Algemeen') + '</option>' + roomOpts + '</select>' +
      '<button id="tkAdd">' + T('team.add','Toevoegen') + '</button></div>';
    if (done.length) html += '<div class="tt-h h-mt100">' + T('tk.donelist','Afgerond') + '</div>' + done.map(t =>
      '<div class="tk-row done"><div class="tk-t"><b>' + t.text + '</b><span>' + (t.doneBy || '') + (t.doneAt ? ' · ' + timeAgo(t.doneAt) : '') + '</span></div><span class="pill klaar">✓</span></div>').join('');
    html += '</div>';

    html += '<div class="card"><div class="tt-h">' + T('lf.h','Gevonden voorwerpen') + '</div>';
    const kept = lost.filter(l => l.status === 'bewaard');
    html += kept.length ? kept.map(l =>
      '<div class="tk-row"><div class="tk-t"><b>' + l.item + '</b><span>' + (l.room ? l.room + ' · ' : '') + (l.storage ? T('lf.at','ligt bij') + ' ' + l.storage + ' · ' : '') + l.by + ' · ' + timeAgo(l.at) + '</span></div>' +
      '<button class="obtn" data-lf="' + l.id + '">' + T('lf.picked','Opgehaald') + '</button></div>'
    ).join('') : '<div class="softline">' + T('lf.none','Niets in bewaring.') + '</div>';
    html += '<div class="tt-add h-wrap"><input id="lfItem" placeholder="' + T('lf.itemph','Voorwerp, bijv. zonnebril') + '" class="s-7t6am">' +
      '<input id="lfStorage" placeholder="' + T('lf.storageph','Bewaarplek') + '" class="s-jwsg6x">' +
      '<select id="lfRoom" class="s-162476n"><option value="">' + T('lf.noroom','Elders') + '</option>' + roomOpts + '</select>' +
      '<button id="lfAdd">' + T('team.add','Toevoegen') + '</button></div></div>';

    el.innerHTML = html;
    el.querySelectorAll('[data-tk]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/ticket/status', { id: b.dataset.tk, status: b.dataset.tkst }); await refresh(); openTab('klussen'); } catch(e){ toast(e.message); }
    }));
    const ta = $('#tkAdd'); if (ta) ta.addEventListener('click', async () => {
      const text = $('#tkText').value.trim();
      if (!text){ toast(T('tk.fill','Omschrijf de klus.')); return; }
      try { await API.call('/supplier/ticket/add', { text, room: $('#tkRoom').value }); toast(T('tk.added','Klus gemeld.')); await refresh(); openTab('klussen'); } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-lf]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/lost/done', { id: b.dataset.lf }); toast(T('lf.pickedtoast','Meegegeven en afgemeld.')); await refresh(); openTab('klussen'); } catch(e){ toast(e.message); }
    }));
    const la = $('#lfAdd'); if (la) la.addEventListener('click', async () => {
      const item = $('#lfItem').value.trim();
      if (!item){ toast(T('lf.fill','Omschrijf het voorwerp.')); return; }
      try { await API.call('/supplier/lost/add', { item, storage: $('#lfStorage').value, room: $('#lfRoom').value }); toast(T('lf.added','Geregistreerd.')); await refresh(); openTab('klussen'); } catch(e){ toast(e.message); }
    });
  }

  // ---- slimme deuren (appartementen) ----
  function renderDoors(){
    const el = $('#doorsWrap'); if (!el) return;
    const doors = state.doors;
    if (!Array.isArray(doors)){ el.innerHTML = ''; return; }
    el.innerHTML = '<div class="card">'+
      (doors.length ? doors.map(d =>
        '<div class="door-row'+(d.locked?'':' open')+'">'+
          '<span class="dl">'+(d.locked?'':'')+'</span>'+
          '<div class="dt"><b>'+d.name+'</b><span>'+(d.locked?T('door.locked','Vergrendeld'):T('door.open','OPEN, vergrendelt zichzelf'))+
            (d.lastBy?' · '+T('door.lastby','laatst:')+' '+d.lastBy+(d.lastAt?', '+timeAgo(d.lastAt):''):'')+'</span></div>'+
          '<button class="obtn'+(d.locked?' primary':' warn')+'" data-door="'+d.id+'">'+(d.locked?T('door.openbtn','Open 10 sec'):T('door.lockbtn','Vergrendel nu'))+'</button>'+
        '</div>'
      ).join('') : '<div class="softline">'+T('door.none','Nog geen digitale deuren gekoppeld.')+'</div>')+
      '<div class="note-soft">'+T('door.note','Elke opening komt in de activiteitenfeed: wie, welke deur, wanneer. Gearriveerde gasten kunnen de voordeur zelf openen via hun app.')+'</div>'+
    '</div>';
    el.querySelectorAll('[data-door]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/door/toggle', { id: b.dataset.door }); await refresh(); openTab('doors'); }
      catch(e){ toast(e.message); }
    }));
  }

  // ---- gasten live volgen (hotel/appartement) ----
  // het zorgprofiel van de gast, kort en leesbaar op een regel
  function zorgTekst(z){
    const parts = [];
    if ((z.allergenen || []).length) parts.push(T('zorg.allergie', 'Allergie') + ': ' + z.allergenen.join(', '));
    if (z.dieet) parts.push(z.dieet);
    if (z.medisch) parts.push(z.medisch);
    return parts.join(' · ');
  }
  // live meekijken met toestemming: de gast wijst de zaak aan, de zaak stopt het
  let gastLoc = null, gastLocBezig = false, gastLocAt = 0;
  function laadGastLoc(){
    if (gastLocBezig || Date.now() - gastLocAt < 15000) return;
    gastLocBezig = true;
    API.call('/supplier/gastlocaties', {})
      .then(d => { gastLoc = d.gasten || []; gastLocAt = Date.now(); gastLocBezig = false; renderGasten(); })
      .catch(() => { gastLoc = gastLoc || []; gastLocAt = Date.now(); gastLocBezig = false; });
  }
  function gastLocBlok(){
    const lijst = gastLoc || [];
    return '<div class="card"><div class="tt-h">'+T('gl.h','Live meekijken (met toestemming)')+'</div>'+
      '<div class="s-v8lhz3">'+T('gl.sub','De gast deelt zelf de live gps-locatie met uw zaak. Zet het uit zodra u het niet meer nodig heeft; de gast krijgt daar direct bericht van.')+'</div>'+
      (lijst.length ? lijst.map(g =>
        '<div class="guest-row s-l69yql"><span class="cn">'+esc(g.codenaam)+'</span>'+
        (g.wachtOpLocatie ? '<span class="ge">'+T('gl.wacht','toestemming, wacht op gps')+'</span>'
          : '<span class="ge"><b>'+(g.km!=null?g.km+' km':'')+'</b>'+(g.etaMin!=null?' · ~'+g.etaMin+' min':'')+'</span>')+
        '<button class="obtn" data-glstop="'+g.id+'" style="font-size:0.62rem;">'+T('gl.stop','Niet meer nodig')+'</button>'+
        (g.zorg ? '<div class="s-11c0pg1">'+esc(zorgTekst(g.zorg))+'</div>' : '')+
        '</div>').join('')
      : '<div class="softline">'+T('gl.leeg','Nog geen gasten die hun locatie met u delen.')+'</div>')+'</div>';
  }
  function bindGastLoc(el){
/* een gastlocatie stoppen */
    el.querySelectorAll('[data-glstop]').forEach(b => b.addEventListener('click', async () => {
      try {
        const r = await API.call('/supplier/gastlocatie/stop', { id: b.dataset.glstop });
        toast(''+T('gl.gestopt','Meekijken gestopt;')+' '+r.deel.codenaam+' '+T('gl.gestopt2','heeft bericht gekregen.'));
        gastLocAt = 0; laadGastLoc();
      } catch(e){ toast(e.message); }
    }));
  }
  function renderGasten(){
    const el = $('#gastenWrap'); if (!el) return;
    laadGastLoc();
    if (!has('bookings')){ el.innerHTML = gastLocBlok(); bindGastLoc(el); return; }
    const guests = state.guests || [];
    const nearby = state.nearbyGuests || [];

    // kaartje: het eigen pand + verbonden gasten met positie
    const pts = [];
    if (S.loc) pts.push({ lat:S.loc.lat, lng:S.loc.lng, me:true });
    guests.forEach(g => { if (g.loc) pts.push({ lat:g.loc.lat, lng:g.loc.lng, name:g.codename }); });
    // gasten die met toestemming live meekijken laten, staan ook op de kaart
    (gastLoc || []).forEach(g => { if (g.loc && !pts.some(p => p.name === g.codenaam)) pts.push({ lat:g.loc.lat, lng:g.loc.lng, name:g.codenaam }); });
    let map = '';
    if (pts.length > 1){
      const lats = pts.map(p=>p.lat), lngs = pts.map(p=>p.lng);
      let minLat=Math.min(...lats), maxLat=Math.max(...lats), minLng=Math.min(...lngs), maxLng=Math.max(...lngs);
      let dLat=(maxLat-minLat)||0.002, dLng=(maxLng-minLng)||0.002;
      minLat-=dLat*0.2; maxLat+=dLat*0.2; minLng-=dLng*0.2; maxLng+=dLng*0.2;
      dLat=maxLat-minLat; dLng=maxLng-minLng;
      map = '<div class="gmap">'+pts.map(p=>{
        const x=((p.lng-minLng)/dLng)*100, y=(1-(p.lat-minLat)/dLat)*100;
        return '<div class="mk" style="left:'+x.toFixed(1)+'%;top:'+y.toFixed(1)+'%;">'+
          (p.me?'<div>'+RTGGlyf.tekst(S.icon)+'</div>':'<div class="gpin"></div>')+
          '<div class="lbl">'+(p.me?S.name.split(' ')[0]:p.name)+'</div></div>';
      }).join('')+'</div>';
    }

    let html = gastLocBlok();
    html += '<div class="card"><div class="tt-h">'+T('gst.connected','Verbonden gasten')+'</div>'+map+
      (guests.length ? guests.map(g =>
        '<div class="guest-row"><span class="cn">'+g.codename+'</span>'+
        (g.arrived?'<span class="ge here">✓ '+T('sup.arrived','gearriveerd')+'</span>'
          : (g.etaMin!=null?'<span class="ge"><b>'+g.etaMin+'</b> '+T('sup.minaway','min')+'</span>'
            : '<span class="ge">'+(g.nabij?T('sup.nabij','in de buurt'):T('sup.enrouteshort','onderweg'))+'</span>')+
            (g.heading?'<button class="obtn" data-aangekomen="'+g.codename.replace(/"/g,'&quot;')+'">'+T('sup.bevestig','Is er')+'</button>':''))+'</div>'
      ).join('') : '<div class="softline">'+T('gst.none','Nog geen verbonden gasten.')+'</div>')+'</div>';

    html += '<div class="card"><div class="tt-h">'+T('gst.nearby','Nu onderweg (nog niet verbonden)')+'</div>'+
      (nearby.length ? nearby.map(g =>
        '<div class="guest-row"><span class="cn">'+g.codename+'</span>'+
        '<div class="s-halnq8">'+(g.dest?'<span class="ge">'+T('gst.to','naar')+' '+g.dest+'</span>':'')+
        '<button class="obtn primary" data-connect="'+g.codename.replace(/"/g,'&quot;')+'">'+T('gst.connect','Verbind')+'</button></div></div>'
      ).join('') : '<div class="softline">'+T('gst.nonearby','Er is nu niemand live onderweg.')+'</div>')+
      '<div class="note-soft">'+T('gst.note','Verbinden meldt het bij de gast: u volgt de aankomst om alles klaar te zetten. U ziet daarna live de positie en aankomsttijd.')+'</div></div>';

    el.innerHTML = html;
    bindGastLoc(el);
    /* De zaak bevestigt de aankomst (NAVIGATIE.md N13): alleen voor een gast die
       naar DEZE zaak onderweg is; de server weigert de rest. */
    el.querySelectorAll('[data-aangekomen]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/guest/aangekomen', { codename: b.dataset.aangekomen }); toast(T('gst.bevestigd','Aankomst bevestigd.')); await refresh(); openTab('gasten'); }
      catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-connect]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/guest/connect', { codename: b.dataset.connect }); toast(T('gst.done','Verbonden. De gast is op de hoogte.')); await refresh(); openTab('gasten'); }
      catch(e){ toast(e.message); }
    }));
  }

  /* ---- BERICHTEN: EEN LIJST, DRIE SOORTEN DRAAD ----

     Hier stonden drie plekken waar iets kon liggen: de gastchat, de
     sollicitaties (in het team-tabblad) en de collega's (in een paneel). Voor
     wie er werkt is dat drie keer kijken of er iets is, terwijl het onderhuids
     allemaal gesprekken uit dezelfde kern zijn. De LIJST is daarom een: hij
     komt van /api/supplier/comm/inbox, en die zegt per gesprek zelf welke deur
     erbij hoort (het veld `open`).

     De DRADEN blijven wel apart, en dat is geen halfheid maar een keuze. De
     gastchat kan de Salon van de klant tonen en vertaalt per kijker; de
     sollicitatiechat hangt aan de werk-module met haar eigen controles; de
     collega-DM is een paneel dat in elke werk-app zit. Die drie samenvoegen
     zou functies kosten in ruil voor uniformiteit -- en de winst zat in het
     ZOEKEN, niet in het typen.

     Valt de ene lijst weg (oude server, netwerk), dan staan de gastgesprekken
     er nog gewoon uit state.guestChats. Een nieuw scherm hoort niet minder te
     tonen dan het oude als er iets hapert. */
  let gchatKey = null; // open gesprek
  let inboxRijen = null; // de ene lijst; null = nog niet opgehaald
  async function laadInbox(){
    try {
      const d = await API.call('/supplier/comm/inbox', {});
      inboxRijen = (d.gesprekken || []).filter(g => g.open);
    } catch (e) { inboxRijen = null; }
    renderGChat();
  }
  /* De terugval: de gastgesprekken zoals ze er altijd stonden. Zo is deze
     verbouwing omkeerbaar en kost een hapering niets. */
  const alsRij = c => ({ titel: c.codename, bij: c.dept, laatste: c.last, at: c.lastAt,
    ongelezen: c.unread, vanMij: c.lastFrom === 'partner', open: { soort: 'gast', sleutel: c.key } });
  function berichtRijen(){
    if (inboxRijen && inboxRijen.length) {
      return inboxRijen.map(g => ({ titel: g.titel, bij: (g.open.dept || SOORTNAAM(g.open.soort)),
        laatste: g.laatste, at: g.at, ongelezen: g.ongelezen, vanMij: g.laatsteVanMij, open: g.open }));
    }
    return (state.guestChats || []).map(alsRij);
  }
  const SOORTNAAM = s => s === 'werk' ? T('gc.s.werk','Sollicitatie')
    : s === 'collega' ? T('gc.s.collega','Collega') : T('gc.s.gast','Gast');


  /* Afgesplitst van leverancier-74.js, dat over de 10 KB ging toen de drie
     berichtenlijsten er een werden. De snede loopt langs de grens tussen de
     LIJST (welke draden er zijn, van welke soort) en de DRAAD zelf (de
     gastchat: bubbels, vertaling, de Salon-knop). */
  function renderGChat(){
    const el = $('#gchatWrap'); if (!el) return;
    const chats = state.guestChats || [];
    if (gchatKey && !chats.find(c => c.key === gchatKey)) gchatKey = null;
    if (!gchatKey){
      const rijen = berichtRijen();
      el.innerHTML = '<div class="card">' + (rijen.length ? rijen.map((r, i) =>
        '<button class="gc-row" data-bericht="' + i + '">' +
          '<span class="av">' + String(r.titel || '?').split(' ').map(w=>w[0]).slice(0,2).join('') + '</span>' +
          '<span class="gt"><b>' + r.titel + ' <em class="gc-dept">' + r.bij + '</em>' + (r.ongelezen ? ' <i class="gc-unread">' + r.ongelezen + '</i>' : '') + '</b>' +
          '<span>' + (r.vanMij ? T('gc.you','U: ') : '') + (r.laatste || '') + ' · ' + timeAgo(r.at) + '</span></span>' +
        '</button>'
      ).join('') : '<div class="softline">' + T('gc.none','Nog geen gesprekken. Berichten van gasten verschijnen hier live.') + '</div>') + '</div>';
      el.querySelectorAll('[data-bericht]').forEach(b => b.addEventListener('click', () => {
        const r = rijen[Number(b.dataset.bericht)]; if (!r) return;
        if (r.open.soort === 'werk') return openApChat(r.open.sleutel, r.titel);
        if (r.open.soort === 'collega') return window.CollegaChat && CollegaChat.open(r.open.staffId, r.titel);
        gchatKey = r.open.sleutel; klantSalonOpen = false; renderGChat(); openTab('gchat');
      }));
      return;
    }
    const meta = chats.find(c => c.key === gchatKey);
    el.innerHTML = '<button class="sp-back" id="gcBack">← ' + T('gc.back','Alle gesprekken') + '</button>' +
      '<div class="card"><div class="tt-h">' + T('sup.guest','Gast') + ' <span class="s-12itpbj">' + (meta ? meta.codename : '') + '</span>' + (meta && meta.dept ? ' · ' + meta.dept : '') +
        ' <button class="gc-salon-btn" id="gcSalonBtn">' + T('gc.salon','Bekijk Salon') + '</button></div>' +
      '<div id="gcSalon"></div>' +
      '<div class="tt-chat" id="gcThread"></div>' +
      '<div class="tt-compose"><input id="gcMsg" placeholder="' + T('gc.ph','Antwoord de gast') + '" autocomplete="off"><button id="gcSend">' + T('team.send','Stuur') + '</button></div></div>';
    $('#gcBack').addEventListener('click', () => { gchatKey = null; renderGChat(); openTab('gchat'); });
    $('#gcSalonBtn').addEventListener('click', toggleKlantSalon);
    $('#gcSend').addEventListener('click', sendGChat);
    $('#gcMsg').addEventListener('keydown', e => { if (e.key === 'Enter') sendGChat(); });
    loadGChatThread();
  }
  // De partner bekijkt vooraf de Salon van het lid: geen vreemden van elkaar.
  // Privacy-first: alleen de codenaam, de pas en de eigen posts van het lid.
  let klantSalonOpen = false;
  async function toggleKlantSalon(){
    const box = $('#gcSalon'); if (!box || !gchatKey) return;
    klantSalonOpen = !klantSalonOpen;
    if (!klantSalonOpen){ box.innerHTML = ''; return; }
    box.innerHTML = '<div class="softline">' + T('gc.salonLaad','Salon laden…') + '</div>';
    try {
      const d = await API.call('/supplier/klant/salon', { key: gchatKey });
      const posts = (d.posts || []).map(p =>
        '<div class="ks-post">' + (p.photo ? '<img src="' + p.photo + '" alt="' + T('gc.salonFoto','Salon-foto van het lid') + '">' : '') +
          '<div>' + (p.place ? '<em>' + esc(p.place) + '</em> ' : '') + esc(p.text) + '</div></div>'
      ).join('');
      box.innerHTML = '<div class="ks-card"><div class="ks-h">' +
          '<span class="av">' + (d.codename||'?').split(' ').map(w=>w[0]).slice(0,2).join('') + '</span>' +
          '<b>' + esc(d.codename || '') + '</b> <span class="ks-pas">' + esc(d.tier || '') + '</span></div>' +
        (posts || '<div class="softline">' + T('gc.salonLeeg','Dit lid heeft nog geen Salon-posts.') + '</div>') + '</div>';
    } catch(e){ box.innerHTML = '<div class="softline">' + T('gc.salonFout','Salon nu niet te laden.') + '</div>'; }
  }
  async function loadGChatThread(){
    if (!gchatKey) return;
    try {
      const d = await API.call('/supplier/chat/history', { key: gchatKey });
      fillGChatThread(d.messages);
    } catch(e){}
  }
  function fillGChatThread(msgs){
    const t = $('#gcThread'); if (!t) return;
    t.innerHTML = (msgs || []).map(m =>
      '<div class="tt-msg ' + (m.from === 'partner' ? 'me' : (m.from === 'systeem' ? 'sys' : 'other')) + '"><span class="who">' + (m.who || (m.from === 'systeem' ? 'RTG' : '')) + '</span>' +
      m.text.replace(/&/g,'&amp;').replace(/</g,'&lt;') +
      (m.orig ? '<span class="s-1wol4mf">' + m.orig.replace(/&/g,'&amp;').replace(/</g,'&lt;') + '</span>' : '') +
      '<time>' + timeAgo(m.at) + '</time></div>'
    ).join('');
    t.scrollTop = t.scrollHeight;
  }
  async function sendGChat(){
    const inp = $('#gcMsg');
    const text = (inp.value || '').trim();
    if (!text || !gchatKey) return;
    inp.value = '';
    try { fillGChatThread((await API.call('/supplier/chat/send', { key: gchatKey, text })).messages); }
    catch(e){ toast(e.message); }
  }

  // ---- pagina: foto's + publiceren op De Salon ----
  function fileToDataURL(file, cb){
    const reader = new FileReader();
    reader.onload = () => cb(String(reader.result));
    reader.readAsDataURL(file);
  }
  let salonStatus = null;
  async function laadSalonStatus(){
    if (!API.live) return;
    try { salonStatus = await API.call('/supplier/salon/status', {}); } catch(e){ salonStatus = null; }
    renderPage();
  }
  function renderPage(){
    const el = $('#pageWrap'); if (!el) return;
    const photos = state.photos || [];
/* De Salon is verplicht: de profielkaart met compleetheidsmeter */
    if (salonStatus === null){ laadSalonStatus(); }
    let html = '';
    // De Salon is verplicht: een blijvende profielkaart met compleetheidsmeter
    if (salonStatus){
      const st = salonStatus, canEdit = actor().manager;
      const kleur = st.compleet ? 'var(--green)' : 'var(--burgundy)';
      html += '<div class="card" style="border-color:'+kleur+';"><div class="tt-h" style="color:'+kleur+';">'+
        (st.compleet ? ''+T('sn.compleet','Salon-profiel compleet') : ''+T('sn.verplicht','De Salon is verplicht'))+'</div>'+
        '<p class="ds s-9ex6ps">'+T('sn.uitleg','Al uw marketing, producten en folders lopen via De Salon. Zonder compleet profiel bent u niet zichtbaar voor leden en kunt u niets publiceren.')+'</p>'+
        '<div class="s-giw7kv"><div style="height:100%;width:'+st.percentage+'%;background:'+kleur+';"></div></div>'+
        '<div class="s-7ighdl">'+st.stappen.map(s => '<div class="s-2tvgiv">'+(s.klaar?'':'')+' '+T('sn.stap.'+s.id, s.tekst)+'</div>').join('')+'</div>'+
        (canEdit ? '<div class="field h-mt70"><label>'+T('sn.bio','Bio (wie bent u?)')+'</label><textarea id="snBio" rows="2" class="s-kzj9i7">'+esc(st.bio||'')+'</textarea></div>'+
          '<div class="s-1xkv4fo">'+
          '<label class="obtn" style="cursor:pointer;">'+T('sn.foto','Profielfoto')+'<input type="file" id="snFoto" accept="image/*" style="display:none;"></label>'+
          (st.foto?'<img src="'+esc(st.foto)+'" alt="'+T('sn.foto','Profielfoto')+'" class="s-150eibx">':'')+
          '<button class="obtn primary" id="snBioSave">'+T('sn.opslaan','Profiel opslaan')+'</button></div>' : '')+
        '</div>';
    }
    html += '<div class="card"><div class="tt-h">'+T('sup.photos','Foto\'s op uw pagina')+' ('+photos.length+'/6)</div>';
    html += '<div class="ph-grid">'+
      photos.map((p,i)=>'<div class="ph"><img src="'+p+'" alt=""><button data-phdel="'+i+'">✕</button></div>').join('')+
      (photos.length<6?'<label class="ph add">+<input type="file" id="phFile" accept="image/jpeg,image/png,image/webp" style="display:none;"></label>':'')+
    '</div>';
    html += '<div class="s-cb89dq">'+T('sup.photonote','Gasten zien deze foto\'s in de RTG-app bij uw pagina, direct na plaatsen.')+'</div></div>';

    html += '<div class="card"><div class="tt-h">'+T('sup.salonpub','Publiceer op De Salon')+'</div>'+
      '<textarea id="spText" class="salon-ta" placeholder="'+T('sup.salonph','Vertel RTG-leden over uw nieuwste gerecht, suite of avond...')+'"></textarea>'+
      (photos.length?'<div class="ph-pick">'+photos.map((p,i)=>'<img src="'+p+'" data-pick="'+i+'" alt="">').join('')+'</div>':'')+
      '<div id="spProd"></div><button class="bigbtn h-mt80" id="spPost">'+T('sup.salonpost','Publiceer als RTG-partner')+'</button>'+
      '<div class="s-cb89dq">'+T('sup.salonnote','Uw bericht verschijnt in De Salon van alle leden, met uw bedrijfsnaam als partner.')+'</div></div>';

    // folder (digitale brochure): titel + foto's + producten
    if (actor().manager) html += '<div class="card"><div class="tt-h">'+T('sn.folder','Folder plaatsen (producten & aanbod)')+'</div>'+
      '<p class="ds s-kpqwcd">'+T('sn.foldertip','Een digitale brochure: foto\'s en producten met prijs. Zo staan uw producten in De Salon, niet los in de leden-app.')+'</p>'+
      '<div class="field"><label>'+T('sn.f.titel','Titel')+'</label><input id="snFdTitel" placeholder="'+T('sn.f.titelph','Bijv. Zomerkaart')+'"></div>'+
      '<div class="field"><label>'+T('sn.f.tekst','Korte intro (optioneel)')+'</label><input id="snFdTekst"></div>'+
      '<div class="field"><label>'+T('sn.f.fotos','Foto\'s')+'</label><div id="snFdFotos" style="display:flex;gap:0.4rem;flex-wrap:wrap;"></div>'+
        '<label class="obtn" style="cursor:pointer;margin-top:0.5rem;display:inline-block;">'+T('sn.f.fotoadd','Foto toevoegen')+'<input type="file" id="snFdFoto" accept="image/*" style="display:none;"></label></div>'+
      '<div class="field"><label>'+T('sn.f.items','Producten')+'</label><div id="snFdItems"></div>'+
        '<button class="obtn h-mt40" id="snFdItemAdd">+ '+T('sn.f.itemadd','Product toevoegen')+'</button></div>'+
      '<button class="obtn primary h-mt70" id="snFdPlaats">'+T('sn.f.plaats','Folder plaatsen')+'</button></div>';

    el.innerHTML = html;

    // Salon-profiel: bio + foto opslaan
    let snFotoData = null;
    const snFoto = el.querySelector('#snFoto');
    if (snFoto) snFoto.addEventListener('change', () => { const file = snFoto.files && snFoto.files[0]; if (!file) return;
      if (file.size > 1.4*1024*1024){ toast(T('sup.phtoobig','Foto te groot (max 1 MB).')); return; } fileToDataURL(file, d => { snFotoData = d; toast(T('sn.fotoklaar','Foto gekozen; sla het profiel op.')); }); });
    const snSave = el.querySelector('#snBioSave');
    if (snSave) snSave.addEventListener('click', async () => {
      const body = { bio: $('#snBio').value }; if (snFotoData) body.foto = snFotoData;
      try { await API.call('/supplier/salon/bio', body); toast(T('sn.opgeslagen','Profiel opgeslagen.')); await laadSalonStatus(); await refresh(); } catch(e){ toast(e.message); }
    });
    // folder-composer
    const fdFotos = [], fdItems = [];
    const tekenFdFotos = () => { const c = el.querySelector('#snFdFotos'); if (c) c.innerHTML = fdFotos.map((f,i)=>'<div class="s-mw4zr1"><img src="'+f+'" alt="" class="s-ksdwer"><button class="rr-del s-1ul32ld" data-fdfdel="'+i+'">✕</button></div>').join('');
      c && c.querySelectorAll('[data-fdfdel]').forEach(b => b.addEventListener('click', () => { fdFotos.splice(Number(b.dataset.fdfdel),1); tekenFdFotos(); })); };
    const tekenFdItems = () => { const c = el.querySelector('#snFdItems'); if (!c) return; c.innerHTML = fdItems.map((it,i)=>'<div class="s-1stteow"><input data-fdinaam="'+i+'" placeholder="'+T('sn.f.naam','Product')+'" value="'+esc(it.naam)+'" class="s-rtpvzq"><input data-fdiprijs="'+i+'" type="number" placeholder="€" value="'+(it.prijs!=null?it.prijs:'')+'" class="s-1ejnsii"><button class="rr-del" data-fdidel="'+i+'">✕</button></div>').join('');
      c.querySelectorAll('[data-fdinaam]').forEach(inp => inp.addEventListener('input', () => { fdItems[Number(inp.dataset.fdinaam)].naam = inp.value; }));
      c.querySelectorAll('[data-fdiprijs]').forEach(inp => inp.addEventListener('input', () => { fdItems[Number(inp.dataset.fdiprijs)].prijs = inp.value === '' ? null : Number(inp.value); }));
      c.querySelectorAll('[data-fdidel]').forEach(b => b.addEventListener('click', () => { fdItems.splice(Number(b.dataset.fdidel),1); tekenFdItems(); })); };
    const fdFoto = el.querySelector('#snFdFoto');
    if (fdFoto) fdFoto.addEventListener('change', () => { const file = fdFoto.files && fdFoto.files[0]; if (!file) return;
      if (fdFotos.length >= 8) return toast(T('sn.f.max','Maximaal 8 foto\'s.')); fotoKlein(file, d => { fdFotos.push(d); tekenFdFotos(); }); });
    const fdItemAdd = el.querySelector('#snFdItemAdd');
    if (fdItemAdd) fdItemAdd.addEventListener('click', () => { if (fdItems.length >= 30) return; fdItems.push({ naam:'', prijs:null }); tekenFdItems(); });
    const fdPlaats = el.querySelector('#snFdPlaats');
    if (fdPlaats) fdPlaats.addEventListener('click', async () => {
      const titel = $('#snFdTitel').value.trim();
      if (!titel) return toast(T('sn.f.geeftitel','Geef de folder een titel.'));
      if (!fdFotos.length && !fdItems.some(i=>i.naam.trim())) return toast(T('sn.f.leeg','Voeg minstens een foto of product toe.'));
      try { await API.call('/supplier/salon/folder', { titel, tekst: $('#snFdTekst').value, fotos: fdFotos, items: fdItems.filter(i=>i.naam.trim()) });
        toast(T('sn.f.ok','Folder geplaatst op De Salon.')); await laadSalonStatus(); openTab('page'); } catch(e){ toast(e.message); }
    });

    el.querySelectorAll('[data-phdel]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/photo/remove', { index: Number(b.dataset.phdel) }); await refresh(); openTab('page'); } catch(e){ toast(e.message); }
    }));
/* een foto uploaden bij de zaak */
    const f = $('#phFile'); if (f) f.addEventListener('change', () => {
      const file = f.files && f.files[0]; if (!file) return;
      if (file.size > 1024*1024){ toast(T('sup.phtoobig','Foto te groot (max 1 MB).')); return; }
      fileToDataURL(file, async url => {
        try { await API.call('/supplier/photo/add', { image: url }); toast(T('sup.phadded','Foto geplaatst.')); await refresh(); openTab('page'); } catch(e){ toast(e.message); }
      });
    });
    let picked = null;
    el.querySelectorAll('[data-pick]').forEach(img => img.addEventListener('click', () => {
      picked = picked === Number(img.dataset.pick) ? null : Number(img.dataset.pick);
      el.querySelectorAll('[data-pick]').forEach(x => x.classList.toggle('sel', Number(x.dataset.pick) === picked));
    }));
    RTGSalonProducten.zet($('#spProd'), API.call.bind(API), esc, toast);
    const post = $('#spPost'); if (post) post.addEventListener('click', async () => {
      const text = $('#spText').value.trim();
      if (!text){ toast(T('sup.salonempty','Schrijf eerst een tekst.')); return; }
      post.disabled = true;
      try {
        await API.call('/supplier/salon/post', { text, photoIndex: picked, producten: RTGSalonProducten.gekozen() });
        RTGSalonProducten.wis(); RTGSalonProducten.zet($('#spProd'), API.call.bind(API), esc, toast);
        toast(T('sup.salondone','Gepubliceerd op De Salon.'));
        $('#spText').value = ''; picked = null;
        el.querySelectorAll('[data-pick]').forEach(x => x.classList.remove('sel'));
      } catch(e){ toast(e.message); }
      post.disabled = false;
    });
  }


  /* ---------- tafel-QR's printen ----------
     Elke tafel krijgt een sticker met een QR: het lid scant hem en bestelt en
     betaalt meteen voor die tafel, zonder een code over te typen. De QR bevat
     alleen de zaakcode en de tafelnaam, nooit persoonsdata. */
  function printTafelQRs(){
    if (!window.RTGQRteken || !window.RTGCode){ toast(T('tblqr.nietklaar','Het QR-onderdeel is nog niet geladen.')); return; }
    const code = S && S.code, tafels = (state && state.tables) || [];
    if (!code || !tafels.length){ toast(T('tblqr.geen','Er zijn nog geen tafels om te printen.')); return; }
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
    const naam = (S && S.name) || 'RTG';
    let kaarten = '';
    for (const t of tafels){
      let url = '';
      try { url = RTGQRteken.dataURL(RTGCode.bouwTafel(code, t.name), { schaal: 6, ecc: 'M' }); } catch(e){ continue; }
      kaarten += '<div class="k"><img src="'+url+'" alt=""><div class="n">'+esc(t.name)+'</div><div class="s">'+esc(naam)+' · '+esc(T('tblqr.sub','scan en bestel'))+'</div></div>';
    }
    const w = window.open('', '_blank');
    if (!w){ toast(T('tblqr.popup','Sta pop-ups toe om de tafel-QR’s te printen.')); return; }
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+esc(naam)+' · tafel-QR</title><style>'+
      'body{font-family:Inter,system-ui,sans-serif;margin:0;padding:14mm;color:#0C0C0B;}'+
      'h1{font-family:"Bodoni Moda",Georgia,serif;font-weight:500;font-size:18pt;margin:0 0 6mm;}'+
      '.g{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm;}'+
      '.k{border:1px solid #DEDBD5;border-radius:0;padding:7mm 4mm;text-align:center;page-break-inside:avoid;}'+
      '.k img{width:100%;max-width:44mm;image-rendering:pixelated;}'+
      '.k .n{font-family:"Bodoni Moda",Georgia,serif;font-size:19pt;margin-top:3mm;}'+
      '.k .s{font-size:8pt;color:#8A8680;margin-top:1mm;letter-spacing:.02em;}'+
      '@media print{.noprint{display:none;}}'+
      '</style></head><body><button class="noprint" id="tblqrPrint" style="margin-bottom:7mm;padding:9px 18px;border:1px solid #7F1634;background:#7F1634;color:#fff;border-radius:0;font:inherit;cursor:pointer;">'+esc(T('tblqr.printknop','Printen'))+'</button>'+
      '<h1>'+esc(naam)+'</h1><div class="g">'+kaarten+'</div></body></html>');
    w.document.close();
    /* De knop krijgt hier een listener, en de handler staat NIET in het
       HTML-attribuut. Een venster uit window.open('') erft de CSP van deze
       pagina, en die staat geen handler in een attribuut toe. Zo stond het hier
       wel, en dus deed de printknop niets: het blad zag er goed uit, alleen
       printen gebeurde niet. (De naam van dat attribuut staat hier ook niet
       uitgeschreven: de toets in test/blindevlek.test.js zoekt op het patroon
       en kan niet zien dat dit een opmerking is.) */
    try {
      var pk = w.document.getElementById('tblqrPrint');
      if (pk) pk.addEventListener('click', function () { w.print(); });
    } catch (e) { /* venster al gesloten */ }
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-tblqr]'); if (b) printTafelQRs(); });
  /* ================= winkelvloer + zorgbalie in de zaak-app =================
     Dezelfde vloerfuncties als op de personeels-PDA, maar dan in de eigen
     app van de zaak: wie inlogt bij een modehuis krijgt de Winkelvloer als
     app op het springboard, wie inlogt bij een spa of kliniek de Zorgbalie.
     Zo landt elk account vanzelf in de juiste app met de juiste werkvloer. */

  // ---- de winkelvloer: mobiele kassa, voorraad, paskamer, klant erbij ----
  let wvRetail = null;   // vloer-toestand (voorraad, paskamer, apart)
  let wvKlant = null;    // geopend klantdossier
  let wvCart = [];       // bon: [{vsku, naam, kleur, maat, price, aantal}]
  async function laadWinkelvloer(){
    if (!has('retail') || !API.live) return;
    try { wvRetail = (await API.call('/supplier/retail', {})).retail; }
    catch(e){ wvRetail = { artikelen:[], paskamer:[], apart:[], klanten:[], stats:{} }; }
    renderWinkelvloer();
  }
  function wvInput(id, ph){ return '<input id="'+id+'" placeholder="'+ph+'" class="s-13hz826">'; }
  function wvKlantKaart(k){
    const maten = Object.entries(k.maten||{}).map(([a,b]) => esc(a)+': '+esc(b)).join(' · ');
    return '<div class="s-1ss1yu0">'+
      '<div class="s-7l4opl"><b>'+esc(k.codenaam||k.key)+'</b><span class="s-12itpbj">'+eur(k.besteedTotaal)+'</span></div>'+
      '<div class="s-1qn5v5s">'+k.aankopen+' '+T('wv.aankopen','aankopen')+(maten?' · '+maten:'')+'</div>'+
      (k.voorkeuren?'<div class="s-6giw2j">'+esc(k.voorkeuren)+'</div>':'')+
      ((k.wishlist&&k.wishlist.length)?'<div class="s-g5v041">'+k.wishlist.map(w=>esc(w.naam)).join(', ')+'</div>':'')+
      '</div>';
  }
  function renderWinkelvloer(){
    const wrap = $('#wvWrap'); if (!wrap) return;
    if (!has('retail')){ wrap.innerHTML = ''; return; }
    if (!wvRetail){ wrap.innerHTML = '<div class="empty">…</div>'; laadWinkelvloer(); return; }
    const cartTot = wvCart.reduce((n, r) => n + r.price * r.aantal, 0);
    let html = '';
    html += '<div class="card"><div class="tt-h s-1jdlxp5">'+T('wv.kassa','Mobiele kassa')+
      (wvKlant?'<span class="s-1pyr07c">'+esc(wvKlant.codenaam||wvKlant.key)+'</span>':'')+'</div>'+
      (wvCart.length ? '<div class="h-mt50">'+wvCart.map((r,i) =>
        '<div class="mitem"><div class="r1"><span class="nm">'+esc(r.naam)+' · '+esc(r.kleur)+' · '+esc(r.maat)+'</span><span class="pr">'+eur(r.price)+' × '+r.aantal+'</span></div>'+
        '<button class="obtn h-mt30" data-wvdel="'+i+'">✕ '+T('wv.weg','Weg')+'</button></div>').join('')+
        '<div class="s-1kx3s0t"><span>'+T('wv.totaal','Totaal')+'</span><span>'+eur(cartTot)+'</span></div>'+
        '<div class="s-1e47xc3"><button class="obtn primary" data-wvbetaal="rtgpay">RTG Pay</button>'+
        '<button class="obtn" data-wvbetaal="contant">'+T('wv.contant','Contant')+'</button>'+
        '<button class="obtn" id="wvLeeg">'+T('wv.leeg','Bon leegmaken')+'</button></div>'
        : '<div class="empty">'+T('wv.leegbon','Zoek een artikel en tik + om het op de bon te zetten.')+'</div>')+'</div>';
    html += '<div class="card"><div class="tt-h">'+T('wv.zoek','Voorraad opzoeken')+'</div>'+
      '<div class="s-v4g2d9">'+wvInput('wvZoek', T('wv.zoekph','Naam, kleur of maat…'))+'<button class="obtn primary" id="wvZoekBtn">'+T('wv.zoekbtn','Zoek')+'</button></div>'+
      '<div id="wvZoekUit" class="h-mt50"></div></div>';
/* de paskamerverzoeken van een retailzaak */
    const pk = wvRetail.paskamer || [];
    html += '<div class="card"><div class="tt-h">'+T('wv.paskamer','Paskamerverzoeken')+' ('+pk.length+')</div>'+
      (pk.length ? pk.map(v => '<div class="mitem"><div class="r1"><span class="nm">'+esc(v.artikelNaam)+' · '+esc(v.maat)+'</span></div>'+
        '<div class="ds">'+esc(v.codenaam||'Gast')+' · '+esc(v.kleur)+(v.paskamer?' · '+esc(v.paskamer):'')+'</div>'+
        '<button class="obtn primary h-mt35" data-wvbreng="'+v.id+'">'+T('wv.breng','Gebracht')+'</button></div>').join('')
        : '<div class="empty">'+T('wv.geenpk','Geen open verzoeken.')+'</div>')+'</div>';
    const ap = wvRetail.apart || [];
    if (ap.length) html += '<div class="card"><div class="tt-h">'+T('wv.apart','Apart gelegd')+' ('+ap.length+')</div>'+
      ap.map(r => '<div class="mitem"><div class="r1"><span class="nm">'+esc(r.artikelNaam)+' · '+esc(r.maat)+'</span></div><div class="ds">'+esc(r.codenaam||r.key)+' · '+T('wv.tot','tot')+' '+esc(r.tot)+'</div></div>').join('')+'</div>';
    html += '<div class="card"><div class="tt-h">'+T('wv.klant','Klant erbij pakken')+'</div>'+
      '<div class="s-v4g2d9">'+wvInput('wvKlantKey', T('wv.klantph','Codenaam of sleutel van het lid'))+'<button class="obtn primary" id="wvKlantBtn">'+T('wv.open','Open')+'</button></div>'+
      '<div id="wvKlantUit">'+(wvKlant?wvKlantKaart(wvKlant):'')+'</div></div>';
    wrap.innerHTML = html;
    wvBind(wrap);
  }
  function wvBind(wrap){
    wrap.querySelectorAll('[data-wvdel]').forEach(b => b.addEventListener('click', () => { wvCart.splice(Number(b.dataset.wvdel), 1); renderWinkelvloer(); }));
    const leeg = wrap.querySelector('#wvLeeg'); if (leeg) leeg.addEventListener('click', () => { wvCart = []; renderWinkelvloer(); });
    wrap.querySelectorAll('[data-wvbetaal]').forEach(b => b.addEventListener('click', async () => {
      if (!wvCart.length) return;
      const body = { method: b.dataset.wvbetaal, regels: wvCart.map(r => ({ vsku: r.vsku, aantal: r.aantal })) };
      if (body.method === 'rtgpay'){
        /* Hier stond een EIGEN window.prompt met een onvoorwaardelijke
           toUpperCase(). Dat is de vierde uitvoering van iets dat het huis al
           heeft -- en hij droeg de fout die elders al was gerepareerd: een
           ondertekende RTG-code is hoofdlettergevoelig, dus kapitalen sloopten
           hem. Nu de gedeelde weg: tap to pay, scannen, of typen, met de kaart
           erachter (LAT.md regel 4).

           Zonder bedrag: het totaal komt van de serverprijzen en staat pas na
           het boeken vast. */
        body.payCode = await payCodeMetKaart(); if (!body.payCode) return;
      }
      if (wvKlant) body.klantKey = wvKlant.key;
      const verkoop = extra => API.call('/supplier/retail/verkoop', { ...body, ...extra });
      try {
        let r;
        try { r = await verkoop(); } catch(e){
          if (!e.data || e.data.code !== 'AL_BETAALD') throw e;
          if (!window.confirm(e.message+' '+T('wv.nogeens','Nog een keer laten betalen?'))) return;
          r = await verkoop({ nogmaals: true });
        }
        toast(r.herhaald ? T('wv.al','Al afgerekend. Een tweede verkoop vraagt een nieuwe code.') : T('wv.verkocht','Verkocht')+' · '+eur(r.sale.total));
        wvCart = [];
        if (wvKlant){ try { wvKlant = (await API.call('/supplier/retail/klant', { key: wvKlant.key })).klant; } catch(e){} }
        await laadWinkelvloer();
      } catch(e){ body.payCode ? window.alert(e.message) : toast(e.message); }   // over geld: blijft staan tot het gelezen is
    }));
    const doeZoek = async () => {
      const uit = wrap.querySelector('#wvZoekUit');
      try {
        const r = await API.call('/supplier/retail/zoek', { q: wrap.querySelector('#wvZoek').value });
        uit.innerHTML = r.resultaten.length ? r.resultaten.map(v =>
          '<div class="mitem"><div class="r1"><span class="nm">'+(v.voorraad>0?'':'')+' '+esc(v.artikel)+'</span><span class="pr">'+eur(v.price)+'</span></div>'+
          '<div class="ds">'+esc(v.kleur)+' · '+esc(v.maat)+' · '+T('wv.voorraad','voorraad')+' '+v.voorraad+'</div>'+
          (v.voorraad>0?'<div class="s-vgvg3o"><button class="obtn primary" data-wvadd="'+esc(v.vsku)+'" data-nm="'+esc(v.artikel)+'" data-kl="'+esc(v.kleur)+'" data-mt="'+esc(v.maat)+'" data-pr="'+v.price+'">+ '+T('wv.opbon','Op de bon')+'</button>'+
          '<button class="obtn" data-wvapart="'+esc(v.vsku)+'">'+T('wv.legapart','Apart')+'</button></div>':'')+'</div>').join('')
          : '<div class="empty">'+T('wv.niets','Niets gevonden.')+'</div>';
        uit.querySelectorAll('[data-wvadd]').forEach(b => b.addEventListener('click', () => {
          const bestaand = wvCart.find(r => r.vsku === b.dataset.wvadd);
          if (bestaand) bestaand.aantal++;
          else wvCart.push({ vsku: b.dataset.wvadd, naam: b.dataset.nm, kleur: b.dataset.kl, maat: b.dataset.mt, price: Number(b.dataset.pr), aantal: 1 });
          renderWinkelvloer();
        }));
        uit.querySelectorAll('[data-wvapart]').forEach(b => b.addEventListener('click', async () => {
          if (!wvKlant) return toast(T('wv.eerstklant','Pak eerst een klant erbij.'));
          try { await API.call('/supplier/retail/apart', { key: wvKlant.key, vsku: b.dataset.wvapart }); toast(T('wv.apartok','Apart gelegd voor de klant.')); await laadWinkelvloer(); } catch(e){ toast(e.message); }
        }));
      } catch(e){ toast(e.message); }
    };
    const zb2 = wrap.querySelector('#wvZoekBtn'); if (zb2) zb2.addEventListener('click', doeZoek);
    const zi = wrap.querySelector('#wvZoek'); if (zi) zi.addEventListener('keydown', e => { if (e.key === 'Enter') doeZoek(); });
    wrap.querySelectorAll('[data-wvbreng]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/retail/paskamer/breng', { id: b.dataset.wvbreng }); toast(T('wv.gebracht','Gebracht.')); await laadWinkelvloer(); } catch(e){ toast(e.message); }
    }));
    const kb = wrap.querySelector('#wvKlantBtn');
    const openKlant = async () => {
      const key = wrap.querySelector('#wvKlantKey').value.trim(); if (!key) return;
      try { wvKlant = (await API.call('/supplier/retail/klant', { key })).klant; renderWinkelvloer(); }
      catch(e){ toast(e.message); }
    };
    if (kb) kb.addEventListener('click', openKlant);
    const ki = wrap.querySelector('#wvKlantKey'); if (ki) ki.addEventListener('keydown', e => { if (e.key === 'Enter') openKlant(); });
  }

  // ---- de zorgbalie: de behandelaar-agenda van een spa of kliniek ----
  let zbLev = null, zbLevDatum = null;
  async function laadZorgbalieLev(){
    if (!has('care') || !API.live) return;
    try { zbLev = await API.call('/supplier/care/agenda', zbLevDatum ? { datum: zbLevDatum } : {}); }
    catch(e){ zbLev = null; return laadMislukt('#zbWrap', 'empty', e, laadZorgbalieLev); }
    renderZorgbalieLev();
  }
  function renderZorgbalieLev(){
    const wrap = $('#zbWrap'); if (!wrap) return;
    if (!has('care')){ wrap.innerHTML = ''; return; }
    if (!zbLev){ wrap.innerHTML = '<div class="empty">…</div>'; laadZorgbalieLev(); return; }
    const dagen = [];
    for (let i = 0; i < 7; i++){
      const dt = new Date(Date.now() + i * 86400000).toISOString().slice(0, 10);
      const aan = dt === zbLev.datum;
      dagen.push('<button class="obtn'+(aan?' primary':'')+'" data-zblevdag="'+dt+'"'+(aan?' aria-current="date"':'')+'>'+
        (i===0 ? T('zb.vandaag','vandaag') : dt.slice(8)+'/'+dt.slice(5,7))+'</button>');
    }
    const perBehandelaar = (zbLev.behandelaars || []).map(b => {
      const eigen = (zbLev.afspraken || []).filter(a => a.behandelaarId === b.id);
      return '<div class="card"><div class="tt-h">'+esc(b.naam)+' · '+esc(b.functie)+'</div>'+
        (eigen.length ? eigen.map(a =>
          '<div class="mitem"><div class="r1"><span class="nm s-167v99s">'+(a.soort==='medisch'?'':'')+' '+esc(a.tijd)+' · '+esc(a.behandelingNaam)+'</span><span class="pr">'+eur(a.prijs)+'</span></div>'+
          '<div class="ds">'+T('zb.gast','Gast')+': '+esc(a.codenaam || '')+' · '+a.duurMin+' min</div>'+
          (a.zorg ? '<div class="ds s-14oeqwv">'+esc([((a.zorg.allergenen||[]).length?T('zb.allergie','Allergie')+': '+a.zorg.allergenen.join(', '):''), a.zorg.dieet, a.zorg.medisch].filter(Boolean).join(' · '))+'</div>' : '')+
          (a.intake ? '<div class="ds s-14oeqwv">'+esc(a.intake)+'</div>' : '')+
          (a.status === 'afgerond' ? '<div class="ds s-enbybs">'+T('zb.klaar','Afgerond')+'</div>'
            : '<button class="obtn primary h-mt35" data-zblevklaar="'+esc(a.ref)+'">'+T('zb.afronden','Afronden')+'</button>')+
          '</div>').join('')
        : '<div class="empty">'+T('zb.leeg','Geen afspraken op deze dag.')+'</div>')+
      '</div>';
    }).join('');
    wrap.innerHTML = '<div class="card"><div class="tt-h">'+esc(zbLev.aanbieder || '')+'</div>'+
      '<div class="s-1738il7">'+dagen.join('')+'</div></div>' + perBehandelaar;
    wrap.querySelectorAll('[data-zblevdag]').forEach(b => b.addEventListener('click', () => { zbLevDatum = b.dataset.zblevdag; laadZorgbalieLev(); }));
    wrap.querySelectorAll('[data-zblevklaar]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/care/afronden', { ref: b.dataset.zblevklaar }); toast(''+T('zb.klaar','Afgerond')); laadZorgbalieLev(); }
      catch(e){ toast(e.message); }
    }));
  }

  /* ---------- ID-/leeftijdscheck met het Zegel ----------
     De zaak scant het Zegel van een lid en verifieert het HIER, op het toestel,
     met de publieke sleutel van RTG -- offline. Groen betekent: RTG staat met de
     handtekening garant dat het paspoort is gezien; de partner leert enkel het
     bewezen feit (18+, lid, welke pas), nooit de naam. De controle wordt ook op
     de server gelogd als officiele ID-check. */
// Verbindt leveranciersoverlays met de bestaande presentatiebasis.
  function leverancierOverlayPresentatie() {
    if (document.documentElement.hasAttribute('data-ds') || document.getElementById('rtgDsRuntimeCss')) return;
    const link = document.createElement('link');
    link.id = 'rtgDsRuntimeCss'; link.rel = 'stylesheet'; link.href = '/ds/rtg-ds.css';
    document.head.appendChild(link);
  }
  function idResultaat(r){
    const geldig = r && r.geldig, claims = (geldig && r.claims) || {};
    const LBL = { leeftijd18: '18 jaar of ouder', leeftijd21: '21 jaar of ouder', lid: 'Geldig RTG-lid', pas: 'Pas', foundation: 'RTFoundation', zakelijk: 'Zakelijk lid' };
    const rijen = Object.keys(claims).map(k => '<div class="zc-claim">✓ '+(LBL[k]||k)+(k==='pas'?': '+claims[k]:'')+'</div>').join('') || '<div class="zc-tot">'+T('zc.geenclaim','geldig, maar geen feit gedeeld')+'</div>';
    const geldTot = geldig && r.exp ? new Date(r.exp*1000).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}) : null;
    const reden = { vorm:'geen geldige code', handtekening:'handtekening klopt niet', verlopen:'de code is verlopen', fout:'onleesbaar', 'geen-webcrypto':'kan niet controleren op dit toestel' }[r && r.reden] || (r && r.reden) || 'ongeldig';
    leverancierOverlayPresentatie();
    const ov = document.createElement('div'); ov.className = 'ds-leverancier-overlay zc-ov';
    ov.innerHTML = '<div class="zc-card '+(geldig?'ok':'nee')+'" role="dialog" aria-modal="true" aria-label="'+(geldig?'Geldig':'Niet geldig')+'">'+
      '<div class="zc-icon">'+(geldig?'✓':'✕')+'</div>'+
      '<div class="zc-kop">'+(geldig?T('zc.ok','RTG-geverifieerd'):T('zc.nee','Niet geldig'))+'</div>'+
      (geldig ? '<div class="zc-claims">'+rijen+'</div>'+(geldTot?'<div class="zc-tot">'+T('zc.geldigtot','Geldig tot ')+geldTot+'</div>':'')
              : '<div class="zc-tot">'+reden+'</div>')+
      '<div class="zc-priv">'+T('zc.priv','Zonder naam of geboortedatum. Een leeftijd staat er alleen op als RTG het identiteitsbewijs heeft gezien; ontbreekt hij, dan is hij niet bewezen.')+'</div>'+
      '<button class="zc-btn" id="zcDicht">'+T('zc.klaar','Klaar')+'</button></div>';
    document.body.appendChild(ov);
    const dicht = () => ov.remove();
    ov.addEventListener('click', e => { if (e.target === ov) dicht(); });
    ov.querySelector('#zcDicht').addEventListener('click', dicht);
  }
  async function idCheckVerwerk(tekst){
    const code = S && S.code, token = API.token;
    const actueel = () => S && S.code === code && API.token === token;
    let r = null;
    try { if (window.RTGZegelcheck){ const sleutel = await RTGZegelcheck.haalSleutel(); r = RTGZegelcheck.voorPartner(await RTGZegelcheck.verifieer(tekst, sleutel), code); } } catch(e){}
    if (!actueel()) return idResultaat({ geldig:false, reden:'sessie' });
    // Een ontvangen serverweigering gaat altijd voor een offline akkoord.
    try { r = await API.call('/supplier/zegel/check', { token: tekst }); } catch(e){ if (!r) r = { geldig:false, reden:'fout' }; }
    idResultaat(actueel() ? r : { geldig:false, reden:'sessie' });
  }
  function idCheck(){
    if (!window.RTGScanknop){ toast(T('zc.nietklaar','De scanner is nog niet geladen.')); return; }
    RTGScanknop.open({ titel: T('zc.titel','ID / leeftijd controleren'), hint: T('zc.hint','Laat het lid het Zegel tonen en scan de QR.'), onCode: (c) => { idCheckVerwerk(c.tekst); } });
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-idcheck]'); if (b) idCheck(); });

  /* ---------- Aanwezigheid: hoeveel binnen + man/vrouw ----------
     Elke receptie/entree telt hoeveel mensen er binnen zijn en de verdeling
     man/vrouw. Bewust alleen geaggregeerd -- nooit per persoon, nooit een naam.
     De deur telt op en af; bij het sluiten leeg je de teller. */
  const AW_GROEPEN = [ { id: 'man', label: 'Man', icoon: '' }, { id: 'vrouw', label: 'Vrouw', icoon: '' }, { id: 'onbekend', label: 'Onbekend / anders', icoon: '○' } ];
  async function awPas(groep, delta){
    try { const d = await API.call('/supplier/aanwezig/pas', { groep, delta }); awToon(d.aanwezig); } catch(e){ toast(e.message); }
  }
  function awToon(a){
    const b = document.getElementById('awBinnen'); if (b) b.textContent = a.binnen;
    for (const g of AW_GROEPEN){ const n = document.getElementById('awN-' + g.id); if (n) n.textContent = a[g.id]; }
  }
  async function openAanwezig(){
    let a = { man: 0, vrouw: 0, onbekend: 0, binnen: 0 };
    try { a = (await API.call('/supplier/aanwezig', {})).aanwezig; } catch(e){ toast(e.message); return; }
    const oud = document.getElementById('awOverlay'); if (oud) oud.remove();
    leverancierOverlayPresentatie();
    const ov = document.createElement('div'); ov.className = 'ds-leverancier-overlay aw-ov'; ov.id = 'awOverlay';
    ov.innerHTML = '<div class="aw-card" role="dialog" aria-modal="true" aria-label="'+T('aw.titel','Aanwezigheid')+'">'+
      '<div class="aw-kop"><h3>'+T('aw.titel','Aanwezigheid')+'</h3><button class="aw-btn" id="awSluit" aria-label="Sluiten">✕</button></div>'+
      '<div class="aw-binnen"><b id="awBinnen">'+a.binnen+'</b><span>'+T('aw.binnen','nu binnen')+'</span></div>'+
      AW_GROEPEN.map(g => '<div class="aw-rij"><span class="lbl">'+g.icoon+' '+T('aw.'+g.id, g.label)+'</span>'+
        '<button class="aw-btn" data-awmin="'+g.id+'" aria-label="'+g.label+' eraf">−</button>'+
        '<span class="n" id="awN-'+g.id+'">'+a[g.id]+'</span>'+
        '<button class="aw-btn plus" data-awplus="'+g.id+'" aria-label="'+g.label+' erbij">+</button></div>').join('')+
      '<div class="aw-acts"><button id="awLeeg">'+T('aw.leeg','Leeg de teller (bij sluiten)')+'</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
    document.getElementById('awSluit').addEventListener('click', () => ov.remove());
    ov.querySelectorAll('[data-awplus]').forEach(b => b.addEventListener('click', () => awPas(b.dataset.awplus, 1)));
    ov.querySelectorAll('[data-awmin]').forEach(b => b.addEventListener('click', () => awPas(b.dataset.awmin, -1)));
/* de aanwezigheidsteller op nul zetten */
    document.getElementById('awLeeg').addEventListener('click', async () => {
      if (!confirm(T('aw.leegvraag','De teller op nul zetten?'))) return;
      try { const d = await API.call('/supplier/aanwezig/leeg', {}); awToon(d.aanwezig); } catch(e){ toast(e.message); }
    });
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-aanwezig]'); if (b) openAanwezig(); });

  /* ---------- Tafelticket: bonnen van dezelfde tafel op EEN ticket ----------
     De bediening/kassa kiest een tafel, ziet alle openstaande bonnen samengevoegd
     (uitsplitsing per gast + totaal) en rekent in EEN keer af. De beveiliging zit
     op de server: het ticket draagt een HMAC-zegel, en bij het afrekenen wordt dat
     zegel vers gecontroleerd -- een gewijzigde of gemanipuleerde rekening ketst af.
     De AI (Rahul) doet ditzelfde via /api/supplier/tafelticket. */
  let ttVooraf = 0; // wat er vooraf voor deze tafel is betaald, in centen
  let ttHuidig = null; // het laatst opgehaalde ticket (met zegel + at)
  function ttRender(container){
    const t = ttHuidig;
    const gasten = Object.entries(t.perGast || {});
    container.innerHTML =
      '<div class="tt-tot s-1ptwtu"><span>' + (t.table || '') + '</span><span>' + t.aantalBonnen + ' ' + T('tt.bonnen','bon(nen)') + ' · ' + t.aantalGasten + ' ' + T('tt.gasten','gast(en)') + '</span></div>' +
      gasten.map(([naam, som]) => '<div class="tt-gast"><span>' + naam + '</span><span class="n">' + eur(som) + '</span></div>').join('') +
      (t.bonnen || []).map(b => '<div class="tt-bon">• ' + b.ref + ' · ' + b.codename + ' · ' + eur(b.total) + '</div>').join('') +
      '<div class="tt-tot"><span>' + T('tt.totaal','Totaal') + '</span><span>' + eur(t.subtotaal) + '</span></div>' +
      (ttVooraf ? '<div class="tt-gast"><span>' + T('tt.vooraf','Vooraf betaald') + '</span><span class="n">− ' + eur(ttVooraf/100) + '</span></div><div class="tt-tot"><span>' + T('tt.nog','Nu te betalen') + '</span><span>' + eur(t.subtotaal - ttVooraf/100) + '</span></div>' : '') +
      '<div class="tt-zegel">' + T('tt.zegel','Gezegeld ticket') + ': ' + String(t.zegel || '').slice(0, 24) + '…</div>' +
      '<button class="tt-btn" id="ttAfreken">' + T('tt.afrekenen','Reken dit ticket in een keer af (contant)') + '</button>';
    const ab = document.getElementById('ttAfreken');
    if (ab) ab.addEventListener('click', ttAfrekenen);
  }
  async function ttOphalen(table){
    try {
      const d = await API.call('/supplier/tafelticket', { table });
      ttHuidig = d.ticket; ttVooraf = d.voorafCenten || 0;
      const box = document.getElementById('ttBody');
      if (box) ttRender(box);
    } catch(e){ ttHuidig = null; const box = document.getElementById('ttBody'); if (box) box.innerHTML = '<div class="tt-bon s-1gbkfgg">' + e.message + '</div>'; }
  }
  async function ttAfrekenen(){
    if (!ttHuidig) return;
    if (!confirm(T('tt.bevestig','Alle bonnen aan ') + (ttHuidig.table || '') + T('tt.bevestig2',' in een keer afrekenen (contant)?'))) return;
    try {
      const d = await API.call('/supplier/tafelticket/afrekenen', { table: ttHuidig.table, zegel: ttHuidig.zegel, at: ttHuidig.at, method: 'contant' });
      toast('' + T('tt.klaar','Tafelticket afgerekend: ') + eur(d.restCenten == null ? d.subtotaal : d.restCenten/100) + ' (' + d.aantalBonnen + ' ' + T('tt.bonnen','bon(nen)') + ')');
      const ov = document.getElementById('ttOverlay'); if (ov) ov.remove();
    } catch(e){
      // beveiliging: gewijzigde of gemanipuleerde rekening -> vers ophalen
      toast(e.message);
      if (ttHuidig) ttOphalen(ttHuidig.table);
    }
  }
  function openTafelticket(){
    ttHuidig = null;
    const tafels = (typeof state !== 'undefined' && state.tables) ? state.tables : [];
    const oud = document.getElementById('ttOverlay'); if (oud) oud.remove();
    leverancierOverlayPresentatie();
    const ov = document.createElement('div'); ov.className = 'ds-leverancier-overlay tt-ov'; ov.id = 'ttOverlay';
    ov.innerHTML = '<div class="tt-card" role="dialog" aria-modal="true" aria-label="' + T('tt.titel','Tafel op een ticket') + '">' +
      '<div class="tt-kop"><h3>' + T('tt.titel','Tafel op een ticket') + '</h3><button class="tt-sluit" id="ttSluit" aria-label="Sluiten">✕</button></div>' +
      (tafels.length
        ? '<select class="tt-in" id="ttTafel" aria-label="' + T('tt.tafel','Tafel') + '"><option value="">' + T('tt.kies','Kies een tafel…') + '</option>' +
            tafels.map(t => '<option value="' + t.name + '">' + t.name + '</option>').join('') + '</select>'
        : '<input class="tt-in" id="ttTafel" placeholder="' + T('tt.tafelnr','Tafelnummer of -naam') + '">') +
      '<div class="h-mt80" id="ttBody"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
    document.getElementById('ttSluit').addEventListener('click', () => ov.remove());
    const inp = document.getElementById('ttTafel');
    const trigger = () => { const v = String(inp.value || '').trim(); if (v) ttOphalen(v); };
    if (inp) { inp.addEventListener('change', trigger); inp.addEventListener('keydown', e => { if (e.key === 'Enter') trigger(); }); }
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-tafelticket]'); if (b) openTafelticket(); });
  // ---- AI-assistent ----
  let aiMsgs = [];
  function renderAIChips(){
    const el = $('#aiChips'); if (!el) return;
    let chips = [T('ai.c1','Dagomzet'), T('ai.c2','Onbeantwoorde berichten')];
    if (has('bookings')) chips.push(T('ai.c3','Welke kamers zijn vuil?'), T('ai.c4','Welke minibars nog tellen?'));
    if (has('orders')) chips.push(T('ai.c5','Open bestellingen'));
    if (has('doors')) chips.push(T('ai.c6','Open de voordeur'));
    chips.push(T('ai.c7','Wie is er onderweg?'), T('ai.c8','Welke klussen staan open?'));
    el.innerHTML = chips.map(c => '<button class="ai-chip">'+c+'</button>').join('');
    el.querySelectorAll('.ai-chip').forEach(b => b.addEventListener('click', () => { $('#aiInput').value = b.textContent; sendAI(); }));
  }
  function renderAIThread(){
    const t = $('#aiThread'); if (!t) return;
    t.innerHTML = aiMsgs.length ? aiMsgs.map(m =>
      '<div class="tt-msg ' + (m.role === 'user' ? 'me' : 'other') + '">' +
      (m.role === 'ai' ? '<span class="who">AI</span>' : '') +
      m.text.replace(/&/g,'&amp;').replace(/</g,'&lt;') +
      (m.did ? '<span class="ai-did">✓ ' + T('ai.did','uitgevoerd') + '</span>' : '') + '</div>'
    ).join('') : '<div class="pcempty s-cfyima">' + T('ai.empty','Uw assistent kent het hele bedrijf: de kassa, de kamers, de klussen, de gasten. Vraag iets of geef een opdracht.') + '</div>';
    t.scrollTop = t.scrollHeight;
  }
  async function sendAI(){
    const inp = $('#aiInput');
    const q = (inp.value || '').trim();
    if (!q) return;
    inp.value = '';
    aiMsgs.push({ role: 'user', text: q });
    aiMsgs.push({ role: 'ai', text: '…' });
/* de AI-draad van de zaak */
    renderAIThread();
    try {
      const d = await API.call('/supplier/ai', { q });
      aiMsgs[aiMsgs.length - 1] = { role: 'ai', text: d.reply, did: d.did };
      renderAIThread();
      const v = (d.goedkeuringen || [])[0];
      if (v && confirm(T('ai.check','Controleer deze exacte actie:')+'\n\n'+(v.samenvatting || v.pad)+'\n\n'+T('ai.confirm','Wilt u dit eenmalige voorstel uitvoeren?'))) {
        const w = d.goedkeuringWereld === 'staff' ? 'staff' : 'supplier';
        const b = await API.call('/'+w+'/doe/bevestig', { goedkeuringId: v.id, akkoord: true });
        aiMsgs.push({ role: 'ai', text: b.ok ? T('ai.confirmed','U heeft het voorstel bevestigd; de actie is uitgevoerd.') : T('ai.refused','De server heeft de actie geweigerd.'), did: !!b.ok });
        renderAIThread();
        if (b.ok) await refresh();
      }
      if (d.did) await refresh();
      openTab('ai');
    } catch(e){
      aiMsgs[aiMsgs.length - 1] = { role: 'ai', text: e.message };
      renderAIThread();
    }
  }

  // ---- team ----
  let lastPin = null; // laatst gemaakte uitnodiging (kassacode), eenmalig getoond aan de manager
  function renderTeam(){
    const a = actor();
    const staff = state.staff || [];
    const activity = state.activity || [];
    const team = state.team || [];
    let html = '';

    // personeel
    html += '<div class="card"><div class="tt-h s-1jdlxp5">'+T('team.roster','Personeel')+'<span class="s-1x93582">'+
      (a.staffId ? '<button class="obtn" id="teamCallSup" style="font-size:0.66rem;">'+T('team.call','Teamcall')+'</button>' : '')+
      '<button class="obtn" id="buzzAll" style="font-size:0.66rem;">'+T('team.buzzall','Iedereen')+'</button></span></div>';
    html += staff.map(m => {
      const you = a.staffId && m.id === a.staffId;
      // iedereen bereikt iedereen: een interne (video)call of een direct bericht
      const bel = (you || !a.staffId) ? '' : '<button class="tt-buzz" data-belm="'+m.id+'" data-naam="'+escAttr(m.name)+'" title="'+T('team.belhint','Interne call (video)')+'"></button>';
      const dm = (you || !a.staffId) ? '' : '<button class="tt-buzz s-mw4zr1 cc-dmknop ds-collegachat-badge" data-dmm="'+m.id+'" data-naam="'+escAttr(m.name)+'" title="'+T('team.dmhint','Direct bericht')+'"><i class="cc-badge cc-badge-compact" data-dmbadge="'+m.id+'" hidden></i></button>';
      const buzz = you ? '' : '<button class="tt-buzz" data-buzz="'+m.id+'" title="'+T('team.buzz','Oproepen (tril)')+'"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/></svg></button>';
      const rm = (a.manager && !you) ? '<button class="tt-rm" data-rm="'+m.id+'">'+T('team.remove','Verwijder')+'</button>' : '';
      const tag = you ? '<span class="you">'+T('team.you','jij')+'</span>' : '';
      return '<div class="tt-person"><span class="av">'+initials(m.name)+'</span><span class="nm"><b>'+m.name+' '+tag+'</b><span>'+(m.func? m.func+' · ':'')+T('role.'+m.role, m.role==='manager'?'Manager':'Medewerker')+'</span></span>'+bel+dm+buzz+rm+'</div>';
    }).join('') || '<div class="softline">'+T('team.nostaff','Nog geen personeel toegevoegd.')+'</div>';
    if (a.manager){
      html += '<div class="tt-add h-wrap"><input id="ttName" placeholder="'+T('team.name','Naam')+'" class="s-7sjb3"><input id="ttFunc" placeholder="'+T('team.func','Functie')+'" class="s-jwsg6x"><select id="ttRole"><option value="staff">'+T('role.staff','Medewerker')+'</option><option value="manager">'+T('role.manager','Manager')+'</option></select><button id="ttAdd">'+T('team.invite','Nodig uit')+'</button></div>';
      if (lastPin) html += '<div class="tt-pinbox">'+T('team.invintro','Uitnodiging voor')+' '+escT(lastPin.name)+' · '+T('kt.invite.biz','Bedrijfsnaam')+': <b>'+escT(lastPin.bedrijf)+'</b> · '+T('kt.invite.code','Kassacode')+': <b>'+escT(lastPin.kassacode)+'</b><br>'+T('team.invnote','Eenmalige code; aanmelden met eigen RTG-account.')+'</div>';
    }
    html += '</div>';

    // vacatures: het bedrijf plaatst openstaande functies; die verschijnen ook
    // in de RTFoundation zodat leden vanaf 16 jaar met hun cv solliciteren.
    const vacs = state.vacatures || [];
    html += '<div class="card"><div class="tt-h">'+T('vac.h','Vacatures')+' <i class="s-1njtjbx">'+T('vac.rtf','ook in RTFoundation')+'</i></div>';
    html += '<div class="s-8z6rc1">'+T('vac.intro','Vacatures die je hier plaatst komen ook in de RTFoundation-app. Leden van gezinnen die het minder breed hebben solliciteren er vanaf 16 jaar in een tik op, met hun cv.')+'</div>';
    html += vacs.length ? vacs.map(v =>
      '<div class="tk-row" style="flex-wrap:wrap;'+(v.open?'':'opacity:0.55;')+'"><div class="tk-t"><b>'+esc(v.func)+' <span class="s-vf8k9o">'+T('vac.soort.'+v.soort, v.soort)+' · '+T('vac.vanaf','vanaf')+' '+v.minLeeftijd+' '+T('vac.jaar','jaar')+'</span></b><span>'+(v.plaats?esc(v.plaats)+' · ':'')+(v.uren?esc(v.uren)+' · ':'')+(v.werkvorm?esc(v.werkvorm.replace('-',' '))+' · ':'')+(v.salarisMin?'€'+esc(v.salarisMin)+(v.salarisMax?' tot €'+esc(v.salarisMax):'+')+' · ':'')+(v.open?T('vac.open','staat open'):T('vac.dicht','gesloten'))+'</span></div>'+
      (a.manager ? '<button class="obtn" data-vactoggle="'+v.id+'" data-vacnow="'+(v.open?'sluit':'open')+'">'+(v.open?T('vac.sluitbtn','Sluiten'):T('vac.openbtn','Openen'))+'</button><button class="obtn warn" data-vacdel="'+v.id+'">'+T('vac.del','Verwijderen')+'</button>' : '')+
      '</div>'
    ).join('') : '<div class="s-1oaiz9h">'+T('vac.geen','Nog geen vacatures. Plaats er een om personeel te vinden via de RTFoundation.')+'</div>';
    if (a.manager){
      html += '<div class="tt-add s-2vq720">'+
        '<input id="vacFunc" placeholder="'+T('vac.func','Functie (bijv. afwasser)')+'" class="s-7tta5">'+
        '<select id="vacSoort" class="s-1cv6gu6"><option value="bijbaan">'+T('vac.soort.bijbaan','Bijbaan')+'</option><option value="vakantiewerk">'+T('vac.soort.vakantiewerk','Vakantiewerk')+'</option><option value="parttime">'+T('vac.soort.parttime','Parttime')+'</option><option value="fulltime">'+T('vac.soort.fulltime','Fulltime')+'</option><option value="stage">'+T('vac.soort.stage','Stage')+'</option><option value="vrijwilliger">'+T('vac.soort.vrijwilliger','Vrijwilliger')+'</option></select>'+
        '<select id="vacLft" class="s-jwsg6x"><option value="16">'+T('vac.vanaf','vanaf')+' 16</option><option value="18">'+T('vac.vanaf','vanaf')+' 18</option><option value="21">'+T('vac.vanaf','vanaf')+' 21</option></select>'+
        '<input id="vacPlaats" placeholder="'+T('vac.plaats','Plaats')+'" class="s-jwsg6x">'+
        '<input id="vacUren" placeholder="'+T('vac.uren','Uren (bijv. 8-16u/week)')+'" class="s-1cv6gu6">'+
        '<select id="vacWerkvorm" class="s-1cv73tp"><option value="">Werkvorm</option><option value="op-locatie">Op locatie</option><option value="hybride">Hybride</option><option value="op-afstand">Op afstand</option><option value="flexibel">Flexibel</option></select>'+
        '<input id="vacSalMin" type="number" min="0" placeholder="Salaris vanaf" class="s-1cv6gu6">'+
        '<input id="vacSalMax" type="number" min="0" placeholder="Salaris tot" class="s-1cv6gu6">'+
        '<input id="vacSkills" placeholder="Vaardigheden, met komma’s" class="s-7wd89">'+
        '<input id="vacBenefits" placeholder="Voordelen, met komma’s" class="s-7wd89">'+
        '<input id="vacOms" placeholder="'+T('vac.oms','Korte omschrijving')+'" class="s-7v397">'+
        '<button id="vacAdd">'+T('vac.plaatsbtn','Vacature plaatsen')+'</button></div>';
    }
    html += '</div>';
    // Talent Exchange: alleen anonieme, expliciete interesse. Naam en contact
    // blijven dicht tot de kandidaat na een wederzijdse match zelf de Deal
    // Room opent en de gewone sollicitatiestroom gebruikt.
    const talent = state.talentMatches || [];
    html += '<div class="card"><div class="tt-h">Talent Exchange <i class="talent-badge">dubbele toestemming</i></div>'+
      '<div class="talent-intro">Kandidaten verschijnen zonder naam, foto of contact. Pas wanneer u allebei interesse toont, kan de kandidaat zelf een beveiligde kennismaking openen.</div>'+
      (talent.length ? talent.map(m => '<div class="tk-row talent-row"><div class="tk-t"><b>'+esc(m.headline||('Talent voor '+m.func))+'</b><span>'+esc(m.func)+' · '+(m.experienceCount?m.experienceCount+' ervaringsonderdelen · ':'')+(m.skills||[]).map(esc).join(', ')+'</span></div>'+
        (m.status==='wederzijds'?'<i class="talent-mutual">Wederzijds · kandidaat beslist</i>':(a.manager?'<button class="obtn" data-talentyes="'+m.id+'">Ook interesse</button><button class="obtn warn" data-talentno="'+m.id+'">Niet passend</button>':''))+'</div>').join('')
        : '<div class="softline">Nog geen anonieme talentmatches voor uw vacatures.</div>')+'</div>';

    // sollicitaties: overal hetzelfde kanaal, de manager beslist
    const apps = (state.applications || []).filter(x => x.status === 'nieuw');
    // wie is uitgenodigd wacht nog op een besluit en blijft dus altijd staan
    let dichtNog = 4;
    const decided = (state.applications || []).filter(x => x.status !== 'nieuw' && (x.status === 'uitgenodigd' || dichtNog-- > 0));
    html += '<div class="card"><div class="tt-h">'+T('ap.h','Sollicitaties')+(apps.length?' <i class="gc-unread">'+apps.length+'</i>':'')+'</div>';
/* het cv van een sollicitant die via RTG kwam */
    const apCv = x => {
      if (!x.viaRTG || !x.cv) return '';
      const c = x.cv, parts = [];
      if (c.headline) parts.push('<b class="s-1btm41d">'+c.headline+'</b>');
      if (c.experience && c.experience.length) parts.push(c.experience.slice(0,3).join(' · '));
      if (c.skills && c.skills.length) parts.push(T('ap.skills','Vaardigheden')+': '+c.skills.join(', '));
      if (c.languages) parts.push(T('ap.langs','Talen')+': '+c.languages);
      if (!parts.length) return '';
      return '<div class="s-y8bxk">'+parts.join('<br>')+'</div>';
    };
    html += apps.length ? apps.map(x =>
      '<div class="tk-row h-wrap"><div class="tk-t"><b>'+x.name+' · '+x.func+
      (x.viaRTG?' <i class="s-1ytspbv">RTG</i>':'')+
      '</b><span>'+x.contact+(x.note?' · "'+x.note.slice(0,60)+'"':'')+' · '+timeAgo(x.at)+'</span></div>'+
      (a.manager ? '<button class="obtn" data-apinvite="'+x.id+'">'+T('ap.invite','Uitnodigen')+'</button><button class="obtn primary" data-aphire="'+x.id+'">'+T('ap.hire','Aannemen')+'</button><button class="obtn warn" data-apno="'+x.id+'">'+T('ap.reject','Afwijzen')+'</button>' : '')+
      apCv(x)+
      '</div>'
    ).join('') : '<div class="s-1orklno">'+T('ap.none','Geen open sollicitaties. Kandidaten solliciteren via het startscherm van deze app, RTG-leden via de leden-app met hun cv.')+'</div>';
    html += decided.map(x => {
      const kanChat = x.status === 'uitgenodigd' || x.status === 'aangenomen';
      const stLabel = x.status === 'uitgenodigd' ? T('ap.st.invited','uitgenodigd') : x.status === 'aangenomen' ? T('ap.st.hired','aangenomen') : x.status === 'ingetrokken' ? T('ap.st.terug','trok zich terug') : x.status === 'gesloten' ? T('ap.st.dicht','vacature weggehaald') : T('ap.st.rejected','afgewezen');
      return '<div class="tk-row done h-wrap"><div class="tk-t"><b>'+x.name+' · '+x.func+'</b><span>'+stLabel+'</span></div>'+
        (kanChat && a.manager ? '<button class="obtn primary" data-apchat="'+x.id+'" data-apname="'+encodeURIComponent(x.name)+'">'+T('ap.chat','Chat')+'</button>' : '')+'</div>';
    }).join('');
    html += '</div>';

    // de PDA van dit bedrijf: personeel opent met deze link (of QR) meteen
    // het eigen team, zonder sector- en bedrijfskeuze
    html += '<a class="obtn" style="text-decoration:none;display:inline-block;margin:0.25rem 0 0.75rem;" href="/apps/personeel.html?bedrijf='+encodeURIComponent(S.code)+'">'+T('team.pdalink','Personeels-app van dit bedrijf')+'</a>';

    // activiteit
    html += '<div class="card"><div class="tt-h">'+T('team.activity','Wie deed wat')+'</div>';
    html += activity.length ? activity.map(e =>
      '<div class="tt-act"><span class="aw">'+e.who+'</span><span class="ax">'+e.text+'</span><time>'+timeAgo(e.at)+'</time></div>'
    ).join('') : '<div class="softline">'+T('team.noactivity','Nog geen activiteit vastgelegd.')+'</div>';
    html += '</div>';

    // interne chat
    html += '<div class="card"><div class="tt-h s-m3b83">'+T('team.chat','Interne teamchat')+'</div><div class="tt-chat" id="ttChat">';
    html += team.length ? team.map(m =>
      '<div class="tt-msg '+(m.who===a.name?'me':'other')+'"><span class="who">'+m.who+'</span>'+esc(m.text)+'<time>'+timeAgo(m.at)+'</time></div>'
    ).join('') : '<div class="s-1oaiz9h">'+T('team.nochat','Nog geen berichten. Stuur je team een bericht.')+'</div>';
    html += '</div><div class="tt-compose"><input id="ttMsg" placeholder="'+T('team.msgph','Bericht aan het team')+'"><button id="ttSend">'+T('team.send','Stuur')+'</button></div></div>';

    $('#teamWrap').innerHTML = html;

    document.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', ()=>removeStaff(Number(b.dataset.rm))));
    // de interne call en het directe bericht (shared/teamcall.js en collegachat.js)
    document.querySelectorAll('[data-belm]').forEach(b => b.addEventListener('click', () => window.TeamCall && TeamCall.bel(parseInt(b.dataset.belm, 10), b.dataset.naam)));
    document.querySelectorAll('[data-dmm]').forEach(b => b.addEventListener('click', () => window.CollegaChat && CollegaChat.open(parseInt(b.dataset.dmm, 10), b.dataset.naam)));
    if (window.CollegaChat && a.staffId) CollegaChat.badges();
    const tcs = $('#teamCallSup'); if (tcs) tcs.addEventListener('click', () => window.TeamCall && TeamCall.groep());
    const ba = $('#buzzAll'); if (ba) ba.addEventListener('click', async () => {
      try { await API.call('/supplier/team/buzz', { all: true });
        toast(''+T('team.allbuzzed','Hele team opgeroepen')+'.'); }
      catch(e){ toast(e.message); }
    });
    document.querySelectorAll('[data-buzz]').forEach(b => b.addEventListener('click', async () => {
      try { const d = await API.call('/supplier/team/buzz', { staffId: Number(b.dataset.buzz) });
        toast(d.reached === false ? d.name+' '+T('team.buzzoff','heeft de app nu niet open.') : ''+d.name+' '+T('team.buzzed','wordt opgeroepen.')); }
      catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-aphire]').forEach(b => b.addEventListener('click', async () => {
      try {
        const d = await API.call('/supplier/apply/decide', { id: b.dataset.aphire, action: 'aannemen' });
        lastPin = { name: d.invite.naam, kassacode: d.invite.kassacode, bedrijf: d.bedrijf };
        toast(T('ap.hired2','Aangenomen. Kassacode: ') + d.invite.kassacode);
        await refresh(); openTab('team');
      } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-apno]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/apply/decide', { id: b.dataset.apno, action: 'afwijzen' }); await refresh(); openTab('team'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-apinvite]').forEach(b => b.addEventListener('click', async () => {
      try { const d = await API.call('/supplier/apply/decide', { id: b.dataset.apinvite, action: 'uitnodigen' });
        toast(''+T('ap.invited','Uitgenodigd. Maak samen een afspraak in de chat.'));
        await refresh(); openTab('team'); openApChat(b.dataset.apinvite, d.chat && d.chat.metWie); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-apchat]').forEach(b => b.addEventListener('click', () => openApChat(b.dataset.apchat, decodeURIComponent(b.dataset.apname||''))));
    const vacAdd = $('#vacAdd'); if (vacAdd) vacAdd.addEventListener('click', async () => {
      const func = $('#vacFunc').value.trim();
      if (!func) { toast(T('vac.needfunc','Geef de functie een naam.')); return; }
      try {
        await API.call('/supplier/vacature', {
          func, soort: $('#vacSoort').value, minLeeftijd: Number($('#vacLft').value),
          plaats: $('#vacPlaats').value.trim(), uren: $('#vacUren').value.trim(), omschrijving: $('#vacOms').value.trim(),
          werkvorm: $('#vacWerkvorm').value, salarisMin: Number($('#vacSalMin').value)||null,
          salarisMax: Number($('#vacSalMax').value)||null, valuta: 'EUR',
          vaardigheden: $('#vacSkills').value.split(',').map(x=>x.trim()).filter(Boolean),
          voordelen: $('#vacBenefits').value.split(',').map(x=>x.trim()).filter(Boolean)
        });
        toast(''+T('vac.geplaatst','Vacature geplaatst en zichtbaar in de RTFoundation.'));
        await refresh(); openTab('team');
      } catch(e){ toast(e.message); }
    });
    const vacGemeld = r => { if (r.gemeld) toast(r.gemeld + ' ' + T('vac.gemeld','sollicitant(en) kregen bericht.')); };
    document.querySelectorAll('[data-vactoggle]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/vacature/verwijder', { id: b.dataset.vactoggle, action: b.dataset.vacnow }).then(vacGemeld); await refresh(); openTab('team'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-vacdel]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm(T('vac.delvraag','Deze vacature weghalen? Wie nog niet is uitgenodigd, krijgt bericht dat de sollicitatie is afgerond.'))) return;
      try { await API.call('/supplier/vacature/verwijder', { id: b.dataset.vacdel }).then(vacGemeld); await refresh(); openTab('team'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-talentyes]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/talent/match', { id:b.dataset.talentyes, action:'interesse' }); toast('Wederzijdse interesse. De kandidaat beslist nu of de Deal Room opengaat.'); await refresh(); openTab('team'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-talentno]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/talent/match', { id:b.dataset.talentno, action:'niet' }); await refresh(); openTab('team'); } catch(e){ toast(e.message); }
    }));
    const addBtn = $('#ttAdd'); if (addBtn) addBtn.addEventListener('click', addStaff);
    const send = $('#ttSend'); if (send) send.addEventListener('click', sendTeam);
    const msg = $('#ttMsg'); if (msg) msg.addEventListener('keydown', e => { if (e.key==='Enter') sendTeam(); });
    const chat = $('#ttChat'); if (chat) chat.scrollTop = chat.scrollHeight;
  }

  // ---- opgeroepen worden: trilscherm ----
  function showBuzz(from){
    if (navigator.vibrate) navigator.vibrate([300,120,300,120,600]);
    let el = document.getElementById('buzzOverlay');
    if (!el){
      el = document.createElement('div');
      el.id = 'buzzOverlay';
      document.getElementById('shell').appendChild(el);
      el.addEventListener('click', () => el.classList.remove('on'));
    }
    el.innerHTML = '<div class="bz"><div class="bz-ic"></div><b>'+esc(from)+'</b><span>'+T('buzz.calls','roept u op')+'</span><i>'+T('buzz.close','Tik om te bevestigen')+'</i></div>';
    el.classList.add('on');
    setTimeout(() => el.classList.remove('on'), 8000);
  }

  // security-alarm: schermvullend, met locatie
  function showAlarm(d){
    if (navigator.vibrate) navigator.vibrate([500,150,500,150,800]);
/* het alarmvenster */
    let el = document.getElementById('alarmOverlay');
    if (!el){
      el = document.createElement('div');
      el.id = 'alarmOverlay';
      document.getElementById('shell').appendChild(el);
      el.addEventListener('click', () => el.classList.remove('on'));
    }
    const locTxt = d.loc ? (d.label ? d.label + ' · ' : '') + d.loc.lat.toFixed(4) + ', ' + d.loc.lng.toFixed(4) : T('alarm.noloc','locatie onbekend');
    el.innerHTML = '<div class="bz"><div class="bz-ic"></div><b>'+esc(d.from)+'</b><span>'+(d.note?esc(d.note):T('alarm.needs','heeft direct assistentie nodig'))+'</span>'+
      '<span class="s-w1gbnz">'+esc(locTxt)+'</span><i>'+T('buzz.close','Tik om te bevestigen')+'</i></div>';
    el.classList.add('on');
  }
  function esc(s){ return String(s).replace(/[&<>"]/g,s2=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[s2])); }
  function escAttr(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  async function addStaff(){
    const name = ($('#ttName').value||'').trim();
    const func = ($('#ttFunc') && $('#ttFunc').value || '').trim();
    const role = $('#ttRole').value;
    const knop = $('#ttAdd');
    if (knop) { if (knop.disabled) return; knop.disabled = true; }
    try {
      // zie leverancier-23.js: knop op slot tegen de dubbeltik, sleutel tegen de retry
      const d = await API.call('/supplier/staff/invite', { name, func, role, idem: RTGIdem('inv') });
      lastPin = { name: d.invite.naam || name || T('kt.staff','Medewerker'), kassacode: d.invite.kassacode, bedrijf: d.bedrijf };
      toast(T('team.invited','Uitnodiging gemaakt. Kassacode: ')+d.invite.kassacode);
      await refresh(); openTab('team');
    } catch(e){ if (knop) knop.disabled = false; toast(e.message); }
  }
  async function removeStaff(id){
    try { await API.call('/supplier/staff/remove', { staffId: id }); toast(T('team.removed','Verwijderd uit het team.')); await refresh(); openTab('team'); }
    catch(e){ toast(e.message); }
  }
  async function sendTeam(){
    const el = $('#ttMsg'); const text = (el.value||'').trim();
    if (!text) return;
    el.value = '';
    try { await API.call('/supplier/team/message', { text }); await refresh(); openTab('team'); }
    catch(e){ toast(e.message); }
  }

  /* ---- Borden: het gedeelde werkbord van de zaak (shared/borden.js) ----
     Dezelfde module draait ook in de PDA en de Business Pass, zodat het bord
     overal identiek werkt. */
  let bordenUI = null;
  function renderBorden(){
    const wrap = $('#bordenWrap');
    if (!wrap || !window.BordenUI) return;
    if (bordenUI) { bordenUI.refresh(); return; }
    bordenUI = BordenUI.mount(wrap, {
      laad: () => API.call('/supplier/borden'),
      doe: b => API.call('/supplier/bord', b),
      teamleden: () => (state && state.staff || []).map(m => ({ id: m.id, name: m.name })),
      kanBeheren: () => { const a = actor(); return !!(a.manager || a.role === 'manager' || !a.staffId); },
      T, toast
    });
  }

  /* ---- De Regie van de zaak ----
     Het scherm komt uit /shared/zaakcommand.js en hangt ook in de
     personeels-PDA. Hier geven we hem alleen zijn api en of deze persoon mag
     beheren; de grendel zelf zit op de server (managerOnly), dus dit is
     netheid en geen beveiliging. */
  let regieUI = null;
  function renderRegie(){
    const wrap = $('#regieWrap');
    if (!wrap || !window.RTGZaakCommand) return;
    if (regieUI) { regieUI.ververs(); return; }
    const a = actor();
    regieUI = RTGZaakCommand.toon(wrap, {
      api: (pad, body) => API.call('/supplier/command/' + pad, body),
      compact: false,
      mag: !!(a.manager || a.role === 'manager' || !a.staffId),
      meld: toast
    });
  }

  /* ---- Reviews & reputatie: reageren op elke gastreview, met AI-concept ---- */
  function renderReviews(){
    const el = $('#reviewsWrap'); if (!el) return;
    const rating = state && state.reviews && state.reviews.rating;
    const revs = (state && state.reviews && state.reviews.recent) || [];
    let h = '<div class="card"><div class="tt-h">'+T('rev2.score','Uw reputatie')+'</div>'+
      '<div class="s-h0fte">'+
      (rating ? rating.score+' <span class="s-7a7ief">/ 5 · '+rating.aantal+' '+T('rev2.stuks','review(s)')+'</span>' : T('rev2.geen','Nog geen reviews'))+'</div>'+
      '<div class="softline h-mt30">'+T('rev2.deck','Een snel, persoonlijk antwoord weegt zwaar: gasten lezen mee, en de schrijver krijgt uw reactie direct als melding.')+'</div></div>';
    h += revs.length ? revs.map(r =>
      '<div class="card">'+
      '<div class="tt-top s-1d906h"><b>'+''.repeat(r.score)+'<span style="opacity:0.25;">'+''.repeat(5-r.score)+'</span> · '+esc(r.codename||'gast')+'</b><time class="s-1feg4kw">'+timeAgo(r.at)+'</time></div>'+
      (r.tekst ? '<div class="s-g0rqkd">'+esc(r.tekst)+'</div>' : '')+
      (r.reactie
        ? '<div class="s-dw8nnx"><b class="s-12itpbj">'+T('rev2.uw','Uw reactie')+'</b> · '+timeAgo(r.reactie.at)+'<br>'+esc(r.reactie.tekst)+'</div>'
        : '<div class="tt-compose h-mt50"><input id="rv-'+r.id+'" placeholder="'+T('rev2.ph','Schrijf een persoonlijke reactie...')+'">'+
          '<button class="obtn ghost" data-rvai="'+r.id+'"></button><button data-rvsend="'+r.id+'">'+T('team.send','Stuur')+'</button></div>')+
      '</div>').join('')
      : '<div class="card softline">'+(rating ? T('rev2.weg','Er zijn geen beoordelingen meer te lezen; het cijfer telt nog mee.') : T('rev2.leeg','Nog geen reviews. Na elke afgeronde dienst kan de gast er een achterlaten.'))+'</div>';
    el.innerHTML = h;
    el.querySelectorAll('[data-rvai]').forEach(b => b.addEventListener('click', async () => {
      b.textContent = '…';
      try { const d = await API.call('/supplier/review/concept', { id: b.dataset.rvai }); const inp = $('#rv-'+b.dataset.rvai); if (inp) inp.value = d.concept; }
      catch(e){ toast(e.message); }
      b.textContent = '';
    }));
    el.querySelectorAll('[data-rvsend]').forEach(b => b.addEventListener('click', async () => {
      const inp = $('#rv-'+b.dataset.rvsend);
      if (!inp || !inp.value.trim()) return;
      try { await API.call('/supplier/review/reageer', { id: b.dataset.rvsend, tekst: inp.value.trim() }); toast(''+T('rev2.ok','Reactie geplaatst; de gast krijgt een melding.')); await refresh(); }
      catch(e){ toast(e.message); }
    }));
  }

  /* ---- Voorraad: de lichte inventaris, iedereen telt mee ---- */
  // het keukenbrein: voorraad met waarde, recepten met marge, telling,
  // verspilling, levering en het inkoopadvies (server: kern/keuken.js)
  async function renderVoorraad(){
    const el = $('#voorraadWrap'); if (!el) return;
    let d; try { d = await API.call('/supplier/keuken'); } catch(e){ return; }
    let ma = null; try { ma = await API.call('/supplier/keuken/menu-analyse'); } catch(e){}
    const vs = d.artikelen || [];
    const mgr = (() => { const a = actor(); return !!(a.manager || a.role === 'manager' || !a.staffId); })();
    const geld = x => '€ ' + (Number(x)||0).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    let h = '<div class="card"><div class="st-row"><span>'+T('vr.waarde','Voorraadwaarde')+'</span><b>'+geld(d.totaalWaarde)+'</b></div>'+
      '<div class="st-row"><span>'+T('vr.onder','Onder minimum')+'</span><b'+(d.onderMinimum?' style="color:#FF8589;"':'')+'>'+d.onderMinimum+'</b></div></div>';
    // het inkoopadvies: aanvullen tot twee keer het minimum
    if ((d.advies||[]).length) h += '<div class="card s-1rt3q5q"><div class="tt-h">'+T('vr.advies','Inkoopadvies')+'</div>'+
      d.advies.map(a => '<div class="st-row"><span>'+esc(a.naam)+' <span class="sub">'+a.aantal+' '+esc(a.eenheid)+', min '+a.min+'</span></span><b>+ '+a.advies+' '+esc(a.eenheid)+(a.kosten?' <span class="sub">'+geld(a.kosten)+'</span>':'')+'</b></div>').join('')+
      (mgr?'<button class="bigbtn h-mt50" id="vrBestel">'+T('vr.bestel','Bestel dit advies bij de groothandel')+'</button>':'')+
      '<div class="softline h-mt30">'+T('vr.advies.s','Geleverd = automatisch bijgeboekt, met de inkoopprijs als nieuwe kostprijs.')+'</div></div>';
    // de artikelen zelf, met kostprijs en de vloerhandelingen
    h += '<div class="card">'+(vs.length ? vs.map(v =>
      '<div class="st-row" style="align-items:center;"><span'+(v.min>0&&v.aantal<=v.min?' style="color:#FF8589;"':'')+'>'+esc(v.naam)+
        '<span class="sub">min '+v.min+(v.kostprijs?' · '+geld(v.kostprijs)+'/'+esc(v.eenheid):'')+(v.waarde?' · '+T('vr.wrd','waarde')+' '+geld(v.waarde):'')+'</span></span>'+
      '<span class="s-1gerota">'+
        '<b class="s-ur4o3h">'+v.aantal+' '+esc(v.eenheid)+'</b>'+
        '<button class="obtn ghost" data-vtel="'+v.id+'" title="'+T('vr.tel','Telling')+'"></button>'+
        '<button class="obtn ghost" data-vderf="'+v.id+'" title="'+T('vr.derf','Verspilling')+'"></button>'+
        (mgr?'<button class="obtn ghost" data-vlev="'+v.id+'" title="'+T('vr.lev','Levering')+'"></button><button class="obtn warn" data-vweg="'+v.id+'"></button>':'')+'</span></div>').join('')
      : '<div class="softline">'+T('vr.leeg','Nog geen voorraaditems. Het management zet hieronder de lijst op.')+'</div>')+'</div>';
    // recepten en marge per gerecht: dit maakt de afboeking automatisch
    const rec = (d.recepten||[]);
/* de recepten en hun marges */
    if (rec.length) h += '<div class="card"><div class="tt-h">'+T('vr.recepten','Recepten en marge')+'</div>'+
      rec.map(r => '<div class="s-knqe4u">'+
        '<div class="st-row"><span><b>'+esc(r.naam)+'</b> <span class="sub">'+geld(r.prijs)+(r.regels.length?' · '+T('vr.kost','kost')+' '+geld(r.kostprijs)+' · '+T('vr.marge','marge')+' '+geld(r.marge)+(r.margePct!=null?' ('+r.margePct+'%)':''):'')+'</span></span>'+
        (mgr?'<button class="obtn ghost" data-vrec="'+r.id+'">'+(r.regels.length?T('vr.rbew','Recept'):T('vr.rzet','+ Recept'))+'</button>':'')+'</div>'+
        (r.regels.length?'<div class="sub">'+r.regels.map(x=>x.hoeveelheid+' '+esc(x.eenheid)+' '+esc(x.naam)).join(' · ')+'</div>':'')+
        '</div>').join('')+
      '<div class="softline h-mt30">'+T('vr.rec.s','Elke kassabon en betaalde bestelling boekt de ingredienten automatisch af via het recept.')+'</div></div>';
    // menu-engineering: volume maal marge, in de klassieke kwadranten
    if (ma && (ma.rijen||[]).some(r => r.verkocht > 0 || r.heeftRecept)){
      const KLASSE = { ster: ['', '#D8B940'], werkpaard: ['', '#69B98B'], puzzel: ['', '#7FA6D9'], hond: ['', '#FF8589'], onbekend: ['·', 'var(--soft)'] };
      h += '<div class="card"><div class="tt-h">'+T('vr.me','Menu-engineering')+' <span class="sub">('+ma.dagen+' '+T('vr.dagen','dagen')+')</span></div>'+
        ma.rijen.map(r => '<div class="s-stqank">'+
          '<div class="st-row"><span><b style="color:'+KLASSE[r.klasse][1]+';">'+KLASSE[r.klasse][0]+' '+esc(r.klasse)+'</b> '+esc(r.naam)+'</span>'+
          '<span class="sub">'+r.verkocht+'× · '+T('vr.marge','marge')+' '+geld(r.marge)+' · '+T('vr.winst','winst')+' '+geld(r.brutowinst)+'</span></div>'+
          '<div class="sub">'+esc(r.advies)+'</div></div>').join('')+
        (mgr?'<button class="bigbtn h-mt50" id="vrPlan">'+T('vr.plan','Vraag het actieplan')+'</button><div id="vrPlanUit"></div>':'')+'</div>';
    }
    // het logboek: elke beweging herleidbaar
    if ((d.logboek||[]).length) h += '<div class="card"><div class="tt-h">'+T('vr.log','Laatste bewegingen')+'</div>'+
      d.logboek.slice(0,8).map(l => '<div class="st-row"><span>'+esc(l.artikel)+' <span class="sub">'+esc(l.soort)+' · '+esc(l.oms||'')+' · '+esc(l.wie||'')+'</span></span><b'+(l.delta<0?' style="color:#FF8589;"':' style="color:#69B98B;"')+'>'+(l.delta>0?'+':'')+l.delta+'</b></div>').join('')+'</div>';
    if (mgr) h += '<div class="card"><div class="tt-h">'+T('vr.nieuw','Nieuw item')+'</div>'+
      '<div class="row-gap h-mt50"><input class="st-in h-flex2" id="vrNaam" placeholder="'+T('vr.naam','Naam, bijv. Cava brut')+'">'+
      '<input class="st-in h-flex1" id="vrAantal" type="number" min="0" placeholder="'+T('vr.aantal','aantal')+'">'+
      '<input class="st-in h-flex1" id="vrMin" type="number" min="0" placeholder="'+T('vr.mindr','min.')+'">'+
      '<input class="st-in h-flex1" id="vrEenheid" placeholder="'+T('vr.eenheid','eenheid (fles, kg...)')+'">'+
      '<input class="st-in h-flex1" id="vrKost" type="number" min="0" step="0.01" placeholder="'+T('vr.kostph','€/eenheid')+'"></div>'+
      '<button class="bigbtn h-mt50" id="vrAdd">'+T('vr.voeg','Zet op de lijst')+'</button></div>';
    el.innerHTML = h;
    const doe = async (pad, body) => { try { await API.call(pad, body); renderVoorraad(); } catch(e){ toast(e.message); } };
    // een knop: het advies wordt een echte groothandelsbestelling
    const vb = el.querySelector('#vrBestel'); if (vb) vb.addEventListener('click', async () => {
      try {
        const markt = await API.call('/supplier/inkoop/markt', {});
        const ghs = markt.groothandels || [];
        if (!ghs.length){ toast(T('vr.geengh','Er is nog geen groothandel actief op het platform.')); return; }
        let code = ghs[0].code;
        if (ghs.length > 1){
          const keuze = prompt(T('vr.welkegh','Welke groothandel? ') + ghs.map(g=>g.code+' ('+g.naam+')').join(', '), code);
          if (!keuze) return;
          code = keuze.trim().toUpperCase();
        }
        vb.dataset.idem = vb.dataset.idem || RTGId('advies');
        const r = await API.call('/supplier/keuken/bestel-advies', { groothandelCode: code, idem: vb.dataset.idem });
        toast(''+T('vr.besteld','Bestelling ')+r.order.ref+' '+T('vr.besteld2','geplaatst.')+(r.nietGevonden.length?' '+T('vr.nietgev','Niet in het assortiment: ')+r.nietGevonden.join(', '):''));
        renderVoorraad();
      } catch(e){ toast(e.message); }
    });
    // het actieplan van de chef-adviseur: kwadranten plus derving, in euro's
    const vp = el.querySelector('#vrPlan'); if (vp) vp.addEventListener('click', async () => {
      const uit = el.querySelector('#vrPlanUit');
      uit.innerHTML = '<div class="softline h-mt40">'+T('vr.plan.laden','De adviseur rekent...')+'</div>';
      try {
        const p = await API.call('/supplier/keuken/menu-advies', {});
        uit.innerHTML = '<div class="sub h-mt50">'+esc(p.samenvatting)+'</div>'+
          (p.acties||[]).map(x => '<div class="s-wreczo">'+
            (x.impact?'<b class="s-12itpbj">'+geld(x.impact)+'</b> · ':'')+esc(x.tekst)+'</div>').join('');
      } catch(e){ uit.innerHTML = ''; toast(e.message); }
    });
    el.querySelectorAll('[data-vtel]').forEach(b => b.addEventListener('click', () => {
      const g = prompt(T('vr.telvraag','Wat is de getelde stand?')); if (g == null || g === '') return;
      doe('/supplier/keuken/telling', { artikelId: b.dataset.vtel, geteld: Number(String(g).replace(',', '.')) });
    }));
    el.querySelectorAll('[data-vderf]').forEach(b => b.addEventListener('click', () => {
      const hv = prompt(T('vr.derfvraag','Hoeveel is er weg (breuk, derving)?')); if (hv == null || hv === '') return;
      const reden = prompt(T('vr.derfreden','Reden?')) || '';
      doe('/supplier/keuken/verspilling', { artikelId: b.dataset.vderf, hoeveelheid: Number(String(hv).replace(',', '.')), reden });
    }));
    el.querySelectorAll('[data-vlev]').forEach(b => b.addEventListener('click', () => {
      const hv = prompt(T('vr.levvraag','Hoeveel is er geleverd?')); if (hv == null || hv === '') return;
      const k = prompt(T('vr.levkost','Inkoopprijs per eenheid in euro (leeg = ongewijzigd)?'));
      doe('/supplier/keuken/levering', { artikelId: b.dataset.vlev, hoeveelheid: Number(String(hv).replace(',', '.')), kostprijs: k ? Number(String(k).replace(',', '.')) : undefined });
    }));
    el.querySelectorAll('[data-vweg]').forEach(b => b.addEventListener('click', () => doe('/supplier/voorraad/zet', { id: b.dataset.vweg, weg: true })));
    el.querySelectorAll('[data-vrec]').forEach(b => b.addEventListener('click', () => {
      const r = rec.find(x => x.id === b.dataset.vrec); if (!r) return;
      // compact recept-bewerken: "hoeveelheid x artikelnaam" per regel
      const huidig = r.regels.map(x => x.hoeveelheid + ' x ' + x.naam).join('\n');
      const inp = prompt(T('vr.recvraag','Recept voor ') + r.naam + T('vr.recuitleg',': per regel "hoeveelheid x artikelnaam", bijv. "0.2 x Lamsrack".'), huidig);
      if (inp == null) return;
      const regels = inp.split('\n').map(x => {
        const m = /^\s*([\d.,]+)\s*[xX]\s*(.+)$/.exec(x); if (!m) return null;
        const a = vs.find(v => v.naam.toLowerCase() === m[2].trim().toLowerCase());
        return a ? { artikelId: a.id, hoeveelheid: Number(m[1].replace(',', '.')) } : null;
      }).filter(Boolean);
      doe('/supplier/keuken/recept', { menuItemId: r.id, regels });
    }));
    const va = $('#vrAdd'); if (va) va.addEventListener('click', async () => {
      const naam = $('#vrNaam').value.trim(); if (!naam) return;
      try {
        await API.call('/supplier/voorraad/zet', { naam, aantal: Number($('#vrAantal').value)||0, min: Number($('#vrMin').value)||0, eenheid: $('#vrEenheid').value.trim(), kostprijs: Number(String($('#vrKost').value).replace(',', '.'))||0 });
        renderVoorraad();
      } catch(e){ toast(e.message); }
    });
  }

  // ---- meldingen ----
  function renderBell(){
    const unread = notifs.filter(n=>!n.read).length;
    const b = $('#bellBadge'); b.hidden = unread <= 0; b.textContent = unread>9?'9+':unread;
/* de meldingenlijst van de zaak */
    $('#notifList').innerHTML = notifs.length ? notifs.map(n =>
      '<'+(notifPad(n)?'a href="'+notifPad(n)+'"':'div')+' class="notif-item'+(n.read?'':' unread')+'"><div class="ic">'+(window.RTGGlyf&&RTGGlyf.heeft(n.icon)?RTGGlyf.svgHTML(n.icon,{klasse:'gl-inline'}):(n.icon||'•'))+'</div><div class="tx"><b>'+n.title+'</b><span>'+n.body+'</span><time>'+timeAgo(n.at)+'</time></div></'+(notifPad(n)?'a':'div')+'>'
    ).join('') : '<div class="empty">'+T('sup.nonotif','Nog geen meldingen. Nieuwe bestellingen en betalingen ziet u hier live.')+'</div>';
    $('#notifList').querySelectorAll('a.notif-item').forEach(a => a.addEventListener('click', e => {
      const tab = (/^\/apps\/leverancier\.html#tab=([a-z]+)$/.exec(a.getAttribute('href')) || [])[1];
      if (!tab) return;
      e.preventDefault(); naarTab(tab); $('#notifClose').click();
    }));
  }
  /* Waar een melding heen leidt (server/lib/meldingsdoel.js), en alleen een scherm van dit huis. */
  function notifPad(n){ return typeof n.link === 'string' && /^\/apps\/[a-z0-9-]+\.html(?:#[A-Za-z0-9=-]*)?$/.test(n.link) ? n.link : null; }
  /* RTG Eten: gedeelde toestand en de rolgerichte orderkaart. */
  let etenWerk = null, etenBezig = false, etenRol = 'keuken', etenZoek = '', etenFilters = [], etenZoekTimer = null;
  try { etenRol = localStorage.getItem('rtg_eten_rol') || etenRol; } catch(e){}

  function etenLabel(s){ return ({ keuken:'Keuken', expeditie:'Expeditie', frontoffice:'Frontoffice', management:'Management',
    geaccepteerd:'Accepteren', 'in-bereiding':'Start bereiding', klaar:'Markeer klaar', overgedragen:'Overdragen',
    onderweg:'Onderweg', geleverd:'Geleverd' })[s] || s; }
  function etenBedrag(c){ return '€ ' + ((Number(c)||0)/100).toFixed(2).replace('.', ','); }
  function etenOpties(p){ return (p.opties || []).map(o => o.naam || o.id).filter(Boolean).join(' · '); }

  function etenOrderHtml(o){
    const vertraagd = o.eta && o.eta.minuten > 45;
    const producten = (o.producten || []).map(p => '<div class="eten-product"><span><b>'+esc(p.aantal+' × '+p.naam)+'</b>'+
      (etenOpties(p)?'<small>'+esc(etenOpties(p))+'</small>':'')+
      (etenRol==='keuken' && p.station?'<small>Station '+esc(p.station)+(p.notitie?' · '+esc(p.notitie):'')+'</small>':'')+
      '</span><span>'+etenBedrag(p.centen*p.aantal)+'</span></div>').join('');
    const allergenen = [...new Set((o.producten || []).flatMap(p => p.allergenen || []))];
    const roltekst = etenRol==='expeditie' ? 'Verpakking, code en overdracht tegelijk controleren.'
      : etenRol==='frontoffice' ? (o.kanaal==='afhaal' ? 'Afhaalcode en gastvraag staan voorop.' : 'Klantvragen en uitzonderingen blijven zichtbaar.')
        : etenRol==='management' ? 'Prijs, betaling, SLA en audit zijn één orderbeeld.' : 'Gerechten, modifiers, timing en station.';
    return '<article class="eten-order'+(vertraagd?' vertraagd':'')+'"><div class="eten-orderkop"><div><h4>'+esc(o.klant && o.klant.codenaam || 'Gast')+'</h4><p>'+esc(o.rekeningId || o.ref || o.id)+' · '+esc(o.kanaal)+'</p></div><span class="eten-fase">'+esc(o.status.label)+'</span></div>'+producten+
      (o.allergieControle || allergenen.length ? '<div class="eten-alert"><b>Allergiecontrole</b>'+(allergenen.length?' · '+esc(allergenen.join(', ')):' · persoonlijke controle vereist')+'</div>' : '')+
      '<div class="eten-meta"><span>ETA '+(o.eta?esc(o.eta.minuten)+' min':'niet bekend')+'</span>'+(o.code?'<span>Code '+esc(o.code)+'</span>':'')+'<span>'+esc(o.statussen.betaling)+'</span></div><p class="eten-perfect"><b>Perfect Arrival</b> · '+esc(o.perfectArrival && o.perfectArrival.advies || roltekst)+'</p><div class="eten-actie"><strong>'+etenBedrag(o.prijs && o.prijs.totaal)+'</strong>'+(o.volgende?'<button class="obtn primary" data-eten-status="'+esc(o.volgende)+'" data-eten-rekening="'+esc(o.rekeningId)+'">'+esc(etenLabel(o.volgende))+'</button>':'<span class="soft-xs">'+esc(roltekst)+'</span>')+'</div>'+etenLusHtml(o)+'</article>';
  }
  /* Opbouw en bediening van het werkblad; de kaart zelf staat in 84a. */
  function renderEtenWerkblad(){
    const el = $('#etenWerkblad'); if (!el) return;
    if (!etenWerk){ el.innerHTML = '<section class="eten-werk"><div class="eten-kop"><div><h3>RTG Eten · operationeel werkblad</h3><p>Dezelfde order als bij de klant, toegespitst op je rol.</p></div><span class="eten-live">Live</span></div><div class="eten-leeg">Werkblad wordt geladen…</div></section>'; return; }
    const d = etenWerk, cap = d.capaciteit || {}, sm = d.samenvatting || {};
    const rollen = (d.rollen || []).map(r => '<button data-eten-rol="'+r+'" class="'+(r===etenRol?'aan':'')+'">'+etenLabel(r)+'</button>').join('');
    const filters = [['nieuw','Nieuw'],['vertraagd','Vertraagd'],['klaar','Klaar'],['afhaal','Afhaal'],['bezorging','Bezorging'],['allergie','Allergie'],['probleem','Probleem']].map(f => '<button data-eten-filter="'+f[0]+'" class="'+(etenFilters.includes(f[0])?'aan':'')+'">'+f[1]+'</button>').join('');
    const pauzes = (state.menu || []).slice(0,60).map(m => '<label><input type="checkbox" data-eten-pauze="'+esc(m.id)+'" '+((cap.gepauzeerdeItems||[]).includes(String(m.id))?'checked':'')+'>'+esc(m.name || m.naam)+'</label>').join('');
    const codes = (d.kortingscodes || []).map(k => '<span>'+esc(k.code)+' · '+(k.procent?k.procent+'%':etenBedrag(k.centen))+' <button class="obtn warn" data-eten-codeweg="'+esc(k.code)+'">×</button></span>').join('');
    const beheer = etenRol === 'management' ? '<div class="eten-cap"><label><input type="checkbox" id="etenOpen" '+(cap.open?'checked':'')+'> Bestellen open</label><label><input type="checkbox" id="etenAuto" '+(cap.auto?'checked':'')+'> Automatische sturing</label><label>Minimale extra minuten<input id="etenExtra" type="number" min="0" max="120" value="'+Number(cap.ingesteldeExtraMinuten||0)+'"></label><label>Druk vanaf<input id="etenLimiet" type="number" min="10" max="180" value="'+Number(cap.limietMinuten||35)+'"></label><label>Koks op de lijn<input id="etenKokken" type="number" min="1" max="60" value="'+Number(cap.kokken||1)+'"></label><label><input type="checkbox" id="etenAfhaal" '+(cap.afhalenPromoten?'checked':'')+'> Afhalen voorop</label><div class="eten-breed"><span class="soft-xs">Gerechten tijdelijk pauzeren</span><div class="eten-pauzes">'+(pauzes||'<span>Geen kaartitems</span>')+'</div></div><p class="eten-capadvies">'+esc(cap.advies||'')+' · wachttijd '+Number(cap.wachttijd||0)+' min</p><button class="obtn primary eten-breed" id="etenCapBewaar">Capaciteit publiceren</button><div class="eten-breed"><span class="soft-xs">Kortingscodes</span><div class="eten-zoeken"><input id="etenCode" maxlength="30" placeholder="Code"><input id="etenProcent" type="number" min="1" max="100" placeholder="%"><button class="obtn" id="etenCodeBewaar">Bewaar</button></div><div class="eten-samenvatting">'+codes+'</div></div></div>' : '<div class="eten-cap"><p class="eten-capadvies">Capaciteit: <b>'+esc(cap.stand||'rustig')+'</b> · '+esc(cap.advies||'')+'</p></div>';
    el.innerHTML = '<section class="eten-werk"><div class="eten-kop"><div><h3>RTG Eten · operationeel werkblad</h3><p>Nieuw → geaccepteerd → in bereiding → klaar → overgedragen. Geld, bewijs en audit lopen eronder mee.</p></div><span class="eten-live">Live</span></div><div class="eten-rollen">'+rollen+'</div><div class="eten-zoeken"><input id="etenZoek" value="'+esc(etenZoek)+'" placeholder="Zoek bestelling, nummer, klant, gerecht, code of bezorger"><button class="obtn" id="etenZoekGo">Zoek</button></div><div class="eten-filters">'+filters+'</div><div class="eten-samenvatting"><span><b>'+Number(sm.zichtbaar||0)+'</b> zichtbaar</span><span><b>'+Number(sm.nieuw||0)+'</b> nieuw</span><span><b>'+Number(sm.keuken||0)+'</b> keuken</span><span><b>'+Number(sm.klaar||0)+'</b> klaar</span><span><b>'+Number(sm.problemen||0)+'</b> aandacht</span></div>'+beheer+'<div class="eten-orders">'+((d.orders||[]).map(etenOrderHtml).join('')||'<div class="eten-leeg">Geen orders binnen deze rol en filters.</div>')+'</div></section>';
    bindEtenWerkblad(el);
  }

/* HET ETEN-WERKBLAD AAN ZIJN KNOPPEN, en de rest van het werkblad zelf.

   Tweede helft van ./leverancier-84.js: daar staat wat het werkblad TOONT,
   hier wat er gebeurt als iemand erop drukt -- de rollen, de filters, het
   zoekveld en het laden. De knip loopt waar het onderwerp wisselt en
   verplaatst niets: dit bestand begint gewoon midden in de app-functie,
   want de delen van een bundel worden achter elkaar geplakt
   (scripts/bundel.js). */
  function bindEtenWerkblad(el){
    bindEtenLus(el);
    el.querySelectorAll('[data-eten-rol]').forEach(b => b.addEventListener('click', () => { etenRol=b.dataset.etenRol; try{localStorage.setItem('rtg_eten_rol',etenRol);}catch(e){} laadEtenWerkblad(true); }));
    el.querySelectorAll('[data-eten-filter]').forEach(b => b.addEventListener('click', () => { const f=b.dataset.etenFilter; etenFilters=etenFilters.includes(f)?etenFilters.filter(x=>x!==f):etenFilters.concat(f); laadEtenWerkblad(true); }));
    const zoek = () => { etenZoek=$('#etenZoek').value.trim(); laadEtenWerkblad(true); };
    $('#etenZoekGo').addEventListener('click', zoek); $('#etenZoek').addEventListener('keydown', e => { if(e.key==='Enter') zoek(); });
    $('#etenZoek').addEventListener('input', e => { clearTimeout(etenZoekTimer); const v=e.target.value; etenZoekTimer=setTimeout(()=>{etenZoek=v.trim(); laadEtenWerkblad(true);},350); });
    el.querySelectorAll('[data-eten-status]').forEach(b => b.addEventListener('click', async () => { b.disabled=true; try{await API.call('/supplier/eten/status',{rekeningId:b.dataset.etenRekening,status:b.dataset.etenStatus}); await laadEtenWerkblad(true); toast('Order bijgewerkt.');}catch(e){toast(e.message);b.disabled=false;} }));
    const capBtn=$('#etenCapBewaar'); if(capBtn) capBtn.addEventListener('click', async () => { try{await API.call('/supplier/eten/capaciteit',{wijzig:true,open:$('#etenOpen').checked,auto:$('#etenAuto').checked,extraMinuten:Number($('#etenExtra').value),limietMinuten:Number($('#etenLimiet').value),kokken:Number($('#etenKokken').value),afhalenPromoten:$('#etenAfhaal').checked,gepauzeerdeItems:[...el.querySelectorAll('[data-eten-pauze]:checked')].map(x=>x.dataset.etenPauze)});await laadEtenWerkblad(true);toast('Capaciteit staat live.');}catch(e){toast(e.message);} });
    const codeBtn=$('#etenCodeBewaar'); if(codeBtn) codeBtn.addEventListener('click',async()=>{try{await API.call('/supplier/eten/instellingen',{actie:'bewaar-korting',code:$('#etenCode').value,procent:Number($('#etenProcent').value)});await laadEtenWerkblad(true);toast('Kortingscode bijgewerkt.');}catch(e){toast(e.message);} });
    el.querySelectorAll('[data-eten-codeweg]').forEach(b=>b.addEventListener('click',async()=>{try{await API.call('/supplier/eten/instellingen',{actie:'verwijder-korting',code:b.dataset.etenCodeweg});await laadEtenWerkblad(true);}catch(e){toast(e.message);} }));
  }

  async function laadEtenWerkblad(force){
    if (etenBezig || !state || !state.supplier || !((state.supplier.caps||[]).includes('menu'))) return;
    if (!force && etenWerk && Date.now()-Number(etenWerk._geladenAt||0)<10000){ renderEtenWerkblad(); return; }
    etenBezig=true; if(!etenWerk) renderEtenWerkblad();
    try { const d=await API.call('/supplier/eten/werkblad',{rol:etenRol,zoek:etenZoek,filters:etenFilters}); etenRol=d.rol; d._geladenAt=Date.now(); etenWerk=d; renderEtenWerkblad(); }
    catch(e){ const el=$('#etenWerkblad'); if(el) el.innerHTML='<section class="eten-werk"><div class="eten-leeg">'+esc(e.message)+'</div></section>'; }
    finally { etenBezig=false; }
  }
/* Live synchronisatie, meldingen en het opstarten van het partnerwerkblad. */
  /* De eerste POST-vulling en de live stroom kunnen in willekeurige volgorde
     aankomen. Samenvoegen op id houdt de recente lijst compleet, voorkomt een
     dubbele eerste melding en laat een lokaal gelezen melding niet weer
     ongelezen worden door een iets ouder SSE-antwoord. */
  function neemNotifs(lijst){
    const samen = new Map();
    (Array.isArray(lijst) ? lijst : []).forEach(n => { if (n && n.id) samen.set(n.id, n); });
    notifs.forEach(n => { if (n && n.id) samen.set(n.id, n); });
    notifs = [...samen.values()].sort((a,b) => String(b.at||'').localeCompare(String(a.at||''))).slice(0,40);
    renderBell();
  }
  async function loadNotifs(){
    try {
      const d = await API.call('/supplier/notifications', {});
      neemNotifs(d && d.notifications);
    } catch(e){}
  }
  $('#bell').addEventListener('click', () => { $('#notifPanel').classList.add('open'); $('#notifScrim').classList.add('open'); if (notifs.some(n=>!n.read)){ notifs.forEach(n=>n.read=true); API.call('/supplier/notifications/read').catch(()=>{}); renderBell(); } });
  $('#notifClose').addEventListener('click', () => { $('#notifPanel').classList.remove('open'); $('#notifScrim').classList.remove('open'); });
  $('#notifScrim').addEventListener('click', () => { $('#notifPanel').classList.remove('open'); $('#notifScrim').classList.remove('open'); });

  // ---- live stream ----
  function startStream(){
    if (!window.EventSource) return;
    // de interne call en het directe bericht draaien op dezelfde stroom
    if (window.TeamCall) TeamCall.init({ API, mij: () => { const a = actor(); return a.staffId ? { staffId: a.staffId, name: a.name } : null; }, T, toast });
    if (window.CollegaChat) CollegaChat.init({ API, mij: () => ({ staffId: actor().staffId, name: actor().name }), T, toast });
    try { source = RTGStroom.open('/api/supplier/stream', { stroom: 'zaak', token: API.token }); } catch(e){ return; }
    source.addEventListener('hello', e => { const d=JSON.parse(e.data); neemNotifs(d.unread); });
    source.addEventListener('buzz', e => { const d=JSON.parse(e.data); showBuzz(d.from); });
    source.addEventListener('alarm', e => { const d=JSON.parse(e.data); showAlarm(d); });
    source.addEventListener('rtc', e => { if (window.TeamCall) TeamCall.event(e); });
    source.addEventListener('dm', e => { if (window.CollegaChat) CollegaChat.event(e); });
    source.addEventListener('sync', e => { refresh(true); if (has('retail') && retailData) laadRetail(); if (has('retail') && wvRetail) laadWinkelvloer(); if (has('care') && zbLev) laadZorgbalieLev(); if (has('charter') && charters !== null) laadCharters(); if (paspoortData) laadPaspoort(); if (has('boerderij') && boer) laadBoerderij(); if (has('creator') && cr) laadCreator(); if (sw) laadSamenwerking(); if (fact) laadFacturen(); laadAgendaSup(); });
    // de keuken praat met de bediening: bon compleet op de pas -> belletje op
    // elk open scherm van de zaak (bedieningspost, kassa, kantoor)
    source.addEventListener('pas', e => {
      try {
        const d = JSON.parse(e.data || '{}');
        toast('' + T('pas.klaar', 'Op de pas: bon ') + d.pickup + (d.table ? ' (' + d.table + ')' : ''));
      } catch(err){}
    });
    source.addEventListener('notify', e => {
      const n = JSON.parse(e.data); neemNotifs([n]);
      if ('Notification' in window && Notification.permission==='granted'){ try{ new Notification(n.title,{body:n.body,icon:'icon.svg',tag:n.id}); }catch(_){} }
      toast(n.title + ', ' + n.body);
      refresh(true);
    });
  }

  window.addEventListener('rtglang', () => {
    if (!S) return;
    const active = (document.querySelector('.tabbar button.active') || {}).dataset ? document.querySelector('.tabbar button.active').dataset.tab : 'home';
    buildTabs(); renderAll(); openTab(active || 'home');
  });

  $('#actorChip').addEventListener('click', switchUser);
  $('#aiSend').addEventListener('click', sendAI);
  $('#aiInput').addEventListener('keydown', e => { if (e.key === 'Enter') sendAI(); });
  renderAIThread();
  renderGate();
  // WerkOS: de echte stand eerst, daarna het werkregister, dock en Cmd+K.
  if (window.WerkOS) WerkOS.koppel({
    thuisTab: 'home', dock: ['orders', 'kassa', 'menu', 'ai', 'team'],
    // Het Meer-grid vult het register aan met de overige bestaande functies.
    verberg: ['meer'], extra: { houder: '#meerWrap', knop: '.meer-btn' }
  });
  /* WAT UW ZAAK KAN (kern/geschikt.js). Een uitspraak van de ondernemer, geen
     keuring door RTG - net als de allergenen bij een gerecht. Wat hier niet
     staat, wordt nergens als toegezegd gelezen: een lid met die eis krijgt de
     zaak dan niet voorgesteld. De woordenlijst komt met de state mee, dus er is
     hier geen tweede kopie. Staat aan het eind van de IIFE en niet bij
     renderBeheer, want dat deel zit al tegen de bestandsgrens aan. */
  function kaartGeschikt(){
    const s = (state && state.supplier) || {};
    const lijst = s.geschiktLijst || [], aan = s.geschikt || [];
    if (!lijst.length) return '';
    return '<div class="card"><div class="tt-h">'+T('gs.h','Wat uw zaak kan')+'</div>'+
      '<div class="gs-sub">'+
      T('gs.sub','Uw eigen opgave; RTG controleert dit niet. Wat u niet aankruist, geldt nergens als toegezegd: leden met die eis krijgen uw zaak dan niet voorgesteld.')+'</div>'+
      lijst.map(e => '<label class="gs-rij">'+
        '<input type="checkbox" data-geschikt="'+e.id+'"'+(aan.indexOf(e.id) >= 0 ? ' checked' : '')+' class="gs-vink">'+
        '<span><b class="gs-naam">'+esc(e.label)+'</b>'+
        '<span class="gs-uitleg">'+esc(e.uitleg||'')+'</span></span></label>').join('')+
      '<div class="tt-add"><button id="gsZet">'+T('gs.zet','Opslaan')+'</button></div></div>';
  }
  function koppelGeschikt(el, klaar){
    const b = el.querySelector('#gsZet'); if (!b) return;
    b.addEventListener('click', async () => {
      const geschikt = Array.prototype.slice.call(el.querySelectorAll('[data-geschikt]'))
        .filter(c => c.checked).map(c => c.dataset.geschikt);
      try { await API.call('/supplier/settings', { geschikt }); toast(T('bh.saved','Opgeslagen, leden zien het direct.')); if (klaar) klaar(); }
      catch(e){ toast(e.message); }
    });
  }
  /* RTG ETEN: DE WEG TERUG op de orderkaart. De heenweg (aannemen tot geleverd)
     staat in ./leverancier-84.js; hier staat wat er kan als een bestelling niet
     gewoon doorloopt. Welke knop er mag staan, zegt de server mee in de order;
     hij beslist bij de tik opnieuw. */
  function etenLusHtml(o){
    if (o.bron !== 'horecarekening') return '';
    const id = esc(o.rekeningId), a = o.acties || {}, uit = [];
    const knop = (doe, tekst, soort) => '<button class="obtn'+(soort?' '+soort:'')+'" data-eten-lus="'+doe+'" data-eten-rekening="'+id+'">'+esc(tekst)+'</button>';
    if (o.zakelijk) uit.push('<p class="eten-perfect"><b>'+esc(T('eten.zakelijk','Op factuur naar'))+' '+esc(o.zakelijk.bedrijf)+'</b> · '+esc(o.zakelijk.factuur || T('eten.zakelijk.nog','de factuur gaat vanzelf bij het afronden; niets afrekenen'))+'</p>');
    if (o.gestopt){
      const g = o.gestopt;
      uit.push('<p class="eten-perfect"><b>'+esc(T('eten.gestopt','Niet doorgegaan'))+'</b> · '+esc(g.reden || '')+(g.terugCenten?' · '+etenBedrag(g.terugCenten)+' '+esc(T('eten.terug','terugbetaald')):'')+'</p>');
      if (g.geldNogBezig) uit.push('<div class="eten-alert">'+esc(T('eten.geldnog','Het geld is nog niet terug bij de gast.'))+'</div>'+knop('weiger', T('eten.afmaken','Teruggave afmaken'), 'primary'));
      return uit.join('');
    }
    if (o.wachtOpZaak) uit.push('<div class="eten-alert">'+esc(T('eten.wacht','De gast heeft betaald en wacht op uw antwoord.'))+'</div>');
    if (a.weigeren) uit.push(knop('weiger', T('eten.weiger','Weigeren'), 'warn'));
    if (o.fase === 'onderweg') uit.push(knop('nietthuis', T('bz.nietthuis','Niemand thuis')));
    if (o.fase === 'niet-thuis') uit.push('<div class="eten-alert">'+esc(T('bz.niemand','Er deed niemand open. Wat doet u met de bestelling?'))+'</div>'+
      knop('opnieuw', T('bz.opnieuw','Opnieuw bezorgen'), 'primary')+knop('geldterugthuis', o.prijs.betaald > 0 ? T('bz.geldterug','Terug naar de zaak, geld terug') : T('bz.terugzaak','Terug naar de zaak'))+
      (o.prijs.betaald > 0 ? knop('geengeld', T('bz.geengeld','Terug naar de zaak, geen geld terug'), 'warn') : ''));
    const h = o.herstel || {}, k = h.klacht;
    if (k && !k.opgelostAt){
      uit.push('<div class="eten-alert"><b>'+esc(T('eten.klacht','Klacht'))+'</b> · '+esc(k.tekst || '')+'</div>');
      if (o.zakelijk && o.zakelijk.factuur) uit.push('<p class="eten-perfect">'+esc(T('eten.zakelijk.credit','Geld terug gaat hier met een creditnota, bij Facturen.'))+'</p>');
      else (o.producten || []).filter(p => !p.gecorrigeerd).forEach(p =>
        uit.push('<button class="obtn" data-eten-lus="correctie" data-eten-rekening="'+id+'" data-eten-regel="'+esc(p.id)+'">'+esc(p.naam)+' '+esc(T('eten.eraf','van de rekening'))+'</button>'));
    }
    (h.correcties || []).filter(c => c.openCenten > 0).forEach(c =>
      uit.push('<button class="obtn primary" data-eten-lus="geldterug" data-eten-rekening="'+id+'" data-eten-regel="'+esc(c.id)+'">'+etenBedrag(c.openCenten)+' '+esc(T('eten.geldterug','teruggeven voor'))+' '+esc(c.naam)+'</button>'));
    if (k && !k.opgelostAt) uit.push(knop('klacht', T('eten.antwoord','Klacht beantwoorden'), 'primary'));
    if (k && k.opgelostAt) uit.push('<p class="eten-perfect"><b>'+esc(T('eten.klachtdicht','Klacht beantwoord'))+'</b> · '+esc(k.antwoord || '')+'</p>');
    return uit.length ? '<div class="eten-filters">'+uit.join('')+'</div>' : '';
  }

  function bindEtenLus(el){
    const orders = () => (etenWerk && etenWerk.orders) || [];
    const doe = async (b, pad, body, klaar) => {
      b.disabled = true;
      try { await API.call(pad, body); toast(klaar); }
      catch(e){ toast(e.message); b.disabled = false; }
      await laadEtenWerkblad(true);
    };
    const taken = {
      weiger(b, o){
        const reden = o.gestopt ? o.gestopt.reden : (window.prompt(T('eten.waarom','Waarom gaat deze bestelling niet door? De gast leest dit.')) || '').trim();
        if (reden) return doe(b, '/supplier/eten/weiger', { rekeningId:o.rekeningId, reden }, T('eten.geweigerd','De bestelling is gestopt en de gast heeft bericht.'));
      },
      nietthuis: (b, o) => doe(b, '/supplier/eten/niet-thuis', { rekeningId:o.rekeningId }, T('eten.nietthuisok','Genoteerd; de gast heeft bericht.')),
      opnieuw: (b, o) => doe(b, '/supplier/eten/niet-thuis/besluit', { rekeningId:o.rekeningId, besluit:'opnieuw' }, T('eten.opnieuwok','De bestelling kan opnieuw onderweg.')),
      geldterugthuis: (b, o) => doe(b, '/supplier/eten/niet-thuis/besluit', { rekeningId:o.rekeningId, besluit:'geld-terug' }, T('eten.retourok','De bestelling is gestopt en de gast heeft bericht.')),
      geengeld(b, o){
        const reden = (window.prompt(T('bz.waaromgeen','Waarom krijgt de gast geen geld terug? De gast leest dit.')) || '').trim();
        if (reden) return doe(b, '/supplier/eten/niet-thuis/besluit', { rekeningId:o.rekeningId, besluit:'geen-geld', reden }, T('eten.retourok','De bestelling is gestopt en de gast heeft bericht.'));
      },
      correctie(b, o){
        const reden = (window.prompt(T('eten.watmis','Wat ging er mis met dit gerecht? De gast leest dit.')) || '').trim();
        if (reden) return doe(b, '/supplier/horeca/rekening/regel/corrigeer', { rekeningId:o.rekeningId, regelId:b.dataset.etenRegel,
          grond:'verkeerd-bereid', reden }, T('eten.isaf','Het gerecht staat niet meer op de rekening.'));
      },
      async geldterug(b, o){
        // het geld gaat terug langs de betaling waarlangs het binnenkwam; bij twee betalingen eerst langs de eerste
        const c = o.herstel.correcties.find(x => x.id === b.dataset.etenRegel), betaling = o.herstel.betalingen.find(x => x.over > 0);
        if (!c || !betaling) return;
        const centen = Math.min(c.openCenten, betaling.over);
        if (!window.confirm(etenBedrag(centen)+' '+T('eten.zeker','teruggeven aan de gast?'))) return;
        await doe(b, '/supplier/horeca/teruggave', { rekeningId:o.rekeningId, correctieId:c.id, betalingId:betaling.id, centen,
          reden:'Klacht: '+c.reden, idem:'klacht:'+c.id+':'+betaling.id+':'+c.openCenten }, T('eten.isterug','Het geld gaat terug naar de gast.'));
      },
      klacht(b, o){
        const tekst = (window.prompt(T('eten.watzeg','Wat wilt u de gast antwoorden?')) || '').trim(); if (!tekst) return;
        const terug = o.herstel.correcties.length > 0 || !!(o.zakelijk && o.zakelijk.creditnota);
        return doe(b, '/supplier/eten/klacht', { rekeningId:o.rekeningId, antwoord:tekst, uitkomst: terug ? 'teruggave'
          : window.confirm(T('eten.opnieuw','Heeft u het gerecht opnieuw gemaakt? Kies Annuleren als u alleen uitleg geeft.')) ? 'vervangen' : 'uitleg' },
        T('eten.klachtok','De gast heeft uw antwoord.'));
      }
    };
    el.querySelectorAll('[data-eten-lus]').forEach(b => b.addEventListener('click', () => {
      const o = orders().find(x => x.rekeningId === b.dataset.etenRekening), taak = taken[b.dataset.etenLus];
      if (o && taak) taak(b, o);
    }));
  }

  /* NIEMAND THUIS, en een rit teruggeven: de knoppen op het bezorgblad van de
     zaak (./leverancier-68.js tekent de levering, dit de weg terug). */
  function bzMisluktHtml(o){
    if (o.levering !== 'bezorgen') return '';
    const knop = (doe, tekst, soort) => '<button class="obtn'+(soort?' '+soort:'')+'" data-bzmis="'+doe+'" data-ref="'+esc(o.ref)+'">'+esc(tekst)+'</button>';
    if (o.status === 'niet thuis') return '<div class="ds">'+esc(T('bz.niemand','Er deed niemand open. Wat doet u met de bestelling?'))+'</div><div class="s-d7civ9">'+
      knop('opnieuw', T('bz.opnieuw','Opnieuw bezorgen'), 'primary')+
      (actor().manager ? knop('geldterug', T('bz.geldterug','Terug naar de zaak, geld terug')) + knop('geengeld', T('bz.geengeld','Terug naar de zaak, geen geld terug'), 'warn') : '')+'</div>';
    if (o.status === 'onderweg') return '<div class="h-mt50">'+knop('nietthuis', T('bz.nietthuis','Niemand thuis'))+'</div>';
    return o.bezorger ? '<div class="h-mt50">'+knop('teruggeef', T('bz.teruggeef','Rit teruggeven'))+'</div>' : '';
  }
  function bindBzMislukt(){
    document.querySelectorAll('[data-bzmis]').forEach(k => k.addEventListener('click', async () => {
      const ref = k.dataset.ref, wat = k.dataset.bzmis;
      let pad = '/supplier/bezorg/niet-thuis/besluit', body = { ref, besluit:'opnieuw' };
      if (wat === 'nietthuis'){ pad = '/supplier/bezorg/niet-thuis'; body = { ref }; }
      if (wat === 'teruggeef'){ pad = '/supplier/bezorg/teruggeef'; body = { ref }; }
      if (wat === 'geldterug'){
        if (!window.confirm(T('bz.zekergeld','De gast krijgt het hele bedrag terug. Doorgaan?'))) return;
        pad = '/supplier/refund'; body = { ref };
      }
      if (wat === 'geengeld'){
        const reden = (window.prompt(T('bz.waaromgeen','Waarom krijgt de gast geen geld terug? De gast leest dit.')) || '').trim();
        if (!reden) return;
        body = { ref, besluit:'retour', reden };
      }
      k.disabled = true;
      try { await API.call(pad, body); toast(T('bz.misok','Bijgewerkt; de gast heeft bericht als dat nodig is.')); } catch(e){ toast(e.message); }
      await refresh(); openTab('bezorg');
    }));
  }

  /* TUSSEN JA EN NEE BIJ EEN TAFEL: een andere tijd voorstellen, doorzetten naar
     een manager, en een bevestigde tafel toch afzeggen. De rij zelf staat in
     ./leverancier-59.js, de regels op de server (kern/ervaring/tafel-einde.js). */
  function resUitzonderTekst(r){
    if (r.status === 'tegenvoorstel') return ' · '+esc(T('res.voorstel','voorgesteld in plaats van')+' '+r.gevraagdeTijd+', '+T('res.tot','geldig tot')+' '+new Date(r.tegenvoorstel.geldigTot).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}));
    if (r.status === 'aangevraagd' && r.doorgezet) return ' · '+esc(T('res.doorgezet','manager beslist:')+' '+r.doorgezet.reden);
    return '';
  }
  function resUitzonderKnoppen(r, vandaag){
    const uit = [];
    if (r.status === 'aangevraagd'){
      uit.push('<button class="obtn js-restijd">'+T('res.anderetijd','Andere tijd')+'</button>');
      if (!r.doorgezet && !actor().manager) uit.push('<button class="obtn js-resdoor">'+T('res.doorzetten','Vraag manager')+'</button>');
    }
    if (r.status === 'bevestigd') uit.push('<button class="obtn warn js-resaf">'+T('res.annuleer','Annuleren')+'</button>');
    if (r.aanbetaling && r.aanbetaling.stand === 'behouden' && actor().manager) uit.push('<button class="obtn js-resgeld">'+T('res.geldterug','Geef bedrag terug')+'</button>');
    if (r.status === 'no-show' && vandaag) uit.push('<button class="obtn js-restoch">'+T('res.toch','Toch gekomen')+'</button>');
    return uit;
  }
  function bindResUitzonder(el, id, doe){
    const op = (klasse, fn) => { const b = el.querySelector(klasse); if (b) b.addEventListener('click', fn); };
    op('.js-restijd', () => {
      const tijd = (window.prompt(T('res.tijdp','Welke tijd kunt u wel bieden? (bijv. 21:15)')) || '').trim();
      if (!tijd) return;
      const geldigMin = Number(window.prompt(T('res.minp','Hoeveel minuten houdt u die tafel vast?'), '60')) || 60;
      doe('/supplier/reservering/tegenvoorstel', { id, tijd, geldigMin }, T('res.tijdok','Voorstel verstuurd; de gast zegt ja of nee.'));
    });
    op('.js-resdoor', () => {
      const reden = (window.prompt(T('res.doorp','Waarom moet een manager beslissen?')) || '').trim();
      if (reden) doe('/supplier/reservering/doorzetten', { id, reden }, T('res.doorok','De manager heeft bericht.'));
    });
    op('.js-resaf', () => {
      const reden = (window.prompt(T('res.afp','Waarom gaat deze tafel niet door? De gast leest dit.')) || '').trim();
      if (reden) doe('/supplier/reservering/annuleer', { id, reden }, T('res.afok','Tafel geannuleerd; de gast heeft bericht.'));
    });
    op('.js-resgeld', () => {
      const reden = (window.prompt(T('res.geldp','Waarom geeft u het vooraf betaalde bedrag terug? De gast leest dit.')) || '').trim();
      if (reden) doe('/supplier/reservering/aanbetaling/terug', { id, reden }, T('res.geldok','Het bedrag gaat terug; de gast krijgt bericht.'));
    });
    op('.js-restoch', () => doe('/supplier/reservering/komst', { id, actie:'aangekomen' }, T('res.ertoast','Welkom; de tafel staat op bezet.')));
  }

  /* ---------- ledenprijsgarantie: een lid zag uw prijs elders lager ----------
     Op Home en niet onder Bestellingen: ook een zaak zonder kaart kan er een
     krijgen. Leeg blijft het blok weg. Beslissen is voor de manager. */
  const pgBedrag = n => new Intl.NumberFormat(document.documentElement.lang || undefined, { style:'currency', currency:'EUR' }).format(n);
  async function laadPrijsMeldingen(){
    const wrap = $('#prijsMeldingen'); if (!wrap) return;
    let lijst = [];
    try { lijst = (await API.call('/supplier/prijsgarantie', {})).meldingen || []; } catch(e){ Util.vervang(wrap, []); return; }
    const E = Util.el, mag = !!actor().manager;
    const stand = { ERKEND: T('pg.z.erkend','Erkend; RTG kijkt het na en daarna betaalt u het verschil'), BETWIST: T('pg.z.betwist','Betwist; RTG beoordeelt het'),
      RECHTGEZET: T('pg.z.recht','Betaald van uw RTG Pay-saldo'),
      VERVALLEN: T('pg.z.vervallen','Vervallen: de bestelling is teruggestort'), AFGEWEZEN: T('pg.z.af','Afgewezen door RTG') };
    const doe = async (pad, body, klaar) => {
      try { await API.call('/supplier/prijsgarantie/' + pad, body); toast(klaar); await refresh(); } catch(e){ toast(e.message); }
    };
    const kaart = m => {
      const stuk = pgBedrag(m.gezien / m.aantal);
      return E('div', { class: 'order', dataset: { pm: m.id } },
        E('div', { class: 'top' },
          E('div', {},
            E('div', { class: 'who' }, m.omschrijving + ' · ', E('span', { class: 'cn' }, m.codenaam || '')),
            E('div', { class: 'ref' }, (m.ref ? m.ref + ' · ' : '') + timeAgo(m.at))),
          E('div', { class: 'amt' }, pgBedrag(m.verschil))),
        E('p', { class: 'softline' }, T('pg.z.zag','Betaalde') + ' ' + pgBedrag(m.betaald / m.aantal) + ', ' + T('pg.z.bijU','zag bij u') + ' ' + stuk + ' ' +
          T('pg.z.perstuk','per stuk') + (m.bewijs ? '. ' + m.bewijs : '.')),
        m.status !== 'GEMELD' ? E('p', { class: 'softline' }, (m.status === 'RECHTGEZET' && !m.verrekend ? T('pg.z.goed','Goedgekeurd; gaat van uw RTG Pay-saldo zodra dat toereikend is') : stand[m.status]) + (m.reden ? ': ' + m.reden : ''))
          : mag ? E('div', { class: 'acts' },
            E('button', { class: 'obtn primary js-pgja', onclick: () => doe('erken', { id: m.id }, T('pg.z.ok','Erkend. Uw prijs is aangepast waar die op de kaart staat.')) },
              T('pg.z.klopt','Klopt, zet mijn prijs op') + ' ' + stuk + ' ' + T('pg.z.enbetaal','en betaal') + ' ' + pgBedrag(m.verschil)),
            E('button', { class: 'obtn warn js-pgnee', onclick: () => {
              const reden = window.prompt(T('pg.z.waarom','Waarom klopt dit niet? Het lid en RTG lezen uw antwoord.'));
              if (reden && reden.trim()) doe('betwist', { id: m.id, reden: reden.trim() }, T('pg.z.door','Doorgegeven aan RTG.'));
            } }, T('pg.z.nee','Klopt niet')))
          : E('p', { class: 'softline' }, T('pg.z.manager','Een manager van uw zaak antwoordt hierop.')));
    };
    const open = lijst.filter(m => m.status === 'GEMELD'), rest = lijst.filter(m => m.status !== 'GEMELD').slice(0, 5);
    Util.vervang(wrap, lijst.length ? [E('div', { class: 'card' },
      E('div', { class: 'tt-h' }, T('pg.z.kop','Ledenprijsgarantie')),
      E('p', { class: 'softline' }, T('pg.z.uitleg','Een lid zag uw eigen prijs lager dan in de app. Het gaat alleen om uw eigen prijzen. Klopt het, dan betaalt u het verschil van uw RTG Pay-saldo.')),
      open.concat(rest).map(kaart))] : []);
  }
/* HET LEDENVOORDEEL van deze zaak (server/kern/ledenvoordeel.js). De manager
   kiest zelf; zonder keuze is er geen voordeel. Het bedrag gaat van de eigen
   prijs af en RTG vult niets aan: dat staat er dus bij VOOR er wordt opgeslagen. */
  const lvPct = () => Number((state.settings || {}).ledenvoordeelPct) || 0;
  const lvUitleg = pct => pct > 0
    ? pct + '%: ' + T('lv.reken','een prijs van € 20,00 wordt voor een lid') + ' ' + eur(Math.round(2000 * (100 - pct) / 100) / 100) + '. ' + T('lv.zelf','Het verschil betaalt u zelf; RTG vult het niet aan.')
    : T('lv.uit','U geeft nu geen ledenvoordeel. Leden betalen uw gewone prijs.');
  function kaartVoordeel(){
    const oud = $('#lvPct'), nu = lvPct();
    // Een live verversing wist niet wat u net typt.
    const veld = oud && Number(oud.dataset.nu) === nu ? oud.value : nu;
    return '<div class="card"><div class="tt-h">' + T('lv.kop','Ledenvoordeel') + '</div>' +
      '<div class="note-soft">' + T('lv.uitleg','Geef leden korting op uw kaart, bezorging, diensten, tickets, verhuur en ritten in de app. U kiest zelf of u meedoet en hoeveel; 0 zet het uit. Leden zien meteen de lagere prijs. Kamers, events, artikelen en uw eigen kassa vallen erbuiten, en lopende bestellingen veranderen niet.') + '</div>' +
      '<div class="tt-add"><input id="lvPct" type="number" min="0" max="50" step="0.5" inputmode="decimal" data-nu="' + nu + '" value="' + esc(String(veld)) + '" aria-label="' + T('lv.veld','Ledenvoordeel in procenten') + '"><button id="lvZet">' + T('lv.zet','Voordeel opslaan') + '</button></div>' +
      '<div class="note-soft" id="lvUitleg" aria-live="polite">' + lvUitleg(Number(veld) || 0) + '</div></div>';
  }
  function koppelVoordeel(el, klaar){
    const veld = el.querySelector('#lvPct');
    veld.addEventListener('input', () => { el.querySelector('#lvUitleg').textContent = lvUitleg(Number(veld.value) || 0); });
    el.querySelector('#lvZet').addEventListener('click', async () => {
      try {
        await API.call('/supplier/settings', { ledenvoordeelPct: veld.value });
        toast(T('lv.klaar','Ledenvoordeel opgeslagen. Leden zien het direct.'));
        klaar();
      } catch(e){ toast(e.message); }
    });
  }
  /* VOORAF BETALEN VOOR EEN TAFEL (server/kern/reservering/aanbetaling.js). Het bedrag
     geldt per persoon en staat aan zodra het is ingevuld, tot de zaak het uitzet. */
  function kaartVooraf(st){
    if (!has('reservations')) return '';
    const nu = (st.aanbetalingCenten || 0) / 100, aan = !st.aanbetalingUit;
    return '<div class="card"><div class="tt-h">' + T('va.kop','Vooraf betalen voor een tafel') + '</div>' +
      '<div class="note-soft">' + T('va.uitleg','De gast betaalt dit bedrag per persoon met RTG Pay bij het aanvragen, en het staat op uw RTG Pay-saldo. Komt de gast, dan gaat het van de rekening af. Annuleert de gast op tijd, of gaat het van uw kant niet door, dan gaat alles terug. Komt de gast niet, dan houdt u het. Meld wel wie er kwam: hoort RTG na een dag niets, dan gaat het terug.') + '</div>' +
      '<div class="tt-add"><input id="vaBedrag" type="number" min="0" max="250" step="0.5" inputmode="decimal" value="' + (nu || '') + '" placeholder="0" aria-label="' + T('va.veld','Bedrag per persoon in euro') + '"><button id="vaZet">' + T('va.zet','Bedrag opslaan') + '</button></div>' +
      '<div class="note-soft" id="vaStand" aria-live="polite">' + (!nu ? T('va.leeg','U heeft geen bedrag ingevuld. Gasten betalen dus niets vooraf.')
        : aan ? T('va.aan','Aan: een gast betaalt vooraf') + ' ' + eur(nu) + ' ' + T('va.pp','per persoon.') : T('va.uit','Uit: gasten betalen niets vooraf.')) + '</div>' +
      (nu ? '<div class="tt-add"><button id="vaSchakel" data-aan="' + !aan + '">' + (aan ? T('va.zetuit','Zet vooraf betalen uit') : T('va.zetaan','Zet vooraf betalen aan')) + '</button></div>' : '') + '</div>';
  }
  function koppelVooraf(el, klaar){
    const zet = async (aanbetaling) => {
      try { await API.call('/supplier/settings', { aanbetaling }); toast(T('va.klaar','Opgeslagen. Dit geldt voor nieuwe aanvragen.')); klaar(); } catch(e){ toast(e.message); }
    };
    const b = el.querySelector('#vaZet'); if (!b) return;
    b.addEventListener('click', () => zet({ perPersoon: el.querySelector('#vaBedrag').value || 0 }));
    const s = el.querySelector('#vaSchakel'); if (s) s.addEventListener('click', () => zet({ aan: s.dataset.aan === 'true' }));
  }
  /* Alleen een voorstel: dezelfde werkvormenbron, geen lokale bedrijfsopslag.
     Oude antwoorden mogen een vervangen scherm of sessie niet vullen. */
  function koppelBedrijfsprofiel(el) {
    const kaart = el.querySelector('#bedrijfsprofiel');
    if (!kaart) return;
    const open = kaart.querySelector('[data-dna-open]'), inhoud = kaart.querySelector('[data-dna-inhoud]');
    const token = API.token;
    const actueel = () => kaart.isConnected && API.token === token && actor().manager;
    let profiel, keuzes, aanvraag = 0;
    open.addEventListener('click', async () => {
      const ronde = ++aanvraag;
      open.disabled = true;
      inhoud.textContent = T('dna.laden','Bedrijfsprofiel laden…');
      try {
        const r = await API.call('/supplier/werkvormen', {});
        if (!actueel() || ronde !== aanvraag) return;
        profiel = r.profiel; keuzes = r.voorstelKeuzes;
        const handmatig = new Set(r.vormen.filter(v => v.handmatig).map(v => v.id));
        inhoud.innerHTML = '<p>'+esc(T('dna.nu','Huidige activiteiten'))+': '+r.vormen.map(v => esc(v.label)).join(', ')+'.</p>'+
          '<form data-dna-form><fieldset><legend>'+esc(T('dna.keuze','Handmatige aanvullingen vergelijken'))+'</legend>'+
          keuzes.map(k => '<label class="room-row"><span>'+esc(k.label)+'</span><input type="checkbox" name="werkvorm" value="'+esc(k.id)+'"'+(handmatig.has(k.id)?' checked':'')+'></label>').join('')+
          '</fieldset><p>'+esc(T('dna.grens','Dit schakelt niets in of uit. Automatisch afgeleide activiteiten blijven bestaan zolang hun bron bestaat.'))+'</p>'+
          '<button class="obtn" type="submit">'+esc(T('dna.vergelijk','Vergelijk voorstel'))+'</button></form><div data-dna-resultaat role="status" aria-live="polite"></div>';
        inhoud.querySelector('form').addEventListener('submit', vergelijk);
        inhoud.querySelector('form').addEventListener('change', () => {
          ++aanvraag;
          inhoud.querySelector('[data-dna-resultaat]').textContent = T('dna.opnieuw','Keuze gewijzigd. Vergelijk opnieuw.');
        });
      } catch (e) { if (actueel() && ronde === aanvraag) inhoud.textContent = e.message; }
      finally { if (actueel()) open.disabled = false; }
    });
    async function vergelijk(e) {
      e.preventDefault();
      if (!actueel()) return;
      const ronde = ++aanvraag, resultaat = inhoud.querySelector('[data-dna-resultaat]');
      const extraVormen = Array.from(inhoud.querySelectorAll('input[name="werkvorm"]:checked')).map(x => x.value);
      resultaat.textContent = T('dna.rekenen','Voorstel vergelijken…');
      try {
        const r = await API.call('/supplier/werkvormen/voorstel', { profielVersie: profiel.versie, extraVormen });
        if (!actueel() || ronde !== aanvraag) return;
        const namen = ids => ids.map(id => (keuzes.find(k => k.id === id) || {}).label || id).join(', ') || T('dna.geen','geen');
        resultaat.textContent = T('dna.resultaat','Voorstel, niets geactiveerd.')+' '+
          T('dna.erbij','Activiteiten erbij')+': '+namen(r.verschil.activiteitenToegevoegd)+'. '+
          T('dna.eraf','Activiteiten eraf')+': '+namen(r.verschil.activiteitenVerwijderd)+'. '+
          T('dna.bron','Andere onderbouwing')+': '+namen(r.verschil.activiteitenGewijzigd)+'. '+
          T('dna.controle','Vergunningen, rechten, abonnement en operationele inrichting zijn hiermee niet beoordeeld.');
      } catch (fout) { if (actueel() && ronde === aanvraag) resultaat.textContent = fout.message; }
    }
  }
/* Een algemene reserveringsschakelaar geeft RTG geen toestemming voor een
   Connection-programma. De serverprojectie bepaalt de beschikbare keuzes. */
  function kaartConnection(){
    const c = state && state.connectionParticipation;
    if (!c || !Array.isArray(c.programs)) return '';
    const dag = [T('cp.sun','Zo'),T('cp.mon','Ma'),T('cp.tue','Di'),T('cp.wed','Wo'),T('cp.thu','Do'),T('cp.fri','Vr'),T('cp.sat','Za')];
    const dienst = { koffie:T('cp.coffee','Koffie'), borrel:T('cp.drinks','Borrel'), diner:T('cp.dinner','Diner'),
      cultuur:T('cp.culture','Cultuur'), verblijf:T('cp.stay','Verblijf'), vervoer:T('cp.transport','Vervoer'), activiteit:T('cp.activity','Activiteit') };
    const programma = { vonk:T('cp.program.vonk','Vonk-dates'), rendezvous:T('cp.program.rendezvous','Rendez-vous-arrangementen'),
      table:T('cp.program.table','The Table'), concierge:T('cp.program.concierge','Concierge') };
    const programmas = c.programs.map(p => {
      const locaties = (c.locations||[]).map(l => '<label class="gs-rij"><input class="gs-vink" type="checkbox" data-cp-location="'+esc(p.id)+'" value="'+esc(l.id)+'"'+((p.locations||[]).includes(l.id)?' checked':'')+'><span><b class="gs-naam">'+esc(l.label)+'</b></span></label>').join('');
      const diensten = (p.servicesAvailable||[]).map(s => '<label class="gs-rij"><input class="gs-vink" type="checkbox" data-cp-service="'+esc(p.id)+'" value="'+esc(s)+'"'+((p.services||[]).includes(s)?' checked':'')+'><span><b class="gs-naam">'+esc(dienst[s]||s)+'</b></span></label>').join('');
      const dagen = dag.map((d,i) => '<label class="gs-rij"><input class="gs-vink" type="checkbox" data-cp-day="'+esc(p.id)+'" value="'+i+'"'+((p.days||[]).includes(i)?' checked':'')+'><span><b class="gs-naam">'+d+'</b></span></label>').join('');
      return '<details class="card" data-cp-program="'+esc(p.id)+'"'+(p.enabled?' open':'')+'><summary class="tt-h">'+esc(programma[p.id]||p.label)+' · '+(p.enabled?T('cp.on','neemt deel'):T('cp.off','doet niet mee'))+'</summary>'+ 
        '<label class="room-row"><span class="rr-t"><b>'+T('cp.join','Deelnemen')+'</b><span>'+T('cp.join.sub','Alleen nieuwe voorstellen; bestaande bevestigingen blijven staan.')+'</span></span><input class="gs-vink" type="checkbox" data-cp-enabled="'+esc(p.id)+'"'+(p.enabled?' checked':'')+'></label>'+
        '<div class="tt-h">'+T('cp.locations','Locaties')+'</div><div class="gs-grid">'+(locaties||'<div class="note-soft">'+T('cp.nolocation','Voeg eerst een bedrijfslocatie toe.')+'</div>')+'</div>'+
        '<div class="tt-h">'+T('cp.services','Wat u aanbiedt')+'</div><div class="gs-grid">'+diensten+'</div>'+
        '<div class="tt-h">'+T('cp.days','Beschikbare dagen')+'</div><div class="gs-grid">'+dagen+'</div>'+
        '<div class="tt-add"><label>'+T('cp.from','Vanaf')+'<input type="time" data-cp-from="'+esc(p.id)+'" value="'+esc(p.from)+'"></label><label>'+T('cp.to','Tot')+'<input type="time" data-cp-to="'+esc(p.id)+'" value="'+esc(p.to)+'"></label><label>'+T('cp.capacity','Max. per tijdslot')+'<input type="number" min="1" max="100" data-cp-max="'+esc(p.id)+'" value="'+Number(p.maxPerSlot||1)+'"></label></div>'+
        '<div class="tt-add"><label>'+T('cp.pause','Gepauzeerd tot en met')+'<input type="date" data-cp-pause="'+esc(p.id)+'" value="'+esc(p.pausedUntil||'')+'"></label></div></details>';
    }).join('');
    return '<div class="card"><div class="tt-h">'+T('cp.title','Connection-programma’s')+'</div><div class="note-soft">'+
      T('cp.explain','U bepaalt per programma en locatie of u meedoet. Zonder uw keuze verschijnt uw bedrijf nergens als date-, Society- of conciergepartner.')+
      '</div></div>'+programmas+'<div class="card"><div class="tt-add"><button id="cpZet" class="obtn primary">'+T('cp.save','Deelname opslaan')+'</button></div></div>';
  }
  function koppelConnection(el, klaar){
    const b=el.querySelector('#cpZet');if(!b)return;
    b.addEventListener('click',async()=>{
      const programs={};
      el.querySelectorAll('[data-cp-program]').forEach(box=>{
        const id=box.dataset.cpProgram, values=sel=>Array.prototype.slice.call(box.querySelectorAll(sel)).filter(x=>x.checked).map(x=>x.value);
        programs[id]={enabled:!!box.querySelector('[data-cp-enabled="'+id+'"]:checked'),locations:values('[data-cp-location="'+id+'"]'),
          services:values('[data-cp-service="'+id+'"]'),days:values('[data-cp-day="'+id+'"]:checked').map(Number),
          from:(box.querySelector('[data-cp-from="'+id+'"]')||{}).value,to:(box.querySelector('[data-cp-to="'+id+'"]')||{}).value,
          maxPerSlot:Number((box.querySelector('[data-cp-max="'+id+'"]')||{}).value||1),pausedUntil:(box.querySelector('[data-cp-pause="'+id+'"]')||{}).value||''};
      });
      try{await API.call('/supplier/settings',{connectionParticipation:{programs}});toast(T('cp.saved','Deelname bijgewerkt. Nieuwe voorstellen volgen deze keuze direct.'));if(klaar)klaar();}
      catch(e){toast(e.message);}
    });
  }

  restoreSession();
  if ('serviceWorker' in navigator && (location.protocol==='http:'||location.protocol==='https:')) navigator.serviceWorker.register('/sw.js').catch(()=>{});
})();
