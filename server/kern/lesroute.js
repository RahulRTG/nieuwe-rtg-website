/* RTG School: de lesroute -- lesmateriaal in een volgorde.

   Een module is een kort hoofdstuk met stukken erin: uitleg, een link, een
   leerdoel uit de leerlijn, een opdracht, een toets of een praktijkcasus. Deze regels zeggen
   wanneer een module voor een leerling OPEN is en wanneer een stuk AF is.

   WAT AL ERGENS BLIJKT, WORDT NIET NOG EENS GEVRAAGD. Een opdracht is af als
   hij is ingeleverd, een toets als hij is gemaakt. Alleen lezen en kijken vinkt
   een leerling zelf af -- en er wordt niet gemeten hoe lang hij dat deed. */
const { inzendingVan } = require('./opdracht');
const { isKlaar } = require('./toetsvoorwaarden');

const SOORTEN = ['uitleg', 'link', 'doel', 'opdracht', 'toets', 'tekst', 'casus'];
const ZELF_AF = ['uitleg', 'link', 'doel'];
const MAX_STUKKEN = 20;

/* Alleen https, en geen inloggegevens in het adres. */
function leesLink(u) {
  let url;
  try { url = new URL(String(u || '').trim()); } catch (e) { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 500) return null;
  return url.href;
}

/* MAG DIT NOG GEBRUIKT WORDEN? Materiaal van buiten hoort van iemand. De docent
   legt vast op welke grond het gebruikt wordt; dat is zijn verklaring en geen
   juridische toets door RTG. Loopt het recht af of wordt het ingetrokken, dan
   gaat het stuk dicht. Geeft de reden, of null als het open mag. */
const GRONDEN = ['open-licentie', 'licentie', 'eigen-werk'];
function gebruikDicht(stuk, dag) {
  const g = stuk.gebruik;
  if (!g) return null;
  if (g.ingetrokken) return 'Het recht om dit te gebruiken is ingetrokken.';
  if (g.tot && dag && g.tot < dag) return 'Het recht om dit te gebruiken liep tot ' + g.tot + '.';
  return null;
}

function stukAf(k, m, stuk, sleutel, nuIso) {
  // wat niemand meer mag openen, houdt de volgende les niet tegen
  if (gebruikDicht(stuk, String(nuIso || '').slice(0, 10))) return true;
  if (stuk.soort === 'tekst') return true; // uit LibraryOS: wij houden niet bij wie las
  if (stuk.soort === 'opdracht') {
    const o = (k.opdrachten || []).find(x => x.id === stuk.ref);
    const w = o && inzendingVan(o, sleutel);
    return !!w && w.stand !== 'terug';
  }
  if (stuk.soort === 'toets') {
    const t = (k.toetsen || []).find(x => x.id === stuk.ref);
    return !!t && isKlaar((t.werk || {})[sleutel], nuIso);
  }
  const mijn = m.gedaan && Object.hasOwn(m.gedaan, sleutel) ? m.gedaan[sleutel] : [];
  return mijn.includes(stuk.id);
}
const moduleAf = (k, m, sleutel, nuIso) => m.stukken.every(s => stukAf(k, m, s, sleutel, nuIso));

/* Open, of niet met de reden erbij. Een concept bestaat voor een leerling niet. */
function toegang(k, m, sleutel, vandaag, nuIso) {
  if (m.vanaf && m.vanaf > vandaag) return { open: false, waarom: 'Deze les gaat open op ' + m.vanaf + '.' };
  const eerst = m.na ? (k.modules || []).find(x => x.id === m.na) : null;
  // hangt hij achter iets wat de leerling niet kan zien, dan zou hij voorgoed dicht zijn
  if (eerst && eerst.zichtbaar && !moduleAf(k, eerst, sleutel, nuIso))
    return { open: false, waarom: 'Rond eerst "' + eerst.titel + '" af.' };
  return { open: true };
}

/* Zou deze volgorde in een kringetje lopen? Dan komt er niemand meer in. */
function kring(modules, id, na) {
  const gezien = new Set([id]);
  for (let x = na; x;) {
    if (gezien.has(x)) return true;
    gezien.add(x);
    const m = modules.find(y => y.id === x);
    x = m ? m.na : null;
  }
  return false;
}

module.exports = { SOORTEN, ZELF_AF, MAX_STUKKEN, GRONDEN, leesLink, gebruikDicht, stukAf, moduleAf, toegang, kring };
