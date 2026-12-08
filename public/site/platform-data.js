/* Public content only. These records never describe a member or grant a capability. */
(function(w){
 'use strict';
 w.I18N=w.I18N||{};w.I18N.en=w.I18N.en||{};
 var words={};
 function say(id,nl,en){words[id]=[nl,en];w.I18N.en["public."+id]=en;return id;}
 var common={
  home:say('home','Home','Home'),worlds:say('worlds','Werelden','Worlds'),actions:say('actions','Acties','Actions'),menu:say('menu','Menu','Menu'),
  company:say('company','Bedrijf','Company'),app:say('app','Overzicht','Overview'),appShort:say('appShort','De app','The app'),
  welcomeCompany:say('welcomeCompany','Welkom bij RTG.','Welcome to RTG.'),welcomeApp:say('welcomeApp','Welkom in uw eigen ritme.','Welcome to your own rhythm.'),
  subCompany:say('subCompany','Infrastructuur voor organisaties, partners en mensen.','Infrastructure for organisations, partners and people.'),
  subApp:say('subApp','Leven · reizen · werk · bijdragen','Life · travel · work · contribution'),
  tagline:say('tagline','Technologie rondom mensen.','Technology built around people.'),
  travelTagline:say('travelTagline','Bijzondere reizen. Een eigen wereld.','Distinctive journeys. A world of your own.'),
  people:say('people','Begin hier','Start here'),contact:say('contact','Contact met RTG','Contact RTG'),
  example:say('example','Drie duidelijke routes','Three clear routes'),illustration:say('illustration','Sfeerbeeld','Illustrative image'),
  anonymous:say('anonymous','U kunt alles eerst bekijken zonder account.','You can explore everything first without an account.'),
  about:say('about','Leer RTG kennen.','Get to know RTG.'),support:say('support','Menselijke service','Human service'),
  supportBody:say('supportBody','Bekijk hoe contact werkt.','See how to get in touch.'),cooperate:say('cooperate','Samenwerken','Working together'),
  cooperateBody:say('cooperateBody','Ontdek de mogelijkheden.','Explore the possibilities.'),
  crew:say('crew','Samen verbonden','Connected together'),crewBody:say('crewBody','Ontdek het sociale hart van RTG.','Explore the social heart of RTG.'),
  team:say('team','Ruimte om te helpen','Room to help'),teamBody:say('teamBody','FoundationOS blijft altijd gratis.','FoundationOS always remains free.'),
  rahulBody:say('rahulBody','Ontdek hoe ik help.','Explore how I can help.'),
  peopleQuote:say('peopleQuote','Wij bouwen rondom mensen.','We build around people.'),
  libraryCompany:say('libraryCompany','Ontdek het bedrijf achter RTG','Discover the company behind RTG'),
  libraryApp:say('libraryApp','Reizen is ons vertrekpunt.','Travel is our starting point.'),
  libraryIntro:say('libraryIntro','Open een wereld en ontdek het eigen verhaal en iedere actuele app.','Open a world to discover its story and every current app.'),
  libraryDemo:say('libraryDemo','TravelOS staat centraal in ons reisbureau. Ontdek daarnaast LivingOS, WorkOS en FoundationOS: voor het leven thuis, uw werk en de mensen om u heen.','TravelOS is at the heart of our travel agency. Alongside it, explore LivingOS, WorkOS and FoundationOS: for life at home, your work and the people around you.'),
  search:say('search','Zoek een app of onderwerp','Search for an app or topic'),all:say('all','Alle onderwerpen','All topics'),
  grid:say('grid','Toon kaarten','Show cards'),list:say('list','Toon een lijst','Show a list'),
  noResults:say('noResults','Er zijn geen onderwerpen gevonden. Probeer een andere zoekterm.','No topics found. Try another search.'),
  back:say('back','Terug naar het overzicht','Back to the overview'),open:say('open','Open dit onderwerp','Open this topic'),
  pageContents:say('pageContents','Op deze pagina','On this page'),
  more:say('more','Meer','More'),begin:say('begin','Begin hier','Start here'),language:say('language','Taal kiezen','Choose language'),
  profile:say('profile','Aanmelden bij RTG','Sign in to RTG'),next:say('next','Volgend hoofdstuk','Next chapter'),
  previous:say('previous','Vorig hoofdstuk','Previous chapter'),reset:say('reset','Wis mijn demokeuzes','Clear my demo choices'),
  demo:say('demo','LEVEN. ONTMOETEN. ONTDEKKEN.','LIVE. CONNECT. EXPLORE.'),demoBoundary:say('demoBoundary','Lokale verkenning op deze pagina. Er wordt niets verstuurd of uitgevoerd.','Local exploration on this page. Nothing is sent or executed.'),
  free:say('free','Altijd 100% gratis.','Always 100% free.'),freeFull:say('freeFull','FoundationOS is en blijft altijd 100% gratis.','FoundationOS is and always will be 100% free.'),
  calendar:say('calendar','Uw voorbeeldagenda','Your example calendar'),calendarUse:say('calendarUse','Gebruik de voorbeeldagenda','Use the example calendar'),
  unknown:say('unknown','Uw beschikbaarheid is onbekend.','Your availability is unknown.'),
  calendarOn:say('calendarOn','Het voorstel gebruikt de vaste voorbeeldagenda.','The proposal uses the fixed example calendar.'),
  clarify:say('clarify','Bekijk de toelichting','Read the explanation'),regie:say('regie','Uw regie','Your control'),
  nothing:say('nothing','Er is nog niets gewijzigd.','Nothing has been changed.'),
  inspect:say('inspect','Bekijk uw keuzes','Review your choices'),plan:say('plan','Reis bekijken','Explore the trip'),
  effects:say('effects','Gevolgen begrijpen','Understand the consequences'),decide:say('decide','Zelf beslissen','Make your own decision'),
  why:say('why','Waarom zie ik dit?','Why am I seeing this?'),
  whyBody:say('whyBody','Dit voorstel gebruikt alleen de keuzes uit deze demonstratie.','This proposal uses only your choices in this demonstration.'),
  architecture:say('architecture','Zo bouwen wij RTG','How we build RTG'),
  social:say('social','Sociaal als uitgangspunt','Social by design'),
  socialBody:say('socialBody','RTG begint bij mensen, relaties en wat zij samen mogelijk willen maken.','RTG begins with people, relationships and what they want to make possible together.'),
  socialOpen:say('socialOpen','Ontdek het sociale hart','Explore the social heart'),
  worldOpen:say('worldOpen','Ontdek de vier werelden','Explore the four worlds'),intentOpen:say('intentOpen','Vertel Rahul wat u wilt bereiken','Tell Rahul what you want to achieve'),
  worldsExplore:say('worldsExplore','Ontdek onze reizen','Explore our travel world'),worldDetails:say('worldDetails','In deze wereld','Inside this world'),artCaption:say('artCaption','Een eigen signatuur.','A signature of our own.'),
  signatureTitle:say('signatureTitle','Een eigen kijk op de wereld.','A world view of your own.'),signatureBody:say('signatureBody','Nieuwsgierig naar wat verder ligt. Met aandacht voor de mensen die je onderweg ontmoet. Dat is de geest van RTG.','Curious about what lies beyond. Mindful of the people you meet along the way. That is the spirit of RTG.'),
  livingMood:say('livingMood','Het leven. Op eigen ritme.','Life. At your own pace.'),travelMood:say('travelMood','Voorbij het gewone.','Beyond the everyday.'),
  workMood:say('workMood','Ambitie met karakter.','Ambition with character.'),foundationAppMood:say('foundationAppMood','Meer ruimte voor elkaar.','More room for one another.'),
  secureOpen:say('secureOpen','Open de RTG-app','Open the RTG app'),
  currentMap:say('currentMap','Actuele productkaart','Current product map'),
  applications:say('applications','apps','apps'),
  moreRtg:say('moreRtg','Meer over RTG','More about RTG'),allSections:say('allSections','Alle verdiepingen','All in-depth topics'),
  alreadyMember:say('alreadyMember','Al een account?','Already have an account?'),alreadyMemberBody:say('alreadyMemberBody','Ga direct naar de beveiligde RTG-app.','Go straight to the secure RTG app.'),signIn:say('signIn','Inloggen','Sign in'),
  organisationStart:say('organisationStart','Voor organisaties','For organisations'),organisationStartBody:say('organisationStartBody','Bekijk hoe WorkOS, partners en rollen samenkomen.','See how WorkOS, partners and roles connect.'),organisationAction:say('organisationAction','Bekijk RTG voor organisaties','Explore RTG for organisations'),
  fragmentationTitle:say('fragmentationTitle','Waarom losse apps niet genoeg zijn','Why disconnected apps are not enough'),
  originCardTitle:say('originCardTitle','Waarom RTG bestaat','Why RTG exists'),
  wish:say('wish','Uw bedoeling','Your intention'),proposal:say('proposal','Een voorstel','A proposal'),decision:say('decision','Uw beslissing','Your decision'),
  architectureOpen:say('architectureOpen','Bekijk de architectuur','Explore the architecture'),
  storyOpen:say('storyOpen','Open ons verhaal','Open our story'),proposalOpen:say('proposalOpen','Bekijk het voorstel','View the proposal'),
  fallback:say('fallback','Sommige nieuwe teksten worden in het Engels getoond zolang de vertaling ontbreekt. Uw keuzes blijven behouden.','Some new text is shown in English while its translation is unavailable. Your choices are preserved.'),
  footer:say('footer','Een omgeving rondom mensen.','An environment built around people.'),
  faq:say('faq','Wat wilt u weten?','What would you like to know?'),
  privacy:say('privacy','Privacy','Privacy'),terms:say('terms','Voorwaarden','Terms'),
  existingTerms:say('existingTerms','Bestaande voorwaarden','Existing terms'),
  consent:say('consent','Uw toestemming','Your permission'),depart:say('depart','Vertrek in dit voorbeeld','Departure in this example'),
  optional:say('optional','U kiest zelf welke interesses u wilt meenemen.','You decide which interests to take with you.')
 };
 function story(id,title,nl,en,body,bodyEn,photo,world,target){
  return {id:id,label:say(id+'Label',title[0],title[1]),title:say(id+'Title',nl,en),body:say(id+'Body',body,bodyEn),photo:photo,world:world,target:target};
 }
 function card(id,title,en,body,bodyEn,action,actionEn,icon,type,world,photo,target,paragraphs){
  var c={id:id,title:say(id+'CardTitle',title,en),body:say(id+'CardBody',body,bodyEn),action:say(id+'CardAction',action,actionEn),icon:icon,type:type,world:world,photo:photo,target:target||id};
  c.paragraphs=(paragraphs||[]).map(function(p,i){return say(id+'Paragraph'+i,p[0],p[1]);});return c;
 }
 w.RTGPublicContent={words:words,common:common,company:{stories:[],cards:[]},app:{stories:[],cards:[]}};
 w.RTGPublicDataFactory={story:story,card:card};
})(window);
