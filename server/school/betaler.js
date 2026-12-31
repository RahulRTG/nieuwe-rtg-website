/* School (deelmodule): WIE KRIJGT DE SCHOOLFACTUREN NA DE 18E VERJAARDAG (besluit eigenaar,
   30 december 2026).

   De ouder blijft betalen tot iemand dat stopt. Beide kunnen dat: de ouder omdat het zijn geld is,
   de leerling omdat hij 18 is. Er verandert dan niets aan wat er al lag: een factuur van VOOR het
   stoppen blijft bij de ouder staan, een nieuwe gaat naar de leerling. De machtigingen van het gezin
   voor deze leerling stoppen mee, want die tekende de ouder voor zichzelf.

   RTG int niets en schrijft niets af (./machtiging.js); dit bepaalt wie een rekening ziet, en dat de
   school weet aan wie zij hem richt. Openstaand geld raakt het onderwijs nooit (./financien.js).

   Onder de 18 bestaat deze keuze niet. De stand staat op het gezin: `schoolBetaler[profielId]`. */
'use strict';
const { zelfstandig } = require('../lib/leeftijd');
module.exports = (sctx) => {
  const { router, save, nu, eigenVeld, S, G, gezinSessie, leerlingSleutel, log, machtigingenVan, vertelGezin } = sctx;

  // geldt vanaf het stoppen; `at` is de datum van de factuur
  function ouderBetaalt(g, profielId, at) {
    const b = g && g.schoolBetaler && eigenVeld(g.schoolBetaler, String(profielId));
    return !(b && b.zelfVanaf && String(at || nu()) >= b.zelfVanaf);
  }
  const plekken = (g, profielId) => Object.values(S()).flatMap(sch => Object.values(sch.leerlingen || {})
    .filter(l => l.sleutel === leerlingSleutel(g.code, profielId)).map(l => ({ sch, l })));

  // voor de administratie: aan wie richt je een nieuwe factuur
  function betalerVan(l) {
    const g = l && l.gezinCode ? eigenVeld(G(), l.gezinCode) : null, p = g && eigenVeld(g.profielen || {}, String(l.profielId || ''));
    return p && zelfstandig(p) && !ouderBetaalt(g, p.id) ? 'leerling' : 'gezin';
  }

  // wat het gezin of de leerling over deze keuze ziet
  function betalersVoor(s) {
    return Object.values(s.g.profielen || {}).filter(p => p.rol === 'kind' && zelfstandig(p) && (s.beheerder || p.id === s.p.id))
      .filter(p => plekken(s.g, p.id).length).map(p => ({ profielId: p.id, naam: p.naam, zelf: p.id === s.p.id, ouderBetaalt: ouderBetaalt(s.g, p.id) }));
  }

  router.post('/school/kosten/betaler', (req, res) => {
    const s = gezinSessie(req, res); if (!s) return;
    const p = s.beheerder ? eigenVeld(s.g.profielen, String(req.body.kind || '')) : s.p;
    if (!s.beheerder && !zelfstandig(s.p)) return res.status(403).json({ error: 'Schoolkosten regelt een ouder tot je 18 bent.' });
    if (!p || p.rol !== 'kind') return res.status(404).json({ error: 'Dit profiel bestaat niet in je gezin.' });
    if (!zelfstandig(p)) return res.status(409).json({ error: 'Tot 18 jaar horen de schoolkosten bij de ouder.' });
    const betaler = String(req.body.betaler || '');
    if (!['ouder', 'leerling'].includes(betaler)) return res.status(400).json({ error: 'Kies wie de nieuwe facturen krijgt.' });
    if (betaler === 'ouder' && !s.beheerder) return res.status(403).json({ error: 'Alleen je ouder kan de schoolkosten weer op zich nemen.' });
    const nuOuder = ouderBetaalt(s.g, p.id);
    if ((betaler === 'ouder') === nuOuder) return res.json({ ok: true, bestond: true, betalers: betalersVoor(s) });
    if (!s.g.schoolBetaler) s.g.schoolBetaler = {};
    if (betaler === 'ouder') delete s.g.schoolBetaler[p.id];
    else s.g.schoolBetaler[p.id] = { zelfVanaf: nu(), door: s.beheerder ? 'ouder' : 'leerling' };
    for (const { sch, l } of plekken(s.g, p.id)) {
      if (betaler === 'leerling') for (const m of machtigingenVan(sch)) if (m.leerlingId === l.id && m.actief) {
        m.actief = false; m.ingetrokkenAt = nu(); m.ingetrokkenDoor = 'het gezin zelf';
      }
      log(sch, { naam: 'het gezin', rollen: [] }, 'betaler-gewijzigd', l.id, 'nieuwe facturen naar ' + (betaler === 'leerling' ? 'de leerling' : 'het gezin'));
    }
    vertelGezin(s.g, p, betaler === 'leerling' ? 'kostenZelf' : 'kostenOuder');
    save();
    res.json({ ok: true, betalers: betalersVoor(s) });
  });

  return { ouderBetaalt, betalerVan, betalersVoor };
};
