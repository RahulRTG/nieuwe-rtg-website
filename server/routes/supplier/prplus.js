/* Supplier-submodule "prplus": de volle PR-kamer van elke zaak --
   campagneplanner (Salon-posts en aanbiedingen vooruit plannen; een stille
   minuutklok publiceert wat rijp is, en elk overzicht publiceert ook lazy),
   nieuwsbrief via RTMAIL alleen aan leden die zich bij deze zaak aanmeldden
   voor post (MARKETING.md par. 6.6a: volgen is geen toestemming; op codenaam,
   hoogstens 1 per 7 dagen, met de vaste afmeldregel), en bereik per post uit de bestaande
   Salon-data (geen nieuwe tracking, geen surveillance). */
module.exports = (kern) => {
  const { app, db, save, supplierAuth, managerOnly, findSupplier, schoon, logActivity, sseToSupplier, broadcastSync, salonNaarVolgers, crypto, rtmail } = kern;
  const { salon } = kern.salonZaak;

  const bak = code => {
    if (!db.data.campagnes) db.data.campagnes = {};
    if (!db.data.campagnes[code]) db.data.campagnes[code] = [];
    return db.data.campagnes[code];
  };
  /* KIJKEN ZONDER SCHEPPEN, en dat onderscheid is hier geen netheid.

     `bak()` zet het vak van een zaak neer die er nog geen had. Op de weg die
     werkelijk een campagne TOEVOEGT hoort dat ook zo; op elke andere weg is het
     verkeerd. Wie een geplande campagne weghaalt die er niet staat krijgt een
     404, en dan hoort er niets achter te blijven -- anders zeggen de statuscode
     en de database twee verschillende dingen over hetzelfde verzoek.

     Bestaat het vak wel, dan geeft dit de ECHTE lijst terug en geen kopie: een
     splice erop landt gewoon in de opslag. Bestaat het niet, dan krijg je een
     lege lijst die nergens aan vastzit, en loopt elke zoektocht dood op een
     nette 404. */
  const kijk = code => (db.data.campagnes && Array.isArray(db.data.campagnes[code])) ? db.data.campagnes[code] : [];

  function publiceer(s, c) {
    const post = {
      id: Date.now() + Math.floor(Math.random() * 999),
      author: s.name, tier: 'partner', partner: true, partnerCode: s.code,
      place: s.city, visual: null,
      photo: c.photo || (Number.isInteger(c.photoIndex) && s.photos && s.photos[c.photoIndex]) || null,
      text: c.tekst, lang: 'nl', at: new Date().toISOString(),
      baseLikes: 0, likedBy: {}, comments: []
    };
    if (c.soort === 'deal') { post.deal = { titel: c.titel, geldigTot: c.geldigTot || null, claims: [] }; post.photo = null; }
    db.data.posts.unshift(post);
    salon.kap();
    c.status = 'geplaatst'; c.geplaatstOp = new Date().toISOString(); c.postId = post.id;
    salonNaarVolgers(s, c.soort === 'deal' ? c.titel : c.tekst);
    broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
  }

  function publiceerRijp(code) {
    const s = findSupplier(code);
    if (!s) return 0;
    let n = 0;
    for (const c of bak(code)) if (c.status === 'gepland' && Date.parse(c.publiceerOp) <= Date.now()) { publiceer(s, c); n++; }
    if (n) save();
    return n;
  }

  // de stille minuutklok: ook zonder dat iemand het kantoor opent gaat de
  // geplande campagne live (unref: houdt het proces niet wakker)
  const klok = setInterval(() => {
    try { require('../../kern/dienstidentiteit').alsDienst('prplus', () => { for (const code of Object.keys(db.data.campagnes || {})) publiceerRijp(code); }); } catch (e) {}
  }, 60000);
  if (klok.unref) klok.unref();

  // Alleen wie zich bij deze zaak aanmeldde krijgt de brief: dezelfde regel
  // als de draaiboeken. Het adres loopt via de codenaam uit de ledengids --
  // de echte naam blijft in de kluis.
  const aanmelding = require('../../kern/marketing/aanmelding')({ db, save });
  const { AFMELDREGEL } = require('../../kern/marketing/draaiboeken');
  // de Email Analyst telt kliks per brief, nooit wie klikte (kern/marketing/kliks.js)
  const kliks = require('../../kern/marketing/kliks')({ db, save });
  function aangemeldeAdressen(code) {
    const wie = new Set(aanmelding.aangemeld(code));
    const uit = [];
    for (const [key, lid] of Object.entries(db.data.memberDir || {})) {
      if (!lid || !wie.has(lid.codename)) continue;
      const rollen = (db.data.accountRollen || {})[key] || [];
      uit.push(rtmail.adresVoor(rtmail.soortVoor({ tier: lid.tier, rollen }), lid.codename));
    }
    return uit;
  }

  app.post('/api/supplier/pr/overzicht', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code;
    publiceerRijp(code);
    const bereik = db.data.posts.filter(p => p.partnerCode === code).slice(0, 12).map(p => ({
      id: p.id, at: p.at, tekst: String(p.text || '').slice(0, 90),
      likes: (p.baseLikes || 0) + Object.keys(p.likedBy || {}).length,
      reacties: (p.comments || []).length,
      soort: p.deal ? 'deal' : p.poll ? 'poll' : 'post',
      claims: p.deal ? p.deal.claims.length : undefined,
      stemmen: p.poll ? p.poll.opties.reduce((a, o) => a + o.stemmen.length, 0) : undefined
    }));
    const nb = (db.data.nieuwsbrieven || {})[code] || null;
    res.json({ ok: true, campagnes: bak(code), bereik,
      nieuwsbrief: { laatste: nb, volgers: aanmelding.aangemeld(req.supplier.code).length,
        magWeer: !nb || Date.parse(nb.at) < Date.now() - 7 * 86400000 } });
  });

  app.post('/api/supplier/pr/plan', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code;
    if (kijk(code).filter(c => c.status === 'gepland').length >= 20) return res.status(409).json({ error: 'Maximaal 20 geplande campagnes tegelijk.' });
    const soort = req.body.soort === 'deal' ? 'deal' : 'post';
    const tekst = schoon(req.body.tekst, 600);
    const titel = schoon(req.body.titel, 80);
    if (!tekst) return res.status(400).json({ error: 'Schrijf eerst een tekst.' });
    if (soort === 'deal' && !titel) return res.status(400).json({ error: 'Geef de aanbieding een titel.' });
    const op = Date.parse(req.body.publiceerOp);
    if (!Number.isFinite(op) || op < Date.now() - 60000) return res.status(400).json({ error: 'Kies een moment in de toekomst.' });
    const pi = parseInt(req.body.photoIndex, 10);
    const c = { id: crypto.randomBytes(4).toString('hex'), soort, tekst, titel: titel || null,
      geldigTot: /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.geldigTot || '')) ? req.body.geldigTot : null,
      photoIndex: Number.isInteger(pi) ? pi : null,
      publiceerOp: new Date(op).toISOString(), status: 'gepland', door: req.actor.name, at: new Date().toISOString() };
    bak(code).push(c);
    save();
    logActivity(code, req.actor, 'plande een campagne (' + soort + ') voor ' + c.publiceerOp.slice(0, 16).replace('T', ' '));
    sseToSupplier(code, 'sync', { scope: 'pr' });
    res.json({ ok: true, campagne: c });
  });

  app.post('/api/supplier/pr/plan/weg', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const lijst = kijk(req.supplier.code);
    const i = lijst.findIndex(c => c.id === req.body.id && c.status === 'gepland');
    if (i < 0) return res.status(404).json({ error: 'Geplande campagne niet gevonden.' });
    lijst.splice(i, 1);
    save();
    res.json({ ok: true });
  });

  app.post('/api/supplier/pr/nieuwsbrief', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code;
    if (!db.data.nieuwsbrieven) db.data.nieuwsbrieven = {};
    const vorige = db.data.nieuwsbrieven[code];
    if (vorige && Date.parse(vorige.at) > Date.now() - 7 * 86400000)
      return res.status(429).json({ error: 'Hoogstens 1 nieuwsbrief per 7 dagen: zo blijft de brief welkom.' });
    const onderwerp = schoon(req.body.onderwerp, 120);
    const tekst = String(req.body.tekst || '').trim().slice(0, 4000);
    if (!onderwerp || !tekst) return res.status(400).json({ error: 'Geef de brief een onderwerp en een tekst.' });
    const van = rtmail.adresVoor('zaak', code);
    const adressen = aangemeldeAdressen(code);
    const brief = tekst + '\n\n-- \n' + AFMELDREGEL;
    const ids = [];
    for (const naar of adressen.slice(0, 5000)) {
      const m = naar ? rtmail.stuur({ van, naar, onderwerp, tekst: brief, soort: 'nieuwsbrief', bron: 'zaak' }) : null;
      if (m && !m.error) ids.push(m.id);
    }
    const verstuurd = ids.length;
    kliks.telMail(code, 'nieuwsbrief:' + new Date().toISOString(), ids, onderwerp);
    db.data.nieuwsbrieven[code] = { onderwerp, at: new Date().toISOString(), verstuurd, door: req.actor.name };
    save();
    logActivity(code, req.actor, 'verstuurde een nieuwsbrief aan ' + verstuurd + ' aangemelde(n)');
    res.json({ ok: true, verstuurd, volgers: adressen.length });
  });

};
