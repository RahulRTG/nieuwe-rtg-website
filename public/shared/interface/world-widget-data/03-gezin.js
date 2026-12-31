  // De gezinsdeur controleert het profiel opnieuw; geen overname van lidrechten.
  var familyAdditions = {
    'foundation-gevoel': {path:'/api/rtf/welzijn/dagboek',family:true,body:{overzicht:true},list:'stemmingen',title:'gevoel',detail:['dag'],context:'ownFeeling'},
    'foundation-geld-later': {path:'/api/rtf/tiener/potje',family:true,body:{overzicht:true},list:'doelen',title:'naam',detail:[],note:'uitleg',context:'ownSavingsGoals'}
  };
  Object.keys(familyAdditions).forEach(function(id) {
    overviews[id]=familyAdditions[id];family[id]=familyAdditions[id].path;
  });
