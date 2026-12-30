/* Supplier-submodule "prplus": de volle PR-kamer van elke zaak --
   campagneplanner (Salon-posts en aanbiedingen vooruit plannen; ./prplus-klok.js
   plaatst wat rijp is, elke minuut en bij elk overzicht),
   nieuwsbrief via RTMAIL alleen aan leden die zich bij deze zaak aanmeldden
   voor post (MARKETING.md par. 6.6a: volgen is geen toestemming; op codenaam,
   hoogstens 1 per 7 dagen, met de vaste afmeldregel), en bereik per post uit de bestaande
   Salon-data (geen nieuwe tracking, geen surveillance). */
module.exports = (kern) => {
  const { app, db, save, supplierAuth, managerOnly, schoon, logActivity, sseToSupplier, crypto, rtmail } = kern;

  // de geplande posts van een zaak: kijken schept niets (kern/salon/planning.js), erbij zetten doet ./prplus-plan.js
  const kijk = kern.salonZaak.planning.lijst;
  const { publiceerRijp, ronde, RONDE_MS } = require('./prplus-klok')(kern);
  /* De klok tikt HIER: dit bestand draagt de functie PR Plus, en een klok die aan geen
     functie hangt is voor de boardroom onzichtbaar (scripts/wekkers.js). */
  const tik = setInterval(() => nooitStil('pr-klok', () => require('../../kern/dienstidentiteit').alsDienst('prplus', ronde, { eigenVastlegging: true })), RONDE_MS);
  if (tik.unref) tik.unref(); // houdt het proces niet wakker
  const zetOpPlanning = require('./prplus-plan')(kern);
  const mag = require('./salon/mag')(kern);
  const { teLang } = require('./salon/postvorm');
  const klok = require('../../lib/klok');
  const { nooitStil } = require('../../lib/klokbeurt');
  const moment = require('../../kern/marketing/moment'), { momentVoor } = require('../../kern/marketing/uitgangregels');

  // Alleen wie zich bij deze zaak aanmeldde krijgt de brief: dezelfde regel
  // als de draaiboeken, en hetzelfde adres (opzet/kanalentoegang.js zaakpost): het
  // komt van de codenaam zelf. Eerst liep dit langs db.data.memberDir, en die is
  // met PostgreSQL leeg (kern/gids.js): in productie kreeg niemand de brief.
  const aanmelding = require('../../kern/marketing/aanmelding')({ db, save });
  const { AFMELDREGEL } = require('../../kern/marketing/draaiboeken');
  const klein = require('../../kern/kleinaantal');
  // de rem van zeven dagen en de maat, samen met het draaiboek Nieuwsbrief op de balie
  const nieuwsbrief = require('../../kern/marketing/nieuwsbrief'), brieven = nieuwsbrief({ db, save });
  // de Email Analyst telt kliks per brief, nooit wie klikte (kern/marketing/kliks.js)
  const kliks = require('../../kern/marketing/kliks')({ db, save });
  const aangemeldeAdressen = (code) => aanmelding.aangemeld(code).map((c) => rtmail.normAdres(c)).filter(Boolean);

  app.post('/api/supplier/pr/overzicht', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code;
    await publiceerRijp([code]);
    const bereik = db.data.posts.filter(p => p.partnerCode === code && !p.archief).slice(0, 12).map(p => ({
      id: p.id, at: p.at, tekst: String(p.text || '').slice(0, 90),
      likes: (p.baseLikes || 0) + Object.keys(p.likedBy || {}).length,
      reacties: (p.comments || []).length,
      soort: p.deal ? 'deal' : p.poll ? 'poll' : 'post',
      claims: p.deal ? p.deal.claims.length : undefined,
      verzilverd: p.deal ? p.deal.claims.filter(c => kern.codebewijsZaak.salonClaimcode.publiek(p, c).status === 'verzilverd').length : undefined,
      stemmen: p.poll ? p.poll.opties.reduce((a, o) => a + o.stemmen.length, 0) : undefined
    }));
    const wie = aanmelding.stand(code); // een aantal, van gisteren, nooit namen (kern/kleinaantal.js)
    res.json({ ok: true, campagnes: kijk(code), bereik,
      nieuwsbrief: { ...brieven.stand(code), volgers: klein.getal(wie.length), tekst: klein.woorden(wie.length, 'aangemeld') + ' (stand van gisteren)' } });
  });

  /* INPLANNEN VRAAGT WAT PLAATSEN STRAKS OOK VRAAGT (./salon/mag.js), en een te lange tekst
     wordt geweigerd: een post waar niemand meer naar kijkt mag niet later pas stranden, of
     zonder zijn laatste zin op De Salon staan. De foto wordt nu vastgelegd en niet haar plek
     in de lijst: die schuift op zodra de zaak een andere foto weghaalt. En het moment ligt
     binnen een jaar, net als op de balie: verder weg is een verkeerd jaartal.
     En een gelijk plan is een dubbele klik, geen tweede post: ./prplus-plan.js. */
  app.post('/api/supplier/pr/plan', supplierAuth, async (req, res) => {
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
    const grens = momentVoor('salon', req.body.publiceerOp);
    if (grens.error) return res.status(grens.status).json({ error: grens.error });
    const pi = soort === 'deal' ? NaN : parseInt(req.body.photoIndex, 10);
    const photo = Number.isInteger(pi) ? (req.supplier.photos || [])[pi] : null;
    if (Number.isInteger(pi) && !photo) return res.status(400).json({ error: 'Deze foto staat niet op uw pagina. Kies een andere.' });
    const c = { id: crypto.randomBytes(4).toString('hex'), soort, tekst, titel: titel || null,
      geldigTot: /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.geldigTot || '')) ? req.body.geldigTot : null,
      photo: photo || null,
      publiceerOp: new Date(op).toISOString(), status: 'gepland', door: req.actor.name, at: new Date().toISOString() };
    const r = await zetOpPlanning(code, c);
    if (r.error) return res.status(409).json({ error: r.error });
    if (r.stondAl) return res.json({ ok: true, ...r });
    logActivity(code, req.actor, 'plande een campagne (' + soort + ') voor ' + moment.momentTekst(c.publiceerOp, req.supplier));
    sseToSupplier(code, 'sync', { scope: 'pr' });
    res.json({ ok: true, campagne: c });
  });

  /* Weghalen meldt zich net als inplannen: een collega ziet hem meteen verdwijnen, en het
     logboek noemt het. Anders lijkt hij voor wie het naleest nog te komen. Was de klok net
     eerder, dan zegt het antwoord dat: hij is dan al voor iedereen te lezen. */
  app.post('/api/supplier/pr/plan/weg', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code, lijst = kijk(code), i = lijst.findIndex(x => x && x.id === req.body.id), c = lijst[i];
    if (!c) return res.status(404).json({ error: 'Geplande campagne niet gevonden.' });
    if (c.status === 'geplaatst') return res.status(409).json({ error: (c.soort === 'deal' ? 'Deze aanbieding' : 'Deze post') + ' staat al op De Salon; van de planning halen kan niet meer.' });
    lijst.splice(i, 1);
    save();
    logActivity(code, req.actor, 'haalde een ' + (c.status === 'gepland' ? 'geplande' : 'niet geplaatste') + ' campagne (' + c.soort + ') voor ' + moment.momentTekst(c.publiceerOp, req.supplier) + ' weg');
    sseToSupplier(code, 'sync', { scope: 'pr' });
    res.json({ ok: true });
  });

  /* DE BRIEF GAAT HEEL WEG OF NIET. Te lang is een weigering en geen brief zonder einde. En
     staat er niemand op de lijst, dan is er niets verstuurd en loopt er ook geen rem. */
  const BRIEF = { onderwerp: 120, tekst: 4000 };
  app.post('/api/supplier/pr/nieuwsbrief', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code;
    const rem = brieven.rem(code);
    if (rem) return res.status(rem.status).json({ error: rem.error });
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
    const r = rtmail.mailing({ van, onderwerp, tekst: brief, soort: 'nieuwsbrief', bron: 'zaak' }, adressen.slice(0, nieuwsbrief.MAX));
    if (r.error) return res.status(409).json({ error: r.error });
    const verstuurd = r.bezorgd;
    kliks.telMail(code, 'nieuwsbrief:' + new Date().toISOString(), r, onderwerp);
    brieven.verstuurd(code, { onderwerp, aantal: verstuurd, door: req.actor.name });
    const tekstAantal = klein.woorden(verstuurd, 'aangemelde leden') + (adressen.length > nieuwsbrief.MAX ? ' (meer kan niet in een brief)' : '');
    logActivity(code, req.actor, 'verstuurde een nieuwsbrief aan ' + tekstAantal);
    res.json({ ok: true, verstuurd: klein.getal(verstuurd), volgers: klein.getal(adressen.length), tekst: tekstAantal });
  });

};
