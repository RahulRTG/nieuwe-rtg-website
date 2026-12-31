/* De leden-laag: de contactregels tussen de pas-niveaus (wie mag wie
   aanspreken), de startinhoud van een nieuw account (memberTemplate), de
   volledige leden-app-state (stateFor) en de eigen sollicitaties (myApplications).

   Alle functies dragen state (db, accounts, i18n, de foundation en de
   leeftijd-/leverancier-helpers) en komen uit maakLid(state). De hoger-pas-leden
   (Lifestyle/Business) mogen elk RTG-lid aanspreken; een RTG-lid reageert alleen
   met andere RTG-leden, tenzij een hoger lid het contact eerst legde. */

const salonviraal = require('./salonviraal');
const lidmaatschap = require('./lidmaatschap');
const { toon } = require('../media/toegang');

function maakLid(deps) {
  const { db, accounts, PERSONAS, findSupplier, i18n, rtf, talen, leeftijdVan,
    leeftijdsgroepVan, geborenVan, salonClaimcode } = deps;
  // Laat-gebonden vriendencheck: de sociale laag wordt ná de leden-kern
  // opgebouwd, dus server.js vult deps.zijnVrienden later in. Zonder die functie
  // (bijv. losse module-test) telt niemand als vriend.
  const zijnVriendenVan = (a, b) => { try { return typeof deps.zijnVrienden === 'function' ? !!deps.zijnVrienden(a, b) : false; } catch (e) { return false; } };
  let _leespoort = null;
  const salonLeespoort = () => _leespoort || (_leespoort = require('./salon/zichtbaarheid')({ db, findSupplier, zijnVrienden: zijnVriendenVan }));
  const blokkade = require('./sociaal/blokkade')({ db }), magReageren = require('./salon/reactiebeleid')(zijnVriendenVan);
  const { hasContact, addContact, canEngage, engageError, registerContact } =
    require('./lid/contact')({ db, PERSONAS });
  const { facturenVoor, reisVoor, eersteBijdrageFactuur } = require('./lid/facturen')({ i18n, deps });

  /* Een nieuw account begint leeg, zonder geerfde demo-reizen of facturen.
     Alleen demo-sessies lezen db.data; demoLidInhoud in server.js vult het
     demo-account expliciet. Echte inhoud ontstaat door handelingen van het lid. */
  function memberTemplate() {
    return { invoices: [], trip: null, creatorCredit: 0, creatorLikes: 0 };
  }

  /* De leden-inhoud die bij een SLEUTEL hoort, met dezelfde regel als stateFor:
     een echt account leest zijn eigen dossier, een demo-sessie leest db.data (de
     demo-inhoud), en een gast heeft niets van zichzelf. Bestaat als functie
     omdat dezelfde vraag op vier plekken werd gesteld -- de Salon-state, de
     system prompt van Rahul, de partnerlijst per stad en het live-scherm -- en
     drie daarvan het antwoord van de demo pakten voor een echt lid. */
  function ledenInhoudVan(key) {
    const s = String(key || '');
    const m = /^user-(\d+)$/.exec(s);
    if (m) { try { return accounts.getMemberState(Number(m[1])) || memberTemplate(); } catch (e) { return memberTemplate(); } }
    if (!s || s.startsWith('guest-') || s === 'guest') return memberTemplate();
    return db.data;
  }

  function stateFor(sess, lang) {
    // Elke actieve wereldtaal mag; systeeminhoud (facturen, reis) lokaliseert naar
    // Nederlands of de Engelse terugval (via localize). Berichten van leden houden
    // hun originele tekst + auteurstaal en worden per kijker vertaald.
    lang = talen ? talen.taalVan(lang) : (lang === 'en' ? 'en' : 'nl');
    // Echte accounts tonen hun eigen identiteit (naam, codenaam); demo-sessies
    // vallen terug op de vaste persona's.
    const persona = sess.account ? accounts.publicUser(sess.account) : PERSONAS[sess.tier];
    // Systeeminhoud (facturen, reis, menu) wordt gelokaliseerd. Berichten van
    // leden (posts, reacties) houden hun originele tekst + de taal van de auteur,
    // zodat de ontvanger ze in zijn eigen taal vertaald kan lezen.
    // De Salon toont aan vreemden alleen wat viraal gaat of maatschappelijk
    // belangrijk is; de zakelijke partner-etalage en de door RTG uitgelichte
    // posts staan daar los van en blijven altijd zichtbaar. Maar van een vriend
    // of iemand die je volgt zie je een bericht altijd (zie kern/salonviraal.js).
    const volgtAuteur = (p) => {
      if (p.partnerCode) { const s = findSupplier(p.partnerCode); return !!(s && s.salon && Array.isArray(s.salon.volgers) && s.salon.volgers.includes(sess.key)); }
      return false;
    };
    const bevriendMet = (p) => {
      if (!p.authorKey || sess.tier === 'guest' || !sess.key) return false;
      return zijnVriendenVan(sess.key, p.authorKey);
    };
    const kijker = { volgt: volgtAuteur, bevriend: bevriendMet };
    /* DEZELFDE LEESPOORT ALS DE SALON ZELF (kern/salon/zichtbaarheid.js). Hier
       stond alleen toonInSalon(), en dat kent de publiekskeuze niet: een vriend
       zag een post "alleen ik" van zijn vriend in /api/state, tekst en foto --
       en sinds AUTHORITY.md B4 met een werkende beeldlink erbij. magLezen kijkt
       ook naar weg, verborgen, archief en de eigen verborgen-lijst. */
    const posts = db.data.posts.filter(p => salonLeespoort().magLezen(sess, p)).map(p => {
      const sup = p.partnerCode ? findSupplier(p.partnerCode) : null;
      const claim = p.deal && salonClaimcode ? salonClaimcode.vindVanLid(p, sess.key) : null;
      return {
        id: p.id, author: p.author, tier: p.tier, place: p.place, visual: p.visual, at: p.at || null,
        photo: toon(p.photo) || null, partner: !!p.partner,
        reden: salonviraal.reden(p, kijker),
        text: p.text, lang: p.lang || 'nl', reward: p.reward, featured: !!p.featured,
        likes: p.baseLikes + Object.keys(p.likedBy).length,
        liked: !!p.likedBy[sess.key],
        // wie je blokkeerde of jou blokkeerde lees je hier ook niet (kern/sociaal/blokkade.js)
        comments: p.comments.filter(c => !blokkade.tussen(sess.key, c.key)).map(c => ({ id: c.id || null, mijn: !!(c.key && c.key === sess.key), who: c.who, tier: c.tier, text: c.text, lang: c.lang || 'nl' })),
        canEngage: canEngage(sess, p) && magReageren(sess, p), beperkt: !magReageren(sess, p),
        // bedrijfslaag: volgen, exclusieve aanbiedingen en polls
        partnerCode: p.partnerCode || null,
        volgIk: sup && sup.salon ? sup.salon.volgers.includes(sess.key) : false,
        volgers: sup && sup.salon ? sup.salon.volgers.length : undefined,
        deal: p.deal ? { titel: p.deal.titel, geldigTot: p.deal.geldigTot || null,
          claims: (p.deal.claims || []).length,
          mijnClaim: claim && salonClaimcode ? salonClaimcode.publiek(p, claim) : null } : null,
        poll: p.poll ? {
          vraag: p.poll.vraag,
          totaal: p.poll.opties.reduce((n, o) => n + o.stemmen.length, 0),
          opties: p.poll.opties.map((o, i) => ({ tekst: o.tekst, stemmen: o.stemmen.length, mijn: o.stemmen.includes(sess.key) })),
          gestemd: p.poll.opties.some(o => o.stemmen.includes(sess.key))
        } : null,
        // folder (digitale brochure): titel, foto's en producten/hoogtepunten
        folder: p.folder ? { titel: p.folder.titel, fotos: p.folder.fotos || [], items: p.folder.items || [] } : null
      };
    });
    const state = { user: { ...persona, tier: sess.tier, lidmaatschap: lidmaatschap.voorSessie(sess) },
      posts, creatorCredit: 0, creatorLikes: 0, lang };
    // Ook gratis gebruikers (zonder pas) mogen solliciteren en hun sollicitaties
    // met status terugzien; de rest van het ledenpaneel blijft voor leden.
    state.myApplications = myApplications(sess.key);
    // Factuurinzage en betaalherstel zijn niet afhankelijk van een betaalde pas.
    // Het account bepaalt het dossier; een anonieme gast krijgt nooit demo-inhoud.
    const md = sess.account ? (accounts.getMemberState(sess.account.id) || memberTemplate())
      : (sess.tier !== 'guest' ? db.data : null);
    state.invoices = md ? facturenVoor(md, sess.tier, lang) : [];
    if (sess.tier !== 'guest') {
      // Echte accounts hebben hun eigen boekingen/betalingen; demo-sessies delen
      // de vaste demo-inhoud.
      // facturen (afboekcode, btw, pasprijs uit de boardroom) en de reis staan in
      // ./lid/facturen.js -- inclusief waarom de prijs daar NIET hard staat
      const reis = reisVoor(md, lang);
      if (reis) state.trip = reis;
      state.creatorCredit = sess.account ? (md.creatorCredit || 0) : (db.data.creatorCredit[sess.tier] || 0);
      state.creatorLikes = sess.account ? (md.creatorLikes || 0) : (db.data.creatorLikes[sess.tier] || 0);
    }
    // Een aanvaarde gezinsbinding hoort bij het account, niet bij een betaalde
    // pas. Toon alleen de eigen bestaande bindingen/meldingen; dit verleent
    // geen nieuwe gezinsrechten en opent de productiepoort niet.
    if (sess.account) {
      const gekoppeld = rtf.gekoppeldeGezinnen(sess.account.id);
      const meldingen = md.foundationMeldingen || [];
      if (sess.tier !== 'guest' || gekoppeld.length || meldingen.length) state.foundation = { gekoppeld, meldingen };
    }
    if (sess.account || sess.tier !== 'guest') {
      // Ook een gratis account ziet de eigen leeftijd en groep. De opgeslagen
      // datum kan nog zelf opgegeven zijn: dit is geen verificatie of toegangsrecht.
      // Betaalde demo-persona's behouden hun bestaande geboortedatumbron.
      const lft = leeftijdVan(sess.account ? (md.geboren || null) : geborenVan(sess));
      if (lft != null) { state.user.leeftijd = lft; state.user.leeftijdsgroep = leeftijdsgroepVan(lft); }
    }
    return state;
  }

  // De sollicitaties van dit lid, over alle partners heen, nieuwste eerst.
  const myApplications = require('./sollicitatiestand').maakEigenLijst({ findSupplier,
    lijsten: () => db.data.applications, chats: () => db.data.applyChats });

  // memberTemplate gaat mee naar buiten: server.js heeft dezelfde lege
  // startinhoud nodig vóór deze fabriek draait (hoisted), en twee bestanden die
  // hetzelfde bedoelen horen niet twee keer te beslissen wat "leeg" is.
  return { hasContact, addContact, canEngage, engageError, registerContact, stateFor, myApplications,
    memberTemplate, eersteBijdrageFactuur, ledenInhoudVan };
}

module.exports = { maakLid };
