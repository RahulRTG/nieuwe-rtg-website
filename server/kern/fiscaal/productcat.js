'use strict';

/* HET PRODUCT, EN NIET DE BAR, BEPAALT HET TARIEF.

   Alles van de bar gold als drank op 21%, dus ook koffie, water en in een bar zelfs de
   frietjes. Voor Nederland is de scheidslijn alcohol ja of nee: voedingsmiddelen en dranken
   zonder alcohol zijn 9%, ook in de horeca (Belastingdienst, "Goederen met 9% btw").

   De zaak die een gerecht alcoholvrij noemt, wint. Anders beslist de groep op de kaart, en
   een alcoholwoord in naam of omschrijving gaat daar altijd voor: een Irish coffee onder
   "Koffie" blijft drank. Wat we niet herkennen blijft drank op het hoge tarief.

   Dit is ALLEEN de btw. De leeftijdspoort leest `m.alcohol` (../supplierdefaults.js) en
   blijft bij twijfel streng; die twee mogen elkaar niet versoepelen. */
const BTW_CATS = new Set(['eten', 'drank', 'fris']);
const ALCOHOLWOORD = /\b(wijn|wijnen|wine|cava|champagne|prosecco|bier|bieren|beer|pils|ipa|cider|sake|sherry|port|porto|vermout|vermouth|aperol|spritz|campari|negroni|cocktails?|gin|rum|ron|wodka|vodka|tequila|mezcal|whisky|whiskey|bourbon|cognac|brandy|likeur|liqueur|licor|baileys|amaretto|kahlua|sambuca|grappa|limoncello|jenever|irish|martini|mojito|sangria|carajillo|long island|hard|spiked|shots?|alcohol)\b/;
const FRISGROEP = /\b(koffie|coffee|cafe|espresso|thee|tea|fris|frisdrank|frisdranken|soft ?drinks?|sap|sappen|juices?|smoothies?|water|waters|limonades?|warme dranken|hot drinks|alcoholvrij|alcoholvrije dranken|mocktails?)\b/;
const ETENGROEP = /\b(hapjes?|snacks?|tapas|bites|gerechten|voorgerechten|hoofdgerechten|nagerechten|desserts?|bijgerechten|lunch|ontbijt|broodjes|pizza'?s?|pasta'?s?|salades?|bowls?|borrelplank|borrelplanken|burgers?|patisserie|gebak|keuken|food|starters|mains)\b/;
function productCat(m) {
  if (!m || m.station !== 'bar') return 'eten';
  const groep = String(m.cat || '').toLowerCase();
  if (ETENGROEP.test(groep)) return 'eten';
  if (m.alcohol === false) return 'fris';
  const vrij = FRISGROEP.test(groep) && !ALCOHOLWOORD.test(((m.name || '') + ' ' + (m.desc || '')).toLowerCase());
  return vrij ? 'fris' : 'drank';
}

/* Voor wat NIET op de kaart staat: een eigen artikel van de kassa of iets uit het
   bezorg-assortiment. De zaak kiest de soort zelf. Koos zij niet, dan is alleen een
   alcoholwoord genoeg om van de basis af te wijken: een glas wijn als sneltoets stond
   tot 2 januari 2027 op het etenstarief. */
const ZONDER = /(\b0([.,]0)?\s*%|alcoholvrij|zonder alcohol|virgin|mocktail)/;
function losseCat(soort, tekst, alcohol) {
  if (BTW_CATS.has(soort)) return soort;
  if (typeof alcohol === 'boolean') return alcohol ? 'drank' : null;
  const t = tekst.toLowerCase();
  return ALCOHOLWOORD.test(t) && !ZONDER.test(t) ? 'drank' : null;
}

/* Voor een bon die op naam verkoopt (de kassa): het veld voor de regel, of niets.
   Een weegartikel draagt zijn gewicht in de naam ("Tomaten 0,75 kg"). */
function productVeld(s, naam) {
  const z = s || {}, m = (z.menu || []).find(x => x.name === naam);
  if (m) return { btwCat: productCat(m) };
  const kaal = String(naam || '').replace(/ \d+(,\d+)? kg$/, '');
  const a = ((z.kassa && z.kassa.artikelen) || []).find(x => x.naam === naam || (x.perKg && x.naam === kaal));
  const p = a ? null : ((z.bezorg && z.bezorg.producten) || []).find(x => x.name === naam);
  const cat = a ? losseCat(a.soort, a.naam) : p ? losseCat(null, (p.name || '') + ' ' + (p.desc || ''), p.alcohol) : null;
  return cat ? { btwCat: cat } : {};
}

module.exports = { BTW_CATS, productCat, productVeld };
