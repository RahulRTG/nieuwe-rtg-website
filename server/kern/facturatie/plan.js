/* EEN FACTUURPLAN UIT GEWONE TAAL, EN TERUG (MARKETING.md par. 6.6a).

   De factuur-AI boekte een factuur meteen uit een zin. Sinds het besluit van
   de eigenaar van 20 december 2026 legt hij een PLAN op de marketingbalie, en
   pas goedkeuren boekt (kern/marketing/finance.js, de uitgang `facturen`).

   Hoe een opdracht gelezen wordt, staat in ./opdracht.js. Het plan staat op de
   balie als vijf regels die een mens kan lezen en aanpassen. De uitgang leest
   precies die regels terug: wat goedgekeurd is, is wat er staat, ook na een
   aanpassing. Een regel die niet te lezen is, wordt geweigerd en niet geraden, en
   ook niet overgeslagen of afgeknipt: wie er "Korting: 10%" bij zet, hoort dat dit
   plan geen korting kent en krijgt geen factuur zonder. Hetzelfde geldt voor wie alleen
   het totaal wijzigt. Puur: geen opslag, geen kluis.

   DE PRIJS IS INCLUSIEF BTW, en dat staat er ook. Zo rekent dit huis een stukprijs
   (kern/regelsom.js). Tot 22 december 2026 stond er "Totaal zonder btw" onder een
   bedrag dat inclusief geboekt werd: wie 240 euro zonder btw goedkeurde, kreeg een
   factuur van 240 euro inclusief. Een opdracht, een omschrijving of een oud voorstel
   dat over een prijs ZONDER btw praat, wordt daarom teruggegeven en niet stil anders
   gelezen (./zonderbtw.js). */
'use strict';
const { isMaak, leesOpdracht } = require('./opdracht');
const { leesBedrag, leesAantal } = require('./getallen');
const { zonderBtw } = require('./zonderbtw');

const MAX = { koper: 60, omschrijving: 120, aantal: 10000, stuk: 1000000 };
const INCLUSIEF = 'een prijs op een factuur van RTG is inclusief btw';
const rond = (n) => Math.round(n * 100) / 100;

const LABELS = { koper: 'Factuur voor', omschrijving: 'Omschrijving', aantal: 'Aantal', stuk: 'Prijs per stuk inclusief btw' };
const TOTAAL = 'Totaal inclusief btw';
const VELD = new Map([...Object.entries(LABELS), ['totaal', TOTAAL], ['stuk', 'Prijs per stuk']].map(([veld, label]) => [label.toLowerCase(), veld]));
const geld = (n) => rond(n).toFixed(2).replace('.', ',');

function tekst(p) {
  return [LABELS.koper + ': ' + p.koper, LABELS.omschrijving + ': ' + p.omschrijving,
    LABELS.aantal + ': ' + p.aantal, LABELS.stuk + ': ' + geld(p.stuk),
    TOTAAL + ': ' + geld(p.aantal * rond(p.stuk))].join('\n');
}

const niet = (waarom) => ({ error: waarom + '; er is niets geboekt' });
/* Een bedrag achter een label: "75", "75,-", "€ 75,00" of "75 euro", met dezelfde lezer als de opdracht. */
const leesPrijs = (t) => leesBedrag(String(t || '').trim().replace(/^(?:€|euro?)\s*/i, '').replace(/\s*(?:€|euro?)$/i, '').replace(/,-+$/, ''));

/* De regels terug naar een plan, met het totaal zoals het er staat. */
function lees(concept) {
  const v = {};
  for (const regel of String(concept || '').split('\n').map((r) => r.trim()).filter(Boolean)) {
    const i = regel.indexOf(':');
    const veld = i > 0 ? VELD.get(regel.slice(0, i).trim().toLowerCase()) : null;
    if (!veld && zonderBtw(regel)) return niet('er staat "' + regel.slice(0, 60) + '", en ' + INCLUSIEF + '. Haal die regel weg en kijk of de prijs per stuk inclusief btw klopt');
    if (!veld) return niet('de regel "' + regel.slice(0, 60) + '" hoort niet in een factuurplan');
    if (veld in v) return niet('"' + (LABELS[veld] || TOTAAL) + '" staat er twee keer');
    v[veld] = regel.slice(i + 1).trim();
  }
  const aantal = leesAantal(v.aantal), stuk = leesPrijs(v.stuk);
  if (!v.koper || !v.omschrijving) return niet('het plan mist "Factuur voor" of "Omschrijving"');
  for (const veld of ['koper', 'omschrijving']) {
    if (v[veld].length > MAX[veld]) return niet('"' + LABELS[veld] + '" is hooguit ' + MAX[veld] + ' tekens; dit zijn er ' + v[veld].length);
  }
  /* De manager kan de omschrijving op de balie wijzigen; ook daar geldt dat de prijs inclusief is. Dat
     zegt het label van de prijs al, dus "aangifte btw" is hier gewoon het werk. */
  const btw = zonderBtw(v.omschrijving, true);
  if (btw) return niet('in de omschrijving staat "' + btw + '", en ' + INCLUSIEF + '. Haal dat weg en kijk of de prijs per stuk klopt');
  if (!Number.isInteger(aantal) || aantal < 1 || aantal > MAX.aantal) return niet('het aantal is geen heel getal van 1 tot en met 10.000');
  if (!(stuk > 0) || stuk > MAX.stuk) return niet('de prijs per stuk is niet te lezen of hoger dan 1.000.000 euro');
  return { totaal: v.totaal, plan: { koper: v.koper, omschrijving: v.omschrijving, aantal, stuk: rond(stuk) } };
}

/* Het totaal is een uitkomst van aantal en prijs. Staat er een ander getal, dan is niet te zien welk van de drie
   de manager bedoelt. */
const klopt = (r) => !r.totaal || rond(leesPrijs(r.totaal)) === rond(r.plan.aantal * r.plan.stuk);
function uitTekst(concept) {
  const r = lees(concept);
  if (r.error) return r;
  if (!klopt(r)) return niet('er staat "' + r.totaal.slice(0, 20) + '" als totaal, en ' + r.plan.aantal + ' x ' + geld(r.plan.stuk) + ' is ' + geld(r.plan.aantal * r.plan.stuk) +
    '. Pas het aantal of de prijs per stuk aan, dan rekent de balie het totaal uit');
  return { ok: true, plan: r.plan };
}

/* Wat er na een aanpassing op de kaart staat. Wie het aantal of de prijs wijzigt en het totaal laat staan, krijgt het
   nieuwe totaal erbij. Tikte de manager zelf een totaal in dat niet past, dan blijft zijn tekst staan en zegt
   uitTekst wat er niet klopt. */
function bijgewerkt(concept, vorig) {
  const r = lees(concept);
  if (r.error) return concept;
  if (vorig !== undefined && !klopt(r)) {
    const was = lees(vorig).plan, regel = (t) => String(t).split('\n').find((x) => x.trim().toLowerCase().startsWith(TOTAAL.toLowerCase()));
    if (regel(concept) !== regel(vorig) || (was && was.aantal === r.plan.aantal && was.stuk === r.plan.stuk)) return concept;
  }
  return tekst(r.plan);
}

/* Een opdracht wordt een plan dat ook te boeken is: wat hier uitkomt, gaat eerst langs
   dezelfde lezer als de kaart. */
function uitOpdracht(opdracht) {
  const r = leesOpdracht(opdracht);
  if (r.error) return r;
  r.plan.omschrijving = r.plan.omschrijving.slice(0, MAX.omschrijving);
  const na = uitTekst(tekst(r.plan));
  return na.error ? { error: 'Dit wordt geen factuurvoorstel: ' + na.error.replace(/; er is niets geboekt$/, '') + '.' } : r;
}

module.exports = { isMaak, uitOpdracht, tekst, uitTekst, bijgewerkt };
