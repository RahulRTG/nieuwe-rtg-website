/* EEN KLEINE SCHRIJVER DIE BIJ ELK VERZOEK KAN AFGAAN, zonder dat twee
   verzoeken over elkaar vallen.

   Waarom dit bestaat: de aanwezigheid (bij het eerste bezoek van de dag) en de
   pasgeschiedenis (bij elke registratie) schrijven in een GEDEELDE collectie
   vanuit gewone verzoeken. Hing die bijzaak aan de vastlegging van het verzoek,
   dan kon het lezen van een lijst op een botsing stuklopen.

   ER ZIJN TWEE WEGEN, en de vraag is waar de regel bij hoort:

   `schrijf(werk)`: een eigen transactie met een rijslot (bewerkCollectie), zoals
   de kostenmeter (kern/kosten/meter.js). Voor iets dat los staat van wat het
   verzoek opslaat, zoals "dit lid was er vandaag". Binnen een verzoek loopt hij
   NADAT dat vaststaat en erbuiten. Tot 29 december 2026 liep hij ervoor. Dan
   stond hij vast terwijl het verzoek nog kon botsen, en juist daarom kon de
   server zo'n verzoek niet zelf opnieuw proberen (../db/herkans.js).

   `schrijf.mee(werk)`: in de vastlegging van het verzoek zelf. Voor een regel
   die alleen waar is als het verzoek doorgaat, zoals een pasovergang: anders
   staat er een overgang van iemand wiens registratie niet doorging. De
   collectie is een kaart per codenaam, dus twee registraties tegelijk botsen er
   niet op. Buiten een verzoek is dit dezelfde weg als `schrijf`.

   Wat hij NIET doet: het verzoek laten vallen als de bijzaak faalt. Hij slikt de
   fout ook niet stil: elke mislukte schrijfactie telt (`stand()`), en `mislukt`
   zegt het de aanroeper, die het de volgende keer nog eens kan doen.

   De collectie is een KAART: bewerkCollectie begint een verse collectie als
   kaart, en een lijst kan daar niet van maken. */
'use strict';

const verzoekcontext = require('../db/verzoekcontext');

module.exports = ({ naam, eigen, save, bewerkCollectie }) => {
  let fouten = 0, laatsteFout = null;
  const alsKaart = (w) => {
    if (!w || typeof w !== 'object' || Array.isArray(w)) throw new Error(naam + ' hoort een kaart te zijn');
    return w;
  };
  const hier = (werk) => { werk(alsKaart(eigen.bak(naam))); save(); };

  function schrijf(werk, mislukt) {
    if (typeof bewerkCollectie !== 'function') return hier(werk);
    const mis = (e) => {
      fouten += 1; laatsteFout = String((e && e.message) || e).slice(0, 200);
      console.error('[' + naam + '] schrijven mislukt:', laatsteFout);
      if (mislukt) mislukt();
    };
    const doe = () => {
      try {
        const uit = bewerkCollectie(naam, w => { werk(alsKaart(w)); });
        if (uit && typeof uit.then === 'function') return Promise.resolve(uit).catch(mis);
      } catch (e) { mis(e); }
      return undefined;
    };
    const ctx = verzoekcontext.huidige();
    if (!(ctx && ctx.open && verzoekcontext.haakNaCommit(() => verzoekcontext.zonder(doe)))) doe();
    return undefined;
  }

  schrijf.mee = (werk) => {
    const ctx = verzoekcontext.huidige();
    return ctx && ctx.open ? hier(werk) : schrijf(werk);
  };
  schrijf.stand = () => ({ fouten, laatsteFout });
  return schrijf;
};
