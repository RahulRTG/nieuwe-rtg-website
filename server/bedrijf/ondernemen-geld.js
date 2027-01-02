'use strict';
// Leesmodel op bestaande afspraken, uitgaven en betaalwaarheid. Dit is geen
// grootboek, winstberekening of bankstand. Niets wordt hier opgeslagen.
const V = require('./praktijk-vorm');
const VAST = ['bevestigd', 'uitgevoerd', 'annulering-gevraagd'];
const OPEN = ['aangevraagd', 'onbekend'];
const AKKOORD = ['bevestigd', 'ingepland', 'uitgevoerd', 'afgerond'];
const { bankstand } = require('./uitgave-teruggekomen');
module.exports = ({ regelStand, betalen, bankUitkomst }) => (w, p, x, taken, uitgaven) => {
  const onbekend = [], leveranciers = [], kosten = [];
  for (const t of taken) {
    const a = t.externeAfspraak;
    if (!a || t.geannuleerd || ![...VAST, ...OPEN].includes(a.stand)) continue;
    const bekend = V.prijs(a.bedragMinor) && a.valuta === x.valuta && a.decimalen === x.decimalen;
    leveranciers.push({ id: t.id, titel: t.titel, stand: a.stand, versie: a.versie || null,
      bedragMinor: bekend ? a.bedragMinor : null, vast: VAST.includes(a.stand) });
    if (!bekend) onbekend.push({ soort: 'leverancier', id: t.id, reden: 'Geen controleerbare prijs in de opdrachtvaluta.' });
  }
  for (const u of uitgaven) {
    const s = regelStand(w, 'uitgave', u);
    const bedrag = x.valuta === 'EUR' && x.decimalen === 2 && V.prijs(u.waardeCenten) ? u.waardeCenten : null;
    if (bedrag === null) onbekend.push({ soort: 'uitgave', id: u.id, reden: 'Deze uitgave kan niet in de opdrachtvaluta worden opgeteld.' });
    kosten.push({ id: u.id, omschrijving: u.omschrijving, leveranciersTaakId: u.leveranciersTaakId || null,
      bedragMinor: bedrag, stand: bankstand(u, bankUitkomst)?.stand || (u.betaald ? 'betaald genoteerd' : s.mag ? 'goedgekeurd' : 'wacht op goedkeuring'),
      ontbreekt: s.ontbreekt, betaalbron: u.betaald?.via || null });
  }
  // Een expliciete leverancierskoppeling dekt precies de volledige prijs.
  // Bij beschadigde/oudere data geen stilzwijgende deduplicatie toepassen.
  const gedekt = new Set();
  for (const l of leveranciers) {
    const gekoppeld = kosten.filter(u => u.leveranciersTaakId === l.id);
    if (l.vast && gekoppeld.length === 1 && l.bedragMinor !== null && gekoppeld[0].bedragMinor === l.bedragMinor) gedekt.add(l.id);
    else if (gekoppeld.length) onbekend.push({ soort: 'koppeling', id: l.id, reden: 'Afspraak en uitgave sluiten niet eenduidig; controleer de koppeling.' });
  }
  const vaste = leveranciers.filter(l => l.vast && l.bedragMinor !== null);
  const gewaardeerd = kosten.filter(u => u.bedragMinor !== null);
  const bekendeKostenMinor = !onbekend.some(o => o.soort === 'koppeling') && (vaste.length || gewaardeerd.length)
    ? vaste.filter(l => !gedekt.has(l.id)).reduce((n, l) => n + l.bedragMinor, 0) + gewaardeerd.reduce((n, u) => n + u.bedragMinor, 0) : null;
  const bedragMinor = x.voorstel && V.prijs(x.bedragMinor) ? x.bedragMinor : null;
  const betaling = betalen.beeld(w, p, x), b = betaling.stand;
  const klopt = b && b.bedragCenten === x.bedragMinor && String(b.valuta).toUpperCase() === x.valuta;
  // definitief=true omvat ook terugbetalingen; dat is geen netto-ontvangst.
  const ontvangstMinor = klopt && b.status === 'BEVESTIGD' && b.afgehandeld ? b.bedragCenten : null;
  return { valuta: x.valuta, decimalen: x.decimalen, voorstelMinor: bedragMinor,
    afgesprokenMinor: AKKOORD.includes(x.stand) ? bedragMinor : null,
    bekendeKostenMinor, kostenVolledig: false,
    ruimteNaBekendeKostenMinor: bedragMinor !== null && bekendeKostenMinor !== null && !onbekend.length
      ? bedragMinor - bekendeKostenMinor : null,
    leveranciers, uitgaven: kosten, gedekteLeveranciers: [...gedekt],
    aangevraagdMinor: leveranciers.filter(l => !l.vast && l.bedragMinor !== null).reduce((n, l) => n + l.bedragMinor, 0),
    ontvangstMinor, betaling: { beschikbaar: betaling.beschikbaar, aangezet: betaling.aangezet,
      status: b?.status || null, label: b?.label || null, bijgewerktAt: b?.bijgewerktAt || null,
      uitleg: b && !klopt ? 'De betaalverwijzing vraagt afstemming met de opdracht.' : betaling.uitleg },
    onbekend: [...onbekend, { soort: 'kostendekking', reden: 'Eigen arbeid, overhead, btw-afwikkeling en niet gekoppelde kosten zijn niet volledig gemeten.' }],
    let: 'Afgesproken totaalprijzen en geregistreerde uitgaven. De resterende ruimte is geen winst. Een betaalnotitie bij een uitgave is geen bankreconciliatie.' };
};
