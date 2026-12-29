'use strict';
// Leest de bestaande taken, leden, rollen en kennis. Een venster is een
// werkafspraak, geen verlofbesluit, capaciteitsbewijs of juridisch mandaat.
const crypto = require('node:crypto');
const V = require('./praktijk-vorm');
const beleid = require('./rollen-beleid');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const dagNa = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const open = t => t && !t.geannuleerd && !['klaar', 'afgerond'].includes(t.kolom);
const beheer = g => !!g.l.id && !g.directie && !g.l.extern && !g.alleenLezen && g.rechten.includes('mens') && g.rechten.includes('project');
function venster(b) {
  if (!V.datum(b.van) || !V.datum(b.tot) || b.tot < b.van || Date.parse(b.tot) - Date.parse(b.van) > 365 * 86400000)
    return V.fout('Kies een begin- en einddatum, maximaal 366 dagen.');
  return { van: b.van, tot: b.tot };
}
function vereist(w, t, a) {
  return [...new Set(['project', ...(a ? ['kennis', ...(a.recht ? [a.recht] : [])] : []),
    ...(V.pak(w.projecten, t.projectId)?.praktijkRef ? ['klant'] : [])])];
}
function toegang(l, rechten, v, vandaag) {
  if (!l || l.status !== 'actief' || l.extern) return ['Geen actief intern lid.'];
  if (venster(v).error) return ['De periode is niet geldig.'];
  // Elke dag, ook tussen twee tijdelijke rollen: alleen de eindpunten toetsen
  // zou een bevoegdheidsgat midden in vier weken verbergen.
  const dagen = new Set([vandaag]);
  const aantal = (Date.parse(v.tot) - Date.parse(v.van)) / 86400000;
  for (let i = 0; i <= aantal; i++) dagen.add(dagNa(v.van, i));
  for (const d of dagen) {
    const r = beleid.rechtenVan(l, d);
    const mist = rechten.filter(x => !r.includes(x));
    if (mist.length || beleid.leest(l, d)) return ['Onvoldoende uitvoerrechten op ' + d + ': ' + (mist.join(', ') || 'alleen lezen') + '.'];
  }
  return [];
}
function bron(w, t, a) {
  const p = V.pak(w.projecten, t.projectId), x = V.details(w, p);
  const taak = z => z ? { id: z.id, titel: z.titel, omschrijving: z.omschrijving, wie: z.wie, wieId: z.wieId,
    kolom: z.kolom, geannuleerd: !!z.geannuleerd, deadline: z.deadline, wachtOp: z.wachtOp, ouderId: z.ouderId,
    externeAfspraak: z.externeAfspraak || null } : null;
  return hash({ taak: taak(t), afhankelijkheden: (t.wachtOp || []).map(id => taak(V.pak(w.taken, id))),
    project: p ? { id: p.id, status: p.status, praktijkVersie: x?.versie, stand: x?.stand } : null,
    artikel: a ? { id: a.id, versie: a.versie, tekst: a.tekst, recht: a.recht, vervallen: a.vervallen, geldigTot: a.geldigTot } : null });
}
function kennisMag(g, a) { return !!a && g.rechten.includes('kennis') && (!a.recht || g.rechten.includes(a.recht)); }
function controle(w, t, o, vandaag) {
  const a = V.pak(w.kennis, o.artikelId), redenen = [];
  if (!open(t) || t.externeAfspraak) redenen.push('De taak is gesloten of hoort bij een externe afspraak.');
  const p = V.pak(w.projecten, t.projectId);
  if (t.projectId && (!p || ['afgerond', 'gestopt', 'geannuleerd'].includes(p.status))) redenen.push('Het project ontbreekt of is gesloten.');
  if ((t.wachtOp || []).some(id => !V.pak(w.taken, id))) redenen.push('Een afhankelijkheid ontbreekt; controleer de taakrelaties.');
  if (!a || a.vervallen || a.versie !== o.artikelVersie || !V.datum(a.geldigTot) || a.geldigTot < o.tot || a.geldigTot < vandaag)
    redenen.push('De kennisversie ontbreekt, is vervangen of is niet geldig gedurende de overdracht.');
  redenen.push(...toegang(V.pak(w.leden, o.naarId), vereist(w, t, a), o, vandaag));
  if (o.stand === 'voorgesteld') {
    if (bron(w, t, a) !== o.bron) redenen.push('Taak, planning, afhankelijkheid of kennis is gewijzigd; maak een nieuw voorstel.');
    const maker = V.pak(w.leden, o.door);
    if (toegang(maker, ['mens', 'project', 'kennis', ...(a?.recht ? [a.recht] : [])], { van: vandaag, tot: vandaag }, vandaag).length)
      redenen.push('De indiener is niet meer bevoegd om over te dragen.');
    if (vandaag > o.tot) redenen.push('Het afgesproken venster is verstreken.');
  } else {
    if (t.wieId !== o.naarId) redenen.push('De huidige taakuitvoerder is gewijzigd; controleer de overdracht.');
    if (vandaag > o.tot) redenen.push('De afgesproken einddatum is verstreken; bespreek teruggave.');
    if (o.aanvaardBron !== bron(w, t, a)) redenen.push('De bron is na acceptatie gewijzigd; controleer de werkinstructie opnieuw.');
  }
  return redenen;
}
// Een bevestiging bindt de getoonde overdracht én de gekozen handeling.
// Vaste veldvolgorde blijft gelijk na JSONB-opslag; dit is geen JCS-contract.
const STAPPEN = ['aannemen', 'herbevestigen', 'intrekken', 'teruggeven', 'afronden'];
function bevestiging(w, t, handeling) {
  const o = t.overdracht;
  if (!o || !STAPPEN.includes(handeling)) return null;
  const a = V.pak(w.kennis, o.artikelId), ja = o.aanvaard;
  return hash(['work.handoff.confirmation@1', handeling, w.code, t.id, t.overdrachtVersie || 0,
    bron(w, t, a), a?.titel || null,
    ...['id', 'stand', 'vanId', 'vanNaam', 'naarId', 'naarNaam', 'van', 'tot', 'artikelId',
      'artikelVersie', 'instructie', 'bron', 'door', 'at', 'aanvaardBron'].map(k => o[k] ?? null),
    ja ? ['door', 'at', 'proef', 'capaciteit', 'getest'].map(k => ja[k] ?? null) : null]);
}
function taakBeeld(g, t, vandaag) {
  const o = t.overdracht, a = o && V.pak(g.w.kennis, o.artikelId), ziet = kennisMag(g, a);
  const betrokken = o && (beheer(g) || [o.naarId, o.vanId, o.door].includes(g.l.id));
  return { id: t.id, titel: t.titel, projectId: t.projectId || null, wie: t.wie || null, wieId: t.wieId || null,
    deadline: t.deadline || null, kolom: t.kolom, bron: bron(g.w, t), versie: t.overdrachtVersie || 0,
    extern: !!t.externeAfspraak, open: open(t),
    overdracht: betrokken ? { ...o, bevestigingen: Object.fromEntries(STAPPEN.map(s => [s, bevestiging(g.w, t, s)])), instructie: ziet ? o.instructie : null,
      artikel: ziet ? { id: a.id, titel: a.titel, versie: a.versie } : null,
      belemmeringen: controle(g.w, t, o, vandaag),
      magAannemen: o.stand === 'voorgesteld' && o.naarId === g.l.id && !g.alleenLezen,
      magHerbevestigen: o.stand === 'actief' && o.naarId === g.l.id && !g.alleenLezen,
      magIntrekken: o.stand === 'voorgesteld' && (beheer(g) || o.naarId === g.l.id),
      magTeruggeven: o.stand === 'actief' && (beheer(g) || o.naarId === g.l.id) } : null,
    historie: (t.overdrachtHistorie || []).filter(h => beheer(g) || [h.vanId, h.naarId, h.door].includes(g.l.id))
      /* Wat iemand bij zijn stap schreef, lezen de betrokkenen terug. Bij het voorstel is dat de
         werkinstructie zelf, en die blijft bij het recht op het kennisartikel erachter. */
      .map(h => ({ stand: h.stand, vanId: h.vanId, naarId: h.naarId, at: h.at, door: h.door,
        doorNaam: (V.pak(g.w.leden, h.door) || {}).naam || null,
        toelichting: h.handeling !== 'voorstellen' || kennisMag(g, V.pak(g.w.kennis, h.artikelId)) ? h.toelichting || null : null })) };
}
module.exports = { hash, dagNa, open, beheer, venster, vereist, toegang, bron, kennisMag, controle, taakBeeld, bevestiging };
