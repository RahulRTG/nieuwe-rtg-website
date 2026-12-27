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
   aanvraag, langs de bestaande route van de Mall; daar kiest het lid. Past het lid zijn
   vraag intussen aan, dan komt de nieuwe vraag op het voorstel (./balie-vraag.js).

   MEETING SETTING staat hier bewust NIET als agent. De Mall houdt het lid
   anoniem tot het zelf een zaak kiest, en de agenda van een lid is van het
   lid (kern/agenda-pro.js): een zaak kan daar niemand inzetten. Een afspraak
   ontstaat dus na de keuze van het lid, in de klusketen -- en dan nemen
   Delivery en de Kickoff Writer het over. */
'use strict';

const crypto = require('crypto');
const telling = require('./telling');
const { andereVraag } = require('./balie-vraag');
const { EERDER } = telling;
const MAX_TEKST = require('./uitgangregels').LENGTE.aanvragen;

function openerTekst(a, vorm) {
  const u = vorm !== 'je';
  return (u ? 'Dank voor uw vraag' : 'Dank voor je vraag') + ': "' + String(a.wat || '').slice(0, 160) + '". ' +
    'Daar kunnen wij ' + (u ? 'u' : 'je') + ' mee helpen' + (a.plek ? ' in ' + a.plek : '') + '. ' +
    'Als ' + (u ? 'u' : 'je') + ' voor ons kiest, nemen we contact op om het samen door te nemen. ' +
    (u ? 'U kiest' : 'Je kiest') + ' zelf welke reactie past.';
}

/* Wat het lid zoekt, waar, wanneer en voor hoeveel. Verandert een van die vier, dan is het
   een andere vraag; stelt het lid dezelfde vraag opnieuw open, dan niet. */
const merkVan = (a) => crypto.createHash('sha256').update(JSON.stringify([a.wat, a.plek, a.wanneer, a.budget].map((x) => x || null))).digest('hex').slice(0, 16);

module.exports = ({ dossier, balie, bron }) => {
  const aanvragen = (code) => ((bron && typeof bron.aanvragen === 'function' ? bron.aanvragen(code) : null) || []);
  /* Wat er van een aanvraag op het voorstel komt. Ook voor de uitgang (routes/supplier/
     marketing-buiten.js), die haar vlak voor het plaatsen naast het voorstel legt. */
  function vraagVan(code, a) {
    const d = dossier.huidig(code);
    return { omschrijving: a.wat, laatste: merkVan(a), sinds: a.at, opzet: openerTekst(a, d && d.voice ? d.voice.aanspreekvorm : 'u') };
  }
  function openers(code) {
    const alles = (balie.lijst(code).voorstellen || []).filter((v) => v.aanvraag);
    const wacht = new Map(alles.filter((v) => v.status === 'wacht').map((v) => [v.aanvraag.id, v]));
    const rij = aanvragen(code).filter((a) => a.status === 'open' && !a.eigen);
    const vragen = new Map(rij.map((a) => [a.id, vraagVan(code, a)]));
    /* Een reactie die is afgewezen gaat achteraan, tenzij het lid daarna iets anders vroeg. */
    const zelfdeVraag = (v) => (vragen.has(v.aanvraag.id) && !andereVraag(v, vragen.get(v.aanvraag.id)) ? v.aanvraag.id : null);
    const t = telling();
    for (const a of telling.nieuwEerst(rij, alles, zelfdeVraag)) {
      const al = wacht.get(a.id), nu = vragen.get(a.id);
      if (al && !zelfdeVraag(al) && balie.nieuweVraag(code, al.id, nu)) { t.bij(false); continue; }
      t.leg(al ? 'er al een reactie op de balie wacht' : balie.isGewist(code, 'aanvragen', a.id) ? EERDER : null,
        () => balie.voorstel(code, { soort: 'opener', uitgang: 'aanvragen', agent: 'opener-writer', concept: nu.opzet }, 'opener-writer',
          { aanvraag: a.id, klant: a.van, omschrijving: nu.omschrijving, laatste: nu.laatste }));
    }
    return { ok: true, ...t.uit(),
      grens: 'Alleen vragen die leden zelf in de Mall stelden en die bij uw vak en werkgebied passen. Niemand wordt koud benaderd.' };
  }
  return { openers, openerTekst, vraagVan, MAX_TEKST };
};
