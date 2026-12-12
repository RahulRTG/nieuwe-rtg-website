/* Reisprogramma binnen de versievaste offerte. Geen beschikbaarheidsbron,
   tweede agenda of automatische financiële/profielbeslissing. */
'use strict';
const ROLLEN = new Set(['hotel', 'appartement', 'dmc', 'concierge', 'taxi', 'activiteit',
  'local', 'wijnhuis', 'warenhuis', 'kapper', 'restaurant', 'overig']);
const integer = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const tekst = (v, max) => typeof v === 'string' && v.trim().length > 0 &&
  v.trim().length <= max && !/[<>\x00-\x1f]/.test(v) ? v.trim() : null;
function controleReisprogramma(data, onderdelen) {
  if (data === undefined) return { ok: true };
  const fout = { status: 400, error: 'Controleer programmanaam, kosten en planning: unieke onderdelen, geldige rollen, dagen 1-90, HH:mm, duur en voldoende overstaptijd.' };
  if (!data || !tekst(data.naam, 120) || !Array.isArray(data.momenten) ||
      data.momenten.length !== onderdelen.length || !data.kosten) return fout;
  const k = data.kosten;
  if (!integer(k.voorbereidingMinuten, 100000) || !integer(k.uurkostenCenten, 1000000) ||
      !integer(k.overigeCenten, 10000000)) return fout;
  const ids = new Set(onderdelen.map(p => p.id)), gezien = new Set(), momenten = [];
  for (const m of data.momenten) {
    if (!m || !ids.has(m.id) || gezien.has(m.id) || !ROLLEN.has(m.rol) ||
        !integer(m.dag, 90) || m.dag < 1 || typeof m.tijd !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(m.tijd) ||
        !integer(m.duurMinuten, 1440) || m.duurMinuten < 1 || !integer(m.bufferMinuten, 1440)) return fout;
    gezien.add(m.id);
    momenten.push({ id: m.id, rol: m.rol, dag: m.dag, tijd: m.tijd,
      duurMinuten: m.duurMinuten, bufferMinuten: m.bufferMinuten });
  }
  const start = m => (m.dag - 1) * 1440 + Number(m.tijd.slice(0, 2)) * 60 + Number(m.tijd.slice(3));
  momenten.sort((a, b) => start(a) - start(b));
  for (let i = 1; i < momenten.length; i++) {
    const vorig = momenten[i - 1];
    if (start(momenten[i]) < start(vorig) + vorig.duurMinuten + vorig.bufferMinuten) return fout;
  }
  const h = data.hergebruikVan;
  if (h !== undefined && (!h || !tekst(h.ref, 160) || !tekst(h.offerteHash, 160))) return fout;
  return { ok: true, programma: { naam: tekst(data.naam, 120),
    ...(h ? { hergebruikVan: { ref: h.ref, offerteHash: h.offerteHash } } : {}), momenten,
    kosten: { voorbereidingMinuten: k.voorbereidingMinuten, uurkostenCenten: k.uurkostenCenten, overigeCenten: k.overigeCenten } } };
}
function publiek(p) { return p ? { naam: p.naam, momenten: p.momenten.map(m => ({ ...m })) } : undefined; }
function economie(o, evaluatie) {
  if (!o || !o.programma) return undefined;
  const k = o.programma.kosten, verschuldigd = o.onderdelen.reduce((s, p) => s + p.verschuldigdCenten, 0);
  const arbeid = minuten => Math.round(minuten * k.uurkostenCenten / 60);
  return { verkoopCenten: o.totaalCenten, aanbiedersCenten: verschuldigd,
    voorbereidingCenten: arbeid(k.voorbereidingMinuten), overigeCenten: k.overigeCenten,
    geraamdeBijdrageCenten: o.totaalCenten - verschuldigd - arbeid(k.voorbereidingMinuten) - k.overigeCenten,
    gemeldeVoorbereidingCenten: evaluatie ? arbeid(evaluatie.minuten) : null,
    kwalificatie: 'Raming vóór belastingen, overhead, restituties en betaalfees; geen nettowinst of bewezen besparing.' };
}
function controleProgrammaEvaluatie(b) {
  if (!integer(b.minuten, 100000) || !['behouden', 'meer-tijd', 'minder-overgangen', 'andere-samenstelling'].includes(b.les))
    return { status: 400, error: 'Vul de werkelijke voorbereidingsminuten en een verbeterkeuze in.' };
  return { minuten: b.minuten, les: b.les, bewijsSoort: 'verklaring-verkoper' };
}
// Alleen structuur verlaat de oude reis. Geen klantwensen, vrije tekst,
// aanbiedercodes, prijzen, juridische rollen of voorwaarden overnemen.
function hergebruik(o, les, ref) {
  if (!o || !o.programma || !les) return undefined;
  return { momenten: o.programma.momenten.map((m, i) => ({ ...m, id: 'moment-' + (i + 1) })), les: les.les,
    ...(ref ? { hergebruikVan: { ref, offerteHash: o.hash } } : {}) };
}
module.exports = { controle: controleReisprogramma, publiek, economie, evaluatie: controleProgrammaEvaluatie, hergebruik };
