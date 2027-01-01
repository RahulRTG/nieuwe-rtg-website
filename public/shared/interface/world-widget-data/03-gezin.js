  // De gezinsdeur controleert het profiel opnieuw; geen overname van lidrechten.
  var familyAdditions = {
    'foundation-mail': {path:'/api/foundation/mail/inbox',family:true,body:{overzicht:true},list:'berichten',title:'onderwerp',detail:['at'],dates:['at'],state:{field:'gelezen',yes:'mailRead',no:'mailUnread'}},
    'foundation-index': {path:'/api/rtf/bieb/mijn',family:true,body:{overzicht:true},list:'apps',title:'naam',detail:['categorie'],context:'ownInstalledApps'},
    'foundation-campus': {path:'/api/rtf/bieb/mijn',family:true,body:{overzicht:true,scherm:'campus'},list:'apps',title:'naam',detail:['categorie'],context:'ownInstalledApps'},
    'foundation-markt': {path:'/api/foundation/markt/mijn',family:true,body:{overzicht:true},list:'ads',title:'titel',detail:['status'],context:'ownListings'},
    'foundation-arena': {path:'/api/rtf/spel/mijn',family:true,body:{overzicht:true,soorten:['flits','reactie','geheugen']},list:'potjes',title:'naam',detail:['status'],note:'uitleg',context:'ownGames'},
    'foundation-societeit': {path:'/api/rtf/spel/mijn',family:true,body:{overzicht:true,soorten:['quiz','schat','orde']},list:'potjes',title:'naam',detail:['status'],note:'uitleg',context:'ownGames'},
    'spelen-pas-foundation-open-magnaat': {path:'/api/rtf/spel/mijn',family:true,body:{overzicht:true,soorten:['magnaat']},list:'potjes',title:'naam',detail:['status'],note:'uitleg',context:'ownGames'},
    'foundation-gevoel': {path:'/api/rtf/welzijn/dagboek',family:true,body:{overzicht:true},list:'stemmingen',title:'gevoel',detail:['dag'],context:'ownFeeling'},
    'foundation-geld-later': {path:'/api/rtf/tiener/potje',family:true,body:{overzicht:true},list:'doelen',title:'naam',detail:[],note:'uitleg',context:'ownSavingsGoals'}
  };
  Object.keys(familyAdditions).forEach(function(id) {
    overviews[id]=familyAdditions[id];family[id]=familyAdditions[id].path;
  });
