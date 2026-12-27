/* Reispolis (deelmodule): HOE EEN VRAAG ERVOOR STAAT, en wat het antwoord van de
   verzekeraar dan nog waard is (zie ./reispolis.js).

   WAT HET LID ECHT KOOS ligt vast vanaf zijn akkoord (`koos`, aangeroepen door
   kern/luchthaven/order-wijzig): welke voorgelegde vlucht, en welke kosten hij
   toen maakte. Een andere kamer telt alleen als hij die aanzette. Alleen daarover
   gaat wat de verzekeraar vergoedt; niet over wat er had gekund. Het blijft staan
   zolang die vlucht in de order zit, ook als het lid daarna iets anders wijzigt.

   EEN ANTWOORD GAAT OVER BEDRAGEN. Kost de vlucht of een rit nu iets anders dan
   is voorgelegd, dan noemen we er geen en vraagt het lid het opnieuw. */
'use strict';

const { reisnummerVan } = require('./reisoverzicht');
const { posten, plus, som } = require('./reispolis-lijst');
const DELEN = ['vlucht', 'rit', 'verblijf'];
const cent = n => Math.round((Number(n) || 0) * 100);
/* Vooraan staat de nieuwste. Dat zegt de opgeslagen volgorde niet: voegen twee
   servers hun lijsten samen, dan kan de nieuwe achteraan komen. */
const nieuwste = vragen => [...vragen].sort((a, b) => b.at.localeCompare(a.at));

/* Puur: wat betaalt de verzekeraar bij deze vlucht, en wat het lid zelf? `echt`
   zijn de kosten die het lid maakte; meer dan er is voorgelegd is nooit toegezegd.
   Een onbekende post (null) telt nergens mee, dus `zelf` is dan niet alles. */
function verdeel(optie, a, echt = optie.kosten) {
  const vergoed = Math.min(som(DELEN.map(d => (a.dekt[d] ? Math.min(echt[d] || 0, optie.kosten[d] || 0) : 0))), a.max);
  return { vergoed: vergoed, zelf: som(DELEN.map(d => echt[d])) - vergoed };
}
const onbekend = optie => DELEN.filter(d => optie.kosten[d] === null);
/* Kost het nu iets anders dan is voorgelegd? Wat nu niet te lezen is zegt niets. */
const anders = (optie, nu) => DELEN.some(d => nu[d] !== null && nu[d] !== (optie.kosten[d] || 0));
/* Zijn de vlucht en de ritten nog zo duur als voorgelegd? */
const zelfdePrijs = (optie, verschil, rit) => optie.kosten.vlucht === plus(verschil) && (optie.kosten.rit || 0) === plus(rit);

function maakStand({ kern, lees, inEenStap, naam, nu, polisOp }) {
  /* De vraag die nu geldt voor deze order, bij een polis of bij welke dan ook. */
  const lopend = (d, orderId, versie, polisId) => nieuwste(d.vragen).find(v => v.orderId === orderId && v.versie === versie && (!polisId || v.polisId === polisId) && ['open', 'antwoord'].includes(v.stand));
  const zitIn = (o, id) => [o.vlucht, o.terug].some(x => x && x.id === id);

  function standVan(v, o) {
    if (!['open', 'antwoord'].includes(v.stand)) return v.stand;
    if (!o || o.status === 'geannuleerd') return 'vervallen';
    if (v.gekozen) return zitIn(o, v.gekozen.id) ? 'gekozen' : 'vervallen';
    return o.versie === v.versie ? v.stand : 'vervallen';
  }
  function vraagBeeld(v, o) {
    const stand = standVan(v, o), a = v.antwoord, k = stand === 'gekozen' ? v.gekozen : null;
    const opties = v.opties.map(x => Object.assign({}, x, k && k.id === x.id ? Object.assign({ gekozen: true }, k.posten, verdeel(x, a, k.posten.kosten)) : stand === 'antwoord' ? verdeel(x, a) : {}));
    return { id: v.id, reisnummer: reisnummerVan(v.orderId), orderId: v.orderId, verzekeraar: naam(v.code), stand, at: v.at, geschrapt: v.geschrapt, reden: v.reden,
      waarde: v.waarde, waardeBron: v.waardeBron, waardeMist: v.waardeMist, opties, antwoord: a ? { dekt: a.dekt, max: a.max, rechtstreeks: a.rechtstreeks, toelichting: a.toelichting, at: a.at } : null };
  }

  /* Voor het gevolgenoverzicht (kern/luchthaven/gevolgen-polis): wat zegt de
     verzekeraar over precies deze vlucht, bij wat zij, de ritten en een andere
     kamer NU kosten? `w` is { orderId, versie, vluchtId, datum, verschil, rit,
     kamers }. Is een post nu niet te lezen, dan is dat geen andere prijs. */
  function voorReis(key, w) {
    const d = lees(key), v = lopend(d, w.orderId, w.versie), p = v ? d.polissen.find(x => x.id === v.polisId) : polisOp(key, w.datum);
    if (!p) return null;
    const o = v && v.opties.find(x => x.id === w.vluchtId), nu = posten(w.verschil, w.rit, w.kamers).kosten;
    const veranderd = !!o && anders(o, nu), onleesbaar = o ? DELEN.filter(d => nu[d] === null && o.kosten[d] !== null) : [], a = o && !veranderd && !onleesbaar.length && v.antwoord;
    return { verzekeraar: naam(p.code), stand: v ? v.stand : 'niet-gevraagd', veranderd, onleesbaar, uitkomst: a ? Object.assign({ totaal: o.totaal, verblijf: o.kosten.verblijf, onbekend: onbekend(o), rechtstreeks: a.rechtstreeks, toelichting: a.toelichting }, verdeel(o, a)) : null };
  }

  /* Welke kamers zette het lid aan, en wat kostten die meer of minder? Gelezen
     uit de verblijven zelf: een prijs uit het verzoek van het lid telt niet. */
  function kamers(key, vervang) {
    const wil = [...new Set((Array.isArray(vervang) ? vervang : []).filter(x => x && x.soort === 'verblijf').map(x => String(x.kenmerk)))];
    if (!wil.length) return [];
    try {
      const mijn = kern.mijnVerblijven(key), paar = wil.map(id => mijn.find(x => x.id === id)).filter(Boolean).map(oud => [oud, mijn.find(x => x.vervangt && [oud.id, oud.vervangt].includes(x.vervangt) && x.id !== oud.id && ['aangevraagd', 'bevestigd'].includes(x.status))]);
      return paar.filter(([oud, nieuw]) => oud && nieuw).map(([oud, nieuw]) => cent(nieuw.totaal) - cent(oud.totaal));
    } catch (e) { return null; }
  }
  /* Het lid gaf akkoord; `uit` is wat er echt gebeurde. Een vlucht die nu iets
     anders kost dan is voorgelegd leggen we niet vast: daar ging het antwoord
     niet over, en dat stond er bij het voorstel bij. */
  async function koos(key, wens, uit) {
    const o = uit.order, h = o.historie[o.historie.length - 1], verschil = h.wordt - h.was;
    if (!lees(key).vragen.some(v => v.orderId === o.id)) return;   // niets voorgelegd, dus niets te schrijven
    const ritten = uit.vervoer || { verzet: 0, mislukt: [] }, bijkomend = plus(wens.bijkomend);
    const echt = posten(verschil, !ritten.mislukt.length ? bijkomend : ritten.verzet ? null : 0, kamers(key, wens.vervang));
    await inEenStap(key, d => {
      const v = lopend(d, o.id, o.versie - 1), x = v && v.antwoord && !v.gekozen && v.opties.find(y => y.id === wens.vluchtId);
      if (x && zelfdePrijs(x, verschil, bijkomend)) v.gekozen = { id: x.id, posten: echt, at: nu() };
      return { ok: true };
    });
  }
  return { lopend, standVan, vraagBeeld, voorReis, koos };
}
module.exports = { maakStand, verdeel, nieuwste, anders, DELEN };
