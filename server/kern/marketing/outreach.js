/* ============================================================================
   DE OUTREACH-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.1 en 6.6a).

   Het besluit van de eigenaar: alleen binnen RTG en alleen INKOMEND. Geen koude
   benadering, geen contacten zoeken. De bron is daarom de Mall: vragen die
   leden zelf stelden en die bij het vak en het werkgebied van de zaak passen
   (kern/mall/aanvragen.js, voorZaak). De vrager staat er op codenaam.

   OPENER WRITER. Per open aanvraag waarop de zaak nog niet reageerde, een
   reactieconcept op de balie: een bedankje, wat de vraag was, dat de zaak kan
   helpen en dat het lid zelf kiest. Geen prijs, geen datum, geen belofte: die
   vult de manager in of laat hij weg. Pas goedkeuren zet de reactie bij de
   aanvraag, langs de bestaande route van de Mall; daar kiest het lid.

   MEETING SETTING staat hier bewust NIET als agent. De Mall houdt het lid
   anoniem tot het zelf een zaak kiest, en de agenda van een lid is van het
   lid (kern/agenda-pro.js): een zaak kan daar niemand inzetten. Een afspraak
   ontstaat dus na de keuze van het lid, in de klusketen -- en dan nemen
   Delivery en de Kickoff Writer het over. */
'use strict';

const telling = require('./telling');
const { EERDER } = telling;
const MAX_TEKST = require('./uitgangregels').LENGTE.aanvragen;

function openerTekst(a, vorm) {
  const u = vorm !== 'je';
  return (u ? 'Dank voor uw vraag' : 'Dank voor je vraag') + ': "' + String(a.wat || '').slice(0, 160) + '". ' +
    'Daar kunnen wij ' + (u ? 'u' : 'je') + ' mee helpen' + (a.plek ? ' in ' + a.plek : '') + '. ' +
    'Als ' + (u ? 'u' : 'je') + ' voor ons kiest, nemen we contact op om het samen door te nemen. ' +
    (u ? 'U kiest' : 'Je kiest') + ' zelf welke reactie past.';
}

module.exports = ({ dossier, balie, bron }) => {
  const aanvragen = (code) => ((bron && typeof bron.aanvragen === 'function' ? bron.aanvragen(code) : null) || []);
  function openers(code) {
    const wacht = new Set((balie.lijst(code).voorstellen || [])
      .filter((v) => v.aanvraag && v.status === 'wacht').map((v) => v.aanvraag.id));
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    const t = telling();
    for (const a of aanvragen(code)) {
      if (a.status !== 'open' || a.eigen) continue;
      t.leg(wacht.has(a.id) ? 'er al een reactie op de balie wacht' : balie.isGewist(code, 'aanvragen', a.id) ? EERDER : null,
        () => balie.voorstel(code, { soort: 'opener', uitgang: 'aanvragen', agent: 'opener-writer', concept: openerTekst(a, vorm) }, 'opener-writer',
          { aanvraag: a.id, klant: a.van, omschrijving: a.wat }));
    }
    return { ok: true, ...t.uit(),
      grens: 'Alleen vragen die leden zelf in de Mall stelden en die bij uw vak en werkgebied passen. Niemand wordt koud benaderd.' };
  }
  return { openers, openerTekst, MAX_TEKST };
};
