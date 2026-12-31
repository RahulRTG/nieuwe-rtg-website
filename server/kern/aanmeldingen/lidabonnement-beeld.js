/* Presentatie van een reeds geselecteerd eigen contract. Geen opslag,
   selectie, betaling of toegang: de lezer blijft eigenaar van die grenzen.
   Een onbekende of nog niet actieve stand mag nooit een actieve pas beloven. */
'use strict';
const tijdzone = require('../tijdzone');
module.exports = ({ contracten, PASSEN, eur, komende, termijnen = () => [], wordtGast = () => false, nu = require('../../lib/klok').nu }) => {
  function beeld(a, c) {
    const def = PASSEN[c.pas] || {};
    const u = def.stem === 'u';
    const k = komende(a.id, c.id);
    return {
      contractId: c.id,
      pas: c.pas,
      pasNaam: def.naam || c.pas,
      stem: def.stem || 'je',
      stand: c.status,
      standTekst: standTekst(c, u),
      /* HET BEDRAG KOMT VAN HET CONTRACT EN NIET VAN DE PRIJSLIJST. Zelfde
         regel als in ../lid/facturen.js sinds 11 september 2026: de prijs van
         het product mag bewegen, de prijs van de verplichting niet. Is er geen
         bedrag afgesproken (een contractuele trede zonder notering), dan staat
         er null en niet nul -- nul zou "gratis" betekenen. */
      maandBedrag: c.automatischAbonnement ? eur(c.aanbod.prijs.maand.brutoCenten) : c.afgesprokenCenten == null ? null : eur(c.afgesprokenCenten),
      prijsVastTot: c.prijsVastTot || null,
      begonnenOp: c.startAt,
      minimumMaanden: c.minimumMaanden,
      eindeVerbintenis: contracten.eindeVerbintenis(c),
      verlenging: c.verlenging,
      opzegMaanden: c.opzegMaanden,
      eindigtOp: c.eindigtOp || null,
      volgendeTermijn: k.length ? { vervalt: k[0].vervalt,
        bedrag: k[0].centen == null ? null : eur(k[0].brutoCenten ?? k[0].centen) } : null,
      termijnenTeGaan: k.length,
      /* Per termijn of hij is afgetekend. Een open termijn waarvan de dag voorbij is, heet
         open en niet "te laat": of er geld binnen is, weet de ledenbalie. Een automatisch
         abonnement heeft zijn eigen betaalbeeld en staat hier niet. */
      termijnen: c.automatischAbonnement ? [] : termijnen(a.id, c.id).map(t => ({ maand: t.maand, vervalt: t.vervalt,
        bedrag: t.centen == null ? null : eur(t.centen), voldaanOp: t.voldaan ? t.voldaan.at : null,
        stand: ['voldaan', 'vervallen'].includes(t.status) ? t.status : Date.parse(t.vervalt) <= Date.now() ? 'open' : 'komt' })),
      /* WAT HET LID HIERNA KAN. Een gesloten lijstje, zodat een scherm geen knop
         hoeft te raden -- en zodat een knop die er niet mag zijn, er ook niet
         staat. Verlengen staat er met opzet nooit bij (zie de kop). */
      kan: { opzeggen: contracten.LOPEND.has(c.status) && c.status !== contracten.STATUS.OPZEGGEND,
        intrekken: c.status === contracten.STATUS.OPZEGGEND && Date.parse(c.eindigtOp) > nu() }
    };
  }

  function datum(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    const M = ['januari', 'februari', 'maart', 'april', 'mei', 'juni',
      'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
    const h = tijdzone.huis(d);
    return h.dagVanMaand + ' ' + M[h.maand - 1] + ' ' + h.jaar;
  }

  function standTekst(c, u) {
    const S = contracten.STATUS;
    if (c.status === S.OPZEGGEND) {
      const einde = datum(c.eindigtOp);
      return einde ? (u ? 'Opgezegd. Uw lidmaatschap loopt tot ' : 'Opgezegd. Je lidmaatschap loopt tot ') + einde + '.' +
        (wordtGast() ? (u ? ' Daarna wordt uw pas vanzelf een gratis gastpas.' : ' Daarna wordt je pas vanzelf een gratis gastpas.') : '')
        : 'Opgezegd. De einddatum is nog niet bekend; vraag de ledenbalie om bevestiging.';
    }
    if (c.status === S.GEEINDIGD) return u ? 'Beeindigd.' : 'Beeindigd.';
    if (c.status === S.VERLENGBAAR)
      return u ? 'Actief. De minimumtermijn loopt af; er volgt bericht.' : 'Actief. De minimumtermijn loopt af; je hoort er nog van.';
    if (c.status === S.ACTIEF) return 'Actief.';
    if (c.status === S.CONCEPT) return 'Concept. Nog niet aangeboden.';
    if (c.status === S.AANGEBODEN) return 'Aangeboden. Nog niet geaccepteerd.';
    if (c.status === S.GEACCEPTEERD) return 'Geaccepteerd. Activering is nog niet bevestigd.';
    if (c.status === S.VERLENGD) return 'Verlenging wordt verwerkt.';
    return 'Contractstatus onbekend. Vraag de ledenbalie om bevestiging.';
  }

  return { beeld, datum };
};
