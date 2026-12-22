/* De rekenregels van een vluchtorder: hoeveel plaatsen zijn er vergeven, en wat
   betekent een gewenste wijziging. Alles hier is puur -- lezen en rekenen op
   de staat die de aanroeper binnen zijn transactie in handen heeft -- zodat het
   VOORSTEL dat een lid ziet en de WIJZIGING die hij bevestigt door dezelfde
   functie worden bepaald en niet uiteen kunnen lopen.

   EEN WAARHEID VOOR DE PLAATSEN. Er is geen teller die mee moet lopen: bezet is
   het aantal levende boekingen op de vlucht. Een teller naast de boekingen kan
   ervan afwijken, en dan is een stoel dubbel verkocht zonder dat iets klaagt. */
'use strict';

const MAX_REIZIGERS = 9;
const TE_BOEKEN = ['gepland', 'inchecken'];

const bezet = (l, vluchtId) =>
  l.boekingen.filter(b => b.vluchtId === vluchtId && b.status !== 'geannuleerd').length;
const vrij = (l, v) => (v.verkoop ? Math.max(0, v.verkoop.stoelen - bezet(l, v.id)) : 0);

function teKoop(v, vandaag) {
  return !!(v && v.soort === 'vertrek' && v.verkoop && TE_BOEKEN.includes(v.status) && v.datum >= vandaag);
}
const levend = o => o.reizigers.filter(r => !r.weg);
const totaal = o => levend(o).reduce((som, r) => som + r.prijs, 0);
const zelfdePlaats = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/* Vluchten waar deze order in zijn geheel naartoe kan. Geen aantallen vrije
   plaatsen: een lid krijgt geen schaarste voorgehouden, alleen of het past. */
function alternatieven(l, o, van, vandaag) {
  const n = levend(o).length;
  return l.vluchten.filter(v => v.id !== van.id && teKoop(v, vandaag) && zelfdePlaats(v.bestemming, van.bestemming) &&
    vrij(l, v) >= n && !alOp(l, o.key, v.id))
    .sort((a, b) => (a.datum + a.tijd).localeCompare(b.datum + b.tijd)).slice(0, 5);
}
const alOp = (l, key, vluchtId) =>
  l.boekingen.some(b => b.key === key && b.vluchtId === vluchtId && b.status !== 'geannuleerd');

/* Wat zou deze wens doen? { error } of { plan }. Het plan verandert niets. */
function bereken(l, o, wens, vandaag) {
  const weiger = (status, error) => ({ status, error });
  if (o.status !== 'actief') return weiger(409, 'Deze order is geannuleerd en verandert niet meer.');
  const van = l.vluchten.find(v => v.id === o.vluchtId);
  if (!van) return weiger(409, 'De vlucht van deze order is niet meer te vinden.');
  const vervallen = van.status === 'geannuleerd';
  if (!vervallen && !TE_BOEKEN.includes(van.status))
    return weiger(409, 'Deze vlucht is al ' + van.status + '; de order verandert niet meer.');
  const regels = levend(o);
  const ingecheckt = r => (l.boekingen.find(b => b.id === r.boekingId) || {}).status === 'ingecheckt';
  const oud = totaal(o);
  const plan = (soort, geraakt, nieuw, extra) => Object.assign({ soort, nrs: geraakt.map(r => r.nr),
    oudTotaal: oud, nieuwTotaal: nieuw, verschil: nieuw - oud, versie: o.versie, vervallen }, extra);
  const soort = String((wens && wens.soort) || '');

  if (soort === 'verplaats') {
    if (regels.some(ingecheckt)) return weiger(409, 'Er is al iemand ingecheckt. Verplaatsen kan dan alleen aan de balie.');
    const naar = l.vluchten.find(v => v.id === String(wens.vluchtId || ''));
    if (!teKoop(naar, vandaag) || naar.id === van.id) return weiger(404, 'Die vlucht is niet te kiezen.');
    if (!zelfdePlaats(naar.bestemming, van.bestemming)) return weiger(409, 'Verplaatsen kan naar een andere vlucht met dezelfde bestemming.');
    if (alOp(l, o.key, naar.id)) return weiger(409, 'Er staat al een boeking van u op die vlucht.');
    if (vrij(l, naar) < regels.length) return weiger(409, 'Op die vlucht is geen plaats voor iedereen in deze order.');
    /* Een vlucht die de maatschappij schrapte kost de reiziger niets extra. */
    const nieuw = vervallen ? oud : naar.verkoop.prijs * regels.length;
    return { plan: plan('verplaats', regels, nieuw, { naar }) };
  }
  if (soort === 'reiziger-weg') {
    const r = regels.find(x => x.nr === Number(wens.nr));
    if (!r) return weiger(404, 'Die reiziger staat niet in deze order.');
    if (regels.length === 1) return weiger(409, 'Dit is de laatste reiziger. Annuleer dan de hele order.');
    if (ingecheckt(r)) return weiger(409, 'Deze reiziger is al ingecheckt. Dit kan dan alleen aan de balie.');
    return { plan: plan('reiziger-weg', [r], oud - r.prijs, {}) };
  }
  if (soort === 'annuleer') {
    if (regels.some(ingecheckt)) return weiger(409, 'Er is al iemand ingecheckt. Annuleren kan dan alleen aan de balie.');
    return { plan: plan('annuleer', regels, 0, {}) };
  }
  return weiger(400, 'Kies verplaatsen, een reiziger afmelden of annuleren.');
}

module.exports = { MAX_REIZIGERS, TE_BOEKEN, bezet, vrij, teKoop, levend, totaal, alternatieven, alOp, bereken };
