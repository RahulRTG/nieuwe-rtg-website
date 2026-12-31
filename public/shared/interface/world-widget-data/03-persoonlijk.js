  // Persoonlijke toestanden: begrensde lezingen zonder afvinken, opruimen of alarm.
  var personalSources = {
    life: {path:'/api/gewoonten',body:{overzicht:true},list:'gewoonten',title:'naam',detail:[],state:{field:'vandaagGedaan',yes:'habitDone',no:'habitOpen'},context:'ownHabits'},
    'veilig-rust': {path:'/api/veiligheid/rust',body:{overzicht:true},list:'rust',single:true,title:'naam',detail:['tot'],dates:['tot'],state:{field:'aan',yes:'restOn',no:'restOff'},context:'ownRest'}
  };
  Object.keys(personalSources).forEach(function(id) {
    overviews[id]=personalSources[id];sources[id]=personalSources[id].path;
  });
