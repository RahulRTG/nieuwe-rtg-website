'use strict';
const V = require('./praktijk-vorm');
module.exports = (sctx, factuur, poort) => {
  const { app, kern, db, praktijk, crypto } = sctx;
  const wie = require('../kern/rtmail-wie')({ db, rtmail: kern.rtmail, codenaamVan: kern.codenaamVan });
  const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const stuur = (res, r) => res.status(r.status || 200).json(r);
  function persoon(req, res, schrijf) {
    const g = poort(req, res, schrijf); if (!g) return null;
    if (!g.l.rtgKey || g.l.rtgKey !== req.session?.key) {
      stuur(res, { ...V.fout('Open RTMail met hetzelfde persoonlijke account als dit werkruimtelid.', 403), recht: 'post.eigen-account' }); return null;
    }
    const van = wie.lidAdres(req);
    if (!van) { stuur(res, { ...V.fout('Het persoonlijke RTMail-adres is niet beschikbaar.', 403), recht: 'post.eigen-account' }); return null; }
    return { g, van };
  }
  function invoer(g, van, b) {
    const s = factuur.schrijver(g); if (s.error) return s;
    const d = factuur.vind(g, b); if (d.error) return d;
    const p = V.project(g.w, b.projectId), x = V.details(g.w, p), klant = V.pak(g.w.klanten, x.klantId);
    if (!klant) return V.fout('De oorspronkelijke klantbron is niet meer beschikbaar.', 409);
    const contact = Number.isInteger(b.contactIndex) && b.contactIndex >= 0 && b.contactIndex < 20 ? klant.contacten?.[b.contactIndex] : null;
    const naar = contact?.email?.trim().toLowerCase();
    // Geen normalisatie die een fout adres stil in een ander postvak verandert.
    if (!naar || !/^[a-z0-9][a-z0-9._-]*@[a-z0-9.-]+$/.test(naar) ||
        kern.rtmail.normAdres(naar) !== naar || !kern.rtmail.ontleed(naar).binnenshuis)
      return V.fout('Kies een opgeslagen klantcontact met een intern RTMail-adres. Externe e-mail is hier nog niet aangesloten.');
    return { ...b, factuurId: d.factuur.id, verkoperCode: d.factuur.verkoper.code, actor: g.l.id, van, naar,
      contactVersie: hash({ klantId: klant.id, contact, projectId: p.id }) };
  }
  app.post('/api/bedrijf/ondernemen/factuur/herinnering/voorbeeld', kern.auth, (req, res) => {
    const p = persoon(req, res); if (!p) return;
    const b = invoer(p.g, p.van, req.body || {});
    stuur(res, b.error ? b : kern.facturatie.herinneringVoorbeeld(b));
  });
  app.post('/api/bedrijf/ondernemen/factuur/herinnering/verstuur', kern.auth, async (req, res) => {
    for (const bron of ['concern', 'ondernemingen', 'suppliers']) await db.verversVerzoekCollectie(bron, { bewaarLezing: true });
    let r;
    await kern.bijeen(() => {
      // Controleer beide identiteiten en huidige rechten vóór een oude bon.
      const p = persoon(req, res, true); if (!p) return;
      const eigen = (Object.hasOwn(req, 'body') && req.body) || {}, b = invoer(p.g, p.van, eigen); if (b.error) { r = b; return; }
      r = praktijk.wijzig(p.g, 'factuur-herinnering', eigen, () => {
        const uit = kern.facturatie.herinneringInBundel(b, kern.rtmail.stuurEenmaal);
        if (!uit.error) sctx.log(p.g.w, p.g.l, 'factuur-herinnering', b.factuurId, uit.herinnering.berichtId);
        return uit;
      });
    }, { duurzaam: true });
    if (r) stuur(res, r);
  });
  return { contacten(g, b) {
    const p = V.project(g.w, b.projectId), x = V.details(g.w, p), klant = V.pak(g.w.klanten, x.klantId);
    return (klant?.contacten || []).map((c, i) => ({ index: i, naam: c.naam, email: c.email }));
  } };
};
