/* Backoffice (deelmodule): inloggen, het beveiligingslog, de tijdlijn, export, de live-stream en de status.
   Draait op de gedeelde kern; gemount vanuit routes/office.js. */
module.exports = (octx) => {
  const { kern, officeQueryMag } = octx;
  const { OFFICE_CODE, app, archief, crypto, db, loginFails, noteFailedTry, officeAuth, kluisAuth, officeState,
          rememberSession, sessionFor, sseClients, tooManyTries, totpOk, veiligGelijk, logInlog, securityLogKeten,
          handelingsspoor, sessiestroom, boardroomWie, magBalie } = kern;
  /* De kantoorstroom opent met een stroomticket (../../kern/sessiestroom.js):
     dezelfde toets als altijd, maar de sessie staat niet meer in het adres. */
  sessiestroom.soort('kantoor', { geldig: raw => officeQueryMag(raw) });
  const productiedeur = require('../../kern/kantoor/productiedeur');
app.post('/api/office/login', (req, res) => {
  // B10: in productie dicht, voor de vergelijking (kern/kantoor/productiedeur.js)
  const dicht = productiedeur.codeDicht();
  if (dicht) { const { status, ...lijf } = dicht; return res.status(status).json(lijf); }
  const bucket = 'office:' + req.ip;
  if (tooManyTries(res, bucket)) return;
  // tijd-veilig vergeleken: de reactietijd verraadt niets over de code
  if (!veiligGelijk(String(req.body.code || '').trim().toUpperCase(), OFFICE_CODE)) {
    noteFailedTry(bucket, req.ip);
    logInlog('office', false, null, req);
    return res.status(401).json({ error: 'Onjuiste backoffice-code.' });
  }
  /* Alleen buiten productie: staat OFFICE_TOTP_SECRET in de afgeschermde
     test/demo-omgeving, dan is de code alleen niet genoeg. In productie is
     deze route hierboven al gesloten vóór code of TOTP wordt bekeken. */
  if (process.env.OFFICE_TOTP_SECRET && !totpOk(process.env.OFFICE_TOTP_SECRET, req.body.totp)) {
    noteFailedTry(bucket, req.ip);
    logInlog('office-2fa', false, null, req);
    return res.status(401).json({ error: 'Tweede factor vereist: voer de zescijferige code uit uw authenticator-app in.' });
  }
  loginFails.delete(bucket);
  logInlog('office', true, 'backoffice', req);
  const token = crypto.randomBytes(24).toString('hex');
  rememberSession(token, { role: 'office' });
  res.json({ token, state: officeState() });
});

/* het inlog-auditlog: elke poging op elk kanaal, alleen voor het kantoor.

   `keten` erbij, want een auditlog zonder zichtbare ketenstand vraagt van de
   lezer dat hij aanneemt dat er niet aan gesleuteld is. Nu staat het er:
   `ok` als het spoor met zichzelf klopt, `gebroken` waar niet, `afgekapt` als
   de oudste regels eruit gelopen zijn (normaal bij 5000) en `zonderKeten` voor
   de regels van vóór deze voorziening. */
app.post('/api/office/securitylog', officeAuth, (req, res) => {
  res.json({ log: (db.data.securityLog || []).slice(0, 200), keten: securityLogKeten() });
});

/* Het handelingsspoor: wie deed wat, over het hele platform. Alleen voor het
   kantoor -- dit is het spoor van alle leden samen, en dat is geen scherm voor
   een lid. Zijn EIGEN handelingen kan hij wel opvragen; die route staat bij de
   AVG-rechten in routes/member/privacy.js, want daar hoort ze thuis.

   Het veld "over" filtert op sleutel. De ketenstand gaat over het HELE spoor en
   niet over de selectie: een filter mag nooit bepalen of het bewijs klopt. */
app.post('/api/office/handelingen', officeAuth, (req, res) => {
  res.json(Object.assign({ ok: true }, handelingsspoor.lijst({
    over: req.body && req.body.over ? String(req.body.over).slice(0, 60) : null,
    max: req.body && req.body.max
  })));
});

app.post('/api/office/timeline', officeAuth, (req, res) => {
  const q = String(req.body.q || '').trim().toLowerCase().slice(0, 60);
  const past = tekst => !q || tekst.toLowerCase().includes(q);
  const alles = db.data.orders
    .filter(o => o.status !== 'wacht-op-betaling' && past([o.supplierName, o.customerCodename, o.ref, o.status].join(' ')))
    .map(o => ({ soort: 'order', at: o.at, ref: o.ref, supplierName: o.supplierName, customerCodename: o.customerCodename,
      /* `paid` alleen kan het niet meer zeggen: sinds de tegenboeking blijft hij
         staan bij een terugstorting. Zonder `teruggestort` kan het scherm de
         waarheid niet tonen, hoe het ook leest -- dit is een gat in de
         PROJECTIE en niet in het scherm. Rides en boekingen wissen `paid` nog
         wel; die dragen hem daarom niet. */
      status: o.status, paid: !!o.paid, teruggestort: !!o.refunded,
      bedrag: o.total || 0, sub: o.items.reduce((n, i) => n + i.qty, 0) + ' item(s)' }))
    .concat(db.data.rides
      .filter(r => r.status !== 'wacht-op-betaling' && past([r.supplierName, r.customerCodename, r.ref, r.from, r.to, r.status].join(' ')))
      .map(r => ({ soort: r.type === 'jet' ? 'jet' : 'taxi', at: r.at, ref: r.ref, supplierName: r.supplierName, customerCodename: r.customerCodename,
        status: r.status, paid: !!r.paid, bedrag: r.quote || 0, sub: (r.from || '') + ' → ' + (r.to || '?'), when: r.plannedFor ? r.when : null })))
    .concat(db.data.boekingen
      .filter(b => b.status !== 'wacht-op-betaling' && past([b.supplierName, b.customerCodename, b.ref, (b.service && b.service.name) || b.kind || '', b.status].join(' ')))
      .map(b => ({ soort: 'dienst', at: b.at, ref: b.ref, supplierName: b.supplierName, customerCodename: b.customerCodename,
        status: b.status, paid: !!b.paid, bedrag: b.price || 0, sub: (b.service && b.service.name) || b.kind || 'Boeking', when: b.wanneer || null })));
  alles.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const per = 25;
  const pages = Math.max(1, Math.ceil(alles.length / per));
  const page = Math.min(pages, Math.max(1, Number(req.body.page) || 1));
  res.json({ items: alles.slice((page - 1) * per, page * per), total: alles.length, page, pages });
});

/* Bewust POST met het token in de Authorization-header (zelfde les als de
   bank-export): een token in een GET-querystring lekt via logs, proxies en de
   browsergeschiedenis. De backoffice downloadt via fetch + blob. */
app.post('/api/office/export.csv', kluisAuth, async (req, res) => {
  /* ZONDER SPOOR GEEN EXPORT (AUTHORITY.md B1). Dit bestand draagt de codenaam
     van elke klant naast elke bestelling; eerst schreef het niets. noteerVast
     komt pas terug als de opslag de regel heeft bevestigd, en anders weigeren
     we -- een write-behind noteer() zou hier een valse bevestiging zijn. De
     actor komt uit de sessie, nooit uit het verzoek. */
  const actor = require('../../opzet/envelop').wie(req);
  const spoor = await require('../../inzagelog').noteerVast({
    door: { id: actor, naam: actor || 'kantoor (gedeelde code)' },
    over: 'alle bestellingen, ritten en boekingen', waarom: 'boekhoudexport', bron: 'office/export.csv' });
  if (!spoor.ok) return res.status(spoor.status || 503).json({ error: spoor.error, spoor: spoor.reden });
  const esc = require('../../kern/factuur').csvCel; // csv-veilig + geen formule-injectie
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="rtg-backoffice-' + require('../../kern/tijdzone').datumIn() + '.csv"');
  res.write('\uFEFF' + ['datum', 'soort', 'partner', 'gast', 'omschrijving', 'status', 'betaald', 'bedrag'].join(';') + '\n');
  // de boekhouding blijft compleet: gearchiveerde tickets (oudste eerst) tellen mee
  for (const o of archief.leesAlles()) {
    res.write([String(o.at).slice(0, 16).replace('T', ' '), 'bestelling', o.supplierName, o.customerCodename,
      (o.items || []).map(i => i.qty + 'x ' + i.name).join(', '), o.status, o.paid ? 'ja' : 'nee',
      (o.total || 0).toFixed(2).replace('.', ',')].map(esc).join(';') + '\n');
  }
  for (const o of db.data.orders) {
    if (o.status === 'wacht-op-betaling') continue;
    res.write([String(o.at).slice(0, 16).replace('T', ' '), 'bestelling', o.supplierName, o.customerCodename,
      o.items.map(i => i.qty + 'x ' + i.name).join(', '), o.status, o.paid ? 'ja' : 'nee',
      (o.total || 0).toFixed(2).replace('.', ',')].map(esc).join(';') + '\n');
  }
  for (const r of db.data.rides) {
    if (r.status === 'wacht-op-betaling') continue;
    res.write([String(r.at).slice(0, 16).replace('T', ' '), r.type === 'jet' ? 'jetrit' : 'taxirit', r.supplierName, r.customerCodename,
      (r.from || '') + ' naar ' + (r.to || '?'), r.status, r.paid ? 'ja' : 'nee',
      (r.quote || 0).toFixed(2).replace('.', ',')].map(esc).join(';') + '\n');
  }
  for (const b of db.data.boekingen) {
    if (b.status === 'wacht-op-betaling') continue;
    res.write([String(b.at).slice(0, 16).replace('T', ' '), 'boeking', b.supplierName, b.customerCodename,
      b.service.name + (b.wanneer ? ' (' + b.wanneer + ')' : ''), b.status, b.paid ? 'ja' : 'nee',
      (b.price || 0).toFixed(2).replace('.', ',')].map(esc).join(';') + '\n');
  }
  res.end();
});

app.get('/api/office/stream', async (req, res) => {
  if (req.query.token !== undefined) return res.status(401).end();
  const uit = await sessiestroom.open('kantoor', req.query.ticket);
  if (!uit.ok) return res.status(uit.status || 401).end();
  const tok = uit.token;
  if (!officeQueryMag(tok)) return res.status(401).end();
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive' });
  res.write('retry: 3000\n\n');
  /* De stroom kent zijn sessie (AUTHORITY.md fase 3): kern/kantoor/intrekking.js
     sluit hem bij een intrekking, en kern/sse.js vraagt voor elk bericht opnieuw
     of het token nog een kantoortoken is. Op `mens` en `balie` richt die een sein
     (`alleenVoor`); de gedeelde code is geen mens. */
  const oSess = sessionFor(tok), mens = boardroomWie({ get: () => 'Bearer ' + tok });
  const client = { office: true, res, sid: (oSess && oSess.sid) || null, geldig: () => officeQueryMag(tok), mens, balie: () => magBalie(mens) };
  sseClients.push(client);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); const i = sseClients.indexOf(client); if (i >= 0) sseClients.splice(i, 1); });
});

app.post('/api/office/state', officeAuth, (req, res) => res.json({ state: officeState() }));
};
