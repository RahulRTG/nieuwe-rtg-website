/* Routes "leerhuis" (RTG Academy, ACADEMY.md): de HTTP-deur naar
   server/kern/leerhuis. Drie routes, en de kern doet het werk.

   DE ACTOR KOMT UIT DE SESSIE, NOOIT UIT HET LIJF (AUTHORITY.md grens 1): de
   kern krijgt `lid:<account-id>` uit `req.session.key`.

   BESLUITEN (ACADEMY.md par. 5): B5 certificaat alleen bij `volwassen()`; B4
   een 503 is "onbekend" (eerst `uitkomst`); B2 relatie uit de bron; B7
   startpakket; een mens op codenaam aanwijzen met reden en spoor.

   STANDAARD UIT (functie `leerhuis`), en elke handeling draagt een SLEUTEL. */
'use strict';

const { maakLeerhuis } = require('../kern/leerhuis');
const { idVanKey } = require('../lib/lidsleutel');
const { maakVolwassen } = require('../kern/volwassen');
const { maakNaamVan } = require('../kern/leerhuis/namen');
/* De bundel komt uit de opslag zelf (zoals supplier/kassa.js), niet van de kern. */
const { bijeen, inBundel } = require('../db');

module.exports = (kern) => {
  const { app, auth, db, save, accounts, kluisAuth, concernLeerhuis } = kern;
  /* Besluit B2: de relatie komt uit de bron van het leerhuis (kern/leerhuis/bron.js).
     rtfos wordt pas NA dit bestand opgehangen (opzet/kernlaag7.js), dus die
     bron wordt bij de vraag opgezocht en niet bij het ophangen. */
  const rtfInStad = (key, stad) => !!(kern.rtfos && kern.rtfos.vrijwilligerportaal.account.inStad(key, stad));
  const bronToets = require('../kern/leerhuis/bron').maakBronToets({ accounts, employmentVanPersoon: concernLeerhuis.employmentVanPersoon, entiteitVind: concernLeerhuis.entiteitVind, rtfInStad });
  const educationReleaseToets=(releaseRef,academyOrganization,academyContext)=>kern.library.education.resolve({
    releaseRef,academyOrganization,academyContext});
  const lessenVan = require('../kern/leerhuis/lessen').maakLessen({ rtfos: () => kern.rtfos, livinglab: () => kern.livinglab });
  const leerhuis = maakLeerhuis({ db, save, bijeen, inBundel, bronToets, educationReleaseToets, lessenVan });
  /* Alleen de schaduwtellers van B1 LEZEN; de meelezer hangt in opzet/kantoordeur.js. */
  const schaduw = require('../kern/leerhuis/schaduw').maakLeerhuisSchaduw({ db, save });
  /* Dezelfde fabriek als kern.volwassen: de kern wordt niet breder (kernBreedte). */
  const volwassen = maakVolwassen({ accounts });
  /* Een cockpit toont mensen op codenaam. */
  const naamVan = maakNaamVan((k) => kern.codenaamVan(k));
  /* Op codenaam aanwijzen: kern/leerhuis/aanwijzen.js. */
  const aanwijzen = require('../kern/leerhuis/aanwijzen').maakAanwijzen({ idVanKey,
    keyVanCodenaam: (c) => kern.keyVanCodenaam(c), noteerVast: (r) => require('../inzagelog').noteerVast(r) });

  function actor(req, res) {
    const id = idVanKey(req.session && req.session.key);
    if (id == null) { res.status(403).json({ error: 'Het leerhuis hoort bij een eigen RTG-account.' }); return null; }
    return 'lid:' + id;
  }
  /* Aantoonbaar 18+? Alleen een lid met een account; anders telt het als nee. */
  const volwassenLid = (persoon) => {
    const m = /^lid:(\d+)$/.exec(String(persoon || ''));
    return !!(m && volwassen('user-' + m[1]));
  };
  const stuur = (res, r) => (r && r.ok === false)
    ? res.status(r.status || 400).json({ error: r.reden, hoe: r.hoe || null, opbouw: r.opbouw || null })
    : res.json(Object.assign({ ok: true }, r));

  app.post('/api/leerhuis/doe', auth, async (req, res) => {
    const door = actor(req, res); if (!door) return;
    const b = req.body || {};
    if (b.actie === 'orgOpen') return res.status(403).json({ error: 'Een leerhuis openen doet het kantoor op naam.', hoe: 'POST /api/office/leerhuis/open' });
    const sleutel = String(b.sleutel || req.get('idempotency-key') || '').slice(0, 80);
    if (!sleutel) return res.status(400).json({ error: 'Elke handeling draagt een sleutel; zonder sleutel is een herhaling een tweede handeling.' });
    if (b.actie === 'startpakketLaden') return stuur(res, leerhuis.startpakketLaden(String(b.org || ''), door, b.invoer && b.invoer.pakket));
    const a = await aanwijzen(leerhuis.stand(String(b.org || '')), String(b.actie || ''), b.invoer || {}, door);
    if (!a.ok) return stuur(res, a);
    const invoer = a.invoer;
    if (b.actie === 'certificaatUitgeven' && !volwassenLid(invoer.persoon))
      return res.status(403).json({ error: 'Een certificaat krijgt alleen wie aantoonbaar 18 of ouder is.',
        hoe: 'leren, oefenen en bewijs gaan gewoon door; zie ACADEMY.md besluit B5' });
    stuur(res, await leerhuis.doeVast(String(b.org || ''), String(b.actie || ''), invoer, door, { sleutel }));
  });

  app.post('/api/leerhuis/lees', auth, require('./leerhuis-lezen')({ actor, leerhuis, volwassenLid, naamVan, schaduw }));

  /* Besluit B6: het leerhuis van een organisatie opent een mens van het kantoor
     OP NAAM, nooit de gedeelde code. De eerste eigenaar is een lid met een
     account; de opener staat als actor in de eerste regel van het spoor. */
  app.post('/api/office/leerhuis/open', kluisAuth, async (req, res) => {
    const id = idVanKey(req.kantoorKey);
    if (id == null) return res.status(403).json({ error: 'Een leerhuis opent een mens van het kantoor op naam.' });
    const b = req.body || {};
    const eigenaar = idVanKey(String(b.eigenaar || ''));
    if (eigenaar == null) return res.status(400).json({ error: 'De eerste eigenaar is een lid (user-<id>).' });
    /* Met een bron moet de eerste eigenaar er zelf in staan: anders opent het
       kantoor een leerhuis waarin niemand iets mag. */
    if (b.bron && bronToets(b.bron, 'lid:' + eigenaar) !== true)
      return res.status(409).json({ error: 'De eerste eigenaar staat niet in de bron van dit leerhuis.' });
    stuur(res, await leerhuis.doeVast(String(b.id || ''), 'orgOpen',
      { id: b.id, soort: b.soort, naam: b.naam, eigenaar: 'lid:' + eigenaar, bron: b.bron || null }, 'lid:' + id, { sleutel: 'open:' + String(b.id || '') }));
  });
};
