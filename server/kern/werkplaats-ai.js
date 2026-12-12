/* RTG Werkplaats, het voorstel- en controledeel. Zonder model ontstaat een
   gelabelde regelkaart, geen nagebootst advies van een chef. De basis (opslag,
   statussen, uitgifte) staat in ./werkplaats.js en geeft zijn helpers door. */
const { isAiVrij, werkkaart } = require('../lib/ai-vrij');

function maakWerkplaatsAI(basis) {
  const { vind, publiek, scho, lijst, lead, nu, save, anthropic, DOELSOORT } = basis;

  const modelMeta = { ai: true, modus: 'model', bron: 'model', handmatig: false };
  const regelMeta = { ai: false, modus: 'regels', bron: 'werkplaats-regelkaart', handmatig: true };

  async function claudeJSON(sys, user, max) {
    if (isAiVrij() || !anthropic) return null;
    try {
      const r = await anthropic.messages.create({ model: 'claude-sonnet-5', max_tokens: max || 900, system: sys, messages: [{ role: 'user', content: user }] });
      const t = (r && r.content && r.content[0] && r.content[0].text) || '';
      const jm = t.match(/\{[\s\S]*\}/); if (jm) return JSON.parse(jm[0]);
    } catch (e) { /* val terug op de regelkaart */ }
    return null;
  }

  function sjabloon(o) {
    if (o.soort === 'nieuw') return {
      soort: 'nieuw',
      doel: scho(o.brief, 240) || ('Handmatig doel formuleren voor: ' + o.naam),
      doelgroep: 'Beschrijf de doelgroep en het dagelijkse gebruik handmatig.',
      schermen: ['Benoem de kernactie op het startscherm', 'Beschrijf de handeling', 'Bepaal het overzicht en de geschiedenis'],
      functies: ['Leg privacy- en gegevensgrenzen vast', 'Noteer welke taken mensen uitvoeren', 'Controleer de bevoegde geldroute waar nodig'],
      huisstijl: 'Bordeaux accent, Bodoni-koppen, Inter voor tekst, veel lucht, geen emoji',
      eersteStappen: ['Schrijf de keuzes uit', 'Bouw de kleinste omkeerbare wijziging', 'Test en meet met een menselijk besluit']
    };
    return {
      soort: 'verbeter', doel: o.doel || '',
      analyse: 'Handmatige inventarisatie: wat werkt, waar loopt een gebruiker vast, en welk bewijs ontbreekt nog?',
      verbeteringen: ['Maak de eerste handeling duidelijker', 'Tel stappen tot de kernactie', 'Beschrijf de lege toestand'],
      nieuweFuncties: ['Noteer de gewenste functie en de menselijke beslisser'],
      risicos: ['Bescherm bestaande gebruikers; rol klein en omkeerbaar uit'],
      eersteStappen: ['Schrijf het voorstel uit', 'Bouw de kleinste omkeerbare wijziging', 'Test en meet']
    };
  }

  function kaart(soort) {
    const kritiek = soort === 'kritiek';
    return werkkaart({
      capability: kritiek ? 'werkplaats.plan.controleren' : 'werkplaats.plan.uitwerken',
      titel: kritiek ? 'Plan handmatig controleren' : 'Plan handmatig uitwerken',
      beperking: kritiek ? 'De regelcontrole keurt geen plan goed en neemt geen besluit.' :
        'De regelkaart vult geen productkeuzes namens een maker in.',
      velden: kritiek
        ? [{ id: 'bewijs', label: 'Bewijs en risico', verplicht: true, uitleg: 'Controleer aannames, effecten en terugdraaien.' }]
        : [{ id: 'kernactie', label: 'Kernactie', verplicht: true, uitleg: 'Beschrijf wat iemand in één stap moet kunnen doen.' },
          { id: 'grens', label: 'Grens en beslisser', verplicht: true, uitleg: 'Leg privacy, bevoegdheid en de menselijke beslisser vast.' }],
      volgende: [{ type: 'editor', label: kritiek ? 'Werk het plan handmatig bij' : 'Vul het plan handmatig aan' }]
    });
  }

  async function aiUitwerken(i) {
    const o = vind(i); if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    let plan = null;
    if (o.soort === 'nieuw') {
      const sys = lead() + 'Je bent de chef van RTG Werkplaats, het app-bureau van RTG. Werk een NIEUW app-idee uit binnen de RTG-huisstijl (privacy op codenamen, Rahul als AI-hart, bordeaux accent, geen emoji, veel lucht). Antwoord ALLEEN met JSON: {"doel":"..","doelgroep":"..","schermen":[".."],"functies":[".."],"huisstijl":"..","eersteStappen":[".."]}. Kort en concreet, in het Nederlands.';
      const p = await claudeJSON(sys, 'App-naam: ' + o.naam + '. Brief: ' + (o.brief || o.naam), 950);
      if (p && (p.doel || p.functies)) plan = {
        soort: 'nieuw', doel: scho(p.doel, 300), doelgroep: scho(p.doelgroep, 160),
        schermen: lijst(p.schermen, 140, 7), functies: lijst(p.functies, 140, 8),
        huisstijl: scho(p.huisstijl, 240), eersteStappen: lijst(p.eersteStappen, 160, 7)
      };
    } else {
      const sys = lead() + 'Je bent de chef van RTG Werkplaats. Verbeter een BESTAAND onderdeel van RTG (' + (DOELSOORT[o.doelSoort] || 'onderdeel') + '). Blijf binnen de huisstijl en het principe "klein en omkeerbaar". Antwoord ALLEEN met JSON: {"analyse":"..","verbeteringen":[".."],"nieuweFuncties":[".."],"risicos":[".."],"eersteStappen":[".."]}. Kort en concreet, in het Nederlands.';
      const p = await claudeJSON(sys, 'Onderdeel: ' + (o.doel || o.naam) + ' (' + (DOELSOORT[o.doelSoort] || '') + '). Wens: ' + (o.brief || o.naam), 950);
      if (p && (p.analyse || p.verbeteringen)) plan = {
        soort: 'verbeter', doel: o.doel || '', analyse: scho(p.analyse, 400),
        verbeteringen: lijst(p.verbeteringen, 160, 8), nieuweFuncties: lijst(p.nieuweFuncties, 160, 6),
        risicos: lijst(p.risicos, 160, 6), eersteStappen: lijst(p.eersteStappen, 160, 7)
      };
    }
    const meta = plan ? modelMeta : regelMeta;
    o.plan = plan || sjabloon(o);
    o.planMeta = meta;
    if (o.status === 'idee') o.status = 'uitgewerkt';
    o.updatedAt = nu(); save();
    return Object.assign({ ok: true, item: publiek(o), werkkaart: meta.handmatig ? kaart('uitwerken') : null }, meta);
  }

  async function aiKritiek(i) {
    const o = vind(i); if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    if (!o.plan) return { status: 400, error: 'Werk het idee eerst uit.' };
    let k = null;
    if (anthropic && !isAiVrij()) {
      try {
        const r = await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 500,
          system: lead() + 'Je bent de scherpe chef van RTG Werkplaats. Geef in 3 tot 5 zinnen eerlijke kritiek op dit plan: wat is sterk, wat mist, wat is het grootste risico en wat is de eerste stap. Nederlands, geen JSON.',
          messages: [{ role: 'user', content: 'Plan: ' + JSON.stringify(o.plan).slice(0, 2000) }]
        });
        k = scho((r && r.content && r.content[0] && r.content[0].text) || '', 900);
      } catch (e) { /* val terug op de regelcontrole */ }
    }
    const meta = k ? modelMeta : regelMeta;
    o.kritiek = k || 'Handmatige controlekaart: benoem de kernactie, controleer of de lege toestand duidelijk is, en noteer het grootste risico. Kies daarna de kleinste omkeerbare stap en leg vast wie die beoordeelt.';
    o.kritiekMeta = meta;
    o.updatedAt = nu(); save();
    return Object.assign({ ok: true, item: publiek(o), werkkaart: meta.handmatig ? kaart('kritiek') : null }, meta);
  }

  return { aiUitwerken, aiKritiek };
}

module.exports = { maakWerkplaatsAI };
