/* Twee lijsten naast elkaar: de eigen administratie en die van de buitenwereld.

   De andere afstemmingen in dit huis (betaalopdracht, RTG Rekening, reisafrekening) volgen
   één bekende RTG-boeking. Deze vergelijkt lijsten van een externe instelling, en verandert
   er NIETS aan: een verschil wordt een punt waar een mens over beslist. */
'use strict';
const MAX_RIJEN = 20000, MAX_VERSCHILLEN = 1000;
const UITLEG = {
  MISSING_EXTERNAL: ['staat wel intern en niet extern', 'Controleer of de opdracht is uitgevoerd voordat er iets opnieuw gebeurt.'],
  MISSING_INTERNAL: ['staat wel extern en niet intern', 'Zoek de ontbrekende boeking op en leg die vast met haar bron.'],
  AMOUNT_MISMATCH: ['het bedrag verschilt', 'Vergelijk kosten, deelbetaling en invoerfout.'],
  REFUND_MISMATCH: ['de terugbetaling verschilt', 'Vergelijk met de creditnota en eerdere terugbetalingen.'],
  CURRENCY_MISMATCH: ['de valuta verschilt', 'Stel de afgesproken valuta en koers vast.'],
  DUPLICATE_TRANSACTION: ['de referentie komt vaker voor', 'Stel vast welke regel echt is; boek de andere niet stil weg.'],
  STATUS_MISMATCH: ['de status verschilt', 'De externe partij is leidend voor de uitvoering; bevestig haar status.'],
  SETTLEMENT_MISMATCH: ['de afwikkeldatum verschilt', 'Controleer in welke periode het bedrag thuishoort.'],
  UNVERIFIED_TRANSACTION: ['er is geen referentie', 'Zonder referentie is er niets om op te vergelijken; vraag de bron op.']
};
const DATUM = /^\d{4}-\d{2}-\d{2}$/;

function lees(lijst, kant) {
  if (!Array.isArray(lijst) || lijst.length > MAX_RIJEN) return { error: 'Geef per kant een lijst van hoogstens ' + MAX_RIJEN + ' regels.' };
  const rijen = [];
  for (let i = 0; i < lijst.length; i++) {
    const r = lijst[i] || {};
    if (!Number.isSafeInteger(r.centen) || !/^[A-Z]{3}$/.test(r.valuta || '') || (r.datum != null && !DATUM.test(r.datum)))
      return { error: 'Regel ' + (i + 1) + ' (' + kant + ') vraagt een bedrag in hele centen, een valutacode en een datum als jjjj-mm-dd.' };
    rijen.push({ ref: String(r.ref == null ? '' : r.ref).trim().slice(0, 80), centen: r.centen, valuta: r.valuta,
      datum: r.datum || null, status: String(r.status || '').trim().slice(0, 30) || null, terugbetaling: r.soort === 'terugbetaling' });
  }
  return { rijen };
}

function vergelijk(intern, extern) {
  const a = lees(intern, 'intern'), b = lees(extern, 'extern');
  if (a.error || b.error) return { error: a.error || b.error, status: 400 };
  if (!a.rijen.length && !b.rijen.length) return { error: 'Er zijn geen regels om te vergelijken.', status: 400 };
  const verschillen = [], kaart = rijen => {
    const m = new Map();
    for (const r of rijen) { if (!m.has(r.ref)) m.set(r.ref, []); m.get(r.ref).push(r); }
    return m;
  };
  const A = kaart(a.rijen), X = kaart(b.rijen);
  const meld = (klasse, ref, verwacht, werkelijk) => verschillen.push({ id: 'v' + (verschillen.length + 1), klasse, ref,
    verwacht: verwacht || null, werkelijk: werkelijk || null,
    verschilCenten: (werkelijk ? werkelijk.centen : 0) - (verwacht ? verwacht.centen : 0),
    oorzaak: UITLEG[klasse][0], voorstel: UITLEG[klasse][1], stand: 'open' });
  let gelijk = 0;
  for (const ref of new Set([...A.keys(), ...X.keys()])) {
    const i = A.get(ref) || [], e = X.get(ref) || [];
    if (!ref) { for (const r of i) meld('UNVERIFIED_TRANSACTION', ref, r, null); for (const r of e) meld('UNVERIFIED_TRANSACTION', ref, null, r); continue; }
    if (i.length > 1 || e.length > 1) {
      /* Bij een dubbele is niet vast te stellen welke bij welke hoort: niet gokken. */
      for (const r of i) meld('DUPLICATE_TRANSACTION', ref, r, null);
      for (const r of e) meld('DUPLICATE_TRANSACTION', ref, null, r);
      continue;
    }
    if (!e.length) { meld('MISSING_EXTERNAL', ref, i[0], null); continue; }
    if (!i.length) { meld('MISSING_INTERNAL', ref, null, e[0]); continue; }
    const p = i[0], q = e[0], klasse = p.valuta !== q.valuta ? 'CURRENCY_MISMATCH'
      : p.centen !== q.centen ? (p.terugbetaling || q.terugbetaling ? 'REFUND_MISMATCH' : 'AMOUNT_MISMATCH')
        : p.status && q.status && p.status !== q.status ? 'STATUS_MISMATCH'
          : p.datum && q.datum && p.datum !== q.datum ? 'SETTLEMENT_MISMATCH' : null;
    if (klasse) meld(klasse, ref, p, q); else gelijk++;
  }
  if (verschillen.length > MAX_VERSCHILLEN)
    return { error: 'Meer dan ' + MAX_VERSCHILLEN + ' verschillen. Dat wijst op een verkeerde lijst; controleer periode en bron.', status: 409 };
  return { ok: true, aantal: { intern: a.rijen.length, extern: b.rijen.length, gelijk, verschillen: verschillen.length }, verschillen };
}

module.exports = { vergelijk, UITLEG, MAX_RIJEN };
