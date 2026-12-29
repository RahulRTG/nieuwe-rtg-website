/* Het gedeelde woordenboek voor levenscontext, los van feedlens en gesprekstype.
   Deze selectie verleent geen rechten. Bronnen blijven eerst hun eigen poort
   toepassen. Eigen kringen vragen een geregistreerde broneigenaar en worden
   hier niet alvast als onbeperkt tekstveld toegelaten. */
'use strict';

const CONTEXTEN = Object.freeze([
  ['alles', 'Alles'], ['prive', 'Privé'], ['werk', 'Werk'],
  ['beste-vrienden', 'Beste vrienden'], ['familie', 'Familie'], ['dating', 'Dating']
].map(([id, naam]) => Object.freeze({ id, naam, alleenSelectie: id === 'alles' })));

function selectie(waarde) {
  if (waarde == null) return 'alles';
  if (typeof waarde !== 'string' || !CONTEXTEN.some(c => c.id === waarde))
    throw new Error('Deze levenscontext is niet beschikbaar.');
  return waarde;
}

function past(c, gekozen) {
  const id = selectie(gekozen);
  return !!c && (id === 'alles' ? c.id !== 'dating' : c.id === id);
}

function eisSelectie(context, gekozen) {
  // Een deeplink zonder lens opent rechtstreeks via de bronautorisatie.
  if (!context || (gekozen != null && !past(context, gekozen)))
    throw new Error('Dit gesprek hoort niet bij de gekozen levenscontext.');
}

module.exports = { CONTEXTEN, selectie, past, eisSelectie };
