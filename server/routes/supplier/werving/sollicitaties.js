/* Supplier-werving (deelmodule): de sollicitatiestroom: vacature, solliciteren,
   het besluit (met automatische uitnodiging via maakInvite uit de personeels-
   laag); de sollicitatiechat staat in ./sollchat.js. Gemount vanuit
   routes/supplier/werving.js. */
const { vulVacature } = require('./vacature');
const { idVanKey } = require('../../../lib/lidsleutel');
module.exports = (wctx) => {
  const { kern, maakInvite, neemAan, wervingsBasis, wervingsLink } = wctx;
  const { VAC_SOORTEN, app, crypto, db, talen, findSupplier, logActivity, managerOnly, notifySupplier, save, schoon, sseToOffice, sseToSupplier, supplierAuth, auth } = kern;
  const { applyChatVertaald, chatStuur, ensureApplyChat, notifyApplicant } = kern.werkZaak;
  const werving = require('../../../kern/werk-opslag')({ db }); // de deur naar sollicitatie, vacature en chat
const { sollGeremd } = require('./sollrem');
const { handleVan } = require('../../../kern/gast/naad')(); // de codenaam van de sessie, nooit een echte naam
/* Solliciteren vraagt een account (eigenaarsbesluit 19 oktober 2026): minimaal een
   gratis account, en de sollicitatie hangt aan zijn codenaam en sleutel -- zoals
   /api/member/apply. De werkgever ziet de codenaam niet (kern/werk.js). */
app.post('/api/supplier/apply', auth, (req, res) => {
  const s = findSupplier(req.body.code);
  if (!s) return res.status(404).json({ error: 'Bedrijf niet gevonden.' });
  const name = schoon(req.body.name, 60);
  const func = String(req.body.func || '').trim().slice(0, 40);
  const contact = String(req.body.contact || '').trim().slice(0, 80);
  const note = String(req.body.note || '').trim().slice(0, 400);
  if (!name || !func || !contact) return res.status(400).json({ error: 'Vul uw naam, de functie en een telefoonnummer of e-mailadres in.' });
  if (sollGeremd(res, req.ip, s.code)) return;
  const entry = {
    id: crypto.randomBytes(4).toString('hex'),
    name, func, contact, note, status: 'nieuw',
    codename: handleVan(req.session),
    key: req.session.key,
    at: new Date().toISOString()
  };
  const list = werving.sollicitatiesVan(s.code);
  list.unshift(entry);
  werving.zetSollicitaties(s.code, list.slice(0, 100));
  save();
  // sollicitatiegegevens horen bij de werving: alleen de managers (kern/leverancier/personeelzicht.js)
  notifySupplier(s.code, { icon: 'werk', title: 'Nieuwe sollicitatie', body: name + ' solliciteert als ' + func + '.', beperkt: 'werving' });
  sseToSupplier(s.code, 'sync', { scope: 'team' }, { staffId: null });
  sseToOffice('sync', { scope: 'team' });
  res.json({ ok: true });
});

app.post('/api/supplier/apply/decide', supplierAuth, async (req, res) => {
  if (!managerOnly(req, res)) return;
  const a = werving.sollicitatiesVan(req.supplier.code).find(x => x.id === req.body.id);
  if (!a) return res.status(404).json({ error: 'Sollicitatie niet gevonden.' });
  if (!['uitnodigen', 'aannemen', 'afwijzen'].includes(req.body.action))
    return res.status(400).json({ error: 'Kies uitnodigen, aannemen of afwijzen.' });
  if (a.status === 'aangenomen' && req.body.action !== 'aannemen')
    return res.status(409).json({ error: 'Deze sollicitant is al aangenomen. Beheer de werkrelatie via het personeel.' });
  if (req.body.action === 'uitnodigen') {
    // gesprek: open de chat, nog geen personeelsaccount
    const chat = ensureApplyChat(req.supplier.code, a);
    if (!chat) return res.status(400).json({ error: 'Deze sollicitant heeft geen app-account; neem contact op via het opgegeven telefoonnummer of e-mailadres.' });
    a.status = 'uitgenodigd';
    if (!chat.berichten.length) chatStuur(chat, 'werkgever', req.supplier.name, 'Hallo ' + a.name + ', leuk dat je wilt komen werken als ' + a.func + '. Wanneer kun je langskomen voor een kennismaking?');
    save();
    logActivity(req.supplier.code, req.actor, 'nodigde ' + a.name + ' uit voor een gesprek', 'werving');
    sseToSupplier(req.supplier.code, 'sync', { scope: 'team' }, { staffId: null });
    notifyApplicant(a, req.supplier);
    return applyChatVertaald(chat, talen.taalVan(req.body.lang)).then(c => res.json({ ok: true, chat: c }));
  }
  if (req.body.action === 'aannemen') {
    if (!wervingsBasis().ok)
      return res.status(503).json({ error: 'Personeelsuitnodigingen zijn tijdelijk niet veilig geconfigureerd.' });
    const memberId = idVanKey(a.key);
    const aanname = memberId == null ? null : { sollicitatieId: a.id, memberId };
    let inv, direct;
    try {
      inv = await Promise.resolve(maakInvite(req.supplier, req.actor,
        { naam: a.name, role: 'staff', func: a.func, idem: 'sollicitatie:' + a.id, aanname }));
      // Uitgifte blijft eenmalig. Alleen de brongebonden aanname kan de
      // bestaande claim hervatten; zij heeft de kale code niet meer nodig.
      if (!inv || (inv.error && !(aanname && inv.herhaald)))
        return res.status(inv && inv.status || 409).json(inv || { error: 'Uitnodiging maken mislukt.' });
      direct = await neemAan(req.supplier, inv, a.key, aanname && a.id);
      if (direct && direct.error) return res.status(direct.status || 409).json(direct);
      if (aanname && !direct)
        return res.status(409).json({ error: 'De personeelsplek kon niet aan deze sollicitatie worden gekoppeld.' });
    } catch (e) {
      console.error('[staff-invite] veilige verwerking mislukt');
      return res.status(503).json({ error: 'De aanname kon niet veilig worden voltooid. Probeer opnieuw.' });
    }
    if (a.status === 'aangenomen' && direct)
      return res.json({ ok: true, herhaald: true, bedrijf: req.supplier.name, direct });
    a.status = 'aangenomen';

    // Een gezinsprofiel zonder eigen account krijgt de link op zijn eigen
    // sollicitatie. werkgeverSollicitatie() laat `plek` niet naar de werkgever.
    if (!direct && a.viaRTF) a.plek = { link: wervingsLink(req, inv.kassacode), at: new Date().toISOString() };
    ensureApplyChat(req.supplier.code, a); // ook na aanname: chatten om af te spreken
    save();
    logActivity(req.supplier.code, req.actor, 'nam ' + a.name + ' aan als ' + a.func, 'werving');
    sseToSupplier(req.supplier.code, 'sync', { scope: 'team' }, { staffId: null });
    sseToOffice('sync', { scope: 'team' });
    // Mee met het besluit; een eigen `if (a.key)`-blok liet een sollicitant
    // zonder lidsessie dit missen. Zie kern/werk-bezorging.js.
    notifyApplicant(a, req.supplier, { vervolg: direct
      ? { icon: 'ster', titel: 'Aangenomen bij ' + req.supplier.name,
          tekst: 'Welkom bij het team. Uw werkplek staat klaar in de app onder Mijn werkplekken; u hoeft niets meer in te vullen.' }
      : { icon: 'ster', titel: 'Aangenomen bij ' + req.supplier.name,
          tekst: a.plek ? 'Je plek staat klaar: open je sollicitaties in de app, daar staat je persoonlijke uitnodiging.'
            : 'Uw personeelsuitnodiging staat klaar. Vraag uw werkgever om de eenmalige beveiligde uitnodigingslink.' } });
    return res.json({ ok: true, bedrijf: req.supplier.name,
      // de kassacode blijft in het antwoord voor wie hem nog nodig heeft; is de
      // sollicitant al verbonden, dan is hij verbruikt en zegt 'direct' dat
      ...(direct ? { direct } : { invite: { kassacode: inv.kassacode, naam: a.name, func: a.func },
        link: wervingsLink(req, inv.kassacode) }) });
  }
  a.status = 'afgewezen';
  save();
  logActivity(req.supplier.code, req.actor, 'wees de sollicitatie van ' + a.name + ' af', 'werving');
  sseToSupplier(req.supplier.code, 'sync', { scope: 'team' }, { staffId: null });
  notifyApplicant(a, req.supplier);
  res.json({ ok: true });
});

require('./sollchat')(kern, { chatVan: werving.chat,
  sollicitatieVan: (code, id) => werving.sollicitatiesVan(code).find(x => x.id === id),
  heeftMeldingen: (key) => !!db.data.notifications[key] });

app.post('/api/supplier/vacature', supplierAuth, (req, res) => {
  if (!managerOnly(req, res)) return;
  const b = req.body || {};
  // Eerst keuren: een geweigerd formulier mag ook geen lege lijst opslaan.
  const list = werving.vacaturesVan(req.supplier.code);
  const bestaand = b.id ? list.find(v => v.id === b.id) : null;
  const vac = bestaand || { id: crypto.randomBytes(4).toString('hex'), at: new Date().toISOString() };
  const ingevuld = vulVacature(vac, b, VAC_SOORTEN);
  if (ingevuld.error) return res.status(400).json({ error: ingevuld.error });
  if (!bestaand) { list.unshift(vac); }
  werving.zetVacatures(req.supplier.code, list.slice(0, 40));
  save();
  logActivity(req.supplier.code, req.actor, (bestaand ? 'wijzigde de vacature ' : 'plaatste een vacature ') + ingevuld.func);
  sseToSupplier(req.supplier.code, 'sync', { scope: 'team' });
  res.json({ ok: true, vacatures: werving.vacaturesVan(req.supplier.code).slice(0, 40) });
});

app.post('/api/supplier/vacature/verwijder', supplierAuth, (req, res) => {
  if (!managerOnly(req, res)) return;
  const list = werving.vacaturesVan(req.supplier.code);
  const i = list.findIndex(v => v.id === req.body.id);
  if (i < 0) return res.status(404).json({ error: 'Vacature niet gevonden.' });
  const soort = req.body.action === 'sluit' || req.body.action === 'open';
  if (soort) { list[i].open = req.body.action === 'open'; }
  else { list.splice(i, 1); }
  save();
  sseToSupplier(req.supplier.code, 'sync', { scope: 'team' });
  res.json({ ok: true, vacatures: list.slice(0, 40) });
});

// de anonieme talentmatch: ./talentmatch.js (de opslag gaat als functie mee)
require('./talentmatch')(kern, { interesses: werving.talent });
};
