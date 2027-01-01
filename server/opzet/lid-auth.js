/* De ledenpoort: sessie, eigen boardroom, contractstand en bezitsbewijs
   gaan vooraf aan envelop en verzoektoerekening. De opbouw van de registraties
   is apart; deze poort krijgt alleen de functies waarmee zij toegang beoordeelt. */
'use strict';
const envelop = require('./envelop');
const kostenhaak = require('../kern/kosten/haak');
const lidpoort = require('../kern/commercie/lidpoort');
module.exports = ({ DEMO, PERSONAS, accounts, resolveSession, lidBoardUit, lidPadFunctie,
  contractStandVoor, bezitsbewijs, dirTouch, sociaalDicht = () => null }) => {
  return function auth(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  /* AFMELDEN MAG ELKE SESSIE, ook een werksessie (kassa, leverancier, kantoor): de
     drager trekt precies die ene in (besluit eigenaar, 29 december 2026). Bewust in een
     eigen kop: als Authorization blijft een werksleutel op elk ledenadres geweigerd. */
  const af = req.path === '/api/logout' && !token ? req.get('rtg-meld-af') : null;
  if (af && resolveSession(af)) { req.meldAf = af; return next(); }
  const sess = resolveSession(token);
  if (!sess) return res.status(401).json({ error: 'Niet ingelogd.' });
  // Alleen leden-sessies horen hier: een echt account, of een demo-pas met een
  // bekende persona-tier. Leverancier- en kantoor-sessies (met een eigen auth
  // en zonder tier) worden geweigerd i.p.v. verderop de ledengids te laten
  // crashen op een ontbrekende codenaam.
  if (!sess.account && !PERSONAS[sess.tier]) return res.status(401).json({ error: 'Niet ingelogd als lid.' });
  // Buiten de demo is een persona zonder account geen lid (eigenaarsbesluit
  // 19 oktober 2026): ook een oude sessie uit de sessiebak komt hier niet door.
  if (!sess.account && !DEMO) return res.status(401).json({ error: 'Niet ingelogd als lid.', accountNodig: true });
  const sessieKey = sess.key, sessiePas = sess.tier;
  req.session = sess;
  if (/^\/api\/(bestanden\/drop\/|link\/(?:los$|cap\/)|toestemming(?:\/|$))/i.test(req.path))
    req.documentSessionBinding = require('node:crypto').createHash('sha256').update(token).digest('hex');
  // Handhaving van de eigen boardroom: heeft het lid (of, via de kind-sleutel,
  // de ouder) deze functie uitgezet, dan gaat de API ook echt dicht. Alles staat
  // standaard aan, dus dit raakt pas iets zodra iemand bewust iets omzet.
  const _fid = lidPadFunctie(req.path);
  if (_fid && sess.key && lidBoardUit(sess.key, _fid)) {
    return res.status(403).json({ error: 'Deze functie staat uit in je boardroom.', functieUit: _fid });
  }
  // De sociale rust blijft ook na een asynchrone controle van kracht.
  const rust = sociaalDicht(sess.key, req.path);
  if (rust) return res.status(403).json(rust);
  /* Contractstand begrenst de betaalde pas. Lees vóór de asynchrone
     bezitscontrole; de actuele stand wordt bij voortzetting opnieuw getoetst. */
  try {
    const cs = contractStandVoor(sess);
    if (cs) {
      sess.contractStand = cs;
      /* A-P1-03: een voorbije overeenkomst zet DEZE sessie op de basislaag. Server-
         side en per verzoek: geen uitlog nodig, en het token zelf verandert niet.
         req.session wordt een kopie, zodat een gedeeld sessieobject niet muteert. */
      if (lidpoort.afgedwongen(cs)) {
        req.session = Object.assign({}, sess, { tier: lidpoort.BASIS_TIER, tierVoorContract: sess.tier,
          contractGeeindigd: cs.stand === lidpoort.STAND.GEEINDIGD, contractOnbekend: cs.stand === lidpoort.STAND.ONBEKEND });
        res.set('RTG-Contract', cs.stand === lidpoort.STAND.ONBEKEND ? 'onbekend' : 'geeindigd');
      }
      /* NIET-AFGEDWONGEN STAAT OP HET ANTWOORD, want een regel die niets doet en
         dat niet zegt, is over een half jaar een regel waarvan niemand weet of hij
         aanstaat. `append` en niet `set`: de bezitsbewijstak hieronder zet dezelfde
         kop, en twee regels die beide niet afdwingen horen beide zichtbaar te
         blijven -- een kop die er stil een van weggooit is dezelfde fout als twee
         uitkomsten op een hoop. */
      if (cs.bezwaar && !lidpoort.afgedwongen(cs)) res.append('RTG-Niet-Afgedwongen', cs.regel);
    }
  } catch (e) {
    /* A-P1-03: deze tak mocht stil doorlaten. Een betalende pas waarvan niet
       vast te stellen is of zijn afspraak loopt, krijgt dit verzoek de
       basislaag -- de gratis app blijft werken, betaald werk niet. */
    if (lidpoort.afgedwongen(lidpoort.onbekend(sess.tier, 'storing in de contractpoort'))) {
      req.session = Object.assign({}, sess, { tier: lidpoort.BASIS_TIER, tierVoorContract: sess.tier, contractOnbekend: true });
      try { res.set('RTG-Contract', 'onbekend'); } catch (e2) { /* de kop is extra */ }
    }
  }
  // Een interne domeinactie kan na een opslag- of betaalwacht opnieuw toetsen.
  // De oorspronkelijke identiteit blijft vast, ook bij een gedeeld demo-object.
  const accountId = sess.account?.id ?? null, verzoekPad = req.path;
  const codenaam = sess.account?.codename ?? PERSONAS[sessiePas]?.codename ?? null;
  const verzoekPas = req.session.tier;
  req.lidAuthority = pad => {
    if (typeof pad !== 'string' || !pad.startsWith('/api/')) return false;
    try {
      const current = resolveSession(token);
      if (!(current && current.key === sessieKey && current.tier === sessiePas &&
        (current.account?.id ?? null) === accountId &&
        (current.account?.codename ?? PERSONAS[current.tier]?.codename ?? null) === codenaam &&
        (current.account || (DEMO && PERSONAS[current.tier] && current.tier !== 'guest')))) return false;
      let stand;
      try { stand = contractStandVoor(current); }
      catch (_) { stand = lidpoort.onbekend(current.tier, 'storing in de contractpoort'); }
      const actuelePas = lidpoort.afgedwongen(stand) ? lidpoort.BASIS_TIER : current.tier;
      return actuelePas === verzoekPas &&
        !sociaalDicht(sessieKey, verzoekPad) && !sociaalDicht(sessieKey, pad) &&
        !lidBoardUit(sessieKey, lidPadFunctie(verzoekPad)) &&
        !lidBoardUit(sessieKey, lidPadFunctie(pad));
    } catch (_) { return false; }
  };
  // The document adapter binds the original route, never a later req.path.
  req.documentAuthority = () => req.lidAuthority(verzoekPad);
  if (sess.account) {
    const ref = accounts?.maakSessiereferentie?.(token);
    req.documentAuthority.ververs = () => ref?.accountId === accountId && accounts.controleerSessiereferentie(ref);
  }
  /* Bezitsbewijs is asynchroon; verder() herleest daarna de sessie.
     Naamdeling eist bewijs ook wanneer de algemene stand schaduw is.
     Een storing in deze laag weigert ieder zwaar verzoek. */
  if (bezitsbewijs.zwaarPad(req.path)) {
    bezitsbewijs.controleer({ sess, methode: req.method, pad: req.path,
      kop: req.get('rtg-bezitsbewijs') || null,
      stand: req.path.startsWith('/api/member/naam/delen/') ? 'verplicht' : undefined })
      .then(uit => {
        if (uit.stand === 'geweigerd') return res.status(uit.code || 401).json({ error: uit.reden, bezitsbewijs: 'vereist' });
        if (uit.nietAfgedwongen) res.append('RTG-Niet-Afgedwongen', 'bezitsbewijs');
        verder();
      })
      /* A-P1-04: een storing in de bewijslaag laat een ZWAAR pad niet door. */
      .catch(() => res.status(503).json({ error: 'Het bezitsbewijs kon niet worden gecontroleerd; er is niets uitgevoerd.', bezitsbewijs: 'storing' }));
    return;
  }
  return verder();

  function verder() {
  /* Tijdens de asynchrone bewijscontrole kunnen sessie en boardroom wijzigen.
     Een geldige handtekening houdt een ingetrokken recht niet in leven. Vergelijk
     met de gelezen waarden, ook wanneer de sessiebak hetzelfde object bijwerkt. */
  const actueel = resolveSession(token);
  if (!actueel || actueel.key !== sessieKey || actueel.tier !== sessiePas) {
    return res.status(401).json({ error: 'Je sessie is gewijzigd of ingetrokken. Probeer opnieuw.' });
  }
  if (_fid && lidBoardUit(sessieKey, _fid)) {
    return res.status(403).json({ error: 'Deze functie staat uit in je boardroom.', functieUit: _fid });
  }
  /* DE ENVELOP (server/opzet/envelop.js). Additief: req.session blijft precies
     wat hij was, hier komt alleen de canonieke vorm bij zodat een teller, een
     rem of een bonnetje niet zeven vormen hoeft te kennen. `capability` draagt
     de functie-id uit de boardroom -- de enige plek in dit huis waar een
     poortwachter vandaag al een RECHT kent en geen rol. */
  envelop.zet(req, { soort: 'lid', id: sess.key || null, rol: sess.tier || null,
    capability: _fid || null });
  dirTouch(sess);
  /* WIE DRAAGT DE KOSTEN VAN DIT VERZOEK -- één keer, op het keelgat van elke
     leden-route; verderop vindt alles de eigenaar in de async-context
     (kern/kosten/haak.js). Het verzoek telt mee, anders leest een gebruiker die
     nooit met de AI praat als kosteloos. */
  const drager = kostenhaak.drager('lid', sess.key);
  kostenhaak.verzoek({ drager, pas: sess.tier });
  require('./kritiekspoor').poort(req, res, sess.key, () => {
    // Duurzame audit kan wachten. Een oude toegang blijft niet geldig tot na
    // die wacht: controleer opnieuw voordat de domeinhandeling begint.
    let geldig = false;
    try {
      const nu = resolveSession(token);
      geldig = sessiePas === 'guest' && accountId === null
        ? !!nu && nu.key === sessieKey && nu.tier === sessiePas
        : req.documentAuthority();
    } catch (_) { geldig = false; }
    if (!geldig) return res.status(401).json({ error: 'Je sessie of bevoegdheid is gewijzigd of ingetrokken.' });
    return kostenhaak.binnen(drager, next, sess.tier, 'sessie');
  });
  }
}

};
