/* Reispolis (deelmodule): WAT ER NAAR DE VERZEKERAAR GAAT. Elke andere vlucht
   die er nu is, met de extra kosten per soort, uit hetzelfde voorstel dat het lid
   zelf te zien krijgt. Er staat geen naam van een hotel of zaak in, alleen
   bedragen en waar die vandaan komen (zie ./reispolis.js). Deze module leest en
   rekent; zij stuurt niets.

   WAT RTG NIET WEET IS NULL, en nooit nul: een bron die niet te lezen was, of een
   onderdeel zonder bedrag. Op deze getallen beslist een mens. Wordt iets
   goedkoper, dan staat dat er als feit naast en gaat het nergens vanaf. */
'use strict';

const rond = n => Math.round(Number(n) || 0), plus = n => Math.max(0, rond(n));
const som = rij => rij.reduce((n, x) => n + (x || 0), 0);
const opsomming = rij => rij.slice(0, -1).join(', ') + (rij.length > 1 ? ' en ' : '') + rij.at(-1);
/* De bronnen van ./reisoverzicht, in gewone taal. */
const BRONNEN = { verblijven: 'hotels', tafels: 'tafels', avonden: 'avonden uit', boekingen: 'andere boekingen', vervoer: 'vervoer' };

/* Puur: het prijsverschil van de vlucht, wat de ritten kosten en per kamer het
   prijsverschil. `rit` of `kamers` is null als dat niet te lezen was. */
function posten(verschil, rit, kamers) {
  const kosten = { vlucht: plus(verschil), rit: rit, verblijf: kamers && som(kamers.map(plus)) };
  const goedkoper = { vlucht: plus(-verschil), verblijf: kamers && som(kamers.map(n => plus(-n))) };
  return { kosten: kosten, goedkoper: goedkoper, totaal: som(Object.values(kosten)),
    bron: opsomming(['de verkoop van de vlucht', rit !== null && 'de annuleervoorwaarden van de ritten', kamers && 'de kamerprijzen'].filter(Boolean)) };
}

module.exports = ({ kern }) => {
  /* Wat een andere vlucht NU kost. Null: die is op dit moment niet te kiezen. */
  async function kostenNu(key, orderId, vluchtId, richting) {
    const r = await kern.lucht.orderVoorstel({ key }, orderId, { soort: 'verplaats', vluchtId, richting });
    if (r.error) return null;
    const g = r.voorstel.gevolgen, leesbaar = bron => !g.stil.includes(bron);
    const kamers = leesbaar('reizen en verblijven') ? g.regels.filter(x => x.soort === 'verblijf' && x.vervang).map(x => rond(x.vervang.totaal - x.vervang.was)) : null;
    return Object.assign(posten(rond(r.voorstel.verschil), leesbaar('vervoer') ? plus(g.bijkomend) : null, kamers), { zelfRegelen: g.regels.filter(x => x.uitkomst === 'zelf').length });
  }

  async function lijstVoor(sess, o) {
    const opties = [];
    for (const [a, richting] of o.alternatieven.map(x => [x, 'heen']).concat((o.terugAlternatieven || []).map(x => [x, 'terug']))) {
      const p = await kostenNu(sess.key, o.id, a.id, richting);
      if (!p) continue;
      const n = a.nieuw || a;   // het eerste stuk dat anders wordt
      opties.push({ id: a.id, richting: richting, nummer: n.nummer, datum: n.datum, tijd: n.tijd, nlTijd: !!n.nlTijd,
        kosten: p.kosten, goedkoper: p.goedkoper, totaal: p.totaal, bron: p.bron, zelfRegelen: p.zelfRegelen });
    }
    /* De waarde is de som van wat RTG van deze reis kent. Mist er iets, dan
       staat erbij wat, voor het lid en voor de verzekeraar. */
    const over = await kern.reisoverzicht(sess), reis = over.reizen.find(r => r.orderId === o.id), zonder = (reis && reis.zonderBedrag) || 0;
    const waardeMist = over.stil.map(s => (BRONNEN[s] || s) + ' (nu niet te lezen)').concat(zonder ? zonder + (zonder === 1 ? ' onderdeel' : ' onderdelen') + ' zonder bekend bedrag' : []);
    const stand = [o.status, o.terugStatus], reden = stand.includes('vlucht-vervallen') ? 'geschrapt' : ['overstap-gemist', 'terugreis-gemist'].find(s => stand.includes(s)) || 'eigen-wens';
    return { geschrapt: reden === 'geschrapt', reden: reden, waarde: reis ? reis.bedrag : null, waardeBron: 'het reisoverzicht', waardeMist: waardeMist, opties: opties };
  }
  return { lijstVoor, kostenNu };
};
Object.assign(module.exports, { posten, plus, som });
