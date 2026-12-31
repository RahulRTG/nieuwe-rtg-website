/* Het kantoor in de Mall: de bestellingen van het eigen merk (RTG is daar zelf de
   verkoper) en de aanvragen waar geen enkele zaak op reageert.

   GELD TERUG GAAT OP NAAM, EN NOOIT NAAR UZELF. Een retour en een weigering betalen uit
   de RTG-rekening terug. Daar hoort een mens bij (kluisAuth), een regel in het logboek,
   en een collega als het om uw eigen aankoop gaat. Aannemen, klaarzetten en afronden
   blijft dagelijks werk op de gedeelde code: daar beweegt geen geld. */
'use strict';
module.exports = ({ kern }) => {
  const { app, officeAuth, kluisAuth, accounts, mall, commerce, sseToOffice, keyVanCodenaam } = kern;
  const beeld = () => ({ ...mall.winkelOrders.voorVerkoper(null), onbeantwoord: mall.mallAanvragen.kantoorbeeld(), retouren: commerce.retourVanKantoor() });
  const euro = c => '€ ' + ((c || 0) / 100).toFixed(2).replace('.', ',');
  const audit = (req, wat) => kern.afdelingen.audit(req.officeKey, wat);

  /* Is dit de aankoop van wie hier drukt? Ook met een tweede account: de kluis zegt dan
     'zelfde' (accounts/zelfdemens.js). */
  const eigen = (req, koper) => !!koper && (koper === req.officeKey || accounts.zelfdeMens(koper, req.officeKey) === 'zelfde');
  // de koper staat op een lopende bestelling onder zijn codenaam
  async function koperVan(id) {
    const o = mall.winkelOrders.voorVerkoper(null).open.find(x => x.id === id), lid = o && await keyVanCodenaam(o.codenaam);
    return lid && lid.key;
  }
  const EIGEN = { error: 'Dit is uw eigen aankoop. Een collega handelt haar af.' };

  app.post('/api/office/mall/bestellingen', officeAuth, (req, res) => res.json(beeld()));
  // weigeren betaalt terug en vraagt dus ook hier een kantoorsessie op naam
  app.post('/api/office/mall/bestelling', officeAuth, (req, res) => ((req.body || {}).actie === 'weiger' ? kluisAuth(req, res, () => bestellingStap(req, res)) : bestellingStap(req, res)));
  async function bestellingStap(req, res) {
    const b = req.body || {}, weiger = b.actie === 'weiger';
    if (weiger && eigen(req, await koperVan(String(b.id || '')))) return res.status(403).json(EIGEN);
    const r = await mall.winkelOrders.verkoperStap(null, b.id, b.actie, b.reden);
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    if (weiger && !r.herhaald) await audit(req, 'Mall-bestelling ' + r.bestelling.id + ' geweigerd' + (r.bestelling.betaald ? ', ' + euro(r.bestelling.totaalCenten) + ' terug' : '') + ': ' + r.bestelling.reden);
    if (!r.herhaald) sseToOffice('sync', { scope: 'mall' });
    res.json({ ...r, ...beeld() });
  }

  /* Een retour van het eigen merk: RTG is de verkoper, dus zet het kantoor de
     stappen. Is er via RTG Pay betaald, dan gaat het geld ook zo terug. Alleen bij een
     oude bestelling zonder betaling meldt het kantoor dat het buitenom is gegaan. */
  app.post('/api/office/mall/retour', kluisAuth, async (req, res) => {
    const b = req.body || {}, id = String(b.id || '').slice(0, 60);
    const rij = commerce.retourVanKantoor().find(r => r.id === id);
    if (!rij) return res.status(404).json({ error: 'Deze retour is er niet.' });
    if (eigen(req, commerce.retourKoper(id))) return res.status(403).json(EIGEN);
    const wie = 'Kantoor';   // het lid leest de stappen; wie het deed staat in het logboek
    const r = b.naar === 'terugbetaald' ? await commerce.retourVoerUit({ id, wie, buitenom: !mall.winkelOrders.viaRtgPay(rij.orderRef) })
      : commerce.retourZet({ id, naar: b.naar, door: 'verkoper', wie, staat: b.staat, uitkomst: b.uitkomst, bedragCenten: b.bedragCenten, reden: b.reden });
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    if (!r.herhaald && !r.alGedaan) await audit(req, 'Mall-retour ' + id + ' (' + rij.titel + '): ' + (b.naar === 'terugbetaald' ? euro(rij.besluit.centen) + ' terugbetaald' : r.retour.standLabel));
    sseToOffice('sync', { scope: 'mall' });
    res.json({ ...r, ...beeld() });
  });
};
