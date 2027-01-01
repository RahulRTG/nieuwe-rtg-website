/* Allowlisted, existing domain contracts. No arbitrary endpoint from a card.
   Reads coalesce in this module; task changes go through the Action Broker. */
(function (w) {
  'use strict';
  var sources = {
    pay: '/api/pay/overzicht', rtmail: '/api/member/rtmail/vak', agenda: '/api/agenda/bereik', notities: '/api/notities/mijn', reizen: '/api/reis/reizen',
    foodcourt: '/api/foodcourt', table: '/api/member/rechterhand/table', attenties: '/api/member/rechterhand/attenties',
    verificatie: '/api/auth/me', geld: '/api/pay/overzicht', bestanden: '/api/bestanden/mijn',
    training: '/api/training', kantoor: '/api/kantoor/wereld', veilig: '/api/veiligheid', comm: '/api/comm/inbox',
    reisboek: '/api/member/rechterhand/reisboek', 'mijn-isolatie': '/api/isolatie/mijn'
  };
  var family = { 'foundation-agenda': '/api/foundation/gezin/agenda/bereik',
    'foundation-leren': '/api/rtf/leerling/dag', 'foundation-schrijven': '/api/rtf/leren/schrijfsels' };
  // Expliciete projecties van bestaande eigenaren. Geen endpointdetectie of
  // willekeurige JSON-weergave: alleen hieronder toegelaten velden gaan naar Edge.
  var overviews = {
    cellier: { path: '/api/member/rechterhand/cellier', list: 'flessen', title: 'naam', detail: ['domein', 'jaargang', 'staat'] },
    garderobe: { path: '/api/member/rechterhand/garderobe', list: 'stukken', title: 'naam', detail: ['categorie', 'merk', 'kleur'] },
    maison: { path: '/api/member/rechterhand/maison', list: 'taken', title: 'wat', detail: ['dag'], flag: 'klaar' },
    entourage: { path: '/api/member/rechterhand/entourage', list: 'gezelschap', title: 'naam', detail: ['band'], note: 'bron' },
    cercle: { path: '/api/member/rechterhand/cercle', list: 'clubs', title: 'naam', detail: ['stad'] },
    hangar: { path: '/api/member/rechterhand/hangar', list: 'toestellen', title: 'naam', detail: ['type', 'positie'] },
    'geld-logboek': { path: '/api/member/rechterhand/logboek', list: 'objecten', title: 'naam', detail: ['soort'] },
    'geld-mecenaat': { path: '/api/member/rechterhand/mecenaat', list: 'giften', title: 'doel', detail: ['thema', 'datum'] },
    'geld-nalatenschap': { path: '/api/member/rechterhand/nalatenschap', list: 'documenten', title: 'titel', detail: ['soort'] },
    doelen: { path: '/api/doelen', list: 'doelen', title: 'titel', detail: ['reden'] },
    medicijnen: { path: '/api/medicatie', list: 'middelen', title: 'naam', detail: [], note: 'uitleg' },
    voeding: { path: '/api/voeding', list: 'week', nested: 'maaltijden', title: 'wat', detail: ['op', 'label'], note: 'uitleg' },
    gedachten: { path: '/api/gedachten', list: 'notities', title: 'tekst', detail: ['op'], note: 'uitleg' },
    onderhoud: { path: '/api/home/onderhoud', list: 'meldingen', title: 'titel', detail: ['plek', 'status'] },
    loopbaan: { path: '/api/carriere/ledger/mijn', list: 'feiten', title: 'wat', detail: ['op', 'kapitaal'], revoked: 'ingetrokken' }
  };
  Object.keys(overviews).forEach(function (id) { sources[id] = overviews[id].path; });
  function overview(id, data) {
    var spec = overviews[id]; if (!spec) return null;
    function list(value) { if (!Array.isArray(value)) throw new Error('invalid-widget-data'); return value; }
    function record(value) { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid-widget-record'); return value; }
    function scalar(value) {
      if (value == null) return '';
      if (typeof value !== 'string' && typeof value !== 'number') throw new Error('invalid-widget-field');
      return String(value);
    }
    function field(obj,key) { return key.split('.').reduce(function(value,part) { return value == null ? undefined : record(value)[part]; },obj); }
    var value = field(record(data),spec.list);
    if (value === undefined) throw new Error('invalid-widget-data');
    var rows = spec.single ? (value === null ? [] : [record(value)]) : list(value);
    var partial = (spec.partialLists || []).reduce(function(yes,key){return list(field(data,key)).length > 0 || yes;},false);
    if(spec.degraded){if(typeof data[spec.degraded]!=='boolean')throw new Error('invalid-widget-availability');partial=partial || data[spec.degraded];}
    if(spec.available){if(typeof data[spec.available]!=='boolean')throw new Error('invalid-widget-availability');partial=partial || !data[spec.available];}
    if (spec.nested) rows = rows.flatMap(function (x) { return list(record(x)[spec.nested]); });
    var shown = rows.slice(0, 3).map(function (item) {
      var x = record(item), title = scalar(field(x,spec.title));
      if (!title.trim()) throw new Error('missing-widget-title');
      var status = null;
      if (spec.flag) {
        if (typeof x[spec.flag] !== 'boolean') throw new Error('invalid-widget-state');
        status = x[spec.flag] ? 'completed' : 'openTask';
      }
      if (spec.state) {
        if(typeof x[spec.state.field]!=='boolean')throw new Error('invalid-widget-state');
        status=x[spec.state.field]?spec.state.yes:spec.state.no;
      }
      if (spec.revoked && x[spec.revoked]) status = 'revoked';
      return { title: title.slice(0, 180), detail: spec.detail.map(function (key) {
        var value=scalar(field(x,key));
        if (!value || !(spec.dates || []).includes(key)) return value;
        var stamp=new Date(value);if(Number.isNaN(stamp.getTime()))throw new Error('invalid-widget-date');
        return new Intl.DateTimeFormat(w.document && w.document.documentElement.lang || 'nl',
          {day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(stamp);
      }).filter(Boolean).join(' · ').slice(0, 240), status: status };
    });
    return { rows: shown, context: spec.context || null, partial: partial, more: rows.length > shown.length, note: spec.note ? scalar(data[spec.note]) : '' };
  }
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
  // Eén leesbudget binnen de bestaande widgetmodule. Mutaties wachten nooit
  // achter previews. Een afgebroken transport houdt zijn plaats tot het echt
  // stopt; een onwillige bron mag geen onbeperkt nieuw achtergrondwerk starten.
  function readBudget() {
    var active = 0, queue = [], limit = 4, waiting = 32;
    function pump() {
      while (active < limit && queue.length) queue.shift().start();
    }
    return function (run, signal) {
      return new Promise(function (resolve, reject) {
        var started = false, settled = false;
        function finish(error, value) {
          if (settled) return; settled = true;
          signal.removeEventListener('abort', abort);
          if (error) reject(error); else resolve(value);
        }
        function abort() {
          var i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1);
          var error = new Error('signed-out'); error.status = 401; finish(error);
        }
        var job = { start: function () {
          if (started || settled) return;
          started = true; active++;
          var result;
          try { result = run(); } catch (e) { result = Promise.reject(e); }
          Promise.resolve(result).then(function (value) { finish(null, value); }, finish)
            .finally(function () { active--; pump(); });
        } };
        if (signal.aborted) { abort(); return; }
        signal.addEventListener('abort', abort, { once: true });
        if (active < limit) job.start();
        else if (queue.length < waiting) queue.push(job);
        else finish(new Error('widget-read-budget-full'));
      });
    };
  }
  function cacheRead(cache, key) {
    var entry = cache.get(key);
    if (!entry || Date.now() - entry.at >= 30000) { cache.delete(key); return null; }
    cache.delete(key); cache.set(key, entry); return entry.data;
  }
  function cacheWrite(cache, key, data) {
    // Maximaal 32 × 64 KiB aan geserialiseerde brondata. Grotere antwoorden
    // worden wel getoond, maar blijven niet nogmaals in een widgetcache hangen.
    cache.delete(key);
    if (JSON.stringify(data).length * 2 > 65536) return;
    cache.set(key, { at: data.widgetReadAt, data: data });
    while (cache.size > 32) cache.delete(cache.keys().next().value);
  }
  // Zakelijke gegevens blijven achter de bestaande supplier-identiteit.
  // Geen terugval op het ledentoken of op een organisatie uit widgetinvoer.
  var partnerSources = {
    rijksloket: {path:'/api/overheid/bieb/mijn',body:{overzicht:true},list:'apps',title:'naam',detail:['afdeling']},
    'foundation-clubswerk': {identity:'office',path:'/api/rtfkantoor/clubs',body:{overzicht:true},list:'clubs',title:'naam',detail:['stad','status']},
    leverancier: {path:'/api/supplier/mijn/opties',body:{overzicht:true},list:'posities',title:'naam',detail:['type','functie'],context:'ownStaffPositions'},
    personeel: {path:'/api/staff/mine',body:{overzicht:true},list:'diensten',title:'naam',detail:['in','out'],dates:['in','out'],note:'uitleg',context:'ownClockEntries'},
    service: {identity:'office',path:'/api/office/service/wachtrij',body:{overzicht:true},list:'zaken',title:'titel',detail:['stand'],context:'serviceQueue'},
    'leverancier-rtmail': {path:'/api/supplier/rtmail/inbox',body:{overzicht:true},list:'berichten',title:'onderwerp',detail:['at'],dates:['at'],state:{field:'gelezen',yes:'mailRead',no:'mailUnread'}},
    oog: {path:'/api/staff/oog',body:{overzicht:true},list:'spullen',title:'naam',detail:[],context:'knownWorkItems'},
    chauffeur: {path:'/api/staff/mob/mijn',body:{overzicht:true},list:'lopend',title:'ref',detail:['status'],note:'uitleg'},
    'leverancier-marketing': {path:'/api/supplier/marketing/balie',body:{overzicht:true},list:'voorstellen',title:'soort',detail:['status','uitgang'],note:'uitleg'},
    handel: {path:'/api/supplier/handel/mijn',body:{overzicht:true},list:'handel',title:'titel',detail:['rol','status']},
    ovcontrol: {path:'/api/supplier/ov/overzicht',deniedStatus:409,body:{overzicht:true},list:'lijnen',title:'naam',detail:['soort'],context:'operatorLines'},
    ovdienst: {path:'/api/supplier/ov/overzicht',deniedStatus:409,body:{overzicht:true},list:'lijnen',title:'naam',detail:['soort'],context:'operatorLines'},
    ovroutes: {path:'/api/supplier/ov/overzicht',deniedStatus:409,body:{overzicht:true},list:'lijnen',title:'naam',detail:['soort'],context:'operatorLines'},
    sportclub: {path:'/api/sport/teams',body:{overzicht:true},list:'teams',title:'naam',detail:['categorie','competitie'],context:'clubTeams'},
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
  function date(day) { var x = new Date(); x.setDate(x.getDate() + (day || 0));
    return [x.getFullYear(), String(x.getMonth() + 1).padStart(2, '0'), String(x.getDate()).padStart(2, '0')].join('-'); }
  function session() { return w.Sessie && w.Sessie.huidig(); }
  // Presentation only: the server remains the authority. The lesson preview
  // belongs to a confirmed child profile, not every visitor of FoundationOS.
  function previewAvailable(id) {
    if (id !== 'foundation-leren') return true;
    var s = session(), p = s && s.profiel;
    return !!(s && s.code && s.token && p && p.rol === 'kind' && p.leeftijdBevestigd === true && !p.gast);
  }
  function scope() {
    var s = session(), p = s && s.profiel;
    return JSON.stringify([s && s.code, s && s.token, p && p.id, p && p.rol, p && p.leeftijdBevestigd, p && p.gast]);
  }
  function changed() { var e = new Error('signed-out'); e.status = 401; return e; }
  w.RTGWidgetData = {
    previewAvailable: previewAvailable, overview: overview, overviewIds: Object.keys(overviews), familyRequest: familyRequest,
    sourceKind: function(id) { return partnerSources[id] ? partnerSources[id].identity : family[id] ? 'family' : sources[id] ? 'member' : null; },
    supports: function (id) { return Object.prototype.hasOwnProperty.call(sources, id) || Object.prototype.hasOwnProperty.call(family, id); }, date: date,
    definition: function () {
      return w.RTGModuleSDK.define({ id: 'desktop.widgets', title: 'Widgets', maturity: 'L3', pinned: true,
        capabilities: ['widgets.read', 'notes.update'], services: ['agenda', 'notities', 'kern-comm', 'tg-account', 'rtmail'],
        actions: ['desktop.widget.read', 'desktop.task.check', 'desktop.task.inspect'], permissions: [], state: { persistence: 'session' }
      }, function (ctx) {
        var cache = new Map(), pending = Object.create(null), controller = new AbortController(), writeController = new AbortController(), boundedRead = readBudget();
        var roleIdentities = Object.create(null);
        function roleIdentity(id) {
          var role=partnerSources[id].identity, keys={supplier:'rtg_sup_token',office:'rtg_office_token'};
          if (!keys[role]) throw new Error('unknown-widget-identity');
          if (!roleIdentities[role]) roleIdentities[role]=w.RTGIdentityRuntime({tokenKey:keys[role],actor:{type:role}});
          return roleIdentities[role];
        }
        var current = scope(), generation = 0, destroyed = false, writes = Object.create(null), uncertain = new Set();
        function invalidate() {
          controller.abort(); controller = new AbortController();
          current = scope(); generation++; cache.clear(); pending = Object.create(null);
          if (!memberCurrent()) writeController.abort();
        }
        function memberCurrent() { return !destroyed && ctx.session && typeof ctx.session.unchanged === 'function' && ctx.session.unchanged(); }
        function sessionChanged() {
          if (current !== scope() || !memberCurrent() || Object.keys(roleIdentities).some(function(role){return !roleIdentities[role].sameSession();})) invalidate();
        }
        function storage(e) { if (e.key == null || /(?:token|sessie|session)/i.test(e.key || '')) sessionChanged(); }
        // Reuse the session lifecycle; the frame already reloads on these events.
        w.addEventListener('rtf-session-changed', sessionChanged);
        w.addEventListener('pageshow', sessionChanged);
        w.addEventListener('storage', storage);
        function read(p) {
          if (destroyed) return Promise.reject(changed());
          if (!p || !w.RTGWidgetData.supports(p.id)) return Promise.reject(new Error('unsupported-widget'));
          if (current !== scope()) invalidate();
          var epoch = generation;
          function stillCurrent() {
            if (destroyed || epoch !== generation || current !== scope()) throw changed();
            // Family sources have their own profile boundary above. Member
            // sources must retain the identity captured by the existing runtime.
            if (partnerSources[p.id]) { if (!roleIdentity(p.id).sameSession()) throw changed(); }
            else if (!family[p.id] && !(ctx.session && typeof ctx.session.unchanged === 'function' && ctx.session.unchanged())) throw changed();
          }
          try { stillCurrent(); } catch (e) { return Promise.reject(e); }
          if (!previewAvailable(p.id)) {
            var unavailable = new Error('Leerlingwerk is alleen beschikbaar voor een leerlingprofiel met bevestigde leeftijd.');
            unavailable.status = 403; return Promise.reject(unavailable);
          }
          var id = p.id, offset = Math.max(0, Math.min(30, Number(p.offset) || 0));
          var body = id === 'agenda' || id === 'foundation-agenda' ? { van: date(offset), tot: date(offset + 6) } : id === 'rtmail' ? { map: 'in', limit: 3 } : {};
          if (overviews[id] && overviews[id].body) body = Object.assign({}, overviews[id].body);
          // Alleen identieke leesvragen binnen dezelfde bevoegdheid delen werk.
          // De projectie blijft per widget; bron, huis en periode horen bij de sleutel.
          var key = JSON.stringify([w.RTGWidgetData.sourceKind(id), family[id] || sources[id], body]);
          if (p.fresh) cache.delete(key);
          var cached = cacheRead(cache, key);
          if (cached) return Promise.resolve(cached).then(function (data) { stillCurrent(); return data; });
          if (pending[key]) return pending[key];
          var signal = controller.signal;
          var job = boundedRead(function () {
            stillCurrent();
            return partnerSources[id] ? roleIdentity(id).request(sources[id], body, { signal: signal }) : family[id] ? ctx.services.familyRequest(family[id], body, { signal: signal }) :
              ctx.request(sources[id], body, { signal: signal });
          }, signal);
          // Deze redactieleespoort gebruikt 409 voor ontbrekende bevoegdheid.
          // Normaliseer alleen dat expliciete contract: oude data moet verdwijnen.
          if(partnerSources[id] && partnerSources[id].deniedStatus) job=job.catch(function(e){
            if(e.status===partnerSources[id].deniedStatus)e.status=403;throw e;
          });
          var task = job.catch(function (e) { stillCurrent(); throw e; }).then(function (j) { stillCurrent(); var data = Object.assign({}, j, { widgetReadAt: Date.now() });
            cacheWrite(cache, key, data); return data; })
            .finally(function () { if (pending[key] === task) delete pending[key]; });
          pending[key] = task; return task;
        }
        function changeTask(p) {
          // Taakmutaties behoren aan het lid. Een gezins- of partnerwissel
          // mag hun lopende of onbekende uitkomst niet vergeten.
          function valid() { return memberCurrent(); }
          if (!valid()) return Promise.reject(changed());
          var key = JSON.stringify([p.id, p.index]);
          function fail(outcome) { var e = new Error(outcome === 'unknown' ? 'task-outcome-unknown' : 'task-change-pending'); e.outcome = outcome; return e; }
          if (uncertain.has(key)) return Promise.reject(fail('unknown'));
          if (writes[key]) return writes[key].af === p.af ? writes[key].promise : Promise.reject(fail('blocked'));
          var body = { id: p.id, index: p.index, af: p.af }, sent = false;
          var job = Promise.resolve().then(function () {
            if (!valid()) throw changed();
            sent = true; return ctx.request('/api/notities/vink', body, { signal: writeController.signal });
          }).then(function (j) {
            if (!valid()) throw changed();
            if (!j || j.ok !== true) throw fail('unknown');
            return j;
          }).catch(function (e) {
            var known = !sent || (e.status >= 400 && e.status < 500 && e.status !== 408);
            if (!e.outcome) e.outcome = known ? 'blocked' : 'unknown';
            if (e.outcome === 'unknown' && valid()) uncertain.add(key);
            throw e;
          }).finally(function () {
            if (valid()) { cache.delete(JSON.stringify(['member', sources.notities, {}])); if (writes[key] && writes[key].promise === job) delete writes[key]; }
          });
          writes[key] = { af: p.af, promise: job }; return job;
        }
        return { actions: {
          'desktop.widget.read': { validate: function (p) { return !!p && w.RTGWidgetData.supports(p.id); }, run: read },
          'desktop.task.inspect': { validate: function (p) {
            return !!p && typeof p.id === 'string' && Number.isInteger(p.index) && p.index >= 0 && typeof p.text === 'string';
          }, run: function (p) {
            var key = JSON.stringify([p.id, p.index]);
            if (!uncertain.has(key)) return Promise.reject(new Error('task-not-uncertain'));
            return read({ id: 'notities', fresh: true }).then(function (j) {
              if (destroyed || !ctx.session.unchanged() || current !== scope()) throw changed();
              var notes = (j.eigen || []).concat(j.gedeeld || []), note = notes.find(function (n) { return n.id === p.id && !n.archief; });
              var item = note && note.items && note.items[p.index];
              if (!item || item.t !== p.text || typeof item.af !== 'boolean') throw new Error('task-changed');
              // Dit bevestigt alleen de ACTUELE bronstand, niet wie de wijziging
              // uitvoerde. Inspectie verstuurt nooit een schrijfverzoek.
              uncertain.delete(key); return { ok: true, observed: item.af, executed: false };
            });
          } },
          'desktop.task.check': { audit: true, validate: function (p) {
            return !!p && typeof p.id === 'string' && Number.isInteger(p.index) && p.index >= 0 && typeof p.af === 'boolean';
          }, run: changeTask }
        }, destroy: function () { destroyed = true; invalidate(); controller.abort();
          writeController.abort(); writes = Object.create(null); uncertain.clear();
          w.removeEventListener('rtf-session-changed', sessionChanged); w.removeEventListener('pageshow', sessionChanged); w.removeEventListener('storage', storage); } };
      });
    }
  };
})(window);
