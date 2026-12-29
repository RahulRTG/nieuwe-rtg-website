/* Kantoren, deel "terugkoop": EEN ASSET-TICKET TERUGKOPEN EN UITBETALEN.

   RTG boekt zelf terug, veilig en misbruikbestendig (besluit eigenaar, 29
   december 2026). Tot die dag kon de gedeelde kantoorcode dit met een klik.

   DE STAPPEN, elk met een eigen passkey zonder terugval, gebonden aan dit verzoek:
     1. een mens op naam vraagt de uitbetaling aan (hier);
     2. vanaf de omkeerbaarheidsgrens van kern/commercie/besluit.js neemt een
        ANDER mens het risico, met een reden (hier, /risico);
     3. een volgende mens tekent, bij de bestaande tweede handtekening
        (/api/office/bank/handtekening), en pas dan beweegt er geld.
   Ook een klein bedrag vraagt twee mensen: er is geen pad waar een mens alleen
   uitbetaalt. Wat er mag en waarheen, staat in kern/assets/terugkoop.js. */
'use strict';
const { BELEID } = require('../../kern/commercie/besluit');
const { wie: envelopWie } = require('../../opzet/envelop');
const ACTIE = 'asset.terugkoop', RISICO = 'asset.terugkoop.risico', HANDELING = 'GELD_TERUGKOPEN';

module.exports = (ctx) => {
  const { app, kluisAuth, veilig, afdelingen, kern, zwaar, boardroomUser, tweedeHand } = ctx;
  const A = () => kern.assetsKantoor;
  const naam = req => envelopWie(req) || 'kantoor';
  const euro = c => '€ ' + (c / 100).toFixed(2);
  const DICHT = { status: 503, error: 'De geldketen is niet gemount; een terugkoop gaat niet buiten de keten om.' };
  const vraagTweede = (id, vid, blik, door) => tweedeHand.vraag({ actie: ACTIE, lijf: { id, voornemen: vid },
    onderwerp: 'terugkoop ' + id + ' (' + blik.assetNaam + ', ' + euro(blik.centen) + ')', door });
  const openVoor = id => (tweedeHand.open().aanvragen || []).find(a => a.actie === ACTIE && String(a.onderwerp || '').startsWith('terugkoop ' + id + ' '));
  const loket = (actie, binding, bestaat) => async (req, res) => {
    const id = bestaat(req.body || {});
    if (!id) return res.status(404).json({ error: 'Dit verzoek is niet gevonden.' });
    const r = await zwaar.opties(boardroomUser(req), actie, binding + id, req);
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    res.json(r);
  };
  const vindVoornemen = vid => { const v = vid && kern.voornemens ? kern.voornemens.vind(String(vid)) : null; return v && v.handeling === HANDELING ? v : null; };
  const idVan = v => String(v.stappen[0].gegevens.id);

  // het loket hoeft geen stand te noemen: een passkey zonder open verzoek doet niets
  app.post('/api/office/asset/terugkoop/opties', kluisAuth, loket(ACTIE, 'terugkoop:', b => String(b.verzoekId || '').slice(0, 60)));
  app.post('/api/office/asset/terugkoop/risico/opties', kluisAuth, loket(RISICO, 'risico:', b => { const v = vindVoornemen(b.voornemen); return v && v.id; }));

  function zetKlaar(blik, req, zw, sleutel) {
    return kern.geldketen.klaarzet({
      klasse: 'geld-eenmalig', handeling: HANDELING, pad: '/api/office/asset/terugkoop',
      doel: 'terugkoop ' + blik.id + ' van ' + blik.assetNaam,
      mens: { naam: naam(req), sleutel: req.officeKey }, assurance: zw,
      streefstand: 'het lid heeft ' + (blik.centen / 100).toFixed(2) + ' EUR op zijn eigen rekening, en het ticket is terug in de pool',
      tegenfeit: { graad: 'gemeten', uitslag: { centen: blik.centen, valuta: 'EUR', naar: blik.weg === 'rekening' ? 'RTG Rekening van het lid' : 'RTG Pay van het lid' },
        reden: 'het bedrag is bevroren toen het lid uitstapte (kern/assets/gebruik.js)',
        over: '/api/office/bank/handtekening/bevestig', effecten: ['GELD_BEWEGEN', 'SCHRIJVEN_ANDERMANS'] },
      stappen: [{ wat: 'terugkoop', doel: blik.id, centen: blik.centen, gegevens: { id: blik.id } }],
      totaalCenten: blik.centen, sleutel,
      uitvoerbelofte: { graad: 'gemeten', uitslag: 'atomair: een boeking',
        reden: 'kern/assets/terugkoop.js legt de weg eerst vast en boekt dan een keer, op een sleutel per verzoek; een herhaling boekt niet nog eens' },
    });
  }

  app.post('/api/office/asset/terugkoop', kluisAuth, async (req, res) => {
    const b = req.body || {}, id = String(b.verzoekId || ''), door = req.officeKey;
    if (b.besluit === 'afgewezen') return veilig(res, () => {
      if (openVoor(id)) return { status: 409, error: 'Er staat al een uitbetaling voor dit verzoek klaar. Trek die eerst in bij RTG Rekening.' };
      const r = A().assetTerugkoopAfwijzen(id, { door, reden: b.reden });
      if (r.ok) afdelingen.audit(door, 'Shared Assets: terugkoop ' + id + ' afgewezen');
      return r;
    });
    if (b.besluit !== 'uitbetalen') return res.status(400).json({ error: 'Een besluit is "uitbetalen" of "afgewezen".' });
    const blik = A().assetTerugkoopBlik(id, [door]);
    if (!blik.ok) return veilig(res, () => blik);
    const zw = await zwaar.eis(boardroomUser(req), ACTIE, 'terugkoop:' + id, req, 'Een terugkoop uitbetalen', { zonderTerugval: true });
    if (!zw.ok) return zwaar.stuur(res, zw);
    if (!kern.geldketen) return veilig(res, () => DICHT);
    veilig(res, () => {
      const al = openVoor(id);
      if (al) return { status: 409, error: 'Voor deze terugkoop wacht al een aanvraag op een tweede mens (' + al.id + '). Die tekent een collega bij RTG Rekening.' };
      const klaar = require('./geldpoging')('terugkoop:' + id, s => zetKlaar(blik, req, zw, s));
      if (!klaar.ok) return klaar;
      const v = klaar.voornemen;
      if (blik.centen >= BELEID.omkeerbaarBovenCenten && !v.risicogoedkeuring) return { status: 200, ok: true, wachtOpRisico: true,
        voornemen: v, dossier: klaar.dossier, let: 'Klaargezet. Een andere collega neemt eerst het risico, daarna tekent een derde. Er is nog niets betaald.' };
      const vraag = vraagTweede(id, v.id, blik, door);
      return vraag.ok ? { ...vraag, voornemen: v, dossier: klaar.dossier } : vraag;
    });
  });

  // wat op een risicogoedkeuring wacht, zodat een collega het ziet zonder een nummer over te typen
  app.post('/api/office/asset/terugkoop/risico/open', kluisAuth, (req, res) => veilig(res, () => ({ ok: true,
    open: (kern.voornemens ? kern.voornemens.lijst({ limit: 200 }).voornemens || [] : [])
      .filter(v => v.handeling === HANDELING && v.stand === 'WACHT' && !v.risicogoedkeuring && v.totaalCenten >= BELEID.omkeerbaarBovenCenten)
      .map(v => ({ voornemen: v.id, verzoekId: idVan(vindVoornemen(v.id)), centen: v.totaalCenten }))
      .filter(x => A().assetTerugkoopBlik(x.verzoekId).ok) })));

  app.post('/api/office/asset/terugkoop/risico', kluisAuth, async (req, res) => {
    const b = req.body || {}, v = vindVoornemen(b.voornemen), door = req.officeKey;
    if (!kern.geldketen) return veilig(res, () => DICHT);
    if (!v) return res.status(404).json({ error: 'Er is geen terugkoop met dit voornemen.' });
    if (String(b.reden || '').trim().length < 10) return res.status(400).json({ error: 'Een risicogoedkeuring draagt een reden van ten minste tien tekens.' });
    const id = idVan(v), blik = A().assetTerugkoopBlik(id, [door]);
    if (!blik.ok) return veilig(res, () => blik);
    const zw = await zwaar.eis(boardroomUser(req), RISICO, 'risico:' + v.id, req, 'De risicogoedkeuring van een terugkoop', { zonderTerugval: true });
    if (!zw.ok) return zwaar.stuur(res, zw);
    veilig(res, () => {
      const r = kern.geldketen.risicoGoedkeur({ id: v.id, door, naam: naam(req), reden: b.reden });
      if (!r.ok) return r;
      afdelingen.audit(door, 'Shared Assets: risico van terugkoop ' + id + ' goedgekeurd (' + euro(blik.centen) + ')');
      const vraag = vraagTweede(id, v.id, blik, r.aanvrager || door); // op naam van de aanvrager: die tekent niet zelf
      return vraag.ok ? { ...vraag, voornemen: r.voornemen, dossier: r.dossier } : vraag;
    });
  });

  require('./terugkoop-keten')(ctx, { ACTIE, DICHT, A, euro, vindVoornemen, idVan }); // wat er na de laatste handtekening gebeurt
};
