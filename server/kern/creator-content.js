/* Teksthulp is een voorstel, geen bewezen groei of bevoegdheid om te publiceren.
   De bestaande expliciete kalenderopdracht blijft lokaal; geen groeidossier of
   waarnemingen worden aan een model doorgegeven. */
'use strict';
const { RAHUL_LEAD } = require('./rahul');
module.exports = ({ ensure, zetIdee, scho: schoon, anthropic }) => {
  const grens = 'Voorstel om zelf te beoordelen; geen gemeten of gegarandeerde groei. Er is niets gepubliceerd.';
  const antwoord = (tekst, bron = 'lokaal_sjabloon') => ({ antwoord: tekst + '\n\n' + grens, bron, grens, gedaan: false });
  async function contentHulp(s, opdracht, aiAan) {
    opdracht = schoon(opdracht, 500);
    if (!opdracht) return antwoord('Beschrijf het werk waaraan je wilt werken, of vraag om een script of ideeën.');
    const c = ensure(s), q = opdracht.toLowerCase();
    let m = opdracht.match(/(?:voeg|zet)\s+(?:het\s+)?idee[:\s]+(.{3,180}?)(?:\s+toe)?$/i) || opdracht.match(/(?:zet|plan)\s+(.{3,180})\s+op\s+(?:de\s+)?kalender$/i);
    if (m) {
      const r = zetIdee(s, { tekst: m[1].trim() });
      return r.error ? antwoord(r.error) : { ...antwoord('Op je kalender gezet: ' + m[1].trim(), 'lokale_opdracht'), gedaan: true };
    }
    // Groeivragen krijgen uitsluitend de controleerbare route, geen modelclaim.
    if (/groei|bereik|volgers|succes|verdien|omzet|proef|evaluatie/.test(q)) return antwoord(
      'Kies eerst je eigen doel, uitgangssituatie, meeteenheid en beschikbare uren. Leg vooraf een hypothese, eindmoment en stopregel vast. ' +
      'Noteer zelf de standen met bron en tijd. De evaluatie vergelijkt die verklaringen; ontbrekende gegevens betekenen onvoldoende bewijs. ' +
      'Deze hulp heeft geen resultaat gemeten en wijzigt geen doel of proef.');
    if (aiAan && anthropic && process.env.RTG_EXTERNE_AI_UIT !== '1') {
      try {
        const r = await anthropic.messages.create({ model: 'claude-sonnet-5', max_tokens: 700,
          system: RAHUL_LEAD + 'Je bent creatieve teksthulp. Geef een bewerkbaar voorstel in het Nederlands. Respecteer ook niet-digitale en niet-AI-werkwijzen. ' +
            'Claim geen gemeten bereik, succes, publicatie of gegarandeerde groei. Verzin geen bronnen of resultaten. Je voert niets uit.',
          messages: [{ role: 'user', content: opdracht }] });
        const t = r && r.content && r.content[0] && r.content[0].text;
        if (typeof t === 'string' && t.trim()) return antwoord(t.trim().slice(0, 8000), 'modelvoorstel');
      } catch (_) { /* De zichtbare lokale terugval blijft beschikbaar. */ }
    }
    m = opdracht.match(/(?:maak|schrijf|geef).*script.*(?:voor|over)\s+(.{2,120})$/i);
    if (m || /\bscript\b/.test(q)) return antwoord('SCRIPT - ' + (m ? m[1].trim() : c.niche || opdracht) +
      '\nOPENING: Introduceer het onderwerp en voor wie dit werk bedoeld is.' +
      '\nKERN: Werk één concrete gedachte uit met je eigen materiaal.' +
      '\nCONTROLE: Gebruik alleen echte voorbeelden en bronnen; benoem wat onzeker is.' +
      '\nAFRONDING: Geef ruimte voor een eigen interpretatie of een vrijwillige vervolgstap.' +
      '\nWERKWIJZE: Kies een lengte, vorm en toegankelijke uitvoering die bij het werk passen.');
    if (/idee|ideeen|ideeën|content/.test(q)) return antwoord('Ideeën voor ' + (c.niche || 'je vak') +
      ':\n- Toon een werk in wording.\n- Licht een materiaal- of vormkeuze toe.\n- Werk één vraag van je publiek uit.' +
      '\n- Onderzoek twee uitvoeringen van hetzelfde idee.\n- Beschrijf wat je bij een volgend werk anders wilt proberen.');
    return antwoord('Ik help je een idee of script uitwerken. Vraag bijvoorbeeld om ideeën voor een tentoonstelling of een script bij een muziekuitgave.');
  }
  return { contentHulp };
};
