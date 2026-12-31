  // Compacte projecties van de bestaande domeinleespoorten. Iedere ingang
  // behoudt zijn eigen URL, selectie en autorisatie; geen heuristische API-keuze.
  var additions = {
    memo: {path:'/api/bestanden/mijn',body:{overzicht:true,onderdeel:'memo'},list:'items',title:'naam',detail:['gewijzigd'],dates:['gewijzigd']},
    scanner: {path:'/api/bestanden/mijn',body:{overzicht:true,onderdeel:'scanner'},list:'items',title:'naam',detail:['mime','gewijzigd'],dates:['gewijzigd']},
    woningdossier: {path:'/api/bestanden/mijn',body:{overzicht:true,onderdeel:'woningdossier'},list:'items',title:'naam',detail:['mime','gewijzigd'],dates:['gewijzigd']},
    wonen: {path:'/api/home/onderhoud',body:{overzicht:true},list:'meldingen',title:'titel',detail:['plek','status'],context:'homeMaintenance'},
    theater: {path:'/api/theater/kijkplicht/mijn',body:{overzicht:true},list:'rijen',title:'titel',detail:['zaakNaam','uiterlijk'],flag:'gedaan',note:'uitleg',context:'viewingAssignments'},
    commerce: {path:'/api/commerce/retour/mijn',body:{overzicht:true},list:'retouren',title:'titel',detail:['verkoperNaam','standLabel'],context:'returnRequests'},
    'geld-wallet': {path:'/api/wallet',body:{overzicht:true},list:'items',title:'titel',detail:['soort','geldigTot']},
    'geld-metier': {path:'/api/metier/ik',body:{overzicht:true},list:'rollen',title:'wat',detail:['waar'],state:{field:'bevestigd',yes:'workConfirmed',no:'workDeclared'}},
    'geld-balans': {path:'/api/balans',body:{overzicht:true},list:'adviezen',title:'tekst',detail:[],note:'periode'},
    podium: {path:'/api/podium/mijn',body:{overzicht:true},list:'kanaal',single:true,title:'naam',detail:['status','zone','genre']},
    werk: {path:'/api/bedrijf/mijn',body:{overzicht:true},list:'werkruimtes',title:'naam',detail:['functie'],note:'let'},
    rtgschool: {path:'/api/onderwijs/mijn',list:'fase',single:true,title:'naam',detail:['trap'],note:'eerlijk'},
    'foundation-leerpaspoort': {path:'/api/onderwijs/mijn',list:'fase',single:true,title:'naam',detail:['trap'],note:'eerlijk'},
    'foundation-toetsen': {path:'/api/rtf/tiener/toetsen',family:true,list:'toetsen',title:'vak',detail:['wat','datum']},
    'foundation-babyboek': {path:'/api/rtf/baby/boek',family:true,body:{overzicht:true},list:'entries',title:'dag',detail:['tekst','van']},
    'foundation-mijnbanden': {path:'/api/rtf/leven/kring',family:true,list:'banden',title:'ander',detail:['soort','staat']},
    'foundation-vrienden': {path:'/api/rtf/social/connections',family:true,body:{overzicht:true},list:'connections',title:'codename',detail:[]},
    'geld-wbw': {path:'/api/wbw/mijn',list:'groepen',title:'naam',detail:['at']},
    'geld-labfonds': {path:'/api/labfonds/overzicht',body:{overzicht:true},list:'voorstellen',title:'titel',detail:['status','door']},
    media: {path:'/api/mediaos/lijsten',list:'lijsten',title:'naam',detail:['bijgewerkt'],note:'uitleg'},
    tijdlijn: {path:'/api/tijdlijn',list:'maanden',nested:'regels',title:'wat',detail:['op','herkomst'],partialLists:['storingen'],note:'uitleg'},
    sociaal: {path:'/api/sociaal/wereld',list:'regels',title:'titel',detail:['door','wanneer'],partialLists:['stil']},
    reisbureau: {path:'/api/reisbureau/mijn',list:'aanvragen',title:'titel',detail:['bestemming','status']},
    overheid: {path:'/api/overheid/berichten',list:'berichten',title:'titel',detail:['van','at'],state:{field:'gelezen',yes:'mailRead',no:'mailUnread'}},
    'festival-gast': {path:'/api/festival/gast/edities',list:'edities',title:'naam',detail:['jaar']},
    sport: {path:'/api/member/sport/tickets',list:'tickets',title:'wedstrijd',detail:['club','datum','tijd','status']},
    'mijn-relaties': {path:'/api/toestemming/relaties',list:'relaties',title:'naam',detail:[],partialLists:['storingen','nietGedekt'],note:'voorbehoud'},
    lifestyle: {path:'/api/member/bureau/zaken',list:'zaken',title:'titel',detail:['status','van']},
    'living-os': {path:'/api/member/bureau/zaken',list:'zaken',title:'titel',detail:['status','van']},
    'mijn-post': {path:'/api/mijn/post/geschiedenis',list:'geschiedenis',title:'soort',detail:['handeling','op'],note:'uitleg'},
    bewijsmap: {path:'/api/rtgid/bewijzen',list:'eisen',title:'naam',detail:['reden','tot'],available:'bron',state:{field:'voldoet',yes:'proofValid',no:'proofUnconfirmed'},note:'uitleg'},
    pulse: {path:'/api/member/pulse/feed',list:'feed',title:'tekst',detail:['codenaam','at']},
    onderneming: {path:'/api/onderneming/mijn',list:'ondernemingen',title:'naam',detail:[]},
    gemeente: {path:'/api/gemeente/meldingen/mijn',list:'meldingen',title:'tekst',detail:['categorieLabel','status']},
    uitgaan: {path:'/api/uitgaan/mijn',list:'avonden',title:'naam',detail:['zaak','datum','tijd']},
    sitemaker: {path:'/api/site/mijn',list:'lijst',title:'titel',detail:['bij']},
    mall: {path:'/api/mall/lijsten',list:'lijsten',title:'naam',detail:['soort']},
    mijnmall: {path:'/api/mall/lijsten',list:'lijsten',title:'naam',detail:['soort']},
    'mijn-sessies': {path:'/api/mijn/sessies',list:'sessies',title:'contextNaam',detail:['toestelNaam'],note:'uitleg'},
    boeken: { path:'/api/boeken/bieb', list:'boeken', title:'titel', detail:['auteur'] },
    library: { path:'/api/library/work/list', list:'works', title:'title', detail:['type','lifecycle'] },
    galerij: { path:'/api/galerij/mijn', list:'albums', title:'naam', detail:['op'] },
    nieuws: { path:'/api/member/nieuws', list:'artikelen', title:'kop', detail:['rubriek','auteur'] },
    avond: { path:'/api/avond/mijn', list:'avonden', title:'titel', detail:['datum','staat','zekerheid'] },
    vertegenwoordiging: { path:'/api/vertegenwoordiging/mijn', list:'team', title:'wie', detail:['hoedanigheid','rol'] },
    loonstrook: { path:'/api/member/loonstroken', list:'stroken', title:'zaak', detail:[] },
    hotels: { path:'/api/verblijf/mijn', list:'verblijven', title:'supplierName', detail:['aankomst','vertrek','status'] },
    thuis: { path:'/api/thuis/mijn', list:'reizen', title:'titel', detail:['plaats','van','tot','status'] },
    vluchten: { path:'/api/member/vluchten/mijn', list:'boekingen', title:'vluchtId', detail:['stoel','status'] },
    ov: { path:'/api/mob/mijn', list:'ritten', title:'ref', detail:['ritsoort','status'] },
    rit: { path:'/api/mob/mijn', list:'ritten', title:'ref', detail:['ritsoort','status'] },
    passkeys: { path:'/api/webauthn/lijst', list:'sleutels', title:'naam', detail:['apparaat'] },
    'foundation-klusjes': { path:'/api/foundation/gezin/{code}/klussen', family:true, method:'GET', list:'klussen', title:'titel', detail:['voorNaam','status'] },
    'foundation-dromen': { path:'/api/foundation/gezin/{code}/dromen', family:true, method:'GET', list:'dromen', title:'tekst', detail:['vanNaam'] },
    'foundation-geld': { path:'/api/foundation/gezin/{code}/spaardoelen', family:true, method:'GET', list:'spaardoelen', title:'naam', detail:[] },
    'foundation-verjaardagen': { path:'/api/foundation/gezin/{code}/verjaardagen', family:true, method:'GET', list:'mensen', title:'naam', detail:['opDatum'] },
    'foundation-zakgeld': { path:'/api/rtf/tiener/potje', family:true, body:{overzicht:true}, list:'doelen', title:'naam', detail:[], note:'uitleg' },
    'foundation-projecten': { path:'/api/rtf/leren/projecten', family:true, list:'projecten', title:'titel', detail:['wat'] },
    'foundation-overhoren': { path:'/api/rtf/leren/lijsten', family:true, list:'lijsten', title:'naam', detail:[] },
    'foundation-keuken': { path:'/api/foundation/gezin/{code}/keuken', family:true, method:'GET', list:'lijst', title:'wat', detail:['door'], flag:'af' },
    'foundation-ochtend': { path:'/api/foundation/gezin/{code}/ochtend', family:true, method:'GET', list:'mijn.stappen', title:'tekst', detail:[], flag:'af' },
    'foundation-schoolbieb': {path:'/api/rtf/school/mijn',family:true,list:'apps',title:'naam',detail:[]},
    'foundation-beroepen': {path:'/api/rtf/beroepen/mijn',family:true,list:'apps',title:'naam',detail:[]},
    'foundation-geloofbieb': {path:'/api/rtf/geloof/mijn',family:true,list:'boeken',title:'naam',detail:['traditieLabel']},
    'foundation-bieb': { path:'/api/rtf/bieb/mijn', family:true, list:'apps', title:'naam', detail:[] }
  };
  Object.keys(additions).forEach(function(id) {
    var spec=additions[id]; overviews[id]=spec;
    if(spec.family) family[id]=spec.path; else sources[id]=spec.path;
  });
  // De bestaande gezinsservice, gedeeld door desktop en widgetproeven. Alleen
  // bekende leespoorten krijgen de profielcredentials; nooit een URL uit data.
  function familyRequest(path, body, extra) {
    var s=w.Sessie && w.Sessie.huidig(), spec=Object.values(additions).find(function(x){return x.family && x.path===path;});
    var allowed=Object.values(family).includes(path) || path==='/api/rtf/social/connections';
    if(!allowed) return Promise.reject(new Error('unknown-family-source'));
    if(!s || !s.code || !s.token || !s.profiel) {var e=new Error('signed-out');e.status=401;return Promise.reject(e);}
    var captured=JSON.stringify([s.code,s.token,s.profiel.id]);
    var get=spec && spec.method==='GET', url=path.replace('{code}',encodeURIComponent(s.code));
    return w.fetch(url,{method:get?'GET':'POST',credentials:'same-origin',signal:extra && extra.signal,
      headers:get?{Authorization:'Bearer '+s.token}:{'Content-Type':'application/json'},
      body:get?undefined:JSON.stringify(Object.assign({},body,{code:s.code,token:s.token}))
    }).then(function(r){return r.json().then(function(j){
      var now=w.Sessie && w.Sessie.huidig();
      if(!now || JSON.stringify([now.code,now.token,now.profiel && now.profiel.id])!==captured) {
        var gone=new Error('signed-out');gone.status=401;throw gone;
      }
      if(!r.ok){var err=new Error(j.error || 'request-failed');err.status=r.status;throw err;}return j;
    });});
  }
