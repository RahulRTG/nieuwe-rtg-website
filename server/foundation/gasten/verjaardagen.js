/* RTFoundation-gezin (deelmodule): Verjaardagen & wensen -- een verjaardagenboek
   (nooit meer een verjaardag vergeten), een wensenlijst per persoon (met een
   verrassings-slot: wie iets 'reserveert' voorkomt dubbele cadeaus, en de jarige
   ziet dat zelf niet), en een cadeaupotje per aankomende verjaardag waar het gezin
   in bijhoudt wie wat inlegt. Gedeeld per gezin (s.g), dicht voor gasten.
   Gemount vanuit foundation/gasten.js op de gedeelde context. */
const { eigenVeld } = require('../../kern/util');

module.exports = (ctx) => {
  const { router, nu, save, rid, schoon, familieVan } = ctx;

  function bak(g) {
    if (!g.verjaardagen || typeof g.verjaardagen !== 'object') g.verjaardagen = {};
    const v = g.verjaardagen;
    if (!Array.isArray(v.mensen)) v.mensen = [];
    if (!Array.isArray(v.wensen)) v.wensen = [];
    if (!v.potjes || typeof v.potjes !== 'object') v.potjes = {};
    return v;
  }
  /* KIJKEN ZONDER SCHEPPEN, en dat onderscheid is hier geen netheid.

     `bak()` zet de la neer voor een gezin dat er nog geen had. Op de weg die
     werkelijk iets TOEVOEGT hoort dat ook zo. Op elke andere weg is het
     verkeerd: wie een wens opzoekt die niet bestaat krijgt een 404, en dan
     hoort er niets achter te blijven -- de statuscode en de database zeggen
     anders twee verschillende dingen over hetzelfde verzoek.

     Bestaat de la wel, dan geeft dit de ECHTE lijsten terug en geen kopie: wat
     je hier vindt en aanpast (een wens claimen) landt gewoon in de opslag.
     Bestaat hij niet, dan krijg je een lege vorm die nergens aan vastzit, en
     dan loopt elke zoektocht dood op een nette 404. */
  const kijk = (g) => {
    const v = (g && g.verjaardagen && typeof g.verjaardagen === 'object') ? g.verjaardagen : {};
    return {
      mensen: Array.isArray(v.mensen) ? v.mensen : [],
      wensen: Array.isArray(v.wensen) ? v.wensen : [],
      potjes: (v.potjes && typeof v.potjes === 'object') ? v.potjes : {}
    };
  };
  const magBeheer = s => ['beheerder', 'ouder'].includes(s.p.rol);

  /* ---------- het verjaardagenboek ---------- */
  router.post('/gezin/verjaardag/persoon', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const naam = schoon(req.body.naam, 40);
    if (!naam) return res.status(400).json({ error: 'Van wie is de verjaardag?' });
    const dag = Math.round(Number(req.body.dag));
    const maand = Math.round(Number(req.body.maand));
    if (!(dag >= 1 && dag <= 31 && maand >= 1 && maand <= 12)) return res.status(400).json({ error: 'Kies een geldige dag en maand.' });
    const jaar = Number(req.body.jaar) >= 1900 && Number(req.body.jaar) <= require('../../kern/tijdzone').jaarIn() ? Math.round(Number(req.body.jaar)) : null;
    const pid = eigenVeld(s.g.profielen, req.body.pid) ? req.body.pid : '';
    const v = kijk(s.g);
    if (v.mensen.length >= 100) return res.status(400).json({ error: 'Het boek is vol.' });
    // een profiel maar een keer koppelen
    if (pid && v.mensen.some(m => m.pid === pid)) return res.status(400).json({ error: 'Dit gezinslid staat al in het boek.' });
    const m = { id: rid(3), naam, dag, maand, jaar, pid, door: s.p.id, at: nu() };
    bak(s.g).mensen.push(m); save();
    res.json({ ok: true, persoon: m });
  });
  router.post('/gezin/verjaardag/persoon/verwijder', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const m = kijk(s.g).mensen.find(x => x.id === req.body.persoonId);
    if (!m) return res.status(404).json({ error: 'Deze persoon staat niet in het boek.' });
    if (m.door !== s.p.id && !magBeheer(s)) return res.status(403).json({ error: 'Alleen wie de persoon toevoegde of een ouder kan dit weghalen.' });
    const v = bak(s.g);
    v.mensen = v.mensen.filter(x => x.id !== req.body.persoonId);
    v.wensen = v.wensen.filter(w => w.voorId !== req.body.persoonId);
    delete v.potjes[req.body.persoonId]; save();
    res.json({ ok: true });
  });

  /* ---------- de wensenlijst ---------- */
  router.post('/gezin/verjaardag/wens', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const v = kijk(s.g);
    const persoon = v.mensen.find(x => x.id === req.body.voorId);
    if (!persoon) return res.status(404).json({ error: 'Voor wie is de wens?' });
    const tekst = schoon(req.body.tekst, 100);
    if (!tekst) return res.status(400).json({ error: 'Wat is de wens?' });
    if (v.wensen.filter(w => w.voorId === persoon.id).length >= 60) return res.status(400).json({ error: 'De wensenlijst is vol.' });
    const w = { id: rid(3), voorId: persoon.id, tekst, door: s.p.id, geclaimdDoor: '', at: nu() };
    bak(s.g).wensen.push(w); save();
    res.json({ ok: true, wens: w });
  });
  router.post('/gezin/verjaardag/wens/verwijder', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const v = bak(s.g);
    v.wensen = v.wensen.filter(w => w.id !== req.body.wensId); save();
    res.json({ ok: true });
  });
  router.post('/gezin/verjaardag/wens/claim', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const v = kijk(s.g);
    const w = v.wensen.find(x => x.id === req.body.wensId);
    if (!w) return res.status(404).json({ error: 'Die wens staat er niet meer.' });
    const persoon = v.mensen.find(m => m.id === w.voorId);
    // je eigen wens (als de jarige aan jou gekoppeld is) kun je niet reserveren -- dat zou de verrassing verraden
    if (persoon && persoon.pid && persoon.pid === s.p.id) return res.status(403).json({ error: 'Je kunt je eigen wensen niet reserveren.' });
    if (req.body.claim === false) {
      if (w.geclaimdDoor === s.p.id) w.geclaimdDoor = '';
    } else {
      if (w.geclaimdDoor && w.geclaimdDoor !== s.p.id) return res.status(400).json({ error: 'Iemand anders heeft dit al gereserveerd.' });
      w.geclaimdDoor = s.p.id;
    }
    save();
    res.json({ ok: true });
  });

  /* ---------- het cadeaupotje (bijhouden wie wat inlegt) ---------- */
  router.post('/gezin/verjaardag/potje/bijdrage', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const persoon = kijk(s.g).mensen.find(x => x.id === req.body.persoonId);
    if (!persoon) return res.status(404).json({ error: 'Voor wie is het potje?' });
    const bedrag = Math.round(Number(req.body.bedrag) * 100) / 100;
    if (!(bedrag > 0 && bedrag <= 100000)) return res.status(400).json({ error: 'Vul een geldig bedrag in.' });
    /* De vol-controle gaat VOOR het aanmaken van het potje: anders staat er na een
       geweigerd verzoek een leeg potje dat er niet was. Een bestaand potje wordt
       hier gewoon gelezen; een niet-bestaand potje heeft nul bijdragen en haalt
       de grens dus nooit. */
    const bestaand = kijk(s.g).potjes[persoon.id];
    if (bestaand && (bestaand.bijdragen || []).length >= 200) return res.status(400).json({ error: 'Het potje heeft al veel bijdragen.' });
    const v = bak(s.g);
    if (!v.potjes[persoon.id]) v.potjes[persoon.id] = { doel: 0, bijdragen: [] };
    v.potjes[persoon.id].bijdragen.push({ id: rid(3), pid: s.p.id, bedrag, at: nu() }); save();
    res.json({ ok: true });
  });
  router.post('/gezin/verjaardag/potje/doel', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const persoon = kijk(s.g).mensen.find(x => x.id === req.body.persoonId);
    if (!persoon) return res.status(404).json({ error: 'Voor wie is het potje?' });
    const doel = Math.max(0, Math.min(100000, Math.round(Number(req.body.doel) || 0)));
    const v = bak(s.g);
    if (!v.potjes[persoon.id]) v.potjes[persoon.id] = { doel: 0, bijdragen: [] };
    v.potjes[persoon.id].doel = doel; save();
    res.json({ ok: true });
  });

  /* ---------- het overzicht: aankomend, wensen en potjes ---------- */
  router.get('/gezin/:code/verjaardagen', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    res.json(require('./verjaardagen-beeld')(s, kijk(s.g), magBeheer(s)));
  });
};
