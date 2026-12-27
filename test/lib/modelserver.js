/* EEN NAGEMAAKTE EIGEN MODELSERVER op de loopback, in de OpenAI-vorm zoals
   server/local-ai.js die spreekt. `antwoord(gesprek)` geeft de tekst; `denkt` is hoelang
   het model over elke vraag nadenkt, of een belofte per vraag waarmee een toets het zelf
   laat antwoorden. `omgeving` zet een RTG-server op dit model, met externe modellen uit. */
'use strict';
const http = require('http');

module.exports = async function modelserver({ antwoord, denkt = 0 }) {
  const verzoeken = [];
  const srv = http.createServer((req, res) => {
    const brok = [];
    req.on('data', (c) => brok.push(c));
    req.on('end', async () => {
      let body = {}; try { body = JSON.parse(Buffer.concat(brok).toString() || '{}'); } catch (e) {}
      verzoeken.push(body);
      const n = verzoeken.length, tekst = antwoord(JSON.stringify(body.messages || []), n);
      await (typeof denkt === 'function' ? denkt(n) : new Promise((r) => setTimeout(r, denkt)));
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: tekst }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 10, completion_tokens: 10 } }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return {
    verzoeken,
    stop: () => { srv.closeAllConnections && srv.closeAllConnections(); srv.close(); },
    omgeving: { RTG_AI_UIT: '', LOCAL_AI_URL: 'http://127.0.0.1:' + srv.address().port, LOCAL_AI_MODEL: 'rtg-local', RTG_EXTERNE_AI_UIT: '1',
      ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', GEMINI_API_KEY: '', GOOGLE_API_KEY: '' }
  };
};
