/* ============================================================================
   DE KERN-AANBOUW, DEEL TWEE: identiteit, wonen, vervoer en clubs.

   RTG iD en de wallet, de zorgpolis, het huis (homekit, merken), vracht en
   gebouw, clubs, verzorging, de marina, de planners, Alpine en de lesmaker --
   met de routers die erop leunen. Vervolg van ./aanbouw.js; daar staat waarom
   deze twee gescheiden zijn.

   DE VOLGORDE IS GEDRAG: de zorgpolis wil de wallet die er vlak boven bij komt.
   ========================================================================== */
'use strict';

module.exports = function bouwKernAanTwee(kern, grens) {
  const { db, save, crypto, schoon, sseToCustomer, accounts, anthropic,
    beveilig, fs, path, DATA_DIR, rtf, gidsHaal, keyVanCodenaam, leeftijdVan, leeftijdInstr } = kern;
  // uit de opslag: `kern` draagt hem niet (test/aanbouw-collectie.test.js)
  const { bewerkCollectie } = require('../db');
  /* RTG iD (kern/rtgid.js): de DigiD-vervanger op de eigen identiteitskluis;
     koppelcode-inlog met bevestiging in de app, selectieve gegevensdeling,
     inzagelog met intrekken en herroepbare machtigingen. */
  Object.assign(kern, require('../kern/rtgid').maakRtgid({ db, save, bewerkCollectie, crypto, accounts, schoon, leeftijdVan, gidsHaal, keyVanCodenaam,
    /* De bewijzenlaag (kern/vakbewijs.js) hangt in kernlaag3 en is hier dus al
       gemonteerd -- maar hij wordt LAAT gebonden en niet nu doorgegeven. Een
       verwijzing die op montagemoment wordt bevroren, geeft undefined zodra de
       volgorde ooit verschuift, en dan antwoordt de bewijsclaim stil "nee" op
       een vraag die hij niet kon stellen. Zo antwoordt hij "niet na te gaan". */
    vakbewijsBron: () => kern,
    /* Bevestigen vraagt een passkey (kern/rtgid.js legt uit waarom die eis daar
       staat en niet in de route). De MECHANIEK blijft in kern/webauthn.js: het
       doel waaraan de ceremonie hangt is de koppel-id, zodat een assertie die
       bij de ene inlog hoort niet op een andere past. De origin en de hostnaam
       komen uit het verzoek en reizen mee in `bewijs` -- die horen bij de deur
       en niet bij deze module. */
    stapOp: ({ user, doel, bewijs }) => kern.webauthnStapOpMaak(user, bewijs.ceremonie, bewijs.antwoord,
      bewijs.origin, bewijs.hostnaam, doel),
    passkeysVan: user => kern.webauthnAantal(user) }));
  require('../routes/rtgid')(grens('rtgid'));
  /* RTG Wallet (kern/wallet.js) en de zorgtak van de verzekeraar
     (kern/zorgpolis.js): de zorgpas op codenaam ligt direct in de wallet. */
  /* pay en codenaamVan komen erbij omdat de feestmunt sindsdien ECHT betaald
     wordt (kern/wallet.js). Allebei bestaan ze hier al lang: pay wordt in
     kernlaag3 gebouwd, de sociale kern nog eerder, en deze aanbouw hangt aan
     kernlaag7b -- er is dus niets laat te binden. */
  Object.assign(kern, require('../kern/wallet').maakWallet({ db, save, crypto, schoon,
    pay: kern.pay, codenaamVan: kern.codenaamVan }));
  Object.assign(kern, require('../kern/zorgpolis').maakZorgpolis({ db, save, crypto, schoon, keyVanCodenaam,
    walletVoeg: kern.walletVoeg, walletWegBron: kern.walletWegBron,
    eigenPakketten: code => kern.polis.zorgpakketten(code) }));
  /* De reisverzekeraar die tijdens een verstoring antwoordt (kern/reispolis.js). */
  Object.assign(kern, require('../kern/reispolis').maakReispolis({ kern, db, bewerkCollectie, crypto, schoon, keyVanCodenaam,
    notify: kern.notify, notifySupplier: kern.notifySupplier }));
  require('../routes/reispolis')(grens('reispolis'));
  require('../routes/zorgwallet')(grens('zorgwallet'));
  require('../routes/stuur')(grens('stuur'));
  require('../routes/vonk')(grens('vonk'));
  require('../routes/voorspel')(grens('voorspel'));
  require('../routes/synergie')(grens('synergie'));
  require('../routes/balans')(grens('balans'));
  require('../routes/account')(grens('account'));
  /* De app-gids (kern/appgids.js): de leerlaag achter het ?-knopje dat de
     gedeelde basis-laag op elke app-pagina zet; openbare uitleg, geen data. */
  kern.appgids = require('../kern/appgids');
  require('../routes/gids')(grens('gids'));
  /* De RTG Home Kit (kern/homekit.js): alle elektronica van het lid op een
     plek, met AI-scenes; sloten blijven altijd handwerk van het lid zelf. */
  Object.assign(kern, require('../kern/homekit')({ db, save, crypto, schoon, anthropic }));
  Object.assign(kern, require('../kern/homemerken')({ db, save, schoon }));
  Object.assign(kern, require('../kern/woningonderhoud')({ db, save, crypto, schoon }));
  require('../routes/home')(grens('home'));
  /* RTG Vracht (kern/vracht.js): internationale vracht voor expediteurs, over
     lucht, water en land; publiek volgen op volgcode zonder klantgegevens. */
  Object.assign(kern, require('../kern/vracht')({ db, save, bewerkCollectie, crypto, schoon,
    bel: { lid: (key, n) => kern.notify(key, n), zaak: (code, n) => kern.notifySupplier(code, n), naam: code => (kern.findSupplier(code) || {}).name || code } }));
  require('../routes/vracht')(grens('vracht'));
  /* RTG Enterprise (kern/gebouw.js): het complete kantoorgebouw-systeem met
     receptie, zalen, badges, facilitair, valet en de luxe jetset-laag. */
  Object.assign(kern, require('../kern/gebouw')({ db, save, crypto, schoon }));
  require('../routes/gebouw')(grens('gebouw'));
  /* RTG Clubs (kern/clubs.js): de golf- en countryclub (teetimes, pro's,
     maandbeker) en de sport- en fitnessclub (leden, lessen, banen, PT). */
  Object.assign(kern, require('../kern/clubs')({ db, save, crypto, schoon }));
  require('../routes/clubs')(grens('clubs'));
  /* RTG Verzorging (kern/verzorging.js): de beauty-salon en barbier, petcare
     en de kinderopvang met nanny-service (mens bevestigt, alleen voornamen). */
  Object.assign(kern, require('../kern/verzorging')({ db, save, crypto, schoon }));
  require('../routes/verzorging')(grens('verzorging'));
  /* RTG Marina (kern/marina.js): de jachthaven met ligplaatsen, passanten,
     de brandstofsteiger, service/helling en de marina-concierge op het water. */
  Object.assign(kern, require('../kern/marina')({ db, save, crypto, schoon }));
  require('../routes/marina')(grens('marina'));
  /* RTG Planners & Advies (kern/planners.js): weddings en prive-events,
     professionele diensten en verzekeringen; de mens houdt het laatste woord. */
  Object.assign(kern, require('../kern/planners')({ db, save, crypto, schoon }));
  require('../routes/planners')(grens('planners'));
  /* RTG Alpine (kern/alpine.js): het wintersport- en seizoensresort met
     pistes, liften, het lawineniveau van de berggids, skischool en chalets. */
  Object.assign(kern, require('../kern/alpine')({ db, save, crypto, schoon }));
  require('../routes/alpine')(grens('alpine'));
  /* Wat een zaak zelf invult voordat haar scherm werkt (kern/inrichting.js). */
  const inrichtingen = Object.fromEntries(Object.entries({ alpine: kern.alpine, marina: kern.marina, gebouw: kern.gebouw,
    golf: kern.golfclub, fitclub: kern.fitclub, petcare: kern.petcare, beauty: kern.beauty, opvang: kern.opvang,
    weddings: kern.weddings, advies: kern.advies, polis: kern.polis, reservations: kern.foodcourt }).map(([cap, zaak]) => [cap, zaak.inrichting]));
  require('../routes/inrichting')(grens('inrichting'), inrichtingen);
  /* De Lesmaker (kern/lesmaker.js): leraren maken met AI lesstof uit de
     bibliotheken en zetten die live op de klas-PDA van de kinderen. */
  Object.assign(kern, require('../kern/lesmaker')({ db, save, crypto, schoon, anthropic, leeftijdInstr: rtf.leeftijdInstr }));
  require('../routes/lesmaker')(grens('lesmaker'));
  // De Zaakdoos-vloot (satelliet-ping + /api/doos/*); altijd-aan, achter de
  // gedeelde sleutel. Na kern gemount omdat de meting-route kern.afdelingen leest.
  require('../routes/doos')(grens('doos'));
  require('../routes/code')(grens('code'));
  require('./link-koppeling')(kern, grens);
  // RTG Veilig: Thuiswacht, Codewoord, Vitale check-in en Thuisrust.
  require('../routes/veiligheid')(grens('veiligheid'));
  require('../routes/instant-reality')(grens('instant-reality'));
  /* De RTG Life-stapel staat in ./aanbouw3.js. Die hangt hier ONDERAAN en niet
     ergens in het midden: elke laag daar leest lagen die hierboven zijn
     gemonteerd (de agenda, zorg, verzorging, de identiteitskluis). */
  require('./aanbouw3')(kern, grens);
};
