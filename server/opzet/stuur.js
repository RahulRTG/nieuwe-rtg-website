'use strict';
module.exports=(kern,hulp)=>{
const {log,anthropic,app,crypto}=hulp;
/* Het AI-stuur (kern/stuur.js): Rahul voert acties uit op elk toegestaan
   API-pad, als interne aanroep met de eigen inlog van de gebruiker. Een
   codepad, dezelfde rechten en dezelfde schakelkast als de app-knoppen. */
/* `isolatie` gaat LUI mee: de isolatielaag hangt zichzelf op kern.isolatie op
   vanuit routes/isolatie.js, en die wordt na deze regel gemount. Hem hier als
   waarde meegeven zou hem voorgoed op `undefined` vastzetten -- en dan versmalt
   het stuur nooit, zonder dat iets dat zegt. */
/* Bevestigen en intrekken delen hun bestaande voorstelscope. De duurzame
   uitvoeringsbevestiging blijft bij dezelfde eigenaar; andere domeinen krijgen
   hierdoor geen ruimere stuurinterface. */
const { stuurBevestig, stuurIntrek, ...uitvoering } = require('../kern/stuur').maakStuur({ log, anthropic, app, crypto,
  isolatie: () => kern.isolatie });
Object.assign(kern, uitvoering);
kern.stuurBevestiging = { bevestig: stuurBevestig, intrek: stuurIntrek,
  eap: require('../kern/stuur/eap/runtime')({ kern, bewerkCollectie: hulp.bewerkCollectie }) };
/* De opzoekers achter de verwijzingsketen (kern/stuur/menscontext-opzoek.js,
   EDGE.md par. 14.4): elk domein meldt zijn EIGEN soort; de rest blijft ONOPGELOST. */
kern.contextDomeinen = require('../kern/stuur/menscontext-opzoek').maakContextDomeinen();
if (kern.agenda && kern.agenda.contextDomein) kern.contextDomeinen.meld(kern.agenda.contextDomein);
if (kern.reisbureau && kern.reisbureau.contextDomein) kern.contextDomeinen.meld(kern.reisbureau.contextDomein);
if (kern.fluister && kern.fluister.conceptDomein) kern.contextDomeinen.meld(kern.fluister.conceptDomein);
if (kern.rechterhandDossier) kern.contextDomeinen.meld(kern.rechterhandDossier.reisboekContext);
};
