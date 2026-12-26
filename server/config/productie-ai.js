/* De bewuste productiegrens rond externe AI. De handmatige werkmodus is een
   volwaardige terugval; een achtergebleven providersleutel in de uit-stand is
   juist een configuratiefout, omdat "uit" dan niet aantoonbaar uit is. */
'use strict';

function keurAi(env, fouten, waarschuwingen) {
  const uit = env.RTG_AI_UIT === '1';
  const externUit = env.RTG_EXTERNE_AI_UIT === '1';
  const loesDelen = ['LOES_API_URL', 'LOES_API_KEY', 'LOES_MODEL'].filter(k => env[k]);
  const extern = !!(env.ANTHROPIC_API_KEY || env.OPENAI_API_KEY || env.GEMINI_API_KEY || env.GOOGLE_API_KEY) || loesDelen.length > 0;
  /* Loes half ingesteld is een fout en geen stilte: de keten laat Loes dan weg,
     en zonder deze melding denkt de beheerder dat hij aanstaat. */
  if (loesDelen.length > 0 && loesDelen.length < 3)
    fouten.push('Loes is half ingesteld: LOES_API_URL, LOES_API_KEY en LOES_MODEL moeten alle drie gezet zijn (ontbreekt: ' +
      ['LOES_API_URL', 'LOES_API_KEY', 'LOES_MODEL'].filter(k => !env[k]).join(', ') + ').');
  if (env.LOES_API_URL) {
    try { require('../loes')._intern.normaliseerLoesUrl(env.LOES_API_URL); } catch (e) { fouten.push(e.message); }
  }
  const lokaal = !!(env.LOCAL_AI_URL || env.LOCAL_AI_BASE_URL);
  /* Spraak gebruikt een afzonderlijk lokaal modelpad en gaat dus niet door
     server/ai.js. De strikte uit-stand moet ook die configuratie afwijzen. */
  const spraak = !!env.LOCAL_AI_MODEL_SPRAAK;
  const provider = extern || lokaal || spraak;
  if (lokaal && !env.LOCAL_AI_MODEL)
    fouten.push('LOCAL_AI_URL is gezet maar LOCAL_AI_MODEL ontbreekt. Kies expliciet welk lokaal model RTG gebruikt.');
  if (lokaal) {
    try {
      require('../local-ai')._intern.normaliseerUrl(env.LOCAL_AI_URL || env.LOCAL_AI_BASE_URL,
        env.LOCAL_AI_LAN_TOESTAAN === '1');
    } catch (e) { fouten.push(e.message); }
    try {
      if (require('../local-ai')._intern.leesVenster({ contextVenster: env.LOCAL_AI_CONTEXT }).herkomst === 'aangenomen')
        waarschuwingen.push('LOCAL_AI_CONTEXT ontbreekt: RTG neemt het Ollama-standaardvenster van 4096 tokens aan en dwingt het niet af. Een te lang verzoek wordt dan door de modelserver stil afgekapt, vanaf de grondwet. Zet LOCAL_AI_CONTEXT gelijk aan OLLAMA_CONTEXT_LENGTH.');
    } catch (e) { fouten.push(e.message); }
  }
  if (uit && provider)
    fouten.push('RTG_AI_UIT=1 botst met een ingestelde AI-sleutel, lokale modelserver of spraakmodel. Verwijder de modelconfiguratie zodat uit ook werkelijk uit betekent.');
  if (externUit && extern)
    fouten.push('RTG_EXTERNE_AI_UIT=1 botst met ingestelde externe AI-sleutels. Verwijder die sleutels; lokaal mag actief blijven.');
  if (uit && !provider)
    waarschuwingen.push('RTG_AI_UIT=1: alle modelverrijking staat bewust uit. RTG draait volledig in regelgestuurde werkmodus; kernprocessen, navigatie en lokale extractie blijven beschikbaar.');
  else if (lokaal && externUit)
    waarschuwingen.push('Lokale AI is actief; externe AI staat bewust uit. Inhoud blijft op de eigen modelserver en regelgestuurde functies blijven de eerste keuze.');
  else if (lokaal)
    waarschuwingen.push('Lokale AI is de eerste provider. Externe aanbieders worden alleen gebruikt als zij expliciet zijn ingesteld en de lokale capability ontbreekt of uitvalt.');
  else if (!provider)
    waarschuwingen.push('Geen modelprovider ingesteld: RTG start volledig in regelgestuurde werkmodus. Vrije modelverrijking staat uit; kernprocessen, navigatie en lokale extractie blijven beschikbaar. Zet RTG_AI_UIT=1 als dit een bewuste productiekeuze is.');
}

module.exports = { keurAi };
