/* EEN REIS, EEN NUMMER, EEN LIJST. Per vluchtorder alles wat erbij hoort, met
   per dienst: staat het vast, wie levert het, wat betaalt u en wat krijgt u
   terug als u annuleert.

   HET REISNUMMER KOMT UIT DE ORDER en wordt nergens apart bewaard: een tweede
   nummer dat mee moet lopen, loopt een keer mis.

   WAT BIJ DE REIS HOORT wordt afgeleid: een boeking in de stad waar u landt, van
   de vliegdag tot de terugreis (zonder terugreis: veertien dagen), en wat bij een
   overstap hoort, ook als het lid die zelf boekte. Schoof de reis op, dan hoort wat
   bleef staan er nog bij: de order weet op welke dagen hij eerder ging. Er staat
   bij wat er niet past.

   ALLES SAMEN is wat doorgaat. Een zaak die nee zei telt niet mee, een rit die
   is geannuleerd kost wat het annuleren kostte, en van een kamer en haar
   vervanger telt er een. Kennen we een prijs niet, dan staat er niet nul maar
   niets, en zegt `zonderBedrag` hoeveel dat er zijn.

   DEZE LAAG BEZIT NIETS. Een bron die niet te lezen is staat in `stil`: dan zegt
   de lijst dat hij niet compleet is. Bedragen zijn wat de zaak zelf op de boeking
   zette; "nu betaald" staat er alleen als er echt is betaald. */
'use strict';

const cent = n => Math.round((Number(n) || 0) * 100);
const WEG = ['geannuleerd', 'no-show', 'verlopen', 'terugbetaald'];
const reisnummerVan = orderId => 'RTG-R-' + String(orderId).split('_').pop().slice(0, 10).toUpperCase();
/* Een status van een zaak naar wat het lid moet weten. */
const signaal = s => (s === 'geweigerd' ? 'let-op' : ['aangevraagd', 'tegenvoorstel', 'wacht-op-betaling'].includes(s) ? 'wacht' : 'vast');
const NAAM = { aangevraagd: 'wacht op de zaak', tegenvoorstel: 'de zaak stelt deze tijd voor', 'wacht-op-betaling': 'wacht op uw betaling', geweigerd: 'de zaak kan niet' };

const { tegenvoorstelVerlopen } = require('./reservering/capaciteit');
const { plaats, eersteNacht, raam, overstappen, overstapRijen, vluchtRijen } = require('./reisoverzicht-vlucht');
/* Een voorstel van de zaak waar niemand op tijd ja op zei, is een nee. */
const tafel = r => (tegenvoorstelVerlopen(r) ? Object.assign({}, r, { status: 'geweigerd', tijd: r.gevraagdeTijd || r.tijd }) : r);

function maakReisoverzicht({ kern }) {
  const zaak = code => (kern.db.data.suppliers || []).find(s => s.code === code) || {};
  const rij = (soort, x, meer) => Object.assign({ soort, id: x.id || x.ref, status: x.status, stand: NAAM[x.status] || x.status, signaal: signaal(x.status),
    wie: x.supplierName, code: x.supplierCode, stad: zaak(x.supplierCode).city || null, vervangt: x.vervangt || null, bron: { soort, id: x.id || x.ref, beschikbaar: true }, uitleg: null }, meer);

  const BRON = {
    verblijven: key => kern.mijnVerblijven(key).map(v => rij('verblijf', v, { titel: v.roomName, datum: v.aankomst, tot: v.vertrek, bedrag: cent(v.totaal), personen: v.personen,
      betaling: 'U betaalt het hotel bij vertrek.', terug: 'Annuleren kan kosteloos tot de dag voor aankomst.' })),
    tafels: key => kern.ervaringLid.mijnReserveringen(key, 200).map(tafel).map(r => rij('tafel', r, { titel: 'Tafel voor ' + r.personen, datum: r.datum, tijd: r.tijd, personen: r.personen,
      bedrag: r.aanbetalingCenten || null, rest: true, betaald: r.aanbetaald ? r.aanbetalingCenten : 0,
      betaling: r.aanbetalingCenten ? 'Dit is de aanbetaling. De rekening betaalt u in de zaak.' : 'U betaalt in de zaak.',
      terug: r.aanbetalingCenten ? 'De zaak beslist over de aanbetaling.' : r.perDirect && !r.lastMinute && !['tegenvoorstel', 'geweigerd'].includes(r.status) ? 'Annuleren kost een klein bedrag.' : 'Annuleren is kosteloos.' })),
    avonden: key => (kern.db.data.suppliers || []).flatMap(s => (s.events || []).map(e => [s, e, (e.guests || []).find(g => g.key === key)])).filter(x => x[2])
      .map(([s, e, g]) => rij('club', { id: e.id, status: 'op de gastenlijst', supplierName: s.name, supplierCode: s.code }, { titel: e.name, datum: e.date, tijd: e.time || null,
        bedrag: e.price == null ? null : cent(e.price) * g.qty, betaling: e.price ? 'U betaalt bij de deur.' : e.price == null ? 'Vraag de zaak wat de toegang kost.' : 'De toegang is gratis.', terug: 'Meld u af als u niet komt.' })),
    boekingen: key => kern.transactiesLid.boekingenVanKlant(key).map(b => rij('boeking', b, { titel: b.activiteitNaam || (b.service && b.service.name) || 'Boeking',
      datum: b.datum || b.van || String(b.wanneer || '').slice(0, 10), tijd: b.tijd || String(b.wanneer || '').slice(11, 16) || null, tot: b.tot || null,
      bedrag: b.price == null ? null : cent(b.price), betaald: b.paid ? cent(b.price) : 0, betaling: b.betaalMoment === 'achteraf' ? 'U betaalt achteraf aan de zaak.' : 'Deze zaak wil vooraf betaling.',
      terug: 'De zaak beslist wat u terugkrijgt.' }))
  };
  /* Een nee zonder vervolg blijft staan, met wat er wel kan. Zodra het lid iets anders
     heeft voor die dag, of iets dat ervoor in de plaats komt, is het geen nieuws meer. */
  const opgelost = (x, alle) => x.status === 'geweigerd' && (x.vervangt || alle.some(y => y !== x && y.soort === x.soort && y.status !== 'geweigerd' && !WEG.includes(y.status) && (y.datum === x.datum || y.vervangt === x.id)));
  function anders(key, x) {
    if (x.status !== 'geweigerd') return [];
    const h = x.soort === 'verblijf' ? kern.verblijfHerstel : x.soort === 'tafel' ? kern.ervaringLid.tafelHerstel : null;
    try { return h ? h.anders(key, x.id) : []; } catch (e) { return []; }
  }
  const vervoerRij = d => ({ soort: d.soort, id: d.id, titel: d.titel + (d.van ? ' · ' + d.van + ' → ' + d.naar : ''), at: d.vertrekAt, stand: d.stand, signaal: d.past ? d.signaal : 'let-op',
    code: d.code || null, wie: d.code ? zaak(d.code).name || d.wie : d.wie || null, bedrag: d.soort === 'zelf' && !d.betaling ? 0 : d.prijs, bron: d.bron || null, betaald: d.betaald, betaling: d.betaling || null, terug: d.terug || null, uitleg: d.uitleg || null, anders: [] });

  const stadVan = p => (kern.lucht.stadVan ? kern.lucht.stadVan(p) : p);
  const langs = (o, x) => overstappen(o).filter(s => plaats(stadVan(s.s.plaats)) === plaats(x.stad));
  /* Bij welke reis hoort deze boeking? Eerst een overstap op precies die dagen,
     dan de laatste vlucht ernaartoe, dan een reis die er eerder langs ging. */
  function eigenaar(orders, x) {
    const binnen = o => { const r = raam(o); return x.datum >= r.van && x.datum <= r.tot; }, op = o => (o.vlucht.datum <= x.datum ? 1 : 0);
    return orders.find(o => langs(o, x).some(s => x.datum >= s.van && x.datum <= s.tot)) ||
      orders.filter(o => plaats(stadVan(o.vlucht.bestemming)) === plaats(x.stad) && binnen(o)).sort((a, b) => op(b) - op(a) || b.vlucht.datum.localeCompare(a.vlucht.datum))[0] ||
      orders.find(o => binnen(o) && langs(o, x).length);
  }
  /* Past een boeking nog bij de tijden van nu? */
  function pastBij(o, x) {
    const over = langs(o, x), eerste = eersteNacht(o);
    if (over.length) return over.some(s => x.datum <= s.tot && (x.tot || x.datum) >= s.van) ? null : 'Dit valt niet op de dagen van uw overstap.';
    if (x.soort === 'verblijf' && x.tot <= eerste) return 'Dit verblijf is voorbij voordat u er bent.';
    if (x.soort !== 'verblijf' && x.datum < o.vlucht.datum) return 'Op deze dag bent u er nog niet.';
    return o.terug && (x.soort === 'verblijf' ? x.datum >= o.terug.datum : x.datum > o.terug.datum) ? 'Op deze dag bent u al vertrokken.' : null;
  }

  async function reisoverzicht(sess) {
    const key = sess.key, orders = (await kern.lucht.mijnOrders(key, true)).orders.filter(o => o.status !== 'geannuleerd' && o.vlucht);
    const stil = [], los = [];
    for (const [naam, lees] of Object.entries(BRON)) { try { los.push(...lees(key)); } catch (e) { stil.push(naam); } }
    let heel = []; try { heel = (await kern.mobiliteitReis.heelMijn(sess)).reizen; } catch (e) { stil.push('vervoer'); }
    const goed = los.filter(x => x.datum && !WEG.includes(x.status) && !opgelost(x, los));
    /* Loopt er een aanvraag voor iets anders, dan gaat er een van de twee door.
       Staat de oude niet in deze lijst, dan telt de aanvraag zelf. */
    const oude = (o, x) => (x.vervangt && ['aangevraagd', 'tegenvoorstel'].includes(x.status) && goed.find(y => y.id === x.vervangt && eigenaar(orders, y) === o)) || null;
    const dienst = (o, x) => {
      const { code, stad, status, vervangt, ...rij } = x, oud = oude(o, x), mis = pastBij(o, x);
      return Object.assign(rij, { telt: status !== 'geweigerd' && !oud, anders: mis ? [] : anders(key, Object.assign({ status }, rij)) }, mis ? { signaal: 'let-op', uitleg: mis }
        : oud ? { uitleg: 'Komt in de plaats van ' + oud.titel + ' bij ' + oud.wie + (status === 'tegenvoorstel' ? ', als u deze tijd aanneemt.' : ', zodra de zaak ja zegt.') } : {});
    };
    const reizen = orders.map(o => {
      const h = heel.find(r => r.orderId === o.id && r.status === 'geboekt');
      const diensten = vluchtRijen(o)
        .concat(h ? h.onderdelen.filter(d => d.soort !== 'vlucht').map(vervoerRij) : [])
        .concat(goed.filter(x => eigenaar(orders, x) === o).sort((a, b) => (a.datum + (a.tijd || '')).localeCompare(b.datum + (b.tijd || ''))).map(x => dienst(o, x)))
        .concat(overstapRijen(o, h, goed, stadVan));
      const mee = diensten.filter(d => d.telt !== false), tel = s => diensten.filter(d => d.signaal === s).length, som = v => mee.reduce((n, d) => n + (d[v] || 0), 0);
      return { reisnummer: reisnummerVan(o.id), orderId: o.id, bestemming: o.vlucht.bestemming, datum: o.vlucht.datum, diensten,
        tel: { vast: tel('vast'), wacht: tel('wacht'), letOp: tel('let-op'), zelf: tel('zelf') }, bedrag: som('bedrag'), betaald: som('betaald'), betalingOnbekend: diensten.some(d => d.betaald === null), zonderBedrag: mee.filter(d => d.bedrag == null || d.rest).length,
        heel: h ? { id: h.id, pastNiet: h.pastNiet } : null };
    });
    return { ok: true, reizen, open: heel.filter(r => r.status !== 'geboekt').map(r => ({ id: r.id, titel: r.titel, uitleg: r.uitleg, pastNiet: r.pastNiet })), stil };
  }
  return { reisoverzicht, reisnummerVan };
}
module.exports = { maakReisoverzicht, reisnummerVan };
