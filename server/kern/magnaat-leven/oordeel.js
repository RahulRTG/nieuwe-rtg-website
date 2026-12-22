/* Magnaat World na 1.0: DE SPEELRONDE MET MENSEN. De balans van 1.0 is
   afgestemd op een automatische speler; of dag 97 op normaal goed VOELT, zegt
   alleen een mens. Op drie momenten vraagt het spel daarom hoe het speelt:
   als je je onderneming inschrijft, als je van je bedrijf kunt leven, en als
   een leven voorbij is. Te makkelijk, goed zo of te zwaar, met een regel tekst
   als je wilt, of overslaan.

   Drie grenzen, en ze staan in de vorm van wat er bewaard wordt:
     - ANONIEM. Een oordeel draagt het niveau, het moment, de speldag op
       tientallen, de datum en wat je vond. Geen sessiesleutel, geen codenaam,
       geen wereld: wat hier staat is niet terug te voeren op een speler, ook niet
       door het kantoor. Of iemand een moment al beantwoordde, weet alleen zijn
       eigen leven, en dat onthoudt niet op welke dag: die dag stond hier ook, en
       daarmee vond je bij elk oordeel de speler. Ook de plek in de lijst zegt
       niets. Spelen er maar een paar mensen, dan zeggen niveau en moment samen
       nog iets aan wie ook hun levens leest.
     - GEEN RANGLIJST EN GEEN CIJFER OP EEN MENS. Het kantoor ziet tellingen
       per niveau en moment, en de losse regels tekst. Er is geen gemiddelde
       per speler, want er is geen speler.
     - BEGRENSD. Hooguit MAX oordelen; de oudste valt eraf. Een regel tekst is
       hooguit TEKST tekens, zonder stuurtekens. */
'use strict';
const R = require('./regels');
const { meld } = require('./staat');
const { legErtussen, schud } = require('../../lib/losvolgorde');

const OORDEELSOORTEN = { 'te-makkelijk': 'Te makkelijk', goed: 'Goed zo', 'te-zwaar': 'Te zwaar' };
const OORDEELMOMENTEN = {
  voorbij: 'dit leven is voorbij',
  zelfstandig: 'je kunt van je eigen bedrijf leven',
  onderneming: 'je hebt je onderneming ingeschreven'
};
const MAX = 2000, TEKST = 280;

const tiental = (dag) => Math.floor((Number(dag) || 0) / 10) * 10;

/* Het eerste moment dat bereikt is en nog geen antwoord heeft, het zwaarste eerst. */
function oordeelOpen(st) {
  const gedaan = st.oordelen || {};
  const bereikt = { voorbij: !!st.voorbij, zelfstandig: !!st.zelfstandigMag, onderneming: !!st.onderneming };
  return Object.keys(OORDEELMOMENTEN).find(m => bereikt[m] && !gedaan[m]) || null;
}

function oordeelGeef(st, z, lijst, nu) {
  const moment = oordeelOpen(st);
  if (!moment) return { status: 400, error: 'Er staat nu geen vraag open over hoe het speelt.' };
  if (z.moment !== moment) return { status: 400, error: 'Die vraag staat niet (meer) open.' };
  if (z.oordeel !== 'overslaan' && !Object.prototype.hasOwnProperty.call(OORDEELSOORTEN, z.oordeel)) {
    return { status: 400, error: 'Kies te makkelijk, goed zo of te zwaar, of sla de vraag over.' };
  }
  /* Een antwoord sluit ook de eerdere momenten die nog openstonden: wie op het
     einde zegt hoe het speelde, krijgt daarna niet alsnog de vraag van de inschrijving. */
  st.oordelen = Object.assign({}, st.oordelen);
  for (let m = moment; m; m = oordeelOpen(st)) st.oordelen[m] = true;
  if (z.oordeel === 'overslaan') return { ok: true };
  const tekst = typeof z.toelichting === 'string'
    ? z.toelichting.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, TEKST) : '';
  legErtussen(lijst, { moment, moeilijkheid: st.moeilijkheid || 'normaal', dag: tiental(st.dag), oordeel: z.oordeel,
    tekst: tekst || null, op: new Date(nu).toISOString().slice(0, 10) });
  while (lijst.length > MAX) lijst.splice(lijst.indexOf(opDatum(lijst)[0]), 1);
  meld(st, 'Dank je. Je oordeel is anoniem bewaard: zonder je naam en zonder je codenaam.', 'goed');
  return { ok: true };
}

// De lijst staat op geen enkele volgorde; wat overblijft is de datum.
const opDatum = (lijst) => [...lijst].sort((a, b) => (a.op < b.op ? -1 : a.op > b.op ? 1 : 0));

/* Wat het kantoor ziet: tellingen per niveau en moment, en de laatste regels tekst. */
function oordeelOverzicht(lijst) {
  const leeg = () => Object.fromEntries(Object.keys(OORDEELSOORTEN).map(o => [o, 0]));
  const perNiveau = {};
  for (const n of Object.keys(R.MOEILIJKHEID)) perNiveau[n] = Object.fromEntries(Object.keys(OORDEELMOMENTEN).map(m => [m, leeg()]));
  for (const x of lijst) {
    const cel = perNiveau[x.moeilijkheid] && perNiveau[x.moeilijkheid][x.moment];
    if (cel && Object.prototype.hasOwnProperty.call(cel, x.oordeel)) cel[x.oordeel] += 1;
  }
  return {
    totaal: lijst.length, max: MAX, oordelen: OORDEELSOORTEN, momenten: OORDEELMOMENTEN, perNiveau,
    regels: opDatum(lijst.filter(x => x.tekst)).slice(-20).reverse()
      .map(x => ({ moeilijkheid: x.moeilijkheid, moment: x.moment, dag: x.dag, oordeel: x.oordeel, tekst: x.tekst, op: x.op })),
    grens: 'Anoniem: geen sessiesleutel, geen codenaam, geen wereld. Tellingen per niveau en moment, nooit per speler.',
    nietGemeten: ['wie een oordeel gaf (met opzet niet bewaard)', 'hoe vaak een vraag werd overgeslagen (overslaan wordt niet geteld)']
  };
}

/* Wat er van voor 22 december 2026 staat (../../opzet/stemgeheim-overgang.js). */
const OVERGANG = {
  magnaatOordelen: {
    nodig: (lijst) => Array.isArray(lijst) && lijst.some(x => x && x.dag !== tiental(x.dag)),
    zetOm: (lijst) => schud(lijst).forEach((x, i) => { lijst[i] = { ...x, dag: tiental(x.dag) }; })
  },
  magnaatLeven: {
    nodig: (levens) => Object.values(levens).some(metDag),
    zetOm: (levens) => { for (const st of Object.values(levens).filter(metDag)) for (const m of Object.keys(st.oordelen)) st.oordelen[m] = true; }
  }
};
function metDag(st) { return !!(st && st.oordelen) && Object.values(st.oordelen).some(v => v !== true); }

module.exports = { OVERGANG, oordeelOpen, oordeelGeef, oordeelOverzicht, OORDEELSOORTEN, OORDEELMOMENTEN, MAX, TEKST };
