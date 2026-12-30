/* WAT EEN LID NIET MAG BESTELLEN, OP EEN PLEK.

   De alcoholgrens en de allergiecontrole stonden in ./bestellen.js, en daar
   alleen. De bezorgdienst (routes/member/kopen/bezorg.js) heeft een eigen
   assortiment en een eigen route, en deed geen van beide: een lid van vijftien
   bestelde er een fles wijn aan huis, en iemand met een notenallergie kreeg
   geen waarschuwing. Twee ingangen naar dezelfde keuken horen dezelfde regels
   te hebben; daarom staan ze nu hier en roepen beide routes dit aan.

   De teksten zijn letterlijk die van ./bestellen.js: er is niets aan de regel
   veranderd, alleen aan wie hem toepast. */
'use strict';
const { LANDEN } = require('../fiscaal/landen');

// de alcoholgrens volgt het land van de zaak
function alcoholGrensVan(zaak) {
  const land = LANDEN[(zaak.settings && zaak.settings.land) || 'NL'] || LANDEN.NL;
  return { grens: land.alcoholLeeftijd || 18, land: land.naam };
}

/* Leeftijd uit het paspoort; zonder RTG-geverifieerd ID geldt de STANDAARD
   "onder de 18": een onbekende leeftijd telt als te jong, nooit als volwassen. */
function alcoholWeigering({ session, zaak, metAlcohol, idGeverifieerd, leeftijdVan, geborenVan }) {
  const lft = idGeverifieerd(session) ? leeftijdVan(geborenVan(session)) : null;
  if (!metAlcohol) return { lft, weigering: null };
  const a = alcoholGrensVan(zaak);
  if (lft == null) return { lft, weigering: { status: 403, error: 'Zonder geverifieerde leeftijd geldt de standaard "onder de 18": alcohol kan niet. Laat uw identiteit verifieren, of kies iets zonder alcohol.' } };
  if (lft < a.grens) return { lft, weigering: { status: 403, error: 'Alcohol is in ' + a.land + ' vanaf ' + a.grens + ' jaar; je leeftijd is via je paspoort geverifieerd. Kies iets zonder alcohol.' } };
  return { lft, weigering: null };
}

/* Botst een gekozen item met het allergieprofiel van het lid? `allergenenVan`
   geeft per item de allergenen die de ZAAK heeft opgegeven. */
function allergieWeigering({ zorg, items, allergenenVan, akkoord }) {
  if (!zorg || !(zorg.allergenen || []).length || akkoord) return null;
  const eigen = zorg.allergenen.map(a => String(a).toLowerCase());
  const botsers = [];
  for (const it of items) {
    const raak = (allergenenVan(it) || []).filter(a => eigen.includes(String(a).toLowerCase()));
    if (raak.length) botsers.push({ id: it.id, naam: it.name, allergenen: raak });
  }
  if (!botsers.length) return null;
  return {
    status: 409,
    error: 'Dit botst met je allergieprofiel: ' + botsers.map(b => b.naam + ' (' + b.allergenen.join(', ') + ')').join('; ') + '. Kies iets anders, of bevestig bewust dat je het toch wilt.',
    allergieBotsing: botsers
  };
}

/* BEVAT DIT BEZORGPRODUCT ALCOHOL? De zaak zegt het (`alcohol: true/false`).
   Een product van voor dat veld is NIET INGEDEELD; dan beslist een woordenlijst,
   en die kiest bij twijfel voor "ja". Dat is een vangnet en geen kennis: het
   scherm van de zaak vraagt om de indeling, en zodra die er is telt alleen zij. */
const ALCOHOLWOORD = /\b(bier|biertje|pils|ipa|wijn|wijnen|rose|rosé|champagne|prosecco|cava|cocktail|gin|whisky|whiskey|wodka|vodka|rum|tequila|likeur|jenever|sangria|aperol|spritz|port|sherry|cognac|alcohol)\b/i;
const ZONDER = /(0[.,]0\s*%|0\s*%|alcoholvrij|zonder alcohol|virgin|mocktail)/i;
function bezorgAlcohol(p) {
  if (!p) return false;
  if (typeof p.alcohol === 'boolean') return p.alcohol;
  const t = String(p.name || '') + ' ' + String(p.desc || '');
  return ALCOHOLWOORD.test(t) && !ZONDER.test(t);
}

/* Wat de zaak over een bezorgproduct zegt, en waar de bestelling op toetst: bevat het
   alcohol, en welke allergenen zitten erin. Wat zij niet noemt, blijft oningedeeld. */
function productKenmerken(body, schoon) {
  const extra = {};
  if (body.alcohol != null) extra.alcohol = !!body.alcohol;
  if (body.allergens != null) extra.allergens = (Array.isArray(body.allergens) ? body.allergens : String(body.allergens).split(','))
    .map(a => schoon(a, 20).toLowerCase()).filter(Boolean).slice(0, 12);
  return extra;
}

module.exports = { productKenmerken, alcoholGrensVan, alcoholWeigering, allergieWeigering, bezorgAlcohol };
