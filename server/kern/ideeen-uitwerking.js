/* Uitwerking van een idee tot bureauvoorstellen, met expliciete herkomst
   en de bestaande handmatige terugval. De ideeenkamer bezit de verzameling
   en beslist zelf over opslag en overdracht naar een bureau. */
'use strict';
const { isAiVrij, werkkaart } = require('../lib/ai-vrij');
module.exports = ({ BUREAUS, vind, scho, nu, save, publiek, anthropic }) => {
  function _sjabloonBrief(o) {
    const uit = {};
    for (const b of o.bureaus) {
      uit[b] = 'Handmatige werkkaart voor ' + BUREAUS[b].label + ' (' + BUREAUS[b].wat + '): beschrijf voor "' + o.titel +
        '" doel, gebruiker, randvoorwaarden en de eerstvolgende beoordeling.';
    }
    return uit;
  }

  function handmatigeUitwerking(o) {
    return werkkaart({
      capability: 'ideeen.uitwerken', titel: 'Idee handmatig per bureau uitwerken',
      beperking: 'De regelkaart maakt geen ontwerpbrief namens een bureau. Vul de keuzes per bureau zelf aan.',
      velden: [
        { id: 'doel', label: 'Doel per bureau', verplicht: true, uitleg: 'Beschrijf welke concrete bijdrage het bureau onderzoekt.' },
        { id: 'randvoorwaarden', label: 'Randvoorwaarden', verplicht: true, uitleg: 'Noteer budget, veiligheid, privacy en open vragen.' }
      ],
      volgende: [{ type: 'editor', label: 'Vul de brief per bureau aan' }]
    });
  }

  /* Een model kan een korte brief per bureau voorstellen. Zonder model blijft
     een zichtbaar gelabelde regelkaart over; die wordt niet als AI-tekst
     opgeslagen of getoond. */
  async function aiUitwerken(iid) {
    const o = vind(iid); if (!o) return { status: 404, error: 'Idee niet gevonden.' };
    let uit = null;
    if (anthropic && !isAiVrij()) {
      try {
        const labels = o.bureaus.map(b => '"' + b + '" = ' + BUREAUS[b].label + ' (' + BUREAUS[b].wat + ')').join(', ');
        const sys = require('./rahul').RAHUL_LEAD + 'je leidt de gezamenlijke ideeenkamer van de RTG-ontwerpbureaus. Werk het idee uit tot een korte, concrete ontwerpbrief per bureau. ' +
          'Antwoord ALLEEN met JSON met precies deze sleutels: ' + o.bureaus.map(b => '"' + b + '"').join(', ') + '. Elke waarde is een korte brief (max 2 zinnen), in het Nederlands. Bureaus: ' + labels + '.';
        const r = await anthropic.messages.create({ model: 'claude-sonnet-5', max_tokens: 600, system: sys, messages: [{ role: 'user', content: 'Idee: ' + o.titel + '. ' + (o.brief || '') }] });
        const t = (r && r.content && r.content[0] && r.content[0].text || '');
        const jm = t.match(/\{[\s\S]*\}/);
        if (jm) { const p = JSON.parse(jm[0]); const acc = {};
          for (const b of o.bureaus) if (p[b]) acc[b] = scho(p[b], 400);
          if (Object.keys(acc).length) uit = acc;
        }
      } catch (e) { /* val terug op de zichtbare regelkaart */ }
    }
    o.uitwerking = uit || _sjabloonBrief(o);
    o.uitwerkingMeta = uit
      ? { ai: true, modus: 'model', bron: 'model', handmatig: false }
      : { ai: false, modus: 'regels', bron: 'ideeenkamer-regelkaart', handmatig: true };
    if (o.status === 'nieuw') o.status = 'in-uitwerking';
    o.updatedAt = nu(); save();
    return Object.assign({ ok: true, idee: publiek(o),
      werkkaart: o.uitwerkingMeta.handmatig ? handmatigeUitwerking(o) : null }, o.uitwerkingMeta);
  }


  return { aiUitwerken };
};
