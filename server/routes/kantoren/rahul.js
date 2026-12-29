/* Kantoren, deel "rahul": een vraag aan Rahul vanaf een kantoorscherm.

   OP NAAM (naamAuth), om dezelfde reden als /api/office/doe: een spoor dat bij de
   gedeelde code eindigt, is een alibi. En UITSLUITEND TONEN (besluit C2): met een
   model loopt de vraag langs het bestaande stuur met de wereld `office`, waarvan
   de lijsten KLEIN en VOORSTEL leeg zijn; er kan dus geen voorstel uit komen.
   Zonder model, of als het model zwijgt, antwoordt kern/kantoorrahul.js. */
'use strict';
const { maakLiveTwin } = require('../../ai-live-twin');
const { isAiVrij } = require('../../lib/ai-vrij');
const kantoorRahul = require('../../kern/kantoorrahul');
const aiStand = require('../../ai-stand');

module.exports = (ctx) => {
  const { app, kern, tweedeHand } = ctx;

  const telling = f => { try { const n = f(); return Number.isInteger(n) ? n : null; } catch (e) { return null; } };
  const tellingen = () => ({
    teruggaven: telling(() => kern.reisbetaling.teruggavenOpen().length),
    terugkopen: telling(() => kern.assetsKantoor.assetKantoor().objecten.reduce((s, o) => s + o.terugkoopOpen.length, 0)),
    handtekeningen: telling(() => tweedeHand.open().aanvragen.length)
  });

  /* Alleen id en naam: waar een deur zit, geen inhoud van de kamer. */
  const kamers = () => { try { return kern.afdelingen.kamers().kamers.map(k => ({ id: k.id, naam: k.naam })); } catch (e) { return []; } };

  async function viaModel(req, vraag) {
    if (!kern.stuurLus || isAiVrij()) return null;
    try {
      const lus = await kern.stuurLus(req, { vraag, wereld: 'office',
        filter: p => p.startsWith('/api/office') || p.startsWith('/api/command'),
        systeem: require('../../kern/rahul').RAHUL_LEAD + 'Je helpt een medewerker van het RTG-kantoor. ' +
          'Je leest en legt uit; je voert niets uit, zet niets klaar en belooft niets. Waar het werk gebeurt: ' +
          kantoorRahul.PLEKKEN.map(p => p.label + ' (' + p.href + '): ' + p.tekst).join(' ') });
      return lus && lus.tekst ? lus.tekst : null;
    } catch (e) { return null; }
  }

  app.post('/api/office/rahul', kern.naamAuth, async (req, res) => {
    const b = req.body || {}, q = String(b.q || '').trim().slice(0, 300);
    if (!q) return res.status(400).json({ error: 'Stel een vraag.' });
    const vast = kantoorRahul.antwoord({ vraag: q, pad: b.pad, tellingen: tellingen(), kamers: kamers() });
    const model = vast.onderwerp ? null : await viaModel(req, q);
    const stand = aiStand.beschikbaarheid(kern.anthropic);
    res.json({ reply: model || vast.tekst, onderwerp: vast.onderwerp, plekken: vast.plekken, let: kantoorRahul.LET,
      did: false, aiBeschikbaar: stand.beschikbaar, modus: stand.beschikbaar ? stand.modus : 'workflow',
      verwerking: stand.verwerking, kompas: stand.kompas, uitgevoerd: aiStand.uitgevoerd(), goedkeuringen: [],
      liveTwin: maakLiveTwin({ vraag: q, context: b.context, wereld: 'office', actor: 'kantoor op naam', stand, gedaan: false }) });
  });
};
