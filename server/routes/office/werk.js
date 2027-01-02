/* Backoffice (deelmodule): nudge, dagbriefing, incidenten, documenten en het conciergepostvak.
   De identiteitsverificaties staan in ./verificaties.js.
   Draait op de gedeelde kern; gemount vanuit routes/office.js. */
module.exports = (octx) => {
  const { kern, officeQueryMag, officeQueryOpNaam } = octx;
  const { UPLOAD_DIR, accounts, app, broadcastSync, conciergeInbox, db, fs, notify, notifySupplier, officeAuth, officeState, path, talen, save, sseToOffice, sseToSupplier } = kern;
  const { trChat } = kern.werkKantoor;
  const hoogstens = require('../../lib/hoogstens');
  const { paspoortIncidenten, paspoortBeoordeel } = kern.paspoortKantoor;

/* Wie kijkt hier in de identiteitskluis? Eén antwoord voor het hele huis, en
   het staat in ./wiekijkt.js -- ook routes/vakbewijs.js stelt die vraag nu, en
   dat domein kan niet bij deze closure. */
const wieKijkt = require('./wiekijkt')(accounts);

/* De verificatie-routes wonen in ./verificaties.js (afgesplitst voor de 10 KB
   van keuringsregel 13); wieKijkt gaat mee, want een tweede kopie van "wie
   kijkt er in de kluis" is precies de dubbeling van LAT.md regel 4. */
require('./verificaties')(octx, { wieKijkt });

/* En het voogdijbesluit (./voogdij.js), om dezelfde reden hier en niet bij de
   vertegenwoordigingsroutes: dat domein kan niet bij kluisAuth, en dit besluit
   hoort achter de kantoordeur. wieKijkt gaat mee omdat een voogdijbesluit op
   NAAM staat en niet op de gedeelde kantoorcode. */
require('./voogdij')(octx, { wieKijkt });
require('./rugdekking')(octx, { wieKijkt });
require('./carriereledger')(octx, { wieKijkt });

app.post('/api/office/nudge', officeAuth, (req, res) => {
  const kind = req.body.kind === 'ride' ? 'ride' : 'order';
  const lijst = kind === 'ride' ? db.data.rides : db.data.orders;
  const x = lijst.find(i => i.ref === req.body.ref);
  if (!x) return res.status(404).json({ error: 'Niet gevonden.' });
  if (x.nudgedAt && Date.now() - new Date(x.nudgedAt) < 10 * 60000)
    return res.status(409).json({ error: 'Er is net al een herinnering gestuurd. Geef de zaak even de tijd.' });
  x.nudgedAt = new Date().toISOString();
  save();
  notifySupplier(x.supplierCode, { icon: 'agenda', title: 'Herinnering van RTG',
    body: (kind === 'ride' ? 'Rit ' : 'Bestelling ') + x.ref + ' van ' + x.customerCodename + ' wacht nog op actie. Kunt u er even naar kijken?' });
  sseToSupplier(x.supplierCode, 'sync', { scope: 'orders' });
  sseToOffice('sync', { scope: 'orders' });
  res.json({ ok: true });
});

app.post('/api/office/briefing', officeAuth, (req, res) => {
  const en = req.body.lang === 'en';
  const st = officeState();
  const s = st.stats;
  const eurF = n => '€ ' + Number(n).toLocaleString(en ? 'en-US' : 'nl-NL');
  const zinnen = [];
  zinnen.push(en
    ? 'Today the partners processed ' + s.aantalVandaag + ' paid order(s) and ride(s) for ' + eurF(s.omzetVandaag) + ' in net revenue; this week stands at ' + eurF(s.omzetWeek) + '.'
    : 'Vandaag verwerkten de partners ' + s.aantalVandaag + ' betaalde bestelling(en) en rit(ten), goed voor ' + eurF(s.omzetVandaag) + ' nettomzet; de week staat op ' + eurF(s.omzetWeek) + '.');
  const top = (st.performance || []).find(p => p.omzet > 0);
  if (top) zinnen.push(en
    ? 'Best performing partner: ' + top.name + ' (' + eurF(top.omzet) + ', ' + top.aantal + ' transaction(s)).'
    : 'Best presterende partner: ' + top.name + ' (' + eurF(top.omzet) + ', ' + top.aantal + ' transactie(s)).');
  zinnen.push(en
    ? (s.liveNu ? s.liveNu + ' member(s) are on the move right now.' : 'No members are on the move at the moment.')
    : (s.liveNu ? s.liveNu + ' lid/leden zijn nu onderweg.' : 'Er is nu niemand onderweg.'));
  const rood = (st.alerts || []).filter(a => a.level === 'rood').length;
  const rest = (st.alerts || []).length - rood;
  if (rood) zinnen.push(en
    ? rood + ' item(s) are stuck and need immediate attention; see the action centre.'
    : rood + ' zaak/zaken lopen vast en vragen nu aandacht; zie het actiecentrum.');
  else if (rest) zinnen.push(en
    ? 'Nothing is stuck; ' + rest + ' routine item(s) are waiting in the action centre.'
    : 'Niets loopt vast; er wachten nog ' + rest + ' routinepunt(en) in het actiecentrum.');
  else zinnen.push(en ? 'The action centre is empty: everything is running smoothly.' : 'Het actiecentrum is leeg: alles loopt.');
  zinnen.push(en
    ? 'The RTFoundation received ' + eurF(s.foundation) + ' so far (30% of paid member contributions).'
    : 'De RTFoundation ontving tot nu toe ' + eurF(s.foundation) + ' (30% van de betaalde ledenbijdragen).');
  res.json({ briefing: zinnen.join(' ') });
});

app.post('/api/office/incidenten', officeAuth, (req, res) => {
  res.json({ incidenten: paspoortIncidenten(req.body.alleen === 'open' ? 'open' : 'alle') });
});
app.post('/api/office/incident/beslis', officeAuth, (req, res) => {
  const besluit = req.body.besluit === 'vrijgeven' ? 'vrijgeven' : 'afwijzen';
  const r = paspoortBeoordeel(String(req.body.id || ''), besluit, req.actor && req.actor.name);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});

app.get('/api/office/doc', (req, res) => {
  /* Op naam, zoals de lijst waar deze link uit komt (/api/office/verifications,
     kluisAuth): gevonden door de A3-meting van de beleidsmotor.
     DE SESSIE KOMT UIT DE KOP, nooit meer uit het adres. Het scherm haalt de
     scan met fetch (Authorization: Bearer) en toont hem als blob; een
     <img src="...?token="> zette de kantoorsessie in logs en geschiedenis. Een
     ?token= wordt geweigerd, ook als hij geldig is. */
  const kop = req.get('authorization') || '';
  const tok = req.query.token !== undefined ? '' : (kop.startsWith('Bearer ') ? kop.slice(7).trim() : '');
  if (!officeQueryMag(tok)) return res.status(401).end();
  if (!officeQueryOpNaam(tok)) return res.status(403).end();
  res.set('Cache-Control', 'no-store');
  const file = path.basename(String(req.query.file || '')); // geen padtraversal
  const full = path.join(UPLOAD_DIR, file);
  if (!file || !full.startsWith(UPLOAD_DIR) || !fs.existsSync(full)) return res.status(404).end();
  // het identiteitsbewijs staat (met RTG_ENC_KEY) versleuteld op schijf: hier ontsleutelen
  let buf;
  try { buf = require('../../kluis').ontsleutelBestand(fs.readFileSync(full), file); } catch (e) { return res.status(500).end(); }
  const ext = (file.split('.').pop() || '').toLowerCase();
  res.type(ext === 'jpg' ? 'jpeg' : ext).end(buf);
});

/* De concierge-inbox, met elk ledenbericht vertaald naar de taal van de
   kantoormedewerker: het lid schrijft in de eigen taal, het kantoor leest in de
   zijne (zelfde per-bericht-cache als overal). */
app.post('/api/office/conversations', officeAuth, async (req, res) => {
  const to = talen.taalVan(req.body.lang);
  const inbox = conciergeInbox();
  for (const c of inbox) c.messages = await trChat(c.messages, to);
  res.json({ conversations: inbox });
});

app.post('/api/office/reply', officeAuth, (req, res) => {
  const u = accounts.getUserById(Number(req.body.userId));
  if (!u) return res.status(404).json({ error: 'Account niet gevonden.' });
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Leeg bericht.' });
  const md = accounts.getMemberState(u.id) || {};
  md.conversation = md.conversation || [];
  md.conversation.push({ from: 'concierge', text: text.slice(0, 1000), lang: talen.taalVan(req.body.lang), at: new Date().toISOString(), channel: 'concierge' });
  md.needsConcierge = false;
  accounts.saveMemberState(u.id, md);
  broadcastSync([u.tier], 'chat');
  notify('user-' + u.id, { icon: 'berichten', title: 'Uw concierge', body: text.slice(0, 80), scope: 'chat' });
  // Het antwoord verschijnt in de app van het lid (met push-melding); RTG gebruikt
  // geen externe berichtenkanalen.
  const inbox = conciergeInbox();
  /* Het bericht is al verstuurd. Valt de vertaling van de lijst uit, dan hoort het scherm
     dat te krijgen zonder vertaling, en niet een fout die tot een tweede bericht uitnodigt. */
  hoogstens(4, inbox, async c => { c.messages = await trChat(c.messages, talen.taalVan(req.body.lang)); })
    .catch(() => {})
    .then(() => res.json({ ok: true, conversations: inbox }));
});
};
