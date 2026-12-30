/* School (deelmodule): het oordeel over een inzending, en de feedback van
   klasgenoten. Hoort bij ./opdracht.js, dat de grenzen opschrijft. */
const { randomInt } = require('node:crypto');
const { leesScores, voorstel } = require('../kern/rubric');
const { verdeel, MINIMUM_PEER } = require('../kern/opdracht');
const { gesproken, leeft } = require('./bijlage-regels');

// Fisher-Yates met een echte bron: een voorspelbare kring is geen anonieme kring
function schud(rij) {
  const uit = rij.slice();
  for (let i = uit.length - 1; i > 0; i--) { const j = randomInt(i + 1); [uit[i], uit[j]] = [uit[j], uit[i]]; }
  return uit;
}

module.exports = (sctx, { opdrachtVan }) => {
  const { router, klasVan, save, rid, nu, schoon, eigenVeld, S, onderwijs, rtfHandle } = sctx;

  require('./opdracht-reactie')(sctx, { opdrachtVan });

  /* Wie beoordeelt er: de mens achter het token, niet altijd de vaste leraar.
     Een waarnemer die nakijkt hoort er met zijn eigen naam onder te staan. */
  function beoordelaar(k, body) {
    const sch = k.schoolCode ? eigenVeld(S(), k.schoolCode) : null;
    const tok = String(body.leraarToken || body.personeelToken || '');
    const p = sch && tok ? Object.values(sch.personeel || {}).find(x => x.token === tok) : null;
    return (p && p.naam) || k.leraar || 'de leraar';
  }

  /* Alleen eigen werk, alleen voldoende, en maar een keer: een oordeel
     bijstellen is geen tweede bewijs. */
  function bewijs(k, o, w, deel, door) {
    const kern = typeof onderwijs === 'function' ? onderwijs() : null;
    if (!kern || !rtfHandle || !o.doel || w.bewijs || w.leden.length !== 1 || deel == null || deel < 0.6) return false;
    const l = (k.leerlingen || []).find(x => x.sleutel === w.leden[0]);
    if (!l || !l.gezinCode || !l.profielId) return false;
    const uit = kern.doelBehaald(rtfHandle(l.gezinCode, l.profielId), { doel: o.doel, fase: k.fase || null,
      bewijs: { soort: 'opdracht', detail: 'Opdracht "' + o.titel + '"', door, grondslag: o.grondslag || null } }, { vanSchool: true });
    if (uit && uit.ok) w.bewijs = true;
    return !!w.bewijs;
  }

  router.post('/school/opdracht/beoordeel', (req, res) => {
    const v = opdrachtVan(klasVan(req, res), req, res); if (!v) return;
    const { k, o } = v;
    const w = eigenVeld(o.werk, String(req.body.inzendingId || ''));
    if (!w) return res.status(404).json({ error: 'Inzending niet gevonden.' });
    const feedback = schoon(req.body.feedback, 2000);
    const door = beoordelaar(k, req.body);
    /* Gesproken feedback gaat mee met het oordeel, en telt als feedback: er
       staat altijd in woorden bij wat er gezegd wordt. */
    const stem = gesproken(o, w).filter(leeft), nieuweStem = stem.filter(b => !b.vrij);
    const geefVrij = () => { for (const b of nieuweStem) b.vrij = true; };

    if (req.body.terug === true) {
      if (w.stand === 'beoordeeld') return res.status(409).json({ error: 'Dit werk is al beoordeeld; stel het oordeel bij in plaats van het terug te sturen.' });
      if (!feedback && !nieuweStem.length) return res.status(400).json({ error: 'Schrijf erbij wat er beter kan. Terug zonder uitleg helpt niemand.' });
      w.stand = 'terug'; w.terug = { feedback, door, at: nu() };
      geefVrij();
      save();
      return res.json({ ok: true, stand: 'terug' });
    }
    if (w.stand === 'terug') return res.status(409).json({ error: 'U hebt dit werk teruggestuurd; wacht op de nieuwe versie.' });

    const sc = leesScores(o.rubric, req.body.scores);
    if (sc.error) return res.status(400).json({ error: sc.error });
    const vs = voorstel(o.rubric, sc.scores);
    const wil = req.body.cijfer;
    const cijfer = wil == null || wil === '' ? null : Math.round(Number(wil) * 10) / 10;
    if (cijfer !== null && !(cijfer >= 1 && cijfer <= 10)) return res.status(400).json({ error: 'Een cijfer is van 1 t/m 10.' });
    if (cijfer === null && !feedback && !stem.length) return res.status(400).json({ error: 'Geef een cijfer, feedback, of allebei.' });

    /* Twee keer tikken is geen tweede oordeel. Is het hetzelfde en staat het
       cijfer nog in het boek, dan verandert er niets, ook geen tijdstip. */
    const oud = w.beoordeling, nieuw = { scores: sc.scores, feedback, cijfer, door };
    const inBoek = cijfer === null || (k.cijfers || []).some(c => c.inzendingId === w.id);
    if (oud && inBoek && JSON.stringify(Object.assign({}, oud, { at: 0 })) === JSON.stringify(Object.assign({}, nieuw, { at: 0 }))) {
      if (nieuweStem.length) { geefVrij(); save(); }
      return res.json({ ok: true, stand: w.stand, cijfer, voorstel: vs, ongewijzigd: !nieuweStem.length });
    }
    geefVrij();
    w.stand = 'beoordeeld'; w.terug = null;
    w.beoordeling = Object.assign(nieuw, { at: nu() });
    /* Bijstellen VERVANGT het cijfer in het boek; een tweede regel zou dubbel
       meewegen in het gemiddelde. */
    k.cijfers = (k.cijfers || []).filter(c => c.inzendingId !== w.id);
    if (cijfer !== null) {
      for (const leerling of w.leden) k.cijfers.unshift({ id: rid(4), leerling, vak: o.vak, cijfer, weging: o.weging,
        omschrijving: o.titel + ' (opdracht)', at: nu(), opdrachtId: o.id, inzendingId: w.id, grondslag: o.grondslag || null });
      k.cijfers = k.cijfers.slice(0, 2000);
    }
    const deel = vs ? vs.punten / vs.max : cijfer === null ? null : (cijfer - 1) / 9;
    const naarPaspoort = cijfer !== null && cijfer < 5.5 ? false : bewijs(k, o, w, deel, door);
    save();
    res.json({ ok: true, stand: w.stand, cijfer, voorstel: vs, bewijs: naarPaspoort });
  });

  router.post('/school/opdracht/peer-verdeel', (req, res) => {
    const v = opdrachtVan(klasVan(req, res), req, res); if (!v) return;
    const { o } = v;
    if (o.peer) return res.json({ ok: true, alVerdeeld: true, totaal: o.peer.paren.length });
    const paren = verdeel(o, Number(req.body.aantal) || 1, schud);
    if (!paren) return res.status(400).json({ error: 'Er zijn minstens ' + MINIMUM_PEER + ' inzendingen met tekst nodig; met minder weet je precies van wie de feedback komt.' });
    o.peer = { vrij: false, paren: paren.map(p => ({ id: rid(5), van: p.van, voor: p.voor, sterk: '', tip: '', at: null })) };
    save();
    res.json({ ok: true, totaal: paren.length,
      uitleg: 'Iedere leerling leest nu het werk van een klasgenoot, zonder naam. U leest de feedback voordat die doorgaat.' });
  });

  /* Vrijgeven is een mens die heeft gelezen. Wat niet door de beugel kan, gaat
     niet door -- en blijft voor de leraar wel staan. Wat NA dit moment nog
     binnenkomt, wacht op een volgende vrijgave. */
  router.post('/school/opdracht/peer-vrijgeven', (req, res) => {
    const v = opdrachtVan(klasVan(req, res), req, res); if (!v) return;
    const p = v.o.peer;
    if (!p) return res.status(400).json({ error: 'Verdeel eerst het werk.' });
    const weg = new Set((Array.isArray(req.body.weg) ? req.body.weg : []).map(String));
    if (req.body.gelezen !== true) return res.status(400).json({ error: 'Lees de feedback eerst; daarna gaat hij naar de leerlingen.' });
    p.vrij = true;
    for (const x of p.paren) if (x.at) { x.weg = weg.has(x.id); x.vrij = !x.weg; }
    save();
    res.json({ ok: true, doorgegeven: p.paren.filter(x => x.vrij).length, tegengehouden: p.paren.filter(x => x.weg).length });
  });
};
