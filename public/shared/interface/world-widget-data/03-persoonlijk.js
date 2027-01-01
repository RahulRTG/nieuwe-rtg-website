  // Persoonlijke toestanden: begrensde lezingen zonder afvinken, opruimen of alarm.
  var personalSources = {
    reisuitnodiging: {path:'/api/reis/uitnodiging/mijn',body:{overzicht:true},list:'uitnodigingen',title:'titel',detail:['at'],dates:['at'],note:'uitleg',context:'ownTravelInvitations'},
    krant: {path:'/api/krant/gids',body:{overzicht:true},list:'lijst',title:'naam',detail:['payoff'],context:'publishedNewspapers'},
    stad: {path:'/api/stad/bewoner',body:{overzicht:true},list:'meldingen',title:'naam',detail:['status','at'],dates:['at'],note:'uitleg',context:'ownCityReports'},
    'mijn-gegevens': {path:'/api/mijn/gegevens',body:{overzicht:true},list:'uitkomsten',title:'naam',detail:['aantal'],degraded:'onvolledig',note:'uitleg',context:'ownDataInventory'},
    werkplek: {path:'/api/werkplek/mijn',body:{overzicht:true},list:'bedrijven',title:'naam',detail:['aard'],note:'uitleg',context:'ownWorkplaces'},
    residentie: {path:'/api/residentie/suite',body:{overzicht:true},list:'suites',title:'naam',detail:[],state:{field:'open',yes:'suiteOpen',no:'suiteClosed'},note:'uitleg',context:'ownSuite'},
    'foundation-winkel': {path:'/api/rtfos/winkel/mijn',body:{overzicht:true},list:'bestellingen',title:'artikel',detail:['stand','at'],dates:['at'],context:'ownOrders'},
    genootschap: {path:'/api/genootschap/mijn',body:{overzicht:true},list:'groepen',title:'naam',detail:['soort','rol'],context:'ownGroups'},
    concern: {path:'/api/concern/entiteiten',body:{overzicht:true},list:'entiteiten',title:'naam',detail:['land','rechtsvorm'],note:'uitleg',context:'ownEntities'},
    'mijn-neigingen': {path:'/api/neiging/geheugen',body:{overzicht:true},list:'neigingen',title:'onderwerp',detail:['grondUitleg'],state:{field:'telt',yes:'preferenceUsed',no:'preferenceUnused'},note:'uitleg',context:'ownPreferences'},
    ik: {path:'/api/ik',body:{overzicht:true},list:'voorkeuren',title:'naam',detail:['waarde'],context:'ownAddressPreferences'},
    'foundation-kwesties': {path:'/api/member/democratie/kwestie/mijn',body:{overzicht:true},list:'kwesties',title:'onderwerp',detail:['stand'],context:'ownIssues'},
    spelen: {path:'/api/member/spel/mijn',body:{overzicht:true},list:'potjes',title:'naam',detail:['status'],note:'uitleg',context:'ownGames'},
    meet: {path:'/api/meet/mijn',body:{overzicht:true},list:'kamers',title:'titel',detail:['laatst'],dates:['laatst'],note:'uitleg',context:'ownMeetRooms'},
    'service-bel': {path:'/api/service/bel/mijn',body:{overzicht:true},list:'gesprekken',title:'zaak',detail:['status','at'],dates:['at'],context:'ownServiceCalls'},
    gereedschap: {path:'/api/klok/mijn',body:{overzicht:true},list:'momenten',title:'naam',detail:['soort','tijd','eindOp'],dates:['eindOp'],note:'uitleg',context:'ownAlarms'},
    'geld-bank': {path:'/api/bank/overzicht',body:{overzicht:true},list:'rekeningen',title:'naam',detail:['soort'],state:{field:'bevroren',yes:'accountFrozen',no:'accountUnfrozen'},note:'uitleg',context:'ownBank'},
    clips: {path:'/api/clips/feed',body:{overzicht:true},list:'mijn',title:'titel',detail:['at'],dates:['at'],note:'uitleg',context:'ownClips'},
    browser: {path:'/api/browser/gids',body:{overzicht:true},list:'lijst',title:'titel',detail:['adres'],context:'publishedSites'},
    boardroom: {path:'/api/member/boardroom',body:{overzicht:true},list:'functies',title:'naam',detail:['reden'],state:{field:'aan',yes:'restOn',no:'restOff'},note:'uitleg',context:'ownBoardChoices'},
    navigatie: {path:'/api/nav/gebieden',body:{overzicht:true},list:'gebieden',title:'naam',detail:['uitleg'],state:{field:'gebouwd',yes:'mapBuilt',no:'mapNotBuilt'},note:'uitleg',context:'ownMaps'},
    'foundation-geven': {path:'/api/rtfos/gift/plan/mijn',body:{overzicht:true},list:'plannen',title:'naam',detail:['stand'],note:'uitleg',context:'ownGiftPlans'},
    'foundation-buurtruil': {path:'/api/rtfos/ruil/mijn',body:{overzicht:true},list:'ruil',title:'titel',detail:['soort','status'],context:'ownExchange'},
    'foundation-klimaatfonds': {path:'/api/rtfos/gift/projecten',body:{overzicht:true,soort:'duurzaam'},list:'projecten',title:'naam',detail:['stad','soort'],note:'uitleg',context:'climateProjects'},
    home: {path:'/api/home',body:{overzicht:true},list:'scenes',title:'naam',detail:[],note:'uitleg',context:'ownScenes'},
    klankwerk: {path:'/api/muziek/mijn',body:{overzicht:true},list:'tracks',title:'naam',detail:['bewerkt'],dates:['bewerkt'],flag:'klaar',context:'ownCompositions'},
    'veilig-wacht': {path:'/api/veiligheid/wacht',body:{overzicht:true,soort:'thuis'},list:'lopend',title:'label',detail:['status','deadline','genadeTot'],dates:['deadline','genadeTot'],note:'uitleg'},
    'veilig-vitaal': {path:'/api/veiligheid/wacht',body:{overzicht:true,soort:'vitaal'},list:'lopend',title:'label',detail:['status','deadline','genadeTot'],dates:['deadline','genadeTot'],note:'uitleg'},
    connect: {path:'/api/connect/dossier',body:{overzicht:true},list:'onderwerpen',title:'onderwerp',detail:['naam','graad'],note:'nietGemeten',context:'ownLearning'},
    life: {path:'/api/gewoonten',body:{overzicht:true},list:'gewoonten',title:'naam',detail:[],state:{field:'vandaagGedaan',yes:'habitDone',no:'habitOpen'},context:'ownHabits'},
    'veilig-rust': {path:'/api/veiligheid/rust',body:{overzicht:true},list:'rust',single:true,title:'naam',detail:['tot'],dates:['tot'],state:{field:'aan',yes:'restOn',no:'restOff'},context:'ownRest'}
  };
  Object.keys(personalSources).forEach(function(id) {
    overviews[id]=personalSources[id];sources[id]=personalSources[id].path;
  });
