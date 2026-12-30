/* RTFoundation-zorg: veilig thuis (status en versleutelde locatie delen met het
   gezin), de belangrijke gezinsinfo voor de oppas (noodnummers, allergieen,
   huisregels - versleuteld op schijf) en het AVG-recht om vergeten te worden
   (met vier-ogen-regel bij twee volwassenen). locatiePubliek/oppasinfoPubliek
   gaan op de context voor het gastoverzicht (foundation/gasten.js).
   Gemount vanuit foundation.js op de gedeelde context. */
const { coord } = require('../kern/util');
const { haakNaCommit } = require('../db/verzoekcontext');
const { klokbeurt } = require('../lib/klokbeurt');
module.exports = (ctx) => {
  const { router, G, save, nu, schoon, encS, decS, sessieVan, gezinVan, profielVan, checkPin } = ctx;
  // art. 9: apart, bij eerste gebruik (ook voor gasten/gezondheid.js)
  const toestemming = ctx.gezondheidToestemming = require('./gezondheidstoestemming')(ctx);

/* veilig thuis: een kind (of ieder gezinslid) deelt zijn status en, als het wil,
   zijn locatie met het gezin. Alleen de laatste plek wordt bewaard, en delen
   kan altijd worden gestopt. */
const STATUSSEN = ['veilig thuis', 'onderweg', 'op school', 'bij een vriend', 'naar huis'];
router.post('/gezin/locatie', (req, res) => {
  const s = sessieVan(req, res); if (!s) return;
  const status = STATUSSEN.includes(req.body.status) ? req.body.status : schoon(req.body.status, 40) || 'onderweg';
  const rec = { pid: s.p.id, naam: s.p.naam, avatar: s.p.avatar, kleur: s.p.kleur, status, at: nu() };
  if (req.body.lat != null && req.body.lon != null) {
    const lat = coord(req.body.lat, 90), lon = coord(req.body.lon, 180);
    if (isFinite(lat) && isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      // de precieze GPS-plek ligt versleuteld op schijf
      rec.plek = encS((Math.round(lat * 1e5) / 1e5) + ',' + (Math.round(lon * 1e5) / 1e5));
    }
  }
  if (!s.g.locaties) s.g.locaties = {};
  s.g.locaties[s.p.id] = rec; save();
  res.json({ ok: true });
});
function locatiePubliek(l, mij) {
  const out = { pid: l.pid, naam: l.naam, avatar: l.avatar, kleur: l.kleur, status: l.status, at: l.at, vanMij: l.pid === mij };
  if (l.plek) { const d = decS(l.plek); const komma = d.indexOf(','); if (komma > 0) { out.lat = Number(d.slice(0, komma)); out.lon = Number(d.slice(komma + 1)); } }
  else if (l.lat != null) { out.lat = l.lat; out.lon = l.lon; } // oude, onversleutelde data
  return out;
}
router.post('/gezin/locatie/stop', (req, res) => {
  const s = sessieVan(req, res); if (!s) return;
  if (s.g.locaties) delete s.g.locaties[s.p.id]; save();
  res.json({ ok: true });
});
router.get('/gezin/:code/locaties', (req, res) => {
  const s = sessieVan(req, res); if (!s) return;
  const alle = Object.values(s.g.locaties || {})
    .filter(l => s.g.profielen[l.pid]) // alleen bestaande profielen
    .sort((a, b) => (b.at || '').localeCompare(a.at || ''))
    .map(l => locatiePubliek(l, s.p.id));
  res.json({ locaties: alle, ikDeel: !!(s.g.locaties && s.g.locaties[s.p.id]) });
});

/* belangrijke gezinsinfo voor de oppas: noodnummers, allergieen, bedtijden en
   huisregels. Iedereen in het gezin (ook een gast) mag dit lezen; alleen een
   ouder of de beheerder mag het aanpassen. */
function oppasinfoPubliek(g) {
  const o = g.oppasinfo || {};
  // noodcontacten en gezondheidsinfo liggen versleuteld; hier weer leesbaar maken
  let contacten = [];
  if (Array.isArray(o.noodcontacten)) contacten = o.noodcontacten; // oude, onversleutelde data
  else if (o.noodcontacten) { try { contacten = JSON.parse(decS(o.noodcontacten)) || []; } catch (e) { contacten = []; } }
  return { noodcontacten: contacten, allergie: decS(o.allergie) || '', eten: decS(o.eten) || '', huisregels: decS(o.huisregels) || '', updatedAt: o.updatedAt || null, updatedBy: o.updatedBy || '' };
}
router.get('/gezin/:code/oppasinfo', (req, res) => {
  const s = sessieVan(req, res); if (!s) return;
  res.json({ oppasinfo: oppasinfoPubliek(s.g), magBewerken: ['beheerder', 'ouder'].includes(s.p.rol), toestemmingGezondheid: toestemming.heeft(s.g) });
});
router.post('/gezin/oppasinfo', (req, res) => {
  const s = sessieVan(req, res); if (!s) return;
  if (!['beheerder', 'ouder'].includes(s.p.rol)) return res.status(403).json({ error: 'Alleen een ouder of de beheerder kan de gezinsinfo aanpassen.' });
  const noodcontacten = (Array.isArray(req.body.noodcontacten) ? req.body.noodcontacten : []).slice(0, 12)
    .map(c => ({ naam: schoon(c && c.naam, 40), telefoon: schoon(c && c.telefoon, 30), wie: schoon(c && c.wie, 40) }))
    .filter(c => c.naam || c.telefoon);
  /* Een NIEUWE allergie- of medische regel vraagt de toestemming; wat er al
     stond en ongewijzigd terugkomt niet, anders blokkeert een oude allergie
     het bijwerken van de huisregels. */
  const allergie = schoon(req.body.allergie, 1500);
  if (allergie && allergie !== decS((s.g.oppasinfo || {}).allergie) && !toestemming.eis(s, res)) return;
  s.g.oppasinfo = {
    noodcontacten: encS(JSON.stringify(noodcontacten)),
    allergie: encS(allergie),
    eten: encS(schoon(req.body.eten, 1500)),
    huisregels: encS(schoon(req.body.huisregels, 1500)),
    updatedAt: nu(), updatedBy: s.p.naam
  };
  save();
  res.json({ ok: true, oppasinfo: oppasinfoPubliek(s.g) });
});

/* AVG: het recht om vergeten te worden. Zijn er twee volwassenen (ouder of
   beheerder), dan is verwijderen een verzoek dat de tweede volwassene moet
   goedkeuren. Is er maar een volwassene, dan wist die het meteen. */
/* Wissen is het hele gezin, ook wat buiten het gezinsrecord woont: de
   gezinsagenda staat sinds 23 september 2026 op de agendamotor (sleutel
   gezin:<code>), en een gewist gezin mag daar geen punten achterlaten. De
   helper komt laat op de context (foundation/gasten/gezinsagenda.js wordt na
   deze module gemount), dus hij wordt bij het wissen opgehaald en niet bij het
   laden -- en ontbreekt hij, dan gaat het wissen niet door. */
function wisGezin(g, { alles } = {}) {
  if (typeof ctx.wisGezinsagenda !== 'function') throw new Error('gezinsagenda-wisser ontbreekt');
  ctx.wisGezinsagenda(g.code);
  // wat van een 18-jarige met een eigen account is, blijft (./gezinachttien.js)
  const blijft = !alles && ctx.houdZelfstandig ? ctx.houdZelfstandig(g) : null;
  if (blijft) G()[g.code] = blijft; else delete G()[g.code];
  save();
  /* foto's bij schoolwerk gaan mee zodra het wissen vaststaat, in een eigen beurt: de opslag van beelden laat op
     zich wachten, en dan is dit verzoek al klaar. Lukt het niet, dan bij de volgende ronde van de bewaarveger. */
  const beelden = ctx.bijlageBrug && ctx.bijlageBrug.veeg, ruim = () => klokbeurt('schoolbijlagen', beelden);
  if (beelden && !haakNaCommit(ruim)) ruim();
  /* De gezinscode gaat mee (B18). Lukt dat nu niet, dan opent hij toch niets:
     zonder gezin, of bij een nieuw gezin op hetzelfde adres, weigert hij. */
  if (ctx.gezinscode) ctx.gezinscode.vergeet(g.code).catch(() => null);
}
ctx.wisGezin = wisGezin; // ook voor foundation.js vergeetAccount: een verwijderd ouderaccount
/* De bewaartermijn (./gezinbewaren.js). Is de gezinscode-laag er niet, dan telt
   een gezin als MET code: bij twijfel geen kandidaat om te wissen. */
ctx.gezinBewaren = require('./gezinbewaren')({ G, save, nu, wisGezin, heeftGezinscode: (code) => {
  try { return !ctx.gezinscode || ctx.gezinscode.publiek(code).stand !== 'geen'; } catch (e) { return true; } } });
function volwassenen(g) { return Object.values(g.profielen || {}).filter(p => ['beheerder', 'ouder'].includes(p.rol)); }
async function adultCheck(g, req, res) {
  const p = profielVan(g, req.body && req.body.token);
  if (!p || !['beheerder', 'ouder'].includes(p.rol)) { res.status(403).json({ error: 'Alleen een ouder of de beheerder kan dit doen.' }); return null; }
  if (p.pin && p.pin.hash && !await checkPin(p.pin, req.body.pin)) { res.status(403).json({ error: 'De pincode klopt niet.' }); return null; }
  return p;
}
router.post('/gezin/wissen', async (req, res) => {
  const g = gezinVan(req, res); if (!g) return;
  const p = await adultCheck(g, req, res); if (!p) return;
  if (volwassenen(g).length <= 1) { wisGezin(g); return res.json({ ok: true, verwijderd: true }); }
  g.wisVerzoek = { door: p.id, doorNaam: p.naam, at: nu() }; save();
  res.json({ ok: true, wachtOpToestemming: true });
});
router.post('/gezin/wissen/bevestig', async (req, res) => {
  const g = gezinVan(req, res); if (!g) return;
  const verzoek = Object.hasOwn(g, 'wisVerzoek') ? g.wisVerzoek : null; // alleen een eigen verzoek (zie onder)
  if (!verzoek) return res.status(400).json({ error: 'Er is geen verzoek om te verwijderen.' });
  const p = await adultCheck(g, req, res); if (!p) return;
  if (verzoek.door === p.id) return res.status(403).json({ error: 'De tweede volwassene moet toestemming geven, niet degene die het verzoek deed.' });
  wisGezin(g); res.json({ ok: true, verwijderd: true });
});
router.post('/gezin/wissen/intrekken', async (req, res) => {
  const g = gezinVan(req, res); if (!g) return;
  const p = await adultCheck(g, req, res); if (!p) return;
  delete g.wisVerzoek; save();
  res.json({ ok: true });
});
/* Bij het bevestigen telt alleen een eigen wisVerzoek van het gezin: een die
   ERBIJ hangt aan Object.prototype, als gewoon veld of als accessor die
   alleen een waarde teruggeeft, is geen verzoek van de eerste volwassene, en
   dan wist de tweede niets. */

  // het gastoverzicht (gasten.js) leest locaties en oppasinfo via de context
  ctx.locatiePubliek = locatiePubliek;
  ctx.oppasinfoPubliek = oppasinfoPubliek;
};
