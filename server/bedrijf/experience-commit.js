'use strict';
const verzoek = require('../db/verzoekcontext');
const { vakStand } = require('../db/verzoekvak');

// De bestaande resolver blijft eigenaar; een wachtende handeling mag niet
// stil overschakelen naar een andere sessie of een nieuwe resolver.
function bindBevoegdheid(req) {
  const sessie = req.session, account = sessie?.account, key = sessie?.key;
  const authority = req.documentAuthority;
  let gesloten = false;
  return () => {
    try {
      gesloten ||= !sessie || req.session !== sessie || sessie.account !== account || sessie.key !== key ||
        typeof authority !== 'function' || req.documentAuthority !== authority || authority() !== true;
    } catch (_) { gesloten = true; }
    return !gesloten;
  };
}

/* Interne zakelijke commit, geen HTTP-route of autorisatie uit clientvelden.
   De bestaande identiteit, WorkOS-poort en typed opslag blijven eigenaar.
   De callback gebruikt uitsluitend g.w en g.l uit deze werkkopie, is synchroon
   en regelt zelf het domeinplan en de bevestiging. De betaalstap bindt haar
   Concern-beleid aan dezelfde transactie. Geen externe effecten in de callback. */
module.exports = (sctx, identiteit, bewerkCollectie, experienceOpslag, concernBeleid, extraCollecties = {}) => async (req, werk) => {
  if (!identiteit.productie || typeof bewerkCollectie !== 'function')
    throw new Error('De autoritatieve zakelijke collectiecommit is niet beschikbaar.');
  const sessie = req.session;
  // De bestaande auth-middleware levert deze actuele sessie-/boardroomcheck
  // al voor wachtende documenthandelingen. Gebruik dezelfde resolver ook hier.
  const sessieGeldig = bindBevoegdheid(req);
  if (!sessie || !/^user-\d+$/.test(sessie.key || '') || !sessie.account ||
      !sctx.kern.accounts.isActief(sessie.account) || !sessieGeldig())
    return { status: 401, body: { error: 'Een actueel persoonlijk RTG-account is vereist.' } };
  if (experienceOpslag && typeof experienceOpslag.metWortel !== 'function')
    throw new TypeError('De bestaande Experience-opslageigenaar is vereist.');
  // Alleen interne domeinmontage mag bronnen toevoegen. De vaste gezags- en
  // bewijsvormen zijn geen uitbreidingspunt, ook niet met hetzelfde type.
  if (['tenants', 'werkruimtes', 'concern', 'experiencePlatform'].some(k => Object.hasOwn(extraCollecties, k)))
    throw new TypeError('Extra collecties mogen de vaste zakelijke commitvorm niet vervangen.');
  const vorm = { ...extraCollecties, tenants: 'kaart', werkruimtes: 'kaart',
    ...(experienceOpslag ? { experiencePlatform: 'kaart' } : {}),
    ...(concernBeleid ? { concern: 'kaart' } : {}) };
  if (concernBeleid && typeof concernBeleid !== 'function')
    throw new TypeError('De bestaande Concern-beleidsbinding is vereist.');
  // Een vroege PG-commit werkt op de gedeelde basis en laat daarna haar
  // requestvakken los. Zij mag dus nooit onbevestigd werk daarin overschrijven.
  const context = verzoek.huidige();
  const eisSchoneVakken = () => {
    if (context?.open && Object.keys(vorm).some(k => vakStand(context, k, {}).gewijzigd))
      throw Object.assign(new Error('Bevestig het lopende werk vóór deze afzonderlijke zakelijke stap.'),
        { code: 'WERKCONTEXT_ONBEVESTIGD', status: 409 });
  };
  eisSchoneVakken();
  return bewerkCollectie(vorm, waarden => {
    // Ook wijzigingen terwijl we op het bestaande opslag-/PG-slot wachtten.
    eisSchoneVakken();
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
        const uit = werk(g, gebonden, waarden);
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
    const metConcern = () => concernBeleid ? concernBeleid(waarden.concern, uitvoeren) : uitvoeren();
    return experienceOpslag ? experienceOpslag.metWortel(waarden.experiencePlatform, metConcern) : metConcern();
  }, { duurzaam: true });
};

module.exports.bindBevoegdheid = bindBevoegdheid;
