'use strict';

/* Interne zakelijke commit, geen HTTP-route of autorisatie uit clientvelden.
   De bestaande identiteit, WorkOS-poort en typed opslag blijven eigenaar.
   De callback gebruikt uitsluitend g.w en g.l uit deze werkkopie, is synchroon
   en regelt zelf het domeinplan en de bevestiging. Niet gebruiken voor een
   uitvoerder die andere collecties leest of externe effecten veroorzaakt. */
module.exports = (sctx, identiteit, bewerkCollectie, experienceOpslag) => async (req, werk) => {
  if (!identiteit.productie || typeof bewerkCollectie !== 'function')
    throw new Error('De autoritatieve zakelijke collectiecommit is niet beschikbaar.');
  const sessie = req.session;
  // De bestaande auth-middleware levert deze actuele sessie-/boardroomcheck
  // al voor wachtende documenthandelingen. Gebruik dezelfde resolver ook hier.
  const sessieGeldig = () => typeof req.documentAuthority !== 'function' || req.documentAuthority();
  if (!sessie || !/^user-\d+$/.test(sessie.key || '') || !sessie.account ||
      !sctx.kern.accounts.isActief(sessie.account) || !sessieGeldig())
    return { status: 401, body: { error: 'Een actueel persoonlijk RTG-account is vereist.' } };
  if (experienceOpslag && typeof experienceOpslag.metWortel !== 'function')
    throw new TypeError('De bestaande Experience-opslageigenaar is vereist.');
  const vorm = { tenants: 'kaart', werkruimtes: 'kaart',
    ...(experienceOpslag ? { experiencePlatform: 'kaart' } : {}) };
  return bewerkCollectie(vorm, waarden => {
    const uitvoeren = () => {
      let status = 200, body;
      const antwoord = { set() {}, status(n) { status = n; return this; },
        json(b) { body = b; return this; } };
      identiteit.metCollectieContext(req, antwoord, waarden, gebonden => {
        // Ook na wachten op de opslaggrendel moet het account nog geldig zijn.
        if (!sctx.kern.accounts.isActief(sessie.account) || !sessieGeldig())
          return antwoord.status(401).json({ error: 'Het persoonlijke RTG-account is niet meer actief.' });
        const g = sctx.werkPoort(gebonden, antwoord); if (!g) return;
        if (g.directie || g.l.rtgKey !== sessie.key)
          return antwoord.status(403).json({ error: 'Deze werkruimtecontext hoort niet bij uw account.' });
        const uit = werk(g, gebonden);
        if (uit === undefined || (uit && typeof uit.then === 'function')) {
          if (uit && typeof uit.catch === 'function') uit.catch(() => {});
          throw new TypeError('De zakelijke commit vereist een synchrone uitkomst.');
        }
        body = uit;
      });
      if (body === undefined) throw new Error('De zakelijke commit heeft geen uitkomst.');
      return { status, body };
    };
    // Het bewijs blijft eigendom van Experience. Zijn bestaande geïsoleerde
    // wortel deelt nu dezelfde commit als het zakelijke effect en het quotum.
    return experienceOpslag ? experienceOpslag.metWortel(waarden.experiencePlatform, uitvoeren) : uitvoeren();
  }, { duurzaam: true });
};
