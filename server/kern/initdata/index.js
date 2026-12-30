/* Boot-datalaag (initRealtime): schrijft alle db.data-standaarden en de demo-seed.
   Draait EENMALIG na load() en bij een failover-promotie. De inhoud is opgesplitst
   in opeenvolgende blokken (deel1..deel10); index roept ze in vaste volgorde aan,
   zodat de db.data-vorm precies gelijk blijft aan de oude, ene functie. */
const { herken } = require('../../seed/voorbeeldcodes');

module.exports = function initRealtime(ctx) {
  /* De zaken die er al staan liggen tijdens het zaaien apart: het zaaien raakt
     ze niet aan, en alleen een voorbeeldzaak krijgt het merkteken waar de
     opruiming onderaan op gaat (./voorbeelden.js). */
  const { db } = ctx, metBestaande = require('./voorbeelden')(db.data.suppliers, ctx.ensureSupplierDefaults);
  db.data.suppliers = [];

  /* Eerst het genre-register: alle bedrijfssoorten met hun sector en caps, van
     een plek. Dit stond verspreid over tien delen hier en zes kernmodules, elk
     met een eigen `if (!supplierTypes.x)`-regel -- dezelfde waarheid op zestien
     plekken (LAT-regel 4). Het register vult ook de sector aan op databases die
     die nog niet kenden. Moet VOOR de zaai-delen, want die zetten zaken neer
     die naar een genre wijzen. */
  require('../../seed/genres').zetRegister(ctx.db);

  require('./deel1-basis')(ctx);
  require('./deel2-kern')(ctx);
  require('./deel3-sectoren')(ctx);
  require('./deel4-genres')(ctx);
  require('./deel5-nieuwe')(ctx);
  require('./deel6-diensten')(ctx);
  require('./deel7-salon')(ctx);
  require('./deel8-bouw')(ctx);
  require('./deel9-vakken')(ctx);
  require('./deel10-genres')(ctx);
  db.data.suppliers = metBestaande(db.data.suppliers);
  /* De Salon-profielen pas nu alle voorbeeldzaken er staan: zonder bio en foto
     is een zaak voor leden onzichtbaar. */
  if (typeof ctx.salonProfielen === 'function') ctx.salonProfielen();

  ruimDemozakenOp(ctx);
};

/* Schoonmaak: buiten Magnaat Test horen geseede testzaken niet in de catalogus,
   ook niet als de database ooit als demo begon. Echte partners (via de aanvraag
   als lid) en aangesloten instellingen (kern/instelling.js) blijven
   onaangeroerd: die dragen het merkteken niet.

   DIT STOND IN deel7-salon.js, EN DAAR ZAG HET DE HELFT NIET. deel8, deel9 en
   deel10 zetten hun zaken pas na deel7 neer, dus die overleefden de opruiming
   die hen juist moest weghalen: zeventien demozaken bleven in een
   productiecatalogus staan (CASTELL, TALLER, SOMBRA, IVORA en verder), terwijl
   de zes oudste -- hotel, restaurant, bar, appartement, taxi, jet -- er wel uit
   gingen. Dat is precies waarom een verse niet-demo-installatie een tandarts en
   een wasserij had maar geen hotel.

   De tweede fout zat in de lijst zelf. Die was met de hand bijgehouden en
   beloofde in het commentaar "dekt alle geseede partners", maar vijftien
   geseede zaken stonden er niet op (ZENITH, CLARA, BODE, MERIDIAAN, PORTELL,
   SEGUR en verder) -- die bleven dus hoe dan ook staan. Twee plekken die
   dezelfde waarheid vasthielden, en ze waren uit elkaar gelopen (LAT-regel 4),
   met een belofte in tekst die niet meer waar was (regel 6). De lijst is
   daarom weg: er wordt nu opgeruimd op het merkteken dat het zaaien zelf zet.

   Het personeel gaat mee. Bleef dat staan, dan hield de identiteitskluis namen
   en pincodes vast van bedrijven die niet meer bestaan -- in de aangetroffen
   database achtendertig zulke zaken, 181 personeelsrijen bij 38 catalogusposten. */
function ruimDemozakenOp(ctx) {
  const { db, save, accounts, DEMO } = ctx;
  if (DEMO) return;

  // het merkteken, of (op een database van voor dat teken) alles wat een voorbeeldzaak herkenbaar maakt
  const weg = (db.data.suppliers || []).filter(s => s.geseed || herken(s));
  const codes = new Set(weg.map(s => s.code));
  if (weg.length || !db.data.suppliers) db.data.suppliers = (db.data.suppliers || []).filter(s => !codes.has(s.code));

  /* Het personeel van die zaken uit de kluis, met de andere accounts van de demo
     (./demo-accounts.js). Deactiveren en niet verwijderen:
     de Postgres-spiegel kent geen staff-delete, dus een DELETE zou bij de
     volgende start gewoon weer binnengetrokken worden. Zie accounts/staff.js.
     Bij het starten op PostgreSQL in productie kan dat nog niet; daar gaat het
     personeel mee in de opruiming na het laden (./na-laden.js). */
  let personen = 0, leden = 0;
  if (accounts && typeof accounts.deactivateStaffVanZaak === 'function') {
    try { ({ personen, leden } = require('./demo-accounts')({ ...ctx, data: db.data }, [...codes])); }
    catch (e) { if (e.code !== 'PG_ACCOUNTS_GEEN_REQUEST') throw e; }
  }
  if (personen || leden)
    console.warn('[start] LET OP: deze database komt uit een demo. Het eigenaarsaccount is dicht: zet een nieuw wachtwoord via ' +
      '"wachtwoord vergeten" en richt passkeys en herstelpaar opnieuw in. Alle rechten op kantoor, boardroom, ledenbalie en techniek ' +
      'zijn vervallen en bedrijfslogins staan uit; deel ze opnieuw uit. Passen, goedkeuringen en schakelaars van toen staan er nog: kijk ' +
      'ze na. Begin voor een echte livegang met een lege database en nieuwe sleutels.');

  /* Ook alle oudere top-level testdata opruimen. Een verse echte database is
     sinds server/seed/index.js al leeg, maar een bestaande datamap kan ooit in
     de vroegere demostand zijn begonnen. Alleen exacte seed-identiteiten gaan
     weg; echte rijen die er later bij kwamen blijven staan. */
  const ledenseed = require('../../seed/leden');
  const partners = require('../../seed/partners');
  const lab = require('../../seed/livinglab').livingLab;
  const muziek = require('../../seed/media').muziekUitgaven;
  let overige = 0;
  function zonder(bak, sleutel, isTest) { // staat er niets tussen, dan blijft de lijst zoals hij is
    const bron = Array.isArray(bak[sleutel]) ? bak[sleutel] : [];
    const uit = bron.filter(x => !isTest(x));
    overige += bron.length - uit.length;
    if (uit.length !== bron.length || !Array.isArray(bak[sleutel])) bak[sleutel] = uit;
  }
  const testPosts = new Set(ledenseed.posts.map(p => String(p.id) + '|' + p.author));
  zonder(db.data, 'posts', p => testPosts.has(String(p.id) + '|' + p.author));
  const testFacturen = new Set(ledenseed.invoices.map(x => x.id));
  zonder(db.data, 'invoices', x => testFacturen.has(x.id));
  const testContacten = new Set(ledenseed.contacts.map(x => x.higher + '|' + x.rtg));
  zonder(db.data, 'contacts', x => testContacten.has(x.higher + '|' + x.rtg));
  const testPartners = new Set(partners.partners.map(x => x.code + '|' + x.name));
  zonder(db.data, 'partners', x => testPartners.has(x.code + '|' + x.name));
  const testReizen = new Set(partners.partnerTrips.map(x => x.id));
  zonder(db.data, 'partnerTrips', x => testReizen.has(x.id));

  if (JSON.stringify(db.data.trip || {}) === JSON.stringify(ledenseed.trip)) {
    db.data.trip = { dest: '', dates: '', days: 0, items: [] }; overige++;
  }
  if (JSON.stringify(db.data.creatorCredit || {}) === JSON.stringify(ledenseed.creatorCredit)) {
    db.data.creatorCredit = {}; overige++;
  }
  if (JSON.stringify(db.data.creatorLikes || {}) === JSON.stringify(ledenseed.creatorLikes)) {
    db.data.creatorLikes = {}; overige++;
  }

  const labIds = Object.fromEntries(['labs', 'studies', 'themas', 'apparatuur', 'audit'].map(k =>
    [k, new Set((lab[k] || []).map(x => x.id))]));
  if (db.data.livingLab) for (const k of Object.keys(labIds))
    zonder(db.data.livingLab, k, x => labIds[k].has(x.id));
  if (db.data.muziekUitgaven) {
    const trackIds = new Set((muziek.lijst || []).map(x => x.id));
    zonder(db.data.muziekUitgaven, 'lijst', x => trackIds.has(x.id));
  }

  /* RTG Stad is de voorbeeldstad. Zolang er geen zaak of werkorder aan hangt,
     is er niets echts in gebeurd en begint het register leeg. */
  const stad = db.data.weefsel, gebeurd = (db.data.weefselZaken || []).length + (db.data.weefselWerk || []).length;
  if (stad && !gebeurd && (stad.gebieden || []).some(g => g.id === 'G-stad' && g.naam === 'RTG Stad')) {
    delete db.data.weefsel; delete db.data.weefselPanden; overige++;
  }

  if (weg.length || personen || leden || overige) {
    save();
    console.log('[start] Magnaat-testdata opgeruimd (echte omgeving): ' + weg.length +
      ' zaken, ' + personen + ' personeelsaccounts, ' + leden + ' ledenaccounts, ' + overige + ' overige rijen/sets.');
  }
}
module.exports.ruimDemozakenOp = ruimDemozakenOp;
