// Persoonlijke AI en doorlopende chat; Lifestyle/Business blijven bij de concierge.
const AI_TONE = {
  rtg: 'Register: ingetogen "old money", rustig en zeker. Je tutoyeert het lid (je/jij-vorm).',
  lifestyle: 'Register: warm, voorkomend en persoonlijk, naast de menselijke concierge. U-vorm.',
  business: 'Register: kort, precies en uitvoerend. U-vorm, geen overbodige woorden.'
};

const { naamEn } = require('../talen');
const { dagContext } = require('./context');
// Schrob alle Rahul-uitvoer, ook regelantwoorden.
const { schrob } = require('./rahul/taal');
const meting = require('./ai/routermeting');
const { bevoegdheidswacht, metBroncontrole } = require('../ai-context');
const regelsEerst = require('./ai/regels-eerst');
/* De overnameregel woont in de servicelaag en niet hier: welke pas een mens
   kent, is geen eigenschap van de AI. Pure module, geen state -- zie
   kern/service/mens.js. */
const mensLaag = require('./service/mens');
const { chatPakket, gesprekVan } = require('./ai/chatpakket');
const { vensterVan } = require('./ai/contextpakket');

function maakAi({ db, save, PERSONAS, anthropic, accounts, broadcastSync, sseToOffice, i18n, ledenInhoudVan, stemmingVoor, geloofRegel }) {
  // De AI-laag bindt haar schaduwmeting aan dezelfde opslag als haar gesprekken.
  meting.onthoud(require('./ai/routeropslag')({ db, save }));
  /* DE HAAK NAAR RTG SERVICE, LAAT GEBONDEN. maakAi() draait in server.js
     ruim voordat kern/service in kernlaag7 wordt opgehangen, dus de laag kan
     hier niet gewoon worden meegegeven. Zelfde vorm als zetRtgai elders: een
     zetter, en een eerlijke tak voor het geval hij nooit wordt aangeroepen. */
  let overdracht = null;
  const zetServiceOverdracht = (fn) => { overdracht = typeof fn === 'function' ? fn : null; };
  /* De promptlaag (system prompt + regelantwoorden) draait als submodule
     op een gedeelde context, een keer opgebouwd bij het opstarten. */
  const ctx = { db, PERSONAS, anthropic, accounts, broadcastSync, sseToOffice, i18n, ledenInhoudVan,
    AI_TONE, naamEn, dagContext, stemmingVoor, geloofRegel };
  const { aiSystemPrompt, cannedAnswer } = require('./ai/prompt')(ctx);

  // Geeft tekst plus de werkelijk uitgevoerde taal.
  async function generateAiReply(tier, convo, lang, key, opTekst) {
    const bevoegd = bevoegdheidswacht(); bevoegd();
    lang = lang || 'nl';
    const gesprek = gesprekVan(convo);
    const last = gesprek.length ? gesprek[gesprek.length - 1].content : '';

    // De reis van het lid, een keer gelezen voor alle paden.
    const eigenReis = (ledenInhoudVan ? (ledenInhoudVan(key) || {}) : {}).trip || null;

    // Opt-in: alleen een gesloten Nederlands contract slaat het model over.
    const regel = process.env.RTG_REGELS_EERST === '1' && lang === 'nl' && regelsEerst.voor(last, tier, eigenReis);
    let modelTekst = null;
    if (!regel && anthropic && gesprek.length && gesprek[gesprek.length - 1].role === 'user') {
      try {
        // de prompt pas met een model: nooit stil afgekapt (kern/ai/chatpakket.js)
        const pak = chatPakket({ delen: aiSystemPrompt(tier, lang, key, true), convo, toon: AI_TONE,
          venster: vensterVan(anthropic), antwoord: 1024 });
        if (!pak.ok) throw new Error(pak.uitleg);
        const r = await anthropic.messages.create({ model: 'claude-opus-4-8', max_tokens: 1024, system: pak.system, messages: pak.messages,
          opTekst: opTekst ? t => { bevoegd(); opTekst(t); } : undefined });
        bevoegd();
        const reply = r.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
        if (reply) modelTekst = reply;
      } catch (e) {
        if (e.code === 'AI_BEVOEGDHEID_INGETROKKEN') throw e;
        bevoegd(); console.error('Modelantwoord niet beschikbaar.');
      }
    }

    bevoegd();
    // De meter beslist nooit.
    const keuze = meting.meet(last, { ingang: 'chat', pas: tier, reis: eigenReis,
      modelAntwoordde: modelTekst !== null });

    if (regel) return regelsEerst.antwoord(regel, keuze);
    if (modelTekst !== null)
      return { text: schrob(modelTekst), lang, techniek: 'ai', waarom: keuze.reden, schaduw: keuze.techniek };
    const canned = schrob(cannedAnswer(last, tier, eigenReis));
    if (lang !== 'nl' && i18n) {
      try {
        const t = await i18n.translate(canned, lang, 'nl');
        bevoegd();
        if (t && t.translated) return { text: t.text, lang, techniek: 'regels', waarom: keuze.reden, schaduw: keuze.techniek };
      } catch (e) { if (e.code === 'AI_BEVOEGDHEID_INGETROKKEN') throw e; bevoegd(); }
    }
    return { text: canned, lang: 'nl', techniek: 'regels', waarom: keuze.reden, schaduw: keuze.techniek };
  }

  function convOf(userId) { const md = accounts.getMemberState(userId) || {}; return (md.conversation || []).map(({ herhaalSleutel, ...beurt }) => beurt); }

  function bewaakGesprek(user) {
    const bevoegd = bevoegdheidswacht(), id = user.id; bevoegd();
    const bron = accounts.getMemberState(id) || {};
    const historie = JSON.stringify(bron.conversation || []), wisVersie = bron.aiGesprekVersie;
    return () => {
      bevoegd();
      const huidig = accounts.getMemberState(id) || {};
      if (huidig.aiGesprekVersie !== wisVersie || JSON.stringify(huidig.conversation || []) !== historie)
        throw Object.assign(new Error('Het gesprek is gewijzigd. Probeer opnieuw.'), { status: 409, code: 'AI_CONTEXT_GEWIJZIGD' });
      return huidig;
    };
  }

  async function memberSays(user, text, channel, lang, opties = {}) {
    const controle = bewaakGesprek(user);
    const bron = accounts.getMemberState(user.id) || {};
    text = String(text).slice(0, 1000); lang = lang || 'nl';
    const idem = typeof opties.idem === 'string' && opties.idem.length <= 200 ? opties.idem.trim() : '';
    const eerder = idem && (bron.conversation || []).find(b => b.from === 'member' && b.herhaalSleutel === idem);
    if (eerder) {
      if (eerder.text !== text || eerder.lang !== lang || eerder.channel !== channel)
        throw Object.assign(new Error('Deze herhaalsleutel hoort bij een andere beurt.'), { status: 409 });
      return;
    }
    const md = { conversation: structuredClone(bron.conversation || []) };
    md.conversation.push({ from: 'member', text, lang, at: new Date().toISOString(), channel, ...(idem ? { herhaalSleutel: idem } : {}) });
    const concierge = user.tier === 'lifestyle' || user.tier === 'business';
    if (!concierge) {
      // Gratis/nazorg krijgt service, niet stilzwijgend een betaald AI-model.
      const metAi = user.tier === 'rtg' && opties.betaaldeAi !== false;
      const reply = metAi
        ? await metBroncontrole(() => { controle(); return true; },
          () => generateAiReply(user.tier, md.conversation, lang, 'user-' + user.id, opties.opTekst))
        : { text: 'Voor hulp bij uw account, betaling of nazorg kunt u een medewerker vragen. Bekijk uw hulpvragen via Hulp in de app.', lang: 'nl' };
      controle();
      md.conversation.push({ from: metAi ? 'rahul' : 'service', text: reply.text,
        lang: reply.lang, at: new Date().toISOString(), channel: metAi ? 'rahul' : 'service' });

      // Een mens is een ondergrens; concierge-uitvoering blijft van B/L.
      // Zonder servicehaak niet doen alsof het verzoek is aangekomen.
      md.needsConcierge = false;
      if (mensLaag.vraagtOmMens(text)) {
        if (overdracht) {
          try { overdracht(user, String(text).slice(0, 500)); }
          catch (e) { console.error('[ai] overdracht naar service', e && e.message); }
        } else {
          console.error('[ai] een lid vroeg om een mens, maar RTG Service is niet aangesloten ' +
            '(zetServiceOverdracht is nooit aangeroepen). Het verzoek is NIET doorgezet.');
        }
      }
    } else {
      // Lifestyle/Business: een mens (concierge) reageert via de backoffice.
      md.needsConcierge = true;
    }
    md.conversation = md.conversation.slice(-120);
    accounts.saveMemberState(user.id, { ...controle(), ...md });
    broadcastSync([user.tier], 'chat');
    if (concierge) sseToOffice('sync', { scope: 'concierge' });
  }

  // De assistent legt een voltooide beurt in dezelfde chat vast; concierge blijft van mensen.
  function noteerBeurt(user, vraag, antwoord, lang) {
    if (!user || user.tier !== 'rtg') return false;
    const v = String(vraag || '').trim(), a = String(antwoord || '').trim();
    if (!v || !a) return false;
    bevoegdheidswacht()();
    const bron = accounts.getMemberState(user.id) || {};
    const md = { ...bron, conversation: [...(bron.conversation || [])] };
    const nu = new Date().toISOString();
    md.conversation.push({ from: 'member', text: v.slice(0, 1000), lang: lang || 'nl', at: nu, channel: 'assistent' });
    md.conversation.push({ from: 'rahul', text: a.slice(0, 4000), lang: lang || 'nl', at: nu, channel: 'assistent' });
    md.conversation = md.conversation.slice(-120);
    accounts.saveMemberState(user.id, md);
    broadcastSync([user.tier], 'chat');
    return true;
  }

  /* Backoffice: concierge-inbox voor Lifestyle/Business-leden. */
  function conciergeInbox() {
    return accounts.conversations()
      .filter(c => c.tier === 'lifestyle' || c.tier === 'business')
      .map(c => {
        const last = c.conversation[c.conversation.length - 1] || {};
        return { userId: c.id, codename: c.codename, tier: c.tier, needsConcierge: c.needsConcierge,
          last: last.text || '', lastAt: last.at || null, lastFrom: last.from || '', messages: c.conversation };
      })
      .sort((a, b) => (b.needsConcierge - a.needsConcierge) || (new Date(b.lastAt) - new Date(a.lastAt)));
  }

  return { aiSystemPrompt, cannedAnswer, generateAiReply, convOf, memberSays, noteerBeurt, bewaakGesprek, conciergeInbox, zetServiceOverdracht };
}
module.exports = { AI_TONE, maakAi };
