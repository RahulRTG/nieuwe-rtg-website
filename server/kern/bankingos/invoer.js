/* BankingOS, de invoer van een nulmeting en een meetperiode: vorm en volledigheid.

   Twee soorten nee. Wat het resultaat zou vervalsen (een post zonder werkelijke kosten, een
   stuk dat twee keer meetelt) wordt geweigerd. Wat alleen nog bewijs mist, mag blijven staan
   als voorlopige analyse; `ontbreekt` zegt wat, en zonder lege lijst keurt niemand goed. */
'use strict';
const { maandnr, maanden, SOORT_AFTREK } = require('./rekenen');
const { tekst, fout } = require('./voorwaarden');
const MAX = 100000000000000; // duizend miljard euro in centen
const heleCenten = v => Number.isSafeInteger(v) && v >= 0 && v <= MAX;
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const uniek = l => new Set(l).size === l.length;

function nulmeting(b) {
  const uit = { van: b.van, tot: b.tot, volume: b.volume, volumeEenheid: tekst(b.volumeEenheid, 60),
    methodiek: tekst(b.methodiek, 2000), afwijking: tekst(b.afwijking), motivatie: tekst(b.motivatie) }, ontbreekt = [];
  if (maandnr(b.van) === null || maandnr(b.tot) === null || maanden(b.van, b.tot) < 1 || maanden(b.van, b.tot) > 60)
    return fout('Kies de begin- en eindmaand van de nulmeting.');
  if (!Number.isSafeInteger(b.volume) || b.volume < 0 || b.volume > 1e12) return fout('Geef het aantal verwerkte eenheden in de nulmeting als geheel getal.');
  const n = maanden(b.van, b.tot);
  if ((n < 12 || n > 24) && !uit.afwijking) return fout('Een nulmeting beslaat 12 tot 24 maanden. Een andere periode vraagt een reden waarom zij representatief is.');
  if (!Array.isArray(b.posten) || !b.posten.length || b.posten.length > 60) return fout('Geef 1 tot 60 kostenposten.');
  uit.posten = [];
  for (const p of b.posten) {
    if (!p || !ID.test(p.id || '') || !tekst(p.naam, 80) || !heleCenten(p.centen)) return fout('Elke kostenpost vraagt een kenmerk, een naam en een bedrag in centen.');
    if (!Number.isInteger(p.variabelBps) || p.variabelBps < 0 || p.variabelBps > 10000)
      return fout('Zeg per post welk deel met het volume meebeweegt, van 0 (vast) tot 10000 (volledig variabel).');
    if (p.index != null && !ID.test(p.index)) return fout('Een index heeft een kort kenmerk, bijvoorbeeld loon.');
    if (p.variabelBps && !b.volume) return fout('Een variabele post vraagt een volume groter dan nul in de nulmeting.');
    if (!tekst(p.kostenbron, 120)) return fout('Noem per post de kostenbron, zoals kostenplaats en systeem. Daarop wordt dubbel claimen tegengehouden.');
    if (!tekst(p.bron, 200)) ontbreekt.push('bewijsstuk bij ' + p.id);
    uit.posten.push({ id: p.id, naam: tekst(p.naam, 80), centen: p.centen, variabelBps: p.variabelBps, index: p.index || null,
      kostenbron: tekst(p.kostenbron, 120).toLowerCase(), bron: tekst(p.bron, 200) });
  }
  if (!uniek(uit.posten.map(p => p.id)) || !uniek(uit.posten.map(p => p.kostenbron))) return fout('Een post of kostenbron staat er dubbel in.', 409);
  if (!Array.isArray(b.kwaliteit) || b.kwaliteit.length > 30) return fout('Geef de kwaliteitsgrenzen als lijst.');
  uit.kwaliteit = [];
  for (const k of b.kwaliteit) {
    if (!k || !ID.test(k.id || '') || !tekst(k.naam, 80) || !['min', 'max'].includes(k.richting) || !Number.isFinite(k.grens))
      return fout('Elke kwaliteitsgrens vraagt een kenmerk, naam, richting (min of max) en getal.');
    uit.kwaliteit.push({ id: k.id, naam: tekst(k.naam, 80), richting: k.richting, grens: k.grens });
  }
  if (!uniek(uit.kwaliteit.map(k => k.id))) return fout('Een kwaliteitsgrens staat er dubbel in.', 409);
  if (!uit.kwaliteit.length) ontbreekt.push('minstens één grens voor kwaliteit of veiligheid');
  if (!uit.methodiek) ontbreekt.push('de meetmethodiek');
  if (!uit.volumeEenheid) ontbreekt.push('de eenheid van het volume');
  return { uit, ontbreekt };
}

/* `volume` komt van de aanroeper: opgegeven, of geteld uit de afgesloten afstemmingen. */
function periode(b, nul, volume) {
  const ontbreekt = [], uit = { van: b.van, tot: b.tot, volume, toelichting: tekst(b.toelichting) };
  if (maandnr(b.van) === null || maandnr(b.tot) === null || maanden(b.van, b.tot) < 1 || maanden(b.van, b.tot) > 12)
    return fout('Een meetperiode beslaat 1 tot 12 maanden.');
  if (!Number.isSafeInteger(volume) || volume < 0 || volume > 1e12) return fout('Geef het aantal verwerkte eenheden in deze periode als geheel getal.');
  if (!Array.isArray(b.werkelijk) || b.werkelijk.length !== nul.posten.length || !uniek(b.werkelijk.map(w => w && w.post)) ||
      nul.posten.some(p => !b.werkelijk.some(w => w && w.post === p.id && heleCenten(w.centen))))
    return fout('Geef voor elke post uit de nulmeting precies één werkelijk bedrag, ook als dat nul is.');
  uit.werkelijk = b.werkelijk.map(w => ({ post: w.post, centen: w.centen, bron: tekst(w.bron, 200) }));
  for (const w of uit.werkelijk) if (!w.bron) ontbreekt.push('bewijsstuk bij ' + w.post);
  if (!Array.isArray(b.aftrek) || b.aftrek.length > 100) return fout('Geef de bijkomende kosten als lijst; leeg mag alleen als er geen zijn.');
  uit.aftrek = [];
  for (const a of b.aftrek) {
    if (!a || !SOORT_AFTREK.includes(a.soort) || !heleCenten(a.centen) || !a.centen || !tekst(a.omschrijving, 200))
      return fout('Elke bijkomende kostenpost vraagt een soort, omschrijving en positief bedrag.');
    uit.aftrek.push({ soort: a.soort, centen: a.centen, omschrijving: tekst(a.omschrijving, 200), bron: tekst(a.bron, 200) });
    if (!tekst(a.bron, 200)) ontbreekt.push('bewijsstuk bij ' + tekst(a.omschrijving, 60));
  }
  /* Hetzelfde stuk in de werkelijke kosten EN als aftrek is dezelfde euro twee keer. */
  const stukken = uit.aftrek.map(a => a.bron.toLowerCase()).filter(Boolean), gewoon = uit.werkelijk.map(w => w.bron.toLowerCase());
  if (!uniek(stukken) || stukken.some(s => gewoon.includes(s))) return fout('Een bewijsstuk telt dubbel mee: als werkelijke kosten en als aftrek, of twee keer als aftrek.', 409);
  uit.indexen = {};
  for (const id of new Set(nul.posten.map(p => p.index).filter(Boolean))) {
    const x = b.indexen && Object.hasOwn(b.indexen, id) ? b.indexen[id] : null;
    if (!x || !Number.isInteger(x.bps) || x.bps < -9000 || x.bps > 50000) return fout('Geef voor de afgesproken index "' + id + '" de verandering sinds de nulmeting in basispunten, ook als die nul is.');
    uit.indexen[id] = { bps: x.bps, bron: tekst(x.bron, 200) };
    if (!uit.indexen[id].bron) ontbreekt.push('bron van index ' + id);
  }
  uit.kwaliteit = {};
  for (const k of nul.kwaliteit) {
    const w = b.kwaliteit && Object.hasOwn(b.kwaliteit, k.id) ? b.kwaliteit[k.id] : null;
    if (!Number.isFinite(w)) return fout('Geef de gemeten waarde voor "' + k.naam + '". Niet gemeten is niet gehaald.');
    uit.kwaliteit[k.id] = w;
  }
  return { uit, ontbreekt };
}

module.exports = { nulmeting, periode };
