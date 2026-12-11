/* Het berichtencontract van de bus: identiteit behouden bij herpublicatie
   en afnemers in een schone verzoekcontext uitvoeren. Het transport bewaart niets hier. */
'use strict';
module.exports = ({ envelop, losVanVerzoek }) => {
/* Het bericht van een envelop voorzien.

   Draagt het bericht er al een MET id, dan blijft die staan: dan is de
   gebeurtenis al eerder gebeurd (een herpublicatie, of iets dat via Redis bij
   het publicerende proces terugkomt) en krijgt zij hier geen tweede identiteit.

   Draagt het bericht een envelop ZONDER id, dan is dat een opgave: de
   publicerende plek zegt wie de actor is en hoe gevoelig de inhoud is, en de
   rest -- id, tijd, keten -- vult de bus in. Zo staat de actor niet als los
   veld tussen de inhoud, waar hij met een payloadsleutel zou kunnen botsen. */
function stempel(kanaal, bericht) {
  if (!bericht || typeof bericht !== 'object' || Array.isArray(bericht)) return bericht;
  const opgave = (bericht.envelop && typeof bericht.envelop === 'object') ? bericht.envelop : {};
  if (opgave.id) return bericht;
  let env = null;
  try {
    env = envelop.alsStart(envelop.maak({ kanaal, actor: opgave.actor, classificatie: opgave.classificatie }));
  } catch (e) {
    /* Een actor die geen codenaam is, is een fout in de publicerende plek. Het
       bericht mag daar niet op stranden, maar hij verdwijnt ook niet stil. */
    console.warn('[bus] envelop geweigerd op kanaal ' + kanaal + ':', e.message);
    try { env = envelop.alsStart(envelop.maak({ kanaal, classificatie: opgave.classificatie })); }
    catch (e2) { env = null; }
  }
  return env ? Object.assign({}, bericht, { envelop: env }) : bericht;
}

/* De abonnee: in de nulcontext, binnen de envelop van zijn bericht (I12). */
const inKeten = (fn) => (bericht) => losVanVerzoek(() => envelop.inKeten(bericht && bericht.envelop, () => fn(bericht)));
  return { stempel, inKeten };
};
