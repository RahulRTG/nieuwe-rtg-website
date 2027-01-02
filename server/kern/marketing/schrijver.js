/* ============================================================================
   DE SCHRIJVER: een lokaal taalmodel achter de schrijvende agents
   (MARKETING.md par. 4, "Een lokaal model").

   Post Writer, Email Writer en Page Updater bouwen eerst hun vaste opzet
   (./agents.js). Is er een EIGEN modelserver, dan mag die de opzet herschrijven
   in de stem uit het merkdossier. Meer niet: het model krijgt alleen het
   dossier en wat de manager intikte, en het resultaat gaat als VOORSTEL naar
   de balie, waar een mens goedkeurt.

   ALLEEN LOKAAL. Een merkdossier en een conceptboodschap zijn bedrijfsgegevens
   van een zaak; die gaan niet naar een externe aanbieder (`alleenLokaal` in
   server/ai.js). Geen eigen modelserver, of RTG_AI_UIT=1: dan blijft de opzet
   staan en zegt het antwoord waarom.

   WAT HET MODEL NIET MAG, EN WAT WE NAKIJKEN. Een model kan iets verzinnen. We
   kijken vier dingen na voordat zijn tekst de opzet vervangt, en valt er een
   om, dan blijft de opzet staan met de reden erbij:
   1. de vorm (een mail begint met "Onderwerp:", een pagina met "# ");
   2. de huisregels en de niet-woorden van de zaak (./vorm.js toets), die de
      opzet zelf niet raakte;
   3. GEEN NIEUWE GETALLEN: elk getal in de tekst moet in de invoer van de
      manager staan. Zo kan het model geen prijs, datum, korting of percentage
      bedenken. Namen en feiten zonder cijfers vangt dit niet; daarvoor is de
      balie, en dat staat in de uitleg;
   4. de lengte die de uitgang aanneemt (`max`, ./uitgangregels.js). Een tekst die
      de balie toch zou weigeren, vervangt geen opzet die wel past. */
'use strict';
const { bevoegdheidswacht } = require('../../ai-context');

const WACHT_MS = 20000;
const MAX = 3000;
const VORM = { mail: /^Onderwerp: \S/, pagina: /^# \S/ };
const SOORT = { post: 'een korte post voor De Salon', mail: 'een e-mail', pagina: 'een stuk tekst voor de eigen website',
  /* De afdelingen (./proza.js, besluit van 20 december): klantberichten, op codenaam. */
  herinnering: 'een vriendelijke betalingsherinnering aan een klant', antwoord: 'een antwoord aan een gast of klant op zijn bericht',
  opvolging: 'een opvolgbericht aan een klant over een offerte', kickoff: 'een bericht aan een klant bij de start van een klus',
  update: 'een korte stand van een lopende klus of project aan een klant', opener: 'een eerste reactie aan iemand die de zaak zelf iets vroeg',
  reactie: 'een kort antwoord van de zaak op een reactie onder haar Salon-post' };

function stemOpdracht(agent, d, max) {
  const v = (d && d.voice) || {};
  const regels = [
    'Je herschrijft ' + SOORT[agent] + ' van een zaak op RTG, in het Nederlands.',
    v.aanspreekvorm === 'je' ? 'Spreek de lezer aan met je en jij.' : 'Spreek de lezer aan met u.',
    'Gebruik alleen wat in de invoer staat. Verzin geen feiten, namen, prijzen, data, kortingen of percentages.',
    'Geen kunstmatige urgentie of schaarste. Beloof geen boeking en geen toegang tot een RTG-pas. Noem geen merk als partner.',
    SOORT[agent] && !VORM[agent] && agent !== 'post' ? 'Laat elk getal uit de opzet staan: bedragen, nummers en datums. Gebruik de namen zoals ze in de opzet staan.' : '',
    agent === 'mail' ? 'Begin met "Onderwerp: " en de onderwerpregel.' : agent === 'pagina' ? 'Begin met "# " en een kop.' : 'Schrijf platte tekst, zonder kopjes.',
    max ? 'Hooguit ' + max + ' tekens, spaties meegeteld.' : '',
    'Geef alleen de tekst, zonder uitleg ervoor of erna.'
  ];
  if (v.welWoorden && v.welWoorden.length) regels.push('Woorden die bij de zaak passen: ' + v.welWoorden.join(', ') + '.');
  if (v.nietWoorden && v.nietWoorden.length) regels.push('Gebruik nooit: ' + v.nietWoorden.join(', ') + '.');
  if (d && d.regels && d.regels.length) regels.push('Eigen regels van de zaak: ' + d.regels.join(' '));
  if (d && d.publiek) regels.push('Voor wie de zaak er is: ' + d.publiek);
  if (v.voorbeelden && v.voorbeelden.length) regels.push('Zo klinkt de zaak:\n' + v.voorbeelden.map((x) => '- ' + x).join('\n'));
  return regels.filter(Boolean).join('\n');
}

const cijferGroepen = (t) => String(t).match(/\d+/g) || [];

module.exports = ({ model, toets, aiVrij, wacht }) => {
  const wachtMs = Number(wacht) > 0 ? Number(wacht) : WACHT_MS;
  const blijf = (opzet, reden) => ({ concept: opzet, werkwijze: 'opzet', reden });

  /* `klant`: alleen het ene bericht waarop geantwoord wordt, nergens bewaard
     (besluit van 20 december). `behoud`: elk getal uit de opzet moet blijven.
     `post`: bij een Salon-reactie de eigen post van de zaak waaronder werd
     gereageerd (besluit van 21 december); openbare tekst van de zaak zelf. */
  async function herschrijfOpzet({ agent, soort, dossier, delen, opzet, klant, post, behoud, max }) {
    const bevoegd = bevoegdheidswacht();
    await bevoegd.actueel();
    if (aiVrij && aiVrij()) return blijf(opzet, 'De AI-vrije stand staat aan.');
    if (!model || !model.messages || typeof model.messages.create !== 'function') return blijf(opzet, 'Er is geen lokaal model ingesteld.');
    const invoer = delen ? [delen.onderwerp, delen.kern, delen.oproep || ''].join('\n') : opzet;
    const vraag = (delen ? 'Invoer van de zaak:\n' + invoer + '\n\n' : '') +
      (post ? 'De post van de zaak waaronder gereageerd werd:\n' + post + '\n\n' : '') +
      (klant ? 'Het bericht van de klant:\n' + klant + '\n\n' : '');
    let tekst = '';
    let klok = null;
    try {
      const r = await Promise.race([
        model.messages.create({ alleenLokaal: true, model: 'claude-sonnet-5', max_tokens: 700, system: stemOpdracht(agent, dossier, max),
          messages: [{ role: 'user', content: vraag + 'De opzet om te herschrijven:\n' + opzet }] }),
        new Promise((_, nee) => { klok = setTimeout(() => nee(new Error('te laat')), wachtMs); })
      ]);
      await bevoegd.actueel();
      tekst = ((r && r.content) || []).filter((c) => c && c.type === 'text').map((c) => c.text).join('').trim();
    } catch (e) {
      // Een gewone modelfout mag terugvallen; ingetrokken bevoegdheid nooit.
      await bevoegd.actueel();
      if (e && e.code === 'AI_BEVOEGDHEID_INGETROKKEN') throw e;
      return blijf(opzet, (e && e.code === 'ALLEEN_LOKAAL') ? 'Er is geen eigen modelserver; een externe dienst krijgt dit niet.' : 'Het lokale model antwoordde niet.');
    } finally { clearTimeout(klok); }
    if (!tekst) return blijf(opzet, 'Het lokale model gaf geen tekst.');
    if (tekst.length > (max || MAX)) return blijf(opzet, 'De tekst van het model was te lang: ' + tekst.length + ' tekens, en hier passen er ' + (max || MAX) + '.');
    if (VORM[agent] && !VORM[agent].test(tekst)) return blijf(opzet, 'De tekst van het model had niet de vorm van een ' + agent + '.');
    const eerst = new Set(toets(opzet, dossier, soort).map((t) => t.id));
    const nieuw = toets(tekst, dossier, soort).filter((t) => !eerst.has(t.id));
    if (nieuw.length) return blijf(opzet, 'De tekst van het model raakte een regel: ' + nieuw.map((t) => t.regel).join(' '));
    const bekend = new Set(cijferGroepen(invoer + '\n' + (klant || '') + '\n' + (post || '')));
    const verzonnen = cijferGroepen(tekst).filter((g) => !bekend.has(g));
    if (verzonnen.length) return blijf(opzet, 'De tekst van het model noemde getallen die u niet gaf: ' + [...new Set(verzonnen)].join(', ') + '.');
    const weg = behoud ? [...new Set(cijferGroepen(opzet))].filter((g) => !cijferGroepen(tekst).includes(g)) : [];
    if (weg.length) return blijf(opzet, 'De tekst van het model liet getallen uit de opzet weg: ' + weg.join(', ') + '.');
    return { concept: tekst, werkwijze: 'lokaal model' };
  }

  return { herschrijf: herschrijfOpzet, stemOpdracht };
};
