/* Kassa (deelmodule): de retour. Stond in ./premium.js, dat boven de tien kilobyte kwam.
   De bonnenlade komt daar nog vandaan (`lade`): geen tweede bestand dat rechtstreeks in de
   opslag schrijft. */
'use strict';
module.exports = (kern, leesItems, lade) => {
  const { app, crypto, logActivity, pickupCode, save, schoon, sseToSupplier, supplierAuth } = kern;
  const { vindRetour } = require('../../../kern/kassa/retourbon');
  const nuIso = () => require('../../../lib/klok').datum().toISOString();

  /* De retourgrens komt uit ./modus.js (daar staat ook de instelling waarmee de
     manager hem zet). Die module wordt eerder gemount; ontbreekt hij toch, dan gaat de deur dicht in plaats van open -- een grens die stil
     wegvalt is geen grens. */
  const retourGrens = (s) => (kern.kassaRetourGrens ? kern.kassaRetourGrens(s) : 0);

  /* Retour: de teruggave als minbon in dezelfde kassastroom, zodat het
     dagoverzicht en de kasopmaak vanzelf kloppen.

     EEN RETOUR IS GELD UIT DE LADE, EN HIJ WAS ONBEGRENSD.

     De bon wordt vrij samengesteld -- naam, aantal en prijs komen alle drie uit
     het verzoek -- en er hoeft geen oorspronkelijke verkoop tegenover te staan.
     Elke medewerker met een pincode kon dus een retour van een willekeurig
     bedrag boeken en dat contant uit de kassa nemen, met een kloppende
     kasopmaak. Daarom: onder een grens doet de medewerker het zelf,
     daarboven komt de manager erbij.

     RETOUR_ZELF is de standaard; de zaak kan hem verlagen of verhogen met
     kassa.retourGrens (manager-instelling, zie ./modus.js). Nul betekent:
     altijd de manager. De manager zelf heeft geen grens. */
  app.post('/api/supplier/kassa/retour', supplierAuth, (req, res) => {
    const items = leesItems(req.body, req.supplier);
    if (!items.length) return res.status(400).json({ error: 'Zet eerst op de bon wat er terugkomt.' });
    /* Met een bonnummer bepaalt die bon de prijs, en volgt er een creditnota op haar factuur
       (kern/kassa/retourbon.js). Zonder bonnummer weet niemand welke factuur het was. */
    const vanBon = req.body.bon ? vindRetour(lade.van(req.supplier.code), req.body.bon, items) : null;
    if (vanBon && vanBon.error) return res.status(vanBon.status).json({ error: vanBon.error });
    const bedrag = vanBon ? vanBon.centen / 100 : Math.round(items.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100;
    if (!(bedrag > 0)) return res.status(400).json({ error: 'Een retour heeft een bedrag nodig.' });
    const grens = retourGrens(req.supplier);
    if (!req.actor.manager && bedrag > grens) {
      return res.status(403).json({ error: 'Een retour boven € ' + grens.toFixed(2).replace('.', ',')
        + ' boekt een manager. Vraag of iemand met managerrechten even meekijkt.', managerNodig: true, grens });
    }
    const sale = { id: crypto.randomBytes(4).toString('hex'), bon: pickupCode(), actor: req.actor.name,
      kassa: req.body.kassa ? String(req.body.kassa).slice(0, 40) : null,
      desc: 'Retour' + (req.body.reden ? ': ' + schoon(req.body.reden, 120) : ''),
      room: null, items: vanBon ? vanBon.items : items, total: -bedrag, method: 'contant', retour: true, at: nuIso(),
      ...(vanBon ? { retourVan: { id: vanBon.bon.id, bon: vanBon.bon.bon, regels: vanBon.regels }, creditnota: { stand: 'open' } } : {}) };
    lade.erbij(req.supplier.code, sale);
    save();
    logActivity(req.supplier.code, req.actor, 'boekte een retour van € ' + bedrag + (req.body.reden ? ' (' + schoon(req.body.reden, 60) + ')' : ''));
    sseToSupplier(req.supplier.code, 'sync', { scope: 'pos' });
    res.json({ ok: true, sale, melding: vanBon ? 'De factuur van bon ' + vanBon.bon.bon + ' wordt bijgewerkt met een creditnota.'
      : 'Zonder bonnummer blijft de factuur van de verkoop staan, en daarmee ook de btw.' });
  });
};
