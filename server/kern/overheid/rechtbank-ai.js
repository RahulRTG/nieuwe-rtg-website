/* Overheid-domein "rechtbank", deel AI-griffier: helpt de griffie en de
   rechters met het beeld, de rol en de voorbereiding, kort en precies. Oordeelt
   NOOIT en geeft partijen geen juridisch advies; de rechter beslist altijd zelf.
   Afgesplitst uit rechtbank.js zodat elk deel klein blijft; krijgt het cockpit-
   beeld en de gedeelde helpers via de context. */
const { isAiVrij, werkkaart } = require('../../lib/ai-vrij');

module.exports = (ctx) => {
  const { anthropic, schoon, rbCockpit, rbRol } = ctx;

  return async function rbAI(vraag, opdracht, datum) {
    if (opdracht !== undefined) {
      if (opdracht !== 'rolcontrole' || (vraag !== undefined && vraag !== '') ||
          typeof datum !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(datum) ||
          !Number.isFinite(Date.parse(datum + 'T00:00:00Z')) || new Date(datum + 'T00:00:00Z').toISOString().slice(0, 10) !== datum)
        return { status: 422, error: 'Kies rolcontrole met een bestaande kalenderdatum (jjjj-mm-dd), zonder vrije vraag.' };
      return require('./rechtbank-rolcontrole')(rbRol(datum));
    }
    const c = rbCockpit();
    const beeld = c.zaken + ' zaken (' + Object.entries(c.perStatus).map(([k, v]) => v + ' ' + k).join(', ') + '), ' +
      c.rolVandaag + ' op de rol van vandaag, gemiddelde doorlooptijd ' + c.doorloopDagen + ' dagen, ' +
      c.beroepenWachtend + ' ongegronde bezwaren zonder beroep. Signalen: ' +
      (c.signalen.length ? c.signalen.slice(0, 5).map(s => s.tekst).join(' | ') : 'geen') + '.';
    const q = schoon(vraag, 400);
    /* De globale provider kan door een test of een oude opstarter nog gevuld
       zijn. De strikte vlag wint altijd: deze route mag dan geen modelvraag
       doen en ook geen tekst als een persoonlijke griffiersanalyse verkopen. */
    if (anthropic && q && !isAiVrij()) {
      try {
        const r = await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 350,
          system: require('../rahul').RAHUL_LEAD + 'je bent de AI-griffier van De Rechtspraak op het RTG-platform. ' +
            'Je helpt de griffie en de rechters met de rol, de planning en de voorbereiding van zittingen, kort en precies. ' +
            'Je oordeelt NOOIT over een zaak en doet geen uitspraak: de rechter beslist altijd zelf. ' +
            'Je geeft partijen geen juridisch advies; dit is het interne huis. Huidige beeld: ' + beeld,
          messages: [{ role: 'user', content: q }]
        });
        const tekst = r.content && r.content[0] && r.content[0].text;
        if (tekst) return { ok: true, antwoord: tekst, ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null };
      } catch (e) { if (e?.code === 'AI_BEVOEGDHEID_INGETROKKEN') throw e; }
    }
    return {
      ok: true,
      ai: false,
      modus: 'handmatig',
      bron: 'rechtbankcockpit',
      handmatig: true,
      antwoord: 'Handmatige werkkaart op basis van de rechtbankcockpit: ' + beeld +
        ' Werk de rol handmatig af: controleer de wachtende zaken, bevestig de zaalstatus met de bode en leg iedere inhoudelijke beoordeling aan de rechter voor.',
      werkkaart: werkkaart({
        capability: 'overheid.rechtbank.voorbereiden',
        titel: 'Zittingsrol handmatig voorbereiden',
        beperking: 'De AI-vrije werkmodus maakt geen juridische analyse, prioritering of oordeel.',
        velden: [
          { id: 'rol', label: 'Zittingsrol gecontroleerd', verplicht: true, uitleg: 'Controleer datum, zaal en status per zaak.' },
          { id: 'bode', label: 'Bode-status', verplicht: true, uitleg: 'Bevestig welke zalen gereed zijn.' }
        ],
        volgende: [{ type: 'route', label: 'Open de zittingsrol', route: '/apps/rechtbank.html' }]
      })
    };
  };
};
