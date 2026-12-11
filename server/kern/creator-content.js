/* Contentvoorstellen voor creators. Profielbeheer en kalenderopslag
   blijven bij creator.js; deze assistent krijgt alleen hun gerichte deuren. */
'use strict';
module.exports = ({ scho, ensure, zetIdee, anthropic }) => {
  /* ---- de AI content/script-helper ---- */
  function ingebouwdScript(onderwerp, soort) {
    const o = onderwerp || 'je onderwerp';
    const s2 = soort || 'reel';
    return [
      'SCRIPT (' + s2 + ') - ' + o,
      '',
      'HOOK (0-3 sec): Begin met een prikkelende vraag of een sterk beeld over ' + o + '. Bijv. "Dit wist je nog niet over ' + o + '..."',
      'INTRO (3-8 sec): Vertel in EGn zin waarom de kijker moet blijven kijken.',
      'KERN (8-40 sec): Laat 3 concrete dingen zien of leg 3 punten uit over ' + o + '. Toon, vertel niet alleen.',
      'BEWIJS: Voeg een echt moment, cijfer of reactie toe die het geloofwaardig maakt.',
      'CALL-TO-ACTION: Sluit af met een duidelijke vraag ("Wat zou jij kiezen?") en een reden om te volgen/opslaan.',
      '',
      'TIP: houd het onder de 45 seconden, ondertitel alles, en post op je drukste tijdstip.'
    ].join('\n');
  }
  function ingebouwdeIdeeen(niche) {
    const n = niche || 'je niche';
    return [
      '5 dingen die niemand je vertelt over ' + n,
      'Een dag uit mijn leven als ' + n + '-creator',
      'Voor/na: mijn grootste fout in ' + n,
      'Ik test een virale ' + n + '-tip (werkt het echt?)',
      'Beantwoord jullie meestgestelde vraag over ' + n
    ];
  }
  // Herken opdrachten die iets DOEN of een script/ideeen vragen.
  async function contentHulp(s, opdracht, aiAan) {
    opdracht = scho(opdracht, 500);
    if (!opdracht) return { antwoord: 'Vertel waar je content over wil maken, of vraag om een script of ideeen.' };
    const c = ensure(s);
    const q = opdracht.toLowerCase();
    // "voeg idee <tekst> toe" / "zet <tekst> op de kalender"
    let m = q.match(/(?:voeg|zet)\s+(?:het\s+)?idee[:\s]+(.{3,180})(?:\s+toe)?$/) || q.match(/(?:zet|plan)\s+(.{3,180})\s+op\s+(?:de\s+)?kalender$/);
    if (m) { const r = zetIdee(s, { tekst: m[1].trim() }); return r.error ? { antwoord: r.error } : { antwoord: 'Op je kalender gezet: ' + m[1].trim(), gedaan: true }; }
    // "maak/schrijf een script voor <onderwerp>"
    m = q.match(/(?:maak|schrijf|geef).*script.*(?:voor|over)\s+(.{2,120})$/);
    const isScript = !!m || /\bscript\b/.test(q);
    if (aiAan && anthropic) {
      try {
        const { RAHUL_LEAD } = require('./rahul');
        const sys = RAHUL_LEAD + 'je werkt als ervaren content-strateeg en scriptschrijver voor een content creator op RTG. Niche: ' + (c.niche || 'algemeen') + '. Antwoord kort en concreet in het Nederlands. Als om een script wordt gevraagd, lever een kant-en-klaar script met hook, opbouw en call-to-action.';
        const r = await anthropic.messages.create({ model: 'claude-sonnet-5', max_tokens: 700, system: sys, messages: [{ role: 'user', content: opdracht }] });
        const tekst = (r && r.content && r.content[0] && r.content[0].text || '').trim();
        if (tekst) return { antwoord: tekst };
      } catch (e) { /* val terug op sjablonen */ }
    }
    if (isScript) { const onderwerp = m ? m[1].trim() : (c.niche || opdracht); return { antwoord: ingebouwdScript(onderwerp, null) }; }
    if (/idee|ideeen|ideeën|content(?!\w)/.test(q)) return { antwoord: 'Contentideeen:\n- ' + ingebouwdeIdeeen(c.niche).join('\n- ') };
    return { antwoord: 'Ik help je met content. Vraag bijv. "schrijf een script voor een reel over een strandclub", "geef me 5 ideeen", of "voeg idee ... toe aan de kalender".' };
  }


  return { contentHulp };
};
