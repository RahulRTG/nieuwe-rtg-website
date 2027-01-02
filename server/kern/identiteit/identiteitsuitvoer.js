/* Aanvulling op gegevensuitvoer: uitsluitend de eigen inzageprojecties van
   bestaande identiteitsbronnen. Geen tweede register of ruwe collectiedump.
   Een uitgevallen bron is zichtbaar en mag nooit een leeg dossier suggereren. */
'use strict';
const { bindContext, geweigerd } = require('../consent');
module.exports = ({ kern }) => async function identiteitsuitvoer(key, context) {
  const bevoegd = bindContext(context);
  if (!await bevoegd.actueel()) return geweigerd();
  const bronnen = {};
  async function lees(id, eigenaar, methode, bereik) {
    if (!await bevoegd.actueel()) return;
    if (!eigenaar || typeof eigenaar[methode] !== 'function') {
      bronnen[id] = { beschikbaar: false, reden: 'Bron niet aangesloten.', bereik };
      return;
    }
    try {
      const gegevens = await eigenaar[methode](key);
      if (!await bevoegd.actueel()) return;
      if (gegevens == null || gegevens.error || gegevens.status >= 400) throw new Error('bron niet beschikbaar');
      bronnen[id] = { beschikbaar: true, bereik, gegevens: structuredClone(gegevens) };
    } catch (_) {
      bronnen[id] = { beschikbaar: false, reden: 'Bron kon niet worden uitgelezen. Vraag deze gegevens opnieuw op.', bereik };
    }
  }
  await lees('socialeNaamdeling', kern.naamlaag?.delen, 'uitvoer', 'Eigen deeltoestemmingen; geen ontsleutelde sociale namen.');
  await lees('eigenNamen', kern.naamlaag, 'kaartVoor', 'Alle eigen contactetiketten; geen namen uit andermans account. Dit is geen E2E-opslag.');
  await lees('naamdelingWerk', kern.metierBewijs, 'mijnToestemmingen', 'Bewaarde naamtoestemmingen en maximaal 50 recente inzages bij Métier.');
  await lees('rtgid', kern.rtgid, 'inzage', 'Actieve iD-sessies en machtigingen, plus het bij de bron bewaarde inzagelog.');
  await lees('toestellen', kern.toestellen, 'lijst', 'Actieve toestellen; geen private sleutels of ingetrokken toestelhistorie.');
  await lees('postToestemming', kern.commercieel, 'standVan', 'Huidige toestemming per postsoort en kanaal.');
  await lees('postGeschiedenis', kern.commercieel, 'geschiedenisVan', 'De maximaal 200 bij de bron bewaarde wijzigingen.');
  if (!await bevoegd.actueel()) return geweigerd();
  return { volledig: false, bronnen,
    ontbrekendeBronnen: Object.keys(bronnen).filter(id => !bronnen[id].beschikbaar),
    toelichting: 'Dit onderdeel bundelt bestaande inzageprojecties. Hun bewaartermijnen en grenzen blijven gelden; overige gegevens staan bij nietInDezeUitvoer.' };
};
