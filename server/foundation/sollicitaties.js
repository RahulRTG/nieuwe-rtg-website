/* RTFoundation-sollicitaties: de server (routes/member/werk.js) handelt het
   echte solliciteren af (bij de partner), maar controleert eerst hier of het
   gezin-token klopt en bewaart daarna een verwijzing bij het gezin, zodat de
   sollicitant in de app zijn eigen sollicitaties met live status terugziet.
   Gemount vanuit foundation.js op de gedeelde context. */
const { isOpen, houdOpen } = require('../kern/sollicitatiestand');
const { zelfstandig } = require('../lib/leeftijd');
module.exports = (ctx) => {
  const { router, db, save, nu, G, profielVan, familieVan, isGast, ensureCodenaam, rtfHandle, isBeschermd, groepVan, gezinstoken } = ctx;

  function verifieerProfiel(code, token, foundation) {
    const gezinnen = foundation === undefined ? undefined : foundation.gezinnen;
    if (foundation !== undefined && (!gezinnen || typeof gezinnen !== 'object' || Array.isArray(gezinnen))) return null;
    const g = (gezinnen || G())[String(code || '').toUpperCase()];
    if (!g) return null;
    const p = profielVan(g, token, gezinnen);
    if (!p) return null;
    if (!isGast(p)) ensureCodenaam(p);
    const h = gezinstoken?.zoek(g, token);
    const authenticatie = h?.p === p ? h.authenticatie : null;
    return { g, p, authenticatie, gast: isGast(p), handle: rtfHandle(g.code, p.id), codenaam: p.codenaam, kind: p.rol === 'kind' && !zelfstandig(p), beschermd: isBeschermd(p), groep: groepVan(p), beheerder: p.rol === 'beheerder' };
  }
  const vindBij = (x) => ((db.data.applications && db.data.applications[x.supplierCode]) || []).find(y => y.id === x.appId);
  function bewaarSollicitatie(code, profielId, ref) {
    const g = G()[String(code || '').toUpperCase()];
    if (!g) return false;
    if (!Array.isArray(g.sollicitaties)) g.sollicitaties = [];
    g.sollicitaties.unshift(Object.assign({ profielId, at: nu() }, ref));
    g.sollicitaties = houdOpen(g.sollicitaties, 100, x => isOpen(vindBij(x))); // wat nog open is, valt er nooit uit
    save();
    return true;
  }
  // heeft dit profiel al op deze vacature gesolliciteerd?
  function alGesolliciteerd(code, profielId, vacatureId) {
    const g = G()[String(code || '').toUpperCase()];
    if (!g || !Array.isArray(g.sollicitaties)) return false;
    return g.sollicitaties.some(s => s.profielId === profielId && s.vacatureId === vacatureId && (vindBij(s) || {}).status !== 'ingetrokken');
  }
  // de eigen sollicitaties van het ingelogde profiel, met de actuele status uit de
  // partneradministratie (db.data.applications).
  router.post('/gezin/sollicitaties', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const lijst = (s.g.sollicitaties || []).filter(x => x.profielId === s.p.id).map(x => {
      let status = 'nieuw';
      const a = vindBij(x);
      if (a) status = a.status; else if (x.appId) status = 'onbekend';
      const chat = (db.data.applyChats && db.data.applyChats[x.appId]) ? x.appId : null;
      /* De uitnodiging om je plek in te nemen, alleen voor wie zelf solliciteerde
         (de lijst hierboven is al gefilterd op het eigen profiel) en alleen zolang
         de sollicitatie op aangenomen staat. Claimen gebeurt met een eigen
         RTG-account langs /api/werving/verbind; die weg is eenmalig. */
      const plek = a && a.status === 'aangenomen' && a.plek && a.plek.link ? { link: a.plek.link } : null;
      return { id: x.appId || null, bedrijf: x.bedrijf, func: x.func, land: x.land || null, landNaam: x.landNaam || null, at: x.at, status, chatId: chat, plek };
    });
    res.json({ sollicitaties: lijst });
  });

  return { verifieerProfiel, bewaarSollicitatie, alGesolliciteerd };
};
