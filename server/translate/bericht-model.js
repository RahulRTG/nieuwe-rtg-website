/* Eén vrije berichtvertaling via de al geautoriseerde provider. De aanroeper
   bewaakt de AI-grendel, woordenboekvoorrang en cache; deze adapter bewaart niets. */
'use strict';
const { naamEn } = require('../talen');

module.exports = async function vertaalModelBericht(anthropic, text, to) {
  const target = to === 'nl' ? 'Dutch' : naamEn(to);
  const response = await anthropic.messages.create({
    model: 'claude-sonnet-5',
    max_tokens: 600,
    system: 'You are a translation engine for a luxury travel club. Translate the user message into ' + target +
      '. Write plain, natural language that sounds like a person wrote it. Keep the meaning exact and do not add promotional claims. ' +
      'Preserve names, places, numbers and functional punctuation. Do not add em dashes, decorative arrows, bullets, emoji or smart quotation marks. ' +
      'Reply with ONLY the translation, no quotes and no notes.',
    messages: [{ role: 'user', content: String(text).slice(0, 1500) }]
  });
  return response.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
};
