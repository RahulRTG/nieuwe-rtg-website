/* Voorstellen voor een bestaand Office-document. De bestaande lees-/
   schrijfrechten en classificatiepoort blijven vóór elke inhoudelijke stap. */
'use strict';
const { poort } = require('./uitgangspoort');
const { samenvat, actiepunten, zinnen } = require('../../lib/lokale-taal');
const { handmatigeSchrijfhulp } = require('./handmatig');
const { isAiVrij } = require('../../lib/ai-vrij');
const { vertaalDocument } = require('./vaste-vertaling');
const werkstroomVersie = require('./werkstroomversie');
const { bindContext } = require('../consent');
const { metBroncontrole, bevoegdheidswacht } = require('../../ai-context');
const geweigerd = () => ({ status: 403, error: 'De bevoegdheid voor deze schrijfhulp is niet meer geldig.' });
module.exports = ({ docMet, verversDocument, magLezen, magSchrijven, schoon, anthropic }) => {
  /* ---- de AI-schrijfhulp: stelt alleen voor, de mens voegt in of niet ---- */
  const AI_OPDRACHTEN = ['samenvatten', 'herschrijven', 'doorschrijven', 'formule',
    'actiepunten', 'inkorten', 'engels', 'vaste-vertaling', 'kritisch', 'brief'];

  const bindDocument = (did, toegestaan) => {
    const bron = () => toegestaan(docMet(did));
    bron.ververs = () => typeof verversDocument === 'function' && verversDocument(did, toegestaan);
    const controle = bindContext({ authority: bron });
    controle.ververs = controle.actueel;
    return controle;
  };

  async function aiHulp(key, did, opdracht, vraag, kring) {
    const d = docMet(did);
    if (!d) return { status: 404, error: 'Document niet gevonden.' };
    if (opdracht === 'voorlezen') {
      if (!magLezen(d, key, kring)) return { status: 403, error: 'Dit document is niet met u gedeeld.' };
      const versie = werkstroomVersie(d);
      const controle = bindDocument(did, nu => !!nu && magLezen(nu, key, kring) && werkstroomVersie(nu) === versie);
      const wacht = bevoegdheidswacht();
      try {
        wacht();
        if (!await controle.actueel()) return geweigerd();
        await wacht.actueel();
        const uit = await require('./voorlezen').leesDocument(d, vraag);
        if (!await controle.actueel()) return geweigerd();
        await wacht.actueel();
        return uit;
      } catch (e) {
        if (e?.code === 'AI_BEVOEGDHEID_INGETROKKEN' || !await controle.actueel()) return geweigerd();
        try { await wacht.actueel(); } catch (_) { return geweigerd(); }
        throw e;
      }
    }
    if (!magSchrijven(d, key, kring)) return { status: 403, error: 'AI-hulp is er voor wie mag schrijven.' };
    if (!AI_OPDRACHTEN.includes(opdracht)) return { status: 400, error: 'Deze opdracht kent RTG Office niet.' };
    if (opdracht === 'brief') {
      if (d.soort !== 'tekst') return { status: 400, error: 'Briefopbouw is voor tekstdocumenten.' };
      return require('./documentbouw').bouwBrief(vraag);
    }
    if (opdracht === 'formule') return require('./formulebouw').bouwFormule(vraag);
    const kaal = d.soort === 'tekst' ? String(d.inhoud.tekst || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 6000)
      : d.soort === 'presentatie' ? (d.inhoud.dias || []).map(x => x.titel + ': ' + x.tekst).join('\n').slice(0, 6000)
      : '';
    const w = schoon(vraag, 300);

    /* Selecteren, inkorten, rekenen en vaste kwaliteitscontroles zijn lokale
       documentbewerkingen. Ze draaien voor een beschikbaar model langs, zodat
       de inhoud niet zonder noodzaak naar een provider gaat. */
    if (opdracht === 'samenvatten') return { status: 200, opdracht, stand: 'lokaal',
      voorstel: samenvat(kaal, { maxZinnen: 5, maxTekens: 1000 }) || 'Dit document bevat nog geen tekst om samen te vatten.' };
    if (opdracht === 'inkorten') {
      const regels = zinnen(kaal);
      return { status: 200, opdracht, stand: 'lokaal', voorstel:
        samenvat(kaal, { maxZinnen: Math.max(1, Math.ceil(regels.length / 2)), maxTekens: Math.max(120, Math.ceil(kaal.length / 2)) })
          || 'Dit document bevat nog geen tekst om in te korten.' };
    }
    if (opdracht === 'actiepunten') {
      const acties = actiepunten(kaal, { max: 8 });
      const voorstel = acties.map(a => '- ' + a.wat + (a.wanneer && !a.wat.toLowerCase().includes(a.wanneer.toLowerCase()) ? ' · ' + a.wanneer : '')).join('\n');
      return { status: 200, opdracht, stand: 'lokaal', voorstel: voorstel ||
        'Geen concrete actiepunten gevonden. Voeg per actie een verantwoordelijke, handeling en datum toe.' };
    }
    if (opdracht === 'kritisch') {
      const punten = [];
      if (!/[€%]|\b\d+[.,]?\d*\b/.test(kaal)) punten.push('Cijfers of meetbare onderbouwing ontbreken.');
      if (!/\b(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|vandaag|morgen|\d{1,2}[-/]\d{1,2})\b/i.test(kaal)) punten.push('Er staat geen concrete datum of termijn bij.');
      if (!/\b(besluit|akkoord|keuze|goedkeuring)\b/i.test(kaal)) punten.push('De gevraagde beslissing staat niet expliciet in de tekst.');
      return { status: 200, opdracht, stand: 'lokaal', voorstel:
        (punten.length ? punten : ['Geen vaste structurele lacunes gevonden.']).map((x, i) => (i + 1) + ') ' + x).join('\n') };
    }

    if (['engels', 'vaste-vertaling'].includes(opdracht)) {
      const vast = vertaalDocument(d, opdracht);
      if (vast) return vast;
    }
    if (isAiVrij() || !anthropic) return handmatigeSchrijfhulp(opdracht, kaal, w);

    /* Alleen hier gaat documenttekst naar een model, en een STRIKT document
       niet (OFFICE.md par. 3, punt 10). Lokaal-only is geen uitweg: server/ai.js
       valt bij een storing door naar extern. Zie office-ai-classificatie.test.js. */
    const naarModel = poort(d, 'model');
    if (!naarModel.mag) return { status: 403, code: naarModel.code, opdracht, handmatig: true, error: naarModel.reden };
    if (anthropic) {
      const versie = werkstroomVersie(d);
      const toegestaan = nu => !!nu && magSchrijven(nu, key, kring) &&
        poort(nu, 'model').mag === true && werkstroomVersie(nu) === versie;
      const controle = bindDocument(did, toegestaan);
      try {
        if (!await controle.actueel()) return geweigerd();
        const prompt = opdracht === 'herschrijven' ? 'Herschrijf deze tekst zakelijk en helder, in het Nederlands, ongeveer even lang:\n' + kaal
          : opdracht === 'engels' ? 'Translate this business document into professional British English. Keep the structure. Return only the translation:\n' + kaal
          : 'Schrijf twee tot vier zinnen die dit stuk logisch voortzetten, in het Nederlands' + (w ? ' (wens: ' + w + ')' : '') + ':\n' + kaal;
        const uit = await metBroncontrole(controle, () => anthropic.messages.create({ model: 'claude-sonnet-5', max_tokens: 600,
          messages: [{ role: 'user', content: prompt }] }));
        if (!await controle.actueel()) return geweigerd();
        const tekst = (uit.content || []).map(c => c.text || '').join('').trim();
        if (tekst) return { status: 200, opdracht, voorstel: tekst.slice(0, 4000) };
      } catch (e) {
        if (e?.code === 'AI_BEVOEGDHEID_INGETROKKEN' || !await controle.actueel()) return geweigerd();
      }
    }
    return handmatigeSchrijfhulp(opdracht, kaal, w);
  }

  return { aiHulp };
};
