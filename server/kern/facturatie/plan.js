/* EEN FACTUURPLAN UIT GEWONE TAAL, EN TERUG (MARKETING.md par. 6.6a).

   De factuur-AI boekte een factuur meteen uit een zin. Sinds het besluit van
   de eigenaar van 20 december 2026 legt hij een PLAN op de marketingbalie, en
   pas goedkeuren boekt (kern/marketing/finance.js, de uitgang `facturen`).

   Hoe een opdracht gelezen wordt, staat in ./opdracht.js. Het plan staat op de
   balie als vijf regels die een mens kan lezen en aanpassen. De uitgang leest
   precies die regels terug: wat goedgekeurd is, is wat er staat, ook na een
   aanpassing. Een regel die niet te lezen is, wordt geweigerd en niet geraden, en
   ook niet overgeslagen of afgeknipt: wie er "Korting: 10%" bij zet, hoort dat dit
   plan geen korting kent en krijgt geen factuur zonder. Puur: geen opslag, geen kluis.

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
    TOTAAL + ': ' + geld(p.aantal * p.stuk)].join('\n');
}

/* De regels terug naar een plan. Het totaal is een uitkomst en wordt niet gelezen:
   het volgt uit aantal en prijs. */
function uitTekst(concept) {
  const niet = (waarom) => ({ error: waarom + '; er is niets geboekt' });
  const v = {};
  for (const regel of String(concept || '').split('\n').map((r) => r.trim()).filter(Boolean)) {
    const i = regel.indexOf(':');
    const veld = i > 0 ? VELD.get(regel.slice(0, i).trim().toLowerCase()) : null;
    if (!veld && zonderBtw(regel)) return niet('er staat "' + regel.slice(0, 60) + '", en ' + INCLUSIEF + '. Haal die regel weg en kijk of de prijs per stuk inclusief btw klopt');
    if (!veld) return niet('de regel "' + regel.slice(0, 60) + '" hoort niet in een factuurplan');
    if (veld in v) return niet('"' + (LABELS[veld] || TOTAAL) + '" staat er twee keer');
    v[veld] = regel.slice(i + 1).trim();
  }
  const aantal = leesAantal(v.aantal), stuk = leesBedrag(String(v.stuk || '').replace(/^€\s*|\s*€$/g, ''));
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
  return { ok: true, plan: { koper: v.koper, omschrijving: v.omschrijving, aantal, stuk: rond(stuk) } };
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

module.exports = { isMaak, uitOpdracht, tekst, uitTekst };
