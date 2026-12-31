  // Persoonlijke toestanden: begrensde lezingen zonder afvinken, opruimen of alarm.
  var personalSources = {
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
