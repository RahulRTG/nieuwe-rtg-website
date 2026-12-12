'use strict';
const V = require('./praktijk-vorm');
const B = require('./overdracht-bron');
module.exports = (g, b, vandaag) => {
  const w = g.w, beheren = B.beheer(g), lidId = b.lidId || g.l.id;
  if (lidId !== g.l.id && !beheren) return { ...V.fout('Personeels- en projectrechten zijn nodig voor de afwezigheid van anderen.', 403), recht: 'mens' };
  const l = V.pak(w.leden, lidId);
  if (!l) return V.fout('Dit lid is niet gevonden.', 404);
  const v = B.venster({ van: b.van || vandaag, tot: b.tot || B.dagNa(vandaag, 27) }); if (v.error) return v;
  const alles = Object.values(w.taken || {}), open = alles.filter(B.open);
  const naam = n => String(n || '').trim().toLowerCase();
  const vanLid = open.filter(t => t.wieId === l.id || t.overdracht?.vanId === l.id);
  const inPeriode = t => !V.datum(t.deadline) || t.deadline <= v.tot;
  const werk = vanLid.filter(inPeriode);
  const onzeker = open.filter(t => !t.wieId && naam(t.wie) === naam(l.naam));
  const ids = new Set(werk.map(t => t.id));
  // Transitive impact: volg alleen echte taak-id's, nooit namen.
  let gewijzigd = true;
  while (gewijzigd) {
    gewijzigd = false;
    for (const t of open) if (!ids.has(t.id) && (t.wachtOp || []).some(id => ids.has(id))) { ids.add(t.id); gewijzigd = true; }
  }
  const afhankelijk = open.filter(t => ids.has(t.id) && !werk.includes(t));
  const offset = Number.isSafeInteger(b.offset) && b.offset >= 0 ? b.offset : 0;
  const rij = t => B.taakBeeld(g, t, vandaag);
  const andere = [];
  const bij = (r, veld) => r[veld + 'Id'] === l.id || (!r[veld + 'Id'] && naam(r[veld]) === naam(l.naam));
  const tel = (recht, bak, filter, label) => {
    if (!g.rechten.includes(recht)) { andere.push({ soort: label, aantal: null, reden: 'Geen inzagerecht.' }); return; }
    const rijen = Object.values(w[bak] || {}).filter(filter);
    andere.push({ soort: label, aantal: rijen.length, reden: 'Deze verantwoordelijkheid is hier niet overgedragen.' });
  };
  tel('project', 'projecten', p => p.status === 'loopt' && bij(p, 'eigenaar'), 'Projecteigenaarschap');
  tel('service', 'tickets', t => t.status !== 'gesloten' && bij(t, 'wie'), 'Open servicemeldingen');
  tel('kennis', 'kennis', a => !a.vervallen && B.kennisMag(g, a) && bij(a, 'eigenaar'), 'Zichtbare kennis op naam');
  const ontvangen = alles.filter(t => t.overdracht && !werk.includes(t) && (beheren || [t.overdracht.naarId, t.overdracht.vanId, t.overdracht.door].includes(g.l.id)));
  const ontvangstOffset = Number.isSafeInteger(b.ontvangstOffset) && b.ontvangstOffset >= 0 ? b.ontvangstOffset : 0;
  return { ok: true, vandaag, lid: { id: l.id, naam: l.naam, status: l.status }, ...v, beheren,
    leden: beheren ? Object.values(w.leden || {}).map(z => ({ id: z.id, naam: z.naam, status: z.status, extern: !!z.extern })) : [],
    artikelen: beheren ? Object.values(w.kennis || {}).filter(a => B.kennisMag(g, a) && !a.vervallen)
      .map(a => ({ id: a.id, titel: a.titel, versie: a.versie, geldigTot: a.geldigTot || null })) : [],
    pagina: { offset, totaal: werk.length }, taken: werk.slice(offset, offset + 25).map(rij),
    ontvangstPagina: { offset: ontvangstOffset, totaal: ontvangen.length }, overdrachten: ontvangen.slice(ontvangstOffset, ontvangstOffset + 25).map(rij),
    telling: { open: werk.length, later: vanLid.length - werk.length, zonderDatum: werk.filter(t => !V.datum(t.deadline)).length,
      onzekerOpNaam: onzeker.length, zonderEigenaar: open.filter(t => !t.wieId && !t.wie).length,
      afhankelijk: afhankelijk.length, afgedekt: werk.filter(t => t.overdracht?.stand === 'actief' && !B.controle(w, t, t.overdracht, vandaag).length).length },
    onzeker: onzeker.slice(0, 25).map(rij),
    afhankelijk: afhankelijk.slice(0, 25).map(t => ({ id: t.id, titel: t.titel, wachtOp: t.wachtOp })),
    andere, let: 'Inclusief achterstallig en ongedateerd werk. Acceptatie wijzigt de uitvoerder direct; teruggave gebeurt bewust. Rollen worden niet overgedragen.',
    onbekend: ['Beschikbare capaciteit en vakbekwaamheid zijn niet automatisch gemeten; de vervanger bevestigt zijn inzet zelf.',
      'Verlof, dienstverband, juridische volmachten, betaalbevoegdheid en externe accounts worden niet gewijzigd.',
      'Naamkoppelingen zonder persoons-id zijn onzeker. Projecteigenaarschap, service en kennisbeheer vragen eigen overdracht.'] };
};
