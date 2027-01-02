/* Het antwoord van een OpenAI-compatibele server in stukken (stream: true), voor
   wie het lid het antwoord wil laten zien terwijl het geschreven wordt. Wat er
   uit komt is precies hetzelfde Claude-vormige antwoord als bij ./openai.js --
   de tool-lus, de meter en het budget merken geen verschil. Alleen gaat elk
   tekststuk onderweg ook naar params.opTekst.

   Tool-calls komen in stukken binnen (naam en argumenten per index); die worden
   hier weer heel gemaakt voordat naarClaude ze leest. Usage komt als laatste
   stuk mee dankzij stream_options.include_usage. Een server die dat niet kent,
   geeft geen usage: dan boekt de meter niets, net als bij een gewoon antwoord
   zonder usage. */
'use strict';
const { stroom } = require('./lib/http-stroom');
const { naarClaude } = require('./openai')._intern;

async function stroomCreate(client, params) {
  const bevoegd = require('./ai-context').bevoegdheidswacht();
  await bevoegd.actueel();
  const { opTekst, ...rest } = params;
  const body = Object.assign(client.bodyVoor(rest), { stream: true, stream_options: { include_usage: true } });
  let tekst = '', finish = null, usage = null, model = null, klaar = false;
  const calls = [];
  const r = await stroom({ url: client.baseURL + '/v1/chat/completions', json: body, timeout: client.timeout,
    headers: { authorization: 'Bearer ' + client.apiKey, 'user-agent': 'rtg-openai/1' } }, async (regel, actief) => {
    if (!regel.startsWith('data:')) return;
    await bevoegd.actueel();
    if (!actief()) throw Object.assign(new Error('De modelstroom is gesloten.'), { code: 'ECONNRESET' });
    const inhoud = regel.slice(5).trim();
    if (inhoud === '[DONE]') { klaar = true; return; }
    if (!inhoud) return;
    let d; try { d = JSON.parse(inhoud); } catch (e) { return; }
    if (d.model) model = d.model;
    if (d.usage) usage = d.usage;
    const keuze = (d.choices || [])[0];
    if (!keuze) return;
    if (keuze.finish_reason) finish = keuze.finish_reason;
    const delta = keuze.delta || {};
    if (typeof delta.content === 'string' && delta.content) {
      tekst += delta.content;
      opTekst(delta.content);
    }
    for (const c of delta.tool_calls || []) {
      const i = Number.isInteger(c.index) ? c.index : calls.length;
      const doel = calls[i] || (calls[i] = { id: '', type: 'function', function: { name: '', arguments: '' } });
      if (c.id) doel.id = c.id;
      if (c.function && c.function.name) doel.function.name += c.function.name;
      if (c.function && c.function.arguments) doel.function.arguments += c.function.arguments;
    }
  }).finally(bevoegd.actueel);
  bevoegd();
  if (r.status < 200 || r.status >= 300) {
    const fout = new Error('OpenAI-API-fout ' + r.status);
    fout.status = r.status;
    throw fout;
  }
  /* Geen slotteken en geen finish_reason: het antwoord is halverwege gestopt.
     Dat is een fout en geen kort antwoord -- de keten moet het zo zien. */
  if (!klaar && !finish) throw Object.assign(new Error('De modelserver stopte midden in het antwoord.'), { code: 'STROOM_ONVOLLEDIG' });
  const bericht = { content: tekst || null };
  const heel = calls.filter(Boolean);
  if (heel.length) bericht.tool_calls = heel;
  return naarClaude({ choices: [{ message: bericht, finish_reason: finish }], usage, model });
}

module.exports = { stroomCreate };
