/* Domein "welzijn": het gevoelsdagboek. Alleen via de RTFoundation
   (gezinscode + profieltoken), en STRIKT van het profiel zelf: gasten
   blijven erbuiten, en er bestaat bewust geen route waarmee een ander
   gezinslid het dagboek van een kind kan lezen. */
module.exports = (kern, {
  bewerkCollectie = (...a) => require('../db').bewerkCollectie(...a),
  leesFoundation = () => require('../db').db.data.foundation,
  verversFoundation = async () => {
    for (const naam of ['foundation', 'webauthn'])
      await require('../db').db.verversVerzoekCollectie(naam, { bewaarLezing:true });
  }
} = {}) => {
  const { app, rtf, welzijn } = kern;
  const eigenIdentiteit = require('../foundation/gezinsidentiteit').maak(kern);
  const { priveToegang } = require('../kern/welzijn-steun-gezag');
  const priveFout = () => ({ status:403, error:'Privé-Steun is nog niet beschikbaar voor deze sessie.' });

  /* De poort als ECHTE MIDDLEWARE en niet als aanroep binnenin. Zo staat bij
     elke route zichtbaar WELKE deur hij heeft -- voor een lezer en voor
     scripts/check.js regel 28, die het venster na de route leest en een poort
     in een wrapper dus niet ziet. De sessie reist mee op req. */
  function gezinsPoort(req, res, next) {
    const sess = req.steunLeesbron ? steunSessie(leesFoundation(), req.body || {}, req) : rtf.verifieerProfiel(req.body.code, req.body.token);
    if (!sess) return res.status(403).json({ error: 'Log opnieuw in bij je gezin.' });
    if (sess.gast) return res.status(403).json({ error: 'Het gevoelsdagboek is van de gezinsleden zelf.' });
    req.gezinslid = sess;
    next();
  }
  const stuur = (res, r) => r.error ? res.status(r.status).json(r.hoe ? { error: r.error, hoe: r.hoe, zelf: r.zelf } : { error: r.error }) : res.json(r);

  // vangnet: Express 4 vangt async-fouten niet zelf (zie routes/spellen.js)
  async function veilig(res, werk, status = 500) {
    try { stuur(res, await werk()); }
    catch (e) { res.status(status).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  }

  /* Voluit, want een opgebouwd pad ziet de schakelkast niet (scripts/check.js
     regel 45). De poort blijft op EEN plek staan -- en die poort is hier het
     hele punt: het dagboek is van het profiel zelf, gasten blijven erbuiten,
     en er bestaat bewust geen route waarmee een ander gezinslid meeleest. */
  const doe = (fn) => (req, res) => veilig(res, () => fn(req.gezinslid, req.body || {}));

  app.post('/api/rtf/welzijn/dagboek', gezinsPoort, doe((s) => welzijn.dagboek(s)));
  app.post('/api/rtf/welzijn/stemming', gezinsPoort, doe((s, b) => welzijn.stemming(s, { gevoel: b.gevoel, notitie: b.notitie })));
  app.post('/api/rtf/welzijn/toestemming', gezinsPoort, doe((s, b) => welzijn.dagboekToestemming(s, { aan: b.aan })));

  // De bestaande verifier kan codenaam/groep actualiseren of oude tokens ruimen.
  // Authenticeer daarom op een kopie van uitsluitend dit gezin. Bind het bewijs
  // daarna aan het actuele bronprofiel; lezen repareert geen collectie.
  function steunSessie(f, b, req, credentials) {
    const code = String(b.code || '').toUpperCase();
    const g = Object.hasOwn(f?.gezinnen || {}, code) ? f.gezinnen[code] : null;
    if (!g) return null;
    const s = rtf.verifieerProfiel(code, b.token, { gezinnen: { [code]: JSON.parse(JSON.stringify(g)) } });
    const p = s && Object.hasOwn(g.profielen || {}, s.p?.id) ? g.profielen[s.p.id] : null;
    if (!p) return null;
    const sessie = { g, p, gast:s.gast, authenticatie:s.authenticatie };
    const eigen = eigenIdentiteit.prive(sessie, req, credentials);
    return eigen ? { ...sessie, authenticatie:eigen } : sessie;
  }
  const prive = async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    try { await verversFoundation(); }
    catch (_) { return res.status(503).json({ error:'De actuele Steun-bron is niet beschikbaar.' }); }
    req.steunLeesbron = true;
    return next();
  };
  const eigenSteunPoort = (req, res, next) => priveToegang(req.gezinslid) ? next() : stuur(res, priveFout());
  // Geen save/merge op een oude requestkopie. Binnen het foundation-slot opnieuw
  // authenticeren EN revisie controleren; slechts dat eigen p.steun publiceren.
  const steunSchrijf = actie => (req, res) => veilig(res, () => bewerkCollectie({ foundation:'kaart', webauthn:'kaart' }, v => {
    const b = req.body || {}, s = steunSessie(v.foundation, b, req, v.webauthn);
    if (!s || s.gast) return { status: 403, error: 'Open je eigen gezinsprofiel opnieuw.' };
    if (actie !== 'oudertoestemming' && !priveToegang(s)) return priveFout();
    const r = welzijn.steun.bereid(s, actie, b);
    if (r.waarde !== undefined) s.g.profielen[r.profielId].steun = r.waarde;
    return r.antwoord;
  }, { duurzaam: true }), 503);
  app.post('/api/rtf/welzijn/steun/historie', prive, gezinsPoort, eigenSteunPoort, doe((s, b) => welzijn.steun.historie(s, b)));
  app.post('/api/rtf/welzijn/steun/toestemming', prive, gezinsPoort, eigenSteunPoort, steunSchrijf('toestemming'));
  app.post('/api/rtf/welzijn/steun/bewaar', prive, gezinsPoort, eigenSteunPoort, steunSchrijf('bewaar'));
  app.post('/api/rtf/welzijn/steun/import', prive, gezinsPoort, eigenSteunPoort, steunSchrijf('import'));
  app.post('/api/rtf/welzijn/steun/ouderstatus', prive, gezinsPoort, doe((s, b) => welzijn.steun.ouderStatus(s, b)));
  app.post('/api/rtf/welzijn/steun/oudertoestemming', prive, gezinsPoort, steunSchrijf('oudertoestemming'));
};
