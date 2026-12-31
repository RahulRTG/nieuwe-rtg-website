  // Zakelijke gegevens blijven achter de bestaande supplier-identiteit.
  // Geen terugval op het ledentoken of op een organisatie uit widgetinvoer.
  var partnerSources = {
    'appstore-kantoor': {identity:'office',path:'/api/appstore/kantoor/wachtrij',body:{overzicht:true},list:'inzendingen',title:'naam',detail:['versie','status'],note:'let'},
    backoffice: {identity:'office',path:'/api/appstore/kantoor/wachtrij',body:{overzicht:true},list:'inzendingen',title:'naam',detail:['versie','status'],note:'let'},
    'appstore-uitgever': {path:'/api/appstore/uitgever',deniedStatus:409,body:{overzicht:true},list:'apps',title:'naam',detail:['categorie']},
    dispatch: {path:'/api/supplier/mob/dispatch',body:{overzicht:true},list:'open',title:'ref',detail:['van.label','naar.label','status']},
    zakelijk: {path:'/api/supplier/mob/zakelijk',list:'ritten',title:'ref',detail:['van','naar','status']},
    routedekking: {identity:'office',path:'/api/office/routedekking',body:{limiet:4},list:'lijst.resultaten',title:'pad',detail:['methode'],state:{field:'gedekt',yes:'routeTouched',no:'routeUntouched'},note:'stand'},
    routedossier: {identity:'office',path:'/api/office/routedossier',body:{limiet:4,schakel:'ACL'},list:'lijst.resultaten',title:'pad',detail:['methode','cellen.ACL.staat','cellen.ACL.reden'],context:'accessEvidence',degraded:'gedegradeerd'},
    platformregister: {identity:'office',path:'/api/office/platformregister',body:{limiet:4},list:'lijst.resultaten',title:'naam',detail:['status.staat','schakel.stand']},
    payroll: {identity:'office',path:'/api/office/payroll/run/lijst',list:'runs',title:'zaak',detail:['periode','stand']},
    rtgone: {identity:'office',path:'/api/rtgone/state',body:{huis:'rtg'},list:'intenties',title:'titel',detail:['huis','status'],context:'rtgScope'},
    'project-room': {identity:'office',path:'/api/rtgone/state',body:{huis:'rtg'},list:'projecten',title:'titel',detail:['huis','status','eigenaar'],context:'rtgScope'},
    'decision-room': {identity:'office',path:'/api/rtgone/state',body:{huis:'rtg'},list:'goedkeuringen',title:'titel',detail:['huis','status','type'],context:'rtgScope'},
    'leverancier-service': {path:'/api/supplier/service/mijn',list:'zaken',title:'titel',detail:['standNaam']},
    'leverancier-aanvragen': {path:'/api/supplier/mall/aanvragen',list:'aanvragen',title:'wat',detail:['wanneer','status'],note:'opmerking'},
    'horeca-bezorg': {path:'/api/supplier/bezorg/overzicht',list:'lopend',title:'ref',detail:['status']},
    redactie: {path:'/api/supplier/redactie/artikelen',deniedStatus:409,list:'lijst',title:'titel',detail:['redactiestand','bij']},
    'redactie-pda': {path:'/api/supplier/redactie/artikelen',deniedStatus:409,list:'lijst',title:'titel',detail:['redactiestand','bij']},
    zaakweb: {path:'/api/supplier/site/mijn',list:'lijst',title:'titel',detail:['bij']},
    merken: {identity:'office',path:'/api/office/merk/lijst',list:'lijst',title:'naam',detail:[]},
    websitestudio: {identity:'office',path:'/api/office/atelierweb/lijst',list:'lijst',title:'titel',detail:['bij']},
    concierge: {identity:'office',path:'/api/office/concierge',list:'verzoeken',title:'titel',detail:['categorie','status']},
    redactiekantoor: {identity:'office',path:'/api/office/redactie',list:'artikelen',title:'kop',detail:['rubriek','status']},
    'klankwerk-kantoor': {identity:'office',path:'/api/office/muziek',list:'aanvragen',title:'naam',detail:[]},
    horeca: {path:'/api/supplier/horeca/rekeningen',list:'rekeningen',title:'id',detail:['tafel','kanaal']},
    'horeca-expeditie': {path:'/api/supplier/horeca/keuken/bord',list:'bonnen',title:'naam',detail:['tafel','stand']},
    'horeca-hotel': {path:'/api/supplier/horeca/folio',list:'folios',title:'kamer',detail:['gastnaam']},
    'horeca-club': {path:'/api/supplier/horeca/club/gastenlijst',list:'gasten',title:'naam',detail:['personen'],note:'let'},
    'partner-network': {path:'/api/supplier/netwerk/overzicht',list:'aandacht',title:'titel',detail:['bron'],note:'let'},
    'leverancier-commerce': {path:'/api/supplier/verkoopweg/lijst',list:'wegen',title:'naam',detail:['soortLabel','toegangLabel']},
    voertuig: {path:'/api/supplier/mob/vloot',body:{overzicht:true},list:'assets',title:'naam',detail:['categorieNaam','registratie']},
    'horeca-bar': {path:'/api/supplier/horeca/bar',list:'stapel',title:'naam',detail:['aantal','station'],note:'let'},
    'horeca-events': {path:'/api/supplier/horeca/event/lijst',list:'events',title:'naam',detail:['datum','status']},
    'horeca-vloer': {path:'/api/supplier/horeca/wijken',list:'wijken',title:'naam',detail:[]},
    'horeca-haccp': {path:'/api/supplier/horeca/haccp/logboek',list:'punten',title:'naam',detail:['frequentie'],note:'let'}
  };
  Object.keys(partnerSources).forEach(function(id) {
    var spec=partnerSources[id];spec.identity=spec.identity || 'supplier';overviews[id]=spec;sources[id]=spec.path;
  });
