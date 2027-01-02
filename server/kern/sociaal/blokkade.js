/* EEN BLOKKADE GELDT OVERAL WAAR TWEE LEDEN ELKAAR TEGENKOMEN.

   Blokkeren stond in de vriendenlaag (../sociaal.js) en werkte daar: geen
   verzoek, geen bericht, geen potje. Maar De Salon, Pulse, Clips, het zakelijke
   prikbord en het Genootschap lazen de lijst nooit. Wie iemand blokkeerde, zag
   zijn berichten daar gewoon terug, en -- erger -- de geblokkeerde bleef de
   posts van de blokkeerder zien, kon erop reageren en hem volgen. Voor iemand
   die een ander blokkeert omdat hij wordt lastiggevallen, is dat geen blokkade.

   Dit is de ene lezer voor al die plekken. De regel zelf is die van
   ./toelating.js (beide richtingen: wie blokkeert en wie geblokkeerd is zien
   elkaar geen van beiden), dus er is geen tweede definitie van "geblokkeerd".
   Hij leest de lijst bij elke vraag opnieuw: een blokkade werkt meteen, en
   opheffen ook.

   Wat een blokkade NIET doet: iemand uit een groep zetten of zijn berichten
   wissen. De ander merkt er niets van, behalve dat hij jou niet meer ziet. */
'use strict';
const { geblokkeerd } = require('./toelating');

module.exports = function blokkade({ db, keyVanCodenaam }) {
  let opslag = null; // pas bij de eerste vraag; zonder db valt die vraag hard om, nooit stil op "niet geblokkeerd"
  const lijst = () => ((opslag = opslag || require('./opslag')({ db })).aanwezig(['blocks']).length ? opslag.lijst('blocks') : []); // lezen legt niets aan
  /* Staat er tussen deze twee een blokkade, in welke richting ook? */
  const tussen = (a, b) => !!a && !!b && a !== b && geblokkeerd(lijst(), a, b);
  /* Heeft `wie` dit gedaan? Alleen voor geld: wie zelf blokkeert, verdient daar niets mee. */
  const door = (wie, ander) => !!wie && !!ander && lijst().some(x => x.door === wie && x.doel === ander);
  /* Dezelfde vraag voor wie alleen codenamen kent, zoals RTG Pay. Zonder een enkele blokkade wordt er niets opgezocht. */
  const sleutel = async naam => { try { return ((await keyVanCodenaam(naam)) || {}).key; } catch (e) { return null; } };
  const tussenNamen = async (a, b) => lijst().length > 0 && tussen(await sleutel(a), await sleutel(b));
  /* Geld mag nog komen, een tekstje niet: zo blijft een schuld te betalen zonder dat er een bericht meegaat. */
  const geldTekst = async (van, aan, tekst) => (tekst && await tussenNamen(van, aan) ? null : tekst);
  return { tussen, door, tussenNamen, geldTekst };
};
