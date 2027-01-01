/* RTFoundation (deelmodule): WAT EEN BEHEERDER NIET MEER MAG MET HET PROFIEL VAN EEN ANDER
   (./gezinachttien.js). Wachters voor de gezinsroutes, dus geen tweede route.

   - Vanaf 18: niets. Dat hoort alleen wie een sessie in dit gezin heeft; een ander loopt door naar de
     route zelf en krijgt daar hetzelfde antwoord als bij een profiel dat niet bestaat.
   - DAARVOOR: de achttiende verjaardag niet wegtypen. De datum verbeteren mag, maar wat er stond
     blijft op het profiel (`geborenWas`), zodat de jongere met zijn document nog te vinden is
     (./gezinachttien-hulp.js). Was het kind volgens zo'n eerdere datum nu 18, dan verwijdert een ouder
     het profiel niet meer. Een kind 18 of ouder MAKEN kan niet, net als bij het toevoegen
     (./gezinseigenaar.js): zo zou een ouder het profiel zelf kunnen overnemen. En een kind met een
     geboortedatum houdt de rol kind, want alleen die rol wordt 18. */
'use strict';
const { zelfstandig, ooitZelfstandig } = require('../lib/leeftijd');

module.exports = ({ G, eigenVeld, gezinstoken, tokenUit, geboorteInfo, inBezwaar }) => function bewaak(router) {
  const wie = req => {
    const b = req.body || {}, g = eigenVeld(G(), String(b.code || '').toUpperCase());
    const p = g && b.profielId ? eigenVeld(g.profielen, String(b.profielId)) : null;
    return p ? { b, g, p, zelf: gezinstoken.vind(g, tokenUit(req)) } : null;
  };
  router.use(['/gezin/profiel/wijzig', '/gezin/profiel/verwijder', '/gezin/profiel/kies', '/gezin/sessie/intrek'], (req, res, next) => {
    const s = wie(req);
    if (!s || !s.zelf || !zelfstandig(s.p)) return next();
    res.status(403).json({ error: 'Dit gezinslid is 18 of ouder en beheert het eigen profiel zelf.' });
  });
  router.use('/gezin/profiel/verwijder', (req, res, next) => {
    const s = wie(req);
    if (!s || !s.zelf || s.zelf.rol !== 'beheerder') return next();
    if (inBezwaar(s.g, s.p)) return res.status(403).json({ error: 'RTG bekijkt een vraag over dit profiel. Tot het besluit kunt u het niet verwijderen. Bezwaar maken kan in Mijn gezin.' });
    if (!ooitZelfstandig(s.p)) return next();
    res.status(403).json({ error: 'Volgens een eerdere geboortedatum is dit gezinslid nu 18. Daarom kunt u dit profiel niet verwijderen. Was die datum een typfout, neem dan contact op met RTG.' });
  });
  router.use('/gezin/profiel/wijzig', (req, res, next) => {
    const s = wie(req);
    if (!s || !s.zelf || s.zelf.rol !== 'beheerder' || s.p.rol !== 'kind') return next();
    const { b, p } = s, nieuw = b.geboortedatum ? geboorteInfo(b.geboortedatum) : null;
    if (nieuw && nieuw.leeftijd >= 18) return res.status(409).json({ error: 'Wie 18 of ouder is, maakt een eigen account en vraagt daarmee de eigen ingang.' });
    if (b.rol && b.rol !== 'kind' && (p.geboren || p.geborenWas)) return res.status(409).json({ error: 'Een kind houdt deze rol. Vanaf 18 jaar is het profiel van uw kind zelf.' });
    if (p.geboren && (nieuw ? nieuw.datum !== p.geboren : b.geboortedatum === ''))
      p.geborenWas = [...new Set([...(p.geborenWas || []), p.geboren])].slice(0, 40); // de oudste valt er nooit uit
    next();
  });
  /* Het toestel van de jongere: zijn sessie opent niets meer, maar het scherm mag weten waarom en de
     overgang aanbieden (public/apps/foundation/eigen-ingang.js). */
  router.use('/gezin', (req, res, next) => { // een voorvoegsel kent geen :code (web/routing.js)
    const m = req.method === 'GET' && /^\/([A-Za-z0-9]{6})\/mij\/?$/.exec(String(req.url).split('?')[0]);
    const g = m && eigenVeld(G(), m[1].toUpperCase()), t = g && tokenUit(req);
    if (!t || gezinstoken.vind(g, t) || !gezinstoken.wijst(g, t)) return next();
    res.status(403).json({ eigenIngang: true, error: 'Je bent 18. Dit profiel is van jou en opent alleen met je eigen account.' });
  });
};
