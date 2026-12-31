/* Staff (deelmodule): VERGETEN UIT TE KLOKKEN.

   De lus, helemaal rond:
     medewerker   geeft zijn eindtijd door (/klok/voorstel); de regel is dan dicht,
                  dus hij kan gewoon weer inklokken, maar telt nog niet voor het loon
     manager      kijkt hem na (/klok/beoordeel): goed, een andere eindtijd, of
                  afwijzen met een reden; of hij boekt zelf (/klok/correctie). Wat hij
                  afwees kan hij later alsnog zelf vaststellen, ook als de medewerker
                  niets meer doorgeeft of niet meer in dienst is
     medewerker   krijgt het besluit in zijn eigen bel en kan na een afwijzing een
                  nieuwe eindtijd doorgeven
     niemand      reageert: de loonrun noemt de regel als hoge bevinding en wordt
                  niet definitief (kern/payroll/uren.js)

   Wanneer een eindtijd mag, en wie eigen uren vaststelt: ./klok-regels.js.
   De stand staat op de klokregel zelf (`keur`), niet in een tweede lijst. */
'use strict';
const klok = require('../../lib/klok');

const zin = (e) => String(e.in).slice(0, 10);

module.exports = (actx) => {
  const { accounts, app, crypto, db, klokVan, logActivity, managerOnly, notifySupplier, payrollOS, save, schoon, sseToSupplier, supplierAuth } = actx;
  const dienst = require('../../kern/dienst-opslag')({ db });
  const regelVan = (code, id) => dienst.klok(code).find(e => e && String(e.id) === String(id || '')) || null;

  const { EIGEN, eindFout, overlapt, maandLet, eigen, eigenNee } = require('./klok-regels')({ accounts, dienst, payrollOS });
  function klaar(req, res, staffId, bericht, extra) {
    if (bericht && String(staffId) !== String(req.actor.staffId)) notifySupplier.medewerkers(req.supplier.code, [[staffId, { icon: 'klok', ...bericht }]], () => {});
    save();
    sseToSupplier(req.supplier.code, 'sync', { scope: 'klok' }, { staffId });
    res.json({ ok: true, ...klokVan(req.supplier.code, staffId), ...extra });
  }

  /* Klokcorrectie (alleen de manager): uren bijboeken voor wie vergat te klokken,
     of met `klokId` een dienst afsluiten die nog openstaat. De correctie draagt de
     naam van de manager en voedt dezelfde klok als het salarisvoorstel. */
  app.post('/api/staff/klok/correctie', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code, b = req.body || {};
    const staffId = parseInt(b.staffId, 10);
    const open = b.klokId ? regelVan(code, b.klokId) : null;
    // wie weg is houdt recht op zijn uren: een dienst die nog openstaat is dan toch af te sluiten
    const wie = accounts.listStaff(code).find(m => m.id === staffId) || (open && open.staffId === staffId ? { name: open.name || 'een oud-medewerker' } : null);
    if (!wie) return res.status(404).json({ error: 'Onbekend teamlid.' });
    if (b.klokId && (!open || open.staffId !== staffId)) return res.status(404).json({ error: 'Deze dienst staat niet bij dit teamlid.' });
    if (eigenNee(req, staffId)) return res.status(403).json({ error: EIGEN });
    if (open && open.out) return res.status(409).json({ error: 'Deze dienst is al afgesloten.' });
    const inAt = new Date(open ? open.in : b.in), uitAt = new Date(b.uit);
    const fout = eindFout(inAt, uitAt);
    if (fout) return res.status(400).json({ error: fout });
    if (overlapt(code, staffId, inAt, uitAt, open && open.id))
      return res.status(409).json({ error: 'Er staat al een dienst op deze tijd. Er is niets dubbel geboekt.' });
    const door = { out: uitAt.toISOString(), correctie: req.actor.name, ...(eigen(req, staffId) ? { eigen: true } : {}) };
    if (open) Object.assign(open, door);
    else dienst.zetKlok(code, [{ id: crypto.randomBytes(4).toString('hex'), staffId, name: wie.name, in: inAt.toISOString(), ...door }]
      .concat(dienst.klok(code)).slice(0, 4000));
    logActivity(code, req.actor, 'boekte een klokcorrectie voor ' + wie.name, 'klok-correctie');
    const let1 = maandLet(code, inAt);
    klaar(req, res, staffId, { title: 'Uw uren zijn aangevuld', body: req.actor.name + ' vulde uw dienst van ' + zin({ in: inAt.toISOString() }) + ' aan. Klopt dit niet, vraag het dan na.' }, let1 ? { let: let1 } : {});
  });

  /* De medewerker geeft zijn eigen eindtijd door. */
  app.post('/api/staff/klok/voorstel', supplierAuth, (req, res) => {
    if (!req.actor.staffId) return res.status(403).json({ error: 'Alleen met een persoonlijke login.' });
    const code = req.supplier.code, e = regelVan(code, (req.body || {}).id);
    if (!e || e.staffId !== req.actor.staffId) return res.status(404).json({ error: 'Deze dienst staat niet op uw naam.' });
    const stand = e.keur && e.keur.stand;
    if (e.out && stand !== 'wacht' && stand !== 'afgewezen') return res.status(409).json({ error: 'Deze dienst is al afgesloten.' });
    const inAt = new Date(e.in), uitAt = new Date((req.body || {}).uit);
    const fout = eindFout(inAt, uitAt, e);
    if (fout) return res.status(400).json({ error: fout });
    if (stand === 'wacht' && e.out === uitAt.toISOString()) return res.json({ ok: true, herhaald: true, ...klokVan(code, e.staffId) });
    if (overlapt(code, e.staffId, inAt, uitAt, e.id)) return res.status(409).json({ error: 'U staat op die tijd al bij een andere dienst.' });
    e.out = uitAt.toISOString();
    e.keur = { stand: 'wacht', at: klok.datum().toISOString() };
    if (stand !== 'wacht') notifySupplier(code, { icon: 'klok', title: 'Uren nakijken', body: req.actor.name + ' vergat uit te klokken op ' + zin(e) + ' en gaf een eindtijd door. Kijk die na bij Personeel.', alleenVoor: { staffId: null } });
    logActivity(code, req.actor, 'gaf een vergeten uitkloktijd door', 'klok-correctie');
    klaar(req, res, e.staffId, null);
  });

  /* De manager kijkt hem na, op de eindtijd die hij zag (`gezien`): paste de medewerker
     hem intussen aan, dan kijkt de manager eerst opnieuw. */
  app.post('/api/staff/klok/beoordeel', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const code = req.supplier.code, b = req.body || {}, e = regelVan(code, b.id);
    if (!e || !e.keur) return res.status(404).json({ error: 'Deze dienst wacht niet op u.' });
    if (eigenNee(req, e.staffId)) return res.status(403).json({ error: EIGEN });
    const reden = schoon(b.reden, 200), dag = zin(e), wat = String(b.besluit || '');
    // een afgewezen dienst kan de manager alsnog zelf vaststellen, met een eindtijd en een reden
    if (e.keur.stand !== 'wacht' && !(e.keur.stand === 'afgewezen' && wat === 'anders')) return res.status(409).json({ error: 'Deze dienst is al nagekeken.' });
    if (!['goed', 'anders', 'afwijzen'].includes(wat)) return res.status(400).json({ error: 'Kies goed, anders of afwijzen.' });
    if (b.gezien == null ? wat === 'goed' : String(b.gezien) !== e.out)
      return res.status(409).json({ code: 'EINDTIJD_GEWIJZIGD', error: 'De eindtijd is intussen aangepast. Kijk opnieuw voordat u beslist.' });
    if (wat !== 'goed' && !reden) return res.status(400).json({ error: 'Schrijf erbij waarom; de medewerker leest dat.' });
    if (wat === 'anders') {
      const inAt = new Date(e.in), uitAt = new Date(b.uit), fout = eindFout(inAt, uitAt, e);
      if (fout) return res.status(400).json({ error: fout });
      if (overlapt(code, e.staffId, inAt, uitAt, e.id)) return res.status(409).json({ error: 'Er staat al een dienst op deze tijd.' });
      e.out = uitAt.toISOString();
    }
    e.keur = { stand: wat === 'afwijzen' ? 'afgewezen' : 'goed', door: req.actor.name, at: klok.datum().toISOString(), ...(reden ? { reden } : {}) };
    if (wat !== 'afwijzen') Object.assign(e, { correctie: req.actor.name }, eigen(req, e.staffId) ? { eigen: true } : {});
    logActivity(code, req.actor, 'keek een vergeten uitkloktijd na van ' + e.name, 'klok-correctie');
    const let1 = wat !== 'afwijzen' && maandLet(code, new Date(e.in));
    klaar(req, res, e.staffId, wat === 'goed' ? { title: 'Uw uren zijn goedgekeurd', body: 'Uw dienst van ' + dag + ' telt mee.' }
      : wat === 'anders' ? { title: 'Uw uren zijn aangepast', body: 'Uw dienst van ' + dag + ' kreeg een andere eindtijd: ' + reden }
        : { title: 'Uw uren zijn afgekeurd', body: 'Uw dienst van ' + dag + ' telt nog niet mee: ' + reden + ' Geef een andere eindtijd door.' }, let1 ? { let: let1 } : {});
  });
};
