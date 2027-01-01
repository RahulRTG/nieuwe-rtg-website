/* EEN KIND WORDT 18 (foundation/gezinachttien.js): de drie stappen van de overgang.

   - uitnodig  de ouder maakt met zijn eigen account een eenmalige link voor zijn kind van 18;
   - bekijk    de jongvolwassene opent hem met zijn EIGEN account en ziet wat er staat;
   - kies      en beslist wat meegaat. Daarna is dat account de enige sleutel.
   Wie nog een lopende gezinssessie heeft, kan zonder link (code en token in het lijf).
   - hulp      de ouder werkt niet mee: een medewerker geeft vrij, en daarna werkt `vrijgave`;
   - bezwaar   is het kind op papier nog geen 18, dan kan de ouder veertien dagen bezwaar maken. */
'use strict';
module.exports = (kern) => {
  const { app, auth, eisAccount, rtf, accounts } = kern;
  const wie = req => { const u = req.session.account, md = accounts.getMemberState(u.id) || {};
    return { userId: u.id, codenaam: u.codename, geboren: md.geboren || null, uitDocument: md.geborenBron === 'paspoort' }; };
  const stuur = (res, r) => {
    if (!r) return; // de rem heeft al geantwoord (429)
    res.set('Cache-Control', 'no-store');
    if (r.error) return res.status(r.status || 400).json(Object.assign({ error: r.error }, r.hoe ? { hoe: r.hoe } : {}));
    res.json(r);
  };
  app.post('/api/rtf/eigen-ingang/uitnodig', auth, (req, res) => {
    if (!eisAccount(req, res)) return;
    stuur(res, rtf.achttien.uitnodig({ userId: req.session.account.id, profielId: (req.body || {}).profielId }));
  });
  app.post('/api/rtf/eigen-ingang/bekijk', auth, (req, res) => {
    if (!eisAccount(req, res)) return;
    stuur(res, rtf.achttien.bekijk(wie(req), req.body || {}, res));
  });
  // de ouder werkt niet mee: het kantoor kijkt (foundation/gezinachttien-hulp.js). Of de voornaam
  // klopt zegt de kluis met ja of nee; de naam zelf komt hier niet.
  app.post('/api/rtf/eigen-ingang/hulp', auth, async (req, res) => {
    if (!eisAccount(req, res)) return;
    let r;
    try { r = await rtf.achttien.hulp.vraag(Object.assign(wie(req), { heet: naam => accounts.heetZo(req.session.account, naam) }), req.body || {}, res); }
    catch (e) { r = { status: 503, error: 'Uw vraag kon nu niet worden vastgelegd. Probeer het zo opnieuw.' }; }
    stuur(res, r);
  });
  // op papier nog geen 18: de ouder kan veertien dagen bezwaar maken (foundation/gezinachttien-bezwaar.js)
  app.post('/api/rtf/eigen-ingang/bezwaar', auth, async (req, res) => {
    if (!eisAccount(req, res)) return;
    const b = req.body || {}; let r;
    try { r = await rtf.achttien.hulp.bezwaar.maak({ userId: req.session.account.id, id: b.id, reden: b.reden }); }
    catch (e) { r = { status: 503, error: 'Uw bezwaar kon nu niet worden vastgelegd. Probeer het zo opnieuw.' }; }
    stuur(res, r);
  });
  app.post('/api/rtf/eigen-ingang/kies', auth, async (req, res) => {
    if (!eisAccount(req, res)) return;
    let r;
    try { r = await rtf.achttien.kies(wie(req), req.body || {}, res); }
    catch (e) { r = { status: 503, error: 'De overgang kon nu niet worden vastgelegd. Probeer het zo opnieuw.' }; }
    stuur(res, r);
  });
};
