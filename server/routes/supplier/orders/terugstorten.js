/* Orders (deelmodule van ./afhandeling.js): geld terug naar het lid als de zaak weigert of terugstort. */
const { nogTerugEuro, terugVelden } = require('../../../kern/pay/bonterug');
module.exports = (kern, sluitCode) => {
  const { app, broadcastSync, logActivity, managerOnly, notify, save, sseToOffice, supplierAuth } = kern;
  const { orderMetRef } = kern.transactiesZaak;
  /* GELD TERUG GAAT VOOR DE VLAG. Weigeren en terugstorten zetten tot 29 december
     2026 alleen `refunded` en een bericht; de zaak hield het geld. Nu boekt
     eerst RTG Pay (dezelfde terugweg als de annulering door het lid), en pas
     als dat is gelukt verandert de bon. Lukt het niet -- te weinig saldo bij de
     zaak, Pay onbereikbaar -- dan verandert er niets en hoort de zaak waarom.
     `overgeslagen` is een bon die niet via RTG Pay is betaald: daar valt hier
     niets te boeken, en het bericht aan het lid belooft dan ook geen saldo. */
  const stortTerug = async (o, oms) => {
    try { return await kern.ervaringZaak.stortTerugNaarLid(o, oms); }
    catch (e) { return { status: 503, error: 'De terugbetaling kon niet worden geboekt; er is niets veranderd.' }; }
  };
  const euro = n => '\u20AC\u00A0' + n;
  // de vlag op de bon, pas nadat het geld geboekt is
  const boekTerug = (o, req, terug) => {
    Object.assign(o, terugVelden(new Date().toISOString()));
    o.terugbetaling = { bedrag: o.total, op: o.refundedAt, door: (req.actor && req.actor.id) || null,
      viaPay: !terug.overgeslagen };
  };
app.post('/api/supplier/refund', supplierAuth, async (req, res) => {
  if (!managerOnly(req, res)) return; // geld terugstorten is een management-handeling
  const o = (x => x && x.supplierCode === req.supplier.code ? x : undefined)(orderMetRef(req.body.ref));
  if (!o) return res.status(404).json({ error: 'Bestelling niet gevonden.' });
  if (!o.paid) return res.status(409).json({ error: 'Deze bestelling is niet betaald.' });
  /* DE GRENDEL HANGT AAN `refunded` EN NIET MEER AAN `paid`. Hieronder blijft
     `paid` namelijk staan, dus zonder deze regel kon dezelfde bon twee keer
     worden teruggestort -- en dan gaat er twee keer geld terug. */
  if (o.refunded) return res.status(409).json({ error: 'Deze bestelling is al teruggestort.' });
  /* EEN TERUGSTORTING IS EEN TWEEDE GEBEURTENIS, GEEN WISSER VAN DE EERSTE.

     Hier stond `o.paid = false`. De verkoop verdween daarmee uit de maand waarin
     hij plaatsvond: kern/fiscaal/index.js telt op `o.paid`, dus de omzet van een
     AFGESLOTEN maand veranderde met terugwerkende kracht -- ook nadat de
     btw-aangifte erover was gedaan. En het verschil tussen "er is nooit verkocht"
     en "er is verkocht en teruggestort" was uit de cijfers niet meer te lezen.
     Gemeten met scripts/omzetproef.js: 45,00 -> 0,00.

     Een eenmaal geboekte verkoop is historische waarheid. De terugbetaling is een
     NIEUWE economische gebeurtenis die naar die verkoop verwijst, met een eigen
     datum -- want hij valt vaak in een andere maand dan de verkoop. Netto kan het
     nul worden; de geschiedenis blijft heel.

     `paid` zegt dus: er IS betaald. `refunded` zegt: het geld ligt niet meer bij
     de zaak. Wie wil weten of er nu geld staat, leest ze allebei -- en dat doen
     de vier plekken die dat bedoelen sinds deze wijziging ook. */
  if (!(await sluitCode(o, req, 'bestelling teruggestort')))
    return res.status(503).json({ error: 'De afhaalcode kon niet worden ingetrokken; er is niets teruggestort.' });
  const terug = await stortTerug(o, 'Bestelling terugbetaald');
  if (terug.error) return res.status(terug.status || 409).json({ error: terug.error, code: terug.code });
  boekTerug(o, req, terug);
  o.status = 'terugbetaald';
  if (o.geo) o.geo = null;   // er wordt niets meer bezorgd, dus ook geen punt meer (NAVIGATIE.md N20)
  save();
  (logActivity.alleenActiviteit || logActivity)(req.supplier.code, req.actor, 'stortte € ' + nogTerugEuro(o, o.total) + ' terug (' + o.ref + ')');
  broadcastSync([o.customerTier], 'orders');
  sseToOffice('sync', { scope: 'orders' });
  (notify.alleenMelding || notify)(o.customerKey, { icon: 'betalen', title: req.supplier.name + ', terugstorting', body: terug.overgeslagen
    ? 'De zaak heeft ' + euro(nogTerugEuro(o, o.total)) + ' als terugbetaald geboekt en betaalt u dit zelf terug.'
    : euro(nogTerugEuro(o, o.total)) + ' staat terug op uw RTG Pay-saldo.', scope: 'orders' });
  res.json({ ok: true, order: o, viaPay: !terug.overgeslagen });
});

  return { stortTerug, euro, boekTerug };
};
