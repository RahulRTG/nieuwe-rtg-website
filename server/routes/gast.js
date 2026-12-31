/* Domein "gast": RTG Hospitality Guest OS -- de gastkant van de horecatoren.

   WAT DIT WEL EN NIET IS. De Horeca OS (routes/supplier/horeca/) is compleet
   voor de ZAAK: veertien modules, dertien verkoopkanalen, een rekening die
   blijft leven. Wat er niet was, is een deur voor de gast: elke poort zat achter
   supplierAuth, dus de rekenlaag kende wel een kanaal `qr` maar niemand kon er
   vanaf een telefoon bij. Deze laag is die deur -- en uitdrukkelijk NIET een
   tweede horecasysteem. De rekening waar een gast op bestelt is dezelfde rij in
   dezelfde opslag die de bediening op haar scherm ziet.

   De accountdeur blijft voor bestaande gastcontexten gelden. De opdracht van
   20 december 2026 voegt alleen de manageruitgegeven diner-tafel-QR toe:
   accountloos, met een eigen tijdelijke deelnemer en actuele QR-binding.
   Een meegekomen accountcredential wordt altijd gecontroleerd. Een betaalde
   rekening opent alleen het eigen bestaande bewijs, geen nieuwe opdracht.

   DE HORECA-KERN WORDT HIER OPNIEUW OPGEBOUWD en dat is geen tweede waarheid:
   kern/horeca.js is een fabriek zonder eigen geheugen die alles uit db.data
   haalt. De opslag is een plek. Het alternatief -- de instantie van het
   leveranciersdomein lenen -- zou betekenen dat de gastkant omvalt zodra een
   proces met RTG_DOMAINS zonder supplier draait. */
'use strict';

const envelop = require('../opzet/envelop');

module.exports = (kern) => {
  const { db, save, crypto, schoon } = kern;

  const horeca = require('../kern/horeca')(kern);
  const regelbouw = require('../kern/horeca/regel')({ schoon, horeca });
  const beleid = require('../kern/gast/beleid')({ horeca });
  const sessie = require('../kern/gast/sessie')({ db, save, crypto, schoon, horeca });
  const orderlaag = require('../kern/gast/order')({ save, schoon, horeca, regelbouw, beleid });
  const verdeling = require('../kern/gast/verdeling')({ save, horeca, orderlaag });
  const betaallaag = require('../kern/gast/betalen')({ save, schoon, horeca, beleid, orderlaag, verdeling,
    naBetaald: (code, rek) => kern.rtgEten.lus.voorraad.boekRekeningAf(rek, kern.findSupplier(code)) });
  const afrekenlaag = Object.assign({}, verdeling, betaallaag);

  /* De poort. Hij doet drie dingen tegelijk en dat is met opzet: een handler
     die zelf de sleutel moet opzoeken, is een handler die het een keer vergeet.
     Wat hier langskomt heeft altijd een zaak, een rekening en een deelnemer.
     Alleen de betaalroute mag een betaalde rekening bereiken om de bestaande
     ontvangst te lezen; alle andere routes vereisen een open rekening. */
  const dinerRoutes = new Set(['kaart', 'concierge', 'bestel', 'rekening', 'waarom',
    'verdeel', 'fooi', 'betaal', 'logboek', 'band', 'verzoek/soorten', 'verzoek', 'verzoek/intrekken']
    .map(p => '/api/gast/' + p));
  function gastInstap(req, res, next) {
    // Ook een lege header of een verkeerd schema is een aangeboden credential.
    // Cookies zijn hier geen accountauth; voorkeurcookies veranderen de deur niet.
    req.gastAccount = false;
    if (req.get('authorization') !== undefined)
      return kern.auth(req, res, () => { req.gastAccount = true; next(); });
    next();
  }
  function gastAuth(req, res, next) { gastInstap(req, res, () => tafelSleutel(req, res, next)); }
  function tafelSleutel(req, res, next) {
    // De RTG-router zet routePatroon vanuit de gematchte laag, niet uit de clientbody.
    const betaalbewijs = req.routePatroon === '/api/gast/betaal';
    const sleutel = (req.body || {}).sleutel;
    const gevonden = sessie.herken(sleutel, { betaalbewijs });
    if (!gevonden) return res.status(401).json({
      error: 'Deze tafelsessie is niet meer geldig. Scan de QR op tafel opnieuw.', code: 'sessie-weg' });
    const rekening = gevonden.rekening, deelnemer = gevonden.deelnemer, zaakcode = gevonden.zaakcode;
    if (deelnemer.account && !req.gastAccount)
      return res.status(401).json({ error: 'Log in met het account dat aanschoof.', code: 'account-nodig' });
    if (deelnemer.account && deelnemer.account !== naad.handleVan(req.session))
      return res.status(403).json({ error: 'Deze tafelsessie hoort bij een ander account. Scan de QR en schuif zelf aan.', code: 'ander-account' });
    if (!deelnemer.account && (deelnemer.gastToegang !== 'diner-tafel' || !dinerRoutes.has(req.routePatroon)))
      return res.status(403).json({ error: 'Deze handeling hoort niet bij accountloos Diner.', code: 'gast-scope' });
    req.gast = gevonden;
    const actor = { nr: deelnemer.nr, hash: deelnemer.hash, handle: deelnemer.handle, account: deelnemer.account,
      scope: JSON.stringify([deelnemer.gastToegang, deelnemer.plekbewijs]) };
    const pad = req.routePatroon, accountControle = req.gastAccount;
    req.gastToegang = () => {
      try {
        if (accountControle && (typeof req.lidAuthority !== 'function' || !req.lidAuthority(pad))) return false;
        const actueel = sessie.herken(sleutel, { betaalbewijs });
        return !!actueel && actueel.zaakcode === zaakcode && actueel.rekening === rekening && actueel.deelnemer === deelnemer &&
          ['nr', 'hash', 'handle', 'account'].every(k => actor[k] === deelnemer[k]) &&
          actor.scope === JSON.stringify([deelnemer.gastToegang, deelnemer.plekbewijs]);
      } catch (_) { return false; }
    };
    /* De actor is hier een TAFEL en geen persoon, en dat is juist -- een gast
       hoeft zich niet te identificeren om te bestellen. De envelop zegt dat
       met zoveel woorden ('anoniem'), zodat een handeling die wel een persoon
       eist er verderop iets mee kan in plaats van er per ongeluk een aan te nemen. */
    envelop.zet(req, { soort: 'tafel', id: rekening.id + ':' + deelnemer.nr,
      identiteit: 'anoniem',
      tenantSoort: 'zaak', tenantId: zaakcode });
    if (req.idemNaToegang) return req.idemNaToegang(req.gastToegang, next);
    next();
  }

  const stuur = (res, r) => (r && r.error)
    ? res.status(r.status || 400).json({ error: r.error, code: r.code || null, item: r.item, rails: r.rails })
    : res.json(r);

  /* De gastkant heeft de folio-laag nodig om op de kamer te kunnen boeken, en
     die wordt LATER gemount (leveranciersdomein). Daarom een doorgeefluik dat
     de kern pas op het moment van aanroepen bevraagt -- net als betalen.js
     doet. Hem hier vastpakken zou een undefined opleveren die pas maanden later
     opvalt, bij de eerste gast die op zijn kamer wil boeken. */

  /* Lezen of er een gastrekening op een kamer staat -- de grendel onder
     roomservice. Dit loopt NIET via de kern maar via kern/horeca/foliolaag.js,
     en dat is een les die geld kostte: folio.js zet zijn `folioVan` op de
     ctx-kopie van het leveranciersdomein, dus de echte kern krijgt hem nooit en
     dit domein kan er niet bij. Een rekensom die twee domeinen nodig hebben,
     hoort in de kern en niet op een eigenschap die een van de twee toevallig
     zet. */
  const { folioVan, boek: folioBoek } = require('../kern/horeca/foliolaag')({ horeca, save, schoon });

  /* De klantnaad: hoe een ledensessie een handle op een rekening wordt. Stond
     woordelijk in twee routebestanden; zie kern/gast/naad.js voor wat er
     misgaat als die twee uiteenlopen. */
  const naad = require('../kern/gast/naad')();
  /* De verzoeken: wat een gast VRAAGT in plaats van bestelt. Bewust een eigen
     laag naast de orderlaag -- een verzoek kost niets en zet niets op de
     rekening, en die grens moet in de code staan en niet in een afspraak. */
  const verzoeklaag = require('../kern/gast/verzoek')({ save, schoon, horeca });

  /* Buiten de deur: bezorgen en afhalen. Andere naad (de ledensessie in plaats
     van de tafel-QR), dezelfde rekening eronder. */
  const buitenshuis = require('../kern/gast/buitenshuis')({ save, schoon, crypto, horeca, naad });
  const bezorglaag = require('../kern/horeca/bezorglaag')({ save, horeca, haversine: kern.haversine });
  const foodcourtlaag = require('../kern/gast/foodcourt')({ db, save, schoon, crypto, horeca, orderlaag, buitenshuis, naad });

  /* De polslaag: hoe druk en hoe luid het NU is, uit drie bronnen die
     gescheiden blijven. Dezelfde fabriek als aan de leverancierskant -- de
     opslag zit in db.data.horeca[code].pols, dus dit is een tweede lezer en
     geen tweede waarheid. */
  const polslaag = require('../kern/horeca/pols')({ save, schoon, horeca });

  const ctx = Object.assign({}, kern, { horeca, beleid, sessie, orderlaag, afrekenlaag,
    buitenshuis, bezorglaag, foodcourtlaag, polslaag, naad, verzoeklaag, gastAuth, stuur, folioBoek, folioVan });
  require('./gast/tafel')(ctx, gastInstap);     // de QR, aanschuiven, de kaart en het beleid
  require('./gast/bestellen')(ctx); // bestellen, de rekening lezen, waarom-vragen
  require('./gast/afrekenen')(ctx); // verdelen, fooi, betalen
  require('./gast/bezorgen')(ctx);  // bezorgen en afhalen vanaf de ledenapp
  require('./gast/club')(ctx);      // polsbandtegoed en minimum spend
  require('./gast/foodcourt')(ctx); // een mandje bij meer loketten tegelijk
  require('./gast/eten')(ctx);      // zoeken, ontdekken, Concierge en de relatielaag
  require('./gast/pols')(ctx);      // hoe druk het nu is, en zelf melden vanaf de tafel
  require('./gast/verzoek')(ctx);   // iets vragen: bediening, de rekening, iets dat niet goed is
};
