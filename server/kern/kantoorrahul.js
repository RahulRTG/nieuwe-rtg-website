/* RAHUL OP HET KANTOOR -- hij wijst de weg en leest voor, en hij doet niets.

   Besluit C2 van de eigenaar (kern/stuur/beleid-lezen.js): het kantoor krijgt
   Rahul uitsluitend op TONEN. Tot 29 december 2026 kreeg een kantoorscherm
   helemaal geen antwoord: de Rahul-tab stuurde elke vraag naar de assistent van
   de ZAAK, waar een kantoorsessie niet hoort.

   Dit deel is het deterministische antwoord. Het werkt zonder model, en het komt
   uit twee bronnen: een vaste lijst van plekken waar kantoorwerk gebeurt, en
   tellingen die de route aanlevert. Een telling draagt nooit een codenaam: wie
   het is, staat op het scherm zelf, achter de eigen deur.

   Puur: geen opslag, geen sessie, geen aanroep. */
'use strict';
const { gidsVan } = require('./appgids');

const SCHERM = '/apps/kantoor-geld.html';
const TEKENEN = 'Een collega tekent bij RTG Kantoren, kamer RTG Rekening.';

/* Volgorde telt: het eerste onderwerp dat past, antwoordt. */
const PLEKKEN = Object.freeze([
  { id: 'factuur', past: /factuur|facturen|verkeerd (betaald|gefactureerd)|dubbel (betaald|afgeschreven)/i, href: SCHERM + '#factuur', label: 'Factuur terugbetalen',
    tekst: 'Een betaalde factuur betaalt u terug bij Geldherstel, onder "Factuur terugbetalen". Zoek het lid op codenaam, kies de factuur en geef de reden. U bevestigt met uw eigen passkey. Vanaf € 1.000 tekent ook een collega, en uw eigen factuur kunt u niet terugbetalen.' },
  { id: 'reis', past: /\breis|terugboek|teruggave|geannuleerde boeking/i, href: SCHERM + '#reis', label: 'Reis terugboeken',
    tekst: 'Een betaalde reis draait u terug bij Geldherstel, onder "Reis terugboeken". Daarmee gaat er nog geen geld weg: er komt een teruggave klaar te staan, die een medewerker met een passkey uitvoert bij RTG Kantoren, kamer Reisbureau.' },
  { id: 'servicekosten', past: /servicekosten|service.?fee|shared asset|asset.?fee|jaarlijkse kosten/i, href: SCHERM + '#servicekosten', label: 'Servicekosten innen',
    tekst: 'De jaarlijkse servicekosten van Shared Assets int u bij Geldherstel, onder "Servicekosten innen". Elk ticket betaalt hooguit een keer per jaar; wat mislukt, probeert u later opnieuw.' },
  { id: 'mislukking', past: /mislukt|clearing|noodstand|storing bij de bank/i, href: SCHERM + '#mislukking', label: 'Mislukte bankbetaling melden',
    tekst: 'Een bankbetaling die niet doorging, meldt u bij Geldherstel, onder "Mislukte bankbetaling". Na drie verschillende meldingen gaat RTG Rekening vanzelf in de noodstand en lopen betalingen via de kaart.' },
  { id: 'terugstorting', past: /terugstort|saldo.*(bankrekening|opnemen|uitbetalen)/i, href: SCHERM + '#terugstorting', label: 'Terugstorting aan leden',
    tekst: 'Of leden hun RTG Pay-saldo naar hun bank mogen terugstorten, staat bij Geldherstel, onder "Terugstorting aan leden". Alleen de boardroom verandert dat, met een passkey.' },
  { id: 'stad', past: /werkorder|lantaarn|gemaal|stad beheren|stadsobject|energiemaatregel|noodkaart|raadpleging|leegstand|wijkraad/i, href: '/apps/kantoor-stad.html', label: 'Stad beheren',
    tekst: 'Objecten, zaken, werkorders, onderhoud, energie, begroting en besluiten van de stad staan bij Stad beheren. Alles komt op uw naam. Raakt het iets veiligheidskritieks, dan bevestigt een andere collega het op hetzelfde scherm.' }
]);

const AANDACHT = /aandacht|openstaan|staat er open|wacht|vandaag|te doen|prioriteit|overzicht/i;
const HOEVEEL = /hoeveel|aantal/i;
const LET = 'Ik lees en breng u erheen. Geld verplaatsen, tekenen en besluiten doet u zelf.';
const meer = (n, een, veel) => n + ' ' + (n === 1 ? een : veel);

/* Waar het werk achter elke telling ligt. */
const BIJ = Object.freeze({
  teruggaven: { label: 'Reisteruggaven', href: '/apps/kantoren.html?kamer=reisbureau' },
  terugkopen: { label: 'Terugkopen', href: '/apps/backoffice.html#sharedAssets' },
  handtekeningen: { label: 'Handtekeningen', href: '/apps/kantoren.html?kamer=bank' }
});
/* Kamers die geen afdeling zijn, maar wel een deur hebben (apps/kantoren.html). */
const DEUREN = Object.freeze([['boardroom', 'Boardroom'], ['bank', 'RTG Rekening'], ['stad', 'RTG Stad'], ['balie', 'Ledenbalie'], ['paniekkamer', 'Paniekkamer'], ['integraties', 'Integratiekamer']]);
const BRENG = /^(rahul,? )?(open|ga|breng|toon|wijs|spring)\b|\bkamer\b/i;
const kaal = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, ' ').replace(/\b(de|het|rtg|kamer)\b/g, ' ').replace(/\s+/g, ' ').trim();
/* De langste kamernaam die woordelijk in de vraag staat; alleen als de vraag om een
   plek vraagt, want "hr" of "stad" is ook gewoon een woord. */
function kamerPlek(q, kamers) {
  if (!BRENG.test(q)) return null;
  const zin = ' ' + kaal(q) + ' ';
  const raak = DEUREN.map(([id, naam]) => ({ id, naam })).concat(kamers || [])
    .filter(k => k && k.id && kaal(k.naam) && zin.includes(' ' + kaal(k.naam) + ' '))
    .sort((a, b) => kaal(b.naam).length - kaal(a.naam).length)[0];
  return raak ? { label: raak.naam, href: '/apps/kantoren.html?kamer=' + encodeURIComponent(raak.id) } : null;
}

/* `tellingen`: { teruggaven, handtekeningen, terugkopen }; null betekent "niet te
   lezen", en dat zegt Rahul dan ook -- een nul zou een stand beweren. */
function aandachtTekst(t) {
  const rij = [
    ['teruggaven', (n) => meer(n, 'reisteruggave wacht', 'reisteruggaven wachten') + ' op een besluit (RTG Kantoren, kamer Reisbureau).'],
    ['terugkopen', (n) => meer(n, 'terugkoop van een Asset-ticket wacht', 'terugkopen van Asset-tickets wachten') + ' op een besluit (backoffice, Shared Assets).'],
    ['handtekeningen', (n) => meer(n, 'aanvraag wacht', 'aanvragen wachten') + ' op een tweede handtekening. ' + TEKENEN]
  ];
  const open = rij.filter(([k]) => t && t[k] > 0).map(([k, z]) => z(t[k]));
  const blind = rij.filter(([k]) => !t || t[k] == null).length;
  const slot = blind ? ' Niet alles was te lezen, dus dit beeld is onvolledig.' : '';
  if (!open.length) return (blind ? 'Ik zie nu niets openstaan.' : 'Er staat nu niets open bij teruggaven, terugkopen en handtekeningen.') + slot;
  return open.join(' ') + slot;
}

function antwoord({ vraag, pad, tellingen, kamers }) {
  const q = String(vraag || '').trim();
  const kamer = kamerPlek(q, kamers);
  if (kamer) return { tekst: 'Dat staat bij RTG Kantoren, ' + kamer.label + '.', onderwerp: 'kamer', plekken: [Object.assign({ zeker: true }, kamer)] };
  const plek = PLEKKEN.find(p => p.past.test(q));
  if (AANDACHT.test(q) && (!plek || HOEVEEL.test(q))) return { tekst: aandachtTekst(tellingen), onderwerp: 'aandacht',
    plekken: Object.keys(BIJ).filter(k => tellingen && tellingen[k] > 0).map(k => BIJ[k]) };
  if (plek) return { tekst: plek.tekst, onderwerp: plek.id, plekken: [{ label: plek.label, href: plek.href, zeker: true }] };
  const gids = gidsVan(pad);
  if (gids && !gids.algemeen) return { onderwerp: 'scherm', plekken: [],
    tekst: gids.wat + ' U kunt hier: ' + gids.doe.map(x => x.charAt(0).toLowerCase() + x.slice(1)).join('; ') + '.' };
  return { onderwerp: null, plekken: [],
    tekst: 'Dat weet ik niet. Vraag bijvoorbeeld "Wat vraagt nu aandacht?" of "Breng me naar factuur terugbetalen".' };
}

module.exports = { antwoord, aandachtTekst, PLEKKEN, LET, SCHERM };
