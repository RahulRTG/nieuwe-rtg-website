/* EEN REIS, EEN NUMMER, EEN LIJST. Per vluchtorder alles wat erbij hoort, met
   per dienst: staat het vast, wie levert het, wat betaalt u en wat krijgt u
   terug als u annuleert.

   HET REISNUMMER KOMT UIT DE ORDER en wordt nergens apart bewaard: een tweede
   nummer dat mee moet lopen, loopt een keer mis.

   WAT BIJ DE REIS HOORT wordt afgeleid: een boeking in de plaats van de vlucht,
   op of na de vliegdag en binnen veertien dagen, bij de laatste vlucht ervoor.
   Zo telt ook mee wat het lid zelf boekte, en volgt een vervanger vanzelf.

   DEZE LAAG BEZIT NIETS. Een bron die niet te lezen is staat in `stil`: dan is
   de lijst niet compleet en zegt hij dat. Bedragen zijn wat de zaak zelf op de
   boeking zette; "nu betaald" staat er alleen als er echt is betaald. */
'use strict';

const DAG = 86400000, NA_DAGEN = 14;
const plaats = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const cent = n => Math.round((Number(n) || 0) * 100);
const WEG = ['geannuleerd', 'no-show', 'verlopen', 'terugbetaald'];
const reisnummerVan = orderId => 'RTG-R-' + String(orderId).split('_').pop().slice(0, 10).toUpperCase();
/* Een status van een zaak naar wat het lid moet weten. */
const signaal = s => (s === 'geweigerd' ? 'let-op' : ['aangevraagd', 'wacht-op-betaling'].includes(s) ? 'wacht' : 'vast');
const NAAM = { aangevraagd: 'wacht op de zaak', 'wacht-op-betaling': 'wacht op uw betaling', geweigerd: 'de zaak kan niet' };

const { overstapRijen, vluchtRijen } = require('./reisoverzicht-vlucht');

function maakReisoverzicht({ kern }) {
  const zaak = code => (kern.db.data.suppliers || []).find(s => s.code === code) || {};
  const rij = (soort, x, meer) => Object.assign({ soort, id: x.id || x.ref, status: x.status, stand: NAAM[x.status] || x.status, signaal: signaal(x.status),
    wie: x.supplierName, code: x.supplierCode, stad: zaak(x.supplierCode).city || null, vervangt: x.vervangt || null }, meer);

  const BRON = {
    verblijven: key => kern.mijnVerblijven(key).map(v => rij('verblijf', v, { titel: v.roomName, datum: v.aankomst, tot: v.vertrek, bedrag: cent(v.totaal), personen: v.personen,
      betaling: 'U betaalt het hotel bij vertrek.', terug: 'Annuleren kan kosteloos tot de dag voor aankomst.' })),
    tafels: key => kern.ervaringLid.mijnReserveringen(key, 200).map(r => rij('tafel', r, { titel: 'Tafel voor ' + r.personen, datum: r.datum, tijd: r.tijd, personen: r.personen,
      bedrag: r.aanbetalingCenten || 0, betaald: r.aanbetaald ? r.aanbetalingCenten : 0,
      betaling: r.aanbetalingCenten ? 'De zaak vraagt een aanbetaling.' : 'U betaalt in de zaak.',
      terug: r.aanbetalingCenten ? 'De zaak beslist over de aanbetaling.' : r.perDirect && !r.lastMinute ? 'Annuleren kost een klein bedrag.' : 'Annuleren is kosteloos.' })),
    avonden: key => (kern.db.data.suppliers || []).flatMap(s => (s.events || []).map(e => [s, e, (e.guests || []).find(g => g.key === key)])).filter(x => x[2])
      .map(([s, e, g]) => rij('club', { id: e.id, status: 'op de gastenlijst', supplierName: s.name, supplierCode: s.code }, { titel: e.name, datum: e.date, tijd: e.time || null,
        bedrag: cent(e.price) * g.qty, betaling: e.price ? 'U betaalt bij de deur.' : 'De toegang is gratis.', terug: 'Meld u af als u niet komt.' })),
    boekingen: key => kern.transactiesLid.boekingenVanKlant(key).map(b => rij('boeking', b, { titel: b.activiteitNaam || (b.service && b.service.name) || 'Boeking',
      datum: b.datum || b.van || String(b.wanneer || '').slice(0, 10), tijd: b.tijd || String(b.wanneer || '').slice(11, 16) || null, tot: b.tot || null,
      bedrag: cent(b.price), betaald: b.paid ? cent(b.price) : 0, betaling: b.betaalMoment === 'achteraf' ? 'U betaalt achteraf aan de zaak.' : 'Deze zaak wil vooraf betaling.',
      terug: 'De zaak beslist wat u terugkrijgt.' }))
  };
  /* Een nee zonder vervolg blijft staan, met wat er wel kan. Zodra het lid iets
     anders heeft voor die dag, is het nee geen nieuws meer. */
  const opgelost = (x, alle) => x.status === 'geweigerd' && (x.vervangt || alle.some(y => y !== x && y.soort === x.soort && y.status !== 'geweigerd' && !WEG.includes(y.status) && y.datum === x.datum));
  function anders(key, x) {
    if (x.status !== 'geweigerd') return [];
    const h = x.soort === 'verblijf' ? kern.verblijfHerstel : x.soort === 'tafel' ? kern.ervaringLid.tafelHerstel : null;
    try { return h ? h.anders(key, x.id) : []; } catch (e) { return []; }
  }
  const vervoerRij = d => ({ soort: d.soort, id: d.id, titel: d.titel + (d.van ? ' · ' + d.van + ' → ' + d.naar : ''), at: d.vertrekAt, stand: d.stand, signaal: !d.vast ? (['geannuleerd', 'onbekend'].includes(d.stand) ? 'let-op' : 'wacht') : !d.past ? 'let-op' : 'vast',
    bron: d.bron || null, code: d.code || null, wie: d.code ? zaak(d.code).name || d.wie : d.wie || null,
    bedrag: d.prijs || 0, betaald: d.soort === 'kaartje' ? d.betaald ?? null : 0, betaling: d.betaling, terug: d.terug, anders: [] });

  async function reisoverzicht(sess) {
    const key = sess.key, orders = (await kern.lucht.mijnOrders(key)).orders.filter(o => o.status !== 'geannuleerd' && o.vlucht);
    const stil = [], los = [];
    for (const [naam, lees] of Object.entries(BRON)) { try { los.push(...lees(key)); } catch (e) { stil.push(naam); } }
    let heel = []; try { heel = (await kern.mobiliteitReis.heelMijn(sess)).reizen; } catch (e) { stil.push('vervoer'); }
    /* Bij welke order hoort deze boeking? De laatste vlucht ernaartoe ervoor. */
    const bij = x => orders.filter(o => plaats(o.vlucht.bestemming) === plaats(x.stad) && o.vlucht.datum <= x.datum && (Date.parse(x.datum) - Date.parse(o.vlucht.datum)) / DAG <= NA_DAGEN)
      .sort((a, b) => b.vlucht.datum.localeCompare(a.vlucht.datum))[0];
    /* Een kamer in een tussenstop hoort ook bij de reis. */
    const tussenstop = (o, x) => [o.heen, o.terug].filter(Boolean).flatMap(r => r.delen).some(d => d.overstap && plaats(d.overstap.plaats) === plaats(x.stad) && d.vertrek.datum >= x.datum && (Date.parse(d.vertrek.datum) - Date.parse(x.datum)) / DAG <= 1);
    const goed = los.filter(x => x.datum && !WEG.includes(x.status) && !opgelost(x, los));
    const reizen = orders.map(o => {
      const h = heel.find(r => r.orderId === o.id && r.status === 'geboekt');
      const diensten = vluchtRijen(o)
        .concat(h ? h.onderdelen.filter(d => d.soort !== 'vlucht').map(vervoerRij) : [])
        .concat(goed.filter(x => bij(x) === o || tussenstop(o, x)).sort((a, b) => (a.datum + (a.tijd || '')).localeCompare(b.datum + (b.tijd || '')))
          .map(({ code, stad, status, vervangt, ...x }) => Object.assign(x, { anders: anders(key, Object.assign({ status }, x)) })))
        .concat(overstapRijen(o, h, goed));
      const tel = s => diensten.filter(d => d.signaal === s).length, som = v => diensten.reduce((n, d) => n + (d[v] || 0), 0);
      return { reisnummer: reisnummerVan(o.id), orderId: o.id, bestemming: o.vlucht.bestemming, datum: o.vlucht.datum, diensten,
        tel: { vast: tel('vast'), wacht: tel('wacht'), letOp: tel('let-op') }, bedrag: som('bedrag'), betaald: som('betaald'), betalingOnbekend: diensten.some(d => d.betaald === null),
        heel: h ? { id: h.id, pastNiet: h.pastNiet } : null };
    });
    return { ok: true, reizen, open: heel.filter(r => r.status !== 'geboekt').map(r => ({ id: r.id, titel: r.titel, uitleg: r.uitleg })), stil };
  }
  return { reisoverzicht, reisnummerVan };
}
module.exports = { maakReisoverzicht, reisnummerVan };
