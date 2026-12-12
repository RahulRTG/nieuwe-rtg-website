#!/usr/bin/env node
/* ============================================================================
   DE ROL-SCHEIDING, PER ROUTE -- zodat de bewijsmatrix er iets mee kan.

   WAAROM DIT ER IS. scripts/lib/rolproef.js meet al het goede ding: hij stuurt
   PLAUSIBELE invoer met de verkeerde rol (rommel wordt door de validatie
   geweigerd voordat de autorisatie aan de beurt is, en bewijst dus niets over
   rechten), kijkt of er een 2xx uitkomt, en scant de WEIGERING op gegevens die
   er niet in horen. Maar hij draait binnen de Beproeving en rapporteert
   geaggregeerd: "0 van de 900 pogingen kwam binnen".

   Dat getal is goed nieuws en geen bewijs per endpoint. De bewijsmatrix vraagt
   iets preciezers -- van WELKE route weten we dit? -- en zolang dat antwoord
   ontbreekt staan ACL en PRIVACY daar op ongemeten voor alle 3985 routes,
   terwijl er in werkelijkheid al honderden zijn beproefd.

   Dit script draait dezelfde proef los, tegen een EIGEN server met een eigen
   datamap, en schrijft ROLPROEF.json: per route welke verkeerde rollen zijn
   geprobeerd en wat eruit kwam. Geen tweede scanner, geen tweede oordeel --
   het oordeel valt in lib/rolproef.js en dit script zet het weg.

   WAT EEN ROUTE HIER VERDIENT, en wat niet:

     bewezen    iedere verwachte verkeerde rol is expliciet geweigerd, met
                dezelfde levende sessie vóór en na elke poging.
     onbeslist  ontbrekende pogingen, ongeldige sessies, uitval of andere
                antwoorden. Een serverfout bewijst geen afscherming.
     ongemeten  er is niet op geklopt. Een leesroute, een publieke route, of hij
                viel buiten de begrenzing van deze ronde.

   Een route die niet is geprobeerd krijgt NIETS. Dat lijkt vanzelfsprekend en
   is het niet: de verleiding is om "geen bevinding" als groen te lezen, en dan
   dekt deze ronde 3985 routes af terwijl hij er een paar honderd heeft geraakt.

   Draai:  node scripts/rolproef-route.js
           node scripts/rolproef-route.js --max=300
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { start } = require('./lib/wegwerpserver');
const { maakPool } = require('./lib/objectpool');
const { maakSessiewacht } = require('./lib/sessiewacht');
const { draaiRolproef, plausibelLijf } = require('./lib/rolproef');
const { alleRoutes, verdeelOpRol, meldZonderRol } = require('./lib/routes');
/* Wanneer is dit gemeten, en waartegen. Zonder stempel is een register niet na
   te lopen: verouderd ziet er identiek uit aan vers. Zie scripts/lib/stempel.js. */
const { stempel, eisSchoneBoom } = require('./lib/stempel');

/* WEIGEREN VOOR HET BEGINT. Deze ronde duurt minuten en levert een register op
   dat NERGENS meetelt zodra er ongecommit werk in de boom staat -- boomVuil
   wordt pas aan het eind vastgesteld. Zie de kop van ./lib/stempel.js voor de
   drie rondes die daar in een zitting aan zijn opgegaan. */
function wachtOpSchoneBoom() {
  const b = eisSchoneBoom('de rolproef');
  if (b.ok) return;
  console.error('\n  DEZE RONDE ZOU NIET MEETELLEN\n');
  console.error('  ' + b.reden);
  for (const r of (b.bestanden || [])) console.error('    ' + r);
  process.exit(3);
}

const WORTEL = path.join(__dirname, '..');
const UITSLAG = path.join(WORTEL, 'ROLPROEF.json');
const argv = process.argv.slice(2);
const MAX = Number((argv.find(a => a.startsWith('--max=')) || '').slice(6)) || 600;

/* De werkelijke methode gaat tot aan HTTP mee. Redirects worden niet gevolgd:
   een 401 op de bestemmingspagina bewijst niets over de oorspronkelijke deur. */
function maakVraag({ basis, fetcher = fetch, leer = () => {} }) {
  return async (methode, pad, lijf, tok, extraKoppen) => {
    try {
      const r = await fetcher(basis + pad, { method: methode, redirect: 'manual',
        signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(extraKoppen || {}) },
        ...(['GET', 'HEAD'].includes(methode) ? {} : { body: JSON.stringify(lijf || {}) }) });
      const tekst = await r.text();
      let data; try { data = JSON.parse(tekst); } catch (e) { data = tekst; }
      if (r.status >= 200 && r.status < 300 && data && typeof data === 'object') leer(data, pad);
      return { status: r.status, data };
    } catch (e) { return { status: 0, data: String(e.message) }; }
  };
}

/* rolVan() stond hier woordelijk, en in de drie andere proef-scripts nog eens.
   Hij woont nu in ./lib/routes.js, samen met de REDEN waarom een rol soms niet te
   bepalen valt -- want die redenen horen geteld te worden en niet stil te
   verdwijnen achter een filter. */


/* ALLEEN DOEN ALS IEMAND DIT BESTAND DRAAIT. Zonder deze wacht start een
   VOLLEDIGE meetronde zodra iets dit bestand require't -- een toets, de keuring,
   of iemand die alleen even wil kijken of het laadt. Dat is hier echt gebeurd:
   een onschuldige laadcontrole draaide de rolproef met de STANDAARDbegrenzing en
   schreef ROLPROEF.json van 3377 beproefde routes terug naar 292. Het register
   zag er daarna volkomen normaal uit.

   scripts/bewijsmatrix.js heeft deze wacht al sinds hij ooit de hele testrunner
   meenam. Dezelfde wacht hoort op elk instrument dat bij het draaien een register
   OVERSCHRIJFT. */
if (require.main !== module) { module.exports = { maakVraag }; return; }
wachtOpSchoneBoom();

(async () => {
  /* DE GEDEELDE WEGWERPSERVER. Hier stond de eigen kopie die de kop al een
     maand ontkende ('ze delen de wegwerpserver') -- de tekst beloofde wat de
     code niet deed, en zo lopen kopieen uiteen zonder dat iemand het ziet
     (LAT.md regel 4 en 6, en de post wegwerpserver-kopieen in
     BEWIJSSCHULD.json). */
      /* RTG_MAGNAAT_TEST=1 ERBIJ, en dat is geen tweede vlag voor hetzelfde.
         `server/testomgeving.js` bepaalt of de synthetische demo-accounts
         bestaan, en die vraagt sinds zijn aanscherping OF `RTG_MAGNAAT_TEST=1`,
         OF `NODE_ENV=test` SAMEN met `RTG_DEMO=1`. Deze ronde zette alleen die
         laatste helft, dus stond de demo-deur dicht en gaf zowel
         /api/login als /api/supplier/login een 403 -- de proef struikelde met
         "geen token voor: member, supplier" en het register bleef staan zoals
         het was. Dat is precies goed van hem (een proef zonder rol hoort niet te
         doen alsof hij die rol beproefde), maar het betekende wel dat dit
         register stil verouderde.

         WAAROM NIET `NODE_ENV=test` erbij. Dat zou ook werken en het is de
         verkeerde helft: zestien plekken in server/ versoepelen hun controle
         onder NODE_ENV=test (gezinsvalidatie, pincode-eisen, een limiet in
         bedrijf/index.js). Een proefronde die dat aanzet, meet een LOSSER huis
         dan er draait. RTG_MAGNAAT_TEST opent alleen de synthetische accounts;
         de routes die daarna worden beproefd zijn de echte. scripts/auditproef-route.js
         deed het al zo. */
  const server = await start({ naam: 'rolproef',
    env: { RTG_DEMO: '1', RTG_MAGNAAT_TEST: '1', OFFICE_CODE: 'RTG-OFFICE-PROEF' } });
  const { basis, klaar } = server;

  /* De objectpool: oogsten in de wikkel, verrijken via lijfVoor. Een verkeerde
     rol met een ECHT object-id bereikt de eigenaarschapsvraag zelf -- precies
     de laag waar de kale lijven op 404 strandden. */
  const pool = maakPool();
  const vraag = maakVraag({ basis, leer: (data, pad) => pool.leer(data, pad) });
  const post = (pad, lijf, tok, extraKoppen) => vraag('POST', pad, lijf, tok, extraKoppen);

  /* De drie rollen. Lukt er een niet, dan zeggen we dat en gaan we NIET door met
     twee: een proef die de derde rol mist, meldt "geen bevindingen" over routes
     die nooit met de gevaarlijkste rol zijn benaderd. */
  const member = (await post('/api/login', { tier: 'rtg' })).data.token;
  const office = (await post('/api/office/login', { code: 'RTG-OFFICE-PROEF' })).data.token;
  const supplier = (await post('/api/supplier/login', { username: 'rahul', password: 'Imran' })).data.token;
  const ontbreekt = Object.entries({ member, office, supplier }).filter(([, t]) => !t).map(([r]) => r);
  if (ontbreekt.length) {
    console.error('geen token voor: ' + ontbreekt.join(', ') + ' -- de proef zou dan doen alsof die rollen zijn beproefd');
    klaar(); process.exit(2);
  }

  const kandidaten = alleRoutes()
    .filter(r => r.pad.startsWith('/api/') && r.methode !== 'GET');
  /* De verdeling in plaats van een filter. `.filter(r => r.rol)` liet hier 937
     routes verdwijnen zonder dat er ergens een getal omhoog ging; nu komen ze
     met hun reden terug en staan ze straks ook in het uitslagbestand. */
  const verdeling = verdeelOpRol(kandidaten);
  const routes = verdeling.metRol;

  console.log('\n=== DE ROL-SCHEIDING PER ROUTE ===\n');
  console.log('  schrijfroutes gevonden               : ' + kandidaten.length);
  console.log('  schrijfroutes met een herkenbare rol : ' + routes.length);
  meldZonderRol(verdeling);
  console.log('  begrenzing (pogingen in totaal)      : ' + MAX);

  /* DE OOGSTGANG: een keer langs alle routes met de EIGEN rol, alleen om de
     pool te vullen. De kruisronde daarna roept met verkeerde rollen en die
     slagen (hopelijk) nooit -- zonder deze gang blijft de pool leeg en is
     het verrijkte lijf een leeg gebaar.

     EN HIJ LOGDE ZICHZELF UIT. Alle routes langsgaan betekent ook /api/logout
     aanroepen, en daarna liep de rest van deze gang zonder sessie: van de 609e
     route af kreeg elke member-route een 401, oogstte de pool niets meer, en
     was de VINGERAFDRUK dood. De ijking eronder zag daardoor geen enkele
     legitieme wijziging meer en zette de hele proef stil met "DE METER IS
     BLIND" -- terecht, maar de oorzaak lag hier en niet in de meter. Gevonden
     door na elke member-route te kijken of /api/pay/overzicht nog antwoordde.

     De reparatie is geen lijst met uitzonderingen (die veroudert stil, LAT.md
     regel 4) maar herstel op de waarneming: een 401 op je EIGEN rol betekent
     dat je sessie weg is, en dan halen we een verse. Zo mag deze gang de deur
     achter zich dichttrekken; hij loopt gewoon terug naar binnen. */
  const versToken = {
    member: async () => (await post('/api/login', { tier: 'rtg' })).data.token,
    office: async () => (await post('/api/office/login', { code: 'RTG-OFFICE-PROEF' })).data.token,
    supplier: async () => (await post('/api/supplier/login', { username: 'rahul', password: 'Imran' })).data.token
  };
  const eigenTokens = { member, supplier, office };


  const wacht = maakSessiewacht({ post, rollen: Object.fromEntries(Object.keys(versToken).map(rol => [rol, {
    vers: async () => { try { return await versToken[rol](); } catch (e) { return null; } },
    zet: (t) => { eigenTokens[rol] = t; }
  }])) });
  for (const r of routes) {
    const tk = eigenTokens[r.rol];
    if (!tk) continue;
    if (r.methode === 'POST') {
      await wacht.roep(r.pad, plausibelLijf(r.pad), r.rol, Array.isArray(tk) ? tk[0] : tk);
    } else {
      await vraag(r.methode, r.pad, plausibelLijf(r.pad), Array.isArray(tk) ? tk[0] : tk);
    }
  }
  if (wacht.hernieuwd()) console.log('  sessie hernieuwd tijdens de oogstgang : ' + wacht.hernieuwd() +
    '  (deze gang raakt ook de uitlogroutes aan)');

  /* EEN PROEFLID MET EEN GEBONDEN TOESTEL -- ./lib/proeftoestel.js, dezelfde
     weg als de idempotentieproef. Sinds het bezitsbewijs standaard `verplicht`
     staat, weigert elk zwaar pad (geld, bank, privacy) de demo-pas met een 403:
     geen eigen account, dus geen toestel, dus geen handtekening. De ijking van
     de vingerafdruk doet precies zo'n zware handeling (/api/pay/oplaad) en zag
     daardoor niets bewegen -- de ronde van 18 oktober 2026 stopte terecht met
     "DE METER IS BLIND", maar de oorzaak lag bij de client en niet bij de meter.

     De poort blijft zoals hij in productie staat. Alleen de CLIENT wordt echt:
     op een zwaar pad klopt de ledenrol aan als het proeflid, met een vers
     bewijs van zijn toestelsleutel in de kop; op elk ander pad verandert er
     niets, en de verkeerde rollen (office, supplier) kloppen ongetekend aan,
     zoals een aanvaller dat ook zou doen. Lukt het proeflid niet, dan zegt de
     ronde dat en meet hij als vanouds -- en dan zegt de ijking opnieuw dat hij
     blind is, in plaats van te zwijgen.

     NA DE OOGSTGANG, en dat is geen detail. Die gang roept elke schrijfroute
     met de eigen rol aan, ook /api/privacy/delete, /api/auth/password en
     /api/mijn/sessies/sluit. Als het proeflid daar al bestaat, doet de gang die
     handelingen ALS het proeflid, met een geldige handtekening -- en dan is het
     account weg of de sessie dicht voordat de ijking begint. De gang loopt dus
     met de demo-pas (zware paden weigeren, zoals altijd), en het proeflid komt
     pas daarna, voor de kruisronde en de ijking. In de kruisronde komt de
     ledenrol op een zwaar pad alleen via de vingerafdruk langs; de verkeerde
     rollen krijgen het proeflid nooit te zien. */
  const { maakProeflid, metToestellen } = require('./lib/proeftoestel');
  const proeflid = await maakProeflid({ post, naam: 'Proeflid Rolproef', basis, betaaldeTestDatamap: server.datamap });
  console.log('  proeflid met een gebonden toestel    : ' + (proeflid.klaar
    ? 'klaar (' + (proeflid.klaar.codenaam || '?') + (proeflid.klaar.gekeurd ? ', paspoort gekeurd' : ', NIET gekeurd: ' + proeflid.klaar.keurReden) + ')'
    : 'NIET -- ' + proeflid.reden));
  const postT = metToestellen(post, { voorLid: { lid: proeflid.klaar, van: () => eigenTokens.member } });

  // Na de destructieve oogst, vóór ijking en momentopname. Alleen de eigen
  // wegwerpserver krijgt de bestaande eigenaarbesluiten en positieve fixtures.
  const fixtures = await require('./lib/rolproeffixtures').maakRolfixtures({
    post, basis, tokens: eigenTokens, proeflid: proeflid.klaar
  });
  for (const [route, fixture] of Object.entries(fixtures)) {
    console.log('  eigen fixturecontrole ' + route + ' : ' + fixture.eigenRoute.status +
      (fixture.eigenRoute.reden ? ' (' + fixture.eigenRoute.reden + ')' : ''));
  }

  /* tokensVoor leest uit eigenTokens en niet uit de drie constanten van de
     inlog: na de oogstgang kunnen die vervangen zijn. */
  // postT is alleen voor de ijking/vingerafdruk. De kruisgang en zijn eigen
  // sessiecontroles gebruiken vraag met exact dezelfde ongewisselde token.
  const uit = await draaiRolproef({ post: postT, vraag, routes, tokensVoor: () => ({ ...eigenTokens }), maxPogingen: MAX,
    fixtureVoor: r => fixtures[r.methode + ' ' + r.pad],
    lijfVoor: (r) => pool.verrijk(plausibelLijf(r.pad), r.pad).lijf });

  if (uit.bevindingen.meterStuk) {
    console.error('\n  DE METER IS BLIND: ' + uit.bevindingen.meterStuk);
  }

  const perRoute = Object.values(uit.perRoute);
  const open = perRoute.filter(r => r.acl === 'OPEN');
  const lek = perRoute.filter(r => r.privacy === 'LEK');
  const onbeslist = perRoute.filter(r => r.acl === 'onbeslist' || r.privacy === 'onbeslist');
  const beproefd = perRoute.filter(r => r.geprobeerd.length);

  console.log('  routes werkelijk beproefd            : ' + beproefd.length);
  console.log('  pogingen                             : ' + uit.pogingen);
  console.log('  verkeerde rol kwam BINNEN            : ' + open.length);
  for (const r of open.slice(0, 10)) console.log('      ' + r.methode + ' ' + r.pad);
  console.log('  weigering gaf gegevens mee           : ' + lek.length);
  for (const r of lek.slice(0, 10)) console.log('      ' + r.methode + ' ' + r.pad);
  console.log('  blijvende wijziging na afloop        : ' +
    (uit.bevindingen.gewijzigd.length ? uit.bevindingen.gewijzigd.join(', ') : 'geen'));
  console.log('  routes met onbeslist bewijs          : ' + onbeslist.length);

  fs.writeFileSync(UITSLAG, JSON.stringify({
    stempel: stempel(),
    uitleg: 'Per SCHRIJFroute welke verkeerde rollen zijn geprobeerd, met plausibele invoer. ' +
      'Een route die hier NIET in staat is niet beproefd -- dat is ongemeten en geen groen. ' +
      'Zie scripts/lib/rolproef.js voor wat de proef wel en niet uitsluit.',
    /* WAT ER NIET IS BEPROEFD, met de reden erbij. Zonder dit veld leest
       routesMetRol als "dit zijn de routes" terwijl het "dit is wat we konden
       bereiken" betekent -- en dat verschil was jarenlang 1257 routes groot. */
    nietBeproefbaar: verdeling.zonderRol.length,
    /* MET DE NAMEN ERBIJ, en niet alleen de aantallen. Een reden met een getal
       ("objectpoort: 106") is niet na te trekken en niet af te trekken: toen de
       IDOR-proef 56 van deze routes bewezen-gescheiden verklaarde, viel er geen
       enkele manier te bedenken om te zeggen WELKE, want dit register kende hun
       namen niet. Nu wel, en BEWIJSSCHULD.json kan de post objectpoort daardoor
       laten krimpen met precies wat een ander instrument heeft beslist. */
    redenenNietBeproefbaar: verdeling.redenen.map(x => Object.assign({}, x, {
      routes: verdeling.zonderRol.filter(z => z.reden === x.reden)
        .map(z => z.methode + ' ' + z.pad).sort()
    })),
    routesGevonden: kandidaten.length,
    /* ROUTES DIE NIET TE KRUISEN ZIJN, met de reden per route.

       Ze hebben WEL een rol (`openbaar`, `omgeving`, `eigen-poort`) maar die rol
       heeft geen sleutel: er is geen verkeerde rol om mee aan te kloppen. Dat is
       iets anders dan `nietBeproefbaar` hierboven -- daar kon de rol niet worden
       bepaald, hier is hij bekend en luidt het antwoord "niet van toepassing".

       Ze staan met opzet NIET in perRoute: die lijst betekent beproefd en telt
       als dekking. De bewijsmatrix leest dit veld en zet ACL en PRIVACY voor deze
       routes op `nvt` in plaats van `ongemeten` -- niets te meten is geen gat.
       Zie de kop van scripts/lib/rolproef.js voor de 29 valse bevindingen die
       hier vandaan kwamen. */
    nietTeKruisen: (uit.nietTeKruisen || []).slice()
      .sort((a, b) => (a.pad + a.methode).localeCompare(b.pad + b.methode)),
    gemeten: { routesMetRol: routes.length, beproefd: beproefd.length, pogingen: uit.pogingen,
      nietTeKruisen: (uit.nietTeKruisen || []).length,
      aclOpen: open.length, privacyLek: lek.length, onbeslist: onbeslist.length,
      /* Blijvende wijziging na afloop: een handler die eerst schrijft en daarna
         pas de rechten controleert, geeft keurig 403 terug terwijl de mutatie al
         is gebeurd. De statuscode klopt dan en de database niet. */
      zijeffecten: uit.bevindingen.gewijzigd.length,
      /* Een ronde waarin de vingerafdruk blind was, telt niet als schoon maar
         als NIET GEMETEN -- zie de ijking in lib/rolproef.js. */
      blindeRondes: uit.bevindingen.meterStuk ? 1 : 0,
      begrenzing: MAX },
    perRoute
  }, null, 1) + '\n');
  console.log('\n  weggeschreven in ROLPROEF.json');

  klaar();
  process.exit(open.length || lek.length || uit.bevindingen.gewijzigd.length ? 1
    : uit.bevindingen.meterStuk || onbeslist.length ? 2 : 0);
})().catch(e => { console.error('de rolproef viel om: ' + (e && e.message)); process.exit(2); });
