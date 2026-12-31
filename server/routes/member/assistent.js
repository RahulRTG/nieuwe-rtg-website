const { bevoegdheidswacht } = require('../../ai-context');
/* Member-submodule: de persoonlijke AI en Rahul/concierge-chat. De vrije
   AI-conversatie (model met regelgestuurde uitwijk) en de doorlopende chat met het
   eigen account (vertaald in de taal van het lid).
   Gemount vanuit routes/member.js. */
const { sleutelUit } = require('../../lib/dubbeltik');
const { isAiVrij } = require('../../lib/ai-vrij');

module.exports = (kern) => {
  const { app, auth, anthropic, aiSystemPrompt, cannedAnswer, convOf, talen, memberSays, accounts, ledenInhoudVan } = kern;
  const { trChat } = kern.werkLid;
  const aiStatus = () => require('../../ai-stand').beschikbaarheid(anthropic);
  const meting = require('../../kern/ai/routermeting');
  const capaciteiten = require('../../kern/commercie/capaciteiten');
  const aiDienst = Object.freeze({ capability: 'can_use_ai', nieuweBetaaldeDienst: true });
  // Alleen deze betaalde uitvoering; status, geschiedenis en menselijke nazorg
  // blijven bereikbaar. Het account komt uit auth, nooit uit de vraagbody.
  const magAi = session => !capaciteiten.mag(session.tier, aiDienst.capability) || !session.account ||
    kern.aanmeldingen?.automatisch?.magDienst?.(session.account.id, aiDienst) !== false;
  const chatMode = tier => tier === 'rtg' ? 'rahul'
    : tier === 'lifestyle' || tier === 'business' ? 'concierge' : 'service';

  app.post('/api/ai/status', auth, (req, res) => res.json(aiStatus()));

  app.post('/api/ai', auth, async (req, res) => {
    const bevoegd = bevoegdheidswacht(); bevoegd();
    if (req.session.tier === 'guest') {
      return res.status(403).json({ error: 'De persoonlijke AI is exclusief voor leden.' });
    }
    // Alleen role/content overnemen, geschiedenis begrensd op de laatste 12 beurten.
    const history = (Array.isArray(req.body.messages) ? req.body.messages : [])
      .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }))
      .slice(-12);
    // De Claude API vereist dat het gesprek met een user-beurt begint; de
    // proactieve opener van de AI staat vooraan als assistant, knip die eraf.
    while (history.length && history[0].role !== 'user') history.shift();
    if (!history.length || history[history.length - 1].role !== 'user') {
      return res.status(400).json({ error: 'Geen vraag ontvangen.' });
    }
    if (!magAi(req.session)) {
      const r = require('../../kern/aanmeldingen/abonnementsdiensten').fout();
      return res.status(r.status).json({ error: r.error });
    }

    /* De vraag en de reis staan hier al klaar, want de schaduwmeting onderaan
       heeft ze allebei nodig en tweemaal opzoeken is twee waarheden. */
    const vraag = history[history.length - 1].content;
    const eigenReis = (ledenInhoudVan ? (ledenInhoudVan(req.session.key) || {}) : {}).trip || null;
    const meet = (modelAntwoordde) => meting.meet(vraag,
      { ingang: 'ai', pas: req.session.tier, reis: eigenReis, modelAntwoordde });

    if (anthropic && !isAiVrij()) {
      try {
        const response = await anthropic.messages.create({
          model: 'claude-opus-4-8',
          max_tokens: 1024,
          system: aiSystemPrompt(req.session.tier, null, req.session.key),
          messages: history
        });
        bevoegd();
        const reply = response.content
          .filter(b => b.type === 'text')
          .map(b => b.text)
          .join('\n')
          .trim();
        const stand = aiStatus();
        meet(true);
        return res.json({ reply: reply || 'Excuses, ik heb geen antwoord kunnen formuleren.', source: 'ai', ai: true,
          modus: stand.modus, verwerking: stand.verwerking, kompas: stand.kompas,
          uitgevoerd: require('../../ai-stand').uitgevoerd() });
      } catch (e) {
        if (e.code === 'AI_BEVOEGDHEID_INGETROKKEN') throw e;
        bevoegd(); console.error('AI-provider niet bereikbaar; handmatige werkmodus blijft actief.');
      }
    }
    /* De PAS gaat mee, want het register hangt eraan (AI_TONE in kern/ai.js:
       RTG tutoyeert, Lifestyle en Business spreken met u). Deze regel gaf hem
       eerst niet mee, en dit is de aanroep die zonder API-sleutel ALTIJD loopt
       -- dus in elke demo en de hele suite kreeg een RTG Pass-lid de u-vorm. */
    const stand = aiStatus();
    /* De REIS ging hierboven al mee, om dezelfde reden als de pas: zonder reis
       noemt Rahul geen bestemming. Deze antwoorden waren geschreven voor de
       demo-reis uit de seed en gingen zo ook naar leden die nergens heen gingen. */
    bevoegd();
    meet(false);
    res.json({ reply: cannedAnswer(vraag, req.session.tier, eigenReis), source: 'regels', bron: 'vaste-regelantwoorden', ai: false,
      modus: 'handmatig', handmatig: true, aiVrij: isAiVrij(), verwerking: 'geen-model', kompas: stand.kompas,
      uitgevoerd: require('../../ai-stand').uitgevoerd() });
  });

  app.post('/api/chat/history', auth, async (req, res) => {
    const bevoegd = bevoegdheidswacht(); bevoegd();
    if (!req.session.account) return res.json({ messages: [], mode: 'rahul', leeg: true });
    // het lid leest alles (ook concierge-antwoorden) in de eigen taal
    const messages = await trChat(convOf(req.session.account.id), talen.taalVan(req.body.lang));
    bevoegd();
    res.json({
      messages,
      mode: req.session.tier === 'rtg' && !magAi(req.session) ? 'service' : chatMode(req.session.tier),
      phone: accounts.phoneOf(req.session.account)
    });
  });

  app.post('/api/chat/send', auth, async (req, res) => {
    const bevoegd = bevoegdheidswacht(); bevoegd();
    if (!req.session.account) return res.status(403).json({ error: 'Alleen voor accounts.' });
    const text = String(req.body.text || '').trim();
    if (!text) return res.status(400).json({ error: 'Leeg bericht.' });
    const taal = talen.taalVan(req.body.lang);
    // De effectieve sessiepas kan beperkter zijn dan de opgeslagen oude pas.
    // Een herstelbeperking verandert die identiteit niet; alleen de nieuwe
    // modelbeurt valt terug op dezelfde service als account-/betaalnazorg.
    const betaaldeAi = req.session.tier !== 'rtg' || magAi(req.session);
    const mode = req.session.tier === 'rtg' && !betaaldeAi ? 'service' : chatMode(req.session.tier);
    const lid = { ...req.session.account, tier: req.session.tier };
    /* stroom: true -> het antwoord verschijnt terwijl het geschreven wordt
       (regels met JSON, ./chatstroom.js). Zonder de vlag: precies als eerst. */
    if (req.body.stroom === true) return require('./chatstroom')(res, async (opTekst) => {
      await memberSays(lid, text, 'app', taal, { betaaldeAi, opTekst, idem: sleutelUit(req) });
      bevoegd();
      const messages = await trChat(convOf(req.session.account.id), taal);
      bevoegd();
      return { ok: true, messages, mode };
    });
    await memberSays(lid, text, 'app', taal, { betaaldeAi, idem: sleutelUit(req) });
    bevoegd();
    const messages = await trChat(convOf(req.session.account.id), taal);
    bevoegd();
    res.json({ ok: true, messages, mode });
  });
};
