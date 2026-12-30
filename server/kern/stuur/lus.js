/* Rahul aan het stuur: plan, kaart en doe via de bestaande sessie en
   domeinpoorten. Iedere toolpoging telt, ook een geweigerde en ook binnen
   een batch: maximaal 4 bij een lichte taak, 24 over maximaal 3 deeltaken.
   Zonder model blijft de handmatige werking beschikbaar. Na een onderbreking
   blijven eerdere uitkomsten zichtbaar; ze geven geen toestemming tot herhaling. */
const { modelWeergave } = require('./lusstap-plan');
const { TOOLS } = require('./gereedschap');
const besmetting = require('./besmetting');
const maakLusstap = require('./lusstap');
const { maakSpoor, spoorNaarBuiten } = require('./spoor');
const { zwaar } = require('./lus-zwaar');
const { gesprekscontext } = require('./luscontext');
const { LUS_REGELS, CONTEXT_REGELS } = require('./lusregels');
const beleid = require('./beleid');
const { maakIsolatiefilter } = require('./isolatiefilter');
const { lusPakket, toolTekst, modelAntwoord } = require('./luspakket');
const { vensterVan } = require('../ai/contextpakket');
const { staaf, uitStuur } = require('./staving');
const { eindtekst } = require('./taakbeeld');

module.exports = ({ anthropic, app, log, stuurRoep, stuurPaden, classificeer, parseSubs, isolatie, railNaam }) => {
  /* Of het spoor naar buiten mag, beslist ./spoor.js -- die keuze hoort bij het
     spoor en niet bij de lus. Hier is alleen bekend WELKE rail draaide, en dat
     is de ene invoer die hij nodig heeft. Buiten de deterministische rail gaat
     hij alleen met RTG_SPOOR_UIT=1 en nooit in productie; zonder dat is fase 12
     onmogelijk, want dan valt een lokaal model niet tegen hetzelfde contract te
     meten. */
  const spoorUit = spoorNaarBuiten({ env: process.env, railNaam });
  const spoorMag = spoorUit.mag;
  /* De isolatiecontext staat in ./luscontext.js: klein stuk, groot gevolg. */
  const isoContextVan = require('./luscontext')({ isolatie });
  /* De huisregels die met elke beurt meegaan staan in ./lusregels.js. */

  async function stuurLus(req, opties) {
    if (!anthropic) return null;
    const vraag = String((opties && opties.vraag) || '').trim().slice(0, 1200);
    if (!vraag) return null;
    const isoContext = () => isoContextVan(req);

    /* WAT ER AAN DIT GESPREK HEEFT BIJGEDRAGEN, per gesprek en niet per proces.
       Twee lussen tegelijk zouden elkaars boekhouding overschrijven, en dan
       versmalt het gesprek van de een op de invoer van de ander. */
    const vuil = besmetting.nieuw();
    /* Het spoor: observeert, beslist niets. Zie ./spoor.js. */
    const spoor = (opties && opties.spoor) || maakSpoor({ vraag });
    const { ctxRegel, ctxEigen, metContext } = gesprekscontext(vraag, opties, spoor);
    /* MANDATE_EVALUATED valt hier: zie de kop van ./spoor.js. */
    const paden = () => {
      const alle = stuurPaden(app, opties.wereld, isoContext(), vuil.bronnen());
      const over = alle.filter(opties.filter || (() => true));
      spoor && spoor.mark('MANDATE_EVALUATED', opties.filter ? 'PASS' : 'NOT_RUN',
        { voor: alle.length, na: over.length });
      return over;
    };
    /* De poort bij `doe` velt HETZELFDE oordeel als de kaart, en dat kan alleen
       door dezelfde functie te gebruiken. Nabouwen zou twee waarheden geven die
       allebei 'werken' en na een jaar iets anders zeggen. */
    const laag = typeof isolatie === 'function' ? isolatie() : isolatie;
    const stap = maakLusstap({ stuurRoep, vuil, spoor,
      filter: laag ? maakIsolatiefilter({ isolatie: laag, beleid }) : null });
    // een streamende voortgangsmelding (optioneel): de route koppelt dit aan de
    // SSE-bus, zodat de UI live "Stap 4/24: taxi zoeken..." kan tonen
    const opStap = typeof (opties && opties.opStap) === 'function' ? opties.opStap : () => {};
    const systeem = (opties.systeem || '') + '\n' + LUS_REGELS +
      (ctxRegel ? '\n' + CONTEXT_REGELS : '');
    const acties = [];
    let verbruikt = 0;
    /* Wat deze beurt zag, voor de staving (./staving.js). De vraag telt mee als
       bron `onbekend`: een getal dat de mens zelf noemde is geen bewijs. */
    const gezien = [{ gereedschap: 'vraag', uit: vraag, graad: 'onbekend' }];

    /* Eén tool-lus met een stappen-budget en een globale teller. Geeft de
       eindtekst (als de agent klaar is) en de nieuwe tellerstand terug. `label`
       is de menselijke kop die tijdens deze (deel)taak wordt gestreamd. */
    /* `deeltaak` gaat mee naar de resolver: bij een zware opdracht zegt de
       deelstap beter waar deze lus over gaat dan het hoofddoel. Beide wegen. */
    async function loop(messages, budget, tel, totaal, label, deeltaak) {
      /* De contextwoorden reizen mee NAAR DE RESOLVER en niet eromheen: die
         kan met woorden alleen een lijst kleiner maken die hij binnenkrijgt,
         dus context kan hier structureel geen vermogen toevoegen. */
      const kaartVraag = [vraag, deeltaak, ctxEigen.join(' ')].filter(Boolean).join(' ');
      let gebruikt = 0;
      while (gebruikt < budget && tel < totaal) {
        /* Per beurt een pakket dat in het venster past (./luspakket.js). Past
           zelfs het verplichte deel niet, dan stopt de lus met die reden en
           vangen de vaste antwoorden het op -- nooit een stil afgekapt verzoek. */
        const pak = lusPakket({ systeem, messages, tools: TOOLS, venster: vensterVan(anthropic), antwoord: 1400 });
        if (!pak.ok) throw Object.assign(new Error(pak.uitleg), { code: pak.code });
        const resp = modelAntwoord(await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 1400, system: pak.system, tools: TOOLS, messages: pak.messages
        }));
        const wilTools = resp.content.filter(c => c.type === 'tool_use');
        if (!wilTools.length || resp.stop_reason !== 'tool_use') {
          const tekst = resp.content.filter(c => c.type === 'text').map(c => c.text).join('').trim();
          return { tekst, tel, klaar: true };
        }
        messages.push({ role: 'assistant', content: resp.content });
        const uitkomsten = [];
        for (const t of wilTools) {
          if (gebruikt >= budget || tel >= totaal) return { tekst: '', tel, klaar: false };
          // Een modelantwoord kan meerdere tools bevatten. Elke poging telt,
          // ook een geweigerde; het model mag de fan-out niet zelf vergroten.
          gebruikt++;
          tel++;
          verbruikt = tel;
          const uit = await stap.voerUit(req, t,
            { wereld: opties.wereld, kaartVraag, paden, acties, ctxWoorden: ctxEigen });
          const content = toolTekst(t.name === 'plan' ? modelWeergave(uit) : uit);
          gezien.push(uitStuur(t, uit));
          uitkomsten.push({ type: 'tool_result', tool_use_id: t.id, content });
        }
        try { opStap({ stap: tel, totaal, bericht: label }); } catch (e) {}
        messages.push({ role: 'user', content: uitkomsten });
      }
      return { tekst: '', tel, klaar: false };
    }

    const cls = classificeer(vraag);
    try {
      // ---- lichte taak: één korte lus van 4 stappen ----
      if (!cls.zwaar) {
        const r = await loop([{ role: 'user', content: metContext(vraag) }], 4, 0, 4, 'Bezig...');
        spoor && spoor.mark('PROJECTED', r.tekst ? 'PASS' : 'NOT_RUN', { tekens: (r.tekst || '').length });
        const tekst = r.klaar ? eindtekst(r.tekst, acties)
          : 'Niet afgerond: het stappenbudget is bereikt. Controleer de afzonderlijke uitkomsten.';
        return { tekst, acties, zwaar: false, stappen: r.tel, staving: staaf(r.tekst, gezien),
          spoor: (spoorMag && spoor) ? spoor.uitslag() : undefined };
      }

      /* ---- zware taak: opknippen in max 3 deeltaken binnen een budget van
         24 stappen. De taakverdeling woont in ./lus-zwaar.js; elke deeltaak
         loopt door DEZELFDE `loop` en dus langs dezelfde poorten. */
      const z = await zwaar({ anthropic, parseSubs, loop, opStap, systeem, vraag, metContext,
        totaal: cls.maxStappen, acties });
      return z && Object.assign(z, { staving: staaf(z.tekst, gezien) });
    } catch (e) {
      try { log && log.warn && log.warn('stuurlus', { fout: (e && e.message || '').slice(0, 120) }); } catch (e2) {}
      const antwoordTeGroot = e && e.code === 'TOOLANTWOORD_TE_GROOT';
      if (acties.length || antwoordTeGroot || e?.code === 'MODELANTWOORD_ONVOLLEDIG') {
        try { opStap({ stap: verbruikt, totaal: cls.maxStappen,
          bericht: 'Opdracht onderbroken', klaar: true }); } catch (e2) {}
        return { tekst: antwoordTeGroot
          ? 'De opdracht is onderbroken: het bronantwoord is te groot om volledig te verwerken. ' +
            'Bekijk de bron of vraag een kleiner onderdeel op. Eerdere uitkomsten en voorstellen blijven staan; ' +
            'controleer hun status voordat u een handeling opnieuw vraagt.'
          : 'De opdracht is onderbroken en niet afgerond. Eerdere uitkomsten en voorstellen ' +
          'blijven hieronder staan. Controleer hun status voordat u een handeling opnieuw vraagt.',
          acties, zwaar: cls.zwaar, stappen: verbruikt, onderbroken: true,
          staving: staaf('', gezien), spoor: (spoorMag && spoor) ? spoor.uitslag() : undefined };
      }
      return null; // de vaste antwoorden vangen het op
    }
  }

  return stuurLus;
};

module.exports.TOOLS = TOOLS;
