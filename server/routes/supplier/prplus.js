/* Supplier-submodule "prplus": de volle PR-kamer van elke zaak --
   campagneplanner (Salon-posts en aanbiedingen vooruit plannen; ./prplus-klok.js
   plaatst wat rijp is, elke minuut en bij elk overzicht),
   nieuwsbrief via RTMAIL alleen aan leden die zich bij deze zaak aanmeldden
   voor post (MARKETING.md par. 6.6a: volgen is geen toestemming; op codenaam,
   hoogstens 1 per 7 dagen, met de vaste afmeldregel), en bereik per post uit de bestaande
   Salon-data (geen nieuwe tracking, geen surveillance). */
module.exports = (kern) => {
  const { app, db, save, supplierAuth, managerOnly, schoon, logActivity, sseToSupplier, crypto, rtmail } = kern;

  const bak = code => {
    if (!db.data.campagnes) db.data.campagnes = {};
    if (!db.data.campagnes[code]) db.data.campagnes[code] = [];
    return db.data.campagnes[code];
  };
  /* KIJKEN ZONDER SCHEPPEN. `bak()` zet het vak van een zaak neer; dat hoort alleen op
     de weg die er een campagne aan TOEVOEGT. Op elke andere weg geeft dit de echte lijst
     (een splice landt in de opslag) of een lege die nergens aan vastzit: wie een campagne
     weghaalt die er niet staat krijgt een 404, en dan blijft er ook niets achter.
     Met PostgreSQL is dit het verschil tussen werken en niet werken: een verzoek dat iets
     neerzet zonder het op te slaan wordt daar geweigerd (500), en zo was het overzicht
     dicht voor elke zaak zonder campagne. */
  const kijk = code => (db.data.campagnes && Array.isArray(db.data.campagnes[code])) ? db.data.campagnes[code] : [];

  const { publiceerRijp } = require('./prplus-klok')(kern, kijk);
  const mag = require('./salon/mag')(kern);
  const { teLang } = require('./salon/postvorm');
  const klok = require('../../lib/klok');
  const moment = require('../../kern/marketing/moment');

  // Alleen wie zich bij deze zaak aanmeldde krijgt de brief: dezelfde regel
  // als de draaiboeken, en hetzelfde adres (opzet/kanalentoegang.js zaakpost): het
  // komt van de codenaam zelf. Eerst liep dit langs db.data.memberDir, en die is
  // met PostgreSQL leeg (kern/gids.js): in productie kreeg niemand de brief.
  const aanmelding = require('../../kern/marketing/aanmelding')({ db, save });
  const { AFMELDREGEL } = require('../../kern/marketing/draaiboeken');
  const klein = require('../../kern/kleinaantal');
  // de Email Analyst telt kliks per brief, nooit wie klikte (kern/marketing/kliks.js)
  const kliks = require('../../kern/marketing/kliks')({ db, save });
  const aangemeldeAdressen = (code) => aanmelding.aangemeld(code).map((c) => rtmail.normAdres(c)).filter(Boolean);

  app.post('/api/supplier/pr/overzicht', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code;
    await publiceerRijp([code]);
    const bereik = db.data.posts.filter(p => p.partnerCode === code).slice(0, 12).map(p => ({
      id: p.id, at: p.at, tekst: String(p.text || '').slice(0, 90),
      likes: (p.baseLikes || 0) + Object.keys(p.likedBy || {}).length,
      reacties: (p.comments || []).length,
      soort: p.deal ? 'deal' : p.poll ? 'poll' : 'post',
      claims: p.deal ? p.deal.claims.length : undefined,
      stemmen: p.poll ? p.poll.opties.reduce((a, o) => a + o.stemmen.length, 0) : undefined
    }));
    const nb = (db.data.nieuwsbrieven || {})[code] || null;
    const wie = aanmelding.stand(code); // een aantal, van gisteren, nooit namen (kern/kleinaantal.js)
    res.json({ ok: true, campagnes: kijk(code), bereik,
      nieuwsbrief: { laatste: nb && { ...nb, verstuurd: klein.getal(nb.verstuurd), tekst: klein.woorden(nb.verstuurd, 'keer bezorgd') },
        volgers: klein.getal(wie.length), tekst: klein.woorden(wie.length, 'aangemeld') + ' (stand van gisteren)',
        magWeer: !nb || Date.parse(nb.at) < Date.now() - 7 * 86400000 } });
  });

  /* INPLANNEN VRAAGT WAT PLAATSEN STRAKS OOK VRAAGT (./salon/mag.js), en een te lange tekst
     wordt geweigerd: een post waar niemand meer naar kijkt mag niet later pas stranden, of
     zonder zijn laatste zin op De Salon staan. De foto wordt nu vastgelegd en niet haar plek
     in de lijst: die schuift op zodra de zaak een andere foto weghaalt.
     En een gelijk plan is een dubbele klik, geen tweede post. Alleen wat op de planning staat
     telt: wat is tegengehouden gaat nergens heen, en mag dus wel opnieuw. */
  const isGelijk = (a, b) => ['soort', 'tekst', 'titel', 'geldigTot', 'photo', 'publiceerOp'].every(v => (a[v] || null) === (b[v] || null));
  app.post('/api/supplier/pr/plan', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code;
    const nee = mag(req.supplier);
    if (nee) return res.status(nee.status).json({ error: nee.error });
    const soort = req.body.soort === 'deal' ? 'deal' : 'post';
    const lang = soort === 'deal' ? teLang(req.body.titel, 'titel') || teLang(req.body.tekst, 'aanbieding') : teLang(req.body.tekst);
    if (lang) return res.status(lang.status).json({ error: lang.error });
    const tekst = schoon(req.body.tekst, 600);
    const titel = soort === 'deal' ? schoon(req.body.titel, 80) : '';
    if (!tekst) return res.status(400).json({ error: 'Schrijf eerst een tekst.' });
    if (soort === 'deal' && !titel) return res.status(400).json({ error: 'Geef de aanbieding een titel.' });
    const op = Date.parse(req.body.publiceerOp);
    if (Number.isFinite(op) && !moment.heeftZone(req.body.publiceerOp)) return res.status(400).json({ error: moment.ZONDER_ZONE });
    if (!Number.isFinite(op) || op < klok.nu() - 60000) return res.status(400).json({ error: 'Kies een moment in de toekomst.' });
    const pi = soort === 'deal' ? NaN : parseInt(req.body.photoIndex, 10);
    const photo = Number.isInteger(pi) ? (req.supplier.photos || [])[pi] : null;
    if (Number.isInteger(pi) && !photo) return res.status(400).json({ error: 'Deze foto staat niet op uw pagina. Kies een andere.' });
    const c = { id: crypto.randomBytes(4).toString('hex'), soort, tekst, titel: titel || null,
      geldigTot: /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.geldigTot || '')) ? req.body.geldigTot : null,
      photo: photo || null,
      publiceerOp: new Date(op).toISOString(), status: 'gepland', door: req.actor.name, at: new Date().toISOString() };
    const opPlanning = kijk(code).filter(x => x.status === 'gepland'), dubbel = opPlanning.find(x => isGelijk(x, c));
    if (dubbel) return res.json({ ok: true, campagne: dubbel, stondAl: true });
    if (opPlanning.length >= 20) return res.status(409).json({ error: 'Maximaal 20 geplande campagnes tegelijk.' });
    bak(code).push(c);
    save();
    logActivity(code, req.actor, 'plande een campagne (' + soort + ') voor ' + moment.momentTekst(c.publiceerOp, req.supplier));
    sseToSupplier(code, 'sync', { scope: 'pr' });
    res.json({ ok: true, campagne: c });
  });

  app.post('/api/supplier/pr/plan/weg', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const lijst = kijk(req.supplier.code);
    const i = lijst.findIndex(c => c.id === req.body.id && ['gepland', 'tegengehouden'].includes(c.status));
    if (i < 0) return res.status(404).json({ error: 'Geplande campagne niet gevonden.' });
    lijst.splice(i, 1);
    save();
    res.json({ ok: true });
  });

  /* DE BRIEF GAAT HEEL WEG OF NIET. Te lang is een weigering en geen brief zonder einde. En
     staat er niemand op de lijst, dan is er niets verstuurd: dan gaat ook de rem van zeven
     dagen niet lopen. Die rem hield tot 22 december 2026 een zaak een week tegen na een
     brief die niemand kreeg. */
  const BRIEF = { onderwerp: 120, tekst: 4000, adressen: 5000 };
  app.post('/api/supplier/pr/nieuwsbrief', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code;
    const vorige = (db.data.nieuwsbrieven || {})[code];
    if (vorige && Date.parse(vorige.at) > Date.now() - 7 * 86400000)
      return res.status(429).json({ error: 'Hoogstens 1 nieuwsbrief per 7 dagen: zo blijft de brief welkom.' });
    const heel = { onderwerp: String(req.body.onderwerp || '').trim(), tekst: String(req.body.tekst || '').trim() };
    for (const deel of ['onderwerp', 'tekst']) if (heel[deel].length > BRIEF[deel])
      return res.status(400).json({ error: (deel === 'tekst' ? 'Een brief' : 'Een onderwerp') + ' is hooguit ' + BRIEF[deel] + ' tekens; dit zijn er ' + heel[deel].length + '. Kort hem in.' });
    const onderwerp = schoon(heel.onderwerp, BRIEF.onderwerp), tekst = heel.tekst;
    if (!onderwerp || !tekst) return res.status(400).json({ error: 'Geef de brief een onderwerp en een tekst.' });
    const van = rtmail.adresVoor('zaak', code);
    const adressen = aangemeldeAdressen(code);
    if (!adressen.length) return res.status(409).json({ error: 'Er is nog niemand aangemeld voor post van uw zaak. De brief is niet verstuurd; u kunt hem versturen zodra er aanmeldingen zijn.' });
    const brief = tekst + '\n\n-- \n' + AFMELDREGEL;
    /* De brief gaat naar iedereen of naar niemand (kern/rtmail-bezorg.js). */
    const r = rtmail.mailing({ van, onderwerp, tekst: brief, soort: 'nieuwsbrief', bron: 'zaak' }, adressen.slice(0, BRIEF.adressen));
    if (r.error) return res.status(409).json({ error: r.error });
    const verstuurd = r.bezorgd;
    kliks.telMail(code, 'nieuwsbrief:' + new Date().toISOString(), r, onderwerp);
    if (!db.data.nieuwsbrieven) db.data.nieuwsbrieven = {};
    db.data.nieuwsbrieven[code] = { onderwerp, at: new Date().toISOString(), verstuurd: klein.getal(verstuurd), door: req.actor.name };
    save();
    const tekstAantal = klein.woorden(verstuurd, 'aangemelde leden') + (adressen.length > BRIEF.adressen ? ' (meer kan niet in een brief)' : '');
    logActivity(code, req.actor, 'verstuurde een nieuwsbrief aan ' + tekstAantal);
    res.json({ ok: true, verstuurd: klein.getal(verstuurd), volgers: klein.getal(adressen.length), tekst: tekstAantal });
  });

};
