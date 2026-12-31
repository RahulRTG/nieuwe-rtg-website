'use strict';
// Alle mutaties delen de bestaande collectiepoort met Vakwerk. De callback
// leest verse bronnen en controleert gezag ook bij een herhaalde opdracht.
const opslagfout = require('../../lib/opslagfout');
module.exports = (ctx, kernAanvragen) => {
  const api = kernAanvragen(ctx), seinen = require('./aanvraagseinen')(ctx, api);
  function schrijf(naam, args, opties) {
    if (typeof ctx.bewerkCollectie !== 'function') return { status: 503, error: 'De aanvraagopslag is niet beschikbaar.' };
    // Een fout uit het domein zelf blijft een fout; een commit zonder
    // bevestiging is een antwoord (503) en geen serverstoring.
    let domeinfout;
    const onbevestigd = e => {
      if (domeinfout && domeinfout.e === e) throw e;
      console.warn('[mall-aanvraag] de duurzame commit is onbevestigd:', opslagfout.logcode(e));
      return opslagfout.onzeker();
    };
    const werk = w => {
      if (opties?.actueel?.() !== true) return { status: 403, error: 'Uw bevoegdheid is niet meer geldig.' };
      if (naam === 'zaakActie') {
        const s = w.suppliers.find(x => x.code === args[0].code);
        if (!s) return { status: 403, error: 'De zaak is niet meer beschikbaar.' };
        args[0] = s;
      }
      return kernAanvragen({ ...ctx, db: { data: w } })[naam](...args);
    };
    try {
      const uit = ctx.bewerkCollectie({ mallAanvragen: 'lijst', vakOffertes: 'lijst', suppliers: 'lijst' }, w => {
        try { return werk(w); } catch (e) { domeinfout = { e }; throw e; }
      }, { duurzaam: true });
      const na = r => seinen.na(naam, args, r);
      return uit && typeof uit.then === 'function' ? uit.then(na, onbevestigd) : na(uit);
    } catch (e) { return onbevestigd(e); }
  }
  api.plaats = (key, naam, data, opties) => schrijf('plaats', [key, naam, data, opties], opties);
  api.lidActie = (key, id, actie, data, beleid, opties) => schrijf('lidActie', [key, id, actie, data, beleid], opties);
  api.zaakActie = (s, id, actie, data, beleid, opties) => schrijf('zaakActie', [s, id, actie, data, beleid], opties);
  api.sluit = (key, id, data, beleid, opties) => api.lidActie(key, id, 'sluit', data, beleid, opties);
  api.kies = (key, id, code, data = {}, beleid, opties) => api.lidActie(key, id, 'kies', { ...data, code }, beleid, opties);
  api.reageer = (s, id, data, beleid, opties) => api.zaakActie(s, id, 'reageer', data, beleid, opties);
  api.kantoorbeeld = seinen.kantoorbeeld; api.verloop = seinen.verloop;
  ctx.aanvragen = api;
  return { mallAanvragen: api };
};
