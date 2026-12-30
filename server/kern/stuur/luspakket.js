/* De stuurlus als contextpakket (../ai/contextpakket.js).

   Een beurt van ./lus.js groeit met elke stap: het model vraagt een
   gereedschap, de uitkomst (tot 6000 tekens) gaat terug, en na vier stappen
   draagt het gesprek een veelvoud van de vraag. Bij een klein venster kapte de
   modelserver dan stil het BEGIN af -- de huisregels en de opdracht zelf.

   Wat hier vastligt:
   - de huisregels (`systeem`) en de opdracht zijn verplicht;
   - het LAATSTE paar (vraag om gereedschap + uitkomst) is verplicht, want daar
     reageert het model op;
   - oudere paren zijn FEITEN die worden INGEKORT tot het begin van hun
     uitkomst, met een zichtbare markering -- en nooit weggelaten. Wat het model
     al heeft GEDAAN moet het blijven zien: een lus die vergeet dat hij een
     afspraak al had gezet, zet hem nog een keer. Past het dan nog niet, dan
     stopt de lus met CONTEXT_PAST_NIET. Een paar gaat altijd in zijn geheel:
     een tool_result zonder zijn tool_use is een kapot gesprek.
   Het origineel wordt niet aangeraakt; dit bouwt per beurt een nieuwe weergave. */
'use strict';
const { stelContextSamen } = require('../ai/contextpakket');

const KORT_TEKENS = 400;

/* Een gewogen plan zegt per stap drie keer hetzelfde: het gevolg staat in
   `gevolg.stappen` en nog eens in elk scenario van de Plan Twin, met steeds
   dezelfde basis en vaak dezelfde waarborg. Drie stappen kwamen zo boven de
   contextgrens en Rahul brak elk normaal plan af. Hier staat elk feit een keer,
   met een verwijzing; wat NIET letterlijk gelijk is blijft staan. Het scherm
   krijgt het volledige plan, want dit bouwt een kopie. */
function planEenKeer(uit) {
  const tw = uit && uit.tweeling;
  if (!tw || !Array.isArray(tw.scenarios) || !tw.scenarios.length) return uit;
  const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const perId = new Map(((uit.gevolg && uit.gevolg.stappen) || []).map(g => [g.id, g]));
  const basis = tw.scenarios[0].basis, eenBasis = tw.scenarios.every(s => gelijk(s.basis, basis));
  const waarborgen = [];
  const scenarios = tw.scenarios.map(s => {
    const k = Object.assign({}, s), g = perId.get(s.id);
    if (g && s.gevolg && Object.keys(s.gevolg).every(v => gelijk(s.gevolg[v], g[v]))) k.gevolg = 'zie gevolg.stappen';
    if (eenBasis) delete k.basis;
    if (s.waarborg && s.waarborg.capability === s.capability) {
      const w = Object.assign({}, s.waarborg); delete w.capability; delete k.waarborg;
      const al = waarborgen.find(x => gelijk(x.waarborg, w));
      if (al) al.voor.push(s.id); else waarborgen.push({ voor: [s.id], waarborg: w });
    }
    return k;
  });
  return Object.assign({}, uit, { tweeling: Object.assign({}, tw,
    { scenarios }, eenBasis ? { basis } : {}, waarborgen.length ? { waarborgen } : {}) });
}

/* Een nieuwe uitkomst gaat heel naar het model of helemaal niet. De oude
   slice(0, 6000) kon een fout of voorwaarde achteraan stil verwijderen.
   Dit is een contextgrens, geen uitspraak over het al uitgevoerde domeineffect. */
function toolTekst(uit) {
  const tekst = JSON.stringify(planEenKeer(uit));
  if (typeof tekst !== 'string' || tekst.length > 6000)
    throw Object.assign(new Error('Toolantwoord past niet volledig in de context.'), { code: 'TOOLANTWOORD_TE_GROOT' });
  return tekst;
}

/* Ook het inkomende modelantwoord moet heel zijn. Een afgebroken toolbatch
   kan syntactisch bruikbare maar inhoudelijk onvolledige opdrachten bevatten. */
function modelAntwoord(antwoord) {
  // tool_result verwijst naar deze ID. Een ontbrekende of dubbele ID maakt
  // die koppeling ambigu; keur de hele batch vóór de eerste domeinaanroep.
  // Alleen deze batch: dit is geen durable idempotentie- of autorisatiebewijs.
  // Valideer de vorm vóór filter/map of tekstcoercie. Ook de planner moet
  // dit als onderbreking herkennen, niet als aanleiding voor een fallback.
  const ids = new Set();
  const ongeldigeInvoer = !antwoord || typeof antwoord !== 'object' || Array.isArray(antwoord)
    || !Array.isArray(antwoord.content) || antwoord.content.some((c) => {
    if (!c || typeof c !== 'object' || Array.isArray(c) || typeof c.type !== 'string' || !c.type.trim()) return true;
    if (c.type === 'text') return typeof c.text !== 'string';
    if (c.type !== 'tool_use') return false;
    if (typeof c.id !== 'string' || !c.id.trim() || ids.has(c.id)) return true;
    ids.add(c.id);
    return !c.input || typeof c.input !== 'object' || Array.isArray(c.input);
  });
  // Een expliciete toolstatus vereist tools, een eindstatus juist niet.
  // Anders verdwijnen opdrachten stil of wordt een onafgemaakte beurt 'klaar'.
  // Oudere interne rails zonder status behouden hun bestaande contract.
  const tegenstrijdig = antwoord && antwoord.stop_reason !== undefined
    && (antwoord.stop_reason === 'tool_use') !== (ids.size > 0);
  if (ongeldigeInvoer || tegenstrijdig || (antwoord && ![undefined, 'end_turn', 'stop_sequence', 'tool_use'].includes(antwoord.stop_reason)))
    throw Object.assign(new Error('Modelantwoord niet volledig afgerond.'), { code: 'MODELANTWOORD_ONVOLLEDIG' });
  return antwoord;
}

function inkort(bericht) {
  if (!Array.isArray(bericht.content)) return bericht;
  return Object.assign({}, bericht, { content: bericht.content.map((c) => {
    if (!c || c.type !== 'tool_result' || typeof c.content !== 'string' || c.content.length <= KORT_TEKENS) return c;
    return Object.assign({}, c, { content: c.content.slice(0, KORT_TEKENS) +
      ' ... [ingekort door de contextsamensteller: ' + (c.content.length - KORT_TEKENS) + ' van ' + c.content.length + ' tekens weggelaten]' });
  }) });
}

function lusPakket({ systeem, messages, tools, venster, antwoord }) {
  const lijst = messages || [];
  const blokken = [{ id: 'huisregels', soort: 'grondwet', verplicht: true, tekst: systeem || '', bron: 'kern/stuur/lusregels.js' }];
  if (lijst.length) blokken.push({ id: 'opdracht', soort: 'opdracht', verplicht: true, berichten: [lijst[0]], bron: 'mens' });
  const paren = [];
  for (let i = 1; i < lijst.length; i += 2) paren.push(lijst.slice(i, i + 2));
  paren.forEach((paar, p) => {
    const laatste = p === paren.length - 1;
    blokken.push(laatste
      ? { id: 'stap.' + p, soort: 'feiten', verplicht: true, berichten: paar, bron: 'gereedschap', graad: 'gemeten' }
      : { id: 'stap.' + p, soort: 'feiten', prioriteit: p, berichten: paar, bron: 'gereedschap', graad: 'gemeten',
        magSamenvatten: true, magVervallen: false, kort: paar.map(inkort) });
  });
  return stelContextSamen({ blokken, venster, antwoord, gereedschap: tools });
}

module.exports = { lusPakket, inkort, toolTekst, planEenKeer, modelAntwoord };
