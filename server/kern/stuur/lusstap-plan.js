/* DE PLANSTAP -- wegen wat er staat te gebeuren, zonder iets te doen.

   APART BESTAND OM DEZELFDE REDEN ALS ./lusstap-herkomst.js: een keten WEGEN en
   er de gevolgen naast leggen is iets anders dan een gereedschap UITVOEREN, en
   ./lusstap.js ging door de omvangband toen de tweede as erbij kwam. Dat is geen
   byteshuffelen -- deze tak raakt drie lagen aan (plan, gevolg, gevolgcontract)
   en de rest van lusstap.js raakt er geen van.

   WAT ER NIET GEBEURT: uitvoeren. Wat hieruit komt is een oordeel dat het model
   aan de gebruiker kan voorlezen voordat er een voorstel ontstaat. */
'use strict';

const { compileer } = require('./plan');
const { voorspelMet } = require('./gevolgcontract/voorspelling');
const { bouw: bouwPlanTwin } = require('./plantweeling');

module.exports = function planStap(t, { wereld, acties, spoor, paden }) {
  /* HET PLAN EN DE VOORSPELLING REIZEN SAMEN TERUG MAAR ZIJN TWEE DINGEN:
     ./plan.js weegt de bevoegdheid, ./gevolg.js zegt uit een eerdere meting wat
     de stappen aanraakten. Het plan bezit de voorspelling niet (EXECUTIE.md
     blok 3: PLAN bezit niets).

     Sinds 13 september staat er een TWEEDE AS naast die meting: de
     verklaring van een mens uit ./gevolgcontract.js, samengesteld door
     ./gevolgcontract/voorspelling.js. Ze worden nooit opgeteld -- de meting
     zegt welke collecties bewogen, de verklaring ook wat er BUITEN de opslag
     gebeurt en wat er bij een mislukking achterblijft. De samenstelling hoort
     hier en niet in een van de twee: gevolgcontract laadt gevolg, dus
     omgekeerd zou een kring zijn. */
  // Dezelfde actuele opdrachtgrens als kaart en doe; nooit uit modelinvoer.
  const toegestaan = typeof paden === 'function' ? paden() : [];
  const gewogen = compileer(t.input || {}, wereld, { toegestanePaden: toegestaan });
  /* DE COMPILER DIE NEE ZEGT, HEEFT GEDRAAID. Hier stond `uitvoerbaar ?
     PASS : NOT_RUN`, en dat is in strijd met de betekenis die ./spoor.js
     zelf aan NOT_RUN geeft: "hij was aan de beurt en deed terecht niets".
     Een plan dat wordt AFGEWEZEN is geen niets-doen maar het werk zelf --
     de compiler heeft gewogen en een reden geproduceerd. De stand gaat over
     de FASE, de uitkomst staat in het detail.

     Dat verschil is precies wat een gouden plak moet kunnen tonen: "parijs
     vrijdag" hoort te eindigen op een compiler die PASS is en een
     capability die er niet IS -- niet op een fase die eruitziet alsof hij
     is overgeslagen. */
  spoor && spoor.mark('PLAN_COMPILED', 'PASS',
    { uitvoerbaar: !!gewogen.uitvoerbaar, bezwaren: (gewogen.bezwaren || []).length,
      /* De eerste reden staat erbij: een telling van bezwaren zegt niet
         WAAROM er niets kan, en dat is nu juist het antwoord. */
      eersteBezwaar: (gewogen.bezwaren || [])[0] ? (gewogen.bezwaren[0].reden || '').slice(0, 120) : undefined });
  const gevolg = voorspelMet(gewogen);
  const tweeling = bouwPlanTwin(gewogen, { gevolg });
  /* WAT HIER STAAT, IS WAT ./gevolg.js WERKELIJK TERUGGEEFT. Hier stond
     `{ graad: gevolg.graad }`, en voorspel() heeft geen `graad` -- die woont
     per STAP, niet over het plan. Het merk droeg dus sinds de bouw een leeg
     veld: het detail viel weg in de JSON en de fase leek keurig gemeten.
     Gevonden door MENSELIJKE_UITVOERING.json, dat het detail per zin naast
     de stand legde en overal niets vond. Een veld dat nooit een waarde heeft
     gehad, is erger dan een ontbrekend veld -- het leest als bewijs.

     `onbekend` staat er apart bij en wordt nergens bij `gemeten` opgeteld:
     "van deze stap is niet gemeten wat hij aanraakt" is iets anders dan
     "deze stap raakt niets aan" (./gevolg.js zegt dat zelf ook). */
  const gt = (gevolg && gevolg.telling) || {};
  spoor && spoor.mark('CONSEQUENCE_EVALUATED', 'PASS',
    { stappen: (gevolg && gevolg.stappen || []).length,
      collecties: (gevolg && gevolg.geraakteCollecties || []).length,
      gemeten: gt.gemeten, geenEffect: gt['geen-effect-gemeten'], onbekend: gt.onbekend,
      /* De tweede as gaat MEE in het merk, want anders is in het spoor niet
         terug te zien of een onbekende meting wel verklaard was. `zouAfwijzen`
         is de schaduwregel die vandaag niets weigert. */
      verklaardVolledig: (gevolg && gevolg.verklaring || {}).volledig,
      zouAfwijzen: (gevolg && gevolg.verklaring || {}).zouAfwijzen });
  spoor && spoor.mark('PLAN_TWIN_EVALUATED', 'PASS', {
    scenarios: tweeling.scenarios.length,
    benaderend: tweeling.telling.benaderend,
    nietBeschikbaar: tweeling.telling['niet-beschikbaar'],
    verandertWerkelijkheid: tweeling.verandertWerkelijkheid
  });
  const uit = Object.assign({}, gewogen, { gevolg, tweeling });
  /* Het gewogen plan reist mee, zodat de Edge het kan tonen (./taakbeeld.js).
     Het is een OORDEEL en geen uitvoering: taakbeeld telt `pad: 'plan'` nooit
     als gedaan. */
  acties.push({ pad: 'plan', status: uit.uitvoerbaar ? 200 : 409, gevraagd: true, plan: uit });
  return uit;
};

/* Alleen het modeltransport deelt herhaalde contracttekst. Het volledige plan
   blijft bij de actie en bij staving. Geen afkappen, nieuwe waarheid of gezag:
   gedeeld geldt voor ELKE rij; gevolgVan verwijst naar de bestaande stap.
   Afwijkende waarden blijven letterlijk staan. Ook deze vorm moet binnen de
   gewone toolantwoordlimiet passen. */
module.exports.modelWeergave = function modelWeergave(plan) {
  if (JSON.stringify(plan).length <= 6000 || !plan.tweeling) return plan;
  function deelWaarborgtekst(rijen) {
    if (!Array.isArray(rijen) || rijen.length < 2) return rijen;
    const gedeeld = {};
    for (const sleutel of ['getoetst', 'reden']) {
      if (Object.hasOwn(rijen[0], sleutel) && rijen.every(r => r[sleutel] === rijen[0][sleutel]))
        gedeeld[sleutel] = rijen[0][sleutel];
    }
    if (!Object.keys(gedeeld).length) return rijen;
    return { gedeeld, rijen: rijen.map(r => Object.fromEntries(
      Object.entries(r).filter(([sleutel]) => !Object.hasOwn(gedeeld, sleutel)))) };
  }
  return { ...plan,
    modelweergave: 'gedeeld geldt voor elke rij; gevolgVan verwijst naar gevolg.stappen[index vanaf 0], zonder id en capability.',
    tweeling: { ...plan.tweeling, scenarios: plan.tweeling.scenarios.map(s => {
      const uit = { ...s, waarborg: { ...s.waarborg,
        precondities: deelWaarborgtekst(s.waarborg.precondities), invarianten: deelWaarborgtekst(s.waarborg.invarianten) } };
      const i = plan.gevolg.stappen.findIndex(g => g.id === s.id && g.capability === s.capability);
      if (i >= 0) {
        const { id, capability, ...gevolg } = plan.gevolg.stappen[i];
        // Vergelijk per sleutel; de projecties kunnen een andere veldvolgorde hebben.
        if (Object.keys(gevolg).length === Object.keys(s.gevolg).length &&
            Object.keys(gevolg).every(k => JSON.stringify(gevolg[k]) === JSON.stringify(s.gevolg[k]))) {
          delete uit.gevolg;
          uit.gevolgVan = i;
        }
      }
      return uit;
    }) }
  };
};
